import ComingSoon from '../components/ComingSoon';
import ErrorPage from '../components/ErrorPage';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { BadgeCheck, Clock, MapPin, MessageCircle, Package, Repeat, Search, Star, Store, Truck } from 'lucide-react';
import { useApi, ErrorBox, PageLoader, BackButton, Empty, MHead } from '../components/ui';
import { ProductCard, StallCard, StarButton, Skeletons } from '../components/cards';
import { useAuth } from '../context/AuthContext';
import { MarketBar, stateLabel, useLocationPick } from '../context/LocationContext';
import { Seo, useSeo, SITE_URL, breadcrumbs } from '../lib/seo';

export default function Stall() {
  const { slug } = useParams();
  const { user } = useAuth();
  const L = useLocationPick();
  const { data, error, reload, setData } = useApi(`/stalls/${slug}?state=${encodeURIComponent(L.state)}`, [user?.id]);
  const [cat, setCat] = useState('');
  if (error) return <ErrorPage error={error} retry={reload} />;
  if (!data) return <PageLoader />;
  const s = data.stall;
  const setStar = (v) => setData((d) => ({ ...d, stall: { ...d.stall, starred: v } }));
  const products = data.products.filter((p) => !cat || p.category === cat);

  const rated = s.reviews_count > 0; // a new vendor has no rating or on-time record yet: don't show made-up numbers
  const stats = [[rated ? `${s.rating} ★` : 'New', 'Rating'], [s.customers_count.toLocaleString(), 'Customers'], [s.delivery_label, 'Delivery'], [rated ? `${s.on_time_pct}%` : '—', 'On time']];

  const seo = {
    title: `${s.name} — ${s.specialties.join(', ')} in ${s.city}`,
    description: `Shop ${s.specialties.join(', ').toLowerCase()} from ${s.name}, ${s.market}, ${s.city}. ${rated ? `Rated ${s.rating}★ by ${s.reviews_count.toLocaleString()} customers. ` : ''}${s.delivery_label} delivery.`,
    path: `/stall/${s.slug}`, image: s.cover,
    keywords: [s.name, `${s.market} online`, `foodstuff ${s.city}`, ...s.specialties.map((x) => `${x} ${s.city}`)],
    jsonLd: { '@context': 'https://schema.org', '@graph': [{
      '@type': 'GroceryStore', name: s.name, image: s.cover, url: `${SITE_URL}/stall/${s.slug}`, description: s.story, openingHours: s.hours,
      address: { '@type': 'PostalAddress', streetAddress: s.market, addressLocality: s.city, addressCountry: 'NG' },
      ...(rated ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: s.rating, reviewCount: s.reviews_count } } : {}), priceRange: '₦₦',
      areaServed: (s.delivers_to || []).map((z) => ({ '@type': 'AdministrativeArea', name: z === 'FCT' ? 'Federal Capital Territory' : z })),
    }, breadcrumbs([['Home', '/'], ['Stores', '/stores'], [s.name, `/stall/${s.slug}`]])] },
  };

  return (
    <>
      <Seo {...seo} />
      <div className="mediahead" style={{ backgroundImage: `url(${s.cover})` }}>
        <div className="bar m-only" style={{ display: 'flex' }}>
          <BackButton light />
          <Link to="/market" className="ibtn glass" aria-label="Search"><Search size={20} /></Link>
        </div>
        <div className="w-only page" style={{ position: 'relative', height: '100%' }}>
          <div className="col g12" style={{ position: 'absolute', left: 48, bottom: 44, color: '#fff' }}>
            <span className="pill solid"><BadgeCheck size={14} />VERIFIED STORE</span>
            <h1 style={{ fontSize: 44, lineHeight: 1.1 }}>{s.name}</h1>
            <span className="row g6 t16" style={{ color: 'var(--latte)' }}><MapPin size={16} />{s.market} · {s.city} · {rated ? `★ ${s.rating} (${s.reviews_count.toLocaleString()})` : 'New vendor'} · {s.delivery_label} delivery</span>
          </div>
          <div className="row g10" style={{ position: 'absolute', right: 48, bottom: 44 }}>
            <StarButton stall={s} onChange={setStar} className="btn outline" />
            <Link to="/support/new" className="btn" style={{ background: 'rgba(255,255,255,.12)', color: '#fff', border: '1px solid rgba(255,255,255,.3)' }}><MessageCircle size={18} />Ask a question</Link>
          </div>
        </div>
      </div>

      {/* mobile body */}
      <div className="sheet-top m-only">
        <div className="page col g14">
          <div className="row between g12" style={{ alignItems: 'flex-start' }}>
            <div className="col g4">
              <span className="row g6 t24 w7">{s.name} <BadgeCheck size={22} className="leaf" /></span>
              <span className="row g4 t13 muted"><MapPin size={14} />{s.market} · {s.city}</span>
            </div>
            <StarButton stall={s} onChange={setStar} className={`btn sm ${s.starred ? 'primary' : 'outline'}`} />
          </div>
          {s.story && <p className="t14 coffee lh">{s.story}</p>}
          {s.delivers_to?.length > 0 && <span className="row g6 t13 coffee"><Truck size={16} className="leaf" />Delivers to {s.delivers_to.map(stateLabel).join(', ')}</span>}
          <div className="box stats">{stats.map(([a, b]) => <div key={b}><b>{a}</b><span>{b}</span></div>)}</div>
          <div className="chips">
            <button className={`chip ${!cat ? 'on' : ''}`} onClick={() => setCat('')}>All items</button>
            {data.categories.map((c) => <button key={c.slug} className={`chip ${cat === c.name ? 'on' : ''}`} onClick={() => setCat(c.name)}>{c.name}</button>)}
          </div>
          {data.products.length ? <div className="pgrid">{products.map((p) => <ProductCard key={p.id} p={p} />)}</div> : <ComingSoon title={`${s.name} is adding products`} text="Their goods will be here soon. You can already order from them on WhatsApp." message={`Hello Foodstuff, I would like to order from ${s.name} (${s.market}):`} vendors={false} />}
        </div>
      </div>

      {/* website body */}
      <div className="page w-only">
        <div className="layout-side" style={{ paddingTop: 32 }}>
          <div className="col g16">
            <div className="card col g10 pad-lg"><b className="t16">About {s.name}</b><p className="t14 coffee lh">{s.story}</p></div>
            <div className="card col g12 pad-lg">
              <b className="t16">Store details</b>
              {[[Clock, s.hours], [Truck, `${s.delivery_label} delivery`], [Package, `${s.orders_count.toLocaleString()} orders delivered`], ...(rated ? [[Repeat, `${s.on_time_pct}% delivered on time`]] : []), [MapPin, s.delivers_to?.length ? `Delivers to ${s.delivers_to.map(stateLabel).join(', ')}` : null]].map(([Icon, t]) => t && (
                <span key={t} className="row g10 t14"><Icon size={18} className="leaf" />{t}</span>
              ))}
            </div>
            <div className="card col g10 pad-lg">
              <b className="t16">Categories</b>
              <button className={`t14 ${!cat ? 'w6 brown' : 'coffee'}`} style={{ textAlign: 'left' }} onClick={() => setCat('')}>All items ({data.products.length})</button>
              {data.categories.map((c) => <button key={c.slug} style={{ textAlign: 'left' }} className={`t14 ${cat === c.name ? 'w6 brown' : 'coffee'}`} onClick={() => setCat(c.name)}>{c.name} ({c.count})</button>)}
            </div>
          </div>
          <div className="col g20">
            <span className="t24 w7">{cat || 'All items'}</span>
            {data.products.length ? <div className="pgrid">{products.map((p) => <ProductCard key={p.id} p={p} />)}</div> : <ComingSoon title={`${s.name} is adding products`} text="Their goods will be here soon. You can already order from them on WhatsApp." message={`Hello Foodstuff, I would like to order from ${s.name} (${s.market}):`} vendors={false} />}
          </div>
        </div>
      </div>
    </>
  );
}

export function Stalls() {
  const { user } = useAuth();
  const L = useLocationPick();
  const { data, error, reload, setData } = useApi(`/stalls?${L.marketQs.slice(1)}`, [user?.id]);
  const onStar = (id, v) => setData((d) => ({ ...d, stalls: d.stalls.map((s) => (s.id === id ? { ...s, starred: v } : s)) }));
  useSeo({ title: 'Trusted food stores in Lagos markets', path: '/stores',
    description: 'Shop from curated Nigerian food stores: grains and beans from Daleko, fresh pepper from Oyingbo, palm oil and fish from Mile 12, yam from Ikotun. Delivered to your door.',
    keywords: ['food stores Lagos', 'Bodija market online', 'Oyingbo market online', 'Wuse market online', 'Ogbete market'] });
  return (
    <>
      <MHead title="All stores" sub="Trusted stores in Lagos" />
      <div className="page">
        <div className="w-only" style={{ padding: '32px 0 20px' }}><h1 style={{ fontSize: 34 }}>Our stores</h1><p className="muted">Each store is curated and quality checked by Foodstuff, with its own speciality. Save your favourites so they always show first.</p></div>
        <MarketBar style={{ margin: '12px 0 16px' }} />
        <ErrorBox error={error} retry={reload} />
        {data && !data.stalls.length ? <ComingSoon />
          : <div className="sgrid">{data ? data.stalls.map((s) => <StallCard key={s.id} s={s} onStar={onStar} />) : <Skeletons n={4} h={240} />}</div>}
      </div>
    </>
  );
}

/** Vendors by code and quality rating (phase 1: a public list, no vendor logins). */
export function Vendors() {
  const { data, error, reload } = useApi('/vendors');
  useSeo({ title: 'Our vendors and their quality ratings', path: '/vendors', description: 'Every Foodstuff vendor by code, with their quality rating, on-time delivery and number of reviews.' });
  const grade = (r) => (r >= 4.7 ? ['Excellent', 'green'] : r >= 4.3 ? ['Very good', 'green'] : r >= 3.8 ? ['Good', 'latte'] : ['Under review', 'warn']);
  return (
    <>
      <MHead title="Vendors" sub="Codes and quality ratings" />
      <div className="page col g16">
        <div className="w-only" style={{ padding: '32px 0 4px' }}><h1 style={{ fontSize: 34 }}>Our vendors</h1><p className="muted">Every vendor has a code. Ratings come from customer reviews and our own quality checks.</p></div>
        <ErrorBox error={error} retry={reload} />
        {!data ? <PageLoader /> : (
          <div className="tablewrap">
            <table className="stack">
              <thead><tr><th>Code</th><th>Vendor</th><th>Market</th><th>Quality rating</th><th className="num">On time</th><th className="num">Products</th></tr></thead>
              <tbody>
                {data.vendors.map((v) => {
                  const [g, tone] = grade(v.rating);
                  return (
                    <tr key={v.code}>
                      <td className="w7 nowrap">{v.code}</td>
                      <td><div className="row g12" style={{ alignItems: 'center' }}>{v.image && <img src={v.image} alt="" loading="lazy" width="40" height="40" style={{ width: 40, height: 40, borderRadius: 12, objectFit: 'cover', flex: 'none', background: 'var(--cream)' }} />}<div><Link to={`/stall/${v.slug}`} className="w6 coffee">{v.name}</Link>{v.specialties && <span className="t12 muted" style={{ display: 'block' }}>{v.specialties}</span>}</div></div></td>
                      <td className="muted">{v.market === v.city ? v.city : `${v.market}, ${v.city}`}</td>
                      <td>{v.reviews > 0
                        ? <span className="row g8 nowrap"><Star size={14} className="warn" fill="currentColor" /><b>{v.rating.toFixed(1)}</b><span className={`pill ${tone}`}>{g}</span><span className="t12 muted">{v.reviews.toLocaleString()} reviews</span></span>
                        : <span className="row g8 nowrap"><span className="pill latte">New vendor</span><span className="t12 muted">No ratings yet</span></span>}</td>
                      <td className="num">{v.reviews > 0 ? `${v.on_time_pct}%` : '—'}</td>
                      <td className="num">{v.products}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}

/** Saved stores: they always show first on Home. */
export function SavedStores() {
  const { user } = useAuth();
  const { data, error, reload, setData } = useApi(user ? '/me/stalls' : null, [user?.id]);
  const onStar = (id, v) => setData((d) => ({ ...d, stalls: d.stalls.map((s) => (s.id === id ? { ...s, starred: v } : s)) }));
  return (
    <>
      <MHead title="Saved stores" sub="The stores you’ve saved" back={false} />
      <div className="page">
        <div className="w-only" style={{ padding: '32px 0 20px' }}><h1 style={{ fontSize: 34 }}>Saved stores</h1><p className="muted">The stores you’ve saved. They always show first on Home.</p></div>
        {!user && <Empty icon={Star} title="Keep your favourite stores close" text="Sign in and save a store. Next time you open Foodstuff, it’s right there." action={<Link to="/signin" state={{ next: '/saved' }} className="btn primary">Sign in</Link>} />}
        <ErrorBox error={error} retry={reload} />
        {data && !data.stalls.length && <Empty icon={Store} title="No saved stores yet" text="Open a store and tap Save store to keep it here." action={<Link to="/stores" className="btn primary">Browse stores</Link>} />}
        {data && <div className="sgrid">{data.stalls.map((s) => <StallCard key={s.id} s={s} onStar={onStar} />)}</div>}
      </div>
    </>
  );
}
