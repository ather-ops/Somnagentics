import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { atlasConfigSeed } from "../server/atlas-config.js";
import { ATLAS_CONSENT_TEXT, ATLAS_CONSENT_VERSION } from "../server/atlas-auth.js";

const migrationNames = readdirSync(new URL("../db", import.meta.url))
  .filter(name => /^01[3-7]_atlas_.*\.sql$/.test(name))
  .sort();

function migration(name) {
  return readFileSync(new URL(`../db/${name}`, import.meta.url), "utf8");
}

function balancedParentheses(sql) {
  const withoutComments = sql.replace(/--[^\n]*/g, "");
  const withoutStrings = withoutComments.replace(/'(?:''|[^'])*'/g, "''");
  let depth = 0;
  for (const character of withoutStrings) {
    if (character === "(") depth += 1;
    if (character === ")") depth -= 1;
    if (depth < 0) return false;
  }
  return depth === 0;
}

test("Atlas migrations are present in apply order", () => {
  assert.deepEqual(migrationNames, [
    "013_atlas_identity.sql",
    "014_atlas_jobs.sql",
    "015_atlas_digests.sql",
    "016_atlas_config.sql",
    "017_atlas_phase2_consent.sql",
  ]);
});

test("Atlas migrations are idempotent, commented and syntactically balanced", () => {
  for (const name of migrationNames) {
    const sql = migration(name);
    assert.match(sql, /^-- /, `${name} needs a leading comment`);
    assert.equal(balancedParentheses(sql), true, `${name} has unbalanced parentheses`);
    assert.doesNotMatch(sql, /DROP TABLE/i, `${name} must not drop existing tables`);
    for (const line of sql.split("\n")) {
      if (/^\s*CREATE TABLE/i.test(line)) assert.match(line, /IF NOT EXISTS/i);
      if (/^\s*CREATE (UNIQUE )?INDEX/i.test(line)) assert.match(line, /IF NOT EXISTS/i);
    }
    if (/^\s*INSERT INTO/im.test(sql)) assert.match(sql, /ON CONFLICT/i);
    if (/ADD COLUMN/i.test(sql)) assert.match(sql, /ADD COLUMN IF NOT EXISTS/i);
  }
});

test("Atlas user tables enable RLS and revoke browser roles", () => {
  const allSql = migrationNames.map(migration).join("\n");
  const tables = [
    "atlas_users", "atlas_profiles", "atlas_send_slots", "atlas_sessions",
    "atlas_email_tokens", "atlas_rate_limits", "atlas_sources", "atlas_jobs",
    "atlas_digests", "atlas_digest_items", "atlas_applications", "atlas_runs",
    "atlas_config", "atlas_consent_texts",
  ];
  for (const table of tables) {
    assert.match(allSql, new RegExp(`ALTER TABLE public\\.${table} ENABLE ROW LEVEL SECURITY;`, "i"));
    assert.match(allSql, new RegExp(`REVOKE ALL ON public\\.${table} FROM anon, authenticated;`, "i"));
    assert.match(allSql, new RegExp(`COMMENT ON TABLE public\\.${table} IS`, "i"));
  }
});

test("digest idempotency constraints and due-slot index exist", () => {
  const sql = migration("015_atlas_digests.sql");
  assert.match(sql, /UNIQUE \(user_id, slot_key\)/);
  assert.match(sql, /CREATE UNIQUE INDEX IF NOT EXISTS atlas_digest_items_sent_user_job_idx/);
  assert.match(sql, /WHERE sent_at IS NOT NULL/);
  assert.match(sql, /status IN \('claimed', 'sent', 'failed'\)/);
  const slots = migration("013_atlas_identity.sql");
  assert.match(slots, /CREATE INDEX IF NOT EXISTS atlas_send_slots_due_idx/);
  assert.match(slots, /Asia\/Kolkata/);
});

test("SQL config seeds match server defaults", () => {
  const sql = migration("016_atlas_config.sql");
  const pattern = /^\s*\('([a-z_]+)',\s*'([^']+)'::jsonb\)[,;]?\s*$/gm;
  const parsed = {};
  for (const match of sql.matchAll(pattern)) parsed[match[1]] = JSON.parse(match[2]);
  assert.deepEqual(parsed, atlasConfigSeed());
  assert.deepEqual(parsed.source_lists, { greenhouse: [], lever: [] });
  assert.equal(parsed.match_weights.skills, 35);
});

test("Phase 2 consent migration is additive and mirrors server consent", () => {
  const sql = migration("017_atlas_phase2_consent.sql");
  assert.match(sql, /ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '\{\}'::jsonb/);
  assert.match(sql, /CHECK \(jsonb_typeof\(metadata\) = 'object'\)/);
  assert.match(sql, /ON CONFLICT \(version\) DO NOTHING/);
  assert.match(sql, /ALTER TABLE public\.atlas_consent_texts ENABLE ROW LEVEL SECURITY;/);
  assert.match(sql, /COMMENT ON COLUMN public\.atlas_email_tokens\.metadata IS/);
  const seed = /VALUES \('([^']+)', '([^']+)'\)/.exec(sql);
  assert.equal(seed?.[1], ATLAS_CONSENT_VERSION);
  assert.equal(seed?.[2], ATLAS_CONSENT_TEXT);
});

test("Atlas rewrite stays ahead of SPA fallback and adds one function", () => {
  const vercel = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
  const sources = vercel.rewrites.map(rewrite => rewrite.source);
  const atlasWildcard = sources.indexOf("/api/atlas/:path*");
  const spaFallback = sources.indexOf("/((?!api/).*)");
  assert.ok(atlasWildcard >= 0 && atlasWildcard < spaFallback);
  assert.equal(sources.indexOf("/api/atlas") >= 0, true);
  assert.match(vercel.rewrites[atlasWildcard].destination, /^\/api\/atlas\.js\?route=/);
  const apiFiles = readdirSync(new URL("../api", import.meta.url), { recursive: true })
    .filter(name => String(name).endsWith(".js"));
  assert.ok(apiFiles.length <= 12, `too many Vercel functions: ${apiFiles.length}`);
  assert.ok(apiFiles.includes("atlas.js"));
});

test("new Atlas files contain no secrets, n8n environment variables or emoji", () => {
  const files = [
    "../server/atlas-config.js",
    "../server/atlas-core.js",
    "../server/atlas-auth.js",
    "../server/atlas-email.js",
    "../server/atlas-profile.js",
    "../server/atlas-store.js",
    "../server/atlas-http.js",
    "../server/dev-api.js",
    "../api/atlas.js",
    "../db/013_atlas_identity.sql",
    "../db/014_atlas_jobs.sql",
    "../db/015_atlas_digests.sql",
    "../db/016_atlas_config.sql",
    "../db/017_atlas_phase2_consent.sql",
    "../.env.example",
    "../vercel.json",
    "../package.json",
    "../docs/atlas.md",
    "../tests/fixtures/atlas-workflow-spec.json",
  ];
  for (const file of files) {
    const content = readFileSync(new URL(file, import.meta.url), "utf8");
    assert.doesNotMatch(content, /(postgresql:\/\/|sk-[A-Za-z0-9]{8,}|gsk_[A-Za-z0-9]{8,}|re_[A-Za-z0-9]{8,}|Bearer\s+[A-Za-z0-9._-]{20,}|password\s*=\s*\S+)/i, `${file} may contain a secret`);
    assert.doesNotMatch(content, /n8n/i, `${file} must not depend on n8n`);
    assert.doesNotMatch(content, /\p{Extended_Pictographic}/u, `${file} contains an emoji`);
  }
});
