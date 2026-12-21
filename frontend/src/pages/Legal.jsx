import { Link, useParams } from 'react-router-dom';
import { MHead, WHead, useApi } from '../components/ui';
import { useSeo } from '../lib/seo';

/*
 * Starter legal text. Have a Nigerian lawyer review it before launch — especially the
 * Privacy Policy (Nigeria Data Protection Act 2023) and consumer terms (FCCPA 2018).
 */
const UPDATED = '1 December 2026';
const DOCS = {
  terms: ['Terms & Conditions', [
    ['1. About Foodstuff', 'Foodstuff is an online market that connects you with curated food stores and market sellers in Lagos. When you place an order you buy from the store shown on the product page, and Foodstuff takes your payment and arranges delivery.'],
    ['2. Your account', 'You can browse and fill your basket without an account. To pay, you must create an account with a working Nigerian phone number and verify it with the code we send. You must be 18 or older. Keep your password private; you are responsible for orders placed from your account.'],
    ['3. Orders & pricing', 'Market prices change daily. The price shown at checkout is the price you pay. Traditional measures (mudu, derica, paint bucket, bag) are explained on each product. We may cancel an order if an item was listed at an obviously wrong price; any payment is refunded in full.'],
    ['4. Payment', 'Payments are processed securely by Paystack (card, bank transfer, USSD). Foodstuff never sees or stores your full card details. Your order is confirmed only after payment is received.'],
    ['5. Delivery', 'Delivery times depend on the store’s location and are shown before you pay. You will get a 4-digit delivery code; only share it with the rider when your items arrive in good condition.'],
    ['6. Sold-out items & refunds', 'If an item is sold out after you pay, we follow the preference you chose at checkout: swap from another store at a similar price, refund to your wallet, or call you first. Damaged or missing items reported within 24 hours of delivery are replaced or refunded. See the Refund Policy.'],
    ['7. Our stores', 'Each store on Foodstuff is a Foodstuff-curated storefront with its own speciality. Foodstuff is responsible for the quality checks, packing and delivery of every order.'],
    ['8. Contact', 'Questions? Open a ticket in the app, email hello@foodstuffng.com or WhatsApp us on 0913 797 6895.'],
  ]],
  privacy: ['Privacy Policy', [
    ['What we collect', 'Your name, phone number, email (optional), delivery addresses, order history and support messages. Payment details are handled by Paystack, not stored by us.'],
    ['Why we use it', 'To take and deliver your orders, send order updates by email, phone notifications and in the app, provide support, prevent fraud and improve the service. We only send offers if you agree.'],
    ['Who we share it with', 'Paystack (payments), our dispatch riders (name, phone, address for your delivery only) and our email provider. We never sell your data.'],
    ['Your rights', 'Under the Nigeria Data Protection Act 2023 you can ask to see, correct or delete your data. You can delete your account at any time from Account → Delete account.'],
    ['How long we keep it', 'Account data is kept while your account is open. Order records are kept for 6 years for tax and accounting, with your personal details removed if you delete your account.'],
  ]],
  refunds: ['Refund & Returns Policy', [
    ['Sold out after payment', 'We follow your checkout choice: swap from another store, refund to your wallet, or call you first.'],
    ['Damaged, missing or wrong items', 'Report within 24 hours of delivery with a photo (Account → Support). We’ll replace the item or refund it to your wallet, usually the same day.'],
    ['Cancelled orders', 'If we cancel your order, the full amount goes to your wallet immediately. You can ask for a bank refund instead; bank refunds take 5–10 working days.'],
    ['Fresh produce', 'Because food is perishable, we can’t take back items that were delivered in good condition.'],
  ]],
  delivery: ['Delivery information', [
    ['Where we deliver', 'Lagos only for now: the Island, the Mainland, Lekki–Ajah, Ikorodu and more. Other states are coming.'],
    ['How long it takes', 'Order before 2pm for same-day delivery; orders after that arrive the next morning.'],
    ['Fees', 'Delivery is charged per store in your basket, between ₦1,500 and ₦2,500. We currently deliver in Lagos only. Your first order has free delivery with code WELCOME0.'],
    ['Tracking', 'Once a rider is assigned you get their name, phone, bike number and dispatch number by email and in the app.'],
  ]],
};

/** Who took the free-licensed photos we use, and under what licence. */
function PhotoCredits() {
  const { data } = useApi('/photo-credits');
  return (
    <div className="legal">
      <section><h2>Photo credits</h2><p>Most photos on Foodstuff are our own, taken at the market. Some product photos come from free photo libraries and are used under the licences below.</p></section>
      {data?.photos.map((p) => (
        <section key={p.key}><p><b>{p.label}</b>: photo by {p.credit}{p.source && <>, <a href={p.source} target="_blank" rel="noopener noreferrer">source</a></>}. Licence: {p.license_url ? <a href={p.license_url} target="_blank" rel="noopener noreferrer">{p.license}</a> : p.license}.</p></section>
      ))}
    </div>
  );
}

export default function Legal() {
  const { doc = 'terms' } = useParams();
  const credits = doc === 'photo-credits';
  const [title, sections] = credits ? ['Photo credits', []] : DOCS[doc] || DOCS.terms;
  useSeo({ title, path: `/legal/${doc}`, description: `${title} for Foodstuff, the online food market in Nigeria.` });
  if (credits) {
    return (<><MHead title="Photo credits" /><div className="page" style={{ maxWidth: 780 }}><WHead title="Photo credits" /><PhotoCredits /></div></>);
  }
  return (
    <>
      <MHead title={title} sub={`Last updated ${UPDATED}`} />
      <div className="page" style={{ maxWidth: 780 }}>
        <WHead title={title} sub={`Last updated ${UPDATED}`} />
        <div className="chips" style={{ margin: '8px 0 6px' }}>
          {Object.entries(DOCS).map(([k, [t]]) => <Link key={k} to={`/legal/${k}`} className={`chip ${k === doc ? 'on' : ''}`}>{t.split(' ')[0]}</Link>)}
        </div>
        <div className="legal">{sections.map(([h, p]) => <section key={h}><h2>{h}</h2><p>{p}</p></section>)}</div>
      </div>
    </>
  );
}
