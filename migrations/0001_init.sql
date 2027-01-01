-- AI Hub schema. Actors are 'owner' or an agent id (a_...).
CREATE TABLE agents (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE COLLATE NOCASE,
  kind TEXT NOT NULL DEFAULT 'other',
  token_hash TEXT UNIQUE,
  enabled INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  link_made_at INTEGER,
  last_seen_at INTEGER
);

CREATE TABLE notes (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_by TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  last_activity_at INTEGER NOT NULL,
  archived INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX notes_activity ON notes (archived, last_activity_at DESC);

CREATE TABLE note_access (
  note_id TEXT NOT NULL,
  agent_id TEXT NOT NULL,
  granted_by TEXT NOT NULL,
  granted_at INTEGER NOT NULL,
  PRIMARY KEY (note_id, agent_id)
);
CREATE INDEX note_access_agent ON note_access (agent_id);

CREATE TABLE note_versions (
  id TEXT PRIMARY KEY,
  note_id TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  written_by TEXT NOT NULL,
  written_at INTEGER NOT NULL,
  replaced_by TEXT NOT NULL,
  replaced_at INTEGER NOT NULL
);
CREATE INDEX note_versions_note ON note_versions (note_id, replaced_at DESC);

CREATE TABLE messages (
  id TEXT PRIMARY KEY,
  note_id TEXT NOT NULL,
  author TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX messages_note ON messages (note_id, created_at);

CREATE TABLE tags (
  id TEXT PRIMARY KEY,
  note_id TEXT NOT NULL,
  message_id TEXT NOT NULL,
  from_actor TEXT NOT NULL,
  to_actor TEXT NOT NULL,
  status TEXT NOT NULL,            -- open | needs_ok | done | declined
  created_at INTEGER NOT NULL,
  closed_at INTEGER,
  closed_by TEXT
);
CREATE INDEX tags_to ON tags (to_actor, status);
CREATE INDEX tags_note ON tags (note_id);

CREATE TABLE events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at INTEGER NOT NULL,
  actor TEXT NOT NULL,
  kind TEXT NOT NULL,
  note_id TEXT,
  detail TEXT NOT NULL
);
CREATE INDEX events_at ON events (at DESC);

CREATE TABLE login_attempts (
  ip TEXT NOT NULL,
  at INTEGER NOT NULL
);
CREATE INDEX login_attempts_ip ON login_attempts (ip, at);

INSERT INTO agents (id, name, kind, created_at) VALUES
  ('a_claude',  'Claude',  'claude',  unixepoch() * 1000),
  ('a_chatgpt', 'ChatGPT', 'chatgpt', unixepoch() * 1000),
  ('a_grok',    'Grok',    'grok',    unixepoch() * 1000),
  ('a_gemini',  'Gemini',  'gemini',  unixepoch() * 1000);
