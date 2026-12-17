import { Link, useNavigate, useOutletContext, useParams } from "react-router-dom";
import Dashboard from "../components/Dashboard";
import { Icon } from "../components/Icon";
import { Band, Crumbs, CtaBand, PageHero } from "../components/Layout";
import { BLUEPRINTS } from "../lib/insights";
import { PROJECT_DEMOS } from "../lib/projectDemos";
import NotFound from "./NotFound";

const CAPABILITIES = [
  { icon: "database", title: "Prepared data layer", detail: "Every figure traces back to a logged transformation. If a number is challenged, we can show exactly how it was produced." },
  { icon: "dashboard", title: "Focused views", detail: "Six to twelve measures chosen against your questions. Anything that has never changed a decision comes off the page." },
  { icon: "document", title: "Written read-outs", detail: "A plain-English explanation of what changed, what it likely means and where the data runs out." },
  { icon: "clock", title: "Repeatable refresh", detail: "A documented monthly process so the same numbers can be produced again without us in the room." },
] as const;

export function Platform() {
  const { openAlyxa } = useOutletContext<{ openAlyxa: () => void }>();
  const navigate = useNavigate();
  return (
    <div className="platform-page">
      <PageHero
        eyebrow="THE PLATFORM"
        title={<>Explore a working<br />sample dashboard.</>}
        lead="Explore an illustrative dashboard using sample data. Switch views, change the period and export a CSV. Custom dashboard projects are delivered as Streamlit web apps with private links."
        actions={<>
          <Link to="/contact" className="button button-cyan">Start with your data <Icon name="arrow" size={15} /></Link>
          <button type="button" className="button button-ghost" onClick={openAlyxa}>Ask Alyxa about it</button>
        </>}
      />

      <section className="pg-demo">
        <div className="pg-demo__frame">
          <Dashboard onAsk={openAlyxa} onDetails={() => { navigate("/services/data-analysis"); }} />
        </div>
        <p className="pg-disclaimer"><Icon name="info" size={14} /> Sample data for demonstration. Not a customer account, and not a projection of your results.</p>
      </section>

      <Band title="What the handover includes" lead="A dashboard on its own is not a deliverable. The process behind it is what makes it repeatable.">
        <div className="pg-deliverables pg-deliverables--handover">
          {CAPABILITIES.map((item) => (
            <article key={item.title}>
              <span className="pg-deliverables__n"><Icon name={item.icon} size={17} /></span>
              <h3>{item.title}</h3>
              <p>{item.detail}</p>
            </article>
          ))}
        </div>
      </Band>

      <Band tone="raised" title="Where it fits" lead="The platform is the output of the Data Analysis service, not a self-service product you log into.">
        <div className="pg-two">
          <div>
            <ul className="pg-check">
              <li><Icon name="check" size={15} />Basic dashboard estimate: 2-3 days, with project scope agreed first</li>
              <li><Icon name="check" size={15} />Built around questions agreed in the scoping call</li>
              <li><Icon name="check" size={15} />Delivered through a private Streamlit web-app link</li>
              <li><Icon name="check" size={15} />Hosted links are deactivated after the engagement duration plus 90 days</li>
            </ul>
          </div>
          <aside className="pg-spec">
            <h3>Not included</h3>
            <p className="pg-spec__note">Being straight about the boundaries matters more than sounding capable.</p>
            <dl>
              <div><dt>Live system integration</dt><dd>Not in the standard engagement</dd></div>
              <div><dt>Self-service licences</dt><dd>Not offered</dd></div>
              <div><dt>Guaranteed uplift</dt><dd>Never promised</dd></div>
            </dl>
          </aside>
        </div>
      </Band>

      <CtaBand
        title="See it with your own numbers."
        lead="Tell us your business question. We will discuss data quality, scope and the delivery estimate before beginning."
        primary={{ label: "Book a scoping call", to: "/contact" }}
        secondary={{ label: "Data Analysis service", to: "/services/data-analysis" }}
      />
    </div>
  );
}

export function WorkIndex() {
  return (
    <>
      <PageHero
        eyebrow="ENGAGEMENT BLUEPRINTS"
        title={<>How the work is<br />actually structured.</>}
        lead="Illustrative blueprints drawn from the patterns we see most often. They show scope, sequence and deliverables — they are not results from named clients."
        meta={[{ label: "Format", value: "Illustrative" }, { label: "Sectors", value: "Retail, services, hospitality" }, { label: "Named clients", value: "None published" }]}
      />

      <Band title="See our project presentations" lead="Four project presentations, available as PowerPoint files hosted on MediaFire.">
        <div className="project-work-grid">{PROJECT_DEMOS.map((project) => <Link key={project.id} to={`/explore?demo=${project.id}`} className="pg-mini-card"><span className="pg-mini-card__tag">{project.category}</span><h3>{project.title}</h3><p>{project.description}</p><span className="pg-mini-card__meta">POWERPOINT / MEDIAFIRE</span><span className="pg-service-card__link">Download presentation <Icon name="download" size={14} /></span></Link>)}</div>
      </Band>

      <div className="pg-notice">
        <Icon name="info" size={16} />
        <p><strong>These are blueprints, not case studies.</strong> We do not publish client names or outcome figures without written permission, and we will not invent them to look established.</p>
      </div>

      <Band>
        <div className="pg-card-row">
          {BLUEPRINTS.map((bp) => (
            <Link key={bp.slug} to={`/work/${bp.slug}`} className="pg-mini-card">
              <span className="pg-mini-card__tag">{bp.sector}</span>
              <h3>{bp.title}</h3>
              <p>{bp.situation.slice(0, 140)}…</p>
              <span className="pg-service-card__link">Read the blueprint <Icon name="arrow" size={14} /></span>
            </Link>
          ))}
        </div>
      </Band>

      <CtaBand title="Your situation is probably close to one of these." lead="Tell us which one looks familiar and we will talk through how it would be scoped." primary={{ label: "Start a project", to: "/contact" }} secondary={{ label: "How engagements work", to: "/engagements" }} />
    </>
  );
}

export function WorkDetail() {
  const { slug } = useParams();
  const index = BLUEPRINTS.findIndex((b) => b.slug === slug);
  if (index === -1) return <NotFound />;
  const bp = BLUEPRINTS[index];
  const next = BLUEPRINTS[(index + 1) % BLUEPRINTS.length];

  return (
    <>
      <div className="pg-crumbs-wrap"><Crumbs trail={[{ label: "Work", to: "/work" }, { label: bp.sector }]} /></div>
      <PageHero eyebrow={`BLUEPRINT · ${bp.sector.toUpperCase()}`} title={bp.title} lead={bp.situation} />

      <Band>
        <div className="pg-two">
          <div>
            <h2 className="pg-h2">The questions on the table</h2>
            <ul className="pg-check">
              {bp.questions.map((q) => <li key={q}><Icon name="check" size={15} />{q}</li>)}
            </ul>
          </div>
          <aside className="pg-spec">
            <h3>Scope signals</h3>
            <div className="pg-signals">
              {bp.signals.map((s) => <div key={s.label}><strong>{s.value}</strong><span>{s.label}</span></div>)}
            </div>
          </aside>
        </div>
      </Band>

      <Band tone="raised" title="How it would be approached">
        <ol className="pg-timeline">
          {bp.approach.map((step, i) => (
            <li key={step.title}>
              <span className="pg-timeline__marker">{String(i + 1).padStart(2, "0")}</span>
              <div><h3>{step.title}</h3><p>{step.detail}</p></div>
            </li>
          ))}
        </ol>
      </Band>

      <Band title="What would be delivered">
        <div className="pg-pill-grid">
          {bp.delivered.map((item) => <span key={item}><Icon name="check" size={14} />{item}</span>)}
        </div>
        <p className="pg-disclaimer"><Icon name="info" size={14} /> Illustrative structure. Actual scope, timing and findings depend entirely on the data available.</p>
      </Band>

      <Band tone="raised">
        <Link to={`/work/${next.slug}`} className="pg-next"><span>Next blueprint</span><strong>{next.title}</strong><Icon name="arrow" size={18} /></Link>
      </Band>

      <CtaBand title="Recognise your business here?" lead="Book a scoping call and we will map this to your own data and questions." primary={{ label: "Start a project", to: "/contact" }} secondary={{ label: "All blueprints", to: "/work" }} />
    </>
  );
}
