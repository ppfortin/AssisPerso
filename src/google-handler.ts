import type { AuthRequest } from "@cloudflare/workers-oauth-provider";
import { Hono } from "hono";
import type { Env, Props } from "./types";
import {
  buildGoogleAuthUrl,
  exchangeCodeForTokens,
  fetchGoogleUser,
} from "./utils";

const CALLBACK_PATH = "/oauth2callback";

const app = new Hono<{ Bindings: Env }>();

app.get("/", (c) => {
  return c.text(
    "AssisPerso — serveur MCP Google Tasks.\n" +
      "Ajoute l'URL .../sse comme connecteur personnalisé dans l'app Claude.",
  );
});

// Étape 1 : Claude redirige l'utilisateur ici. On encode la requête OAuth de
// Claude dans le `state`, puis on envoie l'utilisateur se connecter chez Google.
app.get("/authorize", async (c) => {
  const oauthReqInfo = await c.env.OAUTH_PROVIDER.parseAuthRequest(c.req.raw);
  if (!oauthReqInfo.clientId) {
    return c.text("Requête OAuth invalide", 400);
  }
  const state = btoa(JSON.stringify(oauthReqInfo));
  const redirectUri = new URL(CALLBACK_PATH, c.req.url).href;
  const authUrl = buildGoogleAuthUrl({
    clientId: c.env.GOOGLE_CLIENT_ID,
    redirectUri,
    state,
  });
  return c.redirect(authUrl);
});

// Étape 2 : Google renvoie ici avec un code. On l'échange contre des jetons,
// on identifie l'utilisateur, puis on finalise l'autorisation côté Claude en
// attachant les jetons Google aux props de session.
app.get(CALLBACK_PATH, async (c) => {
  const code = c.req.query("code");
  const state = c.req.query("state");
  if (!code || !state) {
    return c.text("Paramètres OAuth manquants (code/state)", 400);
  }

  let oauthReqInfo: AuthRequest;
  try {
    oauthReqInfo = JSON.parse(atob(state)) as AuthRequest;
  } catch {
    return c.text("State OAuth invalide", 400);
  }

  const redirectUri = new URL(CALLBACK_PATH, c.req.url).href;
  const tokens = await exchangeCodeForTokens({
    code,
    clientId: c.env.GOOGLE_CLIENT_ID,
    clientSecret: c.env.GOOGLE_CLIENT_SECRET,
    redirectUri,
  });

  if (!tokens.refresh_token) {
    return c.text(
      "Google n'a pas renvoyé de refresh_token. Révoque l'accès de l'app " +
        "dans ton compte Google puis réessaie (prompt=consent est pourtant demandé).",
      400,
    );
  }

  const user = await fetchGoogleUser(tokens.access_token);

  const props: Props = {
    userEmail: user.email,
    googleAccessToken: tokens.access_token,
    googleRefreshToken: tokens.refresh_token,
    googleTokenExpiry: Date.now() + tokens.expires_in * 1000,
  };

  const { redirectTo } = await c.env.OAUTH_PROVIDER.completeAuthorization({
    request: oauthReqInfo,
    userId: user.email,
    metadata: { label: user.email },
    scope: oauthReqInfo.scope,
    props,
  });

  return c.redirect(redirectTo);
});

export const GoogleHandler = app;
