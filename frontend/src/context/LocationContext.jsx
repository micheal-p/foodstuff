import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Check, ChevronLeft, ChevronRight, Crosshair, MapPin, Search, Store, X } from 'lucide-react';
import { Sheet, Spinner } from '../components/ui';
import { searchPlaces } from '../lib/geo';
import { LocateHelp, useLocate } from '../components/Locate';
import { useAuth } from './AuthContext';
import { api } from '../lib/api';

/** Nigeria's 36 states + FCT. The server's /api/locations is the source of truth for where we deliver. */
export const STATES = ['Abia', 'Adamawa', 'Akwa Ibom', 'Anambra', 'Bauchi', 'Bayelsa', 'Benue', 'Borno', 'Cross River', 'Delta',
  'Ebonyi', 'Edo', 'Ekiti', 'Enugu', 'FCT', 'Gombe', 'Imo', 'Jigawa', 'Kaduna', 'Kano', 'Katsina', 'Kebbi', 'Kogi', 'Kwara',
  'Lagos', 'Nasarawa', 'Niger', 'Ogun', 'Ondo', 'Osun', 'Oyo', 'Plateau', 'Rivers', 'Sokoto', 'Taraba', 'Yobe', 'Zamfara'];
const SERVED = ['Lagos']; // Lagos only for now (server: Locations::SERVED)
const FALLBACK = [...SERVED, ...STATES.filter((s) => !SERVED.includes(s))].map((name) => ({ name, label: name === 'FCT' ? 'FCT (Abuja)' : name, served: SERVED.includes(name), areas: [] }));
const KEY = 'fs_location_v1';
const SKIP_KEY = 'fs_location_skipped';
// Pages where we never interrupt with the location question.
const NO_ASK = /^\/(rider|unsubscribe|subscribe|welcome|signin|signup|verify|forgot-password|admin|payment|legal|track)/;

const LocationContext = createContext(null);
export const useLocationPick = () => useContext(LocationContext);

export const stateLabel = (s) => (s === 'FCT' ? 'Abuja (FCT)' : s);

export function LocationProvider({ children }) {
  const { user, ready } = useAuth();
  const { pathname } = useLocation();
  const [states, setStates] = useState(FALLBACK);
  const [markets, setMarkets] = useState([]);
  const [marketOpen, setMarketOpen] = useState(false);
  const [loc, setLoc] = useState(() => {
    try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; }
  });
  const [open, setOpen] = useState(false);
  const [first, setFirst] = useState(false); // first visit: ask before showing delivery times

  useEffect(() => { api('/locations').then((d) => { setStates(d.states); setMarkets(d.markets || []); }).catch(() => {}); }, []);
  // First visit with an account: start from the state on their profile.
  useEffect(() => { if (!loc && user?.state) setLoc({ state: user.state, area: '' }); }, [user?.state]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (loc) localStorage.setItem(KEY, JSON.stringify(loc)); }, [loc]);
  // First visit: the first thing we ask is where to deliver, so stores, prices and delivery times are right for you.
  const asked = useRef(false);
  useEffect(() => {
    if (asked.current || !ready || loc || user?.state || NO_ASK.test(pathname)) return;
    let skipped = false; try { skipped = !!sessionStorage.getItem(SKIP_KEY); } catch { /* private mode */ }
    if (skipped) return;
    asked.current = true; setFirst(true); setOpen(true);
  }, [ready, loc, user?.state, pathname]);
  const close = useCallback(() => {
    setOpen(false);
    if (first) { try { sessionStorage.setItem(SKIP_KEY, '1'); } catch { /* private mode */ } setFirst(false); }
  }, [first]);

  const state = loc?.state || 'Lagos';
  const info = states.find((s) => s.name === state) || FALLBACK.find((s) => s.name === state);
  const served = !!info?.served;
  const choose = useCallback((s, area = '', point = null) => {
    const ok = (states.find((x) => x.name === s) || FALLBACK.find((x) => x.name === s))?.served;
    setLoc((old) => ({ state: s, area, ...(point?.lat != null ? { lat: point.lat, lng: point.lng } : {}), ...(old?.market && ok ? { market: old.market } : {}) }));
    setOpen(false); setFirst(false);
    // Next: which market to buy from (only where we deliver, and only when there is a choice).
    if (ok && markets.length > 1 && markets.some((m) => m.stores > 0)) setMarketOpen(true);
  }, [states, markets]);
  const chooseMarket = useCallback((m) => { setLoc((old) => ({ ...(old || { state: 'Lagos', area: '' }), market: m })); setMarketOpen(false); }, []);
  // People who picked a location before markets existed: ask once.
  const askedMarket = useRef(false);
  useEffect(() => {
    if (askedMarket.current || !loc || !served || markets.length < 2 || !markets.some((m) => m.stores > 0) || loc.market !== undefined || open || NO_ASK.test(pathname)) return;
    askedMarket.current = true; setMarketOpen(true);
  }, [loc, served, markets.length, open, pathname]);
  // A market the owner has since removed counts as "any market".
  const market = loc?.market && markets.some((m) => m.name === loc.market) ? loc.market : '';

  const value = useMemo(() => ({
    state, area: loc?.area || '', served, chosen: !!loc, lat: loc?.lat ?? null, lng: loc?.lng ?? null,
    label: !loc ? 'Choose location' : loc.area ? `${loc.area}, ${stateLabel(state)}` : stateLabel(state),
    states, servedStates: states.filter((s) => s.served), info,
    market, markets, marketStores: markets.find((m) => m.name === market)?.stores ?? null, marketQs: market ? `&market=${encodeURIComponent(market)}` : '',
    choose, chooseMarket, openPicker: () => setOpen(true), openMarkets: () => setMarketOpen(true),
  }), [state, loc, info, states, choose, served, market, markets, chooseMarket]);

  return (
    <LocationContext.Provider value={value}>
      {children}
      <Sheet open={open} onClose={close} label="Choose your delivery location">
        {open && <Picker states={states} current={loc ? state : ''} currentArea={loc?.area || ''} onPick={choose} onClose={close} first={first} />}
      </Sheet>
      <Sheet open={marketOpen} onClose={() => { setMarketOpen(false); if (loc && loc.market === undefined) chooseMarket(''); }} label="Choose a market">
        {marketOpen && <MarketPicker markets={markets} current={loc?.market ?? null} onPick={chooseMarket} onClose={() => { setMarketOpen(false); if (loc && loc.market === undefined) chooseMarket(''); }} />}
      </Sheet>
    </LocationContext.Provider>
  );
}

function Picker({ states, current, currentArea, onPick, onClose, first }) {
  const [q, setQ] = useState('');
  const [step, setStep] = useState(null); // a served state whose areas are shown
  const [places, setPlaces] = useState([]);
  const search = useRef(null);
  const { locate, locating, error: geoError } = useLocate((p) => onPick(p.state, p.served ? (p.area || p.city || '') : '', p));
  useEffect(() => {
    if (q.trim().length < 2) { setPlaces([]); return undefined; }
    const ctrl = new AbortController();
    // Neighbourhoods (e.g. Awoyaya) and streets; whole states are already listed above.
    const t = setTimeout(() => searchPlaces(q.trim(), null, ctrl.signal).then((r) => setPlaces(r.filter((p) => !(p.source === 'areas' && states.some((s) => s.name === p.area))))).catch(() => {}), 300);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [q]);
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
        <div className="col"><b className="t20">Where should we deliver?</b><span className="t13 muted">{first ? 'So we show the stores, prices and delivery times for your area.' : 'Prices and stores change with your state.'}</span></div>
        <button className="ibtn" onClick={onClose} aria-label="Close"><X size={20} /></button>
      </div>
      <div className="input"><Search size={18} /><input ref={search} autoFocus={!first && window.innerWidth >= 900} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search state or area, e.g. Lekki" aria-label="Search state or area" /></div>
      <div className="col g14 picker-list">
        {!q && (
          <div className={`col g8 ${first ? 'picker-first' : ''}`}>
            <button className={first ? 'btn green' : 'picker-row'} onClick={locate} disabled={locating}>
              {locating ? <Spinner dark={!first} /> : <Crosshair size={18} className={first ? '' : 'leaf'} />}
              {first ? (locating ? 'Finding you…' : 'Use my current location')
                : <span className="col grow"><span className="t15 w6 leaf">{locating ? 'Finding you…' : 'Use my current location'}</span><span className="t12 muted">We’ll ask your browser for permission</span></span>}
            </button>
            {first && !geoError && <span className="t12 muted" style={{ textAlign: 'center' }}>Or pick your state below.</span>}
            <LocateHelp error={geoError} onRetry={locate} onSearch={() => search.current?.focus()} />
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
            <span className="t12 w6 muted upper">Places</span>
            {places.map((p) => (
              <button key={p.label} className="picker-row" onClick={() => onPick(p.state, p.served ? (p.area || p.city || '') : '', p)}>
                <MapPin size={18} className={p.served ? 'leaf' : 'muted'} />
                <span className="col grow" style={{ minWidth: 0 }}><span className="t14 w5 ellipsis">{p.line || p.area || p.city}</span><span className="t12 muted ellipsis">{[p.area, p.city, stateLabel(p.state)].filter((x, i, a) => x && a.indexOf(x) === i && x !== (p.line || p.area)).join(', ')}</span></span>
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

/** After the location: which market to buy from. */
function MarketPicker({ markets, current, onPick, onClose }) {
  return (
    <div className="col g14 picker">
      <div className="row g10" style={{ alignItems: 'flex-start' }}>
        <div className="col grow"><b className="t20">Which market do you want to buy from?</b><span className="t13 muted">We’ll show the stores and prices from that market. You can change it any time.</span></div>
        <button className="ibtn" onClick={onClose} aria-label="Close"><X size={20} /></button>
      </div>
      <div className="col picker-list">
        {markets.map((m) => (
          <button key={m.name} className={`picker-row ${current === m.name ? 'on' : ''}`} onClick={() => onPick(m.name)} disabled={!m.stores && current !== m.name} aria-disabled={!m.stores}>
            <Store size={18} className="leaf" />
            <span className="col grow" style={{ minWidth: 0 }}><span className="t15 w6">{m.name}</span><span className="t12 muted">{m.stores ? `${m.stores} store${m.stores === 1 ? '' : 's'} selling now` : 'Stores coming soon'}</span></span>
            {current === m.name ? <Check size={18} className="leaf" /> : <ChevronRight size={18} className="muted" />}
          </button>
        ))}
        <button className={`picker-row ${current === '' ? 'on' : ''}`} onClick={() => onPick('')}>
          <MapPin size={18} className="muted" /><span className="grow t15">Any market: show everything</span>
          {current === '' && <Check size={18} className="leaf" />}
        </button>
      </div>
    </div>
  );
}

/** "Buying from Oyingbo Market · Change" line for shop pages. */
export function MarketBar({ style }) {
  const L = useLocationPick();
  if (!L.served || L.markets.length < 2 || !L.markets.some((m) => m.stores > 0)) return null;
  if (L.market && L.marketStores === 0) {
    return (
      <button className="market-bar warn" style={style} onClick={L.openMarkets} aria-label="Choose another market">
        <Store size={16} /><span className="grow">No stores from <b>{L.market}</b> are selling right now.</span><span className="w6 nowrap">Choose another</span>
      </button>
    );
  }
  return (
    <button className="market-bar" style={style} onClick={L.openMarkets} aria-label="Change market">
      <Store size={16} className="leaf" />
      <span className="grow ellipsis">{L.market ? <>Buying from <b>{L.market}</b></> : <>Buying from <b>any market</b></>}</span>
      <span className="leaf w6 nowrap">Change</span>
    </button>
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
  const st = states.find((s) => s.name === state);
  const areas = st?.all_areas?.length ? st.all_areas : st?.areas || [];
  return <datalist id={id}>{areas.map((a) => <option key={a} value={a} />)}</datalist>;
}
