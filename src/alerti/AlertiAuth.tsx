import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { acceptRecoverySession, completeOAuth, sendPasswordReset, signIn, signInWithGoogle, signUp, updatePassword } from "../auth/supabaseAuth";
import { Icon } from "../components/Icon";
import "./alerti-auth.css";

type Mode = "login" | "signup" | "forgot";

export function AlertiAuthPage({ initialMode = "login" }: { initialMode?: Mode }) {
  const [mode,setMode]=useState<Mode>(initialMode);
  const [name,setName]=useState("");
  const [email,setEmail]=useState("");
  const [password,setPassword]=useState("");
  const [showPassword,setShowPassword]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const {user}=useAuth();
  const navigate=useNavigate();
  const location=useLocation();
  const next=new URLSearchParams(location.search).get("next")||"/alerti/app";

  useEffect(()=>{if(user) navigate(next,{replace:true});},[user,navigate,next]);

  const submit=async(event:FormEvent)=>{
    event.preventDefault();setBusy(true);setError("");setNotice("");
    try{
      if(mode==="login"){await signIn(email.trim(),password);navigate(next,{replace:true});}
      else if(mode==="signup"){
        const result=await signUp(email.trim(),password,name.trim());
        if(result.access_token)navigate("/alerti/app",{replace:true});
        else{setNotice("Check your email to confirm your account, then sign in.");setMode("login");}
      }else{await sendPasswordReset(email.trim());setNotice("If this email is registered, password reset instructions are on their way.");}
    }catch(err){setError(err instanceof Error?err.message:"Something went wrong. Please try again.");}
    finally{setBusy(false);}
  };

  const google=async()=>{setError("");try{await signInWithGoogle();}catch(err){setError(err instanceof Error?err.message:"Google sign-in could not start.");}};
  const shopify=()=>setError("Shopify customer sign-in needs a specific Shopify store's Customer Accounts configuration. This is not the merchant Admin login.");

  return <main className="alerti-auth">
    <section className="alerti-auth__frame">
      <aside className="alerti-auth__story">
        <Link to="/alerti" className="alerti-auth__brand" aria-label="Alerti home"><img src="/images/branding/somnagentics-mark.png" alt="Somnagentics" /><span>Somnagentics</span></Link>
        <div className="alerti-auth__story-copy">
          <span className="alerti-auth__eyebrow">ALERTI · MARKET INTELLIGENCE</span>
          <h1>{mode==="signup"?"A clearer view of your market.":"Stay ahead of what changes."}</h1>
          <p>Keep an eye on the public Shopify catalogs that matter to your business. Your market, made easier to understand.</p>
        </div>
        <div className="alerti-auth__visual" aria-hidden="true">
          <img src="/images/alerti/monitoring-3d.png" alt="" />
          <span className="alerti-auth__visual-orbit alerti-auth__visual-orbit--one" />
          <span className="alerti-auth__visual-orbit alerti-auth__visual-orbit--two" />
        </div>
        <span className="alerti-auth__story-foot">NOTICE THE SIGNAL. UNDERSTAND THE SHIFT.</span>
      </aside>
      <section className="alerti-auth__form-side">
        <div className="alerti-auth__form-wrap">
          <div className="alerti-auth__mobile-brand"><img src="/images/branding/somnagentics-mark.png" alt="" /><span>Somnagentics</span></div>
          <div className="alerti-auth__heading">
            <span className="alerti-auth__eyebrow">ALERTI WORKSPACE</span>
            <h2>{mode==="login"?"Welcome back":mode==="signup"?"Create your account":"Forgot password?"}</h2>
            <p>{mode==="login"?"Please sign in to your account":mode==="signup"?"Create your Alerti account to get started":"We'll email you a secure reset link."}</p>
          </div>
          {mode!=="forgot"&&<div className="alerti-auth__socials">
            <button type="button" onClick={google} disabled={busy}><span className="alerti-auth__google">G</span>Google</button>
            <button type="button" onClick={shopify} disabled={busy}><span className="alerti-auth__shopify">S</span>Shopify</button>
          </div>}
          <div className="alerti-auth__divider"><span />{mode==="forgot"?"ACCOUNT EMAIL":"OR CONTINUE WITH EMAIL"}<span /></div>
          <form onSubmit={submit}>
            {mode==="signup"&&<label>Full name<input value={name} onChange={e=>setName(e.target.value)} placeholder="Your name" autoComplete="name" required /></label>}
            <label>Email address<input type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="Email address" autoComplete="email" required /></label>
            {mode!=="forgot"&&<label>Password<div className="alerti-auth__password"><input type={showPassword?"text":"password"} value={password} onChange={e=>setPassword(e.target.value)} placeholder="Password" autoComplete={mode==="signup"?"new-password":"current-password"} minLength={8} required /><button type="button" onClick={()=>setShowPassword(v=>!v)} aria-label={showPassword?"Hide password":"Show password"}><Icon name={showPassword?"eyeOff":"eye"} size={16}/></button></div></label>}
            {mode==="login"&&<button className="alerti-auth__forgot" type="button" onClick={()=>{setMode("forgot");setError("");setNotice("");}}>Forgot password?</button>}
            {error&&<p className="alerti-auth__message is-error" role="alert">{error}</p>}
            {notice&&<p className="alerti-auth__message is-notice" role="status">{notice}</p>}
            <button className="alerti-auth__submit" type="submit" disabled={busy}>{busy?"Please wait…":mode==="login"?"Login":mode==="signup"?"Create account":"Send reset link"}<Icon name="arrow" size={16}/></button>
          </form>
          <p className="alerti-auth__switch">{mode==="login"?"Don't have an account?": "Already have an account?"} <button type="button" onClick={()=>{setMode(mode==="login"?"signup":"login");setError("");setNotice("");}}>{mode==="login"?"Sign up":"Login"}</button></p>
          <p className="alerti-auth__terms">By continuing, you agree to the Somnagentics <Link to="/terms">Terms</Link> and <Link to="/privacy">Privacy Policy</Link>.</p>
        </div>
      </section>
    </section>
    <footer className="alerti-auth__footer"><span>© {new Date().getFullYear()} SOMNAGENTICS</span><Link to="/alerti">Back to Alerti ↗</Link></footer>
  </main>;
}

export function AlertiAuthCallback(){
 const {setSession}=useAuth();const navigate=useNavigate();const [message,setMessage]=useState("Completing your secure sign-in…");
 useEffect(()=>{let active=true;const code=new URLSearchParams(window.location.search).get("code");if(!code){setMessage("This sign-in link is incomplete. Please try again.");return;}completeOAuth(code).then(session=>{if(active){setSession(session);navigate("/alerti/app",{replace:true});}}).catch(err=>{if(active)setMessage(err instanceof Error?err.message:"Sign-in could not be completed.");});return()=>{active=false;};},[navigate,setSession]);
 return <main className="alerti-auth alerti-auth--message"><div><img src="/images/branding/somnagentics-mark.png" alt=""/><h1>{message}</h1><Link to="/alerti/login">Back to Alerti login</Link></div></main>;
}

export function AlertiResetPassword(){
 const [password,setPassword]=useState("");const [message,setMessage]=useState("");const [error,setError]=useState("");const [busy,setBusy]=useState(false);const navigate=useNavigate();
 useEffect(()=>{acceptRecoverySession().catch(err=>setError(err instanceof Error?err.message:"This reset link is invalid or expired."));},[]);
 return <main className="alerti-auth alerti-auth--message"><form onSubmit={async e=>{e.preventDefault();setBusy(true);setError("");try{await updatePassword(password);setMessage("Password updated. You can now sign in.");setTimeout(()=>navigate("/alerti/login"),1200);}catch(err){setError(err instanceof Error?err.message:"Could not update password.");}finally{setBusy(false);}}}><img src="/images/branding/somnagentics-mark.png" alt=""/><h1>Choose a new password</h1><input type="password" minLength={8} required value={password} onChange={e=>setPassword(e.target.value)} placeholder="New password"/>{error&&<p className="alerti-auth__message is-error">{error}</p>}{message&&<p className="alerti-auth__message is-notice">{message}</p>}<button className="alerti-auth__submit" disabled={busy}>{busy?"Saving…":"Update password"}</button></form></main>;
}

export function AlertiAuthGate({children}:{children:React.ReactNode}){
 const {user,loading}=useAuth();const location=useLocation();
 if(loading)return <main className="alerti-auth alerti-auth--message"><div><img src="/images/branding/somnagentics-mark.png" alt=""/><p>Checking your Alerti session…</p></div></main>;
 if(!user)return <Navigate to={"/alerti/login?next="+encodeURIComponent(location.pathname+location.search)} replace/>;
 return <>{children}</>;
}
