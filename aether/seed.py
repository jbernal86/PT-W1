import os
import sqlite3
from pathlib import Path

DB_PATH = Path(os.getenv("AETHER_DB", "aether.db"))


SCHEMA = """
CREATE TABLE IF NOT EXISTS agents (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    role TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'idle',
    mode TEXT NOT NULL DEFAULT 'hitl',
    current_task TEXT
);

CREATE TABLE IF NOT EXISTS approvals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    agent_id TEXT NOT NULL,
    type TEXT NOT NULL,
    title TEXT NOT NULL,
    context TEXT,
    draft_content TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at TEXT NOT NULL,
    decided_at TEXT
);

CREATE TABLE IF NOT EXISTS leads (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT,
    phone TEXT,
    source TEXT,
    stage TEXT DEFAULT 'new',
    property_id INTEGER,
    last_contact_at TEXT
);

CREATE TABLE IF NOT EXISTS properties (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    address TEXT NOT NULL,
    price INTEGER,
    status TEXT DEFAULT 'active',
    listing_date TEXT
);

CREATE TABLE IF NOT EXISTS activity (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    agent_id TEXT,
    action TEXT,
    summary TEXT,
    created_at TEXT NOT NULL
);
"""


SEED_AGENTS = [
    ("isa", "Sarah", "ISA Agent", "idle", "hitl", "Monitoring Inbox"),
    ("marketer", "Kai", "Marketer Agent", "idle", "hitl", "Watching New Listings"),
    ("tc", "Alex", "TC Agent", "idle", "hitl", "Analyzing Disclosure API"),
]


SEED_LEADS = [
    ("John Doe", "john.doe@example.com", "555-0101", "open_house", "qualified", 2),
    ("Maria Chen", "maria.c@example.com", "555-0102", "zillow", "new", 1),
    ("Devon Wright", "devon.w@example.com", "555-0103", "referral", "contacted", None),
    ("Priya Singh", "priya.s@example.com", "555-0104", "open_house", "qualified", 2),
    ("Sam Park", "sam.p@example.com", "555-0105", "open_house", "new", 2),
]


SEED_PROPERTIES = [
    ("123 Maple St", 825000, "active", "2025-09-12"),
    ("5678 Pine St", 1150000, "in_escrow", "2025-08-30"),
    ("90 Oak Ave", 675000, "in_escrow", "2025-08-15"),
]


def main():
    conn = sqlite3.connect(DB_PATH)
    conn.executescript(SCHEMA)
    if conn.execute("SELECT COUNT(*) FROM agents").fetchone()[0] == 0:
        conn.executemany(
            "INSERT INTO agents (id, name, role, status, mode, current_task) "
            "VALUES (?, ?, ?, ?, ?, ?)",
            SEED_AGENTS,
        )
    if conn.execute("SELECT COUNT(*) FROM leads").fetchone()[0] == 0:
        conn.executemany(
            "INSERT INTO leads (name, email, phone, source, stage, property_id) "
            "VALUES (?, ?, ?, ?, ?, ?)",
            SEED_LEADS,
        )
    if conn.execute("SELECT COUNT(*) FROM properties").fetchone()[0] == 0:
        conn.executemany(
            "INSERT INTO properties (address, price, status, listing_date) "
            "VALUES (?, ?, ?, ?)",
            SEED_PROPERTIES,
        )
    conn.commit()
    conn.close()
    print(f"Seeded {DB_PATH}")


if __name__ == "__main__":
    main()
