import ComingSoon from '../components/ComingSoon';
import { Link, useSearchParams } from 'react-router-dom';
import { Plus, Search, Star, Tag, Truck } from 'lucide-react';
import { useApi, ErrorBox, Empty, BackButton } from '../components/ui';
import { ProductCard, Skeletons } from '../components/cards';
import { SearchBox } from '../components/Layout';
import { lineFrom, useCart } from '../context/CartContext';
import { naira } from '../lib/api';
import { MarketBar, NotServedBanner, stateLabel, useLocationPick } from '../context/LocationContext';
import { useSeo } from '../lib/seo';

const SORTS = [['popular', 'Popular'], ['price', 'Best price'], ['fastest', 'Fastest'], ['rating', 'Top rated']];

/** Market: search, filter and compare the same item across stores. */
export default function Market() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') || '';
  const category = params.get('category') || '';
  const unit = params.get('unit') || '';
  const sort = params.get('sort') || (q ? 'price' : 'popular');
  const L = useLocationPick();
  const qs = new URLSearchParams({ ...(q && { q }), ...(category && { category }), ...(unit && { unit }), sort, state: L.state, ...(L.market && { market: L.market }) }).toString();
  const { data, error, reload } = useApi(`/products?${qs}`);
  const cats = useApi('/categories');
  const cart = useCart();
  const catName = cats.data?.categories.find((c) => c.slug === category)?.name;
  useSeo({
    title: q ? `${q} price in Nigeria — compare stores` : catName ? `Buy ${catName} online in Nigeria` : 'Online food market — rice, beans, garri, palm oil',
    description: q ? `Compare ${q} prices from trusted stores and buy online. Delivered in ${L.state === 'FCT' ? 'Abuja' : L.state}.`
      : catName ? `Shop ${catName.toLowerCase()} at market prices from trusted Nigerian stores. Pay securely and get it delivered to your door.`
      : 'Browse the Foodstuff market: rice, beans, garri, palm oil, yam, pepper and more at market prices, delivered across Lagos.',
    path: q ? `/market?q=${encodeURIComponent(q)}` : category ? `/market?category=${category}` : '/market',
    keywords: [q, catName && `${catName} price Nigeria`, catName && `buy ${catName} online`].filter(Boolean),
  });

  const set = (k, v) => { const n = new URLSearchParams(params); v ? n.set(k, v) : n.delete(k); setParams(n, { replace: true }); };
  const products = data?.products || [];
  const comparing = q && data && data.stall_count > 1;

  return (
    <div className="page">
      <div className="m-only" style={{ paddingTop: 12 }}>
        <div className="row g10"><BackButton /><div className="grow"><SearchBox autoFocus={!q && !category} /></div></div>
      </div>
      <div className="w-only" style={{ padding: '28px 0 8px' }}>
        <h1 className="t28 w7">{q ? `Results for “${q}”` : category ? cats.data?.categories.find((c) => c.slug === category)?.name || 'Market' : 'The market'}</h1>
      </div>

      <div className="chips" style={{ marginTop: 14 }}>
        <label className="sort-pick"><span className="t13 muted">Sort</span>
          <select value={sort} onChange={(e) => set('sort', e.target.value)} aria-label="Sort by">{SORTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        </label>
        <button className={`chip ${!category ? 'on' : ''}`} onClick={() => set('category', '')}>All</button>
        {cats.data?.categories.filter((c) => c.count).map((c) => (
          <button key={c.slug} className={`chip ${category === c.slug ? 'on' : ''}`} onClick={() => set('category', c.slug)}>{c.name}</button>
        ))}
      </div>

      {(data?.units?.length > 1 || unit) && (
        <div className="chips" style={{ marginTop: 10 }} aria-label="Filter by unit">
          <span className="t13 muted w6 nowrap" style={{ alignSelf: 'center', flex: 'none' }}>Buy by:</span>
          <button className={`chip ${!unit ? 'on' : ''}`} onClick={() => set('unit', '')}>Any size</button>
          {(data?.units || []).map((u) => <button key={u.key} className={`chip ${unit === u.key ? 'on' : ''}`} onClick={() => set('unit', unit === u.key ? '' : u.key)}>{u.label}</button>)}
        </div>
      )}
      <NotServedBanner style={{ marginTop: 14 }} />
      <MarketBar style={{ marginTop: 14 }} />
      <ErrorBox error={error} retry={reload} />

      {data && (
        <div className="row between" style={{ margin: '16px 0 12px' }}>
          <b className="t14">{comparing ? `${data.stall_count} stores sell ${q}` : `${data.total} item${data.total === 1 ? '' : 's'}`}</b>
          {L.served && <span className="t13 muted">Delivering to {stateLabel(L.state)}</span>}
        </div>
      )}

      {!data && !error && <div className="pgrid" style={{ marginTop: 16 }}><Skeletons n={6} /></div>}

      {data && !products.length && !q && !L.market && <ComingSoon title={catName ? `${catName} is coming soon` : undefined} message={`Hello Foodstuff, I would like to order${catName ? ` ${catName.toLowerCase()}` : ''}:`} />}
      {data && !products.length && (q || L.market) && (
        <Empty icon={Search} title="Nothing found" text={L.market ? `${q ? `No store in ${L.market} sells “${q}” yet.` : `Nothing from ${L.market} here yet.`} Try another market, or choose “Any market”.` : q ? `No store delivering to ${stateLabel(L.state)} sells “${q}” yet. Try another word, or browse the categories.` : `Nothing here delivers to ${stateLabel(L.state)} yet.`} action={L.market ? <button className="btn outline" onClick={L.openMarkets}>Choose another market</button> : <Link to="/market" className="btn outline">Browse the market</Link>} />
      )}

      {/* Compare view (mobile design M08): one row per store, best price highlighted. */}
      {comparing && (
        <div className="col g12 m-only" style={{ display: 'flex' }}>
          {products.map((p) => {
            const best = p.id === data.best_price_id;
            return (
              <div key={p.id} className="col g4">
                {best && <span className="pill solid" style={{ marginBottom: -2 }}><Tag size={12} />BEST PRICE</span>}
                <div className="row g12" style={{ background: '#fff', border: best ? '1.5px solid var(--leaf)' : '1px solid var(--line)', borderRadius: 18, padding: 12, opacity: p.in_stock ? 1 : .6 }}>
                  <Link to={`/product/${p.slug}`}><img decoding="async" loading="lazy" className="thumb" src={p.image} alt="" style={{ width: 76, height: 76, borderRadius: 14 }} /></Link>
                  <Link to={`/product/${p.slug}`} className="col g4 grow">
                    <span className="row g6 t12 w6 coffee"><img decoding="async" loading="lazy" className="av" src={p.stall.image} alt="" style={{ width: 18, height: 18 }} />{p.stall.short_name}</span>
                    <b className="t14 w6">{p.name} · {p.measure}</b>
                    <span className="row g8 t12">
                      <span className="row g4"><Star size={12} className="warn" fill="currentColor" /><b>{p.rating}</b></span>
                      {p.in_stock ? <span className="row g4 leaf w5"><Truck size={12} />{p.delivery_label}</span> : <span className="danger w6">Sold out</span>}
                    </span>
                  </Link>
                  <div className="col g8" style={{ alignItems: 'flex-end' }}>
                    <b className="t16 brown nowrap">{naira(p.price)}</b>
                    {p.in_stock && <button className="add" aria-label={`Add ${p.name}`} onClick={() => cart.add(lineFrom(p))}><Plus size={16} /></button>}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {products.length > 0 && (
        <div className={`pgrid ${comparing ? 'w-only' : ''}`} style={comparing ? { display: undefined } : undefined}>
          {products.map((p) => <ProductCard key={p.id} p={p} />)}
        </div>
      )}
    </div>
  );
}
