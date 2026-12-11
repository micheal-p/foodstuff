import { Link, useNavigate } from 'react-router-dom';
import { BadgeCheck, Check, MapPin, Plus, Star, Truck } from 'lucide-react';
import { naira, priceText } from '../lib/api';
import { lineFrom, useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { api, prefetch } from '../lib/api';
import { useLocationPick } from '../context/LocationContext';

export function ProductCard({ p }) {
  const cart = useCart();
  const inCart = cart.qtyOf(p.variant_id) > 0;
  const L = useLocationPick();
  // Start loading the product page as soon as a finger or mouse is on the card, so the tap opens it instantly.
  const warm = () => prefetch(`/products/${p.slug}?state=${encodeURIComponent(L.state)}`);
  return (
    <div className={`pc ${p.in_stock ? '' : 'oos'}`}>
      <Link to={`/product/${p.slug}`} className="im" aria-label={p.name} onPointerEnter={warm} onTouchStart={warm} onFocus={warm}>
        <img decoding="async" src={p.image} alt="" loading="lazy" />
        <span className="bd">
          {p.delivers === false
            ? <span className="pill white">Not in your state yet</span>
            : p.in_stock
            ? <span className="pill white"><Truck size={12} />{p.delivery_label}</span>
            : <span className="pill red" style={{ background: '#fff' }}>Sold out</span>}
        </span>
      </Link>
      <div className="body">
        <Link to={`/stall/${p.stall.slug}`} className="row g6">
          <img decoding="async" loading="lazy" className="av" src={p.stall.image} alt="" style={{ width: 16, height: 16 }} />
          <span className="t12 w5 muted">{p.stall.short_name}</span>
        </Link>
        <Link to={`/product/${p.slug}`} className="nm" onPointerEnter={warm} onTouchStart={warm}>{p.name}</Link>
        <span className="t12 muted">{p.measure}</span>
        <div className="row between" style={{ paddingTop: 6, marginTop: 'auto' }}>
          <span className="price">{priceText(p)}</span>
          {p.in_stock && p.delivers !== false
            ? <button className={`add ${inCart ? 'done' : ''}`} aria-label={`Add ${p.name} to basket`} onClick={() => cart.add(lineFrom(p))}>{inCart ? <Check size={16} /> : <Plus size={16} />}</button>
            : <Link to={`/product/${p.slug}`} className="t12 w6 leaf">{p.in_stock ? 'View' : 'Other stores'}</Link>}
        </div>
      </div>
    </div>
  );
}

export function StarButton({ stall, onChange, className = 'follow' }) {
  const { user } = useAuth();
  const nav = useNavigate();
  const toggle = async (e) => {
    e.preventDefault(); e.stopPropagation();
    if (!user) { nav('/signin', { state: { next: window.location.pathname, reason: 'Sign in to save your favourite stores.' } }); return; }
    const prev = stall.starred;
    onChange?.(!prev);
    try { const r = await api(`/stalls/${stall.id}/star`, { method: 'POST' }); onChange?.(r.starred); } catch { onChange?.(prev); }
  };
  return (
    <button className={className} onClick={toggle} aria-pressed={stall.starred}>
      <Star size={14} fill={stall.starred ? 'currentColor' : 'none'} />{stall.starred ? 'Starred' : 'Save store'}
    </button>
  );
}

export function StallCard({ s, onStar }) {
  return (
    <Link to={`/stall/${s.slug}`} className="stc">
      <div className="cv">
        <img decoding="async" src={s.image} alt="" loading="lazy" />
        <StarButton stall={s} onChange={(v) => onStar?.(s.id, v)} />
      </div>
      <div className="body">
        <div className="row g6"><span className="t16 w7">{s.name}</span><BadgeCheck size={16} className="leaf" /></div>
        <div className="row g4 t12 muted"><MapPin size={14} />{s.market}, {s.city}</div>
        <div className="row g12 t12" style={{ paddingTop: 4 }}>
          {s.reviews_count > 0 ? <span className="row g4"><Star size={14} className="warn" fill="currentColor" /><b className="w6">{s.rating}</b><span className="muted">({s.reviews_count.toLocaleString()})</span></span> : <span className="pill latte">New vendor</span>}
          <span className="row g4 leaf w5"><Truck size={14} />{s.delivery_label}</span>
        </div>
      </div>
    </Link>
  );
}

export function Skeletons({ n = 4, h = 250 }) {
  return Array.from({ length: n }, (_, i) => <div key={i} className="skeleton" style={{ height: h }} />);
}
