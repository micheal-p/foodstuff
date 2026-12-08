import { MessageCircle, Phone } from 'lucide-react';

/** Call + WhatsApp buttons. WhatsApp is free: it opens the chat with a message already typed. */
export function ContactButtons({ phone, whatsapp, label, size = 'sm' }) {
  if (!phone && !whatsapp) return null;
  return (
    <div className="row g8 wrap">
      {phone && <a className={`btn soft ${size}`} href={`tel:${phone.replace(/\s/g, '')}`} aria-label={`Call ${label}`}><Phone size={15} />Call</a>}
      {whatsapp && <a className={`btn wa ${size}`} href={whatsapp} target="_blank" rel="noreferrer" aria-label={`WhatsApp ${label}`}><MessageCircle size={15} />WhatsApp</a>}
    </div>
  );
}

/** WhatsApp chat link for a Nigerian number (same rule as the server). */
export function waLink(phone, text = '') {
  if (!phone) return null;
  let d = String(phone).replace(/\D/g, '');
  if (d.startsWith('234')) d = d.slice(3);
  if (d.startsWith('0')) d = d.slice(1);
  return `https://wa.me/234${d}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}
