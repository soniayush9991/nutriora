import { Component, lazy, Suspense, useEffect, useRef, useState, type FormEvent } from 'react';
import { ApiError, api, errMsg } from '../store/api';
import { useAuth } from '../store/auth';
import { Field, Icon, Notice } from './kit';
import { go, useRoute } from './router';

function PlateFallback() {
  return (
    <div className="plate-fallback" role="img" aria-label="Illustration of a plate with vegetables, tomatoes and grains">
      <svg viewBox="0 0 240 200" width="80%" height="90%" aria-hidden="true">
        <ellipse cx="120" cy="120" rx="108" ry="62" fill="#fff" stroke="#d9d3c2" strokeWidth="3" />
        <ellipse cx="120" cy="116" rx="82" ry="44" fill="#faf7ef" stroke="#e7e1d0" />
        <ellipse cx="82" cy="118" rx="34" ry="20" fill="#f3ead0" />
        {[0, 1, 2].map((i) => <g key={i}><circle cx={140 + i * 22} cy={88 + i * 16} r="16" fill="#2e7d32" /><circle cx={132 + i * 22} cy={84 + i * 16} r="9" fill="#3d9a43" /></g>)}
        {[0, 1, 2].map((i) => <circle key={i} cx={110 + i * 30} cy={142 - i * 6} r={14 - i * 2} fill="#d8392b" />)}
        <ellipse cx="62" cy="96" rx="22" ry="8" fill="#d9a441" />
      </svg>
    </div>
  );
}
const Plate3D = lazy(() => import('./Plate3D'));

class Boundary extends Component<{ fallback: React.ReactNode; children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false }; static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

type Mode = 'signin' | 'signup' | 'forgot';
export function Login() {
  const { login, signup, forgot, enterDemo } = useAuth(); const { params } = useRoute();
  const [mode, setMode] = useState<Mode>('signin'); const [email, setEmail] = useState(''); const [password, setPassword] = useState(''); const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<{ kind: 'error' | 'success' | 'info'; text: string; link?: string } | null>(null); const [touched, setTouched] = useState(false);
  const first = useRef(true);
  useEffect(() => {
    if (!first.current) return; first.current = false;
    const c = params.get('confirmed'); if (c === '1') setMsg({ kind: 'success', text: 'Email confirmed — you can sign in now.' }); else if (c === '0') setMsg({ kind: 'error', text: 'That confirmation link is invalid or has expired. Try signing up again.' });
  }, [params]);

  const emailErr = touched && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? 'Enter a valid email address.' : null;
  const pwErr = touched && mode !== 'forgot' && password.length < 8 ? 'Use at least 8 characters.' : null;
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setTouched(true); setMsg(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || (mode !== 'forgot' && password.length < 8)) return;
    setBusy(true);
    try {
      if (mode === 'signin') { await login(email, password); go('/'); }
      else if (mode === 'signup') { const r = await signup(email, password); setMsg({ kind: 'success', text: r.message, link: r.devLink }); }
      else { const r = await forgot(email); setMsg({ kind: 'success', text: r.message, link: r.devLink }); }
    } catch (err) { setMsg({ kind: 'error', text: err instanceof ApiError && err.code === 'network' ? `${err.message} (Is the Nutriora server running?)` : errMsg(err) }); }
    finally { setBusy(false); }
  };
  const google = async () => { setMsg(null); try { await api('/api/auth/google'); } catch (err) { setMsg({ kind: 'info', text: errMsg(err) }); } };
  const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const title = { signin: 'Welcome back', signup: 'Create your account', forgot: 'Reset your password' }[mode];
  return (
    <main className="login"><div className="login-inner">
      <div className="login-art glass" aria-label="Decorative 3D plate of vegetables and grains">
        <Boundary fallback={<PlateFallback />}><Suspense fallback={<PlateFallback />}><Plate3D reduced={!!reduced} fallback={<PlateFallback />} /></Suspense></Boundary>
        <div className="copy"><div className="eyebrow">A little better, every day</div><h2 style={{ fontSize: '1.375rem' }}>Your nourishment. Your journey.</h2></div>
      </div>
      <div className="login-card glass">
        <div className="brand"><span className="brand-mark"><Icon name="leaf" size={22} /></span><div><b>Nutriora</b><span>Good food, tracked simply</span></div></div>
        <h1 style={{ fontSize: '1.875rem' }}>{title}</h1>
        <p className="muted">Make room for a healthier you.</p>
        <form className="stack-lg" onSubmit={submit} noValidate>
          <Field label="Email" error={emailErr}>{(p) => <input {...p} className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
          {mode !== 'forgot' && <Field label="Password" error={pwErr} hint={mode === 'signup' ? 'At least 8 characters.' : undefined}>{(p) => <div className="row nowrap"><input {...p} className="input" type={show ? 'text' : 'password'} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} /><button type="button" className="icon-btn" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show}><Icon name={show ? 'eyeoff' : 'eye'} /></button></div>}</Field>}
          {msg && <Notice kind={msg.kind === 'error' ? 'error' : msg.kind === 'success' ? 'success' : 'info'} role={msg.kind === 'error' ? 'alert' : 'status'}>{msg.text}{msg.link && <div className="small" style={{ marginTop: 6 }}>Development mode — email isn’t connected, so here is your link: <a href={msg.link}>open link</a></div>}</Notice>}
          <button className="btn primary block" type="submit" disabled={busy}>{busy ? 'Please wait…' : mode === 'signin' ? 'Sign in' : mode === 'signup' ? 'Create account' : 'Send reset link'}</button>
        </form>
        <div className="row between">
          {mode === 'signin' ? <button className="btn link" onClick={() => { setMode('signup'); setMsg(null); }}>Create account</button> : <button className="btn link" onClick={() => { setMode('signin'); setMsg(null); }}>Back to sign in</button>}
          {mode === 'signin' && <button className="btn link" onClick={() => { setMode('forgot'); setMsg(null); }}>Forgot password?</button>}
        </div>
        <button className="btn secondary block" type="button" onClick={google}>Continue with Google</button>
        <div className="stack" style={{ gap: 6 }}>
          <button className="btn outline block" type="button" onClick={enterDemo}>Explore the demo</button>
          <p className="tiny muted" style={{ textAlign: 'center' }}>Demo is a sample account — not a real one. Nothing syncs and AI features are switched off.</p>
        </div>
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
    <main className="login"><div className="login-card glass" style={{ maxWidth: 440, width: '100%' }}>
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
