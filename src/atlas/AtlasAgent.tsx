import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Icon } from "../components/Icon";
import { EMPTY_PROFILE, type AtlasProfile, type JobType } from "./data";
import { atlasConnected, saveProfile, uploadResume } from "./api";
import { useAtlas } from "./store";

type Step = "resume" | "skills" | "identity" | "roles" | "locations" | "type" | "remote" | "level" | "threshold" | "confirm" | "done";
interface Msg { id: number; from: "agent" | "user"; text: string }

const QUESTIONS: Record<Exclude<Step, "confirm" | "done">, string> = {
  resume: "In this preview, a PDF is not uploaded or read. You can skip it and enter sample skills instead; avoid sensitive information.",
  skills: "Which skills should I record? List them separated by commas, for example Python, SQL, React.",
  identity: "What name and email address should your digests go to? For example: Asha Rao, asha@example.com",
  roles: "Which roles are you targeting? Separate them with commas, for example AI Engineer, Data Analyst.",
  locations: "Which cities do you want to work in? You can include Remote.",
  type: "Which job type are you looking for?",
  remote: "Should I also include remote roles outside the cities you listed?",
  level: "How would you describe your experience level?",
  threshold: "What minimum match score should trigger an email? 80 percent is a common starting point.",
};

const CHIPS: Partial<Record<Step, string[]>> = {
  resume: ["Skip, I will list my skills"],
  locations: ["Bengaluru, Remote", "Hyderabad, Pune", "Anywhere in India"],
  type: ["Any", "Internship", "Full-time", "Part-time", "Contract"],
  remote: ["Yes", "No"],
  level: ["Student / Fresher", "1-3 years", "3+ years"],
  threshold: ["70", "80", "85", "90"],
};

const EMAIL = /[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+/;
const splitList = (v: string) => [...new Set(v.split(/[,;\n]/).map(s => s.trim()).filter(Boolean))].slice(0, 20);
const TYPES: ("Any" | JobType)[] = ["Any", "Internship", "Full-time", "Part-time", "Contract"];

export default function AtlasAgent() {
  const store = useAtlas();
  const [draft, setDraft] = useState<AtlasProfile>(() => (store.profileSaved ? store.profile : EMPTY_PROFILE));
  const [step, setStep] = useState<Step>("resume");
  const [messages, setMessages] = useState<Msg[]>([]);
  const [typing, setTyping] = useState(false);
  const [input, setInput] = useState("");
  const [saving, setSaving] = useState(false);
  const idRef = useRef(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const endRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const push = useCallback((from: Msg["from"], text: string) => setMessages(m => [...m, { id: ++idRef.current, from, text }]), []);
  const say = useCallback((lines: string[], then?: () => void) => {
    setTyping(true);
    lines.forEach((line, i) => {
      timers.current.push(setTimeout(() => {
        push("agent", line);
        if (i === lines.length - 1) { setTyping(false); then?.(); }
      }, 450 + i * 650));
    });
  }, [push]);

  const begin = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    setMessages([]);
    setDraft(EMPTY_PROFILE);
    setStep("resume");
    say([
      "Hi, I am the Rolevity setup agent. I will collect your details and set up your job alerts.",
      atlasConnected
        ? "I only record what you tell me or what your resume states. You review everything before it is saved."
        : "This is a guided preview: I do not use an AI model yet, and nothing leaves your browser. I only record what you tell me.",
      QUESTIONS.resume,
    ]);
  }, [say]);

  useEffect(() => { begin(); return () => { timers.current.forEach(clearTimeout); }; }, [begin]);
  useEffect(() => { endRef.current?.scrollIntoView({ block: "end" }); }, [messages, typing, step]);

  const go = (to: Step, patch: Partial<AtlasProfile> = {}) => {
    setDraft(d => ({ ...d, ...patch }));
    setStep(to);
    if (to === "confirm") say(["Here is what I have. Nothing is saved until you confirm."]);
    else if (to !== "done") say([QUESTIONS[to]]);
  };

  const submit = (raw: string) => {
    const text = raw.trim();
    if (!text || typing || saving) return;
    push("user", text);
    setInput("");
    switch (step) {
      case "resume":
        if (/skip/i.test(text)) go("skills"); else say(["Please use the upload button for your PDF, or choose Skip."]);
        return;
      case "skills": {
        const skills = splitList(text);
        if (!skills.length) { say(["I did not catch any skills. Please list a few separated by commas."]); return; }
        go("identity", { skills });
        return;
      }
      case "identity": {
        const email = text.match(EMAIL)?.[0];
        const name = text.replace(EMAIL, "").replace(/[,;|:-]+/g, " ").replace(/\s+/g, " ").trim();
        if (!email) { say(["I need a valid email address. For example: Asha Rao, asha@example.com"]); return; }
        if (!name) { say(["I found the email but not a name. Please send both, for example: Asha Rao, asha@example.com"]); return; }
        go("roles", { name: name.slice(0, 80), email: email.toLowerCase() });
        return;
      }
      case "roles": {
        const roles = splitList(text);
        if (!roles.length) { say(["Please give at least one role."]); return; }
        go("locations", { roles });
        return;
      }
      case "locations": {
        const anywhere = /anywhere|any/i.test(text);
        const list = anywhere ? ["India"] : splitList(text);
        if (!list.length) { say(["Please give at least one city, or choose Anywhere in India."]); return; }
        go("type", { locations: list, remoteOk: draft.remoteOk || list.some(l => /remote/i.test(l)) });
        return;
      }
      case "type": {
        const hit = TYPES.find(t => t.toLowerCase() === text.toLowerCase() || text.toLowerCase().includes(t.toLowerCase()));
        if (!hit) { say(["Please choose one: Any, Internship, Full-time, Part-time or Contract."]); return; }
        go("remote", { employmentType: hit });
        return;
      }
      case "remote":
        go("level", { remoteOk: /^(y|yes|true|sure|ok)/i.test(text) });
        return;
      case "level": {
        const level = /fresh|student|intern/i.test(text) ? "Student / Fresher" : /3\+|senior|experienced|more/i.test(text) ? "3+ years" : /1-3|1 to 3|junior|mid/i.test(text) ? "1-3 years" : null;
        if (!level) { say(["Please choose Student / Fresher, 1-3 years or 3+ years."]); return; }
        go("threshold", { level });
        return;
      }
      case "threshold": {
        const n = Number(text.replace(/[^0-9.]/g, ""));
        if (!Number.isFinite(n) || n < 50 || n > 100) { say(["Please give a number between 50 and 100."]); return; }
        go("confirm", { threshold: Math.round(n) });
        return;
      }
      default:
        return;
    }
  };

  const onFile = async (file: File | undefined) => {
    if (!file || step !== "resume" || typing) return;
    if (file.type !== "application/pdf" && !/\.pdf$/i.test(file.name)) { say(["That file is not a PDF. Please upload a PDF resume."]); return; }
    if (file.size > 5 * 1024 * 1024) { say(["That file is larger than 5 MB. Please upload a smaller PDF."]); return; }
    push("user", `Selected ${file.name}`);
    const res = await uploadResume(file);
    if (!res.ok) { say([res.message]); return; }
    const skills = res.skills ?? [];
    setDraft(d => ({ ...d, resumeName: file.name, skills }));
    say([res.message], () => {
      const to: "identity" | "skills" = skills.length > 0 ? "identity" : "skills";
      setStep(to);
      say([QUESTIONS[to]]);
    });
  };

  const confirm = async () => {
    setSaving(true);
    const res = await saveProfile(draft);
    setSaving(false);
    if (!res.ok) { push("agent", res.message); return; }
    store.commitProfile(draft);
    store.pushAlert({ kind: "system", title: "Profile saved", body: res.message, time: "Just now" });
    setStep("done");
    push("agent", res.message);
    push("agent", `The planned digest cadence is every 6 hours, with a sample threshold of ${draft.threshold} percent. No digest is scheduled in preview.`);
  };

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(input); } };
  const onSubmit = (e: FormEvent) => { e.preventDefault(); submit(input); };
  const chips = CHIPS[step] ?? [];
  const inputStep = step !== "confirm" && step !== "done";

  return (
    <section className="atw-page atw-agent" aria-labelledby="agent-title">
      <header className="atw-head">
        <div>
          <span className="atw-kicker">Setup agent</span>
          <h1 id="agent-title">Set up Rolevity by chatting</h1>
          <p>Explore setup with sample details. Information you enter is stored in this browser; do not share sensitive information.</p>
        </div>
        <span className={`atw-pill ${atlasConnected ? "is-live" : ""}`}><i />{atlasConnected ? "Connected to Rolevity" : "Preview mode"}</span>
      </header>

      <div className="atw-chat">
        <div className="atw-chat__feed" role="log" aria-live="polite" aria-label="Conversation with the setup agent">
          {messages.map(m => (
            <div key={m.id} className={`atw-msg atw-msg--${m.from}`}>
              <span className="atw-msg__who">{m.from === "agent" ? "Rolevity agent" : "You"}</span>
              <p>{m.text}</p>
            </div>
          ))}
          {typing && <div className="atw-typing" aria-label="The agent is typing"><i /><i /><i /></div>}
          <div ref={endRef} />
        </div>

        {step === "confirm" && (
          <div className="atw-summary">
            <dl>
              <div><dt>Name</dt><dd>{draft.name}</dd></div>
              <div><dt>Email</dt><dd>{draft.email}</dd></div>
              <div><dt>Resume</dt><dd>{draft.resumeName || "Not uploaded"}</dd></div>
              <div><dt>Skills</dt><dd>{draft.skills.join(", ") || "None recorded"}</dd></div>
              <div><dt>Roles</dt><dd>{draft.roles.join(", ")}</dd></div>
              <div><dt>Locations</dt><dd>{draft.locations.join(", ")}{draft.remoteOk ? " (remote included)" : ""}</dd></div>
              <div><dt>Job type</dt><dd>{draft.employmentType}</dd></div>
              <div><dt>Experience</dt><dd>{draft.level}</dd></div>
              <div><dt>Threshold</dt><dd>{draft.threshold} percent, every 6 hours</dd></div>
            </dl>
            <div className="atw-summary__actions">
              <button type="button" className="atw-btn atw-btn--dark" onClick={confirm} disabled={saving}>{saving ? "Saving" : "Confirm and activate"}</button>
              <button type="button" className="atw-btn" onClick={begin} disabled={saving}>Start over</button>
            </div>
          </div>
        )}

        {step === "done" && (
          <div className="atw-summary atw-summary--done">
            <Icon name="check" size={18} />
            <p>Profile saved. {atlasConnected ? "Your first digest is scheduled." : "Digests start once the Rolevity backend is connected."}</p>
            <button type="button" className="atw-btn" onClick={begin}>Run setup again</button>
          </div>
        )}

        {inputStep && (
          <div className="atw-compose">
            {(chips.length > 0 || step === "resume") && (
              <div className="atw-chips">
                {step === "resume" && (
                  <>
                    <input ref={fileRef} type="file" accept="application/pdf,.pdf" hidden onChange={e => { void onFile(e.target.files?.[0]); e.target.value = ""; }} />
                    <button type="button" className="atw-btn atw-btn--dark" disabled={typing} onClick={() => fileRef.current?.click()}><Icon name="document" size={14} /> Select PDF (preview only)</button>
                  </>
                )}
                {chips.map(c => <button key={c} type="button" className="atw-chip" disabled={typing} onClick={() => submit(c)}>{c}</button>)}
              </div>
            )}
            <form onSubmit={onSubmit} className="atw-compose__row">
              <label className="sr-only" htmlFor="agent-input">Your answer</label>
              <textarea id="agent-input" rows={1} value={input} maxLength={500} placeholder="Type your answer" onChange={e => setInput(e.target.value)} onKeyDown={onKey} disabled={step === "resume"} />
              <button type="submit" className="atw-send" aria-label="Send answer" disabled={!input.trim() || typing}><Icon name="send" size={16} /></button>
            </form>
          </div>
        )}
      </div>
    </section>
  );
}
