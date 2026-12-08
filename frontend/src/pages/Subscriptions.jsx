import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Bell, BellRing, CheckCircle2, Mail, MailX, MessageSquare, Smartphone } from 'lucide-react';
import { Logo, MHead, PageLoader, Spinner, WHead } from '../components/ui';
import { api } from '../lib/api';
import { currentSubscription, disablePush, enablePush, pushState } from '../lib/push';

function Toggle({ on, onChange, label, disabled }) {
  return <button type="button" className={`toggle ${on ? 'on' : ''}`} role="switch" aria-checked={!!on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)} />;
}

function Row({ icon: Icon, title, text, children }) {
  return (
    <div className="row g14 box pad" style={{ alignItems: 'center' }}>
      <Icon size={22} className="brown" style={{ flex: 'none' }} />
      <div className="col g4 grow"><b className="t15">{title}</b><span className="t13 muted lh">{text}</span></div>
      {children}
    </div>
  );
}

/** Account → Notifications: what we may send, per channel. Order updates are always sent. */
export function NotificationSettings() {
  const [p, setP] = useState(null);
  const [dev, setDev] = useState('off');
  const [busy, setBusy] = useState(null);
  const [err, setErr] = useState(null);
  const [endpoint, setEndpoint] = useState('');

  const load = async () => {
    const sub = await currentSubscription().catch(() => null);
    setEndpoint(sub?.endpoint || '');
    setDev(await pushState());
    setP(await api(`/me/preferences${sub ? `?push_endpoint=${encodeURIComponent(sub.endpoint)}` : ''}`));
  };
  useEffect(() => { load().catch((e) => setErr(e.message)); }, []);

  const save = async (k, v) => {
    setBusy(k); setErr(null);
    try { setP(await api('/me/preferences', { method: 'POST', body: { [k]: v, ...(endpoint ? { push_endpoint: endpoint } : {}) } })); }
    catch (e) { setErr(e.message); } finally { setBusy(null); }
  };
  const devToggle = async (on) => {
    setBusy('push'); setErr(null);
    try { if (on) await enablePush(); else await disablePush(); await load(); }
    catch (e) { setErr(e.message); } finally { setBusy(null); }
  };

  return (
    <>
      <MHead title="Notifications" backTo="/account" />
      <div className="page col g14" style={{ paddingTop: 18, maxWidth: 680 }}>
        <WHead title="Notification settings" sub="Order updates (paid, rider on the way, delivered) are always sent. You choose the rest." crumbs={<Link to="/account">My account</Link>} />
        {!p ? (err ? <div className="form-error">{err}</div> : <PageLoader />) : (
          <>
            <b className="t14 muted">ON THIS PHONE / COMPUTER</b>
            <Row icon={Smartphone} title="Phone notifications" text={
              dev === 'blocked' ? 'Blocked in your browser. Allow notifications for this site in your browser settings.'
                : dev === 'homescreen' ? 'On iPhone: tap Share → Add to Home Screen, open Foodstuff from there, then turn this on.'
                  : dev === 'unsupported' ? 'This browser can’t show notifications.'
                    : 'Get a buzz when your rider is on the way or at the door.'}>
              {['on', 'off'].includes(dev) && <Toggle on={dev === 'on'} onChange={devToggle} label="Phone notifications" disabled={busy === 'push'} />}
            </Row>
            {dev === 'on' && (
              <Row icon={BellRing} title="Deals on this phone" text="Weekend deals and holiday greetings as notifications.">
                <Toggle on={p.push_marketing} onChange={(v) => save('push_marketing', v)} label="Deals on this phone" disabled={!!busy} />
              </Row>
            )}
            <b className="t14 muted" style={{ marginTop: 8 }}>DEALS & NEWS</b>
            <Row icon={Mail} title="Email" text={p.has_email ? 'Deals, new stores and holiday greetings. About one a week at most.' : 'Add an email in Edit profile to get deals by email.'}>
              <Toggle on={p.marketing_email} onChange={(v) => save('marketing_email', v)} label="Deals by email" disabled={!!busy || !p.has_email} />
            </Row>
            {p.sms_on && (
              <Row icon={MessageSquare} title="SMS" text="Only the big deals, a few times a month.">
                <Toggle on={p.marketing_sms} onChange={(v) => save('marketing_sms', v)} label="Deals by SMS" disabled={!!busy} />
              </Row>
            )}
            {err && <div className="form-error">{err}</div>}
            <span className="t12 muted lh">We never sell or share your details. See our <Link to="/legal/privacy" className="link">Privacy Policy</Link>.</span>
          </>
        )}
      </div>
    </>
  );
}

/** Small "turn on notifications" card, shown on the order tracking page. Asks only when tapped. */
export function PushPrompt() {
  const [state, setState] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  useEffect(() => { pushState().then(setState); }, []);
  if (state !== 'off' && !(state === 'on' && busy === 'done')) return null;
  if (busy === 'done') return <div className="form-note row g8"><CheckCircle2 size={18} />Notifications are on. We’ll buzz you when your rider is close.</div>;
  return (
    <div className="notice row g10" style={{ alignItems: 'center' }}>
      <Bell size={20} className="coffee" style={{ flex: 'none' }} />
      <span className="t13 coffee lh grow">Get a notification when your rider is on the way and at your door.{err && <><br /><b style={{ color: 'var(--danger)' }}>{err}</b></>}</span>
      <button className="btn soft sm" disabled={busy === true} onClick={async () => {
        setBusy(true); setErr(null);
        try { await enablePush({ marketing: false }); setState('on'); setBusy('done'); } catch (e) { setErr(e.message); setBusy(false); }
      }}>{busy === true && <Spinner dark />}Turn on</button>
    </div>
  );
}

function Plain({ children }) {
  return (
    <div className="col g16 center" style={{ minHeight: '100vh', padding: 24, alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
      <Link to="/"><Logo width={150} /></Link>
      <div className="box col g14 pad-lg" style={{ maxWidth: 440, width: '100%', alignItems: 'center' }}>{children}</div>
    </div>
  );
}

/** /unsubscribe?t=… from the link in every marketing email. Works without signing in. */
export function Unsubscribe() {
  const [q] = useSearchParams();
  const t = q.get('t') || '';
  const [d, setD] = useState(null);
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { api(`/unsubscribe?t=${encodeURIComponent(t)}`).then(setD).catch((e) => setErr(e.message)); }, [t]);
  const post = async (resubscribe) => {
    setBusy(true); setErr(null);
    try { setD({ ...(await api('/unsubscribe', { method: 'POST', body: { t, resubscribe } })), done: true }); } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  if (err && !d) return <Plain><MailX size={36} className="muted" /><b className="t20">Link not valid</b><span className="t14 muted lh">{err}</span><Link to="/account/notifications-settings" className="btn soft">Manage emails in your account</Link></Plain>;
  if (!d) return <Plain><PageLoader /></Plain>;
  if (d.subscribed) return (
    <Plain>
      <Mail size={36} className="brown" />
      <b className="t20">{d.done ? 'You’re subscribed again' : 'Stop deal emails?'}</b>
      <span className="t14 muted lh">{d.done ? `Welcome back! ${d.email} will get our deals again.` : `${d.email} will stop getting deals and greetings. You’ll still get emails about your own orders.`}</span>
      {!d.done && <button className="btn primary block" disabled={busy} onClick={() => post(false)}>{busy && <Spinner />}Unsubscribe</button>}
      <Link to="/" className="link t14">Back to Foodstuff</Link>
    </Plain>
  );
  return (
    <Plain>
      <CheckCircle2 size={36} className="leaf" />
      <b className="t20">You’re unsubscribed</b>
      <span className="t14 muted lh">{d.email} won’t get deal emails any more. Sorry to see you go.</span>
      <button className="btn soft block" disabled={busy} onClick={() => post(true)}>{busy && <Spinner dark />}Oops, keep me subscribed</button>
      {err && <div className="form-error">{err}</div>}
      <Link to="/" className="link t14">Back to Foodstuff</Link>
    </Plain>
  );
}

/** /subscribe/confirm?t=… from the confirmation email. */
export function ConfirmSubscribe() {
  const [q] = useSearchParams();
  const [d, setD] = useState(null);
  const [err, setErr] = useState(null);
  useEffect(() => { api('/subscribe/confirm', { method: 'POST', body: { t: q.get('t') || '' } }).then(setD).catch((e) => setErr(e.message)); }, [q]);
  if (err) return <Plain><MailX size={36} className="muted" /><b className="t20">Link not valid</b><span className="t14 muted lh">{err}</span><Link to="/" className="btn soft">Back to Foodstuff</Link></Plain>;
  if (!d) return <Plain><PageLoader /></Plain>;
  return <Plain><CheckCircle2 size={36} className="leaf" /><b className="t20">You’re subscribed!</b><span className="t14 muted lh">{d.email} will get our deals, new stores and holiday greetings. Unsubscribe any time from any email.</span><Link to="/market" className="btn primary block">Start shopping</Link></Plain>;
}

