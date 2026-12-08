import DeliveryCode from '../components/DeliveryCode';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Check, Copy, Lock, X, AlertTriangle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { api, naira } from '../lib/api';
import { PageLoader, ErrorBox, Spinner } from '../components/ui';

/**
 * Test payment page. Only used while PAYSTACK_SECRET_KEY is not set on the server.
 * With a real key, customers go to Paystack’s own checkout instead.
 */
export function TestPayment() {
  const [params] = useSearchParams();
  const { state } = useLocation();
  const nav = useNavigate();
  const { user } = useAuth();
  const reference = params.get('reference');
  const order = state?.order;
  const [tab, setTab] = useState('Transfer');
  const [copied, setCopied] = useState(false);
  const [left, setLeft] = useState(30 * 60);
  useEffect(() => { const t = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000); return () => clearInterval(t); }, []);
  const go = (ok) => nav(`/payment/callback?reference=${encodeURIComponent(reference)}&test=${ok ? 1 : 0}`, { replace: true });
  const copy = async () => { try { await navigator.clipboard.writeText('7810254963'); setCopied(true); } catch { /* clipboard blocked */ } };

  return (
    <div className="overlay" style={{ position: 'fixed' }}>
      <div className="sheet col g16" role="dialog" aria-label="Test payment">
        <div className="grab m-only" />
        <div className="pill warn" style={{ alignSelf: 'center' }}>Test mode — no real money moves</div>
        <div className="row between">
          <div className="col"><span className="t12 muted">{user?.email || user?.phone}</span><b className="t14">Pay <span className="leaf">NGN {order ? order.total.toLocaleString() : ''}</span></b></div>
          <span className="t12 w7 coffee">Order {order?.ref}</span>
        </div>
        <div className="row g8">{['Card', 'Transfer', 'USSD'].map((t) => <button key={t} className={`chip ${tab === t ? 'on' : ''}`} style={{ flex: 1, justifyContent: 'center' }} onClick={() => setTab(t)}>{t}</button>)}</div>
        <div className="col g10" style={{ background: 'var(--cream)', borderRadius: 18, padding: 18, border: '1px solid var(--line)' }}>
          {tab === 'Transfer' && <>
            <span className="t13 muted">Transfer exactly</span><b className="t24">NGN {order?.total.toLocaleString()}</b>
            <div className="divider" />
            <div className="summary-row"><span>Bank</span><b>Test Bank</b></div>
            <div className="summary-row"><span>Account number</span><button className="row g6 w7" onClick={copy}>7810 254 963 {copied ? <Check size={16} className="leaf" /> : <Copy size={16} className="leaf" />}</button></div>
            <div className="summary-row"><span>Account name</span><b>Foodstuff Checkout</b></div>
            <div className="summary-row"><span>Expires in</span><b className="danger">{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</b></div>
          </>}
          {tab === 'Card' && <>
            <span className="t13 muted">Test card</span><b className="t18">4084 0840 8408 4081</b>
            <div className="summary-row"><span>Expiry</span><b>12/30</b></div><div className="summary-row"><span>CVV</span><b>408</b></div>
          </>}
          {tab === 'USSD' && <><span className="t13 muted">Dial on your phone</span><b className="t24">*737*000*{order?.total}#</b></>}
        </div>
        <button className="btn primary block" onClick={() => go(true)}>{tab === 'Transfer' ? 'I’ve sent the money' : 'Complete test payment'}</button>
        <button className="btn ghost" onClick={() => go(false)}>Cancel payment</button>
        <span className="row g6 t12 muted center"><Lock size={14} />Add your Paystack keys on the server to take real payments.</span>
      </div>
    </div>
  );
}

/** Paystack sends customers back here (callback_url). We confirm the payment on the server. */
export function PaymentCallback() {
  const [params] = useSearchParams();
  const nav = useNavigate();
  const cart = useCart();
  const reference = params.get('reference') || params.get('trxref');
  const test = params.get('test');
  const [state, setState] = useState({ loading: true });
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return; ran.current = true;
    api('/payments/verify', { method: 'POST', body: { reference, ...(test !== null ? { test_confirm: test === '1' } : {}) } })
      .then((r) => {
        if (r.paid) { cart.clear(); nav(`/payment/done?ref=${r.order.ref}`, { replace: true }); } else setState({ order: r.order, failed: true });
      })
      .catch((error) => setState({ error }));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const retry = async () => {
    setState((s) => ({ ...s, retrying: true }));
    try {
      const r = await api(`/orders/${state.order.ref}/pay`, { method: 'POST' });
      if (r.test_mode) nav(`/payment/test?reference=${encodeURIComponent(r.reference)}`, { state: { order: r.order }, replace: true });
      else window.location.assign(r.authorization_url);
    } catch (error) { setState((s) => ({ ...s, error, retrying: false })); }
  };

  if (state.loading) return <div className="col g12" style={{ alignItems: 'center', padding: 80 }}><Spinner dark /><span className="muted">Confirming your payment…</span></div>;
  return (
    <div className="page col g16" style={{ alignItems: 'center', textAlign: 'center', paddingTop: 70, maxWidth: 480 }}>
      <span style={{ width: 80, height: 80, borderRadius: '50%', background: '#FBE5E1', color: 'var(--danger)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{state.error ? <AlertTriangle size={34} /> : <X size={36} />}</span>
      <span className="t24 w7">{state.error ? 'We couldn’t confirm this payment' : 'Payment not completed'}</span>
      <p className="muted lh">{state.error ? state.error.message : 'No money was taken. Your basket is still saved — you can try again.'}</p>
      {state.order && <button className="btn primary block" onClick={retry} disabled={state.retrying}>{state.retrying ? <Spinner /> : null}Try paying again</button>}
      <Link to="/cart" className="btn outline block">Back to basket</Link>
      <Link to="/support/new" className="link t14">Contact support</Link>
    </div>
  );
}

/** Order placed (M12). */
export function PaymentDone() {
  const [params] = useSearchParams();
  const ref = params.get('ref');
  const [order, setOrder] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => { api(`/orders/${ref}`).then((d) => setOrder(d.order)).catch(setError); }, [ref]);
  if (error) return <div className="page" style={{ paddingTop: 30 }}><ErrorBox error={error} /></div>;
  if (!order) return <PageLoader />;
  const first = order.groups[0]?.stall;
  return (
    <div className="page col g16" style={{ alignItems: 'center', textAlign: 'center', paddingTop: 56, maxWidth: 520 }}>
      <span style={{ width: 96, height: 96, borderRadius: '50%', background: 'var(--leafsoft)', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 0 0 14px rgba(63,163,77,.08)' }}>
        <span style={{ width: 64, height: 64, borderRadius: '50%', background: 'var(--leaf)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Check size={32} /></span>
      </span>
      <span className="t28 w7" style={{ marginTop: 12 }}>Payment received!</span>
      <span className="t15 muted lh">Your order is being packed and quality checked. We’ll notify you when the rider is on the way.</span>
      <div className="box col g10 pad" style={{ width: '100%', textAlign: 'left' }}>
        <div className="summary-row"><span>Order number</span><b>#{order.ref}</b></div>
        <div className="summary-row"><span>Paid</span><b>{naira(order.total)} · {order.payment_method === 'wallet' ? 'Wallet' : 'Paystack'}</b></div>
        <div className="summary-row"><span>Delivery</span><b style={{ textAlign: 'right' }}>{order.delivery_slot}</b></div>
      </div>
      <div style={{ width: '100%', textAlign: 'left' }}><DeliveryCode code={order.delivery_code} forOther={order.address?.for_other && order.address?.notify_recipient} recipient={order.address?.recipient} /></div>
      {first && (
        <div className="notice" style={{ width: '100%', textAlign: 'left' }}>
          <img decoding="async" loading="lazy" className="av" src={first.image} alt="" style={{ width: 44, height: 44 }} />
          <span className="t13 coffee lh"><b>{first.name}</b> is packing your order now. Every item is quality checked before it leaves the store.</span>
        </div>
      )}
      <Link to={`/orders/${order.ref}`} className="btn primary block">Track my order</Link>
      <Link to={`/orders/${order.ref}/receipt`} className="btn outline block">View receipt</Link>
      <Link to="/" className="link t14">Continue shopping</Link>
    </div>
  );
}
