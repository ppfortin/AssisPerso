import type { GoogleTokenResponse } from "./types";

const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_USERINFO_URL = "https://openidconnect.googleapis.com/v1/userinfo";

// Scopes : tasks pour Google Tasks, openid/email/profile pour identifier l'utilisateur.
export const GOOGLE_SCOPES = [
  "https://www.googleapis.com/auth/tasks",
  "openid",
  "email",
  "profile",
].join(" ");

// Construit l'URL d'autorisation Google. access_type=offline + prompt=consent
// garantissent qu'on récupère un refresh_token réutilisable.
export function buildGoogleAuthUrl(params: {
  clientId: string;
  redirectUri: string;
  state: string;
}): string {
  const url = new URL(GOOGLE_AUTH_URL);
  url.searchParams.set("client_id", params.clientId);
  url.searchParams.set("redirect_uri", params.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", GOOGLE_SCOPES);
  url.searchParams.set("access_type", "offline");
  url.searchParams.set("prompt", "consent");
  url.searchParams.set("state", params.state);
  return url.href;
}

export async function exchangeCodeForTokens(params: {
  code: string;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}): Promise<GoogleTokenResponse> {
  const resp = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code: params.code,
      client_id: params.clientId,
      client_secret: params.clientSecret,
      redirect_uri: params.redirectUri,
      grant_type: "authorization_code",
    }),
  });
  if (!resp.ok) {
    throw new Error(`Échange du code OAuth échoué (${resp.status}): ${await resp.text()}`);
  }
  return (await resp.json()) as GoogleTokenResponse;
}

export async function refreshAccessToken(params: {
  refreshToken: string;
  clientId: string;
  clientSecret: string;
}): Promise<GoogleTokenResponse> {
  const resp = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      refresh_token: params.refreshToken,
      client_id: params.clientId,
      client_secret: params.clientSecret,
      grant_type: "refresh_token",
    }),
  });
  if (!resp.ok) {
    throw new Error(`Rafraîchissement du jeton échoué (${resp.status}): ${await resp.text()}`);
  }
  return (await resp.json()) as GoogleTokenResponse;
}

export async function fetchGoogleUser(accessToken: string): Promise<{ email: string; name?: string; sub: string }> {
  const resp = await fetch(GOOGLE_USERINFO_URL, {
    headers: { authorization: `Bearer ${accessToken}` },
  });
  if (!resp.ok) {
    throw new Error(`Récupération du profil Google échouée (${resp.status}): ${await resp.text()}`);
  }
  return (await resp.json()) as { email: string; name?: string; sub: string };
}
