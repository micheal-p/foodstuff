import { useState } from 'react';
import { Megaphone, Pencil, Plus, ScrollText, Send, Trash2 } from 'lucide-react';
import { useApi, ErrorBox, PageLoader, Field, Spinner, Empty, Sheet, Checkbox } from '../components/ui';
import { ContactButtons, waLink } from '../components/Contact';
import { useAuth } from '../context/AuthContext';
import { api, naira, dateLabel, clock, timeAgo, confirmDelete } from '../lib/api';
import { stateLabel, useLocationPick } from '../context/LocationContext';

function Head({ title, sub, right }) {
  return <div className="ahead"><div className="col g4 grow"><h1>{title}</h1>{sub && <span className="t14 muted">{sub}</span>}</div>{right}</div>;
}

/** Phone + "same number on WhatsApp" tick, so nobody types the number twice. */
export function PhoneWithWhatsApp({ phone, whatsapp, same, onChange, errors = {}, prefix = 'p' }) {
  return (
    <div className="col g10">
      <Field label="Phone number" name={`${prefix}-phone`} type="tel" value={phone} onChange={(e) => onChange({ phone: e.target.value })} error={errors.phone} placeholder="0803 000 0000" />
      <Checkbox checked={same} onChange={(v) => onChange({ same: v })}>This number is on WhatsApp</Checkbox>
      {!same && <Field label="WhatsApp number" name={`${prefix}-whatsapp`} type="tel" value={whatsapp} onChange={(e) => onChange({ whatsapp: e.target.value })} error={errors.whatsapp} placeholder="0803 000 0000" />}
    </div>
  );
}

/* ================= Riders ================= */
export function AdminRiders() {
  const { can } = useAuth();
  const { data, error, reload, setData } = useApi('/admin/riders');
  const [edit, setEdit] = useState(null);
  const [errors, setErrors] = useState({});
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState(null);
  const remove = async (r) => { setNote(null); try { const m = await confirmDelete(`/admin/riders/${r.id}`, r.name); if (m) { setNote(m); reload(); } } catch (x) { setNote(x.message); } };
  const open = (r) => { setErrors({}); setErr(null); setEdit(r ? { ...r, same: !r.whatsapp || r.whatsapp === r.phone, active: !!Number(r.active) } : { name: '', phone: '', email: '', whatsapp: '', same: true, bike_plate: '', city: 'Lagos', active: true }); };
  const save = async (e) => {
    e.preventDefault(); setBusy(true); setErr(null);
    try {
      const body = { ...edit, whatsapp: edit.same ? '' : edit.whatsapp };
      setData(await api(edit.id ? `/admin/riders/${edit.id}` : '/admin/riders', { method: edit.id ? 'PUT' : 'POST', body }));
      setEdit(null);
    } catch (x) { setErr(x.message); setErrors(x.errors || {}); } finally { setBusy(false); }
  };
  return (
    <>
      <Head title="Dispatch riders" sub="Each rider signs in to the rider app with their phone number and sees only their own deliveries."
        right={can('riders.manage') && <button className="btn primary sm" onClick={() => open(null)}><Plus size={16} />Add rider</button>} />
      {note && <div className="form-note">{note}</div>}
      <ErrorBox error={error} retry={reload} />
      <div className="tablewrap">{!data ? <PageLoader /> : (
        <table className="stack"><thead><tr><th>Rider</th><th>Contact</th><th>Bike</th><th>City</th><th>App</th><th className="num">On a trip</th><th className="num">Delivered</th><th /></tr></thead>
          <tbody>{data.riders.map((r) => (
            <tr key={r.id} style={{ opacity: Number(r.active) ? 1 : 0.5 }}>
              <td className="w6">{r.name}{!Number(r.active) && <span className="pill" style={{ marginLeft: 6 }}>Paused</span>}</td>
              <td><span className="col g6"><span className="t13">{r.phone}</span><ContactButtons phone={r.phone} whatsapp={waLink(r.whatsapp || r.phone)} label={r.name} /></span></td>
              <td data-l="Bike">{r.bike_plate}</td><td data-l="City">{r.city}</td>
              <td data-l="Rider app">{r.user_id ? <span className="pill green">Signed up</span> : <span className="pill">No sign-in</span>}</td>
              <td className="num" data-l="On a trip now">{r.active_orders}</td><td className="num" data-l="Delivered so far">{r.deliveries}</td>
              <td>{can('riders.manage') && <span className="row g4 nowrap"><button className="btn ghost sm" onClick={() => open(r)} aria-label={`Edit ${r.name}`}><Pencil size={15} />Edit</button><button className="btn ghost sm danger" onClick={() => remove(r)} aria-label={`Delete ${r.name}`}><Trash2 size={15} /></button></span>}</td>
            </tr>
          ))}</tbody></table>
      )}</div>
      <Sheet open={!!edit} onClose={() => setEdit(null)} label="Rider">
        {edit && (
          <form className="col g14" onSubmit={save} noValidate>
            <b className="t20">{edit.id ? `Edit ${edit.name}` : 'Add a rider'}</b>
            <Field label="Full name" name="r-name" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} error={errors.name} />
            <PhoneWithWhatsApp prefix="r" phone={edit.phone} whatsapp={edit.whatsapp} same={edit.same} errors={errors}
              onChange={(p) => setEdit({ ...edit, ...p })} />
            <Field label="Email address" name="r-email" type="email" autoComplete="off" value={edit.email || ''} onChange={(e) => setEdit({ ...edit, email: e.target.value })} error={errors.email} hint="Their sign-in link and new deliveries are sent here." />
            <div className="grid-2">
              <Field label="Bike number" name="r-plate" value={edit.bike_plate} onChange={(e) => setEdit({ ...edit, bike_plate: e.target.value })} error={errors.bike_plate} placeholder="LND-482-KJ" />
              <Field label="City" name="r-city" value={edit.city} onChange={(e) => setEdit({ ...edit, city: e.target.value })} error={errors.city} />
            </div>
            {edit.id && <Checkbox checked={edit.active} onChange={(v) => setEdit({ ...edit, active: v })}>Active (can be given deliveries)</Checkbox>}
            {!edit.id && <span className="t12 muted lh">They get an email with a link to set their password, then they open the rider app.</span>}
            {err && <div className="form-error">{err}</div>}
            <button className="btn primary block" disabled={busy}>{busy && <Spinner />}Save rider</button>
          </form>
        )}
      </Sheet>
    </>
  );
}

/* ================= Customers (details hidden; showing one is logged) ================= */
export function AdminCustomers() {
  const { can } = useAuth();
  const { data, error, reload } = useApi('/admin/customers');
  const [shown, setShown] = useState({});
  const [ask, setAsk] = useState(null);
  const [reason, setReason] = useState('');
  const [err, setErr] = useState(null);
  const [note, setNote] = useState(null);
  const removeCustomer = async (c) => {
    if (!window.confirm(`Delete ${c.name}?\n\nTheir name, phone, email and addresses are removed. Any past orders or support tickets stay (with no name) so your records add up.\n\nThis cannot be undone.`)) return;
    setNote(null);
    try { await api(`/admin/customers/${c.id}`, { method: 'DELETE' }); setNote(`${c.name} was deleted.`); reload(); }
    catch (x) {
      if (x.status !== 409 || !x.errors?.wallet) { setNote(x.message); return; }
      if (!window.confirm(`${c.name} has ${naira(x.errors.wallet)} in their wallet.\n\nRefund it to them first if you can. Delete anyway and lose the ${naira(x.errors.wallet)}?`)) return;
      try { await api(`/admin/customers/${c.id}?forfeit_wallet=1`, { method: 'DELETE' }); setNote(`${c.name} was deleted. Their ${naira(x.errors.wallet)} wallet credit was written off.`); reload(); } catch (y) { setNote(y.message); }
    }
  };
  const reveal = async (e) => {
    e.preventDefault(); setErr(null);
    try { const r = await api(`/admin/customers/${ask.id}/reveal`, { method: 'POST', body: { reason } }); setShown({ ...shown, [ask.id]: r.customer }); setAsk(null); setReason(''); }
    catch (x) { setErr(x.message); }
  };
  return (
    <>
      <Head title="Customers" sub="Phone numbers and emails are hidden. Showing one needs a reason and is written to the activity log." />
      {note && <div className="form-note">{note}</div>}
      <ErrorBox error={error} retry={reload} />
      <div className="tablewrap">{!data ? <PageLoader /> : (
        <table className="stack"><thead><tr><th>Name</th><th>Contact</th><th>State</th><th className="num">Orders</th><th className="num">Spent</th><th>Deals by email</th><th>Joined</th>{can('customers.delete') && <th />}</tr></thead>
          <tbody>{data.customers.map((c) => {
            const full = shown[c.id];
            return (
              <tr key={c.id}><td className="w6">{c.name}</td>
                <td>{full
                  ? <span className="col g6"><span className="t13">{full.phone}{full.email ? ` · ${full.email}` : ''}</span><ContactButtons phone={full.phone} whatsapp={full.whatsapp_link} label={c.name} /></span>
                  : <span className="row g8"><span className="t13 muted">{c.phone}</span>{can('pii.reveal') && <button className="t12 w6 leaf" onClick={() => { setAsk(c); setErr(null); }}>Show</button>}</span>}</td>
                <td className="muted" data-l="State">{c.state ? stateLabel(c.state) : '—'}</td><td className="num" data-l="Paid orders">{c.orders}</td><td className="num" data-l="Spent">{naira(c.spent)}</td>
                <td data-l="Gets deals by email">{Number(c.marketing_email) ? <span className="pill green">Yes</span> : <span className="muted t12">No</span>}</td>
                <td className="muted" data-l="Joined">{dateLabel(c.created_at)}</td>
                {can('customers.delete') && <td><button className="btn ghost sm danger" aria-label={`Delete ${c.name}`} onClick={() => removeCustomer(c)}><Trash2 size={15} /></button></td>}</tr>
            );
          })}</tbody></table>
      )}</div>
      <Sheet open={!!ask} onClose={() => setAsk(null)} label="Show contact details">
        {ask && (
          <form className="col g14" onSubmit={reveal}>
            <b className="t18">Show {ask.name}’s contact details?</b>
            <span className="t13 muted lh">Only do this when you need to reach them (a refund, a delivery problem). Your name, the time and your reason are saved in the activity log.</span>
            <Field label="Reason" name="reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Calling back about ticket #T-311" autoFocus />
            {err && <div className="form-error">{err}</div>}
            <button className="btn primary block" disabled={reason.trim().length < 3}>Show details</button>
          </form>
        )}
      </Sheet>
    </>
  );
}

/* ================= Staff & access (admin only) ================= */
const JOB_HELP = {
  admin: 'Everything, including staff, prices, messages and the activity log.',
  catalog: 'Add products, change prices and stock, upload photos.',
  support: 'Answer tickets, see orders (customer details hidden unless needed).',
  dispatch: 'Pack orders, assign riders, mark delivered; sees addresses while delivering.',
  rider: 'Only the rider app with their own deliveries.',
};

export function AdminStaff() {
  const { user } = useAuth();
  const { data, error, reload, setData } = useApi('/admin/staff');
  const [f, setF] = useState(null);
  const [errors, setErrors] = useState({});
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const save = async (e) => {
    e.preventDefault(); setBusy(true); setErr(null);
    try { setData(await api('/admin/staff', { method: 'POST', body: f })); setF(null); } catch (x) { setErr(x.message); setErrors(x.errors || {}); } finally { setBusy(false); }
  };
  const remove = async (s) => {
    if (!window.confirm(`Remove ${s.name} from the team? They are signed out at once and become a normal customer account.`)) return;
    try { setData(await api(`/admin/staff/${s.id}`, { method: 'DELETE' })); } catch (x) { setErr(x.message); }
  };
  return (
    <>
      <Head title="Staff & access" sub="Only an admin can add staff or change what they can do. Each job sees only what it needs."
        right={<button className="btn primary sm" onClick={() => { setF({ name: '', phone: '', email: '', role: 'support' }); setErrors({}); setErr(null); }}><Plus size={16} />Add staff</button>} />
      <ErrorBox error={error} retry={reload} />
      {err && !f && <div className="form-error" style={{ marginBottom: 12 }}>{err}</div>}
      <div className="tablewrap">{!data ? <PageLoader /> : (
        <table className="stack"><thead><tr><th>Name</th><th>Job</th><th>Phone</th><th>Email</th><th>Since</th><th /></tr></thead>
          <tbody>{data.staff.map((s) => (
            <tr key={s.id}><td className="w6">{s.name}{s.id === user.id && <span className="muted t12"> (you)</span>}</td>
              <td><span className="pill">{data.roles[s.role] || s.role}</span></td><td>{s.phone}</td><td className="muted">{s.email || '—'}</td><td className="muted">{dateLabel(s.created_at)}</td>
              <td>{s.id !== user.id && <span className="row g6">
                <button className="btn ghost sm" aria-label={`Change ${s.name}'s job`} onClick={() => { setF({ name: s.name, phone: s.phone, email: s.email || '', role: s.role }); setErrors({}); setErr(null); }}><Pencil size={15} /></button>
                <button className="btn ghost sm" aria-label={`Remove ${s.name}`} onClick={() => remove(s)}><Trash2 size={15} /></button></span>}</td></tr>
          ))}</tbody></table>
      )}</div>
      <Sheet open={!!f} onClose={() => setF(null)} label="Staff member">
        {f && data && (
          <form className="col g14" onSubmit={save} noValidate>
            <b className="t20">Add or change staff</b>
            <Field label="Full name" name="s-name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} error={errors.name} />
            <Field label="Phone number" name="s-phone" type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} error={errors.phone} />
            <Field label="Email address" name="s-email" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} error={errors.email} />
            <b className="t14">Job</b>
            {Object.entries(data.roles).map(([k, label]) => (
              <button type="button" key={k} className={`option ${f.role === k ? 'on' : ''}`} onClick={() => setF({ ...f, role: k })}>
                <span className={`radio ${f.role === k ? 'on' : ''}`} /><span className="col grow"><b className="t14">{label}</b><span className="t12 muted">{JOB_HELP[k]}</span></span>
              </button>
            ))}
            <span className="t12 muted lh">They get an email with a link to set their own password. You never see or send passwords.</span>
            {err && <div className="form-error">{err}</div>}
            <button className="btn primary block" disabled={busy}>{busy && <Spinner />}Save</button>
          </form>
        )}
      </Sheet>
    </>
  );
}

/* ================= Activity log ================= */
const ACTIONS = {
  reveal_order_contact: 'Showed an order’s contact details', reveal_customer_contact: 'Showed a customer’s contact details',
  staff_role: 'Gave a staff job', staff_removed: 'Removed from staff', assign_rider: 'Assigned a rider', order_status: 'Changed order status',
  broadcast: 'Sent a message to customers', rider_added: 'Added a rider', rider_updated: 'Changed a rider', product_saved: 'Changed a product',
};
export function AdminAudit() {
  const { data, error, reload } = useApi('/admin/audit');
  return (
    <>
      <Head title="Activity log" sub="Who looked at customer details or changed something important, and when. Kept for your records." />
      <ErrorBox error={error} retry={reload} />
      <div className="tablewrap">{!data ? <PageLoader /> : !data.entries.length ? <Empty icon={ScrollText} title="Nothing yet" /> : (
        <table className="stack"><thead><tr><th>When</th><th>Who</th><th>What</th><th>On</th><th>Details</th></tr></thead>
          <tbody>{data.entries.map((a) => (
            <tr key={a.id}><td className="muted nowrap">{dateLabel(a.created_at)} {clock(a.created_at)}</td><td className="w6">{a.staff_name}</td>
              <td>{ACTIONS[a.action] || a.action}</td><td>{a.subject}</td><td className="muted t13">{a.detail}</td></tr>
          ))}</tbody></table>
      )}</div>
    </>
  );
}

/* ================= Messages to customers ================= */
const CHANNELS = [['inapp', 'In the app', 'Their notifications inbox (every customer)'], ['push', 'Phone notification', 'Customers who turned on notifications'],
  ['email', 'Email', 'Customers and subscribers who agreed to deals by email'], ['sms', 'SMS', 'Customers who agreed to SMS deals (costs per message)']];
const channelsFor = (data) => CHANNELS.filter(([k]) => k !== 'sms' || data?.sms_on);

export function AdminMessages() {
  const { servedStates = [] } = useLocationPick() || {};
  const [states, setStates] = useState([]);
  const { data, error, reload } = useApi(`/admin/broadcasts${states.length ? '?' + states.map((s) => `states[]=${encodeURIComponent(s)}`).join('&') : ''}`);
  const [f, setF] = useState({ title: '', body: '', link: '/market', channels: ['inapp', 'push', 'email'] });
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState(null);
  const [errors, setErrors] = useState({});
  const toggle = (k) => setF({ ...f, channels: f.channels.includes(k) ? f.channels.filter((c) => c !== k) : [...f.channels, k] });
  const send = async (test) => {
    setBusy(true); setNote(null); setErrors({});
    try {
      const r = await api('/admin/broadcasts', { method: 'POST', body: { ...f, states, test } });
      if (test) setNote({ ok: true, text: 'Test sent to you. Check your notifications and email.' });
      else { setNote({ ok: true, text: `Sending: ${Object.entries(r.counts).map(([k, n]) => `${n} ${CHANNELS.find((c) => c[0] === k)[1].toLowerCase()}`).join(', ')}.` }); setF({ ...f, title: '', body: '' }); }
      reload();
    } catch (x) { setNote({ ok: false, text: x.message }); setErrors(x.errors || {}); } finally { setBusy(false); }
  };
  const runNow = async () => { setBusy(true); try { await api('/admin/outbox/run', { method: 'POST' }); reload(); } finally { setBusy(false); } };
  const reach = data?.reach || {};
  const total = f.channels.reduce((n, c) => n + (reach[c] || 0), 0);
  return (
    <>
      <Head title="Messages to customers" sub="Deals, news and greetings. Only people who agreed get these, and every email has an unsubscribe link." />
      <ErrorBox error={error} retry={reload} />
      <div className="split">
        <form className="kpi g14" onSubmit={(e) => { e.preventDefault(); if (window.confirm(`Send “${f.title}” to about ${total} people now?`)) send(false); }} noValidate>
          <b className="t16">New message</b>
          <Field label="Title" name="b-title" value={f.title} maxLength={120} onChange={(e) => setF({ ...f, title: e.target.value })} error={errors.title} placeholder="e.g. Weekend deal: 10% off all rice" />
          <Field label="Message" error={errors.body}>
            <textarea id="b-body" name="b-body" rows={6} maxLength={2000} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} placeholder="Write it like a text to a friend. Leave an empty line between paragraphs." />
          </Field>
          <Field label="Button goes to" name="b-link" value={f.link} onChange={(e) => setF({ ...f, link: e.target.value })} error={errors.link} placeholder="/market?category=grains" />
          <b className="t14">Send by</b>
          {channelsFor(data).map(([k, label, help]) => (
            <Checkbox key={k} checked={f.channels.includes(k)} onChange={() => toggle(k)}>
              <b>{label}</b> · {reach[k] ?? '…'} people<br /><span className="muted">{help}{k === 'email' && data && !data.mail_ready ? ' (email isn’t set up yet: saved to the server, not sent)' : ''}{k === 'sms' && data && !data.sms_ready ? ' (SMS isn’t set up yet)' : ''}</span>
            </Checkbox>
          ))}
          <b className="t14">Who</b>
          {servedStates.length <= 1 ? <span className="t14 muted">Everyone who signed up for messages{servedStates[0] ? ` (we deliver in ${servedStates[0].label})` : ''}.</span> : (
          <div className="chips" style={{ margin: 0 }}>
            <button type="button" className={`chip ${!states.length ? 'on' : ''}`} onClick={() => setStates([])}>Everyone</button>
            {servedStates.map((s) => <button type="button" key={s.name} className={`chip ${states.includes(s.name) ? 'on' : ''}`} onClick={() => setStates(states.includes(s.name) ? states.filter((x) => x !== s.name) : [...states, s.name])}>{s.label}</button>)}
          </div>)}
          {note && <div className={note.ok ? 'form-note' : 'form-error'}>{note.text}</div>}
          <div className="row g10 wrap">
            <button type="button" className="btn soft" disabled={busy || !f.title || !f.body} onClick={() => send(true)}><Send size={16} />Send me a test</button>
            <button className="btn primary grow" disabled={busy || !f.title || !f.body || !f.channels.length}>{busy && <Spinner />}<Megaphone size={16} />Send to {total} people</button>
          </div>
        </form>
        <div className="kpi g12">
          <div className="row between"><b className="t16">Sent messages</b>{data && <span className="t12 muted">Queue: {data.queue.queued} waiting · {data.queue.failed} failed</span>}</div>
          {data?.queue.queued > 0 && <button className="btn soft sm" disabled={busy} onClick={runNow}>Send waiting messages now</button>}
          {!data ? <PageLoader /> : !data.broadcasts.length ? <Empty icon={Megaphone} title="No messages yet" text="Holiday greetings you switch on in Seasonal design show up here too." /> : data.broadcasts.map((b) => (
            <div key={b.id} className="col g4" style={{ padding: '10px 0', borderBottom: '1px solid var(--line)' }}>
              <div className="row between g8"><b className="t14">{b.title}</b><span className="t12 muted nowrap">{timeAgo(b.created_at)}</span></div>
              <span className="t12 muted">{b.kind === 'greeting' ? 'Holiday greeting · automatic' : `By ${b.author || 'admin'}`} · {Object.entries(b.counts).map(([k, n]) => `${n} ${k === 'inapp' ? 'in app' : k}`).join(' · ')}</span>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

/** Admin → Settings: business numbers the owner changes without touching the server. */
export function AdminSettings() {
  const { data, error, reload, setData } = useApi('/admin/settings');
  const [vals, setVals] = useState(null);
  const [errors, setErrors] = useState({});
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [renames, setRenames] = useState({}); // old market name -> new name
  const v = vals || Object.fromEntries((data?.settings || []).map((x) => [x.key, x.value]));
  const save = async (e) => {
    e.preventDefault(); setBusy(true); setMsg(null); setErrors({});
    try {
      const r = await api('/admin/settings', { method: 'PUT', body: { settings: v, market_renames: renames } });
      setData(r); setVals(null); setRenames({}); setMsg(r.changed ? `Saved. ${r.changed} setting${r.changed > 1 ? 's' : ''} changed; customers see it straight away.` : 'Nothing changed.');
    } catch (x) { setErrors(x.errors || {}); setMsg(x.message); } finally { setBusy(false); }
  };
  return (
    <>
      <Head title="Settings" sub="Changes apply to the shop at once and are written to the activity log." />
      <ErrorBox error={error} retry={reload} />
      {!data ? <PageLoader /> : (
        <form className="kpi g16" onSubmit={save} style={{ maxWidth: 640 }}>
          {data.settings.map((s) => {
            const change = (val) => { setVals({ ...v, [s.key]: val }); setErrors({ ...errors, [s.key]: null }); };
            return (
              <div key={s.key} className="col g4">
                {s.kind === 'hour' ? (
                  <Field label={s.label} error={errors[s.key]}>
                    <select value={v[s.key] ?? ''} onChange={(e) => change(e.target.value)} aria-label={s.label}>
                      {Array.from({ length: s.max - s.min + 1 }, (_, i) => s.min + i).map((h) => <option key={h} value={String(h)}>Orders before {hourLabel(h)}</option>)}
                    </select>
                  </Field>
                ) : s.kind === 'list' ? (
                  <MarketList key={s.value} label={s.label} value={v[s.key] ?? ''} error={errors[s.key]} onChange={change} setRenames={setRenames} />
                ) : (
                  <Field label={s.label} name={s.key} inputMode={s.kind === 'int' ? 'numeric' : s.kind === 'phone' ? 'tel' : 'text'} value={v[s.key] ?? ''} error={errors[s.key]}
                    onChange={(e) => change(e.target.value)} />
                )}
                <span className="t12 muted lh">{s.help}</span>
              </div>
            );
          })}
          {msg && <div className={Object.keys(errors).length ? 'form-error' : 't14 leaf w6'}>{msg}</div>}
          <button className="btn primary" disabled={busy}>{busy && <Spinner />}Save settings</button>
        </form>
      )}
      <SampleData />
    </>
  );
}

/** The demo stores, products and riders from the first install: remove them in one go before launch. */
function SampleData() {
  const { data, setData } = useApi('/admin/sample-data');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  if (!data) return null;
  const left = data.stores.length + data.riders.length;
  if (!left && !msg) return null; // nothing left to remove: no panel
  const remove = async () => {
    if (!window.confirm(`Remove the sample data?\n\n${data.stores.length} demo stores (${data.products} products) and ${data.riders.length} demo riders.\n\nYour real vendors, customers and orders are not touched.`)) return;
    setBusy(true); setMsg(null);
    try { const r = await api('/admin/sample-data/remove', { method: 'POST' }); setData(r); setMsg(`Done: ${r.deleted} removed${r.archived ? `, ${r.archived} hidden because they have orders` : ''}.`); }
    catch (x) { setMsg(x.message); } finally { setBusy(false); }
  };
  return (
    <div className="kpi g12" style={{ maxWidth: 640, marginTop: 20 }}>
      <b className="t16">Sample data</b>
      {left ? (
        <>
          <span className="t14 muted lh">The shop came with demo content so you could try it. Remove it before launch:</span>
          {data.stores.length > 0 && <span className="t14"><b>Demo stores:</b> {data.stores.join(', ')} ({data.products} products)</span>}
          {data.riders.length > 0 && <span className="t14"><b>Demo riders:</b> {data.riders.join(', ')}</span>}
          <button className="btn ghost danger" disabled={busy} onClick={remove}>{busy && <Spinner />}<Trash2 size={16} />Remove sample data</button>
          <span className="t12 muted lh">Your real vendors, products, customers and orders are not touched. Anything with past orders is hidden instead of deleted.</span>
        </>
      ) : <span className="t14 leaf w6">No sample data left.</span>}
      {msg && <span className="t14 w6">{msg}</span>}
    </div>
  );
}

const hourLabel = (h) => (h === 12 ? '12 noon' : h < 12 ? `${h}:00 am` : `${h - 12}:00 pm`);

/**
 * The markets customers can pick: add, rename, move up or down, remove.
 * Rows are kept as a list here (an empty box while retyping stays put); each row remembers its saved name,
 * so a rename moves that market's vendors with it.
 */
function MarketList({ label, value, error, onChange, setRenames }) {
  const [rows, setRows] = useState(() => value.split(',').map((x) => x.trim()).filter(Boolean).map((name) => ({ name, saved: name })));
  const [add, setAdd] = useState('');
  const update = (next) => {
    setRows(next);
    onChange(next.map((r) => r.name.trim()).filter(Boolean).join(', '));
    const ren = {};
    for (const r of next) if (r.saved && r.name.trim() && r.name.trim() !== r.saved) ren[r.saved] = r.name.trim();
    setRenames(ren);
  };
  const rename = (i, name) => update(rows.map((r, j) => (j === i ? { ...r, name: name.replace(/,/g, '') } : r)));
  const move = (i, d) => { const next = [...rows]; [next[i], next[i + d]] = [next[i + d], next[i]]; update(next); };
  const addOne = () => {
    const n = add.trim().replace(/,/g, '').replace(/\s+/g, ' ');
    if (!n || rows.some((r) => r.name.trim().toLowerCase() === n.toLowerCase())) return;
    update([...rows, { name: /market$/i.test(n) ? n : `${n} Market`, saved: null }]); setAdd('');
  };
  return (
    <div className="field">
      <label>{label}</label>
      <div className="col g8">
        {rows.map((r, i) => (
          <div key={i} className="row g8 market-row">
            <div className="input grow"><input value={r.name} onChange={(e) => rename(i, e.target.value)} placeholder="Market name" aria-label={`Market ${i + 1}`} /></div>
            <button type="button" className="ibtn" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move ${r.name} up`}>↑</button>
            <button type="button" className="ibtn" disabled={i === rows.length - 1} onClick={() => move(i, 1)} aria-label={`Move ${r.name} down`}>↓</button>
            <button type="button" className="ibtn danger" disabled={rows.length < 2} onClick={() => window.confirm(`Remove ${r.name || 'this market'}? Its vendors stay, and show under "Any market".`) && update(rows.filter((_, j) => j !== i))} aria-label={`Remove ${r.name}`}><Trash2 size={16} /></button>
          </div>
        ))}
        <div className="row g8">
          <div className="input grow"><input value={add} onChange={(e) => setAdd(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addOne(); } }} placeholder="Add a market, e.g. Daleko Market" aria-label="New market" /></div>
          <button type="button" className="btn soft" onClick={addOne} disabled={!add.trim()}><Plus size={16} />Add</button>
        </div>
      </div>
      {error && <span className="ferr">{error}</span>}
    </div>
  );
}
