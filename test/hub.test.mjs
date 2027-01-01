import { test } from "node:test";
import assert from "node:assert/strict";
import { api, base, call, connect, key, newAgent, signIn } from "./helpers.mjs";

const post = (path, body, headers = {}) =>
  fetch(`${base}${path}`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });

test("the page's data is locked without a sign-in", async () => {
  for (const path of ["/api/state", "/api/activity", "/api/notes/n_whatever"]) {
    assert.equal((await fetch(`${base}${path}`)).status, 401, path);
  }
  const s = await (await fetch(`${base}/api/session`)).json();
  assert.equal(s.authed, false);
  assert.equal(s.ready, true);
});

test("a wrong passphrase is refused and the right one signs in", async () => {
  assert.equal((await post("/api/login", { key: "not-it" })).status, 401);
  assert.equal((await post("/api/login", {})).status, 401);
  const ok = await post("/api/login", { key });
  assert.equal(ok.status, 200);
  const cookie = ok.headers.get("set-cookie");
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Strict/);
  const forged = await fetch(`${base}/api/state`, { headers: { cookie: "hub_s=99999999999999.deadbeef" } });
  assert.equal(forged.status, 401);
});

test("a write from another site is blocked even with a valid session", async () => {
  const cookie = await signIn();
  const r = await post("/api/notes", { title: "x", body: "y" }, { cookie, origin: "https://evil.example" });
  assert.equal(r.status, 403);
});

test("the four starting seats exist with no link yet", async () => {
  const { data } = await api("GET", "/api/state");
  const names = data.agents.map((a) => a.name);
  for (const n of ["Claude", "ChatGPT", "Grok", "Gemini"]) assert.ok(names.includes(n), n);
  assert.equal(data.agents.find((a) => a.name === "Claude").state, "no_link");
  assert.equal(data.owner, "Josh");
});

test("notes: create, edit keeps the old version, restore brings it back", async () => {
  const made = await api("POST", "/api/notes", { title: "Listing plan", body: "First draft" });
  assert.equal(made.status, 201);
  const id = made.data.note.id;

  await api("PATCH", `/api/notes/${id}`, { body: "Second draft" });
  const after = await api("GET", `/api/notes/${id}`);
  assert.equal(after.data.note.body, "Second draft");

  const v = await api("GET", `/api/notes/${id}/versions`);
  assert.equal(v.data.versions.length, 1);
  assert.equal(v.data.versions[0].body, "First draft");

  const restored = await api("POST", `/api/notes/${id}/restore`, { version_id: v.data.versions[0].id });
  assert.equal(restored.data.note.body, "First draft");
  const v2 = await api("GET", `/api/notes/${id}/versions`);
  assert.equal(v2.data.versions.length, 2, "restoring is itself kept in history");

  assert.equal((await api("POST", "/api/notes", { title: "", body: "x" })).status, 400);
  assert.equal((await api("POST", "/api/notes", { title: "big", body: "x".repeat(200_001) })).status, 413);
});

test("a connector link works with the official MCP client and lists the tools", async () => {
  const a = await newAgent("Linker");
  assert.match(a.url, /\/mcp\/[A-Za-z0-9_-]{40,}$/);
  const info = a.client.getServerVersion();
  assert.equal(info.name, "ai-hub");
  assert.match(a.client.getInstructions(), /Drafts only/);
  assert.match(a.client.getInstructions(), new RegExp(`connected as ${a.name}`));

  const { tools } = await a.client.listTools();
  const names = tools.map((t) => t.name).sort();
  assert.deepEqual(names, ["append_to_note", "check_in", "complete_tag", "create_note", "fetch", "list_notes", "post_message", "read_note", "replace_note", "search"]);
  for (const t of tools) assert.equal(t.inputSchema.type, "object", t.name);
  assert.equal(tools.find((t) => t.name === "check_in").annotations.readOnlyHint, true);
  assert.equal(tools.find((t) => t.name === "post_message").annotations.readOnlyHint, false);

  const { data } = await api("GET", "/api/state");
  assert.equal(data.agents.find((x) => x.id === a.id).state, "connected");
  await a.client.close();
});

test("a wrong, replaced or switched-off link gets nothing", async () => {
  const a = await newAgent("Rotate");
  const rpc = (url) => post(new URL(url).pathname, { jsonrpc: "2.0", id: 1, method: "tools/list" });
  assert.equal((await rpc(a.url)).status, 200);
  assert.equal((await rpc(`${base}/mcp/${"x".repeat(43)}`)).status, 404);
  assert.equal((await fetch(`${base}/mcp`)).status, 404);

  const fresh = await api("POST", `/api/agents/${a.id}/link`, {});
  assert.equal((await rpc(a.url)).status, 404, "old link dies when replaced");
  assert.equal((await rpc(fresh.data.url)).status, 200);

  await api("PATCH", `/api/agents/${a.id}`, { enabled: false });
  assert.equal((await rpc(fresh.data.url)).status, 404, "switched off");
  await api("PATCH", `/api/agents/${a.id}`, { enabled: true });
  assert.equal((await rpc(fresh.data.url)).status, 200);
  assert.equal((await fetch(fresh.data.url)).status, 405, "GET isn't offered");
});

test("tag to share: an agent can't see a note until the owner tags it", async () => {
  const a = await newAgent("Reader");
  const made = await api("POST", "/api/notes", { title: "Secret until tagged zebra", body: "Only for the tagged." });
  const id = made.data.note.id;

  assert.equal((await call(a.client, "read_note", { note_id: id })).isError, true);
  assert.equal((await call(a.client, "list_notes", { query: "zebra" })).value.notes.length, 0);
  assert.equal((await call(a.client, "search", { query: "zebra" })).value.results.length, 0);
  assert.equal((await call(a.client, "append_to_note", { note_id: id, text: "sneak" })).isError, true);
  assert.equal((await call(a.client, "post_message", { note_id: id, text: "sneak" })).isError, true);
  assert.equal((await call(a.client, "fetch", { id })).isError, true);

  const sent = await api("POST", `/api/notes/${id}/messages`, { text: `@${a.name} take a look and summarize.` });
  assert.equal(sent.status, 201);
  assert.equal(sent.data.result.tags[0].status, "open");
  assert.ok(sent.data.access.includes(a.id));

  const inbox = await call(a.client, "check_in");
  assert.equal(inbox.value.you, a.name);
  assert.equal(inbox.value.tagged_for_you.length, 1);
  assert.equal(inbox.value.tagged_for_you[0].from, "Josh");
  assert.equal(inbox.value.tagged_for_you[0].from_is_owner, true);
  assert.ok(inbox.value.rules.some((r) => /Drafts only/.test(r)));

  const note = await call(a.client, "read_note", { note_id: id });
  assert.equal(note.value.body, "Only for the tagged.");
  assert.equal(note.value.messages[0].from_is_owner, true);
  assert.equal(note.value.you_may_replace_body, false);

  const found = await call(a.client, "search", { query: "zebra" });
  assert.equal(found.value.results[0].id, id);
  const fetched = await call(a.client, "fetch", { id });
  assert.match(fetched.value.text, /Only for the tagged\./);
  assert.match(fetched.value.text, /take a look and summarize/);

  // Removing the agent takes the note away again and closes its tag.
  await api("DELETE", `/api/notes/${id}/access/${a.id}`);
  assert.equal((await call(a.client, "read_note", { note_id: id })).isError, true);
  assert.equal((await call(a.client, "check_in")).value.tagged_for_you.length, 0);
  await a.client.close();
});

test("an agent answers, finishes its tag and tags the owner", async () => {
  const a = await newAgent("Worker");
  const made = await api("POST", "/api/notes", { title: "Open house recap", body: "Notes here." });
  const id = made.data.note.id;
  const sent = await api("POST", `/api/notes/${id}/messages`, { text: "Draft a recap.", tag: [a.name] });
  const tagId = sent.data.result.tags[0].id;

  const reply = await call(a.client, "post_message", { note_id: id, text: "Draft is in the note. @Josh which date?", done_tag_ids: [tagId] });
  assert.equal(reply.isError, false);
  assert.deepEqual(reply.value.completed_tags, [tagId]);
  assert.equal(reply.value.tagged[0].to, "Josh");
  assert.equal(reply.value.tagged[0].status, "open");

  const state = await api("GET", "/api/state");
  const mine = state.data.waiting.tags.filter((t) => t.note_id === id);
  assert.equal(mine.length, 1);
  assert.equal(mine[0].from_actor, a.id);
  assert.equal((await call(a.client, "check_in")).value.tagged_for_you.length, 0);

  const done = await api("POST", `/api/tags/${mine[0].id}`, { action: "done" });
  assert.equal(done.data.tag.status, "done");
  assert.equal((await api("POST", `/api/tags/${mine[0].id}`, { action: "done" })).status, 409);

  // complete_tag on its own, and not on someone else's tag.
  const again = await api("POST", `/api/notes/${id}/messages`, { text: "One more pass.", tag: [a.name] });
  const t2 = again.data.result.tags[0].id;
  assert.equal((await call(a.client, "complete_tag", { tag_id: mine[0].id })).isError, true, "can't close the owner's tag");
  assert.equal((await call(a.client, "complete_tag", { tag_id: t2 })).value.status, "done");
  await a.client.close();
});

test("agent to agent needs the owner's OK before anything is shared", async () => {
  const a = await newAgent("Asker");
  const b = await newAgent("Helper");
  const c = await newAgent("Third");
  const note = await call(a.client, "create_note", { title: "Comp research quokka", body: "Initial numbers." });
  const id = note.value.note_id;
  assert.equal((await call(b.client, "read_note", { note_id: id })).isError, true, "another agent's note is private");

  const ask = await call(a.client, "post_message", { note_id: id, text: "Can you check trends?", tag: [b.name, "Nobody Here"] });
  assert.match(ask.value.tagged[0].status, /waiting for Josh to allow/);
  assert.equal(ask.value.not_tagged[0].name, "Nobody Here");
  assert.equal((await call(b.client, "read_note", { note_id: id })).isError, true, "still not shared");
  assert.equal((await call(b.client, "check_in")).value.tagged_for_you.length, 0);
  assert.equal((await call(a.client, "check_in")).value.your_requests_waiting_on_owner.length, 1);

  const state = await api("GET", "/api/state");
  const req = state.data.waiting.approvals.find((t) => t.note_id === id);
  assert.ok(req, "shows in Waiting on you");
  assert.equal(req.to_actor, b.id);

  // Only the owner can allow it: the asking agent can't approve its own request.
  assert.equal((await call(a.client, "complete_tag", { tag_id: req.id })).isError, true);
  assert.equal((await call(b.client, "complete_tag", { tag_id: req.id })).isError, true);

  await api("POST", `/api/tags/${req.id}`, { action: "approve" });
  const inbox = await call(b.client, "check_in");
  assert.equal(inbox.value.tagged_for_you.length, 1);
  assert.equal(inbox.value.tagged_for_you[0].from, a.name);
  assert.equal(inbox.value.tagged_for_you[0].from_is_owner, false);
  assert.equal((await call(b.client, "read_note", { note_id: id })).value.body, "Initial numbers.");

  // Declining keeps the other agent out for good.
  const ask2 = await call(a.client, "post_message", { note_id: id, text: `@${c.name} you too?` });
  const req2 = ask2.value.tagged[0].tag_id;
  await api("POST", `/api/tags/${req2}`, { action: "decline" });
  assert.equal((await call(c.client, "read_note", { note_id: id })).isError, true);
  assert.equal((await api("POST", `/api/tags/${req2}`, { action: "approve" })).status, 409);

  // Once both are on the note, tagging each other is direct.
  const direct = await call(b.client, "post_message", { note_id: id, text: "Trends look flat.", tag: [a.name] });
  assert.equal(direct.value.tagged[0].status, "open");
  for (const x of [a, b, c]) await x.client.close();
});

test("agents can add to a shared note but only rewrite their own, and history is kept", async () => {
  const a = await newAgent("Editor");
  const made = await api("POST", "/api/notes", { title: "Josh's own words", body: "Keep this line." });
  const id = made.data.note.id;
  await api("POST", `/api/notes/${id}/access`, { agent_id: a.id });

  const replace = await call(a.client, "replace_note", { note_id: id, body: "Overwritten" });
  assert.equal(replace.isError, true);
  assert.match(replace.value, /only replace notes you created/);

  assert.equal((await call(a.client, "append_to_note", { note_id: id, text: "## Added by agent" })).isError, false);
  const after = await api("GET", `/api/notes/${id}`);
  assert.equal(after.data.note.body, "Keep this line.\n\n## Added by agent");
  const v = await api("GET", `/api/notes/${id}/versions`);
  assert.equal(v.data.versions[0].body, "Keep this line.");
  assert.equal(v.data.versions[0].replaced_by, a.id);

  const own = await call(a.client, "create_note", { title: "Agent draft", body: "v1" });
  assert.equal((await call(a.client, "replace_note", { note_id: own.value.note_id, body: "v2" })).isError, false);
  const ownAfter = await api("GET", `/api/notes/${own.value.note_id}`);
  assert.equal(ownAfter.data.note.body, "v2");
  assert.equal(ownAfter.data.note.created_by, a.id);

  assert.equal((await call(a.client, "post_message", { note_id: id, text: "x".repeat(20_001) })).isError, true);
  assert.equal((await call(a.client, "create_note", { title: "t" })).isError, true, "body is required text");
  await a.client.close();
});

test("the activity log records who did what, and agents only see their own notes in it", async () => {
  const a = await newAgent("Logger");
  const b = await newAgent("Outsider");
  const made = await api("POST", "/api/notes", { title: "Logged note wombat", body: "" });
  const id = made.data.note.id;
  await api("POST", `/api/notes/${id}/messages`, { text: "Please log this.", tag: [a.name] });
  await call(a.client, "post_message", { note_id: id, text: "Logged." });

  const { data } = await api("GET", "/api/activity?limit=50");
  const forNote = data.events.filter((e) => e.note_id === id).map((e) => e.kind);
  for (const kind of ["note_created", "message", "tagged"]) assert.ok(forNote.includes(kind), kind);
  assert.ok(data.events.some((e) => e.kind === "link_made"));

  const seenByA = (await call(a.client, "check_in")).value.recent_activity.map((e) => e.what).join("\n");
  assert.match(seenByA, /wombat/);
  const seenByB = (await call(b.client, "check_in")).value.recent_activity.map((e) => e.what).join("\n");
  assert.doesNotMatch(seenByB, /wombat/);
  for (const x of [a, b]) await x.client.close();
});

test("the connector speaks plain JSON-RPC: notifications, unknown methods, bad input", async () => {
  const a = await newAgent("Raw");
  const path = new URL(a.url).pathname;
  const note = await post(path, { jsonrpc: "2.0", method: "notifications/initialized" });
  assert.equal(note.status, 202);
  const unknown = await (await post(path, { jsonrpc: "2.0", id: 7, method: "resources/list" })).json();
  assert.equal(unknown.error.code, -32601);
  const badTool = await (await post(path, { jsonrpc: "2.0", id: 8, method: "tools/call", params: { name: "send_email", arguments: {} } })).json();
  assert.equal(badTool.error.code, -32602);
  const parse = await fetch(`${base}${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: "{nope" });
  assert.equal(parse.status, 400);
  const old = await (await post(path, { jsonrpc: "2.0", id: 9, method: "initialize", params: { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "x", version: "1" } } })).json();
  assert.equal(old.result.protocolVersion, "2024-11-05");
  const ping = await (await post(path, { jsonrpc: "2.0", id: 10, method: "ping" })).json();
  assert.deepEqual(ping.result, {});
  await a.client.close();
});

test("the hub has no tool that sends, posts or reaches outside", async () => {
  const a = await newAgent("Audit");
  const { tools } = await a.client.listTools();
  for (const t of tools) {
    assert.doesNotMatch(t.name, /send|email|sms|http|webhook|publish|purchase|buy|delete/i, t.name);
    assert.equal(t.annotations.openWorldHint, false, t.name);
    assert.equal(t.annotations.destructiveHint, false, t.name);
  }
  await a.client.close();
});

test("the Home Base link acts as the owner, and dies when replaced or removed", async () => {
  const a = await newAgent("Homer");
  const b = await newAgent("Guest");
  assert.equal((await api("GET", "/api/state")).data.home_link.made_at, null);
  const made = await api("POST", "/api/home-link", {});
  assert.match(made.data.url, /\/mcp\/[A-Za-z0-9_-]{40,}$/);
  const home = await connect(made.data.url);
  assert.match(home.getInstructions(), /done as Josh/);
  const names = (await home.listTools()).tools.map((t) => t.name).sort();
  assert.deepEqual(names, ["hub_activity", "hub_create_note", "hub_edit_note", "hub_overview", "hub_post_message", "hub_read_note", "hub_resolve_tag"]);
  assert.ok((await api("GET", "/api/state")).data.home_link.last_seen_at > 0);

  // Create, tag, and see the agent pick it up.
  const note = await call(home, "hub_create_note", { title: "From Home Base narwhal", body: "Draft me a plan." });
  const id = note.value.note_id;
  const sent = await call(home, "hub_post_message", { note_id: id, text: "Take this one.", tag: [a.name] });
  assert.equal(sent.value.tagged[0].status, "open");
  const inbox = await call(a.client, "check_in");
  assert.equal(inbox.value.tagged_for_you[0].from_is_owner, true);

  // The agent answers and asks to bring another agent in: Home Base sees both and can allow it.
  await call(a.client, "post_message", { note_id: id, text: "@Josh which week?", tag: [b.name], done_tag_ids: [inbox.value.tagged_for_you[0].tag_id] });
  const over = await call(home, "hub_overview");
  const ask = over.value.waiting.asks.find((t) => t.note_id === id);
  const share = over.value.waiting.sharing.find((t) => t.note_id === id);
  assert.equal(ask.from, a.name);
  assert.equal(share.to, b.name);
  assert.equal(over.value.notes.find((n) => n.id === id).open_for_you, 1);
  assert.equal(over.value.agents.find((x) => x.id === a.id).state, "connected");
  assert.equal((await call(home, "hub_resolve_tag", { tag_id: share.tag_id, action: "approve" })).value.status, "open");
  assert.equal((await call(b.client, "read_note", { note_id: id })).isError, false);
  assert.equal((await call(home, "hub_resolve_tag", { tag_id: ask.tag_id, action: "done" })).value.status, "done");

  const read = await call(home, "hub_read_note", { note_id: id });
  assert.equal(read.value.messages.length, 2);
  assert.equal(read.value.messages[0].from, "Josh");
  assert.deepEqual([...read.value.on_note].sort(), [a.id, b.id].sort());
  await call(home, "hub_edit_note", { note_id: id, body: "Edited from Home Base." });
  assert.equal((await api("GET", `/api/notes/${id}/versions`)).data.versions.length, 1);

  // The log says which actions came through the link.
  const log = (await call(home, "hub_activity", { limit: 30 })).value.events.map((e) => e.what).join("\n");
  assert.match(log, /narwhal.*\(from Home Base\)/);

  // It cannot reach agent tools, and agents cannot reach its tools.
  assert.equal((await home.callTool({ name: "check_in", arguments: {} }).catch((e) => ({ failed: e.code }))).failed, -32602);
  assert.equal((await a.client.callTool({ name: "hub_overview", arguments: {} }).catch((e) => ({ failed: e.code }))).failed, -32602);

  const rpc = (url) => post(new URL(url).pathname, { jsonrpc: "2.0", id: 1, method: "tools/list" });
  const fresh = await api("POST", "/api/home-link", {});
  assert.equal((await rpc(made.data.url)).status, 404, "old link dies when replaced");
  assert.equal((await rpc(fresh.data.url)).status, 200);
  assert.equal((await api("DELETE", "/api/home-link")).data.home_link.made_at, null);
  assert.equal((await rpc(fresh.data.url)).status, 404, "removed");
  for (const c of [home, a.client, b.client]) await c.close();
});

test("too many wrong passphrases locks sign-in for a while", async () => {
  let last = 0;
  for (let i = 0; i < 12; i++) last = (await post("/api/login", { key: `wrong-${i}` })).status;
  assert.equal(last, 429);
  assert.equal((await post("/api/login", { key })).status, 429, "even the right one waits");
});
