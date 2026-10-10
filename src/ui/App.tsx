import { Component, useEffect, useRef, useState, type ReactNode } from 'react';
import { isHomeRoute, isValidDateKey, todayKey } from '../domain/calc';
import { AuthProvider, useAuth } from '../store/auth';
import { NutriProvider, useNutri } from '../store/local';
import { WellnessProvider } from '../store/wellness';
import { Activity } from './Activity';
import { AddFood } from './Add';
import { Diary } from './Diary';
import { History } from './History';
import { Login, ResetPassword } from './Login';
import { PlanPage } from './Plan';
import { Profile } from './Profile';
import { RecipeEditor, RecipeList } from './Recipes';
import { Scan } from './Scan';
import { Today } from './Today';
import { Voice } from './Voice';
import { Icon, Notice, ToastProvider } from './kit';
import { go, useRoute } from './router';

const MENU: { to: string; label: string; icon: string; match: (p: string) => boolean }[] = [
  { to: '/', label: 'Today', icon: 'home', match: isHomeRoute },
  { to: '/history', label: 'History & trends', icon: 'chart', match: (p) => p.startsWith('/history') || p.startsWith('/diary') },
  { to: '/add', label: 'Food database', icon: 'food', match: (p) => p === '/add' },
  { to: '/recipes', label: 'My recipes', icon: 'pot', match: (p) => p.startsWith('/recipes') },
  { to: '/scan', label: 'Scan a meal', icon: 'scan', match: (p) => p === '/scan' },
  { to: '/profile', label: 'Profile & goals', icon: 'user', match: (p) => p === '/profile' },
  { to: '/activity', label: 'Physical activity', icon: 'run', match: (p) => p === '/activity' },
  { to: '/plan', label: 'Diet planner & lab results', icon: 'clip', match: (p) => p === '/plan' },
  { to: '/voice', label: 'Voice food log', icon: 'mic', match: (p) => p === '/voice' },
];

class PageBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }; static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(e: unknown) { console.error(e); }
  render() {
    if (!this.state.failed) return this.props.children;
    return <div className="glass card empty" role="alert"><h2>This page didn’t load</h2><p className="small">Something went wrong. Your saved data is safe.</p><div className="row"><button className="btn primary" onClick={() => this.setState({ failed: false })}>Try again</button><button className="btn secondary" onClick={() => { this.setState({ failed: false }); go('/'); }}>Go home</button></div></div>;
  }
}
const NotFound = () => <div className="glass card empty"><div className="eyebrow">404</div><h2>Page not found</h2><p className="small">That page doesn’t exist.</p><button className="btn primary" onClick={() => go('/')}>Go home</button></div>;

function Router() {
  const { path } = useRoute(); const seg = path.split('/').filter(Boolean);
  if (isHomeRoute(path)) return <Today />;
  if (path === '/add') return <AddFood />;
  if (path === '/recipes') return <RecipeList />;
  if (path === '/recipes/new') return <RecipeEditor />;
  if (seg[0] === 'recipes' && seg.length === 2) return <RecipeEditor id={seg[1]} />;
  if (path === '/scan') return <Scan />;
  if (path === '/voice') return <Voice />;
  if (path === '/profile') return <Profile />;
  if (path === '/activity') return <Activity />;
  if (path === '/plan') return <PlanPage />;
  if (path === '/history') return <History />;
  if (seg[0] === 'diary') { const d = seg[1] ?? todayKey(); return isValidDateKey(d) && d <= todayKey() ? <Diary date={d} /> : <NotFound />; }
  return <NotFound />;
}

function Shell() {
  const { path } = useRoute(); const { isDemo } = useAuth(); const { storageProblem } = useNutri();
  const [open, setOpen] = useState(false); const btn = useRef<HTMLButtonElement>(null); const panel = useRef<HTMLDivElement>(null);
  useEffect(() => { setOpen(false); }, [path]);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); btn.current?.focus(); } };
    const click = (e: MouseEvent) => { const t = e.target as Node; if (!panel.current?.contains(t) && !btn.current?.contains(t)) setOpen(false); };
    document.addEventListener('keydown', key); document.addEventListener('mousedown', click);
    panel.current?.querySelector<HTMLElement>('a')?.focus();
    return () => { document.removeEventListener('keydown', key); document.removeEventListener('mousedown', click); };
  }, [open]);
  const { logout } = useAuth();
  const hideDock = path === '/profile' || path === '/scan';
  return (
    <div className="shell">
      <a className="sr-only" href="#main">Skip to content</a>
      <header className="appbar">
        <a className="brand" href="#/"><span className="brand-mark"><Icon name="leaf" size={22} /></span><div><b>Nutriora</b><span>Good food, tracked simply</span></div></a>
        <button ref={btn} className="icon-btn glass" style={{ borderRadius: '50%' }} aria-expanded={open} aria-controls="app-menu" aria-label={open ? 'Close menu' : 'Open menu'} onClick={() => setOpen(!open)}><Icon name={open ? 'x' : 'menu'} /></button>
        {open && (
          <nav id="app-menu" ref={panel} className="menu-panel glass" aria-label="Main menu">
            {MENU.map((m) => <a key={m.to} href={`#${m.to}`} aria-current={m.match(path) ? 'page' : undefined}><Icon name={m.icon} size={20} />{m.label}</a>)}
            <hr /><button onClick={() => void logout()}><Icon name="out" size={20} />{isDemo ? 'Leave demo' : 'Sign out'}</button>
          </nav>)}
      </header>
      {isDemo && <div className="demo-banner" role="note">Demo · sample account · AI requires a real sign-in</div>}
      {storageProblem && <Notice kind="warn">{storageProblem === 'unavailable' ? 'This browser is blocking local storage (private mode?), so your diary can’t be kept and won’t come back if you close this tab. Nothing is backed up to the cloud.' : 'Your latest changes couldn’t be saved on this device (storage may be full or blocked). They may be lost when you close this tab; the cloud has no copy of your diary.'}</Notice>}
      <main id="main" tabIndex={-1} style={{ outline: 'none' }}><PageBoundary key={path}><Router /></PageBoundary></main>
      {!hideDock && (
        <div className="dock glass" role="group" aria-label="Quick actions">
          <button className="btn primary" onClick={() => go('/add')}><Icon name="plus" size={18} /> Add Food</button>
          <button className="btn secondary" onClick={() => go('/scan')}><Icon name="scan" size={18} /> Scan Food</button>
        </div>)}
    </div>
  );
}

function Gate() {
  const { status, scope } = useAuth(); const { path } = useRoute();
  useEffect(() => { if ((status === 'user' || status === 'demo') && (path === '/login' || path === '/reset')) go('/'); }, [status, path]);
  if (status === 'loading') return <div className="splash" role="status"><div><div className="spinner" aria-hidden="true" /><p>Loading Nutriora…</p></div></div>;
  if (status === 'anon') return path === '/reset' ? <ResetPassword /> : <Login />;
  return <NutriProvider key={scope} scope={scope}><WellnessProvider><Shell /></WellnessProvider></NutriProvider>;
}
export function App() { return <AuthProvider><ToastProvider><Gate /></ToastProvider></AuthProvider>; }
