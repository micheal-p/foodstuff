import { Component, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Headset, Hourglass, House, Link2Off, Lock, LogIn, RefreshCw, SearchX, ServerCrash, WifiOff, Wrench } from 'lucide-react';

/** Every error a customer can meet, in plain words, with a way forward. */
const KINDS = {
  404: { icon: SearchX, code: '404', title: 'We can’t find that page', text: 'The link may be old or typed wrongly. The market is still open, though.' },
  403: { icon: Lock, code: '403', title: 'You don’t have access to this page', text: 'This page is for a different kind of account. If you think you should see it, ask the person who manages your account.' },
  401: { icon: LogIn, code: '401', title: 'Please sign in again', text: 'For your safety you were signed out. Sign in and you’ll be right back here.' },
  429: { icon: Hourglass, code: '429', title: 'Slow down a little', text: 'Too many tries in a short time. Wait a minute, then try again.' },
  500: { icon: ServerCrash, code: '500', title: 'Something went wrong on our side', text: 'It’s not you. We’ve been told about it. Please try again in a moment.' },
  503: { icon: Wrench, code: '503', title: 'We’re making Foodstuff better', text: 'The market is closed for a short update. Please check back in a few minutes. Your basket and orders are safe.' },
  offline: { icon: WifiOff, code: 'Offline', title: 'You’re offline', text: 'Check your mobile data or Wi-Fi. This page will load again when you’re back online.' },
  expired: { icon: Link2Off, code: 'Link expired', title: 'This link has expired', text: 'For your safety, links like this only work for a while. Ask for a new one.' },
  crash: { icon: ServerCrash, code: 'Error', title: 'This page stopped working', text: 'Sorry about that. Reloading usually fixes it. Your basket is saved.' },
};

/** Pick the right page for an API error. */
export const kindOf = (error) => {
  if (!error) return 500;
  if (error.status === 0) return typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 500;
  if ([401, 403, 404, 429, 503].includes(error.status)) return error.status;
  return 500;
};

export default function ErrorPage({ kind = 404, error, retry, message }) {
  const k = KINDS[error ? kindOf(error) : kind] || KINDS[500];
  const nav = useNavigate();
  const loc = useLocation();
  const which = error ? kindOf(error) : kind;
  const Icon = k.icon;
  // Come back by itself when the connection returns.
  useEffect(() => {
    if (which !== 'offline' || !retry) return undefined;
    const on = () => retry();
    window.addEventListener('online', on);
    return () => window.removeEventListener('online', on);
  }, [which, retry]);
  const showMsg = message || (error && [404, 403].includes(error.status) && error.message && !/^something went wrong/i.test(error.message) ? error.message : null);
  return (
    <main className="errpage" role="alert">
      <span className="ico"><Icon size={34} /></span>
      <span className="code">{k.code}</span>
      <h1 className="t24 w7">{k.title}</h1>
      <p className="t15 muted lh">{showMsg || k.text}</p>
      <div className="row g10 wrap center">
        {which === 401 && <Link to="/signin" state={{ next: loc.pathname + loc.search }} className="btn primary"><LogIn size={18} />Sign in</Link>}
        {retry && ['offline', 500, 503, 429, 'crash'].includes(which) && <button className="btn primary" onClick={retry}><RefreshCw size={18} />Try again</button>}
        {which !== 401 && <Link to="/" className={`btn ${retry && which !== 404 ? 'soft' : 'primary'}`}><House size={18} />Go to the market</Link>}
        {window.history.length > 1 && <button className="btn soft" onClick={() => nav(-1)}><ArrowLeft size={18} />Go back</button>}
      </div>
      {['500', 'Error', '403'].includes(k.code) && <Link to="/support" className="t14 link row g6"><Headset size={16} />Contact support</Link>}
    </main>
  );
}

/**
 * Catches a crash anywhere in a page and shows a friendly screen instead of a blank one.
 * After we publish an update, an old open tab can fail to load a page's code: we reload once to fetch the new version.
 */
export class ErrorBoundary extends Component {
  constructor(props) { super(props); this.state = { error: null }; }
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(error) {
    const stale = /dynamically imported module|Importing a module script failed|Loading chunk|Failed to fetch/i.test(String(error?.message));
    try {
      if (stale && !sessionStorage.getItem('fs_reloaded')) { sessionStorage.setItem('fs_reloaded', '1'); window.location.reload(); }
    } catch { /* private mode */ }
  }
  componentDidUpdate(prev) { if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null }); }
  render() {
    if (this.state.error) return <ErrorPage kind="crash" retry={() => window.location.reload()} />;
    return this.props.children;
  }
}

/** A thin bar while the phone is offline, so people know why nothing loads. */
export function OfflineBar() {
  const [off, setOff] = useState(typeof navigator !== 'undefined' && !navigator.onLine);
  useEffect(() => {
    const a = () => setOff(true); const b = () => setOff(false);
    window.addEventListener('offline', a); window.addEventListener('online', b);
    return () => { window.removeEventListener('offline', a); window.removeEventListener('online', b); };
  }, []);
  if (!off) return null;
  return <div className="offbar" role="status"><WifiOff size={15} />You’re offline. We’ll reconnect when your network is back.</div>;
}
