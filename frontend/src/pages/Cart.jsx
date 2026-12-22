import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, BadgeCheck, ShoppingBasket, Tag, Trash2, Truck, Zap } from 'lucide-react';
import { MHead, WHead, Qty, Empty, ErrorBox, Spinner } from '../components/ui';
import { useCart, lineKey } from '../context/CartContext';
import { api, naira } from '../lib/api';
import { DeliverTo, NotServedBanner, useLocationPick } from '../context/LocationContext';

/** Re-price the basket on the server whenever it changes. */
/** Price the basket. `to` = { address_id } | { lat, lng, exact, area, city }; default: the area chosen in the location picker. */
export function useQuote(promo, deliverState, to) {
  const cart = useCart();
  const L = useLocationPick();
  const state = deliverState || L.state;
  const [quote, setQuote] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [tick, setTick] = useState(0);
  const dest = to || (L.chosen ? { lat: L.lat, lng: L.lng, exact: false, area: L.area, city: L.area } : null);
  const key = JSON.stringify(cart.payload) + (promo || '') + state + JSON.stringify(dest) + tick;
  useEffect(() => {
    if (!cart.items.length) { setQuote(null); return undefined; }
    const ctrl = new AbortController();
    setLoading(true);
    const t = setTimeout(() => {
      api('/cart/quote', { method: 'POST', body: { items: cart.payload, promo_code: promo || null, state, ...(dest?.address_id ? { address_id: dest.address_id } : { to: dest }) }, signal: ctrl.signal })
        .then((q) => { setQuote(q); setError(null); })
        .catch((e) => { if (e.name !== 'AbortError') setError(e); })
        .finally(() => setLoading(false));
    }, 250);
    return () => { clearTimeout(t); ctrl.abort(); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return { quote, error, loading, refresh: () => setTick((n) => n + 1) };
}

export function Summary({ quote, compact }) {
  if (!quote) return null;
  const estimate = quote.delivery_basis !== 'exact';
  const rows = [['Subtotal', naira(quote.subtotal)], [`Delivery${estimate ? ' (estimate)' : ''}`, naira(quote.delivery_fee)], ...(quote.service_fee ? [['Service fee', naira(quote.service_fee)]] : [])];
  if (quote.discount) rows.push([quote.promo?.code || 'Discount', `−${naira(quote.discount)}`]);
  return (
    <div className="col g8">
      {rows.map(([a, b]) => (
        <div key={a} className="col g4">
          <div className="summary-row"><span>{a}</span><span className={`w5 ${b.startsWith('−') ? 'leaf' : ''}`}>{b}</span></div>
          {a.startsWith('Delivery') && quote.delivery_basis !== 'flat' && quote.groups.length > 0 && (
            <div className="col g2 t12 muted" style={{ paddingLeft: 10 }}>
              {quote.groups.map((g) => <span key={g.stall.id} className="row between"><span>{g.stall.short_name} → {g.delivery_area || (g.distance_km != null ? `${g.distance_km} km` : 'your area')}{g.intercity ? ` (from ${g.stall.city})` : ''}</span><span>{naira(g.delivery_fee)}</span></span>)}
            </div>
          )}
          {a.startsWith('Delivery') && quote.surge && (
            <span className="t12 warn w5 row g4" style={{ paddingLeft: 10 }}><Zap size={12} />Busy time{quote.surge.reason ? ` (${quote.surge.reason})` : ''}: delivery {[quote.surge.percent ? `+${quote.surge.percent}%` : '', quote.surge.amount ? `+${naira(quote.surge.amount)}` : ''].filter(Boolean).join(' ')}</span>
          )}
        </div>
      ))}
      {estimate && <span className="t12 muted lh">{quote.delivery_basis === 'flat' ? 'Choose your location to see delivery prices.' : 'Delivery price for your area. It’s confirmed at checkout once you pin your exact address.'}</span>}
      {!compact && <><div className="divider" /><div className="row between"><b className="t16">Total</b><b className="t24 brown">{naira(quote.total)}</b></div></>}
    </div>
  );
}

export default function Cart() {
  const cart = useCart();
  const nav = useNavigate();
  const draft = cart.draft() || {};
  const [promo, setPromo] = useState(draft.promo || '');
  const [promoInput, setPromoInput] = useState(draft.promo || '');
  const { quote, error, loading } = useQuote(promo);
  useEffect(() => { cart.saveDraft({ ...(cart.draft() || {}), promo }); }, [promo]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!cart.items.length) {
    return (
      <>
        <MHead title="My basket" back={false} />
        <div className="page">
          <WHead title="My basket" />
          <Empty icon={ShoppingBasket} title="Your basket is empty" text="Add rice, pepper, palm oil and more from trusted stores." action={<Link to="/market" className="btn primary">Go to the market</Link>} />
        </div>
      </>
    );
  }

  const problems = Object.fromEntries((quote?.problems || []).map((p) => [lineKey(p), p.message]));
  const groups = quote?.groups || [];

  const Lines = (
    <div className="col g14">
      {groups.map((g) => (
        <div key={g.stall.id} className="box col g12" style={{ padding: 14, borderRadius: 20 }}>
          <div className="row g8">
            <img decoding="async" loading="lazy" className="av" src={g.stall.image} alt="" style={{ width: 28, height: 28 }} />
            <Link to={`/stall/${g.stall.slug}`} className="t14 w6">{g.stall.name}</Link><BadgeCheck size={14} className="leaf" />
            <span className="grow" />
            <span className="row g4 t12 w5 leaf nowrap"><Truck size={14} />{g.delivery_label}</span>
          </div>
          {g.items.map((it) => (
            <div key={lineKey(it)} className="col g6">
              <div className="row g12">
                <Link to={`/product/${it.slug}`}><img decoding="async" loading="lazy" className="thumb" src={it.image} alt="" style={{ width: 64, height: 64 }} /></Link>
                <div className="col g4 grow">
                  <Link to={`/product/${it.slug}`} className="t14 w6">{it.name}</Link>
                  <span className="t12 muted">{it.measure}</span>
                  {it.sale ? (
                    <span className="row g6" style={{ alignItems: 'baseline', flexWrap: 'wrap' }}><b className="t15 brown">{naira(it.price)}</b><s className="t12 muted">{naira(it.sale.was)}</s><Link to={`/sales/${it.sale.slug}`} className="pill green t12">{it.sale.name}</Link></span>
                  ) : <b className="t15 brown">{naira(it.price)}</b>}
                </div>
                <div className="col g8" style={{ alignItems: 'flex-end' }}>
                  <Qty value={it.qty} onChange={(n) => cart.setQty(lineKey(it), n)} />
                  <button className="row g4 t12 muted" onClick={() => cart.remove(lineKey(it))}><Trash2 size={13} />Remove</button>
                </div>
              </div>
              {problems[lineKey(it)] && <span className="row g6 t12 danger w6"><AlertTriangle size={14} />{problems[lineKey(it)]}{!it.sale_item_id && <> — <Link to={`/product/${it.slug}`} className="link">see other stores</Link></>}</span>}
            </div>
          ))}
        </div>
      ))}
    </div>
  );

  const PromoBox = (
    <form className="col g6" onSubmit={(e) => { e.preventDefault(); setPromo(promoInput.trim().toUpperCase()); }}>
      <div className="input" style={{ paddingRight: 6 }}>
        <Tag size={18} className={quote?.promo?.valid ? 'leaf' : ''} />
        <input value={promoInput} onChange={(e) => setPromoInput(e.target.value)} placeholder="Promo code (try WELCOME0)" aria-label="Promo code" />
        <button className="btn sm soft">{quote?.promo?.valid && promo === promoInput.toUpperCase() ? 'Applied' : 'Apply'}</button>
      </div>
      {quote?.promo && <span className={`t12 w5 ${quote.promo.valid ? 'leaf' : 'danger'}`}>{quote.promo.message}</span>}
    </form>
  );

  const hasProblems = !!quote?.problems.length;
  return (
    <>
      <MHead title="My basket" sub={quote ? `${quote.item_count} items from ${groups.length} store${groups.length > 1 ? 's' : ''}` : ''} back={false} />
      <div className="page">
        <WHead title="My basket" sub={quote ? `${quote.item_count} items from ${groups.length} store${groups.length > 1 ? 's' : ''}` : ''} />
        <div className="row between g12 deliver-strip"><DeliverTo variant="web" /><span className="t12 muted">Prices and delivery depend on your state</span></div>
        <NotServedBanner style={{ marginBottom: 12 }} />
        <ErrorBox error={error} />
        {!quote && !error && <div className="row center" style={{ padding: 40 }}><Spinner dark /></div>}
        {quote && (
          <div className="layout-2">
            {Lines}
            <div className="col g14 card pad-lg" style={{ boxShadow: 'none', background: 'transparent', padding: 0 }}>
              <div className="col g14 w-only card pad-lg">
                <b className="t18">Order summary</b>
                {PromoBox}
                <Summary quote={quote} />
                <button className="btn primary block" disabled={hasProblems || loading} onClick={() => nav('/checkout')}>Checkout</button>
                {hasProblems && <span className="t12 danger">Remove or change the sold-out items first.</span>}
              </div>
              <div className="col g14 m-only" style={{ display: 'flex' }}>
                {PromoBox}
                <Summary quote={quote} compact />
              </div>
            </div>
          </div>
        )}
      </div>
      {quote && (
        <div className="sticky-bar above-tabs m-sticky">
          <div className="col"><span className="t12 muted">Total</span><b className="t20 brown">{naira(quote.total)}</b></div>
          <button className="btn primary grow" disabled={hasProblems || loading} onClick={() => nav('/checkout')}>Checkout</button>
        </div>
      )}
      <div className="m-only" style={{ height: 90 }} />
    </>
  );
}
