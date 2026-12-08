import { Camera, KeyRound } from 'lucide-react';

/**
 * The customer's delivery code, big and easy to read. The rider needs it to finish the delivery,
 * so we ask for a screenshot in case there's no network when the food arrives.
 */
export default function DeliveryCode({ code, forOther, recipient, compact }) {
  if (!code) return null;
  if (compact) {
    return <span className="row g6 t13"><KeyRound size={14} className="leaf" />Delivery code <b className="leaf" style={{ letterSpacing: '.15em' }}>{code}</b></span>;
  }
  return (
    <div className="dcode" role="group" aria-label={`Delivery code ${code.split('').join(' ')}`}>
      <div className="row between g10">
        <b className="t14 row g8"><KeyRound size={17} className="leaf" />Your delivery code</b>
        <span className="pill green">Keep it private</span>
      </div>
      <div className="digits" aria-hidden="true">{code.split('').map((d, i) => <span key={i}>{d}</span>)}</div>
      <span className="t13 coffee lh">
        {forOther
          ? <>We texted this code to {recipient || 'the person receiving it'}. They give it to the rider when the food arrives.</>
          : <>Give it to the rider only when your food is in your hands. Never share it before.</>}
      </span>
      <span className="row g8 t13 w6 brown shot"><Camera size={16} style={{ flex: 'none' }} />Take a screenshot now, in case you have no network when the rider arrives.</span>
    </div>
  );
}
