// Reçoit les notifications de Stripe et met à jour l’abonnement du client dans la base.
const crypto = require('crypto');
const h = require('../lib/helpers.js');

function verify(raw, header, secret, toleranceSec = 300) {
  const parts = String(header || '').split(',').map((p) => p.trim().split('='));
  const t = (parts.find((p) => p[0] === 't') || [])[1];
  const sigs = parts.filter((p) => p[0] === 'v1').map((p) => p[1]);
  if (!t || !sigs.length) return false;
  if (Math.abs(Date.now() / 1000 - Number(t)) > toleranceSec) return false;
  const expected = crypto.createHmac('sha256', secret).update(t + '.' + raw.toString('utf8')).digest('hex');
  return sigs.some((s) => s.length === expected.length && crypto.timingSafeEqual(Buffer.from(s), Buffer.from(expected)));
}

async function saveSubscription(sub, userId) {
  if (!userId) return;
  const item = sub.items && sub.items.data && sub.items.data[0];
  const priceId = item && item.price && item.price.id;
  const byPrice = {};
  for (const [k, v] of [['PROPRIO', 'proprio'], ['GERANT', 'gerant'], ['REGIE', 'regie']]) {
    for (const s of ['', '_AN']) if (process.env['STRIPE_PRICE_' + k + s]) byPrice[process.env['STRIPE_PRICE_' + k + s]] = v;
  }
  // Le prix réellement payé prime (changement de formule depuis l’espace client).
  const plan = byPrice[priceId] || (sub.metadata && sub.metadata.plan) || 'proprio';
  const periodEnd = sub.current_period_end || (item && item.current_period_end);
  await h.sbAdmin('abonnements?on_conflict=user_id', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({
      user_id: userId,
      customer_id: typeof sub.customer === 'string' ? sub.customer : sub.customer && sub.customer.id,
      subscription_id: sub.id,
      status: sub.status,
      plan,
      period_end: periodEnd ? new Date(periodEnd * 1000).toISOString() : null,
      maj: new Date().toISOString(),
    }),
  });
}

async function rawBody(req) {
  const raw = await h.readRaw(req);
  if (raw.length) return raw;
  if (Buffer.isBuffer(req.body)) return req.body;
  if (typeof req.body === 'string') return Buffer.from(req.body);
  return raw;
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') return h.send(res, 405, { error: 'Méthode non autorisée' });
  let raw;
  try {
    raw = await rawBody(req);
    if (!verify(raw, req.headers['stripe-signature'], h.env('STRIPE_WEBHOOK_SECRET'))) {
      return h.send(res, 400, { error: 'Signature invalide' });
    }
  } catch (e) {
    console.error(e);
    return h.send(res, 400, { error: 'Requête invalide' });
  }
  try {
    const ev = JSON.parse(raw.toString('utf8'));
    const obj = ev.data && ev.data.object;
    if (ev.type === 'checkout.session.completed' && obj.mode === 'subscription' && obj.subscription) {
      const sub = await h.stripe('subscriptions/' + obj.subscription, null, 'GET');
      await saveSubscription(sub, obj.client_reference_id || (obj.metadata && obj.metadata.user_id));
    } else if (/^customer\.subscription\.(created|updated|deleted)$/.test(ev.type)) {
      await saveSubscription(obj, obj.metadata && obj.metadata.user_id);
    }
    h.send(res, 200, { received: true });
  } catch (e) {
    console.error(e);
    h.send(res, 500, { error: 'Erreur de traitement' });
  }
};

module.exports.verify = verify;
module.exports.config = { api: { bodyParser: false } };
