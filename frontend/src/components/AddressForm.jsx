import { lazy, Suspense, useState } from 'react';
import { CheckCircle2, Hand } from 'lucide-react';
import { Field } from './ui';
import { AddressFinder } from './AddressFinder';
import { LocateHelp, useLocate } from './Locate';
import { AreaList, StateSelect, stateLabel, useLocationPick } from '../context/LocationContext';

const PinMap = lazy(() => import('./PinMap'));

/** Where the map opens before the customer has searched: their chosen area, else the state's main city. */
const STATE_CENTRE = { Lagos: [6.5244, 3.3792], FCT: [9.0570, 7.4950], Oyo: [7.3900, 3.8960], Ogun: [7.1500, 3.3500], Rivers: [4.8200, 7.0300], Enugu: [6.4500, 7.5100] };

export const emptyAddress = { label: 'Home', recipient: '', phone: '', line: '', area: '', city: '', state: 'Lagos', landmark: '', instructions: '', lat: null, lng: null, pinned: false };

/** Is this address exact enough for a rider? */
export function addressErrors(a, { needRecipient = false } = {}) {
  const e = {};
  if (needRecipient && (a.recipient || '').trim().length < 2) e.recipient = 'Who should receive it?';
  if (needRecipient && !/^\+?[0-9 ]{10,16}$/.test((a.phone || '').trim())) e.phone = 'Enter a valid phone number.';
  if ((a.line || '').trim().length < 4) e.line = 'Enter the house number and street.';
  if (!a.state) e.state = 'Choose a state.';
  if ((a.city || '').trim().length < 2) e.city = 'Enter your area or town.';
  if (a.lat == null || !a.pinned) e.pin = 'Drag the map so the pin sits on your house or gate.';
  return e;
}

/**
 * Chowdeck-style address: search the street or area (or use GPS), confirm the exact spot on the map,
 * then the details a rider needs: house number, landmark / bus stop and instructions.
 */
export function AddressForm({ value: a, onChange, errors = {}, clearError = () => {}, onNotServed, recipientFields = false, idPrefix = 'addr' }) {
  const L = useLocationPick();
  const [hint, setHint] = useState(null);
  const set = (patch) => { onChange({ ...a, ...patch }); Object.keys(patch).forEach(clearError); };
  const field = (k) => ({ name: `${idPrefix}-${k}`, id: `${idPrefix}-${k}`, value: a[k] || '', error: errors[k], onChange: (e) => set({ [k]: e.target.value }) });

  const fromPlace = (p) => {
    if (!p.served) { onNotServed?.(`We don’t deliver to ${stateLabel(p.state)} yet.`); return; }
    const exact = p.source !== 'areas' && p.lat != null; // a street or GPS fix, not just a neighbourhood
    set({ line: p.line || a.line, area: p.area || '', city: p.city || a.city, state: p.state,
      lat: p.lat ?? a.lat, lng: p.lng ?? a.lng, pinned: exact });
    clearError('pin');
    setHint(exact ? 'Check the pin is on your gate. Drag the map if it isn’t.' : `Now drag the map to your exact house in ${p.area || p.city}.`);
  };
  const gps = useLocate((p) => fromPlace({ ...p, source: 'gps' }));

  const centre = a.lat != null ? [Number(a.lat), Number(a.lng)] : (L.lat != null && L.state === a.state ? [L.lat, L.lng] : STATE_CENTRE[a.state] || STATE_CENTRE.Lagos);
  return (
    <div className="col g12">
      <AddressFinder state={a.state} onPick={fromPlace} placeholder="Search your street, estate or area, e.g. Awoyaya" />
      <div className="col g6">
        <Suspense fallback={<div className="pinmap" style={{ height: 240 }} />}>
          <PinMap lat={centre[0]} lng={centre[1]} zoom={a.lat != null ? 17 : 12} locating={gps.locating} onLocate={gps.locate}
            onMove={(p) => { set({ lat: p.lat, lng: p.lng, pinned: true }); clearError('pin'); setHint(null); }} />
        </Suspense>
        <LocateHelp error={gps.error} onRetry={gps.locate} />
        {errors.pin ? <span className="ferr row g6"><Hand size={14} />{errors.pin}</span>
          : a.pinned ? <span className="t13 leaf row g6"><CheckCircle2 size={16} />{hint || 'Pin set. Riders will come to this exact spot.'}</span>
          : <span className="t13 muted row g6"><Hand size={14} />{hint || 'Search above, then drag the map so the pin sits on your gate.'}</span>}
      </div>
      {recipientFields && (
        <div className="grid-2">
          <Field label="Receiver’s name" {...field('recipient')} autoComplete="name" />
          <Field label="Phone number" type="tel" {...field('phone')} autoComplete="tel" placeholder="0803 000 0000" />
        </div>
      )}
      <Field label="House number and street" {...field('line')} autoComplete="street-address" placeholder="e.g. 14 Adeola Street, Flat 3" />
      <div className="grid-2">
        <Field label="Area / estate" {...field('area')} placeholder="e.g. Awoyaya, Lakeview Estate" list={`${idPrefix}-areas`} />
        <Field label="Town / LGA" {...field('city')} placeholder="e.g. Ibeju-Lekki" />
      </div>
      <AreaList id={`${idPrefix}-areas`} state={a.state} />
      <Field label="State" error={errors.state}>
        <StateSelect servedOnly value={a.state} onChange={(e) => set({ state: e.target.value, city: '', area: '', lat: null, lng: null, pinned: false })} aria-label="State" />
      </Field>
      <Field label="Landmark or nearest bus stop" {...field('landmark')} placeholder="e.g. Opposite Mayfair Gardens, Awoyaya bus stop" />
      <Field label="Instructions for the rider (optional)" {...field('instructions')} placeholder="e.g. Black gate, call when you’re outside" />
    </div>
  );
}
