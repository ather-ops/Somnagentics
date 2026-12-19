import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { acceptRecoverySession, completeOAuth, sendPasswordReset, signIn, signInWithGoogle, signUp, updatePassword } from "../auth/supabaseAuth";
import "./auth.css";

type Mode = "login" | "signup" | "forgot";

export function AuthPage({ initialMode = "login" }: { initialMode?: Mode }) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const next = new URLSearchParams(location.search).get("next") || "/account";

  useEffect(() => { if (user) navigate(next, { replace: true }); }, [user, navigate, next]);

  const submit = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      if (mode === "login") { await signIn(email.trim(), password); navigate(next, { replace: true }); }
      else if (mode === "signup") {
        const result = await signUp(email.trim(), password, name.trim());
        if (result.access_token) navigate("/account", { replace: true });
        else { setNotice("Check your inbox to confirm your email, then sign in."); setMode("login"); }
      } else { await sendPasswordReset(email.trim()); setNotice("Password reset instructions have been sent if that email is registered."); }
    } catch (err) { setError(err instanceof Error ? err.message : "Something went wrong. Please try again."); }
    finally { setBusy(false); }
  };

  const google = async () => { setError(""); try { await signInWithGoogle(); } catch (err) { setError(err instanceof Error ? err.message : "Google sign-in could not start."); } };
  const shopify = () => setError("Shopify customer sign-in needs the specific Shopify store's Customer Account configuration. It is not the merchant Admin login.");

  return <main className="sa-page"><div className="sa-glow sa-glow--one" /><div className="sa-glow sa-glow--two" />
    <header className="sa-top"><Link to="/" className="sa-wordmark"><span className="sa-mark">S</span><span>SOMNAGENTICS</span></Link><span className="sa-top-note">INTELLIGENCE, CONNECTED.</span></header>
    <section className="sa-shell">
      <div className="sa-copy"><span className="sa-eyebrow"><i /> YOUR NEXT CHAPTER STARTS HERE</span><h1>Everything starts<br />with a <em>better</em><br />connection.</h1><p>One account. A clearer way to work, build, and move forward.</p><div className="sa-orbit"><span className="sa-orbit-core">S</span><i className="sa-orbit-dot sa-orbit-dot--a" /><i className="sa-orbit-dot sa-orbit-dot--b" /><i className="sa-orbit-dot sa-orbit-dot--c" /></div></div>
      <div className="sa-card"><div className="sa-card-head"><span className="sa-card-kicker">WELCOME {mode === "signup" ? "ABOARD" : "BACK"}</span><span className="sa-live"><i /> SECURE ACCESS</span></div>
        <h2>{mode === "login" ? "Sign in" : mode === "signup" ? "Create your account" : "Reset password"}</h2><p className="sa-subtitle">{mode === "login" ? "Access your Somnagentics workspace." : mode === "signup" ? "Create an account to get started." : "We'll send you a secure reset link."}</p>
        <button className="sa-social sa-google" onClick={google} type="button"><span className="sa-google-g">G</span>Continue with Google <span className="sa-social-arrow">↗</span></button>
        <button className="sa-social sa-shopify" onClick={shopify} type="button"><span className="sa-shopify-bag">S</span>Continue with Shopify <span className="sa-social-arrow">↗</span></button>
        <div className="sa-divider"><span /> <small>OR CONTINUE WITH EMAIL</small> <span /></div>
        <form onSubmit={submit}>
          {mode === "signup" && <label>Full name<input value={name} onChange={e=>setName(e.target.value)} placeholder="Your name" autoComplete="name" required /></label>}
          <label>Email address<input type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" required /></label>
          {mode !== "forgot" && <label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="At least 8 characters" autoComplete={mode === "signup" ? "new-password" : "current-password"} minLength={8} required /></label>}
          {mode === "login" && <button type="button" className="sa-forgot" onClick={()=>{setMode("forgot");setError("");setNotice("");}}>Forgot password?</button>}
          {error && <p className="sa-message sa-error" role="alert">{error}</p>}
          {notice && <p className="sa-message sa-notice" role="status">{notice}</p>}
          <button className="sa-submit" type="submit" disabled={busy}>{busy ? "Please wait..." : mode === "login" ? "Sign in" : mode === "signup" ? "Create account" : "Send reset link"} <span>↗</span></button>
        </form>
        <p className="sa-switch">{mode === "login" ? <>New to Somnagentics? <button onClick={()=>{setMode("signup");setError("");setNotice("");}}>Create account</button></> : <>Already have an account? <button onClick={()=>{setMode("login");setError("");setNotice("");}}>Sign in</button></>}</p>
        <p className="sa-terms">By continuing, you agree to our <Link to="/terms">Terms</Link> and <Link to="/privacy">Privacy Policy</Link>.</p>
      </div>
    </section>
    <footer className="sa-footer"><span>© {new Date().getFullYear()} SOMNAGENTICS</span><span>BUILT FOR WHAT'S NEXT <b>✳</b></span></footer>
  </main>;
}

export function AuthCallbackPage() {
  const { setSession } = useAuth();
  const navigate = useNavigate();
  const [message, setMessage] = useState("Completing secure sign-in...");
  useEffect(() => {
    let active = true;
    const code = new URLSearchParams(window.location.search).get("code");
    if (!code) { setMessage("The sign-in link is incomplete. Please try again."); return; }
    completeOAuth(code).then(session => { if (active) { setSession(session); navigate("/account", { replace: true }); } })
      .catch(err => { if (active) setMessage(err instanceof Error ? err.message : "Sign-in could not be completed."); });
    return () => { active = false; };
  }, [navigate, setSession]);
  return <main className="sa-page sa-callback"><div className="sa-callback-card"><span className="sa-mark">S</span><h1>{message}</h1><Link to="/login">Back to sign in</Link></div></main>;
}

export function AccountPage() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  if (!user) return <main className="sa-page sa-callback"><div className="sa-callback-card"><h1>Sign in to continue</h1><Link to="/login">Go to sign in ↗</Link></div></main>;
  return <main className="sa-page sa-callback"><div className="sa-callback-card sa-account-card"><span className="sa-mark">S</span><span className="sa-eyebrow">YOUR ACCOUNT</span><h1>You're connected.</h1><p>{user.email}</p><button className="sa-submit" disabled={busy} onClick={async()=>{setBusy(true);try{await signOut();navigate("/login",{replace:true});}finally{setBusy(false);}}}>{busy?"Signing out...":"Sign out"} <span>↗</span></button><Link to="/">Back to Somnagentics</Link></div></main>;
}

export function ResetPasswordPage() {
  const [password,setPassword] = useState("");
  const [message,setMessage] = useState("");
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);
  const navigate=useNavigate();
  useEffect(() => { acceptRecoverySession().catch(err => setError(err instanceof Error ? err.message : "This reset link is invalid or expired.")); }, []);
  return <main className="sa-page sa-callback"><form className="sa-callback-card" onSubmit={async e=>{e.preventDefault();setBusy(true);setError("");setMessage("");try{await updatePassword(password);setMessage("Password updated. You can now sign in.");setTimeout(()=>navigate("/login"),1200);}catch(err){setError(err instanceof Error?err.message:"Could not update password.");}finally{setBusy(false);}}}><span className="sa-mark">S</span><h1>Choose a new password</h1><input className="sa-reset-input" type="password" minLength={8} required value={password} onChange={e=>setPassword(e.target.value)} placeholder="New password" />{error&&<p className="sa-message sa-error">{error}</p>}{message&&<p className="sa-message sa-notice">{message}</p>}<button className="sa-submit" disabled={busy}>{busy?"Saving...":"Update password"} <span>↗</span></button></form></main>;
}
