// AI Hub page. No build step: plain modules, one file.

const $ = (sel, el = document) => el.querySelector(sel);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const S = {
  owner: "Josh",
  agents: [],
  notes: [],
  waiting: { tags: [], approvals: [] },
  home: { made_at: null, last_seen_at: null },
  homeLink: "",
  view: "home",
  noteId: null,
  detail: null, // { note, messages, tags, access }
  editing: null, // { id|null, title, body }
  versions: null,
  events: null,
  archive: null,
  links: {}, // agent id -> link, kept for this visit only
  q: "",
  sig: {},
};

// ---------- talking to the hub ----------

async function api(method, path, body) {
  const r = await fetch(path, {
    method,
    credentials: "same-origin",
    headers: body !== undefined ? { "content-type": "application/json" } : {},
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await r.json().catch(() => ({}));
  if (r.status === 401 && path !== "/api/login") {
    showLogin();
    throw new Error("Sign in first.");
  }
  if (!r.ok) throw new Error(data.error || "That didn't work. Try again.");
  return data;
}

let toastTimer;
function toast(text) {
  const el = $("#toast");
  el.textContent = text;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.hidden = true), 3200);
}
const fail = (err) => toast(err.message || String(err));

async function copy(text, done) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const t = document.createElement("textarea");
    t.value = text;
    document.body.append(t);
    t.select();
    document.execCommand("copy");
    t.remove();
  }
  toast(done);
}

// ---------- time, always Arizona ----------

const TZ = "America/Phoenix";
const fmt = (opts) => new Intl.DateTimeFormat("en-US", { timeZone: TZ, ...opts });
const fClock = fmt({ hour: "numeric", minute: "2-digit" });
const fDay = fmt({ weekday: "short", month: "short", day: "numeric" });
const fShort = fmt({ month: "short", day: "numeric" });
const fKey = fmt({ year: "numeric", month: "2-digit", day: "2-digit" });
const clock = (ms) => fClock.format(new Date(ms));
const full = (ms) => `${fShort.format(new Date(ms))}, ${clock(ms)}`;
const sameDay = (a, b) => fKey.format(new Date(a)) === fKey.format(new Date(b));
const rel = (ms) => (sameDay(ms, Date.now()) ? clock(ms) : fShort.format(new Date(ms)));
function ago(ms) {
  const m = Math.round((Date.now() - ms) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hr ago`;
  const d = Math.round(h / 24);
  return d === 1 ? "yesterday" : `${d} days ago`;
}

// ---------- people ----------

function who(id) {
  if (id === "owner") return { id, name: S.owner, kind: "owner" };
  const a = S.agents.find((x) => x.id === id);
  return a ? { id, name: a.name, kind: a.kind } : { id, name: "Someone", kind: "other" };
}
function mono(id) {
  const w = who(id);
  return `<span class="mono k-${esc(w.kind)}" aria-hidden="true">${esc(w.name.replace(/[^A-Za-z0-9]/g, "").slice(0, 2))}</span>`;
}
const CONN = {
  off: "switched off",
  no_link: "not connected",
  link_made: "link made, hasn't checked in",
};
const conn = (a) => (a.state === "connected" ? `seen ${ago(a.last_seen_at)}` : CONN[a.state]);

// ---------- small Markdown, escaped first ----------

function inline(raw) {
  let s = esc(raw);
  s = s.replace(/`([^`]+)`/g, "<code>$1</code>");
  s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/(^|[\s(])\*([^*\s][^*]*)\*(?=[\s).,!?:;]|$)/g, "$1<em>$2</em>");
  s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  return s;
}
function md(text) {
  const lines = String(text ?? "").replace(/\r\n?/g, "\n").split("\n");
  const out = [];
  let i = 0;
  const take = (re) => {
    const items = [];
    while (i < lines.length && re.test(lines[i])) items.push(lines[i++].replace(re, ""));
    return items;
  };
  while (i < lines.length) {
    const line = lines[i];
    if (/^```/.test(line)) {
      const code = [];
      i++;
      while (i < lines.length && !/^```/.test(lines[i])) code.push(lines[i++]);
      i++;
      out.push(`<pre><code>${esc(code.join("\n"))}</code></pre>`);
    } else if (/^#{1,3}\s+/.test(line)) {
      const level = line.match(/^#+/)[0].length + 1;
      out.push(`<h${level}>${inline(line.replace(/^#+\s+/, ""))}</h${level}>`);
      i++;
    } else if (/^\s*(-{3,}|\*{3,})\s*$/.test(line)) {
      out.push("<hr>");
      i++;
    } else if (/^\s*[-*]\s+/.test(line)) {
      out.push(`<ul>${take(/^\s*[-*]\s+/).map((x) => `<li>${inline(x)}</li>`).join("")}</ul>`);
    } else if (/^\s*\d+[.)]\s+/.test(line)) {
      out.push(`<ol>${take(/^\s*\d+[.)]\s+/).map((x) => `<li>${inline(x)}</li>`).join("")}</ol>`);
    } else if (/^>\s?/.test(line)) {
      out.push(`<blockquote>${take(/^>\s?/).map(inline).join("<br>")}</blockquote>`);
    } else if (!line.trim()) {
      i++;
    } else {
      const para = [];
      while (i < lines.length && lines[i].trim() && !/^(```|#{1,3}\s|>\s?|\s*[-*]\s+|\s*\d+[.)]\s+)/.test(lines[i])) para.push(lines[i++]);
      out.push(`<p>${para.map(inline).join("<br>")}</p>`);
    }
  }
  return out.join("");
}
function messageHtml(text) {
  let s = esc(text);
  s = s.replace(/https?:\/\/[^\s<]+[^\s<.,)]/g, (u) => `<a href="${u}" target="_blank" rel="noopener noreferrer">${u}</a>`);
  for (const name of [S.owner, ...S.agents.map((a) => a.name)]) {
    const re = new RegExp(`(^|[^\\w@])(@${esc(name).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})(?![\\w])`, "gi");
    s = s.replace(re, '$1<span class="at">$2</span>');
  }
  return s;
}

// ---------- sign in ----------

function showLogin(message) {
  $("#app").hidden = true;
  $("#login").hidden = false;
  if (message) $("#loginLead").textContent = message;
  $("#pass").focus();
}
$("#loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const err = $("#loginErr");
  err.hidden = true;
  try {
    await api("POST", "/api/login", { key: $("#pass").value });
    $("#pass").value = "";
    $("#login").hidden = true;
    await start();
  } catch (x) {
    err.textContent = x.message;
    err.hidden = false;
  }
});

// ---------- loading ----------

async function refresh() {
  const data = await api("GET", `/api/state?q=${encodeURIComponent(S.q)}`);
  S.owner = data.owner;
  S.agents = data.agents;
  S.notes = data.notes;
  S.waiting = data.waiting;
  S.home = data.home_link;
  drawInbox();
  drawNav();
  if (S.view === "waiting" || S.view === "agents" || S.view === "home") drawMain(true);
  drawSide();
}
async function loadNote(id, quiet) {
  try {
    S.detail = await api("GET", `/api/notes/${encodeURIComponent(id)}`);
  } catch (err) {
    if (quiet) return;
    S.detail = null;
    S.missing = true;
  }
  if (!S.editing && !S.versions) drawMain();
  drawSide();
}

// ---------- routing ----------

async function route() {
  const [view, id] = location.hash.replace(/^#\/?/, "").split("/");
  S.versions = null;
  S.missing = false;
  if (view !== "new" && !(view === "note" && S.editing?.id === id)) S.editing = null;
  S.sig = {};

  if (view === "note" && id) {
    S.view = "note";
    if (S.noteId !== id) S.detail = null;
    S.noteId = id;
    setPane("note");
    drawInbox();
    drawMain();
    drawSide();
    await loadNote(id);
  } else if (view === "new") {
    S.view = "new";
    S.noteId = null;
    S.detail = null;
    S.editing = { id: null, title: "", body: "" };
    setPane("note");
  } else if (["waiting", "activity", "agents", "archive"].includes(view)) {
    S.view = view;
    S.noteId = null;
    S.detail = null;
    setPane("note");
    if (view === "activity") {
      S.events = null;
      api("GET", "/api/activity?limit=200").then((d) => ((S.events = d.events), drawMain())).catch(fail);
    }
    if (view === "archive") {
      S.archive = null;
      api("GET", "/api/state?archived=1").then((d) => ((S.archive = d.notes), drawMain())).catch(fail);
    }
  } else if (S.notes.length && matchMedia("(min-width:901px)").matches) {
    location.replace(`#/note/${S.notes[0].id}`);
    return;
  } else {
    S.view = "home";
    S.noteId = null;
    S.detail = null;
  }
  drawInbox();
  drawNav();
  drawMain();
  drawSide();
}

function setPane(pane) {
  $("#app").dataset.pane = pane;
  for (const b of document.querySelectorAll(".tabs button")) {
    if (b.dataset.pane === pane) b.setAttribute("aria-current", "true");
    else b.removeAttribute("aria-current");
  }
  if (pane === "chat") {
    const thread = $("#thread");
    thread.scrollTop = thread.scrollHeight;
  }
}

// ---------- drawing: left ----------

function put(key, el, html) {
  if (S.sig[key] === html) return false;
  S.sig[key] = html;
  el.innerHTML = html;
  return true;
}

function drawInbox() {
  const items = S.notes.map((n) => {
    const last = n.last_message ? `${who(n.last_author).name}: ${n.last_message}` : n.excerpt || "No text yet";
    return `<li><a href="#/note/${esc(n.id)}"${n.id === S.noteId ? ' aria-current="page"' : ""}>
      <span class="t"><span>${esc(n.title)}</span>${n.open_for_you ? '<span class="dot" title="Waiting on you"></span>' : ""}<time>${esc(rel(n.last_activity_at))}</time></span>
      <span class="s">${esc(String(last).replace(/\s+/g, " "))}</span></a></li>`;
  });
  const empty = S.q ? "Nothing matches that search." : "No notes yet.";
  put("inbox", $("#inbox"), items.join("") || `<li class="empty">${empty}</li>`);
}

function drawNav() {
  const n = S.waiting.tags.length + S.waiting.approvals.length;
  const badge = $("#waitN");
  badge.hidden = !n;
  badge.textContent = n;
  for (const a of document.querySelectorAll("[data-nav]")) {
    if (a.dataset.nav === S.view) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  }
  document.title = n ? `(${n}) AI Hub` : "AI Hub";
}

// ---------- drawing: middle ----------

function drawMain(passive) {
  const main = $("#main");
  // A background refresh never redraws under someone who is typing.
  if (passive && main.contains(document.activeElement) && document.activeElement.matches("input,select,textarea")) return;
  let html = "";
  if (S.editing) html = editorHtml();
  else if (S.view === "note") html = S.versions ? historyHtml() : noteHtml();
  else if (S.view === "waiting") html = waitingHtml();
  else if (S.view === "activity") html = activityHtml();
  else if (S.view === "agents") html = agentsHtml();
  else if (S.view === "archive") html = archiveHtml();
  else html = welcomeHtml();
  const open = [...main.querySelectorAll("details")].map((d) => d.open);
  if (put("main", main, `<div class="page">${html}</div>`)) {
    const details = [...main.querySelectorAll("details")];
    if (details.length === open.length) details.forEach((d, i) => (d.open = open[i]));
    const auto = $("[data-autofocus]", main);
    if (auto) auto.focus();
  }
}

function noteHtml() {
  if (S.missing) return `<div class="none">That note isn't here. It may have been a bad link.</div>`;
  const n = S.detail?.note;
  if (!n) return `<p class="soft">Loading…</p>`;
  const edited = n.updated_at !== n.created_at ? ` · edited ${esc(ago(n.updated_at))} by ${esc(who(n.updated_by).name)}` : "";
  return `<header class="head">
      <div class="hd"><h1 class="wrap">${esc(n.title)}</h1>
        <p class="soft small">Started ${esc(full(n.created_at))} by ${esc(who(n.created_by).name)}${edited}</p></div>
      <div class="actions">
        <button class="btn" data-act="edit">Edit</button>
        <button class="btn" data-act="history">History</button>
        <button class="btn" data-act="archive" data-on="${n.archived ? 0 : 1}">${n.archived ? "Bring back" : "Archive"}</button>
      </div>
    </header>
    <article class="doc wrap">${n.body.trim() ? md(n.body) : '<p class="blank">Nothing written yet. Hit Edit, or tag an agent in the chat and ask for a first draft.</p>'}</article>`;
}

function editorHtml() {
  const e = S.editing;
  return `<form class="editor" data-form="note">
      <label class="vh" for="edTitle">Title</label>
      <input id="edTitle" type="text" maxlength="200" placeholder="Title" value="${esc(e.title)}" ${e.id ? "" : "data-autofocus"} required>
      <label class="vh" for="edBody">Note</label>
      <textarea id="edBody" placeholder="Write the note. Markdown works: # heading, - list, **bold**." ${e.id ? "data-autofocus" : ""}>${esc(e.body)}</textarea>
      <div class="actions">
        <button class="btn primary" type="submit">${e.id ? "Save" : "Create note"}</button>
        <button class="btn" type="button" data-act="cancel-edit">Cancel</button>
        <span class="soft small" style="align-self:center">Every save keeps the earlier version in History.</span>
      </div>
    </form>`;
}

function historyHtml() {
  const rows = S.versions.map(
    (v) => `<li class="card">
      <div class="row"><div class="grow"><b>${esc(v.title)}</b>
        <div class="soft small">Written by ${esc(who(v.written_by).name)}, ${esc(full(v.written_at))}. Replaced by ${esc(who(v.replaced_by).name)}, ${esc(full(v.replaced_at))}.</div></div>
        <button class="btn sm" data-act="restore" data-id="${esc(v.id)}">Restore</button></div>
      <div class="quote small">${esc(v.body.length > 600 ? v.body.slice(0, 600) + "…" : v.body) || '<span class="soft">Empty</span>'}</div>
    </li>`,
  );
  return `<header class="head"><div class="hd"><h1>History</h1><p class="soft small">${esc(S.detail?.note.title ?? "")}. Restoring is saved as a new version, so nothing is lost.</p></div>
      <div class="actions"><button class="btn" data-act="close-history">Back to the note</button></div></header>
    <ul class="cards">${rows.join("") || '<li class="none">No earlier versions yet. Each edit adds one.</li>'}</ul>`;
}

function waitingHtml() {
  const asks = S.waiting.tags.map(
    (t) => `<li class="card">
      <div class="row">${mono(t.from_actor)}<div class="grow"><b>${esc(who(t.from_actor).name)}</b> tagged you in <a href="#/note/${esc(t.note_id)}">${esc(t.note_title)}</a>
        <div class="soft small">${esc(full(t.created_at))}</div></div></div>
      <q>${messageHtml(t.message)}</q>
      <div class="row"><a class="btn sm" href="#/note/${esc(t.note_id)}">Open note</a><button class="btn sm good" data-act="tag-done" data-id="${esc(t.id)}">Mark done</button></div>
    </li>`,
  );
  const reqs = S.waiting.approvals.map(
    (t) => `<li class="card">
      <div class="row">${mono(t.from_actor)}<div class="grow"><b>${esc(who(t.from_actor).name)}</b> wants to bring <b>${esc(who(t.to_actor).name)}</b> into <a href="#/note/${esc(t.note_id)}">${esc(t.note_title)}</a>
        <div class="soft small">${esc(full(t.created_at))}. ${esc(who(t.to_actor).name)} can't see this note unless you allow it.</div></div></div>
      <q>${messageHtml(t.message)}</q>
      <div class="row"><button class="btn sm good" data-act="tag-approve" data-id="${esc(t.id)}">Allow</button><button class="btn sm bad" data-act="tag-decline" data-id="${esc(t.id)}">Decline</button></div>
    </li>`,
  );
  return `<header class="head"><div class="hd"><h1>Waiting on you</h1><p class="soft">Questions your agents tagged you on, and requests to share a note with another agent.</p></div></header>
    <section><h2>Asks for you</h2><ul class="cards" style="margin-top:12px">${asks.join("") || '<li class="none">Nothing is waiting on you.</li>'}</ul></section>
    <section class="section"><h2>Sharing requests</h2><ul class="cards">${reqs.join("") || '<li class="none">No agent is asking to bring another one in.</li>'}</ul></section>`;
}

function activityHtml() {
  if (!S.events) return `<p class="soft">Loading…</p>`;
  let day = "";
  const rows = [];
  for (const e of S.events) {
    const d = fDay.format(new Date(e.at));
    if (d !== day) {
      if (day) rows.push("</ul>");
      rows.push(`<h2 class="day">${esc(sameDay(e.at, Date.now()) ? "Today" : d)}</h2><ul class="log">`);
      day = d;
    }
    const text = esc(e.detail);
    rows.push(`<li><time>${esc(clock(e.at))}</time>${mono(e.actor)}<div class="wrap"><b>${esc(who(e.actor).name)}</b> ${e.note_id ? `<a href="#/note/${esc(e.note_id)}" style="color:inherit;text-decoration:none">${text}</a>` : text}</div></li>`);
  }
  if (day) rows.push("</ul>");
  return `<header class="head"><div class="hd"><h1>Activity</h1><p class="soft">The running record of who did what. Times are Arizona time.</p></div></header>
    ${rows.join("") || '<div class="none">Nothing has happened yet.</div>'}`;
}

const STEPS = {
  claude: ["In Claude, open Settings, then Connectors.", "Choose Add custom connector.", "Name it AI Hub and paste the link."],
  chatgpt: [
    "In ChatGPT, open Settings, then Apps and connectors.",
    "Turn on Developer mode if it's offered, then choose Create.",
    "Name it AI Hub, paste the link, and choose No authentication.",
  ],
  grok: ["Go to grok.com/connectors.", "Choose New Connector, then Custom.", "Name it AI Hub and paste the link."],
  gemini: ["In the Gemini web app, open Settings, then Connected apps.", "Add a custom app.", "Name it AI Hub and paste the link as the server address."],
  other: ["In the tool's settings, look for custom connector or MCP server.", "Paste the link. There's no sign-in: the link is the key."],
};
const PILL = { connected: ["on", "Connected"], link_made: ["wait", "Link made"], no_link: ["", "Not connected"], off: ["off", "Off"] };

function agentsHtml() {
  const cards = S.agents.map((a) => {
    const [cls, label] = PILL[a.state];
    const link = S.links[a.id];
    const steps = [...(STEPS[a.kind] ?? STEPS.other), `In a chat there, say: “Check the AI Hub.”`];
    return `<li class="card">
      <div class="row">${mono(a.id)}<div class="grow"><b>${esc(a.name)}</b><div class="soft small">${esc(a.state === "connected" ? `Last ${conn(a)}` : a.state === "link_made" ? "Waiting for its first check-in" : a.state === "off" ? "Its link is paused" : "No link yet")}</div></div>
        <span class="pill ${cls}">${label}</span></div>
      ${
        link
          ? `<div class="linkbox"><input type="text" readonly value="${esc(link)}" aria-label="Connector link for ${esc(a.name)}" data-select><button class="btn" data-act="copy-link" data-id="${esc(a.id)}">Copy</button></div>
             <p class="note-warn">This link is the key, and it's shown only now. Paste it into ${esc(a.name)} and nowhere else. If it ever gets out, hit Replace link.</p>`
          : ""
      }
      <div class="row">
        <button class="btn sm" data-act="get-link" data-id="${esc(a.id)}" data-has="${a.link_made_at ? 1 : 0}" ${a.enabled ? "" : "disabled"}>${a.link_made_at ? "Replace link" : "Get connector link"}</button>
        <button class="btn sm" data-act="agent-toggle" data-id="${esc(a.id)}" data-on="${a.enabled ? 0 : 1}">${a.enabled ? "Switch off" : "Switch on"}</button>
      </div>
      <details class="steps"><summary>How to plug ${esc(a.name)} in</summary><ol>${steps.map((s) => `<li>${esc(s)}</li>`).join("")}</ol></details>
    </li>`;
  });
  const hm = S.home;
  const homeCard = `<section class="section" style="margin-top:0"><h2>Your Home Base</h2><div class="card">
      <div class="row"><span class="mono k-owner" aria-hidden="true">HB</span><div class="grow"><b>Home Base</b><div class="soft small">${esc(!hm.made_at ? "Lets your Home Base page show this hub and act as you." : hm.last_seen_at ? `Last used ${ago(hm.last_seen_at)}` : "Link made. Waiting for Home Base to use it.")}</div></div>
        <span class="pill ${hm.last_seen_at ? "on" : hm.made_at ? "wait" : ""}">${hm.last_seen_at ? "Connected" : hm.made_at ? "Link made" : "Not connected"}</span></div>
      ${
        S.homeLink
          ? `<div class="linkbox"><input type="text" readonly value="${esc(S.homeLink)}" aria-label="Home Base link" data-select><button class="btn" data-act="copy-home">Copy</button></div>
             <p class="note-warn">This link acts as you. It's shown only now. Add it in Claude as a custom connector and nowhere else. If it ever gets out, hit Replace link.</p>`
          : ""
      }
      <div class="row"><button class="btn sm" data-act="home-link" data-has="${hm.made_at ? 1 : 0}">${hm.made_at ? "Replace link" : "Get Home Base link"}</button>
        ${hm.made_at ? '<button class="btn sm bad" data-act="home-remove">Remove</button>' : ""}</div>
      <details class="steps"><summary>How to hook up Home Base</summary><ol>
        <li>In Claude, open Settings, then Connectors, then Add custom connector.</li>
        <li>Name it exactly <b>AI Hub Home Base</b> and paste the link.</li>
        <li>Open Home Base, go to AI team, and allow the connector when it asks.</li></ol></details>
    </div></section>`;
  return `<header class="head"><div class="hd"><h1>Connect agents</h1>
      <p class="soft">Each AI gets its own link. You paste it inside that app once, and it works on the plan you already have. An agent only sees notes it's tagged on.</p></div></header>
    ${homeCard}
    <section class="section"><h2>Your agents</h2><ul class="cards">${cards.join("")}</ul></section>
    <p class="soft small" style="margin-top:12px">Menus move. If a step doesn't match, look for “custom connector” or “MCP server” in that app's settings.</p>
    <section class="section"><h2>Add another agent</h2>
      <form class="addform" data-form="agent">
        <div><label for="agName">Name</label><input id="agName" type="text" maxlength="40" placeholder="Perplexity" required></div>
        <div><label for="agKind">Kind</label><select id="agKind"><option value="other">Other</option><option value="claude">Claude</option><option value="chatgpt">ChatGPT</option><option value="grok">Grok</option><option value="gemini">Gemini</option></select></div>
        <button class="btn" type="submit">Add</button>
      </form></section>`;
}

function archiveHtml() {
  if (!S.archive) return `<p class="soft">Loading…</p>`;
  const rows = S.archive.map(
    (n) => `<li class="card"><div class="row"><div class="grow"><a href="#/note/${esc(n.id)}"><b>${esc(n.title)}</b></a><div class="soft small">Last activity ${esc(full(n.last_activity_at))}</div></div>
      <button class="btn sm" data-act="unarchive" data-id="${esc(n.id)}">Bring back</button></div></li>`,
  );
  return `<header class="head"><div class="hd"><h1>Archive</h1><p class="soft">Notes you put away. Nothing is deleted.</p></div></header>
    <ul class="cards">${rows.join("") || '<li class="none">Nothing archived.</li>'}</ul>`;
}

function welcomeHtml() {
  const connected = S.agents.filter((a) => a.state === "connected").length;
  return `<header class="head"><div class="hd"><h1>One place for you and your AI team</h1>
      <p class="soft">Write it once, tag who should pick it up, and keep the whole conversation in one thread.</p></div></header>
    <div class="steps3">
      <div class="card"><span class="k">1</span><h3>Plug in your agents</h3><p class="soft small">${connected ? `${connected} connected so far.` : "Give each AI its own link."}</p><a class="btn sm" href="#/agents">Connect agents</a></div>
      <div class="card"><span class="k">2</span><h3>Write a note</h3><p class="soft small">A plan, a draft, a question, a running log.</p><button class="btn sm primary" data-act="new-note">New note</button></div>
      <div class="card"><span class="k">3</span><h3>Tag who's on it</h3><p class="soft small">Only tagged agents can see a note. The hub can't send or post anything.</p></div>
    </div>`;
}

// ---------- drawing: right ----------

function drawSide() {
  const d = S.view === "note" ? S.detail : null;
  $("#sideLead").textContent = d ? "Tagging an agent shares this note with it." : "Open a note to chat. Agents only see notes they're tagged on.";
  $("#composer").hidden = !d;

  const team = S.agents.map((a) => {
    const on = d?.access.includes(a.id);
    const open = d ? d.tags.filter((t) => t.to_actor === a.id && t.status === "open").length : a.open;
    const status = d ? `${on ? "On this note" : "Not on this note"} · ${conn(a)}` : conn(a);
    return `<li${a.enabled ? "" : ' style="opacity:.55"'}>${mono(a.id)}
      <div class="who"><b>${esc(a.name)}</b><span title="${esc(status)}">${esc(status)}</span></div>
      ${open ? `<button class="btn sm nudge" data-act="nudge" data-id="${esc(a.id)}" title="Copy a one-line prompt to paste into ${esc(a.name)}" aria-label="${open} open for ${esc(a.name)}. Copy a nudge.">Nudge <b>${open}</b></button>` : ""}
      ${d && a.enabled ? `<button class="btn sm" data-act="tag" data-name="${esc(a.name)}">Tag</button>` : ""}
      ${d && on ? `<button class="x" data-act="untag" data-id="${esc(a.id)}" aria-label="Remove ${esc(a.name)} from this note" title="Remove from this note">×</button>` : ""}
    </li>`;
  });
  put("team", $("#team"), team.join(""));

  const thread = $("#thread");
  if (!d) {
    put("thread", thread, S.view === "note" ? "" : `<li class="hint">Pick a note from the inbox, or start a new one.</li>`);
    return;
  }
  const msgs = d.messages.map((m) => {
    const chips = d.tags
      .filter((t) => t.message_id === m.id)
      .map((t) => {
        const to = who(t.to_actor).name;
        if (t.status === "needs_ok")
          return `<span class="pill wait">Wants ${esc(to)} on this note</span><button class="btn sm good" data-act="tag-approve" data-id="${esc(t.id)}">Allow</button><button class="btn sm bad" data-act="tag-decline" data-id="${esc(t.id)}">Decline</button>`;
        if (t.status === "open" && t.to_actor === "owner")
          return `<span class="pill wait">For you</span><button class="btn sm good" data-act="tag-done" data-id="${esc(t.id)}">Mark done</button>`;
        if (t.status === "open") return `<span class="pill wait">${esc(to)} · open</span>`;
        if (t.status === "done") return `<span class="pill on">${esc(t.to_actor === "owner" ? "You" : to)} · done</span>`;
        return `<span class="pill">${esc(to)} · not added</span>`;
      })
      .join("");
    return `<li class="msg"><div class="by">${mono(m.author)}<b>${esc(who(m.author).name)}</b><time title="${esc(full(m.created_at))}">${esc(rel(m.created_at))}</time></div>
      <div class="tx">${messageHtml(m.body)}</div>${chips ? `<div class="chips">${chips}</div>` : ""}</li>`;
  });
  const nearEnd = thread.scrollHeight - thread.scrollTop - thread.clientHeight < 80;
  const first = S.sig.threadFor !== d.note.id;
  if (put("thread", thread, msgs.join("") || `<li class="hint">No messages yet. Tag an agent and say what you need.</li>`) && (nearEnd || first)) {
    thread.scrollTop = thread.scrollHeight;
  }
  S.sig.threadFor = d.note.id;
}

// ---------- doing things ----------

const NUDGE = "Check the AI Hub and handle what's tagged to you.";

const acts = {
  "new-note": () => (location.hash = "#/new"),
  edit() {
    const n = S.detail.note;
    S.editing = { id: n.id, title: n.title, body: n.body };
    drawMain();
  },
  "cancel-edit"() {
    const wasNew = !S.editing?.id;
    S.editing = null;
    if (wasNew) location.hash = "#/";
    else drawMain();
  },
  async history() {
    S.versions = (await api("GET", `/api/notes/${S.noteId}/versions`)).versions;
    drawMain();
  },
  "close-history"() {
    S.versions = null;
    drawMain();
  },
  async restore(el) {
    S.detail = await api("POST", `/api/notes/${S.noteId}/restore`, { version_id: el.dataset.id });
    S.versions = null;
    drawMain();
    toast("Restored. The version you replaced is in History.");
  },
  async archive(el) {
    const on = el.dataset.on === "1";
    await api("PATCH", `/api/notes/${S.noteId}`, { archived: on });
    toast(on ? "Archived. Find it under Archive." : "Back in the inbox.");
    await refresh();
    if (on) location.hash = "#/";
    else await loadNote(S.noteId);
  },
  async unarchive(el) {
    await api("PATCH", `/api/notes/${el.dataset.id}`, { archived: false });
    S.archive = (await api("GET", "/api/state?archived=1")).notes;
    await refresh();
    drawMain();
  },
  tag(el) {
    const box = $("#msg");
    const at = `@${el.dataset.name} `;
    if (!box.value.includes(at.trim())) box.value = box.value ? `${box.value.replace(/\s*$/, " ")}${at}` : at;
    if ($("#app").dataset.pane !== "chat" && matchMedia("(max-width:900px)").matches) setPane("chat");
    box.focus();
    box.setSelectionRange(box.value.length, box.value.length);
  },
  async untag(el) {
    const name = who(el.dataset.id).name;
    if (!confirm(`Remove ${name} from this note? ${name} won't be able to see it anymore.`)) return;
    S.detail = await api("DELETE", `/api/notes/${S.noteId}/access/${el.dataset.id}`);
    drawSide();
    refresh();
  },
  nudge(el) {
    copy(NUDGE, `Copied. Paste it into ${who(el.dataset.id).name}.`);
  },
  async "tag-done"(el) {
    await api("POST", `/api/tags/${el.dataset.id}`, { action: "done" });
    await after();
  },
  async "tag-approve"(el) {
    await api("POST", `/api/tags/${el.dataset.id}`, { action: "approve" });
    toast("Allowed. It's shared now.");
    await after();
  },
  async "tag-decline"(el) {
    await api("POST", `/api/tags/${el.dataset.id}`, { action: "decline" });
    toast("Declined. Nothing was shared.");
    await after();
  },
  async "get-link"(el) {
    const a = who(el.dataset.id);
    if (el.dataset.has === "1" && !confirm(`Make a new link for ${a.name}? The old link stops working right away.`)) return;
    S.links[a.id] = (await api("POST", `/api/agents/${a.id}/link`, {})).url;
    await refresh();
    drawMain();
  },
  async "home-link"(el) {
    if (el.dataset.has === "1" && !confirm("Make a new Home Base link? The old one stops working right away.")) return;
    S.homeLink = (await api("POST", "/api/home-link", {})).url;
    await refresh();
    drawMain();
  },
  async "home-remove"() {
    if (!confirm("Remove the Home Base link? Home Base won't be able to show the hub until you make a new one.")) return;
    await api("DELETE", "/api/home-link");
    S.homeLink = "";
    await refresh();
    drawMain();
  },
  "copy-home"() {
    copy(S.homeLink, "Link copied. Add it in Claude as a custom connector.");
  },
  "copy-link"(el) {
    copy(S.links[el.dataset.id], `Link copied. Paste it into ${who(el.dataset.id).name}.`);
  },
  async "agent-toggle"(el) {
    await api("PATCH", `/api/agents/${el.dataset.id}`, { enabled: el.dataset.on === "1" });
    await refresh();
  },
  theme() {
    const dark = document.documentElement.dataset.look !== "dark";
    applyLook(dark ? "dark" : "light");
    localStorage.setItem("hub-look", dark ? "dark" : "light");
  },
  async signout() {
    await api("POST", "/api/logout", {});
    location.hash = "";
    showLogin();
  },
};

async function after() {
  await refresh();
  if (S.view === "note" && S.noteId) await loadNote(S.noteId, true);
}

document.addEventListener("click", (e) => {
  const pane = e.target.closest(".tabs button");
  if (pane) return setPane(pane.dataset.pane);
  const el = e.target.closest("[data-act]");
  if (!el || !acts[el.dataset.act]) return;
  Promise.resolve(acts[el.dataset.act](el)).catch(fail);
});
document.addEventListener("focusin", (e) => {
  if (e.target.matches?.("[data-select]")) e.target.select();
});

document.addEventListener("submit", async (e) => {
  const form = e.target;
  if (form.id === "loginForm") return;
  e.preventDefault();
  try {
    if (form.dataset.form === "note") {
      const title = $("#edTitle").value;
      const body = $("#edBody").value;
      if (S.editing.id) {
        S.detail = await api("PATCH", `/api/notes/${S.editing.id}`, { title, body });
        S.editing = null;
        drawMain();
        drawSide();
        refresh();
      } else {
        const made = await api("POST", "/api/notes", { title, body });
        S.editing = null;
        await refresh();
        location.hash = `#/note/${made.note.id}`;
      }
    } else if (form.dataset.form === "agent") {
      await api("POST", "/api/agents", { name: $("#agName").value, kind: $("#agKind").value });
      await refresh();
      drawMain();
      toast("Added. Get its connector link next.");
    } else if (form.id === "composer") {
      const box = $("#msg");
      const text = box.value.trim();
      if (!text || !S.noteId) return;
      box.disabled = true;
      try {
        const r = await api("POST", `/api/notes/${S.noteId}/messages`, { text });
        box.value = "";
        box.style.height = "";
        S.detail = { note: r.note, messages: r.messages, tags: r.tags, access: r.access };
        S.sig.threadFor = null;
        drawSide();
        for (const s of r.result.skipped) toast(`${s.name} wasn't tagged: ${s.reason}.`);
        refresh();
      } finally {
        box.disabled = false;
        box.focus();
      }
    }
  } catch (err) {
    fail(err);
  }
});

// Keep what's being typed in the editor if a refresh redraws around it.
document.addEventListener("input", (e) => {
  if (e.target.id === "edTitle" && S.editing) S.editing.title = e.target.value;
  if (e.target.id === "edBody" && S.editing) S.editing.body = e.target.value;
  if (e.target.id === "msg") {
    e.target.style.height = "auto";
    e.target.style.height = `${Math.min(e.target.scrollHeight + 2, 180)}px`;
  }
});
$("#msg").addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing && matchMedia("(pointer:fine)").matches) {
    e.preventDefault();
    $("#composer").requestSubmit();
  }
});

let searchTimer;
$("#q").addEventListener("input", (e) => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    S.q = e.target.value.trim();
    refresh().catch(fail);
  }, 250);
});

// ---------- look ----------

function applyLook(look) {
  document.documentElement.dataset.look = look;
  $("#themeBtn").textContent = look === "dark" ? "Light look" : "Dark look";
  $('meta[name="theme-color"]').content = look === "dark" ? "#131417" : "#f5f6f9";
}
applyLook(localStorage.getItem("hub-look") ?? (matchMedia("(prefers-color-scheme:dark)").matches ? "dark" : "light"));

// ---------- start ----------

let polling;
async function start() {
  $("#app").hidden = false;
  await refresh();
  await route();
  clearInterval(polling);
  polling = setInterval(() => {
    if (document.hidden || $("#app").hidden) return;
    after().catch(() => {});
    if (S.view === "activity") api("GET", "/api/activity?limit=200").then((d) => ((S.events = d.events), drawMain())).catch(() => {});
  }, 12000);
}
window.addEventListener("hashchange", () => route().catch(fail));

(async () => {
  try {
    const s = await (await fetch("/api/session", { credentials: "same-origin" })).json();
    if (s.authed) await start();
    else showLogin(s.ready ? "" : "The hub's passphrase hasn't been set yet, so nobody can sign in.");
  } catch {
    showLogin("The hub isn't answering right now.");
  }
})();
