import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";

const configuredPath = process.env.DATABASE_PATH ?? "../data/claim-check.sqlite";
const databasePath = configuredPath === ":memory:"
  ? configuredPath
  : resolve(process.cwd(), configuredPath);
if (databasePath !== ":memory:") {
  mkdirSync(dirname(databasePath), { recursive: true });
}

export const db = new Database(databasePath);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
  CREATE TABLE IF NOT EXISTS claims (
    id TEXT PRIMARY KEY,
    creator_hash TEXT,
    headline TEXT NOT NULL CHECK(length(headline) BETWEEN 1 AND 160),
    claim_text TEXT NOT NULL CHECK(length(claim_text) BETWEEN 1 AND 2000),
    context TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    evidence_assessment TEXT NOT NULL DEFAULT '',
    evidence_summary TEXT NOT NULL DEFAULT '',
    evidence_source_ids TEXT NOT NULL DEFAULT '[]',
    summary_generated_at TEXT
  );

  CREATE TABLE IF NOT EXISTS sources (
    id TEXT PRIMARY KEY,
    claim_id TEXT NOT NULL REFERENCES claims(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    url TEXT NOT NULL,
    publisher TEXT NOT NULL DEFAULT '',
    excerpt TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS votes (
    id TEXT PRIMARY KEY,
    claim_id TEXT NOT NULL REFERENCES claims(id) ON DELETE CASCADE,
    choice TEXT NOT NULL CHECK(choice IN ('REAL', 'FAKE', 'UNSURE')),
    visitor_hash TEXT NOT NULL,
    created_at TEXT NOT NULL,
    UNIQUE(claim_id, visitor_hash)
  );

  CREATE TABLE IF NOT EXISTS topic_groups (
    id TEXT PRIMARY KEY,
    creator_hash TEXT,
    name TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK(length(name) BETWEEN 3 AND 60),
    description TEXT NOT NULL DEFAULT '' CHECK(length(description) <= 500),
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS group_memberships (
    group_id TEXT NOT NULL REFERENCES topic_groups(id) ON DELETE CASCADE,
    visitor_hash TEXT NOT NULL,
    display_name TEXT NOT NULL CHECK(length(display_name) BETWEEN 2 AND 40),
    joined_at TEXT NOT NULL,
    PRIMARY KEY (group_id, visitor_hash)
  );

  CREATE TABLE IF NOT EXISTS group_messages (
    id TEXT PRIMARY KEY,
    group_id TEXT NOT NULL REFERENCES topic_groups(id) ON DELETE CASCADE,
    visitor_hash TEXT NOT NULL,
    display_name TEXT NOT NULL,
    body TEXT NOT NULL CHECK(length(body) BETWEEN 1 AND 1200),
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_claims_created_at ON claims(created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_sources_claim_id ON sources(claim_id, created_at);
  CREATE INDEX IF NOT EXISTS idx_votes_claim_id ON votes(claim_id);
  CREATE INDEX IF NOT EXISTS idx_group_messages_group_id ON group_messages(group_id, created_at);
`);

const claimColumns = db.pragma("table_info(claims)") as Array<{ name: string }>;
if (!claimColumns.some((column) => column.name === "group_id")) {
  db.exec("ALTER TABLE claims ADD COLUMN group_id TEXT REFERENCES topic_groups(id) ON DELETE SET NULL");
}
if (!claimColumns.some((column) => column.name === "creator_hash")) {
  db.exec("ALTER TABLE claims ADD COLUMN creator_hash TEXT");
}
const groupColumns = db.pragma("table_info(topic_groups)") as Array<{ name: string }>;
if (!groupColumns.some((column) => column.name === "creator_hash")) {
  db.exec("ALTER TABLE topic_groups ADD COLUMN creator_hash TEXT");
}
db.exec(`
  -- Older groups did not persist ownership; the first member joined at creation.
  UPDATE topic_groups
  SET creator_hash = (
    SELECT visitor_hash FROM group_memberships AS creator
    WHERE creator.group_id = topic_groups.id
    ORDER BY creator.joined_at ASC
    LIMIT 1
  )
  WHERE creator_hash IS NULL
    AND EXISTS (
      SELECT 1 FROM group_memberships AS first_member
      WHERE first_member.group_id = topic_groups.id
        AND first_member.joined_at = (
          SELECT MIN(joined_at) FROM group_memberships
          WHERE group_id = topic_groups.id
        )
        AND julianday(first_member.joined_at)
          BETWEEN julianday(topic_groups.created_at, '-5 minutes')
          AND julianday(topic_groups.created_at, '+5 minutes')
    )
`);
db.exec("CREATE INDEX IF NOT EXISTS idx_claims_group_id ON claims(group_id, created_at DESC)");
