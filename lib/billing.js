// HomeJury - Lemon Squeezy billing via REST API (no SDK needed).
import crypto from 'node:crypto';

const LS_KEY = () => process.env.LEMONSQUEEZY_API_KEY;
const LS_STORE = () => process.env.LEMONSQUEEZY_STORE_ID;
const LS_VARIANT_AGENT = () => process.env.LEMONSQUEEZY_VARIANT_AGENT;
const LS_WEBHOOK_SECRET = () => process.env.LEMONSQUEEZY_WEBHOOK_SECRET;

export const billingLive = () => Boolean(LS_KEY() && LS_STORE() && LS_VARIANT_AGENT());

export async function createCheckout({ user, plan, appUrl }) {
  if (plan !== 'agent') throw new Error('Only the Agent ($39/mo) plan is available right now.');
  const variantId = LS_VARIANT_AGENT();
  if (!variantId) throw new Error('LEMONSQUEEZY_VARIANT_AGENT is not configured');

  const isGuest = !user.email || user.email.endsWith('@guest.homejury');
  const payload = {
    data: {
      type: 'checkouts',
      attributes: {
        checkout_data: {
          ...(isGuest ? {} : { email: user.email, name: user.name }),
          custom: { user_id: String(user.id), plan: 'agent' },
        },
        product_options: {
          redirect_url: `${appUrl}/app?upgraded=agent`,
        },
      },
      relationships: {
        store: { data: { type: 'stores', id: String(LS_STORE()) } },
        variant: { data: { type: 'variants', id: String(variantId) } },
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
