# AssisPerso — Connecteur Google Tasks pour Claude

Serveur **MCP distant** qui permet de créer et gérer tes tâches Google Tasks
directement depuis l'app Claude, **sur mobile et sur ordinateur**.

Il tourne sur **Cloudflare Workers** (gratuit) et gère l'authentification
Google (OAuth) pour toi.

## Outils exposés à Claude

| Outil | Description |
|---|---|
| `create_task` | Crée une tâche (titre, notes, échéance `YYYY-MM-DD`) |
| `list_tasks` | Liste les tâches d'une liste (non terminées par défaut) |
| `complete_task` | Marque une tâche comme terminée |
| `list_task_lists` | Liste les listes de tâches et leurs ID |

---

## Prérequis

- Un compte **Cloudflare** (gratuit).
- Le projet **Google Cloud** déjà configuré :
  - API **Google Tasks** activée ✅
  - Client OAuth de type **Application Web** ✅
  - Écran de consentement **En production** ✅
  - Sous la main : le **Client ID** et le **Client Secret** du client OAuth.
- Node.js 18+ installé localement.

---

## Déploiement (à faire une fois)

### 1. Installer les dépendances

```bash
npm install
```

### 2. Se connecter à Cloudflare

```bash
npx wrangler login
```

### 3. Créer le namespace KV (stockage des sessions OAuth)

```bash
npx wrangler kv namespace create OAUTH_KV
```

La commande affiche un `id`. Copie-le dans `wrangler.jsonc`, à la place de
`REMPLACER_PAR_ID_KV` :

```jsonc
"kv_namespaces": [
  { "binding": "OAUTH_KV", "id": "l-id-affiché-ici" }
]
```

### 4. Enregistrer les identifiants Google (secrets)

> Ces valeurs ne sont **jamais** stockées dans le code. Elles vivent comme
> secrets chiffrés chez Cloudflare.

```bash
npx wrangler secret put GOOGLE_CLIENT_ID
# colle ton Client ID quand c'est demandé

npx wrangler secret put GOOGLE_CLIENT_SECRET
# colle ton Client Secret quand c'est demandé
```

### 5. Déployer

```bash
npm run deploy
```

Wrangler affiche l'URL publique du Worker, par exemple :

```
https://assisperso-google-tasks-mcp.TON-SOUS-DOMAINE.workers.dev
```

Note bien cette URL.

### 6. Ajouter l'URI de redirection dans Google Cloud

Dans la console Google Cloud → **APIs et services → Identifiants** → ton client
OAuth « Claude MCP Tasks » → section **URI de redirection autorisés**, ajoute :

```
https://assisperso-google-tasks-mcp.TON-SOUS-DOMAINE.workers.dev/oauth2callback
```

(Garde aussi `http://localhost:8787/oauth2callback` si tu veux tester en local.)
Enregistre.

### 7. Ajouter le connecteur dans Claude

Dans l'app Claude (mobile **ou** ordi) → **Paramètres → Connecteurs →
Ajouter un connecteur personnalisé**, puis colle l'URL :

```
https://assisperso-google-tasks-mcp.TON-SOUS-DOMAINE.workers.dev/sse
```

Claude ouvrira une page Google pour autoriser l'accès à tes tâches. Une fois
autorisé, tu peux dire à Claude : *« crée une tâche : appeler le dentiste
demain »*.

Le même connecteur fonctionne sur tous tes appareils connectés au même compte
Claude.

---

## Développement local (optionnel)

```bash
cp .dev.vars.example .dev.vars   # puis remplis Client ID + Secret
npm run dev                      # démarre sur http://localhost:8787
```

Pour tester l'OAuth en local, l'URI de redirection est
`http://localhost:8787/oauth2callback` (à ajouter dans Google Cloud).

---

## Notes

- **Jetons** : le serveur stocke un `refresh_token` Google (chiffré, via le
  namespace KV) et rafraîchit automatiquement le jeton d'accès (~1 h de durée
  de vie). Comme l'écran de consentement est *En production*, pas de
  reconnexion hebdomadaire.
- **Sécurité** : ne committe jamais `.dev.vars` ni le Client Secret. Les
  secrets de production restent chez Cloudflare.
- **Révoquer l'accès** : https://myaccount.google.com/permissions

---

## Architecture

```
Claude (mobile/ordi)
   │  OAuth (le serveur agit comme serveur d'autorisation pour Claude)
   ▼
Cloudflare Worker  ──────────────►  Google OAuth + API Google Tasks
   • /authorize, /token, /register   (le serveur agit comme client OAuth Google)
   • /oauth2callback
   • /sse  (point d'accès MCP)
```

| Fichier | Rôle |
|---|---|
| `src/index.ts` | Serveur MCP (outils) + configuration OAuthProvider |
| `src/google-handler.ts` | Flux OAuth Google (authorize + callback) |
| `src/google-tasks.ts` | Client de l'API Google Tasks (+ refresh auto) |
| `src/utils.ts` | Helpers OAuth Google |
| `src/types.ts` | Types partagés (Env, Props) |
