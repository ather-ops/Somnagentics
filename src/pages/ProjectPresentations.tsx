import { useSearchParams } from "react-router-dom";
import ProjectDownload from "../components/ProjectDownload";
import { PROJECT_DEMOS } from "../lib/projectDemos";

export default function ProjectPresentations() {
  const [params, setParams] = useSearchParams();
  const selected = PROJECT_DEMOS.find(project => project.id === params.get("demo"));
  const select = (id: string) => setParams(current => { const next = new URLSearchParams(current); next.set("demo", id); return next; });
  const close = () => setParams(current => { const next = new URLSearchParams(current); next.delete("demo"); return next; });
  return <div className="resources-presentations"><header><span>PROJECT PRESENTATIONS</span><h1>Explore the work.</h1><p>Browse our PowerPoint presentations. Files are hosted on MediaFire and open in a new tab; they are presentations, not interactive applications.</p></header><div className="resources-presentations__list">{PROJECT_DEMOS.map((project,i) => <button type="button" key={project.id} onClick={() => select(project.id)}><span>{String(i+1).padStart(2,"0")}</span><span><strong>{project.title}</strong><small>{project.description}</small></span><span aria-hidden="true">→</span></button>)}</div><p>Opening a presentation takes you to a third-party file page. No email is required here.</p>{selected && <ProjectDownload key={selected.id} project={selected} onSelect={select} onClose={close}/>}</div>;
}
