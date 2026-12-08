// HomeJury - Lemon Squeezy billing (supports direct checkout link OR REST API).
import crypto from 'node:crypto';

const LS_KEY = () => process.env.LEMONSQUEEZY_API_KEY;
const LS_STORE = () => process.env.LEMONSQUEEZY_STORE_ID;
const LS_VARIANT_AGENT = () => process.env.LEMONSQUEEZY_VARIANT_AGENT;
const LS_CHECKOUT_URL = () => process.env.LEMONSQUEEZY_CHECKOUT_URL || 'https://aisiteflow.lemonsqueezy.com/checkout/buy/db112446-10ed-44c3-a4c3-41d4d051716b';
const LS_WEBHOOK_SECRET = () => process.env.LEMONSQUEEZY_WEBHOOK_SECRET;

export const billingLive = () => process.env.FORCE_DEMO_BILLING !== '1' && Boolean(LS_CHECKOUT_URL() || (LS_KEY() && LS_STORE() && LS_VARIANT_AGENT()));

export async function createCheckout({ user, plan, appUrl }) {
  if (plan !== 'agent') throw new Error('Only the Agent ($39/mo) plan is available right now.');
  const isGuest = !user.email || user.email.endsWith('@guest.homejury');

  // Prefer full API checkout when API credentials are configured; otherwise use the direct Lemon Squeezy checkout URL.
  if (LS_KEY() && LS_STORE() && LS_VARIANT_AGENT()) {
    const payload = {
      data: {
        type: 'checkouts',
        attributes: {
          checkout_data: {
            ...(isGuest ? {} : { email: user.email, name: user.name }),
            custom: { user_id: String(user.id), plan: 'agent' },
          },
          product_options: { redirect_url: `${appUrl}/app?upgraded=agent` },
        },
        relationships: {
          store: { data: { type: 'stores', id: String(LS_STORE()) } },
          variant: { data: { type: 'variants', id: String(LS_VARIANT_AGENT()) } },
        },
      },
    };
    const res = await fetch('https://api.lemonsqueezy.com/v1/checkouts', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${LS_KEY()}`,
        Accept: 'application/vnd.api+json',
        'Content-Type': 'application/vnd.api+json',
      },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json?.errors?.[0]?.detail || `Lemon Squeezy error ${res.status}`);
    return json?.data?.attributes?.url;
  }

  const url = new URL(LS_CHECKOUT_URL());
  url.searchParams.set('checkout[custom][user_id]', String(user.id));
  url.searchParams.set('checkout[custom][plan]', 'agent');
  if (!isGuest) {
    url.searchParams.set('checkout[email]', user.email);
    if (user.name) url.searchParams.set('checkout[name]', user.name);
  }
  return url.toString();
}

export async function createPortal() {
  return 'https://app.lemonsqueezy.com/my-orders';
}

// Verify X-Signature header (HMAC-SHA256 hex digest) against raw body.
export function verifyWebhook(rawBody, signatureHeader) {
  const secret = LS_WEBHOOK_SECRET();
  if (!secret || !signatureHeader) return null;
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const sig = String(signatureHeader).trim();
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  return JSON.parse(rawBody);
}
