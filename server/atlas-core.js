/**
 * Deterministic Atlas business logic.
 *
 * This module has no network or database access. All inputs are treated as
 * untrusted data. The shipped behaviour is transcribed from the written Atlas
 * task brief; exact parity with the source workflow export is still pending
 * because that export was not supplied in this run.
 */

import { createHash } from "node:crypto";
import { createAtlasConfig } from "./atlas-config.js";

const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const DEFAULT_CONFIG = createAtlasConfig();

function asConfig(value) {
  return value ? createAtlasConfig(value) : DEFAULT_CONFIG;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function clampNumber(value, min, max, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? clamp(number, min, max) : fallback;
}

function cleanText(value, maxLength = 1000) {
  if (typeof value !== "string") return "";
  const boundedSource = value.slice(0, Math.min(50000, Math.max(20000, maxLength * 4)));
  return boundedSource
    .replace(CONTROL_CHARS, " ")
    .replace(/\p{Extended_Pictographic}/gu, " ")
    .replace(/[<>]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

/** Clean a bounded string while preserving ordinary punctuation and case. */
export function normalizeText(value, maxLength = 1000) {
  return cleanText(value, maxLength);
}

/** Strip HTML, decode common entities, remove control characters and cap output. */
export function stripHtml(value, maxLength = 2500) {
  if (typeof value !== "string") return "";
  const source = value.slice(0, 20000)
    .replace(/<(script|style|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;|&apos;|&#x0?27;/gi, "'");
  return cleanText(source, maxLength);
}

function normalizeKeyPart(value) {
  return cleanText(value, 500)
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function normalizeSkillName(value) {
  return cleanText(value, 100).toLowerCase().replace(/\s+/g, " ");
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizeBoolean(value, fallback = false) {
  if (typeof value === "boolean") return value;
  if (value === 1 || value === "1" || value === "true" || value === "yes") return true;
  if (value === 0 || value === "0" || value === "false" || value === "no") return false;
  return fallback;
}

function normalizeEmploymentType(value, config) {
  const cleaned = cleanText(value, 40).toLowerCase().replace(/[_\s]+/g, "-");
  if (cleaned === "any" || cleaned === "") return "any";
  return config.employment_types.includes(cleaned) ? cleaned : "any";
}

function canonicalExperienceLevel(value, config) {
  const cleaned = cleanText(value, 60).toLowerCase();
  return config.experience_level_aliases[cleaned] || (["entry", "mid", "senior"].includes(cleaned) ? cleaned : "entry");
}

/** Normalize a bounded list without accepting non-string entries. */
export function normalizeStringList(value, maxItems = 50, maxLength = 100) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  const output = [];
  for (const item of value) {
    const cleaned = stripHtml(item, maxLength);
    const key = cleaned.toLowerCase();
    if (!cleaned || seen.has(key)) continue;
    seen.add(key);
    output.push(cleaned);
    if (output.length >= maxItems) break;
  }
  return output;
}

function normalizeObjectList(value, fields, maxItems, maxLength) {
  if (!Array.isArray(value)) return [];
  return value.slice(0, maxItems)
    .filter(item => item && typeof item === "object" && !Array.isArray(item))
    .map(item => Object.fromEntries(fields.map(field => [field, stripHtml(item[field], maxLength)])))
    .filter(item => Object.values(item).some(Boolean));
}

function toIsoTimestamp(value) {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    const milliseconds = value < 1e12 ? value * 1000 : value;
    const date = new Date(milliseconds);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  }
  if (typeof value === "string" && value.trim()) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  }
  return null;
}

function safeHttpsUrl(value) {
  if (typeof value !== "string" || value.length > 2048) return "";
  try {
    const parsed = new URL(value.trim());
    if (parsed.protocol !== "https:" || parsed.port || parsed.username || parsed.password) return "";
    return parsed.toString();
  } catch {
    return "";
  }
}

/** Stable job identifier from source and source job id. */
export function stableJobId(source, sourceJobId) {
  const cleanSource = normalizeKeyPart(source) || "unknown";
  const cleanId = normalizeText(String(sourceJobId ?? ""), 200);
  if (!cleanId) throw new Error("missing_source_job_id");
  return createHash("sha256").update(`${cleanSource}:${cleanId}`).digest("hex").slice(0, 32);
}

/** Stable hash of the job content that can change independently of the job id. */
export function contentHash(job) {
  const parts = [
    normalizeText(job?.source, 40),
    normalizeText(job?.company, 200),
    normalizeText(job?.title, 200),
    normalizeText(job?.location, 200),
    normalizeText(job?.url, 2048),
    normalizeText(job?.description, 2500),
    normalizeText(job?.employment_type, 40),
    normalizeText(job?.seniority, 40),
    String(Boolean(job?.is_remote)),
  ];
  return createHash("sha256").update(JSON.stringify(parts)).digest("hex");
}

export function inferEmploymentType(value) {
  const text = normalizeKeyPart(value);
  if (/\bintern(ship)?\b|\bco op\b|\bapprentice\b/.test(text)) return "internship";
  if (/\bcontract\b|\bcontractor\b|\bfreelance\b/.test(text)) return "contract";
  if (/\bpart time\b/.test(text)) return "part-time";
  if (/\bfull time\b|\bpermanent\b/.test(text)) return "full-time";
  return "full-time";
}

export function inferSeniority(value) {
  const text = normalizeKeyPart(value);
  if (/\bsenior\b|\blead\b|\bstaff\b|\bprincipal\b|\bmanager\b|\bdirector\b|\barchitect\b|\bhead of\b/.test(text)) return "senior";
  if (/\bmid\b|\bmidlevel\b|\bintermediate\b|\bii\b|\biii\b|\b2 years\b|\b3 years\b/.test(text)) return "mid";
  return "entry";
}

export function inferRemote(value) {
  return /\bremote\b|\bwork from home\b|\bdistributed\b|\banywhere\b/.test(normalizeKeyPart(value));
}

function sourceObject(source, kind) {
  return typeof source === "string"
    ? { kind, token: source, company: source }
    : { kind, ...(source && typeof source === "object" ? source : {}) };
}

function baseJob(fields, config) {
  const title = normalizeText(fields.title, 200);
  const description = stripHtml(fields.description, config.description_cap);
  const location = normalizeText(fields.location, 200);
  const employmentTypeSource = `${title} ${description} ${normalizeText(fields.commitment, 80)}`;
  const job = {
    job_id: stableJobId(fields.source, fields.sourceJobId),
    source: normalizeText(fields.source, 40),
    source_job_id: normalizeText(String(fields.sourceJobId), 200),
    company: normalizeText(fields.company, 200),
    title,
    location,
    url: safeHttpsUrl(fields.url),
    description,
    posted_at: toIsoTimestamp(fields.postedAt),
    employment_type: inferEmploymentType(employmentTypeSource),
    seniority: inferSeniority(`${title} ${description}`),
    is_remote: inferRemote(`${location} ${title} ${description}`),
    verification: "needs_review",
    status: "open",
    first_seen_at: null,
    last_seen_at: null,
    missed_refreshes: 0,
  };
  job.dedupe_key = dedupeKey(job);
  job.content_hash = contentHash(job);
  job.verification = verificationFor(job, config);
  return job;
}

/** Normalize one Greenhouse jobs API record. Returns null for an invalid record. */
export function normalizeGreenhouseJob(raw, source = {}, configOverride) {
  const config = asConfig(configOverride);
  const details = sourceObject(source, "greenhouse");
  const sourceJobId = raw?.id ?? raw?.job_id ?? raw?.external_id;
  if (!raw || typeof raw !== "object" || sourceJobId === undefined || sourceJobId === null || sourceJobId === "") return null;
  const title = normalizeText(raw.title, 200);
  const url = safeHttpsUrl(raw.absolute_url || raw.url || "");
  if (!title || !url) return null;
  try {
    return baseJob({
      source: "greenhouse",
      sourceJobId,
      company: details.company || details.token || "",
      title,
      location: raw.location?.name ?? raw.location ?? "",
      url,
      description: raw.content ?? raw.description ?? "",
      postedAt: raw.first_published_at ?? raw.updated_at ?? raw.created_at,
      commitment: raw.metadata?.employment_type ?? raw.employment_type ?? "",
    }, config);
  } catch {
    return null;
  }
}

/** Normalize one Lever postings API record. Returns null for an invalid record. */
export function normalizeLeverJob(raw, source = {}, configOverride) {
  const config = asConfig(configOverride);
  const details = sourceObject(source, "lever");
  const sourceJobId = raw?.id ?? raw?.postingId ?? raw?.slug;
  if (!raw || typeof raw !== "object" || sourceJobId === undefined || sourceJobId === null || sourceJobId === "") return null;
  const title = normalizeText(raw.text ?? raw.title, 200);
  const url = safeHttpsUrl(raw.hostedUrl ?? raw.applyUrl ?? raw.url ?? "");
  if (!title || !url) return null;
  const lists = Array.isArray(raw.lists)
    ? raw.lists.map(item => `${item?.text ?? ""} ${item?.content ?? ""}`).join(" ")
    : "";
  try {
    return baseJob({
      source: "lever",
      sourceJobId,
      company: details.company || details.token || "",
      title,
      location: raw.categories?.location ?? raw.location ?? "",
      url,
      description: raw.descriptionPlain ?? raw.description ?? lists,
      postedAt: raw.createdAt ?? raw.created_at,
      commitment: raw.categories?.commitment ?? raw.commitment ?? "",
    }, config);
  } catch {
    return null;
  }
}

/** Dispatch a raw board record to the matching normalizer. */
export function normalizeJob(kind, raw, source = {}, configOverride) {
  if (kind === "greenhouse") return normalizeGreenhouseJob(raw, source, configOverride);
  if (kind === "lever") return normalizeLeverJob(raw, source, configOverride);
  return null;
}

/** Build an allowlisted ATS URL. Board tokens are never interpolated as paths. */
export function buildSourceUrl(source, configOverride) {
  const config = asConfig(configOverride);
  const details = typeof source === "string" ? { kind: "greenhouse", token: source } : source;
  const kind = details?.kind;
  const token = normalizeText(details?.token, 100);
  const host = config.source_hosts[kind];
  if (!host || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/.test(token)) return null;
  if (kind === "greenhouse") return `https://${host}/v1/boards/${encodeURIComponent(token)}/jobs?content=true`;
  if (kind === "lever") return `https://${host}/v0/postings/${encodeURIComponent(token)}?mode=json`;
  return null;
}

/** Check an outbound URL against the fixed ATS host allowlist. */
export function isAllowedSourceUrl(url, configOverride) {
  const config = asConfig(configOverride);
  try {
    const parsed = new URL(String(url || ""));
    return parsed.protocol === "https:" && !parsed.port && !parsed.username && !parsed.password &&
      Object.values(config.source_hosts).includes(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

/** Duplicate key is normalized company, title and location. */
export function dedupeKey(job) {
  return [
    normalizeKeyPart(job?.company),
    normalizeKeyPart(job?.title),
    normalizeKeyPart(job?.location),
  ].join("|");
}

/** Drop listings that match configured scam patterns. */
export function isScamListing(job, configOverride) {
  const config = asConfig(configOverride);
  const text = normalizeKeyPart(`${job?.title ?? ""} ${job?.company ?? ""} ${job?.description ?? ""}`);
  if (!text) return false;
  return config.scam_patterns.some(pattern => {
    try {
      return new RegExp(pattern, "i").test(text);
    } catch {
      return false;
    }
  });
}

/** Trust only exact HTTPS ATS hosts from configuration. */
export function verificationFor(job, configOverride) {
  const config = asConfig(configOverride);
  const url = safeHttpsUrl(job?.url || "");
  if (!url) return "needs_review";
  try {
    const hostname = new URL(url).hostname.toLowerCase();
    return config.trusted_ats_hosts.includes(hostname) ? "source_confirmed" : "needs_review";
  } catch {
    return "needs_review";
  }
}

/** First listing wins; scam listings are dropped; remaining listings get a label. */
export function dedupeAndVerify(jobs, configOverride) {
  const config = asConfig(configOverride);
  const accepted = [];
  const duplicates = [];
  const suspicious = [];
  const seen = new Set();
  for (const job of Array.isArray(jobs) ? jobs : []) {
    if (!job || typeof job !== "object") continue;
    const jobId = job.job_id || null;
    if (isScamListing(job, config)) {
      suspicious.push(jobId);
      continue;
    }
    const key = dedupeKey(job);
    if (seen.has(key)) {
      duplicates.push(jobId);
      continue;
    }
    seen.add(key);
    accepted.push({ ...job, verification: verificationFor(job, config), dedupe_key: key });
  }
  return { accepted, duplicates, suspicious };
}

/** Word-boundary skill match that supports punctuation such as C++ and Node.js. */
export function hasSkill(text, skill) {
  const source = cleanText(text, 20000).toLowerCase();
  const term = cleanText(skill, 100).toLowerCase();
  if (!source || !term) return false;
  const pattern = escapeRegExp(term).replace(/ /g, "\\s+");
  const left = /^[a-z0-9]/.test(term) ? "(?<![a-z0-9_])" : "";
  const right = /[a-z0-9]$/.test(term) ? "(?![a-z0-9_])" : "";
  return new RegExp(`${left}${pattern}${right}`, "i").test(source);
}

/** Extract a bounded, deterministic list of vocabulary skills from job text. */
export function findVocabularySkills(text, configOverride) {
  const config = asConfig(configOverride);
  const found = [];
  for (const skill of config.skill_vocabulary) {
    if (hasSkill(text, skill)) found.push(skill);
    if (found.length >= config.max_job_skills) break;
  }
  return found;
}

/** Convert frontend or database profile shapes into the canonical match shape. */
export function normalizeProfile(profile, configOverride) {
  const config = asConfig(configOverride);
  const input = profile && typeof profile === "object" ? profile : {};
  return {
    skills: normalizeStringList(input.skills, 100, 80).map(skill => normalizeSkillName(skill)),
    target_roles: normalizeStringList(input.target_roles ?? input.roles, 20, 80),
    locations: normalizeStringList(input.locations, 20, 80),
    employment_type: normalizeEmploymentType(input.employment_type ?? input.employmentType, config),
    remote_ok: normalizeBoolean(input.remote_ok ?? input.remoteOk, false),
    experience_level: canonicalExperienceLevel(input.experience_level ?? input.level, config),
    experience_years: clampNumber(input.experience_years, 0, 40, 0),
    min_stipend: Math.round(clampNumber(input.min_stipend, 0, 10000000, 0)),
    threshold: Math.round(clampNumber(input.threshold, 0, 100, config.default_threshold)),
  };
}

function cityMatch(job, profile) {
  const jobLocation = normalizeKeyPart(job?.location);
  if (!jobLocation) return false;
  const jobTokens = new Set(jobLocation.split(" ").filter(Boolean));
  return profile.locations.some(location => {
    const tokens = normalizeKeyPart(location).split(" ").filter(Boolean);
    return tokens.length > 0 && tokens.every(token => jobTokens.has(token));
  });
}

function remoteMatch(job, profile) {
  return Boolean(job?.is_remote) && profile.remote_ok;
}

/** Deterministic hard filters applied before any weighted score. */
export function passesHardFilters(job, profile, configOverride) {
  const config = asConfig(configOverride);
  const normalized = normalizeProfile(profile, config);
  if (!job || typeof job !== "object") return { ok: false, reason: "invalid_job" };
  if (job.status === "closed") return { ok: false, reason: "closed" };
  if (cleanText(job.description, config.description_cap).length < config.min_description_chars) {
    return { ok: false, reason: "description_too_short" };
  }
  if (normalized.employment_type !== "any" && job.employment_type !== normalized.employment_type) {
    return { ok: false, reason: "employment_type" };
  }
  if (!cityMatch(job, normalized) && !remoteMatch(job, normalized)) {
    return { ok: false, reason: "location" };
  }
  const allowed = config.seniority_allowances[normalized.experience_level] || config.seniority_allowances.entry;
  if (!allowed.includes(job.seniority)) return { ok: false, reason: "seniority" };
  return { ok: true, reason: null };
}

function rounded(value) {
  return Number(value.toFixed(2));
}

/** Weighted score out of 100 with an explainable breakdown. */
export function scoreJob(job, profile, configOverride) {
  const config = asConfig(configOverride);
  const normalized = normalizeProfile(profile, config);
  const weights = config.match_weights;
  const jobText = `${normalizeText(job?.title, 200)} ${cleanText(job?.description, config.description_cap)}`;
  const jobSkills = findVocabularySkills(jobText, config);
  const profileSkills = new Set(normalized.skills);
  const matchingSkills = jobSkills.filter(skill => profileSkills.has(normalizeSkillName(skill)));
  const missingSkills = jobSkills.filter(skill => !profileSkills.has(normalizeSkillName(skill)));

  const skillsScore = jobSkills.length
    ? weights.skills * matchingSkills.length / jobSkills.length
    : 0;
  const requiredYears = config.seniority_required_years[job?.seniority] ?? 0;
  const experienceScore = weights.experience *
    Math.min(1, (normalized.experience_years + 1) / (requiredYears + 1));
  const title = cleanText(job?.title, 200).toLowerCase();
  const roleHits = normalized.target_roles.filter(role => hasSkill(title, role));
  const titleTokens = new Set(normalizeKeyPart(title).split(" ").filter(token => token.length > 2));
  const roleTokens = [...new Set(normalized.target_roles
    .flatMap(role => normalizeKeyPart(role).split(" "))
    .filter(token => token.length > 2))];
  const overlap = roleTokens.filter(token => titleTokens.has(token)).length;
  const roleScore = roleHits.length ? weights.role : Math.min(weights.role, overlap * 5);
  const locationScore = cityMatch(job, normalized)
    ? weights.location
    : remoteMatch(job, normalized)
      ? weights.location * 0.8
      : 0;
  const employmentScore = normalized.employment_type === "any" ||
    job?.employment_type === normalized.employment_type
    ? weights.employment
    : 0;
  const total = clamp(Math.round(
    skillsScore + experienceScore + roleScore + locationScore + employmentScore,
  ), 0, 100);

  return {
    score: total,
    status: matchStatus(total, config),
    matching_skills: matchingSkills,
    missing_skills: missingSkills,
    breakdown: {
      skills: rounded(skillsScore),
      experience: rounded(experienceScore),
      role: rounded(roleScore),
      location: rounded(locationScore),
      employment: rounded(employmentScore),
    },
  };
}

/** Status label from configured score thresholds. */
export function matchStatus(score, configOverride) {
  const config = asConfig(configOverride);
  const value = Number(score);
  if (!Number.isFinite(value)) return "Low match";
  if (value >= config.status_thresholds.strong) return "Strong match";
  if (value >= config.status_thresholds.potential) return "Potential match";
  return "Low match";
}

/** Select new, qualifying, threshold-passing jobs for one user digest. */
export function selectDigestJobs(jobs, profile, options = {}, configOverride) {
  const config = asConfig(configOverride);
  const normalized = normalizeProfile(profile, config);
  const threshold = clampNumber(options.threshold ?? normalized.threshold, 0, 100, config.default_threshold);
  const cap = Math.min(config.max_digest_jobs, Math.max(1, Math.floor(clampNumber(options.cap, 1, config.max_digest_jobs, config.max_digest_jobs))));
  const sent = new Set(Array.from(options.sentJobIds || []).map(String));
  const candidates = [];
  for (const job of Array.isArray(jobs) ? jobs : []) {
    if (!job || typeof job !== "object" || sent.has(String(job.job_id))) continue;
    if (!passesHardFilters(job, normalized, config).ok) continue;
    const scored = scoreJob(job, normalized, config);
    if (scored.score < threshold) continue;
    candidates.push({
      ...job,
      score: scored.score,
      status_label: scored.status,
      matching_skills: scored.matching_skills,
      missing_skills: scored.missing_skills,
      breakdown: scored.breakdown,
    });
  }
  candidates.sort((a, b) =>
    b.score - a.score ||
    normalizeKeyPart(a.title).localeCompare(normalizeKeyPart(b.title)) ||
    String(a.job_id).localeCompare(String(b.job_id)));
  return candidates.slice(0, cap);
}

/** Deterministic, fact-only explanation used when the model call fails. */
export function fallbackExplanation(job, match = {}, configOverride) {
  const config = asConfig(configOverride);
  const matching = normalizeStringList(match.matching_skills ?? job?.matching_skills, 5, 60);
  const missing = normalizeStringList(match.missing_skills ?? job?.missing_skills, 5, 60);
  const matchingText = matching.length ? matching.join(", ") : "none of the tracked skills";
  const missingText = missing.length ? missing.join(", ") : "no tracked gaps";
  const location = cleanText(job?.location, 100) || "location not listed";
  const employment = cleanText(job?.employment_type, 40) || "employment type not listed";
  const seniority = cleanText(job?.seniority, 40) || "seniority not listed";
  const text = `Matched ${matchingText}. Missing from the profile: ${missingText}. This is a ${employment} ${seniority} role in ${location}.`;
  return cleanText(text, config.max_explanation_chars);
}

/** Validate model explanations against supplied job ids and clamp all text. */
export function parseExplanations(payload, jobs, configOverride) {
  const config = asConfig(configOverride);
  let input = payload;
  if (typeof payload === "string") {
    try {
      input = JSON.parse(payload);
    } catch {
      return {};
    }
  }
  if (!input || typeof input !== "object" || !Array.isArray(input.explanations)) return {};
  const allowed = new Set((Array.isArray(jobs) ? jobs : [])
    .map(job => String(typeof job === "string" ? job : job?.job_id || ""))
    .filter(Boolean));
  const output = {};
  for (const item of input.explanations) {
    const jobId = String(item?.job_id || "");
    if (!allowed.has(jobId) || Object.hasOwn(output, jobId)) continue;
    const why = stripHtml(item?.why, config.max_explanation_chars);
    if (!why) continue;
    output[jobId] = { job_id: jobId, why, source: "model" };
  }
  return output;
}

/**
 * Validate and clamp structured profile output from a model. Unknown fields are
 * discarded. No raw resume text, URLs, shell text, or SQL is accepted.
 */
export function validateStructuredProfile(raw, configOverride) {
  const config = asConfig(configOverride);
  let input = raw;
  if (typeof raw === "string") {
    try {
      input = JSON.parse(raw);
    } catch {
      return { ok: false, value: null, errors: ["invalid_json"] };
    }
  }
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, value: null, errors: ["invalid_object"] };
  }
  const value = {
    skills: normalizeStringList(input.skills, 100, 80).map(skill => normalizeSkillName(skill)),
    education: normalizeObjectList(input.education, ["degree", "institution", "year"], 10, 120),
    experience_years: clampNumber(input.experience_years, 0, 40, 0),
    projects: normalizeObjectList(input.projects, ["name", "description"], 10, 240),
    certifications: normalizeStringList(input.certifications, 50, 100),
    target_roles: normalizeStringList(input.target_roles ?? input.roles, 20, 80),
    locations: normalizeStringList(input.locations, 20, 80),
    employment_type: normalizeEmploymentType(input.employment_type ?? input.employmentType, config),
    remote_ok: normalizeBoolean(input.remote_ok ?? input.remoteOk, false),
    experience_level: canonicalExperienceLevel(input.experience_level ?? input.level, config),
    min_stipend: Math.round(clampNumber(input.min_stipend, 0, 10000000, 0)),
    threshold: Math.round(clampNumber(input.threshold, 0, 100, config.default_threshold)),
    profile_version: Math.max(1, Math.round(clampNumber(input.profile_version, 1, 1000000, 1))),
    resume_filename: cleanText(input.resume_filename ?? input.resumeName, 255),
  };
  return { ok: true, value, errors: [] };
}
