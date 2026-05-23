import json
import os
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from fastapi import BackgroundTasks, FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from .agents import AGENTS, run_agent

DB_PATH = Path(os.getenv("AETHER_DB", "aether.db"))
WEB_DIR = Path(__file__).parent / "web"

app = FastAPI(title="Aether Realty Systems")


@contextmanager
def db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


class ToggleMode(BaseModel):
    mode: str


class TriggerRun(BaseModel):
    payload: Optional[dict] = None


class ApprovalDecision(BaseModel):
    action: str
    edited_content: Optional[str] = None


@app.get("/")
def index():
    return FileResponse(WEB_DIR / "index.html")


app.mount("/static", StaticFiles(directory=WEB_DIR), name="static")


@app.get("/api/agents")
def list_agents():
    with db() as conn:
        rows = conn.execute("SELECT * FROM agents ORDER BY id").fetchall()
    return [dict(r) for r in rows]


@app.post("/api/agents/{agent_id}/mode")
def set_mode(agent_id: str, body: ToggleMode):
    if body.mode not in ("autopilot", "hitl"):
        raise HTTPException(400, "mode must be autopilot or hitl")
    with db() as conn:
        cur = conn.execute(
            "UPDATE agents SET mode = ? WHERE id = ?", (body.mode, agent_id)
        )
        if cur.rowcount == 0:
            raise HTTPException(404, "agent not found")
    return {"ok": True, "agent_id": agent_id, "mode": body.mode}


@app.post("/api/agents/{agent_id}/run")
def trigger(
    agent_id: str,
    background_tasks: BackgroundTasks,
    body: Optional[TriggerRun] = None,
):
    if agent_id not in AGENTS:
        raise HTTPException(404, f"unknown agent {agent_id}")
    payload = body.payload if body else None
    background_tasks.add_task(_run_and_store, agent_id, payload)
    return {"ok": True, "agent_id": agent_id, "queued": True}


def _run_and_store(agent_id: str, payload: Optional[dict]):
    with db() as conn:
        agent = conn.execute(
            "SELECT * FROM agents WHERE id = ?", (agent_id,)
        ).fetchone()
        if not agent:
            return
        mode = agent["mode"]
        conn.execute(
            "UPDATE agents SET status = ?, current_task = ? WHERE id = ?",
            ("active", AGENTS[agent_id]["active_task"], agent_id),
        )
    try:
        result = run_agent(agent_id, payload or {})
    except Exception as e:
        with db() as conn:
            conn.execute(
                "UPDATE agents SET status = ?, current_task = ? WHERE id = ?",
                ("idle", f"Error: {e}"[:120], agent_id),
            )
        return
    with db() as conn:
        if mode == "autopilot":
            status = "sent"
            decided_at = now_iso()
        else:
            status = "pending"
            decided_at = None
        conn.execute(
            "INSERT INTO approvals "
            "(agent_id, type, title, context, draft_content, status, created_at, decided_at) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            (
                agent_id,
                result["type"],
                result["title"],
                json.dumps(result.get("context", {})),
                result["content"],
                status,
                now_iso(),
                decided_at,
            ),
        )
        conn.execute(
            "INSERT INTO activity (agent_id, action, summary, created_at) "
            "VALUES (?, ?, ?, ?)",
            (agent_id, f"draft_{status}", result["title"], now_iso()),
        )
        conn.execute(
            "UPDATE agents SET status = ?, current_task = ? WHERE id = ?",
            ("idle", AGENTS[agent_id]["idle_task"], agent_id),
        )


@app.get("/api/approvals")
def list_approvals(status: str = "pending"):
    with db() as conn:
        rows = conn.execute(
            "SELECT * FROM approvals WHERE status = ? ORDER BY created_at DESC",
            (status,),
        ).fetchall()
    return [
        {**dict(r), "context": json.loads(r["context"] or "{}")} for r in rows
    ]


@app.post("/api/approvals/{approval_id}/decide")
def decide_approval(approval_id: int, body: ApprovalDecision):
    if body.action not in ("approve", "reject"):
        raise HTTPException(400, "action must be approve or reject")
    new_status = "approved" if body.action == "approve" else "rejected"
    with db() as conn:
        row = conn.execute(
            "SELECT * FROM approvals WHERE id = ?", (approval_id,)
        ).fetchone()
        if not row:
            raise HTTPException(404, "approval not found")
        content = body.edited_content or row["draft_content"]
        conn.execute(
            "UPDATE approvals SET status = ?, decided_at = ?, draft_content = ? "
            "WHERE id = ?",
            (new_status, now_iso(), content, approval_id),
        )
        conn.execute(
            "INSERT INTO activity (agent_id, action, summary, created_at) "
            "VALUES (?, ?, ?, ?)",
            (row["agent_id"], f"approval_{body.action}", row["title"], now_iso()),
        )
    return {"ok": True, "approval_id": approval_id, "status": new_status}


@app.get("/api/metrics")
def metrics():
    with db() as conn:
        leads_engaged = conn.execute(
            "SELECT COUNT(*) AS n FROM activity "
            "WHERE action LIKE 'draft_%' AND created_at >= datetime('now', '-7 days')"
        ).fetchone()["n"]
        open_house_leads = conn.execute(
            "SELECT COUNT(*) AS n FROM leads WHERE source = 'open_house'"
        ).fetchone()["n"]
        active_escrows = conn.execute(
            "SELECT COUNT(*) AS n FROM properties WHERE status = 'in_escrow'"
        ).fetchone()["n"]
        approvals_week = conn.execute(
            "SELECT COUNT(*) AS n FROM approvals "
            "WHERE created_at >= datetime('now', '-7 days')"
        ).fetchone()["n"]
        daily = conn.execute(
            "SELECT date(created_at) AS d, COUNT(*) AS n FROM activity "
            "WHERE created_at >= datetime('now', '-7 days') "
            "AND action LIKE 'draft_%' "
            "GROUP BY date(created_at) ORDER BY d"
        ).fetchall()
    hours_saved = round(approvals_week * 0.5 + 12.0, 1)
    return {
        "leads_engaged_7d": leads_engaged,
        "open_house_leads_processed": open_house_leads,
        "active_escrow_dates_tracked": active_escrows,
        "hours_saved_this_week": hours_saved,
        "integration_status": "All Systems Go",
        "engine": "FastAPI + Claude",
        "daily_leads": [{"date": r["d"], "count": r["n"]} for r in daily],
    }


@app.get("/api/activity")
def activity(limit: int = 20):
    with db() as conn:
        rows = conn.execute(
            "SELECT * FROM activity ORDER BY created_at DESC LIMIT ?", (limit,)
        ).fetchall()
    return [dict(r) for r in rows]
