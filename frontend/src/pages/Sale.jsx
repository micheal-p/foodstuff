import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CalendarClock, Check, Plus, Timer } from 'lucide-react';
import { useApi, ErrorBox, MHead } from '../components/ui';
import ErrorPage from '../components/ErrorPage';
import { Skeletons } from '../components/cards';
import { useCart } from '../context/CartContext';
import { naira } from '../lib/api';
import { useSeo } from '../lib/seo';

/** "4h 12m" until a time; ticks every 30 seconds. */
export function useCountdown(iso) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { if (!iso) return undefined; const t = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(t); }, [iso]);
  if (!iso) return '';
  const ms = Math.max(0, new Date(iso).getTime() - now);
  const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000);
  return h >= 24 ? `${Math.floor(h / 24)}d ${h % 24}h` : h ? `${h}h ${m}m` : `${m}m`;
}
export const openLabel = (iso) => new Date(iso).toLocaleString('en-NG', { weekday: 'long', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Africa/Lagos' });

export default function Sale() {
  const { slug } = useParams();
  const { data, error, reload } = useApi(`/sales/${slug}`);
  const cart = useCart();
  const s = data?.sale;
  const left = useCountdown(s?.live ? s.ends_at : null);
  useSeo({ title: s ? `${s.name}: market produce at sale prices` : 'Sale', path: `/sales/${slug}`, description: s?.tagline || 'Special prices on fresh market produce, delivered in Lagos.' });
  if (error) return <ErrorPage error={error} retry={reload} />;
  return (
    <>
      <MHead title={s?.name || 'Sale'} sub={s?.when} />
      <div className="page">
        <ErrorBox error={error} retry={reload} />
        {s && (
          <div className="sale-hero" style={{ backgroundImage: s.image ? `url(${s.image})` : undefined }}>
            <div className="txt">
              <span className={`pill ${s.live ? 'green solid' : 'white'}`}>{s.live ? <><Timer size={14} />On now · ends in {left}</> : <><CalendarClock size={14} />Opens {openLabel(s.next_at)}</>}</span>
              <h1>{s.name}</h1>
              {s.tagline && <p>{s.tagline}</p>}
              <span className="t13" style={{ opacity: .85 }}>{s.when} · while stocks last</span>
            </div>
          </div>
        )}
        <div className="pgrid" style={{ marginTop: 20 }}>
          {!s ? <Skeletons n={4} /> : s.items.map((i) => {
            const k = `s${i.id}`; const inCart = cart.qtyOf(k) > 0; const gone = i.remaining <= 0;
            const pct = Math.round(((i.qty_limit - i.remaining) / i.qty_limit) * 100);
            return (
              <div key={i.id} className={`pc ${gone ? 'oos' : ''}`}>
                <Link to={`/product/${i.product.slug}`} className="im"><img src={i.product.image} alt="" loading="lazy" />
                  <span className="bd"><span className="pill green solid">−{Math.round((1 - i.price / i.was) * 100)}%</span></span></Link>
                <div className="body">
                  <span className="t12 w5 muted">{i.stall.short_name}</span>
                  <Link to={`/product/${i.product.slug}`} className="nm">{i.product.name}</Link>
                  <span className="t12 muted">{i.measure}</span>
                  <div className="sale-left" aria-label={`${i.remaining} of ${i.qty_limit} left`}><span style={{ width: `${pct}%` }} /></div>
                  <span className="t12 muted">{gone ? 'All gone this time' : `${i.remaining} of ${i.qty_limit} left`}</span>
                  <div className="row between" style={{ paddingTop: 6, marginTop: 'auto' }}>
                    <span className="col"><span className="price">{naira(i.price)}</span><s className="t12 muted">{naira(i.was)}</s></span>
                    {s.live && !gone
                      ? <button className={`add ${inCart ? 'done' : ''}`} aria-label={`Add ${i.product.name} to basket`}
                          onClick={() => cart.add({ variant_id: i.variant_id, sale_item_id: i.id, product_id: i.product.id, slug: i.product.slug, name: i.product.name, measure: i.measure, price: i.price, image: i.product.image, stall: i.stall })}>
                          {inCart ? <Check size={16} /> : <Plus size={16} />}</button>
                      : <span className="t12 w6 muted">{gone ? 'Sold out' : 'Not open yet'}</span>}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        {s && !s.items.length && <p className="muted t14" style={{ marginTop: 16 }}>Items for this sale are being added.</p>}
      </div>
    </>
  );
}

/** Home page: "Farmers Monday is on: ends in 4h" or "Next Farmers Monday: Monday 29 Dec, 6:00 am". */
export function SaleBanner({ style }) {
  const { data } = useApi('/sales');
  const s = data?.sales?.[0];
  const left = useCountdown(s?.live ? s.ends_at : null);
  if (!s) return null;
  return (
    <Link to={`/sales/${s.slug}`} className={`sale-banner ${s.live ? 'on' : ''}`} style={{ ...style, backgroundImage: s.image ? `linear-gradient(90deg, rgba(42,23,14,.92), rgba(42,23,14,.55)), url(${s.image})` : undefined }}>
      <span className="col g4 grow">
        <b className="t18">{s.live ? `${s.name} is on!` : `Next ${s.name}`}</b>
        <span className="t13">{s.live ? `Special prices · ends in ${left}` : openLabel(s.next_at)}{s.tagline ? ` · ${s.tagline}` : ''}</span>
      </span>
      <span className="btn green sm nowrap">{s.live ? 'Shop the sale' : 'See what’s coming'}</span>
    </Link>
  );
}
