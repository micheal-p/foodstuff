import { Link } from 'react-router-dom';
import { Bell, ChevronDown, Headset, Leaf, MapPin, Repeat, ShieldCheck, SlidersHorizontal, Truck } from 'lucide-react';
import { useApi, ErrorBox } from '../components/ui';
import { ProductCard, StallCard, Skeletons } from '../components/cards';
import { SearchBox, useUnread } from '../components/Layout';
import { useAuth } from '../context/AuthContext';

export default function Home() {
  const { user } = useAuth();
  const unread = useUnread();
  const { data, error, reload, setData } = useApi('/home', [user?.id]);
  const onStar = (id, v) => setData((d) => ({ ...d, stalls: d.stalls.map((s) => (s.id === id ? { ...s, starred: v } : s)) }));
  const stalls = data?.stalls || [];

  return (
    <>
      {/* ---------- mobile ---------- */}
      <div className="m-only">
        <div className="page col g16" style={{ paddingTop: 14 }}>
          <div className="row between">
            <div className="col g4">
              <span className="row g4 t12 muted"><MapPin size={14} className="leaf" />Deliver to</span>
              <span className="row g4 t16 w7">{user?.city || 'Lagos'} <ChevronDown size={16} /></span>
            </div>
            <Link to={user ? '/notifications' : '/signin'} className="ibtn" aria-label="Notifications"><Bell size={20} />{unread > 0 && <span className="dot" />}</Link>
          </div>
          <div className="row g10">
            <div className="grow"><SearchBox /></div>
            <Link to="/market" className="ibtn dark" style={{ width: 50, height: 50, borderRadius: 16 }} aria-label="Filters"><SlidersHorizontal size={20} /></Link>
          </div>
          {data && (
            <div className="promo" style={{ backgroundImage: `url(${data.banner.image})` }}>
              <div className="txt"><span className="pill solid">{data.banner.badge}</span><b>{data.banner.title}</b><span className="t12 w5" style={{ color: 'var(--latte)' }}>{data.banner.subtitle}</span></div>
            </div>
          )}
          {data && (
            <div className="chips">
              <Link to="/market" className="chip on">All</Link>
              {data.categories.filter((c) => c.count).map((c) => <Link key={c.slug} to={`/market?category=${c.slug}`} className="chip">{c.name}</Link>)}
            </div>
          )}
          <div>
            <div className="sec-h"><h3>{stalls.some((s) => s.starred) ? 'Your mamas' : 'Meet the mamas'}</h3><Link to="/stalls">See all</Link></div>
            <div className="mamas">
              {stalls.map((s) => (
                <Link key={s.id} to={`/stall/${s.slug}`} className="mama">
                  <span className={`ring ${s.starred ? 'on' : ''}`}><img className="av" src={s.image} alt="" style={{ width: 62, height: 62 }} /></span>
                  {s.short_name}
                </Link>
              ))}
            </div>
          </div>
          <div>
            <div className="sec-h"><h3>Popular this week</h3><Link to="/market">See all</Link></div>
            <div className="hscroll">{data ? data.popular.slice(0, 8).map((p) => <ProductCard key={p.id} p={p} />) : <Skeletons n={3} />}</div>
          </div>
          <ErrorBox error={error} retry={reload} />
        </div>
      </div>

      {/* ---------- website ---------- */}
      <div className="w-only">
        <div className="page" style={{ paddingTop: 28 }}>
          <div className="whero" style={{ backgroundImage: 'url(/uploads/seed/hero.jpg)' }}>
            <div className="txt">
              <span className="pill" style={{ background: 'rgba(255,255,255,.14)', color: '#fff' }}><Leaf size={14} />Fresh from Nigerian markets</span>
              <h1>Your market mamas, delivered.</h1>
              <p className="t18 lh" style={{ color: 'var(--latte)' }}>Shop rice, beans, pepper and fresh produce from trusted stalls across Lagos, Ibadan, Abuja and Enugu.</p>
              <div className="row g12">
                <Link to="/market" className="btn green">Start shopping</Link>
                <Link to="/stalls" className="btn" style={{ background: 'rgba(255,255,255,.1)', color: '#fff', border: '1px solid rgba(255,255,255,.35)' }}>Meet the mamas</Link>
              </div>
            </div>
          </div>
          <div className="perks">
            {[[Truck, 'Delivery in 1–3 days', 'Same day in Ibadan'], [ShieldCheck, 'Pay safely with Paystack', 'Card, transfer or USSD'],
              [Repeat, 'Sold out? We swap', 'Another mama fills your order'], [Headset, 'Real humans on support', 'Chat 7am – 10pm daily']].map(([Icon, a, b]) => (
              <div key={a} className="box row g14" style={{ padding: 18 }}>
                <span className="ibtn" style={{ background: 'var(--leafsoft)', border: 0, color: 'var(--leaf)' }}><Icon size={20} /></span>
                <div className="col"><b>{a}</b><span className="t13 muted">{b}</span></div>
              </div>
            ))}
          </div>
          <section className="section">
            <div className="sec-h"><h2>{stalls.some((s) => s.starred) ? 'Your mamas' : 'Meet the mamas'}</h2><Link to="/stalls">All stalls →</Link></div>
            <div className="sgrid">{data ? stalls.slice(0, 4).map((s) => <StallCard key={s.id} s={s} onStar={onStar} />) : <Skeletons n={4} h={240} />}</div>
          </section>
          <section className="section">
            <div className="sec-h"><h2>Popular this week</h2><Link to="/market">Shop the market →</Link></div>
            <div className="pgrid g5">{data ? data.popular.slice(0, 10).map((p) => <ProductCard key={p.id} p={p} />) : <Skeletons n={5} />}</div>
          </section>
          <ErrorBox error={error} retry={reload} />
        </div>
      </div>
    </>
  );
}
