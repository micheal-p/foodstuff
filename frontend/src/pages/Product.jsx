import ErrorPage from '../components/ErrorPage';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { BadgeCheck, Bell, Boxes, ChevronRight, Heart, Info, MapPin, MessageCircle, Package, ShieldCheck, ShoppingCart, Star, Truck } from 'lucide-react';
import { useApi, ErrorBox, PageLoader, BackButton, Qty } from '../components/ui';
import { ProductCard, StarButton } from '../components/cards';
import Gallery from '../components/Gallery';
import { lineFrom, useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { api, naira, priceText } from '../lib/api';
import { useConfig } from '../lib/config';
import { stateLabel, useLocationPick } from '../context/LocationContext';
import { Seo, SITE_URL, breadcrumbs } from '../lib/seo';

export default function Product() {
  const { slug } = useParams();
  const { user } = useAuth();
  const nav = useNavigate();
  const cart = useCart();
  const L = useLocationPick();
  const { data, error, reload, setData } = useApi(`/products/${slug}?state=${encodeURIComponent(L.state)}`, [user?.id]);
  const [variantId, setVariantId] = useState(null);
  const [qty, setQty] = useState(1);
  const { whatsapp } = useConfig();

  useEffect(() => {
    if (!data) return;
    const v = data.product.variants.find((x) => x.in_stock) || data.product.variants[0];
    setVariantId(v?.id); setQty(1);
  }, [data?.product.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (error) return <ErrorPage error={error} retry={reload} />;
  if (!data) return <PageLoader />;
  const { product: p, stall, also_sold_by: others, related } = data;
  const variant = p.variants.find((v) => v.id === variantId) || p.variants[0];
  const soldOut = !p.in_stock;
  const alt = others.find((o) => o.in_stock);
  const bulk = variant?.bulk_price && qty >= 10;
  const unit = bulk ? variant.bulk_price : variant?.price;

  const range = !bulk && variant?.price_min && variant.price_min < variant.price;
  const shown = range ? priceText(variant) : naira(unit);
  const wa = (text) => `https://wa.me/${String(whatsapp || '').replace(/\D/g, '').replace(/^0/, '234')}?text=${encodeURIComponent(text)}`;
  const link = `${window.location.origin}/product/${p.slug}`;
  const waOrder = wa(`Hi Foodstuff! Forwarding my order details here, to skip the queue:\n• ${qty} × ${p.name} (${variant?.measure}) from ${stall.name}, ${shown}\n${link}\n\nName:\nDelivery address:\nDelivery time (today if before 2pm / tomorrow morning):`);
  const waBulk = wa(`Hi Foodstuff! I want to buy ${p.name} in bulk.\nUnit: ${variant?.measure}\nQuantity:\nDeliver to:\n${link}`);
  const RangeNote = range && (
    <span className="t12 muted lh row g6" style={{ alignItems: 'flex-start' }}><Info size={14} style={{ flex: 'none', marginTop: 2 }} />Market price changes daily. You pay {naira(variant.price)} now; if it’s cheaper on the day, we refund the difference.</span>
  );
  const WhatsAppButtons = whatsapp && (
    <div className="row g8 wrap">
      <a className="btn soft sm grow" href={waOrder} target="_blank" rel="noreferrer" title="Forward order details here, to skip the queue"><MessageCircle size={16} />WhatsApp</a>
      <a className="btn outline sm grow" href={waBulk} target="_blank" rel="noreferrer"><Boxes size={16} />Bulk</a>
    </div>
  );

  const addToCart = () => cart.add(lineFrom(p, { ...variant, price: variant.price }), qty);
  const buyAlt = () => { cart.add(lineFrom(alt), qty); nav('/cart'); };

  const toggleAlert = async () => {
    if (!user) { nav('/signin', { state: { next: `/product/${slug}`, reason: 'Sign in to get a restock alert.' } }); return; }
    const r = await api(`/products/${p.id}/restock-alert`, { method: 'POST' });
    setData((d) => ({ ...d, product: { ...d.product, restock_alert: r.subscribed } }));
    cart.notify(r.subscribed ? `We’ll tell you when ${p.stall.short_name} restocks` : 'Restock alert removed');
  };

  const NoDelivery = !p.delivers && (
    <div className="notice" style={{ alignItems: 'center' }}>
      <MapPin size={20} className="warn" style={{ flex: 'none' }} />
      <span className="t13 coffee lh grow">{p.stall.short_name} doesn’t deliver to <b>{stateLabel(L.state)}</b> yet. Delivers to {p.delivery_zones.map(stateLabel).join(', ')}.{alt ? ` ${alt.stall.short_name} delivers to you.` : ''}</span>
      <button className="btn sm soft" onClick={L.openPicker}>Change</button>
    </div>
  );

  const SoldOutBox = soldOut && (
    <div className="box col g12 pad">
      <span className="row g8 t14 w6"><Info size={18} className="warn" />{p.stall.short_name} is out of this today</span>
      {alt && (
        <Link to={`/product/${alt.slug}`} className="row g12">
          <img decoding="async" loading="lazy" className="av" src={alt.stall.image} alt="" style={{ width: 44, height: 44 }} />
          <div className="col g4 grow"><b className="t14 w6">{alt.stall.short_name} has it in stock</b><span className="t12 muted">{naira(alt.price)} · {alt.measure} · {alt.delivery_label} from {alt.stall.city}</span></div>
          <ChevronRight size={18} className="brown" />
        </Link>
      )}
      <div className="divider" />
      <button className="row g8 t13 coffee" onClick={toggleAlert}><Bell size={16} />{p.restock_alert ? 'You’ll be notified when it’s back · Undo' : `Notify me when ${p.stall.short_name} restocks`}</button>
    </div>
  );

  const Variants = (
    <div className="col g10">
      <b className="t14">Unit</b>
      <div className="chips wrap">
        {p.variants.map((v) => (
          <button key={v.id} className={`chip ${v.id === variant?.id ? 'on' : ''}`} disabled={!v.in_stock} style={{ opacity: v.in_stock ? 1 : .45 }} onClick={() => setVariantId(v.id)}>
            {v.measure} · {priceText(v)}
          </button>
        ))}
      </div>
      {variant?.bulk_price && <span className="t12 leaf w5">Bulk price: {naira(variant.bulk_price)} each when you buy 10 or more</span>}
      {variant && variant.in_stock && variant.stock <= 10 && <span className="t12 warn w6">Only {variant.stock} left</span>}
    </div>
  );

  const OthersList = others.length > 0 && (
    <div className="box col g10 pad">
      <b className="t15">Also sold by</b>
      {others.map((o) => (
        <Link key={o.id} to={`/product/${o.slug}`} className="row g12">
          <img decoding="async" loading="lazy" className="av" src={o.stall.image} alt="" style={{ width: 38, height: 38 }} />
          <span className="t14 w6 grow">{o.stall.name}</span>
          <span className={`t14 nowrap ${o.in_stock ? 'coffee' : 'danger w6'}`}>{o.in_stock ? `${naira(o.price)} · ${o.delivery_label}` : 'Sold out'}</span>
        </Link>
      ))}
    </div>
  );

  const prices = p.variants.map((v) => v.price);
  const seo = {
    title: `${p.name}${variant ? ` (${variant.measure})` : ''} — ${naira(p.price)} from ${stall.name}`,
    description: `Buy ${p.name} online from ${stall.name}, ${stall.market}, ${stall.city}. ${p.variants.map((v) => `${v.measure} ${naira(v.price)}`).join(', ')}. ${p.delivery_label} delivery. ${(p.description || '').slice(0, 90)}`,
    path: `/product/${p.slug}`, image: p.image, type: 'product',
    keywords: [`${p.name} price`, `buy ${p.name} online`, `${p.name} price in Nigeria`, `${p.name} ${stall.city}`, p.category].filter(Boolean),
    jsonLd: { '@context': 'https://schema.org', '@graph': [{
      '@type': 'Product', name: p.name, image: p.images, description: p.description, sku: String(p.id), category: p.category,
      brand: { '@type': 'Brand', name: stall.name },
      ...(p.reviews_count ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: p.rating, reviewCount: p.reviews_count } } : {}),
      offers: { '@type': 'AggregateOffer', priceCurrency: 'NGN', lowPrice: Math.min(...prices), highPrice: Math.max(...prices), offerCount: prices.length,
        availability: p.in_stock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock', url: `${SITE_URL}/product/${p.slug}`,
        seller: { '@type': 'Organization', name: stall.name } },
    }, breadcrumbs([['Home', '/'], [p.category || 'Market', '/market'], [p.name, `/product/${p.slug}`]])] },
  };

  return (
    <>
      <Seo {...seo} />
      {/* ---------- mobile (M07) ---------- */}
      <div className="m-only main has-sticky" style={{ padding: 0 }}>
        <Gallery images={p.images} thumbs={p.thumbs} alt={p.name} height={340} dim={soldOut}>
          <div className="gallery-bar">
            <BackButton light />
            <span className="row g10"><Link to="/cart" className="ibtn glass" aria-label="Basket"><ShoppingCart size={20} /></Link></span>
          </div>
        </Gallery>
        <div className="page col g14" style={{ paddingTop: 18 }}>
          <Link to={`/stall/${stall.slug}`} className="row g8 t13">
            <img decoding="async" loading="lazy" className="av" src={stall.image} alt="" style={{ width: 26, height: 26 }} /><b className="coffee w6">{stall.name}</b><BadgeCheck size={14} className="leaf" /><span className="muted">· {stall.city}</span>
          </Link>
          <div className="row between g12" style={{ alignItems: 'flex-start' }}>
            <div className="col g4"><h1 className="t24 w7">{p.name}</h1><span className="t14 muted">{variant?.measure}{p.origin ? ` · from ${p.origin}` : ''}</span></div>
            {soldOut ? <span className="t20 w7 danger nowrap">Sold out</span> : <span className="t20 w7 brown nowrap">{shown}</span>}
          </div>
          {!soldOut && RangeNote}
          <div className="row g8 wrap">
            <span className="pill green"><Truck size={14} />Delivery: {p.delivery_label}</span>
            <span className="pill green"><ShieldCheck size={14} />Quality checked</span>
          </div>
          {NoDelivery}
          {p.description && <p className="t14 coffee lh">{p.description}</p>}
          {SoldOutBox}
          {!soldOut && Variants}
          {WhatsAppButtons}
          {OthersList}
        </div>
        <div className="sticky-bar m-sticky">
          <Qty value={qty} min={1} onChange={setQty} />
          {soldOut
            ? (alt ? <button className="btn primary grow" onClick={buyAlt}>Buy from {alt.stall.short_name}</button> : <button className="btn soft grow" onClick={toggleAlert}>Notify me</button>)
            : <button className="btn primary grow" onClick={addToCart}>Add to basket · {naira(unit * qty)}</button>}
        </div>
      </div>

      {/* ---------- website (W03) ---------- */}
      <div className="page w-only">
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)', gap: 48, paddingTop: 32 }}>
          <div className="col g14">
            <Gallery images={p.images} thumbs={p.thumbs} alt={p.name} ratio="1.05" rounded thumbsBelow dim={soldOut} />
          </div>
          <div className="col g18" style={{ gap: 18 }}>
            <span className="t13 muted"><Link to="/">Home</Link> / <Link to={`/market?category=`}>{p.category}</Link> / {p.name}</span>
            <div className="row g10 wrap">
              <img decoding="async" loading="lazy" className="av" src={stall.image} alt="" style={{ width: 34, height: 34 }} />
              <Link to={`/stall/${stall.slug}`} className="t15 w6 coffee">{stall.name}</Link><BadgeCheck size={16} className="leaf" />
              <span className="t14 muted">· {stall.market}, {stall.city} · ★ {stall.rating}</span>
              <span className="grow" />
              <StarButton stall={stall} onChange={(v) => setData((d) => ({ ...d, stall: { ...d.stall, starred: v } }))} className="btn soft sm" />
            </div>
            <h1 style={{ fontSize: 44, lineHeight: 1.1, letterSpacing: '-.01em' }}>{p.name}</h1>
            <span className="t16 muted">{variant?.measure}{p.origin ? ` · from ${p.origin}` : ''}</span>
            {soldOut ? <span className="danger w7" style={{ fontSize: 30 }}>Sold out at {p.stall.short_name}</span> : <span className="brown w7" style={{ fontSize: 34 }}>{shown}</span>}
            {!soldOut && RangeNote}
            <div className="row g8 wrap">
              <span className="pill green"><Truck size={14} />Delivery: {p.delivery_label}</span>
              <span className="pill green"><ShieldCheck size={14} />Quality checked</span>
              {!soldOut && <span className="pill latte"><Package size={14} />{p.stock} in stock</span>}
            </div>
            {NoDelivery}
            {p.description && <p className="t16 coffee lh">{p.description}</p>}
            {SoldOutBox}
            {!soldOut && Variants}
            {!soldOut && (
              <div className="row g12">
                <Qty value={qty} min={1} onChange={setQty} />
                <button className="btn primary grow" onClick={addToCart}><ShoppingCart size={18} />Add to basket · {naira(unit * qty)}</button>
                <Link to="/saved" className="ibtn" style={{ width: 52, height: 52 }} aria-label="Saved stores"><Heart size={20} /></Link>
              </div>
            )}
            {WhatsAppButtons}
            {soldOut && alt && <button className="btn primary" onClick={buyAlt}>Buy from {alt.stall.short_name} · {naira(alt.price)}</button>}
            {OthersList}
            <div className="row g8 t14 muted"><Star size={16} className="warn" fill="currentColor" /><b className="coffee">{p.rating}</b> from {p.reviews_count.toLocaleString()} reviews</div>
          </div>
        </div>
        {related.length > 0 && (
          <section className="section">
            <div className="sec-h"><h2>You may also need</h2></div>
            <div className="pgrid g5">{related.map((r) => <ProductCard key={r.id} p={r} />)}</div>
          </section>
        )}
      </div>
    </>
  );
}
