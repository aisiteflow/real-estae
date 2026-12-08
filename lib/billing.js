// HomeJury - Stripe billing via the REST API (no SDK needed).
import crypto from 'node:crypto';

const KEY = () => process.env.STRIPE_SECRET_KEY;
export const billingLive = () => Boolean(KEY());

export const PRICE_IDS = () => ({
  agent: process.env.STRIPE_PRICE_AGENT,
  pro: process.env.STRIPE_PRICE_PRO,
  brokerage: process.env.STRIPE_PRICE_BROKERAGE,
});

async function stripe(path, params) {
  const body = new URLSearchParams();
  const add = (prefix, val) => {
    if (val === undefined || val === null) return;
    if (typeof val === 'object') for (const [k, v] of Object.entries(val)) add(`${prefix}[${k}]`, v);
    else body.append(prefix, String(val));
  };
  for (const [k, v] of Object.entries(params)) add(k, v);
  const res = await fetch(`https://api.stripe.com/v1/${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${KEY()}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json?.error?.message || `Stripe error ${res.status}`);
  return json;
}

export async function createCheckout({ user, plan, appUrl }) {
  const price = PRICE_IDS()[plan];
  if (!price) throw new Error(`No Stripe price configured for plan "${plan}" (set STRIPE_PRICE_${plan.toUpperCase()})`);
  const session = await stripe('checkout/sessions', {
    mode: 'subscription',
    line_items: { 0: { price, quantity: 1 } },
    success_url: `${appUrl}/app?upgraded=${plan}`,
    cancel_url: `${appUrl}/#pricing`,
    client_reference_id: String(user.id),
    ...(user.stripe_customer_id ? { customer: user.stripe_customer_id } : { customer_email: user.email }),
    allow_promotion_codes: 'true',
    metadata: { plan, user_id: String(user.id) },
    subscription_data: { metadata: { plan, user_id: String(user.id) } },
  });
  return session.url;
}

export async function createPortal({ customerId, appUrl }) {
  const s = await stripe('billing_portal/sessions', { customer: customerId, return_url: `${appUrl}/app` });
  return s.url;
}

// Verify Stripe-Signature header (v1 scheme) against the raw body.
export function verifyWebhook(rawBody, header) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret || !header) return null;
  const parts = Object.fromEntries(header.split(',').map(p => p.split('=')));
  const t = parts.t; const sigs = header.split(',').filter(p => p.startsWith('v1=')).map(p => p.slice(3));
  if (!t || !sigs.length) return null;
  if (Math.abs(Date.now() / 1000 - Number(t)) > 300) return null; // 5 min tolerance
  const expected = crypto.createHmac('sha256', secret).update(`${t}.${rawBody}`).digest('hex');
  const ok = sigs.some(s => s.length === expected.length && crypto.timingSafeEqual(Buffer.from(s), Buffer.from(expected)));
  return ok ? JSON.parse(rawBody) : null;
}
