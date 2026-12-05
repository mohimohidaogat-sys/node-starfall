# Starfall

Starfall serves the full tabbed website with a Scramjet-powered browsing view
inside its Proxy tab. The app opens after a short loading screen. The public
proxy WebSocket uses a signed, HTTP-only session cookie and same-origin checks;
there is no access-code prompt.

## YouTube bot-check fix (Tor routing)

YouTube shows "Sign in to confirm you're not a bot" when a proxy's **shared
datacenter IP** is flagged by Google. Starfall fixes this the same way the
Tor-enabled proxies do: streams to YouTube hosts leave through a **local Tor
daemon** with a rotating, probed-clean exit IP instead of the server's own IP.

- Hosts routed through Tor: `youtube.com`, `youtu.be`, `ytimg.com`,
  `googlevideo.com`, `ggpht.com`, `gvt1.com`, `youtubei.googleapis.com`,
  `googleusercontent.com` (override with `TOR_ROUTE_SUFFIXES`, a
  comma-separated list). Everything else connects directly as before.
- Each "epoch" pins one Tor exit IP (per-username SOCKS isolation). Before an
  exit is trusted, the server fetches a YouTube watch page through that exact
  circuit; only an exit whose `playabilityStatus` is `OK` is pinned. A
  watchdog re-probes every 3 minutes and rotates automatically when the exit
  gets flagged.
- Status: `GET /api/proxy/tor-status` (same-origin) — Tor readiness and the
  pinned epoch. Manual rotation: `POST /api/proxy/tor-rotate` — hunts a fresh
  clean exit (~30–60 s; useful if the bot screen ever appears, then reload the
  video). From the browser console:
  `fetch('/api/proxy/tor-rotate', { method: 'POST' })`.
- Configuration (all optional): `TOR_BIN` (path to the tor binary, default
  `tor` from PATH), `TOR_SOCKS_PORT` (default 9050), `TOR_ROUTE_SUFFIXES`,
  `TOR_CONNECT_TIMEOUT_MS` (default 15000), `TOR_DATA_DIR` (default
  `var/tor/`), `WISP_LOG` (`0`–`3` wisp protocol log level for diagnostics).
- Tor data lives in `var/tor/` (gitignored). If a Tor daemon is already
  running on the SOCKS port, it is reused instead of spawning a new one.

Notes: right after the server starts, Tor needs ~20–60 s to bootstrap and the
first exit hunt takes ~1–2 minutes, so the very first YouTube visit may fail
once. Tor is TCP-only, which is fine because Starfall runs the proxy over the
libcurl transport. Adding more flagged sites is a matter of extending
`TOR_ROUTE_SUFFIXES`.

## Run on Windows

1. Install Node.js 20 or newer. To get the YouTube fix locally, also install
   Tor: the [Windows Expert Bundle](https://www.torproject.org/download/tor/)
   works — unzip it and either put `tor.exe` on your PATH or set `TOR_BIN` to
   its full path. (If Tor Browser is running, its SOCKS port on 9050 is also
   detected and reused.)
2. Open PowerShell in this project folder and run:

   ```powershell
   npm install
   npm start
   ```

3. Open `http://127.0.0.1:8082` in a browser that supports service workers.
4. Enter a web address or search terms in the home search or address bar. Use
   the back, forward, reload, and fullscreen controls to navigate.

The Proxy tab uses the Scramjet v2 bootstrap and Libcurl transport. On startup,
the bootstrap retrieves the current compatible v2 browser assets from npm and
caches them with the bootstrap package. Keep Starfall running at the same origin
while browsing; opening the HTML directly or serving it from a different port
will prevent its proxy modules from loading. Existing tabs may reload once after
the upgrade to replace the previous proxy service worker.
YouTube frames also use Scramjet's temporary workaround for Chromium's
`Document.startViewTransition()` bug.

## Deploy to Render

1. Push this project to a GitHub, GitLab, or other Git provider account that
   Render can access. Do not commit credentials or secrets.
2. In Render, choose **New → Blueprint**, connect the repository, and deploy
   the `render.yaml` Blueprint. It configures a Docker web service (the image
   is built from the included `Dockerfile`, which installs Tor) that listens
   on port `10000`.
3. The Blueprint generates `PROXY_SESSION_SECRET` privately; keep it set so
   the server can sign browser sessions.
4. Render provides the service hostname in
   `RENDER_EXTERNAL_HOSTNAME`; Starfall allows that exact hostname automatically.
   If you add a custom domain, add its exact hostname to the comma-separated
   `STARFALL_ALLOWED_HOSTS` environment variable.
5. Open the `onrender.com` service URL and test the Proxy tab. Render web
   services support WebSocket upgrades; Starfall issues a signed session cookie
   on startup and still requires that cookie for `/wisp/`.
6. The Tor daemon starts inside the same container and needs ~20–60 s to
   bootstrap after each cold start; the first exit hunt takes another ~1–2
   minutes. Render free services spin down when idle, so the first YouTube
   visit after an idle period may fail once — reload it. Check
   `/api/proxy/tor-status` (same-origin) to see when a clean exit is pinned.
7. To enable the Star Shop, create a Firestore database for the same Firebase
   project in **locked mode**. In Firestore **Rules**, publish the deny-all
   rules from [firestore.rules](./firestore.rules). The shop accesses Firestore
   only from the Starfall server using Firebase Admin.
8. Generate a Firebase Admin service-account key for the `star-fall-311dc`
   project and add the complete JSON privately to the Render service as
   `FIREBASE_SERVICE_ACCOUNT_JSON`. Never commit the key or paste it into chat.
   The Render Blueprint leaves this variable unsynchronized so it remains a
   private service setting. After adding it, redeploy the service.
9. The Star Shop issues a separate signed, HTTP-only session after verifying
   the existing Starfall username and password against Realtime Database.
   Daily login rewards are 10 Stars; eligible public messages earn 1 Star with
   a one-minute cooldown and a 20-Star daily cap. Only configured super admins
   can grant Stars, with a maximum of 150 per grant. Purchases, inventory,
   equipped cosmetics, reward claims, and grant audit records are stored in
   Firestore transactions. One cosmetic per category may be equipped at a time;
   equipping or buying an item replaces only the equipped item in that category.
   Existing owned items can be equipped or removed from the shop. The 42
   animated avatar decorations from the public
   [Starfall artwork repository](https://github.com/neineikjhj-wq/starfall-shop-stuff)
   appear in their own category and play directly from APNG assets. The
   repository's profile-effect artwork is static, so it is intentionally
   excluded until animated versions are available. Profile banners and
   frames appear on profiles, name tags and themes appear in chat, and
   nameplates style a member's row in the chat sidebar. Members can also
   upload a custom profile-card banner from Settings. Retired legacy
   decorations are removed from inventory and unequipped once on the next
   authenticated shop request.
   The signed
   shop session refreshes alongside a remembered chat session, and expired
   sessions offer a password recheck without signing the user out of chat.

Render's free web services can spin down when idle, so the first request after
idle may take longer while the service starts.

The proxy is public: anyone who can reach the site can use it. The signed
12-hour session and same-origin checks protect the WebSocket handshake from
cross-site use, but they do not restrict who can use the service or prevent
abuse. Monitor usage and hosting limits; do not treat the proxy as private.

Some sites may restrict embedded browsing or require features this proxy does
not support. The Scramjet and transport packages are third-party dependencies.
