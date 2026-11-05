"use strict";

const form = document.getElementById("search-form");
const input = document.getElementById("uv-address");
const status = document.getElementById("status");
const { ScramjetController } = $scramjetLoadController();

const scramjet = new ScramjetController({
  files: {
    wasm: "/scram/scramjet.wasm.wasm",
    all: "/scram/scramjet.all.js",
    sync: "/scram/scramjet.sync.js",
  },
});

const scramjetReady = scramjet.init();

const connection = new BareMux.BareMuxConnection("/baremux/worker.js");

function resolveAddress(value) {
  let url;

  if (/^https?:\/\//i.test(value)) {
    url = new URL(value);
  } else {
    try {
      const candidate = new URL(`https://${value}`);
      if (!candidate.hostname.includes(".")) {
        return `https://duckduckgo.com/?q=${encodeURIComponent(value)}`;
      }
      url = candidate;
    } catch {
      return `https://duckduckgo.com/?q=${encodeURIComponent(value)}`;
    }
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("Enter a web address starting with http:// or https://.");
  }
  if (url.username || url.password) {
    throw new Error("Website addresses cannot include a username or password.");
  }

  return url.href;
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  status.textContent = "";

  const raw = input.value.trim();
  if (!raw) {
    input.focus();
    return;
  }

  try {
    const url = resolveAddress(raw);
    await scramjetReady;
    await registerSW();

    const websocketProtocol = location.protocol === "https:" ? "wss" : "ws";
    const websocketUrl = `${websocketProtocol}://${location.host}/wisp/`;

    if ((await connection.getTransport()) !== "/epoxy/index.mjs") {
      await connection.setTransport("/epoxy/index.mjs", [
        { wisp: websocketUrl },
      ]);
    }

    window.location.assign(scramjet.encodeUrl(url));
  } catch (error) {
    console.error("[starfall] Unable to open the requested page:", error);
    const message = error instanceof Error ? error.message : String(error);
    status.textContent = `Could not start the proxy: ${message}`;
  }
});

const starLayer = document.getElementById("stars");
for (let index = 0; index < 55; index += 1) {
  const star = document.createElement("span");
  const size = Math.random() < 0.85 ? 1 : 2;
  star.className = "star";
  star.style.width = `${size}px`;
  star.style.height = `${size}px`;
  star.style.left = `${Math.random() * 100}%`;
  star.style.animationDuration = `${(3 + Math.random() * 5).toFixed(2)}s`;
  star.style.animationDelay = `${(-Math.random() * 8).toFixed(2)}s`;
  star.style.setProperty("--drift", `${((Math.random() - 0.5) * 12).toFixed(1)}vw`);
  starLayer.appendChild(star);
}

const tagline = document.getElementById("tagline-text");
const messages = [
  "Welcome to freedom",
  "Welcome to justice",
  "Welcome to Starfall",
];

let messageIndex = 0;
let characterIndex = 0;
let deleting = false;

function typeTagline() {
  const message = messages[messageIndex];
  tagline.textContent = message.slice(0, characterIndex);

  let delay = deleting ? 48 : 88;
  if (!deleting && characterIndex === message.length) {
    deleting = true;
    delay = 1500;
  } else if (deleting && characterIndex === 0) {
    deleting = false;
    messageIndex = (messageIndex + 1) % messages.length;
    delay = 280;
  }

  characterIndex += deleting ? -1 : 1;
  window.setTimeout(typeTagline, delay);
}

window.setTimeout(typeTagline, 350);
