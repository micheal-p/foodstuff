import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Crosshair, MapPin, Search, X } from 'lucide-react';
import { Sheet, Spinner } from '../components/ui';
import { currentPlace, searchPlaces } from '../lib/geo';
import { useAuth } from './AuthContext';
import { api } from '../lib/api';

/** Nigeria's 36 states + FCT. The server's /api/locations is the source of truth for where we deliver. */
export const STATES = ['Abia', 'Adamawa', 'Akwa Ibom', 'Anambra', 'Bauchi', 'Bayelsa', 'Benue', 'Borno', 'Cross River', 'Delta',
  'Ebonyi', 'Edo', 'Ekiti', 'Enugu', 'FCT', 'Gombe', 'Imo', 'Jigawa', 'Kaduna', 'Kano', 'Katsina', 'Kebbi', 'Kogi', 'Kwara',
  'Lagos', 'Nasarawa', 'Niger', 'Ogun', 'Ondo', 'Osun', 'Oyo', 'Plateau', 'Rivers', 'Sokoto', 'Taraba', 'Yobe', 'Zamfara'];
const SERVED = ['Lagos', 'FCT', 'Oyo', 'Ogun', 'Rivers', 'Enugu'];
const FALLBACK = [...SERVED, ...STATES.filter((s) => !SERVED.includes(s))].map((name) => ({ name, label: name === 'FCT' ? 'FCT (Abuja)' : name, served: SERVED.includes(name), areas: [] }));
const KEY = 'fs_location_v1';

const LocationContext = createContext(null);
export const useLocationPick = () => useContext(LocationContext);

export const stateLabel = (s) => (s === 'FCT' ? 'Abuja (FCT)' : s);

export function LocationProvider({ children }) {
  const { user } = useAuth();
  const [states, setStates] = useState(FALLBACK);
  const [loc, setLoc] = useState(() => {
    try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; }
  });
  const [open, setOpen] = useState(false);

  useEffect(() => { api('/locations').then((d) => setStates(d.states)).catch(() => {}); }, []);
  // First visit with an account: start from the state on their profile.
  useEffect(() => { if (!loc && user?.state) setLoc({ state: user.state, area: '' }); }, [user?.state]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (loc) localStorage.setItem(KEY, JSON.stringify(loc)); }, [loc]);

  const state = loc?.state || 'Lagos';
  const info = states.find((s) => s.name === state) || FALLBACK.find((s) => s.name === state);
  const choose = useCallback((s, area = '') => { setLoc({ state: s, area }); setOpen(false); }, []);

  const value = useMemo(() => ({
    state, area: loc?.area || '', served: !!info?.served, chosen: !!loc,
    label: loc?.area ? `${loc.area}, ${stateLabel(state)}` : stateLabel(state),
    states, servedStates: states.filter((s) => s.served), info,
    choose, openPicker: () => setOpen(true),
  }), [state, loc, info, states, choose]);

  return (
    <LocationContext.Provider value={value}>
      {children}
      <Sheet open={open} onClose={() => setOpen(false)} label="Choose your delivery location">
        {open && <Picker states={states} current={state} currentArea={loc?.area || ''} onPick={choose} onClose={() => setOpen(false)} />}
      </Sheet>
    </LocationContext.Provider>
  );
}

function Picker({ states, current, currentArea, onPick, onClose }) {
  const [q, setQ] = useState('');
  const [step, setStep] = useState(null); // a served state whose areas are shown
  const [places, setPlaces] = useState([]);
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState(null);
  useEffect(() => {
    if (q.trim().length < 3) { setPlaces([]); return undefined; }
    const ctrl = new AbortController();
    const t = setTimeout(() => searchPlaces(q.trim(), null, ctrl.signal).then((r) => setPlaces(r.filter((p) => p.source === 'osm'))).catch(() => {}), 300);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [q]);
  const locate = async () => {
    setLocating(true); setGeoError(null);
    try { const p = await currentPlace(); onPick(p.state, p.served ? (p.area || p.city || '') : ''); }
    catch (e) { setGeoError(e.message); } finally { setLocating(false); }
  };
  const match = (s) => (s.label + ' ' + s.areas.join(' ')).toLowerCase().includes(q.trim().toLowerCase());
  const served = states.filter((s) => s.served && match(s));
  const soon = states.filter((s) => !s.served && match(s));

  if (step) {
    return (
      <div className="col g14 picker">
        <div className="row g10">
          <button className="ibtn" onClick={() => setStep(null)} aria-label="Back to states"><ChevronLeft size={20} /></button>
          <div className="col grow"><b className="t18">{stateLabel(step.name)}</b><span className="t13 muted">Choose your area, or deliver anywhere in the state</span></div>
        </div>
        <div className="col picker-list">
          <button className={`picker-row ${current === step.name && !currentArea ? 'on' : ''}`} onClick={() => onPick(step.name)}>
            <MapPin size={18} className="leaf" /><span className="grow t15 w5">Anywhere in {stateLabel(step.name)}</span>
            {current === step.name && !currentArea && <Check size={18} className="leaf" />}
          </button>
          {step.areas.map((a) => (
            <button key={a} className={`picker-row ${current === step.name && currentArea === a ? 'on' : ''}`} onClick={() => onPick(step.name, a)}>
              <span className="grow t15">{a}</span>{current === step.name && currentArea === a && <Check size={18} className="leaf" />}
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="col g14 picker">
      <div className="row between">
        <div className="col"><b className="t20">Where should we deliver?</b><span className="t13 muted">Prices and stores change with your state.</span></div>
        <button className="ibtn" onClick={onClose} aria-label="Close"><X size={20} /></button>
      </div>
      <div className="input"><Search size={18} /><input autoFocus={window.innerWidth >= 900} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search state or area, e.g. Lekki" aria-label="Search state or area" /></div>
      <div className="col g14 picker-list">
        {!q && (
          <div className="col g4">
            <button className="picker-row" onClick={locate} disabled={locating}>
              {locating ? <Spinner dark /> : <Crosshair size={18} className="leaf" />}
              <span className="col grow"><span className="t15 w6 leaf">{locating ? 'Finding you…' : 'Use my current location'}</span><span className="t12 muted">We’ll ask your browser for permission</span></span>
            </button>
            {geoError && <span className="ferr" style={{ padding: '0 12px' }}>{geoError}</span>}
          </div>
        )}
        {served.length > 0 && (
          <div className="col g6">
            <span className="t12 w6 muted upper">We deliver here</span>
            {served.map((s) => (
              <button key={s.name} className={`picker-row ${current === s.name ? 'on' : ''}`} onClick={() => (s.areas.length ? setStep(s) : onPick(s.name))}>
                <MapPin size={18} className="leaf" />
                <span className="col grow" style={{ minWidth: 0 }}><span className="t15 w6">{s.label}</span>{s.areas.length > 0 && <span className="t12 muted ellipsis">{s.areas.slice(0, 4).join(', ')}…</span>}</span>
                {current === s.name ? <Check size={18} className="leaf" /> : <ChevronRight size={18} className="muted" />}
              </button>
            ))}
          </div>
        )}
        {soon.length > 0 && (
          <div className="col g6">
            <span className="t12 w6 muted upper">Coming soon</span>
            <div className="soon-grid">
              {soon.map((s) => (
                <button key={s.name} className={`soon ${current === s.name ? 'on' : ''}`} onClick={() => onPick(s.name)}>{s.label}</button>
              ))}
            </div>
          </div>
        )}
        {places.length > 0 && (
          <div className="col g6">
            <span className="t12 w6 muted upper">Addresses</span>
            {places.map((p) => (
              <button key={p.label} className="picker-row" onClick={() => onPick(p.state, p.served ? (p.area || p.city || '') : '')}>
                <MapPin size={18} className={p.served ? 'leaf' : 'muted'} />
                <span className="col grow" style={{ minWidth: 0 }}><span className="t14 w5 ellipsis">{p.line || p.city}</span><span className="t12 muted ellipsis">{[p.area, p.city, stateLabel(p.state)].filter(Boolean).join(', ')}</span></span>
                {!p.served && <span className="pill latte">Coming soon</span>}
              </button>
            ))}
            <span className="t12 muted" style={{ padding: '0 12px' }}>Map data © OpenStreetMap contributors</span>
          </div>
        )}
        {!served.length && !soon.length && !places.length && <span className="t14 muted" style={{ padding: 12 }}>No state or area matches “{q}”.</span>}
      </div>
    </div>
  );
}

/** "Deliver to Lekki, Lagos ⌄" button. */
export function DeliverTo({ variant = 'mobile' }) {
  const L = useLocationPick();
  if (variant === 'web') {
    return (
      <button className="row g6 t14 w5 nowrap deliver-btn" onClick={L.openPicker} aria-label={`Delivering to ${L.label}. Change location`}>
        <MapPin size={18} className="leaf" /><span className="col" style={{ alignItems: 'flex-start', lineHeight: 1.15 }}><span className="t12 muted w4">Deliver to</span><span className="ellipsis" style={{ maxWidth: 150 }}>{L.label}</span></span>
      </button>
    );
  }
  return (
    <button className="col g4 deliver-btn" style={{ alignItems: 'flex-start', minWidth: 0 }} onClick={L.openPicker} aria-label={`Delivering to ${L.label}. Change location`}>
      <span className="row g4 t12 muted"><MapPin size={14} className="leaf" />Deliver to</span>
      <span className="row g4 t16 w6" style={{ minWidth: 0 }}><span className="ellipsis">{L.label}</span><ChevronRight size={16} style={{ transform: 'rotate(90deg)', flex: 'none' }} /></span>
    </button>
  );
}

/** Banner for states we don't deliver to yet. */
export function NotServedBanner({ style }) {
  const L = useLocationPick();
  if (L.served) return null;
  return (
    <div className="notice" style={{ alignItems: 'center', ...style }}>
      <MapPin size={20} className="warn" style={{ flex: 'none' }} />
      <span className="t13 coffee lh grow">We don’t deliver to <b>{stateLabel(L.state)}</b> yet. We deliver in {L.servedStates.map((s) => stateLabel(s.name)).join(', ')}.</span>
      <button className="btn sm soft" onClick={L.openPicker}>Change</button>
    </div>
  );
}

/** A <select> of all 36 states + FCT, with the states we deliver to first. */
export function StateSelect({ value, onChange, servedOnly = false, ...rest }) {
  const { states } = useLocationPick();
  const served = states.filter((s) => s.served);
  const soon = states.filter((s) => !s.served);
  return (
    <select value={value} onChange={onChange} {...rest}>
      <optgroup label="We deliver here">{served.map((s) => <option key={s.name} value={s.name}>{s.label}</option>)}</optgroup>
      <optgroup label="Coming soon">{soon.map((s) => <option key={s.name} value={s.name} disabled={servedOnly}>{s.label}{servedOnly ? ' (coming soon)' : ''}</option>)}</optgroup>
    </select>
  );
}

/** Suggested towns / areas for a state (for <datalist>). */
export function AreaList({ id, state }) {
  const { states } = useLocationPick();
  const areas = states.find((s) => s.name === state)?.areas || [];
  return <datalist id={id}>{areas.map((a) => <option key={a} value={a} />)}</datalist>;
}
