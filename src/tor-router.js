// Tor routing for shared-IP bot challenges (the "Sign in to confirm you're
// not a bot" YouTube screen) for Starfall's wisp server.
//
// How it works:
//   - Tor is spawned as a child process (or reused if a daemon already runs
//     on the SOCKS port). Each "epoch" uses a unique SOCKS username, and the
//     daemon is started with IsolateSOCKSAuth, so one Tor circuit (one exit
//     IP) is pinned per epoch.
//   - Before an epoch is trusted, a probe fetches a YouTube watch page
//     THROUGH that epoch's circuit; only an exit whose page has
//     playabilityStatus OK is pinned as validatedEpoch. Flagged exits are
//     skipped and a fresh one is hunted.
//   - A watchdog re-probes the pinned exit every 3 minutes and rotates
//     automatically when Google flags it.
//   - TorTCPSocket is a drop-in replacement for wisp-js's NodeTCPSocket: it
//     speaks SOCKS5 to the local Tor daemon with REMOTE hostname resolution,
//     so the destination DNS happens on the Tor side. It is passed per
//     connection via wisp.routeRequest(..., { TCPSocket: TorTCPSocket }).
//
// Streams to hosts matching TOR_ROUTE_SUFFIXES (default: the YouTube stack)
// go through Tor; everything else connects directly exactly like wisp-js's
// own NodeTCPSocket (local DNS + raw TCP). UDP is untouched (Starfall
// disables UDP streams anyway, and Tor is TCP-only).

import { connect as tcpConnect, Socket as RawTCPSocket } from "node:net";
import { lookup as dnsLookup } from "node:dns";
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import https from "node:https";
import { SocksProxyAgent } from "socks-proxy-agent";

const TOR_SOCKS_HOST = process.env.TOR_SOCKS_HOST ?? "127.0.0.1";
const TOR_SOCKS_PORT = Number(process.env.TOR_SOCKS_PORT) || 9050;
const TOR_CONNECT_TIMEOUT_MS = Number(process.env.TOR_CONNECT_TIMEOUT_MS) || 15000;
const TOR_DATA_DIR =
  process.env.TOR_DATA_DIR ??
  path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "var", "tor");

// Binary resolution: TOR_BIN env wins, else ./tor next to the project
// (Docker images may symlink it there), else plain "tor" from PATH.
const TOR_BIN =
  process.env.TOR_BIN || "tor";

// Graceful degradation: when the Tor daemon is down or still bootstrapping,
// routed hosts (YouTube stack) fall back to the server's direct connection
// instead of hard-failing with a broken TLS stream (client error 35).
const TOR_FALLBACK_DIRECT = process.env.TOR_FALLBACK_DIRECT !== "0";
let lastFallbackLogAt = 0;

// Stall watchdog: Google tarpits TLS for flagged Tor exits (circuit opens,
// client hello is written, but NO bytes ever come back and the browser spins
// forever). If the destination stays silent this long, retry direct.
const TOR_STALL_TIMEOUT_MS = Number(process.env.TOR_STALL_TIMEOUT_MS) || 8000;

const DEFAULT_ROUTE_SUFFIXES = [
  "youtube.com",
  "youtu.be",
  "ytimg.com",
  "googlevideo.com",
  "ggpht.com",
  "gvt1.com",
  "youtubei.googleapis.com",
  "googleusercontent.com",
];
const ROUTE_SUFFIXES = (process.env.TOR_ROUTE_SUFFIXES ?? "")
  .split(",")
  .map((s) => s.trim().toLowerCase())
  .filter(Boolean);

function isTorRoutedHost(hostname) {
  const host = String(hostname ?? "").toLowerCase();
  const suffixes = ROUTE_SUFFIXES.length ? ROUTE_SUFFIXES : DEFAULT_ROUTE_SUFFIXES;
  return suffixes.some((s) => host === s || host.endsWith(`.${s}`));
}

function log(msg) {
  console.log(`[tor-router] ${msg}`);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// ---------------------------------------------------------------------------
// AsyncQueue: exact replica of the wisp-js internal queue so TorTCPSocket
// behaves byte-for-byte like wisp-js's own NodeTCPSocket.
// ---------------------------------------------------------------------------
class AsyncQueue {
  constructor(max_size) {
    this.max_size = max_size;
    this.closed = false;
    this.queue = [];
    this.put_callbacks = [];
    this.get_callbacks = [];
  }

  put_now(data) {
    if (this.closed) return;
    this.queue.push(data);
    this.get_callbacks.shift()?.();
  }

  async put(data) {
    if (this.size < this.max_size) {
      this.put_now(data);
      return;
    }
    await new Promise((resolve) => {
      this.put_callbacks.push(resolve);
    });
    this.put_now(data);
  }

  get_now() {
    this.put_callbacks.shift()?.();
    return this.queue.shift();
  }

  async get() {
    if (this.closed) return;
    if (this.size > 0) return this.get_now();
    await new Promise((resolve) => {
      this.get_callbacks.push(resolve);
    });
    return this.get_now();
  }

  close() {
    this.queue = [];
    this.closed = true;
    let callback;
    while ((callback = this.get_callbacks.shift())) callback();
    while ((callback = this.put_callbacks.shift())) callback();
  }

  get size() {
    return this.queue.length;
  }
}

// ---------------------------------------------------------------------------
// TorTCPSocket: same public interface as wisp-js's NodeTCPSocket:
//   connect(ip_override?) / recv() / send(data) / close() / pause() / resume()
// Routed hosts (YouTube stack, TOR_ROUTE_SUFFIXES) speak SOCKS5 to the local
// Tor daemon; every other host connects directly like NodeTCPSocket does.
// ---------------------------------------------------------------------------
class TorTCPSocket {
  constructor(hostname, port) {
    this.hostname = hostname;
    this.port = port;
    this.recv_buffer_size = 128;

    this.socket = null;
    this.paused = false;
    this.connected = false;
    this.data_queue = new AsyncQueue(this.recv_buffer_size);
    this.stallTimer = null;
    this.torWaiting = false;   // true between SOCKS-OK and first inbound byte
    this.torPendingOut = [];   // client bytes held while the circuit is unproven
  }

  async connect(ip_override = null) {
    if (isTorRoutedHost(this.hostname)) {
      try {
        await this.#connectTor();
      } catch (err) {
        // Tor daemon down / still bootstrapping / SOCKS refused: without this
        // fallback the wisp stream dies mid-TLS and the client shows
        // "Request failed with error code 35: SSL connect error". Falling
        // back to the direct route keeps YouTube loading (the server's own
        // IP is used, so the bot-check may appear until Tor is healthy —
        // the probe watchdog then re-validates and Tor takes over again).
        // Disable with TOR_FALLBACK_DIRECT=0 for strict Tor-only routing.
        if (!TOR_FALLBACK_DIRECT) throw err;
        if (Date.now() - lastFallbackLogAt > 15000) {
          lastFallbackLogAt = Date.now();
          log(`tor unavailable (${err}) - falling back to DIRECT for ${this.hostname}:${this.port}`);
        }
        this.#resetForFallback();
        await this.#connectDirect(ip_override);
      }
    } else {
      await this.#connectDirect(ip_override);
    }
  }

  // Direct path: byte-for-byte the behavior of wisp-js's NodeTCPSocket.
  async #connectDirect(ip_override = null) {
    const ip = ip_override ?? (await lookupHostname(this.hostname));
    await new Promise((resolve, reject) => {
      const sock = new RawTCPSocket();
      sock.setNoDelay(true);
      sock.on("connect", () => {
        this.connected = true;
        resolve();
      });
      sock.on("data", (data) => {
        this.data_queue.put(data);
      });
      sock.on("close", (hadError) => {
        if (hadError && !this.connected) reject(new Error("connection closed"));
        else this.data_queue.close();
        this.socket = null;
      });
      sock.on("error", (error) => {
        if (!this.connected) reject(error);
      });
      sock.on("end", () => {
        if (!this.socket) return;
        sock.destroy();
        this.socket = null;
      });
      this.socket = sock;
      sock.connect({ host: ip, port: this.port });
    });
    // Replay any client bytes held during a failed Tor attempt (e.g. the TLS
    // ClientHello) so the direct connection starts correctly.
    if (this.torPendingOut.length && this.socket) {
      const pending = this.torPendingOut;
      this.torPendingOut = [];
      for (const item of pending) this.socket.write(item);
    }
  }

  // Tor path: SOCKS5 handshake against the local daemon with REMOTE hostname
  // resolution, so no DNS for the destination ever leaves this server.
  async #connectTor() {
    const started = Date.now();
    let phase = 1;
    let hs = Buffer.alloc(0);
    const e = validatedEpoch || torEpoch; // prefer the probed-clean exit
    const user = `w${e}`;
    const pass = "wisp";
    const authReq = Buffer.concat([
      Buffer.from([1, user.length]),
      Buffer.from(user),
      Buffer.from([pass.length]),
      Buffer.from(pass),
    ]);
    const connectReq = Buffer.concat([
      Buffer.from([5, 1, 0, 3, this.hostname.length]),
      Buffer.from(this.hostname),
      (() => {
        const b = Buffer.alloc(2);
        b.writeUInt16BE(this.port, 0);
        return b;
      })(),
    ]);

    await new Promise((resolve, reject) => {
      const fail = (err) => {
        if (!this.connected) {
          log(`socks to ${this.hostname}:${this.port} failed - ${err}`);
          try {
            this.socket?.destroy();
          } catch {}
          reject(err);
        }
      };

      const sock = tcpConnect({ host: TOR_SOCKS_HOST, port: TOR_SOCKS_PORT, noDelay: true });
      this.socket = sock;

      const timer = setTimeout(() => {
        if (!this.connected) fail(`timeout after ${TOR_CONNECT_TIMEOUT_MS}ms`);
      }, TOR_CONNECT_TIMEOUT_MS);

      sock.on("connect", () => sock.write(Buffer.from([5, 1, 2]))); // offer user/pass auth
      sock.on("error", (err) => {
        clearTimeout(timer);
        if (this.torWaiting) {
          this.torWaiting = false;
          clearTimeout(this.stallTimer);
          this.connected = false;
        }
        fail(err.code || err.message);
      });
      sock.on("close", () => {
        clearTimeout(timer);
        if (!this.connected) fail("socks socket closed during handshake");
        else {
          this.socket = null;
          this.data_queue.close();
          if (this.torWaiting) {
            this.torWaiting = false;
            clearTimeout(this.stallTimer);
            this.connected = false;
            fail("socks socket closed before destination answered");
          }
        }
      });
      sock.on("data", (chunk) => {
        if (this.connected) {
          if (this.torWaiting) {
            this.torWaiting = false;
            clearTimeout(this.stallTimer);
            const pending = this.torPendingOut;
            this.torPendingOut = [];
            for (const item of pending) this.socket.write(item);
            resolve();
          }
          this.data_queue.put(chunk);
          return;
        }
        hs = Buffer.concat([hs, chunk]);
        if (phase === 1) {
          if (hs.length < 2) return;
          if (hs[0] !== 5 || hs[1] !== 2) {
            clearTimeout(timer);
            return fail("socks method rejected (is IsolateSOCKSAuth set?)");
          }
          hs = hs.subarray(2);
          phase = 2;
          sock.write(authReq);
        } else if (phase === 2) {
          if (hs.length < 2) return;
          if (hs[1] !== 0) {
            clearTimeout(timer);
            return fail("socks auth rejected");
          }
          hs = hs.subarray(2);
          phase = 3;
          sock.write(connectReq);
        } else if (phase === 3) {
          if (hs.length < 4) return;
          const rep = hs[1];
          if (rep !== 0) {
            clearTimeout(timer);
            return fail(`socks connect refused code=${rep}`);
          }
          const atyp = hs[3];
          let extra;
          if (atyp === 1) extra = 4;
          else if (atyp === 3) {
            if (hs.length < 5) return;
            extra = 1 + hs[4];
          } else extra = 16;
          if (hs.length < 6 + extra) return;
          const leftover = hs.subarray(6 + extra);

          clearTimeout(timer);
          this.connected = true;
          hs = Buffer.alloc(0);
          phase = 4;
          log(`circuit ready -> ${this.hostname}:${this.port} epoch=${e} (${Date.now() - started}ms)`);
          if (leftover.length) {
            this.data_queue.put(leftover);
            resolve();
          } else {
            // Hold resolve() until the destination proves it will answer.
            // A tarpitted exit accepts the circuit and then never sends a
            // byte — without this gate the wisp stream would resolve into a
            // dead socket and the browser would spin forever.
            this.torWaiting = true;
            this.stallTimer = setTimeout(() => {
              if (!this.torWaiting) return;
              this.torWaiting = false;
              this.connected = false;
              fail(`circuit stalled: no data from ${this.hostname}:${this.port} in ${TOR_STALL_TIMEOUT_MS}ms`);
            }, TOR_STALL_TIMEOUT_MS);
          }
        }
      });
    });
  }

  // Undo any half-open Tor attempt before reusing this socket object for the
  // direct fallback (fresh queue so buffered Tor data never leaks through).
  #resetForFallback() {
    if (this.stallTimer) {
      clearTimeout(this.stallTimer);
      this.stallTimer = null;
    }
    this.torWaiting = false;
    this.connected = false;
    try {
      this.socket?.destroy();
    } catch {}
    this.socket = null;
    this.data_queue = new AsyncQueue(this.recv_buffer_size);
  }

  async recv() {
    return await this.data_queue.get();
  }

  async send(data) {
    if (this.torWaiting) {
      // Circuit not proven yet: hold the client's bytes (e.g. the TLS
      // ClientHello) and replay them once data flows or on the direct
      // fallback, so the handshake is not lost.
      this.torPendingOut.push(data);
      return;
    }
    await new Promise((resolve) => {
      this.socket.write(data, resolve);
    });
  }

  async close() {
    if (this.stallTimer) {
      clearTimeout(this.stallTimer);
      this.stallTimer = null;
    }
    this.torWaiting = false;
    if (!this.socket) return;
    this.socket.end();
    this.socket = null;
  }

  pause() {
    if (this.data_queue.size >= this.data_queue.max_size) {
      this.socket.pause();
      this.paused = true;
    }
  }

  resume() {
    if (!this.socket) return;
    if (this.paused) {
      this.socket.resume();
      this.paused = false;
    }
  }
}

function lookupHostname(hostname) {
  return new Promise((resolve, reject) => {
    dnsLookup(hostname, { order: "verbatim" }, (err, address) => {
      if (err) reject(err);
      else resolve(address);
    });
  });
}

// ---------------------------------------------------------------------------
// Tor daemon supervision (spawn/reuse + auto-restart)
// ---------------------------------------------------------------------------
let torProc = null;
let torReady = false;

function socksProbe() {
  return new Promise((resolve) => {
    const s = tcpConnect({ host: TOR_SOCKS_HOST, port: TOR_SOCKS_PORT, timeout: 1500 });
    s.once("connect", () => {
      s.destroy();
      resolve(true);
    });
    s.once("error", () => resolve(false));
    s.once("timeout", () => {
      s.destroy();
      resolve(false);
    });
  });
}

function spawnTor() {
  if (torProc) return;
  log(`spawning tor daemon (${TOR_BIN})`);
  try {
    mkdirSync(TOR_DATA_DIR, { recursive: true });
    writeFileSync(
      `${TOR_DATA_DIR}/torrc`,
      [
        "# Generated by starfall tor-router. Safe to delete.",
        `SocksPort ${TOR_SOCKS_HOST}:${TOR_SOCKS_PORT} IsolateSOCKSAuth`,
        "ControlPort 0",
        "CookieAuthentication 0",
        "DataDirectory ./data",
        "Log notice file tor.log",
        "ClientOnly 1",
        "SafeLogging 1",
        "",
      ].join("\n"),
    );
    torProc = spawn(TOR_BIN, ["-f", "torrc"], {
      cwd: TOR_DATA_DIR,
      stdio: "ignore",
    });
  } catch (err) {
    log(`failed to spawn tor: ${err.message}`);
    torProc = null;
    setTimeout(spawnTor, 10000);
    return;
  }
  torProc.on("exit", (code) => {
    torProc = null;
    torReady = false;
    log(`tor daemon exited (code=${code}), respawning in 3s`);
    setTimeout(spawnTor, 3000);
  });
  torProc.on("error", (err) => {
    log(`tor spawn error: ${err.message} (set TOR_BIN to your tor binary path)`);
  });
}

async function waitTorReady(maxMs = 180000) {
  const t0 = Date.now();
  while (Date.now() - t0 < maxMs) {
    if (await socksProbe()) {
      torReady = true;
      log(`SOCKS5 port ${TOR_SOCKS_HOST}:${TOR_SOCKS_PORT} is up`);
      return true;
    }
    await sleep(800);
  }
  log("tor SOCKS port never came up");
  return false;
}

// ---------------------------------------------------------------------------
// Exit validation: probe a YouTube watch page THROUGH the epoch's circuit.
// Exit codes of the probe: clean / flagged / unknown.
// ---------------------------------------------------------------------------
const YT_PROBE_URL = "https://www.youtube.com/watch?v=jNQXAC9IVRw";
const PROBE_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function probeExit(epoch) {
  return new Promise((resolve) => {
    log(`probe [epoch=${epoch}] begin`);
    const agent = new SocksProxyAgent(`socks5h://w${epoch}:wisp@${TOR_SOCKS_HOST}:${TOR_SOCKS_PORT}`);
    const req = https.get(YT_PROBE_URL, {
      agent,
      timeout: 45000,
      headers: {
        "user-agent": PROBE_UA,
        "accept-language": "en-US,en;q=0.9",
        cookie: "SOCS=CAI", // skip the EU consent wall
      },
    }, (res) => {
      const chunks = [];
      let size = 0;
      res.on("data", (chunk) => {
        size += chunk.length;
        if (size < 4 * 1024 * 1024) chunks.push(chunk);
      });
      res.on("end", () => {
        const text = Buffer.concat(chunks).toString("utf8");
        const clean = text.includes('"playabilityStatus":{"status":"OK"');
        const flagged =
          text.includes("Sign in to confirm") ||
          text.includes("LOGIN_REQUIRED") ||
          text.includes("/sorry/") ||
          text.includes("unusual traffic");
        log(`probe [epoch=${epoch}] -> ${clean ? "clean" : flagged ? "flagged" : "unknown"} (http ${res.statusCode})`);
        resolve(clean ? "clean" : flagged ? "flagged" : "unknown");
      });
      res.on("error", () => {
        log(`probe [epoch=${epoch}] response error`);
        resolve("unknown");
      });
    });
    req.on("timeout", () => {
      req.destroy();
      log(`probe [epoch=${epoch}] timed out`);
      resolve("unknown");
    });
    req.on("error", (err) => {
      log(`probe [epoch=${epoch}] error - ${err.message}`);
      resolve("unknown");
    });
  });
}

// Epoch state: one SOCKS username per epoch -> one pinned Tor exit per epoch.
let torEpoch = 1;
let validatedEpoch = 0;
let validating = false;
let huntGen = 0;
let huntStartedAt = 0;
let exitWatchdog = null;

async function findCleanExit(maxAttempts = 8) {
  if (validating) {
    log("exit hunt skipped, another hunt is running");
    return null;
  }
  validating = true;
  const gen = ++huntGen;
  huntStartedAt = Date.now();
  log(`exit hunt gen=${gen} starting (max ${maxAttempts} candidates)`);
  try {
    for (let i = 0; i < 120 && !(await socksProbe()); i++) await sleep(800);
    for (let a = 0; a < maxAttempts; a++) {
      torEpoch += 1;
      log(`hunt gen=${gen} testing candidate epoch=${torEpoch} (${a + 1}/${maxAttempts})`);
      const result = await probeExit(torEpoch);
      if (result === "clean") {
        validatedEpoch = torEpoch;
        log(`hunt gen=${gen} exit CLEAN, pinned epoch=${torEpoch}`);
        return torEpoch;
      }
      await sleep(1200);
    }
    validatedEpoch = torEpoch; // last resort: use the newest candidate anyway
    log(`hunt gen=${gen} no clean exit after ${maxAttempts} tries, using epoch=${torEpoch} anyway`);
    return torEpoch;
  } catch (err) {
    log(`exit hunt error: ${err?.message ?? err}`);
    return null;
  } finally {
    validating = false;
  }
}

const EXIT_CHECK_INTERVAL_MS = 180000;

function startExitWatchdog() {
  if (exitWatchdog) return;
  exitWatchdog = setInterval(() => {
    void (async () => {
      if (validating && huntStartedAt && Date.now() - huntStartedAt > 150000) {
        log(`hunt gen=${huntGen} appears stuck, forcing a new hunt`);
        validating = false;
        void findCleanExit();
        return;
      }
      if (validating || !validatedEpoch || !torReady) return;
      const result = await probeExit(validatedEpoch);
      if (result === "flagged") {
        log(`pinned exit epoch=${validatedEpoch} got flagged, hunting a fresh exit`);
        void findCleanExit();
      }
    })();
  }, EXIT_CHECK_INTERVAL_MS);
  exitWatchdog.unref?.();
}

// ---------------------------------------------------------------------------
// Public API used by src/index.js
// ---------------------------------------------------------------------------
export function startTorRouting() {
  if (startTorRouting.started) return;
  startTorRouting.started = true;
  void (async () => {
    if (await socksProbe()) {
      torReady = true;
      log(`reusing tor daemon already running on ${TOR_SOCKS_HOST}:${TOR_SOCKS_PORT}`);
    } else {
      spawnTor();
    }
    const up = await waitTorReady();
    if (up) void findCleanExit();
  })();
  startExitWatchdog();
}

export function rotateTorExit() {
  if (validating) return "exit hunt already in progress";
  void findCleanExit();
  return "hunting a clean Tor exit (probed against the YouTube bot check)";
}

export function torStatus() {
  return {
    tor: {
      ready: torReady,
      epoch: torEpoch,
      validatedEpoch,
      validating,
      socks: `${TOR_SOCKS_HOST}:${TOR_SOCKS_PORT}`,
      fallbackDirect: TOR_FALLBACK_DIRECT,
    },
    routedSuffixes: ROUTE_SUFFIXES.length ? ROUTE_SUFFIXES : DEFAULT_ROUTE_SUFFIXES,
  };
}

export { TorTCPSocket, isTorRoutedHost };
