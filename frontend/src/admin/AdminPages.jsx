import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Bike, ImagePlus, Pencil, Plus, Search, Send, Ticket, Trash2, X } from 'lucide-react';
import { useApi, ErrorBox, PageLoader, Field, Spinner, Empty } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { api, naira, timeAgo, clock, dateLabel } from '../lib/api';

const statusPill = (s) => ({ delivered: 'green', on_the_way: 'dark', paid: 'latte', packing: 'warn', awaiting_rider: 'red', pending_payment: 'latte', cancelled: 'red' }[s] || 'latte');
const ticketPill = (s) => ({ open: 'red', in_review: 'warn', waiting: 'latte', resolved: 'green' }[s] || 'latte');

function Head({ title, sub, right }) {
  return <div className="ahead"><div className="col g4 grow"><h1>{title}</h1>{sub && <span className="t14 muted">{sub}</span>}</div>{right}</div>;
}

/* ================= Dashboard (A01) ================= */
export function Dashboard() {
  const { user } = useAuth();
  const { data, error, reload } = useApi('/admin/dashboard');
  if (error) return <ErrorBox error={error} retry={reload} />;
  if (!data) return <PageLoader />;
  const max = Math.max(1, ...data.week.map((d) => d.total));
  const hour = new Date().getHours();
  return (
    <>
      <Head title={`Good ${hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening'}, ${user.name.split(' ')[0]}`} sub={`Here’s how the market is doing today, ${dateLabel(new Date().toISOString())}`}
        right={user.role === 'admin' && <Link to="/admin/products/new" className="btn primary sm"><Plus size={16} />Add product</Link>} />
      <div className="kpis">
        <div className="kpi"><span className="t13 muted">Revenue today</span><b className="big">{naira(data.revenue_today)}</b><span className={`t13 w5 ${data.revenue_change_pct >= 0 ? 'leaf' : 'danger'}`}>{data.revenue_change_pct === null ? 'First sales today' : `${data.revenue_change_pct >= 0 ? '+' : ''}${data.revenue_change_pct}% vs yesterday`}</span></div>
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
            <div key={s.name} className="row g12"><img className="av" src={s.image} alt="" style={{ width: 38, height: 38 }} /><div className="col grow"><b className="t14">{s.name}</b><span className="t12 muted">{s.city} · ★ {s.rating}</span></div><b className="t14 nowrap">{naira(s.revenue)}</b></div>
          ))}
        </div>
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
            <td><span className="row g4">{o.stalls.map((s) => <img key={s.short_name} className="av" src={s.image} alt={s.short_name} title={s.short_name} style={{ width: 26, height: 26 }} />)}</span></td>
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
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState('');
  const state = params.get('state') || '';
  const stall = params.get('stall') || '';
  const { data, error, reload } = useApi(`/admin/products?${new URLSearchParams({ ...(state && { state }), ...(stall && { stall }), ...(q && { q }) })}`);
  const setP = (k, v) => { const n = new URLSearchParams(params); v ? n.set(k, v) : n.delete(k); setParams(n, { replace: true }); };
  return (
    <>
      <Head title="Products" sub={data ? `${data.products.length} products` : ''} right={user.role === 'admin' && <Link to="/admin/products/new" className="btn primary sm"><Plus size={16} />Add product</Link>} />
      <div className="row g10 wrap">
        {[['', 'All'], ['live', 'In stock'], ['low_stock', 'Low stock'], ['sold_out', 'Sold out'], ['draft', 'Drafts']].map(([k, l]) => <button key={k} className={`chip ${state === k ? 'on' : ''}`} onClick={() => setP('state', k)}>{l}</button>)}
        <span className="grow" />
        <div className="input" style={{ minHeight: 40, width: 240 }}><Search size={16} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search products" style={{ minHeight: 38, fontSize: 14 }} /></div>
        <div className="input" style={{ minHeight: 40 }}>
          <select value={stall} onChange={(e) => setP('stall', e.target.value)} style={{ minHeight: 38, fontSize: 14 }}><option value="">All stores</option>{data?.stalls.map((s) => <option key={s.id} value={s.id}>{s.short_name}</option>)}</select>
        </div>
      </div>
      <ErrorBox error={error} retry={reload} />
      {!data ? <PageLoader /> : (
        <div className="tablewrap">
          <table className="stack">
            <thead><tr><th>Product</th><th>Store</th><th>Measure</th><th className="num">Price</th><th className="num">Stock</th><th>Delivers in</th><th>Status</th><th /></tr></thead>
            <tbody>
              {data.products.map((p) => (
                <tr key={p.id}>
                  <td><Link to={`/admin/products/${p.id}`} className="row g12"><img className="thumb" src={p.image} alt="" style={{ width: 44, height: 44, borderRadius: 10 }} /><b className="w6">{p.name}</b></Link></td>
                  <td><span className="row g8"><img className="av" src={p.stall.image} alt="" style={{ width: 24, height: 24 }} />{p.stall.short_name}</span></td>
                  <td className="muted">{p.measure}</td>
                  <td className="num w6">{naira(p.price)}</td>
                  <td className={`num ${p.stock === 0 ? 'danger w6' : p.state === 'low_stock' ? 'warn w6' : ''}`}>{p.stock}</td>
                  <td className="muted">{p.delivery_label}</td>
                  <td><span className={`pill ${{ live: 'green', sold_out: 'red', low_stock: 'warn', draft: 'latte' }[p.state]}`}>{{ live: 'Live', sold_out: 'Sold out', low_stock: 'Low stock', draft: 'Draft' }[p.state]}</span></td>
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

/* ================= Add / edit product (A03) ================= */
const blank = { name: '', stall_id: '', category_id: '', description: '', origin: '', ships_from: '', delivery_min: 1, delivery_max: 2, status: 'live', group_key: '', tags: '', low_stock_at: 10, featured: false, allow_swap: true, delivery_zones: ['Lagos', 'Ogun', 'Oyo'], variants: [{ measure: '', price: '', stock: '', bulk_price: '' }], images: [] };
const ZONES = ['Lagos', 'Ogun', 'Oyo', 'FCT', 'Enugu', 'Rivers']; // states we deliver to (server: Locations::SERVED)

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

  useEffect(() => {
    const p = existing.data?.product;
    if (!p) return;
    setF({ ...blank, ...p, category_id: p.category_id || '', featured: !!+p.featured, allow_swap: !!+p.allow_swap,
      delivery_zones: (p.delivery_zones || '').split(',').filter(Boolean),
      variants: p.variants.map((v) => ({ id: v.id, measure: v.measure, price: v.price, stock: v.stock, bulk_price: v.bulk_price || '' })),
      images: p.images.map((i) => ({ path: i.path, url: i.url })) });
  }, [existing.data]);

  const stalls = meta.data?.stalls || [];
  const cats = meta.data?.categories || [];
  const stallName = useMemo(() => stalls.find((s) => String(s.id) === String(f?.stall_id)), [stalls, f?.stall_id]);
  if (!f || !meta.data) return <PageLoader />;
  const set = (k) => (e) => { setF({ ...f, [k]: e.target.value }); setErrors({ ...errors, [k]: null }); };
  const setVar = (i, k, v) => setF({ ...f, variants: f.variants.map((x, j) => (j === i ? { ...x, [k]: v } : x)) });

  const upload = async (files) => {
    setUploading(true);
    try {
      const added = [];
      for (const file of files) { const form = new FormData(); form.append('file', file); added.push(await api('/admin/uploads', { method: 'POST', form })); }
      setF((x) => ({ ...x, images: [...x.images, ...added] }));
    } catch (e) { setError(e.message); } finally { setUploading(false); }
  };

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
            <div className="imgs">
              <label className="drop" style={{ flex: '1 1 220px' }}>
                <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" onChange={(e) => upload([...e.target.files])} />
                {uploading ? <Spinner dark /> : <ImagePlus size={26} className="coffee" />}
                <b className="t14">Add photos</b><span className="t12 muted">JPG, PNG or WebP up to 5MB. The first photo is the cover.</span>
              </label>
              {f.images.map((img, i) => (
                <div key={img.path} className="it">
                  <img className="thumb" src={img.url} alt="" style={{ width: 120, height: 120, borderRadius: 14 }} />
                  {i === 0 && <span className="pill dark" style={{ position: 'absolute', left: 8, top: 8, fontSize: 10 }}>COVER</span>}
                  <button className="round" aria-label="Remove photo" onClick={() => setF({ ...f, images: f.images.filter((_, j) => j !== i) })}><X size={14} /></button>
                </div>
              ))}
            </div>
          </div>
          <div className="kpi g14">
            <b className="t16">Product details</b>
            <Field label="Product name" name="name" value={f.name} onChange={set('name')} error={errors.name} />
            <Field label="Description"><textarea value={f.description || ''} onChange={set('description')} placeholder="What makes it good? Where is it from? What is it best for?" /></Field>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 14 }}>
              <Field label="Category"><select value={f.category_id} onChange={set('category_id')}><option value="">Choose…</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
              <Field label="Origin" name="origin" value={f.origin || ''} onChange={set('origin')} placeholder="e.g. Kano" />
              <Field label="Search tags" name="tags" value={f.tags || ''} onChange={set('tags')} placeholder="beans, oloyin" />
              <Field label="Compare group" name="group_key" value={f.group_key || ''} onChange={set('group_key')} placeholder="e.g. palm-oil-5l" />
            </div>
            <span className="t12 muted">Products with the same compare group are shown side by side, so customers can buy from another store when one is sold out.</span>
          </div>
          <div className="kpi g14">
            <b className="t16">Prices &amp; measures</b>
            {errors.variants && <span className="ferr">{errors.variants}</span>}
            <div className="tablewrap" style={{ border: 0 }}>
              <table>
                <thead><tr><th>Measure</th><th>Price (₦)</th><th>Stock</th><th>Bulk price (10+)</th><th /></tr></thead>
                <tbody>
                  {f.variants.map((v, i) => (
                    <tr key={i}>
                      {['measure', 'price', 'stock', 'bulk_price'].map((k) => (
                        <td key={k}><div className="input" style={{ minHeight: 40 }}><input value={v[k]} onChange={(e) => setVar(i, k, e.target.value)} inputMode={k === 'measure' ? 'text' : 'numeric'} placeholder={k === 'measure' ? '1 paint bucket' : ''} style={{ minHeight: 38, fontSize: 14 }} /></div></td>
                      ))}
                      <td><button aria-label="Remove measure" onClick={() => setF({ ...f, variants: f.variants.filter((_, j) => j !== i) })}><X size={16} className="muted" /></button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button className="t14 w6 leaf" style={{ textAlign: 'left' }} onClick={() => setF({ ...f, variants: [...f.variants, { measure: '', price: '', stock: '', bulk_price: '' }] })}>+ Add measure</button>
          </div>
        </div>
        <div className="col g20">
          <div className="kpi g14">
            <b className="t16">Store &amp; delivery</b>
            <Field label="Sold by" error={errors.stall_id}><select value={f.stall_id} onChange={(e) => setF({ ...f, stall_id: e.target.value, ships_from: f.ships_from || '' })}><option value="">Choose a store…</option>{stalls.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
            <Field label="Ships from" name="ships_from" value={f.ships_from || ''} onChange={set('ships_from')} placeholder={stallName ? `${stallName.name}` : 'Market, city'} />
          </div>
          <div className="kpi g14">
            <b className="t16">Delivery</b>
            <div className="row g14">
              <div className="grow"><Field label="Days to deliver (min)" type="number" min="0" name="delivery_min" value={f.delivery_min} onChange={set('delivery_min')} error={errors.delivery_min} /></div>
              <div className="grow"><Field label="Days to deliver (max)" type="number" min="0" name="delivery_max" value={f.delivery_max} onChange={set('delivery_max')} error={errors.delivery_max} /></div>
            </div>
            <span className="t12 muted">0 days = same day.</span>
            <span className="t13 muted">Delivers to</span>
            <div className="chips wrap">{ZONES.map((z) => { const on = f.delivery_zones.includes(z); return <button key={z} className={`chip ${on ? 'on' : ''}`} onClick={() => setF({ ...f, delivery_zones: on ? f.delivery_zones.filter((x) => x !== z) : [...f.delivery_zones, z] })}>{z}</button>; })}</div>
          </div>
          <div className="kpi g14">
            <b className="t16">Visibility</b>
            {[['featured', 'Feature on Home'], ['allow_swap', 'Allow swap from another store when sold out']].map(([k, l]) => (
              <button key={k} className="row between t14" style={{ textAlign: 'left', gap: 12 }} onClick={() => setF({ ...f, [k]: !f[k] })}><span>{l}</span><span className={`toggle ${f[k] ? 'on' : ''}`} /></button>
            ))}
            <Field label="Low-stock alert at (units)" type="number" name="low_stock_at" value={f.low_stock_at} onChange={set('low_stock_at')} />
            <span className="t13 muted">Status: <b className={f.status === 'live' ? 'leaf' : 'warn'}>{f.status === 'live' ? 'Live in the shop' : 'Draft (hidden)'}</b></span>
          </div>
        </div>
      </div>
    </>
  );
}

/* ================= Orders & dispatch (A04) ================= */
export function AdminOrders() {
  const [params, setParams] = useSearchParams();
  const status = params.get('status') || '';
  const open = Number(params.get('open')) || null;
  const { data, error, reload } = useApi(`/admin/orders${status ? `?status=${status}` : ''}`);
  const setOpen = (id) => { const n = new URLSearchParams(params); id ? n.set('open', id) : n.delete('open'); setParams(n, { replace: true }); };
  const c = data?.counts || {};
  const filters = [['', 'All'], ['to_pack', `Paid · to pack (${(c.paid || 0) + (c.packing || 0)})`], ['awaiting_rider', `Awaiting rider (${c.awaiting_rider || 0})`], ['on_the_way', `On the way (${c.on_the_way || 0})`], ['delivered', `Delivered (${c.delivered || 0})`], ['pending_payment', `Unpaid (${c.pending_payment || 0})`], ['issues', 'Issues']];
  return (
    <>
      <Head title="Orders & dispatch" sub="Pack, assign a rider and dispatch number, and track every delivery." />
      <div className="chips">{filters.map(([k, l]) => <button key={k} className={`chip ${status === k ? 'on' : ''}`} onClick={() => { const n = new URLSearchParams(); if (k) n.set('status', k); setParams(n, { replace: true }); }}>{l}</button>)}</div>
      <ErrorBox error={error} retry={reload} />
      <div className="split">
        <div className="tablewrap">{data ? <OrderTable orders={data.orders} selected={open} onSelect={setOpen} /> : <PageLoader />}</div>
        {open ? <OrderPanel id={open} onChange={reload} onClose={() => setOpen(null)} /> : <div className="kpi"><span className="muted t14">Select an order to pack it, assign a rider or update its status.</span></div>}
      </div>
    </>
  );
}

function OrderPanel({ id, onChange, onClose }) {
  const { data, error, setData } = useApi(`/admin/orders/${id}`);
  const [rider, setRider] = useState(null);
  const [dispatch, setDispatch] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  useEffect(() => { if (data) { setRider(data.order.rider_id || data.riders.find((r) => !r.busy)?.id || null); setDispatch(data.order.dispatch_no || data.next_dispatch_no); } }, [data]);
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
      <span className="t13 muted lh">{o.customer?.name} · {o.customer?.phone}
        {o.address.for_other && <><br /><b className="coffee">Receiver: {o.address.recipient} · {o.address.phone}</b> (ordered for someone else)</>}
        <br />{o.address.line}{o.address.area ? `, ${o.address.area}` : ''}, {o.address.city}{o.address.state ? `, ${o.address.state}` : ''}{o.address.landmark ? ` · ${o.address.landmark}` : ''}
        {o.address.instructions && <><br /><b className="coffee">Rider note:</b> {o.address.instructions}</>}
        {o.address.lat != null && <><br /><a className="leaf w6" href={`https://www.google.com/maps/dir/?api=1&destination=${o.address.lat},${o.address.lng}`} target="_blank" rel="noreferrer">Open pin in Google Maps →</a></>}
        <br />{o.delivery_slot} · If sold out: <b>{{ swap: 'swap store', refund: 'refund', call: 'call first' }[o.substitution]}</b></span>
      <div className="divider" />
      {o.groups.map((g) => (
        <div key={g.stall.id} className="col g6">
          <span className="row g8 t13 w6 coffee"><img className="av" src={g.stall.image} alt="" style={{ width: 22, height: 22 }} />{g.stall.name}</span>
          {g.items.map((it, i) => <span key={i} className="t13">{it.qty} × {it.name} <span className="muted">({it.measure})</span></span>)}
        </div>
      ))}
      <div className="row between"><span className="muted t14">Total</span><b>{naira(o.total)} · {paid ? <span className="leaf">Paid</span> : <span className="danger">Unpaid</span>}</b></div>
      {paid && o.status !== 'delivered' && o.status !== 'cancelled' && (
        <>
          <div className="divider" />
          {['paid'].includes(o.status) && <button className="btn soft block" disabled={busy} onClick={() => act('status', { status: 'packing' })}>Mark as packing</button>}
          {o.status === 'packing' && <button className="btn soft block" disabled={busy} onClick={() => act('status', { status: 'awaiting_rider' })}>Packed — ready for rider</button>}
          {o.status !== 'on_the_way' && (
            <>
              <b className="t14">Assign dispatch rider</b>
              {data.riders.slice(0, 5).map((r) => (
                <button key={r.id} className={`option ${rider === r.id ? 'on' : ''}`} onClick={() => setRider(r.id)}>
                  <span className={`radio ${rider === r.id ? 'on' : ''}`} />
                  <span style={{ width: 34, height: 34, borderRadius: '50%', background: 'var(--latte)', color: 'var(--brown)', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}><Bike size={16} /></span>
                  <span className="col grow"><b className="t14">{r.name}</b><span className="t12 muted">{r.bike_plate} · {r.city} · ★ {r.rating}</span></span>
                  <span className={`t12 w6 ${r.busy ? 'warn' : 'leaf'}`}>{r.busy ? 'On a trip' : 'Free'}</span>
                </button>
              ))}
              <Field label="Dispatch number" icon={Ticket} value={dispatch} onChange={(e) => setDispatch(e.target.value)} />
              <button className="btn primary block" disabled={busy || !rider} onClick={() => act('assign', { rider_id: rider, dispatch_no: dispatch })}>{busy && <Spinner />}Assign rider &amp; notify customer</button>
              <span className="t12 muted lh">The customer gets an SMS and an in-app notification with the rider’s name, phone, bike number and dispatch number.</span>
            </>
          )}
          {o.status === 'on_the_way' && (
            <>
              <div className="notice"><Bike size={18} /><span className="t13">{o.rider?.name} · {o.rider?.bike_plate} · <b>{o.dispatch_no}</b><br />Delivery code: <b>{o.delivery_code}</b></span></div>
              <button className="btn green block" disabled={busy} onClick={() => act('status', { status: 'delivered' })}>Mark as delivered</button>
            </>
          )}
          <button className="btn ghost" disabled={busy} onClick={() => window.confirm('Cancel this order and refund the customer’s wallet?') && act('status', { status: 'cancelled' })}>Cancel &amp; refund to wallet</button>
        </>
      )}
      {err && <div className="form-error">{err}</div>}
      <div className="divider" />
      <b className="t14">History</b>
      {o.events.map((e, i) => <span key={i} className="t12 muted">{clock(e.at)} {dateLabel(e.at)} — <b className="coffee">{e.label}</b>{e.note ? ` · ${e.note}` : ''}</span>)}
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
            {m.image && <a href={m.image} target="_blank" rel="noreferrer"><img src={m.image} alt="Customer photo" /></a>}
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
export function AdminStalls() {
  const { data, error } = useApi('/admin/stalls');
  return (
    <>
      <Head title="Stores" sub="The storefronts customers shop from." />
      <ErrorBox error={error} />
      <div className="tablewrap">{!data ? <PageLoader /> : (
        <table className="stack"><thead><tr><th>Store</th><th>Market</th><th>Rating</th><th>Delivery</th><th className="num">Products</th></tr></thead>
          <tbody>{data.stalls.map((s) => (
            <tr key={s.id}><td><Link to={`/stall/${s.slug}`} className="row g10"><img className="av" src={s.image} alt="" style={{ width: 36, height: 36 }} /><b>{s.name}</b></Link></td><td className="muted">{s.market}, {s.city}</td><td>★ {s.rating} <span className="muted">({s.reviews_count})</span></td><td>{s.delivery_label}</td><td className="num">{s.products_count}</td></tr>
          ))}</tbody></table>
      )}</div>
    </>
  );
}

export function AdminRiders() {
  const { data, error } = useApi('/admin/riders');
  return (
    <>
      <Head title="Dispatch riders" />
      <ErrorBox error={error} />
      <div className="tablewrap">{!data ? <PageLoader /> : (
        <table className="stack"><thead><tr><th>Rider</th><th>Phone</th><th>Bike</th><th>City</th><th>Rating</th><th className="num">Active</th><th className="num">Delivered</th></tr></thead>
          <tbody>{data.riders.map((r) => (
            <tr key={r.id}><td className="w6">{r.name}</td><td>{r.phone}</td><td>{r.bike_plate}</td><td>{r.city}</td><td>★ {r.rating}</td><td className="num">{r.active_orders}</td><td className="num">{r.deliveries}</td></tr>
          ))}</tbody></table>
      )}</div>
    </>
  );
}

export function AdminCustomers() {
  const { data, error } = useApi('/admin/customers');
  return (
    <>
      <Head title="Customers" />
      <ErrorBox error={error} />
      <div className="tablewrap">{!data ? <PageLoader /> : (
        <table className="stack"><thead><tr><th>Name</th><th>Phone</th><th>City</th><th className="num">Orders</th><th className="num">Spent</th><th className="num">Wallet</th><th>Joined</th></tr></thead>
          <tbody>{data.customers.map((c) => (
            <tr key={c.id}><td className="w6">{c.name}</td><td>{c.phone}</td><td className="muted">{c.city || '—'}</td><td className="num">{c.orders}</td><td className="num">{naira(c.spent)}</td><td className="num">{naira(c.wallet_balance)}</td><td className="muted">{dateLabel(c.created_at)}</td></tr>
          ))}</tbody></table>
      )}</div>
    </>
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
  const { user } = useAuth();
  const { data, error, reload } = useApi('/admin/seasons');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  if (user.role !== 'admin') return <Empty title="Admins only" text="Ask an admin to change the seasonal design." />;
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
