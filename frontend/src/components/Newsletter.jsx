import { useState } from 'react';
import { Spinner } from './ui';
import { api } from '../lib/api';

/** Newsletter sign-up (footer / home). A confirmation email is sent first (double opt-in). */
export function NewsletterForm({ dark }) {
  const [email, setEmail] = useState('');
  const [state, setState] = useState(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setBusy(true);
    try { const r = await api('/subscribe', { method: 'POST', body: { email } }); setState({ ok: true, text: r.status === 'subscribed' ? 'You’re already subscribed. Thank you!' : 'Check your inbox and tap the link to confirm.' }); setEmail(''); }
    catch (x) { setState({ ok: false, text: x.message }); } finally { setBusy(false); }
  };
  return (
    <form className="col g8" onSubmit={submit} noValidate>
      <div className="row g8">
        <input className="input grow" type="email" name="newsletter" aria-label="Your email" placeholder="you@email.com" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} style={{ minWidth: 0, color: 'var(--esp)', fontSize: 16, minHeight: 42 }} />
        <button className={`btn ${dark ? 'soft' : 'primary'} sm`} disabled={busy || !email}>{busy && <Spinner dark={dark} />}Subscribe</button>
      </div>
      {state && <span className="t12" style={{ color: state.ok ? (dark ? '#CDE8D0' : 'var(--leaf)') : (dark ? '#FFC9BF' : 'var(--danger)') }}>{state.text}</span>}
    </form>
  );
}

