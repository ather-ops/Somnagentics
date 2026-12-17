import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Icon } from "./Icon";
import AlyxaOrb from "./AlyxaOrb";
import { getAlyxaAnswer, type AlyxaAnswer } from "../lib/alyxaKnowledge";

type Message = AlyxaAnswer & { id: number; from: "alyxa" | "you" };

export default function Alyxa({ open, onOpen, onClose, onContact }: { open: boolean; onOpen: () => void; onClose: () => void; onContact: () => void }) {
  const [messages, setMessages] = useState<Message[]>([{ id: 0, from: "alyxa", text: "Welcome to Somnagentics! I'm Alyxa, your website guide. What would you like to know? I can help with our services, Alerti, Syndock and more." }]);
  const [input, setInput] = useState("");
  const [typing, setTyping] = useState(false);
  const [answering, setAnswering] = useState(false);
  const feed = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLInputElement>(null);
  const launcher = useRef<HTMLButtonElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const glowTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const id = useRef(1);
  const previousFocus = useRef<HTMLElement | null>(null);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); if (glowTimer.current) clearTimeout(glowTimer.current); }, []);

  useEffect(() => {
    if (!open) return;
    previousFocus.current = document.activeElement as HTMLElement;
    const focusTimer = window.setTimeout(() => composer.current?.focus(), 80);
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", escape);
    return () => {
      clearTimeout(focusTimer);
      window.removeEventListener("keydown", escape);
      if (previousFocus.current?.isConnected) previousFocus.current.focus();
      else launcher.current?.focus();
    };
  }, [open, onClose]);

  useEffect(() => {
    if (open && feed.current) feed.current.scrollTop = feed.current.scrollHeight;
  }, [messages, typing, open]);

  const send = (text: string) => {
    const clean = text.trim().slice(0, 1000);
    if (!clean || timer.current) return;
    setMessages((current) => [...current, { id: id.current++, from: "you", text: clean }]);
    setInput("");
    if (glowTimer.current) clearTimeout(glowTimer.current);
    setAnswering(false);
    setTyping(true);
    timer.current = setTimeout(() => {
      const answer = getAlyxaAnswer(clean);
      setMessages((current) => [...current, { id: id.current++, from: "alyxa", ...answer }]);
      setTyping(false);
      setAnswering(true);
      glowTimer.current = setTimeout(() => { setAnswering(false); glowTimer.current = null; }, 2800);
      timer.current = null;
    }, 550);
  };

  const submit = (event: FormEvent) => { event.preventDefault(); send(input); };

  return (
    <>
      {!open && (
        <button ref={launcher} type="button" onClick={onOpen} className="alyxa-launcher" aria-label="Open Alyxa, the Somnagentics assistant" aria-expanded={false} aria-controls="alyxa-panel">
          <span className="alyxa-launcher__simple-icon"><img src="/images/alyxa-orb-transparent.png" alt="" /></span>
          <span className="alyxa-launcher__copy">
            <strong>Tap to ask Alyxa</strong>
            <span>Site guide · ready</span>
          </span>
          <span className="alyxa-launcher__dot" />
        </button>
      )}
      {open && <section id="alyxa-panel" className={`alyxa-panel ${typing || answering ? "alyxa-panel--answering" : ""}`} role="dialog" aria-modal="false" aria-label="Chat with Alyxa">
        <header className="alyxa-header"><span className="alyxa-avatar"><AlyxaOrb active={typing || answering} /></span><div><strong>Alyxa</strong><span>{typing ? "Preparing your answer…" : "Somnagentics website guide · ready"}</span></div><button className="icon-button" type="button" onClick={onClose} aria-label="Close Alyxa"><Icon name="close" size={19} /></button></header>
        <div className="alyxa-disclosure"><span /> Local guide · answers from published information</div>
        <div ref={feed} className="alyxa-feed" role="log" aria-live="polite" aria-relevant="additions" aria-label="Conversation with Alyxa">
          {messages.map((message) => <div key={message.id} className={`alyxa-message alyxa-message--${message.from} ${answering && message.from === "alyxa" && message.id === messages[messages.length - 1]?.id ? "alyxa-message--fresh" : ""}`}><span className="sr-only">{message.from === "you" ? "You" : "Alyxa"}: </span><span className="alyxa-message__text">{message.text}</span>{message.link && <Link className="alyxa-citation" to={message.link.to} onClick={onClose}>{message.link.label}<Icon name="arrowUp" size={12} /></Link>}</div>)}
          {typing && <div className="alyxa-typing" role="status" aria-label="Alyxa is preparing a reply"><i /><i /><i /></div>}
        </div>
        <div className="alyxa-suggest-label">EXPLORE A TOPIC</div><div className="alyxa-questions" aria-label="Suggested questions">{["What is Alerti?", "Alerti features", "What is Syndock?", "Project downloads"].map((question) => <button type="button" disabled={typing} key={question} onClick={() => send(question)}>{question}</button>)}</div>
        <form className="alyxa-composer" onSubmit={submit}><input ref={composer} aria-label="Your message to Alyxa" maxLength={1000} value={input} onChange={(event) => setInput(event.target.value)} placeholder="Ask anything about Somnagentics..." autoComplete="off" /><button type="submit" disabled={typing || !input.trim()} aria-label="Send message"><Icon name="send" size={18} /></button></form>
        <p className="alyxa-local-note">Alyxa uses a fixed local knowledge base and cannot access your accounts. Please do not share sensitive data.</p>
        <button className="alyxa-handoff" type="button" onClick={onContact}>Talk to the team <Icon name="arrowUp" size={12} /></button>
      </section>}
    </>
  );
}