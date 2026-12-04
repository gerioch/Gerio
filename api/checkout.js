// Crée une page de paiement Stripe pour l’abonnement choisi.
const h = require('../lib/helpers.js');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return h.send(res, 405, { error: 'Méthode non autorisée' });
  try {
    const user = await h.sbUser(h.bearer(req));
    if (!user) return h.send(res, 401, { error: 'Session expirée, reconnectez-vous' });
    const body = await h.readJson(req);
    const PRICES = { proprio: 'STRIPE_PRICE_PROPRIO', gerant: 'STRIPE_PRICE_GERANT', regie: 'STRIPE_PRICE_REGIE' };
    const plan = PRICES[body.plan] ? body.plan : 'proprio';
    const annuel = body.periode === 'an';
    const varName = PRICES[plan] + (annuel ? '_AN' : '');
    if (!process.env[varName]) return h.send(res, 400, { error: annuel ? 'Le paiement annuel n’est pas encore disponible. Choisissez le mensuel.' : 'Formule indisponible.' });
    const price = process.env[varName];
    const rows = await h.sbAdmin('abonnements?select=customer_id&user_id=eq.' + encodeURIComponent(user.id));
    const customer = rows && rows[0] && rows[0].customer_id;
    const site = h.site(req);
    const session = await h.stripe('checkout/sessions', {
      mode: 'subscription',
      line_items: [{ price, quantity: 1 }],
      success_url: site + '/app.html?abonnement=ok#tableau',
      cancel_url: site + '/app.html?abonnement=annule#parametres',
      client_reference_id: user.id,
      customer: customer || undefined,
      customer_email: customer ? undefined : user.email,
      allow_promotion_codes: 'true',
      locale: 'fr',
      metadata: { user_id: user.id, plan, periode: annuel ? 'an' : 'mois' },
      subscription_data: { metadata: { user_id: user.id, plan, periode: annuel ? 'an' : 'mois' } },
    });
    h.send(res, 200, { url: session.url });
  } catch (e) {
    console.error(e);
    h.send(res, 500, { error: 'Paiement momentanément indisponible. Réessayez plus tard.' });
  }
};
