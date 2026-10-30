import { createServer } from "node:http";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { fileURLToPath } from "node:url";
import Fastify from "fastify";
import fastifyStatic from "@fastify/static";
import { server as wisp, logging } from "@mercuryworkshop/wisp-js/server";
import { scramjetPath } from "@mercuryworkshop/scramjet/path";
import { epoxyPath } from "@mercuryworkshop/epoxy-transport";
import { baremuxPath } from "@mercuryworkshop/bare-mux/node";

const publicPath = fileURLToPath(new URL("../public/", import.meta.url));
const isProduction = process.env.NODE_ENV === "production";
const isRender = Boolean(process.env.RENDER_EXTERNAL_HOSTNAME);
const port = Number(process.env.PORT ?? (isProduction ? (isRender ? 10000 : 3000) : 8082));
const proxyAccessCode = process.env.PROXY_ACCESS_CODE ?? (isProduction ? "" : "void");
const proxySessionSecret =
  process.env.PROXY_SESSION_SECRET ??
  (isProduction ? "" : randomBytes(32).toString("hex"));
const sessionCookieName = "starfall_proxy_session";
const sessionDurationSeconds = 12 * 60 * 60;
const failedAccessLimit = 5;
const failedAccessWindowMs = 15 * 60 * 1000;
const failedAccessAttempts = new Map();

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT must be an integer between 1 and 65535.");
}
if (isProduction && !proxyAccessCode) {
  throw new Error("Set PROXY_ACCESS_CODE in the hosting provider's environment.");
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

function getAccessAttemptState(ip) {
  const now = Date.now();
  const current = failedAccessAttempts.get(ip);
  if (!current || current.resetAt <= now) {
    return { attempts: 0, resetAt: now + failedAccessWindowMs };
  }
  return current;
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

fastify.post("/api/proxy-access", async (request, reply) => {
  if (!isSameOriginRequest(request)) {
    return reply.code(403).send({ error: "Forbidden" });
  }

  const ip = request.ip;
  const attempts = getAccessAttemptState(ip);
  if (attempts.attempts >= failedAccessLimit) {
    const retryAfter = Math.max(1, Math.ceil((attempts.resetAt - Date.now()) / 1000));
    reply.header("Retry-After", String(retryAfter));
    return reply.code(429).send({ error: "Too many attempts. Try again later." });
  }

  const code = request.body?.code;
  const validCode =
    typeof code === "string" &&
    Buffer.byteLength(code, "utf8") <= 256 &&
    code.trim() === proxyAccessCode;

  if (!validCode) {
    failedAccessAttempts.set(ip, {
      attempts: attempts.attempts + 1,
      resetAt: attempts.resetAt,
    });
    return reply.code(401).send({ error: "Invalid access code." });
  }

  failedAccessAttempts.delete(ip);
  const expiresAt = Math.floor(Date.now() / 1000) + sessionDurationSeconds;
  const secure = isProduction ? "; Secure" : "";
  reply.header(
    "Set-Cookie",
    `${sessionCookieName}=${expiresAt}.${createSessionSignature(expiresAt)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${sessionDurationSeconds}${secure}`,
  );
  return reply.code(204).send();
});

fastify.register(fastifyStatic, {
  root: publicPath,
  decorateReply: true,
});
fastify.register(fastifyStatic, {
  root: scramjetPath,
  prefix: "/scram/",
  decorateReply: false,
});
fastify.register(fastifyStatic, {
  root: epoxyPath,
  prefix: "/epoxy/",
  decorateReply: false,
});
fastify.register(fastifyStatic, {
  root: baremuxPath,
  prefix: "/baremux/",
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
