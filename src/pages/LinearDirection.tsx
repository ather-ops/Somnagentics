import { Link } from "react-router-dom";
import Brand from "../components/Brand";
import { Icon } from "../components/Icon";
import LinearHome from "./LinearHome";
import { OPEN_COOKIES } from "../components/CookieConsent";
import "./linear-direction.css";

export default function LinearDirection() {
  return <div className="ld">
    <a className="ld-skip" href="#ld-main">Skip to content</a>
    <header className="ld-nav"><Link to="/" className="ld-brand" aria-label="Atherva Automations"><Brand /></Link><nav aria-label="Main navigation"><Link to="/services">Services</Link><a href="#fh-products">Products</a><a href="#fh-approach">Approach</a><Link to="/about">About</Link><Link to="/explore">Explore more</Link></nav><Link className="ld-nav__cta" to="/contact">Start a project <Icon name="arrowUp" size={13} /></Link><details className="ld-mobile-menu"><summary aria-label="Open navigation"><Icon name="menu" size={20} /></summary><nav aria-label="Mobile navigation"><Link to="/services">Services</Link><a href="#fh-products">Products</a><a href="#fh-approach">Approach</a><Link to="/about">About</Link><Link to="/explore">Explore more</Link><Link to="/contact">Contact</Link></nav></details></header>
    <main id="ld-main">
      <LinearHome />
    </main><footer className="ld-footer"><Link to="/" className="ld-brand"><Brand /></Link><span>© {new Date().getFullYear()} Atherva Automations</span><nav aria-label="Footer"><Link to="/explore">Full Atherva site</Link><Link to="/services">Services</Link><Link to="/contact">Contact</Link><Link to="/privacy">Privacy</Link><Link to="/terms">Terms</Link><button type="button" className="ld-footer__cookies" onClick={() => window.dispatchEvent(new Event(OPEN_COOKIES))}>Cookie settings</button></nav></footer>
  </div>;
}
