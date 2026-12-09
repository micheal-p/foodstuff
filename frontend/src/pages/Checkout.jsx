import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Lock, MapPin, ShieldCheck, Tag, UserRound, Wallet } from 'lucide-react';
import { MHead, WHead, Field, ErrorBox, Spinner, Checkbox } from '../components/ui';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { api, deliverySlots, naira } from '../lib/api';
import { useConfig } from '../lib/config';
import { Summary, useQuote } from './Cart';
import { stateLabel, useLocationPick } from '../context/LocationContext';
import { AddressForm, addressErrors, emptyAddress } from '../components/AddressForm';

const SUBS = [['swap', 'Get it from another store', 'Same item, similar price'], ['refund', 'Refund to my wallet', ''], ['call', 'Call me first', '']];
/** Old saved drafts stored a city but no state: work out the state, or drop the city. */
const CITY_STATE = { lagos: 'Lagos', ibadan: 'Oyo', abuja: 'FCT', 'port harcourt': 'Rivers', enugu: 'Enugu', abeokuta: 'Ogun' };
function draftAddress(a) {
  if (!a || a.state) return a || {};
  const s = CITY_STATE[String(a.city || '').trim().toLowerCase()];
  return s ? { ...a, state: s } : { ...a, city: '' };
}
const emptyAddr = emptyAddress;

/**
 * Checkout (M10 / W04). No account needed: guests give their name, WhatsApp number and (optionally) email
 * and pay with Paystack. Creating an account is optional and changes nothing about the order.
 */
export default function Checkout() {
  const cart = useCart();
  const { user, ready, signIn } = useAuth();
  const config = useConfig();
  const nav = useNavigate();
  const draft = useMemo(() => cart.draft() || {}, []); // eslint-disable-line react-hooks/exhaustive-deps
  const slots = useMemo(() => (config.slots ? config.slots.map((v) => ({ value: v })) : deliverySlots()), [config.slots]);

  const L = useLocationPick();
  const [addr, setAddr] = useState({ ...emptyAddr, state: L.served ? L.state : 'Lagos', area: L.served ? L.area : '', ...draftAddress(draft.address) });
  // Chowdeck-style: the order can be for someone else, at their place; they get the code and tracking link by email, or you share it on WhatsApp.
  const [forOther, setForOther] = useState(!!draft.recipient?.for_other);
  const [other, setOther] = useState({ name: '', phone: '', email: '', whatsapp: '', wa_same: true, notify: true, ...(draft.recipient || {}) });
  const [addresses, setAddresses] = useState(null);
  const [addressId, setAddressId] = useState(draft.address_id || null);
  const [newAddr, setNewAddr] = useState(false);
  const [slotPick, setSlot] = useState(draft.slot || null);
  const slot = slots.some((s) => s.value === slotPick) ? slotPick : slots[0].value;
  const [guest, setGuest] = useState({ name: '', whatsapp: '', email: '', create_account: false, password: '', ...(draft.guest || {}), password: '' });
  const [sub, setSub] = useState(draft.substitution || 'swap');
  const [method, setMethod] = useState('paystack');
  const [promo, setPromo] = useState(draft.promo || '');
  const [promoInput, setPromoInput] = useState(draft.promo || '');
  const [errors, setErrors] = useState({});
  const [error, setError] = useState(null);
  const [paying, setPaying] = useState(false);
  const savedAddr = addresses?.find((a) => a.id === addressId);
  const usingSaved = !!(user && addresses?.length && !newAddr && addressId);
  const deliverState = usingSaved ? savedAddr?.state : addr.state;
  const dest = usingSaved ? { address_id: addressId } : (addr.lat != null ? { lat: addr.lat, lng: addr.lng, exact: !!addr.pinned, area: addr.area, city: addr.city } : { area: addr.area, city: addr.city });
  const { quote, error: quoteError, refresh: refreshQuote } = useQuote(promo, deliverState, dest);

  // Keep everything the customer typed, so nothing is lost while they sign up.
  useEffect(() => {
    cart.saveDraft({ address: addr, address_id: addressId, slot, substitution: sub, promo, recipient: { ...other, for_other: forOther }, guest: { ...guest, password: '' } });
  }, [addr, addressId, slot, sub, promo, other, forOther, guest]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!user) { setAddresses(null); return; }
    api('/me/addresses').then((d) => {
      setAddresses(d.addresses);
      // Prefilled every time: the address used last time, else the default one.
      if (d.addresses.length && !d.addresses.some((a) => a.id === addressId)) {
        setAddressId((d.addresses.find((a) => a.id === d.last_used_id) || d.addresses.find((a) => a.is_default) || d.addresses[0]).id);
      }
      if (!d.addresses.length) setNewAddr(true);
      const last = !draft.address?.line && d.last_address;
      setAddr((a) => ({ ...a, ...(last ? { ...last, pinned: last.lat != null } : {}), recipient: a.recipient || user.name, phone: a.phone || user.phone }));
    }).catch(() => setNewAddr(true));
  }, [user]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!cart.items.length) return <Navigate to="/cart" replace />;

  const set = (k) => (e) => { setAddr((a) => ({ ...a, [k]: e.target.value })); setErrors((x) => ({ ...x, [k]: null })); };

  const validateAddress = () => {
    const e = usingSaved ? {} : addressErrors(addr);
    if (!user) {
      if (guest.name.trim().length < 2) e.guest_name = 'Enter your name.';
      if (!/^\+?[0-9 ]{10,16}$/.test(guest.whatsapp.trim())) e.guest_whatsapp = 'Enter your WhatsApp number, e.g. 0803 000 0000.';
      if (guest.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guest.email.trim())) e.guest_email = 'Enter a valid email, or leave it empty.';
      if (guest.create_account && guest.password.length < 8) e.guest_password = 'Use at least 8 characters.';
    }
    if (forOther) {
      if (other.name.trim().length < 2) e.other_name = 'Who is receiving it?';
      if (!/^\+?[0-9 ]{10,16}$/.test(other.phone.trim())) e.other_phone = 'Enter their phone number.';
      if (!other.wa_same && !/^\+?[0-9 ]{10,16}$/.test((other.whatsapp || '').trim())) e.other_whatsapp = 'Enter their WhatsApp number, or tick “same number”.';
      if ((other.email || '').trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(other.email.trim())) e.other_email = 'Enter a valid email, or leave it empty.';
    }
    setErrors(e);
    return !Object.keys(e).length;
  };

  const pay = async () => {
    setError(null);
    if (!validateAddress()) { document.getElementById(!user && !document.querySelector('#address .ferr') ? 'details' : 'address')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    if (quote?.problems.length) { setError(new Error(quote.problems.some((p) => p.message.includes('deliver')) ? `Some items can’t be delivered to ${stateLabel(deliverState)}. Remove them in your basket or choose another store.` : 'Some items are sold out. Go back to your basket to change them.')); return; }
    if (user && !user.guest && !user.phone_verified) { nav('/verify', { state: { next: '/checkout' } }); return; }

    setPaying(true);
    try {
      const asGuest = !user || user.guest;
      const r = await api(asGuest ? '/orders/guest' : '/orders', {
        method: 'POST',
        body: {
          items: cart.payload, promo_code: promo || null, delivery_slot: slot, substitution: sub, payment_method: asGuest ? 'paystack' : method,
          ...(usingSaved && !asGuest ? { address_id: addressId } : { address: asGuest && !forOther ? { ...addr, recipient: guest.name || user?.name, phone: guest.whatsapp || user?.phone } : addr, save_address: !forOther }),
          ...(asGuest ? { guest: { name: guest.name || user?.name, whatsapp: guest.whatsapp || user?.phone, email: guest.email.trim(), create_account: guest.create_account, password: guest.password } } : {}),
          recipient: forOther ? { for_other: true, name: other.name, phone: other.phone, whatsapp: other.wa_same ? '' : other.whatsapp, email: (other.email || '').trim(), notify: other.notify } : null,
          expected_delivery_fee: quote?.delivery_fee,
        },
      });
      if (r.token) signIn(r.token, r.user);
      if (r.paid) { cart.clear(); nav(`/payment/done?ref=${r.order.ref}`, { replace: true }); return; }
      if (r.test_mode) { nav(`/payment/test?reference=${encodeURIComponent(r.reference)}`, { state: { order: r.order }, replace: true }); return; }
      window.location.assign(r.authorization_url);
    } catch (e) {
      setError(e);
      const fromServer = Object.fromEntries(Object.entries(e.errors || {}).filter(([k]) => /^(recipient|guest)\./.test(k))
        .map(([k, v]) => (k.startsWith('guest.') ? [`guest_${k.slice(6)}`, v] : [`other_${k.slice(10)}`, v])));
      if (Object.keys(fromServer).length) setErrors((x) => ({ ...x, ...fromServer }));
      if (e.errors?.code === 'phone_unverified') nav('/verify', { state: { next: '/checkout' } });
      if (e.errors?.code === 'delivery_changed') refreshQuote();
      if (e.errors?.code === 'slot_closed') setSlot(null);
      setPaying(false);
    }
  };

  const AddressCard = (
    <div id="address" className="box col g12 pad">
      <div className="row between"><b className="t14 row g8"><MapPin size={18} className="leaf" />Delivery address</b>
        {usingSaved && <button className="t13 w6 leaf" onClick={() => setNewAddr(true)}>+ New address</button>}
        {user && addresses?.length > 0 && newAddr && <button className="t13 w6 leaf" onClick={() => setNewAddr(false)}>Use saved</button>}
      </div>
      {usingSaved ? (
        <div className="col g8">
          {addresses.map((a) => (
            <button key={a.id} className={`option ${a.id === addressId ? 'on' : ''}`} onClick={() => setAddressId(a.id)}>
              <span className={`radio ${a.id === addressId ? 'on' : ''}`} />
              <span className="col g4"><b className="t14">{a.label} · {a.recipient}</b><span className="t13 muted lh">{a.line}{a.area ? `, ${a.area}` : ''}, {a.city}, {stateLabel(a.state)}{a.landmark ? <><br />Landmark: {a.landmark}</> : null} · {a.phone}</span></span>
            </button>
          ))}
        </div>
      ) : (
        <AddressForm value={addr} onChange={setAddr} errors={errors} clearError={(k) => setErrors((x) => ({ ...x, [k]: null }))}
          onNotServed={(m) => setError(new Error(m))} idPrefix="co" />
      )}
    </div>
  );

  const setO = (k) => (e) => { setOther((o) => ({ ...o, [k]: e.target.value })); setErrors((x) => ({ ...x, [`other_${k}`]: null })); };
  const RecipientCard = (
    <div id="recipient" className="box col g12 pad">
      <b className="t14 row g8"><UserRound size={18} className="leaf" />Who is receiving this order?</b>
      <div className="seg">
        <button type="button" className={!forOther ? 'on' : ''} onClick={() => setForOther(false)}>Me</button>
        <button type="button" className={forOther ? 'on' : ''} onClick={() => setForOther(true)}>Someone else</button>
      </div>
      {!forOther ? (
        <span className="t13 muted lh">{user && !user.guest ? `${user.name} · ${user.phone}. The rider will call this number.` : 'You. The rider will call your WhatsApp number above.'}</span>
      ) : (
        <div className="col g10">
          <span className="t13 muted lh">Sending food to family or a friend? Put their address above and their details here. The rider will call them, not you.</span>
          <div className="grid-2">
            <Field label="Their name" name="other_name" value={other.name} onChange={setO('name')} error={errors.other_name} placeholder="e.g. Mummy Tolu" />
            <Field label="Their phone number" name="other_phone" type="tel" value={other.phone} onChange={setO('phone')} error={errors.other_phone} placeholder="0803 000 0000" />
          </div>
          <Checkbox checked={other.wa_same} onChange={(v) => setOther((o) => ({ ...o, wa_same: v }))}>Their number is on WhatsApp</Checkbox>
          {!other.wa_same && <Field label="Their WhatsApp number" name="other_whatsapp" type="tel" value={other.whatsapp} onChange={setO('whatsapp')} error={errors.other_whatsapp} placeholder="0803 000 0000" />}
          <Field label="Their email (optional)" name="other_email" type="email" autoComplete="off" value={other.email || ''} onChange={setO('email')} error={errors.other_email} placeholder="So we can email them the code" />
          <Checkbox checked={other.notify} onChange={(v) => setOther((o) => ({ ...o, notify: v }))}>Email them the delivery code and tracking link</Checkbox>
          <span className="t12 muted lh">After you pay, you can also send them the code on WhatsApp from your order page.</span>
        </div>
      )}
    </div>
  );

  const SlotPicker = (
    <div className="col g10">
      <b className="t14">Delivery time</b>
      <div className="row g8 wrap">
        {slots.map((s) => (
          <button key={s.value} className={`slot ${slot === s.value ? 'on' : ''}`} style={{ minWidth: 140 }} onClick={() => setSlot(s.value)}>
            <b className="t14">{s.day || s.value}</b>{s.time && <span>{s.time}</span>}
          </button>
        ))}
      </div>
      <span className="t12 muted lh">Order before {((config.same_day_cutoff ?? 14) % 12) || 12}{(config.same_day_cutoff ?? 14) >= 12 ? 'pm' : 'am'} for same-day delivery. Later orders arrive tomorrow morning.</span>
    </div>
  );

  const SubPicker = (
    <div className="box col g12 pad">
      <b className="t14">If an item is sold out</b>
      {SUBS.map(([k, a, b]) => (
        <button key={k} className="row g10" style={{ textAlign: 'left' }} onClick={() => setSub(k)}>
          <span className={`radio ${sub === k ? 'on' : ''}`} />
          <span className="col"><span className="t14 w5">{a}</span>{b && <span className="t12 muted">{b}</span>}</span>
        </button>
      ))}
    </div>
  );

  const PaymentPicker = (
    <div className="box col g12 pad">
      <b className="t14">Payment</b>
      <button className="row g12" style={{ textAlign: 'left' }} onClick={() => setMethod('paystack')}>
        <span className={`radio ${method === 'paystack' ? 'on' : ''}`} />
        <span className="col grow"><span className="t14 w6">Pay now with Paystack</span><span className="t12 muted">Card · Bank transfer · USSD</span></span>
        <span className="pill latte"><ShieldCheck size={14} />Secure</span>
      </button>
      {user && !user.guest && (
        <button className="row g12" style={{ textAlign: 'left', opacity: user.wallet_balance >= (quote?.total || 0) ? 1 : .5 }}
          disabled={user.wallet_balance < (quote?.total || 0)} onClick={() => setMethod('wallet')}>
          <span className={`radio ${method === 'wallet' ? 'on' : ''}`} />
          <span className="col grow"><span className="t14 w6">Foodstuff wallet</span><span className="t12 muted">Balance {naira(user.wallet_balance)}{user.wallet_balance < (quote?.total || 0) ? ' · not enough for this order' : ''}</span></span>
          <Wallet size={18} className="coffee" />
        </button>
      )}
    </div>
  );

  const PromoBox = (
    <form className="col g6" onSubmit={(e) => { e.preventDefault(); setPromo(promoInput.trim().toUpperCase()); }}>
      <div className="input" style={{ paddingRight: 6 }}>
        <Tag size={18} className={quote?.promo?.valid ? 'leaf' : ''} />
        <input value={promoInput} onChange={(e) => setPromoInput(e.target.value)} placeholder="Promo code" aria-label="Promo code" />
        <button className="btn sm soft">Apply</button>
      </div>
      {quote?.promo && <span className={`t12 w5 ${quote.promo.valid ? 'leaf' : 'danger'}`}>{quote.promo.message}</span>}
    </form>
  );

  const setG = (k) => (e) => { setGuest((g) => ({ ...g, [k]: e.target.value })); setErrors((x) => ({ ...x, [`guest_${k}`]: null })); };
  const DetailsCard = !user && ready && (
    <div id="details" className="box col g12 pad">
      <div className="row between"><b className="t14 row g8"><UserRound size={18} className="leaf" />Your details</b>
        <Link to="/signin" state={{ next: '/checkout' }} className="t13 w6 leaf">Have an account? Sign in</Link></div>
      <span className="t13 muted lh">No account needed. We’ll send your order updates on WhatsApp{guest.email ? ' and email' : ''}.</span>
      <div className="grid-2">
        <Field label="Name" name="guest_name" autoComplete="name" value={guest.name} onChange={setG('name')} error={errors.guest_name} placeholder="Your full name" />
        <Field label="WhatsApp number" name="guest_whatsapp" type="tel" autoComplete="tel" value={guest.whatsapp} onChange={setG('whatsapp')} error={errors.guest_whatsapp} placeholder="0803 000 0000" />
      </div>
      <Field label="Email (optional)" name="guest_email" type="email" autoComplete="email" value={guest.email} onChange={setG('email')} error={errors.guest_email} placeholder="For your receipt and delivery code" />
      <Checkbox checked={guest.create_account} onChange={(v) => setGuest((g) => ({ ...g, create_account: v }))}>Also create an account (optional): faster checkout next time</Checkbox>
      {guest.create_account && <Field label="Choose a password" name="guest_password" type="password" autoComplete="new-password" value={guest.password} onChange={setG('password')} error={errors.guest_password} placeholder="At least 8 characters" />}
    </div>
  );

  const payLabel = method === 'wallet' && user && !user.guest ? `Pay ${quote ? naira(quote.total) : ''} from wallet` : `Pay ${quote ? naira(quote.total) : ''} with Paystack`;
  const PayButton = (
    <button className="btn green block" disabled={!quote || paying} onClick={pay}>
      {paying ? <Spinner /> : <Lock size={18} />}{paying ? 'Opening secure payment…' : payLabel}
    </button>
  );

  return (
    <>
      <MHead title="Checkout" backTo="/cart" />
      <div className="page">
        <WHead title="Checkout" right={<span className="row g8 t14 muted"><Lock size={16} />Secure checkout</span>} />
        <div className="layout-2">
          <div className="col g16">
            {DetailsCard}
            {AddressCard}
            {RecipientCard}
            {SlotPicker}
            {SubPicker}
            {PaymentPicker}
          </div>
          <div className="card col g16 pad-lg">
            <b className="t18">Order summary</b>
            {quote?.groups.map((g) => (
              <div key={g.stall.id} className="col g10">
                <span className="row g8 t13 w6 coffee"><img decoding="async" loading="lazy" className="av" src={g.stall.image} alt="" style={{ width: 22, height: 22 }} />{g.stall.name}<span className="grow" /><span className="t12 leaf w5">{g.delivery_label}</span></span>
                {g.items.map((it) => (
                  <div key={it.variant_id} className="row g12">
                    <img decoding="async" loading="lazy" className="thumb" src={it.image} alt="" style={{ width: 48, height: 48 }} />
                    <div className="col grow"><b className="t14 w6">{it.name}</b><span className="t12 muted">{it.measure} × {it.qty}</span></div>
                    <b className="t14 nowrap">{naira(it.line_total)}</b>
                  </div>
                ))}
              </div>
            ))}
            {PromoBox}
            <Summary quote={quote} />
            <ErrorBox error={error || quoteError} />
            <div className="w-only col g10">{PayButton}<span className="t12 muted lh" style={{ textAlign: 'center' }}>By placing this order you agree to our <Link to="/legal/terms" className="link">Terms</Link> and <Link to="/legal/refunds" className="link">Refund Policy</Link>.</span></div>
          </div>
        </div>
      </div>
      <div className="sticky-bar m-sticky">{PayButton}</div>
      <div className="m-only" style={{ height: 40 }} />

    </>
  );
}

