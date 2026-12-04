// Outils communs aux fonctions serveur (aucune dépendance externe : Node 18+).
const env = (k) => {
  const v = process.env[k];
  if (!v) throw new Error('Variable d’environnement manquante : ' + k);
  return v;
};

function site(req) {
  const s = (process.env.SITE_URL || '').replace(/\/$/, '');
  return s || 'https://' + req.headers.host;
}

function send(res, code, obj) {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(obj));
}

function readRaw(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c)));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function readJson(req) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return req.body;
  const raw = typeof req.body === 'string' ? req.body : (await readRaw(req)).toString('utf8');
  try { return JSON.parse(raw || '{}'); } catch { return {}; }
}

// Transforme { a: { b: 1 }, l: [{ x: 2 }] } en { 'a[b]': '1', 'l[0][x]': '2' } pour l’API Stripe.
function flatten(obj, prefix = '', out = {}) {
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (typeof v === 'object') flatten(v, key, out);
    else out[key] = String(v);
  }
  return out;
}

async function stripe(path, params, method = 'POST') {
  const r = await fetch('https://api.stripe.com/v1/' + path, {
    method,
    headers: {
      Authorization: 'Bearer ' + env('STRIPE_SECRET_KEY'),
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: method === 'GET' || !params ? undefined : new URLSearchParams(flatten(params)).toString(),
  });
  const j = await r.json();
  if (!r.ok) throw new Error('Stripe : ' + ((j.error && j.error.message) || r.status));
  return j;
}

// Vérifie le jeton de connexion envoyé par l’application et renvoie l’utilisateur.
async function sbUser(token) {
  if (!token) return null;
  const r = await fetch(sbBase() + '/auth/v1/user', {
    headers: { apikey: env('SUPABASE_ANON_KEY'), Authorization: 'Bearer ' + token },
  });
  if (!r.ok) return null;
  const u = await r.json();
  return u && u.id ? u : null;
}

// Accès administrateur à la base (clé secrète, uniquement côté serveur).
async function sbAdmin(path, opts = {}) {
  const key = env('SUPABASE_SERVICE_ROLE_KEY');
  // Les nouvelles clés secrètes (sb_secret_…) s'envoient seulement dans « apikey » ;
  // les anciennes clés service_role (eyJ…) aussi en « Authorization ».
  const auth = key.startsWith('sb_') ? {} : { Authorization: 'Bearer ' + key };
  const r = await fetch(sbBase() + '/rest/v1/' + path, {
    ...opts,
    headers: { apikey: key, ...auth, 'Content-Type': 'application/json', ...(opts.headers || {}) },
  });
  const t = await r.text();
  if (!r.ok) throw new Error('Supabase ' + r.status + ' ' + t);
  return t ? JSON.parse(t) : null;
}

// Accepte aussi une adresse collée avec /rest/v1/ à la fin.
const sbBase = () => env('SUPABASE_URL').trim().replace(/\/(rest|auth)\/v1\/?$/, '').replace(/\/+$/, '');

const bearer = (req) => String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');

module.exports = { env, site, send, readRaw, readJson, flatten, stripe, sbUser, sbAdmin, bearer };
