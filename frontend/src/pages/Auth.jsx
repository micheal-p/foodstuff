import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Leaf, Lock, Mail, MapPin, MessageCircle, Phone, ShieldCheck, User } from 'lucide-react';
import { BackButton, Checkbox, Field, Logo, Spinner } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { useConfig } from '../lib/config';
import { AreaList, StateSelect, useLocationPick } from '../context/LocationContext';
import GoogleButton, { OrLine } from '../components/GoogleButton';

/** Shared frame: full-height mobile screen; centred card on the website. */
function AuthFrame({ children, back = true, wide = false }) {
  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <div className="w-only" style={{ padding: '22px 48px' }}><Link to="/"><Logo width={160} /></Link></div>
      <div className={`page${wide ? ' auth-wide' : ''}`} style={{ maxWidth: wide ? 760 : 480, flex: 1, paddingTop: 14, paddingBottom: 40 }}>
        {back && <div className="m-only" style={{ marginBottom: 10 }}><BackButton /></div>}
        <Link to="/" className="m-only" aria-label="Foodstuff home" style={{ marginBottom: 18, alignSelf: 'flex-start' }}><Logo width={150} /></Link>
        <div className="col g20 auth-card">{children}</div>
      </div>
    </div>
  );
}

const nextOf = (state, user) => state?.next || (user?.role === 'rider' ? '/rider' : '/');

/** "This number is on WhatsApp" (ticked by default) + unticked opt-ins for deals. Nobody types a number twice. */
function ContactPrefs({ v, set, errors, hasEmail = true }) {
  const { sms } = useConfig();
  return (
    <div className="col g10">
      <Checkbox checked={v.whatsapp_same} onChange={(c) => set({ whatsapp_same: c })}>This phone number is on WhatsApp</Checkbox>
      {!v.whatsapp_same && <Field label="WhatsApp number" name="whatsapp" icon={MessageCircle} type="tel" placeholder="0803 000 0000" value={v.whatsapp} onChange={(e) => set({ whatsapp: e.target.value })} error={errors.whatsapp} />}
      {hasEmail && <Checkbox checked={v.marketing} onChange={(c) => set({ marketing: c })}>Email me deals, new stores and holiday greetings (unsubscribe any time)</Checkbox>}
      {sms && <Checkbox checked={v.marketing_sms} onChange={(c) => set({ marketing_sms: c })}>Text me the big deals by SMS (reply STOP any time)</Checkbox>}
    </div>
  );
}
const PREFS = { whatsapp_same: true, whatsapp: '', marketing: false, marketing_sms: false };

/** Continue with Google: signs existing customers in; new ones add their phone number next. */
function useGoogleSignIn(state) {
  const { signIn } = useAuth();
  const nav = useNavigate();
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const go = async (credential) => {
    setError(null); setBusy(true);
    try {
      const r = await api('/auth/google', { method: 'POST', body: { credential } });
      if (r.needs_phone) { nav('/signup', { state: { ...state, google: { token: r.signup_token, name: r.name, email: r.email } } }); return; }
      signIn(r.token, r.user);
      nav(r.user.phone_verified ? nextOf(state, r.user) : '/verify', { replace: true, state: { next: nextOf(state, r.user) } });
    } catch (e) { setError(e.message); setBusy(false); }
  };
  return { go, error, busy };
}

function GoogleBlock({ state, text }) {
  const g = useGoogleSignIn(state);
  return (
    <div className="col g10">
      <GoogleButton onCredential={g.go} text={text} />
      {g.busy && <span className="row g8 t13 muted"><Spinner dark />Signing you in…</span>}
      {g.error && <div className="form-error">{g.error}</div>}
      <OrLine />
    </div>
  );
}

/** M01 onboarding (first visit, mobile). */
export function Onboarding() {
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'url(/uploads/photos/hero.jpg) 30% center/cover' }}>
      <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg,rgba(42,23,14,.15) 0%,rgba(42,23,14,.55) 45%,rgba(42,23,14,.97) 100%)' }} />
      <div className="col" style={{ position: 'relative', height: '100%', maxWidth: 560, margin: '0 auto' }}>
        <div style={{ padding: '28px 24px' }}><Logo width={160} color="#fff" /></div>
        <div className="grow" />
        <div className="col g14" style={{ padding: '0 24px 44px' }}>
          <span className="pill" style={{ background: 'rgba(255,255,255,.16)', color: '#fff' }}><Leaf size={14} />Fresh from Nigerian markets</span>
          <h1 style={{ fontSize: 34, lineHeight: 1.15, color: '#fff' }}>Fresh from the market. Delivered to your door.</h1>
          <p className="t15 lh" style={{ color: 'var(--latte)' }}>Shop rice, beans, pepper and fresh produce from trusted stores. Pay securely and track every delivery to your door.</p>
          <Link to="/" onClick={() => { try { localStorage.setItem('fs_onboarded', '1'); } catch { /* ignore */ } }} className="btn green block">Start shopping</Link>
          <Link to="/signin" onClick={() => { try { localStorage.setItem('fs_onboarded', '1'); } catch { /* ignore */ } }} className="btn block" style={{ background: 'rgba(255,255,255,.08)', border: '1px solid rgba(255,255,255,.35)', color: '#fff' }}>I already have an account</Link>
        </div>
      </div>
    </div>
  );
}

/** M02 sign in. */
export function SignIn() {
  const { user, signIn } = useAuth();
  const { state } = useLocation();
  const nav = useNavigate();
  const [mode, setMode] = useState('phone');
  const [form, setForm] = useState({ identifier: '', password: '' });
  const [show, setShow] = useState(false);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  if (user) return <Navigate to={nextOf(state, user)} replace />;

  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setError(null);
    try {
      const r = await api('/auth/login', { method: 'POST', body: form });
      signIn(r.token, r.user);
      nav(r.user.phone_verified ? nextOf(state, r.user) : '/verify', { replace: true, state: { next: nextOf(state, r.user) } });
    } catch (err) { setError(err.message); setBusy(false); }
  };

  return (
    <AuthFrame>
      <div className="col g6"><span className="t28 w7">Welcome back</span><span className="t15 muted">{state?.reason || (state?.next === '/checkout' ? 'Sign in to pay for your basket.' : 'Sign in to continue shopping.')}</span></div>
      <GoogleBlock state={state} text="signin_with" />
      <form className="col g16" onSubmit={submit}>
        <div className="seg">
          <button type="button" className={mode === 'phone' ? 'on' : ''} onClick={() => setMode('phone')}>Phone number</button>
          <button type="button" className={mode === 'email' ? 'on' : ''} onClick={() => setMode('email')}>Email</button>
        </div>
        {mode === 'phone'
          ? <Field label="Phone number" name="identifier" icon={Phone} type="tel" autoComplete="tel" placeholder="0803 000 0000" value={form.identifier} onChange={(e) => setForm({ ...form, identifier: e.target.value })} required />
          : <Field label="Email address" name="identifier" icon={Mail} type="email" autoComplete="email" placeholder="you@email.com" value={form.identifier} onChange={(e) => setForm({ ...form, identifier: e.target.value })} required />}
        <Field label="Password" name="password" icon={Lock} type={show ? 'text' : 'password'} autoComplete="current-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required
          right={<button type="button" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow(!show)}>{show ? <EyeOff size={18} /> : <Eye size={18} />}</button>} />
        <Link to="/forgot-password" className="t14 w6 brown">Forgot password?</Link>
        {error && <div className="form-error">{error}</div>}
        <button className="btn primary block" disabled={busy}>{busy && <Spinner />}Sign in</button>
      </form>
      <p className="t12 muted lh" style={{ textAlign: 'center' }}>By continuing you agree to our <Link to="/legal/terms" className="link">Terms of Service</Link> and <Link to="/legal/privacy" className="link">Privacy Policy</Link>.</p>
      <p className="t14 muted" style={{ textAlign: 'center' }}>New here? <Link to="/signup" state={state} className="link">Create an account</Link></p>
    </AuthFrame>
  );
}

/** M03 create account. */
export function SignUp() {
  const { user, signIn } = useAuth();
  const { state } = useLocation();
  const nav = useNavigate();
  const pre = state?.prefill || {};
  const L = useLocationPick();
  const { codes_by: codesBy } = useConfig();
  const [form, setForm] = useState({ name: pre.name || '', phone: pre.phone || '', email: '', password: '', city: pre.city || '', state: pre.state || L.state });
  const [terms, setTerms] = useState(false);
  const [prefs, setPrefs] = useState(PREFS);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  if (user) return <Navigate to={user.phone_verified ? nextOf(state) : '/verify'} replace state={{ next: nextOf(state) }} />;
  if (state?.google) return <GoogleFinish state={state} />;
  const set = (k) => (e) => { setForm({ ...form, [k]: e.target.value }); setErrors({ ...errors, [k]: null }); };

  const submit = async (e) => {
    e.preventDefault(); setError(null);
    if (!terms) { setErrors({ accept_terms: 'Please accept the terms to continue.' }); return; }
    setBusy(true);
    try {
      const r = await api('/auth/register', { method: 'POST', body: { ...form, ...prefs, accept_terms: true } });
      signIn(r.token, r.user);
      nav('/verify', { replace: true, state: { next: nextOf(state), devOtp: r.dev_otp } });
    } catch (err) { setError(err.message); setErrors(err.errors || {}); setBusy(false); }
  };

  return (
    <AuthFrame wide>
      <div className="steps"><i className="on" /><i /></div>
      <div className="col g4">
        <span className="t28 w7">Create your account</span>
        <span className="t14 muted lh">{state?.next === '/checkout' ? 'Your basket is saved.' : 'Market prices, delivered to your door.'}</span>
      </div>
      <GoogleBlock state={state} text="signup_with" />
      <form className="col g14" onSubmit={submit} noValidate>
        <div className="auth-grid">
          <Field label="Full name" name="name" icon={User} autoComplete="name" value={form.name} onChange={set('name')} error={errors.name} />
          <Field label="Phone number" name="phone" icon={Phone} type="tel" autoComplete="tel" placeholder="0803 000 0000" value={form.phone} onChange={set('phone')} error={errors.phone} />
          <Field label={codesBy === 'email' ? 'Email (we’ll send a code)' : 'Email address (optional)'} name="email" icon={Mail} type="email" autoComplete="email" value={form.email} onChange={set('email')} error={errors.email} />
          <Field label="Password (8+ characters)" name="password" icon={Lock} type="password" autoComplete="new-password" value={form.password} onChange={set('password')} error={errors.password} />
          <Field label="State" icon={MapPin} error={errors.state}>
            <StateSelect value={form.state} onChange={set('state')} aria-label="State" />
          </Field>
          <Field label="City / town (optional)" name="city" list="signup-areas" placeholder={form.state === 'Lagos' ? 'e.g. Ikeja' : 'City or town'} value={form.city} onChange={set('city')} error={errors.city} autoComplete="address-level2" />
        </div>
        <AreaList id="signup-areas" state={form.state} />
        <ContactPrefs v={prefs} set={(p) => setPrefs({ ...prefs, ...p })} errors={errors} hasEmail={!!form.email.trim()} />
        <Checkbox checked={terms} onChange={(v) => { setTerms(v); setErrors({ ...errors, accept_terms: null }); }}>
          I agree to the <Link to="/legal/terms" className="w6" target="_blank">Terms &amp; Conditions</Link>, <Link to="/legal/refunds" className="w6" target="_blank">Refund Policy</Link> and <Link to="/legal/privacy" className="w6" target="_blank">Privacy Policy</Link>, and I am 18 or older.
        </Checkbox>
        {errors.accept_terms && <span className="ferr">{errors.accept_terms}</span>}
        {error && <div className="form-error">{error}</div>}
        <button className="btn primary block" disabled={busy}>{busy && <Spinner />}{codesBy === 'email' ? 'Continue — confirm email' : 'Continue — verify phone'}</button>
      </form>
      <p className="t14 muted" style={{ textAlign: 'center' }}>Already have an account? <Link to="/signin" state={state} className="link">Sign in</Link></p>
    </AuthFrame>
  );
}

/** New customer from Google: we have their name and (already confirmed) email; riders need a phone number. */
function GoogleFinish({ state }) {
  const { signIn } = useAuth();
  const nav = useNavigate();
  const L = useLocationPick();
  const g = state.google;
  const [phone, setPhone] = useState('');
  const [region, setRegion] = useState(L.state);
  const [terms, setTerms] = useState(false);
  const [prefs, setPrefs] = useState(PREFS);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault(); setError(null);
    if (!terms) { setErrors({ accept_terms: 'Please accept the terms to continue.' }); return; }
    setBusy(true);
    try {
      const r = await api('/auth/google/complete', { method: 'POST', body: { signup_token: g.token, phone, state: region, ...prefs, accept_terms: true } });
      signIn(r.token, r.user);
      nav('/verify', { replace: true, state: { next: nextOf(state), devOtp: r.dev_otp } });
    } catch (err) { setError(err.message); setErrors(err.errors || {}); setBusy(false); }
  };

  return (
    <AuthFrame>
      <div className="steps"><i className="on" /><i /></div>
      <div className="col g6">
        <span className="t28 w7">Almost there, {g.name.split(' ')[0]}</span>
        <span className="t15 muted lh">Add your phone number. Riders call or WhatsApp it on delivery.</span>
      </div>
      <div className="box row g10 pad t14" style={{ alignItems: 'center' }}><Mail size={18} className="leaf" /><span className="grow" style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{g.email}</span><span className="pill green">Google</span></div>
      <form className="col g14" onSubmit={submit} noValidate>
        <Field label="Phone number" name="phone" icon={Phone} type="tel" autoComplete="tel" placeholder="0803 000 0000" value={phone} onChange={(e) => { setPhone(e.target.value); setErrors({ ...errors, phone: null }); }} error={errors.phone} autoFocus />
        <Field label="State" icon={MapPin} error={errors.state}>
          <StateSelect value={region} onChange={(e) => setRegion(e.target.value)} aria-label="State" />
        </Field>
        <ContactPrefs v={prefs} set={(p) => setPrefs({ ...prefs, ...p })} errors={errors} />
        <Checkbox checked={terms} onChange={(v) => { setTerms(v); setErrors({ ...errors, accept_terms: null }); }}>
          I agree to the <Link to="/legal/terms" className="w6" target="_blank">Terms &amp; Conditions</Link>, <Link to="/legal/refunds" className="w6" target="_blank">Refund Policy</Link> and <Link to="/legal/privacy" className="w6" target="_blank">Privacy Policy</Link>, and I am 18 or older.
        </Checkbox>
        {errors.accept_terms && <span className="ferr">{errors.accept_terms}</span>}
        {error && <div className="form-error">{error}</div>}
        <button className="btn primary block" disabled={busy}>{busy && <Spinner />}Continue</button>
      </form>
      <p className="t14 muted" style={{ textAlign: 'center' }}>Not you? <Link to="/signin" state={{ next: state.next }} className="link">Use another account</Link></p>
    </AuthFrame>
  );
}

function OtpInputs({ value, onChange }) {
  const refs = useRef([]);
  const digits = value.padEnd(6, ' ').split('').slice(0, 6);
  const setAt = (i, d) => {
    const arr = value.padEnd(6, ' ').split('');
    arr[i] = d;
    onChange(arr.join('').replace(/\s+$/, '').replace(/ /g, ''));
  };
  return (
    <div className="otp">
      {digits.map((d, i) => (
        <input key={i} ref={(el) => { refs.current[i] = el; }} inputMode="numeric" autoComplete={i === 0 ? 'one-time-code' : 'off'} maxLength={6} aria-label={`Digit ${i + 1}`}
          value={d.trim()}
          onChange={(e) => {
            const v = e.target.value.replace(/\D/g, '');
            if (v.length > 1) { onChange(v.slice(0, 6)); refs.current[Math.min(5, v.length)]?.focus(); return; }
            setAt(i, v); if (v && i < 5) refs.current[i + 1]?.focus();
          }}
          onKeyDown={(e) => { if (e.key === 'Backspace' && !d.trim() && i > 0) refs.current[i - 1]?.focus(); }} />
      ))}
    </div>
  );
}

/** Confirm the account with a 6-digit code (by email, or by SMS when SMS is on). Required before paying. */
export function Verify() {
  const { user, setUser, ready } = useAuth();
  const { state } = useLocation();
  const nav = useNavigate();
  const [code, setCode] = useState('');
  const [devOtp, setDevOtp] = useState(state?.devOtp || null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(45);
  const [changing, setChanging] = useState(false);
  const [email, setEmail] = useState('');
  useEffect(() => { if (wait <= 0) return undefined; const t = setTimeout(() => setWait(wait - 1), 1000); return () => clearTimeout(t); }, [wait]);

  if (ready && !user) return <Navigate to="/signin" replace state={state} />;
  if (user?.phone_verified) return <Navigate to={nextOf(state, user)} replace />;
  const byEmail = user?.verify_via === 'email';
  const needEmail = byEmail && (!user?.email || changing);

  const submit = async (e) => {
    e?.preventDefault(); if (code.length !== 6) return;
    setBusy(true); setError(null);
    try { const r = await api('/auth/otp/verify', { method: 'POST', body: { code } }); setUser(r.user); nav(nextOf(state, r.user), { replace: true }); }
    catch (err) { setError(err.message); setBusy(false); setCode(''); }
  };
  const resend = async (newEmail) => {
    setError(null); setBusy(true);
    try {
      const r = await api('/auth/otp/send', { method: 'POST', body: newEmail ? { email: newEmail } : {} });
      setDevOtp(r.dev_otp); setWait(45); if (r.user) setUser(r.user); setChanging(false);
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };

  return (
    <AuthFrame>
      <div className="steps"><i className="on" /><i className="on" /></div>
      <span className="ibtn" style={{ width: 64, height: 64, borderRadius: 20, background: 'var(--leafsoft)', border: 0, color: 'var(--leaf)' }}>{byEmail ? <Mail size={32} /> : <ShieldCheck size={32} />}</span>
      {needEmail ? (
        <form className="col g16" onSubmit={(e) => { e.preventDefault(); resend(email); }}>
          <div className="col g6"><span className="t28 w7">Where should we send your code?</span><span className="t15 muted lh">We email you a 6-digit code to confirm your account. Order updates go there too.</span></div>
          <Field label="Email address" name="verify-email" icon={Mail} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
          {error && <div className="form-error">{error}</div>}
          <button className="btn primary block" disabled={busy || !email.includes('@')}>{busy && <Spinner />}Send my code</button>
          {user?.email && <button type="button" className="link t14" onClick={() => setChanging(false)}>Keep {user.email}</button>}
        </form>
      ) : (
        <>
          <div className="col g6"><span className="t28 w7">Enter the 6-digit code</span>
            <span className="t15 muted lh">{byEmail
              ? <>We emailed it to <b className="coffee" style={{ overflowWrap: 'anywhere' }}>{user?.email}</b>. Check your inbox, and your spam or promotions folder.</>
              : <>We sent it by SMS to <b className="coffee">{user?.phone}</b>.</>}</span></div>
          {devOtp && <div className="form-note">Test mode: your code is <b>{devOtp}</b>.</div>}
          <form className="col g16" onSubmit={submit}>
            <OtpInputs value={code} onChange={setCode} />
            {error && <div className="form-error">{error}</div>}
            <span className="t14 muted">Didn’t get it? {wait > 0 ? <b className="brown">Resend in 0:{String(wait).padStart(2, '0')}</b> : <button type="button" className="link" onClick={() => resend()}>Send a new code</button>}</span>
            <button className="btn primary block" disabled={busy || code.length !== 6}>{busy && <Spinner />}{state?.next === '/checkout' ? 'Confirm & go to payment' : 'Confirm & continue'}</button>
          </form>
          {byEmail
            ? <button className="row g8 t13 muted center" onClick={() => { setChanging(true); setEmail(user?.email || ''); setError(null); }}><Mail size={16} />Wrong email? <span className="link">Change it</span></button>
            : <span className="row g8 t13 muted center"><MessageCircle size={16} />Wrong number? <Link to="/account/profile" className="link">Edit your account</Link></span>}
        </>
      )}
    </AuthFrame>
  );
}

export function ForgotPassword() {
  const { signIn } = useAuth();
  const nav = useNavigate();
  const [step, setStep] = useState(1);
  const [identifier, setIdentifier] = useState('');
  const [sentTo, setSentTo] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [devOtp, setDevOtp] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);
  const [resent, setResent] = useState(false);
  useEffect(() => { if (wait <= 0) return undefined; const t = setTimeout(() => setWait(wait - 1), 1000); return () => clearTimeout(t); }, [wait]);

  const send = async (e, again = false) => {
    e?.preventDefault(); setBusy(true); setError(null);
    try {
      const r = await api('/auth/password/forgot', { method: 'POST', body: { identifier } });
      setDevOtp(r.dev_otp); setSentTo(r.message || ''); setStep(2); setWait(60); setResent(again);
      if (again) setCode('');
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  const reset = async (e) => {
    e.preventDefault(); setBusy(true); setError(null);
    try { const r = await api('/auth/password/reset', { method: 'POST', body: { identifier, code, password } }); signIn(r.token, r.user); nav(nextOf(null, r.user), { replace: true }); }
    catch (err) { setError(err.message); setBusy(false); }
  };

  return (
    <AuthFrame>
      <div className="col g6"><span className="t28 w7">Reset your password</span><span className="t15 muted lh">{step === 1 ? 'Enter the email or phone number on your account and we’ll email you a code.' : (sentTo || 'Enter the code we emailed you and choose a new password.')}</span></div>
      {step === 1 ? (
        <form className="col g16" onSubmit={send}>
          <Field label="Email or phone number" name="identifier" icon={Mail} autoComplete="username" value={identifier} onChange={(e) => setIdentifier(e.target.value)} required />
          {error && <div className="form-error">{error}</div>}
          <button className="btn primary block" disabled={busy}>{busy && <Spinner />}Send code</button>
        </form>
      ) : (
        <form className="col g16" onSubmit={reset}>
          {devOtp && <div className="form-note">Test mode: your code is <b>{devOtp}</b>.</div>}
          <OtpInputs value={code} onChange={setCode} />
          <Field label="New password (8+ characters)" name="password" icon={Lock} type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          {error && <div className="form-error">{error}</div>}
          <button className="btn primary block" disabled={busy || code.length !== 6 || password.length < 8}>{busy && <Spinner />}Save new password</button>
          <div className="col g6 t14 muted lh">
            <span>Didn’t get it? Check your Inbox and Spam folder. {wait > 0
              ? <b className="brown">Resend in {Math.floor(wait / 60)}:{String(wait % 60).padStart(2, '0')}</b>
              : <button type="button" className="link" disabled={busy} onClick={() => send(null, true)}>Send a new code</button>}</span>
            {resent && wait > 0 && <span role="status">New code sent. Use the newest code — older ones stop working.</span>}
            <button type="button" className="link" style={{ alignSelf: 'flex-start' }} onClick={() => { setStep(1); setCode(''); setError(null); setWait(0); setResent(false); }}>Use a different email or phone</button>
          </div>
        </form>
      )}
    </AuthFrame>
  );
}
