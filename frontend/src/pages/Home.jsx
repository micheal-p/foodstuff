import ComingSoon from '../components/ComingSoon';
import { SaleBanner } from './Sale';
import { Link } from 'react-router-dom';
import { SeasonBanner } from '../context/SeasonContext';
import { Bell, Headset, Leaf, MapPin, Repeat, ShieldCheck, SlidersHorizontal, Truck } from 'lucide-react';
import { useApi, ErrorBox } from '../components/ui';
import { ProductCard, StallCard, Skeletons } from '../components/cards';
import { SearchBox, useUnread } from '../components/Layout';
import { useAuth } from '../context/AuthContext';
import { DeliverTo, MarketBar, NotServedBanner, stateLabel, useLocationPick } from '../context/LocationContext';
import { useSeo } from '../lib/seo';
import { RecentOrderCard } from './Orders';

export default function Home() {
  const { user } = useAuth();
  const unread = useUnread();
  const L = useLocationPick();
  const { data, error, reload, setData } = useApi(`/home?${L.chosen ? `state=${encodeURIComponent(L.state)}` : ''}${L.marketQs}`, [user?.id]);
  const onStar = (id, v) => setData((d) => ({ ...d, stalls: d.stalls.map((s) => (s.id === id ? { ...s, starred: v } : s)) }));
  const stalls = data?.stalls || [];
  const recent = useApi(user ? `/me/recent?state=${encodeURIComponent(L.state)}` : null, [user?.id]).data;
  const RecentOrders = recent?.orders.length > 0 && (
    <div className="col g10">
      <div className="sec-h"><h3>{recent.active_count ? `Your orders · ${recent.active_count} in progress` : 'Your recent orders'}</h3><Link to="/orders">See all</Link></div>
      <div className="recent-row">{recent.orders.map((o) => <RecentOrderCard key={o.ref} o={o} />)}</div>
    </div>
  );
  const BuyAgain = recent?.buy_again.length > 0 && (
    <div className="col g10">
      <div className="sec-h"><h3>Buy again</h3><Link to="/orders">Purchase history</Link></div>
      <div className="hscroll">{recent.buy_again.map((p) => <ProductCard key={p.id} p={p} />)}</div>
    </div>
  );
  // Delivery promise for the customer's own area, never another city's (e.g. "same day in Ibadan" to someone in Lagos).
  const where = L.area || stateLabel(L.state);
  const d = data?.delivery;
  const deliveryPerk = !L.chosen ? [MapPin, 'Delivery to your area', 'Choose your location to see times →', L.openPicker]
    : !L.served ? [MapPin, `Coming soon to ${stateLabel(L.state)}`, `We deliver in ${L.servedStates.length} states today`, L.openPicker]
    : d ? [Truck, `${d.fastest} delivery to ${where}`, `${d.stores} store${d.stores === 1 ? '' : 's'} deliver to ${stateLabel(L.state)}`]
    : [Truck, `Delivery to ${where}`, 'Times shown on every product'];
  useSeo({ path: '/', keywords: ['buy rice online Nigeria', '50kg bag of rice price', 'beans price', 'garri price', 'palm oil price', 'yam delivery', 'fresh pepper', `foodstuff ${L.state}`] });

  return (
    <>
      {/* ---------- mobile ---------- */}
      <div className="m-only">
        <div className="page col g16" style={{ paddingTop: 14 }}>
          <div className="row between">
            <DeliverTo />
            <Link to={user ? '/notifications' : '/signin'} className="ibtn" aria-label="Notifications"><Bell size={20} />{unread > 0 && <span className="dot" />}</Link>
          </div>
          <div className="row g10">
            <div className="grow"><SearchBox /></div>
            <Link to="/market" className="ibtn dark" style={{ width: 50, height: 50, borderRadius: 16 }} aria-label="Filters"><SlidersHorizontal size={20} /></Link>
          </div>
          <NotServedBanner />
          <SaleBanner />
          <MarketBar />
          <SeasonBanner />
          {data && (
            <div className="promo" style={{ backgroundImage: `url(${data.banner.image})` }}>
              <div className="txt"><span className="pill solid">{data.banner.badge}</span><b>{data.banner.title}</b><span className="t12 w5" style={{ color: 'var(--latte)' }}>{data.banner.subtitle}</span></div>
            </div>
          )}
{data && (
            <div>
              <div className="sec-h"><h3>Shop by category</h3><Link to="/market">See all</Link></div>
              <div className="cat-tiles row-scroll">{data.categories.filter((c) => c.image).map((c) => (
                <Link key={c.slug} to={`/market?category=${c.slug}`} className="cat-tile"><img src={c.image} alt="" loading="lazy" /><span>{c.name}</span></Link>
              ))}</div>
            </div>
          )}
          {RecentOrders}
          {BuyAgain}
          {data && !stalls.length && !data.popular.length && <ComingSoon />}
          {(!data || stalls.length > 0) && <div>
            <div className="sec-h"><h3>{stalls.some((s) => s.starred) ? 'Your stores' : 'Shop by store'}</h3><Link to="/stores">See all</Link></div>
            <div className="stores-row">
              {stalls.map((s) => (
                <Link key={s.id} to={`/stall/${s.slug}`} className="store-chip">
                  <span className={`ring ${s.starred ? 'on' : ''}`}><img decoding="async" loading="lazy" className="av" src={s.image} alt="" style={{ width: 62, height: 62 }} /></span>
                  {s.short_name}
                </Link>
              ))}
            </div>
          </div>}
          {(!data || data.popular.length > 0) && <div>
            <div className="sec-h"><h3>Popular this week</h3><Link to="/market">See all</Link></div>
            <div className="hscroll">{data ? data.popular.slice(0, 8).map((p) => <ProductCard key={p.id} p={p} />) : <Skeletons n={3} />}</div>
          </div>}
          <ErrorBox error={error} retry={reload} />
        </div>
      </div>

      {/* ---------- website ---------- */}
      <div className="w-only">
        <div className="page" style={{ paddingTop: 28 }}>
          <SeasonBanner style={{ marginBottom: 20 }} />
          <div className="whero" style={{ backgroundImage: 'url(/uploads/photos/hero.jpg)', backgroundPosition: 'center 12%' }}>
            <div className="txt">
              <span className="pill" style={{ background: 'rgba(255,255,255,.14)', color: '#fff' }}><Leaf size={14} />Fresh from Nigerian markets</span>
              <h1>Fresh from the market, delivered.</h1>
              <p className="t18 lh" style={{ color: 'var(--latte)' }}>Shop rice, beans, pepper and fresh produce from trusted stores at market prices, delivered across Lagos.</p>
              <div className="row g12">
                <Link to="/market" className="btn green">Start shopping</Link>
                <Link to="/stores" className="btn" style={{ background: 'rgba(255,255,255,.1)', color: '#fff', border: '1px solid rgba(255,255,255,.35)' }}>Browse stores</Link>
              </div>
            </div>
          </div>
          <div className="perks">
            {[deliveryPerk, [ShieldCheck, 'Pay safely with Paystack', 'Card, transfer or USSD'],
              [Repeat, 'Sold out? We swap', 'Another store fills your order'], [Headset, 'Real humans on support', 'Chat 7am – 10pm daily']].map(([Icon, a, b, onClick]) => (
              <div key={a} className="box row g14" style={{ padding: 18 }} {...(onClick ? { role: 'button', tabIndex: 0, onClick, onKeyDown: (e) => e.key === 'Enter' && onClick(), style: { padding: 18, cursor: 'pointer' } } : {})}>
                <span className="ibtn" style={{ background: 'var(--leafsoft)', border: 0, color: 'var(--leaf)' }}><Icon size={20} /></span>
                <div className="col"><b>{a}</b><span className="t13 muted">{b}</span></div>
              </div>
            ))}
          </div>
          <NotServedBanner style={{ marginTop: 24 }} />
          <SaleBanner style={{ marginTop: 24 }} />
          <MarketBar style={{ marginTop: 24 }} />
          {RecentOrders && <section className="section">{RecentOrders}</section>}
          {BuyAgain && <section className="section">{BuyAgain}</section>}
          <section className="section">
            <div className="sec-h"><h2>Shop by category</h2><Link to="/market">See everything →</Link></div>
            <div className="cat-tiles">{(data?.categories || []).filter((c) => c.image).map((c) => (
              <Link key={c.slug} to={`/market?category=${c.slug}`} className="cat-tile"><img src={c.image} alt="" loading="lazy" /><span>{c.name}</span></Link>
            ))}</div>
          </section>
          {data && !stalls.length && !data.popular.length && <section className="section"><ComingSoon /></section>}
          {(!data || stalls.length > 0) && <section className="section">
            <div className="sec-h"><h2>{stalls.some((s) => s.starred) ? 'Your stores' : 'Shop by store'}</h2><Link to="/stores">All stores →</Link></div>
            <div className="sgrid">{data ? stalls.slice(0, 4).map((s) => <StallCard key={s.id} s={s} onStar={onStar} />) : <Skeletons n={4} h={240} />}</div>
          </section>}
          {(!data || data.popular.length > 0) && <section className="section">
            <div className="sec-h"><h2>Popular this week</h2><Link to="/market">Shop the market →</Link></div>
            <div className="pgrid g5">{data ? data.popular.slice(0, 10).map((p) => <ProductCard key={p.id} p={p} />) : <Skeletons n={5} />}</div>
          </section>}
          <ErrorBox error={error} retry={reload} />
        </div>
      </div>
    </>
  );
}
