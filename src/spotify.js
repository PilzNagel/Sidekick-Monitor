const crypto = require("crypto");
const fs = require("fs");
const http = require("http");
const https = require("https");
const path = require("path");

const REDIRECT_REGISTERED_URI = "http://127.0.0.1:43821/callback";
const SPOTIFY_SCOPES = [
  "user-read-currently-playing",
  "user-read-private",
  "playlist-read-private",
  "playlist-read-collaborative",
  "playlist-modify-public",
  "playlist-modify-private",
];

function createSpotifyService({ app, safeStorage, shell }) {
  const storePath = () => path.join(app.getPath("userData"), "spotify-auth.enc");

  function readStore() {
    if (!safeStorage.isEncryptionAvailable()) throw new Error("Die Windows-Datenschutzverschlüsselung ist nicht verfügbar.");
    if (!fs.existsSync(storePath())) return {};
    try { return JSON.parse(safeStorage.decryptString(fs.readFileSync(storePath()))); }
    catch { throw new Error("Die lokal verschlüsselte Spotify-Verbindung konnte nicht gelesen werden."); }
  }

  function writeStore(store) {
    if (!safeStorage.isEncryptionAvailable()) throw new Error("Die Windows-Datenschutzverschlüsselung ist nicht verfügbar.");
    const file = storePath();
    const temporaryFile = `${file}.tmp`;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(temporaryFile, safeStorage.encryptString(JSON.stringify(store)), { mode: 0o600 });
    fs.renameSync(temporaryFile, file);
  }

  function requestText(url, { method = "GET", headers = {}, body = null, timeoutMs = 15000, maxBytes = 2 * 1024 * 1024 } = {}) {
    return new Promise((resolve, reject) => {
      let target;
      try { target = new URL(url); } catch { reject(new Error("Ungültige Spotify-Adresse.")); return; }
      if (target.protocol !== "https:") { reject(new Error("Spotify-Verbindungen müssen HTTPS verwenden.")); return; }
      const requestBody = body === null ? null : Buffer.from(String(body));
      const requestHeaders = { Accept: "application/json", ...headers };
      if (requestBody) requestHeaders["Content-Length"] = requestBody.length;
      const request = https.request(target, { method, headers: requestHeaders }, (response) => {
        const chunks = [];
        let size = 0;
        response.on("data", (chunk) => {
          size += chunk.length;
          if (size > maxBytes) request.destroy(new Error("Spotify-Antwort ist zu groß."));
          else chunks.push(chunk);
        });
        response.on("end", () => resolve({ status: response.statusCode || 0, text: Buffer.concat(chunks).toString("utf8") }));
      });
      request.setTimeout(timeoutMs, () => request.destroy(new Error("Zeitüberschreitung bei der Verbindung zu Spotify.")));
      request.on("error", (error) => reject(new Error(`Spotify-Verbindung fehlgeschlagen: ${error.message}`)));
      if (requestBody) request.write(requestBody);
      request.end();
    });
  }

  function parseJson(text) {
    try { return JSON.parse(text); } catch { return {}; }
  }

  async function exchangeToken(form) {
    const response = await requestText("https://accounts.spotify.com/api/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(form).toString(),
    });
    const data = parseJson(response.text);
    if (response.status < 200 || response.status >= 300 || !data.access_token) {
      throw new Error(String(data.error_description || data.error || "Spotify hat die Anmeldung abgelehnt.").slice(0, 300));
    }
    return data;
  }

  async function authorize(clientIdValue) {
    const clientId = String(clientIdValue || "").trim();
    if (!/^[A-Za-z0-9]{20,128}$/.test(clientId)) throw new Error("Bitte trage eine gültige Spotify Client-ID ein.");

    const verifier = crypto.randomBytes(64).toString("base64url");
    const challenge = crypto.createHash("sha256").update(verifier).digest("base64url");
    const state = crypto.randomBytes(32).toString("hex");
    const server = http.createServer();
    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", resolve);
    });
    const port = server.address().port;
    const redirectUri = `http://127.0.0.1:${port}/callback`;

    let callbackTimer;
    try {
      const callbackResult = new Promise((resolve, reject) => {
        callbackTimer = setTimeout(() => reject(new Error("Spotify-Anmeldung abgelaufen. Bitte erneut verbinden.")), 3 * 60 * 1000);
        server.on("request", (request, response) => {
          let callbackUrl;
          try { callbackUrl = new URL(request.url, redirectUri); } catch { response.writeHead(400).end("Ungültige Anfrage."); return; }
          if (callbackUrl.pathname !== "/callback") { response.writeHead(404).end("Nicht gefunden."); return; }
          if (callbackUrl.searchParams.get("state") !== state) {
            response.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" }).end("Anmeldung fehlgeschlagen. Du kannst dieses Fenster schließen.");
            reject(new Error("Spotify-Anmeldung konnte aus Sicherheitsgründen nicht bestätigt werden."));
            return;
          }
          const error = callbackUrl.searchParams.get("error");
          const code = callbackUrl.searchParams.get("code");
          const wasApproved = !error && Boolean(code);
          response.writeHead(wasApproved ? 200 : 400, { "Content-Type": "text/html; charset=utf-8" }).end(
            `<meta charset="utf-8"><title>Sidekick Monitor</title><body style="font:16px Segoe UI,sans-serif;background:#111;color:#eee;padding:40px"><h2>${wasApproved ? "Spotify ist mit Sidekick verbunden" : "Spotify-Verbindung nicht erteilt"}</h2><p>Du kannst dieses Browserfenster schließen und zu Sidekick zurückkehren.</p></body>`
          );
          if (error || !code) reject(new Error("Spotify-Zugriff wurde nicht freigegeben."));
          else resolve(code);
        });
      });

      const authorizationUrl = new URL("https://accounts.spotify.com/authorize");
      authorizationUrl.search = new URLSearchParams({
        client_id: clientId,
        response_type: "code",
        redirect_uri: redirectUri,
        state,
        show_dialog: "true",
        scope: SPOTIFY_SCOPES.join(" "),
        code_challenge_method: "S256",
        code_challenge: challenge,
      }).toString();
      await shell.openExternal(authorizationUrl.toString());
      const code = await callbackResult;
      const tokenData = await exchangeToken({
        client_id: clientId,
        grant_type: "authorization_code",
        code,
        redirect_uri: redirectUri,
        code_verifier: verifier,
      });
      writeStore({
        clientId,
        accessToken: tokenData.access_token,
        refreshToken: tokenData.refresh_token,
        expiresAt: Date.now() + Number(tokenData.expires_in || 3600) * 1000,
        // Existing connections may predate playlist editing. Persist the exact
        // grant so Sidekick can ask for fresh consent instead of silently
        // presenting an unusable "connected" state.
        scopes: String(tokenData.scope || SPOTIFY_SCOPES.join(" ")).split(/\s+/).filter(Boolean),
      });
      return { connected: true };
    } finally {
      clearTimeout(callbackTimer);
      server.close();
    }
  }

  async function accessToken() {
    const store = readStore();
    if (!store.clientId || !store.refreshToken) throw new Error("Verbinde zuerst dein Spotify-Konto in den Einstellungen.");
    if (store.accessToken && store.expiresAt > Date.now() + 60_000) return store.accessToken;
    try {
      const refreshed = await exchangeToken({ client_id: store.clientId, grant_type: "refresh_token", refresh_token: store.refreshToken });
      const next = {
        ...store,
        accessToken: refreshed.access_token,
        refreshToken: refreshed.refresh_token || store.refreshToken,
        expiresAt: Date.now() + Number(refreshed.expires_in || 3600) * 1000,
      };
      writeStore(next);
      return next.accessToken;
    } catch (error) {
      throw new Error(`Spotify-Anmeldung abgelaufen. Bitte erneut verbinden. (${error.message})`);
    }
  }

  async function apiRequest(url, options = {}) {
    const token = await accessToken();
    const response = await requestText(url, { ...options, headers: { Authorization: `Bearer ${token}`, ...(options.headers || {}) } });
    if (response.status < 200 || response.status >= 300) {
      const data = parseJson(response.text);
      const message = String(data.error?.message || data.error_description || `HTTP ${response.status}`).slice(0, 240);
      if (response.status === 403) {
        const pathName = new URL(url).pathname;
        if (pathName.includes("/playlists/") && pathName.endsWith("/items")) {
          throw new Error(`Spotify hat das Hinzufügen abgelehnt (403: ${message}). Prüfe, ob die Playlist dir gehört oder kollaborativ ist, die Spotify-App vom Entwicklerkonto mit Premium genutzt wird und dein Konto freigeschaltet ist. Bei einer alten Verbindung bitte „Spotify-Freigabe erneuern“ wählen.`);
        }
        if (pathName === "/v1/me" || pathName === "/v1/me/playlists") {
          throw new Error(`Spotify blockiert den Kontozugriff (403: ${message}). Das kann Sidekick nicht umgehen: Der Entwickler der Spotify-App muss die Voraussetzungen des Spotify-Personal-Tiers erfüllen und dein Konto als Testnutzer freischalten. Danach in Sidekick die Spotify-Verbindung trennen und erneut verbinden.`);
        }
        throw new Error(`Spotify hat den API-Zugriff verweigert (403: ${message}). Prüfe, ob der App-Entwickler Premium hat und dein Konto für die Spotify-App freigeschaltet ist.`);
      }
      if (response.status === 401) throw new Error("Spotify-Anmeldung ist ungültig. Trenne die Verbindung und verbinde dein Konto erneut.");
      throw new Error(`Spotify antwortet mit ${response.status}: ${message}`);
    }
    return { status: response.status, data: parseJson(response.text) };
  }

  async function getPlaylists() {
    const playlists = [];
    const profile = await apiRequest("https://api.spotify.com/v1/me");
    const currentUserId = profile.data?.id;
    if (!currentUserId) throw new Error("Spotify konnte dein Konto nicht zuordnen. Erneuere die Spotify-Freigabe in den Einstellungen.");
    let offset = 0;
    while (playlists.length < 500) {
      const result = await apiRequest(`https://api.spotify.com/v1/me/playlists?limit=50&offset=${offset}`);
      const items = result.data.items || [];
      for (const item of items) {
        if (typeof item.id !== "string" || typeof item.name !== "string") continue;
        const collaborative = item.collaborative === true;
        const canEdit = item.owner?.id === currentUserId || collaborative;
        if (!canEdit) continue;
        playlists.push({ id: item.id, name: item.name, owner: item.owner?.display_name || "Dein Konto", collaborative });
      }
      if (!result.data.next || items.length === 0) break;
      offset += items.length;
    }
    return playlists;
  }

  async function addCurrentTrack(playlistIdValue) {
    const playlistId = String(playlistIdValue || "");
    if (!/^[A-Za-z0-9]{22}$/.test(playlistId)) throw new Error("Wähle zuerst eine gültige Ziel-Playlist aus.");
    const current = await apiRequest("https://api.spotify.com/v1/me/player/currently-playing");
    const item = current.data?.item;
    if (!item) {
      throw new Error("Spotify meldet gerade keinen aktuellen Titel. Starte einen Song in Spotify und versuche es erneut.");
    }
    if (item.type !== "track") throw new Error("Der aktuelle Inhalt ist kein Musiktitel. Podcasts und Episoden können hier nicht gespeichert werden.");
    if (item.is_local || !/^spotify:track:[A-Za-z0-9]{22}$/.test(item.uri || "")) {
      throw new Error("Der aktuelle Titel ist eine lokale Datei und kann über Spotify nicht zu einer Playlist hinzugefügt werden.");
    }
    await apiRequest(`https://api.spotify.com/v1/playlists/${encodeURIComponent(playlistId)}/items`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ uris: [item.uri] }),
    });
    return { added: true, title: item.name || "Song" };
  }

  function status() {
    const store = readStore();
    const grantedScopes = Array.isArray(store.scopes) ? store.scopes : [];
    const missingScopes = SPOTIFY_SCOPES.filter((scope) => !grantedScopes.includes(scope));
    return {
      connected: Boolean(store.clientId && store.refreshToken),
      clientId: store.clientId || "",
      missingScopes,
      requiresReauthorization: Boolean(store.clientId && store.refreshToken && missingScopes.length),
    };
  }

  function disconnect() {
    const file = storePath();
    if (fs.existsSync(file)) fs.rmSync(file, { force: true });
    return { connected: false };
  }

  return { authorize, getPlaylists, addCurrentTrack, status, disconnect, redirectUri: REDIRECT_REGISTERED_URI };
}

module.exports = { createSpotifyService, SPOTIFY_REDIRECT_URI: REDIRECT_REGISTERED_URI };
