import { createServer } from "node:http";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { fileURLToPath } from "node:url";
import Fastify from "fastify";
import fastifyStatic from "@fastify/static";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getDatabase } from "firebase-admin/database";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { server as wisp, logging } from "@mercuryworkshop/wisp-js/server";
import { scramjetPath } from "@mercuryworkshop/scramjet/path";
import { epoxyPath } from "@mercuryworkshop/epoxy-transport";
import { baremuxPath } from "@mercuryworkshop/bare-mux/node";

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
  { id: "nebula-banner", name: "Nebula Drift", category: "banner", price: 120, description: "A violet cloud of distant stars.", color: "#a78bfa", style: "nebula" },
  { id: "aurora-banner", name: "Aurora Veil", category: "banner", price: 180, description: "Soft northern lights over Starfall.", color: "#34d399", style: "aurora" },
  { id: "eclipse-banner", name: "Eclipse", category: "banner", price: 250, description: "A rare dark-sky profile banner.", color: "#f472b6", style: "eclipse" },
  { id: "golden-hour-banner", name: "Golden Hour", category: "banner", price: 220, description: "A warm golden glow for your profile.", color: "#fbbf24", style: "golden-hour" },
  { id: "cosmic-tide-banner", name: "Cosmic Tide", category: "banner", price: 260, description: "A deep blue nebula rolling across your profile.", color: "#38bdf8", style: "cosmic-tide" },
  { id: "rose-nebula-banner", name: "Rose Nebula", category: "banner", price: 240, description: "A cloud of rose and violet stardust.", color: "#f472b6", style: "rose-nebula" },
  { id: "moonlit-garden-banner", name: "Moonlit Garden", category: "banner", price: 280, description: "Silver moonlight over a midnight garden.", color: "#a5b4fc", style: "moonlit-garden" },
  { id: "emerald-comet-banner", name: "Emerald Comet", category: "banner", price: 300, description: "A bright green comet crossing the dark.", color: "#34d399", style: "emerald-comet" },
  { id: "starlight-tag", name: "Starlight", category: "tag", price: 75, description: "A little glow beside your name.", color: "#fbbf24", style: "tag" },
  { id: "nova-tag", name: "Nova", category: "tag", price: 130, description: "A bright mark for a rising star.", color: "#f472b6", style: "tag" },
  { id: "comet-tag", name: "Comet Trail", category: "tag", price: 150, description: "A bright trail beside your name.", color: "#38bdf8", style: "tag" },
  { id: "moonbeam-tag", name: "Moonbeam", category: "tag", price: 170, description: "A cool silver-blue glow for your name.", color: "#c4b5fd", style: "tag" },
  { id: "orbit-frame", name: "Orbit Frame", category: "frame", price: 100, description: "A cool blue ring around your avatar.", color: "#38bdf8", style: "orbit" },
  { id: "flare-frame", name: "Solar Flare", category: "frame", price: 190, description: "A warm, radiant avatar frame.", color: "#fb923c", style: "flare" },
  { id: "moonstone-frame", name: "Moonstone", category: "frame", price: 220, description: "A shimmering lavender halo around your avatar.", color: "#c4b5fd", style: "moonstone" },
  { id: "tidepool-frame", name: "Tidepool", category: "frame", price: 240, description: "An ocean-blue glow for your avatar.", color: "#22d3ee", style: "tidepool" },
  { id: "rose-gold-frame", name: "Rose Gold", category: "frame", price: 260, description: "A warm pink-gold ring around your avatar.", color: "#fb7185", style: "rose-gold" },
  { id: "violet-theme", name: "Violet Comet", category: "theme", price: 120, description: "Bring a violet comet glow to your messages.", color: "#c084fc", style: "theme" },
  { id: "deep-space-theme", name: "Deep Space", category: "theme", price: 200, description: "A quiet midnight tint for your messages.", color: "#60a5fa", style: "theme" },
  { id: "stardust-theme", name: "Stardust", category: "theme", price: 230, description: "A soft pink-purple shimmer for your messages.", color: "#e879f9", style: "theme" },
  { id: "ocean-glass-theme", name: "Ocean Glass", category: "theme", price: 240, description: "A calm sea-glass tint for your messages.", color: "#2dd4bf", style: "theme" },
  { id: "starlit-nameplate", name: "Starlit", category: "nameplate", price: 160, description: "A deep-space member card dusted with stars.", color: "#818cf8", style: "starlit" },
  { id: "aurora-nameplate", name: "Aurora Nameplate", category: "nameplate", price: 220, description: "A glowing aurora card behind your name.", color: "#34d399", style: "aurora" },
  { id: "golden-nameplate", name: "Golden Nameplate", category: "nameplate", price: 250, description: "A warm gold member card with a soft glow.", color: "#fbbf24", style: "golden" },
  { id: "rose-nameplate", name: "Rose Nebula", category: "nameplate", price: 230, description: "A rosy nebula glow behind your name.", color: "#f472b6", style: "rose" },
  { id: "ocean-nameplate", name: "Ocean Glow", category: "nameplate", price: 240, description: "A deep ocean glow for your member card.", color: "#22d3ee", style: "ocean" },
];
// Animated cosmetic art is loaded from the starfall-shop-stuff repo (folders avatar-decorations and profile-decorations-still).
// Set SHOP_ASSET_BASE to host the same folders somewhere else, for example "" to serve them from this site's own public folder.
const shopAssetBase = (
  process.env.SHOP_ASSET_BASE ?? "https://raw.githubusercontent.com/neineikjhj-wq/starfall-shop-stuff/refs/heads/main"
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
const profileEffectArt = [
  ["alwayswatching", "Always Watching"],
  ["aurora", "Aurora"],
  ["bluemoon", "Blue Moon"],
  ["bonsaieternity", "Bonsai Eternity"],
  ["candlelight", "Candlelight"],
  ["celestial", "Celestial"],
  ["comet", "Comet"],
  ["doves", "Doves"],
  ["duck", "Duck"],
  ["fallfoliage", "Fall Foliage"],
  ["fog", "Fog"],
  ["glitch", "Glitch"],
  ["greengoo", "Green Goo"],
  ["hallelujamountains", "Hallelujah Mountains"],
  ["hellokitty", "Hello Kitty"],
  ["leaves", "Leaves"],
  ["lonewolf", "Lone Wolf"],
  ["mists", "Mists"],
  ["pinkflowers", "Pink Flowers"],
  ["purplemists", "Purple Mists"],
  ["samurai", "Samurai"],
  ["slidingpenguins", "Sliding Penguins"],
  ["snowangel", "Snow Angel"],
  ["snowman", "Snowman"],
  ["starstruck", "Starstruck"],
  ["starwaves", "Starwaves"],
  ["unlimitedvoid", "Unlimited Void"],
  ["whiteroses", "White Roses"],
  ["witchinghour", "Witching Hour"],
];
shopCatalog.push(
  ...avatarDecorationArt.map(([file, name]) => ({
    id: `avatar-${file}-decoration`,
    name,
    category: "decoration",
    price: 160,
    description: `Animated avatar decoration: ${name}.`,
    color: "#a78bfa",
    style: file,
    asset: `${shopAssetBase}/avatar-decorations/${file}.png`,
  })),
  ...profileEffectArt.map(([file, name]) => ({
    id: `profile-${file}-effect`,
    name,
    category: "effect",
    price: 260,
    description: `Animated full-card profile effect: ${name}.`,
    color: "#818cf8",
    style: file,
    asset: `${shopAssetBase}/profile-decorations-still/${file}.png`,
  })),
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
      transaction.set(accountRef, { equipped, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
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
  const origin = request.headers.origin;
  if (typeof origin !== "string" || !isAllowedAuthority(request.headers.host)) {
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

logging.set_level(logging.NONE);
Object.assign(wisp.options, {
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
        handler(request, response);
      })
      .on("upgrade", (request, socket, head) => {
        if (
          request.url === "/wisp/" &&
          isSameOriginRequest(request) &&
          hasValidProxySession(request.headers.cookie)
        ) {
          wisp.routeRequest(request, socket, head);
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
      transaction.set(
        accountRef,
        {
          stars: stars - item.price,
          owned: [...owned, item.id],
          equipped,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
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
  if ((!item && !unequip) || (item && item.category !== category) || !["banner", "tag", "frame", "decoration", "effect", "theme", "nameplate"].includes(category)) {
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
      transaction.set(accountRef, { equipped, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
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
fastify.register(fastifyStatic, {
  root: scramjetPath,
  prefix: "/scram/",
  maxAge: "1h",
  decorateReply: false,
});
fastify.register(fastifyStatic, {
  root: epoxyPath,
  prefix: "/epoxy/",
  maxAge: "1h",
  decorateReply: false,
});
fastify.register(fastifyStatic, {
  root: baremuxPath,
  prefix: "/baremux/",
  maxAge: "1h",
  decorateReply: false,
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

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, async () => {
    await fastify.close();
    process.exit(0);
  });
}
