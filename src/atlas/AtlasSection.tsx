import { Link } from "react-router-dom";
import { Icon } from "../components/Icon";
import { AtlasMark } from "./art";

/** Homepage section for Rolevity, placed beside the Alerti and Syndock sections. */
export default function AtlasSection() {
  return (
    <section className="atlas-home" id="atlas" aria-labelledby="atlas-home-title">
      <div className="atlas-home__inner">
        <div className="atlas-home__copy">
          <span className="atlas-home__eyebrow"><i /> PRODUCT PREVIEW · IN DEVELOPMENT</span>
          <h2 id="atlas-home-title">Meet Rolevity<span>.</span><br />Job discovery on autopilot.</h2>
          <p>Rolevity is being built to discover openings, check the links, match them to your resume and email the best ones every 6 hours. A setup agent collects your resume and goals so you do not fill in forms.</p>
          <div className="atlas-home__actions">
            <Link to="/rolevity" className="atlas-home__btn">Rolevity details <Icon name="arrow" size={15} /></Link>
            <Link to="/rolevity/app/agent" className="atlas-home__link">Try the setup agent <Icon name="arrow" size={14} /></Link>
          </div>
          <small>Frontend preview with sample data. Availability and launch date have not been announced.</small>
        </div>
        <div className="atlas-home__visual" aria-hidden="true">
          <span className="atlas-home__shape atlas-home__shape--a" />
          <span className="atlas-home__shape atlas-home__shape--b" />
          <div className="atlas-home__card"><AtlasMark size={30} /><strong>Next digest</strong><span>Every 6 hours</span><ul><li>AI Engineer Intern <b>92</b></li><li>Data Analyst <b>88</b></li><li>Backend Engineer <b>84</b></li></ul><em>Sample data</em></div>
        </div>
      </div>
    </section>
  );
}
