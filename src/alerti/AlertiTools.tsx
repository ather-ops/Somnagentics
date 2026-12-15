import { useState } from "react";
import { siShopify, siPostgresql, siVercel, siNodedotjs, siReact, siTypescript } from "simple-icons";

const TOOLS = [
  { name: "Shopify", icon: siShopify }, { name: "PostgreSQL", icon: siPostgresql },
  { name: "Vercel", icon: siVercel }, { name: "Node.js", icon: siNodedotjs },
  { name: "React", icon: siReact }, { name: "TypeScript", icon: siTypescript },
];

export default function AlertiTools() {
  const [moving, setMoving] = useState(() => !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  return <section className="al-tools" aria-labelledby="al-tools-title">
    <span className="al-tools__eyebrow">THE TECHNOLOGY</span>
    <h2 id="al-tools-title">Thoughtful tools.<br /><em>A clearer picture.</em></h2>
    <p>A look at technologies relevant to Alerti’s development. Availability and configuration vary; logos do not imply partnerships or endorsements.</p>
    <div className="al-tools__ticker" data-moving={moving ? "true" : "false"} aria-label="Technologies relevant to Alerti">
      <div className="al-tools__track">{[0, 1].map(copy => <div className="al-tools__line" key={copy} aria-hidden={copy === 1 ? true : undefined}>
        {TOOLS.map(({ name, icon }) => <div className="al-tools__item" key={name}><svg viewBox="0 0 24 24" aria-hidden="true" style={{ color: `#${icon.hex}` }}><path d={icon.path} /></svg><span>{name}</span></div>)}
      </div>)}</div>
    </div>
    <button type="button" className="al-tools__control" onClick={() => setMoving(value => !value)}>{moving ? "Pause motion" : "Play motion"}</button>
  </section>;
}
