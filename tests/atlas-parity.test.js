import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  normalizeGreenhouseJob,
  normalizeLeverJob,
  dedupeAndVerify,
  dedupeKey,
  isScamListing,
  verificationFor,
  matchStatus,
  selectDigestJobs,
} from "../server/atlas-core.js";

const fixture = JSON.parse(
  readFileSync(new URL("./fixtures/atlas-workflow-spec.json", import.meta.url), "utf8"),
);

function briefReferenceKey(job) {
  return [job.company, job.title, job.location]
    .map(value => String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim())
    .join("|");
}

function briefReferenceScam(job) {
  const text = `${job.title || ""} ${job.description || ""}`.toLowerCase();
  return /registration fee|whatsapp|no interview|telegram|security deposit/.test(text);
}

function briefReferenceVerification(job) {
  try {
    const parsed = new URL(job.url);
    const trusted = [
      "boards.greenhouse.io",
      "job-boards.greenhouse.io",
      "boards-api.greenhouse.io",
      "jobs.lever.co",
      "api.lever.co",
    ];
    return parsed.protocol === "https:" && trusted.includes(parsed.hostname)
      ? "source_confirmed"
      : "needs_review";
  } catch {
    return "needs_review";
  }
}

test("fixture records that exact source-workflow Code node parity is still pending", () => {
  assert.match(fixture.source, /pending/i);
  assert.match(fixture.source, /Written Atlas task brief/);
});

test("normalizers match frozen written-brief specification fixtures", () => {
  assert.deepEqual(
    normalizeGreenhouseJob(fixture.greenhouse.input, fixture.greenhouse.source),
    fixture.greenhouse.expected,
  );
  assert.deepEqual(
    normalizeLeverJob(fixture.lever.input, fixture.lever.source),
    fixture.lever.expected,
  );
});

test("dedupe, scam and verification decisions match frozen specification fixtures", () => {
  const result = dedupeAndVerify(fixture.dedupe.input);
  assert.deepEqual(
    result.accepted.map(job => ({ job_id: job.job_id, verification: job.verification })),
    fixture.dedupe.expected.accepted,
  );
  assert.deepEqual(result.duplicates, fixture.dedupe.expected.duplicates);
  assert.deepEqual(result.suspicious, fixture.dedupe.expected.suspicious);
});

test("matching selection matches frozen specification fixtures and boundary scores", () => {
  const { jobs, profile, options } = fixture.match.input;
  const selected = selectDigestJobs(jobs, profile, options);
  assert.deepEqual(selected.map(job => ({
    job_id: job.job_id,
    score: job.score,
    status_label: job.status_label,
    matching_skills: job.matching_skills,
    missing_skills: job.missing_skills,
  })), fixture.match.expected);
  assert.equal(fixture.match.expected[0].score, 100);
  assert.equal(fixture.match.expected[1].score, 85);
});

test("brief reference agrees with core for dedupe keys, scams, verification and status labels", () => {
  for (const job of fixture.dedupe.input) {
    assert.equal(dedupeKey(job), briefReferenceKey(job));
    assert.equal(isScamListing(job), briefReferenceScam(job));
    assert.equal(verificationFor(job), briefReferenceVerification(job));
  }
  assert.equal(matchStatus(69), "Low match");
  assert.equal(matchStatus(70), "Potential match");
  assert.equal(matchStatus(85), "Strong match");
});
