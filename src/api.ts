import { isOwner, login, logout, sameOrigin } from "./auth";
import { Hub } from "./store";
import { Env, HubError, OWNER, json } from "./util";

type Body = Record<string, unknown>;

async function readBody(request: Request): Promise<Body> {
  const type = request.headers.get("content-type") ?? "";
  if (!type.includes("application/json")) throw new HubError("Send JSON.", 415);
  const data = await request.json().catch(() => null);
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new HubError("Send a JSON object.");
  return data as Body;
}

export function agentState(a: { enabled: number; link_made_at: number | null; last_seen_at: number | null }): string {
  if (!a.enabled) return "off";
  if (!a.link_made_at) return "no_link";
  return a.last_seen_at ? "connected" : "link_made";
}

/** The page's API. Everything past login needs the owner's session. */
export async function handleApi(request: Request, env: Env, url: URL): Promise<Response> {
  const path = url.pathname.replace(/\/+$/, "");
  const method = request.method;
  const write = method !== "GET" && method !== "HEAD";
  if (write && !sameOrigin(request)) return json({ error: "Cross-site request blocked." }, 403);

  const hub = new Hub(env);

  if (path === "/api/session" && method === "GET") {
    return json({ authed: await isOwner(request, env), owner: hub.ownerName, ready: (env.HUB_OWNER_KEY ?? "").length >= 12 });
  }
  if (path === "/api/login" && method === "POST") return login(request, env);
  if (path === "/api/logout" && method === "POST") return logout(request);

  if (!(await isOwner(request, env))) return json({ error: "Sign in first." }, 401);

  const seg = path.split("/").slice(2); // after /api
  const body = write && method !== "DELETE" ? await readBody(request) : {};

  // ----- state -----
  if (seg[0] === "state" && method === "GET") {
    const [homeLink, agents, notes, mine, approvals, counts] = await Promise.all([
      hub.homeLink(),
      hub.agents(),
      hub.listNotes(OWNER, { query: url.searchParams.get("q") ?? "", archived: url.searchParams.get("archived") === "1" }),
      hub.openTagsFor(OWNER),
      hub.approvalsWaiting(),
      hub.openCounts(),
    ]);
    return json({
      owner: hub.ownerName,
      agents: agents.map((a) => ({ ...a, state: agentState(a), open: counts[a.id] ?? 0 })),
      notes,
      waiting: { tags: mine, approvals },
      home_link: homeLink,
      now: Date.now(),
    });
  }

  if (seg[0] === "activity" && method === "GET") {
    return json({ events: await hub.activity(OWNER, url.searchParams.get("limit")) });
  }

  // ----- notes -----
  if (seg[0] === "notes") {
    const id = seg[1];
    if (!id) {
      if (method === "POST") return json({ note: await hub.createNote(OWNER, body.title, body.body) }, 201);
    } else if (!seg[2]) {
      if (method === "GET") return json(await hub.noteDetail(OWNER, id));
      if (method === "PATCH") {
        if (typeof body.archived === "boolean") await hub.setArchived(id, body.archived);
        if (body.title !== undefined || body.body !== undefined) await hub.replaceNote(OWNER, id, body.title, body.body);
        return json(await hub.noteDetail(OWNER, id));
      }
    } else if (seg[2] === "messages" && method === "POST") {
      const result = await hub.postMessage(OWNER, id, body.text, body.tag);
      return json({ result, ...(await hub.noteDetail(OWNER, id)) }, 201);
    } else if (seg[2] === "access") {
      if (method === "POST") {
        await hub.grantAccess(id, String(body.agent_id ?? ""));
        return json(await hub.noteDetail(OWNER, id));
      }
      if (method === "DELETE" && seg[3]) {
        await hub.revokeAccess(id, seg[3]);
        return json(await hub.noteDetail(OWNER, id));
      }
    } else if (seg[2] === "versions" && method === "GET") {
      return json({ versions: await hub.versions(id) });
    } else if (seg[2] === "restore" && method === "POST") {
      await hub.restoreVersion(id, body.version_id);
      return json(await hub.noteDetail(OWNER, id));
    }
  }

  // ----- tags -----
  if (seg[0] === "tags" && seg[1] && method === "POST") {
    const action = body.action;
    if (action !== "done" && action !== "reopen" && action !== "approve" && action !== "decline") throw new HubError("Unknown action.");
    return json({ tag: await hub.closeTag(OWNER, seg[1], action) });
  }

  // ----- the Home Base link -----
  if (seg[0] === "home-link" && !seg[1]) {
    if (method === "POST") return json({ url: `${url.origin}/mcp/${await hub.makeHomeLink()}` });
    if (method === "DELETE") {
      await hub.removeHomeLink();
      return json({ home_link: await hub.homeLink() });
    }
  }

  // ----- agents -----
  if (seg[0] === "agents") {
    const id = seg[1];
    if (!id && method === "POST") {
      const a = await hub.createAgent(body.name, body.kind);
      return json({ agent: { ...a, state: agentState(a), open: 0 } }, 201);
    }
    if (id && !seg[2] && method === "PATCH") {
      if (typeof body.enabled !== "boolean") throw new HubError("Nothing to change.");
      const a = await hub.setAgentEnabled(id, body.enabled);
      return json({ agent: { ...a, state: agentState(a) } });
    }
    if (id && seg[2] === "link" && method === "POST") {
      const token = await hub.makeLink(id);
      return json({ url: `${url.origin}/mcp/${token}` });
    }
  }

  return json({ error: "Not found." }, 404);
}
