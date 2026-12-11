import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Smartphone, Bell, BellRing, Heart, Bike, Check, ChevronRight, CreditCard, Info, LogOut, MapPin, Package, PackageSearch, Pencil, Settings, ShoppingCart, Store, Tag, Ticket, Trash2, Wallet, LayoutGrid } from 'lucide-react';
import { useApi, ErrorBox, PageLoader, MHead, WHead, Empty, Field, Spinner, Sheet, Avatar, Checkbox } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { api, naira, timeAgo, initials } from '../lib/api';
import { AreaList, StateSelect, stateLabel } from '../context/LocationContext';
import { AddressForm, addressErrors, emptyAddress } from '../components/AddressForm';
import { RecentOrderCard } from './Orders';
import { isStandalone } from '../lib/install';
import GoogleButton, { GOOGLE_CLIENT_ID } from '../components/GoogleButton';

/** M16 account. */
const JOB = { admin: 'Owner / admin', catalog: 'Products & prices', support: 'Customer support', dispatch: 'Dispatch', rider: 'Rider' };
// Office and guest accounts get an internal placeholder phone; never show it as if it were real.
const realPhone = (p) => (p && !/^\+234800000\d{4}$/.test(p) && !/^g[0-9a-f]+$/i.test(p) ? p : null);

function MenuGroup({ title, rows }) {
  return (
    <section className="acc-group">
      <h3 className="acc-gtitle">{title}</h3>
      <div className="box acc-list">
        {rows.map(([Icon, label, to, extra, onClick]) => {
          const inner = <><span className="acc-ico"><Icon size={18} /></span><span className="t15 w5 grow">{label}</span>{extra && <span className="pill latte t12">{extra}</span>}<ChevronRight size={16} className="muted" /></>;
          return onClick
            ? <button key={label} type="button" className="list-row acc-row" onClick={onClick}>{inner}</button>
            : <Link key={to} to={to} className="list-row acc-row">{inner}</Link>;
        })}
      </div>
    </section>
  );
}

export function Account() {
  const { user, logout, isStaff, isRider, can } = useAuth();
  const nav = useNavigate();
  const { data } = useApi('/me', [user?.id]);
  const recent = useApi('/me/recent', [user?.id]).data;
  const phone = realPhone(user.phone);
  const contact = [user.email, phone].filter(Boolean).join(' · ');
  const place = [user.city, user.state && stateLabel(user.state)].filter(Boolean).join(', ');
  const job = JOB[user.role];

  const office = [
    ['/admin/orders', ShoppingCart, 'Orders', 'orders.view'], ['/admin/products', Package, 'Products & prices', 'products.view'],
    ['/admin/stalls', Store, 'Stores', 'stores.view'], ['/admin/settings', Settings, 'Settings', 'settings'],
  ].filter(([, , , perm]) => !can || can(perm));
  const shopping = [
    [Package, 'Purchase history & receipts', '/orders'],
    [PackageSearch, 'Track an order', '/track'],
    [Heart, 'Saved stores', '/saved', data?.starred_count ? String(data.starred_count) : null],
    [MapPin, 'Saved addresses', '/account/addresses'],
  ];
  const alerts = [
    [Wallet, 'Wallet & points', '/account/wallet'],
    [Bell, 'Notifications', '/notifications', data?.unread_notifications ? `${data.unread_notifications} new` : null],
    [BellRing, 'Notification settings', '/account/notifications-settings'],
  ];
  const help = [
    [Ticket, 'Support tickets', '/support', data?.open_tickets ? `${data.open_tickets} open` : null],
    ...(!isStandalone() ? [[Smartphone, 'Get the Foodstuff app', '#install', null, () => window.dispatchEvent(new Event('fs:install-open'))]] : []),
  ];
  const legal = [[Info, 'Terms & Conditions', '/legal/terms'], [Info, 'Privacy Policy', '/legal/privacy'], [Info, 'Refund & Returns Policy', '/legal/refunds'], [Info, 'Delivery information', '/legal/delivery']];

  return (
    <div className="page acc" style={{ paddingTop: 18 }}>
      <WHead title="My account" />
      <div className="acc-grid">
        <div className="col g16">
          <div className="acc-hero">
            <span className="initials acc-av">{initials(user.name)}</span>
            <div className="col g4 grow" style={{ minWidth: 0 }}>
              <b className="t20 acc-name">{user.name}</b>
              {contact && <span className="t13 acc-sub">{contact}</span>}
              <span className="row g6 wrap">{job && <span className="acc-pill">{job}</span>}{place && <span className="t12 acc-sub row g4"><MapPin size={13} />{place}</span>}</span>
            </div>
            <Link to="/account/profile" className="acc-edit" aria-label="Edit profile"><Pencil size={17} /></Link>
          </div>

          {(isStaff || isRider) && (
            <section className="col g10">
              <div className="sec-h" style={{ margin: 0 }}><h3>{isRider ? 'Rider' : 'Back office'}</h3>{isStaff && <Link to="/admin">Open dashboard</Link>}</div>
              <div className="acc-tiles">
                {isRider && <Link to="/rider" className="acc-tile"><Bike size={20} /><b className="t14">My deliveries</b></Link>}
                {isStaff && office.map(([to, Icon, label]) => <Link key={to} to={to} className="acc-tile"><Icon size={20} /><b className="t14">{label}</b></Link>)}
              </div>
            </section>
          )}

          <div className="acc-money">
            <Link to="/account/wallet" className="acc-wallet">
              <span className="t12" style={{ opacity: .8 }}>Wallet balance</span><b className="t22">{naira(user.wallet_balance)}</b><span className="t12 w6" style={{ color: '#9BE0A4' }}>Refunds land here</span>
            </Link>
            <Link to="/account/wallet" className="acc-points">
              <span className="t12">Foodstuff points</span><b className="t22">{user.points.toLocaleString()}</b><span className="t12 w6">1 point per ₦100</span>
            </Link>
          </div>

          <section className="col g10">
            <div className="sec-h" style={{ margin: 0 }}><h3>Recent orders</h3>{recent?.orders.length > 0 && <Link to="/orders">See all</Link>}</div>
            {recent && !recent.orders.length && (
              <div className="box acc-empty"><span className="acc-ico"><Package size={18} /></span><div className="col grow"><b className="t14">No orders yet</b><span className="t13 muted">Your orders and receipts will show here.</span></div><Link to="/market" className="btn sm primary">Start shopping</Link></div>
            )}
            {recent?.orders.map((o) => <RecentOrderCard key={o.ref} o={o} />)}
          </section>
        </div>

        <div className="col g16">
          <MenuGroup title="Shopping" rows={shopping} />
          <MenuGroup title="Wallet & alerts" rows={alerts} />
          <MenuGroup title="Help" rows={help} />
          <MenuGroup title="Legal" rows={legal} />
          <div className="acc-foot">
            <button className="btn ghost acc-out" onClick={async () => { await logout(); nav('/'); }}><LogOut size={18} />Sign out</button>
            <Link to="/account/delete" className="t12 muted">Delete account</Link>
          </div>
        </div>
      </div>
    </div>
  );
}

export function Profile() {
  const { user, setUser } = useAuth();
  const nav = useNavigate();
  const [form, setForm] = useState({ name: user.name, email: user.email || '', city: user.city || '', state: user.state || 'Lagos',
    whatsapp_same: !user.whatsapp || user.whatsapp === user.phone, whatsapp: user.whatsapp && user.whatsapp !== user.phone ? user.whatsapp : '' });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const save = async (e) => {
    e.preventDefault(); setBusy(true); setError(null);
    try { const r = await api('/me', { method: 'PUT', body: form }); setUser(r.user); nav('/account'); }
    catch (err) { setError(err.message); setErrors(err.errors || {}); setBusy(false); }
  };
  return (
    <>
      <MHead title="Edit profile" />
      <form className="page col g14" style={{ maxWidth: 520 }} onSubmit={save}>
        <WHead title="Edit profile" />
        <Field label="Full name" name="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <Field label="Email" name="email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        <Field label="State"><StateSelect value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} aria-label="State" /></Field>
        <Field label="City / town" name="city" list="profile-areas" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
        <AreaList id="profile-areas" state={form.state} />
        <Field label="Phone number" name="phone" value={user.phone} disabled />
        <span className="t12 muted">To change your phone number, contact support.</span>
        <Checkbox checked={form.whatsapp_same} onChange={(v) => setForm({ ...form, whatsapp_same: v })}>This number is on WhatsApp</Checkbox>
        {!form.whatsapp_same && <Field label="WhatsApp number" name="whatsapp" type="tel" placeholder="0803 000 0000" value={form.whatsapp} onChange={(e) => setForm({ ...form, whatsapp: e.target.value })} error={errors.whatsapp} />}
        <span className="t12 muted lh">Riders and support can reach you on WhatsApp for free.</span>
        {error && <div className="form-error">{error}</div>}
        <button className="btn primary block" disabled={busy}>{busy && <Spinner />}Save</button>
        <ConnectGoogle />
      </form>
    </>
  );
}

/** Sign in with Google next time: connect the Google account to this (already signed-in) account. */
function ConnectGoogle() {
  const { user, setUser } = useAuth();
  const [error, setError] = useState(null);
  const [done, setDone] = useState(false);
  if (!GOOGLE_CLIENT_ID && !user.google) return null;
  const connect = async (credential) => {
    setError(null);
    try { const r = await api('/auth/google', { method: 'POST', body: { credential } }); setUser(r.user); setDone(true); }
    catch (e) { setError(e.message); }
  };
  return (
    <div className="box col g10 pad" style={{ marginTop: 8 }}>
      <b className="t14">Sign in with Google</b>
      {user.google
        ? <span className="t13 leaf row g6"><Check size={16} />{done ? 'Connected. Next time, just tap “Sign in with Google”.' : 'Your Google account is connected.'}</span>
        : <><span className="t13 muted lh">Connect your Google account to sign in with one tap, without your password.</span><GoogleButton onCredential={connect} text="continue_with" /></>}
      {error && <div className="form-error">{error}</div>}
    </div>
  );
}

const emptyAddr = { label: 'Home', recipient: '', phone: '', line: '', area: '', city: '', state: 'Lagos', landmark: '' };

export function Addresses() {
  const { user } = useAuth();
  const { data, error, reload } = useApi('/me/addresses');
  const [edit, setEdit] = useState(null);
  const [pickErr, setPickErr] = useState(null);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const save = async (e) => {
    e.preventDefault();
    const bad = addressErrors({ ...edit, pinned: edit.pinned ?? edit.lat != null }, { needRecipient: true });
    if (Object.keys(bad).length) { setErrors(bad); return; }
    setBusy(true); setErrors({});
    try {
      await api(edit.id ? `/me/addresses/${edit.id}` : '/me/addresses', { method: edit.id ? 'PUT' : 'POST', body: edit });
      setEdit(null); reload();
    } catch (err) { setErrors({ ...err.errors, _: err.message }); } finally { setBusy(false); }
  };
  const del = async (id) => { await api(`/me/addresses/${id}`, { method: 'DELETE' }); reload(); };
  const f = (k) => ({ name: k, value: edit?.[k] || '', onChange: (e) => setEdit({ ...edit, [k]: e.target.value }), error: errors[k] });

  return (
    <>
      <MHead title="Saved addresses" right={<button className="btn sm primary" onClick={() => setEdit({ ...emptyAddr, recipient: user.name, phone: user.phone })}>Add</button>} />
      <div className="page col g12" style={{ maxWidth: 760 }}>
        <WHead title="Saved addresses" right={<button className="btn primary" onClick={() => setEdit({ ...emptyAddr, recipient: user.name, phone: user.phone })}>Add address</button>} />
        <ErrorBox error={error} retry={reload} />
        {data && !data.addresses.length && <Empty icon={MapPin} title="No saved addresses" text="Addresses you use at checkout are saved here." />}
        {data?.addresses.map((a) => (
          <div key={a.id} className="box row g12 pad" style={{ alignItems: 'flex-start' }}>
            <MapPin size={20} className="leaf" style={{ flex: 'none', marginTop: 2 }} />
            <div className="col g4 grow">
              <b className="t14">{a.label} · {a.recipient} {a.is_default ? <span className="pill green" style={{ marginLeft: 6 }}>Default</span> : null}</b>
              <span className="t13 muted lh">{a.line}{a.area ? `, ${a.area}` : ''}, {a.city}, {stateLabel(a.state)}{a.landmark ? ` · Landmark: ${a.landmark}` : ''}<br />{a.phone}{a.lat == null ? <span className="warn"> · No map pin yet: edit to add one</span> : ''}</span>
            </div>
            <button className="ibtn" aria-label="Edit" onClick={() => setEdit(a)}><Pencil size={16} /></button>
            <button className="ibtn" aria-label="Delete" onClick={() => del(a.id)}><Trash2 size={16} /></button>
          </div>
        ))}
      </div>
      <Sheet open={!!edit} onClose={() => setEdit(null)} label="Address">
        {edit && (
          <form className="col g12" onSubmit={save}>
            <b className="t20">{edit.id ? 'Edit address' : 'New address'}</b>
            <div className="seg">{['Home', 'Office', 'Other'].map((l) => <button type="button" key={l} className={edit.label === l ? 'on' : ''} onClick={() => setEdit({ ...edit, label: l })}>{l}</button>)}</div>
            {pickErr && <span className="ferr">{pickErr}</span>}
            <AddressForm value={{ ...emptyAddress, ...edit, state: edit.state || 'Lagos', pinned: edit.pinned ?? edit.lat != null }} onChange={(v) => { setPickErr(null); setEdit(v); }}
              errors={errors} clearError={(k) => setErrors((x) => ({ ...x, [k]: null }))} onNotServed={setPickErr} recipientFields idPrefix="acct" />
            {errors._ && <div className="form-error">{errors._}</div>}
            <button className="btn primary block" disabled={busy}>{busy && <Spinner />}Save address</button>
          </form>
        )}
      </Sheet>
    </>
  );
}

export function WalletPage() {
  const { data, error } = useApi('/me/wallet');
  return (
    <>
      <MHead title="Wallet & points" />
      <div className="page col g16" style={{ maxWidth: 760 }}>
        <WHead title="Wallet & points" />
        <ErrorBox error={error} />
        {!data ? <PageLoader /> : (
          <>
            <div className="row g10">
              <div className="col g4" style={{ flex: 1, background: 'var(--brown)', color: '#fff', borderRadius: 18, padding: 18 }}><span className="t12" style={{ opacity: .75 }}>Balance</span><b className="t28">{naira(data.balance)}</b></div>
              <div className="col g4" style={{ flex: 1, background: 'var(--leafsoft)', borderRadius: 18, padding: 18 }}><span className="t12 leaf">Foodstuff points</span><b className="t28 leaf">{data.points.toLocaleString()}</b></div>
            </div>
            <p className="t13 muted lh">Refunds for sold-out, damaged or cancelled items go straight to your wallet. You can pay for your next basket with it at checkout.</p>
            <div className="box" style={{ padding: '4px 16px' }}>
              {!data.transactions.length && <p className="muted t14" style={{ padding: '16px 0' }}>No wallet activity yet.</p>}
              {data.transactions.map((t, i) => (
                <div key={i} className="list-row"><Wallet size={18} className="coffee" /><div className="col grow"><span className="t14 w5">{t.reason}</span><span className="t12 muted">{timeAgo(t.created_at)}</span></div><b className={t.amount > 0 ? 'leaf' : ''}>{t.amount > 0 ? '+' : '−'}{naira(Math.abs(t.amount))}</b></div>
              ))}
            </div>
          </>
        )}
      </div>
    </>
  );
}

export function DeleteAccount() {
  const { logout } = useAuth();
  const nav = useNavigate();
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const submit = async (e) => {
    e.preventDefault();
    try { await api('/auth/delete-account', { method: 'POST', body: { password } }); await logout(); nav('/'); }
    catch (err) { setError(err.message); }
  };
  return (
    <>
      <MHead title="Delete account" />
      <form className="page col g14" style={{ maxWidth: 520 }} onSubmit={submit}>
        <WHead title="Delete account" />
        <p className="t14 coffee lh">This removes your name, phone, email, addresses and saved stores. Order records are kept without your details, as the law requires for receipts. Wallet balance will be lost.</p>
        <Field label="Confirm your password" type="password" name="password" value={password} onChange={(e) => setPassword(e.target.value)} />
        {error && <div className="form-error">{error}</div>}
        <button className="btn danger block" disabled={!password}>Delete my account</button>
      </form>
    </>
  );
}

const KIND_ICON = { order: [Bike, 'var(--brown)'], payment: [Check, 'var(--leaf)'], offer: [Tag, 'var(--caramel)'], ticket: [Ticket, 'var(--coffee)'], store: [Store, 'var(--coffee)'] };

/** M14 notifications. */
export function Notifications() {
  const [kind, setKind] = useState('');
  const { data, error, reload, setData } = useApi(`/me/notifications${kind ? `?kind=${kind}` : ''}`);
  const readAll = async () => { await api('/me/notifications/read', { method: 'POST' }); setData((d) => ({ notifications: d.notifications.map((n) => ({ ...n, read: true })) })); };
  useEffect(() => { const t = setTimeout(() => { api('/me/notifications/read', { method: 'POST' }).catch(() => {}); }, 4000); return () => clearTimeout(t); }, []);
  return (
    <>
      <MHead title="Notifications" right={<button className="t13 w6 leaf" onClick={readAll}>Mark all read</button>} />
      <div className="page" style={{ maxWidth: 760 }}>
        <WHead title="Notifications" right={<button className="btn outline sm" onClick={readAll}>Mark all read</button>} />
        <div className="chips" style={{ margin: '4px 0 12px' }}>
          {[['', 'All'], ['order', 'Orders'], ['store', 'Stores'], ['offer', 'Offers'], ['ticket', 'Support']].map(([k, l]) => <button key={k} className={`chip ${kind === k ? 'on' : ''}`} onClick={() => setKind(k)}>{l}</button>)}
        </div>
        <ErrorBox error={error} retry={reload} />
        {data && !data.notifications.length && <Empty icon={Bell} title="You’re all caught up" />}
        <div className="col" style={{ margin: '0 -16px' }}>
          {data?.notifications.map((n) => {
            const [Icon, color] = KIND_ICON[n.kind] || KIND_ICON.order;
            return (
              <Link key={n.id} to={n.link || '#'} className="row g12" style={{ padding: '14px 16px', alignItems: 'flex-start', background: n.read ? 'transparent' : '#fff', borderBottom: '1px solid var(--line)' }}>
                {n.image ? <img decoding="async" loading="lazy" className="av" src={n.image} alt="" style={{ width: 42, height: 42 }} /> : <span style={{ width: 42, height: 42, borderRadius: '50%', background: color, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}><Icon size={18} /></span>}
                <div className="col g4 grow"><b className="t14 w6">{n.title}</b><span className="t13 muted lh">{n.body}</span></div>
                <div className="col g6" style={{ alignItems: 'flex-end' }}><span className="t12 muted">{timeAgo(n.created_at)}</span>{!n.read && <i style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--leaf)', display: 'block' }} />}</div>
              </Link>
            );
          })}
        </div>
      </div>
    </>
  );
}

