import { Camera, KeyRound, MessageCircle } from 'lucide-react';
import { waLink } from './Contact';

/**
 * The customer's delivery code, big and easy to read. The rider needs it to finish the delivery,
 * so we ask for a screenshot in case there's no network when the food arrives.
 */
export default function DeliveryCode({ code, forOther, recipient, whatsapp, orderRef, compact }) {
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
          ? <>Send this code to {recipient || 'the person receiving it'} (WhatsApp is easiest). They give it to the rider when the food arrives.</>
          : <>Give it to the rider only when your food is in your hands. Never share it before.</>}
      </span>
      {forOther && whatsapp && (
        <a className="btn primary sm" style={{ alignSelf: 'flex-start' }} target="_blank" rel="noopener noreferrer"
          href={waLink(whatsapp, `Hi ${recipient || ''}, I ordered food for you on Foodstuff (order #${orderRef}). When the rider arrives, give them this code: ${code}. Track it here: ${window.location.origin}/track/${orderRef}`)}>
          <MessageCircle size={16} />Send them the code on WhatsApp
        </a>
      )}
      <span className="row g8 t13 w6 brown shot"><Camera size={16} style={{ flex: 'none' }} />Take a screenshot now, in case you have no network when the rider arrives.</span>
    </div>
  );
}
