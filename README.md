# Gério – mise en ligne pas à pas

Gério est composé de :

- `index.html` : le site vitrine (présentation et prix)
- `app.html` : l’application (connexion, gestion, abonnement)
- `api/` : 4 petites fonctions serveur (configuration, paiement, espace client, notifications Stripe)
- `supabase.sql` : la base de données à créer en un copier-coller
- `cgv.html` et `confidentialite.html` : **modèles à faire vérifier par un juriste**

Vous aurez besoin de 4 comptes gratuits : **GitHub** (le code), **Supabase** (la base de données),
**Stripe** (les paiements) et **Vercel** (l’hébergement). Comptez environ 1 heure la première fois.

> **Ne partagez jamais** vos clés secrètes (`service_role`, `sk_…`, `whsec_…`) par e-mail, dans un chat
> ou dans un fichier du code. Elles se collent **uniquement** dans Vercel (étape 4).

---

## Étape 1 – Mettre le code sur GitHub

1. Ouvrez votre dépôt **gerio** sur github.com.
2. Cliquez sur **uploading an existing file** (ou **Add file → Upload files**).
3. Ouvrez le zip sur votre ordinateur et glissez **tout son contenu** (les fichiers et les dossiers `api` et `lib`) dans la page.
4. Cliquez **Commit changes**.

Vérifiez que vous voyez bien `index.html`, `app.html`, `api`, `lib`… directement à la racine du dépôt
(et pas dans un sous-dossier).

## Étape 2 – Créer la base de données (Supabase)

1. Créez un compte sur **supabase.com**, puis **New project**.
   - Nom : `gerio`
   - Mot de passe de la base : générez-en un et gardez-le dans un endroit sûr.
   - Région : **Zurich** si elle est proposée, sinon **Frankfurt**.
2. Quand le projet est prêt : menu **SQL Editor** → **New query** → collez tout le contenu de `supabase.sql` → **Run**.
   Le message « Success » doit s’afficher.
3. Menu **Project Settings → API** (ou **Data API / API Keys**). Notez :
   - **Project URL** → ce sera `SUPABASE_URL`
   - clé **publishable** (`sb_publishable_…`) ou, dans l’onglet *Legacy*, clé **anon** → `SUPABASE_ANON_KEY`
   - clé **secret** (`sb_secret_…`) ou, dans l’onglet *Legacy*, clé **service_role** → `SUPABASE_SERVICE_ROLE_KEY`

## Étape 3 – Préparer les paiements (Stripe)

Restez en **mode test** (interrupteur « Test mode ») tant que tout n’est pas vérifié.

1. Créez un compte sur **stripe.com** au nom de votre entreprise.
2. **Catalogue de produits → Ajouter un produit** :
   - « Gério Propriétaire » – prix **récurrent mensuel**, **CHF 12.90**. Copiez l’identifiant du prix (`price_…`) → `STRIPE_PRICE_PROPRIO`
   - « Gério Gérant » – prix **récurrent mensuel**, **CHF 29.90** → `STRIPE_PRICE_GERANT`
   - « Gério Régie » – prix **récurrent mensuel**, **CHF 79.90** → `STRIPE_PRICE_REGIE`
   - Paiement annuel (facultatif) : dans chaque produit, **Ajouter un autre prix** récurrent **annuel** :
     CHF 129.00 → `STRIPE_PRICE_PROPRIO_AN`, CHF 299.00 → `STRIPE_PRICE_GERANT_AN`, CHF 799.00 → `STRIPE_PRICE_REGIE_AN`
3. **Développeurs → Clés API** : copiez la **clé secrète** (`sk_test_…`) → `STRIPE_SECRET_KEY`
4. **Paramètres → Billing → Portail client** : activez-le, puis dans **Abonnements → Changer de formule**,
   autorisez le passage entre les 3 produits (Propriétaire, Gérant, Régie) avec leurs prix mensuels et annuels.
   Cliquez **Enregistrer**. C’est là que vos clients changent de formule ou de carte, téléchargent leurs factures ou résilient.

   Les fonctions par formule (dans `app.html`, chercher `const FEAT=`) : décomptes, import bancaire et envoi groupé
   dès Gérant ; devis, TVA et modèles d’e-mails personnalisés en Régie. Pendant l’essai gratuit, tout est ouvert.

Le webhook Stripe se configure à l’étape 5, une fois l’adresse du site connue.

## Étape 4 – Mettre le site en ligne (Vercel)

1. Créez un compte sur **vercel.com** avec **« Continue with GitHub »**.
2. **Add New → Project** → choisissez le dépôt **gerio** → **Import**.
3. **Framework Preset** : `Other`. Ne changez rien d’autre.
4. Ouvrez **Environment Variables** et ajoutez une par une :

| Nom | Valeur |
|---|---|
| `SUPABASE_URL` | Project URL de Supabase |
| `SUPABASE_ANON_KEY` | clé anon / public |
| `SUPABASE_SERVICE_ROLE_KEY` | clé service_role (secrète) |
| `STRIPE_SECRET_KEY` | `sk_test_…` |
| `STRIPE_PRICE_PROPRIO` | `price_…` du produit Propriétaire |
| `STRIPE_PRICE_GERANT` | `price_…` du produit Gérant |
| `STRIPE_PRICE_REGIE` | `price_…` du produit Régie |
| `STRIPE_PRICE_PROPRIO_AN`, `STRIPE_PRICE_GERANT_AN`, `STRIPE_PRICE_REGIE_AN` | les prix annuels (facultatif) |
| `STRIPE_WEBHOOK_SECRET` | laissez vide pour l’instant (étape 5) |
| `SITE_URL` | l’adresse du site, par ex. `https://gerio.ch` (ou l’adresse `…vercel.app` au début) |

5. Cliquez **Deploy**. Après une minute, Vercel affiche l’adresse du site (`https://gerio-xxx.vercel.app`).

## Étape 5 – Relier Stripe au site (webhook)

1. Dans Stripe : **Développeurs → Webhooks → Ajouter un endpoint**.
2. URL : `https://VOTRE-SITE/api/stripe-webhook`
3. Événements à cocher :
   - `checkout.session.completed`
   - `customer.subscription.created`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`
4. Enregistrez, puis copiez le **Signing secret** (`whsec_…`).
5. Dans Vercel : **Settings → Environment Variables** → `STRIPE_WEBHOOK_SECRET` = `whsec_…`
6. Vercel : **Deployments** → les trois points du dernier déploiement → **Redeploy** (pour prendre la nouvelle variable).

## Étape 6 – Régler les e-mails de connexion (Supabase)

Dans Supabase : **Authentication → URL Configuration**
- **Site URL** : l’adresse de votre site (ex. `https://gerio.ch`)
- **Redirect URLs** : ajoutez `https://gerio.ch/app.html` (et l’adresse `…vercel.app/app.html` si vous l’utilisez)

Pour les vrais clients, configurez un expéditeur e-mail à votre nom :
**Authentication → Emails → SMTP Settings** (avec la boîte mail de votre domaine, par ex. chez Infomaniak).
Sans cela, Supabase n’envoie que quelques e-mails par heure.

Vous pouvez aussi traduire les e-mails (confirmation, mot de passe oublié) en français dans
**Authentication → Email Templates**.

## Étape 6 bis – Envoi des factures par e-mail (Resend)

Sans ce réglage, le bouton « Envoyer par e-mail » ouvre la messagerie de l’utilisateur avec le texte et le PDF.
Avec ce réglage, les e-mails partent directement depuis Gério, y compris l’envoi groupé des loyers du mois.

1. Créez un compte gratuit sur **resend.com**.
2. **Domains → Add Domain** → `gerio.ch`. Resend affiche 3 ou 4 lignes DNS : ajoutez-les chez votre fournisseur
   de domaine (zone DNS), puis cliquez **Verify** (quelques minutes).
3. **API Keys → Create API Key** (permission « Sending access »). Copiez la clé `re_…`.
4. Dans Vercel → **Settings → Environment Variables**, ajoutez :
   - `RESEND_API_KEY` = `re_…`
   - `MAIL_FROM` = `factures@gerio.ch` (n’importe quelle adresse de votre domaine vérifié)
5. **Redeploy**.

Les e-mails partent au nom de la régie de l’utilisateur (« Régie Exemple Sàrl <factures@gerio.ch> »)
et les réponses arrivent à l’adresse e-mail saisie dans ses Paramètres.

## Étape 6 ter – Aide, assistant IA et support

Le bouton **Aide** de l’application contient un centre d’aide (textes dans `lib/help.json`, modifiables),
un assistant IA et un formulaire de contact.

**Assistant IA (facultatif)**
1. Créez un compte sur **console.anthropic.com**, ajoutez un moyen de paiement.
2. **Settings → Limits** : fixez une **limite de dépense mensuelle** (par exemple 20 $) pour éviter toute surprise.
3. **API Keys → Create Key**, copiez la clé `sk-ant-…`.
4. Vercel → Environment Variables : `ANTHROPIC_API_KEY` = `sk-ant-…`
   (facultatif : `ASSISTANT_DAILY_LIMIT` = nombre de questions par client et par jour, 40 par défaut).
5. Relancez `supabase.sql` dans le SQL Editor (il ajoute la table `assistant_usage`), puis **Redeploy**.

L’assistant répond uniquement à partir de `lib/help.json` : quand vous ajoutez une fonction, ajoutez aussi sa question/réponse.
Il ne reçoit jamais les données des clients, seulement la page en cours et la formule.

**Formulaire de contact**
- Créez la boîte `support@gerio.ch` chez votre fournisseur e-mail.
- Vercel : `SUPPORT_EMAIL` = `support@gerio.ch` (Resend doit être configuré, voir étape 6 bis), puis **Redeploy**.
- Sans ce réglage, le formulaire ouvre la messagerie de l’utilisateur vers `support@gerio.ch`.
- Chaque demande arrive avec l’e-mail du client, sa formule, la page où il était et, s’il y a lieu, sa conversation
  avec l’assistant. Répondez simplement à l’e-mail.

## Étape 7 – Brancher votre nom de domaine

1. Vercel : **Settings → Domains** → ajoutez `gerio.ch` (et `www.gerio.ch`).
2. Vercel affiche une ou deux lignes à ajouter (type `A` ou `CNAME`).
3. Chez votre fournisseur de domaine (Infomaniak, Hostpoint…) : zone **DNS** → ajoutez exactement ces lignes.
4. Attendez quelques minutes à quelques heures : le cadenas HTTPS s’active tout seul.
5. Mettez à jour `SITE_URL` dans Vercel et les URL de l’étape 6, puis **Redeploy**.

## Étape 8 – Tester avant d’ouvrir au public

1. Ouvrez le site → **Essai gratuit** → créez un compte → confirmez l’e-mail.
2. Suivez l’assistant, créez une facture, ajoutez une photo dans un état des lieux, déposez un document.
3. Paramètres → **Choisir Propriétaire** → payez avec la carte de test **4242 4242 4242 4242**
   (date future quelconque, code 123). De retour dans l’application, la formule doit apparaître.
4. Paramètres → **Gérer mon abonnement** → résiliez pour vérifier que tout fonctionne.

Si quelque chose ne marche pas : Vercel → votre projet → **Logs** montre les erreurs des fonctions serveur.

## Étape 9 – Passer en vrai

1. Faites vérifier `cgv.html` et `confidentialite.html` par un juriste, complétez les passages entre crochets,
   puis retirez l’encadré jaune.
2. Dans Stripe, passez en **mode réel** : recréez les deux produits, le webhook et récupérez la clé `sk_live_…`.
3. Remplacez dans Vercel `STRIPE_SECRET_KEY`, `STRIPE_PRICE_PROPRIO`, `STRIPE_PRICE_GERANT`, `STRIPE_PRICE_REGIE` et `STRIPE_WEBHOOK_SECRET`, puis **Redeploy**.
4. Si votre entreprise est assujettie à la TVA, vérifiez avec votre fiduciaire comment l’afficher sur les abonnements
   (Stripe Tax peut s’en charger).

---

## Changer les prix

Les prix apparaissent à trois endroits : les produits Stripe, `index.html` (section Tarifs) et `app.html`
(chercher `const PLANS=`, qui contient aussi le nombre maximum de logements par formule).

## Fonctionnement en bref

- Chaque client a un compte privé. Ses données sont enregistrées dans la table `etats` et ses photos/documents
  dans un dossier privé du stockage `fichiers` : les règles de sécurité de `supabase.sql` empêchent tout accès
  aux données d’un autre compte.
- L’essai gratuit dure 30 jours à partir de la création du compte. Ensuite, l’application demande de choisir
  une formule (les données restent conservées).
- L’état de l’abonnement est mis à jour par Stripe via `api/stripe-webhook.js`, qui vérifie la signature de chaque
  notification.
- Si un client ouvre son compte sur deux appareils en même temps, la dernière modification enregistrée l’emporte.
