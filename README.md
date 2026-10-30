# Starfall

Starfall serves the full tabbed website with a Scramjet-powered browsing view
inside its Proxy tab. The proxy WebSocket requires a server-verified access
code and a signed, HTTP-only session cookie.

## Run on Windows

1. Install Node.js 20 or newer.
2. Open PowerShell in this project folder and run:

   ```powershell
   npm install
   npm start
   ```

3. Open `http://127.0.0.1:8082` in a browser that supports service workers.
4. Open the Proxy tab and enter a web address or search terms. Use the
   address bar's back, forward, reload, and fullscreen controls to navigate.

The Proxy tab loads Scramjet and Epoxy from this server. Keep it running at the
same origin while browsing; opening the HTML directly or serving it from a
different port will prevent its local proxy modules from loading. Locally, the
access code defaults to `void`.

## Deploy to Render

1. Push this project to a GitHub, GitLab, or other Git provider account that
   Render can access. Do not commit credentials or secrets.
2. In Render, choose **New → Blueprint**, connect the repository, and deploy
   the `render.yaml` Blueprint. It configures a Node.js web service that runs
   `npm install` and `npm start` on port `10000`.
3. Before deploying, set `PROXY_ACCESS_CODE` in Render's environment settings
   to the shared code users will enter. Choose a strong value; `void` is easy
   to guess. The Blueprint generates `PROXY_SESSION_SECRET` privately.
4. Render provides the service hostname in
   `RENDER_EXTERNAL_HOSTNAME`; Starfall allows that exact hostname automatically.
   If you add a custom domain, add its exact hostname to the comma-separated
   `STARFALL_ALLOWED_HOSTS` environment variable.
5. Open the `onrender.com` service URL, enter the access code, and test the
   Proxy tab. Render web services support WebSocket upgrades; Starfall still
   requires the signed session cookie for `/wisp/`.

Render's free web services can spin down when idle, so the first request after
idle may take longer while the service starts.

The login is a shared access code rather than individual accounts. Anyone who
knows it can use the proxy until their session expires (12 hours); change the
code in the hosting dashboard if it is shared too widely. The server also
rate-limits failed code attempts. This reduces casual public abuse but is not
a substitute for per-user accounts or production-grade abuse monitoring.

Some sites may restrict embedded browsing or require features this proxy does
not support. The Scramjet and transport packages are third-party dependencies.
