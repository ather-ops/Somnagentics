import { useState, type FormEvent } from "react";
import { BRAND } from "../lib/content";
import { CURRENT_SCOPE } from "../lib/policy";
import { SERVICES } from "../lib/site";
import { Link } from "react-router-dom";
import { Icon } from "./Icon";
import { downloadText } from "../utils/download";

export default function Contact({ service = "" }: { service?: string }) {
  const [selectedService, setSelectedService] = useState(service);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [business, setBusiness] = useState("");
  const [goal, setGoal] = useState("");
  const [prepared, setPrepared] = useState("");

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setPrepared(`Hello Somnagentics team,\n\nI would like to discuss ${selectedService === "Not sure yet" ? "a project" : selectedService}.\n\nName: ${name.trim()}\nEmail: ${email.trim()}\nBusiness: ${business.trim() || "Not specified"}\n\nMy business question:\n${goal.trim()}\n\nPlease contact me about the next steps.`);
  };

  return (
    <div className="contact-content">
      <p className="modal-eyebrow">LET'S TALK</p>
      <h2>Start with one<br />business question.</h2>
      <p className="modal-intro">Tell us what you want to understand. We will discuss the data, scope and next steps with you.</p>
      {prepared ? <div className="request-ready" role="status">
        <span className="ready-icon"><Icon name="check" size={24} /></span>
        <h3>Your enquiry is ready.</h3>
        <p>It has not been sent yet. Open your email app, review the message and send it to {BRAND.email}. Our working hours are {BRAND.hours}.</p>
        <a className="button button-cyan" href={`mailto:${BRAND.email}?subject=${encodeURIComponent(`${selectedService === "Not sure yet" ? "Project" : selectedService} enquiry`)}&body=${encodeURIComponent(prepared)}`}>Open email to send <Icon name="arrowUp" size={16} /></a>
        <div className="request-secondary"><button type="button" onClick={() => downloadText("somnagentics-project-brief.txt", prepared)}>Download brief</button><button type="button" onClick={() => setPrepared("")}>Edit enquiry</button></div>
      </div> : <form onSubmit={submit} className="contact-form">
        <label>What can we help with?<select required value={selectedService} onChange={(event) => setSelectedService(event.target.value)}><option value="" disabled>Choose a service</option>{SERVICES.map((item) => <option key={item.slug} value={item.name}>{item.name}</option>)}<option value="Not sure yet">Not sure yet</option></select></label>
        <div className="contact-fields"><label>Your name<input required value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" placeholder="Your name" maxLength={100} /></label><label>Work email<input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" placeholder="you@business.com" maxLength={254} /></label></div>
        <label>Business name <span>(optional)</span><input value={business} onChange={(event) => setBusiness(event.target.value)} placeholder="Your business" autoComplete="organization" maxLength={120} /></label>
        <label>What would you like to understand?<textarea required value={goal} onChange={(event) => setGoal(event.target.value)} placeholder="For example, which products are driving repeat sales?" rows={4} maxLength={2000} /></label>
        <p className="contact-service"><Icon name="info" size={15} /> {selectedService === "Not sure yet" || !selectedService ? "Not sure? Tell us your question and we can discuss the right service." : CURRENT_SCOPE.some((item) => item.name === selectedService) ? `${selectedService} is available now.` : `${selectedService} is coming soon. This is an expression of interest.`}</p>
        <button type="submit" className="button button-cyan">Prepare enquiry <Icon name="arrow" size={16} /></button>
        <p className="form-note">This prepares an email. Nothing is sent until you send it from your email app. Please read our <Link to="/terms">Privacy Policy & Service Terms</Link> before an engagement.</p>
      </form>}
    </div>
  );
}