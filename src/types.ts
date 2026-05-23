import type { OAuthHelpers } from "@cloudflare/workers-oauth-provider";

// Bindings disponibles dans le Worker.
export interface Env {
  // Stockage des grants/tokens OAuth (géré par workers-oauth-provider).
  OAUTH_KV: KVNamespace;
  // Durable Object qui héberge l'instance du serveur MCP.
  MCP_OBJECT: DurableObjectNamespace;
  // Identifiants du client OAuth Google (à définir via `wrangler secret put`).
  GOOGLE_CLIENT_ID: string;
  GOOGLE_CLIENT_SECRET: string;
  // Helper injecté par OAuthProvider pour le handler par défaut.
  OAUTH_PROVIDER: OAuthHelpers;
}

// Données attachées à la session authentifiée, transmises au serveur MCP
// après l'autorisation OAuth Google. Accessibles via `this.props`.
export type Props = {
  userEmail: string;
  googleAccessToken: string;
  googleRefreshToken: string;
  googleTokenExpiry: number; // epoch ms
};

// Réponse d'un échange de jeton Google.
export interface GoogleTokenResponse {
  access_token: string;
  expires_in: number;
  refresh_token?: string;
  scope: string;
  token_type: string;
  id_token?: string;
}
