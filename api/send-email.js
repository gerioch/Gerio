// Envoie une facture, un rappel ou un devis par e-mail (PDF joint) via Resend.
const h = require('../lib/helpers.js');

const okMail = (s) => /^[^\s@<>,;]+@[^\s@<>,;]+\.[a-z]{2,}$/i.test(String(s || '').trim());
const clean = (s, n) => String(s || '').replace(/[\r\n<>"]/g, ' ').trim().slice(0, n);
const html = (t) =>
  '<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.55;color:#151b29">' +
  String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').split('\n').join('<br>') +
  '</div>';

module.exports = async (req, res) => {
  if (req.method !== 'POST') return h.send(res, 405, { error: 'Méthode non autorisée' });
  try {
    const user = await h.sbUser(h.bearer(req));
    if (!user) return h.send(res, 401, { error: 'Session expirée, reconnectez-vous' });
    const b = await h.readJson(req);
    if (!okMail(b.to)) return h.send(res, 400, { error: 'Adresse e-mail du destinataire invalide' });
    const subject = clean(b.subject, 200);
    const text = String(b.text || '').slice(0, 10000);
    if (!subject || !text) return h.send(res, 400, { error: 'Objet ou message manquant' });
    const pdf = String(b.pdf || '');
    if (pdf.length > 4_000_000) return h.send(res, 413, { error: 'Pièce jointe trop lourde' });
    const fromName = clean(b.fromName, 70) || 'Gério';
    const payload = {
      from: `${fromName} <${h.env('MAIL_FROM')}>`,
      to: [String(b.to).trim()],
      subject,
      text,
      html: html(text),
    };
    if (okMail(b.replyTo)) payload.reply_to = String(b.replyTo).trim();
    if (pdf) payload.attachments = [{ filename: clean(b.filename, 80).replace(/[^\w .-]/g, '') || 'document.pdf', content: pdf }];
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + h.env('RESEND_API_KEY'), 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!r.ok) {
      console.error('Resend', r.status, await r.text());
      return h.send(res, 502, { error: 'L’e-mail n’a pas pu partir. Réessayez plus tard.' });
    }
    h.send(res, 200, { ok: true });
  } catch (e) {
    console.error(e);
    h.send(res, 500, { error: 'Envoi momentanément indisponible.' });
  }
};
