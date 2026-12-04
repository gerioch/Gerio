// Assistant d’aide Gério : répond aux questions sur l’utilisation de l’application (API Claude d’Anthropic).
const h = require('../lib/helpers.js');
const HELP = require('../lib/help.json');

const LIMITE_JOUR = Number(process.env.ASSISTANT_DAILY_LIMIT || 40);

const SYSTEM = `Tu es l’assistant d’aide de Gério, un logiciel suisse de gérance immobilière en ligne pour propriétaires et petites régies.
Règles :
- Réponds en français (vouvoiement), de façon courte et concrète : 2 à 6 phrases ou une liste d’étapes numérotées avec les noms exacts des menus et boutons.
- Appuie-toi uniquement sur le guide ci-dessous. Si la réponse n’y est pas, ou s’il s’agit d’un bug, d’un problème de paiement, de compte ou d’une demande particulière, dis-le simplement et propose d’écrire au support ; termine alors ta réponse par la balise [CONTACT].
- Tu ne vois pas les données du client (locataires, montants, documents) et tu ne dois jamais demander de mot de passe, de numéro de carte ni de clé.
- Ne donne pas de conseil juridique ou fiscal personnalisé : rappelle les règles générales mentionnées dans le guide et recommande de vérifier auprès d’un professionnel (ASLOCA, USPI, fiduciaire, juriste) si nécessaire.
- Ne réponds pas aux sujets sans rapport avec Gério ou la gérance ; ramène poliment la conversation sur l’application.

Guide de Gério :
${HELP.map((a) => `## ${a.q}\n${a.a}`).join('\n\n')}`;

async function compter(userId) {
  const jour = new Date().toISOString().slice(0, 10);
  const rows = await h.sbAdmin(`assistant_usage?select=n&user_id=eq.${encodeURIComponent(userId)}&jour=eq.${jour}`);
  const n = (rows && rows[0] && rows[0].n) || 0;
  if (n >= LIMITE_JOUR) return false;
  await h.sbAdmin('assistant_usage?on_conflict=user_id,jour', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ user_id: userId, jour, n: n + 1 }),
  });
  return true;
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') return h.send(res, 405, { error: 'Méthode non autorisée' });
  try {
    const user = await h.sbUser(h.bearer(req));
    if (!user) return h.send(res, 401, { error: 'Session expirée, reconnectez-vous' });
    const b = await h.readJson(req);
    const msgs = (Array.isArray(b.messages) ? b.messages : [])
      .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
      .slice(-12)
      .map((m) => ({ role: m.role, content: m.content.slice(0, 2000) }));
    while (msgs.length && msgs[0].role !== 'user') msgs.shift();
    if (!msgs.length || msgs[msgs.length - 1].role !== 'user') return h.send(res, 400, { error: 'Message manquant' });
    try {
      if (!(await compter(user.id))) return h.send(res, 429, { error: 'Limite de questions atteinte pour aujourd’hui. Consultez l’aide ou écrivez au support.' });
    } catch (e) {
      console.error('compteur', e); // le compteur ne doit pas bloquer l’aide
    }
    const ctx = `\n\nContexte : le client se trouve sur la page « ${String(b.page || 'inconnue').slice(0, 60)} », formule « ${String(b.plan || 'essai').slice(0, 30)} », profil « ${String(b.profil || '').slice(0, 20)} ».`;
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': h.env('ANTHROPIC_API_KEY'),
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model: process.env.ASSISTANT_MODEL || 'claude-haiku-5-5',
        max_tokens: 700,
        system: SYSTEM + ctx,
        messages: msgs,
      }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      console.error('Anthropic', r.status, JSON.stringify(j).slice(0, 500));
      return h.send(res, 502, { error: 'L’assistant est momentanément indisponible. Consultez l’aide ou écrivez au support.' });
    }
    const text = (j.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('\n').trim();
    const contact = /\[CONTACT\]/.test(text);
    h.send(res, 200, { text: text.replace(/\s*\[CONTACT\]\s*/g, ' ').trim(), contact });
  } catch (e) {
    console.error(e);
    h.send(res, 500, { error: 'L’assistant est momentanément indisponible.' });
  }
};
