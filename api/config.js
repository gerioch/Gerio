// Transmet à l’application les deux valeurs publiques de Supabase (jamais la clé secrète).
module.exports = (req, res) => {
  const cfg = {
    supabaseUrl: (process.env.SUPABASE_URL || '').trim().replace(/\/(rest|auth)\/v1\/?$/, '').replace(/\/+$/, ''),
    supabaseAnonKey: (process.env.SUPABASE_ANON_KEY || '').trim(),
    mailEnabled: !!(process.env.RESEND_API_KEY && process.env.MAIL_FROM),
  };
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end('window.GERIO_CONFIG=' + JSON.stringify(cfg).replace(/</g, '\\u003c') + ';');
};
