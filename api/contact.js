// Formulaire « Contacter le support » : envoie la demande à l’adresse du support (Resend).
const h = require('../lib/helpers.js');

const clean = (s, n) => String(s || '').replace(/[\r\n]+/g, ' ').trim().slice(0, n);

module.exports = async (req, res) => {
  if (req.method !== 'POST') return h.send(res, 405, { error: 'Méthode non autorisée' });
  try {
    const user = await h.sbUser(h.bearer(req));
    if (!user) return h.send(res, 401, { error: 'Session expirée, reconnectez-vous' });
    const b = await h.readJson(req);
    const sujet = clean(b.sujet, 60) || 'Question';
    const message = String(b.message || '').trim().slice(0, 8000);
    if (message.length < 5) return h.send(res, 400, { error: 'Décrivez votre demande en quelques mots.' });
    const ctx = [
      `Client : ${user.email}`,
      `Compte : ${user.id}`,
      `Nom affiché : ${clean(b.nom, 100)}`,
      `Formule : ${clean(b.plan, 40)}`,
      `Page : ${clean(b.page, 80)}`,
      `Navigateur : ${clean(req.headers['user-agent'], 200)}`,
    ].join('\n');
    const text = `${message}\n\n———\n${ctx}${b.conversation ? '\n\nConversation avec l’assistant :\n' + String(b.conversation).slice(0, 6000) : ''}`;
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + h.env('RESEND_API_KEY'), 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: `Gério support <${h.env('MAIL_FROM')}>`,
        to: [h.env('SUPPORT_EMAIL')],
        reply_to: user.email,
        subject: `[Gério] ${sujet} – ${user.email}`,
        text,
      }),
    });
    if (!r.ok) {
      console.error('Resend', r.status, await r.text());
      return h.send(res, 502, { error: 'Le message n’a pas pu partir. Réessayez ou écrivez-nous directement.' });
    }
    h.send(res, 200, { ok: true });
  } catch (e) {
    console.error(e);
    h.send(res, 500, { error: 'Envoi momentanément indisponible.' });
  }
};
