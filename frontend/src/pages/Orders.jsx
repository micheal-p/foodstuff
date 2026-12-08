import ErrorPage from '../components/ErrorPage';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Bike, Check, Clock, Headset, House, MessageCircle, Package, Phone, Printer, Receipt, RotateCcw, Search, Share2 } from 'lucide-react';
import { useApi, ErrorBox, PageLoader, MHead, WHead, Empty, BackButton, Spinner } from '../components/ui';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { Logo } from '../components/ui';
import { api, naira, clock, dateLabel } from '../lib/api';
import { PushPrompt } from './Subscriptions';
import DeliveryCode from '../components/DeliveryCode';

const pillFor = (s) => ({ delivered: 'green', on_the_way: 'dark', paid: 'latte', packing: 'warn', awaiting_rider: 'warn', pending_payment: 'red', cancelled: 'red' }[s] || 'latte');

/** Order progress: confirmed → packing → awaiting rider → on the way → delivered. */
export function Timeline({ o }) {
  return (
    <div>
      {o.timeline.map((t, i, arr) => {
        const cls = t.current && o.status !== 'delivered' ? 'now' : t.done ? '' : 'idle';
        const Icon = cls === 'now' ? Bike : t.done ? Check : Package;
        return (
          <div key={t.status} className="tl">
            <div className="rail"><span className={`node ${cls}`}><Icon size={14} /></span>{i < arr.length - 1 && <span className={`bar ${arr[i + 1].done ? '' : 'idle'}`} />}</div>
            <div className="txt"><b className={`t14 ${t.done ? '' : 'muted'}`}>{t.label}</b><span className="t12 muted">{t.at ? `${clock(t.at)} · ${dateLabel(t.at)}` : t.status === 'delivered' && o.delivery_code ? `Show code ${o.delivery_code} to the rider` : ''}</span>
              {(t.steps || []).map((st, k) => <span key={k} className="row g6 t12 coffee" style={{ marginTop: 4 }}><Check size={12} className="leaf" />{st.label} · {clock(st.at)}</span>)}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Compact card for a recent order (Home, Account). */
export function RecentOrderCard({ o }) {
  const live = ['paid', 'packing', 'awaiting_rider', 'on_the_way'].includes(o.status);
  return (
    <Link to={`/orders/${o.ref}`} className="box col g10 pad recent-order">
      <div className="row g12">
        <img decoding="async" loading="lazy" className="thumb" src={o.image} alt="" style={{ width: 48, height: 48 }} />
        <div className="col grow" style={{ minWidth: 0 }}>
          <b className="t14">#{o.ref}</b>
          <span className="t12 muted ellipsis">{(o.items_preview || []).join(', ')}</span>
        </div>
        <b className="t14 brown nowrap">{naira(o.total)}</b>
      </div>
      <div className="row between g8 wrap">
        <span className={`pill ${pillFor(o.status)}`}>{o.status === 'on_the_way' && <Bike size={13} />}{o.status_label}</span>
        {live && o.delivery_code && <DeliveryCode compact code={o.delivery_code} />}
        <span className="t13 w6 leaf">{live ? 'Track order →' : o.status === 'pending_payment' ? 'Finish payment →' : 'View →'}</span>
      </div>
    </Link>
  );
}

const FILTERS = [['all', 'All'], ['active', 'In progress'], ['delivered', 'Delivered'], ['unpaid', 'Unpaid'], ['cancelled', 'Cancelled']];
const matchFilter = (o, f) => f === 'all' || (f === 'active' ? ['paid', 'packing', 'awaiting_rider', 'on_the_way'].includes(o.status)
  : f === 'unpaid' ? o.status === 'pending_payment' : o.status === f);
const monthLabel = (iso) => new Date(iso.replace(' ', 'T')).toLocaleDateString('en-NG', { month: 'long', year: 'numeric' });

/** "Buy again": add the items of a past order to the basket at today's prices. */
export function useBuyAgain() {
  const cart = useCart();
  const nav = useNavigate();
  const [busy, setBusy] = useState(null);
  const run = async (ref) => {
    setBusy(ref);
    try {
      const { lines } = await api(`/orders/${ref}/reorder`);
      const ok = lines.filter((l) => l.available);
      ok.forEach((l) => cart.add(l.line, l.qty_available));
      const missing = lines.length - ok.length;
      if (!ok.length) { cart.notify('These items are sold out right now'); return; }
      cart.notify(`${ok.length} item${ok.length > 1 ? 's' : ''} added at today’s prices${missing ? ` · ${missing} sold out` : ''}`, '/cart');
      nav('/cart');
    } catch (e) { cart.notify(e.message); } finally { setBusy(null); }
  };
  return { run, busy };
}

export function Orders() {
  const { data, error, reload } = useApi('/orders');
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');
  const again = useBuyAgain();
  const orders = (data?.orders || []).filter((o) => matchFilter(o, filter)).filter((o) => {
    const s = q.trim().toLowerCase();
    return !s || [o.ref, ...o.stalls, ...(o.items_preview || [])].some((x) => x.toLowerCase().includes(s));
  });
  const months = [];
  orders.forEach((o) => { const m = monthLabel(o.created_at); const g = months.find((x) => x[0] === m); g ? g[1].push(o) : months.push([m, [o]]); });
  const st = data?.stats;

  return (
    <>
      <MHead title="Purchase history" />
      <div className="page" style={{ maxWidth: 920 }}>
        <WHead title="Purchase history" sub="Every order, receipt and delivery in one place" right={<Link to="/track" className="btn soft sm"><Search size={15} />Track by order ID</Link>} />
        <Link to="/track" className="m-only row g8 t13 w6 leaf" style={{ margin: '4px 0 12px' }}><Search size={15} />Track an order by ID</Link>
        <ErrorBox error={error} retry={reload} />
        {!data && !error && <PageLoader />}
        {data && !data.orders.length && <Empty icon={Package} title="No orders yet" text="When you place an order, you can track it and get your receipt here." action={<Link to="/market" className="btn primary">Start shopping</Link>} />}
        {data && data.orders.length > 0 && (
          <div className="col g16">
            <div className="stat-row">
              {[['Total spent', naira(st.spent)], ['Paid orders', st.orders], ['Saved with promos', naira(st.saved)], ['Shopping since', st.since ? new Date(st.since.replace(' ', 'T')).toLocaleDateString('en-NG', { month: 'short', year: 'numeric' }) : '—']].map(([a, b]) => (
                <div key={a} className="stat"><span className="t12 muted">{a}</span><b className="t18">{b}</b></div>
              ))}
            </div>
            <div className="input"><Search size={18} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by order number, item or store" aria-label="Search orders" /></div>
            <div className="chips">{FILTERS.map(([k, l]) => <button key={k} className={`chip ${filter === k ? 'on' : ''}`} onClick={() => setFilter(k)}>{l}</button>)}</div>
            {!orders.length && <span className="t14 muted" style={{ padding: '24px 0', textAlign: 'center' }}>No orders match.</span>}
            {months.map(([m, list]) => (
              <section key={m} className="col g10">
                <span className="t12 w6 muted upper">{m}</span>
                {list.map((o) => (
                  <div key={o.ref} className="box col g12 pad order-card">
                    <Link to={`/orders/${o.ref}`} className="row g14" style={{ alignItems: 'flex-start' }}>
                      <img decoding="async" loading="lazy" className="thumb" src={o.image} alt="" style={{ width: 60, height: 60 }} />
                      <div className="col g4 grow" style={{ minWidth: 0 }}>
                        <span className="row g8 wrap"><b className="t15">#{o.ref}</b><span className={`pill ${pillFor(o.status)}`}>{o.status_label}</span></span>
                        <span className="t13 coffee ellipsis">{(o.items_preview || []).join(', ')}{o.item_count > (o.items_preview || []).length ? '…' : ''}</span>
                        <span className="t12 muted">{dateLabel(o.created_at)} · {o.stalls.join(', ')} · {o.item_count} item{o.item_count > 1 ? 's' : ''}</span>
                        {['paid', 'packing', 'awaiting_rider', 'on_the_way'].includes(o.status) && <DeliveryCode compact code={o.delivery_code} />}
                      </div>
                      <b className="brown nowrap t16">{naira(o.total)}</b>
                    </Link>
                    <div className="row g8 order-actions">
                      <Link to={`/orders/${o.ref}`} className="btn sm soft">{['delivered', 'cancelled'].includes(o.status) ? 'Details' : 'Track'}</Link>
                      {o.payment_status === 'paid' && <Link to={`/orders/${o.ref}/receipt`} className="btn sm soft"><Receipt size={15} />Receipt</Link>}
                      <button className="btn sm outline" onClick={() => again.run(o.ref)} disabled={again.busy === o.ref}>{again.busy === o.ref ? <Spinner dark /> : <RotateCcw size={15} />}Buy again</button>
                    </div>
                  </div>
                ))}
              </section>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

/** M13 tracking: rider, dispatch number and timeline. */
export function OrderTrack() {
  const { ref } = useParams();
  const { data, error, reload } = useApi(`/orders/${ref}`);
  const again = useBuyAgain();
  const active = ['paid', 'packing', 'awaiting_rider', 'on_the_way'].includes(data?.order.status);
  // Live: while the order is moving, refresh every 20 seconds (and when the customer comes back to the tab).
  useEffect(() => {
    if (!active) return undefined;
    const t = setInterval(() => { if (!document.hidden) reload(); }, 20000);
    const onShow = () => { if (!document.hidden) reload(); };
    document.addEventListener('visibilitychange', onShow);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', onShow); };
  }, [active, ref]); // eslint-disable-line react-hooks/exhaustive-deps
  if (error) return <ErrorPage error={error} retry={reload} />;
  if (!data) return <PageLoader />;
  const o = data.order;
  const moving = o.status === 'on_the_way';

  const Map = (
    <div className="map">
      <svg viewBox="0 0 390 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <path d="M-10 250 C 80 230 120 170 200 160 S 300 120 345 110" stroke="#fff" strokeWidth="22" fill="none" />
        <path d="M60 -10 L 120 330" stroke="#fff" strokeWidth="14" />
        <path d="M-10 90 L 400 140" stroke="#fff" strokeWidth="12" />
        <path d="M-10 250 C 80 230 120 170 200 160 S 300 120 345 110" stroke="var(--brown)" strokeWidth="5" fill="none" />
        <circle cx={moving ? 200 : 20} cy={moving ? 160 : 245} r="20" fill="rgba(74,31,10,.15)" />
      </svg>
      <span style={{ position: 'absolute', left: moving ? '51%' : '5%', top: moving ? '53%' : '82%', transform: 'translate(-50%,-50%)', width: 38, height: 38, borderRadius: '50%', background: 'var(--brown)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '3px solid #fff' }}><Bike size={18} /></span>
      <span style={{ position: 'absolute', left: '88%', top: '37%', transform: 'translate(-50%,-50%)', width: 32, height: 32, borderRadius: '50%', background: 'var(--leaf)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '3px solid #fff' }}><House size={14} /></span>
      <div className="row between m-only" style={{ position: 'relative', padding: '14px 16px', display: 'flex' }}>
        <BackButton light to="/orders" />
        <span className="pill dark"><Clock size={14} />{o.status_label}</span>
        <Link to="/support/new" state={{ order_ref: o.ref }} className="ibtn glass" aria-label="Support"><Headset size={20} /></Link>
      </div>
    </div>
  );

  return (
    <>
      <div className="m-only">{Map}</div>
      <div className="page">
        <WHead title={`Order #${o.ref}`} sub={`Placed ${dateLabel(o.created_at)}`} crumbs={<Link to="/orders">Purchase history</Link>} right={<span className={`pill ${pillFor(o.status)}`}>{o.status_label}</span>} />
        <div className="layout-2">
          <div className="col g16 sheet-top" style={{ paddingTop: 20 }}>
            <div className="w-only">{Map}</div>
            <div className="row between m-only" style={{ display: 'flex' }}>
              <div className="col"><b className="t18">Order #{o.ref}</b><span className="t13 muted">{o.groups.map((g) => g.stall.short_name).join(', ')}</span></div>
              <span className={`pill ${pillFor(o.status)}`}>{o.status_label}</span>
            </div>
            {o.payment_status !== 'paid' && (
              <div className="form-error">This order hasn’t been paid yet. <Link to="/cart" className="w6">Go back to your basket</Link> to try again.</div>
            )}
            {o.rider ? (
              <div className="col g8">
              <b className="t14">Your rider</b>
              <div className="box row g12" style={{ padding: 12 }}>
                {o.rider.photo ? <img decoding="async" loading="lazy" className="av" src={o.rider.photo} alt="" style={{ width: 52, height: 52, objectPosition: '45% 20%' }} /> : <span className="initials" style={{ width: 52, height: 52, background: 'var(--latte)', color: 'var(--brown)' }}><Bike size={22} /></span>}
                <div className="col g4 grow">
                  <b className="t14">{o.rider.name} <span className="muted w5">· ★ {o.rider.rating}</span></b>
                  <span className="t12 muted">Bike {o.rider.bike_plate}</span>
                  <span className="t12 w6 coffee">Dispatch no. {o.dispatch_no}</span>
                </div>
                <a href={`tel:${o.rider.phone}`} className="ibtn" style={{ background: 'var(--leaf)', border: 0, color: '#fff' }} aria-label={`Call ${o.rider.name} on ${o.rider.phone}`}><Phone size={18} /></a>
                {o.rider.whatsapp_link && <a href={o.rider.whatsapp_link} target="_blank" rel="noreferrer" className="ibtn" style={{ background: '#E7F8EE', border: 0, color: '#128C4A' }} aria-label={`WhatsApp ${o.rider.name}`}><MessageCircle size={18} /></a>}
              </div>
              </div>
            ) : o.payment_status === 'paid' && (
              <div className="notice"><Bike size={20} className="coffee" /><span className="t13 coffee lh">A rider will be assigned when your order is packed. You’ll get an email and a notification with their name, phone and dispatch number.</span></div>
            )}
            {o.status !== 'delivered' && o.status !== 'cancelled' && <DeliveryCode code={o.delivery_code} forOther={!!o.address.for_other} recipient={o.address.recipient} whatsapp={o.address.whatsapp || o.address.phone} orderRef={o.ref} />}
            {['paid', 'packing', 'awaiting_rider', 'on_the_way'].includes(o.status) && <PushPrompt />}
            <Timeline o={o} />
            <Link to="/support/new" state={{ order_ref: o.ref }} className="btn soft block"><Headset size={18} />Get help with this order</Link>
          </div>
          <div className="card col g14 pad-lg">
            <b className="t16 row g8"><Receipt size={18} />Order summary</b>
            {o.groups.map((g) => (
              <div key={g.stall.id} className="col g10">
                <span className="row g8 t13 w6 coffee"><img decoding="async" loading="lazy" className="av" src={g.stall.image} alt="" style={{ width: 22, height: 22 }} />{g.stall.name}</span>
                {g.items.map((it, i) => (
                  <div key={i} className="row g12">
                    <img decoding="async" loading="lazy" className="thumb" src={it.image} alt="" style={{ width: 44, height: 44 }} />
                    <div className="col grow"><b className="t14 w6">{it.name}</b><span className="t12 muted">{it.measure} × {it.qty}</span></div>
                    <b className="t14 nowrap">{naira(it.price * it.qty)}</b>
                  </div>
                ))}
              </div>
            ))}
            <div className="divider" />
            {[['Subtotal', o.subtotal], ['Delivery', o.delivery_fee], ['Service fee', o.service_fee]].map(([a, b]) => <div key={a} className="summary-row"><span>{a}</span><span>{naira(b)}</span></div>)}
            {o.discount > 0 && <div className="summary-row"><span>{o.promo_code}</span><span className="leaf">−{naira(o.discount)}</span></div>}
            <div className="row between"><b>Total paid</b><b className="t20 brown">{naira(o.total)}</b></div>
            <div className="divider" />
            <span className="t13 muted lh"><b className="coffee">Deliver to:</b> {o.address.recipient}, {o.address.line}{o.address.area ? `, ${o.address.area}` : ''}, {o.address.city}{o.address.state ? `, ${o.address.state}` : ''}{o.address.landmark ? ` (${o.address.landmark})` : ''} · {o.delivery_slot}{o.address.for_other ? <><br /><b className="coffee">For:</b> {o.address.recipient} · {o.address.phone}{o.address.notify_recipient && o.address.email ? ' (we email them the code)' : ''}</> : null}{o.address.instructions ? <><br /><b className="coffee">Rider note:</b> {o.address.instructions}</> : null}</span>
            {o.payment_status === 'paid' && <Link to={`/orders/${o.ref}/receipt`} className="btn primary block"><Receipt size={18} />View & download receipt</Link>}
            <button className="btn soft block" onClick={() => again.run(o.ref)} disabled={again.busy === o.ref}>{again.busy ? <Spinner dark /> : <RotateCcw size={18} />}Buy these again</button>
          </div>
        </div>
      </div>
    </>
  );
}

/** Printable receipt (Print / Save as PDF / Share). */
export function OrderReceipt() {
  const { ref } = useParams();
  const { user } = useAuth();
  const { data, error, reload } = useApi(`/orders/${ref}`);
  const cart = useCart();
  if (error) return <ErrorPage error={error} retry={reload} />;
  if (!data) return <PageLoader />;
  const o = data.order;
  const paid = o.payment_status === 'paid';
  const when = (iso) => iso && new Date(iso.replace(' ', 'T')).toLocaleString('en-NG', { day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit' });
  const share = async () => {
    const text = `Foodstuff receipt #${o.ref} · ${naira(o.total)}`;
    try {
      if (navigator.share) await navigator.share({ title: text, text, url: window.location.href });
      else { await navigator.clipboard.writeText(window.location.href); cart.notify('Receipt link copied'); }
    } catch { /* cancelled */ }
  };
  const rows = [['Subtotal', naira(o.subtotal)], [`Delivery (${o.groups.length} store${o.groups.length > 1 ? 's' : ''})`, naira(o.delivery_fee)], ['Service fee', naira(o.service_fee)]];
  if (o.discount) rows.push([`Discount${o.promo_code ? ` (${o.promo_code})` : ''}`, `−${naira(o.discount)}`]);

  return (
    <>
      <MHead title="Receipt" backTo={`/orders/${o.ref}`} right={<button className="ibtn" onClick={share} aria-label="Share receipt"><Share2 size={18} /></button>} />
      <div className="page receipt-page">
        <div className="row between no-print w-only" style={{ padding: '28px 0 16px' }}>
          <span className="t14 muted"><Link to="/orders">Purchase history</Link> / <Link to={`/orders/${o.ref}`}>#{o.ref}</Link> / Receipt</span>
        </div>
        <article className="receipt">
          <header className="row between" style={{ alignItems: 'flex-start' }}>
            <div className="col g8"><Logo width={150} seasonal={false} /><span className="t12 muted lh">Online food market · Lagos, Nigeria<br />hello@foodstuffng.com</span></div>
            <div className="col g4" style={{ alignItems: 'flex-end', textAlign: 'right' }}>
              <span className="t12 muted upper w6">Receipt</span>
              <b className="t20">#{o.ref}</b>
              <span className={`stamp ${paid ? '' : 'unpaid'}`}>{paid ? 'Paid' : 'Unpaid'}</span>
            </div>
          </header>

          <div className="receipt-meta">
            <div><span>Date paid</span><b>{when(o.paid_at) || '—'}</b></div>
            <div><span>Payment</span><b>{o.payment_method === 'wallet' ? 'Foodstuff wallet' : 'Paystack'}</b></div>
            {o.payment_ref && <div><span>Payment reference</span><b className="mono">{o.payment_ref}</b></div>}
            <div><span>Order placed</span><b>{when(o.created_at)}</b></div>
            <div><span>Billed to</span><b>{user?.name}<br /><span className="w4 muted">{user?.phone}{user?.email ? ` · ${user.email}` : ''}</span></b></div>
            <div><span>Deliver to</span><b className="w5">{o.address.recipient}, {o.address.line}{o.address.area ? `, ${o.address.area}` : ''}, {o.address.city}{o.address.state ? `, ${o.address.state}` : ''}<br /><span className="w4 muted">{o.delivery_slot}</span></b></div>
          </div>

          <table className="receipt-items">
            <thead><tr><th>Item</th><th className="num">Qty</th><th className="num">Price</th><th className="num">Amount</th></tr></thead>
            {o.groups.map((g) => (
              <tbody key={g.stall.id}>
                <tr className="store"><td colSpan={4}>{g.stall.name}</td></tr>
                {g.items.map((it, i) => (
                  <tr key={i}><td><b className="w5">{it.name}</b><br /><span className="muted t12">{it.measure}</span></td><td className="num">{it.qty}</td><td className="num">{naira(it.price)}</td><td className="num w6">{naira(it.price * it.qty)}</td></tr>
                ))}
              </tbody>
            ))}
          </table>

          <div className="col g8 receipt-totals">
            {rows.map(([a, b]) => <div key={a} className="summary-row"><span>{a}</span><span className={b.startsWith('−') ? 'leaf w6' : 'w5'}>{b}</span></div>)}
            <div className="divider" />
            <div className="row between"><b className="t16">{paid ? 'Total paid' : 'Total due'}</b><b className="t24 brown">{naira(o.total)}</b></div>
          </div>

          <footer className="col g4 t12 muted lh" style={{ textAlign: 'center' }}>
            <span>Thank you for shopping with Foodstuff.</span>
            <span>Questions about this order? Open the app → Help & support, quoting #{o.ref}. Prices include VAT where applicable.</span>
          </footer>
        </article>
        <div className="row g10 no-print receipt-actions">
          <button className="btn primary grow" onClick={() => window.print()}><Printer size={18} />Print / Save as PDF</button>
          <button className="btn outline grow" onClick={share}><Share2 size={18} />Share</button>
        </div>
      </div>
    </>
  );
}
