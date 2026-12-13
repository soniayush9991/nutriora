import { Component, useEffect, useRef, useState, type ReactNode } from 'react';
import { isHomeRoute, isValidDateKey, todayKey } from '../domain/calc';
import { AuthProvider, useAuth } from '../store/auth';
import { NutriProvider, useNutri } from '../store/local';
import { WellnessProvider } from '../store/wellness';
import { Activity } from './Activity';
import { AgentPage } from './Agent';
import { AddFood } from './Add';
import { Connected } from './Connected';
import { Diary } from './Diary';
import { History } from './History';
import { Login, ResetPassword } from './Login';
import { Meals } from './Meals';
import { PlanPage } from './Plan';
import { PortraitPage } from './Portrait';
import { Profile } from './Profile';
import { RecipeEditor, RecipeList } from './Recipes';
import { Scan } from './Scan';
import { About, Help, Settings } from './Settings';
import { Targets } from './Targets';
import { Today } from './Today';
import { Voice } from './Voice';
import { You } from './You';
import { BRAND, Flora, Icon, Notice, TAGLINE, ToastProvider } from './kit';
import { back, go, useRoute } from './router';

type Tab = 'today' | 'add' | 'scan' | 'grocery' | 'history' | 'you';
const TABS: { id: Tab; to: string; label: string; icon: string }[] = [
  { id: 'today', to: '/', label: 'Today', icon: 'home' }, { id: 'add', to: '/add', label: 'Add food', icon: 'fork' }, { id: 'scan', to: '/scan', label: 'Scan', icon: 'scan' },
  { id: 'grocery', to: '/agent', label: 'Grocery', icon: 'cart' }, { id: 'history', to: '/history', label: 'History', icon: 'chart' }, { id: 'you', to: '/you', label: 'You', icon: 'user' },
];
function tabFor(path: string): Tab | null {
  if (isHomeRoute(path) || path.startsWith('/meals') || path.startsWith('/diary')) return 'today';
  if (path === '/add' || path === '/voice' || path.startsWith('/recipes')) return 'add';
  if (path === '/scan') return 'scan';
  if (path.startsWith('/agent')) return 'grocery';
  if (path === '/history' || path === '/plan' || path === '/activity') return 'history';
  if (['/you', '/profile', '/targets', '/portrait', '/settings', '/connected', '/help', '/about'].includes(path)) return 'you';
  return null;
}
const ROOTS = ['/', '/add', '/scan', '/agent', '/history', '/you'];
const MENU: { to: string; label: string; icon: string }[] = [
  { to: '/', label: 'Today', icon: 'home' }, { to: '/meals', label: 'Your meals', icon: 'fork' }, { to: '/history', label: 'History & trends', icon: 'chart' },
  { to: '/add', label: 'Food database', icon: 'search' }, { to: '/recipes', label: 'My recipes', icon: 'pot' }, { to: '/scan', label: 'Scan a meal', icon: 'scan' },
  { to: '/voice', label: 'Voice food log', icon: 'mic' }, { to: '/agent', label: 'Grocery agent', icon: 'cart' }, { to: '/activity', label: 'Physical activity', icon: 'run' }, { to: '/plan', label: 'Diet planner & lab results', icon: 'flask' },
  { to: '/profile', label: 'Profile & goals', icon: 'user' }, { to: '/connected', label: 'Connected apps', icon: 'link' }, { to: '/settings', label: 'App settings', icon: 'gear' },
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
  switch (path) {
    case '/meals': return <Meals />;
    case '/add': return <AddFood />;
    case '/recipes': return <RecipeList />;
    case '/recipes/new': return <RecipeEditor />;
    case '/scan': return <Scan />;
    case '/voice': return <Voice />;
    case '/history': return <History />;
    case '/activity': return <Activity />;
    case '/plan': return <PlanPage />;
    case '/you': return <You />;
    case '/profile': return <Profile />;
    case '/targets': return <Targets />;
    case '/portrait': return <PortraitPage />;
    case '/connected': return <Connected />;
    case '/settings': return <Settings />;
    case '/help': return <Help />;
    case '/about': return <About />;
    case '/agent': case '/agent/pantry': case '/agent/settings': return <AgentPage />;
  }
  if (seg[0] === 'recipes' && seg.length === 2) return <RecipeEditor id={seg[1]} />;
  if (seg[0] === 'diary') { const d = seg[1] ?? todayKey(); return isValidDateKey(d) && d <= todayKey() ? <Diary date={d} /> : <NotFound />; }
  return <NotFound />;
}

function Shell() {
  const { path } = useRoute(); const { isDemo, logout } = useAuth(); const { storageProblem, state } = useNutri();
  useEffect(() => { document.documentElement.classList.toggle('reduce-motion', !!state.settings.reduceMotion); }, [state.settings.reduceMotion]);
  const bar = useRef<HTMLElement>(null);
  useEffect(() => { // the bar grows to two rows with large text, so the page reserves its real height
    const el = bar.current; if (!el) return;
    const ro = new ResizeObserver(() => document.documentElement.style.setProperty('--tabbar-h', `${el.offsetHeight}px`)); ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const [open, setOpen] = useState(false); const btn = useRef<HTMLButtonElement>(null); const panel = useRef<HTMLElement>(null);
  useEffect(() => { setOpen(false); }, [path]);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); btn.current?.focus(); } };
    const click = (e: MouseEvent) => { const t = e.target as Node; if (!panel.current?.contains(t) && !btn.current?.contains(t)) setOpen(false); };
    document.addEventListener('keydown', key); document.addEventListener('mousedown', click);
    panel.current?.querySelector<HTMLElement>('a')?.focus();
    return () => { document.removeEventListener('keydown', key); document.removeEventListener('mousedown', click); };
  }, [open]);
  const tab = tabFor(path); const isRoot = ROOTS.includes(path) || isHomeRoute(path);
  return (
    <div className="shell">
      <a className="skip-link" href="#main">Skip to content</a>
      <header className="appbar">
        {!isRoot && <button className="circle-btn frost" onClick={() => back(tab ? TABS.find((t) => t.id === tab)!.to : '/')} aria-label="Go back"><Icon name="back" size={22} /></button>}
        <a className="brand" href="#/" aria-label={`${BRAND} home`}><span className="logo frost"><Icon name="leaf" size={26} stroke={2} /></span><div><b>{BRAND}</b><small>{TAGLINE}</small></div></a>
        {isHomeRoute(path) && <button className="circle-btn frost" onClick={() => go('/add')} aria-label="Search foods"><Icon name="search" size={21} /></button>}
        <button ref={btn} className="circle-btn frost" aria-expanded={open} aria-controls="app-menu" aria-label={open ? 'Close menu' : 'Open menu'} onClick={() => setOpen(!open)}><Icon name={open ? 'x' : 'menu'} size={22} /></button>
        {open && (
          <nav id="app-menu" ref={panel} className="menu-panel frost" aria-label="Main menu">
            {MENU.map((m) => <a key={m.to} href={`#${m.to}`} aria-current={path === m.to || (m.to === '/' && isHomeRoute(path)) ? 'page' : undefined}><Icon name={m.icon} size={20} />{m.label}</a>)}
            <hr /><button onClick={() => void logout()}><Icon name="out" size={20} />{isDemo ? 'Leave demo' : 'Sign out'}</button>
          </nav>)}
      </header>
      {isDemo && <div className="demo-banner" role="note">Demo · sample account · AI requires a real sign-in</div>}
      {storageProblem && <Notice kind="warn">{storageProblem === 'unavailable' ? 'This browser is blocking local storage (private mode?), so your diary can’t be kept after you close this tab. Nothing is backed up to the cloud.' : 'Your latest changes couldn’t be saved on this device (storage may be full or blocked). The cloud has no copy of your diary.'}</Notice>}
      <main id="main" tabIndex={-1} style={{ outline: 'none' }}><PageBoundary key={path}><Router /></PageBoundary></main>
      <nav ref={bar} className="tabbar frost" aria-label="Primary">
        <div className="tabs">{TABS.map((t) => <a key={t.id} href={`#${t.to}`} aria-current={tab === t.id ? 'page' : undefined}><Icon name={t.icon} size={22} /><span>{t.label}</span></a>)}</div>
      </nav>
    </div>
  );
}

function Gate() {
  const { status, scope } = useAuth(); const { path } = useRoute();
  useEffect(() => { if ((status === 'user' || status === 'demo') && (path === '/login' || path === '/reset')) go('/'); }, [status, path]);
  if (status === 'loading') return <div className="splash" role="status"><div><div className="spinner" aria-hidden="true" /><p>Loading {BRAND}…</p></div></div>;
  if (status === 'anon') return path === '/reset' ? <ResetPassword /> : <Login />;
  return <NutriProvider key={scope} scope={scope}><WellnessProvider><Shell /></WellnessProvider></NutriProvider>;
}
export function App() { return <AuthProvider><ToastProvider><Flora /><Gate /></ToastProvider></AuthProvider>; }
