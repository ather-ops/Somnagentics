export type JobType = "Internship" | "Full-time" | "Part-time" | "Contract";
export type MatchStatus = "Strong match" | "Potential match";
export type Verification = "Example only" | "Needs review";

export interface AtlasJob {
  id: string;
  title: string;
  company: string;
  location: string;
  type: JobType;
  score: number;
  status: MatchStatus;
  verification: Verification;
  matching: string[];
  gaps: string[];
  why: string;
  posted: string;
}

export interface AtlasAlert {
  id: string;
  kind: "digest" | "match" | "system";
  title: string;
  body: string;
  time: string;
}

export interface AtlasProfile {
  name: string;
  email: string;
  resumeName: string;
  skills: string[];
  roles: string[];
  locations: string[];
  employmentType: "Any" | JobType;
  remoteOk: boolean;
  level: "Student / Fresher" | "1-3 years" | "3+ years";
  threshold: number;
}

export const EMPTY_PROFILE: AtlasProfile = {
  name: "",
  email: "",
  resumeName: "",
  skills: [],
  roles: [],
  locations: [],
  employmentType: "Any",
  remoteOk: true,
  level: "Student / Fresher",
  threshold: 80,
};

/* Sample records for the preview. Companies are fictional; no real listing is implied. */
export const SAMPLE_JOBS: AtlasJob[] = [
  { id: "j1", title: "AI Engineer Intern", company: "Northwind Labs", location: "Bengaluru", type: "Internship", score: 92, status: "Strong match", verification: "Example only", matching: ["Python", "Machine learning", "RAG", "LLM"], gaps: ["Production deployment"], why: "Four of the five skills in the posting appear in your profile, and the role is an internship in your preferred city.", posted: "Today" },
  { id: "j2", title: "Data Analyst", company: "Brightlane", location: "Remote, India", type: "Full-time", score: 88, status: "Strong match", verification: "Example only", matching: ["SQL", "Python", "Tableau"], gaps: ["dbt"], why: "SQL and Python are core requirements and both are on your resume. The remote option fits your location setting.", posted: "Today" },
  { id: "j3", title: "Backend Engineer, Entry Level", company: "Kestrel Systems", location: "Hyderabad", type: "Full-time", score: 84, status: "Strong match", verification: "Example only", matching: ["Python", "FastAPI", "PostgreSQL"], gaps: ["Kubernetes", "Kafka"], why: "The stack overlaps strongly. Two infrastructure tools are listed that your profile does not mention.", posted: "Yesterday" },
  { id: "j4", title: "Machine Learning Intern", company: "Orchard Health", location: "Pune", type: "Internship", score: 81, status: "Strong match", verification: "Needs review", matching: ["Python", "Machine learning", "Pandas"], gaps: ["PyTorch"], why: "Good skill overlap. The application link could not be tied to the company site, so check it before applying.", posted: "Yesterday" },
  { id: "j5", title: "Product Analyst", company: "Lumen Fintech", location: "Delhi NCR", type: "Full-time", score: 76, status: "Potential match", verification: "Example only", matching: ["SQL", "Excel"], gaps: ["Experimentation", "Amplitude"], why: "Analytical skills fit, but the posting leans on product analytics tools not found in your profile.", posted: "2 days ago" },
  { id: "j6", title: "Data Science Intern", company: "Harbor Analytics", location: "Remote, India", type: "Internship", score: 74, status: "Potential match", verification: "Example only", matching: ["Python", "Statistics"], gaps: ["Spark", "Airflow"], why: "Statistics and Python match. Pipeline tooling is the main gap.", posted: "2 days ago" },
  { id: "j7", title: "Frontend Developer", company: "Tidewater Apps", location: "Chennai", type: "Full-time", score: 71, status: "Potential match", verification: "Example only", matching: ["React", "TypeScript"], gaps: ["Testing frameworks"], why: "React and TypeScript match, but your target roles lean toward data and AI work.", posted: "3 days ago" },
  { id: "j8", title: "Analytics Engineer Intern", company: "Copperline", location: "Mumbai", type: "Internship", score: 69, status: "Potential match", verification: "Needs review", matching: ["SQL", "Python"], gaps: ["dbt", "Data modelling"], why: "Relevant, though below a strict threshold. Shown because it matches your job type and level.", posted: "3 days ago" },
];

export const SAMPLE_ALERTS: AtlasAlert[] = [
  { id: "a1", kind: "match", title: "New strong match: AI Engineer Intern", body: "Northwind Labs, Bengaluru. Compatibility 92 percent.", time: "Sample, 06:00" },
  { id: "a2", kind: "digest", title: "Digest prepared: 4 new matches", body: "Your 06:00 digest was built from jobs found since the last run.", time: "Sample, 06:00" },
  { id: "a3", kind: "system", title: "Link flagged for review", body: "One listing could not be tied to the company website and is marked Needs review.", time: "Sample, 00:00" },
  { id: "a4", kind: "digest", title: "Digest prepared: 3 new matches", body: "Your 00:00 digest was built from jobs found since the last run.", time: "Sample, 00:00" },
];

export const SCHEDULE_HOURS = [0, 6, 12, 18];

export function nextDigest(from: Date = new Date(), skip = 0): Date {
  const out = new Date(from);
  out.setMinutes(0, 0, 0);
  let found = 0;
  for (let i = 1; i <= 24 * 2; i++) {
    const t = new Date(out.getTime() + i * 3600_000);
    if (SCHEDULE_HOURS.includes(t.getHours())) {
      if (found === skip) return t;
      found++;
    }
  }
  return out;
}

export function countdown(to: Date, from: Date = new Date()): string {
  const ms = Math.max(0, to.getTime() - from.getTime());
  const h = Math.floor(ms / 3600_000);
  const m = Math.floor((ms % 3600_000) / 60_000);
  return `${h}h ${String(m).padStart(2, "0")}m`;
}

export function clock(d: Date): string {
  return `${String(d.getHours()).padStart(2, "0")}:00`;
}

export const FEATURES = [
  { tag: "#Discovery", title: "Find openings across company career pages", body: "Rolevity is designed to read public job boards and company career pages on a schedule, so you do not check ten sites a day.", tone: "pink" },
  { tag: "#Trust", title: "Check the listing before you click", body: "The planned workflow merges duplicates, flags suspicious wording, and adds a clear verification label.", tone: "yellow" },
  { tag: "#Fit", title: "A score with reasons, not a mystery number", body: "The planned workflow uses hard filters, then a weighted score with matching skills, gaps and a short explanation.", tone: "blue" },
  { tag: "#Digest", title: "One email every 6 hours", body: "The planned digest brings new matches together at 00:00, 06:00, 12:00 and 18:00 without repeating jobs.", tone: "green" },
];

export const STEPS = [
  { title: "Share your resume and goals", body: "In preview, use sample details to explore the setup agent. PDF files are not uploaded or read." },
  { title: "Confirm what the agent understood", body: "You can review and confirm sample details stored locally in your browser. No job search runs in preview." },
  { title: "Rolevity searches and matches", body: "Every 6 hours a shared job index is refreshed, then each profile is matched against it." },
  { title: "Open the digest, apply yourself", body: "Rolevity never applies for you. You get links, reasons and a place to track what you do next." },
];

export const FAQ = [
  { q: "Is Rolevity live today?", a: "Not yet. This site is a frontend preview with sample data. The discovery and matching logic has been tested in a separate workflow, and the production backend is the next step. No launch date has been announced." },
  { q: "Does Rolevity apply to jobs for me?", a: "No. Rolevity discovers, checks, scores and emails. You decide whether to apply, and applications are never sent on your behalf." },
  { q: "How often will I get emails?", a: "The planned cadence is every 6 hours, at 00:00, 06:00, 12:00 and 18:00. You will only receive an email when there are new matches above your threshold." },
  { q: "What does the agent do?", a: "The setup agent collects your resume, roles, locations, job type and threshold, shows you a summary, and saves it once you confirm. In this preview the conversation is guided and nothing leaves your browser." },
  { q: "Can the score be wrong?", a: "Yes. Scores are automated estimates from skills, seniority, role and location signals. They are not a guarantee of eligibility, and every match explains what it is based on." },
  { q: "What happens to my resume?", a: "Resumes are personal data. The plan is private storage, per-user isolation, consent at signup and deletion on request. In this preview nothing is uploaded." },
];

export const SOURCES = ["Greenhouse boards", "Lever postings", "Company career pages", "Workable boards", "Job APIs and feeds"];

export const NAV_ITEMS = [
  { label: "Overview", to: "/rolevity/app", icon: "dashboard", end: true },
  { label: "Matches", to: "/rolevity/app/matches", icon: "target" },
  { label: "Alerts", to: "/rolevity/app/alerts", icon: "bell" },
  { label: "Applications", to: "/rolevity/app/applications", icon: "document" },
  { label: "Digest schedule", to: "/rolevity/app/schedule", icon: "clock" },
  { label: "Profile", to: "/rolevity/app/profile", icon: "users" },
  { label: "Setup agent", to: "/rolevity/app/agent", icon: "bot" },
  { label: "Settings", to: "/rolevity/app/settings", icon: "settings" },
] as const;
