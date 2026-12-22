import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Bike, ChevronLeft, ChevronRight, ImagePlus, Lock, MapPin, MessageCircle, Phone, Pencil, Plus, RefreshCw, Search, Send, Ticket, Trash2, X } from 'lucide-react';
import { useApi, ErrorBox, PageLoader, Field, Spinner, Empty, Sheet } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { ContactButtons } from '../components/Contact';
import { api, naira, timeAgo, clock, dateLabel, confirmDelete } from '../lib/api';
import { useLocationPick } from '../context/LocationContext';

const statusPill = (s) => ({ delivered: 'green', on_the_way: 'dark', paid: 'latte', packing: 'warn', awaiting_rider: 'red', pending_payment: 'latte', cancelled: 'red' }[s] || 'latte');
const ticketPill = (s) => ({ open: 'red', in_review: 'warn', waiting: 'latte', resolved: 'green' }[s] || 'latte');

function Head({ title, sub, right }) {
  return <div className="ahead"><div className="col g4 grow"><h1>{title}</h1>{sub && <span className="t14 muted">{sub}</span>}</div>{right}</div>;
}

/* ================= Dashboard (A01) ================= */
export function Dashboard() {
  const { user, can } = useAuth();
  const { data, error, reload } = useApi('/admin/dashboard');
  if (error) return <ErrorBox error={error} retry={reload} />;
  if (!data) return <PageLoader />;
  const max = Math.max(1, ...data.week.map((d) => d.total));
  const hour = new Date().getHours();
  return (
    <>
      <Head title={`Good ${hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening'}, ${user.name.split(' ')[0]}`} sub={`Here’s how the market is doing today, ${dateLabel(new Date().toISOString())}`}
        right={can('products.edit') && <Link to="/admin/products/new" className="btn primary sm"><Plus size={16} />Add product</Link>} />
      <div className="kpis">
        <div className="kpi"><span className="t13 muted">Sales today</span><b className="big">{naira(data.revenue_today)}</b><span className={`t13 w5 ${data.revenue_change_pct >= 0 ? 'leaf' : 'danger'}`}>{data.revenue_change_pct === null ? 'First sales today' : `${data.revenue_change_pct >= 0 ? '+' : ''}${data.revenue_change_pct}% vs yesterday`}</span></div>
        <div className="kpi"><span className="t13 muted">Paid orders today</span><b className="big">{data.orders_today}</b><Link to="/admin/orders?status=to_pack" className="t13 w5 warn">{data.awaiting_rider} need a rider</Link></div>
        <div className="kpi"><span className="t13 muted">Customers</span><b className="big">{data.customers.toLocaleString()}</b><span className="t13 w5 leaf">+{data.new_customers_week} this week</span></div>
        <div className="kpi"><span className="t13 muted">Low-stock items</span><b className="big">{data.low_stock}</b><Link to="/admin/products?state=low_stock" className="t13 w5 danger">Restock now</Link></div>
      </div>
      <div className="split">
        <div className="kpi g12">
          <b className="t16">Sales this week</b>
          <div className="bars">
            {data.week.map((d, i) => (
              <div key={d.date} title={naira(d.total)}>
                <span className="t12 muted">{d.total ? naira(d.total).replace('₦', '₦') : ''}</span>
                <i className={i === data.week.length - 1 ? 'hi' : ''} style={{ height: `${(d.total / max) * 100}%` }} />
                <span className="t12 muted">{d.day}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="kpi g12">
          <b className="t16">Top stores this week</b>
          {data.top_stalls.map((s) => (
            <div key={s.name} className="row g12"><img decoding="async" loading="lazy" className="av" src={s.image} alt="" style={{ width: 38, height: 38 }} /><div className="col grow"><b className="t14">{s.name}</b><span className="t12 muted">{s.city} · ★ {s.rating}</span></div><b className="t14 nowrap">{naira(s.revenue)}</b></div>
          ))}
        </div>
      </div>
      <div className="tablewrap">
        <div className="row between" style={{ padding: '16px 18px' }}><b className="t16">Daily sales</b><span className="t13 muted">Paid orders, cancelled ones left out</span></div>
        <table className="stack">
          <thead><tr><th>Day</th><th className="num">Orders</th><th className="num">Sales</th></tr></thead>
          <tbody>{[...data.week].reverse().map((d, i) => (
            <tr key={d.date}><td className="w6">{i === 0 ? 'Today' : i === 1 ? 'Yesterday' : `${d.day} ${dateLabel(d.date)}`}</td><td className="num">{d.orders}</td><td className="num w6">{naira(d.total)}</td></tr>
          ))}</tbody>
        </table>
      </div>
      <div className="tablewrap">
        <div className="row between" style={{ padding: '16px 18px' }}><b className="t16">Latest orders</b><Link to="/admin/orders" className="t13 w6 leaf">View all orders →</Link></div>
        <OrderTable orders={data.latest_orders} />
      </div>
    </>
  );
}

function OrderTable({ orders, selected, onSelect }) {
  const nav = useNavigate();
  if (!orders.length) return <Empty icon={Ticket} title="No orders here yet" />;
  return (
    <table className="stack">
      <thead><tr><th>Order</th><th>Customer</th><th>Stores</th><th className="num">Total</th><th>Delivery</th><th>Status</th><th>Dispatch</th></tr></thead>
      <tbody>
        {orders.map((o) => (
          <tr key={o.id} className={`click ${selected === o.id ? 'sel' : ''}`} onClick={() => (onSelect ? onSelect(o.id) : nav(`/admin/orders?open=${o.id}`))}>
            <td className="w6 nowrap">#{o.ref}</td>
            <td><div className="col"><b className="w6">{o.customer}</b><span className="t12 muted">{o.area}</span></div></td>
            <td><span className="row g4">{o.stalls.map((s) => <img decoding="async" loading="lazy" key={s.short_name} className="av" src={s.image} alt={s.short_name} title={s.short_name} style={{ width: 26, height: 26 }} />)}</span></td>
            <td className="num w6">{naira(o.total)}</td>
            <td className="t13 muted">{o.delivery_slot}</td>
            <td><span className={`pill ${statusPill(o.status)}`}>{o.status_label}</span></td>
            <td className={`t13 ${o.dispatch_no ? 'w6 coffee' : 'muted'}`}>{o.dispatch_no || '—'}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/* ================= Products (A02) ================= */
export function Products() {
  const { can } = useAuth();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState('');
  const state = params.get('state') || '';
  const stall = params.get('stall') || '';
  const { data, error, reload } = useApi(`/admin/products?${new URLSearchParams({ ...(state && { state }), ...(stall && { stall }), ...(q && { q }) })}`);
  const setP = (k, v) => { const n = new URLSearchParams(params); v ? n.set(k, v) : n.delete(k); setParams(n, { replace: true }); };
  return (
    <>
      <Head title="Products" sub={data ? `${data.products.length} products` : ''} right={can('products.edit') && <Link to="/admin/products/new" className="btn primary sm"><Plus size={16} />Add product</Link>} />
      <div className="row g10 wrap">
        {[['', 'All'], ['live', 'In stock'], ['low_stock', 'Low stock'], ['sold_out', 'Sold out'], ['draft', 'Drafts']].map(([k, l]) => <button key={k} className={`chip ${state === k ? 'on' : ''}`} onClick={() => setP('state', k)}>{l}</button>)}
        <span className="grow" />
        <div className="input" style={{ minHeight: 40, width: 240 }}><Search size={16} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search products" style={{ minHeight: 38, fontSize: 14 }} /></div>
        <div className="input" style={{ minHeight: 40 }}>
          <select value={stall} onChange={(e) => setP('stall', e.target.value)} style={{ minHeight: 38, fontSize: 14 }}><option value="">All vendors</option>{data?.stalls.map((s) => <option key={s.id} value={s.id}>{s.short_name}</option>)}</select>
        </div>
      </div>
      <ErrorBox error={error} retry={reload} />
      {!data ? <PageLoader /> : (
        <div className="tablewrap">
          <table className="stack">
            <thead><tr><th>Product</th><th>Store</th><th>Unit · price (tap to change)</th><th className="num">Stock</th><th>Delivers in</th><th>Status</th><th /></tr></thead>
            <tbody>
              {data.products.map((p) => (
                <tr key={p.id}>
                  <td><Link to={`/admin/products/${p.id}`} className="row g12"><img decoding="async" loading="lazy" className="thumb" src={p.image} alt="" style={{ width: 44, height: 44, borderRadius: 10 }} /><b className="w6">{p.name}</b></Link></td>
                  <td><span className="row g8"><img decoding="async" loading="lazy" className="av" src={p.stall.image} alt="" style={{ width: 24, height: 24 }} />{p.stall.short_name}</span></td>
                  <td><div className="col g6">{p.variants.map((v) => <QuickPrice key={v.id} v={v} editable={can('products.edit')} />)}</div></td>
                  <td className={`num ${p.stock === 0 ? 'danger w6' : p.state === 'low_stock' ? 'warn w6' : ''}`}>{p.stock}</td>
                  <td className="muted">{p.delivery_label}</td>
                  <td><div className="col g6" style={{ alignItems: 'flex-start' }}>
                    <span className={`pill ${{ live: 'green', sold_out: 'red', low_stock: 'warn', draft: 'latte' }[p.state]}`}>{{ live: 'Live', sold_out: 'Out of stock', low_stock: 'Low stock', draft: 'Draft' }[p.state]}</span>
                    {can('products.edit') && p.state !== 'draft' && <StockToggle p={p} onDone={reload} />}
                  </div></td>
                  <td><Link to={`/admin/products/${p.id}`} aria-label="Edit"><Pencil size={16} className="muted" /></Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

/** Change a unit's price in place: one price, or a market range for perishables (₦5,000 – ₦7,000). */
function QuickPrice({ v, editable }) {
  const [edit, setEdit] = useState(false);
  const [cur, setCur] = useState(v);
  const [f, setF] = useState({ price: String(v.price), price_max: v.price_max ? String(v.price_max) : '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const label = `${cur.measure} · ${cur.price_max ? `${naira(cur.price)} – ${naira(cur.price_max)}` : naira(cur.price)}`;
  if (!editable) return <span className="t13">{label}</span>;
  if (!edit) return <button className="t13 w6 coffee row g6" style={{ textAlign: 'left' }} onClick={() => setEdit(true)} title="Change price">{label}<Pencil size={12} className="muted" /></button>;
  const save = async (e) => {
    e.preventDefault(); setBusy(true); setErr(null);
    try {
      const r = await api(`/admin/variants/${v.id}/price`, { method: 'POST', body: { price: Number(f.price), price_max: f.price_max ? Number(f.price_max) : null } });
      setCur({ ...cur, price: r.price, price_max: r.price_max }); setEdit(false);
    } catch (x) { setErr(x.message); } finally { setBusy(false); }
  };
  return (
    <form className="col g4" onSubmit={save}>
      <span className="t12 muted">{cur.measure}</span>
      <span className="row g6">
        <input className="qp" inputMode="numeric" aria-label="Price" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value.replace(/\D/g, '') })} autoFocus style={{ width: 84 }} />
        <span className="muted">–</span>
        <input className="qp" inputMode="numeric" aria-label="Top of range (optional)" placeholder="max" value={f.price_max} onChange={(e) => setF({ ...f, price_max: e.target.value.replace(/\D/g, '') })} style={{ width: 84 }} />
        <button className="btn sm primary" disabled={busy}>{busy ? <Spinner /> : 'Save'}</button>
        <button type="button" className="btn sm ghost" onClick={() => setEdit(false)}>×</button>
      </span>
      {err && <span className="t12 danger">{err}</span>}
    </form>
  );
}

/** One click: out of stock / back in stock. */
function StockToggle({ p, onDone }) {
  const [busy, setBusy] = useState(false);
  const out = p.stock === 0;
  const go = async () => {
    setBusy(true);
    try { await api(`/admin/products/${p.id}/stock`, { method: 'POST', body: { in_stock: out } }); onDone(); } finally { setBusy(false); }
  };
  return <button className={`btn sm ${out ? 'soft' : 'ghost'}`} disabled={busy} onClick={go}>{busy ? <Spinner /> : out ? 'Back in stock' : 'Mark out of stock'}</button>;
}

/* ================= Add / edit product (A03) ================= */
/** Same limit as the server (AdminController::MAX_PHOTOS). */
const MAX_PHOTOS = 8;

const blank = { name: '', stall_id: '', category_id: '', description: '', origin: '', ships_from: '', delivery_min: 1, delivery_max: 2, status: 'live', group_key: '', tags: '', low_stock_at: 10, featured: false, allow_swap: true, delivery_zones: ['Lagos'], variants: [{ measure: '', price: '', price_max: '', stock: '', bulk_price: '' }], images: [] };
const ZONES = ['Lagos']; // states we deliver to (server: Locations::SERVED)

export function ProductEdit() {
  const { id } = useParams();
  const nav = useNavigate();
  const meta = useApi('/admin/products');
  const existing = useApi(id ? `/admin/products/${id}` : null);
  const [f, setF] = useState(id ? null : blank);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [saved, setSaved] = useState(false);
  const [lib, setLib] = useState(false);

  useEffect(() => {
    const p = existing.data?.product;
    if (!p) return;
    setF({ ...blank, ...p, category_id: p.category_id || '', featured: !!+p.featured, allow_swap: !!+p.allow_swap,
      delivery_zones: (p.delivery_zones || '').split(',').filter(Boolean),
      variants: p.variants.map((v) => ({ id: v.id, measure: v.measure, price: v.price, price_max: v.price_max || '', stock: v.stock, bulk_price: v.bulk_price || '' })),
      images: p.images.map((i) => ({ path: i.path, url: i.url })) });
  }, [existing.data]);

  const stalls = meta.data?.stalls || [];
  const cats = meta.data?.categories || [];
  const stallName = useMemo(() => stalls.find((s) => String(s.id) === String(f?.stall_id)), [stalls, f?.stall_id]);
  // A vendor sells one kind of thing: the category comes from the vendor.
  const vendorCat = stallName?.category_id ? cats.find((c) => String(c.id) === String(stallName.category_id)) : null;
  const catNow = vendorCat || cats.find((c) => String(c.id) === String(f?.category_id));
  if (!f || !meta.data) return <PageLoader />;
  const set = (k) => (e) => { setF({ ...f, [k]: e.target.value }); setErrors({ ...errors, [k]: null }); };
  const setVar = (i, k, v) => setF({ ...f, variants: f.variants.map((x, j) => (j === i ? { ...x, [k]: v } : x)) });

  const room = MAX_PHOTOS - f.images.length;
  const upload = async (picked) => {
    const files = picked.filter((file) => /^image\/(jpeg|png|webp)$/.test(file.type));
    if (files.length < picked.length) setError('Only JPG, PNG or WebP photos can be added.');
    const tooBig = files.filter((file) => file.size > 5 * 1024 * 1024);
    if (tooBig.length) setError(`${tooBig.map((x) => x.name).join(', ')} ${tooBig.length > 1 ? 'are' : 'is'} over 5MB. Use a smaller photo.`);
    const ok = files.filter((file) => file.size <= 5 * 1024 * 1024).slice(0, Math.max(0, room));
    if (files.length - tooBig.length > room) setError(`A product can have up to ${MAX_PHOTOS} photos.`);
    if (!ok.length) return;
    setUploading(true);
    const results = await Promise.allSettled(ok.map((file) => { const form = new FormData(); form.append('file', file); return api('/admin/uploads', { method: 'POST', form }); }));
    const added = results.filter((r) => r.status === 'fulfilled').map((r) => r.value);
    const failed = results.find((r) => r.status === 'rejected');
    if (failed) setError(failed.reason?.message || 'A photo didn’t upload. Try again.');
    setF((x) => ({ ...x, images: [...x.images, ...added].slice(0, MAX_PHOTOS) }));
    setUploading(false);
  };
  const movePhoto = (i, to) => setF((x) => {
    const images = [...x.images];
    const [it] = images.splice(i, 1);
    images.splice(Math.max(0, Math.min(images.length, to)), 0, it);
    return { ...x, images };
  });

  const save = async (status) => {
    setBusy(true); setError(null); setErrors({});
    const body = { ...f, status, images: f.images.map((i) => i.path), variants: f.variants.filter((v) => v.measure) };
    try {
      const r = await api(id ? `/admin/products/${id}` : '/admin/products', { method: id ? 'PUT' : 'POST', body });
      nav(`/admin/products/${r.product.id}`, { replace: true });
      setF((x) => ({ ...x, status }));
      setError(null); setBusy(false); setSaved(true); setTimeout(() => setSaved(false), 2500);
    } catch (e) { setError(e.message); setErrors(e.errors || {}); setBusy(false); }
  };
  const remove = async () => {
    if (!window.confirm('Delete this product? If it has orders it will be hidden instead.')) return;
    await api(`/admin/products/${id}`, { method: 'DELETE' }); nav('/admin/products');
  };

  return (
    <>
      <div className="ahead">
        <Link to="/admin/products" className="ibtn" aria-label="Back"><ArrowLeft size={20} /></Link>
        <div className="col g4 grow"><h1>{id ? 'Edit product' : 'Add product'}</h1><span className="t14 muted">Products / {id ? f.name : 'New'}</span></div>
        {id && <button className="btn danger sm" onClick={remove}><Trash2 size={16} />Delete</button>}
        <button className="btn outline sm" disabled={busy} onClick={() => save('draft')}>Save draft</button>
        <button className="btn primary sm" disabled={busy} onClick={() => save('live')}>{busy && <Spinner />}Publish product</button>
      </div>
      {error && <div className="form-error">{error}</div>}
      {saved && <div className="form-note">Saved. {f.status === 'live' ? 'It is live in the shop.' : 'It is saved as a draft.'}</div>}
      <div className="split">
        <div className="col g20">
          <div className="kpi g14">
            <b className="t16">Photos</b>
            <span className="t12 muted">Real photos only: the vendor’s actual goods. A product needs at least one photo before it goes on sale.</span>
            {errors.images && <span className="ferr">{errors.images}</span>}
            {room > 0 && <button type="button" className="btn soft sm" style={{ alignSelf: 'flex-start' }} onClick={() => setLib(true)}><ImagePlus size={16} />Choose from photo library</button>}
            <PhotoLibraryPicker open={lib} onClose={() => setLib(false)} category={catNow?.slug} onPick={(p) => { setF((x) => (x.images.some((i) => i.path === p.path) ? x : { ...x, images: [...x.images, { path: p.path, url: p.url }] })); setErrors((e) => ({ ...e, images: null })); setLib(false); }} />
            <div className="imgs">
              {room > 0 && (
                <label className={`drop ${uploading ? 'busy' : ''}`} style={{ flex: '1 1 220px' }}
                  onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); upload([...e.dataTransfer.files]); }}>
                  <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" disabled={uploading}
                    onChange={(e) => { upload([...e.target.files]); e.target.value = ''; }} />
                  {uploading ? <Spinner dark /> : <ImagePlus size={26} className="coffee" />}
                  <b className="t14">{uploading ? 'Uploading…' : 'Add photos'}</b>
                  <span className="t12 muted">Choose several at once or drop them here. JPG, PNG or WebP up to 5MB. {f.images.length}/{MAX_PHOTOS} added.</span>
                </label>
              )}
              {f.images.map((img, i) => (
                <div key={img.path} className="it photo-it">
                  <img decoding="async" loading="lazy" className="thumb" src={img.url} alt={`Photo ${i + 1}`} style={{ width: 120, height: 120, borderRadius: 14 }} />
                  {i === 0 && <span className="pill dark" style={{ position: 'absolute', left: 8, top: 8, fontSize: 10 }}>COVER</span>}
                  <button type="button" className="round" aria-label={`Remove photo ${i + 1}`} onClick={() => setF((x) => ({ ...x, images: x.images.filter((_, j) => j !== i) }))}><X size={14} /></button>
                  <div className="photo-tools">
                    <button type="button" aria-label={`Move photo ${i + 1} left`} disabled={i === 0} onClick={() => movePhoto(i, i - 1)}><ChevronLeft size={14} /></button>
                    {i > 0 && <button type="button" className="t12 w6" onClick={() => movePhoto(i, 0)}>Cover</button>}
                    <button type="button" aria-label={`Move photo ${i + 1} right`} disabled={i === f.images.length - 1} onClick={() => movePhoto(i, i + 1)}><ChevronRight size={14} /></button>
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="kpi g14">
            <b className="t16">Product details</b>
            <Field label="Sold by (vendor)" error={errors.stall_id}><select value={f.stall_id} onChange={(e) => { const s = stalls.find((x) => String(x.id) === e.target.value); setF({ ...f, stall_id: e.target.value, ships_from: f.ships_from || '', ...(s?.category_id ? { category_id: s.category_id } : {}) }); }}><option value="">Choose a vendor…</option>{stalls.map((s) => <option key={s.id} value={s.id}>{s.name}{s.category_id && cats.find((c) => c.id === s.category_id) ? ` · ${cats.find((c) => c.id === s.category_id).name}` : ''}{+s.active ? '' : ' (paused)'}</option>)}</select></Field>
            <Field label="Product name" name="name" value={f.name} onChange={set('name')} error={errors.name} list="type-names" placeholder={catNow?.types?.[0] ? `e.g. ${catNow.types[0]}` : 'Choose the vendor first'} />
            <datalist id="type-names">{(catNow?.types || []).map((t) => <option key={t} value={t} />)}</datalist>
            {catNow?.types?.length > 0 && (
              <div className="row g6" style={{ flexWrap: 'wrap', marginTop: -6 }}>
                {catNow.types.map((t) => <button type="button" key={t} className={`chip sm ${f.name === t ? 'on' : ''}`} onClick={() => setF({ ...f, name: t })}>{t}</button>)}
              </div>
            )}
            <Field label="Description"><textarea value={f.description || ''} onChange={set('description')} placeholder="What makes it good? Where is it from? What is it best for?" /></Field>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 14 }}>
              {vendorCat
                ? <Field label="Category (from the vendor)" name="cat-locked" value={vendorCat.name} readOnly disabled />
                : <Field label="Category" error={errors.category_id}><select value={f.category_id} onChange={set('category_id')}><option value="">Choose…</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>}
            </div>
            <details className="more">
              <summary>More options (optional)</summary>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 14, marginTop: 12 }}>
              <Field label="Origin" name="origin" value={f.origin || ''} onChange={set('origin')} placeholder="e.g. Kano" />
              <Field label="Search tags" name="tags" value={f.tags || ''} onChange={set('tags')} placeholder="beans, oloyin" />
              <Field label="Compare group" name="group_key" value={f.group_key || ''} onChange={set('group_key')} placeholder="e.g. palm-oil-5l" />
                <Field label="Ships from" name="ships_from" value={f.ships_from || ''} onChange={set('ships_from')} placeholder={stallName ? `${stallName.name}` : 'Market, city'} />
                <Field label="Low-stock alert at (units)" type="number" name="low_stock_at" value={f.low_stock_at} onChange={set('low_stock_at')} />
              </div>
              <button type="button" className="row between t14" style={{ textAlign: 'left', gap: 12, width: '100%', marginTop: 12 }} onClick={() => setF({ ...f, allow_swap: !f.allow_swap })}><span>If sold out, let another vendor fill the order</span><span className={`toggle ${f.allow_swap ? 'on' : ''}`} /></button>
              <span className="t12 muted">Compare group: products with the same group show side by side, e.g. palm-oil-5l.</span>
            </details>
          </div>
          <div className="kpi g14">
            <b className="t16">Prices &amp; measures</b>
            {errors.variants && <span className="ferr">{errors.variants}</span>}
            <div className="tablewrap" style={{ border: 0 }}>
              <table className="units-table">
                <thead><tr><th>Unit</th><th>Price (₦)</th><th>Up to (₦) <span className="muted w4">optional</span></th><th>In stock</th><th>Bulk price <span className="muted w4">10+</span></th><th /></tr></thead>
                <tbody>
                  {f.variants.map((v, i) => (
                    <tr key={i}>
                      {['measure', 'price', 'price_max', 'stock', 'bulk_price'].map((k) => (
                        <td key={k}><div className="input" style={{ minHeight: 40 }}><input value={v[k]} onChange={(e) => setVar(i, k, k === 'measure' ? e.target.value : e.target.value.replace(/[^\d]/g, ''))} inputMode={k === 'measure' ? 'text' : 'numeric'} list={k === 'measure' ? 'unit-names' : undefined} placeholder={k === 'measure' ? 'Choose: Paint bucket, Half bag…' : k === 'price_max' ? 'optional' : ''} style={{ minHeight: 38, fontSize: 14 }} /></div></td>
                      ))}
                      <td><button aria-label="Remove measure" onClick={() => setF({ ...f, variants: f.variants.filter((_, j) => j !== i) })}><X size={16} className="muted" /></button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <datalist id="unit-names">{(meta.data.units || []).map((u) => <option key={u} value={u} />)}</datalist>
            <button className="t14 w6 leaf" style={{ textAlign: 'left' }} onClick={() => setF({ ...f, variants: [...f.variants, { measure: '', price: '', price_max: '', stock: '', bulk_price: '' }] })}>+ Add measure</button>
          </div>
        </div>
        <div className="col g20">
          <div className="kpi g14">
            <b className="t16">Delivery</b>
            <div className="row g14">
              <div className="grow"><Field label="Days to deliver (min)" type="number" min="0" name="delivery_min" value={f.delivery_min} onChange={set('delivery_min')} error={errors.delivery_min} /></div>
              <div className="grow"><Field label="Days to deliver (max)" type="number" min="0" name="delivery_max" value={f.delivery_max} onChange={set('delivery_max')} error={errors.delivery_max} /></div>
            </div>
            <span className="t12 muted">0 days = same day.</span>
            {ZONES.length > 1 && <span className="t13 muted">Delivers to</span>}
            {ZONES.length > 1 && <div className="chips wrap">{ZONES.map((z) => { const on = f.delivery_zones.includes(z); return <button key={z} className={`chip ${on ? 'on' : ''}`} onClick={() => setF({ ...f, delivery_zones: on ? f.delivery_zones.filter((x) => x !== z) : [...f.delivery_zones, z] })}>{z}</button>; })}</div>}
          </div>
          <div className="kpi g14">
            <b className="t16">Visibility</b>
            {[['featured', 'Show on the home page']].map(([k, l]) => (
              <button key={k} className="row between t14" style={{ textAlign: 'left', gap: 12 }} onClick={() => setF({ ...f, [k]: !f[k] })}><span>{l}</span><span className={`toggle ${f[k] ? 'on' : ''}`} /></button>
            ))}
            <span className="t13 muted">Status: <b className={f.status === 'live' ? 'leaf' : 'warn'}>{f.status === 'live' ? 'Live in the shop' : 'Draft (hidden)'}</b></span>
          </div>
        </div>
      </div>
    </>
  );
}

/* ================= Orders & dispatch (A04) ================= */
const ORDER_FILTERS = [
  ['', 'All'], ['paid', 'New'], ['packing', 'Buying'], ['awaiting_rider', 'Needs rider'], ['on_the_way', 'On Delivery'],
  ['delivered', 'Delivered'], ['pending_payment', 'Unpaid'], ['issues', 'Issues'],
];
const ORDER_EMPTY = {
  '': ['No orders yet', 'Paid orders appear here straight away, and this page checks for new ones every 30 seconds.'],
  paid: ['No new orders', 'Nothing waiting. New paid orders land here first.'],
  packing: ['Nothing being bought', 'Orders move here when you press “Start buying”.'],
  awaiting_rider: ['No orders waiting for a rider', 'Bought orders wait here until you assign a rider.'],
  on_the_way: ['Nothing on the road', 'Orders with a rider show here until the customer gives their delivery code.'],
  delivered: ['No delivered orders yet', 'Completed deliveries are kept here.'],
  pending_payment: ['No unpaid orders', 'Customers who started checkout but haven’t paid show here.'],
  issues: ['No open issues', 'Orders with an open support ticket show here.'],
};

export function AdminOrders() {
  const [params, setParams] = useSearchParams();
  const status = params.get('status') || '';
  const q = params.get('q') || '';
  const open = Number(params.get('open')) || null;
  const [search, setSearch] = useState(q);
  const [checked, setChecked] = useState(() => new Date());
  const qs = new URLSearchParams(); if (status) qs.set('status', status); if (q) qs.set('q', q);
  const { data, error, reload } = useApi(`/admin/orders${qs.toString() ? `?${qs}` : ''}`);
  const setParam = (k, v, keepOpen = true) => { const n = new URLSearchParams(params); v ? n.set(k, v) : n.delete(k); if (!keepOpen) n.delete('open'); setParams(n, { replace: true }); };
  const setOpen = (id) => setParam('open', id);
  const refresh = () => { reload(); setChecked(new Date()); };

  // New orders arrive while the page is open: check every 30 seconds while the tab is visible.
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === 'visible') refresh(); }, 30000);
    return () => clearInterval(t);
  }, [status, q]); // eslint-disable-line react-hooks/exhaustive-deps
  // Search as you type (short pause so it doesn't fire on every key).
  useEffect(() => { if (search === q) return undefined; const t = setTimeout(() => setParam('q', search.trim(), false), 350); return () => clearTimeout(t); }, [search]); // eslint-disable-line react-hooks/exhaustive-deps

  const c = data?.counts || {};
  const t = data?.today || {};
  const waiting = (c.paid || 0) + (c.awaiting_rider || 0);
  useEffect(() => { const old = document.title; document.title = waiting ? `(${waiting}) Orders · Foodstuff admin` : 'Orders · Foodstuff admin'; return () => { document.title = old; }; }, [waiting]);
  const [emptyTitle, emptyText] = q ? ['No orders match', `Nothing found for “${q}”. Try the order number, the customer’s name or phone.`] : ORDER_EMPTY[status] || ORDER_EMPTY[''];

  return (
    <>
      <Head title="Orders & dispatch" sub="New → Buying → On Delivery → Delivered."
        right={(
          <div className="row g8 wrap">
            <label className="input osearch"><Search size={17} /><input aria-label="Search orders" placeholder="Order no., name or phone" value={search} onChange={(e) => setSearch(e.target.value)} />{search && <button type="button" aria-label="Clear search" onClick={() => setSearch('')}><X size={16} /></button>}</label>
            <button className="btn ghost sm" onClick={refresh} title="Check for new orders"><RefreshCw size={15} />Refresh</button>
            <span className="t12 muted nowrap">Updated {checked.toLocaleTimeString('en-NG', { hour: 'numeric', minute: '2-digit' }).toLowerCase().replace(/\s/g, '')}</span>
          </div>
        )} />

      <div className="ostats">
        <button className={`ostat ${waiting ? 'hot' : ''}`} onClick={() => setParam('status', c.paid ? 'paid' : 'awaiting_rider', false)}>
          <span className="t13 w6">Needs action</span><b>{waiting}</b><span className="t12">{c.paid || 0} new · {c.awaiting_rider || 0} need a rider</span>
        </button>
        <button className="ostat" onClick={() => setParam('status', 'packing', false)}><span className="t13 w6">Buying now</span><b>{c.packing || 0}</b><span className="t12">at the market</span></button>
        <button className="ostat" onClick={() => setParam('status', 'on_the_way', false)}><span className="t13 w6">On the road</span><b>{c.on_the_way || 0}</b><span className="t12">with riders</span></button>
        <div className="ostat"><span className="t13 w6">Today</span><b>{naira(t.sales || 0)}</b><span className="t12">{t.orders || 0} paid · {t.delivered || 0} delivered</span></div>
      </div>

      <div className="chips ochips" role="tablist" aria-label="Filter orders">
        {ORDER_FILTERS.map(([k, l]) => {
          const n = k === '' ? null : (c[k] || 0);
          return (
            <button key={k} role="tab" aria-selected={status === k} className={`chip ${status === k ? 'on' : ''}`} onClick={() => setParam('status', k, false)}>
              {l}{n !== null && <span className={`n ${n && ['paid', 'awaiting_rider', 'issues'].includes(k) ? 'alert' : ''}`}>{n}</span>}
            </button>
          );
        })}
      </div>
      <ErrorBox error={error} retry={reload} />
      <div className="split">
        <div className="tablewrap">{data ? (data.orders.length ? <OrderTable orders={data.orders} selected={open} onSelect={setOpen} /> : <Empty icon={q ? Search : Ticket} title={emptyTitle} text={emptyText} />) : <PageLoader />}</div>
        {open ? <OrderPanel id={open} onChange={refresh} onClose={() => setOpen(null)} /> : (
          <div className="kpi g12 oguide">
            <b className="t15">How an order moves</b>
            {[['New', 'Paid by the customer. Press “Start buying”.'], ['Buying', 'Buy the items at the market, then press “Bought”.'],
              ['Needs rider', 'Pick a free rider and assign them. The customer is told who’s coming.'],
              ['On Delivery', 'Ask the customer for their 4-digit code to mark it delivered.']].map(([h, d], i) => (
              <div key={h} className="row g10" style={{ alignItems: 'flex-start' }}><span className="ostep">{i + 1}</span><span className="col g2"><b className="t14">{h}</b><span className="t13 muted lh">{d}</span></span></div>
            ))}
            <span className="t12 muted lh">Click any order to open it here.</span>
          </div>
        )}
      </div>
    </>
  );
}

function OrderPanel({ id, onChange, onClose }) {
  const { data, error, setData } = useApi(`/admin/orders/${id}`);
  const [rider, setRider] = useState(null);
  const [dispatch, setDispatch] = useState('');
  const [code, setCode] = useState('');
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  useEffect(() => { if (data) { setRider(data.order.rider_id || data.riders.find((r) => !r.busy)?.id || null); setDispatch(data.order.dispatch_no || data.next_dispatch_no); } }, [data?.order.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (error) return <ErrorBox error={error} />;
  if (!data) return <div className="kpi"><PageLoader /></div>;
  const o = data.order;
  const act = async (path, body) => {
    setBusy(true); setErr(null);
    try { const r = await api(`/admin/orders/${id}/${path}`, { method: 'POST', body }); setData(r); onChange(); } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  const paid = o.payment_status === 'paid';
  return (
    <div className="kpi g14" style={{ position: 'sticky', top: 20 }}>
      <div className="row between"><b className="t18">#{o.ref}</b><span className="row g8"><span className={`pill ${statusPill(o.status)}`}>{o.status_label}</span><button aria-label="Close" onClick={onClose}><X size={18} /></button></span></div>
      <ContactBlock o={o} onReveal={(reason) => act('reveal', { reason })} busy={busy} />
      <span className="t13 muted lh">{o.delivery_slot} · If sold out: <b>{{ swap: 'swap store', refund: 'refund', call: 'call first' }[o.substitution]}</b></span>
      <div className="divider" />
      {o.groups.map((g) => (
        <div key={g.stall.id} className="col g6">
          <span className="row g8 t13 w6 coffee"><img decoding="async" loading="lazy" className="av" src={g.stall.image} alt="" style={{ width: 22, height: 22 }} />{g.stall.name}</span>
          {g.items.map((it, i) => <span key={i} className="t13">{it.qty} × {it.name} <span className="muted">({it.measure})</span></span>)}
        </div>
      ))}
      <div className="row between"><span className="muted t14">Total</span><b>{naira(o.total)} · {paid ? <span className="leaf">Paid</span> : <span className="danger">Unpaid</span>}</b></div>
      {data.can_dispatch && paid && o.status !== 'delivered' && o.status !== 'cancelled' && (
        <>
          <div className="divider" />
          {['paid'].includes(o.status) && <button className="btn soft block" disabled={busy} onClick={() => act('status', { status: 'packing' })}>Start buying</button>}
          {o.status === 'packing' && <button className="btn soft block" disabled={busy} onClick={() => act('status', { status: 'awaiting_rider' })}>Bought — ready for delivery</button>}
          {o.status !== 'on_the_way' && (
            <>
              <b className="t14">Assign a rider (moves it to On Delivery)</b>
              {data.riders.map((r) => (
                <button key={r.id} className={`option ${rider === r.id ? 'on' : ''}`} onClick={() => setRider(r.id)}>
                  <span className={`radio ${rider === r.id ? 'on' : ''}`} />
                  <span style={{ width: 34, height: 34, borderRadius: '50%', background: 'var(--latte)', color: 'var(--brown)', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}><Bike size={16} /></span>
                  <span className="col grow"><b className="t14">{r.name}</b><span className="t12 muted">{r.bike_plate} · {r.city} · ★ {r.rating}</span></span>
                  <span className={`t12 w6 ${r.busy ? 'warn' : 'leaf'}`}>{r.busy ? 'On a trip' : 'Free'}</span>
                </button>
              ))}
              <Field label="Dispatch number" icon={Ticket} value={dispatch} onChange={(e) => setDispatch(e.target.value)} />
              <button className="btn primary block" disabled={busy || !rider} onClick={() => act('assign', { rider_id: rider, dispatch_no: dispatch })}>{busy && <Spinner />}Assign rider &amp; notify customer</button>
              <span className="t12 muted lh">The customer gets an email and a phone notification with the rider’s name, phone, WhatsApp, bike number and dispatch number. The rider gets an email and the delivery in the rider app.</span>
            </>
          )}
          {o.status === 'on_the_way' && (
            <>
              <div className="notice"><Bike size={18} /><span className="t13 grow">{o.rider?.name} · {o.rider?.bike_plate} · <b>{o.dispatch_no}</b></span></div>
              {o.rider && <ContactButtons phone={o.rider.phone} whatsapp={o.rider.whatsapp_link} label="rider" />}
              {o.code_locked
                ? <div className="form-error">Locked after too many wrong codes. Call the customer to confirm they got it.</div>
                : (
                  <form className="col g8" onSubmit={(e) => { e.preventDefault(); act('status', { status: 'delivered', code }); }}>
                    <Field label="Customer’s 4-digit delivery code" name="delivery-code" inputMode="numeric" autoComplete="off" maxLength={4} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="Ask the customer" />
                    <button className="btn green block" disabled={busy || code.length !== 4}>Mark as delivered</button>
                    <span className="t12 muted lh">Only the customer has this code. 5 wrong codes lock the order.</span>
                  </form>
                )}
              {user.role === 'admin' && (
                <button className="btn ghost sm" disabled={busy} onClick={() => { const r = window.prompt('Mark delivered WITHOUT the code. Why? (saved in the activity log)'); if (r) act('status', { status: 'delivered', override_reason: r }); }}>Admin: delivered without code…</button>
              )}
            </>
          )}
          <button className="btn ghost" disabled={busy} onClick={() => window.confirm(o.guest ? 'Cancel this order and refund the customer’s card through Paystack?' : 'Cancel this order and refund the customer’s wallet?') && act('status', { status: 'cancelled' })}>{o.guest ? 'Cancel & refund to card' : 'Cancel & refund to wallet'}</button>
        </>
      )}
      {err && <div className="form-error">{err}</div>}
      <div className="divider" />
      <b className="t14">History</b>
      {o.events.map((e, i) => <span key={i} className="t12 muted">{clock(e.at)} {dateLabel(e.at)} — <b className="coffee">{e.label}</b>{e.note ? ` · ${e.note}` : ''}</span>)}
    </div>
  );
}

/**
 * The customer's contact details. Dispatch and admins see them while the order is being delivered;
 * otherwise they're hidden, and showing them needs a reason (written to the activity log).
 */
function ContactBlock({ o, onReveal, busy }) {
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState('');
  const a = o.address;
  return (
    <div className="col g8">
      <span className="t13 muted lh">
        <b className="coffee">{o.customer?.name}</b> · {o.customer?.phone}
        {a.for_other && <><br /><b className="coffee">Receiver: {a.recipient} · {a.phone}</b> (ordered for someone else)</>}
        <br />{a.line}{a.area ? `, ${a.area}` : ''}, {a.city}{a.state ? `, ${a.state}` : ''}{a.landmark ? ` · ${a.landmark}` : ''}
        {a.instructions && <><br /><b className="coffee">Rider note:</b> {a.instructions}</>}
      </span>
      {!o.contact_hidden && (
        <div className="row g8 wrap">
          <ContactButtons phone={a.phone} whatsapp={a.whatsapp_link} label="customer" />
          {a.map_link && <a className="btn soft sm" href={a.map_link} target="_blank" rel="noreferrer"><MapPin size={15} />Directions</a>}
        </div>
      )}
      {o.contact_hidden && (
        <div className="notice col g8" style={{ alignItems: 'stretch' }}>
          <span className="t12 row g6"><Lock size={14} />Phone and house are hidden to protect the customer.{o.can_reveal ? ' You can show them for a reason; it is logged.' : ''}</span>
          {o.can_reveal && !asking && <button className="btn soft sm" onClick={() => setAsking(true)}>Show contact details</button>}
          {asking && (
            <form className="col g8" onSubmit={(e) => { e.preventDefault(); onReveal(reason); }}>
              <Field label="Why do you need them?" name="reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Customer asked us to call back about a refund" />
              <button className="btn primary sm" disabled={busy || reason.trim().length < 3}>Show</button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}

/* ================= Support tickets (A05) ================= */
export function AdminTickets() {
  const [params, setParams] = useSearchParams();
  const open = Number(params.get('open')) || null;
  const [filter, setFilter] = useState('');
  const { data, error, reload } = useApi(`/admin/tickets${filter ? `?status=${filter}` : ''}`);
  useEffect(() => { if (!open && data?.tickets[0]) setParams({ open: data.tickets[0].id }, { replace: true }); }, [data]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <Head title="Support tickets" sub={data ? `${data.tickets.filter((t) => t.status !== 'resolved').length} open` : ''} />
      <div className="chips">{[['', 'All'], ['open', 'Open'], ['in_review', 'In review'], ['waiting', 'Waiting'], ['resolved', 'Resolved']].map(([k, l]) => <button key={k} className={`chip ${filter === k ? 'on' : ''}`} onClick={() => setFilter(k)}>{l}</button>)}</div>
      <ErrorBox error={error} retry={reload} />
      <div className="split t">
        <div className="kpi" style={{ padding: 8, gap: 0 }}>
          {data && !data.tickets.length && <Empty icon={Ticket} title="No tickets" />}
          {data?.tickets.map((t) => (
            <button key={t.id} className="col g6" style={{ padding: 14, borderRadius: 14, textAlign: 'left', background: open === t.id ? 'var(--latte)' : 'transparent', borderBottom: open === t.id ? 0 : '1px solid var(--line)' }} onClick={() => setParams({ open: t.id }, { replace: true })}>
              <div className="row between"><b className="t13 coffee">#{t.ref}</b><span className="t12 muted">{timeAgo(t.updated_at)}</span></div>
              <b className="t14">{t.subject}</b>
              <div className="row between"><span className="t12 muted">{t.customer}</span><span className={`pill ${ticketPill(t.status)}`}>{t.status_label}</span></div>
            </button>
          ))}
        </div>
        {open ? <TicketPanel id={open} onChange={reload} /> : <div className="kpi muted">Choose a ticket.</div>}
      </div>
    </>
  );
}

function TicketPanel({ id, onChange }) {
  const { data, error, setData } = useApi(`/admin/tickets/${id}`);
  const [msg, setMsg] = useState('');
  const [refund, setRefund] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  if (error) return <ErrorBox error={error} />;
  if (!data) return <div className="kpi"><PageLoader /></div>;
  const t = data.ticket;
  const post = async (path, body) => {
    setBusy(true); setErr(null);
    try { const r = await api(`/admin/tickets/${id}/${path}`, { method: 'POST', body }); setData(r); onChange(); setMsg(''); setRefund(''); } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  return (
    <div className="kpi g14">
      <div className="row between wrap g10">
        <div className="col"><b className="t18">#{t.ref} · {t.subject}</b><span className="t13 muted">{t.order_ref ? `Order #${t.order_ref}${t.order_total ? ` (${naira(t.order_total)})` : ''} · ` : ''}{t.customer} · {t.customer_phone}</span></div>
        <span className={`pill ${ticketPill(t.status)}`}>{t.status_label}</span>
      </div>
      <div className="divider" />
      <div className="col g10">
        {t.messages.map((m) => (
          <div key={m.id} className={`bubble ${m.is_staff ? 'out' : 'in'}`}>
            {m.body}
            {m.image && <a href={m.image} target="_blank" rel="noreferrer"><img decoding="async" loading="lazy" src={m.image} alt="Customer photo" /></a>}
            <div className="meta">{m.author} · {clock(m.created_at)}</div>
          </div>
        ))}
      </div>
      <form className="row g10" onSubmit={(e) => { e.preventDefault(); if (msg.trim()) post('messages', { message: msg }); }}>
        <div className="input grow"><input value={msg} onChange={(e) => setMsg(e.target.value)} placeholder={`Reply to ${t.customer.split(' ')[0]}…`} /></div>
        <button className="btn primary sm" disabled={busy || !msg.trim()}><Send size={16} />Send</button>
      </form>
      {t.status !== 'resolved' && (
        <div className="row g10 wrap">
          {t.order_id && <div className="input" style={{ minHeight: 40, width: 170 }}><span>₦</span><input value={refund} onChange={(e) => setRefund(e.target.value.replace(/\D/g, ''))} placeholder="Refund amount" inputMode="numeric" style={{ minHeight: 38, fontSize: 14 }} /></div>}
          <button className="btn green sm" disabled={busy} onClick={() => post('resolve', { refund: Number(refund) || 0 })}>{refund ? `Refund ${naira(refund)} & resolve` : 'Mark resolved'}</button>
        </div>
      )}
      {err && <div className="form-error">{err}</div>}
      <span className="t13 muted">Assigned to: <b className="coffee">{t.assignee || 'Nobody yet'}</b></span>
    </div>
  );
}

/* ================= Reference lists ================= */
const STORE_BLANK = { name: '', short_name: '', category_id: '', market: '', city: 'Lagos', specialties: '', hours: 'Mon–Sat, 7am – 6pm', story: '', rating: '5.0', delivery_min: 1, delivery_max: 2, active: true, image: '' };

export function AdminStalls() {
  const { can } = useAuth();
  const { data, error, setData, reload } = useApi('/admin/stalls');
  const [form, setForm] = useState(null); // null = closed, {} = new, {id...} = edit
  const [note, setNote] = useState(null);
  const remove = async (s) => { setNote(null); try { const m = await confirmDelete(`/admin/stalls/${s.id}`, s.name); if (m) { setNote(m); reload(); } } catch (x) { setNote(x.message); } };
  const live = data?.stalls.filter((s) => s.active).length || 0;
  return (
    <>
      <Head title="Vendors" sub={data ? `${live} vendor${live === 1 ? '' : 's'}${live < 20 ? ` · ${20 - live} more to reach 20 at launch` : ''}. Each vendor sells one thing.` : 'The vendors customers buy from.'}
        right={can('products.edit') && <button className="btn primary sm" onClick={() => setForm({ ...STORE_BLANK })}><Plus size={16} />Add vendor</button>} />
      <ErrorBox error={error} />
      {note && <div className="form-note">{note}</div>}
      {form && <StoreForm categories={data?.categories || []} initial={form} onClose={() => setForm(null)} onSaved={(d) => { setData(d); setForm(null); }} />}
      <div className="tablewrap">{!data ? <PageLoader /> : (
        <table className="stack"><thead><tr><th>Code</th><th>Vendor</th><th>Sells</th><th>Market</th><th>Quality rating</th><th>Delivery</th><th className="num">Products</th><th /></tr></thead>
          <tbody>{data.stalls.map((s) => (
            <tr key={s.id} style={{ opacity: s.active ? 1 : .5 }}>
              <td className="w6 nowrap">{s.code}</td>
              <td><Link to={`/stall/${s.slug}`} className="row g10"><img decoding="async" loading="lazy" className="av" src={s.image} alt="" style={{ width: 36, height: 36 }} /><b>{s.name}</b></Link></td>
              <td>{s.category_id ? (data.categories.find((c) => +c.id === s.category_id)?.name || '—') : <span className="danger t13 w6">Choose</span>}</td>
              <td className="muted">{s.market}, {s.city}</td><td>★ {s.rating} <span className="muted">({s.reviews_count})</span></td><td data-l="Delivery">{s.delivery_label}</td><td className="num" data-l="Products">{s.products_count}</td>
              <td>{can('products.edit') && <span className="row g4 nowrap"><button aria-label="Edit store" onClick={() => setForm({ ...STORE_BLANK, ...s, specialties: s.specialties_text || '', story: s.story || '', hours: s.hours || '', rating: String(s.rating), image: s.image_path || '', image_url: s.image })}><Pencil size={16} className="muted" /></button><button className="btn ghost sm danger" aria-label={`Delete ${s.name}`} onClick={() => remove(s)}><Trash2 size={15} /></button></span>}</td>
            </tr>
          ))}</tbody></table>
      )}</div>
    </>
  );
}

function StoreForm({ initial, onClose, onSaved, categories = [] }) {
  const L = useLocationPick();
  const [lib, setLib] = useState(false);
  // "Stall 14, Oyingbo Market" is kept as one line on the server; here it is a market list plus an optional stall number.
  const known = L.markets.find((m) => (initial.market || '').toLowerCase().includes(m.name.toLowerCase().replace(/ market$/, '')));
  const [marketName, setMarketName] = useState(known ? known.name : (initial.market || '').split(',').pop().trim());
  const [stall, setStall] = useState(known ? (initial.market || '').replace(new RegExp(`,?\\s*${known.name}\\s*$`, 'i'), '').trim() : (initial.market || '').includes(',') ? initial.market.split(',').slice(0, -1).join(',').trim() : '');
  const [f, setF] = useState(initial);
  const [errors, setErrors] = useState({});
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => { setF({ ...f, [k]: e.target.value }); setErrors({ ...errors, [k]: null }); };
  const setMarket = (m, st) => { setMarketName(m); setStall(st); setF((x) => ({ ...x, market: [st.trim(), m].filter(Boolean).join(', ') })); setErrors((e) => ({ ...e, market: null })); };
  const photo = async (file) => {
    if (!file) return;
    if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 5 * 1024 * 1024) { setErr('Use a JPG, PNG or WebP photo under 5MB.'); return; }
    setBusy(true); setErr(null);
    try { const form = new FormData(); form.append('file', file); const r = await api('/admin/uploads', { method: 'POST', form }); setF((x) => ({ ...x, image: r.path, image_url: r.url })); }
    catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  const save = async (e) => {
    e.preventDefault(); setBusy(true); setErr(null);
    try { onSaved(await api(f.id ? `/admin/stalls/${f.id}` : '/admin/stalls', { method: f.id ? 'PUT' : 'POST', body: { ...f, rating: Number(f.rating) } })); }
    catch (x) { setErr(x.message); setErrors(x.errors || {}); setBusy(false); }
  };
  return (
    <form className="kpi g14" onSubmit={save}>
      <div className="row between"><b className="t18">{f.id ? `Edit ${f.code || 'vendor'}` : 'Add a vendor'}</b><button type="button" aria-label="Close" onClick={onClose}><X size={18} /></button></div>
      <div className="grid-2">
        <Field label="Vendor name" name="store-name" value={f.name} onChange={set('name')} error={errors.name} placeholder="e.g. Iya Bisi" />
        <Field label="What they sell (one thing only)" error={errors.category_id}>
          <select value={f.category_id || ''} onChange={set('category_id')}><option value="">Choose…</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        </Field>
        <Field label="Market" error={errors.market}>
          <select value={marketName} onChange={(e) => setMarket(e.target.value, stall)}><option value="">Choose…</option>{L.markets.map((m) => <option key={m.name} value={m.name}>{m.name}</option>)}{marketName && !L.markets.some((m) => m.name === marketName) && <option value={marketName}>{marketName}</option>}</select>
        </Field>
        <Field label="Stall or shop number (optional)" name="store-stall" value={stall} onChange={(e) => setMarket(marketName, e.target.value)} placeholder="e.g. Stall 14" />
      </div>
      <details className="more">
        <summary>More details (optional)</summary>
        <div className="grid-2" style={{ marginTop: 12 }}>
          <Field label="Short name" name="store-short" value={f.short_name} onChange={set('short_name')} placeholder="e.g. Iya Bisi" />
          <Field label="City" name="store-city" value={f.city} onChange={set('city')} error={errors.city} />
          <Field label="Speciality (shown to customers)" name="store-spec" value={f.specialties} onChange={set('specialties')} placeholder="e.g. Ofada rice, Basmati rice" />
          <Field label="Opening hours" name="store-hours" value={f.hours} onChange={set('hours')} />
          <Field label="Quality rating (1–5)" name="store-rating" inputMode="decimal" value={f.rating} onChange={set('rating')} error={errors.rating} />
          <div className="row g10">
            <Field label="Delivery from (days)" name="store-dmin" inputMode="numeric" value={f.delivery_min} onChange={set('delivery_min')} />
            <Field label="to (days)" name="store-dmax" inputMode="numeric" value={f.delivery_max} onChange={set('delivery_max')} />
          </div>
        </div>
        <Field label="About the vendor" name="store-story" value={f.story} onChange={set('story')} placeholder="A line customers will see on the vendor page" />
      </details>
      <div className="row g12 wrap" style={{ alignItems: 'center' }}>
        {f.image_url && <img className="av" src={f.image_url} alt="" style={{ width: 56, height: 56 }} />}
        <label className="btn soft sm"><ImagePlus size={16} />{f.image_url ? 'Change photo' : 'Add a real photo'}<input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => photo(e.target.files[0])} /></label>
        <button type="button" className="btn ghost sm" onClick={() => setLib(true)}>Photo library</button>
        <PhotoLibraryPicker open={lib} onClose={() => setLib(false)} category={categories.find((c) => String(c.id) === String(f.category_id))?.slug} onPick={(p) => { setF((x) => ({ ...x, image: p.path, image_url: p.url })); setLib(false); }} />
        <label className="row g8 t14"><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} />Live on the site</label>
      </div>
      {err && <div className="form-error">{err}</div>}
      <button className="btn primary" disabled={busy}>{busy && <Spinner />}{f.id ? 'Save vendor' : 'Add vendor'}</button>
    </form>
  );
}

/* ================= Seasonal design ================= */
const SEASON_DESC = {
  christmas: 'Santa cap on the logo, snowy Christmas greeting',
  newyear: 'Party hat and confetti, New Year greeting',
  easter: 'Bunny ears and an Easter egg, Easter greeting',
  ramadan: 'Crescent moon and lantern, Ramadan Kareem greeting',
  eid: 'Green crescent and stars, Eid Mubarak greeting',
  independence: 'Nigerian flag on the logo, 1 October greeting',
};
const fmtDay = (d) => (d ? new Date(`${d}T12:00:00`).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');

export function AdminSeasons() {
  const { can } = useAuth();
  const { data, error, reload } = useApi('/admin/seasons');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  if (!can('seasons')) return <Empty title="Admins only" text="Ask an admin to change the seasonal design." />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  if (!data) return <PageLoader />;
  const s = data.settings;
  const save = async (next) => {
    setBusy(true); setErr(null);
    try { await api('/admin/seasons', { method: 'POST', body: { ...s, ...next } }); await reload(); } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  const toggleSeason = (key) => save({ disabled: s.disabled.includes(key) ? s.disabled.filter((k) => k !== key) : [...s.disabled, key] });
  const status = s.mode === 'off' ? 'Stopped. The shop shows the normal design.'
    : s.mode === 'force' ? `Showing ${data.seasons.find((x) => x.key === s.force)?.name} now, whatever the date.`
    : data.current ? `Automatic. ${data.current.name} is showing until ${fmtDay(data.current.until)}.` : 'Automatic. No season is running today.';
  return (
    <>
      <Head title="Seasonal design" sub="The logo and home page change by themselves for Christmas, New Year, Easter, Ramadan, Eid and Independence Day." />
      {err && <div className="form-error">{err}</div>}
      <div className="box col g14" style={{ padding: 20, marginBottom: 20 }}>
        <div className="row g14">
          <div className="col g4 grow"><b className="t16">Automatic seasonal designs</b><span className="t13 muted">{status}</span></div>
          <button className={`toggle ${s.mode !== 'off' ? 'on' : ''}`} role="switch" aria-checked={s.mode !== 'off'} aria-label="Automatic seasonal designs" disabled={busy}
            onClick={() => save({ mode: s.mode === 'off' ? 'auto' : 'off', force: null })} />
        </div>
        <div className="row g14">
          <div className="col g4 grow"><b className="t16">Email a greeting when a season starts</b><span className="t13 muted">Subscribers get one email and phone notification (e.g. “Merry Christmas”), once per season, after 9am. Not when you “show now” by hand.</span></div>
          <button className={`toggle ${data.greetings ? 'on' : ''}`} role="switch" aria-checked={data.greetings} aria-label="Email a greeting when a season starts" disabled={busy}
            onClick={() => save({ greetings: !data.greetings })} />
        </div>
        {s.mode === 'force' && <div className="row g10"><span className="t13 grow">A season is being shown by hand.</span><button className="btn sm soft" disabled={busy} onClick={() => save({ mode: 'auto', force: null })}>Back to automatic</button></div>}
      </div>
      <div className="tablewrap">
        <table className="stack">
          <thead><tr><th>Season</th><th>Next dates</th><th>Automatic</th><th></th></tr></thead>
          <tbody>{data.seasons.map((x) => {
            const on = !s.disabled.includes(x.key);
            return (
              <tr key={x.key}>
                <td><div className="col g4"><b>{x.name}{(data.current?.key === x.key) && <span className="pill green" style={{ marginLeft: 8 }}>Showing now</span>}</b><span className="t13 muted">{SEASON_DESC[x.key]}</span></div></td>
                <td className="muted nowrap">{fmtDay(x.from)} – {fmtDay(x.until)}</td>
                <td><button className={`toggle ${on ? 'on' : ''}`} role="switch" aria-checked={on} aria-label={`${x.name} automatic`} disabled={busy || s.mode === 'off'} onClick={() => toggleSeason(x.key)} /></td>
                <td className="num"><div className="row g8" style={{ justifyContent: 'flex-end' }}>
                  <a className="btn sm soft" href={`/?season=${x.key}`} target="_blank" rel="noreferrer">Preview</a>
                  <button className="btn sm" disabled={busy || (s.mode === 'force' && s.force === x.key)} onClick={() => save({ mode: 'force', force: x.key })}>Show now</button>
                </div></td>
              </tr>
            );
          })}</tbody>
        </table>
      </div>
      <p className="t13 muted lh" style={{ marginTop: 14 }}>Ramadan and Eid dates follow the Umm al-Qura calendar and can be a day off the local moon sighting. If so, use <b>Show now</b> on the day, then <b>Back to automatic</b>. Preview only changes your own screen.</p>
    </>
  );
}

/* ================= Delivery prices & surge ================= */
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const stLabel = (s) => (s === 'FCT' ? 'Abuja (FCT)' : s);

export function AdminDelivery() {
  const { can } = useAuth();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'surge' ? 'surge' : 'prices';
  if (!can('delivery.prices')) return <Empty title="Admins only" text="Ask an admin to change delivery prices." />;
  return (
    <>
      <Head title="Delivery prices" sub="You set what delivery costs from each store to each area. Customers pay your price, plus any surge that’s running." />
      <div className="seg" style={{ maxWidth: 420, margin: '18px 0' }}>
        <button className={tab === 'prices' ? 'on' : ''} onClick={() => setParams({})}>Prices by area</button>
        <button className={tab === 'surge' ? 'on' : ''} onClick={() => setParams({ tab: 'surge' })}>Surge</button>
      </div>
      {tab === 'prices' ? <DeliveryRates /> : <Surges />}
    </>
  );
}

function DeliveryRates() {
  const [storeId, setStoreId] = useState(null);
  const { data, error, reload, setData } = useApi(`/admin/delivery/prices${storeId ? `?stall_id=${storeId}` : ''}`);
  const [stateName, setStateName] = useState(null);
  const [edits, setEdits] = useState({}); // area → price text ('' = remove)
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  useEffect(() => { setEdits({}); setMsg(null); }, [storeId, stateName]);
  if (error) return <ErrorBox error={error} retry={reload} />;
  if (!data) return <PageLoader />;
  if (!data.store) return <Empty title="No stores yet" text="Add a store first." />;
  const st = data.states.find((s) => s.state === stateName) || data.states[0];
  if (!st) return <Empty title="This store doesn’t deliver anywhere yet" text="Give its products delivery states first." />;
  const val = (area, saved) => (area in edits ? edits[area] : saved == null ? '' : String(saved));
  const dirty = Object.keys(edits).length > 0;
  const rows = st.areas.filter((a) => !q || `${a.area} ${a.lga}`.toLowerCase().includes(q.toLowerCase()));
  const setE = (area, v) => setEdits((e) => ({ ...e, [area]: v.replace(/[^0-9]/g, '') }));
  const save = async () => {
    setBusy(true); setMsg(null);
    try {
      const d = await api('/admin/delivery/prices', { method: 'POST', body: { stall_id: data.store.id, state: st.state, rates: Object.entries(edits).map(([area, fee]) => ({ area, fee: fee === '' ? null : Number(fee) })) } });
      setData(d); setEdits({}); setMsg('Prices saved. Customers see them right away.');
    } catch (e) { setMsg(e.message); } finally { setBusy(false); }
  };
  const fillSuggested = () => setEdits((e) => { const n = { ...e }; st.areas.forEach((a) => { if (val(a.area, a.fee) === '' && a.suggested) n[a.area] = String(a.suggested); }); return n; });
  return (
    <div className="col g16">
      <div className="row g10 wrap">
        <Field label="Store" name="store">
          <select value={data.store.id} onChange={(e) => { setStoreId(Number(e.target.value)); setStateName(null); }} aria-label="Store">
            {data.stores.map((s) => <option key={s.id} value={s.id}>{s.name} · {s.city}</option>)}
          </select>
        </Field>
      </div>
      <div className="row g8 wrap">
        {data.states.map((s) => (
          <button key={s.state} className={`chip ${s.state === st.state ? 'on' : ''}`} onClick={() => setStateName(s.state)}>{stLabel(s.state)} · {s.set}/{s.areas.length} set</button>
        ))}
      </div>
      <div className="box col g10 pad">
        <div className="row g12 wrap">
          <div className="col g4 grow" style={{ minWidth: 220 }}>
            <b className="t15">Everywhere else in {stLabel(st.state)}</b>
            <span className="t13 muted lh">Used for areas without their own price below. Leave empty to use the suggested price by distance.</span>
          </div>
          <div className="input" style={{ width: 160 }}><span className="muted">₦</span><input inputMode="numeric" aria-label={`Price for everywhere else in ${st.state}`} value={val('*', st.default_fee)} onChange={(e) => setE('*', e.target.value)} placeholder="Suggested" /></div>
        </div>
      </div>
      <div className="row g10 wrap">
        <div className="input grow" style={{ minWidth: 220 }}><Search size={18} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find an area, e.g. Awoyaya" aria-label="Find an area" /></div>
        <button className="btn soft" onClick={fillSuggested}>Fill empty with suggested</button>
      </div>
      {!data.store.has_point && <div className="notice t13">This store has no map point, so distances and suggestions are missing. Prices you set still work.</div>}
      <div className="tablewrap">
        <table className="stack">
          <thead><tr><th>Area</th><th className="num">From {data.store.market.replace(/^.*?,\s*/, '')}</th><th className="num">Suggested</th><th className="num">Your price</th></tr></thead>
          <tbody>{rows.map((a) => {
            const v = val(a.area, a.fee);
            return (
              <tr key={a.area} className={a.area in edits ? 'changed' : ''}>
                <td><b>{a.area}</b> <span className="muted t13">{a.lga !== a.area ? a.lga : ''}</span></td>
                <td className="num muted">{a.km != null ? `${a.km} km` : '—'}</td>
                <td className="num muted">{a.suggested ? naira(a.suggested) : '—'}</td>
                <td className="num"><div className="input sm" style={{ width: 140, marginLeft: 'auto' }}><span className="muted">₦</span>
                  <input inputMode="numeric" aria-label={`Price for ${a.area}`} value={v} onChange={(e) => setE(a.area, e.target.value)} placeholder={st.default_fee != null ? String(st.default_fee) : 'Suggested'} /></div></td>
              </tr>
            );
          })}</tbody>
        </table>
      </div>
      <div className={`save-bar ${dirty ? 'show' : ''}`}>
        <span className="t14 grow">{dirty ? `${Object.keys(edits).length} price${Object.keys(edits).length > 1 ? 's' : ''} changed` : msg}</span>
        {dirty && <button className="btn soft sm" onClick={() => setEdits({})}>Undo</button>}
        <button className="btn primary sm" disabled={!dirty || busy} onClick={save}>{busy && <Spinner />}Save prices</button>
      </div>
      {msg && !dirty && <span className="t13 leaf">{msg}</span>}
    </div>
  );
}

const QUICK = [['Rain', 30, 2], ['Busy now', 20, 1], ['Fuel scarcity', 25, 24]];
const emptySurge = { name: '', percent: 15, amount: 0, states: ['Lagos'], days: [], time_from: '', time_to: '', starts_at: '', ends_at: '', active: true };

function Surges() {
  const { data, error, reload, setData } = useApi('/admin/delivery/surges');
  const [form, setForm] = useState(null);
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const [cap, setCap] = useState(null);
  if (error) return <ErrorBox error={error} retry={reload} />;
  if (!data) return <PageLoader />;
  const call = async (path, method, body) => {
    setBusy(true); setErr(null);
    try { setData(await api(path, { method, body })); return true; } catch (e) { setErr(e.message); return false; } finally { setBusy(false); }
  };
  const when = (s) => {
    const parts = [];
    if (s.days.length && s.days.length < 7) parts.push(s.days.map((d) => DAYS[d]).join(', '));
    if (s.time_from && s.time_to) parts.push(`${s.time_from}–${s.time_to}`);
    if (s.starts_at || s.ends_at) parts.push(`${s.starts_at ? new Date(s.starts_at.replace(' ', 'T')).toLocaleString('en-NG', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'now'} → ${s.ends_at ? new Date(s.ends_at.replace(' ', 'T')).toLocaleString('en-NG', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'until you stop it'}`);
    return parts.join(' · ') || 'All the time';
  };
  const f = (k) => (e) => setForm((x) => ({ ...x, [k]: e.target.value }));
  const toggleIn = (k, v) => setForm((x) => ({ ...x, [k]: x[k].includes(v) ? x[k].filter((y) => y !== v) : [...x[k], v] }));
  const submit = async (e) => {
    e.preventDefault();
    const body = { ...form, percent: Number(form.percent) || 0, amount: Number(form.amount) || 0 };
    if (await call(form.id ? `/admin/delivery/surges/${form.id}` : '/admin/delivery/surges', form.id ? 'PUT' : 'POST', body)) setForm(null);
  };
  const running = data.surges.filter((s) => s.running_now);
  return (
    <div className="col g16">
      {err && <div className="form-error">{err}</div>}
      <div className={`box col g10 pad ${running.length ? 'surge-on' : ''}`}>
        <b className="t16">{running.length ? `Surge is on: ${running.map((s) => `${s.name} (${[s.percent ? `+${s.percent}%` : '', s.amount ? `+${naira(s.amount)}` : ''].filter(Boolean).join(' ')})`).join(', ')}` : 'No surge right now'}</b>
        <span className="t13 muted lh">Surge adds to every delivery price while it runs. Customers see “Busy time” and the reason at checkout, and the price is locked when they pay.</span>
        <div className="row g8 wrap">
          {QUICK.map(([n, p, h]) => (
            <button key={n} className="btn sm soft" disabled={busy} onClick={() => call('/admin/delivery/surges', 'POST', { name: n, percent: p, hours: h, states: [] })}>{n}: +{p}% for {h} h</button>
          ))}
          <button className="btn sm primary" onClick={() => setForm({ ...emptySurge })}><Plus size={14} />New surge rule</button>
        </div>
      </div>
      {form && (
        <form className="box col g12 pad" onSubmit={submit}>
          <b className="t16">{form.id ? 'Edit surge' : 'New surge rule'}</b>
          <div className="grid-2">
            <Field label="Name" name="surge-name" value={form.name} onChange={f('name')} placeholder="e.g. Friday evening rush" />
            <div className="grid-2">
              <Field label="Add %" name="surge-pct" inputMode="numeric" value={form.percent} onChange={f('percent')} />
              <Field label="Add ₦" name="surge-amt" inputMode="numeric" value={form.amount} onChange={f('amount')} />
            </div>
          </div>
          <div className="col g6"><span className="t13 w6">States (none = all)</span>
            <div className="row g6 wrap">{['Lagos'].map((s) => <button type="button" key={s} className={`chip ${form.states.includes(s) ? 'on' : ''}`} onClick={() => toggleIn('states', s)}>{stLabel(s)}</button>)}</div></div>
          <div className="col g6"><span className="t13 w6">Days (none = every day)</span>
            <div className="row g6 wrap">{DAYS.map((d, i) => <button type="button" key={d} className={`chip ${form.days.includes(i) ? 'on' : ''}`} onClick={() => toggleIn('days', i)}>{d}</button>)}</div></div>
          <div className="grid-2">
            <Field label="From (time)" name="surge-from" type="time" value={form.time_from || ''} onChange={f('time_from')} />
            <Field label="To (time)" name="surge-to" type="time" value={form.time_to || ''} onChange={f('time_to')} />
          </div>
          <div className="grid-2">
            <Field label="Starts (optional)" name="surge-start" type="datetime-local" value={(form.starts_at || '').replace(' ', 'T')} onChange={f('starts_at')} />
            <Field label="Ends (optional)" name="surge-end" type="datetime-local" value={(form.ends_at || '').replace(' ', 'T')} onChange={f('ends_at')} />
          </div>
          <div className="row g8"><button className="btn primary" disabled={busy}>{busy && <Spinner />}Save surge</button><button type="button" className="btn soft" onClick={() => setForm(null)}>Cancel</button></div>
        </form>
      )}
      <div className="tablewrap">
        <table className="stack">
          <thead><tr><th>Surge</th><th>When</th><th>Where</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {!data.surges.length && <tr><td colSpan={5} className="muted">No surge rules yet. Try a quick surge above, or add a rule like “Friday 4–8pm +15% in Lagos”.</td></tr>}
            {data.surges.map((s) => (
              <tr key={s.id}>
                <td><b>{s.name}</b> <span className="muted t13">{[s.percent ? `+${s.percent}%` : '', s.amount ? `+${naira(s.amount)}` : ''].filter(Boolean).join(' ')}</span></td>
                <td className="muted t13">{when(s)}</td>
                <td className="muted t13">{s.states.length ? s.states.map(stLabel).join(', ') : 'All states'}</td>
                <td>{s.expired ? <span className="pill latte">Ended</span> : !s.active ? <span className="pill latte">Off</span> : s.running_now ? <span className="pill warn">Running now</span> : <span className="pill green">Scheduled</span>}</td>
                <td className="num"><div className="row g6" style={{ justifyContent: 'flex-end' }}>
                  <button className={`toggle ${s.active ? 'on' : ''}`} role="switch" aria-checked={s.active} aria-label={`${s.name} on or off`} disabled={busy} onClick={() => call(`/admin/delivery/surges/${s.id}/toggle`, 'POST')} />
                  <button className="ibtn" aria-label={`Edit ${s.name}`} onClick={() => setForm({ ...s })}><Pencil size={16} /></button>
                  <button className="ibtn" aria-label={`Delete ${s.name}`} disabled={busy} onClick={() => call(`/admin/delivery/surges/${s.id}`, 'DELETE')}><Trash2 size={16} /></button>
                </div></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="box row g12 pad wrap">
        <div className="col g4 grow" style={{ minWidth: 220 }}><b className="t15">Surge limit</b><span className="t13 muted lh">However many rules run together, delivery never goes up by more than this.</span></div>
        <div className="input" style={{ width: 120 }}><input inputMode="numeric" aria-label="Surge limit percent" value={cap ?? data.settings.max_surge_percent} onChange={(e) => setCap(e.target.value.replace(/[^0-9]/g, ''))} /><span className="muted">%</span></div>
        <button className="btn sm primary" disabled={busy || cap === null} onClick={async () => { if (await call('/admin/delivery/settings', 'POST', { max_surge_percent: Number(cap) })) setCap(null); }}>Save</button>
      </div>
    </div>
  );
}

/* ================= Categories ================= */
export function AdminCategories() {
  const { can } = useAuth();
  const { data, error, reload } = useApi('/admin/categories');
  const [edit, setEdit] = useState(null); // {id?, name, sort}
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState(null);
  const [err, setErr] = useState(null);
  const editable = can('products.edit');
  const save = async (e) => {
    e.preventDefault(); setBusy(true); setErr(null);
    try { await api(edit.id ? `/admin/categories/${edit.id}` : '/admin/categories', { method: edit.id ? 'PUT' : 'POST', body: { name: edit.name, sort: String(edit.sort ?? ''), types: edit.types || '' } }); setEdit(null); setNote(`${edit.name} saved.`); reload(); }
    catch (x) { setErr(x.message); } finally { setBusy(false); }
  };
  const remove = async (c) => {
    if (!window.confirm(`Delete the category “${c.name}”?`)) return;
    setNote(null);
    try { await api(`/admin/categories/${c.id}`, { method: 'DELETE' }); setNote(`${c.name} deleted.`); reload(); } catch (x) { setNote(x.message); }
  };
  return (
    <>
      <Head title="Categories" sub="What customers browse by. Each vendor sells one category; its types are the choices when you add a product."
        right={editable && <button className="btn primary sm" onClick={() => { setErr(null); setEdit({ name: '', sort: '', types: '' }); }}><Plus size={16} />Add category</button>} />
      <ErrorBox error={error} retry={reload} />
      {note && <div className="form-note">{note}</div>}
      {edit && (
        <form className="kpi g12" onSubmit={save} style={{ maxWidth: 520 }}>
          <b className="t16">{edit.id ? 'Edit category' : 'New category'}</b>
          <Field label="Name" name="cat-name" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} required autoFocus />
          <div className="field"><label htmlFor="cat-types">Types sold in it (separate with commas)</label>
            <textarea id="cat-types" className="textarea" rows={3} value={edit.types} onChange={(e) => setEdit({ ...edit, types: e.target.value })} placeholder="e.g. Parboiled rice, Ofada rice, Basmati rice" /></div>
          <Field label="Order (lower shows first)" name="cat-sort" inputMode="numeric" value={edit.sort} onChange={(e) => setEdit({ ...edit, sort: e.target.value.replace(/\D/g, '') })} placeholder="Leave empty to put it last" />
          {err && <div className="form-error">{err}</div>}
          <div className="row g10"><button className="btn primary" disabled={busy || edit.name.trim().length < 2}>{busy && <Spinner />}Save</button><button type="button" className="btn ghost" onClick={() => setEdit(null)}>Cancel</button></div>
        </form>
      )}
      <div className="tablewrap">{!data ? <PageLoader /> : (
        <table className="stack"><thead><tr><th className="num">Order</th><th>Category</th><th>Types</th><th className="num">Vendors</th><th className="num">Products</th><th /></tr></thead>
          <tbody>{data.categories.map((c) => (
            <tr key={c.id}>
              <td className="num muted" data-l="Order">{c.sort}</td>
              <td className="w6">{c.name}</td>
              <td className="t13 muted" style={{ maxWidth: 380 }}>{c.types.length ? c.types.join(', ') : '—'}</td>
              <td className="num" data-l="Vendors">{c.vendors}</td>
              <td className="num" data-l="Products">{c.products}</td>
              <td>{editable && <span className="row g4 nowrap"><button className="btn ghost sm" aria-label={`Edit ${c.name}`} onClick={() => { setErr(null); setEdit({ id: c.id, name: c.name, sort: String(c.sort), types: c.types.join(', ') }); }}><Pencil size={15} /></button><button className="btn ghost sm danger" aria-label={`Delete ${c.name}`} disabled={c.products > 0} title={c.products ? 'Move its products to another category first' : 'Delete'} onClick={() => remove(c)}><Trash2 size={15} /></button></span>}</td>
            </tr>
          ))}</tbody></table>
      )}</div>
    </>
  );
}

/* ================= Prices: every price on one page ================= */
const pct = (a, b) => (a ? Math.round(((b - a) / a) * 100) : 0);
const isBig = (a, b) => a > 0 && (b > a * 1.5 || b < a * 0.5);
const fmtN = (v) => (v === '' ? '' : Number(v).toLocaleString('en-NG'));

export function AdminPrices() {
  const { can } = useAuth();
  const editable = can('products.edit');
  const [q, setQ] = useState('');
  const [qq, setQq] = useState('');
  const [stall, setStall] = useState('');
  const [cat, setCat] = useState('');
  useEffect(() => { const t = setTimeout(() => setQq(q.trim()), 300); return () => clearTimeout(t); }, [q]);
  const qs = new URLSearchParams({ ...(qq && { q: qq }), ...(stall && { stall }), ...(cat && { category: cat }) }).toString();
  const { data, error, reload } = useApi(`/admin/prices${qs ? `?${qs}` : ''}`);
  const [edits, setEdits] = useState({}); // id -> {price, price_max}
  const [review, setReview] = useState(false);
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [rowErr, setRowErr] = useState({});
  const [msg, setMsg] = useState(null);

  // Rows we know about, including edited ones that a filter has hidden, so a review always shows everything.
  const [known, setKnown] = useState({});
  useEffect(() => { if (data) setKnown((k) => ({ ...k, ...Object.fromEntries(data.prices.map((r) => [r.id, r])) })); }, [data]);

  const val = (r, k) => (edits[r.id]?.[k] ?? (r[k] ?? '')) + '';
  const setVal = (r, k, v) => {
    const clean = v.replace(/[^\d]/g, '').slice(0, 8);
    setRowErr((e) => ({ ...e, [r.id]: null })); setMsg(null);
    setEdits((e) => {
      const next = { ...e, [r.id]: { price: String(e[r.id]?.price ?? r.price), price_max: String(e[r.id]?.price_max ?? (r.price_max ?? '')), [k]: clean } };
      const n = next[r.id];
      if (+n.price === r.price && (+n.price_max || 0) === (r.price_max || 0)) delete next[r.id]; // back to what it was
      return next;
    });
  };
  const changes = Object.entries(edits).map(([id, e]) => ({ row: known[id], id: +id, price: +e.price || 0, price_max: +e.price_max || null })).filter((c) => c.row);
  const big = changes.filter((c) => isBig(c.row.price, c.price));
  const save = async () => {
    setBusy(true); setRowErr({});
    try {
      const r = await api('/admin/prices', { method: 'PUT', body: { changes: changes.map(({ id, price, price_max }) => ({ id, price, price_max })), confirm_big: checked } });
      setMsg(`Saved ${r.saved} price${r.saved === 1 ? '' : 's'}. Customers see them now.`);
      setEdits({}); setReview(false); setChecked(false); reload();
    } catch (x) {
      setRowErr(x.status === 422 ? x.errors : {}); setMsg(x.message); if (x.status === 422) setReview(false);
    } finally { setBusy(false); }
  };
  useEffect(() => {
    if (!changes.length) return undefined;
    const warn = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [changes.length]);

  let lastStall = null;
  return (
    <>
      <Head title="Prices" sub="Type the new price in the box. Nothing changes until you press Review and save, and check the list." />
      <div className="row g10 prices-filters">
        <div className="input grow" style={{ minWidth: 200 }}><Search size={18} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a product, vendor or unit" aria-label="Search prices" /></div>
        <div className="input" style={{ minWidth: 170 }}><select value={stall} onChange={(e) => setStall(e.target.value)} aria-label="Vendor"><option value="">All vendors</option>{data?.stalls.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
        <div className="input" style={{ minWidth: 150 }}><select value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Category"><option value="">All categories</option>{data?.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
      </div>
      {msg && <div className={Object.keys(rowErr).length || /fix|check/i.test(msg) ? 'form-error' : 'form-note'} style={{ marginTop: 12 }}>{msg}</div>}
      <ErrorBox error={error} retry={reload} />
      {!data ? <PageLoader /> : !data.prices.length ? <Empty icon={Search} title="No prices found" text="Try another search, or add products first." /> : (
        <div className="tablewrap" style={{ marginTop: 14 }}>
          <table className="prices-table">
            <thead><tr><th>Product</th><th>Unit</th><th>Price (₦)</th><th>Up to (₦) <span className="muted w4">for a range, optional</span></th></tr></thead>
            <tbody>{data.prices.map((r) => {
              const head = r.stall_id !== lastStall; lastStall = r.stall_id;
              const changed = !!edits[r.id];
              const p = +val(r, 'price');
              return [
                head && <tr key={`s${r.stall_id}`} className="prices-vendor"><td colSpan={4}>{r.stall}{r.stall_category ? <span className="muted w4"> · sells {r.stall_category}</span> : null}</td></tr>,
                <tr key={r.id} className={changed ? 'changed' : ''}>
                  <td><b className="t14">{r.product}</b>{!r.live && <span className="t12 muted"> · hidden</span>}{!r.in_stock && <span className="t12 danger"> · out of stock</span>}</td>
                  <td className="t14">{r.measure}</td>
                  <td>
                    <div className={`input sm ${rowErr[r.id] ? 'err' : ''}`}><span className="muted">₦</span><input inputMode="numeric" value={fmtN(val(r, 'price'))} onChange={(e) => setVal(r, 'price', e.target.value)} disabled={!editable} aria-label={`Price of ${r.product}, ${r.measure}`} /></div>
                    {changed && <span className={`t12 ${isBig(r.price, p) ? 'danger w6' : 'muted'}`}>was {naira(r.price)}{p ? ` (${pct(r.price, p) > 0 ? '+' : ''}${pct(r.price, p)}%)` : ''}</span>}
                    {rowErr[r.id] && <span className="t12 danger" style={{ display: 'block' }}>{rowErr[r.id]}</span>}
                  </td>
                  <td><div className="input sm"><span className="muted">₦</span><input inputMode="numeric" value={fmtN(val(r, 'price_max'))} onChange={(e) => setVal(r, 'price_max', e.target.value)} disabled={!editable} placeholder="—" aria-label={`Top of the price range for ${r.product}, ${r.measure}`} /></div></td>
                </tr>,
              ];
            })}</tbody>
          </table>
        </div>
      )}
      {changes.length > 0 && (
        <div className="prices-bar">
          <span className="grow t15"><b>{changes.length}</b> price{changes.length === 1 ? '' : 's'} changed{big.length ? <span className="danger w6"> · {big.length} big change{big.length === 1 ? '' : 's'}</span> : null}</span>
          <button className="btn ghost" onClick={() => { setEdits({}); setRowErr({}); setMsg(null); }}>Undo all</button>
          <button className="btn primary" onClick={() => { setChecked(false); setReview(true); }}>Review and save</button>
        </div>
      )}
      <Sheet open={review} onClose={() => setReview(false)} label="Check the new prices">
        {review && (
          <div className="col g14" style={{ padding: 4 }}>
            <b className="t20">Check the new prices</b>
            <span className="t13 muted">Customers will pay these as soon as you save. Every change is recorded in the activity log with your name.</span>
            <div className="col g8" style={{ maxHeight: '45vh', overflow: 'auto' }}>
              {changes.map((c) => (
                <div key={c.id} className={`review-row ${isBig(c.row.price, c.price) ? 'big' : ''}`}>
                  <span className="col grow" style={{ minWidth: 0 }}><b className="t14 ellipsis">{c.row.product}</b><span className="t12 muted">{c.row.stall} · {c.row.measure}</span></span>
                  <span className="t14 nowrap" style={{ textAlign: 'right' }}>
                    <s className="muted">{naira(c.row.price)}{c.row.price_max ? `–${naira(c.row.price_max)}` : ''}</s><br />
                    <b>{naira(c.price)}{c.price_max ? `–${naira(c.price_max)}` : ''}</b>
                    <span className={`t12 ${isBig(c.row.price, c.price) ? 'danger w6' : 'muted'}`}> {pct(c.row.price, c.price) > 0 ? '+' : ''}{pct(c.row.price, c.price)}%</span>
                  </span>
                </div>
              ))}
            </div>
            {big.length > 0 && (
              <label className="row g10 t14 big-check"><input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
                <span>{big.length === 1 ? 'One price' : `${big.length} prices`} changed by more than half. I’ve checked {big.length === 1 ? 'it' : 'them'} (no missing or extra zero).</span></label>
            )}
            <div className="row g10">
              <button className="btn primary grow" disabled={busy || (big.length > 0 && !checked)} onClick={save}>{busy && <Spinner />}Save {changes.length} price{changes.length === 1 ? '' : 's'}</button>
              <button className="btn ghost" onClick={() => setReview(false)}>Back</button>
            </div>
          </div>
        )}
      </Sheet>
    </>
  );
}

/* Real, free-licensed photos to choose from (no AI). Photos for the vendor's category show first. */
function PhotoLibraryPicker({ open, onClose, onPick, category }) {
  const { data, error } = useApi(open ? '/admin/photo-library' : null);
  const [all, setAll] = useState(false);
  const photos = data?.photos || [];
  const mine = category ? photos.filter((p) => p.category === category) : [];
  const shown = all || !mine.length ? photos : mine;
  return (
    <Sheet open={open} onClose={onClose} label="Photo library">
      {open && (
        <div className="col g12" style={{ padding: 4 }}>
          <b className="t20">Photo library</b>
          <span className="t13 muted">Real photos we’re allowed to use. A photo of the vendor’s own goods is always better: upload one when you can.</span>
          <ErrorBox error={error} />
          {!data ? <PageLoader /> : (
            <>
              {mine.length > 0 && (
                <div className="row g8"><button type="button" className={`chip sm ${!all ? 'on' : ''}`} onClick={() => setAll(false)}>For this category ({mine.length})</button>
                  <button type="button" className={`chip sm ${all ? 'on' : ''}`} onClick={() => setAll(true)}>All photos ({photos.length})</button></div>
              )}
              <div className="lib-grid">
                {shown.map((p) => (
                  <button type="button" key={p.key} className="lib-it" onClick={() => onPick(p)}>
                    <img src={p.url} alt={p.label} loading="lazy" />
                    <span className="t13 w6">{p.label}</span>
                    <span className="t12 muted">{p.credit === 'Foodstuff' ? 'Our photo' : `${p.credit} · ${p.license}`}</span>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </Sheet>
  );
}

/* ================= Sales days (e.g. Farmers Monday) ================= */
const WEEK = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat'], [7, 'Sun']];
const SALE_BLANK = { name: '', tagline: '', image: '', image_url: '', days: [1], starts_on: '', ends_on: '', open_from: '06:00', open_to: '20:00', active: false, items: [] };

export function AdminSales() {
  const { can } = useAuth();
  const { data, error, reload } = useApi('/admin/sales');
  const [form, setForm] = useState(null);
  const [note, setNote] = useState(null);
  const editable = can('products.edit');
  const remove = async (s) => {
    if (!window.confirm(`Delete ${s.name}? Orders already placed keep their prices.`)) return;
    try { await api(`/admin/sales/${s.id}`, { method: 'DELETE' }); setNote(`${s.name} deleted.`); reload(); } catch (x) { setNote(x.message); }
  };
  const edit = (s) => setForm({ ...SALE_BLANK, ...s, image: s.image_path || '', image_url: s.image || '', starts_on: s.starts_on || '', ends_on: s.ends_on || '',
    items: s.items.map((i) => ({ variant_id: i.variant_id, name: i.product.name, stall: i.stall.short_name, measure: i.measure, was: i.was, price: String(i.price), qty_limit: String(i.qty_limit), left: i.remaining })) });
  return (
    <>
      <Head title="Sales days" sub="Special prices on chosen days, like Farmers Monday. Customers see a banner on the home page while it’s on."
        right={editable && !form && <button className="btn primary sm" onClick={() => setForm({ ...SALE_BLANK })}><Plus size={16} />New sale</button>} />
      {note && <div className="form-note">{note}</div>}
      <ErrorBox error={error} retry={reload} />
      {form && <SaleForm initial={form} onClose={() => setForm(null)} onSaved={(s) => { setForm(null); setNote(`${s.name} saved.${s.active ? (s.live ? ' It’s on now.' : ' It will open on time.') : ' It’s switched off.'}`); reload(); }} />}
      {!data ? <PageLoader /> : !data.sales.length ? <Empty icon={Ticket} title="No sales yet" text="Create one, for example Farmers Monday: yam, garri and tomatoes at farm prices every Monday." /> : (
        <div className="col g12" style={{ marginTop: 12 }}>
          {data.sales.map((s) => (
            <div key={s.id} className="sale-row">
              {s.image && <img src={s.image} alt="" style={{ width: 84, height: 60, borderRadius: 12, objectFit: 'cover' }} />}
              <div className="col g4 grow" style={{ minWidth: 200 }}>
                <span className="row g8" style={{ alignItems: 'center' }}><b className="t16">{s.name}</b>
                  <span className={`pill ${s.live ? 'green solid' : s.active ? 'green' : ''}`}>{s.live ? 'On now' : s.active ? 'Switched on' : 'Off'}</span></span>
                <span className="t13 muted">{s.when} · {s.items.length} item{s.items.length === 1 ? '' : 's'}</span>
                {s.items.length > 0 && <span className="t12 muted">{s.items.map((i) => `${i.product.name} ₦${i.price.toLocaleString()} (${i.remaining}/${i.qty_limit} left)`).join(' · ')}</span>}
              </div>
              <Link to={`/sales/${s.slug}`} className="btn ghost sm">View</Link>
              {editable && <><button className="btn soft sm" onClick={() => edit(s)}><Pencil size={15} />Edit</button>
                <button className="btn ghost sm danger" aria-label={`Delete ${s.name}`} onClick={() => remove(s)}><Trash2 size={15} /></button></>}
            </div>
          ))}
        </div>
      )}
    </>
  );
}

function SaleForm({ initial, onClose, onSaved }) {
  const [f, setF] = useState(initial);
  const [errors, setErrors] = useState({});
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const [lib, setLib] = useState(false);
  const [q, setQ] = useState('');
  const found = useApi(q.trim().length >= 2 ? `/admin/prices?q=${encodeURIComponent(q.trim())}` : null);
  const set = (k) => (e) => { setF({ ...f, [k]: e.target.value }); setErrors({ ...errors, [k]: null }); };
  const setItem = (i, k, v) => setF({ ...f, items: f.items.map((x, j) => (j === i ? { ...x, [k]: v.replace(/[^\d]/g, '') } : x)) });
  const addItem = (r) => { if (f.items.some((x) => x.variant_id === r.id)) return; setF({ ...f, items: [...f.items, { variant_id: r.id, name: r.product, stall: r.stall, measure: r.measure, was: r.price_max || r.price, price: '', qty_limit: '' }] }); setQ(''); };
  const toggleDay = (d) => setF({ ...f, days: f.days.includes(d) ? f.days.filter((x) => x !== d) : [...f.days, d].sort() });
  const save = async (e) => {
    e.preventDefault(); setBusy(true); setErr(null); setErrors({});
    try {
      const body = { ...f, items: f.items.map(({ variant_id, price, qty_limit }) => ({ variant_id, price, qty_limit })) };
      const r = await api(f.id ? `/admin/sales/${f.id}` : '/admin/sales', { method: f.id ? 'PUT' : 'POST', body });
      onSaved(r.sale);
    } catch (x) { setErr(x.message); setErrors(x.errors || {}); setBusy(false); }
  };
  return (
    <form className="kpi g14" onSubmit={save} style={{ marginTop: 12 }}>
      <div className="row between"><b className="t18">{f.id ? `Edit ${f.name}` : 'New sale'}</b><button type="button" aria-label="Close" onClick={onClose}><X size={18} /></button></div>
      <div className="grid-2">
        <Field label="Name" name="sale-name" value={f.name} onChange={set('name')} error={errors.name} placeholder="e.g. Farmers Monday" />
        <Field label="Short line for customers (optional)" name="sale-tag" value={f.tagline || ''} onChange={set('tagline')} placeholder="e.g. Farm prices, every Monday" />
      </div>
      <div className="col g8">
        <span className="t13 w6">When does it run?</span>
        <div className="chips wrap">{WEEK.map(([d, l]) => <button type="button" key={d} className={`chip ${f.days.includes(d) ? 'on' : ''}`} onClick={() => toggleDay(d)}>{l}</button>)}</div>
        {errors.days && <span className="ferr">{errors.days}</span>}
        <div className="grid-2">
          <Field label="Opens at" type="time" name="sale-from" value={f.open_from} onChange={set('open_from')} />
          <Field label="Closes at" type="time" name="sale-to" value={f.open_to} onChange={set('open_to')} error={errors.open_to} />
        </div>
        <details className="more"><summary>Only between certain dates (optional)</summary>
          <div className="grid-2" style={{ marginTop: 10 }}>
            <Field label="First day" type="date" name="sale-start" value={f.starts_on || ''} onChange={set('starts_on')} />
            <Field label="Last day" type="date" name="sale-end" value={f.ends_on || ''} onChange={set('ends_on')} error={errors.ends_on} />
          </div>
          <span className="t12 muted">For a one-off sale, untick all days and set the same first and last day.</span>
        </details>
      </div>
      <div className="row g12 wrap" style={{ alignItems: 'center' }}>
        {f.image_url && <img src={f.image_url} alt="" style={{ width: 96, height: 64, borderRadius: 12, objectFit: 'cover' }} />}
        <button type="button" className="btn soft sm" onClick={() => setLib(true)}><ImagePlus size={16} />{f.image_url ? 'Change photo' : 'Choose a photo'}</button>
        <PhotoLibraryPicker open={lib} onClose={() => setLib(false)} onPick={(p) => { setF({ ...f, image: p.path, image_url: p.url }); setLib(false); }} />
      </div>
      <div className="col g8">
        <span className="t13 w6">What’s on sale</span>
        {errors.items && <span className="ferr">{errors.items}</span>}
        {f.items.map((it, i) => (
          <div key={it.variant_id} className="sale-item">
            <div className="col grow" style={{ minWidth: 160 }}><b className="t14">{it.name}</b><span className="t12 muted">{it.stall} · {it.measure} · normally {naira(it.was)}</span>
              {it.left !== undefined && <span className="t12 muted">{it.left} left today</span>}</div>
            <Field label="Sale price (₦)" name={`sp-${i}`} inputMode="numeric" value={it.price} onChange={(e) => setItem(i, 'price', e.target.value)} />
            <Field label="How many for sale" name={`sq-${i}`} inputMode="numeric" value={it.qty_limit} onChange={(e) => setItem(i, 'qty_limit', e.target.value)} />
            <button type="button" className="ibtn danger" aria-label={`Remove ${it.name}`} onClick={() => setF({ ...f, items: f.items.filter((_, j) => j !== i) })}><Trash2 size={16} /></button>
            {errors[`items.${i}`] && <span className="ferr" style={{ flexBasis: '100%' }}>{errors[`items.${i}`]}</span>}
          </div>
        ))}
        <div className="input"><Search size={16} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Add an item: type yam, garri, tomatoes…" aria-label="Find an item to add" /></div>
        {q.trim().length >= 2 && (
          <div className="col g4 sale-find">
            {(found.data?.prices || []).filter((r) => r.live).slice(0, 8).map((r) => (
              <button type="button" key={r.id} className="row between t14" onClick={() => addItem(r)} disabled={f.items.some((x) => x.variant_id === r.id)}>
                <span>{r.product} · <span className="muted">{r.stall} · {r.measure}</span></span><span className="w6">{naira(r.price)} <Plus size={14} /></span>
              </button>
            ))}
            {found.data && !found.data.prices.filter((r) => r.live).length && <span className="t13 muted">Nothing on sale matches “{q}”. Add the product first in Products.</span>}
          </div>
        )}
      </div>
      <label className="row g10 t14"><input type="checkbox" checked={!!f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} />Switched on (customers see it on its days)</label>
      {err && <div className="form-error">{err}</div>}
      <button className="btn primary" disabled={busy}>{busy && <Spinner />}{f.id ? 'Save sale' : 'Create sale'}</button>
    </form>
  );
}
