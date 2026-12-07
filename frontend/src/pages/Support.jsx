import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Headset, ImagePlus, MessageCircle, Paperclip, Send, Ticket, X } from 'lucide-react';
import { useApi, ErrorBox, PageLoader, MHead, WHead, Empty, Field, Spinner, BackButton } from '../components/ui';
import { api, timeAgo, clock } from '../lib/api';

const pill = (s) => ({ open: 'red', in_review: 'warn', waiting: 'latte', resolved: 'green' }[s] || 'latte');

export function SupportList() {
  const { data, error, reload } = useApi('/tickets');
  return (
    <>
      <MHead title="Help & support" right={<Link to="/support/new" className="btn sm primary">New</Link>} />
      <div className="page col g12" style={{ maxWidth: 760 }}>
        <WHead title="Help & support" right={<Link to="/support/new" className="btn primary">Open a ticket</Link>} />
        <div className="notice"><Headset size={22} className="coffee" /><span className="t13 coffee lh">Real people reply from 7am to 10pm every day, usually within a few minutes. Report damaged, missing or late items here.</span></div>
        <ErrorBox error={error} retry={reload} />
        {data && !data.tickets.length && <Empty icon={MessageCircle} title="No tickets yet" text="If anything goes wrong with an order, open a ticket and we’ll sort it out." action={<Link to="/support/new" className="btn primary">Open a ticket</Link>} />}
        {data?.tickets.map((t) => (
          <Link key={t.ref} to={`/support/${t.ref}`} className="box col g6 pad">
            <div className="row between"><b className="t13 coffee">#{t.ref}{t.order_ref ? ` · Order #${t.order_ref}` : ''}</b><span className="t12 muted">{timeAgo(t.updated_at)}</span></div>
            <b className="t15">{t.subject}</b>
            <div className="row between g12"><span className="t13 muted" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.last_message}</span><span className={`pill ${pill(t.status)}`}>{t.status_label}</span></div>
          </Link>
        ))}
      </div>
    </>
  );
}

const TOPICS = ['Damaged item', 'Missing item', 'Wrong measure delivered', 'Rider is late', 'Payment or refund', 'Something else'];

export function NewTicket() {
  const { state } = useLocation();
  const nav = useNavigate();
  const orders = useApi('/orders');
  const [subject, setSubject] = useState(TOPICS[0]);
  const [orderRef, setOrderRef] = useState(state?.order_ref || '');
  const [message, setMessage] = useState('');
  const [file, setFile] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setError(null);
    const form = new FormData();
    form.append('subject', subject); form.append('message', message);
    if (orderRef) form.append('order_ref', orderRef);
    if (file) form.append('image', file);
    try { const r = await api('/tickets', { method: 'POST', form }); nav(`/support/${r.ticket.ref}`, { replace: true }); }
    catch (err) { setError(err.message); setBusy(false); }
  };
  return (
    <>
      <MHead title="Report a problem" />
      <form className="page col g14" style={{ maxWidth: 560 }} onSubmit={submit}>
        <WHead title="Report a problem" />
        <div className="col g8"><span className="label">What happened?</span><div className="chips wrap">{TOPICS.map((t) => <button type="button" key={t} className={`chip ${subject === t ? 'on' : ''}`} onClick={() => setSubject(t)}>{t}</button>)}</div></div>
        <Field label="Which order? (optional)">
          <select value={orderRef} onChange={(e) => setOrderRef(e.target.value)}>
            <option value="">Not about an order</option>
            {orders.data?.orders.map((o) => <option key={o.ref} value={o.ref}>#{o.ref} · {o.stalls.join(', ')}</option>)}
          </select>
        </Field>
        <Field label="Tell us more"><textarea value={message} onChange={(e) => setMessage(e.target.value)} placeholder="e.g. The garri bag was torn when it arrived." required /></Field>
        <label className="drop">
          <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => setFile(e.target.files[0] || null)} />
          <ImagePlus size={26} className="coffee" />
          <b className="t14">{file ? file.name : 'Add a photo (helps us refund faster)'}</b>
          <span className="t12 muted">JPG or PNG, up to 5MB</span>
        </label>
        {error && <div className="form-error">{error}</div>}
        <button className="btn primary block" disabled={busy || message.trim().length < 2}>{busy && <Spinner />}Send to support</button>
      </form>
    </>
  );
}

/** M15 chat thread. Polls for new replies every 10 seconds. */
export function TicketChat() {
  const { ref } = useParams();
  const { data, error, reload, setData } = useApi(`/tickets/${ref}`);
  const [msg, setMsg] = useState('');
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [sendError, setSendError] = useState(null);
  const end = useRef(null);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [data?.ticket.messages.length]);
  useEffect(() => { const t = setInterval(() => api(`/tickets/${ref}`).then((d) => setData(d)).catch(() => {}), 10000); return () => clearInterval(t); }, [ref]); // eslint-disable-line react-hooks/exhaustive-deps

  if (error) return <div className="page" style={{ paddingTop: 24 }}><ErrorBox error={error} retry={reload} /></div>;
  if (!data) return <PageLoader />;
  const t = data.ticket;
  const send = async (e) => {
    e.preventDefault(); if (!msg.trim() && !file) return;
    setBusy(true);
    const form = new FormData(); form.append('message', msg); if (file) form.append('image', file);
    setSendError(null);
    try { const r = await api(`/tickets/${ref}/messages`, { method: 'POST', form }); setData(r); setMsg(''); setFile(null); }
    catch (err) { setSendError(err.message); } finally { setBusy(false); }
  };

  return (
    <div className="col" style={{ minHeight: 'calc(100vh - 140px)' }}>
      <div className="mhead m-only" style={{ borderBottom: '1px solid var(--line)' }}>
        <div className="row g12" style={{ width: '100%' }}>
          <BackButton to="/support" />
          <span style={{ width: 40, height: 40, borderRadius: '50%', background: 'var(--brown)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Headset size={18} /></span>
          <div className="col grow"><b className="t15">Foodstuff Support</b><span className="row g4 t12 leaf"><i style={{ width: 7, height: 7, borderRadius: '50%', background: 'var(--leaf)', display: 'block' }} />Online · replies in a few minutes</span></div>
        </div>
      </div>
      <div className="page col g12" style={{ maxWidth: 760, flex: 1, paddingBottom: 100 }}>
        <WHead title="Foodstuff Support" crumbs={<Link to="/support">Help & support</Link>} />
        <div className="row g10" style={{ padding: 12, background: 'var(--latte)', borderRadius: 14, marginTop: 12 }}>
          <Ticket size={18} className="coffee" />
          <div className="col grow"><b className="t13">Ticket #{t.ref} · {t.subject}</b><span className="t12 muted">{t.order_ref ? `Order #${t.order_ref} · ` : ''}Opened {timeAgo(t.created_at)} ago</span></div>
          <span className={`pill ${pill(t.status)}`}>{t.status_label}</span>
        </div>
        <div className="col g10" style={{ paddingTop: 6 }}>
          <div className="bubble in">Hi! I’m from the Foodstuff team. Tell us what happened and we’ll make it right.</div>
          {t.messages.map((m) => (
            <div key={m.id} className={`bubble ${m.is_staff ? 'in' : 'out'}`}>
              {m.body}
              {m.image && <a href={m.image} target="_blank" rel="noreferrer"><img decoding="async" loading="lazy" src={m.image} alt="Attached" /></a>}
              <div className="meta">{m.is_staff ? `${m.author} · ` : ''}{clock(m.created_at)}</div>
            </div>
          ))}
          {sendError && <div className="form-error">{sendError}</div>}
          <div ref={end} />
        </div>
      </div>
      <form className="sticky-bar" style={{ gap: 10 }} onSubmit={send}>
          <div className="page row g10" style={{ maxWidth: 760, padding: 0 }}>
            <label className="ibtn" aria-label="Attach a photo" style={{ cursor: 'pointer' }}>
              <input type="file" accept="image/*" className="sr-only" onChange={(e) => setFile(e.target.files[0] || null)} />
              {file ? <X size={18} onClick={(e) => { e.preventDefault(); setFile(null); }} /> : <Paperclip size={18} />}
            </label>
            <div className="input grow" style={{ borderRadius: 999, minHeight: 46 }}>
              <input value={msg} onChange={(e) => setMsg(e.target.value)} placeholder={file ? `Photo: ${file.name}` : 'Type a message…'} aria-label="Message" style={{ minHeight: 44 }} />
            </div>
            <button className="ibtn dark" style={{ borderRadius: '50%' }} aria-label="Send" disabled={busy}>{busy ? <Spinner /> : <Send size={18} />}</button>
          </div>
        </form>
    </div>
  );
}
