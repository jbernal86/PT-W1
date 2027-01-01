import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

export const base = process.env.HUB_URL;
export const key = process.env.HUB_KEY;

let cookie = "";
export async function signIn() {
  const r = await fetch(`${base}/api/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ key }) });
  if (!r.ok) throw new Error(`login failed ${r.status}`);
  cookie = r.headers.get("set-cookie").split(";")[0];
  return cookie;
}

/** Calls the page's API as the signed-in owner. Returns { status, data }. */
export async function api(method, path, body, headers = {}) {
  if (!cookie) await signIn();
  const r = await fetch(`${base}${path}`, {
    method,
    headers: { cookie, ...(body !== undefined ? { "content-type": "application/json" } : {}), ...headers },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await r.json().catch(() => null);
  return { status: r.status, data };
}

let n = 0;
/** Adds a fresh agent with a connector link and returns a connected official MCP client for it. */
export async function newAgent(prefix = "Bot") {
  const name = `${prefix} ${Date.now().toString(36)}${n++}`;
  const made = await api("POST", "/api/agents", { name, kind: "other" });
  const id = made.data.agent.id;
  const link = await api("POST", `/api/agents/${id}/link`, {});
  const client = await connect(link.data.url);
  return { id, name, url: link.data.url, client };
}

export async function connect(url) {
  const client = new Client({ name: "hub-test", version: "1.0.0" });
  await client.connect(new StreamableHTTPClientTransport(new URL(url)));
  return client;
}

/** Calls a connector tool and returns { isError, value } with the JSON already parsed. */
export async function call(client, name, args = {}) {
  const r = await client.callTool({ name, arguments: args });
  const text = r.content?.[0]?.text ?? "";
  let value = text;
  try {
    value = JSON.parse(text);
  } catch {}
  return { isError: !!r.isError, value };
}
