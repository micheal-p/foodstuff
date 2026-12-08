import { useState } from 'react';
import { Bike, CheckCircle2, LogOut, MapPin, Navigation, Package, RefreshCw, Store } from 'lucide-react';
import { useApi, ErrorBox, PageLoader, Empty, Logo, Spinner, Sheet } from '../components/ui';
import { ContactButtons } from '../components/Contact';
import { useAuth } from '../context/AuthContext';
import { api, clock } from '../lib/api';
import { stateLabel } from '../context/LocationContext';

/** The rider app: only this rider's deliveries. Big buttons, made for a phone on a bike. */
export default function Rider() {
  const { logout } = useAuth();
  const { data, error, reload, setData } = useApi('/rider/deliveries');
  const [busy, setBusy] = useState(null);
  const [err, setErr] = useState(null);
  const [codeFor, setCodeFor] = useState(null);
  const [code, setCode] = useState('');
  const [done, setDone] = useState(null);

  const step = async (o, s) => {
    setBusy(`${o.id}:${s}`); setErr(null);
    try { setData(await api(`/rider/deliveries/${o.id}/step`, { method: 'POST', body: { step: s } })); }
    catch (x) { setErr(x.message); } finally { setBusy(null); }
  };
  const deliver = async (e) => {
    e.preventDefault(); setBusy('code'); setErr(null);
    try { setData(await api(`/rider/deliveries/${codeFor.id}/delivered`, { method: 'POST', body: { code } })); setDone(codeFor.ref); setCodeFor(null); setCode(''); }
    catch (x) { setErr(x.message); } finally { setBusy(null); }
  };

  return (
    <div className="rider">
      <header className="row between g10" style={{ padding: '14px 16px', background: '#fff', borderBottom: '1px solid var(--line)', position: 'sticky', top: 0, zIndex: 5 }}>
        <Logo width={110} />
        <div className="row g6">
          <button className="btn ghost sm" onClick={reload} aria-label="Refresh"><RefreshCw size={18} /></button>
          <button className="btn ghost sm" onClick={logout} aria-label="Sign out"><LogOut size={18} /></button>
        </div>
      </header>
      <main className="col g14" style={{ padding: 16, maxWidth: 640, margin: '0 auto' }}>
        <ErrorBox error={error} retry={reload} />
        {!data ? (!error && <PageLoader />) : (
          <>
            <div className="row g10"><Bike size={22} className="leaf" /><div className="col"><b className="t18">Hi {data.rider.name.split(' ')[0]}</b><span className="t13 muted">{data.rider.bike_plate} · {data.rider.city}</span></div></div>
            {done && <div className="form-note row g8"><CheckCircle2 size={18} />Order #{done} delivered. The customer and dispatch have been told.</div>}
            {err && !codeFor && <div className="form-error">{err}</div>}
            <b className="t16">To deliver ({data.open.length})</b>
            {!data.open.length && <Empty icon={Package} title="No deliveries right now" text="New ones show up here, and dispatch also emails you." />}
            {data.open.map((o) => (
              <article key={o.id} className="box col g12 pad">
                <div className="row between g8"><b className="t18">#{o.ref}</b><span className={`pill ${o.arrived ? 'warn' : o.picked_up ? 'green' : 'latte'}`}>{o.arrived ? 'At the door' : o.picked_up ? 'On the road' : 'Pick up'}</span></div>
                {o.delivery_slot && <span className="t13 muted">Deliver: {o.delivery_slot}</span>}
                <div className="col g6">
                  <span className="t12 w6 muted">PICK UP FROM</span>
                  {o.pickup.map((p) => <span key={p} className="row g8 t14"><Store size={16} />{p}</span>)}
                  <details><summary className="t13 w6 brown" style={{ cursor: 'pointer' }}>{o.item_count} items</summary>
                    <ul className="t13 lh" style={{ margin: '6px 0 0', paddingLeft: 18 }}>{o.items.map((i, n) => <li key={n}>{i.qty} × {i.name} ({i.measure}) · {i.store}</li>)}</ul>
                  </details>
                </div>
                <div className="col g6">
                  <span className="t12 w6 muted">DELIVER TO</span>
                  <b className="t15">{o.to.name}{o.to.for_other && <span className="pill latte" style={{ marginLeft: 6 }}>Gift / for someone</span>}</b>
                  <span className="row g8 t14" style={{ alignItems: 'flex-start' }}><MapPin size={16} style={{ flex: 'none', marginTop: 2 }} />{[o.to.line, o.to.area, o.to.city, stateLabel(o.to.state)].filter(Boolean).join(', ')}</span>
                  {o.to.landmark && <span className="t13"><b>Landmark:</b> {o.to.landmark}</span>}
                  {o.to.instructions && <span className="t13"><b>Note:</b> {o.to.instructions}</span>}
                  <div className="row g8 wrap">
                    <ContactButtons phone={o.to.phone} whatsapp={o.to.whatsapp} label={o.to.name} size="" />
                    {o.to.map && <a className="btn soft" href={o.to.map} target="_blank" rel="noreferrer"><Navigation size={15} />Directions</a>}
                  </div>
                </div>
                <div className="col g8">
                  {!o.picked_up && <button className="btn soft block" disabled={!!busy} onClick={() => step(o, 'picked_up')}>{busy === `${o.id}:picked_up` && <Spinner dark />}I’ve picked up the order</button>}
                  {o.picked_up && !o.arrived && <button className="btn soft block" disabled={!!busy} onClick={() => step(o, 'arrived')}>{busy === `${o.id}:arrived` && <Spinner dark />}I’ve arrived</button>}
                  <button className="btn primary block" disabled={!!busy} onClick={() => { setCodeFor(o); setErr(null); setCode(''); }}><CheckCircle2 size={18} />Delivered: enter code</button>
                </div>
              </article>
            ))}
            {!!data.done_today.length && (
              <>
                <b className="t16">Done today ({data.done_today.length})</b>
                {data.done_today.map((o) => (
                  <div key={o.id} className="box row between g10 pad"><span className="col"><b className="t14">#{o.ref}</b><span className="t13 muted">{o.to.name} · {[o.to.area, o.to.city].filter(Boolean).join(', ')}</span></span><span className="pill green">{clock(o.delivered_at)}</span></div>
                ))}
              </>
            )}
          </>
        )}
      </main>
      <Sheet open={!!codeFor} onClose={() => setCodeFor(null)} label="Delivery code">
        {codeFor && (
          <form className="col g14" onSubmit={deliver}>
            <b className="t20">Delivery code for #{codeFor.ref}</b>
            <span className="t14 muted lh">Ask {codeFor.to.name} for the 4-digit code in their email or order page. This proves the right person got the food.</span>
            <input className="codein" inputMode="numeric" autoComplete="one-time-code" maxLength={4} aria-label="Delivery code" autoFocus
              value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="••••" />
            {err && <div className="form-error">{err}</div>}
            <button className="btn primary block" disabled={busy === 'code' || code.length !== 4}>{busy === 'code' && <Spinner />}Confirm delivered</button>
          </form>
        )}
      </Sheet>
    </div>
  );
}
