// ===== AI Hub panel: your shared notes and the thread with your AI team. =====
// Lives on Home Base's "AI team" page. It reaches the hub through the "AI Hub Home Base" connector,
// and uses Home Base's own helpers (h, panel, empty, rich, ago, copy, toast, draw, page, mcp).
const HUB_SERVER = "AI Hub Home Base";
const HUB_NUDGE = "Check the AI Hub and handle what's tagged to you.";
const HUB_APPS = {claude: "https://claude.ai/new", chatgpt: "https://chatgpt.com/", grok: "https://grok.com/", gemini: "https://gemini.google.com/app"};
const hubS = {state: "new", over: null, tried: 0, open: "", note: null, busy: "", say: "", msg: "", nt: "", nb: "", adding: false};

async function hubCall(tool, input) {
  const r = await mcp.callTool(HUB_SERVER, tool, input || {});
  let p = r?.payload;
  if (p == null) p = arr(r?.result?.content || r?.content).find(c => c?.type === "text")?.text;
  if (typeof p === "string") { try { p = JSON.parse(p) } catch { throw Object.assign(new Error(p.slice(0, 200)), {code: "tool_error"}) } }
  if (!p || typeof p !== "object") throw Object.assign(new Error("The hub sent back nothing readable."), {code: "unreadable"});
  return p;
}
async function hubLoad() {
  if (!mcp || hubS.busy === "load") return;
  hubS.busy = "load"; hubS.tried = Date.now();
  try {
    hubS.over = await hubCall("hub_overview", {});
    if (hubS.open) hubS.note = await hubCall("hub_read_note", {note_id: hubS.open});
    hubS.state = "ok"; hubS.say = "";
  } catch (e) {
    hubS.state = DENIED.includes(e?.code) ? "off" : "error"; hubS.say = str(e?.message).slice(0, 160);
    if (hubS.state === "off") { hubS.over = null; hubS.note = null; hubS.open = "" }
  }
  hubS.busy = ""; draw();
}
// One owner action at a time. Errors come back in plain words from the hub.
async function hubDo(key, fn, ok) {
  if (hubS.busy) return;
  hubS.busy = key; draw();
  try { await fn(); hubS.busy = ""; if (ok) toast(ok); await hubLoad() }
  catch (e) { hubS.busy = ""; toast(e?.code === "tool_error" && e?.message ? str(e.message).slice(0, 160) : "That didn't go through. Try again."); draw() }
}
const hubOpen = id => { hubS.open = id; hubS.note = null; hubS.msg = ""; draw(); hubLoad() };
const hubTagLabel = t => t.status === "needs_ok" ? ["Wants " + t.to + " on this note", "w"] : t.status === "open" ? [(t.to_id === "owner" ? "For you" : t.to + " is on it"), "w"] : t.status === "done" ? [(t.to_id === "owner" ? "You" : t.to) + ", done", "d"] : [t.to + ", not added", ""];

function hubPanels() {
  if (mcpState === "loading") return panel("AI Hub", null, empty("Loading…"));
  if (!mcp) return panel("AI Hub", null, empty("Your shared notes and team thread show when you open this in Claude, signed in as yourself."));
  if (hubS.state === "new" || (hubS.state !== "off" && Date.now() - hubS.tried > 20000)) hubLoad();
  const o = hubS.over;
  if (hubS.state === "off") return panel("AI Hub", null,
    h("p", {class: "small soft"}, "Not connected yet. Once it is, your shared notes and the thread with Claude, ChatGPT, Grok and the rest show right here."),
    h("ol", {class: "small", style: "margin:8px 0 0 22px;padding:0;display:grid;gap:4px;list-style:decimal"},
      h("li", {}, "In the AI Hub, open Connect agents and get the Home Base link."),
      h("li", {}, "In Claude, open Settings, Connectors, Add custom connector. Name it ", h("b", {}, HUB_SERVER), " and paste the link."),
      h("li", {}, "Come back here and tap Try again. Choose Allow when Claude asks.")),
    h("div", {class: "acts", style: "justify-content:flex-start;margin-top:10px"}, h("button", {class: "btn", "data-k": "hubtry", onclick: () => hubLoad()}, hubS.busy === "load" ? "Checking…" : "Try again")));
  if (!o) return panel("AI Hub", null, empty(hubS.state === "error" ? "The AI Hub didn't answer. Trying again on its own." : "Loading…"));

  const full = /^https:\/\//.test(str(o.hub_url)) ? h("a", {href: o.hub_url, target: "_blank", rel: "noopener", "data-k": "hubfull"}, "Open the full hub") : null;
  const team = h("div", {class: "hubteam"}, arr(o.agents).filter(a => a.state !== "off").map(a => {
    const url = HUB_APPS[a.kind], nudge = () => copy(HUB_NUDGE, "Copied. Paste it into " + a.name + ".");
    return h("span", {class: "hubchip" + (a.state === "connected" ? " on" : ""), title: a.state === "connected" ? "Connected" : "Not connected yet"}, h("i", {}), a.name,
      a.open > 0 && (url ? h("a", {href: url, target: "_blank", rel: "noopener", "data-k": "hubn" + a.id, onclick: nudge}, "Nudge " + a.open) : h("button", {"data-k": "hubn" + a.id, onclick: nudge}, "Nudge " + a.open)));
  }));
  const asks = arr(o.waiting?.asks), sharing = arr(o.waiting?.sharing);
  const waiting = asks.length + sharing.length ? h("ul", {class: "rows"},
    asks.map(t => h("li", {}, h("div", {class: "b wrap"}, h("b", {}, t.from + " tagged you in " + t.note_title), h("span", {class: "small soft", style: "white-space:pre-line"}, str(t.message).slice(0, 400))),
      h("div", {class: "acts"}, h("button", {class: "btn sm", "data-k": "hubo" + t.tag_id, onclick: () => hubOpen(t.note_id)}, "Open"),
        h("button", {class: "btn sm", "data-k": "hubd" + t.tag_id, onclick: () => hubDo("tag", () => hubCall("hub_resolve_tag", {tag_id: t.tag_id, action: "done"}), "Marked done")}, "Done")))),
    sharing.map(t => h("li", {}, h("div", {class: "b wrap"}, h("b", {}, t.from + " wants to bring " + t.to + " into " + t.note_title), h("span", {class: "small soft", style: "white-space:pre-line"}, t.to + " can't see this note unless you allow it. " + str(t.message).slice(0, 300))),
      h("div", {class: "acts"}, h("button", {class: "btn sm main", "data-k": "huba" + t.tag_id, onclick: () => hubDo("tag", () => hubCall("hub_resolve_tag", {tag_id: t.tag_id, action: "approve"}), "Allowed. It's shared now.")}, "Allow"),
        h("button", {class: "btn sm", "data-k": "hubx" + t.tag_id, onclick: () => hubDo("tag", () => hubCall("hub_resolve_tag", {tag_id: t.tag_id, action: "decline"}), "Declined. Nothing was shared.")}, "Decline"))))) : null;
  const top = panel("AI Hub", full, team, hubS.state === "error" && h("p", {class: "note"}, "The AI Hub didn't answer just now. Showing the last copy."),
    waiting ? [h("h3", {class: "hubh"}, "Waiting on you"), waiting] : h("p", {class: "small soft"}, "Nothing is waiting on you."));

  // One note open: its text, its thread, and the box to hand something off.
  if (hubS.open) {
    const n = hubS.note;
    const back = h("button", {class: "btn sm", "data-k": "hubback", onclick: () => { hubS.open = ""; hubS.note = null; draw() }}, "All notes");
    if (!n) return [top, panel("Note", back, empty("Loading…"))];
    const on = arr(o.agents).filter(a => arr(n.on_note).includes(a.id)).map(a => a.name);
    const box = h("textarea", {name: "hubmsg", rows: "3", class: "hubf", maxlength: "20000", "data-k": "hubmsg", placeholder: "Message the team. Tap a name to tag it."});
    box.value = hubS.msg; box.addEventListener("input", () => hubS.msg = box.value);
    const send = () => { const text = hubS.msg.trim(); if (!text) return box.focus(); hubDo("send", async () => { const r = await hubCall("hub_post_message", {note_id: n.note.id, text}); hubS.msg = ""; arr(r.not_tagged).forEach(s => toast(s.name + " wasn't tagged: " + s.reason + ".")) }) };
    return [top, panel(n.note.title, back,
      str(n.note.body).trim() ? h("div", {class: "hubdoc"}, rich(n.note.body)) : empty("Nothing written yet. Tag an agent below and ask for a first draft."),
      h("p", {class: "small soft"}, on.length ? "On this note: " + on.join(", ") + "." : "No agent can see this note yet. Tag one to share it."),
      arr(n.messages).length ? h("ul", {class: "rows hubthread"}, n.messages.map(m => h("li", {}, h("div", {class: "b wrap"},
        h("b", {}, m.from, h("span", {class: "small soft", style: "font-weight:400"}, "  " + ago(Number(m.created_at)))),
        h("span", {style: "white-space:pre-line"}, m.text),
        arr(m.tags).length ? h("span", {class: "hubtags"}, m.tags.map(t => { const [label, c] = hubTagLabel(t); return h("span", {class: "hubtag " + c}, label) })) : null)))) : null,
      h("div", {class: "acts", style: "justify-content:flex-start;margin:10px 0 8px"}, arr(o.agents).filter(a => a.state !== "off").map(a => h("button", {class: "btn sm", "data-k": "hubt" + a.id, onclick: () => { const at = "@" + a.name; if (!hubS.msg.includes(at)) hubS.msg = (hubS.msg ? hubS.msg.replace(/\s*$/, " ") : "") + at + " "; refocus = "hubmsg"; draw() }}, "Tag " + a.name))),
      box, h("div", {class: "acts", style: "justify-content:flex-start;margin-top:8px"}, h("button", {class: "btn main", "data-k": "hubsend", disabled: hubS.busy === "send", onclick: send}, hubS.busy === "send" ? "Sending…" : "Send")))];
  }

  // The list of notes, with a place to start one.
  const notes = arr(o.notes);
  let add = null;
  if (hubS.adding) {
    const t = h("input", {name: "hubnt", type: "text", maxlength: "200", class: "hubf", "data-k": "hubnt", placeholder: "Title"}); t.value = hubS.nt; t.addEventListener("input", () => hubS.nt = t.value);
    const b = h("textarea", {name: "hubnb", rows: "4", class: "hubf", maxlength: "200000", "data-k": "hubnb", placeholder: "What's this about? You can leave it empty and ask an agent for a first draft."}); b.value = hubS.nb; b.addEventListener("input", () => hubS.nb = b.value);
    add = h("div", {style: "display:grid;gap:8px;margin-bottom:12px"}, t, b, h("div", {class: "acts", style: "justify-content:flex-start"},
      h("button", {class: "btn main", "data-k": "hubcreate", onclick: () => { if (!hubS.nt.trim()) return t.focus(); hubDo("new", async () => { const r = await hubCall("hub_create_note", {title: hubS.nt.trim(), body: hubS.nb}); hubS.nt = hubS.nb = ""; hubS.adding = false; hubS.open = r.note_id; hubS.note = null }) }}, "Create note"),
      h("button", {class: "btn", "data-k": "hubcancel", onclick: () => { hubS.adding = false; draw() }}, "Cancel")));
  }
  return [top, panel("Notes", !hubS.adding && h("button", {class: "btn sm", "data-k": "hubnew", onclick: () => { hubS.adding = true; refocus = "hubnt"; draw() }}, "New note"), add,
    notes.length ? h("ul", {class: "rows"}, notes.map(n => h("li", {}, h("button", {class: "hubrow b", "data-k": "hubr" + n.id, onclick: () => hubOpen(n.id)},
      h("b", {class: "wrap"}, n.title, n.open_for_you > 0 && h("i", {class: "hubdot", title: "Waiting on you"})),
      h("span", {class: "small soft hubone"}, n.last_message ? n.last_from + ": " + n.last_message : n.excerpt || "No text yet")),
      h("span", {class: "r"}, ago(Number(n.last_activity_at)))))) : !hubS.adding && empty("No notes yet. Tap New note to start one."))];
}
setInterval(() => { if (page() === "aiteam" && !document.hidden && mcp && hubS.state !== "off" && hubS.state !== "new") hubLoad() }, 20000);

