// Ouvre l’espace client Stripe : changer de carte, de formule, télécharger les factures, résilier.
const h = require('../lib/helpers.js');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return h.send(res, 405, { error: 'Méthode non autorisée' });
  try {
    const user = await h.sbUser(h.bearer(req));
    if (!user) return h.send(res, 401, { error: 'Session expirée, reconnectez-vous' });
    const rows = await h.sbAdmin('abonnements?select=customer_id&user_id=eq.' + encodeURIComponent(user.id));
    const customer = rows && rows[0] && rows[0].customer_id;
    if (!customer) return h.send(res, 400, { error: 'Aucun abonnement trouvé pour ce compte.' });
    const s = await h.stripe('billing_portal/sessions', { customer, return_url: h.site(req) + '/app.html#parametres' });
    h.send(res, 200, { url: s.url });
  } catch (e) {
    console.error(e);
    h.send(res, 500, { error: 'Espace client momentanément indisponible.' });
  }
};
