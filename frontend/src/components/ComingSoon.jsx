import { Link } from 'react-router-dom';
import { MessageCircle, Store } from 'lucide-react';
import { Empty } from './ui';
import { useConfig } from '../lib/config';
import { waLink } from './Contact';

/** When there is nothing to buy yet: say so plainly and offer WhatsApp, so no one hits a dead end. */
export default function ComingSoon({ title = 'Fresh products are on the way', text, message = 'Hello Foodstuff, I would like to order:', vendors = true }) {
  const { whatsapp } = useConfig();
  const wa = waLink(whatsapp || '09137976895', message);
  return (
    <Empty icon={Store} title={title}
      text={text || 'Our market vendors are adding their goods now. Until then, send us your list on WhatsApp and we’ll buy it for you.'}
      action={(
        <div className="row g10 wrap" style={{ justifyContent: 'center' }}>
          <a href={wa} target="_blank" rel="noreferrer" className="btn green"><MessageCircle size={18} />Order on WhatsApp</a>
          {vendors && <Link to="/vendors" className="btn outline">See our vendors</Link>}
        </div>
      )} />
  );
}
