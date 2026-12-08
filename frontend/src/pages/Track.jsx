import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Bike, Hash, MapPin, PackageSearch, Phone, Store } from 'lucide-react';
import { MHead, WHead, Field, Spinner } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { api, dateLabel, naira } from '../lib/api';
import { Timeline } from './Orders';
import { useSeo } from '../lib/seo';

const pillFor = (s) => ({ delivered: 'green', on_the_way: 'dark', paid: 'latte', packing: 'warn', awaiting_rider: 'warn', pending_payment: 'red', cancelled: 'red' }[s] || 'latte');

/** Track an order by its ID, no sign-in needed (the phone number on the order must match). */
export default function Track() {
  const { ref: refParam } = useParams();
  const { user } = useAuth();
  const nav = useNavigate();
  const [ref, setRef] = useState(refParam || '');
  const [phone, setPhone] = useState('');
  const [result, setResult] = useState(null);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  useSeo({ title: 'Track your order', path: '/track', description: 'Track your Foodstuff order with your order ID and phone number: packing, rider and delivery status.' });

  const lookup = async (e) => {
    e?.preventDefault(); setError(null); setErrors({});
    const r = ref.trim().toUpperCase();
    if (!/^(FS-)?\d{5}$/.test(r)) { setErrors({ ref: 'Enter your order ID, e.g. FS-16255.' }); return; }
    if (!user && phone.trim().length < 10) { setErrors({ phone: 'Enter the phone number used for this order.' }); return; }
    setBusy(true);
    try {
      const d = await api('/track', { method: 'POST', body: { ref: r, phone } });
      if (d.owner) { nav(`/orders/${d.order.ref}`); return; }
      setResult(d.order);
    } catch (err) { setError(err.message); setErrors(err.errors || {}); setResult(null); } finally { setBusy(false); }
  };
  // Signed-in owners opening /track/FS-12345 go straight to their order.
  useEffect(() => { if (refParam && user) lookup(); }, [refParam, user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const o = result;
  return (
    <>
      <MHead title="Track an order" />
      <div className="page col g16" style={{ maxWidth: 640, paddingBottom: 40 }}>
        <WHead title="Track an order" sub="Use the order ID from your email or receipt" />
        <form className="box col g14 pad" onSubmit={lookup} noValidate>
          <div className="row g10"><span className="ibtn" style={{ background: 'var(--leafsoft)', border: 0, color: 'var(--leaf)' }}><PackageSearch size={20} /></span>
            <span className="t14 coffee lh">Enter your order ID and the phone number you ordered with{user ? ' (not needed for your own orders)' : ''}. No sign-in needed.</span></div>
          <div className="grid-2">
            <Field label="Order ID" name="ref" icon={Hash} placeholder="FS-16255" value={ref} onChange={(e) => setRef(e.target.value)} error={errors.ref} autoCapitalize="characters" inputMode="text" />
            {(!user || phone || errors.phone || error) && <Field label={user ? 'Phone number (for someone else’s order)' : 'Phone number'} name="phone" icon={Phone} type="tel" placeholder="0803 000 0000" value={phone} onChange={(e) => setPhone(e.target.value)} error={errors.phone} autoComplete="tel" />}
          </div>
          {error && !errors.ref && !errors.phone && <div className="form-error">{error}</div>}
          <button className="btn primary block" disabled={busy}>{busy ? <Spinner /> : <PackageSearch size={18} />}Track order</button>
        </form>

        {o && (
          <div className="card col g16 pad-lg">
            <div className="row between g12" style={{ alignItems: 'flex-start' }}>
              <div className="col g4"><b className="t20">#{o.ref}</b><span className="t13 muted">Placed {dateLabel(o.created_at)} · {o.item_count} item{o.item_count > 1 ? 's' : ''} · {naira(o.total)}</span></div>
              <span className={`pill ${pillFor(o.status)}`}>{o.status_label}</span>
            </div>
            {o.payment_status !== 'paid' && <div className="form-error">This order hasn’t been paid yet. Sign in to finish payment.</div>}
            <div className="col g8">
              <span className="row g8 t14"><MapPin size={16} className="leaf" />Delivering to {o.area} · {o.delivery_slot}</span>
              <span className="row g8 t14"><Store size={16} className="leaf" />{o.stores.map((s) => s.name).join(', ')}</span>
              {o.rider && <span className="row g8 t14"><Bike size={16} className="leaf" />{o.rider.name} is your rider{o.dispatch_no ? ` · Dispatch no. ${o.dispatch_no}` : ''}</span>}
            </div>
            <Timeline o={o} />
            <span className="t12 muted lh">For your safety, the full address and delivery code are only shown when you sign in.</span>
            <div className="row g10 wrap">
              <Link to="/signin" state={{ next: `/orders/${o.ref}` }} className="btn primary grow">Sign in for full details</Link>
              <Link to="/support" className="btn outline grow">Get help</Link>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
