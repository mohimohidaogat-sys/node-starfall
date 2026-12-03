# Starfall

Starfall serves the full tabbed website with a Scramjet-powered browsing view
inside its Proxy tab. The app opens after a short loading screen. The public
proxy WebSocket uses a signed, HTTP-only session cookie and same-origin checks;
there is no access-code prompt.

## Run on Windows

1. Install Node.js 20 or newer.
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
Top-level YouTube navigations are redirected to the `eu.yt.chocolatemoo53.com`
Invidious frontend. The home page opens its search interface, while video and
other paths are preserved when possible. This third-party instance may be
unavailable or impose its own restrictions, including human-verification
challenges on some routes.

## Deploy to Render

1. Push this project to a GitHub, GitLab, or other Git provider account that
   Render can access. Do not commit credentials or secrets.
2. In Render, choose **New → Blueprint**, connect the repository, and deploy
   the `render.yaml` Blueprint. It configures a Node.js web service that runs
   `npm install` and `npm start` on port `10000`.
3. The Blueprint generates `PROXY_SESSION_SECRET` privately; keep it set so
   the server can sign browser sessions.
4. Render provides the service hostname in
   `RENDER_EXTERNAL_HOSTNAME`; Starfall allows that exact hostname automatically.
   If you add a custom domain, add its exact hostname to the comma-separated
   `STARFALL_ALLOWED_HOSTS` environment variable.
5. Open the `onrender.com` service URL and test the Proxy tab. Render web
   services support WebSocket upgrades; Starfall issues a signed session cookie
   on startup and still requires that cookie for `/wisp/`.
6. To enable the Star Shop, create a Firestore database for the same Firebase
   project in **locked mode**. In Firestore **Rules**, publish the deny-all
   rules from [firestore.rules](./firestore.rules). The shop accesses Firestore
   only from the Starfall server using Firebase Admin.
7. Generate a Firebase Admin service-account key for the `star-fall-311dc`
   project and add the complete JSON privately to the Render service as
   `FIREBASE_SERVICE_ACCOUNT_JSON`. Never commit the key or paste it into chat.
   The Render Blueprint leaves this variable unsynchronized so it remains a
   private service setting. After adding it, redeploy the service.
8. The Star Shop issues a separate signed, HTTP-only session after verifying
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
