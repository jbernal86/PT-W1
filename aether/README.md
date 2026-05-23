# Aether Realty Systems — Mission Control

A working MVP of an "Agent Mission Control" dashboard for a real-estate
brokerage. Three Claude-powered agents draft realtor work, a
human-in-the-loop approval queue holds drafts for review, and a metrics
panel tracks throughput.

Inspired by the Aether Realty Systems Mission Control concept.

## What it does

- **Three AI agents**, each with their own prompt and persona:
  - **Sarah (ISA)** — triages inbound leads and drafts follow-up emails.
  - **Kai (Marketer)** — turns new listings into a marketing kit
    (Instagram caption, flyer copy, email blast).
  - **Alex (TC)** — analyzes property disclosures and flags risks.
- **Autopilot / Human-in-the-Loop toggle** on each agent. HITL puts
  drafts in the approval queue; Autopilot marks them sent immediately.
- **Approval queue** with `Approve & Send` / `Reject` actions.
- **Live metrics**: leads engaged (with sparkline), hours saved,
  open-house leads processed, active escrows, integration status.
- Polls every 5s so multiple browsers stay in sync.

## Setup

```bash
cd aether
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env   # optional: add ANTHROPIC_API_KEY for real drafts
python seed.py
uvicorn app.main:app --reload --port 8000
```

Open http://localhost:8000.

## Without an API key

The dashboard works end-to-end. Agents return a canned `[DEMO MODE]`
draft so you can exercise the UI without spending anything.

## File map

| File | Purpose |
| --- | --- |
| `app/main.py` | FastAPI routes, SQLite helpers, background runner |
| `app/agents.py` | Three agent prompts + dispatch |
| `app/integrations.py` | Mocked inbox / MLS / disclosure data |
| `app/web/` | Single-page dashboard (HTML/CSS/JS, no build step) |
| `seed.py` | Initialize SQLite with example agents/leads/properties |

## How to extend

- **Real integrations** — replace `app/integrations.py` with Gmail /
  MLS / Docusign API calls. The agent functions don't care where the
  data came from.
- **Scheduled triggers** — wire `/api/agents/{id}/run` to n8n or cron
  so agents fire on inbound webhooks or every morning.
- **More agents** — add a key to `AGENTS` in `app/agents.py`, write a
  `*_run` function, and the dashboard picks it up automatically.
- **Multi-step workflows** — drop in LangGraph or CrewAI inside the
  agent runners for tool-using loops.
- **Per-user auth + multi-tenant** — add a `users` table and scope
  queries by `user_id`.
