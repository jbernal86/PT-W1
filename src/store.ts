import { Env, HubError, LIMITS, OWNER, clip, escapeRegex, newId, newToken, sha256Hex, safeEqual } from "./util";

export interface Agent {
  id: string;
  name: string;
  kind: string;
  enabled: number;
  created_at: number;
  link_made_at: number | null;
  last_seen_at: number | null;
}
export interface Note {
  id: string;
  title: string;
  body: string;
  created_by: string;
  created_at: number;
  updated_by: string;
  updated_at: number;
  last_activity_at: number;
  archived: number;
}
export interface Message {
  id: string;
  note_id: string;
  author: string;
  body: string;
  created_at: number;
}
export interface Tag {
  id: string;
  note_id: string;
  message_id: string;
  from_actor: string;
  to_actor: string;
  status: "open" | "needs_ok" | "done" | "declined";
  created_at: number;
  closed_at: number | null;
  closed_by: string | null;
}

const AGENT_COLS = "id, name, kind, enabled, created_at, link_made_at, last_seen_at";
const KINDS = ["claude", "chatgpt", "grok", "gemini", "other"];

function text(value: unknown, label: string, max: number, allowEmpty = false): string {
  if (typeof value !== "string") throw new HubError(`${label} must be text.`);
  const v = value.trim();
  if (!allowEmpty && !v) throw new HubError(`${label} can't be empty.`);
  if (value.length > max) throw new HubError(`${label} is too long (limit ${max.toLocaleString("en-US")} characters).`, 413);
  return allowEmpty ? value : v;
}

export class Hub {
  constructor(private env: Env) {}
  private get db() {
    return this.env.DB;
  }
  get ownerName(): string {
    return this.env.OWNER_NAME || "Josh";
  }

  /** Set when the owner is acting through the Home Base link, so the activity log says so. */
  via = "";

  private event(actor: string, kind: string, noteId: string | null, detail: string, at = Date.now()) {
    return this.db
      .prepare("INSERT INTO events (at, actor, kind, note_id, detail) VALUES (?, ?, ?, ?, ?)")
      .bind(at, actor, kind, noteId, actor === OWNER && this.via ? `${detail} (${this.via})` : detail);
  }

  // ---------- the owner's Home Base link ----------

  private async setting(key: string): Promise<string | null> {
    const r = await this.db.prepare("SELECT value FROM settings WHERE key = ?").bind(key).first<{ value: string | null }>();
    return r?.value ?? null;
  }

  private putSetting(key: string, value: string | null, at = Date.now()) {
    return this.db
      .prepare("INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at")
      .bind(key, value, at);
  }

  async homeLink(): Promise<{ made_at: number | null; last_seen_at: number | null }> {
    const [made, seen] = await Promise.all([this.setting("home_link_made_at"), this.setting("home_link_seen_at")]);
    return { made_at: made ? Number(made) : null, last_seen_at: seen ? Number(seen) : null };
  }

  async makeHomeLink(): Promise<string> {
    const had = (await this.homeLink()).made_at;
    const token = newToken();
    const now = Date.now();
    await this.db.batch([
      this.putSetting("home_link_hash", await sha256Hex(token), now),
      this.putSetting("home_link_made_at", String(now), now),
      this.putSetting("home_link_seen_at", null, now),
      this.event(OWNER, "link_made", null, `${had ? "replaced" : "made"} the Home Base link`, now),
    ]);
    return token;
  }

  async removeHomeLink(): Promise<void> {
    const now = Date.now();
    await this.db.batch([
      this.putSetting("home_link_hash", null, now),
      this.putSetting("home_link_made_at", null, now),
      this.putSetting("home_link_seen_at", null, now),
      this.event(OWNER, "link_removed", null, "removed the Home Base link", now),
    ]);
  }

  async isHomeToken(token: string): Promise<boolean> {
    if (!token || token.length < 20) return false;
    const hash = await this.setting("home_link_hash");
    return !!hash && safeEqual(hash, await sha256Hex(token));
  }

  async homeSeen(): Promise<void> {
    const now = Date.now();
    const stmts = [this.putSetting("home_link_seen_at", String(now), now)];
    if (!(await this.homeLink()).last_seen_at) stmts.push(this.event(OWNER, "home_connected", null, "connected Home Base for the first time", now));
    await this.db.batch(stmts);
  }

  // ---------- agents ----------

  async agents(): Promise<Agent[]> {
    const r = await this.db.prepare(`SELECT ${AGENT_COLS} FROM agents ORDER BY created_at, name`).all<Agent>();
    return r.results;
  }

  async agentById(id: string): Promise<Agent | null> {
    return this.db.prepare(`SELECT ${AGENT_COLS} FROM agents WHERE id = ?`).bind(id).first<Agent>();
  }

  /** The agent a connector link belongs to, or null if the link is unknown or switched off. */
  async agentByToken(token: string): Promise<Agent | null> {
    if (!token || token.length < 20) return null;
    const hash = await sha256Hex(token);
    return this.db
      .prepare(`SELECT ${AGENT_COLS} FROM agents WHERE token_hash = ? AND enabled = 1`)
      .bind(hash)
      .first<Agent>();
  }

  async seen(agent: Agent): Promise<void> {
    const now = Date.now();
    const stmts = [this.db.prepare("UPDATE agents SET last_seen_at = ? WHERE id = ?").bind(now, agent.id)];
    if (!agent.last_seen_at) stmts.push(this.event(agent.id, "agent_connected", null, "connected for the first time", now));
    await this.db.batch(stmts);
  }

  async createAgent(nameIn: unknown, kindIn: unknown): Promise<Agent> {
    const name = text(nameIn, "Name", LIMITS.agentName);
    if (!/^[A-Za-z0-9][A-Za-z0-9 ._-]*$/.test(name)) throw new HubError("Use letters, numbers, spaces, dots or dashes in the name.");
    if (name.toLowerCase() === this.ownerName.toLowerCase() || name.toLowerCase() === "owner") {
      throw new HubError("That name is taken by the owner.");
    }
    const kind = typeof kindIn === "string" && KINDS.includes(kindIn) ? kindIn : "other";
    const clash = await this.db.prepare("SELECT id FROM agents WHERE name = ?").bind(name).first();
    if (clash) throw new HubError("An agent with that name already exists.", 409);
    const id = newId("a");
    const now = Date.now();
    await this.db.batch([
      this.db.prepare("INSERT INTO agents (id, name, kind, created_at) VALUES (?, ?, ?, ?)").bind(id, name, kind, now),
      this.event(OWNER, "agent_added", null, `added ${name} to the team`, now),
    ]);
    return (await this.agentById(id))!;
  }

  async setAgentEnabled(id: string, enabled: boolean): Promise<Agent> {
    const agent = await this.agentById(id);
    if (!agent) throw new HubError("No such agent.", 404);
    await this.db.batch([
      this.db.prepare("UPDATE agents SET enabled = ? WHERE id = ?").bind(enabled ? 1 : 0, id),
      this.event(OWNER, "agent_switched", null, `switched ${agent.name} ${enabled ? "on" : "off"}`),
    ]);
    return (await this.agentById(id))!;
  }

  /** Makes a fresh connector link. Any earlier link for this agent stops working. */
  async makeLink(id: string): Promise<string> {
    const agent = await this.agentById(id);
    if (!agent) throw new HubError("No such agent.", 404);
    const token = newToken();
    const now = Date.now();
    await this.db.batch([
      this.db
        .prepare("UPDATE agents SET token_hash = ?, link_made_at = ?, last_seen_at = NULL WHERE id = ?")
        .bind(await sha256Hex(token), now, id),
      this.event(OWNER, "link_made", null, `${agent.link_made_at ? "replaced" : "made"} the connector link for ${agent.name}`, now),
    ]);
    return token;
  }

  // ---------- names ----------

  async nameMap(): Promise<Map<string, string>> {
    const map = new Map<string, string>([[OWNER, this.ownerName]]);
    for (const a of await this.agents()) map.set(a.id, a.name);
    return map;
  }

  /** Turns names ("Claude", "@grok", "Josh") and @mentions in text into actor ids. */
  async resolveTargets(names: unknown, body: string): Promise<{ targets: string[]; unknown: string[] }> {
    const agents = await this.agents();
    const targets = new Set<string>();
    const unknown: string[] = [];
    const norm = (s: string) => s.replace(/^@/, "").replace(/[\s._-]+/g, "").toLowerCase();
    const ownerKeys = new Set([norm(this.ownerName), "owner"]);

    if (names !== undefined && names !== null) {
      if (!Array.isArray(names)) throw new HubError("tag must be a list of names.");
      for (const raw of names) {
        if (typeof raw !== "string") throw new HubError("tag must be a list of names.");
        const key = norm(raw);
        if (ownerKeys.has(key)) targets.add(OWNER);
        else {
          const hit = agents.find((a) => norm(a.name) === key || a.id === raw);
          if (hit) targets.add(hit.id);
          else unknown.push(raw);
        }
      }
    }

    const mention = (name: string) => {
      const spaced = name.trim().split(/\s+/).map(escapeRegex).join("[\\s._-]*");
      return new RegExp(`(^|[^\\w@])@${spaced}(?![\\w])`, "i");
    };
    if (mention(this.ownerName).test(body) || mention("owner").test(body)) targets.add(OWNER);
    for (const a of agents) if (mention(a.name).test(body)) targets.add(a.id);
    return { targets: [...targets], unknown };
  }

  // ---------- access ----------

  async canSee(actor: string, noteId: string): Promise<boolean> {
    if (actor === OWNER) return true;
    const row = await this.db.prepare("SELECT 1 AS x FROM note_access WHERE note_id = ? AND agent_id = ?").bind(noteId, actor).first();
    return !!row;
  }

  /** The note, or a 404 that reads the same whether it is missing or just not shared. */
  async noteFor(actor: string, noteId: unknown): Promise<Note> {
    if (typeof noteId !== "string" || !noteId) throw new HubError("note_id is required.");
    const note = await this.db.prepare("SELECT * FROM notes WHERE id = ?").bind(noteId).first<Note>();
    if (!note || !(await this.canSee(actor, noteId))) throw new HubError("No note with that id is shared with you.", 404);
    return note;
  }

  async accessList(noteId: string): Promise<string[]> {
    const r = await this.db.prepare("SELECT agent_id FROM note_access WHERE note_id = ?").bind(noteId).all<{ agent_id: string }>();
    return r.results.map((x) => x.agent_id);
  }

  async grantAccess(noteId: string, agentId: string): Promise<void> {
    const note = await this.noteFor(OWNER, noteId);
    const agent = await this.agentById(agentId);
    if (!agent) throw new HubError("No such agent.", 404);
    if (await this.canSee(agentId, noteId)) return;
    const now = Date.now();
    await this.db.batch([
      this.db.prepare("INSERT INTO note_access (note_id, agent_id, granted_by, granted_at) VALUES (?, ?, ?, ?)").bind(noteId, agentId, OWNER, now),
      this.event(OWNER, "shared", noteId, `added ${agent.name} to “${clip(note.title, 80)}”`, now),
    ]);
  }

  async revokeAccess(noteId: string, agentId: string): Promise<void> {
    const note = await this.noteFor(OWNER, noteId);
    const agent = await this.agentById(agentId);
    if (!agent) throw new HubError("No such agent.", 404);
    const now = Date.now();
    await this.db.batch([
      this.db.prepare("DELETE FROM note_access WHERE note_id = ? AND agent_id = ?").bind(noteId, agentId),
      this.db
        .prepare("UPDATE tags SET status = 'declined', closed_at = ?, closed_by = ? WHERE note_id = ? AND to_actor = ? AND status IN ('open','needs_ok')")
        .bind(now, OWNER, noteId, agentId),
      this.event(OWNER, "unshared", noteId, `removed ${agent.name} from “${clip(note.title, 80)}”`, now),
    ]);
  }

  // ---------- notes ----------

  async createNote(actor: string, titleIn: unknown, bodyIn: unknown): Promise<Note> {
    const title = text(titleIn, "Title", LIMITS.title);
    const body = text(bodyIn ?? "", "Note", LIMITS.noteBody, true);
    const id = newId("n");
    const now = Date.now();
    const stmts = [
      this.db
        .prepare("INSERT INTO notes (id, title, body, created_by, created_at, updated_by, updated_at, last_activity_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(id, title, body, actor, now, actor, now, now),
      this.event(actor, "note_created", id, `created the note “${clip(title, 80)}”`, now),
    ];
    if (actor !== OWNER) {
      stmts.push(this.db.prepare("INSERT INTO note_access (note_id, agent_id, granted_by, granted_at) VALUES (?, ?, ?, ?)").bind(id, actor, actor, now));
    }
    await this.db.batch(stmts);
    return this.noteFor(actor, id);
  }

  /** Saves a new title and body, keeping what was there as a version. */
  private async saveNote(actor: string, note: Note, title: string, body: string, what: string): Promise<Note> {
    if (title === note.title && body === note.body) return note;
    const now = Date.now();
    await this.db.batch([
      this.db
        .prepare("INSERT INTO note_versions (id, note_id, title, body, written_by, written_at, replaced_by, replaced_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(newId("v"), note.id, note.title, note.body, note.updated_by, note.updated_at, actor, now),
      this.db
        .prepare("UPDATE notes SET title = ?, body = ?, updated_by = ?, updated_at = ?, last_activity_at = ? WHERE id = ?")
        .bind(title, body, actor, now, now, note.id),
      this.event(actor, "note_edited", note.id, `${what} “${clip(title, 80)}”`, now),
    ]);
    return this.noteFor(actor, note.id);
  }

  async replaceNote(actor: string, noteId: unknown, titleIn: unknown, bodyIn: unknown): Promise<Note> {
    const note = await this.noteFor(actor, noteId);
    if (actor !== OWNER && note.created_by !== actor) {
      throw new HubError("You can only replace notes you created. Use append_to_note to add to this one.", 403);
    }
    const title = titleIn === undefined || titleIn === null ? note.title : text(titleIn, "Title", LIMITS.title);
    const body = bodyIn === undefined || bodyIn === null ? note.body : text(bodyIn, "Note", LIMITS.noteBody, true);
    return this.saveNote(actor, note, title, body, "edited");
  }

  async appendToNote(actor: string, noteId: unknown, textIn: unknown): Promise<Note> {
    const note = await this.noteFor(actor, noteId);
    const addition = text(textIn, "Text", LIMITS.noteBody);
    const body = note.body.trim() ? `${note.body.replace(/\s+$/, "")}\n\n${addition}` : addition;
    if (body.length > LIMITS.noteBody) throw new HubError("That would make the note too long. Start a new note.", 413);
    return this.saveNote(actor, note, note.title, body, "added to");
  }

  async setArchived(noteId: string, archived: boolean): Promise<Note> {
    const note = await this.noteFor(OWNER, noteId);
    await this.db.batch([
      this.db.prepare("UPDATE notes SET archived = ? WHERE id = ?").bind(archived ? 1 : 0, noteId),
      this.event(OWNER, "note_archived", noteId, `${archived ? "archived" : "brought back"} “${clip(note.title, 80)}”`),
    ]);
    return this.noteFor(OWNER, noteId);
  }

  async versions(noteId: string) {
    await this.noteFor(OWNER, noteId);
    const r = await this.db
      .prepare("SELECT id, title, body, written_by, written_at, replaced_by, replaced_at FROM note_versions WHERE note_id = ? ORDER BY replaced_at DESC, rowid DESC LIMIT 100")
      .bind(noteId)
      .all();
    return r.results;
  }

  async restoreVersion(noteId: string, versionId: unknown): Promise<Note> {
    const note = await this.noteFor(OWNER, noteId);
    const v = await this.db
      .prepare("SELECT title, body FROM note_versions WHERE id = ? AND note_id = ?")
      .bind(String(versionId), noteId)
      .first<{ title: string; body: string }>();
    if (!v) throw new HubError("No such version.", 404);
    return this.saveNote(OWNER, note, v.title, v.body, "restored an earlier version of");
  }

  /** Notes the actor can see, newest activity first, with what is open on each. */
  async listNotes(actor: string, opts: { query?: string; archived?: boolean; limit?: number } = {}) {
    const where: string[] = [];
    const args: unknown[] = [];
    if (actor !== OWNER) {
      where.push("n.id IN (SELECT note_id FROM note_access WHERE agent_id = ?)");
      args.push(actor);
    }
    where.push("n.archived = ?");
    args.push(opts.archived ? 1 : 0);
    const q = (opts.query ?? "").trim();
    if (q) {
      const like = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
      where.push(
        "(n.title LIKE ? ESCAPE '\\' OR n.body LIKE ? ESCAPE '\\' OR EXISTS (SELECT 1 FROM messages m WHERE m.note_id = n.id AND m.body LIKE ? ESCAPE '\\'))",
      );
      args.push(like, like, like);
    }
    const limit = Math.min(Math.max(Number(opts.limit) || 100, 1), 200);
    const r = await this.db
      .prepare(
        `SELECT n.id, n.title, n.created_by, n.created_at, n.updated_at, n.last_activity_at, n.archived,
                substr(n.body, 1, 240) AS excerpt,
                (SELECT COUNT(*) FROM messages m WHERE m.note_id = n.id) AS message_count,
                (SELECT m.author FROM messages m WHERE m.note_id = n.id ORDER BY m.created_at DESC, m.rowid DESC LIMIT 1) AS last_author,
                (SELECT substr(m.body, 1, 160) FROM messages m WHERE m.note_id = n.id ORDER BY m.created_at DESC, m.rowid DESC LIMIT 1) AS last_message,
                (SELECT COUNT(*) FROM tags t WHERE t.note_id = n.id AND t.status = 'open' AND t.to_actor = ?) AS open_for_you
         FROM notes n WHERE ${where.join(" AND ")}
         ORDER BY n.last_activity_at DESC LIMIT ?`,
      )
      .bind(actor, ...args, limit)
      .all<Record<string, unknown>>();
    return r.results;
  }

  async noteDetail(actor: string, noteId: unknown, messageLimit = 200) {
    const note = await this.noteFor(actor, noteId);
    const limit = Math.min(Math.max(Number(messageLimit) || 200, 1), 500);
    const [msgs, tags, access] = await Promise.all([
      this.db
        .prepare("SELECT * FROM (SELECT *, rowid AS rid FROM messages WHERE note_id = ? ORDER BY created_at DESC, rowid DESC LIMIT ?) ORDER BY created_at, rid")
        .bind(note.id, limit)
        .all<Message>(),
      this.db.prepare("SELECT * FROM tags WHERE note_id = ? ORDER BY created_at, rowid").bind(note.id).all<Tag>(),
      this.accessList(note.id),
    ]);
    return { note, messages: msgs.results, tags: tags.results, access };
  }

  // ---------- messages and tags ----------

  /**
   * Posts to a note's thread and tags people.
   * The owner tagging an agent shares the note with it. An agent tagging another agent
   * who isn't on the note only asks: the tag waits as needs_ok until the owner allows it.
   */
  async postMessage(actor: string, noteId: unknown, bodyIn: unknown, tagNames?: unknown, doneTagIds?: unknown) {
    const note = await this.noteFor(actor, noteId);
    const body = text(bodyIn, "Message", LIMITS.message);
    const { targets, unknown } = await this.resolveTargets(tagNames, body);
    const names = await this.nameMap();
    const now = Date.now();
    const messageId = newId("m");
    const stmts = [
      this.db.prepare("INSERT INTO messages (id, note_id, author, body, created_at) VALUES (?, ?, ?, ?, ?)").bind(messageId, note.id, actor, body, now),
      this.db.prepare("UPDATE notes SET last_activity_at = ? WHERE id = ?").bind(now, note.id),
      this.event(actor, "message", note.id, `wrote in “${clip(note.title, 80)}”: ${clip(body, 140)}`, now),
    ];
    const made: { id: string; to: string; status: Tag["status"] }[] = [];
    const skipped: { name: string; reason: string }[] = unknown.map((name) => ({ name, reason: "no one here has that name" }));

    for (const target of targets) {
      if (target === actor) continue;
      let status: Tag["status"] = "open";
      if (target !== OWNER) {
        const agent = await this.agentById(target);
        if (!agent || !agent.enabled) {
          skipped.push({ name: names.get(target) ?? target, reason: "switched off" });
          continue;
        }
        const onNote = await this.canSee(target, note.id);
        if (!onNote && actor === OWNER) {
          stmts.push(
            this.db.prepare("INSERT OR IGNORE INTO note_access (note_id, agent_id, granted_by, granted_at) VALUES (?, ?, ?, ?)").bind(note.id, target, OWNER, now),
          );
        } else if (!onNote) {
          status = "needs_ok";
        }
      }
      const id = newId("t");
      stmts.push(
        this.db
          .prepare("INSERT INTO tags (id, note_id, message_id, from_actor, to_actor, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
          .bind(id, note.id, messageId, actor, target, status, now),
        this.event(
          actor,
          status === "needs_ok" ? "tag_needs_ok" : "tagged",
          note.id,
          status === "needs_ok"
            ? `asked to bring ${names.get(target)} into “${clip(note.title, 80)}”`
            : `tagged ${names.get(target)} in “${clip(note.title, 80)}”`,
          now,
        ),
      );
      made.push({ id, to: target, status });
    }
    await this.db.batch(stmts);

    const closed: string[] = [];
    if (Array.isArray(doneTagIds)) {
      for (const id of doneTagIds) {
        if (typeof id !== "string") continue;
        try {
          await this.closeTag(actor, id, "done");
          closed.push(id);
        } catch {
          /* a tag that isn't theirs or is already closed is simply not closed */
        }
      }
    }
    return { message_id: messageId, note_id: note.id, tags: made, skipped, closed };
  }

  async tagById(id: unknown): Promise<Tag> {
    const tag = typeof id === "string" ? await this.db.prepare("SELECT * FROM tags WHERE id = ?").bind(id).first<Tag>() : null;
    if (!tag) throw new HubError("No such tag.", 404);
    return tag;
  }

  /** done / reopen by whoever it is addressed to (or the owner); approve / decline by the owner only. */
  async closeTag(actor: string, tagId: unknown, action: "done" | "reopen" | "approve" | "decline"): Promise<Tag> {
    const tag = await this.tagById(tagId);
    if (actor !== OWNER && (tag.to_actor !== actor || !(await this.canSee(actor, tag.note_id)))) {
      throw new HubError("No such tag.", 404);
    }
    const names = await this.nameMap();
    const note = await this.noteFor(OWNER, tag.note_id);
    const title = clip(note.title, 80);
    const now = Date.now();
    const to = names.get(tag.to_actor) ?? tag.to_actor;
    const set = (status: string, closed: boolean) =>
      this.db
        .prepare("UPDATE tags SET status = ?, closed_at = ?, closed_by = ? WHERE id = ?")
        .bind(status, closed ? now : null, closed ? actor : null, tag.id);

    if (action === "done") {
      if (tag.status !== "open") throw new HubError("That tag isn't open.", 409);
      await this.db.batch([
        set("done", true),
        this.db.prepare("UPDATE notes SET last_activity_at = ? WHERE id = ?").bind(now, tag.note_id),
        this.event(actor, "tag_done", tag.note_id, actor === tag.to_actor ? `marked a tag done in “${title}”` : `marked ${to}'s tag done in “${title}”`, now),
      ]);
    } else if (action === "reopen") {
      if (actor !== OWNER) throw new HubError("Only the owner can reopen a tag.", 403);
      if (tag.status !== "done") throw new HubError("That tag isn't done.", 409);
      await this.db.batch([set("open", false), this.event(actor, "tag_reopened", tag.note_id, `reopened a tag for ${to} in “${title}”`, now)]);
    } else {
      if (actor !== OWNER) throw new HubError("Only the owner can allow or decline that.", 403);
      if (tag.status !== "needs_ok") throw new HubError("That request was already answered.", 409);
      if (action === "approve") {
        await this.db.batch([
          this.db.prepare("INSERT OR IGNORE INTO note_access (note_id, agent_id, granted_by, granted_at) VALUES (?, ?, ?, ?)").bind(tag.note_id, tag.to_actor, OWNER, now),
          set("open", false),
          this.db.prepare("UPDATE notes SET last_activity_at = ? WHERE id = ?").bind(now, tag.note_id),
          this.event(actor, "shared", tag.note_id, `allowed ${to} into “${title}”`, now),
        ]);
      } else {
        await this.db.batch([set("declined", true), this.event(actor, "declined", tag.note_id, `kept ${to} out of “${title}”`, now)]);
      }
    }
    return this.tagById(tag.id);
  }

  /** Open tags addressed to the actor, with the message and note they sit on. */
  async openTagsFor(actor: string) {
    const r = await this.db
      .prepare(
        `SELECT t.id, t.note_id, t.from_actor, t.to_actor, t.status, t.created_at, n.title AS note_title, m.body AS message
         FROM tags t JOIN notes n ON n.id = t.note_id JOIN messages m ON m.id = t.message_id
         WHERE t.to_actor = ? AND t.status = 'open' ORDER BY t.created_at`,
      )
      .bind(actor)
      .all<Record<string, unknown>>();
    return r.results;
  }

  /** Agent-to-agent requests waiting on the owner. */
  async approvalsWaiting() {
    const r = await this.db
      .prepare(
        `SELECT t.id, t.note_id, t.from_actor, t.to_actor, t.status, t.created_at, n.title AS note_title, m.body AS message
         FROM tags t JOIN notes n ON n.id = t.note_id JOIN messages m ON m.id = t.message_id
         WHERE t.status = 'needs_ok' ORDER BY t.created_at`,
      )
      .all<Record<string, unknown>>();
    return r.results;
  }

  /** Requests this actor made that are still waiting on the owner. */
  async pendingFrom(actor: string) {
    const r = await this.db
      .prepare(
        `SELECT t.id, t.note_id, t.to_actor, t.created_at, n.title AS note_title
         FROM tags t JOIN notes n ON n.id = t.note_id WHERE t.from_actor = ? AND t.status = 'needs_ok' ORDER BY t.created_at`,
      )
      .bind(actor)
      .all<Record<string, unknown>>();
    return r.results;
  }

  /** How many open tags each agent has, for the nudge buttons. */
  async openCounts(): Promise<Record<string, number>> {
    const r = await this.db.prepare("SELECT to_actor, COUNT(*) AS n FROM tags WHERE status = 'open' GROUP BY to_actor").all<{ to_actor: string; n: number }>();
    return Object.fromEntries(r.results.map((x) => [x.to_actor, x.n]));
  }

  // ---------- activity ----------

  async activity(actor: string, limitIn?: unknown) {
    const limit = Math.min(Math.max(Number(limitIn) || 100, 1), 500);
    const scope =
      actor === OWNER
        ? { sql: "", args: [] as unknown[] }
        : { sql: "WHERE e.note_id IN (SELECT note_id FROM note_access WHERE agent_id = ?)", args: [actor] };
    const r = await this.db
      .prepare(
        `SELECT e.id, e.at, e.actor, e.kind, e.note_id, e.detail FROM events e ${scope.sql} ORDER BY e.at DESC, e.id DESC LIMIT ?`,
      )
      .bind(...scope.args, limit)
      .all<{ id: number; at: number; actor: string; kind: string; note_id: string | null; detail: string }>();
    return r.results;
  }
}
