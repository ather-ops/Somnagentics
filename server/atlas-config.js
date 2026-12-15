/**
 * Atlas configuration defaults.
 *
 * These values are duplicated as JSONB seeds in db/016_atlas_config.sql so an
 * operator can change weights, thresholds, vocabularies, scam patterns, and
 * source lists without editing JavaScript. No secret belongs in this file.
 */

export const ATLAS_DEFAULTS = Object.freeze({
  default_timezone: "Asia/Kolkata",
  digest_interval_hours: 6,
  default_slot_times: ["00:00", "06:00", "12:00", "18:00"],
  default_threshold: 80,
  description_cap: 2500,
  min_description_chars: 80,
  max_digest_jobs: 10,
  max_job_skills: 20,
  max_explanation_chars: 240,
  match_weights: Object.freeze({ skills: 35, experience: 20, role: 20, location: 15, employment: 10 }),
  status_thresholds: Object.freeze({ strong: 85, potential: 70 }),
  trusted_ats_hosts: Object.freeze([
    "boards.greenhouse.io",
    "job-boards.greenhouse.io",
    "boards-api.greenhouse.io",
    "jobs.lever.co",
    "api.lever.co",
  ]),
  source_hosts: Object.freeze({
    greenhouse: "boards-api.greenhouse.io",
    lever: "api.lever.co",
  }),
  source_lists: Object.freeze({
    greenhouse: [],
    lever: [],
  }),
  employment_types: Object.freeze(["internship", "full-time", "part-time", "contract"]),
  experience_level_aliases: Object.freeze({
    "student / fresher": "entry",
    fresher: "entry",
    student: "entry",
    entry: "entry",
    "1-3 years": "mid",
    "1 to 3 years": "mid",
    junior: "mid",
    mid: "mid",
    "3+ years": "senior",
    "3 plus years": "senior",
    experienced: "senior",
    senior: "senior",
  }),
  seniority_allowances: Object.freeze({
    entry: ["entry"],
    mid: ["entry", "mid"],
    senior: ["entry", "mid", "senior"],
  }),
  seniority_required_years: Object.freeze({ entry: 0, mid: 2, senior: 5 }),
  skill_vocabulary: Object.freeze([
    "python", "sql", "pandas", "numpy", "excel", "statistics", "tableau", "power bi",
    "dbt", "spark", "airflow", "data analysis", "business analysis", "product analytics",
    "experimentation", "machine learning", "deep learning", "nlp", "computer vision",
    "pytorch", "tensorflow", "scikit-learn", "rag", "llm", "prompt engineering",
    "javascript", "typescript", "react", "next.js", "vue", "angular", "html", "css",
    "tailwind", "node.js", "java", "go", "rust", "ruby", "php", "swift", "kotlin",
    "android", "ios", "fastapi", "rest apis", "graphql", "postgresql", "mongodb",
    "redis", "kafka", "docker", "kubernetes", "terraform", "aws", "azure", "gcp",
    "linux", "bash", "git", "ci/cd", "testing", "jest", "playwright", "accessibility",
    "devops", "cybersecurity", "penetration testing", "soc 2", "c", "c++", "c#", ".net",
    "figma", "ux design", "ui design", "user research", "design systems", "technical writing",
    "seo", "sem", "copywriting", "content strategy", "email marketing", "google analytics",
    "hubspot", "salesforce", "crm", "market research", "sales", "business development",
    "customer success", "technical support", "project management", "scrum", "agile",
    "jira", "stakeholder management", "operations", "supply chain", "procurement",
    "logistics", "inventory management", "finance", "financial modelling", "accounting",
    "bookkeeping", "payroll", "quickbooks", "recruiting", "people operations", "teaching",
    "curriculum design", "translation", "public policy", "legal research", "contract review",
    "nursing", "clinical research", "pharmacovigilance", "medical writing", "product management",
  ]),
  scam_patterns: Object.freeze([
    "registration\\s+fee",
    "training\\s+fee",
    "security\\s+deposit",
    "pay(?:ment)?\\s+(?:a|any)\\s+fee",
    "upfront\\s+(?:payment|fee)",
    "whats\\s?app",
    "telegram",
    "no\\s+interview",
    "interview\\s+not\\s+required",
    "send\\s+(?:us\\s+)?money",
    "bank\\s+(?:account|details)",
    "guaranteed\\s+(?:job|placement|income)",
  ]),
});

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function mergeDefaults(base, override) {
  const result = Array.isArray(base) ? [...base] : { ...base };
  for (const [key, value] of Object.entries(override || {})) {
    if (value === undefined) continue;
    if (
      value && typeof value === "object" && !Array.isArray(value) &&
      base?.[key] && typeof base[key] === "object" && !Array.isArray(base[key])
    ) {
      result[key] = mergeDefaults(base[key], value);
    } else {
      result[key] = Array.isArray(value) ? [...value] : value;
    }
  }
  return result;
}

/**
 * Return a validated Atlas configuration. Partial overrides are merged with
 * the shipped defaults. A database-loaded configuration can be passed as an
 * override in a later phase.
 */
export function createAtlasConfig(overrides = {}) {
  if (!overrides || typeof overrides !== "object" || Array.isArray(overrides)) {
    throw new Error("invalid_atlas_config");
  }
  const config = mergeDefaults(clone(ATLAS_DEFAULTS), overrides);
  const weights = config.match_weights || {};
  const weightTotal = Object.values(weights).reduce((sum, value) => sum + Number(value || 0), 0);
  if (weightTotal !== 100) throw new Error("invalid_atlas_weights");
  if (config.status_thresholds.strong <= config.status_thresholds.potential) {
    throw new Error("invalid_atlas_thresholds");
  }
  if (!Number.isInteger(config.description_cap) || config.description_cap < 100 || config.description_cap > 10000) {
    throw new Error("invalid_atlas_description_cap");
  }
  if (!Number.isInteger(config.min_description_chars) || config.min_description_chars < 0) {
    throw new Error("invalid_atlas_min_description_chars");
  }
  if (!Number.isInteger(config.max_digest_jobs) || config.max_digest_jobs < 1 || config.max_digest_jobs > 10) {
    throw new Error("invalid_atlas_digest_cap");
  }
  if (!Array.isArray(config.trusted_ats_hosts) || !Array.isArray(config.skill_vocabulary) || !Array.isArray(config.scam_patterns)) {
    throw new Error("invalid_atlas_vocabularies");
  }
  return config;
}

/** JSON-safe seed for db/016_atlas_config.sql. */
export function atlasConfigSeed() {
  const defaults = clone(ATLAS_DEFAULTS);
  return {
    default_timezone: defaults.default_timezone,
    digest_interval_hours: defaults.digest_interval_hours,
    default_slot_times: defaults.default_slot_times,
    default_threshold: defaults.default_threshold,
    description_cap: defaults.description_cap,
    min_description_chars: defaults.min_description_chars,
    max_digest_jobs: defaults.max_digest_jobs,
    max_job_skills: defaults.max_job_skills,
    max_explanation_chars: defaults.max_explanation_chars,
    match_weights: defaults.match_weights,
    status_thresholds: defaults.status_thresholds,
    trusted_ats_hosts: defaults.trusted_ats_hosts,
    source_hosts: defaults.source_hosts,
    source_lists: defaults.source_lists,
    employment_types: defaults.employment_types,
    experience_level_aliases: defaults.experience_level_aliases,
    seniority_allowances: defaults.seniority_allowances,
    seniority_required_years: defaults.seniority_required_years,
    skill_vocabulary: defaults.skill_vocabulary,
    scam_patterns: defaults.scam_patterns,
  };
}
