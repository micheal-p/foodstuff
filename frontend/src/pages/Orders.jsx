import { Link, useParams } from 'react-router-dom';
import { Bike, Check, Clock, Headset, House, MessageCircle, Package, Phone, Receipt } from 'lucide-react';
import { useApi, ErrorBox, PageLoader, MHead, WHead, Empty, BackButton } from '../components/ui';
import { naira, clock, dateLabel } from '../lib/api';

const pillFor = (s) => ({ delivered: 'green', on_the_way: 'dark', paid: 'latte', packing: 'warn', awaiting_rider: 'warn', pending_payment: 'red', cancelled: 'red' }[s] || 'latte');

export function Orders() {
  const { data, error, reload } = useApi('/orders');
  return (
    <>
      <MHead title="My orders" />
      <div className="page">
        <WHead title="My orders" />
        <ErrorBox error={error} retry={reload} />
        {!data && !error && <PageLoader />}
        {data && !data.orders.length && <Empty icon={Package} title="No orders yet" text="When you place an order, you can track it here." action={<Link to="/market" className="btn primary">Start shopping</Link>} />}
        <div className="col g12" style={{ maxWidth: 760 }}>
          {data?.orders.map((o) => (
            <Link key={o.ref} to={`/orders/${o.ref}`} className="box row g14 pad">
              <img className="thumb" src={o.image} alt="" style={{ width: 60, height: 60 }} />
              <div className="col g4 grow">
                <b className="t15">#{o.ref}</b>
                <span className="t13 muted">{o.stalls.join(', ')} · {o.item_count} item{o.item_count > 1 ? 's' : ''}</span>
                <span className="t12 muted">{dateLabel(o.created_at)}</span>
              </div>
              <div className="col g6" style={{ alignItems: 'flex-end' }}>
                <b className="brown nowrap">{naira(o.total)}</b>
                <span className={`pill ${pillFor(o.status)}`}>{o.status_label}</span>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </>
  );
}

/** M13 tracking: rider, dispatch number and timeline. */
export function OrderTrack() {
  const { ref } = useParams();
  const { data, error, reload } = useApi(`/orders/${ref}`);
  if (error) return <div className="page" style={{ paddingTop: 24 }}><ErrorBox error={error} retry={reload} /></div>;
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
        <WHead title={`Order #${o.ref}`} sub={`Placed ${dateLabel(o.created_at)}`} crumbs={<Link to="/orders">My orders</Link>} right={<span className={`pill ${pillFor(o.status)}`}>{o.status_label}</span>} />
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
              <div className="box row g12" style={{ padding: 12 }}>
                {o.rider.photo ? <img className="av" src={o.rider.photo} alt="" style={{ width: 52, height: 52, objectPosition: '45% 20%' }} /> : <span className="initials" style={{ width: 52, height: 52, background: 'var(--latte)', color: 'var(--brown)' }}><Bike size={22} /></span>}
                <div className="col g4 grow">
                  <b className="t14">{o.rider.name} <span className="muted w5">· ★ {o.rider.rating}</span></b>
                  <span className="t12 muted">Bike {o.rider.bike_plate}</span>
                  <span className="t12 w6 coffee">Dispatch no. {o.dispatch_no}</span>
                </div>
                <a href={`tel:${o.rider.phone}`} className="ibtn" style={{ background: 'var(--leaf)', border: 0, color: '#fff' }} aria-label={`Call ${o.rider.name} on ${o.rider.phone}`}><Phone size={18} /></a>
                <Link to="/support/new" state={{ order_ref: o.ref }} className="ibtn" aria-label="Message support"><MessageCircle size={18} /></Link>
              </div>
            ) : o.payment_status === 'paid' && (
              <div className="notice"><Bike size={20} className="coffee" /><span className="t13 coffee lh">A rider will be assigned when your mamas finish packing. You’ll get an SMS with their name, phone and dispatch number.</span></div>
            )}
            {o.delivery_code && o.status !== 'delivered' && (
              <div className="row between box pad"><span className="t14">Delivery code — show it to the rider</span><b className="t20 leaf" style={{ letterSpacing: '.2em' }}>{o.delivery_code}</b></div>
            )}
            <div>
              {o.timeline.map((t, i, arr) => {
                const cls = t.current && o.status !== 'delivered' ? 'now' : t.done ? '' : 'idle';
                const Icon = cls === 'now' ? Bike : t.done ? Check : Package;
                return (
                  <div key={t.status} className="tl">
                    <div className="rail"><span className={`node ${cls}`}><Icon size={14} /></span>{i < arr.length - 1 && <span className={`bar ${arr[i + 1].done ? '' : 'idle'}`} />}</div>
                    <div className="txt"><b className={`t14 ${t.done ? '' : 'muted'}`}>{t.label}</b><span className="t12 muted">{t.at ? `${clock(t.at)} · ${dateLabel(t.at)}` : t.status === 'delivered' && o.delivery_code ? `Show code ${o.delivery_code} to the rider` : ''}</span></div>
                  </div>
                );
              })}
            </div>
          </div>
          <div className="card col g14 pad-lg">
            <b className="t16 row g8"><Receipt size={18} />Receipt</b>
            {o.groups.map((g) => (
              <div key={g.stall.id} className="col g10">
                <span className="row g8 t13 w6 coffee"><img className="av" src={g.stall.image} alt="" style={{ width: 22, height: 22 }} />{g.stall.name}</span>
                {g.items.map((it, i) => (
                  <div key={i} className="row g12">
                    <img className="thumb" src={it.image} alt="" style={{ width: 44, height: 44 }} />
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
            <span className="t13 muted lh"><b className="coffee">Deliver to:</b> {o.address.recipient}, {o.address.line}{o.address.area ? `, ${o.address.area}` : ''}, {o.address.city}{o.address.landmark ? ` (${o.address.landmark})` : ''} · {o.delivery_slot}</span>
            <Link to="/support/new" state={{ order_ref: o.ref }} className="btn outline block">Report a problem</Link>
          </div>
        </div>
      </div>
    </>
  );
}
