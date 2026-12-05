import { createServer } from "node:http";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { fileURLToPath } from "node:url";
import Fastify from "fastify";
import fastifyStatic from "@fastify/static";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getDatabase } from "firebase-admin/database";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { bootstrap as bootstrapScramjet } from "@mercuryworkshop/proxy-bootstrap";
import { server as wisp, logging } from "@mercuryworkshop/wisp-js/server";
import {
  TorTCPSocket,
  startTorRouting,
  rotateTorExit,
  torStatus,
} from "./tor-router.js";

const publicPath = fileURLToPath(new URL("../public/", import.meta.url));
const isProduction = process.env.NODE_ENV === "production";
const isRender = Boolean(process.env.RENDER_EXTERNAL_HOSTNAME);
const port = Number(process.env.PORT ?? (isProduction ? (isRender ? 10000 : 3000) : 8082));
const proxySessionSecret =
  process.env.PROXY_SESSION_SECRET ??
  (isProduction ? "" : randomBytes(32).toString("hex"));
const sessionCookieName = "starfall_proxy_session";
const sessionDurationSeconds = 12 * 60 * 60;
const shopCookieName = "starfall_shop_session";
const shopSessionDurationSeconds = 7 * 24 * 60 * 60;
const firebaseDatabaseUrl =
  process.env.FIREBASE_DATABASE_URL ??
  "https://star-fall-311dc-default-rtdb.firebaseio.com";
const shopCatalog = [
  { id: "blood-web-nameplate", name: "Blood Web", category: "nameplate", price: 250, description: "Blood Web nameplate for your row in the member list.", color: "#b91c1c", style: "blood-web", asset: "https://cdn.discordapp.com/assets/collectibles/nameplates/bloodweb/1556803113887989800/static.png" },
  { id: "dark-moon-nameplate", name: "Dark Moon", category: "nameplate", price: 250, description: "Dark Moon nameplate for your row in the member list.", color: "#7c3aed", style: "dark-moon", asset: "https://cdn.discordapp.com/assets/collectibles/nameplates/dark_moon/1556808246776434708/static.png" },
  { id: "blood-moon-nameplate", name: "Blood Moon", category: "nameplate", price: 250, description: "Blood Moon nameplate for your row in the member list.", color: "#dc2626", style: "blood-moon", asset: "https://cdn.discordapp.com/assets/collectibles/nameplates/dark_moon/1556808521750945913/static.png" },
  { id: "red-scratches-nameplate", name: "Red Scratches", category: "nameplate", price: 250, description: "Red Scratches nameplate for your row in the member list.", color: "#ef4444", style: "red-scratches", asset: "https://cdn.discordapp.com/assets/collectibles/nameplates/scratch_marks/1556807670403702794/static.png" },
  { id: "violet-scratches-nameplate", name: "Violet Scratches", category: "nameplate", price: 250, description: "Violet Scratches nameplate for your row in the member list.", color: "#a78bfa", style: "violet-scratches", asset: "https://cdn.discordapp.com/assets/collectibles/nameplates/scratch_marks/1556808071609712640/static.png" },
  { id: "teal-scratches-nameplate", name: "Teal Scratches", category: "nameplate", price: 250, description: "Teal Scratches nameplate for your row in the member list.", color: "#2dd4bf", style: "teal-scratches", asset: "https://cdn.discordapp.com/assets/collectibles/nameplates/scratch_marks/1556807932140851240/static.png" },
];
// The repository's profile WebPs are static, so only animated avatar art is cataloged.
// Set SHOP_ASSET_BASE to host the same folders somewhere else, for example "" to serve them from this site's own public folder.
const shopAssetBase = (
  process.env.SHOP_ASSET_BASE ?? "https://raw.githubusercontent.com/neineikjhj-wq/starfall-shop-stuff/main"
).replace(/\/+$/, "");
const avatarDecorationArt = [
  ["airforce", "Air Force"],
  ["angelwings", "Angel Wings"],
  ["aurora", "Aurora"],
  ["borealis", "Borealis"],
  ["catearsblack", "Black Cat Ears"],
  ["chomp", "Chomp"],
  ["cloudnine", "Cloud Nine"],
  ["cometsdusk", "Comet's Dusk"],
  ["deepseadreams", "Deep Sea Dreams"],
  ["dragon", "Dragon"],
  ["fallfoliage", "Fall Foliage"],
  ["flames", "Flames"],
  ["foxtail", "Fox Tail"],
  ["freshpine", "Fresh Pine"],
  ["hallelujamountains", "Hallelujah Mountains"],
  ["japanesemaple", "Japanese Maple"],
  ["leafloaf", "Leaf Loaf"],
  ["loading", "Loading"],
  ["lonewolf", "Lone Wolf"],
  ["moon", "Moon"],
  ["orbital", "Orbital"],
  ["petals", "Petals"],
  ["purplering", "Purple Ring"],
  ["purplesparkles", "Purple Sparkles"],
  ["ritualcircle", "Ritual Circle"],
  ["sakuraink", "Sakura Ink"],
  ["skillissue", "Skill Issue"],
  ["snowglobe", "Snow Globe"],
  ["spacetravel", "Space Travel"],
  ["spirits", "Spirits"],
  ["starry", "Starry"],
  ["starwaves", "Starwaves"],
  ["stringlights", "String Lights"],
  ["surprised", "Surprised"],
  ["sweatdrops", "Sweat Drops"],
  ["sweetdreams", "Sweet Dreams"],
  ["swirl", "Swirl"],
  ["whiteroses", "White Roses"],
  ["winterbuddy", "Winter Buddy"],
  ["winterfox", "Winter Fox"],
  ["witchinghour", "Witching Hour"],
  ["witchinghour2", "Witching Hour II"],
];
shopCatalog.push(
  ...avatarDecorationArt.map(([file, name]) => ({
    id: `avatar-${file}-decoration`,
    name,
    category: "avatar_decoration",
    price: 160,
    description: `Animated avatar decoration: ${name}.`,
    color: "#a78bfa",
    style: file,
    asset: `${shopAssetBase}/avatar-decorations/${file}.png`,
  })),
);
shopCatalog.push(
  {
    id: "avatar-dark-moon-decoration",
    name: "Dark Moon",
    category: "avatar_decoration",
    price: 160,
    description: "Animated avatar decoration: Dark Moon.",
    color: "#a78bfa",
    style: "dark-moon",
    asset: "https://cdn.discordapp.com/avatar-decoration-presets/a_ad38a7dd006e5700ba9595e5e463a2a9.png",
  },
  {
    id: "avatar-red-moon-decoration",
    name: "Red Moon",
    category: "avatar_decoration",
    price: 160,
    description: "Animated avatar decoration: Red Moon.",
    color: "#ef4444",
    style: "red-moon",
    asset: "https://cdn.discordapp.com/avatar-decoration-presets/a_6cc06011b9ef1ffe3b39517ae00a0100.png",
  },
);
const shopAdmins = new Set(["mohi", "abner124", "kingslay"]);
const dailyLoginReward = 10;
const chatMessageReward = 1;
const chatDailyRewardCap = 20;
const chatRewardCooldownMs = 60 * 1000;
const loginAttempts = new Map();

let firebaseDatabase = null;
let shopFirestore = null;
let shopInitializationError = null;
try {
  const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (serviceAccountJson) {
    const serviceAccount = JSON.parse(serviceAccountJson);
    if (serviceAccount.project_id !== "star-fall-311dc") {
      throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON is for the wrong Firebase project.");
    }
    const adminApp =
      getApps()[0] ??
      initializeApp({
        credential: cert(serviceAccount),
        databaseURL: firebaseDatabaseUrl,
      });
    firebaseDatabase = getDatabase(adminApp);
    shopFirestore = getFirestore(adminApp);
  }
} catch (error) {
  shopInitializationError = error;
}

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT must be an integer between 1 and 65535.");
}
if (proxySessionSecret.length < 32) {
  throw new Error("PROXY_SESSION_SECRET must be at least 32 characters.");
}

function isLocalAuthority(value) {
  if (typeof value !== "string") return false;

  try {
    const url = new URL(`http://${value}`);
    const actualPort = Number(url.port || 80);
    return (
      ["127.0.0.1", "localhost"].includes(url.hostname) &&
      actualPort === port
    );
  } catch {
    return false;
  }
}

const allowedProductionHosts = new Set(
  [
    ...(process.env.STARFALL_ALLOWED_HOSTS ?? "").split(","),
    process.env.RENDER_EXTERNAL_HOSTNAME ?? "",
  ]
    .map((host) => host.trim().toLowerCase())
    .filter(Boolean),
);

function isAllowedAuthority(value) {
  if (!isProduction) return isLocalAuthority(value);
  if (typeof value !== "string") return false;

  try {
    const url = new URL(`http://${value}`);
    return (
      url.port === "" &&
      url.hostname === url.hostname.toLowerCase() &&
      allowedProductionHosts.has(url.hostname)
    );
  } catch {
    return false;
  }
}

function createSessionSignature(expiresAt) {
  return createHmac("sha256", proxySessionSecret)
    .update(`starfall-proxy:${expiresAt}`)
    .digest("hex");
}

function getCookieValue(header, name) {
  if (typeof header !== "string") return "";
  const prefix = `${name}=`;
  const cookie = header.split(";").map((part) => part.trim()).find((part) =>
    part.startsWith(prefix),
  );
  return cookie ? cookie.slice(prefix.length) : "";
}

function hasValidProxySession(cookieHeader) {
  const token = getCookieValue(cookieHeader, sessionCookieName);
  const [expiresAtText, signature] = token.split(".");
  if (!/^\d+$/.test(expiresAtText ?? "") || !/^[a-f0-9]{64}$/.test(signature ?? "")) {
    return false;
  }

  const expiresAt = Number(expiresAtText);
  if (!Number.isSafeInteger(expiresAt) || expiresAt <= Math.floor(Date.now() / 1000)) {
    return false;
  }

  const expected = Buffer.from(createSessionSignature(expiresAt), "hex");
  const received = Buffer.from(signature, "hex");
  return timingSafeEqual(expected, received);
}

function signShopSession(usernameKey, expiresAt) {
  return createHmac("sha256", proxySessionSecret)
    .update(`starfall-shop:${usernameKey}:${expiresAt}`)
    .digest("hex");
}

function getShopSessionUsername(cookieHeader) {
  const token = getCookieValue(cookieHeader, shopCookieName);
  const [usernameKey, expiresAtText, signature] = token.split(".");
  if (
    !/^[a-z0-9_]{2,20}$/.test(usernameKey ?? "") ||
    !/^\d+$/.test(expiresAtText ?? "") ||
    !/^[a-f0-9]{64}$/.test(signature ?? "")
  ) {
    return null;
  }
  const expiresAt = Number(expiresAtText);
  if (!Number.isSafeInteger(expiresAt) || expiresAt <= Math.floor(Date.now() / 1000)) {
    return null;
  }
  const expected = Buffer.from(signShopSession(usernameKey, expiresAt), "hex");
  const received = Buffer.from(signature, "hex");
  return timingSafeEqual(expected, received) ? usernameKey : null;
}

function getShopAccountRef(usernameKey) {
  return shopFirestore.collection("starEconomy").doc(usernameKey);
}

const retiredShopDecorationIds = new Set([
  "foliage-decoration",
  "maple-decoration",
  "leaf-loaf-decoration",
  "borealis-decoration",
  "starwaves-decoration",
]);
let shopDecorationMigration;

async function removeRetiredShopDecorations() {
  if (!shopDecorationMigration) {
    shopDecorationMigration = (async () => {
      const migrationRef = shopFirestore.collection("starShopMigrations").doc("remove-retired-decorations-v1");
      if ((await migrationRef.get()).exists) return;

      const snapshots = await shopFirestore.collection("starEconomy").get();
      let batch = shopFirestore.batch();
      let pendingWrites = 0;
      for (const snapshot of snapshots.docs) {
        const account = snapshot.data() ?? {};
        const owned = Array.isArray(account.owned) ? account.owned : [];
        const nextOwned = owned.filter((itemId) => !retiredShopDecorationIds.has(itemId));
        const equipped = account.equipped && typeof account.equipped === "object" && !Array.isArray(account.equipped)
          ? { ...account.equipped }
          : {};
        const hadOldEquippedDecorations = Object.hasOwn(equipped, "decoration") || Object.hasOwn(equipped, "effect");
        delete equipped.decoration;
        delete equipped.effect;
        if (nextOwned.length === owned.length && !hadOldEquippedDecorations) continue;

        batch.update(snapshot.ref, {
          owned: nextOwned,
          equipped,
          updatedAt: FieldValue.serverTimestamp(),
        });
        pendingWrites += 1;
        if (pendingWrites === 450) {
          await batch.commit();
          batch = shopFirestore.batch();
          pendingWrites = 0;
        }
      }
      if (pendingWrites) await batch.commit();
      await migrationRef.set({
        completedAt: FieldValue.serverTimestamp(),
        accountsScanned: snapshots.size,
      });
    })().catch((error) => {
      shopDecorationMigration = null;
      throw error;
    });
  }
  await shopDecorationMigration;
}

function getValidEquipped(equipped, owned) {
  if (!equipped || typeof equipped !== "object" || Array.isArray(equipped)) return {};
  const ownedItems = Array.isArray(owned) ? owned : [];
  const validEquipped = {};
  for (const item of shopCatalog) {
    if (equipped[item.category] === item.id && ownedItems.includes(item.id)) {
      validEquipped[item.category] = item.id;
    }
  }
  return validEquipped;
}

// Firestore's set(..., { merge: true }) deep-merges nested maps, so writing the
// whole `equipped` object never removes a category that was dropped -- that is why
// unequipping silently failed. update() replaces a map field wholesale, so use it
// to write the full next equipped state, and fall back to set() only when the
// account document does not exist yet.
function writeEquipped(transaction, accountRef, snapshotExists, equipped, extra) {
  const data = { ...extra, equipped, updatedAt: FieldValue.serverTimestamp() };
  if (snapshotExists) transaction.update(accountRef, data);
  else transaction.set(accountRef, data, { merge: true });
}

function getShopAccount(data, username) {
  const owned = Array.isArray(data?.owned) ? data.owned : [];
  return {
    username,
    stars: Number.isSafeInteger(data?.stars) && data.stars >= 0 ? data.stars : 0,
    owned,
    equipped: getValidEquipped(data?.equipped, owned),
  };
}

function getShopItem(itemId) {
  return shopCatalog.find((item) => item.id === itemId) ?? null;
}

async function requireShopStorage(reply) {
  if (shopInitializationError) {
    console.error("[Starfall] Firebase Admin initialization failed:", shopInitializationError.message);
    await reply.code(503).send({ error: "The Starfall shop service is not configured correctly." });
    return false;
  }
  if (!firebaseDatabase || !shopFirestore) {
    await reply.code(503).send({ error: "The Starfall shop is offline until Firebase Admin and Firestore are configured." });
    return false;
  }
  return true;
}

async function requireShopUser(request, reply) {
  if (!(await requireShopStorage(reply))) return null;
  const usernameKey = getShopSessionUsername(request.headers.cookie);
  if (!usernameKey) {
    await reply.code(401).send({ error: "Sign in to Starfall Chat to use the shop." });
    return null;
  }
  return usernameKey;
}

function sha256(value) {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

function passwordMatches(password, storedHash) {
  let expectedHash = "";
  if (storedHash.startsWith("v2$")) {
    const parts = storedHash.split("$");
    if (parts.length !== 3 || !/^[a-f0-9]{32}$/i.test(parts[1]) || !/^[a-f0-9]{64}$/i.test(parts[2])) {
      return false;
    }
    expectedHash = parts[2].toLowerCase();
    const actualHash = sha256(`${parts[1]}:${password}`);
    return timingSafeEqual(Buffer.from(actualHash, "hex"), Buffer.from(expectedHash, "hex"));
  }
  if (!/^[a-f0-9]{64}$/i.test(storedHash)) return false;
  expectedHash = storedHash.toLowerCase();
  const actualHash = sha256(`starfall_${password}`);
  return timingSafeEqual(Buffer.from(actualHash, "hex"), Buffer.from(expectedHash, "hex"));
}

async function getAccountSnapshot(usernameKey) {
  const accountRef = getShopAccountRef(usernameKey);
  return shopFirestore.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(accountRef);
    const account = snapshot.data() ?? {};
    const owned = Array.isArray(account.owned) ? account.owned : [];
    const equipped = getValidEquipped(account.equipped, owned);
    if (JSON.stringify(equipped) !== JSON.stringify(account.equipped ?? {})) {
      writeEquipped(transaction, accountRef, snapshot.exists, equipped, {});
    }
    return { ...account, owned, equipped };
  });
}

async function applyDailyReward(usernameKey) {
  const day = new Date().toISOString().slice(0, 10);
  const accountRef = getShopAccountRef(usernameKey);
  return shopFirestore.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(accountRef);
    const account = snapshot.data() ?? {};
    if (account.dailyClaimed === day) {
      return { awarded: 0, stars: Number(account.stars) || 0 };
    }
    const stars = (Number(account.stars) || 0) + dailyLoginReward;
    transaction.set(
      accountRef,
      {
        stars,
        dailyClaimed: day,
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
    return { awarded: dailyLoginReward, stars };
  });
}

function sendShopApiError(reply, error, message) {
  console.error("[Starfall] Shop request failed:", error?.message ?? error);
  return reply.code(503).send({ error: message });
}

function isSameOriginRequest(request) {
  if (!isAllowedAuthority(request.headers.host)) return false;

  // Browsers omit the Origin header on plain same-origin GET/HEAD fetches
  // (e.g. the /api/proxy/tor-status check), but modern browsers always send
  // Fetch Metadata's Sec-Fetch-Site header, which the page's own script
  // cannot forge. Trust it when present instead of requiring Origin.
  const secFetchSite = request.headers["sec-fetch-site"];
  if (secFetchSite === "same-origin" || secFetchSite === "none") return true;

  const origin = request.headers.origin;
  if (typeof origin !== "string") {
    return false;
  }

  try {
    const parsedOrigin = new URL(origin);
    const expectedProtocol = isProduction ? "https:" : "http:";
    return (
      parsedOrigin.protocol === expectedProtocol &&
      parsedOrigin.host === request.headers.host &&
      isAllowedAuthority(parsedOrigin.host)
    );
  } catch {
    return false;
  }
}

// Wisp protocol logging: silenced by default, set WISP_LOG=0..3 for
// diagnostics (0=debug, 1=info, 2=warn, 3=error).
logging.set_level(Number(process.env.WISP_LOG ?? logging.NONE));
Object.assign(wisp.options, {
  wisp_version: 2,
  allow_udp_streams: false,
  hostname_blacklist: [
    /^localhost$/i,
    /\.localhost$/i,
    /\.local$/i,
    /^127(?:\.\d{1,3}){3}$/,
    /^10(?:\.\d{1,3}){3}$/,
    /^192\.168(?:\.\d{1,3}){2}$/,
    /^172\.(?:1[6-9]|2\d|3[01])(?:\.\d{1,3}){2}$/,
    /^169\.254(?:\.\d{1,3}){2}$/,
    /^\[?::1\]?$/i,
  ],
});

let routeScramjetRequest;
try {
  ({ routeRequest: routeScramjetRequest } = await bootstrapScramjet({
    transport: "libcurl",
    swPath: "/sw.js?v=2",
    wispPath: "/wisp/",
  }));
} catch (error) {
  console.error("[Starfall] Scramjet v2 bootstrap failed:", error);
  throw error;
}

const fastify = Fastify({
  trustProxy: isProduction,
  serverFactory: (handler) =>
    createServer()
      .on("request", (request, response) => {
        if (!isAllowedAuthority(request.headers.host)) {
          response.writeHead(403);
          response.end("Forbidden");
          return;
        }
        response.setHeader("Cross-Origin-Opener-Policy", "same-origin");
        if (routeScramjetRequest(request, response)) return;
        handler(request, response);
      })
      .on("upgrade", (request, socket, head) => {
        if (
          request.url === "/wisp/" &&
          isSameOriginRequest(request) &&
          hasValidProxySession(request.headers.cookie)
        ) {
          // Bot-challenge routing: streams to YouTube hosts (and anything in
          // TOR_ROUTE_SUFFIXES) leave through the local Tor daemon with a
          // probed-clean exit instead of this server's shared IP.
          wisp.routeRequest(request, socket, head, { TCPSocket: TorTCPSocket });
          return;
        }
        socket.end();
      }),
});

const issueProxySession = async (request, reply) => {
  if (!isSameOriginRequest(request)) {
    return reply.code(403).send({ error: "Forbidden" });
  }

  const expiresAt = Math.floor(Date.now() / 1000) + sessionDurationSeconds;
  const secure = isProduction ? "; Secure" : "";
  reply.header(
    "Set-Cookie",
    `${sessionCookieName}=${expiresAt}.${createSessionSignature(expiresAt)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${sessionDurationSeconds}${secure}`,
  );
  return reply.code(204).send();
};

fastify.post("/api/proxy-session", issueProxySession);
// Keep the old URL working for already-open pages while they refresh.
fastify.post("/api/proxy-access", issueProxySession);

// Tor routing status (used to verify the YouTube bot-check fix is healthy).
fastify.get("/api/proxy/tor-status", async (request, reply) => {
  if (!isSameOriginRequest(request)) {
    return reply.code(403).send({ error: "Forbidden" });
  }
  return { ok: true, ...torStatus() };
});

// Manual exit rotation: hunts a fresh clean Tor exit when YouTube shows the
// bot screen despite the watchdog (takes ~30-60s, then reload the video).
fastify.post("/api/proxy/tor-rotate", async (request, reply) => {
  if (!isSameOriginRequest(request)) {
    return reply.code(403).send({ error: "Forbidden" });
  }
  const note = rotateTorExit();
  return { ok: true, note, ...torStatus() };
});

fastify.post("/api/shop/session", async (request, reply) => {
  if (!isSameOriginRequest(request)) {
    return reply.code(403).send({ error: "Forbidden" });
  }
  if (!(await requireShopStorage(reply))) return;
  const username = typeof request.body?.username === "string" ? request.body.username.trim() : "";
  const password = typeof request.body?.password === "string" ? request.body.password : "";
  const usernameKey = username.toLowerCase().replace(/[^a-z0-9_]/g, "");
  if (!/^[a-z0-9_]{2,20}$/.test(usernameKey) || password.length < 1 || password.length > 256) {
    return reply.code(400).send({ error: "Enter a valid Starfall username and password." });
  }

  const rateKey = `${request.ip}:${usernameKey}`;
  const now = Date.now();
  const attempts = loginAttempts.get(rateKey) ?? [];
  const recentAttempts = attempts.filter((timestamp) => now - timestamp < 15 * 60 * 1000);
  if (recentAttempts.length >= 8) {
    loginAttempts.set(rateKey, recentAttempts);
    return reply.code(429).send({ error: "Too many sign-in attempts. Try again in 15 minutes." });
  }
  recentAttempts.push(now);
  loginAttempts.set(rateKey, recentAttempts);

  try {
    const userSnapshot = await firebaseDatabase.ref(`users/${usernameKey}`).get();
    const user = userSnapshot.val();
    if (!user || typeof user.passwordHash !== "string" || !passwordMatches(password, user.passwordHash)) {
      return reply.code(401).send({ error: "Username or password is incorrect." });
    }
    const banSnapshot = await firebaseDatabase.ref(`bans/${usernameKey}`).get();
    const ban = banSnapshot.val();
    if (
      ban &&
      (!ban.bannedTarget ||
        (typeof ban.bannedTarget === "string" &&
          ban.bannedTarget.toLowerCase() === username.toLowerCase())) &&
      (ban.permanent || Date.now() < Number(ban.expiresAt))
    ) {
      return reply.code(403).send({ error: "This account is currently banned from Starfall." });
    }

    loginAttempts.delete(rateKey);
    const expiresAt = Math.floor(now / 1000) + shopSessionDurationSeconds;
    const secure = isProduction ? "; Secure" : "";
    reply.header(
      "Set-Cookie",
      `${shopCookieName}=${usernameKey}.${expiresAt}.${signShopSession(usernameKey, expiresAt)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${shopSessionDurationSeconds}${secure}`,
    );
    return reply.code(204).send();
  } catch (error) {
    return sendShopApiError(reply, error, "Could not verify your Starfall account right now.");
  }
});

fastify.post("/api/shop/session/refresh", async (request, reply) => {
  if (!isSameOriginRequest(request)) {
    return reply.code(403).send({ error: "Forbidden" });
  }
  if (!(await requireShopStorage(reply))) return;
  const usernameKey = getShopSessionUsername(request.headers.cookie);
  if (!usernameKey) {
    return reply.code(401).send({ error: "Verify your password to reconnect to the Star Shop." });
  }
  try {
    const userSnapshot = await firebaseDatabase.ref(`users/${usernameKey}`).get();
    const user = userSnapshot.val();
    if (!user?.username || typeof user.passwordHash !== "string") {
      return reply.code(401).send({ error: "Your Starfall account could not be verified." });
    }
    const banSnapshot = await firebaseDatabase.ref(`bans/${usernameKey}`).get();
    const ban = banSnapshot.val();
    if (
      ban &&
      (!ban.bannedTarget ||
        (typeof ban.bannedTarget === "string" &&
          ban.bannedTarget.toLowerCase() === user.username.toLowerCase())) &&
      (ban.permanent || Date.now() < Number(ban.expiresAt))
    ) {
      return reply.code(403).send({ error: "This account is currently banned from Starfall." });
    }
    const expiresAt = Math.floor(Date.now() / 1000) + shopSessionDurationSeconds;
    const secure = isProduction ? "; Secure" : "";
    reply.header(
      "Set-Cookie",
      `${shopCookieName}=${usernameKey}.${expiresAt}.${signShopSession(usernameKey, expiresAt)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${shopSessionDurationSeconds}${secure}`,
    );
    return reply.code(204).send();
  } catch (error) {
    return sendShopApiError(reply, error, "Could not reconnect your Star Shop session right now.");
  }
});

fastify.post("/api/shop/logout", async (request, reply) => {
  if (!isSameOriginRequest(request)) {
    return reply.code(403).send({ error: "Forbidden" });
  }
  const secure = isProduction ? "; Secure" : "";
  reply.header("Set-Cookie", `${shopCookieName}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secure}`);
  return reply.code(204).send();
});

fastify.get("/api/shop/state", async (request, reply) => {
  const usernameKey = await requireShopUser(request, reply);
  if (!usernameKey) return;
  try {
    await removeRetiredShopDecorations();
    const snapshot = await firebaseDatabase.ref(`users/${usernameKey}/username`).get();
    const username = snapshot.val();
    if (!username) return reply.code(401).send({ error: "Your Starfall account could not be found." });
    const account = getShopAccount(await getAccountSnapshot(usernameKey), username);
    return {
      ...account,
      catalog: shopCatalog,
      canGrant: shopAdmins.has(usernameKey),
      dailyLoginReward,
      chatMessageReward,
      chatDailyRewardCap,
    };
  } catch (error) {
    return sendShopApiError(reply, error, "Could not load the shop. Check that Firestore is enabled.");
  }
});

fastify.post("/api/shop/daily", async (request, reply) => {
  if (!isSameOriginRequest(request)) return reply.code(403).send({ error: "Forbidden" });
  const usernameKey = await requireShopUser(request, reply);
  if (!usernameKey) return;
  try {
    return await applyDailyReward(usernameKey);
  } catch (error) {
    return sendShopApiError(reply, error, "Daily Stars are unavailable. Check that Firestore is enabled.");
  }
});

fastify.post("/api/shop/chat-reward", async (request, reply) => {
  if (!isSameOriginRequest(request)) return reply.code(403).send({ error: "Forbidden" });
  const usernameKey = await requireShopUser(request, reply);
  if (!usernameKey) return;
  const messageId = typeof request.body?.messageId === "string" ? request.body.messageId : "";
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(messageId)) {
    return reply.code(400).send({ error: "A valid public chat message is required." });
  }

  try {
    const messageSnapshot = await firebaseDatabase.ref(`globalChat/${messageId}`).get();
    const message = messageSnapshot.val();
    const timestamp = Number(message?.timestamp);
    const age = Date.now() - timestamp;
    if (
      !message ||
      message.system ||
      typeof message.username !== "string" ||
      message.username.toLowerCase().replace(/[^a-z0-9_]/g, "") !== usernameKey ||
      typeof message.text !== "string" ||
      !message.text.trim() ||
      !["general", "memes", "hall-of-shame", "hall-of-fame", "links"].includes(message.channel || "general") ||
      !Number.isFinite(age) ||
      age < -20_000 ||
      age > 2 * 60_000
    ) {
      return reply.code(400).send({ error: "That message is not eligible for Stars." });
    }

    const day = new Date().toISOString().slice(0, 10);
    const accountRef = getShopAccountRef(usernameKey);
    const rewardRef = shopFirestore.collection("starChatRewards").doc(messageId);
    const result = await shopFirestore.runTransaction(async (transaction) => {
      const [rewardSnapshot, accountSnapshot] = await Promise.all([
        transaction.get(rewardRef),
        transaction.get(accountRef),
      ]);
      const account = accountSnapshot.data() ?? {};
      if (rewardSnapshot.exists) return { awarded: 0, stars: Number(account.stars) || 0, reason: "duplicate" };
      const chatEarned = account.chatEarnedOn === day ? Number(account.chatEarned) || 0 : 0;
      if (chatEarned >= chatDailyRewardCap) {
        return { awarded: 0, stars: Number(account.stars) || 0, reason: "daily-cap" };
      }
      if (Date.now() - (Number(account.lastChatRewardAt) || 0) < chatRewardCooldownMs) {
        return { awarded: 0, stars: Number(account.stars) || 0, reason: "cooldown" };
      }
      const stars = (Number(account.stars) || 0) + chatMessageReward;
      transaction.set(
        accountRef,
        {
          stars,
          chatEarnedOn: day,
          chatEarned: chatEarned + chatMessageReward,
          lastChatRewardAt: Date.now(),
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
      transaction.create(rewardRef, {
        usernameKey,
        messageId,
        amount: chatMessageReward,
        createdAt: FieldValue.serverTimestamp(),
      });
      return { awarded: chatMessageReward, stars };
    });
    return result;
  } catch (error) {
    return sendShopApiError(reply, error, "Chat Stars are unavailable. Check that Firestore is enabled.");
  }
});

fastify.post("/api/shop/purchase", async (request, reply) => {
  if (!isSameOriginRequest(request)) return reply.code(403).send({ error: "Forbidden" });
  const usernameKey = await requireShopUser(request, reply);
  if (!usernameKey) return;
  const item = getShopItem(request.body?.itemId);
  if (!item) return reply.code(400).send({ error: "That shop item does not exist." });
  try {
    const accountRef = getShopAccountRef(usernameKey);
    const result = await shopFirestore.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(accountRef);
      const account = snapshot.data() ?? {};
      const owned = Array.isArray(account.owned) ? account.owned : [];
      const stars = Number(account.stars) || 0;
      if (owned.includes(item.id)) return { error: "You already own this item." };
      if (stars < item.price) return { error: "You need more Stars to buy this item." };
      const equipped = getValidEquipped(account.equipped, owned);
      equipped[item.category] = item.id;
      writeEquipped(transaction, accountRef, snapshot.exists, equipped, {
        stars: stars - item.price,
        owned: [...owned, item.id],
      });
      return { stars: stars - item.price, owned: [...owned, item.id], equipped };
    });
    if (result.error) return reply.code(409).send({ error: result.error });
    return result;
  } catch (error) {
    return sendShopApiError(reply, error, "The purchase could not be completed. Check that Firestore is enabled.");
  }
});

fastify.post("/api/shop/equip", async (request, reply) => {
  if (!isSameOriginRequest(request)) return reply.code(403).send({ error: "Forbidden" });
  const usernameKey = await requireShopUser(request, reply);
  if (!usernameKey) return;
  const itemId = typeof request.body?.itemId === "string" ? request.body.itemId : "";
  const item = itemId ? getShopItem(itemId) : null;
  const category = typeof request.body?.category === "string" ? request.body.category : "";
  const unequip = request.body?.unequip === true;
  if ((!item && !unequip) || (item && item.category !== category) || !["avatar_decoration", "profile_effect", "nameplate"].includes(category)) {
    return reply.code(400).send({ error: "Choose a valid cosmetic to equip." });
  }
  try {
    const accountRef = getShopAccountRef(usernameKey);
    const result = await shopFirestore.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(accountRef);
      const account = snapshot.data() ?? {};
      const owned = Array.isArray(account.owned) ? account.owned : [];
      if (item && !owned.includes(item.id)) return { error: "You need to own this item before equipping it." };
      const equipped = getValidEquipped(account.equipped, owned);
      if (unequip) delete equipped[category];
      else equipped[item.category] = item.id;
      writeEquipped(transaction, accountRef, snapshot.exists, equipped, {});
      return { equipped };
    });
    if (result.error) return reply.code(403).send({ error: result.error });
    return result;
  } catch (error) {
    return sendShopApiError(reply, error, "Your cosmetic could not be equipped. Check that Firestore is enabled.");
  }
});

fastify.post("/api/shop/grant", async (request, reply) => {
  if (!isSameOriginRequest(request)) return reply.code(403).send({ error: "Forbidden" });
  const usernameKey = await requireShopUser(request, reply);
  if (!usernameKey) return;
  if (!shopAdmins.has(usernameKey)) return reply.code(403).send({ error: "Only Starfall super admins can grant Stars." });
  const targetUsername = typeof request.body?.username === "string" ? request.body.username.trim() : "";
  const targetKey = targetUsername.toLowerCase().replace(/[^a-z0-9_]/g, "");
  const amount = request.body?.amount;
  if (!/^[a-z0-9_]{2,20}$/.test(targetKey) || !Number.isInteger(amount) || amount < 1 || amount > 150) {
    return reply.code(400).send({ error: "Enter a valid username and a grant from 1 to 150 Stars." });
  }
  try {
    const targetSnapshot = await firebaseDatabase.ref(`users/${targetKey}/username`).get();
    const canonicalUsername = targetSnapshot.val();
    if (!canonicalUsername) return reply.code(404).send({ error: "That Starfall user was not found." });
    const accountRef = getShopAccountRef(targetKey);
    const grantRef = shopFirestore.collection("starGrantLog").doc();
    const result = await shopFirestore.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(accountRef);
      const stars = (Number(snapshot.data()?.stars) || 0) + amount;
      transaction.set(
        accountRef,
        { stars, username: canonicalUsername, updatedAt: FieldValue.serverTimestamp() },
        { merge: true },
      );
      transaction.create(grantRef, {
        by: usernameKey,
        to: targetKey,
        amount,
        createdAt: FieldValue.serverTimestamp(),
      });
      return { stars };
    });
    return { ...result, username: canonicalUsername, amount };
  } catch (error) {
    return sendShopApiError(reply, error, "The Stars grant failed. Check that Firestore is enabled.");
  }
});

fastify.get("/api/shop/cosmetics", async (request, reply) => {
  const usernameKey = await requireShopUser(request, reply);
  if (!usernameKey) return;
  const requested = typeof request.query?.users === "string" ? request.query.users.split(",") : [];
  const userKeys = [...new Set(requested.map((value) => value.toLowerCase()).filter((value) => /^[a-z0-9_]{2,20}$/.test(value)))].slice(0, 40);
  if (!userKeys.length) return { cosmetics: {} };
  try {
    await removeRetiredShopDecorations();
    const refs = userKeys.map((key) => getShopAccountRef(key));
    const snapshots = await shopFirestore.getAll(...refs);
    const cosmetics = {};
    for (const snapshot of snapshots) {
      const account = snapshot.data() ?? {};
      const equipped = getValidEquipped(account.equipped, account.owned);
      cosmetics[snapshot.id] = Object.fromEntries(
        Object.entries(equipped)
          .map(([category, itemId]) => {
            const item = getShopItem(itemId);
            return item && item.category === category
              ? [category, { name: item.name, color: item.color, style: item.style, asset: item.asset }]
              : null;
          })
          .filter(Boolean),
      );
    }
    return { cosmetics };
  } catch (error) {
    return sendShopApiError(reply, error, "Profile cosmetics are unavailable. Check that Firestore is enabled.");
  }
});

fastify.register(fastifyStatic, {
  root: publicPath,
  decorateReply: true,
  setHeaders(response, filePath) {
    // The animated shop art never changes under the same name, so let browsers keep it for a week.
    if (/[\\/](avatar-decorations|profile-decorations-still)[\\/]/.test(filePath)) {
      response.setHeader("Cache-Control", "public, max-age=604800");
    }
  },
});

fastify.setNotFoundHandler((request, reply) =>
  reply.code(404).type("text/plain").send("Not found"),
);

try {
  const host = isProduction ? "0.0.0.0" : "127.0.0.1";
  await fastify.listen({ port, host });
  console.log(`Starfall is running at http://${host}:${port}`);
} catch (error) {
  console.error("Failed to start Starfall:", error);
  process.exitCode = 1;
}

// Bring up the Tor daemon and hunt a clean exit in the background; YouTube
// streams route through it as soon as it is validated.
startTorRouting();

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, async () => {
    await fastify.close();
    process.exit(0);
  });
}
