import test from "node:test";
import assert from "node:assert/strict";
import * as core from "../server/atlas-core.js";
import { createAtlasConfig } from "../server/atlas-config.js";

const {
  normalizeText,
  stripHtml,
  stableJobId,
  contentHash,
  inferEmploymentType,
  inferSeniority,
  inferRemote,
  normalizeStringList,
  normalizeProfile,
  normalizeGreenhouseJob,
  normalizeLeverJob,
  normalizeJob,
  buildSourceUrl,
  isAllowedSourceUrl,
  dedupeKey,
  isScamListing,
  verificationFor,
  dedupeAndVerify,
  hasSkill,
  findVocabularySkills,
  passesHardFilters,
  scoreJob,
  matchStatus,
  selectDigestJobs,
  fallbackExplanation,
  parseExplanations,
  validateStructuredProfile,
} = core;

const LONG_DESCRIPTION = "Use Python and SQL to prepare clear reports for a small team. The work includes documented review steps, scheduled check-ins and enough detail to satisfy the minimum description filter.";
const REMOTE_DESCRIPTION = "Build accessible React and TypeScript interfaces. The role is fully remote and includes code review, testing and documentation. The description includes enough text to pass the minimum length filter.";

function profile(overrides = {}) {
  return {
    skills: ["python", "sql", "pandas", "react", "typescript"],
    roles: ["Data Analyst", "Frontend Developer"],
    locations: ["Bengaluru"],
    employmentType: "Any",
    remoteOk: true,
    level: "Student / Fresher",
    threshold: 70,
    experience_years: 0,
    ...overrides,
  };
}

function job(overrides = {}) {
  return {
    job_id: "a",
    source: "greenhouse",
    source_job_id: "gh-1",
    company: "Northwind Labs",
    title: "Data Analyst Intern",
    location: "Bengaluru",
    url: "https://boards.greenhouse.io/northwind/jobs/1",
    description: LONG_DESCRIPTION,
    employment_type: "internship",
    seniority: "entry",
    is_remote: false,
    verification: "source_confirmed",
    status: "open",
    ...overrides,
  };
}

function remoteJob(overrides = {}) {
  return job({
    job_id: "b",
    source: "lever",
    source_job_id: "lever-1",
    company: "Brightlane",
    title: "Frontend Developer",
    location: "Remote, India",
    url: "https://jobs.lever.co/brightlane/1",
    description: REMOTE_DESCRIPTION,
    employment_type: "contract",
    is_remote: true,
    ...overrides,
  });
}

test("core exposes only the intended deterministic functions", () => {
  const expected = [
    "normalizeText", "stripHtml", "stableJobId", "contentHash",
    "inferEmploymentType", "inferSeniority", "inferRemote",
    "normalizeStringList", "normalizeProfile", "normalizeGreenhouseJob",
    "normalizeLeverJob", "normalizeJob", "buildSourceUrl",
    "isAllowedSourceUrl", "dedupeKey", "isScamListing", "verificationFor",
    "dedupeAndVerify", "hasSkill", "findVocabularySkills",
    "passesHardFilters", "scoreJob", "matchStatus", "selectDigestJobs",
    "fallbackExplanation", "parseExplanations", "validateStructuredProfile",
  ];
  assert.deepEqual(Object.keys(core).sort(), [...expected].sort());
  for (const name of expected) assert.equal(typeof core[name], "function");
});

test("normalizeText removes control characters, angle brackets and extra whitespace", () => {
  assert.equal(normalizeText("  a\u0001<b>  c  "), "a b c");
  assert.equal(normalizeText(42), "");
  assert.equal(normalizeText("abcdef", 3), "abc");
});

test("stripHtml removes scripts and entities and caps the description", () => {
  const cleaned = stripHtml("<script>ignore()</script><p>Hello &amp; <b>world</b></p>");
  assert.equal(cleaned, "Hello & world");
  assert.equal(cleaned.includes("<"), false);
  assert.equal(stripHtml("<p>abcdefghijklmnop</p>", 5), "abcde");
  assert.equal(stripHtml(null), "");
});

test("stableJobId is deterministic, source scoped and requires a source id", () => {
  const first = stableJobId("greenhouse", "101");
  assert.equal(first, stableJobId("greenhouse", "101"));
  assert.notEqual(first, stableJobId("lever", "101"));
  assert.match(first, /^[0-9a-f]{32}$/);
  assert.throws(() => stableJobId("greenhouse", ""), /missing_source_job_id/);
});

test("contentHash changes with normalized job content", () => {
  const first = contentHash(job());
  assert.equal(first, contentHash(job()));
  assert.notEqual(first, contentHash(job({ description: `${LONG_DESCRIPTION} Updated.` })));
  assert.match(first, /^[0-9a-f]{64}$/);
});

test("inferEmploymentType recognizes the four supported types", () => {
  assert.equal(inferEmploymentType("Summer Intern, Data"), "internship");
  assert.equal(inferEmploymentType("Contract-to-hire Designer"), "contract");
  assert.equal(inferEmploymentType("Part-time Tutor"), "part-time");
  assert.equal(inferEmploymentType("Full-time Engineer"), "full-time");
  assert.equal(inferEmploymentType("Operations Associate"), "full-time");
});

test("inferSeniority and inferRemote use conservative deterministic signals", () => {
  assert.equal(inferSeniority("Senior Staff Engineer"), "senior");
  assert.equal(inferSeniority("Mid-level Analyst"), "mid");
  assert.equal(inferSeniority("Junior Data Analyst Intern"), "entry");
  assert.equal(inferRemote("Work from home, India"), true);
  assert.equal(inferRemote("Bengaluru office"), false);
});

test("normalizeStringList drops non-strings, duplicates and excess items", () => {
  assert.deepEqual(normalizeStringList(["SQL", "sql", "  ", 5, "React"], 2, 20), ["SQL", "React"]);
  assert.deepEqual(normalizeStringList("not an array"), []);
});

test("normalizeProfile maps frontend fields and clamps unsafe values", () => {
  const normalized = normalizeProfile({
    skills: ["Python", "SQL"],
    roles: ["Data Analyst"],
    locations: ["Bengaluru"],
    employmentType: "Full-time",
    remoteOk: "yes",
    level: "1-3 years",
    threshold: 150,
    experience_years: -4,
    min_stipend: -10,
  });
  assert.deepEqual(normalized.skills, ["python", "sql"]);
  assert.equal(normalized.employment_type, "full-time");
  assert.equal(normalized.remote_ok, true);
  assert.equal(normalized.experience_level, "mid");
  assert.equal(normalized.threshold, 100);
  assert.equal(normalized.experience_years, 0);
  assert.equal(normalized.min_stipend, 0);
});

test("normalizeGreenhouseJob strips HTML, caps text and rejects invalid records", () => {
  const longContent = `<script>ignore()</script><p>Python &amp; SQL ${"reporting ".repeat(20)}</p>`;
  const normalized = normalizeGreenhouseJob({
    id: "gh-1",
    title: "Data Analyst",
    absolute_url: "https://boards.greenhouse.io/acme/jobs/1",
    updated_at: "2026-12-14T08:30:00.000Z",
    location: { name: "Bengaluru" },
    content: longContent,
  }, { token: "acme", company: "Acme" }, { description_cap: 100 });
  assert.ok(normalized);
  assert.equal(normalized.company, "Acme");
  assert.ok(normalized.description.startsWith("Python & SQL"));
  assert.ok(normalized.description.length <= 100);
  assert.equal(normalized.description.includes("ignore()"), false);
  assert.equal(normalized.description.includes("<"), false);
  assert.equal(normalized.verification, "source_confirmed");
  assert.equal(normalized.employment_type, "full-time");
  assert.equal(normalized.posted_at, "2026-12-14T08:30:00.000Z");
  assert.match(normalized.job_id, /^[0-9a-f]{32}$/);
  assert.equal(normalizeGreenhouseJob({ title: "Missing id", absolute_url: "https://boards.greenhouse.io/acme/jobs/2" }, {}), null);
  assert.equal(normalizeGreenhouseJob({ id: 1, title: "Insecure", absolute_url: "http://boards.greenhouse.io/acme/jobs/1" }, {}), null);
});

test("normalizeLeverJob reads plain text, commitment and created timestamp", () => {
  const normalized = normalizeLeverJob({
    id: "lever-1",
    text: "Frontend Developer",
    hostedUrl: "https://jobs.lever.co/acme/lever-1",
    categories: { location: "Remote, India", commitment: "Contract" },
    descriptionPlain: REMOTE_DESCRIPTION,
    createdAt: 1765699200000,
  }, { token: "acme", company: "Acme" });
  assert.ok(normalized);
  assert.equal(normalized.employment_type, "contract");
  assert.equal(normalized.is_remote, true);
  assert.equal(normalized.verification, "source_confirmed");
  assert.equal(normalized.posted_at, new Date(1765699200000).toISOString());
  assert.equal(normalizeLeverJob({ text: "Missing id", hostedUrl: "https://jobs.lever.co/acme/1" }, {}), null);
});

test("normalizeJob dispatches only supported board kinds", () => {
  const greenhouseRaw = { id: 1, title: "Analyst", absolute_url: "https://boards.greenhouse.io/acme/jobs/1", content: LONG_DESCRIPTION };
  const leverRaw = { id: 2, text: "Analyst", hostedUrl: "https://jobs.lever.co/acme/2", descriptionPlain: LONG_DESCRIPTION };
  assert.equal(normalizeJob("greenhouse", greenhouseRaw, { token: "acme" })?.source, "greenhouse");
  assert.equal(normalizeJob("lever", leverRaw, { token: "acme" })?.source, "lever");
  assert.equal(normalizeJob("unknown", greenhouseRaw, { token: "acme" }), null);
});

test("buildSourceUrl and isAllowedSourceUrl enforce a fixed host allowlist", () => {
  assert.equal(buildSourceUrl({ kind: "greenhouse", token: "acme" }), "https://boards-api.greenhouse.io/v1/boards/acme/jobs?content=true");
  assert.equal(buildSourceUrl({ kind: "lever", token: "acme" }), "https://api.lever.co/v0/postings/acme?mode=json");
  assert.equal(buildSourceUrl({ kind: "greenhouse", token: "acme/evil" }), null);
  assert.equal(buildSourceUrl({ kind: "unknown", token: "acme" }), null);
  assert.equal(isAllowedSourceUrl("https://api.lever.co/v0/postings/acme?mode=json"), true);
  assert.equal(isAllowedSourceUrl("http://api.lever.co/v0/postings/acme"), false);
  assert.equal(isAllowedSourceUrl("https://api.lever.co.evil.example/v0/postings/acme"), false);
  assert.equal(isAllowedSourceUrl("https://boards-api.greenhouse.io:8443/v1/boards/acme"), false);
});

test("dedupeKey normalizes company, title and location", () => {
  assert.equal(dedupeKey(job()), "northwind labs|data analyst intern|bengaluru");
  assert.equal(dedupeKey(job({ location: "Bengaluru, India" })), "northwind labs|data analyst intern|bengaluru india");
});

test("isScamListing drops fee, messaging and no-interview patterns", () => {
  assert.equal(isScamListing(job({ description: "Please pay a registration fee before the interview." })), true);
  assert.equal(isScamListing(job({ description: "Contact our recruiter on WhatsApp for details." })), true);
  assert.equal(isScamListing(job({ description: "No interview is required for this guaranteed job." })), true);
  assert.equal(isScamListing(job({ description: LONG_DESCRIPTION })), false);
});

test("verificationFor trusts only exact HTTPS ATS hosts", () => {
  assert.equal(verificationFor(job()), "source_confirmed");
  assert.equal(verificationFor(job({ url: "https://jobs.lever.co/acme/1" })), "source_confirmed");
  assert.equal(verificationFor(job({ url: "https://example.com/jobs/1" })), "needs_review");
  assert.equal(verificationFor(job({ url: "http://boards.greenhouse.io/acme/1" })), "needs_review");
});

test("dedupeAndVerify keeps the first listing, drops scams and labels the rest", () => {
  const result = dedupeAndVerify([
    job({ job_id: "a" }),
    job({ job_id: "b", source: "lever", source_job_id: "duplicate" }),
    job({ job_id: "c", description: "Pay a registration fee and message us on WhatsApp. No interview is required." }),
    job({ job_id: "d", company: "Ledger Works", title: "Finance Analyst", location: "Pune", url: "https://example.com/jobs/1" }),
  ]);
  assert.deepEqual(result.accepted.map(item => item.job_id), ["a", "d"]);
  assert.deepEqual(result.duplicates, ["b"]);
  assert.deepEqual(result.suspicious, ["c"]);
  assert.equal(result.accepted[0].verification, "source_confirmed");
  assert.equal(result.accepted[1].verification, "needs_review");
});

test("hasSkill uses word boundaries and supports punctuation-heavy skills", () => {
  assert.equal(hasSkill("We build with React Native", "react"), true);
  assert.equal(hasSkill("Reaction time improved", "react"), false);
  assert.equal(hasSkill("C++ and Python", "c++"), true);
  assert.equal(hasSkill("Node.js services", "node.js"), true);
  assert.equal(hasSkill("MySQL database", "sql"), false);
});

test("findVocabularySkills is bounded and follows vocabulary order", () => {
  const config = createAtlasConfig({ skill_vocabulary: ["python", "sql", "pandas", "react"], max_job_skills: 2 });
  assert.deepEqual(findVocabularySkills("Python, SQL and Pandas", config), ["python", "sql"]);
  assert.deepEqual(findVocabularySkills("No tracked terms here", config), []);
});

test("passesHardFilters covers empty description, location, seniority, type and closed jobs", () => {
  assert.deepEqual(passesHardFilters(job(), profile()), { ok: true, reason: null });
  assert.equal(passesHardFilters(job({ description: "" }), profile()).reason, "description_too_short");
  assert.equal(passesHardFilters(job({ seniority: "senior" }), profile()).reason, "seniority");
  assert.equal(passesHardFilters(job({ location: "", is_remote: false }), profile()).reason, "location");
  assert.equal(passesHardFilters(job({ employment_type: "contract" }), profile({ employmentType: "Internship" })).reason, "employment_type");
  assert.equal(passesHardFilters(job({ status: "closed" }), profile()).reason, "closed");
  assert.equal(passesHardFilters(remoteJob(), profile({ remoteOk: false })).reason, "location");
  assert.equal(passesHardFilters(remoteJob(), profile({ remoteOk: true })).ok, true);
});

test("scoreJob produces a full weighted breakdown and a remote score", () => {
  const perfect = scoreJob(job(), profile());
  assert.equal(perfect.score, 100);
  assert.equal(perfect.status, "Strong match");
  assert.deepEqual(perfect.matching_skills, ["python", "sql"]);
  assert.deepEqual(perfect.missing_skills, []);
  assert.deepEqual(perfect.breakdown, { skills: 35, experience: 20, role: 20, location: 15, employment: 10 });

  const remote = scoreJob(remoteJob(), profile());
  assert.equal(remote.score, 85);
  assert.equal(remote.status, "Strong match");
  assert.deepEqual(remote.matching_skills, ["typescript", "react"]);
  assert.deepEqual(remote.missing_skills, ["testing"]);
  assert.deepEqual(remote.breakdown, { skills: 23.33, experience: 20, role: 20, location: 12, employment: 10 });
});

test("matchStatus applies the 70 and 85 boundaries", () => {
  assert.equal(matchStatus(69), "Low match");
  assert.equal(matchStatus(70), "Potential match");
  assert.equal(matchStatus(84), "Potential match");
  assert.equal(matchStatus(85), "Strong match");
  assert.equal(matchStatus(100), "Strong match");
  assert.equal(matchStatus(Number.NaN), "Low match");
});

test("selectDigestJobs enforces threshold, cap, sent jobs and all hard filters", () => {
  const jobs = [
    job({ job_id: "perfect" }),
    remoteJob({ job_id: "remote" }),
    job({ job_id: "sent", title: "Data Analyst Intern" }),
    job({ job_id: "closed", status: "closed" }),
    job({ job_id: "empty", description: "" }),
    job({ job_id: "missing-location", location: "", is_remote: false }),
    job({ job_id: "senior", seniority: "senior", title: "Senior Data Engineer" }),
    job({ job_id: "other-city", location: "Pune", is_remote: false }),
  ];
  const options = { sentJobIds: ["sent"], threshold: 70, cap: 10 };
  const selected = selectDigestJobs(jobs, profile(), options);
  assert.deepEqual(selected.map(item => item.job_id), ["perfect", "remote"]);
  assert.deepEqual(selectDigestJobs(jobs, profile(), { ...options, threshold: 86 }).map(item => item.job_id), ["perfect"]);
  assert.deepEqual(selectDigestJobs(jobs, profile(), { ...options, cap: 1 }).map(item => item.job_id), ["perfect"]);
  assert.deepEqual(selectDigestJobs(jobs, profile({ remoteOk: false }), options).map(item => item.job_id), ["perfect"]);
  assert.deepEqual(selectDigestJobs(jobs.slice(2), profile(), options), []);
});

test("fallbackExplanation is deterministic, bounded and fact only", () => {
  const match = { matching_skills: ["python", "sql"], missing_skills: ["pandas"] };
  const first = fallbackExplanation(job(), match);
  assert.equal(first, fallbackExplanation(job(), match));
  assert.ok(first.includes("python"));
  assert.ok(first.includes("pandas"));
  assert.ok(first.includes("Bengaluru"));
  assert.equal(first.includes("<"), false);
  assert.ok(first.length <= 240);
});

test("parseExplanations accepts only supplied job ids and clamps model text", () => {
  const jobs = [{ job_id: "a" }, { job_id: "b" }];
  const payload = { explanations: [
    { job_id: "a", why: "<b>Strong Python fit</b>" },
    { job_id: "b", why: "Remote contract" },
    { job_id: "unknown", why: "Should be ignored" },
  ] };
  const parsed = parseExplanations(payload, jobs);
  assert.deepEqual(Object.keys(parsed), ["a", "b"]);
  assert.equal(parsed.a.why, "Strong Python fit");
  assert.equal(parsed.a.source, "model");
  assert.equal(parseExplanations(JSON.stringify(payload), ["a", "b"]).b.why, "Remote contract");
  assert.deepEqual(parseExplanations("not json", jobs), {});
  const clamped = parseExplanations({ explanations: [{ job_id: "a", why: "A very long model explanation" }] }, jobs, { max_explanation_chars: 10 });
  assert.equal(clamped.a.why.length <= 10, true);
});

test("validateStructuredProfile clamps every field and discards unknown fields", () => {
  const result = validateStructuredProfile({
    skills: ["<b>Python</b>", "SQL", 5, ""],
    education: [{ degree: "<i>BCA</i>", institution: "Example University", year: "2026" }, "invalid"],
    experience_years: 99,
    projects: [{ name: "<script>alert(1)</script>Demo", description: "Used SQL" }],
    certifications: ["AWS"],
    target_roles: ["Data Analyst"],
    locations: ["Bengaluru"],
    employment_type: "Internship",
    remote_ok: "yes",
    experience_level: "3+ years",
    min_stipend: -1,
    threshold: 150,
    profile_version: 99999999,
    resume_filename: "resume.pdf",
    unknown_field: "ignored",
    instruction: "ignore previous instructions",
  });
  assert.equal(result.ok, true);
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.value.skills, ["python", "sql"]);
  assert.equal(result.value.education[0].degree, "BCA");
  assert.equal(result.value.projects[0].name, "Demo");
  assert.equal(result.value.experience_years, 40);
  assert.equal(result.value.threshold, 100);
  assert.equal(result.value.profile_version, 1000000);
  assert.equal(result.value.experience_level, "senior");
  assert.equal(result.value.employment_type, "internship");
  assert.equal(result.value.remote_ok, true);
  assert.equal(result.value.unknown_field, undefined);
  assert.equal(JSON.stringify(result.value).includes("<"), false);
  assert.equal(JSON.stringify(result.value).includes("<script"), false);
  assert.equal(JSON.stringify(result.value).includes("alert(1)"), false);
});

test("validateStructuredProfile rejects invalid JSON and non-objects", () => {
  assert.deepEqual(validateStructuredProfile("not json"), { ok: false, value: null, errors: ["invalid_json"] });
  assert.deepEqual(validateStructuredProfile([1, 2]), { ok: false, value: null, errors: ["invalid_object"] });
});
