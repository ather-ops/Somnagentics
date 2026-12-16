import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  ATLAS_DEFAULTS,
  atlasConfigSeed,
  createAtlasConfig,
} from "../server/atlas-config.js";

test("Atlas weights sum to 100 and the default cadence is six hours", () => {
  const total = Object.values(ATLAS_DEFAULTS.match_weights).reduce((sum, value) => sum + value, 0);
  assert.equal(total, 100);
  assert.equal(ATLAS_DEFAULTS.digest_interval_hours, 6);
  assert.deepEqual(ATLAS_DEFAULTS.default_slot_times, ["00:00", "06:00", "12:00", "18:00"]);
  assert.equal(ATLAS_DEFAULTS.default_timezone, "Asia/Kolkata");
});

test("createAtlasConfig returns a merged configuration and rejects invalid weights", () => {
  const config = createAtlasConfig({ default_threshold: 75, skill_vocabulary: ["python", "sql"] });
  assert.equal(config.default_threshold, 75);
  assert.deepEqual(config.skill_vocabulary, ["python", "sql"]);
  assert.equal(config.match_weights.skills, 35);
  assert.throws(() => createAtlasConfig({ match_weights: { skills: 1 } }), /invalid_atlas_weights/);
  assert.throws(() => createAtlasConfig(null), /invalid_atlas_config/);
});

test("createAtlasConfig validates thresholds, caps and vocabularies", () => {
  assert.throws(
    () => createAtlasConfig({ status_thresholds: { strong: 60, potential: 70 } }),
    /invalid_atlas_thresholds/,
  );
  assert.throws(() => createAtlasConfig({ max_digest_jobs: 11 }), /invalid_atlas_digest_cap/);
  assert.throws(() => createAtlasConfig({ description_cap: 20 }), /invalid_atlas_description_cap/);
  assert.throws(() => createAtlasConfig({ skill_vocabulary: "python" }), /invalid_atlas_vocabularies/);
});

test("atlasConfigSeed is JSON safe and covers more than one job family", () => {
  const seed = atlasConfigSeed();
  assert.doesNotThrow(() => JSON.parse(JSON.stringify(seed)));
  for (const skill of ["python", "sql", "figma", "copywriting", "accounting", "nursing"]) {
    assert.ok(seed.skill_vocabulary.includes(skill));
  }
  assert.deepEqual(seed.source_lists, { greenhouse: [], lever: [] });
  assert.equal(seed.trusted_ats_hosts.includes("example.com"), false);
  assert.equal(seed.scam_patterns.length > 5, true);
});

test("configuration module contains no environment reads, secrets or emoji", () => {
  const source = readFileSync(new URL("../server/atlas-config.js", import.meta.url), "utf8");
  assert.doesNotMatch(source, /process\.env/);
  assert.doesNotMatch(source, /(postgresql:\/\/|sk-|gsk_|Bearer\s)/);
  assert.doesNotMatch(source, /\p{Extended_Pictographic}/u);
});
