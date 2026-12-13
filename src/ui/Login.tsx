import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ApiError, api, errMsg } from '../store/api';
import { useAuth } from '../store/auth';
import { BRAND, Field, Icon, Notice } from './kit';
import { go, useRoute } from './router';

type Mode = 'signin' | 'signup' | 'forgot';
/** Demo credentials shown on the sign-in screen. They never reach the server: they just open the local demo space. */
export const DEMO_EMAIL = 'guest@nutriora.demo'; export const DEMO_PASSWORD = 'NutrioraDemo2026';
const GoogleMark = () => <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.5l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.6 5.4 2.6 13.2l7.8 6.1C12.3 13.4 17.7 9.5 24 9.5z" /><path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.8c4.3-4 6.9-9.9 6.9-17.2z" /><path fill="#FBBC05" d="M10.4 28.7A14.5 14.5 0 019.5 24c0-1.6.3-3.2.8-4.7l-7.8-6.1A24 24 0 000 24c0 3.9.9 7.5 2.6 10.8l7.8-6.1z" /><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.8c-2.1 1.4-4.8 2.3-8.5 2.3-6.3 0-11.7-4.2-13.6-10l-7.8 6.1C6.6 42.6 14.6 48 24 48z" /></svg>;

export function Login() {
  const { login, signup, forgot, enterDemo } = useAuth(); const { params } = useRoute();
  const [mode, setMode] = useState<Mode>('signin'); const [email, setEmail] = useState(''); const [password, setPassword] = useState(''); const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<{ kind: 'error' | 'success' | 'info'; text: string; link?: string } | null>(null); const [touched, setTouched] = useState(false);
  const first = useRef(true);
  useEffect(() => {
    if (!first.current) return; first.current = false;
    const c = params.get('confirmed'); if (c === '1') setMsg({ kind: 'success', text: 'Email confirmed — you can sign in now.' }); else if (c === '0') setMsg({ kind: 'error', text: 'That confirmation link is invalid or has expired. Try signing up again.' });
    const g = params.get('google');
    if (g === 'cancelled') setMsg({ kind: 'info', text: 'Google sign-in was cancelled.' });
    else if (g === 'unverified') setMsg({ kind: 'error', text: 'Google didn’t confirm a verified email for that account, so we couldn’t sign you in.' });
    else if (g === 'error') setMsg({ kind: 'error', text: 'Google sign-in didn’t complete (the link may have expired). Please try again.' });
  }, [params]);
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  const emailErr = touched && !emailOk ? 'Enter a valid email address.' : null;
  const pwErr = touched && mode !== 'forgot' && password.length < 8 ? 'Use at least 8 characters.' : null;
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setTouched(true); setMsg(null);
    if (mode === 'signin' && email.trim().toLowerCase() === DEMO_EMAIL && password === DEMO_PASSWORD) { enterDemo(); return; }
    if (!emailOk || (mode !== 'forgot' && password.length < 8)) return;
    setBusy(true);
    try {
      if (mode === 'signin') { await login(email, password); go('/'); }
      else if (mode === 'signup') { const r = await signup(email, password); setMsg({ kind: 'success', text: r.message, link: r.devLink }); }
      else { const r = await forgot(email); setMsg({ kind: 'success', text: r.message, link: r.devLink }); }
    } catch (err) { setMsg({ kind: 'error', text: err instanceof ApiError && err.code === 'network' ? `${err.message} (Is the ${BRAND} server running?)` : errMsg(err) }); }
    finally { setBusy(false); }
  };
  const [gBusy, setGBusy] = useState(false);
  const google = async () => {
    setMsg(null); setGBusy(true);
    try {
      const h = await api<{ google: boolean }>('/api/health');
      if (!h.google) { setMsg({ kind: 'info', text: 'Google sign-in isn’t switched on for this server yet. Use email and password for now, or ask the app owner to add Google credentials.' }); setGBusy(false); return; }
      window.location.href = '/api/auth/google/start'; // full-page redirect to Google; comes back signed in
    } catch (err) { setMsg({ kind: 'error', text: errMsg(err) }); setGBusy(false); }
  };
  const title = { signin: 'Welcome back', signup: 'Create your account', forgot: 'Reset your password' }[mode];
  return (
    <main className="login"><div className="login-photo" role="img" aria-label="Sunlit kitchen table with a fresh salad bowl, lemon-mint water and leaves" /><div className="login-inner">
      <div className="brand" style={{ flex: 'none' }}><span style={{ color: 'var(--green)' }}><Icon name="leaf" size={32} stroke={2} /></span><b style={{ fontSize: '1.75rem' }}>{BRAND}</b></div>
      <div className="login-hero"><div className="eyebrow">A little better, every day</div><h1>Your nourishment.<br />Your journey.</h1></div>
      <div className="login-card frost">
        <div><h2 style={{ fontSize: '1.5rem' }}>{title}</h2><p className="muted">Make room for a healthier you.</p></div>
        <form className="stack-lg" onSubmit={submit} noValidate>
          <Field label="Email" error={emailErr}>{(p) => <span className="input-wrap"><Icon name="mail" size={20} /><input {...p} className="input" type="email" autoComplete="email" placeholder="Enter your email" value={email} onChange={(e) => setEmail(e.target.value)} /></span>}</Field>
          {mode !== 'forgot' && <Field label="Password" error={pwErr} hint={mode === 'signup' ? 'At least 8 characters.' : undefined}>{(p) => <span className="input-wrap"><Icon name="lock" size={20} /><input {...p} className="input" style={{ paddingRight: 52 }} type={show ? 'text' : 'password'} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} placeholder="Enter your password" value={password} onChange={(e) => setPassword(e.target.value)} /><button type="button" className="icon-btn plain" style={{ position: 'absolute', right: 4 }} onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show}><Icon name={show ? 'eyeoff' : 'eye'} /></button></span>}</Field>}
          {msg && <Notice kind={msg.kind === 'error' ? 'error' : msg.kind === 'success' ? 'success' : 'info'} role={msg.kind === 'error' ? 'alert' : 'status'}>{msg.text}{msg.link && <div className="small" style={{ marginTop: 6 }}>Development mode — email isn’t connected, so here is your link: <a href={msg.link}>open link</a></div>}</Notice>}
          <button className="btn primary block" type="submit" disabled={busy}>{busy ? 'Please wait…' : <>{mode === 'signin' ? 'Sign in' : mode === 'signup' ? 'Create account' : 'Send reset link'} <Icon name="arrow" size={18} /></>}</button>
        </form>
        <div className="row between">
          {mode === 'signin' ? <button className="btn link" onClick={() => { setMode('signup'); setMsg(null); }}>Create an account</button> : <button className="btn link" onClick={() => { setMode('signin'); setMsg(null); }}>Back to sign in</button>}
          {mode === 'signin' && <button className="btn link" onClick={() => { setMode('forgot'); setMsg(null); }}>Forgot password?</button>}
        </div>
        <button className="btn secondary block" type="button" onClick={google} disabled={gBusy}><GoogleMark /> {gBusy ? 'Opening Google…' : 'Continue with Google'}</button>
        <hr style={{ border: 0, borderTop: '1px solid var(--line)', margin: '2px 0', width: '100%' }} />
        <button className="btn secondary block" type="button" onClick={enterDemo}>Explore the demo <Icon name="arrow" size={18} /></button>
        <p className="tiny muted" style={{ textAlign: 'center' }}>Demo only: {DEMO_EMAIL} · {DEMO_PASSWORD}<br />No real account or AI access. Demo data stays separate.</p>
        <p className="small" style={{ textAlign: 'center', fontWeight: 600 }}>Small choices. Lasting habits.</p>
      </div>
    </div></main>
  );
}

export function ResetPassword() {
  const { reset } = useAuth(); const { params } = useRoute(); const token = params.get('token') ?? '';
  const [pw, setPw] = useState(''); const [busy, setBusy] = useState(false); const [state, setState] = useState<'form' | 'done'>('form'); const [err, setErr] = useState<string | null>(null); const [touched, setTouched] = useState(false);
  const pwErr = touched && pw.length < 8 ? 'Use at least 8 characters.' : null;
  const submit = async (e: FormEvent) => { e.preventDefault(); setTouched(true); setErr(null); if (pw.length < 8) return; setBusy(true); try { await reset(token, pw); setState('done'); } catch (x) { setErr(errMsg(x)); } finally { setBusy(false); } };
  return (
    <main className="login" style={{ alignItems: 'center' }}><div className="login-card frost" style={{ maxWidth: 440, width: '100%' }}>
      <h1>New password</h1>
      {!token ? <Notice kind="warn">Open the password-reset link from your email.</Notice> : state === 'done' ? <Notice kind="success">Password updated. You can sign in with your new password.</Notice> : (
        <form className="stack-lg" onSubmit={submit} noValidate>
          <Field label="New password" error={pwErr} hint="At least 8 characters.">{(p) => <input {...p} className="input" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />}</Field>
          {err && <Notice kind="error">{err} <a href="#/login">Request a new link</a></Notice>}
          <button className="btn primary block" disabled={busy}>{busy ? 'Please wait…' : 'Save password'}</button>
        </form>)}
      <a className="btn link" href="#/login">Back to sign in</a>
    </div></main>
  );
}
