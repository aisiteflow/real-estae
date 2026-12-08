// HomeJury - the jury engine.
// Uses Gemini (multimodal) when GEMINI_API_KEY is set; otherwise falls back to a
// deterministic simulator so the product works out-of-the-box for demos.
import { GoogleGenAI } from '@google/genai';

const MODEL = process.env.GEMINI_MODEL || 'gemini-4-hydrogen';
const JURY_SIZE = 12;

let client = null;
export function aiEnabled() {
  return Boolean(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY);
}
function ai() {
  if (!client) client = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY, apiVersion: 'v1beta' });
  return client;
}

// ---------------------------------------------------------------------------
// Output schema (JSON Schema) - the model must return exactly this shape.
// ---------------------------------------------------------------------------
const JUROR = {
  type: 'object',
  properties: {
    name: { type: 'string' },
    archetype: { type: 'string', description: 'Short buyer archetype, e.g. "Young family upsizing"' },
    age: { type: 'integer' },
    household: { type: 'string', description: 'Who they live with, jobs, kids, pets' },
    budget_max: { type: 'number', description: 'Maximum budget in listing currency' },
    emoji: { type: 'string', description: 'One emoji representing this buyer' },
    first_impression: { type: 'string', description: 'Their honest gut reaction in first person, 1-2 sentences, conversational' },
    loves: { type: 'array', items: { type: 'string' } },
    dealbreakers: { type: 'array', items: { type: 'string' } },
    interest: { type: 'integer', description: '0-100 interest level' },
    vote: { type: 'string', enum: ['BUY', 'MAYBE', 'PASS'] },
    would_tour: { type: 'boolean' },
    offer: { type: 'number', description: 'Offer in listing currency, or 0 if they would not offer' },
  },
  required: ['name', 'archetype', 'age', 'household', 'budget_max', 'emoji', 'first_impression', 'loves', 'dealbreakers', 'interest', 'vote', 'would_tour', 'offer'],
};

const VERDICT_SCHEMA = {
  type: 'object',
  properties: {
    appeal_score: { type: 'integer', description: '0-100 overall market appeal' },
    verdict_headline: { type: 'string', description: 'One punchy sentence summarising the verdict' },
    price_verdict: { type: 'string', enum: ['UNDERPRICED', 'FAIR', 'OVERPRICED'] },
    suggested_price: { type: 'number' },
    predicted_days_on_market: { type: 'integer' },
    ideal_buyer: { type: 'string' },
    jurors: { type: 'array', items: JUROR },
    objections: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          issue: { type: 'string' },
          jurors_affected: { type: 'integer' },
          fix: { type: 'string' },
          fix_cost_low: { type: 'number' },
          fix_cost_high: { type: 'number' },
          value_impact: { type: 'number', description: 'Estimated sale-price uplift if fixed, listing currency' },
          priority: { type: 'string', enum: ['HIGH', 'MEDIUM', 'LOW'] },
        },
        required: ['issue', 'jurors_affected', 'fix', 'fix_cost_low', 'fix_cost_high', 'value_impact', 'priority'],
      },
    },
    hooks: {
      type: 'array',
      items: {
        type: 'object',
        properties: { feature: { type: 'string' }, jurors_mentioned: { type: 'integer' } },
        required: ['feature', 'jurors_mentioned'],
      },
    },
    photo_notes: {
      type: 'array',
      items: {
        type: 'object',
        properties: { photo: { type: 'integer', description: '1-based photo index' }, score: { type: 'integer', description: '1-10' }, note: { type: 'string' } },
        required: ['photo', 'score', 'note'],
      },
    },
    rewrite_headline: { type: 'string' },
    rewrite_description: { type: 'string' },
    seller_talking_points: { type: 'array', items: { type: 'string' } },
  },
  required: ['appeal_score', 'verdict_headline', 'price_verdict', 'suggested_price', 'predicted_days_on_market', 'ideal_buyer', 'jurors', 'objections', 'hooks', 'photo_notes', 'rewrite_headline', 'rewrite_description', 'seller_talking_points'],
};

const SYSTEM = `You are HomeJury, a buyer-behaviour simulation engine used by real estate agents.
You assemble a jury of exactly ${JURY_SIZE} distinct, realistic home buyers for the listing's specific market
(country, city, price band and property type) and have each one "tour" the listing through its photos and facts.

Rules:
- Make jurors diverse and plausible for THIS market and price: different ages, household types, incomes, motivations
  (e.g. first-time buyers, families, downsizers, investors, relocators, remote workers). Use culturally fitting names.
- Each juror reacts honestly and specifically to what they SEE in the photos and READ in the facts. Reference concrete
  details (a dated kitchen, a dark hallway, a great garden). Never be generic or sycophantic.
- Budgets must be realistic: some jurors may be stretched or priced out. A juror whose budget is below the price can still
  be MAYBE if they would negotiate. Offers are in the listing currency; use 0 when they would not offer.
- Unless the listing is genuinely exceptional, at least 2 jurors should vote PASS. Be the brutally honest friend.
- Objections: group similar dealbreakers, count how many jurors share each, give a practical fix with a realistic cost
  range and an estimated sale-price uplift in the listing currency. Sort by impact. 3-6 objections.
- Hooks: the features buyers loved most, with how many jurors mentioned them. 3-6 hooks.
- Photo notes: one note per provided photo (score 1-10, what to reshoot/restage). Empty array if no photos.
- Rewrite: a scroll-stopping headline and a 120-180 word listing description that leads with the strongest hooks and
  pre-empts the top objections honestly. No fair-housing violations: never describe who "should" live there by
  protected characteristics (family status, religion, race, disability, etc.); describe the property instead.
- Seller talking points: 3-5 diplomatic, evidence-based sentences an agent can say to the seller, citing the jury.
- This is a simulation for marketing insight, not a valuation; keep suggested_price grounded in the facts provided.`;

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------
export async function runJury(listing, photos /* [{mime, base64}] */) {
  if (aiEnabled()) {
    try {
      const raw = await runGemini(listing, photos);
      return { engine: 'gemini', verdict: finalize(raw, listing, photos.length) };
    } catch (err) {
      console.error('[jury] Gemini failed, falling back to simulator:', err?.message || err);
    }
  }
  return { engine: 'simulator', verdict: finalize(simulate(listing, photos.length), listing, photos.length) };
}

// Always-offline simulator (used for the public demo report and tests).
export function runSimulator(listing, photoCount = 0) {
  return { engine: 'simulator', verdict: finalize(simulate(listing, photoCount), listing, photoCount) };
}

export async function crossExamine(listing, verdict, jurorIndex, question, history = []) {
  const j = verdict.jurors[jurorIndex];
  if (!j) throw new Error('Unknown juror');
  if (aiEnabled()) {
    try {
      const sys = `You are ${j.name}, ${j.age}, a home buyer: ${j.archetype}. Household: ${j.household}. Max budget ${fmt(j.budget_max, listing.currency)}.
You just toured this listing: ${listingText(listing)}
Your first impression was: "${j.first_impression}". You loved: ${j.loves.join('; ')}. Your dealbreakers: ${j.dealbreakers.join('; ')}.
You voted ${j.vote}${j.offer ? ` and would offer ${fmt(j.offer, listing.currency)}` : ''}.
An estate agent is now asking you questions. Stay fully in character, answer in first person, 2-4 conversational sentences,
be candid and specific, and say exactly what would change your mind if relevant. Do not mention being an AI.`;
      const convo = history.slice(-6).map(h => `Agent: ${h.question}\n${j.name}: ${h.answer}`).join('\n');
      const interaction = await ai().interactions.create({
        model: MODEL,
        system_instruction: sys,
        input: (convo ? convo + '\n' : '') + `Agent: ${question}`,
        store: false,
      });
      const text = (interaction.output_text || '').trim();
      if (text) return text;
    } catch (err) {
      console.error('[cross-exam] Gemini failed, using simulator:', err?.message || err);
    }
  }
  return simulatedAnswer(j, question, listing);
}

// ---------------------------------------------------------------------------
// Gemini
// ---------------------------------------------------------------------------
async function runGemini(listing, photos) {
  const input = [
    { type: 'text', text: `Put this listing on trial.\n\nLISTING FACTS:\n${listingText(listing)}\n\n${photos.length} photo(s) follow in order (photo 1, photo 2, ...).` },
    ...photos.map(p => ({ type: 'image', data: p.base64, mime_type: p.mime })),
  ];
  const interaction = await ai().interactions.create({
    model: MODEL,
    system_instruction: SYSTEM,
    input,
    response_format: { type: 'text', mime_type: 'application/json', schema: VERDICT_SCHEMA },
    store: false,
  });
  const text = interaction.output_text;
  if (!text) throw new Error('Empty model response');
  return JSON.parse(text);
}

function listingText(l) {
  const lines = [
    `Address / area: ${l.address}`,
    `Market: ${l.market}`,
    `Type: ${l.propertyType}`,
    `Asking price: ${fmt(l.price, l.currency)}`,
    `Bedrooms: ${l.beds}  Bathrooms: ${l.baths}`,
    l.size ? `Interior size: ${l.size} ${l.sizeUnit}` : null,
    l.yearBuilt ? `Year built: ${l.yearBuilt}` : null,
    l.monthlyFees ? `Monthly fees (HOA/service charge): ${fmt(l.monthlyFees, l.currency)}` : null,
    l.comps ? `Agent's comparable sales notes: ${l.comps}` : null,
    `Description: ${l.description || '(none provided)'}`,
  ];
  return lines.filter(Boolean).join('\n');
}

// ---------------------------------------------------------------------------
// Normalisation + aggregate stats (applies to both engines)
// ---------------------------------------------------------------------------
function clamp(n, lo, hi) { n = Number(n); if (!Number.isFinite(n)) n = lo; return Math.min(hi, Math.max(lo, n)); }

function finalize(v, listing, photoCount) {
  const jurors = (v.jurors || []).slice(0, JURY_SIZE).map((j, i) => ({
    id: i,
    name: String(j.name || `Juror ${i + 1}`),
    archetype: String(j.archetype || 'Buyer'),
    age: clamp(j.age, 18, 95),
    household: String(j.household || ''),
    budget_max: Math.round(clamp(j.budget_max, 0, 1e12)),
    emoji: String(j.emoji || '🙂').slice(0, 4),
    first_impression: String(j.first_impression || ''),
    loves: (j.loves || []).map(String).slice(0, 4),
    dealbreakers: (j.dealbreakers || []).map(String).slice(0, 4),
    interest: Math.round(clamp(j.interest, 0, 100)),
    vote: ['BUY', 'MAYBE', 'PASS'].includes(j.vote) ? j.vote : 'MAYBE',
    would_tour: Boolean(j.would_tour),
    offer: Math.round(clamp(j.offer, 0, 1e12)),
  }));

  const offers = jurors.map(j => j.offer).filter(o => o > 0).sort((a, b) => a - b);
  const median = offers.length ? (offers.length % 2 ? offers[(offers.length - 1) / 2] : (offers[offers.length / 2 - 1] + offers[offers.length / 2]) / 2) : 0;
  const stats = {
    buy: jurors.filter(j => j.vote === 'BUY').length,
    maybe: jurors.filter(j => j.vote === 'MAYBE').length,
    pass: jurors.filter(j => j.vote === 'PASS').length,
    tours: jurors.filter(j => j.would_tour).length,
    offers: offers.length,
    offer_low: offers[0] || 0,
    offer_high: offers[offers.length - 1] || 0,
    offer_median: Math.round(median),
    avg_interest: Math.round(jurors.reduce((s, j) => s + j.interest, 0) / Math.max(1, jurors.length)),
  };

  return {
    appeal_score: Math.round(clamp(v.appeal_score, 0, 100)),
    verdict_headline: String(v.verdict_headline || ''),
    price_verdict: ['UNDERPRICED', 'FAIR', 'OVERPRICED'].includes(v.price_verdict) ? v.price_verdict : 'FAIR',
    suggested_price: Math.round(clamp(v.suggested_price || listing.price, 0, 1e12)),
    predicted_days_on_market: Math.round(clamp(v.predicted_days_on_market, 1, 730)),
    ideal_buyer: String(v.ideal_buyer || ''),
    jurors,
    stats,
    objections: (v.objections || []).slice(0, 6).map(o => ({
      issue: String(o.issue), jurors_affected: Math.round(clamp(o.jurors_affected, 0, JURY_SIZE)), fix: String(o.fix),
      fix_cost_low: Math.round(clamp(o.fix_cost_low, 0, 1e12)), fix_cost_high: Math.round(clamp(o.fix_cost_high, 0, 1e12)),
      value_impact: Math.round(clamp(o.value_impact, 0, 1e12)),
      priority: ['HIGH', 'MEDIUM', 'LOW'].includes(o.priority) ? o.priority : 'MEDIUM',
    })),
    hooks: (v.hooks || []).slice(0, 6).map(h => ({ feature: String(h.feature), jurors_mentioned: Math.round(clamp(h.jurors_mentioned, 0, JURY_SIZE)) })),
    photo_notes: (v.photo_notes || []).filter(p => p.photo >= 1 && p.photo <= photoCount).map(p => ({ photo: Math.round(p.photo), score: Math.round(clamp(p.score, 1, 10)), note: String(p.note) })),
    rewrite_headline: String(v.rewrite_headline || ''),
    rewrite_description: String(v.rewrite_description || ''),
    seller_talking_points: (v.seller_talking_points || []).map(String).slice(0, 5),
  };
}

export function fmt(n, currency = 'USD') {
  try {
    return new Intl.NumberFormat('en', { style: 'currency', currency, maximumFractionDigits: 0 }).format(n);
  } catch { return `${currency} ${Math.round(n).toLocaleString('en')}`; }
}

// ---------------------------------------------------------------------------
// Simulator (no API key). Deterministic per listing, driven by real listing signals.
// ---------------------------------------------------------------------------
function rng(seedStr) {
  let h = 2166136261;
  for (const c of seedStr) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return () => { h += 0x6D2B79F5; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const SIGNALS = {
  renovated: { re: /renovat|remodel|updated|refurbish|brand[- ]new|newly/i, label: 'Recently renovated finish', w: 10 },
  kitchen: { re: /kitchen|island|quartz|granite/i, label: 'The kitchen', w: 5 },
  outdoor: { re: /garden|yard|patio|deck|terrace|backyard|balcon/i, label: 'Private outdoor space', w: 7 },
  light: { re: /light|bright|sunny|sun-drenched|south[- ]facing|windows/i, label: 'Natural light', w: 5 },
  parking: { re: /garage|parking|driveway|carport/i, label: 'Parking / garage', w: 5 },
  pool: { re: /pool|spa|hot tub/i, label: 'Pool', w: 4 },
  view: { re: /view|waterfront|lake|ocean|sea|skyline|mountain/i, label: 'The view', w: 8 },
  schools: { re: /school|catchment|district/i, label: 'School catchment', w: 6 },
  location: { re: /walk|transit|station|metro|subway|downtown|shops|cafe|park/i, label: 'Walkable location', w: 6 },
  office: { re: /office|study|den|work from home|wfh/i, label: 'Home office space', w: 5 },
  energy: { re: /solar|energy|insulat|heat pump|efficient|epc/i, label: 'Energy efficiency', w: 4 },
  open: { re: /open[- ]plan|open concept|spacious/i, label: 'Open-plan living', w: 4 },
};
const RED_FLAGS = {
  work: { re: /tlc|needs work|fixer|potential|original condition|dated|as[- ]is|cosmetic/i, label: 'Needs updating', fix: 'Paint, fixtures and flooring refresh in main living areas', cost: [0.008, 0.02], uplift: 0.03 },
  road: { re: /main road|busy road|highway|motorway|traffic/i, label: 'Road noise worries', fix: 'Acoustic glazing quote + mature hedge planting; show quiet-hour photos', cost: [0.004, 0.012], uplift: 0.012 },
  fees: { re: /hoa|service charge|ground rent|leasehold/i, label: 'Ongoing fees / tenure questions', fix: 'Publish a fee breakdown and what it covers up front', cost: [0, 0.0005], uplift: 0.006 },
  small: { re: /cosy|cozy|compact|bijou|snug/i, label: 'Feels small in the photos', fix: 'Declutter, stage with smaller furniture and reshoot with a wide-angle lens', cost: [0.002, 0.006], uplift: 0.015 },
  stairs: { re: /walk[- ]up|stairs|split[- ]level|no lift|no elevator|3rd floor|fourth floor/i, label: 'Stairs / accessibility', fix: 'Highlight ground-floor living options; quote a stair-lift for downsizers', cost: [0.002, 0.008], uplift: 0.006 },
};

const ARCHETYPES = [
  { key: 'ftb', archetype: 'First-time buyer couple', ages: [26, 33], hh: 'Couple, both working, renting now', emoji: '💑', budget: [0.82, 1.03], likes: ['light', 'location', 'renovated', 'kitchen'], hates: ['work', 'fees'], sens: 1.3 },
  { key: 'family', archetype: 'Growing family upsizing', ages: [32, 42], hh: 'Two parents, two kids under 10, a dog', emoji: '👨‍👩‍👧‍👦', budget: [0.95, 1.15], likes: ['outdoor', 'schools', 'parking', 'open'], hates: ['road', 'small', 'stairs'], sens: 1.0, needBeds: 3 },
  { key: 'remote', archetype: 'Remote tech worker', ages: [29, 40], hh: 'Single, works from home full-time', emoji: '💻', budget: [0.95, 1.2], likes: ['office', 'light', 'energy', 'view'], hates: ['road', 'small'], sens: 0.9 },
  { key: 'down', archetype: 'Downsizing retirees', ages: [62, 74], hh: 'Married couple, kids moved out, sold family home', emoji: '🧓', budget: [1.0, 1.35], likes: ['renovated', 'location', 'light', 'parking'], hates: ['stairs', 'work', 'outdoorBig'], sens: 0.7 },
  { key: 'investor', archetype: 'Buy-to-let investor', ages: [38, 58], hh: 'Owns 3 rentals, buying with cash + mortgage', emoji: '📈', budget: [0.85, 1.05], likes: ['location', 'parking', 'energy'], hates: ['fees', 'pool'], sens: 1.6, investor: true },
  { key: 'flipper', archetype: 'Fix-and-flip investor', ages: [30, 50], hh: 'Runs a small renovation company', emoji: '🔨', budget: [0.75, 0.95], likes: ['work'], hates: ['renovated'], sens: 2.0, investor: true },
  { key: 'reloc', archetype: 'Relocating executive', ages: [36, 50], hh: 'Moving for a new role, spouse and teenager', emoji: '✈️', budget: [1.05, 1.4], likes: ['renovated', 'schools', 'view', 'kitchen'], hates: ['work', 'small'], sens: 0.6 },
  { key: 'single', archetype: 'Single professional', ages: [27, 38], hh: 'Lives alone, commutes to the city centre', emoji: '👩‍💼', budget: [0.85, 1.05], likes: ['location', 'light', 'kitchen', 'renovated'], hates: ['road', 'fees'], sens: 1.1 },
  { key: 'multigen', archetype: 'Multigenerational household', ages: [40, 55], hh: 'Parents, three kids and a grandparent', emoji: '🏡', budget: [0.95, 1.15], likes: ['open', 'parking', 'outdoor'], hates: ['stairs', 'small'], sens: 1.0, needBeds: 4 },
  { key: 'eco', archetype: 'Eco-conscious young couple', ages: [28, 36], hh: 'Couple with a baby on the way, cycle everywhere', emoji: '🌱', budget: [0.88, 1.06], likes: ['energy', 'outdoor', 'location', 'light'], hates: ['pool', 'road'], sens: 1.1 },
  { key: 'upgrader', archetype: 'Luxury upgrader', ages: [40, 55], hh: 'Business owner, two teenagers, entertains often', emoji: '💎', budget: [1.1, 1.5], likes: ['view', 'pool', 'renovated', 'kitchen', 'open'], hates: ['work', 'small', 'road'], sens: 0.5 },
  { key: 'pets', archetype: 'Outdoorsy dog owners', ages: [30, 45], hh: 'Couple with two large dogs, hikes every weekend', emoji: '🐕', budget: [0.9, 1.1], likes: ['outdoor', 'parking', 'location'], hates: ['small', 'stairs', 'fees'], sens: 1.0 },
];

const NAMES = ['Maya & Daniel Brooks', 'Priya Raman', 'The Okafor family', 'Helen & George Whitfield', 'Marcus Chen', 'Luis Ortega', 'Sophie Laurent', 'Aisha Khan', 'The Novak family', 'Emma & Leo Fischer', 'Victoria Hale', 'Sam & Jordan Reyes', 'Tom Gallagher', 'Nadia Petrova', 'The Haddad family', 'Grace & Ian Murphy', 'Ravi Mehta', 'Chloe Martin', 'Omar Siddiqui', 'Hannah Kim'];

function simulate(l, photoCount) {
  const r = rng(`${l.address}|${l.price}|${l.description}`);
  const pick = (a) => a[Math.floor(r() * a.length)];
  const between = (a, b) => a + r() * (b - a);
  const text = `${l.description} ${l.propertyType} ${l.comps || ''}`;
  const has = {};
  for (const [k, s] of Object.entries(SIGNALS)) has[k] = s.re.test(text);
  for (const [k, s] of Object.entries(RED_FLAGS)) has[k] = s.re.test(text);
  if (Number(l.monthlyFees) > 0) has.fees = true;
  if (Number(l.yearBuilt) && Number(l.yearBuilt) < 1975 && !has.renovated) has.work = true;
  has.outdoorBig = has.outdoor && /acre|large garden|big yard|grounds/i.test(text);

  // price pressure: compare against comps numbers if the agent supplied them
  let pricePressure = between(-0.04, 0.06); // + means overpriced
  const nums = (l.comps || '').replace(/,/g, '').match(/\d+(\.\d+)?\s*[kKmM]?/g);
  if (nums && nums.length) {
    const vals = nums.map(n => { const v = parseFloat(n); return /m/i.test(n) ? v * 1e6 : /k/i.test(n) ? v * 1e3 : v; }).filter(v => v > l.price * 0.3 && v < l.price * 3);
    if (vals.length) { const avg = vals.reduce((a, b) => a + b, 0) / vals.length; pricePressure = (l.price - avg) / avg; }
  }
  const descQuality = Math.min(1, (l.description || '').length / 600);
  const photoQuality = Math.min(1, photoCount / 6);

  const order = [...ARCHETYPES].sort(() => r() - 0.5);
  const names = [...NAMES].sort(() => r() - 0.5);
  const jurors = order.slice(0, JURY_SIZE).map((a, i) => {
    let interest = 52 + descQuality * 8 + photoQuality * 8;
    const loves = []; const breakers = [];
    for (const k of a.likes) if (has[k]) { interest += (SIGNALS[k]?.w || 8); loves.push(SIGNALS[k]?.label || RED_FLAGS[k]?.label || k); }
    for (const k of a.hates) if (has[k]) { interest -= 12; breakers.push(RED_FLAGS[k]?.label || (SIGNALS[k] ? `Doesn't want to pay for: ${SIGNALS[k].label.toLowerCase()}` : 'Too much outdoor upkeep')); }
    if (a.needBeds && Number(l.beds) < a.needBeds) { interest -= 18; breakers.push(`Needs ${a.needBeds}+ bedrooms`); }
    if (a.key === 'flipper' && !has.work) { interest -= 15; breakers.push('No value-add margin left'); }
    interest -= pricePressure * 100 * a.sens * 0.9;
    const budget = Math.round(l.price * between(a.budget[0], a.budget[1]) / 1000) * 1000;
    if (budget < l.price * 0.9) { interest -= 10; breakers.push('Stretches the budget too far'); }
    interest += between(-8, 8);
    interest = Math.round(Math.min(97, Math.max(5, interest)));
    if (!loves.length) loves.push(pick(['Bedroom layout', 'Overall location', 'Kerb appeal', 'Storage space']));
    const vote = interest >= 70 ? 'BUY' : interest >= 48 ? 'MAYBE' : 'PASS';
    const offerFactor = vote === 'PASS' ? 0 : (a.investor ? 0.9 : 0.94) + (interest - 50) / 900 - Math.max(0, pricePressure) * 0.5;
    const offer = vote === 'PASS' ? 0 : Math.round(Math.min(budget, l.price * offerFactor) / 1000) * 1000;
    const impressions = {
      BUY: [`Honestly? ${loves[0]} sold me in the first few photos. I'd book a viewing this weekend.`, `This ticks almost every box for us — ${loves[0].toLowerCase()} especially. I'd move fast before someone else does.`],
      MAYBE: [`I like ${loves[0].toLowerCase()}, but ${breakers[0] ? breakers[0].toLowerCase() : 'the price'} makes me hesitate. I'd want to see it in person first.`, `It's on my shortlist, not at the top. ${breakers[0] ? breakers[0] + ' is' : 'The asking price is'} what's holding me back.`],
      PASS: [`I'd scroll past this one. ${breakers[0] || 'It just doesn\'t feel like value at this price'}.`, `Not for us, sorry. ${breakers[0] || 'The price'} is a hard no for my situation.`],
    };
    return {
      name: names[i], archetype: a.archetype, age: Math.round(between(a.ages[0], a.ages[1])), household: a.hh,
      budget_max: budget, emoji: a.emoji, first_impression: pick(impressions[vote]),
      loves: loves.slice(0, 3), dealbreakers: breakers.slice(0, 3), interest, vote,
      would_tour: interest >= 55, offer,
    };
  });

  // aggregate objections
  const counts = {};
  for (const j of jurors) for (const b of j.dealbreakers) counts[b] = (counts[b] || 0) + 1;
  const objections = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([issue, n]) => {
    const rf = Object.values(RED_FLAGS).find(x => x.label === issue);
    const priceIssue = /budget|value|price/i.test(issue);
    const fix = rf ? rf.fix : priceIssue ? 'Reposition the price into the next search bracket down, or offer a closing-cost credit' : /bedroom/i.test(issue) ? 'Stage the study/loft as a flexible bedroom and show a floorplan with it labelled' : 'Address directly in the description and first 3 photos';
    const cost = rf ? rf.cost : priceIssue ? [0, 0] : [0.001, 0.004];
    const uplift = rf ? rf.uplift : priceIssue ? 0.01 : 0.008;
    return {
      issue, jurors_affected: n, fix,
      fix_cost_low: Math.round(l.price * cost[0] / 100) * 100, fix_cost_high: Math.round(l.price * cost[1] / 100) * 100,
      value_impact: Math.round(l.price * uplift * (0.6 + n / 10) / 100) * 100,
      priority: n >= 4 ? 'HIGH' : n >= 2 ? 'MEDIUM' : 'LOW',
    };
  });
  if (!objections.length) objections.push({ issue: 'Listing story feels generic', jurors_affected: 3, fix: 'Lead the description with the single strongest lifestyle feature', fix_cost_low: 0, fix_cost_high: 0, value_impact: Math.round(l.price * 0.006 / 100) * 100, priority: 'MEDIUM' });

  const loveCounts = {};
  for (const j of jurors) for (const lv of j.loves) loveCounts[lv] = (loveCounts[lv] || 0) + 1;
  const hooks = Object.entries(loveCounts).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([feature, n]) => ({ feature, jurors_mentioned: n }));

  const avg = jurors.reduce((s, j) => s + j.interest, 0) / jurors.length;
  const appeal = Math.round(Math.min(96, Math.max(8, avg + (photoQuality - 0.5) * 6)));
  const priceVerdict = pricePressure > 0.035 ? 'OVERPRICED' : pricePressure < -0.035 ? 'UNDERPRICED' : 'FAIR';
  const suggested = Math.round(l.price * (1 - pricePressure * 0.6) / 1000) * 1000;
  const dom = Math.round(Math.max(5, 75 - appeal * 0.7 + Math.max(0, pricePressure) * 300));

  const photoNotes = Array.from({ length: photoCount }, (_, i) => {
    const s = Math.round(between(4, 9.4));
    const notes = s >= 8 ? ['Strong hero-shot candidate — consider moving it to position 1.', 'Bright and well composed; buyers linger on this one.'] : s >= 6 ? ['Decent, but declutter surfaces and shoot from a corner to show more floor.', 'Slightly dark — reshoot mid-morning with all lights on.'] : ['Weak frame: angle hides the room size. Reshoot or drop it.', 'Personal items dominate the shot; depersonalise before reshooting.'];
    return { photo: i + 1, score: s, note: pick(notes) };
  });

  const top = hooks[0]?.feature || 'Great layout';
  return {
    appeal_score: appeal,
    verdict_headline: appeal >= 70 ? `Strong case: ${top.toLowerCase()} wins the room — expect competition.` : appeal >= 50 ? `Split jury: buyers like it, but ${objections[0].issue.toLowerCase()} is costing you offers.` : `Tough room: ${objections[0].issue.toLowerCase()} is a deal-killer for most of the jury.`,
    price_verdict: priceVerdict,
    suggested_price: suggested,
    predicted_days_on_market: dom,
    ideal_buyer: [...jurors].sort((a, b) => b.interest - a.interest)[0].archetype,
    jurors,
    objections,
    hooks,
    photo_notes: photoNotes,
    rewrite_headline: `${top} in ${l.address.split(',').slice(-2, -1)[0]?.trim() || 'a sought-after spot'} — ${l.beds} bed ${l.propertyType.toLowerCase()}`,
    rewrite_description: `${top} is the first thing you'll notice in this ${l.beds}-bedroom, ${l.baths}-bathroom ${l.propertyType.toLowerCase()}${l.size ? ` offering ${l.size} ${l.sizeUnit}` : ''}. ${hooks.slice(1, 3).map(h => h.feature).join(' and ') || 'A practical layout'} make everyday living easy, while the location keeps daily essentials close. ${objections[0] && RED_FLAGS.work.label === objections[0].issue ? 'Some rooms are ready for your personal touch, priced to reflect it. ' : ''}${l.description ? l.description.split(/[.!?]/)[0].trim() + '. ' : ''}Book a viewing to see how the space flows in person.`,
    seller_talking_points: [
      `${jurors.filter(j => j.would_tour).length} of 12 simulated buyers would book a viewing at today's price.`,
      `The most common hesitation — "${objections[0].issue}" — came up with ${objections[0].jurors_affected} buyers; fixing it is estimated at ${fmt(objections[0].fix_cost_low, l.currency)}–${fmt(objections[0].fix_cost_high, l.currency)}.`,
      `Buyers repeatedly praised ${top.toLowerCase()}, so we'll lead every photo set and ad with it.`,
      priceVerdict === 'OVERPRICED' ? `Most interested buyers clustered below asking; a list price near ${fmt(suggested, l.currency)} puts us in front of more searches.` : `The jury broadly accepted the price, which supports holding firm in early negotiations.`,
    ],
  };
}

function simulatedAnswer(j, q, l) {
  const ql = q.toLowerCase();
  if (/price|offer|pay|cost|budget/.test(ql)) return j.offer ? `Realistically I'd open around ${fmt(Math.round(j.offer * 0.98 / 1000) * 1000, l.currency)} and could stretch to ${fmt(j.offer, l.currency)}. My ceiling is ${fmt(j.budget_max, l.currency)} and I'm not touching that for this one.` : `At ${fmt(l.price, l.currency)} I'm out. ${j.dealbreakers[0] ? `Fix "${j.dealbreakers[0].toLowerCase()}" and` : 'If it came down meaningfully'} I'd take another look.`;
  if (/change|mind|convince|what would|fix/.test(ql)) return j.dealbreakers.length ? `Honestly, ${j.dealbreakers[0].toLowerCase()} is the thing. Solve that, or show me a credible plan and price for it, and I'd move from ${j.vote} to a serious viewing.` : `Not much — I'm already keen. Just make the viewing easy and don't let it sit; I'd hate to lose it to a cash buyer.`;
  if (/photo|picture|image/.test(ql)) return `The photos that showed ${j.loves[0]?.toLowerCase() || 'the main rooms'} grabbed me. The rest felt a bit rushed — I wanted a clear shot of every bedroom and a floorplan.`;
  if (/love|like|best/.test(ql)) return `${j.loves.join(', ')} — that's what made me stop scrolling. For ${j.household.toLowerCase()}, that matters more than anything fancy.`;
  return `As a ${j.archetype.toLowerCase()}, my gut says ${j.vote === 'BUY' ? 'yes' : j.vote === 'MAYBE' ? 'maybe' : 'no'}. ${j.first_impression}`;
}
