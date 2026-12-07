import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { BadgeCheck, Clock, MapPin, MessageCircle, Package, Repeat, Search, Star, Store, Truck } from 'lucide-react';
import { useApi, ErrorBox, PageLoader, BackButton, Empty, MHead } from '../components/ui';
import { ProductCard, StallCard, StarButton, Skeletons } from '../components/cards';
import { useAuth } from '../context/AuthContext';

export default function Stall() {
  const { slug } = useParams();
  const { user } = useAuth();
  const { data, error, reload, setData } = useApi(`/stalls/${slug}`, [user?.id]);
  const [cat, setCat] = useState('');
  if (error) return <div className="page" style={{ paddingTop: 24 }}><ErrorBox error={error} retry={reload} /></div>;
  if (!data) return <PageLoader />;
  const s = data.stall;
  const setStar = (v) => setData((d) => ({ ...d, stall: { ...d.stall, starred: v } }));
  const products = data.products.filter((p) => !cat || p.category === cat);

  const stats = [[`${s.rating} ★`, 'Rating'], [s.customers_count.toLocaleString(), 'Customers'], [s.delivery_label, 'Delivery'], [`${s.on_time_pct}%`, 'On time']];

  return (
    <>
      <div className="mediahead" style={{ backgroundImage: `url(${s.cover})` }}>
        <div className="bar m-only" style={{ display: 'flex' }}>
          <BackButton light />
          <Link to="/market" className="ibtn glass" aria-label="Search"><Search size={20} /></Link>
        </div>
        <div className="w-only page" style={{ position: 'relative', height: '100%' }}>
          <div className="col g12" style={{ position: 'absolute', left: 48, bottom: 44, color: '#fff' }}>
            <span className="pill solid"><BadgeCheck size={14} />VERIFIED STALL</span>
            <h1 style={{ fontSize: 44, lineHeight: 1.1 }}>{s.name}</h1>
            <span className="row g6 t16" style={{ color: 'var(--latte)' }}><MapPin size={16} />{s.market} · {s.city} · ★ {s.rating} ({s.reviews_count.toLocaleString()}) · {s.delivery_label} delivery</span>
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
          {s.story && <p className="t14 coffee lh">“{s.story}”</p>}
          <div className="box stats">{stats.map(([a, b]) => <div key={b}><b>{a}</b><span>{b}</span></div>)}</div>
          <div className="chips">
            <button className={`chip ${!cat ? 'on' : ''}`} onClick={() => setCat('')}>All items</button>
            {data.categories.map((c) => <button key={c.slug} className={`chip ${cat === c.name ? 'on' : ''}`} onClick={() => setCat(c.name)}>{c.name}</button>)}
          </div>
          <div className="pgrid">{products.map((p) => <ProductCard key={p.id} p={p} />)}</div>
        </div>
      </div>

      {/* website body */}
      <div className="page w-only">
        <div className="layout-side" style={{ paddingTop: 32 }}>
          <div className="col g16">
            <div className="card col g10 pad-lg"><b className="t16">{s.short_name}’s story</b><p className="t14 coffee lh">“{s.story}”</p></div>
            <div className="card col g12 pad-lg">
              <b className="t16">Stall details</b>
              {[[Clock, s.hours], [Truck, `${s.delivery_label} delivery`], [Package, `${s.orders_count.toLocaleString()} orders delivered`], [Repeat, `${s.on_time_pct}% delivered on time`]].map(([Icon, t]) => t && (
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
            <div className="pgrid">{products.map((p) => <ProductCard key={p.id} p={p} />)}</div>
          </div>
        </div>
      </div>
    </>
  );
}

export function Stalls() {
  const { user } = useAuth();
  const { data, error, reload, setData } = useApi('/stalls', [user?.id]);
  const onStar = (id, v) => setData((d) => ({ ...d, stalls: d.stalls.map((s) => (s.id === id ? { ...s, starred: v } : s)) }));
  return (
    <>
      <MHead title="All mamas" sub="Trusted stalls across Nigeria" />
      <div className="page">
        <div className="w-only" style={{ padding: '32px 0 20px' }}><h1 style={{ fontSize: 34 }}>Meet the mamas</h1><p className="muted">Each mama is a curated Foodstuff stall with her own speciality. Star your favourites so they are always first.</p></div>
        <ErrorBox error={error} retry={reload} />
        <div className="sgrid">{data ? data.stalls.map((s) => <StallCard key={s.id} s={s} onStar={onStar} />) : <Skeletons n={4} h={240} />}</div>
      </div>
    </>
  );
}

/** Starred stalls: "your mama is always there". */
export function MyMamas() {
  const { user } = useAuth();
  const { data, error, reload, setData } = useApi(user ? '/me/stalls' : null, [user?.id]);
  const onStar = (id, v) => setData((d) => ({ ...d, stalls: d.stalls.map((s) => (s.id === id ? { ...s, starred: v } : s)) }));
  return (
    <>
      <MHead title="My mamas" sub="The stalls you’ve starred" back={false} />
      <div className="page">
        <div className="w-only" style={{ padding: '32px 0 20px' }}><h1 style={{ fontSize: 34 }}>My mamas</h1><p className="muted">The stalls you’ve starred. They always show first on Home.</p></div>
        {!user && <Empty icon={Star} title="Keep your mamas close" text="Sign in and star a stall. Next time you open Foodstuff, your mama is right there." action={<Link to="/signin" state={{ next: '/my-mamas' }} className="btn primary">Sign in</Link>} />}
        <ErrorBox error={error} retry={reload} />
        {data && !data.stalls.length && <Empty icon={Store} title="No starred mamas yet" text="Open a stall and tap Star stall to keep it here." action={<Link to="/stalls" className="btn primary">Meet the mamas</Link>} />}
        {data && <div className="sgrid">{data.stalls.map((s) => <StallCard key={s.id} s={s} onStar={onStar} />)}</div>}
      </div>
    </>
  );
}
