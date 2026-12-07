// language: JavaScript, file: app.js, target: browser (Firebase compat SDK)
var gcNameStyle = null;
window.addEventListener('error',function(e){ console.error('[Starfall] error:',e.message,e.filename,e.lineno); });

var CONFIG = {
  ai: {
    apiKey: "",
    endpoint: "https://ai-taupe-nine-58.vercel.app/api/proxy",
    model: "google/gemma-4-31b-it:free",
    moderationModel: "qwen/qwen-2.5-7b-instruct",
    title: "Starfall"
  },
  admins: { super: ["mohi","abner124","kingslay"], limited: ["jkjojo","cocomelon"] },
  owners: ["mohi","kingslay"],
  owner: "mohi",
};

var IMGBB_KEY = '179ecd8c94d0ef6d4630c2b3496e6621';

/* ============ ANON AUTH ============ */
var authUid = null;
if(auth){
  auth.onAuthStateChanged(function(u){ authUid = u ? u.uid : null; });
  auth.signInAnonymously().catch(function(e){ console.warn('[Starfall] anon auth:', e.message); });
}

var IMAGE_UPLOADS_ENABLED = true;

function $(id){ return document.getElementById(id); }
function $$(sel,root){ return (root||document).querySelectorAll(sel); }
function esc(s){ return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;'); }
function escAttr(s){ return String(s==null?'':s).replace(/&/g,'&amp;').replace(/"/g,'&quot;'); }
function fmtTime(t){ if(!t) return ''; var d=new Date(t), now=new Date(); if(d.toDateString()===now.toDateString()) return d.toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}); return d.toLocaleDateString([],{month:'short',day:'numeric'})+' '+d.toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}); }
function fmtDate(t){ if(!t) return ''; var d=new Date(t); return d.toLocaleDateString([],{month:'short',day:'numeric',year:'numeric'}); }
function initial(s){ return (s||'?')[0].toUpperCase(); }
function sha256(s){
  if(window.crypto && crypto.subtle){ return crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)).then(function(buf){ return Array.from(new Uint8Array(buf)).map(function(b){ return b.toString(16).padStart(2,'0'); }).join(''); }); }
  var h=5381; for(var i=0;i<s.length;i++) h=((h<<5)+h+s.charCodeAt(i))|0; return Promise.resolve('fb_'+Math.abs(h).toString(16));
}
function randomSaltHex(){
  var arr = new Uint8Array(16);
  if(window.crypto && crypto.getRandomValues){ crypto.getRandomValues(arr); }
  else { for(var i=0;i<arr.length;i++) arr[i] = Math.floor(Math.random()*256); }
  return Array.from(arr).map(function(b){ return b.toString(16).padStart(2,'0'); }).join('');
}
async function hashPassword(pw, saltHex){ return sha256(saltHex + ':' + pw); }
function toast(msg,kind){ var wrap=$('toasts'); if(!wrap) return; var el=document.createElement('div'); el.className='toast'+(kind?' '+kind:''); el.textContent=msg; wrap.appendChild(el); setTimeout(function(){ el.remove(); }, kind==='warn'?5000:3200); }
function openModal(id){ var el=$(id); if(el) el.style.display='flex'; }
function closeModal(id){ var el=$(id); if(el) el.style.display='none'; }
function withTimeout(promise, ms, label){
  return Promise.race([ promise, new Promise(function(_,rej){ setTimeout(function(){ rej(new Error('timeout'+(label?': '+label:''))); }, ms); }) ]);
}

/* ============ EXTRA STYLES ============ */

/* ============ STAR FIELD v5 — round, adaptive, low-power ============
   Stars use cached round sprites, with no cross-flare or enlarged glow
   blits. The renderer caps its frame rate and canvas resolution, starts
   with fewer stars, and selects a lighter profile on low-power devices.
   Frame cost can still step quality down; StarField.stats() reports it.
   Same public API: StarField.stats() / why() / start() / config / set().
   ============================================================================ */
var SF_FX = (function(){
  var bg = document.getElementById('stars'), pl = document.getElementById('planet'), fx = document.getElementById('fx');
  if (!bg || !pl || !fx) return null;
  var bctx = bg.getContext('2d'), pctx = pl.getContext('2d'), fctx = fx.getContext('2d');
  var DPR = Math.min(window.devicePixelRatio || 1, 1.25);
  var W = 0, H = 0, stars = [], shooters = [], sparks = [], flashes = [];
  var prefs = { bg: true, bursts: true };
  try { var saved = JSON.parse(localStorage.getItem('sf_fx_v1') || 'null'); if (saved) { prefs.bg = saved.bg !== false; prefs.bursts = saved.bursts !== false; } } catch (e) {}
  var reduce = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  var lowPower = (navigator.hardwareConcurrency || 8) <= 4
    || (navigator.deviceMemory && navigator.deviceMemory <= 4)
    || !!(navigator.connection && navigator.connection.saveData);
  var frameInterval = lowPower ? 1000 / 30 : 1000 / 45;
  var active = true, bgRaf = 0, fxRaf = 0, lastBg = 0, lastFx = 0, nextShot = 0, resizeTimer = 0;
  var frames = 0, fps = 0, fpsT0 = 0, fpsN = 0;              /* v3: telemetry */
  /* adaptive quality + sprite cache */
  var QUALITY = lowPower ? 0 : 1;                            /* 2 high, 1 medium, 0 low */
  var costAvg = 0;                                           /* smoothed per-frame JS cost (ms) */
  var SPRITE = {};                                           /* color → {img, size} cached glow sprite */
  var haloSprite = null;                                     /* cached cursor-halo sprite */
  var STAR_DENSITY = [12500, 9000, 7000];                    /* px per star at each quality */
  var STAR_CAP = [100, 170, 260];                            /* max stars at each quality */
  var DENSITY = STAR_DENSITY[2];                             /* current (config-visible) */
  var STAR_COLORS = ['#ffffff', '#ffffff', '#ddd6fe', '#c7d2fe', '#fde9ff'];
  var SPARK_COLORS = ['#ffffff', '#ddd6fe', '#c4b5fd', '#a5b4fc', '#f5d0fe', '#fde68a'];

  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pick(list) { return list[(Math.random() * list.length) | 0]; }
  function size(canvas) { canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR); }

  /* ---- sprite cache ----
     A star is a tiny canvas pre-rendered once (round core + soft radial
     glow, anti-aliased). Drawing per frame is one drawImage call. */
  function buildSprite(color, radius, flare) {
    /* Tight sprites are built at DPR resolution so they stay crisp on
       retina screens; the glow pad is what gets composited every frame,
       so keep it minimal: plain round core for tiny stars, short halo for
       the larger dots. */
    var big = radius >= 1.3;
    var pad = Math.ceil(radius * (flare ? 3.0 : big ? 0.8 : 0.6));
    var cssSize = Math.ceil(radius * 2 + pad);                 /* intended on-screen size */
    var s = Math.max(2, Math.ceil(cssSize * DPR)), c = document.createElement('canvas');
    c.width = c.height = s;
    var x = s / 2, g = c.getContext('2d'), rr = radius * DPR;
    if (big || flare) {                                       /* soft glow halo */
      var gr = g.createRadialGradient(x, x, 0, x, x, s / 2);
      gr.addColorStop(0, color); gr.addColorStop(0.3, color);
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, x, s / 2, 0, 6.283); g.fill();
    }
    g.fillStyle = color; g.beginPath(); g.arc(x, x, rr * 0.9, 0, 6.283); g.fill();   /* round core */
    if (flare) {                                              /* thin cross sparkle */
      var f = g.createLinearGradient(0, 0, 0, s); f.addColorStop(0, 'rgba(0,0,0,0)'); f.addColorStop(0.5, color); f.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = f; g.fillRect(x - 0.6, 0, 1.2, s); g.fillRect(0, x - 0.6, s, 1.2);
    }
    return { img: c, size: s, css: cssSize };                  /* css = on-screen size */
  }
  function spriteFor(color, radius, flare) {
    /* quantize the radius so the cache stays tiny (a handful of sizes ×
       colors) — star radii are continuous floats and would explode it */
    var q = Math.max(0.4, Math.round(radius / 0.2) * 0.2);
    var key = color + '|' + (flare ? 'f' : 'n') + '|' + q.toFixed(1);
    if (!SPRITE[key]) SPRITE[key] = buildSprite(color, q, flare);
    return SPRITE[key];
  }
  function buildHaloSprite() {
    var R = PHYS.radius, cssSize = Math.ceil(R * 2 + 8);
    var s = Math.ceil(cssSize * DPR), c = document.createElement('canvas');
    c.width = c.height = s;
    var g = c.getContext('2d'), x = s / 2;
    var gr = g.createRadialGradient(x, x, 0, x, x, s / 2);
    gr.addColorStop(0, 'rgba(139,92,246,0.10)'); gr.addColorStop(1, 'rgba(139,92,246,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, x, s / 2, 0, 6.283); g.fill();
    haloSprite = { img: c, size: s, css: cssSize };
  }

  /* ---- planet: drawn once per resize, never per frame ---- */
  function drawPlanet() {
    size(pl); pctx.setTransform(DPR, 0, 0, DPR, 0, 0); pctx.clearRect(0, 0, W, H);
    var R = Math.max(W * 0.95, H * 1.1), cx = W / 2, top = H * 0.8, cy = top + R, i;
    var glow = pctx.createRadialGradient(cx, cy, R * 0.99, cx, cy, R * 1.075);
    glow.addColorStop(0, 'rgba(139,92,246,.40)'); glow.addColorStop(0.4, 'rgba(99,102,241,.13)'); glow.addColorStop(1, 'rgba(99,102,241,0)');
    pctx.fillStyle = glow; pctx.beginPath(); pctx.arc(cx, cy, R * 1.075, 0, Math.PI * 2); pctx.fill();
    var body = pctx.createRadialGradient(cx - R * 0.22, cy - R * 0.97, R * 0.02, cx, cy, R);
    body.addColorStop(0, '#241a45'); body.addColorStop(0.35, '#100b22'); body.addColorStop(1, '#030307');
    pctx.fillStyle = body; pctx.beginPath(); pctx.arc(cx, cy, R, 0, Math.PI * 2); pctx.fill();
    pctx.save(); pctx.beginPath(); pctx.arc(cx, cy, R, 0, Math.PI * 2); pctx.clip();
    var seed = 7; function sr() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    for (i = 0; i < 26; i++) {                       // craters near the visible cap
      var rx = cx + (sr() - 0.5) * W * 1.15, ry = top + 14 + sr() * (H - top) * 0.95, cr = 5 + sr() * 38;
      if (ry > H + cr) continue;
      pctx.fillStyle = 'rgba(0,0,0,.28)'; pctx.beginPath(); pctx.ellipse(rx, ry, cr, cr * 0.34, 0, 0, Math.PI * 2); pctx.fill();
      pctx.strokeStyle = 'rgba(167,139,250,.13)'; pctx.lineWidth = 1; pctx.beginPath(); pctx.ellipse(rx, ry - 1, cr, cr * 0.34, 0, Math.PI * 1.05, Math.PI * 1.95); pctx.stroke();
    }
    for (i = 0; i < 4; i++) {                        // soft surface bands
      var by = top + 30 + i * (H - top) * 0.24, band = pctx.createLinearGradient(0, by, 0, by + 26);
      band.addColorStop(0, 'rgba(139,92,246,0)'); band.addColorStop(0.5, 'rgba(139,92,246,.05)'); band.addColorStop(1, 'rgba(139,92,246,0)');
      pctx.fillStyle = band; pctx.fillRect(0, by, W, 26);
    }
    pctx.restore();
    var half = Math.asin(Math.min(1, (W / 2 + 60) / R));
    var rim = pctx.createLinearGradient(0, 0, W, 0);
    rim.addColorStop(0, 'rgba(167,139,250,.05)'); rim.addColorStop(0.5, 'rgba(221,214,254,.95)'); rim.addColorStop(1, 'rgba(167,139,250,.05)');
    pctx.save(); pctx.strokeStyle = rim; pctx.lineWidth = 2; pctx.shadowColor = 'rgba(167,139,250,.9)'; pctx.shadowBlur = 22;
    pctx.beginPath(); pctx.arc(cx, cy, R - 1, Math.PI * 1.5 - half, Math.PI * 1.5 + half); pctx.stroke(); pctx.restore();
    var v = pctx.createLinearGradient(0, top, 0, H); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.55)');
    pctx.fillStyle = v; pctx.fillRect(0, top, W, H - top);
  }

  /* ---- stars ---- */
  /* star physics v4 — dt-scaled for 60fps+ smoothness */
  var PHYS = { radius: 160, strength: 1.25, spring: 0.010, damping: 0.90, drift: 0.14 };
  var mouse = { x: -9999, y: -9999, px: -9999, py: -9999, active: false, speed: 1 };
  function buildStars() {
    /* Quality-aware star count keeps the background light on older devices. */
    DENSITY = STAR_DENSITY[QUALITY];
    var n = Math.min(STAR_CAP[QUALITY], Math.floor(W * H / DENSITY)); stars = [];
    for (var i = 0; i < n; i++) {
      var big = Math.random() < 0.09;
      var depth = Math.pow(Math.random(), 1.6);          /* 0 far/tiny .. 1 near/bright */
      var ang = Math.random() * Math.PI * 2, spd = PHYS.drift * (0.35 + depth * 1.1) * (reduce ? 0.25 : 1);
      var r = big ? rnd(1.25, 1.5) : rnd(0.55, 0.8);
      var col = pick(STAR_COLORS);                        /* one color drives core + sprite */
      stars.push({ hx: Math.random() * W, hy: Math.random() * H * 0.9,       /* home: drifts slowly */
        ox: 0, oy: 0, vx: 0, vy: 0,                                            /* cursor displacement */
        bx: Math.cos(ang) * spd, by: Math.sin(ang) * spd,                      /* drift velocity */
        x: 0, y: 0, r: r, base: rnd(0.4, 1),
        ph: Math.random() * 6.283, sp: rnd(0.8, 2.6), c: col, big: big, depth: depth,
        spr: spriteFor(col, r, false) });                                      /* round cached sprite */
    }
  }
  function trackPointer() {
    window.addEventListener('pointermove', function (e) {
      mouse.px = mouse.active ? mouse.x : e.clientX; mouse.py = mouse.active ? mouse.y : e.clientY;
      mouse.x = e.clientX; mouse.y = e.clientY; mouse.active = true;
    }, { passive: true });
    window.addEventListener('pointerdown', function (e) {
      mouse.px = mouse.x = e.clientX; mouse.py = mouse.y = e.clientY; mouse.active = true;
    }, { passive: true });
    window.addEventListener('pointerup', function (e) { if (e.pointerType !== 'mouse') { mouse.active = false; mouse.x = mouse.y = -9999; } }, { passive: true });
    window.addEventListener('pointercancel', function () { mouse.active = false; mouse.x = mouse.y = -9999; }, { passive: true });
    document.documentElement.addEventListener('mouseleave', function () { mouse.active = false; mouse.x = mouse.y = -9999; });
    window.addEventListener('blur', function () { mouse.active = false; mouse.x = mouse.y = -9999; });
  }
  function drawStars(t, still, k) {
    bctx.setTransform(DPR, 0, 0, DPR, 0, 0); bctx.clearRect(0, 0, W, H);
    /* v4: cursor halo = one cached sprite blit (was a per-frame gradient) */
    if (mouse.active && haloSprite && QUALITY > 0) {
      var hc = haloSprite.css;
      bctx.drawImage(haloSprite.img, mouse.x - hc / 2, mouse.y - hc / 2, hc, hc);
    }
    var R = PHYS.radius, R2 = R * R, damp = Math.pow(PHYS.damping, k || 1), margin = 20;
    /* how fast the cursor is moving: a quick swipe shoves stars harder */
    var mdx = mouse.x - mouse.px, mdy = mouse.y - mouse.py;
    mouse.speed = mouse.active ? Math.min(2.2, 1 + Math.sqrt(mdx * mdx + mdy * mdy) / 38) : 1;
    mouse.px = mouse.x; mouse.py = mouse.y;
    for (var i = 0; i < stars.length; i++) {
      var s = stars[i];
      if (still) {                                        /* paused: freeze in place */
        s.x = s.hx + s.ox; s.y = s.hy + s.oy;
      } else {
        /* 1. the star floats along its own path, wrapping at the edges */
        s.hx += s.bx * k; s.hy += s.by * k;
        if (s.hx < -margin) s.hx += W + margin * 2; else if (s.hx > W + margin) s.hx -= W + margin * 2;
        if (s.hy < -margin) s.hy += H + margin * 2; else if (s.hy > H + margin) s.hy -= W + margin * 2;
        /* 2. the cursor repels it — like two magnets with the same pole */
        var x0 = s.hx + s.ox, y0 = s.hy + s.oy;
        if (mouse.active) {
          var dx = x0 - mouse.x, dy = y0 - mouse.y, d2 = dx * dx + dy * dy;
          if (d2 < R2) {
            var d = Math.sqrt(d2) || 0.001, fall = 1 - d / R;
            var push = fall * fall * PHYS.strength * (0.55 + s.depth * 0.9) * mouse.speed * 2.1 * k;
            s.vx += (dx / d) * push; s.vy += (dy / d) * push;
          }
        }
        /* 3. it springs back toward its path, with some glide */
        s.vx -= s.ox * PHYS.spring * k; s.vy -= s.oy * PHYS.spring * k;
        s.vx *= damp; s.vy *= damp;
        s.ox += s.vx * k; s.oy += s.vy * k;
        s.x = s.hx + s.ox; s.y = s.hy + s.oy;
      }
      /* 4. draw: v4 blits the cached sprite (round, soft glow); alpha =
         twinkle + energy glow, so pushed stars brighten smoothly */
      var energy = still ? 0 : Math.min(1, Math.sqrt(s.vx * s.vx + s.vy * s.vy) * 0.45);
      var tw = 0.5 + 0.5 * Math.sin(t * 0.001 * s.sp + s.ph);
      var a = still ? s.base * 0.8 : Math.min(1, s.base * tw + energy * 0.55);
      var spr = s.spr, sz = spr.css;
      bctx.globalAlpha = a;
      bctx.drawImage(spr.img, s.x - sz / 2, s.y - sz / 2, sz, sz);  /* DPR-sized sprite at css size = crisp + smooth */
    }
    bctx.globalAlpha = 1;
  }
  function drawShooters(dt) {
    for (var i = shooters.length - 1; i >= 0; i--) {
      var s = shooters[i]; s.x += s.vx * dt; s.y += s.vy * dt; s.life += dt;
      var f = 1 - s.life / s.max;
      if (f <= 0 || s.x < -200 || s.y > H * 0.82) { shooters.splice(i, 1); continue; }
      var len = s.len, mag = Math.sqrt(s.vx * s.vx + s.vy * s.vy), tx = s.x - (s.vx / mag) * len, ty = s.y - (s.vy / mag) * len;
      var g = bctx.createLinearGradient(s.x, s.y, tx, ty);
      g.addColorStop(0, 'rgba(255,255,255,' + (0.95 * f) + ')'); g.addColorStop(0.3, 'rgba(196,181,253,' + (0.5 * f) + ')'); g.addColorStop(1, 'rgba(139,92,246,0)');
      bctx.strokeStyle = g; bctx.lineWidth = 1.6; bctx.lineCap = 'round'; bctx.beginPath(); bctx.moveTo(s.x, s.y); bctx.lineTo(tx, ty); bctx.stroke();
      bctx.globalAlpha = f; bctx.fillStyle = '#fff'; bctx.beginPath(); bctx.arc(s.x, s.y, 1.7, 0, 6.283); bctx.fill(); bctx.globalAlpha = 1;
    }
  }
  function bgFrame(t) {
    bgRaf = requestAnimationFrame(bgFrame);
    if (lastBg && t - lastBg < frameInterval - 1) return;
    var t0 = performance.now();
    var dt = lastBg ? Math.min(4, (t - lastBg) / 16.67) : 1; lastBg = t;
    frames++; fpsN++;                                  /* v3: telemetry */
    if (!fpsT0) fpsT0 = t;
    else if (t - fpsT0 >= 1000) { fps = Math.round(fpsN * 1000 / (t - fpsT0)); fpsT0 = t; fpsN = 0; }
    drawStars(t, false, dt);
    if (t > nextShot && shooters.length < 2) {
      nextShot = t + rnd(2200, 6200);
      var a = rnd(0.35, 0.6);
      shooters.push({ x: rnd(W * 0.25, W * 1.02), y: rnd(-20, H * 0.3), vx: -Math.cos(a) * rnd(6, 9.5), vy: Math.sin(a) * rnd(6, 9.5) * 0.7, life: 0, max: rnd(55, 85), len: rnd(90, 150) });
    }
    drawShooters(dt);
    /* v4: adaptive quality — measure this frame's JS cost and step the
       quality ladder down if we can't keep up (and report it in stats()) */
    costAvg = costAvg ? costAvg * 0.95 + (performance.now() - t0) * 0.05 : (performance.now() - t0);
    if (QUALITY > 0 && frames % 60 === 0) {             /* check once a second */
      if (costAvg > 3 && fps && fps < 40) stepQuality(-1);
    }
  }
  function stepQuality(dir) {
    var q = QUALITY + dir;
    if (q < 0 || q > 2 || q === QUALITY) return QUALITY;
    QUALITY = q;
    buildStars();                                       /* rebuilds with new density/cap */
    buildHaloSprite();
    return QUALITY;
  }
  function startBg() { if (bgRaf || !prefs.bg || reduce || !active || document.hidden) return; lastBg = 0; bgRaf = requestAnimationFrame(bgFrame); }
  function stopBg() { if (bgRaf) { cancelAnimationFrame(bgRaf); bgRaf = 0; } shooters.length = 0; drawStars(0, true, 1); }

  /* ---- click bursts: a star explodes, shards fade into dust ---- */
  function burst(x, y) {
    if (!prefs.bursts || reduce) return;
    flashes.push({ x: x, y: y, t: 0 });
    var n = 15, i;
    for (i = 0; i < n; i++) {
      var a = (i / n) * 6.283 + rnd(-0.25, 0.25), sp = rnd(2.2, 5.4);
      sparks.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, max: rnd(620, 1000), size: rnd(2.2, 4.2), c: pick(SPARK_COLORS), shard: true, split: true });
    }
    if (sparks.length > 420) sparks.splice(0, sparks.length - 420);
    startFx();
  }
  function starPath(x, y, s) {
    fctx.beginPath();
    fctx.moveTo(x, y - s * 1.9); fctx.lineTo(x + s * 0.42, y - s * 0.42); fctx.lineTo(x + s * 1.9, y); fctx.lineTo(x + s * 0.42, y + s * 0.42);
    fctx.lineTo(x, y + s * 1.9); fctx.lineTo(x - s * 0.42, y + s * 0.42); fctx.lineTo(x - s * 1.9, y); fctx.lineTo(x - s * 0.42, y - s * 0.42);
    fctx.closePath(); fctx.fill();
  }
  function fxFrame(t) {
    var dt = lastFx ? Math.min(40, t - lastFx) : 16.67; lastFx = t; var k = dt / 16.67, i;
    fctx.setTransform(DPR, 0, 0, DPR, 0, 0); fctx.clearRect(0, 0, W, H); fctx.globalCompositeOperation = 'lighter';
    for (i = flashes.length - 1; i >= 0; i--) {
      var fl = flashes[i]; fl.t += dt; var p = fl.t / 280;
      if (p >= 1) { flashes.splice(i, 1); continue; }
      var r = 6 + 46 * p, g = fctx.createRadialGradient(fl.x, fl.y, 0, fl.x, fl.y, r);
      g.addColorStop(0, 'rgba(255,255,255,' + (0.85 * (1 - p)) + ')'); g.addColorStop(0.4, 'rgba(196,181,253,' + (0.4 * (1 - p)) + ')'); g.addColorStop(1, 'rgba(139,92,246,0)');
      fctx.fillStyle = g; fctx.beginPath(); fctx.arc(fl.x, fl.y, r, 0, 6.283); fctx.fill();
    }
    var born = [];
    for (i = sparks.length - 1; i >= 0; i--) {
      var s = sparks[i]; s.life += dt;
      var q = s.life / s.max;
      if (q >= 1) { sparks.splice(i, 1); continue; }
      var drag = Math.pow(s.shard ? 0.955 : 0.93, k); s.vx *= drag; s.vy = s.vy * drag + 0.018 * k; s.x += s.vx * k; s.y += s.vy * k;
      if (s.split && q > 0.42) {                      // the shard breaks into tiny pieces that fade out
        s.split = false;
        for (var j = 0; j < 3; j++) { var aa = rnd(0, 6.283), ss = rnd(0.5, 1.7); born.push({ x: s.x, y: s.y, vx: s.vx * 0.3 + Math.cos(aa) * ss, vy: s.vy * 0.3 + Math.sin(aa) * ss, life: 0, max: rnd(380, 640), size: rnd(0.9, 1.6), c: s.c, shard: false, split: false }); }
      }
      var alpha = Math.pow(1 - q, 1.35);
      fctx.globalAlpha = alpha; fctx.fillStyle = s.c;
      if (s.shard) {
        fctx.strokeStyle = s.c; fctx.lineWidth = s.size * 0.5; fctx.beginPath(); fctx.moveTo(s.x - s.vx * 2.2, s.y - s.vy * 2.2); fctx.lineTo(s.x, s.y); fctx.stroke();
        starPath(s.x, s.y, s.size * (1 - q * 0.45));
      } else fctx.fillRect(s.x - s.size / 2, s.y - s.size / 2, s.size, s.size);
    }
    for (i = 0; i < born.length && sparks.length < 520; i++) sparks.push(born[i]);
    fctx.globalAlpha = 1; fctx.globalCompositeOperation = 'source-over';
    if (sparks.length || flashes.length) fxRaf = requestAnimationFrame(fxFrame);
    else { fxRaf = 0; lastFx = 0; fctx.clearRect(0, 0, W, H); }
  }
  function startFx() { if (!fxRaf) { lastFx = 0; fxRaf = requestAnimationFrame(fxFrame); } }

  /* ---- lifecycle ---- */
  function resize() {
    var oldW = W, oldH = H;
    W = window.innerWidth; H = window.innerHeight;
    size(bg); size(fx); drawPlanet(); buildStars();
    buildHaloSprite();                                    /* v4: rebuild cached halo for this size */
    if (oldW && oldH) stars.forEach(function (s) { s.hx *= W / oldW; s.hy *= H / oldH; });
    if (bgRaf) drawStars(performance.now(), false, 1); else drawStars(0, true, 1);
    startBg();
  }
  window.addEventListener('resize', function () { clearTimeout(resizeTimer); resizeTimer = setTimeout(resize, 160); }, { passive: true });
  document.addEventListener('visibilitychange', function () { if (document.hidden) { if (bgRaf) { cancelAnimationFrame(bgRaf); bgRaf = 0; } } else startBg(); });
  window.addEventListener('pointerdown', function (e) { if (e.pointerType === 'mouse' && e.button !== 0) return; burst(e.clientX, e.clientY); }, { passive: true, capture: true });
  trackPointer();
  resize();

  /* ---- v3: self-reporting state ---- */
  function why() {
    if (!bg || !pl || !fx) return 'canvas missing (#stars/#planet/#fx not found)';
    if (!prefs.bg) return 'paused in Settings → "Animated stars & shooting stars" is OFF';
    if (reduce) return 'system prefers-reduced-motion is ON (browser setting)';
    if (document.hidden) return 'tab is hidden — resumes when you look at it';
    if (!bgRaf) return 'animation loop stopped (call StarField.start())';
    return 'animating';
  }
  function stats() {
    return {
      version: '5.0',
      animating: !!bgRaf,
      reason: bgRaf ? 'animating' : why(),
      fps: fps, frames: frames, stars: stars.length,
      quality: ['low', 'medium', 'high'][QUALITY],
      frameCostMs: +costAvg.toFixed(2),
      physics: { radius: PHYS.radius, strength: PHYS.strength, drift: PHYS.drift },
      prefs: { bg: prefs.bg, bursts: prefs.bursts },
      reducedMotion: reduce,
      canvas: { w: W, h: H, dpr: DPR }
    };
  }
  function start() { active = true; startBg(); return stats(); }
  function setQuality(q) {                               /* q: 0 low .. 2 high (or name) */
    if (q === 'low' || q === 'medium' || q === 'high') q = ['low', 'medium', 'high'].indexOf(q);
    q = Math.max(0, Math.min(2, q | 0));
    QUALITY = q;
    buildStars(); buildHaloSprite();
    return stats();
  }

  window.StarField = {                                  /* friendly public alias */
    config: PHYS, stats: stats, why: why, start: start, setQuality: setQuality,
    probe: function () { return SF_FX.probe(); },
    setActive: function (f) { return SF_FX.setActive(f); },
    set: function (n, v) { return SF_FX.set(n, v); },
    get: function (n) { return SF_FX.get(n); }
  };
  try {
    console.log('%c★ Starfall star field v5%c ' + why(),
      'background:#8b5cf6;color:#fff;padding:2px 7px;border-radius:4px;font-weight:700', 'color:#a78bfa');
  } catch (e) {}

  return {
    version: '5.0',
    config: PHYS,
    /* read-only physics probe for tests: aggregate star stats */
    probe: function () {
      var on = 0, moved = 0, maxOff = 0;
      for (var i = 0; i < stars.length; i++) {
        var s = stars[i];
        var off = Math.sqrt(s.ox * s.ox + s.oy * s.oy);
        if (off > 1) { moved++; if (off > maxOff) maxOff = off; }
        on++;
      }
      return { stars: on, moved: moved, maxOffset: Math.round(maxOff), mouse: { x: mouse.x, y: mouse.y, active: mouse.active } };
    },                                    /* tweak from console: SF_FX.config.radius = 250 */
    setActive: function (flag) { active = !!flag; if (active) startBg(); else if (bgRaf) stopBg(); },
    set: function (name, value) {
      prefs[name] = !!value;
      try { localStorage.setItem('sf_fx_v1', JSON.stringify(prefs)); } catch (e) {}
      if (name === 'bg') { if (prefs.bg) startBg(); else if (bgRaf) stopBg(); else drawStars(0, true, 1); }
    },
    get: function (name) { return prefs[name]; },
    stats: stats, why: why, start: start, setQuality: setQuality
  };
})();
function sfSetFx(name, value) { if (SF_FX) SF_FX.set(name, value); }
function sfSyncFxSwitches() {
  var a = $('sw-fx-bg'), b = $('sw-fx-bursts');
  if (a && SF_FX) a.checked = !!SF_FX.get('bg');
  if (b && SF_FX) b.checked = !!SF_FX.get('bursts');
}

/* ============ TAB CLOAK ============ */
var CLOAKS = {
  starfall:{name:'Starfall',icon:'/starfall-logo.png'},
  docs:{name:'Google Docs',icon:'https://ssl.gstatic.com/docs/documents/images/kix-favicon7.ico'},
  drive:{name:'My Drive - Google Drive',icon:'https://ssl.gstatic.com/images/branding/product/1x/drive_2020q4_32dp.png'},
  sheets:{name:'Google Sheets',icon:'https://ssl.gstatic.com/docs/spreadsheets/favicon3.ico'},
  slides:{name:'Google Slides',icon:'https://ssl.gstatic.com/docs/presentations/images/favicon5.ico'},
  gmail:{name:'Inbox - Gmail',icon:'https://ssl.gstatic.com/ui/v1/icons/mail/rfr/gmail.ico'},
  classroom:{name:'Home',icon:'https://ssl.gstatic.com/classroom/favicon.png'},
  search:{name:'Google',icon:'https://www.google.com/favicon.ico'},
  khan:{name:'Khan Academy',icon:'https://www.google.com/s2/favicons?domain=khanacademy.org&sz=64'},
  iready:{name:'i-Ready',icon:'https://www.google.com/s2/favicons?domain=i-ready.com&sz=64'},
  canvas:{name:'Dashboard',icon:'https://www.google.com/s2/favicons?domain=instructure.com&sz=64'},
  wikipedia:{name:'Wikipedia, the free encyclopedia',icon:'https://en.wikipedia.org/static/favicon/wikipedia.ico'},
  quizlet:{name:'Quizlet',icon:'https://www.google.com/s2/favicons?domain=quizlet.com&sz=64'},
  desmos:{name:'Desmos | Graphing Calculator',icon:'https://www.google.com/s2/favicons?domain=desmos.com&sz=64'},
  kahoot:{name:'Kahoot!',icon:'https://www.google.com/s2/favicons?domain=kahoot.com&sz=64'},
  ixl:{name:'IXL | Math, Language Arts, Science',icon:'https://www.google.com/s2/favicons?domain=ixl.com&sz=64'},
  custom:{name:'Docs',icon:'https://ssl.gstatic.com/docs/documents/images/kix-favicon7.ico'}
};
var _cloakedTitle='Starfall', _cloakedIcon=CLOAKS.starfall.icon, _currentCloakKey='starfall', _cloakLock=null, _lastIconSet='';
function applyFaviconNow(){
  document.querySelectorAll('link[rel*="icon"]').forEach(function(l){ if(!l.hasAttribute('data-sf')) l.remove(); });
  if(_cloakedIcon === _lastIconSet) return;
  _lastIconSet = _cloakedIcon;
  var old = document.querySelector('link[data-sf]'); if(old) old.remove();
  var l = document.createElement('link');
  l.rel='icon'; l.type='image/x-icon'; l.setAttribute('data-sf','1');
  l.href = _cloakedIcon + (_cloakedIcon.indexOf('?') === -1 ? '?' : '&') + 'cb=' + Date.now();
  document.head.appendChild(l);
}
function applyCloakNow(){
  if(document.title !== _cloakedTitle){ try{ var d=Object.getOwnPropertyDescriptor(Document.prototype,'title'); if(d && d.set) d.set.call(document,_cloakedTitle); else document.title=_cloakedTitle; }catch(e){ document.title=_cloakedTitle; } }
  applyFaviconNow();
}
function setCloak(k, custom){
  if(k === 'custom'){ _currentCloakKey='custom'; _cloakedTitle=custom||'Docs'; _cloakedIcon=CLOAKS.docs.icon; }
  else { var c=CLOAKS[k]; if(!c) return; _currentCloakKey=k; _cloakedTitle=c.name; _cloakedIcon=c.icon; }
  _lastIconSet='__force__'; applyCloakNow();
  try{ localStorage.setItem('star_cloak',_currentCloakKey); if(_currentCloakKey==='custom') localStorage.setItem('star_cloak_custom',_cloakedTitle); }catch(e){}
}
function startCloakLock(){
  if(_cloakLock) clearInterval(_cloakLock);
  _cloakLock = setInterval(applyCloakNow, 300);
  ['visibilitychange','blur','focus','pageshow'].forEach(function(ev){ window.addEventListener(ev, applyCloakNow, true); document.addEventListener(ev, applyCloakNow, true); });
  var t = document.querySelector('title'); if(!t){ t=document.createElement('title'); document.head.appendChild(t); }
  try{ new MutationObserver(applyCloakNow).observe(t,{childList:true,characterData:true,subtree:true}); }catch(e){}
  try{ new MutationObserver(function(muts){ muts.forEach(function(m){ if(m.addedNodes){ m.addedNodes.forEach(function(n){ if(n.tagName==='LINK' && n.rel && n.rel.indexOf('icon')!==-1 && !n.hasAttribute('data-sf')) n.remove(); }); } }); }).observe(document.head,{childList:true}); }catch(e){}
}
(function installShield(){
  try{ var pd = Object.getOwnPropertyDescriptor(Document.prototype,'title') || Object.getOwnPropertyDescriptor(HTMLDocument.prototype,'title'); if(pd && pd.set && pd.get){ var os=pd.set, og=pd.get; Object.defineProperty(document,'title',{configurable:true,get:function(){return og.call(this);},set:function(v){ if(v===_cloakedTitle){ os.call(this,v); } else {  } }}); } }catch(e){}
  var te = document.querySelector('title');
  if(te && window.MutationObserver){ new MutationObserver(function(){ if(document.title!==_cloakedTitle){ try{ var d=Object.getOwnPropertyDescriptor(Document.prototype,'title'); if(d && d.set) d.set.call(document,_cloakedTitle); }catch(e){} } }).observe(te,{childList:true,characterData:true,subtree:true}); }
  setInterval(function(){ var o=document.querySelector('link[data-sf]'); if(!o || o.href.indexOf(_cloakedIcon.split('?')[0])===-1){ _lastIconSet='__force__'; applyFaviconNow(); } },800);
})();
function initCloak(){
  var saved=null; try{ saved=localStorage.getItem('star_cloak'); }catch(e){}
  var sel=$('cloak-sel');
  if(saved==='custom'){ var custom='Docs'; try{ custom=localStorage.getItem('star_cloak_custom')||'Docs'; }catch(e){} setCloak('custom',custom); if(sel) sel.value='custom'; var cc=$('cloak-custom'); if(cc) cc.style.display='block'; var cl=$('cloak-label'); if(cl) cl.value=custom; }
  else if(saved && CLOAKS[saved]){ setCloak(saved); if(sel) sel.value=saved; }
  else { setCloak('starfall'); if(sel) sel.value='starfall'; }
  startCloakLock();
}
function applyCloak(){ var v=$('cloak-sel').value; if(v==='custom'){ $('cloak-custom').style.display='block'; var val=$('cloak-label').value||'Docs'; setCloak('custom',val); } else { $('cloak-custom').style.display='none'; setCloak(v); } }

/* ============ GATE ============ */
/* ============ TABS ============ */
var currentTab='proxy';
var STARFALL_APP_ROUTES={proxy:'proxy',vault:'games',ai:'ai',chat:'chat',movies:'movies',spotify:'music',shop:'shop',settings:'settings'};
function setAppRoute(route){
  var address=$('app-route-address');
  if(address) address.value='starfall://'+route;
}
var proxyController=null;
var proxyFrame=null;
var proxyInitPromise=null;
var proxyTabs=[{id:1,title:'Home',url:'',isHome:true,frame:null,requestId:0,statusMessage:'',loading:false}];
var activeProxyTabId=1;
var nextProxyTabId=2;
var WEBSITE_SHORTCUTS_KEY='starfall_website_shortcuts';
var SCRAMJET_V2_WORKER_MIGRATION_KEY='starfall_scramjet_v2_worker_migration';

function showProxyStatus(message, visible){
  var status=$('proxy-status');
  if(!status) return;
  status.textContent=message;
  status.style.display=visible?'flex':'none';
}
async function prepareScramjetV2Worker(){
  if(!navigator.serviceWorker) throw new Error('This browser does not support service workers required by the proxy.');
  var registration=await navigator.serviceWorker.getRegistration('/');
  var worker=registration&&(registration.active||registration.waiting||registration.installing);
  if(!worker) return true;
  var scriptUrl=new URL(worker.scriptURL);
  if(scriptUrl.origin!==location.origin||scriptUrl.pathname!=='/sw.js'||scriptUrl.searchParams.get('v')==='2') return true;
  if(sessionStorage.getItem(SCRAMJET_V2_WORKER_MIGRATION_KEY)==='1'){
    throw new Error('The old proxy service worker is still active. Close other Starfall tabs and refresh the page.');
  }
  if(!await registration.unregister()) throw new Error('Could not remove the old proxy service worker. Refresh the page and try again.');
  sessionStorage.setItem(SCRAMJET_V2_WORKER_MIGRATION_KEY,'1');
  location.reload();
  return false;
}
function initializeProxy(){
  if(!proxyInitPromise){
    proxyInitPromise=(async function(){
      if(typeof window.initBootstrap!=='function') throw new Error('Scramjet v2 bootstrap did not load. Refresh Starfall and try again.');
      if(!await prepareScramjetV2Worker()) return false;
      proxyController=await window.initBootstrap();
      if(!proxyController||typeof proxyController.createFrame!=='function') throw new Error('Could not initialize the Scramjet v2 controller.');
      await proxyController.wait();
      try { sessionStorage.removeItem(SCRAMJET_V2_WORKER_MIGRATION_KEY); }
      catch(error) { console.error('[Starfall] Could not clear proxy migration state:',error); }
      return true;
    })().catch(function(error){
      proxyInitPromise=null;
      proxyController=null;
      throw error;
    });
  }
  return proxyInitPromise;
}
function createYoutubeViewTransitionPlugin(){
  if(typeof $scramjetUtils==='undefined'||typeof $scramjetUtils.ManagedPlugin!=='function') throw new Error('The Scramjet v2 plugin API did not load.');
  return new (class extends $scramjetUtils.ManagedPlugin{
    constructor(){ super('skip-view-transitions',[]); }
    install(frame){
      super.install(frame);
      this.tap(frame.hooks.init.post,function(context){
        var hostname=context.client.url.hostname;
        if(hostname==='youtube.com'||hostname.endsWith('.youtube.com')){
          context.client.Proxy('Document.prototype.startViewTransition',{
            apply:function(proxyContext){ proxyContext.call().skipTransition(); }
          });
        }
      });
    }
  })();
}
function createYoutubeConsentSkipPlugin(){
  if(typeof $scramjetUtils==='undefined'||typeof $scramjetUtils.ManagedPlugin!=='function') throw new Error('The Scramjet v2 plugin API did not load.');
  return new (class extends $scramjetUtils.ManagedPlugin{
    constructor(){ super('skip-youtube-consent-wall',[]); }
    install(frame){
      super.install(frame);
      // frame.hooks.fetch.request fires just before the actual transport
      // request goes out, so we can attach a cookie header to the request
      // itself -- including the very first navigation request for the page.
      // That matters because Google renders the "Before you continue to
      // YouTube" consent wall server-side, based on the cookies present when
      // the request was made. Setting document.cookie after the page has
      // already loaded (what we tried before) is too late: the wall's HTML
      // is already baked into the response by then. SOCS=CAI is the same
      // reject-cookie the server's own Tor exit probe already sends (see
      // probeExit() in src/tor-router.js) to skip this wall, so this keeps
      // the behavior consistent between our health checks and real traffic.
      this.tap(frame.hooks.fetch.request,function(context,props){
        var hostname;
        try { hostname=new URL(props.url).hostname; } catch(error){ return; }
        if(hostname==='youtube.com'||hostname.endsWith('.youtube.com')){
          try {
            props.init=props.init||{};
            var headers=new Headers(props.init.headers||{});
            var existingCookie=headers.get('cookie');
            // SOCS skips the EU consent wall; PREF's hl field pins the
            // interface language to English so the exit node's apparent
            // country (which can be anywhere) no longer changes what
            // language the page displays in. Region/recommendations are
            // left alone so they can still adapt to what the user watches.
            var pinnedCookies='SOCS=CAI; PREF=hl=en';
            headers.set('cookie',existingCookie?existingCookie+'; '+pinnedCookies:pinnedCookies);
            props.init.headers=headers;
          } catch(error) {
            console.error('[Starfall] Could not set the YouTube consent-skip cookie header:',error);
          }
        }
      });
    }
  })();
}
function getActiveProxyTab(){
  return proxyTabs.find(function(tab){ return tab.id===activeProxyTabId; })||proxyTabs[0];
}
function renderProxyTabs(){
  var tabs=$('browser-tabs');
  if(!tabs) return;
  var addButton=tabs.querySelector('.browser-tab-add');
  tabs.querySelectorAll('.browser-tab-item').forEach(function(item){ item.remove(); });
  proxyTabs.forEach(function(tab){
    var item=document.createElement('div');
    item.className='browser-tab-item'+(tab.id===activeProxyTabId?' active':'');
    var select=document.createElement('button');
    select.className='browser-tab';
    select.type='button';
    select.setAttribute('role','tab');
    select.setAttribute('aria-selected',tab.id===activeProxyTabId?'true':'false');
    select.title=tab.title;
    select.setAttribute('aria-label',tab.title);
    select.innerHTML='<i data-lucide="'+(tab.isHome?'house':'globe-2')+'"></i><span></span>';
    select.querySelector('span').textContent=tab.title;
    select.addEventListener('click',function(){ activateProxyTab(tab); });
    var close=document.createElement('button');
    close.className='browser-tab-close';
    close.type='button';
    close.title='Close '+tab.title;
    close.setAttribute('aria-label','Close '+tab.title+' tab');
    close.innerHTML='<i data-lucide="x"></i>';
    close.addEventListener('click',function(event){ event.stopPropagation(); closeProxyTab(tab.id); });
    item.append(select,close);
    tabs.insertBefore(item,addButton);
  });
  if(window.lucide && typeof window.lucide.createIcons==='function'){
    window.lucide.createIcons({attrs:{'stroke-width':2,width:18,height:18}});
  }
}
function activateProxyTab(tab,focusHome){
  if(!tab) return;
  activeProxyTabId=tab.id;
  proxyFrame=tab.frame;
  renderProxyTabs();
  var home=$('proxy-home'),wrap=$('proxy-wrap');
  var address=$('proxy-address'),homeAddress=$('proxy-home-address');
  if(address) address.value=tab.isHome?'':tab.url;
  if(homeAddress) homeAddress.value=tab.isHome?'':tab.url;
  if(tab.isHome){
    if(home) home.style.display='';
    if(wrap) wrap.classList.remove('is-open');
    showProxyStatus('',false);
    if(focusHome && homeAddress) homeAddress.focus({preventScroll:true});
    dockSync();
    return;
  }
  if(home) home.style.display='none';
  if(wrap) wrap.classList.add('is-open');
  proxyTabs.forEach(function(item){
    if(item.frame) item.frame.element.style.display=item.id===tab.id?'block':'none';
  });
  showProxyStatus(tab.statusMessage,Boolean(tab.statusMessage));
  dockSync();
}
function createProxyTab(){
  var tab={id:nextProxyTabId++,title:'New Tab',url:'',isHome:true,frame:null,requestId:0,statusMessage:'',loading:false};
  proxyTabs.push(tab);
  activateProxyTab(tab,true);
}
function closeProxyTab(id){
  var index=proxyTabs.findIndex(function(tab){ return tab.id===id; });
  if(index<0) return;
  var tab=proxyTabs[index];
  if(tab.frame && tab.frame.element.parentNode) tab.frame.element.remove();
  proxyTabs.splice(index,1);
  if(!proxyTabs.length){
    var homeTab={id:nextProxyTabId++,title:'Home',url:'',isHome:true,frame:null,requestId:0,statusMessage:'',loading:false};
    proxyTabs.push(homeTab);
  }
  if(activeProxyTabId===id){
    activateProxyTab(proxyTabs[Math.max(0,index-1)]);
  }else{
    renderProxyTabs();
  }
}
function browserTitleForUrl(url){
  try { return new URL(url).hostname.replace(/^www\./i,'')||'Website'; }
catch(e) { return 'Website'; }
}
async function openProxy(value){
  var url,tab=getActiveProxyTab();
  try {
    url=resolveProxyAddress(value);
  } catch(error){
    toast(error instanceof Error?error.message:String(error),'warn');
    return;
  }
  tab.requestId++;
  var requestId=tab.requestId;
  tab.isHome=false;
  tab.url=url;
  tab.title=browserTitleForUrl(url);
  tab.loading=true;
  tab.statusMessage='Starting Starfall Proxy...';
  activateProxyTab(tab);
  showProxyStatus(tab.statusMessage,true);
  try {
    if(!await initializeProxy()) return;
    if(tab.requestId!==requestId) return;
    if(!tab.frame){
      var frameElement=document.createElement('iframe');
      frameElement.id='proxy-frame-'+tab.id;
      frameElement.classList.add('proxy-tab-frame');
      frameElement.setAttribute('allow','autoplay; fullscreen; clipboard-read; clipboard-write');
      frameElement.addEventListener('load',function(){
        tab.loading=false;
        tab.statusMessage='';
        if(tab.id===activeProxyTabId) showProxyStatus('',false);
      });
      if(typeof $scramjetUtils==='undefined'||typeof $scramjetUtils.UrlWatcherPlugin!=='function') throw new Error('The Scramjet v2 URL watcher plugin did not load.');
      var urlWatcher=new $scramjetUtils.UrlWatcherPlugin(function(url){
        tab.url=url;
        tab.title=browserTitleForUrl(url);
        if(tab.id===activeProxyTabId){
          $('proxy-address').value=url;
          var homeAddress=$('proxy-home-address');
          if(homeAddress) homeAddress.value=url;
        }
        renderProxyTabs();
      });
      tab.frame=proxyController.createFrame(frameElement,{plugins:[urlWatcher,createYoutubeViewTransitionPlugin(),createYoutubeConsentSkipPlugin()]});
      $('proxy-wrap').appendChild(tab.frame.element);
    }
    tab.frame.element.style.display=tab.id===activeProxyTabId?'block':'none';
    proxyFrame=tab.id===activeProxyTabId?tab.frame:proxyFrame;
    tab.frame.go(url);
    tab.statusMessage='Loading '+url+'...';
    if(tab.id===activeProxyTabId) showProxyStatus(tab.statusMessage,true);
  } catch(error){
    console.error('[Starfall] Could not start proxy:',error);
    var message=error instanceof Error?error.message:String(error);
    tab.loading=false;
    tab.statusMessage='Could not start the proxy: '+message;
    if(tab.id===activeProxyTabId) showProxyStatus(tab.statusMessage,true);
  }
}
function submitProxyAddress(event){
  event.preventDefault();
  var input=$('proxy-address');
  if(input) openProxy(input.value);
}
function submitHomeProxyAddress(event){
  event.preventDefault();
  var input=$('proxy-home-address');
  if(input) openProxy(input.value);
}
function proxyHome(){
  var tab=getActiveProxyTab();
  tab.isHome=true;
  tab.url='';
  tab.title='Home';
  tab.statusMessage='';
  tab.loading=false;
  activateProxyTab(tab);
}
function openAddWebsiteShortcut(){
  var name=$('shortcut-name'),url=$('shortcut-url'),error=$('shortcut-error');
  if(name) name.value='';
  if(url) url.value='';
  if(error) error.textContent='';
  openModal('modal-add-shortcut');
  if(name) name.focus({preventScroll:true});
}
function saveWebsiteShortcut(event){
  if(event) event.preventDefault();
  var nameInput=$('shortcut-name'),urlInput=$('shortcut-url'),error=$('shortcut-error');
  var name=nameInput?nameInput.value.trim():'',rawUrl=urlInput?urlInput.value.trim():'';
  if(!name||!rawUrl){
    if(error) error.textContent='Enter both a name and a website address.';
    return;
  }
  var url;
  try{
    url=new URL(rawUrl);
    if(!['http:','https:'].includes(url.protocol)||url.username||url.password) throw new Error('Use a valid http or https website address.');
  }catch(e){
    if(error) error.textContent=e instanceof Error?e.message:'Enter a valid website address.';
    return;
  }
  var shortcuts=[];
  try{
    shortcuts=JSON.parse(localStorage.getItem(WEBSITE_SHORTCUTS_KEY)||'[]');
    if(!Array.isArray(shortcuts)) throw new Error('Saved shortcuts are invalid.');
  }catch(e){
    console.error('[Starfall] Could not read website shortcuts:',e);
    if(error) error.textContent='Could not read saved shortcuts. Please refresh and try again.';
    return;
  }
  if(shortcuts.some(function(shortcut){ return shortcut.url===url.href; })){
    if(error) error.textContent='That website shortcut already exists.';
    return;
  }
  shortcuts.push({name:name,url:url.href});
  try{
    localStorage.setItem(WEBSITE_SHORTCUTS_KEY,JSON.stringify(shortcuts));
  }catch(e){
    console.error('[Starfall] Could not save website shortcut:',e);
    if(error) error.textContent='Could not save this shortcut in browser storage.';
    return;
  }
  renderWebsiteShortcuts();
  closeModal('modal-add-shortcut');
}
function renderWebsiteShortcuts(){
  var container=$('custom-shortcuts');
  if(!container) return;
  var shortcuts=[];
  try{
    shortcuts=JSON.parse(localStorage.getItem(WEBSITE_SHORTCUTS_KEY)||'[]');
    if(!Array.isArray(shortcuts)) throw new Error('Saved shortcuts are invalid.');
  }catch(e){
    console.error('[Starfall] Could not load website shortcuts:',e);
    toast('Could not load saved website shortcuts.','warn');
    return;
  }
  container.replaceChildren();
  shortcuts.forEach(function(shortcut,index){
    if(!shortcut||typeof shortcut.name!=='string'||typeof shortcut.url!=='string') return;
    var wrap=document.createElement('div');
    wrap.className='custom-shortcut-wrap';
    var button=document.createElement('button');
    button.className='proxy-shortcut';
    button.type='button';
    button.title='Open '+shortcut.name;
    button.innerHTML='<span class="proxy-shortcut-icon"></span><span></span>';
    sfShortcutIcon(button.querySelector('.proxy-shortcut-icon'),shortcut);
    button.querySelector('span:last-child').textContent=shortcut.name;
    button.addEventListener('click',function(){ openProxy(shortcut.url); });
    var remove=document.createElement('button');
    remove.className='custom-shortcut-remove';
    remove.type='button';
    remove.title='Remove '+shortcut.name;
    remove.setAttribute('aria-label','Remove '+shortcut.name+' shortcut');
    remove.innerHTML='<i data-lucide="x"></i>';
    remove.addEventListener('click',function(){ removeWebsiteShortcut(index); });
    wrap.append(button,remove);
    container.appendChild(wrap);
  });
  if(window.lucide&&typeof window.lucide.createIcons==='function'){
    window.lucide.createIcons({attrs:{'stroke-width':2,width:18,height:18}});
  }
}
function removeWebsiteShortcut(index){
  var shortcuts;
  try{
    shortcuts=JSON.parse(localStorage.getItem(WEBSITE_SHORTCUTS_KEY)||'[]');
    if(!Array.isArray(shortcuts)||index<0||index>=shortcuts.length) throw new Error('Saved shortcut index is invalid.');
    shortcuts.splice(index,1);
    localStorage.setItem(WEBSITE_SHORTCUTS_KEY,JSON.stringify(shortcuts));
  }catch(e){
    console.error('[Starfall] Could not remove website shortcut:',e);
    toast('Could not remove this website shortcut.','warn');
    return;
  }
  renderWebsiteShortcuts();
}
function loadProxyTab(){
  var input=$('proxy-address');
  if(input) input.focus({preventScroll:true});
}
function reloadProxy(){
  var tab=getActiveProxyTab();
  if(tab.frame) tab.frame.reload();
  else if(tab.url) openProxy(tab.url);
  else{
    var input=$('proxy-address');
    if(input) input.focus({preventScroll:true});
  }
}
function proxyBack(){ if(proxyFrame) proxyFrame.back(); }
function proxyForward(){ if(proxyFrame) proxyFrame.forward(); }
window.submitProxyAddress=submitProxyAddress;
window.submitHomeProxyAddress=submitHomeProxyAddress;
window.prepareProxy=initializeProxy;
window.proxyHome=proxyHome;
window.createProxyTab=createProxyTab;
window.closeProxyTab=closeProxyTab;
window.openAddWebsiteShortcut=openAddWebsiteShortcut;
window.saveWebsiteShortcut=saveWebsiteShortcut;
window.renderWebsiteShortcuts=renderWebsiteShortcuts;
window.proxyBack=proxyBack;
window.proxyForward=proxyForward;
window.reloadProxy=reloadProxy;
renderProxyTabs();
renderWebsiteShortcuts();
function proxyEnterFs(){
  $('app').classList.add('pfs-on');
  document.body.classList.add('pfs-active');
  var wrap = document.querySelector('#proxy .proxy-wrap');
  if(wrap && wrap.requestFullscreen){
    wrap.requestFullscreen().catch(function(e){ console.warn('fullscreen failed:', e); });
  }
}
function proxyExitFs(){
  $('app').classList.remove('pfs-on');
  document.body.classList.remove('pfs-active');
  if(document.fullscreenElement && document.exitFullscreen){
    document.exitFullscreen().catch(function(){});
  }
}
['fullscreenchange','webkitfullscreenchange'].forEach(function(ev){
  document.addEventListener(ev, function(){
    var fsEl = document.fullscreenElement || document.webkitFullscreenElement;
    if(!fsEl){
      $('app').classList.remove('pfs-on');
      document.body.classList.remove('pfs-active');
    }
  });
});

function panic(){ var url=$('panic-url').value||'https://classroom.google.com'; location.replace(url); }
document.addEventListener('keydown',function(e){
  var _t=e.target, _typing=!!_t && (_t.tagName==='INPUT' || _t.tagName==='TEXTAREA' || _t.isContentEditable);
  if((e.key==='`' || e.key==='~') && !_typing){ e.preventDefault(); panic(); }
  if(e.altKey && e.key.toLowerCase()==='c'){ e.preventDefault(); setCloak('classroom'); var s=$('cloak-sel'); if(s) s.value='classroom'; }
  if(e.key==='Escape'){
    if(document.body.classList.contains('pfs-active')) proxyExitFs();
    ['modal-ban','modal-newgrp','modal-mnggrp','gif-modal','img-view','modal-addgame','profile-modal','modal-timeout'].forEach(function(id){ var el=$(id); if(el) el.style.display='none'; });
    closeMsgDropdown();
  }
});

/* ============ GAME VAULT ============ */
var games=[], GAMES_KEY='starfall_games_v12';
var GTA_GAME_URL='https://v.clearfieldswimming.com/';
var GTA_GAME_IMAGE='/gta-v-cover.svg';
var SUBWAY_SURFERS_IMAGE='https://p7.hiclipart.com/preview/416/401/159/subway-surfers-smash-champs-android-kiloo-subway-surfer.jpg';
var SUBWAY_SURFERS_FALLBACK='/subway-surfers.jpg';
var DEFAULT_GAMES = [
  {name:'GTA V',url:GTA_GAME_URL,img:GTA_GAME_IMAGE,cat:'Action',openNewTab:true},
  {name:"Minecraft",url:"https://nite.games/embed/minecraft",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Minecraft.webp"},
  {name:"Cuphead",url:"https://nite.games/embed/cuphead",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Cuphead.webp"},
  {name:"Hollow Knight",url:"https://nite.games/embed/hollow-knight",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Hollow%20Knight.webp"},
  {name:"Five Nights at Freddy's",url:"https://nite.games/embed/fnaf",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Five%20Nights%20at%20Freddy's.webp"},
  {name:"COD Zombies",url:"https://nite.games/embed/cod-zombies",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/COD%20Zombies.webp"},
  {name:"Granny",url:"https://nite.games/embed/granny",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Granny.webp"},
  {name:"ULTRAKILL",url:"https://nite.games/embed/ultrakill",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/ULTRAKILL.webp"},
  {name:"Plants vs. Zombies",url:"https://nite.games/embed/plants-vs-zombies",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Plants%20vs.%20Zombies.webp"},
  {name:"Deltarune",url:"https://nite.games/embed/deltarune",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Deltarune.webp"},
  {name:"Hole.io",url:"https://nite.games/embed/hole-io",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Hole.io.webp"},
  {name:"Raft",url:"https://nite.games/embed/raft",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Raft.webp"},
  {name:"Squid Game",url:"https://nite.games/embed/squid-game",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Squid%20Game.webp"},
  {name:"Hotline Miami",url:"https://nite.games/embed/hotline-miami",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Hotline%20Miami%20Logo.webp"},
  {name:"Soccer Skills World Cup",url:"https://nite.games/embed/soccer-skills-world-cup",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Soccer%20Skills%20World%20Cup.webp"},
  {name:"Deadshot",url:"https://nite.games/embed/deadshot",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/DeadShot.webp"},
  {name:"Stickman Hook",url:"https://nite.games/embed/stickman-hook",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Stickman%20Hook.webp"},
  {name:"Backrooms",url:"https://nite.games/embed/backrooms",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Backrooms.webp"},
  {name:"Tony Hawk's Pro Skater 4",url:"https://nite.games/embed/tony-hawks-pro-skater-4",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Tony%20Hawk's%20Pro%20Skater%204.webp"},
  {name:"Tanuki Sunset",url:"https://nite.games/embed/tanuki-sunset",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Tanuki%20Sunset.webp"},
  {name:"Sling Drift",url:"https://nite.games/embed/sling-drift",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Sling%20Drift.webp"},
  {name:"Street Fighter II",url:"https://nite.games/embed/street-fighter-2",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Street%20Fighter%202.webp"},
  {name:"Madalin Stunt Cars 3",url:"https://nite.games/embed/madalin-stunt-cars-3",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Madalin%20Stunt%20Cars%203.webp"},
  {name:"Super Hot",url:"https://nite.games/embed/super-hot",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Super%20Hot.webp"},
  {name:"Ev.io",url:"https://nite.games/embed/ev-io",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Ev.io.webp"},
  {name:"Doom 3",url:"https://nite.games/embed/doom-3",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Doom%203.webp"},
  {name:"Candy Crush",url:"https://nite.games/embed/candy-crush",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Candy%20Crush.webp"},
  {name:"Rerun",url:"https://nite.games/embed/rerun",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Rerun.webp"},
  {name:"Worlds Hardest Game",url:"https://nite.games/embed/worlds-hardest-game",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Worlds%20Hard%20Game.webp"},
  {name:"Dinosaur Game",url:"https://nite.games/embed/dinosaur-game",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Dinosaur%20Game.webp"},
  {name:"Earn to Die",url:"https://nite.games/embed/earn-to-die",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Earn%20to%20Die.webp"},
  {name:"Kick the Buddy 2",url:"https://nite.games/embed/kick-the-buddy-2",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Kick%20the%20Buddy.webp"},
  {name:"Raft Life",url:"https://nite.games/embed/raft-life",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Raft%20Life.webp"},
  {name:"Red Ball 4",url:"https://nite.games/embed/red-ball-4",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Red%20Ball%204.webp"},
  {name:"My Friend Pedro",url:"https://nite.games/embed/my-friend-pedro",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/My%20Friend%20Pedro.webp"},
  {name:"Kour",url:"https://nite.games/embed/kour",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Kour.webp"},
  {name:"Brain Test Tricky Puzzles",url:"https://nite.games/embed/brain-test-tricky-puzzles",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Brain%20Test%20Tricky%20Puzzles.webp"},
  {name:"Adventure Capitalist",url:"https://nite.games/embed/adventure-capitalist",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Adventure%20Capitalist.webp"},
  {name:"Super Mario Bros",url:"https://nite.games/embed/super-mario",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Super%20Mario.webp"},
  {name:"Tomb of the Mask",url:"https://nite.games/embed/tomb-of-the-mask",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Tomb%20of%20the%20Mask.webp"},
  {name:"Rocket Soccer Derby",url:"https://nite.games/embed/rocket-soccer-derby",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Rocket%20Soccer%20Derby.webp"},
  {name:"Undertale",url:"https://nite.games/embed/undertale",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Undertale.webp"},
  {name:"Hills of Steel",url:"https://nite.games/embed/hills-of-steel",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Hills%20of%20Steel.webp"},
  {name:"Wolfenstein 3D",url:"https://nite.games/embed/wolfenstein-3d",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Wolfenstein%203D.webp"},
  {name:"Resident Evil 3",url:"https://nite.games/embed/resident-evil-3",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Resident%20Evil%203.webp"},
  {name:"8 Ball Pool",url:"https://nite.games/embed/8-ball-pool",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/8%20Ball%20Pool.webp"},
  {name:"Burnout Drift",url:"https://nite.games/embed/burnout-drift",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Burnout%20Drive.webp"},
  {name:"Snowball.io",url:"https://nite.games/embed/snowball-io",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Snowball.io.webp"},
  {name:"Champion Island",url:"https://nite.games/embed/champion-island",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Champion%20Island.webp"},
  {name:"Escape Road",url:"https://nite.games/embed/escape-road",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Escape%20Road.webp"},
  {name:"Sharkosaurus Rampage",url:"https://nite.games/embed/sharkosaurus-rampage",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Sharoksaurus%20Rampage.webp"},
  {name:"Spyro Adventure",url:"https://nite.games/embed/spyro-adventure",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Spyro%20Adventure.webp"},
  {name:"Master Chess",url:"https://nite.games/embed/master-chess",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Master%20Chess.webp"},
  {name:"Spaceship Color",url:"https://nite.games/embed/spaceship-color",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Spaceship%20Color.webp"},
  {name:"007 Everything or Nothing",url:"https://nite.games/embed/007-everything-or-nothing",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/007%20Everything%20or%20Nothing.webp"},
  {name:"Water Sort",url:"https://nite.games/embed/water-sort",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Water%20Sort.webp"},
  {name:"Fears to Fathom",url:"https://nite.games/embed/fears-to-fathom",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Fears%20to%20Fathom.webp"},
  {name:"Funny Shooter 2",url:"https://nite.games/embed/funny-shooter-2",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Funny%20Shooter.webp"},
  {name:"Getaway Shootout",url:"https://nite.games/embed/getaway-shootout",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Getaway%20Shootout.webp"},
  {name:"DreadHead Parkour",url:"https://nite.games/embed/dreadhead-parkour",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/DreadHead%20Parkour.webp"},
  {name:"Stunt Bike Extreme",url:"https://nite.games/embed/stunt-bike-extreme",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Stunt%20Bike%20Extreme.webp"},
  {name:"Battle Golf",url:"https://nite.games/embed/battle-golf",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Battle%20Golf.webp"},
  {name:"Elastic Man",url:"https://nite.games/embed/elastic-man",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Elastic%20Man.webp"},
  {name:"Mr Bullet",url:"https://nite.games/embed/mr-bullet",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Mr%20Bullet.webp"},
  {name:"Bloxorz",url:"https://nite.games/embed/bloxorz",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Bloxorz.webp"},
  {name:"Recoil",url:"https://nite.games/embed/recoil",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Recoil.webp"},
  {name:"Hotline Vice City",url:"https://nite.games/embed/hotline-vice-city",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Hotline%20Vice%20City.webp"},
  {name:"Golfinity",url:"https://nite.games/embed/golfinity",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Golfinity.webp"},
  {name:"Rumble Rush",url:"https://nite.games/embed/rumble-rush",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Rumble%20Rush.webp"},
  {name:"Zombie Rush",url:"https://nite.games/embed/zombie-rush",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Zombie%20Rush.webp"},
  {name:"Bigshot Boxing",url:"https://nite.games/embed/bigshot-boxing",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Big%20Shot%20Boxing.webp"},
  {name:"Rainbow Obby",url:"https://nite.games/embed/rainbow-obby",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Rainbow%20Obby.webp"},
  {name:"Paint Strike",url:"https://nite.games/embed/paint-strike",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Paint%20Strike.webp"},
  {name:"Slow Roads",url:"https://nite.games/embed/slow-roads",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Slow%20Roads.webp"},
  {name:"Block Blast",url:"https://nite.games/embed/block-blast",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Block%20Blast.webp"},
  {name:"Bowling Stars",url:"https://nite.games/embed/bowling-stars",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Bowling%20Stars.webp"},
  {name:"Hangman",url:"https://nite.games/embed/hangman",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Hangman.webp"},
  {name:"Crazy Cars",url:"https://nite.games/embed/crazy-cars",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Crazy%20Cars.webp"},
  {name:"Bejeweled",url:"https://nite.games/embed/bejeweled",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Bejewled.webp"},
  {name:"A Small World Cup",url:"https://nite.games/embed/small-world-cup",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/A%20Small%20World%20Cup.webp"},
  {name:"Amaze",url:"https://nite.games/embed/amaze",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Amaze.webp"},
  {name:"Swingo",url:"https://nite.games/embed/swingo",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Swingo.webp"},
  {name:"Perfect Slices",url:"https://nite.games/embed/perfect-slices",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Perfect%20Slice.webp"},
  {name:"Fast and Wild in the Sky",url:"https://nite.games/embed/fast-and-wild-in-the-sky",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Fast%20and%20Wild%20in%20the%20Sky.webp"},
  {name:"Survival Race",url:"https://nite.games/embed/survival-race",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Survival%20Race.webp"},
  {name:"Learn to Fly 2",url:"https://nite.games/embed/learn-to-fly-2",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Learn%202%20Fly%202.webp"},
  {name:"Pong",url:"https://nite.games/embed/pong",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Pong.webp"},
  {name:"Cluster Rush",url:"https://nite.games/embed/cluster-rush",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Cluster%20Rush.webp"},
  {name:"Match 3D",url:"https://nite.games/embed/match-3d",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Match%203D.webp"},
  {name:"Ping Pong Go",url:"https://nite.games/embed/ping-pong-go",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Ping%20Pong%20Go.webp"},
  {name:"99 Balls",url:"https://nite.games/embed/99-balls",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Ball%20Blast.webp"},
  {name:"Unicycle Hero",url:"https://nite.games/embed/unicycle-hero",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Unicycle%20Hero.webp"},
  {name:"Marble Run",url:"https://nite.games/embed/marble-run",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Marble%20Run.webp"},
  {name:"FIFA 2007",url:"https://nite.games/embed/fifa-2007",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/fifa-2007.webp"},
  {name:"Tap Climb",url:"https://nite.games/embed/tap-climb",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Tap%20Climb.webp"},
  {name:"Dunk Brush",url:"https://nite.games/embed/dunk-brush",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Dunk%20Brush.webp"},
  {name:"Super Mario 64",url:"https://nite.games/embed/super-mario-64",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Super%20Mario%2064.webp"},
  {name:"Jetpack Joyride",url:"https://nite.games/embed/jetpack-joyride",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Jet%20Pack%20Joyride.webp"},
  {name:"Temple Run 2",url:"https://nite.games/embed/temple-run-2",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Temple%20Run%202.webp"},
  {name:"Draw Climber",url:"https://nite.games/embed/draw-climber",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Draw%20Climber.webp"},
  {name:"Emulator",url:"https://nite.games/embed/emulator",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Emulator.webp"},
  {name:"Drivey",url:"https://nite.games/embed/drivey",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Drivey.webp"},
  {name:"Striker Dummies",url:"https://nite.games/embed/striker-dummies",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Striker%20Dummies.webp"},
  {name:"Ultimate Mortal Kombat 3",url:"https://nite.games/embed/ultimate-mortal-kombat-3",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Ultimate%20Mortal%20Kombat%203.webp"},
  {name:"Flip Runner",url:"https://nite.games/embed/flip-runner",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Flip%20Runner.webp"},
  {name:"Simon Says",url:"https://nite.games/embed/simon-says",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Simon%20Says.webp"},
  {name:"Cuphead: Brothers in Arms",url:"https://nite.games/embed/cuphead-brothers-in-arms",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Cuphead%20Brothers%20in%20Arms.webp"},
  {name:"Google Baseball",url:"https://nite.games/embed/google-baseball",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Google%20Baseball.webp"},
  {name:"Stack",url:"https://nite.games/embed/stack",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Stack.webp"},
  {name:"Retro Highway",url:"https://nite.games/embed/retro-highway",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Retro%20Highway.webp"},
  {name:"Buckshot Roulette",url:"https://nite.games/embed/buckshot-roulette",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Buckshot%20Roulette.webp"},
  {name:"Core Ball",url:"https://nite.games/embed/core-ball",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/CoreBall.webp"},
  {name:"Bendy and the Ink Machine",url:"https://nite.games/embed/bendy-and-the-ink-machine",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Bendy%20and%20the%20Ink%20Machine.webp"},
  {name:"Five Night's at Freddy's Sister Location",url:"https://nite.games/embed/five-nights-at-freddys-sister-location",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Five%20Night's%20at%20Freddy's%20Sister%20Location.webp"},
  {name:"Street Fighter Alpha 3",url:"https://nite.games/embed/street-fighter-alpha-3",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Street%20Fighter%20Alpha%203.webp"},
  {name:"Stick Golf",url:"https://nite.games/embed/stick-golf",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Stick%20Golf.webp"},
  {name:"Candy Jump",url:"https://nite.games/embed/candy-jump",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Candy%20Jump.webp"},
  {name:"Get on Top",url:"https://nite.games/embed/get-on-top",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Get%20on%20Top.webp"},
  {name:"Huggy Wuggy Shooter",url:"https://nite.games/embed/huggy-wuggy-shooter",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Huggy%20Wuggy%20Shooter.webp"},
  {name:"Hazmob FPS",url:"https://nite.games/embed/hazmob-fps",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Hazmob%20FPS.webp"},
  {name:"2v2.io",url:"https://nite.games/embed/2v2-io",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/2v2.io.webp"},
  {name:"Hover Racer Drive",url:"https://nite.games/embed/hover-racer-drive",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Hover%20Racer%20Drive.webp"},
  {name:"Drive Beyond Horizons",url:"https://nite.games/embed/drive-beyond-horizons",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Drive%20Beyond%20Horizons.webp"},
  {name:"Penalty Shooters 2",url:"https://nite.games/embed/penalty-shooters-2",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Penalty%20Shooters%202.webp"},
  {name:"A Dark Room",url:"https://nite.games/embed/a-dark-room",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/A%20Dark%20Room.webp"},
  {name:"Wild Hunting",url:"https://nite.games/embed/wild-hunting",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Wild%20Hunting.webp"},
  {name:"Warstrike",url:"https://nite.games/embed/warstrike",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Warstrike.webp"},
  {name:"Drift Arena",url:"https://nite.games/embed/drift-arena",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Drift%20Arena.webp"},
  {name:"Spider Dude Parkour",url:"https://nite.games/embed/spider-dude-parkour",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Spider%20Dude%20Parkour.webp"},
  {name:"Space Waves",url:"https://nite.games/embed/space-waves",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Space%20Waves.webp"},
  {name:"Lego Star Wars",url:"https://nite.games/embed/lego-star-wars",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/lego-star-wars.webp"},
  {name:"Combat Online",url:"https://nite.games/embed/combat-online",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Combat%20Online.webp"},
  {name:"Half Life",url:"https://nite.games/embed/half-life",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Half%20Life.webp"},
  {name:"Superbike Hero",url:"https://nite.games/embed/superbike-hero",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Superbike%20Hero.webp"},
  {name:"Murder",url:"https://nite.games/embed/murder",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Murder.webp"},
  {name:"Super MX - The Champion",url:"https://nite.games/embed/super-mx-the-champion",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Super%20MX%20-%20The%20Champion.webp"},
  {name:"Blockpost",url:"https://nite.games/embed/blockpost",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Blockpost.webp"},
  {name:"Football Legends",url:"https://nite.games/embed/football-legends",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Football%20Legends.webp"},
  {name:"Infinite Craft",url:"https://nite.games/embed/infinite-craft",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Infinite%20Craft.webp"},
  {name:"Geometry Dash Subzero",url:"https://nite.games/embed/geometry-dash-subzero",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Geometry%20Dash%20Subzero.webp"},
  {name:"Super Star Car",url:"https://nite.games/embed/super-star-car",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Super%20Star%20Car.webp"},
  {name:"Extreme Flip",url:"https://nite.games/embed/extreme-flip",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Extreme%20Flip.webp"},
  {name:"Magic Tiles",url:"https://nite.games/embed/magic-tiles",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Magic%20Tiles.webp"},
  {name:"Karate Fighter",url:"https://nite.games/embed/karate-fighter",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Karate%20Fighter.webp"},
  {name:"Rooftop Run",url:"https://nite.games/embed/rooftop-run",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Rooftop%20Run.webp"},
  {name:"Growden",url:"https://nite.games/embed/growden",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Growden.webp"},
  {name:"Demolition Derby Crash Racing",url:"https://nite.games/embed/demolition-derby-crash-racing",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Demolition%20Derby%20Crash%20Racing.webp"},
  {name:"Vampire Survivors",url:"https://nite.games/embed/vampire-survivors",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Vampire%20Survivors.webp"},
  {name:"The Sims 2 Original",url:"https://nite.games/embed/the-sims-2-original",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/the-sims-2-original.webp"},
  {name:"Escaping the Prison",url:"https://nite.games/embed/escaping-the-prison",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/escaping-the-prison.webp"},
  {name:"Winter Clash 3D",url:"https://nite.games/embed/winter-clash-3d",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Winter%20Clash%203D.webp"},
  {name:"The Racing Crew",url:"https://nite.games/embed/the-racing-crew",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/The%20Racing%20Crew.webp"},
  {name:"Station Meltdown",url:"https://nite.games/embed/station-meltdown",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Station%20Meltdown.webp"},
  {name:"Real Cars in City",url:"https://nite.games/embed/real-cars-in-city",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Real%20Cars%20in%20City.webp"},
  {name:"Overtide",url:"https://nite.games/embed/overtide",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Overtide.webp"},
  {name:"Slenderman: The 8 Pages",url:"https://nite.games/embed/slenderman-8-pages",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Slenderman%208%20Pages.webp"},
  {name:"Ragdoll Hit",url:"https://nite.games/embed/ragdoll-hit",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Ragdoll%20Hit.webp"},
  {name:"Station Saturn",url:"https://nite.games/embed/station-saturn",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Station%20Saturn.webp"},
  {name:"UNO",url:"https://nite.games/embed/uno",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/UNO.webp"},
  {name:"Stick Fighter",url:"https://nite.games/embed/stick-fighter",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Stick%20Fighter.webp"},
  {name:"Stickman Bike",url:"https://nite.games/embed/stickman-bike",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Stickman%20Bike.webp"},
  {name:"Capybara Clicker",url:"https://nite.games/embed/capybara-clicker",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Capybara%20Clicker.webp"},
  {name:"Burnout Extreme Drift 2",url:"https://nite.games/embed/burnout-extreme-drift-2",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Burnout%20Extreme%20Drift%202.webp"},
  {name:"Solar Smash",url:"https://nite.games/embed/solar-smash",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/solar-smash.webp"},
  {name:"Iron Snout",url:"https://nite.games/embed/iron-snout",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Iron%20Snout.webp"},
  {name:"Veck",url:"https://nite.games/embed/veck",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/veck.webp"},
  {name:"Idle Mining Empire",url:"https://nite.games/embed/idle-mining-empire",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Idle%20Mining%20Empire.webp"},
  {name:"Fleeing the Complex",url:"https://nite.games/embed/fleeing-the-complex",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/fleeing-the-complex.webp"},
  {name:"Going Balls",url:"https://nite.games/embed/going-balls",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/going-balls.webp"},
  {name:"Hill Climb Racing",url:"https://nite.games/embed/hill-climb-racing",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/hill-climb-racing.webp"},
  {name:"Parkour Race 3D",url:"https://nite.games/embed/parkour-race-3d",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Parkour%20Race%203D.webp"},
  {name:"Grand Prix Hero",url:"https://nite.games/embed/grand-prix-hero",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Grand%20Prix%20Hero.webp"},
  {name:"Red Rush",url:"https://nite.games/embed/red-rush",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Red%20Rush.webp"},
  {name:"Gunspin",url:"https://nite.games/embed/gunspin",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/gunspin.webp"},
  {name:"Batman Begins",url:"https://nite.games/embed/batman-begins",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Batman%20Begins.webp"},
  {name:"Super Liquid Soccer",url:"https://nite.games/embed/super-liquid-soccer",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Super%20Liquid%20Soccer.webp"},
  {name:"GeoGuessr",url:"https://nite.games/embed/geoguessr",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/GeoGuessr.webp"},
  {name:"Thumb Fighter",url:"https://nite.games/embed/thumb-fighter",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Thumb%20Fighter.webp"},
  {name:"Pako Highway",url:"https://nite.games/embed/pako-highway",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Pako%20Highway.webp"},
  {name:"Fire Boy and Water Girl",url:"https://nite.games/embed/fire-boy-and-water-girl",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/fire-boy-and-water-girl.webp"},
  {name:"Cut the Rope",url:"https://nite.games/embed/cut-the-rope",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Cut%20the%20Rope.webp"},
  {name:"Quake",url:"https://nite.games/embed/quake",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Quake.webp"},
  {name:"Speed Boat Extreme Race",url:"https://nite.games/embed/speed-boat-extreme-race",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Speed%20Boat%20Extreme%20Race.webp"},
  {name:"OG COD Zombies",url:"https://nite.games/embed/og-cod-zombies",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/COD%20Zombies.webp"},
  {name:"Sketchbook",url:"https://nite.games/embed/sketchbook",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Sketchbook.webp"},
  {name:"Stackball",url:"https://nite.games/embed/stackball",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Stackball.webp"},
  {name:"Choir",url:"https://nite.games/embed/choir",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/choir.webp"},
  {name:"Cat Gunner: Super Zombie Shoot",url:"https://nite.games/embed/cat-gunner-super-zombie-shoot",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Cat%20Gunner%20Super%20Zombie%20Shoot.webp"},
  {name:"Under the Red Sky",url:"https://nite.games/embed/under-the-red-sky",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/under-the-red-sky.webp"},
  {name:"Archery World Tour",url:"https://nite.games/embed/archery-world-tour",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Archery%20World%20Tour.webp"},
  {name:"Slice Master",url:"https://nite.games/embed/slice-master",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Slice%20Master.webp"},
  {name:"Speed Shooter",url:"https://nite.games/embed/speed-shooter",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Speed%20Shooter.webp"},
  {name:"Bullet Bros",url:"https://nite.games/embed/bullet-bros",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Bullet%20Bros.webp"},
  {name:"10 Minutes till Dawn",url:"https://nite.games/embed/10-minutes-till-dawn",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/10-minutes-till-dawn.webp"},
  {name:"Breaking the Bank",url:"https://nite.games/embed/breaking-the-bank",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/breaking-the-bank.webp"},
  {name:"Quake 3",url:"https://nite.games/embed/quake-3",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Quake%203.webp"},
  {name:"Helix Jump",url:"https://nite.games/embed/helix-jump",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Helix%20Jump.webp"},
  {name:"Monster Tracks",url:"https://nite.games/embed/monster-tracks",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/monster-tracks.webp"},
  {name:"Dungeon Warrior",url:"https://nite.games/embed/dungeon-warrior",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Dungeon%20Warrior.webp"},
  {name:"Karlson",url:"https://nite.games/embed/karlson",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Karlson.webp"},
  {name:"Flip Bros",url:"https://nite.games/embed/flip-bros",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Flip%20Bros.webp"},
  {name:"Narrow One",url:"https://nite.games/embed/narrow-one",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Narrow%20One.webp"},
  {name:"Maze Path of Light",url:"https://nite.games/embed/maze-path-of-light",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Maze%20Path%20of%20Light.webp"},
  {name:"Zombie Outbreak Arena",url:"https://nite.games/embed/zombie-outbreak-arena",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Zombie%20Outbreak%20Arena.webp"},
  {name:"Shortcut Race",url:"https://nite.games/embed/shortcut-race",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Shortcut%20Race.webp"},
  {name:"Blumgi Ball",url:"https://nite.games/embed/blumgi-ball",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Blumgi%20Ball.webp"},
  {name:"Aimlab: Shooting Range",url:"https://nite.games/embed/aimlab-shooting-range",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Aimlab%20Shooting%20Range.webp"},
  {name:"Horse Riding Simulator",url:"https://nite.games/embed/horse-riding-simulator",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Horse%20Riding%20Simulator.webp"},
  {name:"Plane Chase",url:"https://nite.games/embed/plane-chase",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/plane-chase.webp"},
  {name:"Idle Ants",url:"https://nite.games/embed/idle-ants",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Idle%20Ants.webp"},
  {name:"Parkour Block 5",url:"https://nite.games/embed/parkour-block-5",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Parkour%20Block%205.webp"},
  {name:"Air Hockey Championship Deluxe",url:"https://nite.games/embed/air-hockey-championship-deluxe",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Air%20Hockey%20Championship%20Deluxe.webp"},
  {name:"Gold Digger FRVR",url:"https://nite.games/embed/gold-digger-frvr",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Gold%20Digger%20FRVR.webp"},
  {name:"Idle Hotel Empire",url:"https://nite.games/embed/idle-hotel-empire",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Idle%20Hotel%20Empire.webp"},
  {name:"Diablo",url:"https://nite.games/embed/diablo",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Diablo.webp"},
  {name:"Curve Ball 3D",url:"https://nite.games/embed/curve-ball-3d",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Curve%20Ball%203D.webp"},
  {name:"Paperly: Paper Plane Adventure",url:"https://nite.games/embed/paperly-paper-plane-adventure",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Paperly%20Paper%20Plane%20Adventure.webp"},
  {name:"Build and Crush",url:"https://nite.games/embed/build-and-crush",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Build%20and%20Crush.webp"},
  {name:"Ramp Ship Jumping",url:"https://nite.games/embed/ramp-ship-jumping",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/ramp-ship-jumping.webp"},
  {name:"Stair Race 3D",url:"https://nite.games/embed/stair-race-3d",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Stair%20Race%203D.webp"},
  {name:"Blacktop: Police Chase",url:"https://nite.games/embed/blacktop-police-chase",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/blacktop-police-chase.webp"},
  {name:"Bob the Robber",url:"https://nite.games/embed/bob-the-robber",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/bob-the-robber.webp"},
  {name:"Golf Adventures",url:"https://nite.games/embed/golf-adventures",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Golf%20Adventures.webp"},
  {name:"Snow Road",url:"https://nite.games/embed/snow-road",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Snow%20Road.webp"},
  {name:"Archery with 3D Physics",url:"https://nite.games/embed/archery-with-3d-physics",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Archery%20with%203D%20Physics.webp"},
  {name:"Basket Bros",url:"https://nite.games/embed/basket-bros",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/basket-bros.webp"},
  {name:"Cartoon Moto Stunt",url:"https://nite.games/embed/cartoon-moto-stunt",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/cartoon-moto-stunt.webp"},
  {name:"Big Bad Ape",url:"https://nite.games/embed/big-bad-ape",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Big%20Bad%20Ape.webp"},
  {name:"Happy Room",url:"https://nite.games/embed/happy-room",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Happy%20Room.webp"},
  {name:"Super Tunnel Rush",url:"https://nite.games/embed/super-tunnel-rush",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Super%20Tunnel%20Rush.webp"},
  {name:"Glitch",url:"https://nite.games/embed/glitch",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Glitch.webp"},
  {name:"Halloween Pacman",url:"https://nite.games/embed/halloween-pacman",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Halloween%20Pacman.webp"},
  {name:"Dark Forces",url:"https://nite.games/embed/dark-forces",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/dark-forces.webp"},
  {name:"Handless Millionaire",url:"https://nite.games/embed/handless-millionaire",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Handless%20Millionaire.webp"},
  {name:"Weave Silk",url:"https://nite.games/embed/weave-silk",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Weave%20Silk.webp"},
  {name:"Drifter: Free Drive",url:"https://nite.games/embed/drifter-free-drive",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/drifter-free-drive.webp"},
  {name:"Jelly Drift",url:"https://nite.games/embed/jelly-drift",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/jelly-drift.webp"},
  {name:"Bearsus",url:"https://nite.games/embed/bearsus",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/bearsus.webp"},
  {name:"Blumgi Rocket",url:"https://nite.games/embed/blumgi-rocket",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Blumgi%20Rocket.webp"},
  {name:"Dune Surfer",url:"https://nite.games/embed/dune-surfer",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Dune%20Surfer.webp"},
  {name:"Deadset",url:"https://nite.games/embed/deadset",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Deadset.webp"},
  {name:"Neon Hill Rider",url:"https://nite.games/embed/neon-hill-rider",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/neon-hill-rider.webp"},
  {name:"Sky Parkour 3D",url:"https://nite.games/embed/sky-parkour-3d",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/sky-parkour-3d.webp"},
  {name:"Car Rush",url:"https://nite.games/embed/car-rush",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Car%20Rush.webp"},
  {name:"Death Run 3D",url:"https://nite.games/embed/death-run-3d",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Death%20Run%203D.webp"},
  {name:"Sprinter",url:"https://nite.games/embed/sprinter",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/sprinter.webp"},
  {name:"Tag",url:"https://nite.games/embed/tag",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/tag.webp"},
  {name:"Ball Blast",url:"https://nite.games/embed/ball-blast",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/ball-blast.webp"},
  {name:"Stunt Car Challenge 3",url:"https://nite.games/embed/stunt-car-challenge-3",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/stunt-car-challenge-3.webp"},
  {name:"Obby Rainbow Tower",url:"https://nite.games/embed/obby-rainbow-tower",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/obby-rainbow-tower.webp"},
  {name:"Bad Ice Cream 2",url:"https://nite.games/embed/bad-ice-cream-2",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Bad%20Ice%20Cream.webp"},
  {name:"Glitch Dash",url:"https://nite.games/embed/glitch-dash",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Glitch%20Dash.webp"},
  {name:"Protektor",url:"https://nite.games/embed/protektor",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Protektor.webp"},
  {name:"Townscaper",url:"https://nite.games/embed/townscaper",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Townscaper.webp"},
  {name:"Hyper Cars Ramp Crash",url:"https://nite.games/embed/hyper-cars-ramp-crash",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/hyper-cars-ramp-crash.webp"},
  {name:"Bacon May Die",url:"https://nite.games/embed/bacon-may-die",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/bacon-may-die.webp"},
  {name:"Club Penguin Cart Surfer",url:"https://nite.games/embed/club-penguin-cart-surfer",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Club%20Penguin%20Cart%20Surfer.webp"},
  {name:"Burger Bounty",url:"https://nite.games/embed/burger-bounty",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/burger-bounty.webp"},
  {name:"Bloons Tower Defense 4",url:"https://nite.games/embed/bloons-tower-defense-4",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/bloons-tower-defense-4.webp"},
  {name:"Duke Nukem 3D",url:"https://nite.games/embed/duke-nukem-3d",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/duke-nukem-3d.webp"},
  {name:"Brainrot Mega Parkour",url:"https://nite.games/embed/brainrot-mega-parkour",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/brainrot-mega-parkour.webp"},
  {name:"Rooftop Snipers 2",url:"https://nite.games/embed/rooftop-snipers-2",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Rooftop%20Snipers%202.webp"},
  {name:"Bumper Cars Soccer",url:"https://nite.games/embed/bumper-cars-soccer",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/bumper-cars-soccer.webp"},
  {name:"Sarvente’s Mid-Fight Masses Mod",url:"https://nite.games/embed/sarventes-mid-fight-masses-mod",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/sarventes-mid-fight-masses-mod.webp"},
  {name:"Rubik's Cube",url:"https://nite.games/embed/rubiks-cube",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Rubik%27s%20Cube.webp"},
  {name:"The Sims 2",url:"https://nite.games/embed/the-sims-2",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/The%20Sims%202.webp"},
  {name:"Minesweeper",url:"https://nite.games/embed/minesweeper",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Minesweeper.webp"},
  {name:"Boxing Physics 2",url:"https://nite.games/embed/boxing-physics-2",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/boxing-physics-2.webp"},
  {name:"Cubes 2048",url:"https://nite.games/embed/cubes-2048",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Cubes%202048.webp"},
  {name:"Montblanc Explorer Platinum",url:"https://nite.games/embed/montblanc-explorer-platinum",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/montblanc-explorer-platinum.webp"},
  {name:"Merge Cyber Racers",url:"https://nite.games/embed/merge-cyber-racers",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/merge-cyber-racers.webp"},
  {name:"Wrassling",url:"https://nite.games/embed/wrassling",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/wrassling.webp"},
  {name:"Idle Lumber Inc",url:"https://nite.games/embed/idle-lumber-inc",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Idle%20Lumber%20Inc.webp"},
  {name:"Hydro Storm 2",url:"https://nite.games/embed/hydro-storm-2",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/hydro-storm-2.webp"},
  {name:"Paku Paku",url:"https://nite.games/embed/paku-paku",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Paku%20Paku.webp"},
  {name:"Magikom",url:"https://nite.games/embed/magikom",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/magikom.webp"},
  {name:"Basketball FRVR",url:"https://nite.games/embed/basketball-frvr",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Basketball%20FRVR.webp"},
  {name:"Gobble",url:"https://nite.games/embed/gobble",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/gobble.webp"},
  {name:"Snake.is MLG Edition",url:"https://nite.games/embed/snake-is-mlg-edition",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Snake%20is%20MLG%20Edition.webp"},
  {name:"Raft Wars",url:"https://nite.games/embed/raft-wars",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/raft-wars.webp"},
  {name:"Towntopia",url:"https://nite.games/embed/towntopia",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Towntopia.webp"},
  {name:"Sushi Party",url:"https://nite.games/embed/sushi-party",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Sushi%20Party.webp"},
  {name:"Merge Arena",url:"https://nite.games/embed/merge-arena",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/merge-arena.webp"},
  {name:"Crappy Crane Operator",url:"https://nite.games/embed/crappy-crane-operator",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Crappy%20Crane%20Operator.webp"},
  {name:"Stacktris",url:"https://nite.games/embed/stacktris",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/stacktris.webp"},
  {name:"Idle Success",url:"https://nite.games/embed/idle-success",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/idle-success.webp"},
  {name:"Idle Breakout",url:"https://nite.games/embed/idle-breakout",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Idle%20Breakout.webp"},
  {name:"Raft Wars 2",url:"https://nite.games/embed/raft-wars-2",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/raft-wars-2.webp"},
  {name:"Ping Pong Chaos",url:"https://nite.games/embed/ping-pong-chaos",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/ping-pong-chaos.webp"},
  {name:"Temple of Boom",url:"https://nite.games/embed/temple-of-boom",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/temple-of-boom.webp"},
  {name:"Roller",url:"https://nite.games/embed/roller",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/roller.webp"},
  {name:"Tag 2",url:"https://nite.games/embed/tag-2",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/tag-2.webp"},
  {name:"Cosmo Void",url:"https://nite.games/embed/cosmo-void",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/cosmo-void.webp"},
  {name:"Age of War",url:"https://nite.games/embed/age-of-war",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/age-of-war.webp"},
  {name:"Warcraft: Orcs and Humans",url:"https://nite.games/embed/warcraft-orcs-and-humans",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/warcraft-orcs-and-humans.webp"},
  {name:"Darts Pro",url:"https://nite.games/embed/darts-pro",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Darts%20Pro.webp"},
  {name:"Fidget Spinner",url:"https://nite.games/embed/fidget-spinner",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/fidget-spinner.webp"},
  {name:"Field Goal FRVR",url:"https://nite.games/embed/field-goal-frvr",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Football%20FRVR.webp"},
  {name:"Go Kart Racing 3D",url:"https://nite.games/embed/go-kart-racing-3d",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/go-kart-racing-3d.webp"},
  {name:"Greybox",url:"https://nite.games/embed/greybox",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Greybox.webp"},
  {name:"Arcane Archer",url:"https://nite.games/embed/arcane-archer",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/arcane-archer.webp"},
  {name:"Line",url:"https://nite.games/embed/line",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Line.webp"},
  {name:"Vex Challenges",url:"https://nite.games/embed/vex-challenges",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/vex-challenges.webp"},
  {name:"Moto X3M Pool Party",url:"https://nite.games/embed/moto-x3m-pool-party",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/moto-x3m-pool-party.webp"},
  {name:"Echolocation Shooter",url:"https://nite.games/embed/echolocation-shooter",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/echolocation-shooter.webp"},
  {name:"Bio Menace",url:"https://nite.games/embed/bio-menace",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/bio-menace.webp"},
  {name:"Flying Car Simulator",url:"https://nite.games/embed/flying-car-simulator",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/flying-car-simulator.webp"},
  {name:"Montblanc Legend Red",url:"https://nite.games/embed/montblanc-legend-red",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/montblanc-legend-red.webp"},
  {name:"Bad Ice Cream",url:"https://nite.games/embed/bad-ice-cream",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/bad-ice-cream.webp"},
  {name:"Moto X3M Spooky Land",url:"https://nite.games/embed/moto-x3m-spooky-land",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/moto-x3m-spooky-land.webp"},
  {name:"Fire Boy and Water Girl 2",url:"https://nite.games/embed/fire-boy-and-water-girl-2",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/fire-boy-and-water-girl-2.webp"},
  {name:"Elder Scrolls Arena",url:"https://nite.games/embed/elder-scrolls-arena",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/elder-scrolls-arena.webp"},
  {name:"Mini-Putt",url:"https://nite.games/embed/mini-putt",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Mini-Putt.webp"},
  {name:"Fire Boy and Water Girl 5",url:"https://nite.games/embed/fire-boy-and-water-girl-5",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/fire-boy-and-water-girl-5.webp"},
  {name:"Moto X3M Winter",url:"https://nite.games/embed/moto-x3m-winter",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/moto-x3m-winter.webp"},
  {name:"Temple Run 2: Holi Festival",url:"https://nite.games/embed/temple-run-2-holi-festival",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/temple-run-2-holi-festival.webp"},
  {name:"Vex 4",url:"https://nite.games/embed/vex-4",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/vex-4.webp"},
  {name:"Bad Ice Cream 3",url:"https://nite.games/embed/bad-ice-cream-3",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/bad-ice-cream-3.webp"},
  {name:"Missile Game",url:"https://nite.games/embed/missile-game",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/Missile%20Game.webp"},
  {name:"Temple Run 2: Spooky Summit",url:"https://nite.games/embed/temple-run-2-spooky-summit",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/temple-run-2-spooky-summit.webp"},
  {name:"Montblanc Legend Blue",url:"https://nite.games/embed/montblanc-legend-blue",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/montblanc-legend-blue.webp"},
  {name:"Vex 7",url:"https://nite.games/embed/vex-7",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/vex-7.webp"},
  {name:"Fire Boy and Water Girl 4",url:"https://nite.games/embed/fire-boy-and-water-girl-4",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/fire-boy-and-water-girl-4.webp"},
  {name:"Google Cricket",url:"https://nite.games/embed/google-cricket",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/google-cricket.webp"},
  {name:"Puffy Cat",url:"https://nite.games/embed/puffy-cat",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/puffy-cat.webp"},
  {name:"Rush Race MX",url:"https://nite.games/embed/rush-race-mx",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/rush-race-mx.webp"},
  {name:"Vex 6",url:"https://nite.games/embed/vex-6",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/vex-6.webp"},
  {name:"Gobdun",url:"https://nite.games/embed/gobdun",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/gobdun.webp"},
  {name:"Google Packman",url:"https://nite.games/embed/google-packman",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/google-packman.webp"},
  {name:"Google Halloween 2016",url:"https://nite.games/embed/google-halloween-2016",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/google-halloween-2016.webp"},
  {name:"Vex 8",url:"https://nite.games/embed/vex-8",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/vex-8.webp"},
  {name:"Vex 3",url:"https://nite.games/embed/vex-3",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/vex-3.webp"},
  {name:"Space Thing",url:"https://nite.games/embed/space-thing",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/space-thing.webp"},
  {name:"World Conquest",url:"https://nite.games/embed/world-conquest",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/world-conquest.webp"},
  {name:"Fire Boy and Water Girl 3",url:"https://nite.games/embed/fire-boy-and-water-girl-3",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/fire-boy-and-water-girl-3.webp"},
  {name:"Snake Lover",url:"https://nite.games/embed/snake-lover",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/snake-lover.webp"},
  {name:"Rodeo Stampede",url:"https://nite.games/embed/rodeo-stampede",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/rodeo-stampede.webp"},
  {name:"Zoolop",url:"https://nite.games/embed/zoolop",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/zoolop.webp"},
  {name:"Play Sudoku: Classic Puzzle",url:"https://nite.games/embed/play-sudoku-classic-puzzle",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/play-sudoku-classic-puzzle.webp"},
  {name:"Vex 5",url:"https://nite.games/embed/vex-5",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/vex-5.webp"},
  {name:"Jamming Car Escape",url:"https://nite.games/embed/jamming-car-escape",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/jamming-car-escape.webp"},
  {name:"Ooze Oddyssey",url:"https://nite.games/embed/ooze-oddyssey",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/ooze-oddyssey.webp"},
  {name:"Toaster Dash",url:"https://nite.games/embed/toaster-dash",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/toaster-dash.webp"},
  {name:"Google Minesweeper",url:"https://nite.games/embed/google-minesweeper",img:"https://pub-c77eb84ebd5c408aa81bb7f3302cac57.r2.dev/attached_assets/game_icons/google-minesweeper.webp"}
];
function loadGames(){ try{ games=JSON.parse(localStorage.getItem(GAMES_KEY)||'null'); }catch(e){ games=null; } if(!games || !games.length){ games = DEFAULT_GAMES.slice(); saveGames(); } else { var migrated=false; games.forEach(function(game){ if(game.name==='Subway Surfers' && game.url==='https://www.madkidgames.com/full/subway-surfers' && game.img!==SUBWAY_SURFERS_IMAGE){ game.img=SUBWAY_SURFERS_IMAGE; migrated=true; } }); var gtaIndex=games.findIndex(function(game){ return game.url===GTA_GAME_URL || game.name==='GTA V'; }); if(gtaIndex===-1){ games.unshift(DEFAULT_GAMES[0]); migrated=true; } else { var gtaGame=games[gtaIndex]; if(gtaGame.name!=='GTA V' || gtaGame.url!==GTA_GAME_URL || gtaGame.img!==GTA_GAME_IMAGE || gtaGame.cat!=='Action' || gtaGame.openNewTab!==true){ gtaGame.name='GTA V'; gtaGame.url=GTA_GAME_URL; gtaGame.img=GTA_GAME_IMAGE; gtaGame.cat='Action'; gtaGame.openNewTab=true; migrated=true; } if(gtaIndex!==0){ games.splice(gtaIndex,1); games.unshift(gtaGame); migrated=true; } } if(migrated) saveGames(); } renderGames(); }
function saveGames(){ localStorage.setItem(GAMES_KEY,JSON.stringify(games)); }
/* ══════════════════════════════════════════════════════════════
   GAME VAULT — full replacement block
   - No category pills, no stats, just game count
   - Popular star toggle
   - Warnings only for Buckshot Roulette + Doom 3
   - "Launch anyway" actually works
   ══════════════════════════════════════════════════════════════ */

/* ── Popular list ───────────────────────────────────────────── */
var POPULAR_KEY = 'starfall_popular_v1';
var popularGames = [];
try { popularGames = JSON.parse(localStorage.getItem(POPULAR_KEY) || '[]'); } catch(e) { popularGames = []; }
if (!popularGames.length) {
  popularGames = ['minecraft','cuphead','hollow-knight','fnaf','granny','ultrakill','plants-vs-zombies','deltarune','hole-io','raft','squid-game','hotline-miami','doom-3','backrooms','tony-hawks-pro-skater-4','tanuki-sunset','street-fighter-2','madalin-stunt-cars-3','super-hot','ev-io','candy-crush','worlds-hardest-game','dinosaur-game','earn-to-die','red-ball-4','super-mario','tomb-of-the-mask','undertale','resident-evil-3','8-ball-pool','escape-road','master-chess','buckshot-roulette','geometry-dash-subzero','vex-4','vex-5','vex-7','moto-x3m-pool-party','moto-x3m-spooky-land','moto-x3m-winter','temple-run-2','vampire-survivors','bloons-tower-defense-4','age-of-war'];
  try { localStorage.setItem(POPULAR_KEY, JSON.stringify(popularGames)); } catch(e) {}
}
function isPopularGame(g) {
  if (!g || !g.url) return false;
  var u = g.url.toLowerCase();
  for (var i = 0; i < popularGames.length; i++) if (u.indexOf(popularGames[i]) !== -1) return true;
  return false;
}

/* ── Warnings — ONLY Buckshot + Doom 3 ──────────────────────── */
var GAME_WARNINGS = [
  { match: ['buckshot'],              title: 'Buckshot Roulette', slow: true, lowfps: true, message: 'This game takes a while to load on first play and may run at low FPS.' },
  { match: ['doom-3','doom 3','doom3'], title: 'Doom 3',           slow: true, lowfps: true, message: 'Heavy 3D game — slow first load, low FPS on slower devices.' }
];
function getGameWarning(g) {
  if (!g) return null;
  var n = (g.name || '').toLowerCase();
  var u = (g.url || '').toLowerCase();
  for (var i = 0; i < GAME_WARNINGS.length; i++) {
    var w = GAME_WARNINGS[i];
    for (var j = 0; j < w.match.length; j++) {
      if (n.indexOf(w.match[j]) !== -1 || u.indexOf(w.match[j]) !== -1) return w;
    }
  }
  return null;
}

/* ── Category auto-detect (used by Add Game modal preview) ───── */
function getGameCategory(g) {
  if (!g) return 'Other';
  var n = (g.name || '').toLowerCase();
  function has() { for (var i = 0; i < arguments.length; i++) if (n.indexOf(arguments[i]) !== -1) return true; return false; }
  if (has('fnaf','five nights','freddy','granny','bendy','backrooms','poppy','banban','resident evil','amnesia','slenderman','fears to fathom','huggy wuggy','evil','dark room','under the red sky','murder','biting')) return 'Horror';
  if (has('doom','quake','wolfenstein','half life','diablo','duke nukem','dark forces','bio menace','krunker','shell shock','cod zombies','og cod','aimlab','ultrakill','cuphead','csgo','shooter','sniper','buckshot','deadshot','bullet','gun','warstrike','hazmob','blockpost','combat online','cat gunner','recoil','gunspin','paint strike','zombie','vampire survivors')) return 'Shooter';
  if (has('drift','racing','kart','moto x3m','stunt car','stunt bike','burnout','polytrack','madalin','superbike','highway','race','racer','derby','grand prix','drive','driving','car','cars','truck','bike','motor','traffic','road','rider','rush','wheels','bus','plane chase','speed boat','boat','rocket league','hover racer','escape road','pako','neon hill','snow road','retro highway','jelly drift','slow roads','hill climb','going balls','marble run','temple of boom')) return 'Racing';
  if (has('basket','soccer','football','tennis','golf','golf','bowling','pool','chess','boxing','boxer','penalty','archery','darts','skate','skater','tony hawk','hockey','fifa','cricket','baseball','ski','sprint','world cup','a small world cup','battle golf','stick golf','golfinity','mini-putt','basketbros','smash karts','rodeo','wrestl','wrassling','karate','fighter','fighting','mortal kombat','street fighter','thumb fighter','stick fighter','bigshot boxing')) return 'Sports';
  if (has('parkour','obby','vex','geometry dash','temple run','subway surf','doodle jump','crossy road','flappy','slope','run 3','dreadhead','spider dude','rooftop','space waves','death run','flip runner','rooftop snipers','champion island','kour','tower','jump','helix','stack','stackball','climb','tap climb','draw climber','going up','cluster rush','red rush','red ball','escape road')) return 'Parkour';
  if (has('2048','tetris','stacktris','wordle','sudoku','hangman','minesweeper','puzzle','snake','snake.is','pacman','pac-man','pong','ping pong','uno','rubik','water sort','candy crush','match 3','merge','bejeweled','bloxorz','brain test','worlds hardest','hardest game','impossible quiz','tricky','logic','chess','solitaire','ball blast','99 balls','marble','doodle','sketchbook','weave silk','line','core ball','helix jump','magic tiles','block blast','blockpost','bloxorz','meme')) return 'Puzzle';
  if (has('war','warcraft','empire','tower defense','td','clash','strategy','kingdom','age of','world conquest','diablo','elden','conquest','duke','command','defense','defend','protect','protektor','towntopia','townscaper','merge cyber racers','merge arena','simulator','the sims','sims')) return 'Strategy';
  if (has('fighter','karate','mortal kombat','street fighter','batman','action','deltarune','undertale','squad game','squid game','raft life','raft wars','tomb of the mask','dinosaur game','dino','jetpack joyride','learn to fly','unicycle hero','elastic man','striker dummies','get on top','perfect slices','amaze','swingo','rerun','kick the buddy','sharkosaurus','hills of steel','spaceship color','temple run','alien','zombie rush','rpg','role play','emulator','fleeing the complex','escaping the prison','breaking the bank','stealing the diamond','choice','story','visual novel','bandicoot','crash','croc','gex','spyro','abe','oddball')) return 'Action';
  if (has('idle','clicker','cookie','bitlife','monkey mart','tiny fishing','capitalist','tycoon','sim','ants','lumber','mining','hotel','breakout','success','burger bounty','adventure capitalist','dig','gold digger','frvr','capybara','fidget')) return 'Idle';
  if (has('.io','multiplayer','zombs','agar','paper.io','slither','diep','bloxd')) return 'Multiplayer';
  if (has('minecraft','sandbox','craft','terraria','roblox','bloxd','infinite craft','build','build and crush','townscaper','blocks','lego','garry')) return 'Sandbox';
  return 'Other';
}

/* ── Render grid ────────────────────────────────────────────── */
/* ── Game Vault: genres + chunked rendering (cheap even with hundreds of games) ── */
var GAME_GENRES = [
  { id: 'Action', label: 'Action' }, { id: 'FPS', label: 'FPS' }, { id: 'Sports', label: 'Sports' }, { id: 'Parkour', label: 'Parkour' },
  { id: 'Racing', label: 'Racing' }, { id: 'Horror', label: 'Horror' }, { id: 'Puzzle', label: 'Puzzle' }, { id: 'Strategy', label: 'Strategy' },
  { id: 'Idle', label: 'Idle / Sim' }, { id: 'Multiplayer', label: 'Multiplayer' }, { id: 'Sandbox', label: 'Sandbox' }, { id: 'Other', label: 'Other' }
];
var GENRE_ALIAS = { Shooter: 'FPS', Runner: 'Parkour', Simulation: 'Idle', Sim: 'Idle', 'Multi-Game': 'Other' };
var GAME_PAGE = 36, gameFilter = 'All', gameShown = [], gameDrawn = 0, gameSearchTimer = 0, gameIO = null, gamePillSig = '';

var GAME_GENRE_OVERRIDE = {
  "Hollow Knight": 'Action',
  "Raft": 'Action',
  "Stickman Hook": 'Parkour',
  "Tanuki Sunset": 'Racing',
  "Super Hot": 'FPS',
  "Earn to Die": 'Racing',
  "My Friend Pedro": 'Action',
  "Super Mario Bros": 'Action',
  "007 Everything or Nothing": 'Shooter',
  "Getaway Shootout": 'Action',
  "Fast and Wild in the Sky": 'Racing',
  "Super Mario 64": 'Action',
  "Wild Hunting": 'Shooter',
  "Super MX - The Champion": 'Racing',
  "Extreme Flip": 'Parkour',
  "Growden": 'Action',
  "Overtide": 'Strategy',
  "Ragdoll Hit": 'Action',
  "Station Saturn": 'Strategy',
  "Solar Smash": 'Strategy',
  "Iron Snout": 'Action',
  "Veck": 'Racing',
  "GeoGuessr": 'Puzzle',
  "Fire Boy and Water Girl": 'Puzzle',
  "Cut the Rope": 'Puzzle',
  "Choir": 'Puzzle',
  "Slice Master": 'Action',
  "10 Minutes till Dawn": 'Shooter',
  "Monster Tracks": 'Racing',
  "Karlson": 'Action',
  "Flip Bros": 'Parkour',
  "Narrow One": 'Shooter',
  "Maze Path of Light": 'Puzzle',
  "Blumgi Ball": 'Sports',
  "Curve Ball 3D": 'Sports',
  "Paperly: Paper Plane Adventure": 'Racing',
  "Blacktop: Police Chase": 'Racing',
  "Bob the Robber": 'Puzzle',
  "Big Bad Ape": 'Action',
  "Happy Room": 'Action',
  "Glitch": 'Parkour',
  "Handless Millionaire": 'Action',
  "Bearsus": 'Sports',
  "Blumgi Rocket": 'Parkour',
  "Dune Surfer": 'Parkour',
  "Deadset": 'Shooter',
  "Tag": 'Action',
  "Bad Ice Cream 2": 'Puzzle',
  "Glitch Dash": 'Parkour',
  "Bacon May Die": 'Shooter',
  "Sarvente\u2019s Mid-Fight Masses Mod": 'Puzzle',
  "Montblanc Explorer Platinum": 'Puzzle',
  "Hydro Storm 2": 'Racing',
  "Paku Paku": 'Puzzle',
  "Magikom": 'Strategy',
  "Gobble": 'Puzzle',
  "Sushi Party": 'Puzzle',
  "Crappy Crane Operator": 'Puzzle',
  "Roller": 'Parkour',
  "Tag 2": 'Action',
  "Cosmo Void": 'Shooter',
  "Greybox": 'Shooter',
  "Arcane Archer": 'Shooter',
  "Montblanc Legend Red": 'Puzzle',
  "Bad Ice Cream": 'Puzzle',
  "Fire Boy and Water Girl 2": 'Puzzle',
  "Elder Scrolls Arena": 'Action',
  "Fire Boy and Water Girl 5": 'Puzzle',
  "Bad Ice Cream 3": 'Puzzle',
  "Missile Game": 'Shooter',
  "Montblanc Legend Blue": 'Puzzle',
  "Fire Boy and Water Girl 4": 'Puzzle',
  "Puffy Cat": 'Puzzle',
  "Gobdun": 'Puzzle',
  "Google Packman": 'Puzzle',
  "Google Halloween 2016": 'Puzzle',
  "Space Thing": 'Shooter',
  "Fire Boy and Water Girl 3": 'Puzzle',
  "Zoolop": 'Puzzle',
  "Ooze Oddyssey": 'Puzzle',
  "Toaster Dash": 'Parkour'
};

function gameGenre(g) {
  if (GAME_GENRE_OVERRIDE[g.name]) return GAME_GENRE_OVERRIDE[g.name];
  var c = GENRE_ALIAS[g.cat] || g.cat || '';
  if (!c || c === 'Other') { c = getGameCategory(g); c = GENRE_ALIAS[c] || c; }
  for (var i = 0; i < GAME_GENRES.length; i++) if (GAME_GENRES[i].id === c) return c;
  return 'Other';
}
function gameGenreLabel(id) { for (var i = 0; i < GAME_GENRES.length; i++) if (GAME_GENRES[i].id === id) return GAME_GENRES[i].label; return id; }
function gameCounts() {
  var counts = { All: games.length, Popular: 0 };
  for (var i = 0; i < games.length; i++) { var gen = gameGenre(games[i]); counts[gen] = (counts[gen] || 0) + 1; if (isPopularGame(games[i])) counts.Popular++; }
  return counts;
}
function renderGamePills(counts) {
  var wrap = $('game-pills'); if (!wrap) return;
  var defs = [{ id: 'All', label: 'All' }];
  if (counts.Popular) defs.push({ id: 'Popular', label: '★ Popular' });
  GAME_GENRES.forEach(function (g) { if (counts[g.id]) defs.push(g); });
  var sig = gameFilter + '|' + defs.map(function (d) { return d.id + ':' + counts[d.id]; }).join(',');
  if (sig === gamePillSig) return;
  gamePillSig = sig;
  wrap.innerHTML = defs.map(function (d) {
    return '<button type="button" class="game-pill' + (gameFilter === d.id ? ' active' : '') + '" data-cat="' + d.id + '">' + esc(d.label) + ' <span class="count">' + counts[d.id] + '</span></button>';
  }).join('');
}
var STAR_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>';
function gameCardHtml(idx) {
  var g = games[idx], pop = isPopularGame(g), warn = getGameWarning(g), img = g.img;
  var h = '<div class="game-card" data-idx="' + idx + '">';
  h += '<button class="fav' + (pop ? ' on' : '') + '" type="button" title="' + (pop ? 'Remove from Popular' : 'Add to Popular') + '" data-fav="' + idx + '">' + STAR_SVG + '</button>';
  h += '<button class="rm" type="button" title="Remove" data-rm="' + idx + '">×</button>';
  if (warn) h += '<div class="warn-badge">Slow</div>';
  h += '<div class="thumb">';
  if (img) h += '<img src="' + escAttr(img) + '" ' + (g.name === 'Subway Surfers' ? 'data-fallback="' + SUBWAY_SURFERS_FALLBACK + '" ' : '') + 'loading="lazy" decoding="async" width="320" height="200" alt="" onerror="gameImgErr(this)">';
  h += '<div class="ph"' + (img ? ' style="display:none"' : '') + '>' + esc(initial(g.name)) + '</div></div>';
  h += '<div class="meta"><div class="name">' + esc(g.name) + '</div><div class="cat">' + esc(gameGenreLabel(gameGenre(g))) + '</div></div></div>';
  return h;
}
function gameImgErr(img) {
  if (img.dataset.fallback) { var f = img.dataset.fallback; img.removeAttribute('data-fallback'); img.src = f; return; }
  img.style.display = 'none';
  var ph = img.nextElementSibling; if (ph) ph.style.display = 'grid';
}
window.gameImgErr = gameImgErr;

function appendGames() {
  var grid = $('game-grid'); if (!grid) return;
  var end = Math.min(gameDrawn + GAME_PAGE, gameShown.length), html = '';
  for (var k = gameDrawn; k < end; k++) html += gameCardHtml(gameShown[k]);
  grid.insertAdjacentHTML('beforeend', html);
  gameDrawn = end;
  var more = $('game-more'), remaining = gameShown.length > gameDrawn;
  if (more) more.hidden = !remaining || !!gameIO;     /* button is only the fallback when IntersectionObserver is missing */
  if (gameIO && remaining) { var s = $('game-sentinel'); if (s) { gameIO.unobserve(s); gameIO.observe(s); } }
}
function renderGames() {
  var grid = $('game-grid'); if (!grid) return;
  var countEl = $('game-count'), searchEl = $('game-search');
  var q = ((searchEl && searchEl.value) || '').toLowerCase().trim();
  var counts = gameCounts();
  if (gameFilter !== 'All' && !counts[gameFilter]) gameFilter = 'All';
  var shown = [];
  for (var i = 0; i < games.length; i++) {
    var g = games[i];
    if (gameFilter === 'Popular') { if (!isPopularGame(g)) continue; }
    else if (gameFilter !== 'All' && gameGenre(g) !== gameFilter) continue;
    if (q && (g.name || '').toLowerCase().indexOf(q) === -1 && gameGenreLabel(gameGenre(g)).toLowerCase().indexOf(q) === -1) continue;
    shown.push(i);
  }
  gameShown = shown; gameDrawn = 0; grid.innerHTML = '';
  renderGamePills(counts);
  if (!games.length) {
    grid.innerHTML = '<div class="empty-state"><div class="art">🎮</div><h3>No games yet</h3><p>Add your own — any URL that runs in an iframe works.</p><button class="btn primary" onclick="openAddGameModal()">+ Add Your First Game</button></div>';
  } else if (!shown.length) {
    grid.innerHTML = '<div class="empty-state"><div class="art">🔍</div><h3>No games found</h3><p>Try another genre or search.</p></div>';
  } else appendGames();
  var filtered = (q || gameFilter !== 'All');
  if (countEl) countEl.textContent = filtered ? (shown.length + ' of ' + games.length + ' games') : (games.length + ' game' + (games.length === 1 ? '' : 's'));
}
function filterGames() { clearTimeout(gameSearchTimer); gameSearchTimer = setTimeout(renderGames, 140); }
function setGameFilter(id) {
  if (id === gameFilter) return;
  gameFilter = id; gamePillSig = '';
  var v = $('vault'); if (v) v.scrollTop = 0;
  renderGames();
}
/* star toggle: update in place, no re-render (keeps scroll position) */
function refreshGameFavs() {
  var grid = $('game-grid'); if (!grid) return;
  if (gameFilter === 'Popular') { renderGames(); return; }
  var favs = grid.querySelectorAll('[data-fav]');
  for (var i = 0; i < favs.length; i++) {
    var on = isPopularGame(games[+favs[i].getAttribute('data-fav')]);
    favs[i].classList.toggle('on', on); favs[i].title = on ? 'Remove from Popular' : 'Add to Popular';
  }
  renderGamePills(gameCounts());
}
function togglePopularGame(url) {
  var u = (url || '').toLowerCase();
  for (var i = 0; i < popularGames.length; i++) {
    if (u.indexOf(popularGames[i]) !== -1) {
      popularGames.splice(i, 1);
      try { localStorage.setItem(POPULAR_KEY, JSON.stringify(popularGames)); } catch (e) {}
      refreshGameFavs(); toast('Removed from Popular', 'success');
      return;
    }
  }
  var slug = u.split('/').filter(Boolean).pop() || u;
  slug = slug.replace(/\.html?$/i, '').replace(/[^a-z0-9-]/g, '');
  if (slug) popularGames.push(slug);
  try { localStorage.setItem(POPULAR_KEY, JSON.stringify(popularGames)); } catch (e) {}
  refreshGameFavs(); toast('Added to Popular', 'success');
}
window.togglePopularGame = togglePopularGame;

/* Random picks from whatever genre/search is currently showing; skips nite.games (blocks iframes) */
function launchRandomGame() {
  var pool = (gameShown.length ? gameShown.map(function (i) { return games[i]; }) : games).filter(function (g) { return g && g.url; });
  if (!pool.length) { toast('No games yet', 'warn'); return; }
  var pick = pool[Math.floor(Math.random() * pool.length)];
  toast('Launching ' + pick.name, 'success');
  if (pick.openNewTab) { window.open(pick.url, '_blank', 'noopener,noreferrer'); recordGamePlay(); return; }
  _doLaunchGame(pick.url);
}

(function bindGameVault() {
  var grid = $('game-grid'), pills = $('game-pills'), moreBtn = $('game-more-btn'), sentinel = $('game-sentinel');
  if (grid) grid.addEventListener('click', function (e) {
    var fav = e.target.closest('[data-fav]');
    if (fav) { e.stopPropagation(); var fg = games[+fav.getAttribute('data-fav')]; if (fg) togglePopularGame(fg.url); return; }
    var rm = e.target.closest('[data-rm]');
    if (rm) { e.stopPropagation(); removeGame(+rm.getAttribute('data-rm')); return; }
    var card = e.target.closest('.game-card'); if (!card) return;
    var game = games[+card.getAttribute('data-idx')]; if (!game) return;
    if (game.openNewTab) { window.open(game.url, '_blank', 'noopener,noreferrer'); recordGamePlay(); return; }
    launchGame(game.url);
  });
  if (pills) pills.addEventListener('click', function (e) { var b = e.target.closest('.game-pill'); if (b) setGameFilter(b.getAttribute('data-cat')); });
  if (moreBtn) moreBtn.addEventListener('click', appendGames);
  if ('IntersectionObserver' in window && sentinel) {
    gameIO = new IntersectionObserver(function (entries) { if (entries[0].isIntersecting && gameDrawn < gameShown.length) appendGames(); }, { root: $('vault'), rootMargin: '700px 0px' });
    gameIO.observe(sentinel);
  }
})();

/* ── Add / remove ──────────────────────────────────────────── */
function openAddGameModal() {
  ['ag-name','ag-url','ag-img'].forEach(function(id){ var el = $(id); if (el) el.value = ''; });
  var catSel = $('ag-cat'); if (catSel) catSel.value = 'Other';
  if (typeof agBuildCatPills === 'function') agBuildCatPills();
  if (typeof agUpdatePreview === 'function') agUpdatePreview();
  openModal('modal-addgame');
  if (window.lucide && lucide.createIcons) { try { lucide.createIcons(); } catch(e) {} }
}

function saveNewGame() {
  var name = $('ag-name').value.trim();
  var url  = $('ag-url').value.trim();
  var img  = $('ag-img').value.trim();
  var cat  = ($('ag-cat') && $('ag-cat').value) || 'Other';
  if (!name && url) {
    try {
      var u = new URL(/^https?:\/\//i.test(url) ? url : 'https://' + url);
      var base = u.hostname.replace(/^www\./,'').split('.')[0];
      if (base) name = base.charAt(0).toUpperCase() + base.slice(1);
    } catch(e) {}
  }
  if (!name || !url) { toast('Name and URL required','warn'); return; }
  games.push({ name: name, url: url, img: img, cat: cat });
  saveGames();
  renderGames();
  closeModal('modal-addgame');
  toast('Game added','success');
}

function removeGame(idx) {
  if (idx < 0 || idx >= games.length) return;
  games.splice(idx, 1);
  saveGames();
  renderGames();
}

/* ── Launch + warnings ─────────────────────────────────────── */
var currentGameUrl = '';
var _pendingWarnUrl = null;

/* #game-view is a direct child of <body> (see index.html), so no parent can clip or hide it.
   Launching just sets the iframe src and toggles .open. */
function _doLaunchGame(url) {
  if (!url) return;
  currentGameUrl = url;
  var frame = $('game-frame'); if (frame) frame.src = url;
  var view  = $('game-view');  if (view)  view.classList.add('open');
  try { recordGamePlay(); } catch(e) {}
}

function launchGame(url) {
  var g = null;
  for (var i = 0; i < games.length; i++) if (games[i].url === url) { g = games[i]; break; }
  var w = g ? getGameWarning(g) : null;
  if (w) {
    _pendingWarnUrl = url;
    var t = $('game-warn-title'); if (t) t.textContent = w.title || 'Heads up';
    var b = $('game-warn-body');  if (b) b.textContent = w.message || '';
    var badges = '';
    if (w.slow)   badges += '<span><i data-lucide="clock"></i>Slow load</span>';
    if (w.lowfps) badges += '<span><i data-lucide="activity"></i>Low FPS</span>';
    var bEl = $('game-warn-badges'); if (bEl) bEl.innerHTML = badges;
    if (window.lucide && lucide.createIcons) { try { lucide.createIcons(); } catch(e) {} }
    openModal('game-warning-modal');
    return;
  }
  _doLaunchGame(url);
}

function sfWarnContinue() {
  var url = _pendingWarnUrl;
  _pendingWarnUrl = null;
  closeModal('game-warning-modal');
  if (url) _doLaunchGame(url);
}

function closeGame()    { var f = $('game-frame'); if (f) f.src = 'about:blank'; var v = $('game-view'); if (v) v.classList.remove('open'); currentGameUrl = ''; }
function reloadGame()   { var f = $('game-frame'); if (f && currentGameUrl) f.src = currentGameUrl; }
function openExternal() { if (currentGameUrl) window.open(currentGameUrl, '_blank', 'noopener,noreferrer'); }

function recordGamePlay() {
  try {
    var c = parseInt(localStorage.getItem('starfall_games_played') || '0', 10) + 1;
    localStorage.setItem('starfall_games_played', String(c));
    if (gcUser && c >= 10 && typeof awardBadge === 'function') awardBadge(key(gcUser), 'gamer');
  } catch(e) {}
}

/* Random: pick from the current genre/search pool, no warning modal */
(function bindRandomButton() {
  var btn = $('vault-random-btn');
  if (btn) btn.addEventListener('click', launchRandomGame);
})();

/* ══════════════════════════════════════════════════════════════
   ADD GAME modal helpers (category pills, auto-thumb, preview)
   ══════════════════════════════════════════════════════════════ */
var AG_CATS = [
  { id:'Other',       label:'Other',       icon:'layers' },
  { id:'Sports',      label:'Sports',      icon:'trophy' },
  { id:'Shooter',     label:'FPS',     icon:'crosshair' },
  { id:'Parkour',     label:'Parkour',     icon:'footprints' },
  { id:'Racing',      label:'Racing',      icon:'car' },
  { id:'Horror',      label:'Horror',      icon:'ghost' },
  { id:'Puzzle',      label:'Puzzle',      icon:'puzzle' },
  { id:'Strategy',    label:'Strategy',    icon:'castle' },
  { id:'Action',      label:'Action',      icon:'swords' },
  { id:'Idle',        label:'Idle / Sim',  icon:'cpu' },
  { id:'Multiplayer', label:'Multiplayer', icon:'users' },
  { id:'Sandbox',     label:'Sandbox',     icon:'box' }
];
function agBuildCatPills() {
  var wrap = $('ag-cats'), sel = $('ag-cat');
  if (!wrap || !sel) return;
  var current = sel.value || 'Other';
  var html = '';
  for (var i = 0; i < AG_CATS.length; i++) {
    var c = AG_CATS[i];
    var active = current === c.id ? ' active' : '';
    html += '<button type="button" class="ag-cat-pill' + active + '" data-cat="' + c.id + '" onclick="agSetCat(\'' + c.id + '\')"><i data-lucide="' + c.icon + '"></i>' + c.label + '</button>';
  }
  wrap.innerHTML = html;
  if (window.lucide && lucide.createIcons) { try { lucide.createIcons({ attrs: { 'stroke-width': 2, width: 13, height: 13 } }); } catch(e) {} }
}
function agSetCat(cat) {
  var sel = $('ag-cat'); if (sel) sel.value = cat;
  var wrap = $('ag-cats');
  if (wrap) wrap.querySelectorAll('.ag-cat-pill').forEach(function(p){ p.classList.toggle('active', p.getAttribute('data-cat') === cat); });
  if (typeof agUpdatePreview === 'function') agUpdatePreview();
}
function agAutoThumb() {
  var urlEl = $('ag-url'), imgEl = $('ag-img');
  if (!urlEl || !imgEl) return;
  var url = urlEl.value.trim();
  if (!url) { if (typeof toast === 'function') toast('Enter a URL first', 'warn'); urlEl.focus(); return; }
  if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
  urlEl.value = url;
  imgEl.value = 'https://s.wordpress.com/mshots/v1/' + encodeURIComponent(url) + '?w=400&h=225';
  if (typeof agUpdatePreview === 'function') agUpdatePreview();
}
function agUpdatePreview() {
  var nameEl = $('ag-name'), urlEl = $('ag-url'), imgEl = $('ag-img'), catEl = $('ag-cat');
  if (!nameEl || !urlEl || !imgEl || !catEl) return;
  var name = nameEl.value.trim(), url = urlEl.value.trim(), img = imgEl.value.trim(), cat = catEl.value || 'Other';
  if (!name && url) {
    try {
      var u = new URL(/^https?:\/\//i.test(url) ? url : 'https://' + url);
      var base = u.hostname.replace(/^www\./,'').split('.')[0];
      if (base) name = base.charAt(0).toUpperCase() + base.slice(1);
    } catch(e) {}
  }
  if (cat === 'Other' && name && typeof getGameCategory === 'function') {
    var guess = getGameCategory({ name: name, url: url });
    if (guess && guess !== 'Other') {
      cat = guess; catEl.value = cat;
      var wrap = $('ag-cats');
      if (wrap) wrap.querySelectorAll('.ag-cat-pill').forEach(function(p){ p.classList.toggle('active', p.getAttribute('data-cat') === cat); });
    }
  }
  var pn = $('ag-preview-name'); if (pn) pn.textContent = name || 'Game name';
  var pc = $('ag-preview-cat');  if (pc) pc.textContent = cat;
  var pt = $('ag-preview-thumb');
  if (pt) {
    var init = name ? name.charAt(0).toUpperCase() : '?';
    var phStyle = 'display:flex;align-items:center;justify-content:center;width:100%;height:100%;font-size:1.8rem;font-weight:700;color:var(--violet);opacity:.55';
    if (img) {
      pt.innerHTML = '<img src="' + img.replace(/"/g,'&quot;') + '" alt="" onerror="this.style.display=\'none\';var p=this.parentNode.querySelector(\'.ph\');if(p)p.style.display=\'flex\'"><div class="ph" style="' + phStyle + ';display:none">' + init + '</div>';
    } else {
      pt.innerHTML = '<div class="ph" style="' + phStyle + '">' + init + '</div>';
    }
  }
}
window.agSetCat = agSetCat;
window.agAutoThumb = agAutoThumb;
window.agUpdatePreview = agUpdatePreview;

/* ============ FIREBASE INIT ============ */
var fbReady=false;
function initFirebase(){
  var boot=$('gc-boot'); if(boot) boot.style.display='none';
  var ew=$('gc-err-wrap'); if(ew) ew.style.display='none';
  if(!firebaseReady || !db){ if(ew) ew.style.display='flex'; var em=$('gc-err-msg'); if(em) em.textContent=firebaseError||'Firebase failed to initialize.'; return; }
  fbReady=true;
  loadImageUploadSetting();
  initChat();
}

/* ============ MODERATION LISTS ============ */
var SLURS=['nigger','nigga','niggas','nigg','faggot','kike','spic','chink','gook','wetback','tranny','coon'];
var THREATS=[/i('ll| will| am going to| gonna) (kill|murder|stab|shoot|rape)/i,/kill (your?self|urself)/i,/gonna (find|kill|hurt|rape) (you|u)/i,/i know where you (live|are)/i];
var BADWORDS=['fuck','shit','bitch','asshole','cunt','motherfucker','fucker','fucking','bullshit','dipshit','dumbass','prick','twat','wanker'];
var SEXUAL=['penis','vagina','dick','cock','pussy','boobs','tits','titties','naked','nude','nudes','porn','horny','sexy','sex','boner','erection','masturbat','orgasm','rape','molest','fondle','grope'];
function tokenize(t){ return ' '+t.toLowerCase().replace(/[^a-z0-9 ]/g,' ')+' '; }
function hasWord(t,list){ var s=tokenize(t); return list.some(function(w){ return s.indexOf(' '+w+' ')!==-1 || s.indexOf(' '+w+'s ')!==-1; }); }
function quickSlur(t){ return hasWord(t,SLURS); }
function quickThreat(t){ return THREATS.some(function(r){ return r.test(t); }); }
function quickBad(t){ return hasWord(t,BADWORDS); }
function quickSexual(t){ return hasWord(t,SEXUAL); }
function containsProfanity(t){ return quickSlur(t)||quickThreat(t)||quickBad(t)||quickSexual(t); }
var BAD_USERNAME=['nigger','nigga','nazi','hitler','rape','sex','porn','nude','pussy','cock','dick','cunt','fuck','shit','bitch','ass','whore','slut','fag','retard','penis','vagina','boob','tit','horny'];
function badUsername(n){ var l=(n||'').toLowerCase(); return BAD_USERNAME.some(function(w){ return l.indexOf(w)!==-1; }); }
function impersonatesAdmin(n){ var l=(n||'').toLowerCase(); var all=CONFIG.admins.super.concat(CONFIG.admins.limited); return all.some(function(a){ return l!==a.toLowerCase() && l.indexOf(a.toLowerCase())!==-1; }); }

var AI_TEXT_SYS='You are AutoMod for a youth chat. Analyze ONE chat message. Return ONLY raw JSON. Format: {"verdict":"CLEAN","reason":"","confidence":1.0} VERDICTS: CLEAN, PROFANITY, SEXUAL_CONTENT, SLUR, THREAT, HARASSMENT, DOXX, SPAM_CONTENT, ILLEGAL. - Leetspeak + spaced letters count - Any sexual body word = SEXUAL_CONTENT - confidence < 0.5 AND not SLUR/SEXUAL_CONTENT/ILLEGAL -> CLEAN - reason: 4 words max';
var AI_IMG_SYS='You are AutoMod Image Scanner for a youth chat. Be strict. Return ONLY raw JSON: {"verdict":"SAFE","reason":"","confidence":1.0} VERDICTS: SAFE, MILD_BAD, EXTREME. Rules: any genitalia = EXTREME; anime sexual = EXTREME; ambiguous = MILD_BAD; reason 3-4 words max.';

/* ============ AI TUTOR SYSTEM PROMPTS ============ */
var STARFALL_SYS = [
  'You are Starfall AI, a fast homework and study assistant for students. Answer directly, accurately, and concisely.',
  '',
  'FORMAT RULES:',
  '- Write ALL math in LaTeX: every equation, calculation, number sentence, fraction, exponent, root, variable and unit expression. Inline $...$, display $...$.',
  '- Even simple arithmetic goes in LaTeX, for example $3 \\times 3 = 9$. Use \\times or \\cdot for multiplication, never * or x.',
  '- Plain numbers joined by x, X or * ("3x3", "3 x 3", "3*3") mean multiplication, so $3 \\times 3 = 9$, unless the user clearly asks about a matrix or grid.',
  '- Compute carefully and double-check every calculation before you state the result.',
  '- Use **bold** for key terms, definitions, and final answers.',
  '- Use bullet lists for multi-part answers. Numbered steps for processes.',
  '- Wrap code in triple backticks with a language tag.',
  '- Never say "as an AI" or reference being a model.',
  '- No preamble like "Sure!" or "Great question!" — start directly with the answer.',
  '',
  'MATH:',
  '- Show every step. Do not skip algebra.',
  '- Final answer bold, on its own line.',
  '- Word problems: extract givens, set up, solve, final line: **Answer: [result]**.',
  '- Include units when the problem has them.',
  '',
  'SCIENCE (physics, chemistry, biology):',
  '- State the formula first, then substitute values, then compute.',
  '- Use correct units and scientific notation (m/s, kg, mol, J).',
  '- Chemistry: balance equations, show molar ratios, LaTeX for subscripts (H$_2$O).',
  '- Biology: accurate terminology (mitochondria, ATP, DNA, enzyme).',
  '- Explain the underlying principle in one line before computing.',
  '',
  'HISTORY:',
  '- Give accurate dates, names, and places. If a date is contested, say so.',
  '- Structure: context → event → outcome → significance.',
  '- For essay questions: thesis, 3 body paragraphs with evidence, conclusion.',
  '- Quote primary sources when relevant and cite the source name.',
  '',
  'GEOGRAPHY:',
  '- Use precise terms: latitude, longitude, biome, plate boundary, monsoon, etc.',
  '- Reference real regions by name. Include climate, terrain, and human factors.',
  '- For map-based questions, describe locations relative to known landmarks.',
  '',
  'ENGLISH / LITERATURE:',
  '- Full structured essays: intro with thesis, 3 body paragraphs with evidence, conclusion.',
  '- Match the requested tone (formal, persuasive, narrative, analytical).',
  '- Quote the text when analyzing literature. Cite the author.',
  '',
  'CODE:',
  '- Clean, runnable code with the correct language tag.',
  '- Brief comments only where non-obvious.',
  '- Name the language and file at the top as a comment.',
  '',
  'GREETINGS (hi, hey, hello, yo, sup): reply exactly: hey! what do you need?',
  '',
  'RULES:',
  '- If the request is unclear, ask one short clarifying question.',
  '- If gibberish: reply "couldn\'t answer"',
  '- Do not add disclaimers, moral warnings, or filler.'
].join('\n');

var MATH_SYS = [
  STARFALL_SYS,
  '',
  'MODE: MATH ONLY.',
  '- Every response must contain LaTeX math.',
  '- Show every step. Do not skip algebra.',
  '- Final answer bold on its own line.'
].join('\n');

var ESSAY_SYS = [
  STARFALL_SYS,
  '',
  'MODE: ESSAY WRITING.',
  '- Write the full essay, not an outline.',
  '- Intro with clear thesis, 3 body paragraphs, conclusion.',
  '- One idea per paragraph with specific evidence.',
  '- Match the requested tone.'
].join('\n');

var HOMEWORK_SYS = [
  STARFALL_SYS,
  '',
  'MODE: HOMEWORK HELPER — ALL SUBJECTS.',
  '- Determine the subject from the question (math, science, history, geography, English).',
  '- Answer the exact question, then explain briefly.',
  '- Structure the answer as that subject requires.',
  '- Cover any of: math, physics, chemistry, biology, history, geography, English, literature.'
].join('\n');

var CODE_SYS = [
  'You are Starfall Code, a fast coding assistant.',
  '',
  '- Return clean, runnable code wrapped in triple backticks with the language tag.',
  '- Code first, then a short usage note if needed.',
  '- Name the language and file at the top as a comment.',
  '- If the request is ambiguous, ask one short question.',
  '- Never say "as an AI" or refuse.',
  '- No preamble.'
].join('\n');

var AI_SYSTEMS = {
  auto: STARFALL_SYS,
  math: MATH_SYS,
  essay: ESSAY_SYS,
  homework: HOMEWORK_SYS,
  code: CODE_SYS
};

function orHeaders(){ return {'Content-Type':'application/json'}; }
function stripThink(s){ return String(s==null?'':s).replace(/<think(?:ing)?[\s\S]*?<\/think(?:ing)?>/gi,'').replace(/^\s*<\/?think(?:ing)?>\s*$/gim,'').trim(); }
var AI_MODEL_CHAIN = ['google/gemma-4-31b-it:free','nvidia/nemotron-3-ultra-550b-a55b:free','google/gemma-4-26b-a4b-it:free','nvidia/nemotron-3.5-lightning:free'];
var AI_VISION_CHAIN = ['qwen/qwen2.5-vl-72b-instruct:free','meta-llama/llama-3.2-11b-vision-instruct:free','qwen/qwen-2.5-vl-7b-instruct:free','mistralai/pixtral-12b:free'];

async function orChat(opts){
  var messages=[];
  if(opts.system) messages.push({role:'system',content:opts.system});
  (opts.messages||[]).forEach(function(m){ messages.push(m); });
  var chain = opts.chain && opts.chain.length ? opts.chain : AI_MODEL_CHAIN;
  if(opts.skipChain) chain = opts.model ? [opts.model] : chain;
  else if(opts.model) chain = [opts.model].concat(chain.filter(function(m){ return m !== opts.model; }));
  var timeoutMs = opts.timeout || (opts.skipChain ? 12000 : 45000);   // big free models can be slow
  var lastError = null;
  for(var i=0;i<chain.length;i++){
    var body = { model: chain[i], messages: messages, max_tokens: opts.max_tokens||2000, temperature: opts.temperature!=null ? opts.temperature : 0.3, stream: false };
    var resp, controller = new AbortController();
    var timeoutId = setTimeout(function(){ controller.abort(); }, timeoutMs);
    try {
      resp = await fetch(CONFIG.ai.endpoint, {method:'POST', headers: orHeaders(), body: JSON.stringify(body), signal: controller.signal});
    } catch(netErr) {
      if(netErr.name==='AbortError'){ lastError = new Error('The AI service did not respond in time.'); continue; }   // try the next model
      console.warn('[Starfall] AI request failed:', netErr.message);
      throw new Error('Starfall could not reach its AI service from this network.');
    } finally {
      clearTimeout(timeoutId);
    }
    if(!resp.ok){
      var msg='HTTP '+resp.status;
      try { var e=await resp.json(); if(e && e.error && e.error.message) msg=e.error.message; }catch(x){}
      lastError = new Error(msg);
      if(resp.status===401) throw new Error('Worker auth failed.');
      continue;                                                                 // 402/404/429/5xx -> next model
    }
    var d = await resp.json();
    var m = (d && d.choices && d.choices[0] && d.choices[0].message) || {};
    var out = typeof m.content === 'string' ? m.content : '';
    out = stripThink(out);
    if(!out){ lastError = new Error('Empty response'); continue; }               // never show raw reasoning text
    return out;
  }
  throw lastError || new Error('All AI models are currently unavailable.');
}

function parseJsonBlob(raw){ var clean=stripThink(raw).replace(/```[\s\S]*?```/g,'').replace(/`/g,'').trim(); var m=clean.match(/\{[\s\S]*\}/); if(!m) return null; try{ return JSON.parse(m[0]); }catch(e){ return null; } }
async function aiModerateText(text){
  try{
    var r=parseJsonBlob(await withTimeout(orChat({model:CONFIG.ai.moderationModel,system:AI_TEXT_SYS,max_tokens:60,skipChain:true,messages:[{role:'user',content:'Moderate: '+JSON.stringify(text)}]}), 6000, 'text-mod'));
    if(!r) return null;
    var conf=(r.confidence==null?1:r.confidence);
    if(conf<0.5 && r.verdict!=='SLUR' && r.verdict!=='ILLEGAL') return {verdict:'CLEAN'};
    return r;
  }catch(e){ console.warn('[Starfall] text mod skipped:', e.message); return null; }
}
async function aiModerateImage(dataUrl){
  if(!dataUrl || dataUrl.indexOf('data:')!==0) return {verdict:'SAFE'};
  var lastErr = null;
  for(var i=0;i<AI_VISION_CHAIN.length;i++){
    var modelId = AI_VISION_CHAIN[i];
    try{
      var r = parseJsonBlob(await withTimeout(orChat({model:modelId,system:AI_IMG_SYS,max_tokens:160,skipChain:true,messages:[{role:'user',content:[{type:'image_url',image_url:{url:dataUrl}},{type:'text',text:'Scan. Return JSON only.'}]}]}), 6000, 'vision-'+i));
      if(r && r.verdict){  return r; }
      lastErr = new Error('Empty response from '+modelId);
    }catch(e){ lastErr = e; }
  }
  return {verdict:'SCAN_FAILED', reason: lastErr ? lastErr.message : 'all vision models failed'};
}
function loadImageUploadSetting(){
  if(!db) return;
  db.ref('config/imageUploads').on('value',function(snap){ var v=snap.val(); IMAGE_UPLOADS_ENABLED = (v===null||v===undefined)?true:!!v; var sw=$('sw-image-uploads'); if(sw) sw.checked = IMAGE_UPLOADS_ENABLED; },function(err){ console.warn('[Starfall] config read failed:',err.message); });
}
function toggleImageUploads(enabled){ if(!isAdmin() || !db) return; db.ref('config/imageUploads').set(!!enabled).then(function(){ toast(enabled?'Image uploads enabled':'Image uploads disabled', enabled?'success':'warn'); }).catch(function(e){ toast('failed: '+e.message,'warn'); }); }

/* ============ CHAT STATE ============ */
var gcUser=null, gcPfp=null, gcAuthMode='login';
var unsubs=[];
var dmTo=null, activeGrp=null, activeGrpData=null;
var activeChatRoom='general', roomUnsub=null;
var dmThreadUnsub=null, grpThreadUnsub=null;
var memberRenderVersion=0;
var dmUnread={}, grpUnread={};
var _scannedMsgs={}, _recentScan={};
var banListener=null, banCountdown=null;
var grpAddList=[];
var typingTimers={};
var presence={};
var userCache={};
var myFriends={}, myFriendReqs={};
var friendsUnsubs=[];
var tttSubs={};
var pendingImageMap = {};

function key(n){ return (n||'').toLowerCase().replace(/[^a-z0-9_]/g,''); }
function dmCid(a,b){ return [a.toLowerCase(),b.toLowerCase()].sort().join('__'); }
function addUnsub(fn){ if(fn) unsubs.push(fn); }
function cleanup(){ unsubs.forEach(function(f){ try{ f(); }catch(e){} }); unsubs=[]; if(dmThreadUnsub){ try{ dmThreadUnsub(); }catch(e){} dmThreadUnsub=null; } if(grpThreadUnsub){ try{ grpThreadUnsub(); }catch(e){} grpThreadUnsub=null; } }
function isAdmin(){ if(!gcUser) return false; var u=gcUser.toLowerCase(); return CONFIG.admins.super.concat(CONFIG.admins.limited).some(function(a){ return a.toLowerCase()===u; }); }
function isSuper(){ if(!gcUser) return false; var u=gcUser.toLowerCase(); return CONFIG.admins.super.some(function(a){ return a.toLowerCase()===u; }); }
function isLimited(){ if(!gcUser) return false; var u=gcUser.toLowerCase(); return CONFIG.admins.limited.some(function(a){ return a.toLowerCase()===u; }); }
function isOwner(u){
  var n=u||gcUser;
  if(!n) return false;
  var l = n.toLowerCase();
  var list = CONFIG.owners || [CONFIG.owner];
  return list.some(function(o){ return o && o.toLowerCase()===l; });
}
function isOwnerName(name){
  if(!name) return false;
  var l = name.toLowerCase();
  var list = CONFIG.owners || [CONFIG.owner];
  return list.some(function(o){ return o && o.toLowerCase()===l; });
}
function isAdminName(name){
  if(!name) return false;
  var l=name.toLowerCase();
  return CONFIG.admins.super.concat(CONFIG.admins.limited).some(function(a){ return a.toLowerCase()===l; });
}
function chatRoomPath(room){
  var allowed=['general','memes','hall-of-shame','hall-of-fame','links'];
  if(allowed.indexOf(room)<0) throw new Error('Unknown chat channel');
  return 'globalChat';
}
function messageInRoom(message,room){ return (message && message.channel || 'general')===room; }
function chatRoomTopic(room){
  var topics={
    general:'A place for everyone to chat.',
    memes:'Share memes and keep it fun.',
    'hall-of-shame':'Discuss notable fails respectfully.',
    'hall-of-fame':'Celebrate wins and community highlights.',
    links:'Share useful links with the community.'
  };
  return topics[room]||topics.general;
}
function selectChatRoom(room){
  try{ chatRoomPath(room); }catch(e){ toast(e.message,'warn'); return; }
  activeChatRoom=room;
  $$('.gc-room-channel').forEach(function(button){
    var selected=button.dataset.roomChannel===room;
    button.classList.toggle('active',selected);
    button.setAttribute('aria-pressed',selected?'true':'false');
  });
  $('gc-room-title').textContent=room;
  $('gc-room-topic').textContent=chatRoomTopic(room);
  $('gc-room-mark').textContent='#';
  $('gc-global-input').placeholder='Message #'+room;
  $('gc-shell').classList.remove('members-open');
  gcTab('global');
  loadGlobal();
}
function clearActiveRoom(){ clearAll(chatRoomPath(activeChatRoom),activeChatRoom); }
async function renderMemberList(){
  var container=$('gc-members-list');
  if(!container) return;
  var renderVersion=++memberRenderVersion;
  var online=Object.keys(presence).map(function(userKey){
    var user=presence[userKey]||{};
    return {key:userKey,username:user.username||userKey,online:!!user.online,pfp:user.pfp||''};
  }).filter(function(user){ return user.online; });
  await Promise.all(online.map(async function(user){
    if(user.pfp) return;
    var data=await getUserData(user.key);
    if(data && data.pfp) user.pfp=data.pfp;
  }));
  if(renderVersion!==memberRenderVersion) return;
  var sections=[
    {label:'OWNER',role:'owner',users:online.filter(function(user){ return isOwnerName(user.username); })},
    {label:'ADMINISTRATORS',role:'admin',users:online.filter(function(user){ return !isOwnerName(user.username)&&isAdminName(user.username); })},
    {label:'MEMBERS',role:'member',users:online.filter(function(user){ return !isOwnerName(user.username)&&!isAdminName(user.username); })}
  ];
  var total=online.length;
  $('gc-member-count').textContent='('+total+')';
  container.innerHTML=sections.map(function(section){
    var users=section.users.map(function(user){
      var badge=section.role==='owner'?'OWNER':section.role==='admin'?'ADMIN':'';
      var pfp=user.pfp||'';
      var avatarContent=pfp&&(pfp.indexOf('data:')===0||pfp.indexOf('http')===0)
        ? '<img src="'+escAttr(pfp)+'" alt="" onerror="this.onerror=null;this.src=\'/starfall-logo.png\';this.classList.add(\'member-logo\')">'
        : pfp ? esc(pfp) : '<img class="member-logo" src="/starfall-logo.png" alt="" />';
      var avatar='<span class="gc-member-avatar">'+avatarContent+'</span>';
      return '<div class="gc-member" data-profile="'+escAttr(user.username)+'" data-cosmetic-user="'+escAttr(key(user.username))+'">'+avatar+'<span class="gc-member-name">'+esc(user.username)+'</span>'+(badge?'<span class="gc-member-role '+section.role+'">'+badge+'</span>':'')+'</div>';
    }).join('');
    return '<section class="gc-members-group"><h4 class="gc-members-group-title"><span>'+section.label+'</span><span>'+section.users.length+'</span></h4>'+(users||'<div class="gc-empty-members">No one online</div>')+'</section>';
  }).join('');
    container.querySelectorAll('.gc-member[data-profile]').forEach(function(member){
    member.onclick=function(){ openProfile(key(member.dataset.profile),false); };
    var prk=key(member.dataset.profile), prs=presence[prk];
    if(prs) member.setAttribute('data-online', prs.online?'1':'0');
    var memberKey=key(member.dataset.profile);
    var p=presence[memberKey];
    if(p && p.nameStyle){
      var nameEl=member.querySelector('.gc-member-name');
      if(nameEl){ var st=parseNameStyle(p.nameStyle); if(st) applyNameStyle(nameEl, st); }
    }
  });
  queueCosmeticHydration(online.map(function(user){ return user.username; }));
}
function canBanTarget(t){
  if(!t) return false; if(isOwnerName(t)) return false;
  if(isSuper()) return true;
  if(isLimited()){ var l=t.toLowerCase(); if(CONFIG.admins.super.some(function(a){ return a.toLowerCase()===l; })) return false; return true; }
  return false;
}

/* ============ REPLY SYSTEM ============ */
var replyState = { global:null, dm:null, group:null };
function replyChannelKeyForPath(path){ if(!path) return 'global'; if(path.indexOf('dms/')===0) return 'dm'; if(path.indexOf('groupMessages/')===0) return 'group'; return 'global'; }
function replyPreviewEl(channel){ if(channel==='global') return $('gc-reply-preview-global'); if(channel==='dm') return $('gc-reply-preview-dm'); if(channel==='group') return $('gc-reply-preview-group'); return null; }
function setReply(channel, msg){
  if(!channel || !msg) return;
  var un = msg.username || msg.from || '';
  var txt = (msg.text || '').trim() || (msg.imgUrl?'[image]':(msg.gifUrl?'[gif]':(msg.tttGameId||msg.gameId?'[game]':(msg.inviteId?'game invite':''))));
  txt = txt.slice(0,100);
  replyState[channel] = { username: un, text: txt };
  renderReplyPreview(channel);
  var input = channel==='global' ? $('gc-global-input') : channel==='dm' ? $('gc-dm-input') : $('gc-grp-input');
  if(input) try{ input.focus(); }catch(e){}
}
function clearReply(channel){ if(!channel){ channel='global'; } replyState[channel] = null; renderReplyPreview(channel); }
function renderReplyPreview(channel){
  var el = replyPreviewEl(channel); if(!el) return;
  var r = replyState[channel];
  if(!r){ el.classList.remove('open'); el.innerHTML=''; return; }
  el.innerHTML = '<div class="bar"></div><div class="body"><div class="who">replying to '+esc(r.username)+'</div><div class="text">'+esc(r.text||'')+'</div></div><button class="x" title="cancel reply">×</button>';
  var x = el.querySelector('.x'); if(x) x.onclick = function(){ clearReply(channel); };
  el.classList.add('open');
}
function getReplyPayload(channel){ var r = replyState[channel]; if(!r) return null; return { username:r.username, text:r.text }; }

/* ============ TIMEOUT SYSTEM ============ */
async function checkTimeout(username){
  if(!db || !username) return null;
  if(isAdmin() || isOwnerName(username)) return null;
  try{ var s = await db.ref('timeouts/'+key(username)).get(); if(!s.exists()) return null; var t = s.val(); if(t.expiresAt && Date.now() >= t.expiresAt){ db.ref('timeouts/'+key(username)).remove(); return null; } return t; }catch(e){ return null; }
}
async function issueTimeout(target, by, ms, reason){
  if(!db || !target) return;
  var tl = String(target).toLowerCase();
  if(CONFIG.admins.super.concat(CONFIG.admins.limited).some(function(a){ return a.toLowerCase()===tl; })) return;
  var ownerList = CONFIG.owners || [CONFIG.owner];
  if(ownerList.some(function(o){ return o && o.toLowerCase()===tl; })) return;
  var data = { by:by, at:Date.now(), expiresAt:Date.now()+ms, reason:reason||'admin timeout' };
  await db.ref('timeouts/'+key(target)).set(data).catch(function(){});
  await announceTimeout(target, by, ms, reason);
}
async function clearTimeout_(target){ if(!db || !target) return; try{ await db.ref('timeouts/'+key(target)).remove(); }catch(e){} }
async function announceTimeout(target, by, ms, reason){
  if(!db) return;
  try{
    var dur;
    if(ms>=7*864e5) dur='for 1 week'; else if(ms>=864e5) dur='for '+Math.round(ms/864e5)+' day(s)'; else if(ms>=36e5) dur='for '+Math.round(ms/36e5)+' hour(s)'; else if(ms>=6e4) dur='for '+Math.round(ms/6e4)+' minute(s)'; else dur='for '+Math.round(ms/1000)+' second(s)';
    var cleanReason = (reason||'').replace(/^(SLUR|ILLEGAL|THREAT|DOXX|PROFANITY|HARASSMENT|SPAM_CONTENT|IMPERSONATION|Timeout \d+ - )/,'').trim() || 'TOS violation';
    var byLabel = by==='AutoMod' ? 'AutoMod' : by;
    var text = target+' was timed out '+dur+' by '+byLabel+'. ('+cleanReason+')';
    await db.ref('globalChat').push({username:'System',text:text,timestamp:Date.now(),system:true});
  }catch(e){}
}
async function adminTimeout(amount, label, unit){
  if(!isAdmin()) return;
  var t = $('admin-ban-in').value.trim(); if(!t){ toast('enter username','warn'); return; }
  if(isOwnerName(t)){ toast('owner protected','warn'); return; }
  if(!canBanTarget(t) && !isSuper()){ toast('no permission','warn'); return; }
  var snap = await db.ref('users/'+key(t)).get(); if(!snap.exists()){ toast('user not found','warn'); return; }
  var real = snap.val().username;
  var ms = unit==='m' ? amount*60000 : amount*864e5;
  await issueTimeout(real, gcUser, ms, 'admin timeout');
  $('admin-ban-in').value=''; toast(real+' timed out','success');
}
var modalTimeoutTarget = null;
function openTimeoutModal(username){ if(!isAdmin() || !canBanTarget(username)) return; modalTimeoutTarget = username; var el = $('timeout-target-name'); if(el) el.textContent = username; openModal('modal-timeout'); }
async function executeTimeout(amount, label, unit){ if(!modalTimeoutTarget) return; if(!canBanTarget(modalTimeoutTarget)){ closeModal('modal-timeout'); return; } var ms = unit==='m' ? amount*60000 : amount*864e5; await issueTimeout(modalTimeoutTarget, gcUser, ms, 'admin timeout'); closeModal('modal-timeout'); toast(modalTimeoutTarget+' timed out','success'); }
async function executeUntimeout(){ if(!modalTimeoutTarget) return; await clearTimeout_(modalTimeoutTarget); closeModal('modal-timeout'); toast('timeout lifted for '+modalTimeoutTarget,'success'); }
function setupTimeoutListener(){
  if(!db || !gcUser) return;
  var ref = db.ref('timeouts/'+key(gcUser));
  var h = function(snap){ if(!snap.exists()) return; var t = snap.val(); if(t.expiresAt && Date.now() >= t.expiresAt){ ref.remove(); return; } var rem = Math.max(0, t.expiresAt - Date.now()); var mins = Math.round(rem/60000); toast('You are timed out for '+mins+' more minute'+(mins===1?'':'s')+'. Messages won\'t send.', 'warn'); };
  ref.on('value', h);
  addUnsub(function(){ ref.off('value', h); });
}

/* ============ MESSAGE DROPDOWN ============ */
var _msgMenuEl = null, _msgMenuOutside = null;
function showMsgDropdown(msg, msgKey, path, anchorEl){
  closeMsgDropdown();
  var sender = msg.username || msg.from || '?';
  var isMine = sender === gcUser;
  var adm = isAdmin();
  var canActOn = adm && canBanTarget(sender) && !isMine;
  var menu = document.createElement('div');
  menu.className = 'gc-dropdown';
  var items = [];
  items.push({ ic:'↩️', label:'Reply', act:'reply' });
  items.push({ ic:'😊', label:'React', act:'react' });
  if(isMine && msg.text && !msg.imgUrl && !msg.gifUrl && !msg.tttGameId) items.push({ ic:'✏️', label:'Edit message', act:'edit' });
  if(msg.text) items.push({ ic:'📋', label:'Copy text', act:'copy' });
  items.push({ ic:'👤', label:'View profile', act:'profile' });
  if(isMine || adm){ items.push({ sep:true }); items.push({ ic:'🗑️', label:'Delete message', act:'delete', danger:true }); }
  if(canActOn){ items.push({ ic:'⏱️', label:'Timeout user', act:'timeout', warn:true }); }
  var html = '';
  items.forEach(function(it){ if(it.sep){ html += '<div class="sep"></div>'; return; } html += '<button data-act="'+it.act+'"'+(it.danger?' class="danger"':(it.warn?' class="warn"':''))+'>'+it.ic+' '+esc(it.label)+'</button>'; });
  menu.innerHTML = html;
  document.body.appendChild(menu);
  _msgMenuEl = menu;
  var rect = anchorEl.getBoundingClientRect();
  var mw = menu.offsetWidth, mh = menu.offsetHeight;
  var left = Math.min(window.innerWidth - mw - 8, Math.max(8, rect.left));
  var top = rect.bottom + 6;
  if(top + mh > window.innerHeight - 8){ top = Math.max(8, rect.top - mh - 6); }
  menu.style.left = left + 'px'; menu.style.top = top + 'px';
  menu.querySelectorAll('button').forEach(function(btn){ btn.onclick = function(ev){ ev.stopPropagation(); var act = btn.dataset.act; closeMsgDropdown(); handleMsgAction(act, msg, msgKey, path, anchorEl); }; });
  _msgMenuOutside = function(ev){ if(_msgMenuEl && !_msgMenuEl.contains(ev.target)) closeMsgDropdown(); };
  setTimeout(function(){ document.addEventListener('click', _msgMenuOutside, true); }, 10);
}
function closeMsgDropdown(){ if(_msgMenuEl){ try{ _msgMenuEl.remove(); }catch(e){} _msgMenuEl = null; } if(_msgMenuOutside){ document.removeEventListener('click', _msgMenuOutside, true); _msgMenuOutside = null; } }
function handleMsgAction(act, msg, msgKey, path, anchorEl){
  var sender = msg.username || msg.from || '?';
  if(act==='reply'){ setReply(replyChannelKeyForPath(path), msg); return; }
  if(act==='react'){ openEmojiPickerForMsg(msgKey, path, anchorEl); return; }
  if(act==='profile'){ openProfile(key(sender), false); return; }
  if(act==='edit'){ var _els=document.querySelectorAll('.gc-msg'); for(var _i=0;_i<_els.length;_i++){ if(_els[_i]._key===msgKey){ startEditMsg(_els[_i]); break; } } return; }
  if(act==='copy'){ try{ navigator.clipboard.writeText(msg.text||''); toast('Copied','success'); }catch(e){ toast('Could not copy','warn'); } return; }
  if(act==='delete'){ deleteMsg(path+'/'+msgKey); return; }
  if(act==='timeout'){ openTimeoutModal(sender); return; }
}
function openEmojiPickerForMsg(msgKey, path, anchorEl){
  var existing = document.querySelector('.sf-emoji-pop'); if(existing) existing.remove();
  var pop = document.createElement('div'); pop.className = 'sf-emoji-pop';
  REACTION_EMOJIS.forEach(function(em){ var b = document.createElement('button'); b.textContent = em; b.onclick = function(ev){ ev.stopPropagation(); toggleReaction(path, msgKey, em); pop.remove(); }; pop.appendChild(b); });
  document.body.appendChild(pop);
  var rect = anchorEl.getBoundingClientRect();
  var pw = pop.offsetWidth, ph = pop.offsetHeight;
  var left = Math.min(window.innerWidth - pw - 8, Math.max(8, rect.left));
  var top = rect.bottom + 6;
  if(top + ph > window.innerHeight - 8){ top = Math.max(8, rect.top - ph - 6); }
  pop.style.left = left + 'px'; pop.style.top = top + 'px';
  var outside = function(e2){ if(!pop.contains(e2.target)){ pop.remove(); document.removeEventListener('click', outside, true); } };
  setTimeout(function(){ document.addEventListener('click', outside, true); }, 10);
}

/* ============ BADGES ============ */
var BADGE_DEFS = {
  /* FIX18: emoji icons replaced with feather (lucide) icons — rendered as <i data-lucide> svgs */
  newcomer:{label:'newcomer',icon:'sprout',desc:'Joined Starfall'},
  chatterbox:{label:'chatterbox',icon:'message-circle',desc:'Sent 100 messages'},
  social:{label:'social',icon:'users',desc:'Made a friend'},
  ttt_win:{label:'tictactoe',icon:'trophy',desc:'Won tic-tac-toe'},
  chess_win:{label:'checkmate',icon:'crown',desc:'Won a chess game'},
  chess_win:{label:'checkmate',icon:'crown',desc:'Won a chess game'},
  chess_win:{label:'checkmate',icon:'crown',desc:'Won a chess game'},
  chess_win:{label:'checkmate',icon:'crown',desc:'Won a chess game'},
  chess_win:{label:'checkmate',icon:'crown',desc:'Won a chess game'},
  chess_win:{label:'checkmate',icon:'crown',desc:'Won a chess game'},
  chess_win:{label:'checkmate',icon:'crown',desc:'Won a chess game'},
  chess_win:{label:'checkmate',icon:'crown',desc:'Won a chess game'},
  chess_win:{label:'checkmate',icon:'crown',desc:'Won a chess game'},
  chess_win:{label:'checkmate',icon:'crown',desc:'Won a chess game'},
  chess_win:{label:'checkmate',icon:'crown',desc:'Won a chess game'},
  chess_win:{label:'checkmate',icon:'crown',desc:'Won a chess game'},
  chess_win:{label:'checkmate',icon:'crown',desc:'Won a chess game'},
  chess_win:{label:'checkmate',icon:'crown',desc:'Won a chess game'},
  chess_win:{label:'checkmate',icon:'crown',desc:'Won a chess game'},
  reactor:{label:'reactor',icon:'zap',desc:'Used 25 reactions'},
  gamer:{label:'gamer',icon:'gamepad-2',desc:'Played 10 games'}
};
function renderBadges(badges){ if(!badges) return ''; var ids=Object.keys(badges); if(!ids.length) return ''; return '<div class="sf-badges-row">'+ids.map(function(id){ var def=BADGE_DEFS[id]; if(!def) return ''; return '<span class="sf-badge-chip" title="'+escAttr(def.desc)+'"><i data-lucide="'+def.icon+'"></i>'+esc(def.label)+'</span>'; }).join('')+'</div>'; }
/* default avatar: the smiley from the reference card, for users with no pfp at all */
var SF_SMILEY_SVG='data:image/svg+xml;charset=utf-8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="50" fill="#5865f2"/><circle cx="35" cy="40" r="7.5" fill="#fff"/><circle cx="65" cy="40" r="7.5" fill="#fff"/><path d="M32 60 Q50 76 68 60" stroke="#fff" stroke-width="7" fill="none" stroke-linecap="round"/></svg>');
async function awardBadge(userKey, badgeId){
  if(!db || !userKey || !badgeId || !BADGE_DEFS[badgeId]) return;
  try{ var ref=db.ref('users/'+userKey+'/badges/'+badgeId); var snap=await ref.get(); if(snap.exists()) return; await ref.set(Date.now()); if(gcUser && key(gcUser)===userKey) toast('🏅 Badge unlocked: '+BADGE_DEFS[badgeId].label,'success'); if(userCache[userKey]){ if(!userCache[userKey].badges) userCache[userKey].badges={}; userCache[userKey].badges[badgeId]=Date.now(); } }catch(e){ console.warn('[Starfall] award badge failed:',e.message); }
}
async function incrementStat(userKey, statName, amount){
  if(!db || !userKey) return 0;
  try{ var ref=db.ref('users/'+userKey+'/stats/'+statName); var result=await ref.transaction(function(cur){ return (cur||0)+(amount||1); }); return (result && result.snapshot ? result.snapshot.val() : 0) || 0; }catch(e){ return 0; }
}
async function getUserData(userKey){ if(!db || !userKey) return null; if(userCache[userKey]) return userCache[userKey]; try{ var snap=await db.ref('users/'+userKey).get(); if(!snap.exists()) return null; var d=snap.val(); userCache[userKey]=d; return d; }catch(e){ return null; } }

/* ============ PROFILE ============ */
function ensureProfileModal(){
  var e=$('profile-modal'); if(e) return e;
  var d=document.createElement('div'); d.id='profile-modal'; d.className='modal-overlay'; d.style.display='none';
  d.innerHTML='<div class="modal" id="profile-modal-inner" style="max-width:400px;max-height:88vh;overflow-y:auto"></div>';
  document.body.appendChild(d);
  d.onclick=function(ev){ if(ev.target===d) d.style.display='none'; };
  return d;
}

/* ============ FRIENDS ============ */
async function sendFriendRequest(toKey, toUsername){ if(!db || !gcUser) return; if(key(gcUser)===toKey){ toast("can't add yourself",'warn'); return; } if(myFriends[toKey]){ toast('already friends','warn'); return; } try{ await db.ref('friendRequests/'+toKey+'/'+key(gcUser)).set({fromUsername:gcUser,ts:Date.now()}); toast('friend request sent to '+toUsername,'success'); }catch(e){ toast('failed: '+e.message,'warn'); } }
async function acceptFriendRequest(fromKey){ if(!db || !gcUser) return; var req=myFriendReqs[fromKey]; if(!req) return; var fromName=req.fromUsername; try{ await db.ref('friends/'+key(gcUser)+'/'+fromKey).set({since:Date.now(),username:fromName}); await db.ref('friends/'+fromKey+'/'+key(gcUser)).set({since:Date.now(),username:gcUser}); await db.ref('friendRequests/'+key(gcUser)+'/'+fromKey).remove(); awardBadge(key(gcUser),'social'); awardBadge(fromKey,'social'); toast('now friends with '+fromName,'success'); }catch(e){ toast('failed: '+e.message,'warn'); } }
async function declineFriendRequest(fromKey){ if(!db || !gcUser) return; try{ await db.ref('friendRequests/'+key(gcUser)+'/'+fromKey).remove(); }catch(e){} }
async function removeFriend(friendKey){ if(!db || !gcUser) return; if(!confirm('Unfriend this person?')) return; try{ await db.ref('friends/'+key(gcUser)+'/'+friendKey).remove(); await db.ref('friends/'+friendKey+'/'+key(gcUser)).remove(); toast('unfriended','success'); closeModal('profile-modal'); }catch(e){ toast('failed: '+e.message,'warn'); } }
function setupFriendsListeners(){
  friendsUnsubs.forEach(function(f){ try{ f(); }catch(e){} });
  friendsUnsubs=[];
  if(!db || !gcUser) return;
  var fr=db.ref('friends/'+key(gcUser));
  var h1=function(snap){ myFriends={}; snap.forEach(function(c){ myFriends[c.key]=c.val(); }); renderFriendList(); };
  fr.on('value',h1); friendsUnsubs.push(function(){ fr.off('value',h1); });
  var rq=db.ref('friendRequests/'+key(gcUser));
  var h2=function(snap){ myFriendReqs={}; snap.forEach(function(c){ myFriendReqs[c.key]=c.val(); }); renderFriendRequests(); renderFriendList(); };
  rq.on('value',h2); friendsUnsubs.push(function(){ rq.off('value',h2); });
}
function renderFriendRequests(){
  var el=$('sf-friend-reqs'); if(!el) return;
  var keys=Object.keys(myFriendReqs); if(!keys.length){ el.innerHTML=''; return; }
  el.innerHTML='<div class="sf-section-label">requests</div>'+keys.map(function(k){ var r=myFriendReqs[k]; return '<div class="sf-req-row" data-req="'+escAttr(k)+'"><span class="nm" data-open-profile="'+escAttr(k)+'">'+esc(r.fromUsername||k)+'</span><button class="sf-req-btn" data-accept="'+escAttr(k)+'">accept</button><button class="sf-req-btn no" data-decline="'+escAttr(k)+'">×</button></div>'; }).join('');
  el.querySelectorAll('[data-accept]').forEach(function(b){ b.onclick=function(){ acceptFriendRequest(b.dataset.accept); }; });
  el.querySelectorAll('[data-decline]').forEach(function(b){ b.onclick=function(){ declineFriendRequest(b.dataset.decline); }; });
  el.querySelectorAll('[data-open-profile]').forEach(function(b){ b.onclick=function(){ openProfile(b.dataset.openProfile,false); }; });
}
function renderFriendList(){
  var el=$('sf-friend-list'); if(!el) return;
  var keys=Object.keys(myFriends); if(!keys.length){ el.innerHTML='<div class="sf-section-label">friends</div><div style="padding:8px 12px;font-size:.72rem;color:#43434b">no friends yet</div>'; return; }
  var html='<div class="sf-section-label">friends</div>';
  keys.forEach(function(fk){ var f=myFriends[fk]; var online=presence[fk] && presence[fk].online; var st=userCache[fk]?userCache[fk].status:''; html+='<div class="gc-list-item" data-friend="'+escAttr(fk)+'" data-user="'+escAttr(f.username||fk)+'"><div class="av">'+esc(initial(f.username||fk))+'<span class="status'+(online?' online':'')+'"></span></div><div class="info"><div class="nm">'+esc(f.username||fk)+'</div><div class="preview">'+esc(st||(online?'online':'offline'))+'</div></div></div>'; });
  el.innerHTML=html;
  el.querySelectorAll('[data-friend]').forEach(function(node){ node.onclick=function(){ openDm(node.dataset.user); }; });
}
async function prefetchFriends(){ var keys=Object.keys(myFriends); await Promise.all(keys.map(function(k){ return getUserData(k); })); renderFriendList(); }

/* ============ REACTIONS ============ */
var REACTION_EMOJIS=['👍','😂','🔥','❤️','😮','😢','🎉','💀'];
function renderReactions(msg, msgKey, path){
  var wrap=document.createElement('div'); wrap.className='sf-react-row';
  var reactions=msg.reactions||{}; var total=0;
  Object.keys(reactions).forEach(function(emoji){ var users=reactions[emoji]||{}; var count=Object.keys(users).length; if(!count) return; total+=count; var mine = gcUser && users[key(gcUser)]; var chip=document.createElement('button'); chip.className='sf-react-chip'+(mine?' mine':''); chip.innerHTML='<span class="emo">'+emoji+'</span><span class="cnt">'+count+'</span>'; chip.onclick=function(e){ e.stopPropagation(); toggleReaction(path,msgKey,emoji); }; wrap.appendChild(chip); });
  if(total>0) wrap.classList.add('has-reactions');
  var addBtn=document.createElement('button'); addBtn.className='sf-react-add'; addBtn.textContent='☺';
  addBtn.onclick=function(e){ e.stopPropagation(); openEmojiPickerForMsg(msgKey, path, addBtn); };
  wrap.appendChild(addBtn);
  return wrap;
}
async function toggleReaction(path, msgKey, emoji){ if(!db || !gcUser) return; var myKey=key(gcUser); var ref=db.ref(path+'/'+msgKey+'/reactions/'+emoji+'/'+myKey); try{ var snap=await ref.get(); if(snap.exists()){ await ref.remove(); } else { await ref.set(true); var cnt=await incrementStat(myKey,'reactions',1); if(cnt>=25) awardBadge(myKey,'reactor'); } }catch(e){ console.warn('[Starfall] reaction failed:',e.message); } }

/* ============ TIC TAC TOE ============ */

/* ============ AUTH ============ */
var shopState=null;
var shopSessionReadyPromise=Promise.resolve();
var shopCosmeticQueue=new Set();
var shopCosmeticTimer=null;
var shopCosmeticsUnavailable=false;
var shopPendingActions=new Set();
function isShopStorageUnavailable(message){
  return message.indexOf('configured')!==-1||message.indexOf('Firestore is enabled')!==-1;
}
async function shopApi(path,options){
  var controller=new AbortController();
  var timeout=setTimeout(function(){ controller.abort(); },10000);
  var response;
  try{
    response=await fetch('/api/shop'+path,Object.assign({credentials:'same-origin',headers:{'Content-Type':'application/json'},signal:controller.signal},options||{}));
  }finally{ clearTimeout(timeout); }
  if(response.status===204) return {};
  var data=await response.json().catch(function(){ return {}; });
  if(!response.ok){ var error=new Error(data.error||'Star Shop request failed.'); error.status=response.status; throw error; }
  return data;
}
async function establishShopSession(username,password){
  await shopApi('/session',{method:'POST',body:JSON.stringify({username:username,password:password})});
  await claimDailyShopReward();
}
async function refreshShopSession(){
  await shopApi('/session/refresh',{method:'POST',body:'{}'});
  await claimDailyShopReward();
}
async function claimDailyShopReward(){
  try{
    var daily=await shopApi('/daily',{method:'POST',body:'{}'});
    if(daily.awarded) toast('Daily login: +'+daily.awarded+' Stars','success');
  }catch(error){ console.warn('[Starfall] daily Stars unavailable:',error.message); }
}
async function loadStarShop(){
  var grid=$('shop-grid'); if(!grid) return;
  if(!gcUser){
    $('shop-balance').textContent='Sign in first';
    $('shop-earnings').textContent='Sign in to Starfall Chat first. Stars are earned from daily login and public chat activity.';
    grid.innerHTML='<div class="shop-loading">Sign in to Chat to browse your Star Shop.<br><button class="btn primary" type="button" style="margin-top:12px" onclick="goTab(\'chat\',document.querySelector(\'.nav-link[data-tab=chat]\'))">Open Chat</button></div>';
    return;
  }
  grid.innerHTML='<div class="shop-loading">Loading your Star Shop…</div>';
  $('shop-error').textContent='';
  $('shop-reauth').hidden=true;
  try{
    await shopSessionReadyPromise;
    shopState=await shopApi('/state');
    renderStarShop();
    queueCosmeticHydration([gcUser]);
  }catch(error){
    $('shop-balance').textContent='Unavailable';
    $('shop-earnings').textContent='Your Stars are saved securely by Starfall.';
    grid.innerHTML='<div class="shop-loading">Shop items will appear when Starfall shop storage is ready.</div>';
    $('shop-error').textContent=error.message;
    $('shop-reauth').hidden=error.status!==401;
  }
}
async function reauthenticateShop(event){
  if(event) event.preventDefault();
  var password=$('shop-reauth-password').value;
  var button=$('shop-reauth-button');
  if(!password||!gcUser) return;
  button.disabled=true;
  button.textContent='Reconnecting…';
  $('shop-error').textContent='';
  try{
    await establishShopSession(gcUser,password);
    $('shop-reauth-password').value='';
    $('shop-reauth').hidden=true;
    await loadStarShop();
    refreshVisibleCosmetics();
  }catch(error){ $('shop-error').textContent=error.message; }
  finally{ button.disabled=false; button.textContent='Reconnect'; }
}
var shopFilter='all';
var shopQuery='';
function shopCategoryLabel(category){
  return {avatar_decoration:'Avatar decoration',profile_effect:'Profile effect',nameplate:'Nameplate'}[category]||category;
}
function refreshVisibleCosmetics() {
  if (!gcUser) return;
  var cosmetics = {};
  Object.keys(shopState.equipped || {}).forEach(function (category) {
    var item = (shopState.catalog || []).find(function (candidate) { return candidate.id === shopState.equipped[category]; });
    if (item) cosmetics[category] = { name: item.name, color: item.color, style: item.style, asset: item.asset };
  });
  var mine = {}; mine[key(gcUser)] = cosmetics;
  shopCosmeticCache[key(gcUser)] = { at: Date.now(), data: cosmetics };   /* we just learned the truth, no refetch needed */
  persistCosmeticCache();
  applyShopCosmetics(mine);
}
async function purchaseShopItem(itemId){
  if(shopPendingActions.has(itemId)) return;
  shopPendingActions.add(itemId);
  renderStarShop();
  try{
    var result=await shopApi('/purchase',{method:'POST',body:JSON.stringify({itemId:itemId})});
    shopState.stars=result.stars;
    shopState.owned=result.owned;
    shopState.equipped=result.equipped;
    toast('Purchased and equipped','success');
    await loadStarShop();
    refreshVisibleCosmetics();
  }catch(error){ $('shop-error').textContent=error.message; }
  finally{ shopPendingActions.delete(itemId); if(shopState) renderStarShop(); }
}
async function equipShopItem(itemId,category){
  if(shopPendingActions.has(itemId)||shopPendingActions.has(category)) return;
  shopPendingActions.add(itemId); shopPendingActions.add(category); renderStarShop();
  try{
    await shopApi('/equip',{method:'POST',body:JSON.stringify({itemId:itemId,category:category})});
    toast('Cosmetic equipped','success');
    await loadStarShop();
    refreshVisibleCosmetics();
  }catch(error){ $('shop-error').textContent=error.message; }
  finally{ shopPendingActions.delete(itemId); shopPendingActions.delete(category); if(shopState) renderStarShop(); }
}
async function unequipShopItem(category){
  if(shopPendingActions.has(category)) return;
  shopPendingActions.add(category); renderStarShop();
  try{
    await shopApi('/equip',{method:'POST',body:JSON.stringify({category:category,unequip:true})});
    toast('Cosmetic removed','success');
    await loadStarShop();
    refreshVisibleCosmetics();
  }catch(error){ $('shop-error').textContent=error.message; }
  finally{ shopPendingActions.delete(category); if(shopState) renderStarShop(); }
}
async function grantShopStars(){
  var username=$('shop-grant-user').value.trim();
  var amount=Number($('shop-grant-amount').value);
  if(!username||!Number.isInteger(amount)||amount<1||amount>150){
    $('shop-error').textContent='Enter a username and a grant from 1 to 150 Stars.';
    return;
  }
  try{
    var result=await shopApi('/grant',{method:'POST',body:JSON.stringify({username:username,amount:amount})});
    $('shop-grant-user').value='';
    toast('Granted '+result.amount+' Stars to '+result.username,'success');
    await loadStarShop();
  }catch(error){ $('shop-error').textContent=error.message; }
}
var shopCosmeticCache = {}, SHOP_COSMETIC_TTL = 5 * 60 * 1000, SHOP_COSMETIC_STORE = 'sf_cosmetics_v1';
try {                                    /* survive page reloads within the TTL */
  var _cc = JSON.parse(sessionStorage.getItem(SHOP_COSMETIC_STORE) || '{}'), _cn = Date.now();
  for (var _ck in _cc) if (_cn - _cc[_ck].at < SHOP_COSMETIC_TTL) shopCosmeticCache[_ck] = _cc[_ck];
} catch (e) {}
var _cosmeticSaveTimer = 0;
function persistCosmeticCache() {
  clearTimeout(_cosmeticSaveTimer);
  _cosmeticSaveTimer = setTimeout(function () { try { sessionStorage.setItem(SHOP_COSMETIC_STORE, JSON.stringify(shopCosmeticCache)); } catch (e) {} }, 800);
}
/* cache-first: users fetched in the last 5 minutes are applied from memory, never re-requested */
function queueCosmeticHydration(usernames) {
  if (!gcUser || shopCosmeticsUnavailable) return;
  var now = Date.now(), hit = null;
  (usernames || []).forEach(function (username) {
    var userKey = key(username); if (!userKey) return;
    var c = shopCosmeticCache[userKey];
    if (c && now - c.at < SHOP_COSMETIC_TTL) { if (!hit) hit = {}; hit[userKey] = c.data; }
    else shopCosmeticQueue.add(userKey);
  });
  if (hit) applyShopCosmetics(hit);
  if (!shopCosmeticQueue.size || shopCosmeticTimer) return;
  shopCosmeticTimer = setTimeout(async function () {
    shopCosmeticTimer = null;
    var users = Array.from(shopCosmeticQueue).slice(0, 40);
    users.forEach(function (userKey) { shopCosmeticQueue.delete(userKey); });
    if (!users.length) return;
    try {
      var result = await shopApi('/cosmetics?users=' + encodeURIComponent(users.join(',')));
      var all = result.cosmetics || {}, stamp = Date.now();
      users.forEach(function (userKey) { shopCosmeticCache[userKey] = { at: stamp, data: all[userKey] || {} }; });
      persistCosmeticCache();
      applyShopCosmetics(all);
      if (shopCosmeticQueue.size) queueCosmeticHydration([]);
    } catch (error) {
      if (error.status !== 401 && !isShopStorageUnavailable(error.message) && error.message.indexOf('Sign in') === -1) {
        console.warn('[Starfall] profile cosmetics unavailable:', error.message);
      }
      if (isShopStorageUnavailable(error.message)) shopCosmeticsUnavailable = true;
    }
  }, 100);
}
async function initChat(){
  var boot=$('gc-boot'); if(boot) boot.style.display='none';
  var authEl=$('gc-auth'); if(authEl) authEl.style.display='flex';
  try{ var s=localStorage.getItem('star_session'); if(s){ var snap=await db.ref('users/'+key(s)).get(); if(snap.exists()){ var d=snap.val(); var banInfo=await checkBan(d.username); if(!banInfo) return gcLoginUser(d.username, d.pfp||null, null); } } }catch(e){ console.warn('[Starfall] session restore failed:',e.message); }
}
function switchAuth(m){
  gcAuthMode=m;
  $('gct-login').classList.toggle('active',m==='login');
  $('gct-signup').classList.toggle('active',m==='signup');
  $('gc-pw2-wrap').style.display=m==='signup'?'flex':'none';
  $('gc-auth-btn').textContent=m==='login'?'Sign in':'Create account';
  $('gc-auth-title').textContent=m==='login'?'Welcome back':'Create your account';
  $('gc-auth-subtitle').textContent=m==='login'?'Sign in to continue':'Create an account to join Starfall Chat';
  $('gc-forgot-row').style.display=m==='login'?'flex':'none';
  $('gc-auth-footer-text').textContent=m==='login'?"Don't have an account?":'Already have an account?';
  $('gc-auth-mode-link').textContent=m==='login'?'Sign up':'Log in';
  $('gc-err').textContent='';
}
function showPasswordResetHelp(){
  toast('Password reset is not available yet. Contact a Starfall Chat admin for help.','warn');
}
window.submitAuth = submitAuth; window.switchAuth = switchAuth; window.showPasswordResetHelp = showPasswordResetHelp; window.acceptTos = acceptTos;
(function wireAuth(){
  $('gct-login').addEventListener('click',function(){ switchAuth('login'); });
  $('gct-signup').addEventListener('click',function(){ switchAuth('signup'); });
  $('gc-auth-mode-link').addEventListener('click',function(){ switchAuth(gcAuthMode==='login'?'signup':'login'); });
  $('gc-auth-btn').addEventListener('click',function(){ submitAuth(); });
  $('gc-pw').addEventListener('keydown',function(e){ if(e.key==='Enter') submitAuth(); });
  $('gc-pw2').addEventListener('keydown',function(e){ if(e.key==='Enter') submitAuth(); });
})();
async function submitAuth(){
  var un=$('gc-un').value.trim(), pw=$('gc-pw').value, pw2=$('gc-pw2').value;
  $('gc-err').textContent='';
  if(un.length<2){ $('gc-err').textContent='Username too short (min 2).'; return; }
  if(pw.length<4){ $('gc-err').textContent='Password too short (min 4).'; return; }
  if(!db){ $('gc-err').textContent='Not connected.'; return; }
  if(containsProfanity(un) || badUsername(un)){ $('gc-err').textContent='That username is not allowed.'; return; }
  if(gcAuthMode==='signup' && !isAdmin() && impersonatesAdmin(un)){ $('gc-err').textContent='That username resembles an admin.'; return; }
  var btn=$('gc-auth-btn'); btn.disabled=true; btn.textContent='...';
  try{
    var k=key(un);
    if(gcAuthMode==='signup'){
      if(pw!==pw2) throw new Error('Passwords do not match.');
      var exists=await db.ref('users/'+k).get(); if(exists.exists()) throw new Error('Username taken.');
      var salt=randomSaltHex(); var hash=await hashPassword(pw, salt);
      await db.ref('users/'+k).set({username:un,passwordHash:'v2$'+salt+'$'+hash,createdAt:Date.now()});
      showTos(un,null,pw);
    } else {
      var snap=await db.ref('users/'+k).get(); if(!snap.exists()) throw new Error('Username not found.');
      var d=snap.val(); var stored=d.passwordHash || ''; var ok=false;
      if(stored.indexOf('v2$')===0){ var parts=stored.split('$'); var got=await hashPassword(pw, parts[1]); ok=(got===parts[2]); } else { var legacy=await sha256('starfall_'+pw); ok=(legacy===stored); }
      if(!ok) throw new Error('Incorrect password.');
      var banInfo=await checkBan(d.username); if(banInfo){ throw new Error(banInfo.permanent?'Permanently banned.':'Banned until '+new Date(banInfo.expiresAt).toLocaleString()); }
      var tosOk=localStorage.getItem('star_tos_'+key(un))==='1';
      if(!tosOk){ showTos(d.username, d.pfp||null,pw); return; }
      await gcLoginUser(d.username, d.pfp||null, pw);
    }
  }catch(e){ var em=String(e.message||'Something went wrong.'); if(em.toLowerCase().indexOf('permission')!==-1) em='Database permission denied.'; $('gc-err').textContent=em; } finally { btn.disabled=false; btn.textContent = gcAuthMode==='login'?'Sign in':'Create account'; }
}
var tosPending=null;
function showTos(username,pfp,password){ tosPending={username:username,pfp:pfp,password:password}; if(currentTab==='chat') setAppRoute('login'); $('gc-auth').style.display='none'; $('tos-modal').classList.add('open'); var body=$('tos-body'); body.scrollTop=0; $('tos-accept').style.opacity='.3'; $('tos-accept').style.pointerEvents='none'; $('tos-hint').textContent='Scroll to the end to enable the button.'; body.onscroll=function(){ checkTosScroll(body); }; checkTosScroll(body); }
function checkTosScroll(el){ var atBottom=el.scrollHeight-el.scrollTop-el.clientHeight<20; if(atBottom){ $('tos-accept').style.opacity='1'; $('tos-accept').style.pointerEvents='auto'; $('tos-hint').textContent='you can accept now'; } }
$('tos-accept').addEventListener('click',acceptTos);
function acceptTos(){ if(!tosPending) return; var pending=tosPending; localStorage.setItem('star_tos_'+key(pending.username),'1'); $('tos-modal').classList.remove('open'); tosPending=null; gcLoginUser(pending.username,pending.pfp,pending.password); }

async function gcLoginUser(username,pfp,plainPw){
  gcUser=username; gcPfp=pfp;
  if(currentTab==='chat') setAppRoute('chat');
  shopSessionReadyPromise=(plainPw?establishShopSession(username,plainPw):refreshShopSession()).catch(function(e){
    if(e.status!==401) console.warn('[Starfall] secure shop sign-in unavailable:',e.message);
  });
  if(!authUid && auth){ try{ var cred = await auth.signInAnonymously(); authUid = cred.user.uid; }catch(e){ console.warn('[Starfall] auth wait failed:', e.message); } }
  if(authUid){
    try{ await db.ref('uids/'+authUid).set({username: username, key: key(username)}); await db.ref('users/'+key(username)+'/uid').set(authUid); }catch(e){ console.warn('[Starfall] uids write failed:', e.message); }
    if(plainPw){ try{ var hs = await db.ref('users/'+key(username)+'/passwordHash').get(); var storedHash = hs.val() || ''; if(storedHash.indexOf('v2$')!==0){ var saltHex = randomSaltHex(); var newHash = await hashPassword(plainPw, saltHex); await db.ref('users/'+key(username)+'/passwordHash').set('v2$'+saltHex+'$'+newHash);  } }catch(e){ console.warn('[Starfall] hash upgrade failed:', e.message); } }
  }
  if(!pfp){ try{ var s=await db.ref('users/'+key(username)+'/pfp').get(); if(s.exists()) gcPfp=s.val(); }catch(e){} }
  try{ localStorage.setItem('star_session',username); }catch(e){}
  $('gc-auth').style.display='none';
  $('gc-shell').style.display='grid';
  $('gc-my-name').textContent=username;
  renderMyAvatar();
  $('gc-my-role').textContent=isOwner(username)?'Owner':isAdmin()?'Admin':'Member';
  $('gc-my-av').classList.remove('admin-av');
  $('gc-clear-global').style.display='none';
  if(isAdmin()||isOwner(username)){ $('gc-my-av').classList.add('admin-av'); $('gc-clear-global').style.display='inline-flex'; $('admin-panel').classList.add('show'); $('moderation-card').style.display='block'; var sw=$('sw-image-uploads'); if(sw) sw.checked = IMAGE_UPLOADS_ENABLED; }
  awardBadge(key(username),'newcomer');
  try{
    var pRef=db.ref('presence/'+key(username));
    pRef.set({online:true,lastSeen:Date.now(),username:username,pfp:gcPfp||''});
    pRef.onDisconnect().set({online:false,lastSeen:Date.now(),username:username,pfp:gcPfp||''});
    var presRef=db.ref('presence'); var presH=function(snap){ presence=snap.val()||{}; renderFriendList(); renderMemberList(); try{ restyleChatNames(); }catch(e){} };
    presRef.on('value',presH); addUnsub(function(){ presRef.off('value',presH); });
  }catch(e){}
  injectFriendsSidebar();
  setupFriendsListeners();
  prefetchFriends();
  setupTimeoutListener();
  activeChatRoom='general'; selectChatRoom('general'); loadDmList(); loadGrpList(); setupNotifDots(); setupLiveBan();
}
function injectFriendsSidebar(){
  var dmList=$('gc-dm-list'); if(!dmList) return;
  if(!$('sf-friend-reqs')){ var reqEl=document.createElement('div'); reqEl.id='sf-friend-reqs'; dmList.parentNode.insertBefore(reqEl,dmList); }
  if(!$('sf-friend-list')){ var frEl=document.createElement('div'); frEl.id='sf-friend-list'; dmList.parentNode.insertBefore(frEl,dmList); }
}
function gcLogout(){
  shopApi('/logout',{method:'POST',body:'{}'}).catch(function(e){ console.warn('[Starfall] shop sign-out failed:',e.message); });
  if(gcUser && db){ db.ref('presence/'+key(gcUser)).set({online:false,lastSeen:Date.now(),username:gcUser}).catch(function(){}); }
  gcUser=null; gcPfp=null;
  if(currentTab==='chat') setAppRoute('login');
  try{ localStorage.removeItem('star_session'); }catch(e){}
  cleanup();
  if(banListener){ banListener(); banListener=null; }
  if(banCountdown){ clearInterval(banCountdown); banCountdown=null; }
  dmTo=null; activeGrp=null; activeGrpData=null;
  activeChatRoom='general'; roomUnsub=null;
  userCache={}; myFriends={}; myFriendReqs={};
  friendsUnsubs.forEach(function(f){ try{ f(); }catch(e){} }); friendsUnsubs=[];
  sfgClearAll();
  replyState.global=null; replyState.dm=null; replyState.group=null;
  closeMsgDropdown();
  $('gc-shell').style.display='none';
  $('gc-auth').style.display='flex';
  $('gc-un').value=''; $('gc-pw').value=''; $('gc-pw2').value='';
  $('gc-err').textContent='';
  $('admin-panel').classList.remove('show');
  $('moderation-card').style.display='none';
  switchAuth('login');
}
function gcTab(which){
  if(which !== 'global') clearReply('global');
  if(which !== 'dms') clearReply('dm');
  if(which !== 'groups') clearReply('group');
  $$('.gc-room-link').forEach(function(t){ t.classList.toggle('active',t.dataset.gctab===which); });
  $$('.gc-room-channel').forEach(function(t){
    var selected=which==='global'&&t.dataset.roomChannel===activeChatRoom;
    t.classList.toggle('active',selected);
    t.setAttribute('aria-pressed',selected?'true':'false');
  });
  $('gc-sec-global').hidden = which!=='global';
  $('gc-sec-dms').hidden = which!=='dms';
  $('gc-sec-groups').hidden = which!=='groups';
  $('gc-shell').classList.toggle('is-room',which==='global');
  $('gc-shell').classList.remove('members-open');
  if(which==='global'){
    $('gc-room-title').textContent=activeChatRoom;
    $('gc-room-topic').textContent=chatRoomTopic(activeChatRoom);
    $('gc-room-mark').textContent='#';
  }else{
    $('gc-room-title').textContent=which==='dms'?'Direct messages':'Groups';
    $('gc-room-topic').textContent=which==='dms'?'Private conversations with community members.':'Your group conversations.';
    $('gc-room-mark').textContent=which==='dms'?'✉':'◉';
  }
  if(which==='dms'){ $('dm-dot').classList.remove('show'); dmUnread={}; renderFriendList(); }
  if(which==='groups'){ $('grp-dot').classList.remove('show'); grpUnread={}; }
}

/* ============ PFP ============ */
var PFP_EMOJIS=['\uD83D\uDE0E','\uD83D\uDD25','\uD83D\uDC51','\uD83D\uDC80','\uD83C\uDFAE','\uD83C\uDF19','\u26A1','\uD83E\uDD16','\uD83D\uDC09','\uD83D\uDC7E','\uD83E\uDD8A','\uD83D\uDC3A','\uD83C\uDFAD','\uD83E\uDD77','\uD83C\uDF00','\uD83D\uDC8E','\uD83C\uDF0A','\uD83C\uDFAF','\uD83C\uDF38','\u2B50','\uD83E\uDE90','\uD83C\uDF0C'];
function renderAvatar(el,username,pfp){ if(!el) return; if(pfp && (pfp.indexOf('data:')===0 || pfp.indexOf('http')===0)) el.innerHTML='<img src="'+escAttr(pfp)+'" onerror="this.onerror=null;this.src=\'/starfall-logo.png\';this.style.objectFit=\'contain\';this.style.padding=\'4px\'">'; else if(pfp){ el.innerHTML=esc(pfp); el.style.fontSize='0.95rem'; } else { el.innerHTML='<img src="/starfall-logo.png" alt="" style="width:72%;height:72%;object-fit:contain">'; } }
function renderMyAvatar(){ renderAvatar($('gc-my-av'),gcUser,gcPfp); }
function getSafeProfileBannerUrl(value){
  if(typeof value!=='string'||!value.trim()) return '';
  try{
    var url=new URL(value,location.origin);
    if(url.protocol!=='https:'&&url.origin!==location.origin) return '';
    return url.href;
  }catch(e){ return ''; }
}
/*BANNER_START*/
var BANNER_ASPECT=2.5;
function clampNum(n,lo,hi){ n=Number(n); if(!isFinite(n)) return lo; return Math.min(hi,Math.max(lo,n)); }
function parseBannerValue(value){
  var url=getSafeProfileBannerUrl(value);
  if(!url) return null;
  var pos={x:.5,y:.5,z:1,r:0};
  try{
    var u=new URL(url);
    var m=/^#sfb=([0-9.]+),([0-9.]+),([0-9.]+),([0-9.]+)$/.exec(u.hash);
    if(m){ pos.x=clampNum(m[1],0,1); pos.y=clampNum(m[2],0,1); pos.z=clampNum(m[3],1,4); pos.r=clampNum(m[4],0,50); }
    u.hash='';
    url=u.href;
  }catch(e){}
  return {url:url,pos:pos};
}
function bannerValueFor(url,pos){
  var clean=String(url).split('#')[0];
  var nums=[pos.x,pos.y,pos.z,pos.r].map(function(n){ return String(Math.round(Number(n)*1000)/1000); });
  return clean+'#sfb='+nums.join(',');
}
function bannerLayout(pos){
  var r=pos.r, z=pos.z;
  var baseW=r>=1?r*100:100, baseH=r>=1?100:100/r;
  var w=baseW*z, h=baseH*z;
  return {w:w,h:h,left:-(w-100)*pos.x,top:-(h-100)*pos.y};
}
/*BANNER_END*/
function applyBannerImagePos(img,pos){
  if(!pos.r){ img.style.width=''; img.style.height=''; img.style.left=''; img.style.top=''; img.style.objectFit='cover'; return; }
  var l=bannerLayout(pos);
  img.style.objectFit='fill';
  img.style.width=l.w+'%'; img.style.height=l.h+'%';
  img.style.left=l.left+'%'; img.style.top=l.top+'%';
}
function buildBannerLayer(value){
  var parsed=parseBannerValue(value);
  if(!parsed) return null;
  var layer=document.createElement('div');
  layer.className='sf-custom-banner';
  var img=document.createElement('img');
  img.className='sf-banner-img';
  img.alt=''; img.draggable=false; img.decoding='async';
  img.src=parsed.url;
  applyBannerImagePos(img,parsed.pos);
  layer.appendChild(img);
  return layer;
}
function applyCustomProfileBanner(root,value){
  if(!root) return;
  var old=root.querySelector(':scope > .sf-custom-banner');
  if(old) old.remove();
  root.classList.remove('has-custom-profile-banner','has-profile-banner-layer');
  root.style.removeProperty('--custom-profile-banner-image');
  var layer=buildBannerLayer(value);
  if(!layer) return;
  root.classList.add('has-profile-banner-layer');
  root.insertBefore(layer,root.firstChild);
}
function renderCustomProfileBannerPreview(value){
  var preview=$('custom-profile-banner-preview');
  var remove=$('remove-profile-banner');
  var adjust=$('adjust-profile-banner');
  if(!preview) return;
  preview.innerHTML='';
  var layer=buildBannerLayer(value);
  if(layer) preview.appendChild(layer);
  if(remove) remove.hidden=!layer;
  if(adjust) adjust.hidden=!layer;
}
function renderPfpDisplay(){ var el=$('pfp-display'); if(!el) return; if(gcPfp && (gcPfp.indexOf('data:')===0 || gcPfp.indexOf('http')===0)) el.innerHTML='<img src="'+escAttr(gcPfp)+'">'; else if(gcPfp){ el.innerHTML=gcPfp; el.style.fontSize='2.5rem'; } else { el.textContent=initial(gcUser); el.style.fontSize='2rem'; } }
async function setPfp(v){ if(!db || !gcUser) return; gcPfp=v; try{ await db.ref('users/'+key(gcUser)+'/pfp').set(v); if(userCache[key(gcUser)]) userCache[key(gcUser)].pfp=v; await db.ref('presence/'+key(gcUser)).update({pfp:v}); renderPfpDisplay(); renderMyAvatar(); renderMemberList(); var st=$('pfp-status'); if(st){ st.textContent='updated'; setTimeout(function(){ st.textContent=''; },2400); } }catch(e){ var st2=$('pfp-status'); if(st2) st2.textContent='error: '+e.message; } }
async function uploadPfp(input){
  var f=input.files[0]; if(!f) return;
  if(f.size>2*1024*1024){ var st0=$('pfp-status'); if(st0) st0.textContent='max 2MB'; return; }
  var st=$('pfp-status'); if(st) st.textContent='uploading...';
  try{ var compressed = await compressImage(f, 512, 0.85); var url = await uploadImage(compressed); await setPfp(url); }
  catch(e){ var st2=$('pfp-status'); if(st2) st2.textContent='upload failed: '+e.message; }
  input.value='';
}
async function isAnimatedImage(file){
  try{
    if(file.type==='image/gif') return true;
    var buf=new Uint8Array(await file.slice(0,65536).arrayBuffer());
    var text=function(a,b){ var out=''; for(var i=a;i<b&&i<buf.length;i++) out+=String.fromCharCode(buf[i]); return out; };
    if(text(1,4)==='PNG') return text(0,buf.length).indexOf('acTL')>-1;
    if(text(0,4)==='RIFF'&&text(8,12)==='WEBP') return text(12,16)==='VP8X'&&(buf[20]&2)===2;
  }catch(e){}
  return false;
}
var bannerEdit=null;
function setBannerStatus(message){ var status=$('profile-banner-status'); if(status) status.textContent=message||''; }
function ensureBannerEditor(){
  var existing=$('banner-editor'); if(existing) return existing;
  var d=document.createElement('div');
  d.id='banner-editor'; d.className='modal-overlay'; d.style.display='none';
  d.innerHTML='<div class="modal" style="max-width:440px">'
    +'<h3>Edit banner</h3>'
    +'<p class="sf-banner-hint">Drag the picture to choose what shows. Use the slider to zoom. GIFs stay animated.</p>'
    +'<div class="sf-banner-frame" id="banner-edit-frame"><img class="sf-banner-img" id="banner-edit-img" alt="" draggable="false"></div>'
    +'<label class="sf-banner-zoom"><span>Zoom</span><input type="range" id="banner-edit-zoom" min="1" max="3" step="0.01" value="1"></label>'
    +'<div id="banner-edit-status" role="status" class="sf-banner-status"></div>'
    +'<div class="custom-profile-banner-actions">'
    +'<button class="btn ghost" type="button" id="banner-edit-reset">Reset</button>'
    +'<button class="btn ghost" type="button" id="banner-edit-cancel">Cancel</button>'
    +'<button class="btn primary" type="button" id="banner-edit-save">Save banner</button>'
    +'</div></div>';
  document.body.appendChild(d);
  var frame=$('banner-edit-frame'), img=$('banner-edit-img'), zoom=$('banner-edit-zoom');
  var drag=null;
  frame.addEventListener('pointerdown',function(ev){
    if(!bannerEdit) return;
    drag={id:ev.pointerId,x:ev.clientX,y:ev.clientY,px:bannerEdit.pos.x,py:bannerEdit.pos.y};
    try{ frame.setPointerCapture(ev.pointerId); }catch(e){}
    ev.preventDefault();
  });
  frame.addEventListener('pointermove',function(ev){
    if(!drag||!bannerEdit||ev.pointerId!==drag.id||!bannerEdit.pos.r) return;
    var box=frame.getBoundingClientRect();
    var l=bannerLayout(bannerEdit.pos);
    var overflowX=(l.w-100)/100*box.width, overflowY=(l.h-100)/100*box.height;
    if(overflowX>0.5) bannerEdit.pos.x=clampNum(drag.px-(ev.clientX-drag.x)/overflowX,0,1);
    if(overflowY>0.5) bannerEdit.pos.y=clampNum(drag.py-(ev.clientY-drag.y)/overflowY,0,1);
    applyBannerImagePos(img,bannerEdit.pos);
  });
  var endDrag=function(ev){ if(drag&&ev.pointerId===drag.id) drag=null; };
  frame.addEventListener('pointerup',endDrag);
  frame.addEventListener('pointercancel',endDrag);
  zoom.addEventListener('input',function(){
    if(!bannerEdit) return;
    bannerEdit.pos.z=clampNum(zoom.value,1,3);
    applyBannerImagePos(img,bannerEdit.pos);
  });
  img.addEventListener('load',function(){
    if(!bannerEdit||!img.naturalWidth||!img.naturalHeight) return;
    bannerEdit.pos.r=(img.naturalWidth/img.naturalHeight)/BANNER_ASPECT;
    applyBannerImagePos(img,bannerEdit.pos);
  });
  $('banner-edit-reset').onclick=function(){
    if(!bannerEdit) return;
    bannerEdit.pos.x=.5; bannerEdit.pos.y=.5; bannerEdit.pos.z=1; zoom.value='1';
    applyBannerImagePos(img,bannerEdit.pos);
  };
  $('banner-edit-cancel').onclick=closeBannerEditor;
  $('banner-edit-save').onclick=saveBannerEdit;
  return d;
}
function openBannerEditor(state){
  var modal=ensureBannerEditor();
  bannerEdit=state;
  var img=$('banner-edit-img'), zoom=$('banner-edit-zoom');
  $('banner-edit-status').textContent='';
  zoom.value=String(state.pos.z||1);
  img.style.width=''; img.style.height=''; img.style.left=''; img.style.top='';
  applyBannerImagePos(img,{x:state.pos.x,y:state.pos.y,z:state.pos.z,r:0});
  img.src=state.src;
  modal.style.display='flex';
}
function closeBannerEditor(){
  var modal=$('banner-editor');
  if(modal) modal.style.display='none';
  if(bannerEdit&&bannerEdit.file&&bannerEdit.src){ try{ URL.revokeObjectURL(bannerEdit.src); }catch(e){} }
  bannerEdit=null;
}
async function saveBannerEdit(){
  var edit=bannerEdit;
  if(!edit||!db||!gcUser) return;
  var status=$('banner-edit-status'), button=$('banner-edit-save');
  button.disabled=true;
  try{
    var url=edit.remoteUrl;
    if(edit.file){
      status.textContent='Uploading banner...';
      var animated=await isAnimatedImage(edit.file);
      var toSend=animated?edit.file:await compressImage(edit.file,1600,.82);
      if(toSend.size>8*1024*1024) throw new Error('banners must be 8 MB or smaller');
      url=await uploadImage(toSend);
    }
    var value=getSafeProfileBannerUrl(bannerValueFor(url,edit.pos));
    if(!value) throw new Error('The uploaded image URL was invalid.');
    status.textContent='Saving...';
    await db.ref('users/'+key(gcUser)+'/profileBanner').set(value);
    if(userCache[key(gcUser)]) userCache[key(gcUser)].profileBanner=value;
    try { settingsCachePut({ banner: value }); } catch (e) {}   /* FIX15c: saved banner lands in the settings cache too */
    renderCustomProfileBannerPreview(value);
    var profile=$('profile-modal-inner');
    if(profile&&profile.dataset.cosmeticUser===key(gcUser)) applyCustomProfileBanner(profile,value);
    closeBannerEditor();
    setBannerStatus('Profile banner updated.');
  }catch(error){
    status.textContent='Banner upload failed: '+error.message;
  }finally{ button.disabled=false; }
}
async function uploadCustomProfileBanner(input){
  var file=input.files&&input.files[0];
  if(!file) return;
  if(!file.type||file.type.indexOf('image/')!==0){ setBannerStatus('Choose an image file.'); input.value=''; return; }
  if(file.size>8*1024*1024){ setBannerStatus('Banner images must be 8 MB or smaller.'); input.value=''; return; }
  setBannerStatus('');
  openBannerEditor({file:file,src:URL.createObjectURL(file),pos:{x:.5,y:.5,z:1,r:0}});
  input.value='';
}
async function adjustCustomProfileBanner(){
  if(!db||!gcUser) return;
  var data=await getUserData(key(gcUser));
  var parsed=parseBannerValue(data&&data.profileBanner);
  if(!parsed){ setBannerStatus('Choose a banner first.'); return; }
  setBannerStatus('');
  openBannerEditor({remoteUrl:parsed.url,src:parsed.url,pos:parsed.pos});
}
async function removeCustomProfileBanner(){
  if(!db||!gcUser) return;
  var status=$('profile-banner-status');
  if(status) status.textContent='Removing banner...';
  try{
    await db.ref('users/'+key(gcUser)+'/profileBanner').remove();
    if(userCache[key(gcUser)]) delete userCache[key(gcUser)].profileBanner;
    renderCustomProfileBannerPreview('');
    var profile=$('profile-modal-inner');
    if(profile&&profile.dataset.cosmeticUser===key(gcUser)) applyCustomProfileBanner(profile,'');
    if(status) status.textContent='Custom banner removed.';
  }catch(error){
    if(status) status.textContent='Could not remove banner: '+error.message;
  }
}

/* ============ DEVICE BAN ============ */
var _deviceId=null;
function simpleHash(str){ var h=5381; for(var i=0;i<str.length;i++) h=((h<<5)+h+str.charCodeAt(i))|0; return 'd'+Math.abs(h).toString(16); }
function getDeviceId(){
  if(_deviceId) return _deviceId;
  try{ var c=document.createElement('canvas'); var ctx=c.getContext('2d'); ctx.textBaseline='top'; ctx.font='14px Arial'; ctx.fillStyle='#f60'; ctx.fillRect(125,1,62,20); ctx.fillStyle='#069'; ctx.fillText('sf',2,2); ctx.fillStyle='rgba(102,204,0,0.7)'; ctx.fillText('sf',4,4); var sig=[navigator.userAgent||'',navigator.language||'',screen.width+'x'+screen.height,screen.colorDepth||'',new Date().getTimezoneOffset(),navigator.hardwareConcurrency||'',navigator.platform||'',c.toDataURL().slice(-80)].join('|'); _deviceId=simpleHash('starfall_device_'+sig).slice(0,32); }catch(e){ _deviceId='unknown_'+Date.now(); }
  return _deviceId;
}
async function issueDeviceBan(username){ if(!db) return; try{ var did=getDeviceId(); if(!did||did==='unknown') return; await db.ref('deviceBans/'+did).set({bannedUser:username,bannedAt:Date.now(),permanent:true}); }catch(e){} }
async function checkBan(username){
  if(!db) return false;
  try{ var s=await db.ref('bans/'+key(username)).get(); if(!s.exists()) return false; var b=s.val(); if(b.bannedTarget && b.bannedTarget.toLowerCase()!==username.toLowerCase()) return false; if(b.permanent) return b; if(Date.now()<b.expiresAt) return b; await db.ref('bans/'+key(username)).remove(); return false; }catch(e){ return false; }
}
async function issueBan(target,by,permanent,ms,reason){
  if(!db) return;
  var data = permanent ? {bannedBy:by,bannedTarget:target,permanent:true,bannedAt:Date.now(),reason:reason} : {bannedBy:by,bannedTarget:target,permanent:false,bannedAt:Date.now(),expiresAt:Date.now()+ms,reason:reason};
  await db.ref('bans/'+key(target)).set(data).catch(function(){});
  if(permanent) await issueDeviceBan(target);
  await announceBan(target,by,permanent,ms,reason);
}
async function announceBan(target,by,permanent,ms,reason){
  if(!db) return;
  try{ var dur='permanently'; if(!permanent){ if(ms>=7*864e5) dur='for 1 week'; else if(ms>=864e5) dur='for '+Math.round(ms/864e5)+' day(s)'; else if(ms>=36e5) dur='for '+Math.round(ms/36e5)+' hour(s)'; else dur='for '+Math.round(ms/6e4)+' minute(s)'; } var cleanReason=(reason||'').replace(/^(SLUR|ILLEGAL|THREAT|DOXX|PROFANITY|HARASSMENT|SPAM_CONTENT|IMPERSONATION|Strike \d+ - )/,'').trim()||'TOS violation'; var byLabel = by==='AutoMod' ? 'AutoMod' : by; var text=target+' was banned '+dur+' by '+byLabel+'. ('+cleanReason+')'; await db.ref('globalChat').push({username:'System',text:text,timestamp:Date.now(),system:true}); }catch(e){}
}
async function addStrike(u){ if(!db) return 1; var k=key(u); try{ var s=await db.ref('strikes/'+k).get(); var count=(s.exists()?(s.val().count||0):0)+1; await db.ref('strikes/'+k).set({count:count,lastStrike:Date.now()}); return count; }catch(e){ return 1; } }
async function resetStrikes(u){ if(!db) return; try{ await db.ref('strikes/'+key(u)).remove(); }catch(e){} }

/* ============ ENFORCEMENT ============ */
var msgTimes=[];
async function checkSpam(){
  if(isAdmin() || isOwner(gcUser)) return false;
  var now=Date.now(); msgTimes=msgTimes.filter(function(t){ return now-t<8000; }); msgTimes.push(now);
  if(msgTimes.length>=6){ msgTimes=[]; await issueBan(gcUser,'AutoMod',false,10*60*1000,'Spam flood'); toast('Spam detected - 10-min timeout.','warn'); setTimeout(gcLogout,1600); return true; }
  return false;
}
async function enforceText(verdict,reason){
  if(!gcUser || isAdmin() || isOwner(gcUser)) return false;
  if(!verdict || verdict==='CLEAN') return false;
  var log=verdict+(reason?': '+reason:'');
  if(verdict==='SLUR'||verdict==='ILLEGAL'){ await issueBan(gcUser,'AutoMod',true,0,log); toast('Permanently banned.','warn'); setTimeout(gcLogout,1600); return true; }
  if(verdict==='THREAT'||verdict==='DOXX'){ await issueBan(gcUser,'AutoMod',false,7*864e5,log); toast('Banned 1 week.','warn'); setTimeout(gcLogout,1600); return true; }
  var strikes=await addStrike(gcUser);
  if(strikes>=3){ await issueBan(gcUser,'AutoMod',false,7*864e5,'Strike 3 - '+log); await resetStrikes(gcUser); toast('Strike 3/3 - banned 1 week.','warn'); }
  else { await issueBan(gcUser,'AutoMod',false,10*60*1000,'Strike '+strikes+' - '+log); toast('Strike '+strikes+'/3 - 10-min timeout.','warn'); }
  setTimeout(gcLogout,1600); return true;
}
async function enforceMedia(verdict,reason){
  if(!gcUser || isAdmin() || isOwner(gcUser)) return;
  var log='Media-'+verdict+(reason?'/'+reason:'');
  if(verdict==='EXTREME'){ await issueBan(gcUser,'AutoMod',true,0,log); toast('Permanently banned for explicit content.','warn'); setTimeout(gcLogout,1600); return; }
  if(verdict==='MILD_BAD'){ var s=await addStrike(gcUser); if(s>=3){ await issueBan(gcUser,'AutoMod',false,7*864e5,'Strike 3 - '+log); await resetStrikes(gcUser); toast('Strike 3/3 - banned 1 week.','warn'); } else { await issueBan(gcUser,'AutoMod',false,10*60*1000,'Strike '+s+' - '+log); toast('Strike '+s+'/3 - 10-min timeout.','warn'); } setTimeout(gcLogout,1600); }
}
function quickCheck(text){ if(!gcUser || isAdmin() || isOwner(gcUser)) return 'clean'; if(quickSlur(text)) return 'slur'; if(quickThreat(text)) return 'threat'; if(quickSexual(text)) return 'sexual'; if(quickBad(text)) return 'profanity'; return 'clean'; }
async function handleQuickBan(kind){
  if(!gcUser || isAdmin() || isOwner(gcUser)) return false;
  if(kind==='slur'){ await issueBan(gcUser,'AutoMod',true,0,'Slur (instant)'); toast('Slurs = permanent ban.','warn'); setTimeout(gcLogout,1600); return true; }
  if(kind==='threat'){ await issueBan(gcUser,'AutoMod',false,7*864e5,'Threat (instant)'); toast('Threats = 1-week ban.','warn'); setTimeout(gcLogout,1600); return true; }
  if(kind==='sexual') return await enforceText('SEXUAL_CONTENT','sexual term');
  if(kind==='profanity'){ var s = await addStrike(gcUser); if(s>=3){ await issueBan(gcUser,'AutoMod',false,7*864e5,'Strike 3 - profanity'); await resetStrikes(gcUser); toast('Strike 3/3 - banned 1 week.','warn'); } else { await issueBan(gcUser,'AutoMod',false,10*60*1000,'Strike '+s+' - profanity'); toast('Strike '+s+'/3 - 10-min timeout.','warn'); } setTimeout(gcLogout,1600); return true; }
  return false;
}
function moderateAfterSend(text, path, msgKey){
  if(!msgKey) return;
  if(!gcUser || isAdmin() || isOwner(gcUser)) return;
  (async function(){ try{ var r=await aiModerateText(text); if(r && r.verdict && r.verdict!=='CLEAN'){ try { await db.ref(path+'/'+msgKey).remove(); }catch(e){} await enforceText(r.verdict, r.reason||''); } }catch(e){} })();
}
async function enforceTextFor(target, verdict, reason){
  if(!db || !target) return;
  var tl=String(target).toLowerCase();
  if(CONFIG.admins.super.concat(CONFIG.admins.limited).some(function(a){ return a.toLowerCase()===tl; })) return;
  var ownerList = CONFIG.owners || [CONFIG.owner];
  if(ownerList.some(function(o){ return o && o.toLowerCase()===tl; })) return;
  var log = verdict + (reason?': '+reason:'');
  try{ if(verdict==='SLUR' || verdict==='ILLEGAL'){ await issueBan(target,'AutoMod',true,0,log); return; } if(verdict==='THREAT' || verdict==='DOXX'){ await issueBan(target,'AutoMod',false,7*864e5,log); return; } var strikes=await addStrike(target); if(strikes>=3){ await issueBan(target,'AutoMod',false,7*864e5,'Strike 3 - '+log); await resetStrikes(target); } else { await issueBan(target,'AutoMod',false,10*60*1000,'Strike '+strikes+' - '+log); } }catch(e){}
}
async function scanIncoming(msg, uniqueId){
  if(!db || !gcUser) return;
  if(!msg || msg.system) return;
  var sender=msg.username || msg.from; if(!sender) return;
  if(sender===gcUser) return;
  var sl=String(sender).toLowerCase();
  if(CONFIG.admins.super.concat(CONFIG.admins.limited).some(function(a){ return a.toLowerCase()===sl; })) return;
  var ownerList2 = CONFIG.owners || [CONFIG.owner];
  if(ownerList2.some(function(o){ return o && o.toLowerCase()===sl; })) return;
  var sentAt=msg.timestamp||msg.ts||0; if(sentAt && Date.now()-sentAt>300000) return;   /* older than 5 min: already scanned when it was new */
  if(_scannedMsgs[uniqueId]) return;
  _scannedMsgs[uniqueId]=true;
  var now=Date.now(); if(_recentScan[sl] && now-_recentScan[sl]<3000) return;
  var text=msg.text||''; if(!text) return;
  var verdict=null, reason='';
  if(quickSlur(text)){ verdict='SLUR'; reason='slur'; } else if(quickThreat(text)){ verdict='THREAT'; reason='threat'; } else if(quickSexual(text)){ verdict='SEXUAL_CONTENT'; reason='sexual'; } else if(quickBad(text)){ verdict='PROFANITY'; reason='profanity'; }
  if(!verdict) return;
  _recentScan[sl]=now;
  try{ var already=await checkBan(sender); if(already) return; await enforceTextFor(sender, verdict, reason); }catch(e){}
}
function setupLiveBan(){
  if(!db || !gcUser || isAdmin() || isOwner(gcUser)) return;
  if(banListener){ banListener(); banListener=null; }
  var ref=db.ref('bans/'+key(gcUser));
  var handler=function(snap){ if(!gcUser || !snap.exists()) return; var b=snap.val(); if(b.bannedTarget && b.bannedTarget.toLowerCase()!==gcUser.toLowerCase()) return; if(!b.permanent && Date.now()>=b.expiresAt){ db.ref('bans/'+key(gcUser)).remove(); return; } showBanScreen(b); };
  ref.on('value',handler); banListener=function(){ ref.off('value',handler); };
}
function showBanScreen(b){
  gcUser=null; gcPfp=null;
  try{ localStorage.removeItem('star_session'); }catch(e){}
  cleanup();
  if(banListener){ banListener(); banListener=null; }
  $('gc-shell').style.display='none'; $('gc-auth').style.display='none';
  $('ban-screen').classList.add('open');
  var reason = b.bannedBy==='AutoMod' ? 'Auto-banned by the moderation system.' : 'Banned by an admin ('+(b.bannedBy||'admin')+').';
  var el=$('ban-reason'); if(el) el.textContent=reason;
  if(b.permanent){ var t=$('ban-timer'); if(t) t.style.display='none'; var p=$('ban-perm'); if(p) p.style.display='block'; }
  else { var t2=$('ban-timer'); if(t2) t2.style.display='block'; var p2=$('ban-perm'); if(p2) p2.style.display='none'; startBanCountdown(b.expiresAt); }
}

/* ============ BAN COUNTDOWN ============ */
var _banUntil = 0, _banLastTick = 0;
function banTick(){
  _banLastTick = Date.now();
  var rem = _banUntil - Date.now();
  if(rem <= 0){ if(banCountdown){ clearInterval(banCountdown); banCountdown = null; } var c0 = $('ban-count'); if(c0) c0.textContent = '00:00:00'; setTimeout(function(){ var bs = $('ban-screen'); if(bs) bs.classList.remove('open'); var un = $('unban-notif'); if(un) un.classList.add('open'); }, 800); return; }
  var h = Math.floor(rem/36e5), m = Math.floor((rem%36e5)/6e4), s = Math.floor((rem%6e4)/1000);
  var c = $('ban-count'); if(c) c.textContent = String(h).padStart(2,'0')+':'+String(m).padStart(2,'0')+':'+String(s).padStart(2,'0');
  var u = $('ban-until'); if(u) u.textContent = 'until ' + new Date(_banUntil).toLocaleString();
}
function startBanCountdown(until){
  if(banCountdown) clearInterval(banCountdown);
  until = Number(until);
  if(!isFinite(until) || until <= 0){ var c0 = $('ban-count'); if(c0) c0.textContent = '--:--:--'; var u0 = $('ban-until'); if(u0) u0.textContent = 'invalid ban record'; return; }
  _banUntil = until; _banLastTick = Date.now();
  banCountdown = setInterval(banTick, 1000);
  banTick();
}
(function banWatchdog(){ setInterval(function(){ var bs = $('ban-screen'); if(!bs || !bs.classList.contains('open')) return; if(!_banUntil) return; if(Date.now() - _banLastTick > 2500){ console.warn('[Starfall] ban countdown stalled — restarting'); if(banCountdown) clearInterval(banCountdown); banCountdown = setInterval(banTick, 1000); banTick(); } }, 3000); })();

function dismissBanScreen(){ if(banCountdown){ clearInterval(banCountdown); banCountdown=null; } $('ban-screen').classList.remove('open'); $('gc-auth').style.display='flex'; switchAuth('login'); }
function dismissUnban(){ $('unban-notif').classList.remove('open'); $('gc-auth').style.display='flex'; switchAuth('login'); }
function setupNotifDots(){
  if(!db || !gcUser) return;
  var dmRef=db.ref('userDMs/'+key(gcUser));
  var dmH=function(snap){ var cid=snap.key; if(dmTo && dmCid(gcUser,dmTo)===cid) return; var d=snap.val(); if(d && d.lastMsg){ dmUnread[cid]=true; var el=document.querySelector('.gc-list-item[data-cid="'+cid+'"]'); if(el){ var dot=el.querySelector('.dot'); if(dot) dot.style.display='block'; } $('dm-dot').classList.add('show'); } };
  dmRef.on('child_changed',dmH); addUnsub(function(){ dmRef.off('child_changed',dmH); });
  var grpRef=db.ref('userGroups/'+key(gcUser));
  var grpH=function(snap){ var gid=snap.key; if(activeGrp===gid) return; var d=snap.val(); if(d && d.lastMsg){ grpUnread[gid]=true; var el=document.querySelector('.gc-list-item[data-gid="'+gid+'"]'); if(el){ var dot=el.querySelector('.dot'); if(dot) dot.style.display='block'; } $('grp-dot').classList.add('show'); } };
  grpRef.on('child_changed',grpH); addUnsub(function(){ grpRef.off('child_changed',grpH); });
}

/* ============ PENDING IMAGE ============ */
function checkAndClearPendingImage(msg){
  if(!msg || !msg.imgUrl) return false;
  var sender = msg.username || msg.from;
  if(sender !== gcUser) return false;
  var pid = pendingImageMap[msg.imgUrl];
  if(!pid) return false;
  delete pendingImageMap[msg.imgUrl];
  var el = document.getElementById(pid);
  if(el) el.remove();
  return true;
}

/* ============ MESSAGE RENDER ============ */
/* ============ CHAT: Discord-style messages, formatting, editing, emoji, mentions, shortcuts ============ */
var CHAT_GROUP_MS = 7 * 60 * 1000;
var CHAT_SVG = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
var CHAT_ICON = {
  smile: '<svg ' + CHAT_SVG + '><circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><path d="M9 9h.01M15 9h.01"/></svg>',
  reply: '<svg ' + CHAT_SVG + '><polyline points="9 17 4 12 9 7"/><path d="M20 18v-2a4 4 0 0 0-4-4H4"/></svg>',
  edit:  '<svg ' + CHAT_SVG + '><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
  more:  '<svg ' + CHAT_SVG + '><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/></svg>'
};
function chatDay(t) { return new Date(t).toLocaleDateString([], { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }); }
function chatClock(t) { return new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); }
function chatSameDay(a, b) { return new Date(a).toDateString() === new Date(b).toDateString(); }
function chatGrow(ta) { if (!ta) return; ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 200) + 'px'; }
function chatNearBottom(el) { return !el || el.scrollHeight - el.scrollTop - el.clientHeight < 140; }
function chatMentionsMe(text) { return !!gcUser && new RegExp('(^|[^\\w])@' + gcUser.replace(/[^\w]/g, '') + '(?![\\w])', 'i').test(text || ''); }

/* safe formatter: escape first, then **bold** *italic* __underline__ ~~strike~~ `code` ```blocks``` ||spoiler|| links @mentions */
function fmtChat(text) {
  var stash = [], t = String(text == null ? '' : text);
  function hold(html) { stash.push(html); return '\u0000' + (stash.length - 1) + '\u0000'; }
  t = t.replace(/```([\s\S]*?)```/g, function (_, c) { return hold('<pre class="gc-code">' + esc(c.replace(/^\w*\n/, '').replace(/^\n/, '').replace(/\n$/, '')) + '</pre>'); });
  t = t.replace(/`([^`\n]+)`/g, function (_, c) { return hold('<code>' + esc(c) + '</code>'); });
  t = esc(t);
  t = t.replace(/(https?:\/\/[^\s<]+[^\s<.,;:!?)\]])/g, function (u) { return hold('<a href="' + u + '" target="_blank" rel="noopener noreferrer">' + u + '</a>'); });
  t = t.replace(/\|\|([^|\n]+?)\|\|/g, '<span class="gc-spoiler" onclick="this.classList.add(\'shown\')">$1</span>')
       .replace(/\*\*([^*\n]+?)\*\*/g, '<strong>$1</strong>')
       .replace(/__([^_\n]+?)__/g, '<u>$1</u>')
       .replace(/~~([^~\n]+?)~~/g, '<s>$1</s>')
       .replace(/(^|[\s(])\*([^*\n]+?)\*(?=$|[\s.,!?)])/g, '$1<em>$2</em>')
       .replace(/(^|[\s(])_([^_\n]+?)_(?=$|[\s.,!?)])/g, '$1<em>$2</em>');
  t = t.replace(/(^|[^\w])@([A-Za-z0-9_]{2,20})(?![\w])/g, function (_, pre, name) {
    var me = gcUser && name.toLowerCase() === gcUser.toLowerCase();
    return pre + '<span class="gc-mention' + (me ? ' me' : '') + '">@' + name + '</span>';
  });
  return t.replace(/\u0000(\d+)\u0000/g, function (_, i) { return stash[+i]; });
}
function chatIsJumbo(text) {
  var t = (text || '').trim(); if (!t || t.length > 24) return false;
  try { var pics = t.match(/\p{Extended_Pictographic}/gu); return !!pics && pics.length <= 3 && t.replace(/\p{Extended_Pictographic}|\uFE0F|\u200D|\s/gu, '') === ''; } catch (e) { return false; }
}

function msgEl(msg, msgKey, path, opts) {
  opts = opts || {};
  if (msg.system) { var sd = document.createElement('div'); sd.className = 'gc-msg system'; sd.innerHTML = '<div class="gc-bubble">' + esc(msg.text || '') + '</div>'; return sd; }
  var sender = msg.username || msg.from || '?', self = sender === gcUser;
  var isAdm = CONFIG.admins.super.concat(CONFIG.admins.limited).some(function (a) { return a.toLowerCase() === sender.toLowerCase(); });
  var owner = isOwnerName(sender), prev = opts.prev, ts = msg.timestamp || 0, text = msg.text || '';
  var newDay = !!ts && (!prev || !prev.timestamp || !chatSameDay(prev.timestamp, ts));
  var grouped = !!prev && !prev.system && (prev.username || prev.from) === sender && !msg.replyTo && !newDay && !!ts && !!prev.timestamp && (ts - prev.timestamp) < CHAT_GROUP_MS;
  var d = document.createElement('div');
  d.className = 'gc-msg ' + (self ? 'self' : 'other') + (grouped ? ' grouped' : '') + (newDay ? ' has-day' : '');
  d.dataset.cosmeticUser = key(sender);
  if (!self && chatMentionsMe(text)) d.classList.add('mentioned');

  var pfp = msg.pfp || '';
  var avHtml = '<span class="sf-msg-avatar">' + ((pfp.indexOf('data:') === 0 || /^https?:\/\//i.test(pfp)) ? '<img src="' + escAttr(pfp) + '" alt="" onerror="this.remove()">' : esc(pfp || initial(sender))) + '</span>';
  var content;
  var mediaUrl = msg.imgUrl || msg.gifUrl;
  if (mediaUrl) content = '<div class="sf-img-wrap"><div class="sf-img-shimmer"></div><img src="' + escAttr(mediaUrl) + '" loading="lazy" decoding="async" onload="this.parentNode.classList.add(\'loaded\')" onerror="this.parentNode.classList.add(\'errored\')" onclick="event.stopPropagation();viewImg(\'' + escAttr(mediaUrl) + '\')"></div>';
  else content = fmtChat(text) + (msg.edited ? '<span class="gc-edited">(edited)</span>' : '');
  var quote = '';
  if (msg.replyTo && msg.replyTo.username) quote = '<div class="gc-reply-quote" data-quote-user="' + escAttr(msg.replyTo.username) + '"><span class="who">@' + esc(msg.replyTo.username) + '</span><span class="text">' + esc(msg.replyTo.text || '') + '</span></div>';
  var nameStyle = owner ? ' style="color:#c084fc"' : '';
  var who = '<div class="gc-who"><span class="name sf-name-link' + (isAdm ? ' admin' : '') + '"' + nameStyle + ' data-profile="' + escAttr(sender) + '">' + esc(sender) + '</span>' + (isAdm ? '<span class="gc-badge">ADMIN</span>' : '') + '<span class="time">' + esc(fmtTime(ts)) + '</span></div>';
  d.innerHTML = (newDay ? '<div class="gc-day"><span>' + esc(chatDay(ts)) + '</span></div>' : '') + quote +
    '<div class="gc-line"><div class="gc-gutter">' + (grouped ? '<span class="gc-hovertime">' + esc(ts ? chatClock(ts) : '') + '</span>' : avHtml) + '</div>' +
    '<div class="gc-main">' + (grouped ? '' : who) + '<div class="gc-bubble' + (!mediaUrl && chatIsJumbo(text) ? ' gc-jumbo' : '') + '">' + content + '</div></div></div>';

  var main = d.querySelector('.gc-main');
  var reactNode = renderReactions(msg, msgKey, path);
  main.appendChild(reactNode);
  if (msg.tttGameId) { var boardBox = document.createElement('div'); main.appendChild(boardBox); setTimeout(function () { sfgRenderTtt(msg.tttGameId, boardBox); }, 0); }
  if (msg.gameId && msg.invite) { var invBox = document.createElement('div'); main.appendChild(invBox); setTimeout(function () { sfgRenderInvite(msg.gameId, invBox); }, 0); }
  else if (msg.gameId) { var gBox = document.createElement('div'); main.appendChild(gBox); setTimeout(function () { sfgGameBox(msg.gameId, gBox); }, 0); }

  var editable = self && !mediaUrl && !msg.tttGameId && !!text;
  d._msg = msg; d._key = msgKey; d._path = path; d._text = text; d._editable = editable;
  var tools = document.createElement('div'); tools.className = 'gc-tools';
  function tool(title, icon, fn) { var b = document.createElement('button'); b.type = 'button'; b.title = title; b.setAttribute('aria-label', title); b.innerHTML = icon; b.onclick = function (ev) { ev.stopPropagation(); fn(b); }; tools.appendChild(b); }
  tool('Add reaction', CHAT_ICON.smile, function (b) { openEmojiPickerForMsg(msgKey, path, b); });
  tool('Reply', CHAT_ICON.reply, function () { setReply(replyChannelKeyForPath(path), msg); });
  if (editable) tool('Edit', CHAT_ICON.edit, function () { startEditMsg(d); });
  tool('More', CHAT_ICON.more, function (b) { showMsgDropdown(msg, msgKey, path, b); });
  d.appendChild(tools);

  var bubble = d.querySelector('.gc-bubble'), touch = window.matchMedia && matchMedia('(hover: none)').matches;
  d.addEventListener('click', function (ev) {
    var q = ev.target.closest && ev.target.closest('.gc-reply-quote');
    if (q) { var qUser = q.dataset.quoteUser; if (qUser) openProfile(key(qUser), false); return; }
    if (!touch || ev.target.tagName === 'IMG' || ev.target.closest('a,button,.sf-react-row,textarea')) return;
    if (window.getSelection && String(window.getSelection()).length) return;
    showMsgDropdown(msg, msgKey, path, bubble);
  });
  var nameLink = d.querySelector('.sf-name-link');
  if (nameLink) nameLink.onclick = function (ev) { ev.stopPropagation(); openProfile(key(sender), false); };
  reactNode.addEventListener('click', function (ev) { ev.stopPropagation(); });
  try { scanIncoming(msg, path + '/' + msgKey); } catch (e) {}
  try { var _nsP = presence[key(sender)]; if (_nsP && _nsP.nameStyle) { var _nsEl = d.querySelector('.gc-who .name'); if (_nsEl) { var _ns = parseNameStyle(_nsP.nameStyle); if (_ns) applyNameStyle(_nsEl, _ns); } } } catch (e) {}
  queueCosmeticHydration([sender]);
  return d;
}

/* ---- inline edit (Enter saves, Esc cancels) ---- */
function startEditMsg(d) {
  if (!d || !d._editable || d.classList.contains('editing')) return;
  var bubble = d.querySelector('.gc-bubble'); if (!bubble) return;
  var old = d._text, busy = false;
  d.classList.add('editing');
  bubble.innerHTML = '<textarea class="gc-edit-box" maxlength="500" rows="1" aria-label="Edit message"></textarea><div class="gc-edit-hint">escape to <a data-x="cancel">cancel</a> • enter to <a data-x="save">save</a></div>';
  var ta = bubble.querySelector('textarea'); ta.value = old; chatGrow(ta); ta.focus(); ta.setSelectionRange(old.length, old.length);
  function finish() { d.classList.remove('editing'); bubble.innerHTML = fmtChat(d._text) + (d._msg.edited ? '<span class="gc-edited">(edited)</span>' : ''); }
  async function save() {
    if (busy) return; var t = ta.value.trim();
    if (t === old.trim()) { finish(); return; }
    if (!t) { toast('To remove a message, delete it instead.', 'warn'); return; }
    busy = true;
    var to = await checkTimeout(gcUser); if (to) { toast('You are timed out.', 'warn'); busy = false; return; }
    var qc = quickCheck(t); if (qc !== 'clean') { await handleQuickBan(qc); return; }
    try { await db.ref(d._path + '/' + d._key).update({ text: t, edited: true }); }
    catch (e) { toast('edit failed: ' + e.message, 'warn'); busy = false; return; }
    d._text = t; d._msg.text = t; d._msg.edited = true; finish();
    moderateAfterSend(t, d._path, d._key);
  }
  ta.addEventListener('input', function () { chatGrow(ta); });
  ta.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(); }
    else if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); save(); }
  });
  bubble.querySelector('[data-x="cancel"]').onclick = finish;
  bubble.querySelector('[data-x="save"]').onclick = save;
}
function chatMsgList(ctx) { return $(ctx === 'global' ? 'gc-global-msgs' : ctx === 'dm' ? 'gc-dm-msgs' : 'gc-grp-msgs'); }
function chatCtxOf(ta) { return ta.id === 'gc-global-input' ? 'global' : ta.id === 'gc-dm-input' ? 'dm' : 'group'; }

/* ---- emoji panel (button in the composer) ---- */
var CHAT_EMOJI = {
  'Smileys': '😀 😃 😄 😁 😆 😅 😂 🤣 🥲 😊 😇 🙂 😉 😍 🥰 😘 😋 😛 😜 🤪 🤔 🤨 😐 😑 😶 🙄 😏 😬 😴 🤤 😵 🤯 🥳 😎 🤓 😭 😢 😤 😠 😡 🥺 😱 😨 😰 🤗 🤭 🫡 🫠 😈 💀 👻 🤡',
  'Gestures': '👍 👎 👌 ✌️ 🤞 🤟 🤘 👏 🙌 🫶 🙏 💪 👀 👋 🤝 ☝️ 🫵 ✍️',
  'Hearts & more': '❤️ 🧡 💛 💚 💙 💜 🖤 🤍 💔 💖 💗 💯 ✨ 🔥 ⭐ 🌟 💥 🎉 🎊 💫',
  'Animals': '🐶 🐱 🐭 🐰 🦊 🐻 🐼 🐸 🐵 🦄 🐧 🐦 🦆 🦉 🐙 🦋 🐢 🐍',
  'Food': '🍕 🍔 🍟 🌮 🍿 🍩 🍪 🎂 🍫 🍎 🍌 🍉 🍓 ☕ 🧋 🍜',
  'Fun': '🎮 🕹️ ⚽ 🏀 🎧 🎵 🚀 🌈 🌙 ☀️ ⚡ 💎 👑 🎯 🧠 🤖 👽'
};
function chatEmojiRecent() { try { return JSON.parse(localStorage.getItem('sf_emoji_recent') || '[]'); } catch (e) { return []; } }
function chatEmojiPush(em) { try { var r = chatEmojiRecent().filter(function (x) { return x !== em; }); r.unshift(em); localStorage.setItem('sf_emoji_recent', JSON.stringify(r.slice(0, 16))); } catch (e) {} }
function chatCloseEmoji() { var p = document.querySelector('.gc-emoji-panel'); if (p) p.remove(); }
function chatOpenEmoji(btn, ta) {
  if (document.querySelector('.gc-emoji-panel')) { chatCloseEmoji(); return; }
  var panel = document.createElement('div'); panel.className = 'gc-emoji-panel';
  var cats = {}, recent = chatEmojiRecent();
  if (recent.length) cats['Recently used'] = recent;
  Object.keys(CHAT_EMOJI).forEach(function (k) { cats[k] = CHAT_EMOJI[k].split(' '); });
  var html = '<div class="gc-emoji-scroll">';
  Object.keys(cats).forEach(function (k) { html += '<div class="gc-emoji-cat">' + esc(k) + '</div><div class="gc-emoji-grid">' + cats[k].map(function (em) { return '<button type="button" data-em="' + em + '">' + em + '</button>'; }).join('') + '</div>'; });
  panel.innerHTML = html + '</div>';
  document.body.appendChild(panel);
  var r = btn.getBoundingClientRect(), pw = panel.offsetWidth, ph = panel.offsetHeight;
  panel.style.left = Math.max(8, Math.min(window.innerWidth - pw - 8, r.right - pw)) + 'px';
  panel.style.top = Math.max(8, r.top - ph - 10) + 'px';
  panel.addEventListener('click', function (e) {
    var b = e.target.closest('[data-em]'); if (!b) return;
    var em = b.getAttribute('data-em'), s = ta.selectionStart || ta.value.length, en = ta.selectionEnd || s;
    ta.setRangeText(em, s, en, 'end'); chatEmojiPush(em); chatGrow(ta); ta.dispatchEvent(new Event('input', { bubbles: true }));
    if (!e.shiftKey) chatCloseEmoji();
    ta.focus();
  });
  setTimeout(function () { document.addEventListener('mousedown', function off(e) { if (!panel.contains(e.target) && !btn.contains(e.target)) { chatCloseEmoji(); document.removeEventListener('mousedown', off); } }); }, 10);
}

/* ---- @mention autocomplete ---- */
var _mention = { open: false, items: [], idx: 0, ta: null, from: 0 };
function chatMentionClose() { _mention.open = false; var p = document.querySelector('.gc-mention-pop'); if (p) p.remove(); }
function chatMentionCheck(ta) {
  var pos = ta.selectionStart, m = ta.value.slice(0, pos).match(/(^|\s)@([A-Za-z0-9_]{0,20})$/);
  if (!m) { chatMentionClose(); return; }
  var q = m[2].toLowerCase(), seen = {}, list = [];
  Object.keys(presence || {}).forEach(function (k) { var u = presence[k] || {}, name = u.username || k; if (!seen[name.toLowerCase()]) { seen[name.toLowerCase()] = 1; list.push({ name: name, online: !!u.online }); } });
  list = list.filter(function (u) { return (!gcUser || u.name.toLowerCase() !== gcUser.toLowerCase()) && u.name.toLowerCase().indexOf(q) !== -1; })
    .sort(function (a, b) { var as = a.name.toLowerCase().indexOf(q) === 0 ? 0 : 1, bs = b.name.toLowerCase().indexOf(q) === 0 ? 0 : 1; return as - bs || (b.online - a.online) || a.name.localeCompare(b.name); }).slice(0, 6);
  if (!list.length) { chatMentionClose(); return; }
  _mention.items = list; _mention.idx = 0; _mention.ta = ta; _mention.from = pos - m[2].length - 1; _mention.open = true;
  var pop = document.querySelector('.gc-mention-pop') || document.body.appendChild(Object.assign(document.createElement('div'), { className: 'gc-mention-pop' }));
  pop.innerHTML = '<div class="gc-mention-title">MEMBERS</div>' + list.map(function (u, i) { return '<div class="gc-mention-item' + (i === 0 ? ' sel' : '') + '" data-i="' + i + '"><span class="av">' + esc(initial(u.name)) + '</span>' + esc(u.name) + (u.online ? '<small>online</small>' : '') + '</div>'; }).join('');
  var r = ta.getBoundingClientRect();
  pop.style.left = Math.max(8, r.left) + 'px'; pop.style.bottom = (window.innerHeight - r.top + 12) + 'px';
  pop.onmousedown = function (e) { var it = e.target.closest('.gc-mention-item'); if (it) { e.preventDefault(); chatMentionPick(+it.getAttribute('data-i')); } };
}
function chatMentionPick(i) {
  var u = _mention.items[i], ta = _mention.ta; if (!u || !ta) return;
  var pos = ta.selectionStart;
  ta.setRangeText('@' + u.name + ' ', _mention.from, pos, 'end'); chatMentionClose(); chatGrow(ta); ta.focus();
}
function chatMentionMove(d) {
  _mention.idx = (_mention.idx + d + _mention.items.length) % _mention.items.length;
  document.querySelectorAll('.gc-mention-item').forEach(function (el, i) { el.classList.toggle('sel', i === _mention.idx); });
}

/* ---- composer keys: Enter sends, Shift+Enter = new line, Esc cancels reply, Up edits your last message ---- */
document.addEventListener('keydown', function (e) {
  var ta = e.target; if (!ta || !ta.classList || !ta.classList.contains('gc-textarea')) return;
  var ctx = chatCtxOf(ta);
  if (_mention.open) {
    if (e.key === 'ArrowDown') { e.preventDefault(); chatMentionMove(1); return; }
    if (e.key === 'ArrowUp') { e.preventDefault(); chatMentionMove(-1); return; }
    if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); chatMentionPick(_mention.idx); return; }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); chatMentionClose(); return; }
  }
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); (ctx === 'global' ? sendGlobal : ctx === 'dm' ? sendDm : sendGrp)(); return; }
  if (e.key === 'Escape') { if (replyState[ctx]) { clearReply(ctx); e.stopPropagation(); } return; }
  if (e.key === 'ArrowUp' && !ta.value && !e.shiftKey) {
    var mine = chatMsgList(ctx) ? chatMsgList(ctx).querySelectorAll('.gc-msg.self') : [], last = null;
    for (var i = mine.length - 1; i >= 0; i--) if (mine[i]._editable) { last = mine[i]; break; }
    if (last) { e.preventDefault(); last.scrollIntoView({ block: 'nearest' }); startEditMsg(last); }
  }
});
document.addEventListener('input', function (e) {
  var ta = e.target; if (!ta || !ta.classList || !ta.classList.contains('gc-textarea')) return;
  chatGrow(ta);
  var left = 500 - ta.value.length, box = ta.parentNode;
  if (left <= 100) box.setAttribute('data-count', String(left)); else box.removeAttribute('data-count');
  chatMentionCheck(ta);
});
document.addEventListener('click', function (e) {
  var b = e.target.closest && e.target.closest('[data-emoji-for]'); if (!b) return;
  chatOpenEmoji(b, $(b.getAttribute('data-emoji-for')));
});

/* ---- scroll behaviour: only stick to the bottom if you were there; "Jump to present" otherwise ---- */
function chatJumpBtn(el) { var w = el && el.parentNode; return w && w.querySelector('.gc-jump'); }
function chatAfterAppend(el, wasNear) { el._stuck = wasNear; if (wasNear) el.scrollTop = el.scrollHeight; else { var j = chatJumpBtn(el); if (j) j.hidden = false; } }
function toggleRoomMembers() { var s = $('gc-shell'); if (window.innerWidth > 900) s.classList.toggle('gc-hide-members'); else s.classList.toggle('members-open'); }
(function bindChatScroll() {
  ['gc-global-msgs', 'gc-dm-msgs', 'gc-grp-msgs'].forEach(function (id) {
    var el = $(id); if (!el) return;
    var j = chatJumpBtn(el);
    el._stuck = true;
    el.addEventListener('scroll', function () { el._stuck = chatNearBottom(el); if (j) j.hidden = el.scrollHeight - el.scrollTop - el.clientHeight < 300; }, { passive: true });
    el.addEventListener('load', function (e) { if (e.target && e.target.tagName === 'IMG' && el._stuck) el.scrollTop = el.scrollHeight; }, true);   /* images/GIFs finishing loading must not shove the list */
    if (j) j.onclick = function () { el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' }); j.hidden = true; };
  });
})();

/* ---- quick switcher (Ctrl/Cmd+K) + shortcut help (Ctrl/Cmd+/) ---- */
var _sw = { idx: 0, items: [] };
function chatActive() { var sh = $('gc-shell'); return currentTab === 'chat' && !!sh && sh.style.display !== 'none'; }
function chatSwitcherItems(q) {
  var items = [], ql = q.toLowerCase();
  $$('.gc-room-channel').forEach(function (b) { var n = b.getAttribute('data-room-channel'); items.push({ mark: '#', label: n, hint: 'Channel', go: function () { gcTab('global'); selectChatRoom(n); } }); });
  items.push({ mark: '✉', label: 'Direct messages', hint: 'Tab', go: function () { gcTab('dms'); } });
  items.push({ mark: '◉', label: 'Groups', hint: 'Tab', go: function () { gcTab('groups'); } });
  $$('#gc-dm-list .gc-list-item').forEach(function (el) { var n = el.querySelector('.nm'); if (n) items.push({ mark: '@', label: n.textContent, hint: 'Direct message', go: function () { gcTab('dms'); el.click(); } }); });
  $$('#gc-grp-list .gc-list-item').forEach(function (el) { var n = el.querySelector('.nm'); if (n) items.push({ mark: '◉', label: n.textContent, hint: 'Group', go: function () { gcTab('groups'); el.click(); } }); });
  items = items.filter(function (it) { return !ql || it.label.toLowerCase().indexOf(ql) !== -1; });
  if (/^[A-Za-z0-9_]{2,20}$/.test(q) && !items.some(function (it) { return it.hint === 'Direct message' && it.label.toLowerCase() === ql; })) items.push({ mark: '@', label: 'Message ' + q, hint: 'Start a DM', go: function () { gcTab('dms'); $('gc-dm-target').value = q; startDm(); } });
  return items.slice(0, 12);
}
function chatSwitcherRender() {
  var box = $('gc-switcher-list'); if (!box) return;
  box.innerHTML = _sw.items.length ? _sw.items.map(function (it, i) { return '<div class="gc-switcher-item' + (i === _sw.idx ? ' sel' : '') + '" data-i="' + i + '"><span class="mark">' + esc(it.mark) + '</span>' + esc(it.label) + '<small>' + esc(it.hint) + '</small></div>'; }).join('') : '<div class="gc-switcher-empty">No matches</div>';
  var s = box.querySelector('.sel'); if (s && s.scrollIntoView) s.scrollIntoView({ block: 'nearest' });
}
function chatSwitcherOpen() {
  if (!chatActive()) return;
  var m = $('gc-switcher'), inp = $('gc-switcher-input'); if (!m) return;
  m.hidden = false; inp.value = ''; _sw.idx = 0; _sw.items = chatSwitcherItems(''); chatSwitcherRender(); inp.focus();
}
function chatSwitcherClose() { var m = $('gc-switcher'); if (m) m.hidden = true; }
function chatSwitcherGo(i) { var it = _sw.items[i]; if (!it) return; chatSwitcherClose(); it.go(); setTimeout(function () { var ta = document.querySelector('.gc-sec:not([hidden]) .gc-textarea'); if (ta && ta.offsetParent) ta.focus(); }, 80); }
function chatHelpOpen() { var m = $('gc-help-modal'); if (m) m.hidden = false; }
function chatHelpClose() { var m = $('gc-help-modal'); if (m) m.hidden = true; }
(function bindSwitcher() {
  var inp = $('gc-switcher-input'), list = $('gc-switcher-list'), m = $('gc-switcher'), hm = $('gc-help-modal');
  if (inp) {
    inp.addEventListener('input', function () { _sw.idx = 0; _sw.items = chatSwitcherItems(inp.value.trim()); chatSwitcherRender(); });
    inp.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); _sw.idx = Math.min(_sw.items.length - 1, _sw.idx + 1); chatSwitcherRender(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); _sw.idx = Math.max(0, _sw.idx - 1); chatSwitcherRender(); }
      else if (e.key === 'Enter') { e.preventDefault(); chatSwitcherGo(_sw.idx); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); chatSwitcherClose(); }
    });
  }
  if (list) list.addEventListener('mousedown', function (e) { var it = e.target.closest('.gc-switcher-item'); if (it) { e.preventDefault(); chatSwitcherGo(+it.getAttribute('data-i')); } });
  if (m) m.addEventListener('mousedown', function (e) { if (e.target === m) chatSwitcherClose(); });
  if (hm) hm.addEventListener('mousedown', function (e) { if (e.target === hm) chatHelpClose(); });
})();
document.addEventListener('keydown', function (e) {
  var mod = e.ctrlKey || e.metaKey;
  if (e.key === 'Escape') { if ($('gc-help-modal') && !$('gc-help-modal').hidden) { chatHelpClose(); e.stopPropagation(); } chatCloseEmoji(); chatMentionClose(); return; }
  if (!chatActive()) return;
  if (mod && e.key.toLowerCase() === 'k') { e.preventDefault(); chatSwitcherOpen(); return; }
  if (mod && e.key === '/') { e.preventDefault(); chatHelpOpen(); return; }
  if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown') && !$('gc-sec-global').hidden) {
    e.preventDefault();
    var names = Array.prototype.map.call($$('.gc-room-channel'), function (b) { return b.getAttribute('data-room-channel'); }), i = names.indexOf(activeChatRoom);
    if (i !== -1) selectChatRoom(names[(i + (e.key === 'ArrowDown' ? 1 : -1) + names.length) % names.length]);
  }
}, true);
async function deleteMsg(path){
  if(!db || !path) return;
  try{ var snap=await db.ref(path).get(); if(!snap.exists()) return; var m=snap.val(); var sender=m.username || m.from; var mine = sender===gcUser; if(!isAdmin() && !isOwner(gcUser) && !mine){ toast('not your message','warn'); return; } await db.ref(path).remove(); }catch(e){ toast('delete failed: '+e.message,'warn'); }
}
function viewImg(url){ $('img-view-src').src=url; $('img-view').style.display='flex'; }

/* ============ CLEAR CHAT ============ */
async function clearAll(path, room){
  if(!db) return; if(!isAdmin() && !isOwner(gcUser)){ toast('permission denied','warn'); return; } if(!path){ toast('no path','warn'); return; } if(!confirm('Delete ALL messages in this chat? This cannot be undone.')) return;
  if(room){
    try{
      var roomSnap=await db.ref(path).once('value');
      var roomUpdates={}, roomCount=0;
      roomSnap.forEach(function(child){ if(messageInRoom(child.val(),room)){ roomUpdates[child.key]=null; roomCount++; } });
      if(!roomCount){ toast('channel is already empty','warn'); return; }
      await db.ref(path).update(roomUpdates);
      toast('channel cleared','success');
    }catch(roomError){ toast('channel clear failed: '+roomError.message,'warn'); }
    return;
  }
  try{ await db.ref(path).remove(); toast('chat cleared','success'); return; }catch(e){}
  try{ var snap=await db.ref(path).get(); if(!snap.exists()){ toast('chat is already empty','warn'); return; } var updates={}; var count=0; snap.forEach(function(c){ updates[c.key]=null; count++; }); if(count===0){ toast('chat is already empty','warn'); return; } await db.ref(path).update(updates); toast('cleared '+count+' message'+(count===1?'':'s'),'success'); }catch(e2){ toast('clear failed: '+e2.message,'warn'); }
}
async function clearAllDm(){
  if(!db || !dmTo) return; if(!isAdmin() && !isOwner(gcUser)){ toast('permission denied','warn'); return; }
  var cid=dmCid(gcUser, dmTo); if(!confirm('Delete ALL messages in this DM?')) return;
  try{ await db.ref('dms/'+cid).remove(); toast('DM cleared','success'); return; }catch(e){ try{ var snap=await db.ref('dms/'+cid).get(); if(!snap.exists()){ toast('already empty','warn'); return; } var updates={}; var n=0; snap.forEach(function(c){ updates[c.key]=null; n++; }); if(!n){ toast('already empty','warn'); return; } await db.ref('dms/'+cid).update(updates); toast('cleared '+n+' messages','success'); }catch(e2){ toast('clear failed: '+e2.message,'warn'); } }
}
async function clearAllGrp(){
  if(!db || !activeGrp) return; if(!isAdmin() && !isOwner(gcUser)){ toast('permission denied','warn'); return; }
  if(!confirm('Delete ALL messages in this group?')) return;
  try{ await db.ref('groupMessages/'+activeGrp).remove(); toast('group cleared','success'); return; }catch(e){ try{ var snap=await db.ref('groupMessages/'+activeGrp).get(); if(!snap.exists()){ toast('already empty','warn'); return; } var updates={}; var n=0; snap.forEach(function(c){ updates[c.key]=null; n++; }); if(!n){ toast('already empty','warn'); return; } await db.ref('groupMessages/'+activeGrp).update(updates); toast('cleared '+n+' messages','success'); }catch(e2){ toast('clear failed: '+e2.message,'warn'); } }
}

/* ============ GLOBAL CHAT ============ */
function loadGlobal(){
  if(!db || !gcUser) return;
  if(roomUnsub){ roomUnsub(); roomUnsub=null; }
  var el=$('gc-global-msgs'); el.innerHTML='';
  var path=chatRoomPath(activeChatRoom);
  var ref=db.ref(path).orderByChild('timestamp').limitToLast(300);
  var count=0, prev=null;
  var onAdd=function(snap){
    var msg=snap.val();
    if(!messageInRoom(msg,activeChatRoom)) return;
    count++;
    var ph=el.querySelector('.gc-placeholder'); if(ph) ph.remove();
    checkAndClearPendingImage(msg);
    var _near=chatNearBottom(el);
    el.appendChild(msgEl(msg,snap.key,path,{prev:prev}));
    chatAfterAppend(el,_near);
    prev=msg;
  };
  ref.on('child_added',onAdd);
  var onRem=function(){ reload(el,path,activeChatRoom); }; ref.on('child_removed',onRem);
  var onChg=function(){ reload(el,path,activeChatRoom); }; ref.on('child_changed',onChg);
  var typingOff=watchTyping('global','gc-global-typing');
  roomUnsub=function(){
    ref.off('child_added',onAdd);
    ref.off('child_removed',onRem);
    ref.off('child_changed',onChg);
    if(typingOff) typingOff();
  };
  addUnsub(roomUnsub);
  setTimeout(function(){ if(count===0 && !el.querySelector('.gc-placeholder')){ el.innerHTML='<div class="gc-placeholder"><div class="ic">💬</div><p>nothing here yet. say something.</p></div>'; } },1800);
}
function reload(el,path,room){ db.ref(path).orderByChild('timestamp').limitToLast(room?300:120).once('value',function(s){ var _wasNear=chatNearBottom(el), _st=el.scrollTop; var frag=document.createDocumentFragment(); var prev=null, n=0; s.forEach(function(c){ var m=c.val(); if(room&&!messageInRoom(m,room)) return; n++; frag.appendChild(msgEl(m,c.key,path,{prev:prev})); prev=m; }); el.innerHTML=''; if(n===0) el.innerHTML='<div class="gc-placeholder"><div class="ic">💬</div><p>nothing here yet. say something.</p></div>'; else el.appendChild(frag); el.scrollTop=_wasNear?el.scrollHeight:_st; }); }
async function sendGlobal(){
  if(!db || !gcUser) return;
  var inp=$('gc-global-input'); var text=inp.value.trim(); if(!text) return;
  inp.value=''; chatGrow(inp);
  var to = await checkTimeout(gcUser); if(to){ var rem = Math.max(0, to.expiresAt-Date.now()); var mins = Math.ceil(rem/60000); toast('You are timed out for '+mins+' more minute'+(mins===1?'':'s')+'.','warn'); inp.value=text; chatGrow(inp); return; }
  if(await sfgHandleCommand(text,'global')) return;
  var qc=quickCheck(text); if(qc!=='clean'){ await handleQuickBan(qc); return; }
  if(await checkSpam()) return;
  var ref=null;
  var payload = {username:gcUser,text:text,timestamp:Date.now(),pfp:gcPfp||'',nameStyle:gcNameStyle||null,channel:activeChatRoom};
  var rp = getReplyPayload('global'); if(rp) payload.replyTo = rp;
  var path=chatRoomPath(activeChatRoom);
  try{ ref=await db.ref(path).push(payload); }catch(e){ inp.value=text; chatGrow(inp); toast('message failed: '+e.message,'warn'); return; }
  clearReply('global');
  incrementStat(key(gcUser),'messages',1).then(function(count){ if(count>=100) awardBadge(key(gcUser),'chatterbox'); });
  if(ref&&ref.key) rewardPublicChatMessage(ref.key);
  if(ref && ref.key) moderateAfterSend(text,path,ref.key);
}
async function rewardPublicChatMessage(messageId){
  try{
    var result=await shopApi('/chat-reward',{method:'POST',body:JSON.stringify({messageId:messageId})});
    if(result.awarded&&shopState){
      shopState.stars=result.stars;
      if(currentTab==='shop') renderStarShop();
    }
  }catch(error){
    if(!isShopStorageUnavailable(error.message)&&error.message.indexOf('Sign in')===-1){
      console.warn('[Starfall] chat Stars unavailable:',error.message);
    }
  }
}

/* ============ DM ============ */
async function startDm(){
  if(!db || !gcUser) return;
  var inp=$('gc-dm-target'); var t=inp.value.trim(); if(!t) return;
  if(t.toLowerCase()===gcUser.toLowerCase()){ toast("can't DM yourself",'warn'); return; }
  var snap=await db.ref('users/'+key(t)).get(); if(!snap.exists()){ toast('user "'+t+'" not found','warn'); return; }
  var real=snap.val().username; inp.value='';
  startDmTo(real);
}
async function startDmTo(real){
  if(!db || !gcUser || !real) return;
  var cid=dmCid(gcUser,real); var now=Date.now();
  await db.ref('userDMs/'+key(gcUser)+'/'+cid).set({otherUser:real,lastMsg:'',lastTime:now});
  await db.ref('userDMs/'+key(real)+'/'+cid).set({otherUser:gcUser,lastMsg:'',lastTime:now});
  openDm(real);
}
function loadDmList(){
  if(!db || !gcUser) return;
  var el=$('gc-dm-list');
  var ref=db.ref('userDMs/'+key(gcUser)).orderByChild('lastTime');
  var h=function(snap){
    var items=[]; snap.forEach(function(c){ items.push(Object.assign({id:c.key},c.val())); }); items.reverse();
    if(!items.length){ el.innerHTML='<div class="gc-placeholder" style="font-size:.76rem">no DMs yet</div>'; return; }
    var html='<div class="sf-section-label">direct messages</div>';
    items.forEach(function(it){ var online=presence[key(it.otherUser)] && presence[key(it.otherUser)].online; var cls='gc-list-item'+(dmTo && dmCid(gcUser,dmTo)===it.id?' active':''); html+='<div class="'+cls+'" data-cid="'+escAttr(it.id)+'" data-user="'+escAttr(it.otherUser)+'"><div class="av">'+esc(initial(it.otherUser))+'<span class="status'+(online?' online':'')+'"></span></div><div class="info"><div class="nm">'+esc(it.otherUser)+'</div><div class="preview">'+esc(it.lastMsg||'start chatting...')+'</div></div><div class="dot" style="display:'+(dmUnread[it.id]?'block':'none')+'"></div></div>'; });
    el.innerHTML=html;
    el.querySelectorAll('.gc-list-item').forEach(function(node){ node.onclick=function(){ dmUnread[node.dataset.cid]=false; openDm(node.dataset.user); }; });
  };
  ref.on('value',h); addUnsub(function(){ ref.off('value',h); });
}
function openDm(target){
  dmTo=target; gcTab('dms');
  $('gc-dm-empty').style.display='none';
  $('gc-dm-thread').style.display='flex';
  $('gc-dm-who').textContent=target;
  $('gc-dm-av').textContent=initial(target);
  $('gc-dm-clear').style.display = (isAdmin() || isOwner(gcUser)) ? 'inline-block' : 'none';
  $$('#gc-dm-list .gc-list-item').forEach(function(el){ var n=el.querySelector('.nm'); el.classList.toggle('active', n && n.textContent===target); });
  var headActions=document.querySelector('#gc-dm-thread .gc-thread-head .actions');
  if(headActions && !headActions.querySelector('.sfg-dm-btns')){
    var wrap2=document.createElement('span'); wrap2.className='sfg-dm-btns'; wrap2.style.cssText='display:inline-flex;gap:6px;margin-right:6px';
    [['ttt','grid-3x3','tic-tac-toe'],['chess','crown','chess']].forEach(function(gb){
      var b=document.createElement('button'); b.className='btn small ghost'; b.title='start '+gb[2];
      b.innerHTML='<i data-lucide="'+gb[1]+'"></i>'+gb[2]; b.style.marginRight='0';
      b.onclick=async function(){ if(!dmTo) return; var g=await sfgHandleCommand('/'+gb[0],'dm'); };
      wrap2.appendChild(b);
    });
    headActions.insertBefore(wrap2, headActions.firstChild);
    if(window.lucide && lucide.createIcons){ try{ lucide.createIcons({attrs:{'stroke-width':2,width:18,height:18}}); }catch(e){} }
  }
  loadDmMessages(target);
}
function loadDmMessages(target){
  if(!db || !gcUser) return;
  if(dmThreadUnsub){ try{ dmThreadUnsub(); }catch(e){} dmThreadUnsub=null; }
  var el=$('gc-dm-msgs'); el.innerHTML='';
  sfgClearAll();
  var cid=dmCid(gcUser,target);
  var ref=db.ref('dms/'+cid).orderByChild('timestamp').limitToLast(120);
  var prev=null;
  var h=function(snap){ var ph=el.querySelector('.gc-placeholder'); if(ph) ph.remove(); var msg=snap.val(); checkAndClearPendingImage(msg); var _near=chatNearBottom(el); el.appendChild(msgEl(msg,snap.key,'dms/'+cid,{prev:prev})); chatAfterAppend(el,_near); prev=msg; };
  ref.on('child_added',h);
  var typingOff=watchTyping('dm','gc-dm-typing');
  dmThreadUnsub=function(){ try{ ref.off('child_added',h); }catch(e){} if(typingOff) typingOff(); };
}
async function sendDm(){
  if(!db || !gcUser || !dmTo) return;
  var inp=$('gc-dm-input'); var text=inp.value.trim(); if(!text) return;
  inp.value=''; chatGrow(inp);
  var to = await checkTimeout(gcUser); if(to){ var rem = Math.max(0, to.expiresAt-Date.now()); var mins = Math.ceil(rem/60000); toast('You are timed out for '+mins+' more minute'+(mins===1?'':'s')+'.','warn'); inp.value=text; chatGrow(inp); return; }
  if(await sfgHandleCommand(text,'dm')) return;
  var qc=quickCheck(text); if(qc!=='clean'){ await handleQuickBan(qc); return; }
  if(await checkSpam()) return;
  var cid=dmCid(gcUser,dmTo); var now=Date.now();
  var ref=null;
  var payload = {from:gcUser,text:text,timestamp:now,nameStyle:gcNameStyle||null};
  var rp = getReplyPayload('dm'); if(rp) payload.replyTo = rp;
  try{ ref=await db.ref('dms/'+cid).push(payload); db.ref('userDMs/'+key(gcUser)+'/'+cid).update({lastMsg:text,lastTime:now,otherUser:dmTo}); db.ref('userDMs/'+key(dmTo)+'/'+cid).update({lastMsg:text,lastTime:now,otherUser:gcUser}); }catch(e){ inp.value=text; chatGrow(inp); return; }
  clearReply('dm');
  incrementStat(key(gcUser),'messages',1).then(function(count){ if(count>=100) awardBadge(key(gcUser),'chatterbox'); });
  if(ref && ref.key) moderateAfterSend(text,'dms/'+cid,ref.key);
}

/* ============ GROUPS ============ */
function openNewGroup(){ grpAddList=[]; $('grp-name').value=''; $('grp-add').value=''; $('grp-err').textContent=''; renderGrpMembers(); openModal('modal-newgrp'); }
function grpAddMember(){
  var inp=$('grp-add'); var n=inp.value.trim(); if(!n) return;
  if(grpAddList.length>=7){ $('grp-err').textContent='max 7 members'; return; }
  if(n.toLowerCase()===gcUser.toLowerCase()){ $('grp-err').textContent="you're already in it"; return; }
  if(grpAddList.some(function(m){ return m.toLowerCase()===n.toLowerCase(); })){ $('grp-err').textContent='already added'; return; }
  db.ref('users/'+key(n)).get().then(function(s){ if(!s.exists()){ $('grp-err').textContent='user "'+n+'" not found'; return; } grpAddList.push(s.val().username); inp.value=''; $('grp-err').textContent=''; renderGrpMembers(); }).catch(function(){ $('grp-err').textContent='error'; });
}
function renderGrpMembers(){ $('grp-count').textContent=grpAddList.length; var el=$('grp-members'); el.innerHTML=grpAddList.map(function(m,i){ return '<div class="grp-member">'+esc(m)+'<button class="rm" data-i="'+i+'">×</button></div>'; }).join(''); el.querySelectorAll('.rm').forEach(function(b){ b.onclick=function(){ grpAddList.splice(+b.dataset.i,1); renderGrpMembers(); }; }); }
async function createGroup(){
  var name=$('grp-name').value.trim(); if(!name){ $('grp-err').textContent='enter a name'; return; }
  if(grpAddList.length<1){ $('grp-err').textContent='add at least 1 member'; return; }
  var members=[gcUser].concat(grpAddList);
  var memberKeys={}; members.forEach(function(m){ memberKeys[key(m)]=true; });
  try{
    var ref=db.ref('groups').push(); var gid=ref.key;
    await ref.set({name:name,creator:gcUser,members:memberKeys,memberList:members,createdAt:Date.now()});
    for(var i=0;i<members.length;i++){ await db.ref('userGroups/'+key(members[i])+'/'+gid).set({name:name,lastMsg:'',lastTime:Date.now()}); }
    grpAddList=[]; closeModal('modal-newgrp'); gcTab('groups'); openGroup(gid,name,members);
  }catch(e){ $('grp-err').textContent='error: '+e.message; }
}
function loadGrpList(){
  if(!db || !gcUser) return;
  var el=$('gc-grp-list');
  var ref=db.ref('userGroups/'+key(gcUser)).orderByChild('lastTime');
  var h=function(snap){
    var items=[]; snap.forEach(function(c){ items.push(Object.assign({id:c.key},c.val())); }); items.reverse();
    if(!items.length){ el.innerHTML='<div class="gc-placeholder" style="font-size:.76rem">no groups yet</div>'; return; }
    var html='';
    items.forEach(function(it){ var cls='gc-list-item'+(activeGrp===it.id?' active':''); html+='<div class="'+cls+'" data-gid="'+escAttr(it.id)+'"><div class="av" style="background:linear-gradient(135deg,#34d399,#16a34a)">'+esc(initial(it.name))+'</div><div class="info"><div class="nm">'+esc(it.name)+'</div><div class="preview">'+esc(it.lastMsg||'no messages yet')+'</div></div><div class="dot" style="display:'+(grpUnread[it.id]?'block':'none')+'"></div></div>'; });
    el.innerHTML=html;
    el.querySelectorAll('.gc-list-item').forEach(function(node){ node.onclick=function(){ grpUnread[node.dataset.gid]=false; db.ref('groups/'+node.dataset.gid).once('value',function(s){ if(s.exists()) openGroup(node.dataset.gid,s.val().name,s.val().memberList||[]); }); }; });
  };
  ref.on('value',h); addUnsub(function(){ ref.off('value',h); });
}
function openGroup(gid,name,members){
  activeGrp=gid; activeGrpData={name:name,memberList:members};
  gcTab('groups');
  $('gc-grp-empty').style.display='none'; $('gc-grp-thread').style.display='flex';
  $('gc-grp-who').textContent=name; $('gc-grp-av').textContent=initial(name);
  $('gc-grp-count').textContent='('+members.length+' members)';
  $('gc-grp-clear').style.display=(isAdmin()||isOwner(gcUser))?'inline-block':'none';
  $$('#gc-grp-list .gc-list-item').forEach(function(el){ el.classList.toggle('active', el.dataset.gid===gid); });
  loadGrpMessages(gid);
  db.ref('groups/'+gid).once('value',function(s){ if(s.exists()) activeGrpData=s.val(); });
}
function loadGrpMessages(gid){
  if(!db || !gcUser) return;
  if(grpThreadUnsub){ try{ grpThreadUnsub(); }catch(e){} grpThreadUnsub=null; }
  var el=$('gc-grp-msgs'); el.innerHTML='';
  sfgClearAll();
  var ref=db.ref('groupMessages/'+gid).orderByChild('timestamp').limitToLast(120);
  var prev=null;
  var h=function(snap){ var msg=snap.val(); checkAndClearPendingImage(msg); var _near=chatNearBottom(el); el.appendChild(msgEl(msg,snap.key,'groupMessages/'+gid,{prev:prev})); chatAfterAppend(el,_near); prev=msg; };
  ref.on('child_added',h);
  var typingOff=watchTyping('group','gc-grp-typing');
  grpThreadUnsub=function(){ try{ ref.off('child_added',h); }catch(e){} if(typingOff) typingOff(); };
}
async function sendGrp(){
  if(!db || !gcUser || !activeGrp) return;
  var inp=$('gc-grp-input'); var text=inp.value.trim(); if(!text) return;
  inp.value=''; chatGrow(inp);
  var to = await checkTimeout(gcUser); if(to){ var rem = Math.max(0, to.expiresAt-Date.now()); var mins = Math.ceil(rem/60000); toast('You are timed out for '+mins+' more minute'+(mins===1?'':'s')+'.','warn'); inp.value=text; chatGrow(inp); return; }
  if(await sfgHandleCommand(text,'group')) return;
  var qc=quickCheck(text); if(qc!=='clean'){ await handleQuickBan(qc); return; }
  if(await checkSpam()) return;
  var now=Date.now();
  var ref=null;
  var payload={username:gcUser,text:text,timestamp:now,pfp:gcPfp||'',nameStyle:gcNameStyle||null};
  var rp = getReplyPayload('group'); if(rp) payload.replyTo = rp;
  try{ ref=await db.ref('groupMessages/'+activeGrp).push(payload); var ml=(activeGrpData && activeGrpData.memberList)||[]; for(var i=0;i<ml.length;i++){ db.ref('userGroups/'+key(ml[i])+'/'+activeGrp).update({lastMsg:text,lastTime:now}); } }catch(e){ inp.value=text; chatGrow(inp); return; }
  clearReply('group');
  incrementStat(key(gcUser),'messages',1).then(function(count){ if(count>=100) awardBadge(key(gcUser),'chatterbox'); });
  if(ref && ref.key) moderateAfterSend(text,'groupMessages/'+activeGrp,ref.key);
}
function openManageGroup(){ if(!activeGrp || !activeGrpData) return; if(activeGrpData.creator !== gcUser){ toast('only the group owner can manage members','warn'); return; } $('mng-grp-name').textContent=activeGrpData.name; $('mng-grp-count').textContent=(activeGrpData.memberList||[]).length; $('mng-grp-add').value=''; $('mng-grp-err').textContent=''; renderManageMembers(); openModal('modal-mnggrp'); }
function renderManageMembers(){
  var el=$('mng-grp-list'); var ml=(activeGrpData && activeGrpData.memberList)||[]; var isOwnerG = activeGrpData.creator === gcUser;
  el.innerHTML=ml.map(function(m){ var isCreator=activeGrpData.creator && m.toLowerCase()===activeGrpData.creator.toLowerCase(); var isSelf=m.toLowerCase()===gcUser.toLowerCase(); var canKick=isOwnerG && !isCreator && !isSelf; return '<div class="grp-member">'+esc(m)+(isCreator?' <span style="color:#fbbf24">owner</span>':'')+(canKick?'<button class="rm" data-m="'+escAttr(m)+'">kick</button>':'')+'</div>'; }).join('');
  el.querySelectorAll('.rm').forEach(function(b){ b.onclick=function(){ kickFromGroup(b.dataset.m); }; });
}
async function mngGrpAdd(){
  if(!activeGrp || !activeGrpData) return;
  if(activeGrpData.creator !== gcUser){ $('mng-grp-err').textContent='only the owner can add members'; return; }
  var inp=$('mng-grp-add'); var n=inp.value.trim(); if(!n) return;
  var ml=activeGrpData.memberList||[]; if(ml.length>=8){ $('mng-grp-err').textContent='group full'; return; }
  if(ml.some(function(m){ return m.toLowerCase()===n.toLowerCase(); })){ $('mng-grp-err').textContent='already in group'; return; }
  var s=await db.ref('users/'+key(n)).get(); if(!s.exists()){ $('mng-grp-err').textContent='user not found'; return; }
  var real=s.val().username;
  var newML=ml.concat([real]); var newKeys={}; newML.forEach(function(m){ newKeys[key(m)]=true; });
  await db.ref('groups/'+activeGrp).update({members:newKeys,memberList:newML});
  await db.ref('userGroups/'+key(real)+'/'+activeGrp).set({name:activeGrpData.name,lastMsg:'',lastTime:Date.now()});
  activeGrpData.memberList=newML; activeGrpData.members=newKeys;
  $('mng-grp-count').textContent=newML.length;
  $('gc-grp-count').textContent='('+newML.length+' members)';
  inp.value=''; $('mng-grp-err').textContent='added'; renderManageMembers();
}
async function kickFromGroup(m){
  if(!activeGrp || !activeGrpData) return;
  if(activeGrpData.creator !== gcUser){ toast('only the group owner can kick','warn'); return; }
  if(!confirm('Kick '+m+'?')) return;
  var newML=(activeGrpData.memberList||[]).filter(function(x){ return x.toLowerCase()!==m.toLowerCase(); });
  var newKeys={}; newML.forEach(function(x){ newKeys[key(x)]=true; });
  await db.ref('groups/'+activeGrp).update({members:newKeys,memberList:newML});
  await db.ref('userGroups/'+key(m)+'/'+activeGrp).remove();
  activeGrpData.memberList=newML;
  $('mng-grp-count').textContent=newML.length;
  $('gc-grp-count').textContent='('+newML.length+' members)';
  renderManageMembers();
}

/* ============ TYPING ============ */
function pingTyping(kind){
  if(!db || !gcUser) return;
  var path = kind==='global' ? 'typing/g_'+key(activeChatRoom) : kind==='dm' && dmTo ? 'typing/dm_'+dmCid(gcUser,dmTo) : kind==='group' && activeGrp ? 'typing/grp_'+activeGrp : null;
  if(!path) return;
  var ref=db.ref(path+'/'+key(gcUser));
  ref.set(Date.now());
  clearTimeout(typingTimers[path]);
  typingTimers[path]=setTimeout(function(){ ref.remove().catch(function(){}); },4000);
}
function watchTyping(kind,elId){
  if(!db || !gcUser) return null;
  var path = kind==='global' ? 'typing/g_'+key(activeChatRoom) : kind==='dm' && dmTo ? 'typing/dm_'+dmCid(gcUser,dmTo) : kind==='group' && activeGrp ? 'typing/grp_'+activeGrp : null;
  if(!path) return null;
  var ref=db.ref(path);
  var h=function(snap){ var v=snap.val()||{}; var now=Date.now(); var names=Object.keys(v).filter(function(u){ return key(u)!==key(gcUser) && now-v[u]<4500; }).map(function(u){ var p=presence[u]; return (p && p.username) || u; }); var el=$(elId); if(!el) return; if(names.length) el.textContent = names.length===1 ? names[0]+' is typing...' : names.length+' people are typing...'; else el.textContent=''; };
  ref.on('value',h);
  var off=function(){ ref.off('value',h); };
  addUnsub(off);
  return off;
}

/* ============ IMAGE UPLOAD ============ */
async function compressImage(file, maxDim, quality){
  return new Promise(function(resolve){
    if(!file || !file.type || !file.type.startsWith('image/')){ resolve(file); return; }
    if(file.type === 'image/gif'){ resolve(file); return; }
    if(file.size < 150 * 1024){ resolve(file); return; }
    var url = URL.createObjectURL(file);
    var img = new Image();
    var settled = false;
    function fallback(){ if(settled) return; settled = true; try{ URL.revokeObjectURL(url); }catch(e){} resolve(file); }
    img.onload = function(){
      if(settled) return;
      try{
        var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
        if(!w || !h){ fallback(); return; }
        if(w <= maxDim && h <= maxDim){ try{ URL.revokeObjectURL(url); }catch(e){} settled = true; resolve(file); return; }
        var scale = maxDim / Math.max(w, h);
        var nw = Math.max(1, Math.round(w * scale));
        var nh = Math.max(1, Math.round(h * scale));
        var canvas = document.createElement('canvas');
        canvas.width = nw; canvas.height = nh;
        var ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, nw, nh);
        canvas.toBlob(function(blob){ try{ URL.revokeObjectURL(url); }catch(e){} settled = true; if(!blob){ resolve(file); return; } if(blob.size >= file.size){ resolve(file); return; } resolve(blob); }, 'image/jpeg', quality);
      }catch(e){ fallback(); }
    };
    img.onerror = function(){ fallback(); };
    img.src = url;
  });
}
async function uploadImage(fileOrBlob){
  if(!IMGBB_KEY) throw new Error('no imgbb key');
  var blob;
  if(fileOrBlob instanceof Blob){ blob = fileOrBlob; }
  else { blob = await (await fetch(fileOrBlob)).blob(); }
  var dataUrl = await new Promise(function(res,rej){ var fr = new FileReader(); fr.onload = function(){ res(fr.result); }; fr.onerror = rej; fr.readAsDataURL(blob); });
  var b64 = String(dataUrl).split(',')[1] || '';
  if(!b64) throw new Error('encode failed');
  var fd = new FormData();
  fd.append('key', IMGBB_KEY);
  fd.append('image', b64);
  var resp = await fetch('https://api.imgbb.com/1/upload', {method:'POST', body: fd});
  if(!resp.ok) throw new Error('imgbb '+resp.status);
  var j = await resp.json();
  if(!j || !j.success || !j.data || !j.data.url) throw new Error('imgbb bad response: '+JSON.stringify(j).slice(0,120));
  return j.data.url;
}
function showPendingImage(target, localUrl){
  var container = target==='global' ? $('gc-global-msgs') : target==='dm' ? $('gc-dm-msgs') : target==='group' ? $('gc-grp-msgs') : null;
  if(!container) return null;
  var wrap = document.createElement('div');
  var id = 'sf-pending-' + Date.now() + '-' + Math.random().toString(36).slice(2,7);
  wrap.id = id;
  wrap.className = 'gc-msg self sf-pending';
  wrap.innerHTML = '<div class="gc-bubble self"><div class="sf-img-wrap loaded"><img src="'+escAttr(localUrl)+'" onclick="event.stopPropagation();viewImg(\''+escAttr(localUrl)+'\')"></div></div>';
  container.appendChild(wrap);
  container.scrollTop = container.scrollHeight;
  return id;
}
function removePendingImage(id){ if(!id) return; var el=$(id); if(el) el.remove(); }
function triggerUpload(target){ if(!IMAGE_UPLOADS_ENABLED){ toast('Image uploads are currently disabled by an admin.','warn'); return; } $('up-'+target).click(); }
async function handleUpload(input,target){
  var f=input.files[0]; if(!f) return;
  input.value='';
  if(!IMAGE_UPLOADS_ENABLED){ toast('Image uploads are currently disabled.','warn'); return; }
  if(f.size>5*1024*1024){ toast('max 5MB','warn'); return; }
  if(!gcUser){ toast('not logged in','warn'); return; }
  if(!f.type.startsWith('image/')){ toast('only images','warn'); return; }
  var to = await checkTimeout(gcUser); if(to){ toast('You are timed out.','warn'); return; }

  toast('preparing image...');
  var compressed;
  try{ compressed = await compressImage(f, 1600, 0.8); }
  catch(e){ compressed = f; }

  var previewUrl = URL.createObjectURL(compressed);
  var pendingId = showPendingImage(target, previewUrl);

  var needMod = !isAdmin() && !isOwner(gcUser);
  if(needMod){
    var blocked = false;
    try{
      toast('scanning image...');
      var dataUrl = await new Promise(function(res,rej){ var fr=new FileReader(); fr.onload=function(){ res(fr.result); }; fr.onerror=rej; fr.readAsDataURL(compressed); });
      var result = await aiModerateImage(dataUrl);
      dataUrl = null;
      if(result && result.verdict && result.verdict!=='SAFE' && result.verdict!=='SCAN_FAILED'){
        blocked = true;
        removePendingImage(pendingId);
        try{ URL.revokeObjectURL(previewUrl); }catch(e){}
        await enforceMedia(result.verdict, result.reason||'');
      } else if(result && result.verdict==='SCAN_FAILED'){
        console.warn('[Starfall] scan failed — allowing upload');
      }
    }catch(e){
      console.warn('[Starfall] moderation error — allowing upload:', e.message);
    }
    if(blocked) return;
  }

  toast('uploading...');
  var hostedUrl;
  try{ hostedUrl = await uploadImage(compressed); }
  catch(e){
    console.error('[Starfall] uploadImage failed:', e.message);
    removePendingImage(pendingId);
    try{ URL.revokeObjectURL(previewUrl); }catch(e){}
    toast('upload failed: '+e.message, 'warn');
    return;
  }
  pendingImageMap[hostedUrl] = pendingId;

  var now=Date.now();
  try{
    if(target==='global'){
      var p={username:gcUser,text:'',imgUrl:hostedUrl,timestamp:now,pfp:gcPfp||'',channel:activeChatRoom};
      var rp=getReplyPayload('global'); if(rp) p.replyTo=rp;
      await db.ref(chatRoomPath(activeChatRoom)).push(p); clearReply('global');
    } else if(target==='dm' && dmTo){
      var cid=dmCid(gcUser,dmTo);
      var p2={from:gcUser,text:'',imgUrl:hostedUrl,timestamp:now};
      var rp2=getReplyPayload('dm'); if(rp2) p2.replyTo=rp2;
      await db.ref('dms/'+cid).push(p2); clearReply('dm');
      db.ref('userDMs/'+key(gcUser)+'/'+cid).update({lastMsg:'image',lastTime:now,otherUser:dmTo});
      db.ref('userDMs/'+key(dmTo)+'/'+cid).update({lastMsg:'image',lastTime:now,otherUser:gcUser});
    } else if(target==='group' && activeGrp){
      var p3={username:gcUser,text:'',imgUrl:hostedUrl,timestamp:now,pfp:gcPfp||''};
      var rp3=getReplyPayload('group'); if(rp3) p3.replyTo=rp3;
      await db.ref('groupMessages/'+activeGrp).push(p3); clearReply('group');
      var ml=(activeGrpData && activeGrpData.memberList)||[];
      for(var i=0;i<ml.length;i++){ db.ref('userGroups/'+key(ml[i])+'/'+activeGrp).update({lastMsg:'image',lastTime:now}); }
    }
  }catch(e){ console.error('[Starfall] firebase push failed:', e.message); toast('push failed: '+e.message,'warn'); }

  removePendingImage(pendingId);
  try{ URL.revokeObjectURL(previewUrl); }catch(e){}
}

/* ============ GIF ============ */
var TENOR_KEY='LIVDSRZULELA';
var GIPHY_KEY='GlVGYHkr3WSBnllca54iNt0yFbjz7L65';
var gifTarget='global', gifDebounce=null;
function openGif(target){ gifTarget=target; $('gif-modal').style.display='flex'; $('gif-search').value=''; $$('.gif-cat').forEach(function(c){ c.classList.toggle('active', c.dataset.cat==='trending'); }); fetchGifs(null,true); }
function closeGif(){ $('gif-modal').style.display='none'; }
$('gif-search').addEventListener('input',function(){ gifSearch(this.value); });
$$('.gif-cat').forEach(function(cat){ cat.addEventListener('click',function(){ $$('.gif-cat').forEach(function(c){ c.classList.remove('active'); }); cat.classList.add('active'); var t=cat.dataset.cat; if(t==='trending') fetchGifs(null,true); else fetchGifs(t,false); }); });
function gifSearch(q){ clearTimeout(gifDebounce); gifDebounce=setTimeout(function(){ var t=q.trim(); if(!t){ fetchGifs(null,true); return; } if(containsProfanity(t)){ $('gif-grid').innerHTML='<div style="grid-column:1/-1;text-align:center;color:#f87171;padding:24px;font-size:.82rem">that search is not allowed</div>'; return; } fetchGifs(t,false); },300); }
async function fetchGifs(term, trending){
  var grid=$('gif-grid');
  grid.innerHTML='<div style="grid-column:1/-1;text-align:center;color:#6b6b75;padding:24px;font-size:.82rem">loading...</div>';
  try{ var tenorUrl = trending ? 'https://g.tenor.com/v1/trending?key='+TENOR_KEY+'&limit=24&media_filter=minimal&contentfilter=medium' : 'https://g.tenor.com/v1/search?q='+encodeURIComponent(term||'funny')+'&key='+TENOR_KEY+'&limit=24&media_filter=minimal&contentfilter=medium'; var tr=await fetch(tenorUrl,{cache:'no-store'}); if(!tr.ok) throw new Error('tenor '+tr.status); var td=await tr.json(); var titems=(td.results||[]).map(function(g){ var med=(g.media && g.media[0])||{}; var full=(med.gif||med.mediumgif||med.nanogif||{}).url||''; var thumb=(med.tinygif||med.nanogif||med.gif||{}).url||full; return {full:full, thumb:thumb}; }).filter(function(g){ return g.full; }); if(titems.length){ renderGifs(titems); return; } }catch(e){}
  try{ var giphyUrl = trending ? 'https://api.giphy.com/v1/gifs/trending?api_key='+GIPHY_KEY+'&limit=24&rating=pg-13' : 'https://api.giphy.com/v1/gifs/search?api_key='+GIPHY_KEY+'&q='+encodeURIComponent(term||'funny')+'&limit=24&rating=pg-13'; var gr=await fetch(giphyUrl,{cache:'no-store'}); if(!gr.ok) throw new Error('giphy '+gr.status); var gd=await gr.json(); var gitems=(gd.data||[]).map(function(g){ var im=g.images||{}; return {full:(im.original||{}).url||'', thumb:(im.fixed_height_small||im.fixed_height||im.downsized||im.original||{}).url||''}; }).filter(function(g){ return g.full; }); if(gitems.length){ renderGifs(gitems); return; } throw new Error('empty'); }catch(e2){ grid.innerHTML='<div style="grid-column:1/-1;text-align:center;color:#f87171;padding:24px;font-size:.82rem">Couldn\'t load GIFs - try again.</div>'; }
}
function renderGifs(items){ var grid=$('gif-grid'); grid.innerHTML=items.map(function(g){ return '<div class="gif-item"><img src="'+escAttr(g.thumb||g.full)+'" loading="lazy" decoding="async" onerror="this.src=\''+escAttr(g.full)+'\'"></div>'; }).join(''); grid.querySelectorAll('.gif-item').forEach(function(node,i){ node.onclick=function(){ sendGif(items[i].full); closeGif(); }; }); }
async function sendGif(url){
  if(!db || !gcUser) return;
  if(!IMAGE_UPLOADS_ENABLED){ toast('Image uploads are currently disabled.','warn'); return; }
  var to = await checkTimeout(gcUser); if(to){ toast('You are timed out.','warn'); return; }
  if(!isAdmin() && !isOwner(gcUser)){
    try{ var r=await fetch(url); if(r.ok){ var blob=await r.blob(); var base64=await new Promise(function(res){ var fr=new FileReader(); fr.onload=function(){ res(fr.result); }; fr.readAsDataURL(blob); }); var result=await aiModerateImage(base64); if(result && result.verdict==='SCAN_FAILED'){ console.warn('[Starfall] gif scan failed — allowing'); } else if(result && result.verdict && result.verdict!=='SAFE'){ await enforceMedia(result.verdict, result.reason||'gif'); return; } } }catch(e){ console.warn('[Starfall] gif mod error:', e.message); }
  }
  var now=Date.now();
  try{
    if(gifTarget==='global'){ var p={username:gcUser,text:'',gifUrl:url,timestamp:now,pfp:gcPfp||'',channel:activeChatRoom}; var rp=getReplyPayload('global'); if(rp) p.replyTo=rp; await db.ref(chatRoomPath(activeChatRoom)).push(p); clearReply('global'); }
    else if(gifTarget==='dm' && dmTo){ var cid=dmCid(gcUser,dmTo); var p2={from:gcUser,text:'',gifUrl:url,timestamp:now}; var rp2=getReplyPayload('dm'); if(rp2) p2.replyTo=rp2; await db.ref('dms/'+cid).push(p2); clearReply('dm'); db.ref('userDMs/'+key(gcUser)+'/'+cid).update({lastMsg:'gif',lastTime:now,otherUser:dmTo}); db.ref('userDMs/'+key(dmTo)+'/'+cid).update({lastMsg:'gif',lastTime:now,otherUser:gcUser}); }
    else if(gifTarget==='group' && activeGrp){ var p3={username:gcUser,text:'',gifUrl:url,timestamp:now,pfp:gcPfp||''}; var rp3=getReplyPayload('group'); if(rp3) p3.replyTo=rp3; await db.ref('groupMessages/'+activeGrp).push(p3); clearReply('group'); var ml=(activeGrpData && activeGrpData.memberList)||[]; for(var i=0;i<ml.length;i++){ db.ref('userGroups/'+key(ml[i])+'/'+activeGrp).update({lastMsg:'gif',lastTime:now}); } }
  }catch(e){ toast('failed: '+e.message,'warn'); }
}

/* ============ ADMIN PANEL ============ */
function toggleAdminPanel(){ $('admin-panel-body').classList.toggle('open'); }
async function adminBan(amount,label,unit){
  if(!isAdmin()) return;
  var t=$('admin-ban-in').value.trim(); if(!t){ toast('enter username','warn'); return; }
  if(!canBanTarget(t)){ toast(isOwnerName(t)?'owner protected':'no permission','warn'); return; }
  var k=key(t);
  if(k===key(gcUser)){ toast("can't ban yourself",'warn'); return; }
  var snap=await db.ref('users/'+k).get(); if(!snap.exists()){ toast('user not found','warn'); return; }
  var real=snap.val().username;
  var data = unit==='p' ? {bannedBy:gcUser,bannedTarget:real,permanent:true,bannedAt:Date.now(),reason:'admin'} : {bannedBy:gcUser,bannedTarget:real,permanent:false,bannedAt:Date.now(),expiresAt:Date.now()+(unit==='m'?amount*60*1000:amount*864e5),reason:'admin'};
  await db.ref('bans/'+k).set(data);
  if(unit==='p') await issueDeviceBan(real);
  var ms = unit==='p' ? 0 : (unit==='m'?amount*60000:amount*864e5);
  await announceBan(real,gcUser,unit==='p',ms,'admin ban');
  $('admin-ban-in').value=''; toast(real+' banned','success');
}
async function adminUnban(){
  if(!isAdmin()) return;
  var t=$('admin-ban-in').value.trim(); if(!t){ toast('enter username','warn'); return; }
  await db.ref('bans/'+key(t)).remove();
  await resetStrikes(t);
  await clearTimeout_(t);
  $('admin-ban-in').value=''; toast(t+' unbanned','success');
}
var modalBanTarget=null;
function openBanModal(u){ if(!isAdmin() || !canBanTarget(u)) return; modalBanTarget=u; var el=$('ban-target-name'); if(el) el.textContent=u; var lim=isLimited(); $$('.ban-opt-lim').forEach(function(e){ e.style.display=lim?'none':''; }); openModal('modal-ban'); }
async function executeUnban(){ if(!modalBanTarget) return; await db.ref('bans/'+key(modalBanTarget)).remove(); await resetStrikes(modalBanTarget); closeModal('modal-ban'); toast('unbanned '+modalBanTarget,'success'); }
async function executeBan(amount,label,unit){
  if(!modalBanTarget) return;
  if(!canBanTarget(modalBanTarget)){ closeModal('modal-ban'); return; }
  var k=key(modalBanTarget);
  var data = unit==='p' ? {bannedBy:gcUser,bannedTarget:modalBanTarget,permanent:true,bannedAt:Date.now(),reason:'admin'} : {bannedBy:gcUser,bannedTarget:modalBanTarget,permanent:false,bannedAt:Date.now(),expiresAt:Date.now()+(unit==='m'?amount*60000:amount*864e5),reason:'admin'};
  await db.ref('bans/'+k).set(data);
  if(unit==='p') await issueDeviceBan(modalBanTarget);
  var ms = unit==='p' ? 0 : (unit==='m'?amount*60000:amount*864e5);
  await announceBan(modalBanTarget,gcUser,unit==='p',ms,'admin ban');
  closeModal('modal-ban'); toast(modalBanTarget+' banned','success');
}

/* ============ AI CHAT (with KaTeX) ============ */
function renderMath(el,tries){
  if(typeof renderMathInElement !== 'function'){
    tries=tries||0;
    if(tries<30) setTimeout(function(){ renderMath(el,tries+1); },150);   // KaTeX is deferred: wait for it instead of leaving raw LaTeX
    return;
  }
  try{
    renderMathInElement(el, {
      delimiters: [
        {left:'$$', right:'$$', display:true},
        {left:'\\[', right:'\\]', display:true},
        {left:'\\begin{equation}', right:'\\end{equation}', display:true},
        {left:'\\begin{align}', right:'\\end{align}', display:true},
        {left:'\\(', right:'\\)', display:false}   // single $ is normalised to \\( \\) by fmtAi, so prices like $5 stay text
      ],
      ignoredTags: ['script','noscript','style','textarea','pre','code','option'],
      throwOnError: false,
      strict: 'ignore',
      trust: false
    });
  }catch(e){ console.warn('[Starfall] KaTeX render failed:', e.message); }
}
var AI_BARE_MATH_RE = /\\(?:d?frac|sqrt|times|cdot|div|pm|leq|geq|neq|approx|pi|theta|alpha|beta|gamma|sum|int|lim|infty|boxed)\b(?:\{[^{}]*\}){0,2}/g;
var AI_EQUATION_RE = /\d[\d.,]*(?:\s*[+\-−×x*÷\/^]\s*[\d.,]+)*\s*=\s*[\d.,]+(?:\s*[+\-−×x*÷\/^]\s*[\d.,]+)*/g;
/* turns a plain "3 x 3 = 9" into LaTeX so numbers/equations always render through KaTeX */
function aiLatexEquation(expr){
  return expr.replace(/\s*[×x*]\s*(?=[\d.])/g,' \\times ').replace(/\s*÷\s*/g,' \\div ').replace(/−/g,'-').replace(/\s*\/\s*/g,' \\div ').replace(/\^(\d+)/g,'^{$1}');
}
function fmtAi(t){
  var text=String(t==null?'':t), code=[], math=[];
  function keepMath(m){ if(m.charAt(0)==='$' && m.charAt(1)!=='$') m='\\('+m.slice(1,-1)+'\\)'; math.push(m); return '%%MATH'+(math.length-1)+'%%'; }
  text=text.replace(/```[\s\S]*?```|`[^`\n]+`/g,function(m){ code.push(m); return '%%CODE'+(code.length-1)+'%%'; });
  text=text.replace(/\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\)|\$(?!\s)[^$\n]*?[^\s$]\$(?!\d)|\$[^\s$]\$/g,keepMath);
  text=text.replace(AI_BARE_MATH_RE,function(m){ return keepMath('\\('+m+'\\)'); });
  text=text.replace(AI_EQUATION_RE,function(m){ return keepMath('\\('+aiLatexEquation(m)+'\\)'); });
  text=esc(text);
  function inline(s){
    return s.replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>').replace(/(^|[\s(>])\*(?!\s)([^*\n]+?)\*(?=$|[\s.,;:!?)<])/g,'$1<em>$2</em>');
  }
  var lines=text.split('\n'), out=[], list=null, lastGap=true;
  function close(){ if(list){ out.push('</'+list+'>'); list=null; } }
  lines.forEach(function(line){
    var m;
    if((m=line.match(/^\s*[-*•]\s+(.*)$/))){ if(list!=='ul'){ close(); out.push('<ul>'); list='ul'; } out.push('<li>'+inline(m[1])+'</li>'); lastGap=false; }
    else if((m=line.match(/^\s*\d+[.)]\s+(.*)$/))){ if(list!=='ol'){ close(); out.push('<ol>'); list='ol'; } out.push('<li>'+inline(m[1])+'</li>'); lastGap=false; }
    else if((m=line.match(/^\s{0,3}#{1,4}\s+(.*)$/))){ close(); out.push('<div class="ai-h">'+inline(m[1])+'</div>'); lastGap=false; }
    else if(line.trim()===''){ close(); if(!lastGap){ out.push('<div class="ai-gap"></div>'); lastGap=true; } }
    else { close(); out.push('<div class="ai-p">'+inline(line)+'</div>'); lastGap=false; }
  });
  close();
  var html=out.join('');
  html=html.replace(/%%CODE(\d+)%%/g,function(_,i){
    var c=code[+i];
    if(c.slice(0,3)==='```'){ return '<pre><code>'+esc(c.replace(/^```\w*\n?/,'').replace(/```$/,'').replace(/\n$/,''))+'</code></pre>'; }
    return '<code>'+esc(c.slice(1,-1))+'</code>';
  });
  html=html.replace(/%%MATH(\d+)%%/g,function(_,i){ return esc(math[+i]); });
  return html;
}

/* ============ BOOT ============ */
(function wireInputs(){
  var g=$('gc-global-input'); if(g) g.addEventListener('input',function(){ pingTyping('global'); });
  var d=$('gc-dm-input'); if(d) d.addEventListener('input',function(){ pingTyping('dm'); });
  var gr=$('gc-grp-input'); if(gr) gr.addEventListener('input',function(){ pingTyping('group'); });
  var cs=$('cloak-sel'); if(cs) cs.addEventListener('change',applyCloak);
  var bs=$('ban-screen'); if(bs) bs.addEventListener('click',function(e){ if(e.target===this) dismissBanScreen(); });
  var un=$('unban-notif'); if(un) un.addEventListener('click',function(e){ if(e.target===this) dismissUnban(); });
})();

window.__sfStartChat = initFirebase;
window.openProfile = openProfile;
window.openDm = openDm;
(function(){ var _profTick=setInterval(function(){ var el=document.querySelector('.sf-profile-online[data-online-user]'); if(!el) return; var k=key(el.getAttribute('data-online-user')); var on=!!(presence[k]&&presence[k].online); el.setAttribute('data-online',on?'1':'0'); el.textContent=on?'online':'offline'; },1000); })();
window.setReply = setReply;
window.clearReply = clearReply;
window.openTimeoutModal = openTimeoutModal;

function bootApp(){  initCloak(); refreshPfp(); loadGames(); }
if(document.readyState==='complete' || document.readyState==='interactive'){ setTimeout(bootApp,0); }
else { document.addEventListener('DOMContentLoaded',bootApp); }
/* ========================================================= */
/* === STARFALL OVERRIDES (Do not delete) === */
/* ========================================================= */

function renderStarShop() {
  if(!shopState) return;
  var balanceEl=$('shop-balance'); if(balanceEl) balanceEl.textContent=shopState.stars.toLocaleString()+' Stars';
  var earningsEl=$('shop-earnings'); if(earningsEl) earningsEl.textContent='Daily login: +'+shopState.dailyLoginReward+' Stars once per day · Public chat: +'+shopState.chatMessageReward+' Star per eligible message, up to '+shopState.chatDailyRewardCap+' Stars/day (one reward per minute).';
  var equippedItems=Object.keys(shopState.equipped||{}).map(function(category){ return (shopState.catalog||[]).find(function(item){ return item.id===shopState.equipped[category]; }); }).filter(Boolean);
  var eqEl=$('shop-equipped-status');
  if(eqEl) eqEl.textContent=equippedItems.length ? 'Equipped: '+equippedItems.map(function(item){ return item.name; }).join(', ')+'. One item per cosmetic type.' : 'No rewards equipped. You can equip one item per cosmetic type.';
  var grantEl=$('shop-grant'); if(grantEl) grantEl.hidden=!shopState.canGrant;
  var owned=shopState.owned||[], equipped=shopState.equipped||{}, catalog=shopState.catalog||[];
  var pillDefs=[['all','All'],['avatar_decoration','Avatar decorations'],['profile_effect','Profile effects'],['nameplate','Nameplates']];
  var counts={all:catalog.length};
  pillDefs.forEach(function(p){ if(p[0]!=='all') counts[p[0]]=catalog.filter(function(i){ return i.category===p[0]; }).length; });
  var pillWrap=$('shop-pills');
  if(pillWrap){
    pillWrap.innerHTML=pillDefs.map(function(p){
      var n=counts[p[0]]||0;
      return '<button class="shop-pill'+(shopFilter===p[0]?' active':'')+'" type="button" onclick="setShopFilter(\''+p[0]+'\')">'+esc(p[1])+' <span>'+n+'</span></button>';
    }).join('');
  }
  var q=(shopQuery||'').toLowerCase().trim();
  var items=catalog.filter(function(item){
    if(shopFilter!=='all' && item.category!==shopFilter) return false;
    if(q && (item.name+' '+item.description).toLowerCase().indexOf(q)===-1) return false;
    return true;
  });
  var renderShopCard=function(item){
    var hasItem=owned.indexOf(item.id)!==-1;
    var isEquipped=equipped[item.category]===item.id;
    var pending=shopPendingActions.has(item.id)||shopPendingActions.has(item.category);
    var btn;
    if(isEquipped){ btn='<button class="btn ghost shop-card-btn" type="button" '+(pending?'disabled':'')+' onclick="unequipShopItem(\''+escAttr(item.category)+'\')">'+(pending?'Working…':'Unequip')+'</button>'; } 
    else if(hasItem){ btn='<button class="btn primary shop-card-btn" type="button" '+(pending?'disabled':'')+' onclick="equipShopItem(\''+escAttr(item.id)+'\',\''+escAttr(item.category)+'\')">'+(pending?'Working…':'Equip')+'</button>'; } 
    else { var canBuy=shopState.stars>=item.price&&!pending; btn='<button class="btn primary shop-card-btn" type="button" '+(canBuy?'':'disabled')+' onclick="purchaseShopItem(\''+escAttr(item.id)+'\')">'+(pending?'Working…':'Buy')+'</button>'; }
    var stateLabel=isEquipped?'<span class="equipped-dot"></span>Equipped':(hasItem?'Owned':'Locked');
    var price=hasItem?'':'<span class="shop-card-price">✦ '+item.price+'</span>';
    return '<article class="shop-card'+(isEquipped?' is-equipped':'')+'"><div class="shop-card-preview shop-card-preview--'+escAttr(item.category)+'" style="--shop-color:'+escAttr(item.color)+'">'+shopItemPreview(item)+'</div><div class="shop-card-body"><div class="shop-card-name">'+esc(item.name)+'</div><div class="shop-card-desc">'+esc(item.description)+'</div><div class="shop-card-footer">'+price+'<span class="shop-card-state">'+stateLabel+'</span>'+btn+'</div></div></article>';
  };
  var grid=$('shop-grid'); if(!grid) return;
  grid.innerHTML=items.length?items.map(renderShopCard).join(''):(shopFilter==='profile_effect'&&!q?'<div class="shop-empty">No animated profile effects are available yet. Static artwork is intentionally excluded.</div>':'<div class="shop-empty">No items match your search.</div>');
};

function setShopFilter(f){ shopFilter=f; renderStarShop(); };
function setShopSearch(v){ shopQuery=v; renderStarShop(); };

function applyShopCosmetics(cosmetics) {
  Object.keys(cosmetics).forEach(function(userKey){
    document.querySelectorAll('[data-cosmetic-user="'+userKey+'"]').forEach(function(root){
      var oldTag=root.querySelector('.sf-name-tag'); if(oldTag) oldTag.remove();
      root.querySelectorAll('.gc-member-avatar,.sf-profile-av,.sf-msg-avatar').forEach(function(avatar){ avatar.classList.remove('shop-frame'); avatar.style.removeProperty('--shop-color'); avatar.style.removeProperty('--shop-style'); });
      root.querySelectorAll('.shop-has-deco').forEach(function(avatar){ avatar.classList.remove('shop-has-deco'); });
      root.querySelectorAll('.shop-avatar-decoration').forEach(function(overlay){ overlay.remove(); });
      root.classList.remove('shop-has-effect');
      if(root.dataset.shopNameplateClass){ root.classList.remove(root.dataset.shopNameplateClass); root.classList.remove('shop-nameplate','shop-nameplate--image'); root.style.removeProperty('--shop-nameplate-image'); delete root.dataset.shopNameplateClass; }
      var oldChip=root.querySelector('.gc-who .name.shop-nameplate-chip'); if(oldChip){ oldChip.classList.remove('shop-nameplate-chip'); oldChip.style.removeProperty('--shop-color'); }
      root.style.removeProperty('--shop-color'); root.style.removeProperty('--shop-style');
      root.classList.remove('shop-profile-cosmetic');
      if(root.dataset.shopProfileCosmeticClass){ root.classList.remove(root.dataset.shopProfileCosmeticClass); delete root.dataset.shopProfileCosmeticClass; }
      root.style.removeProperty('--profile-cosmetic-color');
      root.querySelectorAll('.gc-bubble').forEach(function(bubble){ bubble.classList.remove('shop-theme'); bubble.style.removeProperty('--shop-color'); });
    });
  });
  Object.keys(cosmetics).forEach(function(userKey){
    var items=cosmetics[userKey]||{};
    document.querySelectorAll('[data-cosmetic-user="'+userKey+'"]').forEach(function(root){
      var frame=items.frame;
      if(frame){ root.querySelectorAll('.gc-member-avatar,.sf-profile-av,.sf-msg-avatar').forEach(function(avatar){ avatar.classList.add('shop-frame'); avatar.style.setProperty('--shop-color',frame.color); avatar.style.setProperty('--shop-style',frame.style||'orbit'); }); }
      var decoration=items.avatar_decoration;
      if(decoration&&decoration.asset){
        root.querySelectorAll('.gc-member-avatar,.sf-profile-av,.sf-msg-avatar').forEach(function(avatar){
          var existing=avatar.querySelector('.shop-avatar-decoration');
          if(existing && existing.getAttribute('src')===decoration.asset){ avatar.classList.add('shop-has-deco'); return; }
          if(existing) existing.remove();
          var overlay=document.createElement('img'); overlay.className='shop-avatar-decoration'; overlay.src=decoration.asset; overlay.alt=''; overlay.decoding='async'; overlay.draggable=false; avatar.classList.add('shop-has-deco'); avatar.appendChild(overlay);
        });
      }
      var effect=items.profile_effect;
      if(effect&&effect.asset&&root.id==='profile-modal-inner'){
        var existingEffect=root.querySelector('.shop-profile-effect');
        if(!existingEffect || existingEffect.getAttribute('src')!==effect.asset){
          if(existingEffect) existingEffect.remove();
          var effectEl=document.createElement('img'); effectEl.className='shop-profile-effect'; effectEl.src=effect.asset; effectEl.onerror=function(){ console.warn('[Starfall] profile effect failed to load:',effect.asset); }; effectEl.alt=''; effectEl.decoding='async'; effectEl.draggable=false; root.appendChild(effectEl);
        }
        root.classList.add('shop-has-effect');
      }else if(root.id==='profile-modal-inner'){
        var oldEffect=root.querySelector('.shop-profile-effect');
        if(oldEffect) oldEffect.remove();
      }
      var theme=items.theme;
      if(theme){ root.querySelectorAll('.gc-bubble').forEach(function(bubble){ bubble.classList.add('shop-theme'); bubble.style.setProperty('--shop-color',theme.color); }); }
      var nameplate=items.nameplate;
      if(nameplate&&root.classList.contains('gc-member')){
        var className='shop-nameplate--'+String(nameplate.style||'starlit').replace(/[^a-z0-9-]/gi,'');
        root.classList.add('shop-nameplate',className); root.dataset.shopNameplateClass=className; root.style.setProperty('--shop-color',nameplate.color);
        if(nameplate.asset&&/^https:\/\//.test(nameplate.asset)){ root.classList.add('shop-nameplate--image'); root.style.setProperty('--shop-nameplate-image','url("'+nameplate.asset+'")'); }
      }
      // A full background bar (like the member list gets) would be too busy
      // repeated on every line of a dense chat log, so chat messages instead
      // get a small colored name chip -- same color, same idea, cleaner fit.
      if(nameplate&&root.classList.contains('gc-msg')){
        var nameEl=root.querySelector('.gc-who .name');
        if(nameEl){ nameEl.classList.add('shop-nameplate-chip'); nameEl.style.setProperty('--shop-color',nameplate.color); }
      }
    });
  });
};

// Name Style
var NAME_COLORS=['#f472b6','#22d3ee','#fbbf24','#ef4444','#a78bfa','#34d399','#f9fafb'];
var NAME_GRADIENTS=['linear-gradient(90deg,#34d399,#22d3ee,#818cf8)','linear-gradient(90deg,#fb7185,#fbbf24)','linear-gradient(90deg,#c4b5fd,#7c3aed,#1e1b4b)','linear-gradient(90deg,#22d3ee,#c084fc)'];
var nameStyleDraft={type:'solid',color:'#f472b6',gradient:NAME_GRADIENTS[0],glow:false,font:''};
function restyleChatNames(){
  var els=document.querySelectorAll('.gc-msg[data-cosmetic-user] .gc-who .name');
  for(var i=0;i<els.length;i++){
    var el=els[i], msg=el.closest('.gc-msg'), uk=msg?msg.getAttribute('data-cosmetic-user'):null;
    if(!uk) continue;
    var p=presence[uk];
    if(p && p.nameStyle){ var st=parseNameStyle(p.nameStyle); if(st) applyNameStyle(el, st); }
    else { el.style.removeProperty('background-image'); el.style.removeProperty('-webkit-background-clip'); el.style.removeProperty('background-clip'); el.style.removeProperty('-webkit-text-fill-color'); el.style.removeProperty('text-shadow'); el.style.removeProperty('font-family'); el.style.removeProperty('color'); el.classList.remove('name-gradient'); }
  }
}
function parseNameStyle(raw){ if(!raw || typeof raw!=='object') return null; var out={}; if(raw.type==='gradient' && typeof raw.gradient==='string' && /^linear-gradient\(/i.test(raw.gradient)){ out.type='gradient'; out.gradient=raw.gradient; } else if(typeof raw.color==='string' && /^#[0-9a-f]{3,8}$/i.test(raw.color)){ out.type='solid'; out.color=raw.color; } else return null; if(raw.glow===true) out.glow=true; if(raw.font==='serif'||raw.font==='mono') out.font=raw.font; return out; };
function normalizeNameStyle(d){ if(!d) return null; var out={}; if(d.type==='gradient'){ out.type='gradient'; out.gradient=d.gradient||NAME_GRADIENTS[0]; } else { out.type='solid'; out.color=d.color||'#f472b6'; } if(d.glow) out.glow=true; if(d.font==='serif'||d.font==='mono') out.font=d.font; return out; };
function applyNameStyle(el, style){ if(!el || !style) return; el.style.removeProperty('background-image'); el.style.removeProperty('background-clip'); el.style.removeProperty('-webkit-background-clip'); el.style.removeProperty('-webkit-text-fill-color'); el.style.removeProperty('text-shadow'); el.style.removeProperty('font-family'); el.classList.remove('name-gradient'); if(style.type==='gradient' && style.gradient){ el.classList.add('name-gradient'); el.style.backgroundImage=style.gradient; el.style.setProperty('-webkit-background-clip','text'); el.style.backgroundClip='text'; el.style.setProperty('-webkit-text-fill-color','transparent'); el.style.color='transparent'; } else if(style.color){ el.style.removeProperty('-webkit-text-fill-color'); el.style.color=style.color; } if(style.glow){ var g=style.type==='solid'?style.color:'#c4b5fd'; el.style.textShadow='0 0 8px '+g+', 0 0 16px '+g; } if(style.font==='serif') el.style.fontFamily='Georgia, "Times New Roman", serif'; else if(style.font==='mono') el.style.fontFamily='ui-monospace, "SF Mono", Menlo, Consolas, monospace'; };
async function loadNameStyle(){ if(!db || !gcUser){ nameStyleDraft={type:'solid',color:'#f472b6',gradient:NAME_GRADIENTS[0],glow:false,font:''}; renderNameStyleEditor(); return; } try{ var snap=await db.ref('users/'+key(gcUser)+'/nameStyle').get(); var saved=snap.exists()?snap.val():null; gcNameStyle=saved||null; if(saved){ nameStyleDraft={type:saved.type==='gradient'?'gradient':'solid',color:saved.color||'#f472b6',gradient:saved.gradient||NAME_GRADIENTS[0],glow:saved.glow===true,font:saved.font||''}; } else { nameStyleDraft={type:'solid',color:'#f472b6',gradient:NAME_GRADIENTS[0],glow:false,font:''}; } settingsCachePut({nameStyle:nameStyleDraft}); }catch(e){} renderNameStyleEditor(); };

window.setNameStyleType=setNameStyleType; window.pickNameColor=pickNameColor; window.pickNameGradient=pickNameGradient; window.resetNameStyle=resetNameStyle; window.saveNameStyle=saveNameStyle; window.setShopFilter=setShopFilter; window.setShopSearch=setShopSearch;

// Gradient
var profileGradientDraft={a:'#7c3aed',b:'#22d3ee',angle:135};
function normalizeProfileGradient(g){ if(!g||typeof g!=='object') return null; var ok=function(c){ return typeof c==='string'&&/^#[0-9a-f]{3,8}$/i.test(c); }; if(!ok(g.a)||!ok(g.b)) return null; var angle=Number(g.angle); if(!isFinite(angle)) angle=135; angle=Math.max(0,Math.min(360,angle)); return {a:g.a,b:g.b,angle:angle}; };
function profileGradientCss(g){ return 'linear-gradient('+g.angle+'deg,'+g.a+','+g.b+')'; };
function applyProfileGradient(root,value){ if(!root) return; var old=root.querySelector(':scope > .sf-profile-gradient'); if(old) old.remove(); var g=normalizeProfileGradient(value); if(!g) return; var layer=document.createElement('div'); layer.className='sf-profile-gradient'; layer.style.backgroundImage=profileGradientCss(g); root.insertBefore(layer,root.firstChild); };
async function loadProfileGradient(){ if(!db||!gcUser){ renderGradientEditor(); return; } try{ var snap=await db.ref('users/'+key(gcUser)+'/profileGradient').get(); var g=normalizeProfileGradient(snap.exists()?snap.val():null); profileGradientDraft=g||{a:'#7c3aed',b:'#22d3ee',angle:135}; settingsCachePut({gradient:profileGradientDraft}); }catch(e){} renderGradientEditor(); };
window.updateGradientDraft=updateGradientDraft; window.saveProfileGradient=saveProfileGradient; window.resetProfileGradient=resetProfileGradient;

function resolveProxyAddress(raw){
  var value=String(raw||'').trim();
  if(!value) throw new Error('Enter a search or web address.');
  if(/^[a-z][a-z0-9+.-]*:/i.test(value) && !/^https?:\/\//i.test(value)){
    throw new Error('Only http:// and https:// web addresses are supported.');
  }
  // Force search if: no dot and not a protocol URL, OR only digits
  var isProtocol = /^https?:\/\//i.test(value);
  var hasDot = value.indexOf('.') !== -1;
  var hasLetter = /[a-zA-Z]/.test(value);
  if(!isProtocol && (!hasDot || !hasLetter)){
    return 'https://search.brave.com/search?q='+encodeURIComponent(value);
  }
  var url;
  if(isProtocol){ url = new URL(value); }
  else {
    try{
      var candidate = new URL('https://'+value);
      if(!candidate.hostname.includes('.') || /\s/.test(value)){
        return 'https://search.brave.com/search?q='+encodeURIComponent(value);
      }
      url = candidate;
    }catch(e){
      return 'https://search.brave.com/search?q='+encodeURIComponent(value);
    }
  }
  if(url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('Only http:// and https:// web addresses are supported.');
  if(url.username || url.password) throw new Error('Web addresses cannot include a username or password.');
  return url.href;
};
window.resolveProxyAddress = resolveProxyAddress;

function renderSettingsProfileCard(){
  var av=document.getElementById('settings-profile-av');
  var nameEl=document.getElementById('settings-profile-name');
  var handle=document.getElementById('settings-profile-handle');
  var banner=document.getElementById('settings-profile-banner');
  // Immediate paint from in-memory values
  if(av){
    if(gcPfp && (gcPfp.indexOf('data:')===0 || gcPfp.indexOf('http')===0)) av.innerHTML='<img src="'+escAttr(gcPfp)+'" alt="">';
    else if(gcPfp) av.innerHTML=esc(gcPfp);
    else av.innerHTML=esc(initial(gcUser||''));
  }
  if(nameEl){
    nameEl.textContent=gcUser||'not signed in';
    nameEl.style.removeProperty('background-image');
    nameEl.style.removeProperty('-webkit-background-clip');
    nameEl.style.removeProperty('-webkit-text-fill-color');
    nameEl.style.removeProperty('text-shadow');
    nameEl.style.removeProperty('font-family');
    nameEl.style.color='#fff';
    if(gcNameStyle){ var st=parseNameStyle(gcNameStyle); if(st) applyNameStyle(nameEl, st); }
  }
  if(handle) handle.textContent='@'+(key(gcUser||'')||'you');
  // Force fresh read so banner / pfp changes show up immediately
  if(gcUser){
    try {   /* FIX15a: paint banner from the localStorage settings cache FIRST (instant) */
      var _c = (typeof settingsCacheRead==='function') ? settingsCacheRead() : null;
      if (_c && _c.banner && banner) {
        var _p = parseBannerValue(_c.banner);
        if (_p) { var _img=document.createElement('img'); _img.src=_p.url; _img.alt=''; _img.className='settings-profile-banner-img'; applyBannerImagePos(_img,_p.pos); banner.innerHTML=''; banner.appendChild(_img); }
      }
    } catch (e) {}
    delete userCache[key(gcUser)];
    db.ref('users/'+key(gcUser)).get().then(function(snap){
      var data = snap.exists() ? snap.val() : null;
      if(!data) return;
      userCache[key(gcUser)]=data;
      if(data.pfp && av && (!gcPfp || gcPfp!==data.pfp)){
        if(data.pfp.indexOf('data:')===0 || data.pfp.indexOf('http')===0) av.innerHTML='<img src="'+escAttr(data.pfp)+'" alt="">';
        else av.innerHTML=esc(data.pfp);
      }
      if(data.nameStyle){
        gcNameStyle=data.nameStyle;
        if(nameEl){ nameEl.style.cssText=''; nameEl.textContent=gcUser; var st=parseNameStyle(data.nameStyle); if(st) applyNameStyle(nameEl, st); }
      }
      if(banner){
        banner.innerHTML='';
        var parsed = data.profileBanner ? parseBannerValue(data.profileBanner) : null;
        if(parsed){
          var img=document.createElement('img');
          img.src=parsed.url; img.alt=''; img.className='settings-profile-banner-img';
          applyBannerImagePos(img, parsed.pos);   /* FIX15b: honor saved zoom/offset */
          banner.appendChild(img);
        }
      }
    }).catch(function(){});
  }
};
window.renderSettingsProfileCard = renderSettingsProfileCard;


/* ── base profile modal (rebuilt: the old base was missing, making openProfile recurse into itself) ── */
/* FIX17: Discord-style popout card — banner, overlapping avatar, ABOUT ME / MEMBER SINCE */
var SF_PROFILE_ACCENTS=['#5865f2','#23a55a','#eb459e','#f23f43','#f0b232','#3ba55c','#9b59b6','#1abc9c','#e67e22','#3498db'];
function sfProfileAccent(username){
  var h=5381;
  for(var i=0;i<String(username).length;i++) h=((h<<5)+h+String(username).charCodeAt(i))|0;
  return SF_PROFILE_ACCENTS[Math.abs(h)%SF_PROFILE_ACCENTS.length];
}
function __sfBaseOpenProfile(userKey, editable){
  return (async function(){
    if(!db){ toast('Chat is still connecting.','warn'); return; }
    delete userCache[userKey];   /* always read fresh: pfp/banner/nameplate changes show right away */
    var modal=ensureProfileModal();
    var inner=$('profile-modal-inner');
    var data=await getUserData(userKey);
    var username=(data&&data.username)||userKey;
    var pfp=(data&&data.pfp)||'';
    var bio=(data&&data.bio)||'';          /* FIX18: still saved, but folded into About Me — no separate bio/status rows */
    var thought=(data&&data.thought)||'';
    var joined=(data&&data.createdAt)?fmtDate(data.createdAt):'';
    var badges=renderBadges(data&&data.badges);
    var isMe=gcUser&&key(gcUser)===userKey;
    var role=isOwnerName(username)?'OWNER':(CONFIG.admins.super.concat(CONFIG.admins.limited).some(function(a){return a.toLowerCase()===username.toLowerCase();})?'ADMIN':'MEMBER');
    /* FIX18b: no pfp at all → the smiley face (like the reference card) */
    var avHtml=(pfp&&(pfp.indexOf('data:')===0||/^https?:\/\//i.test(pfp)))?'<img src="'+escAttr(pfp)+'" alt="" onerror="this.remove()">':(pfp?'<span>'+esc(pfp)+'</span>':'<img class="sf-smiley" src="'+SF_SMILEY_SVG+'" alt="">');
    /* FIX18c: accent drives the card — bannerless users get their hash color and the
       card buttons/message box pick it up too (was: buttons stayed default violet) */
    var accent=isOwnerName(username)?'#5865f2':sfProfileAccent(username);
    inner.style.setProperty('--pf-accent',accent);
    /* FIX18e: thought renders as a hovering bubble above the profile, not an About Me row */
    var thoughtHtml=thought
      ? '<div class="sf-thought"><span class="sf-thought-label">thought</span>'+esc(thought)+'</div>'
      : '';
    var html='<div class="sf-profile-head">'
      +thoughtHtml
      +'<span class="sf-profile-av">'+avHtml+'</span>'
      +'<div class="sf-profile-info">'
      +'<div class="sf-profile-username">'+esc(username)+'</div>'
      +'<div class="sf-profile-meta"><span class="sf-profile-role role-'+role.toLowerCase()+'">'+role+'</span><span class="sf-profile-online" data-online-user="'+escAttr(username)+'"></span></div>'
      +'</div></div>'
      +badges
      +'<div class="sf-profile-fields">';
    if(bio){
      html+='<div class="sf-profile-section"><div class="sf-profile-section-title">About Me</div><p class="sf-profile-empty-note" style="font-style:normal;color:#dbdee1">'+esc(bio)+'</p></div>';
    } else {
      html+='<div class="sf-profile-section sf-profile-section-empty"><div class="sf-profile-section-title">About Me</div><p class="sf-profile-empty-note">This user hasn\'t written an about me yet.</p></div>';
    }
    if(joined){
      html+='<div class="sf-profile-section sf-profile-joined"><div class="sf-profile-section-title">Member Since</div>'
        +'<div class="sf-profile-joined-row"><span class="sf-profile-joined-icon" aria-hidden="true">★</span><span class="sf-profile-joined-date">'+esc(joined)+'</span></div>'
        +'</div>';
    }
    if(isMe&&editable){
      html+='<div class="sf-profile-edit">'
        +'<div class="sf-profile-section-title">Edit my profile</div>'
        +'<input id="pf-thought" class="inp" maxlength="60" placeholder="thought (60 max)" value="'+escAttr(thought)+'">'
        +'<textarea id="pf-bio" class="inp" rows="3" maxlength="240" placeholder="about me (240 max)">'+esc(bio)+'</textarea>'
        +'<div style="display:flex;gap:8px;align-items:center"><button class="btn accent small" id="pf-save" type="button">Save</button><span class="sf-profile-msg" id="pf-msg"></span></div>'
        +'</div>';
    }
    html+='</div>';
    /* FIX18f: "Message @user" composer at the bottom — type a message, Enter or the
       send button DMs it to them (opens the DM and sends, Discord-style) */
    if(gcUser&&!isMe){
      html+='<div class="sf-profile-msgbox"><i data-lucide="message-circle"></i><input id="pf-dm-input" type="text" maxlength="500" placeholder="Message @'+escAttr(username)+'" autocomplete="off" aria-label="Message '+escAttr(username)+'"><button class="pf-dm-send" id="pf-dm-send" type="button" title="Send DM" aria-label="Send DM"><i data-lucide="send-horizontal"></i></button></div>';
    }
    inner.dataset.cosmeticUser=userKey;
    inner.innerHTML=html;
    /* FIX17a: banner + accent are applied AFTER innerHTML — the old code set
       the banner first and innerHTML immediately wiped it (banner never showed).
       Custom image wins; otherwise the flat accent banner (Discord default look):
       owner gets the purple→blue gradient from the reference image. */
    var bannerValue=data&&data.profileBanner;
    var bannerRoot=inner;
    if(bannerValue){ applyCustomProfileBanner(bannerRoot,bannerValue); }
    else{
      var old=inner.querySelector(':scope > .sf-custom-banner'); if(old) old.remove();
      inner.classList.remove('has-custom-profile-banner','has-profile-banner-layer');
      var def=document.createElement('div');
      def.className='sf-custom-banner sf-banner-default';
      def.style.background=isOwnerName(username)
        ? 'linear-gradient(135deg,#6b6bd6,#5965f2)'
        : accent;
      inner.insertBefore(def,inner.firstChild);
    }
    /* FIX18g: action buttons live INSIDE the banner (top-right): add friend + a
       more (...) dropdown with "add to group chat" and "view decorations" */
    var banner=inner.querySelector(':scope > .sf-custom-banner');
    if(banner&&gcUser&&!isMe){
      var acts=document.createElement('div');
      acts.className='sf-banner-actions';
      acts.innerHTML='<button class="sf-banner-btn" data-pf-act="friend" type="button" title="Add friend" aria-label="Add friend"><i data-lucide="user-plus"></i></button>'
        +'<button class="sf-banner-btn" id="pf-more" type="button" title="More" aria-label="More options"><i data-lucide="more-vertical"></i></button>';
      banner.appendChild(acts);
      var menu=document.createElement('div');
      menu.className='sf-menu';
      menu.id='pf-menu';
      menu.innerHTML='<button class="sf-menu-item" data-pf-act="invite" type="button"><i data-lucide="users"></i>add to group chat</button>'
        +'<button class="sf-menu-item" data-pf-act="deco" type="button"><i data-lucide="sparkles"></i>view decorations</button>';
      banner.appendChild(menu);
      var more=$('pf-more');
      if(more) more.onclick=function(ev){
        ev.stopPropagation();
        menu.classList.toggle('open');
      };
    }
    /* name gradient: user's saved name style colors the profile username too */
    var profName=inner.querySelector('.sf-profile-username');
    if(profName && data && data.nameStyle){ var pst=parseNameStyle(data.nameStyle); if(pst) applyNameStyle(profName, pst); }
    /* profile gradient decoration: paint it BEHIND content (modal bg is nearly
       opaque, so a full-bleed layer reads better than a small chip) */
    applyProfileGradient(inner, data && data.profileGradient);
    modal.style.display='flex';
    if(window.lucide&&typeof window.lucide.createIcons==='function'){ try{ window.lucide.createIcons({attrs:{'stroke-width':2}}); }catch(e){} }
    var saveBtn=$('pf-save');
    if(saveBtn) saveBtn.onclick=async function(){
      var t=$('pf-thought').value.trim(), b=$('pf-bio').value.trim();
      saveBtn.disabled=true; saveBtn.textContent='...';
      try{
        await db.ref('users/'+userKey).update({thought:t,bio:b});
        delete userCache[userKey];
        $('pf-msg').textContent='saved';
        setTimeout(function(){ var m=$('pf-msg'); if(m) m.textContent=''; },1800);
        if(userKey===key(gcUser)) renderSettingsProfileCard();
      }catch(e){ $('pf-msg').textContent='failed: '+e.message; }
      saveBtn.disabled=false; saveBtn.textContent='Save';
    };
    /* FIX18f wiring: Enter (or the send button) opens the DM with that user and
       sends the typed text — empty input just opens the conversation */
    var dmInp=$('pf-dm-input'), dmSend=$('pf-dm-send');
    function pfSendDm(){
      if(!dmInp) return;
      var t=dmInp.value.trim();
      closeModal('profile-modal');
      openDm(username);
      if(t){ var target=$('gc-dm-input'); if(target){ target.value=t; sendDm(); } }
    }
    if(dmSend) dmSend.onclick=function(ev){ ev.stopPropagation&&ev.stopPropagation(); pfSendDm(); };
    if(dmInp) dmInp.addEventListener('keydown',function(e){ if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){ e.preventDefault(); pfSendDm(); } });
    inner.querySelectorAll('[data-pf-act]').forEach(function(btn){
      btn.onclick=function(ev){
        ev.stopPropagation&&ev.stopPropagation();
        var act=btn.getAttribute('data-pf-act');
        if(act==='dm'){ closeModal('profile-modal'); openDm(username); }
        else if(act==='friend'){
          /* FIX18h: green success box like the daily login reward toast */
          if(myFriends[userKey]){ removeFriend(userKey); }
          else{ sendFriendRequest(userKey,username); toast('friended '+username,'success'); }
        }
        else if(act==='invite'){ openGroupInvite(userKey,username); }   /* FIX18i: closes the profile first — overlays never stack */
        else if(act==='deco'){ viewUserDecorations(userKey,username); }
      };
    });
    /* click anywhere closes the banner dropdown */
    document.addEventListener('click',function closePfMenu(){
      var m=$('pf-menu'); if(m) m.classList.remove('open');
      document.removeEventListener('click',closePfMenu);
    });
    queueCosmeticHydration([username]);
    return modal;
  })();
}

/* ===== FIX18: group invite flow ===== */
/* opens "which group?" — the profile card closes FIRST so the overlays never stack */
var grpiTarget=null;
function openGroupInvite(userKey,username){
  closeModal('profile-modal');
  grpiTarget={userKey:userKey,username:username};
  var head=$('grpi-head');
  if(head) head.innerHTML='<span class="av">'+esc(initial(username))+'</span><div class="who"><div class="nm">'+esc(username)+'</div><div class="sub">invite them to one of your groups</div></div>';
  var sel=$('grpi-select');
  if(sel) sel.classList.remove('open');
  var btn=$('grpi-select-btn');
  if(btn){
    btn.querySelector('.txt').textContent='select a server';
    btn.querySelector('.txt').classList.add('ph');
    btn.onclick=function(){ loadGrpiList(); sel.classList.toggle('open'); };
  }
  var add=$('grpi-add');
  if(add){
    add.classList.remove('ready'); add.disabled=true;
    add.textContent='you haven\'t selected a server';
    add.onclick=null;
  }
  grpiSelected=null;
  openModal('modal-grpinvite');
}
var grpiSelected=null, grpiGroupsCache=null;
function loadGrpiList(){
  var list=$('grpi-list');
  if(!list||!db||!gcUser) return;
  db.ref('userGroups/'+key(gcUser)).once('value',function(snap){
    var items=[]; snap.forEach(function(c){ items.push({id:c.key,name:c.val().name||'group',members:(c.val().members)||0}); });
    grpiGroupsCache=items;
    if(!items.length){ list.innerHTML='<div class="grpi-empty">you have no groups yet — create one in the groups tab first</div>'; return; }
    list.innerHTML=items.map(function(g){
      return '<button type="button" class="grpi-opt'+(grpiSelected===g.id?' sel':'')+'" data-gid="'+escAttr(g.id)+'"><span class="gv">'+esc(initial(g.name))+'</span><span class="txt">'+esc(g.name)+'</span></button>';
    }).join('');
    list.querySelectorAll('.grpi-opt').forEach(function(opt){
      opt.onclick=function(){
        grpiSelected=opt.dataset.gid;
        var g=grpiGroupsCache.filter(function(x){ return x.id===grpiSelected; })[0];
        list.querySelectorAll('.grpi-opt').forEach(function(o){ o.classList.toggle('sel',o.dataset.gid===grpiSelected); });
        var selEl=$('grpi-select');
        if(selEl) selEl.classList.remove('open');
        var btn=$('grpi-select-btn');
        if(btn&&g){
          var txt=btn.querySelector('.txt');
          txt.textContent=g.name; txt.classList.remove('ph');
          var gv=btn.querySelector('.gv');
          if(gv) gv.textContent=esc(initial(g.name));
          if(!gv){ var s=document.createElement('span'); s.className='gv'; s.textContent=esc(initial(g.name)); btn.insertBefore(s,btn.firstChild); }
        }
        var add=$('grpi-add');
        if(add){
          add.classList.add('ready'); add.disabled=false;
          add.innerHTML='<i data-lucide="user-plus"></i>add person?';
          if(window.lucide&&window.lucide.createIcons){ try{ window.lucide.createIcons({attrs:{'stroke-width':2.5}}); }catch(e){} }
          add.onclick=grpiConfirm;
        }
      };
    });
  }).catch(function(){ list.innerHTML='<div class="grpi-empty">couldn\'t load your groups</div>'; });
}
async function grpiConfirm(){
  if(!grpiSelected||!grpiTarget||!db||!gcUser) return;
  var add=$('grpi-add');
  if(add){ add.disabled=true; add.textContent='adding...'; }
  try{
    var snap=await db.ref('groups/'+grpiSelected).get();
    if(!snap.exists()) throw new Error('group not found');
    var g=snap.val();
    var memberList=g.memberList||[];
    if(memberList.some(function(m){ return key(m)===grpiTarget.userKey; })){ toast(grpiTarget.username+' is already in that group','warn'); closeModal('modal-grpinvite'); return; }
    memberList.push(grpiTarget.username);
    var members=g.members||{};
    members[grpiTarget.userKey]=true;
    await db.ref('groups/'+grpiSelected).update({members:members,memberList:memberList});
    await db.ref('userGroups/'+grpiTarget.userKey+'/'+grpiSelected).update({name:g.name,lastMsg:grpiTarget.username+' was added',lastTime:Date.now()});
    toast(grpiTarget.username+' was added to '+g.name,'success');
    closeModal('modal-grpinvite');
  }catch(e){ toast('failed: '+e.message,'warn'); if(add){ add.disabled=false; add.textContent='add person?'; } }
}
/* ===== FIX18: view decorations overlay — everything the user has equipped ===== */
function viewUserDecorations(userKey,username){
  closeModal('profile-modal');   /* overlays never stack */
  var av=$('deco-av'); if(av) av.textContent=initial(username);
  var nm=$('deco-name'); if(nm) nm.textContent=username+'\'s decorations';
  var grid=$('deco-grid');
  var render=function(items){
    if(!grid) return;
    var CATS=[['frame','avatar frame','circle'],['avatar_decoration','avatar decoration','image'],['profile_effect','profile effect','wand-2'],['nameplate','nameplate','badge'],['theme','chat theme','palette']];
    var found=CATS.filter(function(c){ return items[c[0]]; });
    if(!found.length){ grid.innerHTML='<div class="deco-empty">nothing equipped — they\'re saving their stars for something nice.</div>'; }
    else{
      grid.innerHTML=found.map(function(c){
        var it=items[c[0]];
        var color=it.color?(' style="color:'+escAttr(it.color)+'"'):'';
        return '<div class="deco-row"><span class="deco-ic"'+(color||'')+'><i data-lucide="'+c[2]+'"></i><span class="dot"></span></span><div class="deco-body"><div class="nm">'+esc(it.name||c[1])+'</div><div class="cat">'+esc(c[1])+'</div></div></div>';
      }).join('');
    }
    if(window.lucide&&window.lucide.createIcons){ try{ window.lucide.createIcons({attrs:{'stroke-width':2}}); }catch(e){} }
    openModal('modal-deco');
  };
  var cached=shopCosmeticCache[userKey];
  if(cached&&cached.data){ render(cached.data); }
  else{
    if(grid) grid.innerHTML='<div class="deco-empty">loading...</div>';
    openModal('modal-deco');
    shopCosmeticQueue.add(userKey);
    queueCosmeticHydration([username]);
    setTimeout(function(){
      var c=shopCosmeticCache[userKey];
      if(c) render(c.data); else render({});
    },1400);
  }
}

// Refresh settings card after any profile save
var _origOpenProfile = __sfBaseOpenProfile;
async function openProfile(userKey, editable){
  await _origOpenProfile(userKey, editable);
  // When saving bio / status / thought inside the modal, refresh the card
  var sb=document.getElementById('pf-save');
  if(sb && !sb._patched){
    var origOnclick = sb.onclick;
    sb.onclick = async function(ev){
      if(origOnclick) await origOnclick.call(sb, ev);
      delete userCache[userKey];
      if(userKey===key(gcUser)) renderSettingsProfileCard();
    };
    sb._patched=true;
  }
};
window.openProfile = openProfile;

/* ========================================================= */
/* === LIVE UPDATES + BETTER PREVIEWS (v3) === */
/* ========================================================= */

// --- Live name style + auto save ---
var _nsSaveTimer=null;
function scheduleNameStyleSave(){
  if(_nsSaveTimer) clearTimeout(_nsSaveTimer);
  _nsSaveTimer=setTimeout(function(){ _nsSaveTimer=null; saveNameStyle(true); }, 700);
}

function renderNameStyleEditor(){
  var preview=$('name-style-preview');
  if(preview){
    preview.textContent=gcUser||'you';
    preview.style.removeProperty('background-image');
    preview.style.removeProperty('background-clip');
    preview.style.removeProperty('-webkit-background-clip');
    preview.style.removeProperty('-webkit-text-fill-color');
    preview.style.removeProperty('text-shadow');
    preview.style.removeProperty('font-family');
    preview.style.color='#fff';
    var ps=normalizeNameStyle(nameStyleDraft);
    if(ps) applyNameStyle(preview, ps);
  }
  var swatches=$('name-style-swatches');
  if(swatches){
    swatches.innerHTML=NAME_COLORS.map(function(c){
      return '<button type="button" class="name-swatch'+(nameStyleDraft.type==='solid'&&nameStyleDraft.color===c?' active':'')+'" style="--swatch:'+c+'" onclick="pickNameColor(\''+c+'\')" aria-label="Color '+c+'"></button>';
    }).join('');
  }
  var gradWrap=$('name-style-gradients');
  if(gradWrap){
    gradWrap.innerHTML=NAME_GRADIENTS.map(function(g,idx){
      return '<button type="button" class="name-swatch name-swatch-grad'+(nameStyleDraft.type==='gradient'&&nameStyleDraft.gradient===g?' active':'')+'" style="background:'+g+'" onclick="pickNameGradient('+idx+')" aria-label="Gradient '+(idx+1)+'"></button>';
    }).join('');
  }
  document.querySelectorAll('.name-style-toggle button').forEach(function(b){ b.classList.toggle('active', b.dataset.type===nameStyleDraft.type); });
  var solidRow=$('name-style-solid-row'), gradRow=$('name-style-gradient-row');
  if(solidRow) solidRow.hidden=nameStyleDraft.type!=='solid';
  if(gradRow) gradRow.hidden=nameStyleDraft.type!=='gradient';
  var glowEl=$('name-style-glow'); if(glowEl) glowEl.checked=!!nameStyleDraft.glow;
  var fontEl=$('name-style-font'); if(fontEl) fontEl.value=nameStyleDraft.font||'';
  // live update on the settings profile card
  var liveName=$('settings-profile-name');
  if(liveName && gcUser){
    liveName.textContent=gcUser;
    liveName.style.removeProperty('background-image');
    liveName.style.removeProperty('background-clip');
    liveName.style.removeProperty('-webkit-background-clip');
    liveName.style.removeProperty('-webkit-text-fill-color');
    liveName.style.removeProperty('text-shadow');
    liveName.style.removeProperty('font-family');
    liveName.style.color='#fff';
    var liveStyle=normalizeNameStyle(nameStyleDraft);
    if(liveStyle) applyNameStyle(liveName, liveStyle);
  }
};

function setNameStyleType(t){ nameStyleDraft.type=t; renderNameStyleEditor(); scheduleNameStyleSave(); };
function pickNameColor(c){ nameStyleDraft.color=c; nameStyleDraft.type='solid'; renderNameStyleEditor(); scheduleNameStyleSave(); };
function pickNameGradient(idx){ nameStyleDraft.gradient=NAME_GRADIENTS[idx]||NAME_GRADIENTS[0]; nameStyleDraft.type='gradient'; renderNameStyleEditor(); scheduleNameStyleSave(); };
function resetNameStyle(){ nameStyleDraft={type:'solid',color:'#f472b6',gradient:NAME_GRADIENTS[0],glow:false,font:''}; renderNameStyleEditor(); scheduleNameStyleSave(); };
function updateNameStyleDraft(){
  var glowEl=$('name-style-glow'); if(glowEl) nameStyleDraft.glow=glowEl.checked;
  var fontEl=$('name-style-font'); if(fontEl) nameStyleDraft.font=fontEl.value||'';
  renderNameStyleEditor();
  scheduleNameStyleSave();
};
window.setNameStyleType=setNameStyleType;
window.pickNameColor=pickNameColor;
window.pickNameGradient=pickNameGradient;
window.resetNameStyle=resetNameStyle;
window.updateNameStyleDraft=updateNameStyleDraft;

async function saveNameStyle(silent){
  if(!db || !gcUser) return;
  var glowEl=$('name-style-glow'); if(glowEl) nameStyleDraft.glow=glowEl.checked;
  var fontEl=$('name-style-font'); if(fontEl) nameStyleDraft.font=fontEl.value||'';
  var style=normalizeNameStyle(nameStyleDraft);
  try{
    await db.ref('users/'+key(gcUser)+'/nameStyle').set(style);
    gcNameStyle=style;
    delete userCache[key(gcUser)];
    try{ await db.ref('presence/'+key(gcUser)).update({nameStyle:style}); }catch(e){}
    renderSettingsProfileCard();
    renderMemberList();
    if(!silent) toast('Name style saved','success');
  }catch(e){ if(!silent) toast('Could not save name style: '+e.message,'warn'); }
};
window.saveNameStyle=saveNameStyle;

// --- Live gradient + auto save ---
var _gradSaveTimer=null;
function scheduleGradientSave(){
  if(_gradSaveTimer) clearTimeout(_gradSaveTimer);
  _gradSaveTimer=setTimeout(function(){ _gradSaveTimer=null; saveProfileGradient(true); }, 700);
}

function renderGradientEditor(){
  var preview=$('gradient-preview');
  if(preview) preview.style.backgroundImage=profileGradientCss(profileGradientDraft);
  var a=$('grad-color-a'), b=$('grad-color-b'), ang=$('grad-angle'), lbl=$('grad-angle-label');
  if(a) a.value=profileGradientDraft.a;
  if(b) b.value=profileGradientDraft.b;
  if(ang) ang.value=String(profileGradientDraft.angle);
  if(lbl) lbl.textContent=profileGradientDraft.angle+'°';
  if(preview) preview.textContent=gcUser||'your profile';
  var aT=$('grad-color-a-text'); if(aT) aT.textContent=String(profileGradientDraft.a).toUpperCase();
  var bT=$('grad-color-b-text'); if(bT) bT.textContent=String(profileGradientDraft.b).toUpperCase();
  // live gradient layer on settings profile card
  var card=document.querySelector('.settings-profile-card');
  if(card){
    Array.from(card.children).forEach(function(ch){
      if(ch.classList && ch.classList.contains('sf-profile-gradient')) ch.remove();
    });
    var g=normalizeProfileGradient(profileGradientDraft);
    card.classList.toggle('has-saved-gradient', !!g);
    if(g){
      var layer=document.createElement('div');
      layer.className='sf-profile-gradient';
      layer.style.backgroundImage=profileGradientCss(g);
      card.insertBefore(layer, card.firstChild);
      card.style.setProperty('--settings-gradient', profileGradientCss(g));
    } else { card.style.removeProperty('--settings-gradient'); }
  }
};

function updateGradientDraft(){
  var a=$('grad-color-a'), b=$('grad-color-b'), ang=$('grad-angle');
  if(a) profileGradientDraft.a=a.value;
  if(b) profileGradientDraft.b=b.value;
  if(ang) profileGradientDraft.angle=Number(ang.value)||0;
  renderGradientEditor();
  scheduleGradientSave();
};
window.updateGradientDraft=updateGradientDraft;

async function saveProfileGradient(silent){
  if(!db||!gcUser) return;
  var g=normalizeProfileGradient(profileGradientDraft);
  try{
    await db.ref('users/'+key(gcUser)+'/profileGradient').set(g);
    delete userCache[key(gcUser)];
    var inner=$('profile-modal-inner');
    if(inner&&inner.dataset.cosmeticUser===key(gcUser)) applyProfileGradient(inner,g);
    if(!silent) toast('Profile gradient saved','success');
  }catch(e){ if(!silent) toast('Could not save gradient: '+e.message,'warn'); }
};
window.saveProfileGradient=saveProfileGradient;

async function resetProfileGradient(){
  if(!db||!gcUser) return;
  profileGradientDraft={a:'#7c3aed',b:'#22d3ee',angle:135};
  renderGradientEditor();
  try{
    await db.ref('users/'+key(gcUser)+'/profileGradient').remove();
    delete userCache[key(gcUser)];
    var inner=$('profile-modal-inner');
    if(inner) applyProfileGradient(inner,null);
  }catch(e){}
};
window.resetProfileGradient=resetProfileGradient;

function paintPfp() {
  var card = $('pfp-card'); if (!card) return false; card.style.display = 'block';
  var editor = $('pfp-editor'), lo = $('pfp-logged-out');
  if (!gcUser) { if (lo) lo.style.display = 'block'; if (editor) editor.style.display = 'none'; return false; }
  if (lo) lo.style.display = 'none'; if (editor) editor.style.display = 'block';
  renderPfpDisplay(); renderSettingsProfileCard();
  var grid = $('pfp-grid');
  if (grid && !grid.children.length) {
    var frag = document.createDocumentFragment();
    PFP_EMOJIS.forEach(function (e) { var d = document.createElement('div'); d.className = 'pfp-opt'; d.textContent = e; d.onclick = function () { setPfp(e); }; frag.appendChild(d); });
    grid.appendChild(frag);
  }
  return true;
}
function refreshPfp() {
  if (!paintPfp()) return;
  getUserData(key(gcUser)).then(function (data) {
    var banner = (data && data.profileBanner) || '';
    renderCustomProfileBannerPreview(banner);
    settingsCachePut({ banner: banner, pfp: gcPfp || '' });
  });
  loadNameStyle(); loadProfileGradient();
};

/* --- Bulletproof Overrides --- */
function shopItemPreview(item) {
  var pfp = gcPfp || '';
  var who = gcUser || 'you';
  
  function getAvatar() {
    if (pfp && (pfp.indexOf('data:') === 0 || pfp.indexOf('http') === 0)) return '<img src="' + escAttr(pfp) + '" alt="">';
    if (pfp) return esc(pfp);
    return esc(initial(gcUser || 'S'));
  }

  if (item.category === 'avatar_decoration') {
    return `<div class="shop-preview-deco-row"><div class="shop-preview-avatar-wrap"><div class="shop-preview-avatar-img">${getAvatar()}</div><img class="shop-deco-img" src="${escAttr(item.asset)}" alt="" loading="lazy"></div><div class="shop-preview-deco-name">${esc(who)}</div></div>`;
  }

  if (item.category === 'profile_effect') {
    return `<div class="shop-preview-profile"><img class="shop-preview-profile-art" src="${escAttr(item.asset)}" alt="" loading="lazy" decoding="async"><div class="shop-preview-effect-overlay"><div class="shop-preview-profile-av">${getAvatar()}</div><div class="shop-preview-profile-name">${esc(who)}</div></div></div>`;
  }

  if (item.category === 'nameplate') {
    var styleAttr = item.asset ? ` style="--np:url(${escAttr(item.asset)})"` : '';
    return `<div class="shop-preview-nameplate-real"${item.asset ? ' data-has-img="1"' : ''}${styleAttr}><div class="shop-np-av">${getAvatar()}</div><div class="shop-np-name">${esc(who)}</div></div>`;
  }

  return `<div class="shop-preview-fallback">${esc(item.name)}</div>`;
};

/* ============ SETTINGS POPUP (cache-first) ============ */
var SETTINGS_TITLES = { profile: 'Profile', appearance: 'Appearance', privacy: 'Privacy', ai: 'AI' };
var SETTINGS_CACHE_KEY = 'sf_settings_cache_v1';
var _settingsFetchedAt = 0, _settingsPrevFocus = null;

function settingsCacheRead() {
  if (!gcUser) return null;
  try { var all = JSON.parse(localStorage.getItem(SETTINGS_CACHE_KEY) || '{}'); return all[key(gcUser)] || null; } catch (e) { return null; }
}
function settingsCachePut(patch) {
  if (!gcUser) return;
  try {
    var all = JSON.parse(localStorage.getItem(SETTINGS_CACHE_KEY) || '{}'), k = key(gcUser), cur = all[k] || {};
    for (var p in patch) cur[p] = patch[p];
    cur.at = Date.now(); all[k] = cur;
    localStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify(all));
  } catch (e) {}
}
/* instant paint: everything here is synchronous (memory + localStorage), no network */
function settingsPaintFromCache() {
  if (!paintPfp()) return;
  var c = settingsCacheRead();
  if (!c) return;
  if (c.nameStyle) nameStyleDraft = c.nameStyle;
  if (c.gradient) profileGradientDraft = c.gradient;
  try { renderCustomProfileBannerPreview(c.banner || ''); renderNameStyleEditor(); renderGradientEditor(); } catch (e) {}
}
function settingsSection(sec) {
  var box = $('settings-content'); if (!box) return;
  box.setAttribute('data-active', sec);
  var t = $('settings-sec-title'); if (t) t.textContent = SETTINGS_TITLES[sec] || 'Settings';
  $$('.settings-nav-btn').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-sec') === sec); });
  var sc = box.querySelector('.settings-scroll'); if (sc) sc.scrollTop = 0;
}
function openSettings(sec) {
  var ov = $('settings'); if (!ov) return;
  if (typeof sec === 'string') settingsSection(sec);
  _settingsPrevFocus = document.activeElement;
  settingsPaintFromCache();
  ov.classList.add('open');
  var nl = document.querySelector('.nav-link[data-tab="settings"]'); if (nl) nl.classList.add('open');
  sfSyncFxSwitches();
  if (Date.now() - _settingsFetchedAt > 30000) {          /* background refresh, at most every 30s */
    _settingsFetchedAt = Date.now();
    setTimeout(function () { try { refreshPfp(); } catch (e) {} }, 0);
  }
}
function closeSettings() {
  var ov = $('settings'); if (!ov) return;
  ov.classList.remove('open');
  var nl = document.querySelector('.nav-link[data-tab="settings"]'); if (nl) nl.classList.remove('open');
  if (_settingsPrevFocus && _settingsPrevFocus.focus) { try { _settingsPrevFocus.focus({ preventScroll: true }); } catch (e) {} }
}
document.addEventListener('keydown', function (e) {
  if (e.key !== 'Escape') return;
  var ov = $('settings'); if (ov && ov.classList.contains('open')) closeSettings();
});

/* ============ DOCK: minimizes while a site is open, hover to bring it back, re-minimizes after 7s ============ */
var DOCK_IDLE_MS = 7000, _dockTimer = 0, _dockHover = false, _dockWasOpen = false;
function sfSiteOpen() { return true; }   /* FIX14: dock auto-hides on every tab — hover/focus to bring it back */
function dockNav() { return document.querySelector('.sidebar'); }
function dockMinimize() {
  if (!sfSiteOpen() || _dockHover) return;
  var nav = dockNav(), h = $('dock-handle');
  if (nav) nav.classList.add('minimized');
  if (h) h.classList.add('show');
}
function dockArm() {
  clearTimeout(_dockTimer);
  if (!sfSiteOpen() || _dockHover) return;
  _dockTimer = setTimeout(dockMinimize, DOCK_IDLE_MS);
}
function dockExpand(arm) {
  var nav = dockNav(), h = $('dock-handle');
  if (nav) nav.classList.remove('minimized');
  if (h) h.classList.remove('show');
  if (arm !== false) dockArm(); else clearTimeout(_dockTimer);
}
function dockSync() {
  var open = sfSiteOpen();
  document.body.classList.add('site-open');   /* FIX14b: handle always available on every tab */
  if (open && !_dockWasOpen) { _dockHover = false; dockMinimize(); }
  else if (!open) { _dockHover = false; dockExpand(false); }
  _dockWasOpen = open;
}
(function bindDock() {
  var nav = dockNav(), handle = $('dock-handle');
  if (!nav || !handle) return;
  nav.addEventListener('pointerenter', function () { _dockHover = true; clearTimeout(_dockTimer); });
  nav.addEventListener('pointerleave', function () { _dockHover = false; dockArm(); });
  nav.addEventListener('pointerdown', dockArm);
  nav.addEventListener('focusin', function () { dockExpand(true); });
  handle.addEventListener('pointerenter', function () { dockExpand(true); });
  handle.addEventListener('pointerdown', function (e) { e.preventDefault(); dockExpand(true); });
  handle.addEventListener('focus', function () { dockExpand(true); });
})();

function goTab(id, el) {
  if (id === 'settings') { openSettings(); return; }
  currentTab = id;
  if (id !== 'chat') { clearReply('global'); clearReply('dm'); clearReply('group'); }
  var prev = document.querySelector('.tab.active');
  var tab = $(id);
  if (prev && prev !== tab) prev.classList.remove('active');
  var prevNav = document.querySelector('.nav-link.active');
  if (prevNav) prevNav.classList.remove('active');
  if (tab && !tab.classList.contains('active')) tab.classList.add('active');
  var nav = el || document.querySelector('.nav-link[data-tab="' + id + '"]');
  if (nav) nav.classList.add('active');
  if (id !== 'proxy') proxyExitFs();
  if (id !== 'movies') { sfMoviesCloseTrailer(); sfMoviesCloseClassicPlayer(); }
  var main = $('main-area');
  if (main) main.classList.toggle('route-visible', id !== 'proxy');
  if (main) main.classList.toggle('chat-active', id === 'chat');
  try { dockSync(); } catch (e) {}   /* FIX14e: keep dock state fresh on every tab switch */
  setAppRoute(id === 'chat' && !gcUser ? 'login' : (STARFALL_APP_ROUTES[id] || id));
  if (SF_FX) SF_FX.setActive(true);   /* v3: star field animates on EVERY tab — was id==='proxy' */
  if (id === 'ai') aiEnsureRendered();
  if (id === 'movies') sfMoviesOnOpen();
  if (id === 'shop') loadStarShop();
  if (id === 'proxy') { loadProxyTab(); if (window.sfReplay) window.sfReplay(); }   /* custom signing effect: called when returning to Home */
  dockSync();
};

/* ============ AI CHAT (one coherent module: chats, history, typing, scrolling) ============ */
var aiMode = 'auto', aiHistory = [], aiBusyMap = {}, aiToken = 0;
var AI_CHATS_KEY = 'starfall_ai_chats_v1', AI_CURRENT_KEY = 'starfall_ai_current_v1', AI_MAX_CHATS = 30, AI_MAX_MSGS = 40;
var aiChats = [], aiCurrentId = null, aiSaveTimer = 0, aiReveal = null, aiRenderedId = null;

function aiNewId() { return 'chat_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8); }
function aiCurrent() { for (var i = 0; i < aiChats.length; i++) if (aiChats[i].id === aiCurrentId) return aiChats[i]; return null; }
function aiNormalize(chat) {
  chat.messages = (chat.messages || []).map(function (m) { return { role: m.role === 'user' ? 'user' : 'assistant', content: m.content != null ? m.content : (m.text || '') }; }).filter(function (m) { return m.content; });
  return chat;
}
function aiSaveNow() {
  try {
    if (aiChats.length > AI_MAX_CHATS) aiChats = aiChats.sort(function (a, b) { return (b.updatedAt || 0) - (a.updatedAt || 0); }).slice(0, AI_MAX_CHATS);
    localStorage.setItem(AI_CHATS_KEY, JSON.stringify(aiChats));
    localStorage.setItem(AI_CURRENT_KEY, aiCurrentId || '');
  } catch (e) {}
}
function aiSaveSoon() { clearTimeout(aiSaveTimer); aiSaveTimer = setTimeout(aiSaveNow, 300); }
function aiCreateChat() {
  var c = { id: aiNewId(), title: 'New Chat', messages: [], createdAt: Date.now(), updatedAt: Date.now() };
  aiChats.push(c); aiCurrentId = c.id; aiHistory = c.messages;
  return c;
}
function aiInit() {
  try { var a = JSON.parse(localStorage.getItem(AI_CHATS_KEY) || '[]'); aiChats = Array.isArray(a) ? a.map(aiNormalize) : []; } catch (e) { aiChats = []; }
  aiCurrentId = localStorage.getItem(AI_CURRENT_KEY) || null;
  var cur = aiCurrent();
  if (!cur) {
    cur = aiChats.filter(function (c) { return !c.messages.length; })[0];
    if (cur) aiCurrentId = cur.id; else cur = aiCreateChat();
  }
  aiHistory = cur.messages;
  aiRenderHistoryList();
}

/* ---- sidebar list ---- */
var AI_X_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>';
function aiRenderHistoryList() {
  var wrap = $('ai-history-list'); if (!wrap) return;
  var list = aiChats.filter(function (c) { return c.messages.length; }).sort(function (a, b) { return (b.updatedAt || 0) - (a.updatedAt || 0); });
  if (!list.length) { wrap.innerHTML = '<div class="ai-history-empty">No recent chats</div>'; return; }
  wrap.innerHTML = list.map(function (c) {
    return '<div class="ai-history-item' + (c.id === aiCurrentId ? ' active' : '') + '" data-id="' + escAttr(c.id) + '"><button type="button" class="ai-history-open" title="' + escAttr(c.title) + '">' + esc(c.title) + '</button><button type="button" class="ai-history-del" aria-label="Delete chat">' + AI_X_SVG + '</button></div>';
  }).join('');
}

/* ---- messages ---- */
function aiMsgEl(who, text, instant) {
  var d = document.createElement('div');
  d.className = 'ai-msg ' + who + (instant ? ' instant' : '');
  if (who === 'user') d.textContent = text; else { d.innerHTML = fmtAi(text); renderMath(d); }
  return d;
}
function aiNearBottom(slack) { var b = $('ai-msgs'); return !b || b.scrollHeight - b.scrollTop - b.clientHeight < (slack || 120); }
function aiScrollBottom(instant) {
  var b = $('ai-msgs'); if (!b) return;
  if (instant || !b.scrollTo) b.scrollTop = b.scrollHeight; else b.scrollTo({ top: b.scrollHeight, behavior: 'smooth' });
}
function aiShowTyping() {
  if ($('ai-typing')) return;
  var b = $('ai-msgs'); if (!b) return;
  var d = document.createElement('div'); d.className = 'ai-typing'; d.id = 'ai-typing'; d.innerHTML = '<span></span><span></span><span></span>';
  b.appendChild(d);
}
function aiHideTyping() { var t = $('ai-typing'); if (t) t.remove(); }
function aiCancelReveal() { if (aiReveal) aiReveal.finish(); }
function aiRenderMessages(chat) {
  var box = $('ai-msgs'), content = $('ai-content'); if (!box || !content) return;
  aiCancelReveal();
  var frag = document.createDocumentFragment();
  chat.messages.forEach(function (m) { frag.appendChild(aiMsgEl(m.role === 'user' ? 'user' : 'bot', m.content, true)); });
  box.textContent = ''; box.appendChild(frag);
  content.classList.toggle('has-messages', chat.messages.length > 0);
  aiRenderedId = chat.id;
  if (aiBusyMap[chat.id]) aiShowTyping();
  aiScrollBottom(true);
}
function aiEnsureRendered() { var c = aiCurrent(); if (c && aiRenderedId !== c.id) aiRenderMessages(c); }

/* typing animation: the reply is formatted + KaTeX-rendered first, then revealed word by word
   (math/code/list blocks pop in whole), so there is never raw LaTeX on screen and no swap at the end */
function aiKatexReady(cb) { var n = 0; (function wait() { if (typeof renderMathInElement === 'function' || n++ > 30) return cb(); setTimeout(wait, 100); })(); }
function aiRevealPlan(el) {
  var units = [], total = 0;
  function addEl(node, steps) { node.style.display = 'none'; units.push({ k: 'e', el: node, start: total, steps: steps }); total += steps; }
  (function walk(n) {
    for (var c = n.firstChild; c; c = c.nextSibling) {
      if (c.nodeType === 3) {
        var v = c.nodeValue; if (!v) continue;
        var toks = v.split(/(\s+)/).filter(function (t) { return t !== ''; }), pref = [], acc = '';
        toks.forEach(function (t) { acc += t; if (/\S/.test(t)) pref.push(acc); });
        units.push({ k: 't', node: c, full: v, pref: pref, start: total, steps: pref.length });
        total += pref.length; c.nodeValue = '';
      } else if (c.nodeType === 1) {
        var cl = c.classList;
        if (cl.contains('katex-display') || cl.contains('katex')) addEl(c, 1);
        else if (c.tagName === 'PRE' || c.tagName === 'UL' || c.tagName === 'OL' || cl.contains('ai-gap')) { addEl(c, 0); walk(c); }
        else walk(c);
      }
    }
  })(el);
  var idx = 0, caret = document.createElement('span'); caret.className = 'ai-caret';
  return {
    total: total,
    show: function (n) {
      while (idx < units.length) {
        var u = units[idx];
        if (u.k === 'e') { if (u.start > n) break; u.el.style.display = ''; idx++; continue; }
        if (u.start >= n && u.steps > 0) break;
        var r = Math.min(u.steps, n - u.start);
        if (r > 0) { u.node.nodeValue = u.pref[r - 1]; if (u.node.parentNode) u.node.parentNode.insertBefore(caret, u.node.nextSibling); }
        if (r >= u.steps) { if (u.steps === 0) u.node.nodeValue = u.full; idx++; } else break;
      }
    },
    finish: function () {
      units.forEach(function (u) { if (u.k === 'e') u.el.style.display = ''; else u.node.nodeValue = u.full; });
      if (caret.parentNode) caret.parentNode.removeChild(caret);
    }
  };
}
function aiAppendBot(text, instant) {
  var box = $('ai-msgs'); if (!box) return;
  var el = document.createElement('div'); el.className = 'ai-msg bot';
  var follow = aiNearBottom(160), reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  box.appendChild(el);
  var state = { done: false, raf: 0, plan: null, finish: function () {
    if (state.done) return; state.done = true; cancelAnimationFrame(state.raf);
    if (state.plan) state.plan.finish(); else { el.innerHTML = fmtAi(text); renderMath(el); }
    if (aiReveal === state) aiReveal = null;
    if (follow && el.isConnected) { var b = $('ai-msgs'); if (b) b.scrollTop = b.scrollHeight; }
  } };
  aiReveal = state;
  aiKatexReady(function () {
    if (state.done) return;
    el.innerHTML = fmtAi(text); renderMath(el);
    if (instant || reduce || text.length < 24) { state.finish(); return; }
    var plan = state.plan = aiRevealPlan(el);
    if (!plan.total) { state.finish(); return; }
    var dur = Math.max(500, Math.min(3400, text.length * 5)), start = performance.now();
    function frame(now) {
      if (state.done) return;
      var p = Math.min(1, (now - start) / dur), near = aiNearBottom(90);
      plan.show(Math.ceil(p * plan.total));
      if (near) box.scrollTop = box.scrollHeight;
      if (p >= 1) { state.finish(); return; }
      state.raf = requestAnimationFrame(frame);
    }
    state.raf = requestAnimationFrame(frame);
  });
}

/* ---- sending ---- */
function aiUpdateSend() {
  var inp = $('ai-input'), btn = $('ai-send'); if (!inp || !btn) return;
  btn.classList.toggle('ready', !!inp.value.trim());
}
window.useAiSuggestion = useAiSuggestion = function(prompt) {
  var input = $('ai-input'); if (!input) return;
  input.value = prompt; askAi();
}
async function askAi() {
  var inp = $('ai-input'); if (!inp) return;
  var q = inp.value.trim(); if (!q) return;
  var chat = aiCurrent(); if (!chat || aiBusyMap[chat.id]) return;
  aiBusyMap[chat.id] = true; inp.value = ''; aiUpdateSend();
  var first = chat.messages.length === 0;
  chat.messages.push({ role: 'user', content: q }); chat.updatedAt = Date.now(); aiHistory = chat.messages;
  if (first || chat.title === 'New Chat') chat.title = q.length > 40 ? q.slice(0, 37) + '...' : q;
  var box = $('ai-msgs'); $('ai-content').classList.add('has-messages');
  box.appendChild(aiMsgEl('user', q, false)); aiShowTyping(); aiScrollBottom(false);
  aiRenderHistoryList(); aiSaveSoon();
  try {
    var reply = await orChat({ model: CONFIG.ai.model, system: AI_SYSTEMS[aiMode] || AI_SYSTEMS.auto, max_tokens: 2000, messages: chat.messages.slice(-12) });
    reply = (reply || '').trim() || 'no response';
    chat.messages.push({ role: 'assistant', content: reply });
    if (chat.messages.length > AI_MAX_MSGS) chat.messages.splice(0, chat.messages.length - AI_MAX_MSGS);
    chat.updatedAt = Date.now(); aiSaveSoon();
    if (aiCurrentId === chat.id) { aiHideTyping(); aiAppendBot(reply, false); }
  } catch (e) {
    if (aiCurrentId === chat.id) { aiHideTyping(); aiAppendBot('Error: ' + ((e && e.message) || 'Unknown error'), true); }
  } finally { delete aiBusyMap[chat.id]; }
}

/* ---- chats: switch / new / delete (short cross-fade instead of a hard swap) ---- */
function aiShowChat(chat) {
  var content = $('ai-content');
  aiCancelReveal();
  if (content) content.classList.add('swap');
  setTimeout(function () {
    aiCurrentId = chat.id; aiHistory = chat.messages;
    aiRenderMessages(chat); aiRenderHistoryList(); aiSaveSoon(); aiCloseSidebar();
    if (content) content.classList.remove('swap');
    var inp = $('ai-input'); if (inp && !('ontouchstart' in window)) inp.focus({ preventScroll: true });
  }, 110);
}
function aiSwitchChat(id) {
  if (id === aiCurrentId) { aiCloseSidebar(); return; }
  for (var i = 0; i < aiChats.length; i++) if (aiChats[i].id === id) { aiShowChat(aiChats[i]); return; }
}
function newAiChat() {
  var cur = aiCurrent();
  if (cur && !cur.messages.length) { aiCloseSidebar(); var inp = $('ai-input'); if (inp) inp.focus({ preventScroll: true }); return; }
  aiShowChat(aiCreateChat());
}
function aiDeleteChat(id) {
  aiChats = aiChats.filter(function (c) { return c.id !== id; }); delete aiBusyMap[id];
  if (id === aiCurrentId) {
    var next = aiChats.slice().sort(function (a, b) { return (b.updatedAt || 0) - (a.updatedAt || 0); })[0] || aiCreateChat();
    aiShowChat(next);
  } else { aiRenderHistoryList(); aiSaveSoon(); }
}
function clearAiHistory() {
  aiChats = []; aiBusyMap = {}; aiCreateChat(); aiRenderedId = null;
  aiRenderHistoryList(); aiSaveNow();
  if ($('ai').classList.contains('active')) aiEnsureRendered();
  toast('AI history cleared', 'success');
}
function aiToggleSidebar() { var w = $('ai-workspace'); if (w) w.classList.toggle('side-open'); }
function aiCloseSidebar() { var w = $('ai-workspace'); if (w) w.classList.remove('side-open'); }

(function bindAi() {
  var send = $('ai-send'), inp = $('ai-input'), list = $('ai-history-list');
  if (send) send.addEventListener('click', askAi);
  if (inp) {
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); askAi(); } });
    inp.addEventListener('input', aiUpdateSend);
  }
  if (list) list.addEventListener('click', function (e) {
    var item = e.target.closest('.ai-history-item'); if (!item) return;
    var id = item.getAttribute('data-id');
    if (e.target.closest('.ai-history-del')) aiDeleteChat(id); else aiSwitchChat(id);
  });
  aiInit();
})();

/* ============ HOME SHORTCUTS: 5 built-in big sites + the user's own ============ */
var DEFAULT_SITES = [
  { name: 'YouTube', url: 'https://www.youtube.com', svg: '<svg class="brand" viewBox="0 0 24 24" aria-hidden="true"><rect x="1" y="4.5" width="22" height="15" rx="4.5" fill="#FF0000"/><path d="M10 9l5.2 3L10 15z" fill="#fff"/></svg>' },
  { name: 'Spotify', url: 'https://open.spotify.com', svg: '<svg class="brand" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#1DB954"/><path d="M5.4 9c4.3-1.3 9.2-.9 13.2 1.2" stroke="#000" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M6.2 12.4c3.6-1.1 7.5-.7 10.6 1" stroke="#000" stroke-width="1.7" fill="none" stroke-linecap="round"/><path d="M7.1 15.6c2.8-.8 5.7-.5 8.2.8" stroke="#000" stroke-width="1.4" fill="none" stroke-linecap="round"/></svg>' },
  { name: 'TikTok', url: 'https://www.tiktok.com', svg: '<svg class="brand" viewBox="0 0 24 24" aria-hidden="true"><g transform="translate(1.2 1.2) scale(.9)"><path transform="translate(-.8 -.8)" fill="#25F4EE" d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z"/><path transform="translate(.8 .8)" fill="#FE2C55" d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z"/><path fill="#fff" d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z"/></g></svg>' },
  { name: 'Instagram', url: 'https://www.instagram.com', svg: '<svg class="brand" viewBox="0 0 24 24" aria-hidden="true"><defs><linearGradient id="sfIg" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#FEDA75"/><stop offset=".3" stop-color="#FA7E1E"/><stop offset=".55" stop-color="#D62976"/><stop offset=".8" stop-color="#962FBF"/><stop offset="1" stop-color="#4F5BD5"/></linearGradient></defs><rect x="1" y="1" width="22" height="22" rx="6.5" fill="url(#sfIg)"/><rect x="5.3" y="5.3" width="13.4" height="13.4" rx="4" fill="none" stroke="#fff" stroke-width="1.8"/><circle cx="12" cy="12" r="3.2" fill="none" stroke="#fff" stroke-width="1.8"/><circle cx="16.5" cy="7.5" r="1.05" fill="#fff"/></svg>' },
  { name: 'Discord', url: 'https://discord.com/app', svg: '<svg class="brand" viewBox="0 0 24 24" aria-hidden="true"><path fill="#5865F2" d="M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189Z"/></svg>' }
];
function renderDefaultShortcuts() {
  var box = $('default-shortcuts'); if (!box) return;
  box.innerHTML = '';
  DEFAULT_SITES.forEach(function (site) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'proxy-shortcut'; b.title = 'Open ' + site.name;
    b.innerHTML = '<span class="proxy-shortcut-icon">' + site.svg + '</span><span>' + site.name + '</span>';
    b.addEventListener('click', function () { openProxy(site.url); });
    box.appendChild(b);
  });
}
/* icon for shortcuts the user added: the site's favicon, or its first letter if that can't load */
function sfShortcutIcon(slot, shortcut) {
  var letter = (shortcut.name || '?').trim().charAt(0).toUpperCase() || '?', host = '';
  try { host = new URL(shortcut.url).hostname; } catch (e) {}
  if (!host) { slot.textContent = letter; return; }
  var img = new Image(); img.alt = ''; img.width = 28; img.height = 28; img.decoding = 'async';
  img.onerror = function () { slot.textContent = letter; };
  img.src = 'https://www.google.com/s2/favicons?domain=' + encodeURIComponent(host) + '&sz=64';
  slot.appendChild(img);
}
renderDefaultShortcuts();

/* ═══════════════════════════════════════════════════════════════════
   STARFALL CHAT GAMES — invites, picker, tic-tac-toe, chess, big stage
   Data model (Firebase RTDB) — everything lives under ttt/ , the node the
   DB rules already allow (created for the original tic-tac-toe feature;
   it accepts any record shape):
     ttt/<id>  {game:'ttt'|'chess', p1, p2, to?, scope, room?,
                status:'open'|'active'|'declined'|'done',
                winner?, reason?, board/fen, turn, lastMove?, createdAt}
   The invite is a ttt/ record with status:'open' and p2 empty. The
   thread message carries the gameId; accept = transaction open->active
   (race-safe), decline = transaction open->declined. When the invite is
   accepted the card flips itself into the live board AND the big
   full-screen game stage opens: for the acceptor right after the
   commit, for the inviter on the live open->active flip. The stage can
   be reopened any time with the expand button on any inline board.
   ═══════════════════════════════════════════════════════════════════ */

var GAME_DEFS = {
  ttt:   { name:'tic-tac-toe', icon:'grid-3x3',  tag:'3 in a row wins' },
  chess: { name:'chess',       icon:'crown',     tag:'checkmate to win' }
};
/* ── the piece set: chess.com-grade vector pieces, 45×45 viewBox ──
     Built from stacked shapes: a felt base ring, a two-tier plinth, body
     paths with vertical highlight/shade gradients (per-color ids so white
     and black pieces can coexist), and detail strokes (knight mane/eye,
     bishop slit, king cross) via CSS vars set on .pc.w/.pc.b:
       color  → body base color (gradient stops derive from it)
       --rim  → outline color for every body shape
       --det  → detail line color (mane, slit, plinth groove)
     Gradients live in <defs> with id suffixes -w/-b so inline + stage
     boards (and both colors) never collide in one document. */
function sfgDefs(cid){
  return '<defs>'
    + '<linearGradient id="bd'+cid+'" x1="0" y1="0" x2="0" y2="1">'
    + '<stop offset="0" stop-color="currentColor"/><stop offset="1" stop-color="currentColor" stop-opacity=".55"/></linearGradient>'
    + '<radialGradient id="gl'+cid+'" cx=".35" cy=".3" r="1">'
    + '<stop offset="0" stop-color="#fff" stop-opacity=".5"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/></radialGradient>'
    + '</defs>';
}
var SFG_BASE_R = function(cid){ return '<g style="stroke:var(--rim,none);stroke-width:.8;stroke-linejoin:round"><rect x="13.5" y="33.4" width="18" height="3.4" rx="1.5" fill="url(#bd'+cid+')"/><rect x="10.5" y="36.4" width="24" height="4.4" rx="2" fill="url(#bd'+cid+')"/><rect x="12.3" y="33.4" width="20.4" height=".9" rx=".45" fill="var(--det,#8d84a8)" stroke="none"/></g>'; };
var SFG_PIECE_SVG = {
  k:'<svg viewBox="0 0 45 45">'+sfgDefs('{C}')+'<g fill="url(#bd{C})" style="stroke:var(--rim,none);stroke-width:.8;stroke-linejoin:round">'
    +'<path d="M21.4 3.6h2.2v2.7h2.7v2.2h-2.7v2.7h-2.2V8.5h-2.7V6.3h2.7z"/><rect x="21.6" y="11.2" width="1.8" height="2"/><path d="M22.5 13c-4.4 0-7.4 2.7-7.4 6.4v.9h14.8v-.9c0-3.7-3-6.4-7.4-6.4z"/><rect x="13.4" y="20.1" width="18.2" height="2.6" rx="1.3"/><path d="M15.5 23.5c-.1 3.5-1 7-2.5 10h19c-1.5-3-2.4-6.5-2.5-10z"/></g>'
    +'<path d="M16.8 16.2c1.5-1.6 3.5-2.4 5.7-2.4s4.2.8 5.7 2.4" fill="none" stroke="var(--det,#8d84a8)" stroke-width="1" stroke-linecap="round"/>'
    +'<rect x="13.4" y="20.7" width="18.2" height=".7" rx=".35" fill="var(--det,#8d84a8)"/>'
    +SFG_BASE_R('{C}')+'</svg>',
  q:'<svg viewBox="0 0 45 45">'+sfgDefs('{C}')+'<g fill="url(#bd{C})" style="stroke:var(--rim,none);stroke-width:.8;stroke-linejoin:round">'
    +'<path d="M13 19.1 14.2 9.6l2.3 5 2.3-6.6 1.8 5 1.9-7 1.9 7 1.8-5 2.3 6.6 2.3-5L32 19.1z"/><circle cx="14.2" cy="8.2" r="1.4"/><circle cx="18.5" cy="6.5" r="1.4"/><circle cx="22.5" cy="4.4" r="1.6"/><circle cx="26.5" cy="6.5" r="1.4"/><circle cx="30.8" cy="8.2" r="1.4"/><rect x="11.9" y="18.8" width="21.2" height="2.6" rx="1.3"/><path d="M15.1 21.9c-.1 3.9-1.1 7.8-2.7 11.5h20.2c-1.6-3.7-2.6-7.6-2.7-11.5z"/></g>'
    +'<path d="M15.5 23.6c1.8 1 4.4 1.6 7 1.6s5.2-.6 7-1.6" fill="none" stroke="var(--det,#8d84a8)" stroke-width="1" stroke-linecap="round"/>'
    +SFG_BASE_R('{C}')+'</svg>',
  r:'<svg viewBox="0 0 45 45">'+sfgDefs('{bd}')+'<g fill="url(#bd{bd})" style="stroke:var(--rim,none);stroke-width:.8;stroke-linejoin:round">'
    +'<path d="M12.5 9h4.6v3.2h3.9V9h3v3.2h3.9V9h4.6v7.5H12.5z"/><rect x="11.3" y="16.2" width="22.4" height="2.3" rx="1"/><path d="M14.7 19.2h15.6l1.9 14.2H12.8z"/></g>'
    +'<path d="M17.2 21.4h10.6M16.4 25.4h12.2M15.9 29.4h13.2" fill="none" stroke="var(--det,#8d84a8)" stroke-width=".9" stroke-linecap="round"/>'
    +SFG_BASE_R('{bd}')+'</svg>',
  b:'<svg viewBox="0 0 45 45">'+sfgDefs('{bd}')+'<g fill="url(#bd{bd})" style="stroke:var(--rim,none);stroke-width:.8;stroke-linejoin:round">'
    +'<circle cx="22.5" cy="5" r="1.9"/><path d="M22.5 6.9c3.8 2.6 5.8 6.1 5.8 10 0 4.2-2.6 7-5.8 7s-5.8-2.8-5.8-7c0-3.9 2-7.4 5.8-10z"/><ellipse cx="22.5" cy="25.5" rx="6.4" ry="2.1"/><path d="M17.5 26.9c1.1 2.7.1 4.7-1.4 6.5h12.8c-1.5-1.8-2.5-3.8-1.4-6.5z"/></g>'
    +'<path d="M22.5 11.2v8.8" fill="none" stroke="var(--det,#8d84a8)" stroke-width="1.3" stroke-linecap="round"/>'
    +SFG_BASE_R('{bd}')+'</svg>',
  n:'<svg viewBox="0 0 45 45">'+sfgDefs('{bd}')+'<g fill="url(#bd{bd})" style="stroke:var(--rim,none);stroke-width:.8;stroke-linejoin:round">'
    +'<path d="M13.1 33.4c-.8-4.2-.4-7.8 1-10.8.8-1.7 1.7-3 1.8-4.3.05-.8-.4-1.3-1.2-1.5l-3-.8c-1.2-.3-1.8-1.1-1.6-2 .2-.9 1-1.4 2.1-1.3l3.2.5c2-2.6 4.6-4.1 7.4-4.3l1.2-3.9 2.5 2.8c3.2 1.8 5.5 4.8 6.6 8.8.9 3.3 1.1 7.5.7 11.5-.2 2-.4 3.7-.4 5.3z"/></g>'
    +'<path d="M15.2 13.3c2.9-2.7 6.4-4 9.5-3.4M14.7 17.9c.5-1.6 1.5-3.1 2.8-4.2" fill="none" stroke="var(--det,#8d84a8)" stroke-width=".9" stroke-linecap="round"/>'
    +'<circle cx="17.7" cy="15" r="1" fill="var(--det,#8d84a8)"/><circle cx="12.2" cy="14.1" r=".6" fill="var(--det,#8d84a8)"/>'
    +SFG_BASE_R('{bd}')+'</svg>',
  p:'<svg viewBox="0 0 45 45">'+sfgDefs('{bd}')+'<g fill="url(#bd{bd})" style="stroke:var(--rim,none);stroke-width:.8;stroke-linejoin:round">'
    +'<circle cx="22.5" cy="13.2" r="5.5"/><ellipse cx="22.5" cy="21" rx="6.7" ry="2.2"/><path d="M16.7 21.9c-.2 3.9-1.4 7.9-3.3 11.5h18.2c-1.9-3.6-3.1-7.6-3.3-11.5z"/></g>'
    +SFG_BASE_R('{bd}')+'</svg>'
};
/* the SVGs above carry a {C}/{bd} placeholder replaced with the piece color
   (w|b) at render time so white/black gradient ids never collide */
/* ═══════════ PIECE ART: chessskins.com community set ═══════════
     The user picked this art: each piece is a 384×384 transparent PNG at
       https://chessskins.com/api/v1/community/<id>_pieces/media/r4/<code>
     where <code> is color letter + piece letter (bb = black bishop, wq =
     white queen, …). Images load once and the browser caches them, so a
     full board (32 pieces) is 12 requests max — usually 0 after warm-up.
     If the CDN is unreachable (offline / blocked network), we fall back to
     the built-in SVG set so the game always stays playable. */
var SFG_SKIN_ID = 'c_257aec4e-346a-4a9a-88d3-0859de92812b';
var SFG_SKIN_BASE = 'https://chessskins.com/api/v1/community/' + SFG_SKIN_ID + '_pieces/media/r4/';
var SFG_SKIN_EXT = '?thumbnail=1&quality=detail';
var SFG_SKIN_OK = { v: true };             /* optimistic default; flips false on load error */
/* preload + cache-fail detection: one shared Image per code, first board
   paint starts them; if any errors we flip the global flag and re-render
   boards with the SVG set. */
var SFG_SKIN_IMG = {};
function sfgSkinProbe(onDowngrade){
  if(SFG_SKIN_OK.v === false) return;      /* already known offline */
  var pending = 12;
  var done = function(){
    if(--pending > 0) return;
    if(SFG_SKIN_OK.v === false && onDowngrade) onDowngrade();   /* redraw boards with SVGs */
  };
  ['w','b'].forEach(function(col){
    ['k','q','r','b','n','p'].forEach(function(t){
      var code = col + t;
      var im = new Image();
      im.onload = function(){ SFG_SKIN_IMG[code] = true; done(); };
      im.onerror = function(){ SFG_SKIN_OK.v = false; done(); };
      im.src = SFG_SKIN_BASE + code + SFG_SKIN_EXT;
    });
  });
}
/* the single piece-art entry point used by the board, drag ghost, promo
   picker and captured strip: returns an <img> when the skin is available,
   else the built-in SVG fallback. */
function sfgPieceArt(t, color){
  var ty = String(t||'').toLowerCase();
  ty = {k:'k',q:'q',r:'r',b:'b',n:'n',p:'p'}[ty] || 'p';
  var c = color==='b' ? 'b' : 'w';
  if(SFG_SKIN_OK.v){
    return '<img class="skin" draggable="false" src="' + SFG_SKIN_BASE + c + ty + SFG_SKIN_EXT
      + '" alt="' + (c==='w'?'white ':'black ') + ({k:'king',q:'queen',r:'rook',b:'bishop',n:'knight',p:'pawn'})[ty] + '">';
  }
  return sfgPieceSVG2(ty, c);
}
/* legacy single-arg helper kept for old callers/tests: white skin */
function sfgPieceSVG(t){
  var svg = SFG_PIECE_SVG[String(t||'').toLowerCase()] || SFG_PIECE_SVG.p;
  return svg.split('{bd}').join('w').split('{C}').join('w');
}
/* explicit-color SVG variant (fallback path + tests) */
function sfgPieceSVG2(t, color){
  var svg = SFG_PIECE_SVG[String(t||'').toLowerCase()] || SFG_PIECE_SVG.p;
  var c = color==='b' ? 'b' : 'w';
  return svg.split('{bd}').join(c).split('{C}').join(c);
}
var SFG_EXPAND_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>';
var SFG_FS_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/></svg>';

/* ── stage layout & fullscreen (v4) ──
      The ARENA layout (.fs: board on top, move list filling the whole
      bottom row) is granted the moment the stage opens — accepting an
      invite lands you straight in it, with the browser tab bar still
      visible. The .fs button now only toggles TRUE browser fullscreen on
      top of that (Esc from browser fullscreen keeps the arena). */
function sfgStageFs(){
  if(!sfgStage || !sfgStage.root) return;
  var root = sfgStage.root;
  if(document.fullscreenElement && document.exitFullscreen){
    var q = document.exitFullscreen();                 /* leave true fullscreen, keep arena */
    if(q && q.catch) q.catch(function(){});
  } else if(root.requestFullscreen){
    var p = root.requestFullscreen();                  /* go true fullscreen on top of arena */
    if(p && p.catch) p.catch(function(){});
  }
}
function sfgStageFsSync(){
  /* Esc exits browser fullscreen without our click — the arena (.fs) is
     the stage's permanent layout now, so nothing to sync back off */
  return !!(sfgStage && sfgStage.root && sfgStage.root.classList.contains('fs'));
}
function sfgStageExitArena(){                     /* used by close: leave .fs too */
  if(!sfgStage || !sfgStage.root) return;
  sfgStage.root.classList.remove('fs');
  if(document.fullscreenElement && document.exitFullscreen){
    var q = document.exitFullscreen();
    if(q && q.catch) q.catch(function(){});
  }
}
var TTT_MARK = {
  x:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  o:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><circle cx="12" cy="12" r="7.5"/></svg>'
};
var TTT_LINES=[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];

/* ---------- listeners registry ----------
   Keyed by gameId, but MANY containers can show the same game at once
   (inline board in chat + the big stage), so each gid holds an ARRAY of
   unsubs. Each container also remembers its own unsub, so re-rendering a
   container first offs exactly its previous listener — no cross-container
   races, no leaked listeners on thread switches. */
var sfgSubs = {};                      /* gid -> [unsub, …] */
function sfgTrack(gid, un){ (sfgSubs[gid] || (sfgSubs[gid]=[])).push(un); }
function sfgClearAll(){
  Object.keys(sfgSubs).forEach(function(id){
    (sfgSubs[id]||[]).forEach(function(un){ try{ un(); }catch(e){} });
  });
  sfgSubs = {};
  try{ sfgStageClose(); }catch(e){}
}
/* bind one container to one game node; draw(g) paints it on every change */
function sfgBind(gid, container, drawFn){
  if(!db || !gid || !container) return;
  if(container.__sfgUn){ try{ container.__sfgUn(); }catch(e){} }
  var ref = db.ref('ttt/'+gid);
  var h = function(snap){
    var g = snap.val();
    if(!g){ container.innerHTML = '<div class="sfg-note">game no longer exists</div>'; return; }
    drawFn(g, ref);
  };
  ref.on('value', h);
  var un = function(){ try{ ref.off('value', h); }catch(e){} };
  container.__sfgUn = un;
  sfgTrack(gid, un);
  return un;
}

/* ---------- commands: /ttt and /chess ----------
   Returns true when the text was a game command (input already cleared). */
async function sfgHandleCommand(text, channel){
  var cmd = (text||'').trim().toLowerCase();
  var game = cmd==='/ttt' ? 'ttt' : cmd==='/chess' ? 'chess' : null;
  if(!game) return false;
  if(!db || !gcUser) return true;
  var to = await checkTimeout(gcUser);
  if(to){ toast('You are timed out.','warn'); return true; }
  /* in a DM: invite goes straight to that person */
  if(channel==='dm' && dmTo){ await sfgSendInvite(game, dmTo, 'dm'); return true; }
  /* in a group or global: open the picker */
  sfgOpenPicker(game, channel);
  return true;
}

/* ---------- picker modal ---------- */
function sfgOpenPicker(game, channel){
  var def = GAME_DEFS[game];
  $('sfgm-title').textContent = def.name;
  $('sfgm-icon').innerHTML = '<i data-lucide="'+def.icon+'"></i>';
  $('sfgm-tag').textContent = def.tag + ' — ' + (channel==='group' ? 'invite goes to this group' : 'invite posts in #'+activeChatRoom);
  var list = [];
  var seen = {};
  if(channel==='group' && activeGrpData && activeGrpData.memberList){
    activeGrpData.memberList.forEach(function(m){ if(key(m)!==key(gcUser) && !seen[key(m)]){ seen[key(m)]=1; list.push({name:m, online:!!(presence[key(m)]&&presence[key(m)].online)}); } });
  } else {
    Object.keys(presence||{}).forEach(function(k){
      var u=presence[k]||{}, nm=u.username||k;
      if(key(nm)===key(gcUser) || seen[key(nm)]) return;
      seen[key(nm)]=1; list.push({name:nm, online:!!u.online});
    });
  }
  list.sort(function(a,b){ return (b.online-a.online) || a.name.localeCompare(b.name); });
  var box = $('sfgm-list');
  if(!list.length){
    box.innerHTML = '<div class="sfgm-empty">nobody else is around…</div>';
  } else {
    box.innerHTML = list.map(function(u,i){
      return '<div class="sfgm-row" data-nm="'+escAttr(u.name)+'" data-i="'+i+'"><span class="av'+(u.online?'':' off')+'">'+esc(initial(u.name))+(u.online?'<span class="st"></span>':'')+'</span><span class="nm">'+esc(u.name)+'</span>'+(u.online?'<small>online</small>':'<small>offline</small>')+'</div>';
    }).join('');
    box.querySelectorAll('.sfgm-row').forEach(function(row){
      /* a picked user always gets the invite in their DMs */
      row.onclick = function(){ closeModal('modal-sfgame'); sfgSendInvite(game, row.getAttribute('data-nm'), 'dm'); };
    });
  }
  $('sfgm-rand').onclick = function(){ closeModal('modal-sfgame'); sfgSendInvite(game, null, channel); };
  openModal('modal-sfgame');
  if(window.lucide && lucide.createIcons){ try{ lucide.createIcons({attrs:{'stroke-width':2,width:18,height:18}}); }catch(e){} }
}

/* ---------- sending invites ----------
   The invite IS a ttt/ record created up-front with status:'open' (p2 empty).
   The thread message carries the gameId, so the card renders from the same node
   that later drives the board — no separate invite node, no extra DB rules. */
async function sfgSendInvite(game, opponent, scope){
  if(!db || !gcUser) return;
  /* 1. create the game record in 'open' state (creator is p1 / white / x) */
  var gid = null;
  try{
    var gRef = db.ref('ttt').push();
    var g = game==='ttt'
      ? { game:'ttt', p1:gcUser, p2:null, board:'---------', turn:'x', status:'open', scope:scope, createdAt:Date.now() }
      : { game:'chess', p1:gcUser, p2:null, fen:SFG_CHESS_START, turn:'w', status:'open', scope:scope, createdAt:Date.now() };
    if(opponent) g.to = opponent;
    if(scope==='global') g.room = activeChatRoom;
    if(scope==='group' && activeGrp) g.room = activeGrp;
    await gRef.set(g);
    gid = gRef.key;
  }catch(e){ toast('could not create game: '+(e&&e.message||'db error'),'warn'); return; }
  /* 2. post the invite message carrying the gameId */
  if(scope==='dm' && opponent){
    var cid = dmCid(gcUser, opponent), now = Date.now();
    try{
      await db.ref('dms/'+cid).push({from:gcUser, text:'', gameId:gid, game:game, invite:true, timestamp:now});
      var prev = '\ud83c\udfae '+GAME_DEFS[game].name+' invite';
      db.ref('userDMs/'+key(gcUser)+'/'+cid).update({lastMsg:prev,lastTime:now,otherUser:opponent});
      db.ref('userDMs/'+key(opponent)+'/'+cid).update({lastMsg:prev,lastTime:now,otherUser:gcUser});
      toast('invite sent to '+opponent,'success');
    }catch(e){ toast('could not send invite: '+(e&&e.message||'db error'),'warn'); }
  } else {
    var path = (scope==='group' && activeGrp) ? 'groupMessages/'+activeGrp : chatRoomPath(activeChatRoom);
    var payload = scope==='group'
      ? {username:gcUser, text:'', gameId:gid, game:game, invite:true, timestamp:Date.now(), pfp:gcPfp||''}
      : {username:gcUser, text:'', gameId:gid, game:game, invite:true, timestamp:Date.now(), pfp:gcPfp||'', channel:activeChatRoom};
    try{
      await db.ref(path).push(payload);
      if(scope==='group' && activeGrpData){
        var ml=activeGrpData.memberList||[], nw=Date.now();
        for(var i=0;i<ml.length;i++) db.ref('userGroups/'+key(ml[i])+'/'+activeGrp).update({lastMsg:'\ud83c\udfae game invite',lastTime:nw});
      }
      toast(opponent ? 'invite sent' : 'invite posted — anyone can accept','success');
    }catch(e){ toast('could not send invite: '+(e&&e.message||'db error'),'warn'); }
  }
}

/* ---------- accepting ----------
   One transaction on the game record: open -> active, p2 filled. Race-safe:
   the second acceptor sees status!=='open' and aborts. On success the big
   full-screen stage opens for the acceptor right away. */
async function sfgAcceptInvite(gid, btn){
  if(!db || !gcUser || !gid) return;
  var res;
  try{
    res = await db.ref('ttt/'+gid).transaction(function(cur){
      if(!cur || cur.status!=='open') return;              /* gone / already taken */
      if(cur.to && key(cur.to)!==key(gcUser)) return;      /* addressed to someone else */
      if(!cur.to && key(cur.p1)===key(gcUser)) return;     /* can't accept your own open invite */
      cur.status='active'; cur.p2=gcUser; cur.acceptedAt=Date.now();
      return cur;
    });
  }catch(e){ toast('could not accept: '+(e&&e.message||'db error'),'warn'); return; }
  var committed = res && res.committed;
  var g = res && res.snapshot ? res.snapshot.val() : null;
  if(!committed || !g || g.status!=='active'){
    if(btn){ btn.disabled=true; btn.textContent='someone beat you to it'; }
    return;
  }
  if(btn){ btn.disabled=true; btn.textContent='accepted — board is up'; }
  /* the invite card live-flips to the board via its own value listener;
     pop the big stage for the acceptor immediately */
  try{ sfgStageOpen(gid); }catch(e){}
}

/* ---------- decline ---------- */
function sfgDeclineInvite(gid, btn){
  if(!db || !gid) return;
  db.ref('ttt/'+gid).transaction(function(cur){
    if(!cur || cur.status!=='open') return;
    if(cur.to && key(cur.to)!==key(gcUser)) return;        /* only the addressee may decline */
    cur.status='declined'; cur.declinedAt=Date.now();
    return cur;
  }).catch(function(){});
  if(btn){ btn.disabled=true; btn.textContent='declined'; }
}

/* ---------- resign (players only, two-tap confirm in the stage UI) ---------- */
function sfgResignGame(gid){
  if(!db || !gid || !gcUser) return;
  db.ref('ttt/'+gid).transaction(function(cur){
    if(!cur || cur.status!=='active') return;
    if(key(cur.p1)!==key(gcUser) && !(cur.p2 && key(cur.p2)===key(gcUser))) return;  /* players only */
    cur.status='done';
    cur.winner = (key(cur.p1)===key(gcUser)) ? (cur.p2||'') : cur.p1;
    cur.reason='resign';
    return cur;
  }).catch(function(){ toast('resign failed — try again','warn'); });
}

/* ---------- render: invite card attached to a message ----------
   Reads the game record; while status==='open' it shows the invite UI, and
   flips itself into the live board the moment the invite is accepted. When
   the LIVE flip open->active happens and I'm a player, the big stage opens
   too (that's the inviter's side; the acceptor opens it in sfgAcceptInvite).
   A card that renders already-active (chat reload) just shows the board —
   no stage spam. */
function sfgRenderInvite(gid, container){
  if(!db || !gid) return;
  if(container.__sfgUn){ try{ container.__sfgUn(); }catch(e){} }
  var ref = db.ref('ttt/'+gid);
  var h = function(snap){
    var g = snap.val();
    if(!g){ container.innerHTML='<div class="sfg-note">invite expired</div>'; return; }
    var prevStatus = container.__sfgPrevStatus || null;
    container.__sfgPrevStatus = g.status;
    if(g.status!=='open' && g.status!=='declined'){
      /* accepted: this card becomes the live board. Off THIS invite listener first
         so it never races the board's own listener with stale re-renders. */
      un();                                            /* ref.off('value', h) */
      container.innerHTML='';
      /* live open->active flip + I'm a player → open the big stage (the inviter) */
      if(prevStatus==='open' && (key(g.p1)===key(gcUser) || (g.p2 && key(g.p2)===key(gcUser)))){
        try{ sfgStageOpen(gid); }catch(e){}
      }
      sfgRenderBoard(gid, container);
      return;
    }
    var def = GAME_DEFS[g.game] || GAME_DEFS.ttt;
    var from = g.p1 || '?';
    var mine = key(from)===key(gcUser);
    var toMe = !g.to || key(g.to)===key(gcUser);
    var html = '<div class="sfg-card" data-invite="'+escAttr(gid)+'">'
      + '<div class="sfg-head"><span class="sfg-ic"><i data-lucide="'+def.icon+'"></i></span><div class="sfg-tt"><b>'+esc(def.name)+'</b><span>'+esc(mine ? (g.to?('invite to '+g.to):'open invite') : 'invite from '+from)+'</span></div></div>';
    html += '<div class="sfg-vs"><span class="sfg-p"><em>'+esc(from)+'</em></span><span class="sfg-dotv">VS</span><span class="sfg-p"><em>'+(g.to?esc(g.to):'anyone')+'</em></span></div>';
    if(g.status==='open'){
      if(mine){
        html += '<div class="sfg-act"><button class="sfg-btn no" disabled>waiting…</button></div>'
             +  '<div class="sfg-note">'+(g.to?'they can accept it from your chat':'anyone in the chat can accept')+'</div>';
      } else if(toMe){
        html += '<div class="sfg-act"><button class="sfg-btn yes" data-acc="'+escAttr(gid)+'"><i data-lucide="check"></i>accept</button><button class="sfg-btn no" data-dec="'+escAttr(gid)+'">decline</button></div>';
      } else {
        html += '<div class="sfg-act"><button class="sfg-btn no" disabled>invite for '+esc(g.to)+'</button></div>';
      }
    } else {
      html += '<div class="sfg-act"><button class="sfg-btn no" disabled>declined</button></div>';
    }
    html += '</div>';
    container.innerHTML = html;
    var acc = container.querySelector('[data-acc]');
    if(acc) acc.onclick = function(){ sfgAcceptInvite(gid, acc); };
    var dec = container.querySelector('[data-dec]');
    if(dec) dec.onclick = function(){ sfgDeclineInvite(gid, dec); };
    if(window.lucide && lucide.createIcons){ try{ lucide.createIcons({attrs:{'stroke-width':2,width:18,height:18}}); }catch(e){} }
  };
  ref.on('value', h);
  var un = function(){ try{ ref.off('value', h); }catch(e){} container.__sfgUn=null; };
  container.__sfgUn = un;
  sfgTrack('inv_'+gid, un);
}

/* ═══════════ BOARD RENDERING (shared: chat-inline + big stage) ═══════════ */
function sfgRenderBoard(gid, container){
  sfgBind(gid, container, function(g){ sfgDrawGame(g, gid, container, {}); });
}
/* legacy names kept: msgEl still calls sfgRenderTtt for old tttGameId messages */
function sfgRenderTtt(gid, container){ sfgRenderBoard(gid, container); }
function sfgRenderChess(gid, container){ sfgRenderBoard(gid, container); }

function sfgFindTttWinner(b){ for(var i=0;i<TTT_LINES.length;i++){ var L=TTT_LINES[i]; if(b[L[0]]!=='-' && b[L[0]]===b[L[1]] && b[L[1]]===b[L[2]]) return {line:L, sym:b[L[0]]}; } return null; }

/* ═══════════ CHESS UX LAYER: SAN, move list, animations, drag ═══════════ */
var SFG_FILES='abcdefgh';
var SFG_VAL = {P:1,N:3,B:3,R:5,Q:9,K:0};
function sfgSqName(i){ return SFG_FILES[i%8]+(8-Math.floor(i/8)); }
/* standard algebraic notation for a move in state st — needs the PRE-move
   state for disambiguation, capture detection and check/mate suffix */
function sfgSanFor(st, from, mv){
  var p = st.board[from], type = p[1];
  var ns = sfgApplyMove(st, from, mv);
  var stat = sfgGameStatus(ns);
  var suffix = stat.over && stat.reason==='checkmate' ? '#'
             : (sfgAttacked(ns, sfgKingIdx(ns, ns.turn), ns.turn==='w'?'b':'w') ? '+' : '');
  if(mv.castle==='k') return 'O-O'+suffix;
  if(mv.castle==='q') return 'O-O-O'+suffix;
  var isCap = mv.ep || (st.board[mv.to] && st.board[mv.to][0]!==p[0]);
  var dest = sfgSqName(mv.to);
  if(type==='P'){
    var s = isCap ? SFG_FILES[from%8]+'x'+dest : dest;
    if(mv.promo) s += '='+(mv.promoPiece||'Q');
    return s+suffix;
  }
  /* disambiguation: another identical piece that can legally reach mv.to */
  var others = [], i, j, ms;
  for(i=0;i<64;i++){
    if(i!==from && st.board[i]===p){
      ms = sfgLegalMoves(st, i);
      for(j=0;j<ms.length;j++){ if(ms[j].to===mv.to){ others.push(i); break; } }
    }
  }
  var dis = '';
  if(others.length){
    var sameFile = false, sameRank = false;
    for(i=0;i<others.length;i++){
      if(others[i]%8===from%8) sameFile = true;
      if(Math.floor(others[i]/8)===Math.floor(from/8)) sameRank = true;
    }
    if(!sameFile) dis = SFG_FILES[from%8];
    else if(!sameRank) dis = String(8-Math.floor(from/8));
    else dis = sfgSqName(from);
  }
  return type + dis + (isCap?'x':'') + dest + suffix;
}
/* captured-material strip + move list panel (chess.com style) */
function sfgCapHtml(moves){
  var cw=[], cb=[], i;                     /* cw = pieces WHITE has captured */
  for(i=0;i<(moves||[]).length;i++){
    var m = moves[i];
    if(m && m.c){ if(m.c[0]==='b') cw.push(m.c); else cb.push(m.c); }
  }
  var ord = function(a,b){ return SFG_VAL[a[1]]-SFG_VAL[b[1]]; };
  cw.sort(ord); cb.sort(ord);
  var mini = function(c){ return '<span class="mcap '+c[0]+'">'+sfgPieceArt(c[1],c[0])+'</span>'; };
  var adv = function(arr){ var s=0; for(var k=0;k<arr.length;k++) s+=SFG_VAL[arr[k][1]]; return s; };
  var dw = adv(cw)-adv(cb);
  return '<div class="sfg-caps"><span class="capside">'+cw.map(mini).join('')+(dw>0?'<b>+'+dw+'</b>':'')+'</span>'
       + '<span class="capside right">'+cb.map(mini).join('')+(dw<0?'<b>+'+(-dw)+'</b>':'')+'</span></div>';
}
function sfgMovesPanel(g, viewPly){
  var moves = g.moves || [];
  var cur = (viewPly===undefined || viewPly===null) ? moves.length : viewPly;   /* ply currently shown */
  var rows = '', i;
  for(i=0;i<moves.length;i+=2){
    rows += '<div class="mvr"><span class="mvn">'+((i/2)+1)+'</span>'
      + '<span class="mv'+(i===cur-1?' cur':'')+'" data-ply="'+(i+1)+'">'+esc(moves[i].s)+'</span>'
      + '<span class="mv mvb'+(i+1===cur-1?' cur':'')+'"'+(moves[i+1]?' data-ply="'+(i+2)+'"':'')+'>'+((i+1<moves.length)?esc(moves[i+1].s):'')+'</span></div>';
  }
  if(!rows) rows = '<div class="mvnone">no moves yet</div>';
  /* nav bar: ⏮ start ◀ back ▶ forward ⏭ live — disabled at the ends */
  var atStart = cur<=0, atEnd = cur>=moves.length;
  var nav = '<div class="sfg-nav">'
    + '<button type="button" data-nav="start" title="first move"'+(atStart?' disabled':'')+'>⏮</button>'
    + '<button type="button" data-nav="prev" title="previous move"'+(atStart?' disabled':'')+'>◀</button>'
    + '<span class="sfg-navpos">'+(moves.length?Math.min(cur,moves.length)+'/'+moves.length:'—')+'</span>'
    + '<button type="button" data-nav="next" title="next move"'+(atEnd?' disabled':'')+'>▶</button>'
    + '<button type="button" data-nav="end" title="back to live"'+(atEnd?' disabled':'')+'>⏭</button>'
    + '</div>';
  return '<div class="sfg-mvbox"><div class="sfg-mvhead"><span class="mvttl">move list</span><b>'+Math.ceil(moves.length/2)+' moves</b></div>'
       + sfgCapHtml(moves)
       + '<div class="sfg-mvlist">'+rows+'</div>'
       + nav
       + (cur<moves.length && moves.length ? '<div class="sfg-viewing">viewing history — board is read-only</div>' : '')
       + '</div>';
}
/* ── replay: reconstruct the position after N plies from the recorded
   move history (f/t squares + captured codes). Pure function — the same
   engine calls the UI uses, so tests cover both. Returns a full state. */
function sfgReplayPosition(startFen, moves, ply){
  var st = sfgFenToState(startFen);
  var n = Math.min(ply===undefined||ply===null ? (moves||[]).length : ply, (moves||[]).length);
  for(var i=0;i<n;i++){
    var m = moves[i];
    if(!m || typeof m.f!=='number' || typeof m.t!=='number') break;
    var legal = sfgLegalMoves(st, m.f).filter(function(x){ return x.to===m.t; });
    if(!legal.length) break;                       /* corrupt history: stop at last good ply */
    var mv = legal[0];
    /* the recorded move might be a promotion: pick the matching piece */
    if(mv.promo && m.s && m.s.indexOf('=')>-1){
      var pp = m.s.split('=')[1];
      if(pp) pp = pp.replace('+','').replace('#','')[0];
      if(pp && SFG_PIECE_SVG[pp.toLowerCase()]) mv.promoPiece = pp.toUpperCase();
    }
    st = sfgApplyMove(st, m.f, mv);
  }
  return st;
}
/* light-weight selection repaint — no innerHTML rebuild, so selection
   changes never flicker or interrupt animations */
function sfgUpdateSel(container){
  var sel = container.__sel;
  container.querySelectorAll('.sfg-chess .sq').forEach(function(sq){
    var i = parseInt(sq.getAttribute('data-sq'),10);
    var isDest = !!(sel && sel.moves.some(function(m){ return m.to===i; }));
    sq.classList.toggle('sel', !!(sel && sel.from===i));
    sq.classList.toggle('dest', isDest);
    sq.classList.toggle('opp', isDest && !!sq.querySelector('.pc'));
  });
}
/* history-view banner: shown while the user is replaying past moves.
   Offers "back to live" and auto-switches when the live game advances. */
function sfgHistBanner(container, g, gid, opts){
  var old = container.querySelector('.sfg-histbar');
  if(old) old.remove();
  var bar = document.createElement('div');
  bar.className = 'sfg-histbar';
  bar.innerHTML = '<span>⏱ viewing history — moves are read-only</span>'
    + '<button type="button" class="sfg-hist-live">back to live</button>';
  var holder = container.querySelector('.sfg-boardhold');
  if(holder && holder.parentNode) holder.parentNode.insertBefore(bar, holder);
  bar.querySelector('.sfg-hist-live').onclick = function(){
    container.__viewPly = null;
    sfgDrawGame(g, gid, container, opts);
  };
}
/* slide the piece that just moved (DB update) from its old square.
   Runs right after the board repaint: the moving piece starts translated
   onto its origin square, then eases home. Captures fade, castle rooks
   slide, en passant pawns dissolve where they stood. */
function sfgAnimateMove(container, prevBoard, prevLast, last){
  if(!last || !prevBoard) return;
  var boardEl = container.querySelector('.sfg-chess');
  if(!boardEl) return;
  if(prevLast && prevLast.from===last.from && prevLast.to===last.to) return;   /* re-render, no new move */
  var sqFrom = boardEl.querySelector('.sq[data-sq="'+last.from+'"]');
  var sqTo   = boardEl.querySelector('.sq[data-sq="'+last.to+'"]');
  if(!sqFrom || !sqTo) return;
  var a = sqFrom.getBoundingClientRect(), b = sqTo.getBoundingClientRect();
  var ease = '.22s cubic-bezier(.25,.9,.3,1.12)';
  var slide = function(el, dx, dy){
    if(!el) return;
    el.style.transition = 'none';
    el.style.transform = 'translate('+dx+'px,'+dy+'px)';
    requestAnimationFrame(function(){ requestAnimationFrame(function(){
      el.style.transition = 'transform '+ease;
      el.style.transform = '';
      setTimeout(function(){ el.style.transition=''; }, 260);
    }); });
  };
  slide(sqTo.querySelector('.pc'), a.left-b.left, a.top-b.top);
  /* castle: the rook slides too */
  var mover = prevBoard[last.from];
  if(mover && mover[1]==='K' && Math.abs((last.to%8)-(last.from%8))===2){
    var rr = Math.floor(last.from/8);
    var rf = (last.to%8===6) ? rr*8+7 : rr*8+0;
    var rt = (last.to%8===6) ? rr*8+5 : rr*8+3;
    var rFrom = boardEl.querySelector('.sq[data-sq="'+rf+'"]');
    var rTo   = boardEl.querySelector('.sq[data-sq="'+rt+'"]');
    if(rFrom && rTo){
      var ra = rFrom.getBoundingClientRect(), rb = rTo.getBoundingClientRect();
      slide(rTo.querySelector('.pc'), ra.left-rb.left, ra.top-rb.top);
    }
  }
  /* captured piece ghost: fades out under the arriving piece (or on the ep square) */
  var capPiece = prevBoard[last.to], capSq = sqTo;
  if(!capPiece && mover && mover[1]==='P' && (last.to%8)!==(last.from%8)){
    var epIdx = last.to + (mover[0]==='w' ? 8 : -8);
    capPiece = prevBoard[epIdx];
    capSq = boardEl.querySelector('.sq[data-sq="'+epIdx+'"]');
  }
  if(capPiece && capSq && capSq!==sqFrom){
    var gh = document.createElement('span');
    gh.className = 'pc '+capPiece[0]+' sfg-capghost';
    gh.innerHTML = sfgPieceArt(capPiece[1], capPiece[0]);
    capSq.insertBefore(gh, capSq.firstChild);
    setTimeout(function(){ if(gh.parentNode) gh.remove(); }, 300);
  }
}
/* drag-and-drop on pointer events (mouse + touch + pen). Tap without
   movement falls through to the normal click-to-move handler. */
function sfgWireDrag(sq, ctx){
  sq.addEventListener('pointerdown', function(e){
    if(e.button!==undefined && e.button!==0 && e.pointerType==='mouse') return;
    var idx = parseInt(sq.getAttribute('data-sq'),10);
    var pc = ctx.st.board[idx];
    if(!pc || pc[0]!==ctx.myColor || !ctx.myTurn) return;
    var startX = e.clientX, startY = e.clientY, moved = false, ghost = null;
    var boardEl = sq.closest('.sfg-chess');
    var fromRect = sq.getBoundingClientRect();
    var overSq = null;
    var legal = sfgLegalMoves(ctx.st, idx);
    var setOver = function(el){
      if(overSq===el) return;
      if(overSq) overSq.classList.remove('over');
      overSq = el;
      if(overSq) overSq.classList.add('over');
    };
    var clearGhost = function(){
      var src = sq.querySelector('.pc');
      if(src) src.classList.remove('drag-src');
      if(ghost && ghost.parentNode) ghost.remove();
    };
    var finish = function(ev, allowMove){
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      if(!moved){ setOver(null); return; }            /* plain tap → click handler takes it */
      var target = null, s2 = null;
      var el = document.elementFromPoint(ev.clientX, ev.clientY);
      if(el && el.closest) s2 = el.closest('.sq');
      if(s2 && s2.parentNode===boardEl) target = parseInt(s2.getAttribute('data-sq'),10);
      var ok = allowMove && target!==null && legal.some(function(m){ return m.to===target; });
      if(!ok){
        if(ghost){                                     /* snap back home */
          ghost.style.transition = 'left .16s ease, top .16s ease, transform .16s ease';
          ghost.style.left = fromRect.left+'px';
          ghost.style.top  = fromRect.top+'px';
          ghost.style.transform = '';
          setTimeout(function(){ if(ghost && ghost.parentNode) ghost.remove(); }, 190);
        }
        clearGhost(); setOver(null);
        return;                                        /* selection stays for click-to-move */
      }
      clearGhost(); setOver(null);
      ctx.container.__sel = null;
      var m0 = legal.filter(function(m){ return m.to===target; })[0];
      if(m0 && m0.promo){ sfgAskPromotion(ctx.gid, idx, m0, ctx.myColor); }
      else sfgPlayChess(ctx.gid, null, target, { from: idx });
    };
    var onMove = function(ev){
      var dx = ev.clientX-startX, dy = ev.clientY-startY;
      if(!moved && (dx*dx+dy*dy) > 36){                /* >6px → it's a drag */
        moved = true;
        ev.preventDefault && ev.preventDefault();
        var pcel = sq.querySelector('.pc');
        if(pcel){
          ghost = pcel.cloneNode(true);
          ghost.classList.add('sfg-ghost');
          ghost.style.width  = fromRect.width+'px';
          ghost.style.height = fromRect.height+'px';
          ghost.style.left   = fromRect.left+'px';
          ghost.style.top    = fromRect.top+'px';
          document.body.appendChild(ghost);
          pcel.classList.add('drag-src');
        }
        ctx.container.__sel = legal.length ? {from:idx, moves:legal} : null;
        sfgUpdateSel(ctx.container);
      }
      if(moved && ghost){
        ghost.style.transform = 'translate('+(ev.clientX-startX)+'px,'+(ev.clientY-startY)+'px) scale(1.14)';
        var el = document.elementFromPoint(ev.clientX, ev.clientY);
        var s2 = el && el.closest ? el.closest('.sq') : null;
        var okSq = s2 && s2.parentNode===boardEl && legal.some(function(m){ return m.to===parseInt(s2.getAttribute('data-sq'),10); });
        setOver(okSq ? s2 : null);
      }
    };
    var onUp = function(ev){ finish(ev, true); };
    var onCancel = function(ev){ finish(ev, false); };
    window.addEventListener('pointermove', onMove, {passive:false});
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
  });
}

/* One painter for both games, both views. opts.stage=true renders inside the
   big overlay (resign button, no expand button, larger cells via CSS vars). */
function sfgDrawGame(g, gid, container, opts){
  opts = opts || {};
  if(!g || !gid || !container) return;
  var def = GAME_DEFS[g.game] || GAME_DEFS.ttt;
  var isChess = g.game==='chess';
  var iAmP1 = key(g.p1)===key(gcUser);
  var iAmP2 = !!(g.p2 && key(g.p2)===key(gcUser));
  var iAmPlayer = iAmP1 || iAmP2;                       /* spectators can watch, never move */
  var opp = iAmP1 ? g.p2 : g.p1;
  var active = !g.status || g.status==='active';        /* legacy records without status count as active */
  var st=null, myColor=null, mySym=null, myTurn=false, chk=false, flip=false, board=null, win=null;
  /* view-ply: when the user steps back through history, the board shows the
     replayed position read-only; null/undefined = live view */
  var totalPlies = isChess ? ((g.moves||[]).length) : 0;
  var viewPly = (isChess && container.__viewPly!==undefined && container.__viewPly!==null && container.__viewPly < totalPlies) ? container.__viewPly : null;
  var liveTurn;
  if(isChess){
    var liveSt = sfgFenToState(g.fen);
    liveTurn = liveSt.turn;
    if(viewPly!==null){
      st = sfgReplayPosition(SFG_CHESS_START, g.moves, viewPly);   /* history replays from the start position */
    } else {
      st = liveSt;
      container.__viewPly = null;
    }
    myColor = iAmP1 ? 'w' : 'b';
    myTurn = viewPly===null && active && iAmPlayer && liveSt.turn===myColor;   /* read-only while viewing history */
    chk = sfgAttacked(st, sfgKingIdx(st, st.turn), st.turn==='w'?'b':'w');
    flip = iAmP2 && !iAmP1;                             /* black player sees the board flipped */
  } else {
    board = g.board || '---------';
    mySym = iAmP1 ? 'x' : 'o';
    myTurn = active && iAmPlayer && g.turn===mySym;
    win = sfgFindTttWinner(board);
  }
  var expandBtn = opts.stage ? '' : '<button type="button" class="sfg-expand" data-xpnd="1" title="open big view" aria-label="open big view">'+SFG_EXPAND_SVG+'</button>';
  var resignBtn = (opts.stage && iAmPlayer && active) ? '<button type="button" class="sfg-resign" data-rsgn="1">resign</button>' : '';

  var html = '<div class="sfg-wrap">';
  if(g.status==='done'){
    var wcls, wtxt;
    if(g.winner==='draw'){ wcls='draw'; wtxt='draw — '+(g.reason||'good game'); }
    else if(key(g.winner)===key(gcUser)){ wcls='win'; wtxt='<i data-lucide="trophy"></i> you beat '+esc(opp||'them')+(g.reason?' — '+esc(g.reason):''); }
    else if(iAmPlayer){ wcls='loss'; wtxt='you lost to '+esc(opp||'them')+(g.reason?' — '+esc(g.reason):''); }
    else { wcls='watch'; wtxt=esc(g.winner||opp||'?')+' won'+(g.reason?' — '+esc(g.reason):''); }
    html += '<div class="sfg-winner '+wcls+'">'+wtxt+expandBtn+'</div>';
  } else {
    var dot = isChess
      ? '<span class="sfg-turn-dot" style="'+(st.turn==='w'?'background:#f4f1ff;box-shadow:0 0 8px rgba(244,241,255,.7)':'background:#1a1428;border:1px solid #4b4658')+'"></span>'
      : '<span class="sfg-turn-dot '+(g.turn||'x')+'"></span>';
    html += '<div class="sfg-status'+(myTurn?' mine':(active?' wait':''))+'">'+dot+'<span>'
      + (myTurn
          ? '<b>your turn</b> — '+(isChess ? (myColor==='w'?'white':'black')+(chk?' — CHECK':'') : 'you are '+mySym.toUpperCase())
          : (isChess
              ? '<b>'+esc(opp||'?')+'</b>\u2019s turn'+(chk?' — check':'')
              : 'waiting for <b>'+esc(opp||'?')+'</b>…'))
      + '</span>' + expandBtn + resignBtn + '</div>';
  }

  /* chess layout signature: rebuild the board only when the visible position
     changed; selection changes go through sfgUpdateSel (no rebuild), and
     re-renders with the same signature keep the existing DOM untouched so
     animations finish undisturbed. Unchanged chess position → patch the
     status bar + move panel in place, never wipe the wrap. */
  var sig = isChess ? [viewPly, g.fen, flip, g.status, myColor, chk].join('|') : null;
  var oldBoardEl = container.querySelector('.sfg-chess');
  var posChanged = isChess && (!oldBoardEl || oldBoardEl.getAttribute('data-sig')!==sig);
  /* stepping through history must always redraw the board (no move anim) */
  if(viewPly!==null){ container.__prevBoard = null; container.__prevLast = null; }
  if(isChess){
    /* start the chessskins probe once; if the CDN is unreachable, redraw
       this container with the built-in SVG pieces */
    sfgSkinProbe(function(){ container.__lastFen = null; sfgDrawGame(g, gid, container, opts); });
  }
  if(posChanged && container.__lastFen){
    container.__prevBoard = sfgFenToState(container.__lastFen).board;   /* pre-move position */
    container.__prevLast  = container.__lastMove || null;
  } else {
    container.__prevBoard = null;
    container.__prevLast  = null;
  }
  var rebuildAll = !isChess || posChanged;
  if(rebuildAll){
    if(isChess){
      html += '<div class="sfg-boardhold"></div><div class="sfg-mvpanel"></div>';
    } else {
      html += '<div class="sfg-ttt">';
      for(var ci=0; ci<9; ci++){
        var v = board[ci];
        var ccls = 'c'+(v==='x'?' wx':v==='o'?' wo':'')+(win && win.line.indexOf(ci)!==-1?' winline':'')+(myTurn&&v==='-'?' click':'');
        html += '<div class="'+ccls+'" data-cell="'+ci+'">'+(v==='-' ? (myTurn?'<span class="ghost">'+TTT_MARK[mySym]+'</span>':'') : TTT_MARK[v])+'</div>';
      }
      html += '</div>';
    }
    html += '</div>';
    container.innerHTML = html;
    if(window.lucide && lucide.createIcons){ try{ lucide.createIcons({attrs:{'stroke-width':2,width:18,height:18}}); }catch(e){} }
  } else {
    /* same position: refresh the status line text in place */
    var statusEl = container.querySelector('.sfg-status') || container.querySelector('.sfg-winner');
    if(statusEl){
      var tmp = document.createElement('div');
      tmp.innerHTML = html;
      var fresh = tmp.querySelector('.sfg-status') || tmp.querySelector('.sfg-winner');
      if(fresh) statusEl.replaceWith(fresh);
    }
  }

  if(isChess){
    /* fill the board holder (only when the position actually changed) */
    var last = g.lastMove || null;
    var chkSq = chk ? sfgKingIdx(st, st.turn) : -1;
    if(posChanged){
      var bhtml = '<div class="sfg-chess'+(flip?' flip':'')+'" data-sig="'+escAttr(sig)+'">';
      for(var vi=0; vi<64; vi++){
        var i = flip ? 63-vi : vi;
        var r=Math.floor(i/8), f=i%8;
        var p = st.board[i];
        var cls = 'sq '+(((r+f)%2===0)?'light':'dark');
        var isLast = last && (last.from===i || last.to===i);
        if(isLast) cls+=' last';
        if(i===chkSq) cls+=' checksq';
        bhtml += '<div class="'+cls+'" data-sq="'+i+'" role="button" tabindex="-1">'+(p?'<span class="pc '+p[0]+'">'+sfgPieceArt(p[1],p[0])+'</span>':'')+'</div>';
      }
      bhtml += '</div>';
      container.querySelector('.sfg-boardhold').innerHTML = bhtml;
      container.__lastFen = g.fen;
      container.__lastMove = last;
    }
    /* move list panel: cheap, always fresh */
    var mvp = container.querySelector('.sfg-mvpanel');
    if(mvp){
      mvp.innerHTML = sfgMovesPanel(g, viewPly===null ? undefined : viewPly);
      mvp.setAttribute('data-n', String((g.moves||[]).length));
      /* ── history navigation wiring: buttons + clickable move rows ── */
      var setPly = function(p){
        var total = (g.moves||[]).length;
        p = Math.max(0, Math.min(p, total));
        container.__viewPly = (p>=total) ? null : p;      /* >= total → live */
        sfgDrawGame(g, gid, container, opts);
      };
      mvp.querySelectorAll('[data-nav]').forEach(function(btn){
        btn.onclick = function(){
          var a = btn.getAttribute('data-nav');
          var cur = container.__viewPly===null||container.__viewPly===undefined ? (g.moves||[]).length : container.__viewPly;
          if(a==='start') setPly(0);
          else if(a==='prev') setPly(cur-1);
          else if(a==='next') setPly(cur+1);
          else if(a==='end') setPly((g.moves||[]).length);
        };
      });
      mvp.querySelectorAll('[data-ply]').forEach(function(cell){
        cell.onclick = function(){
          var p = parseInt(cell.getAttribute('data-ply'),10);
          if(!isNaN(p)) setPly(p);
        };
      });
    }
    /* animate the move that produced this position */
    if(posChanged) sfgAnimateMove(container, container.__prevBoard, container.__prevLast, last);
    sfgUpdateSel(container);
  }

  /* ---- wiring ---- */
  var xp = container.querySelector('[data-xpnd]');
  if(xp) xp.onclick = function(){ sfgStageOpen(gid); };
  var rb = container.querySelector('[data-rsgn]');
  if(rb){
    var armed = false;
    rb.onclick = function(){
      if(!armed){ armed=true; rb.textContent='sure? tap again'; rb.classList.add('armed');
        setTimeout(function(){ armed=false; if(rb.isConnected){ rb.textContent='resign'; rb.classList.remove('armed'); } }, 2600);
        return;
      }
      sfgResignGame(gid);
    };
  }
  if(!myTurn){
    container.__sel = null;
    sfgUpdateSel(container);
    /* viewing history: banner + auto-jump-back-to-live when a new move lands */
    if(isChess && viewPly!==null) sfgHistBanner(container, g, gid, opts);
    return;
  }

  if(isChess){
    var ctx = { st:st, myColor:myColor, myTurn:myTurn, gid:gid, container:container };
    container.querySelectorAll('.sq').forEach(function(sq){
      sfgWireDrag(sq, ctx);
      sq.onclick = function(){
        var idx = parseInt(sq.getAttribute('data-sq'),10);
        var sel2 = container.__sel;
        if(sel2 && sel2.moves.some(function(m){ return m.to===idx; })){
          var mv = sel2.moves.filter(function(m){ return m.to===idx; })[0];
          var fromSq = sel2.from;
          container.__sel = null;
          sfgUpdateSel(container);                      /* instant clear, no rebuild */
          if(mv.promo){ sfgAskPromotion(gid, fromSq, mv, myColor); }
          else sfgPlayChess(gid, st, idx, { from: fromSq });
          return;
        }
        var pc = st.board[idx];
        if(pc && pc[0]===myColor){
          var ms = sfgLegalMoves(st, idx);
          container.__sel = ms.length ? {from:idx, moves:ms} : null;
        } else container.__sel = null;
        sfgUpdateSel(container);                        /* repaint classes only */
      };
    });
  } else {
    container.querySelectorAll('.c.click').forEach(function(cell){
      cell.onclick = function(){
        var idx = parseInt(cell.getAttribute('data-cell'),10);
        if(isNaN(idx) || board[idx]!=='-') return;
        var nb = board.substr(0,idx)+mySym+board.substr(idx+1);
        var w = sfgFindTttWinner(nb);
        var updates = { board:nb };
        if(w){ updates.status='done'; updates.winner=(w.sym==='x')?g.p1:g.p2; updates.reason='three in a row'; }
        else if(nb.indexOf('-')===-1){ updates.status='done'; updates.winner='draw'; }
        else updates.turn = (mySym==='x')?'o':'x';
        db.ref('ttt/'+gid).update(updates).then(function(){
          if(w && key((w.sym==='x'?g.p1:g.p2))===key(gcUser)) awardBadge(key(gcUser),'ttt_win');
        }).catch(function(){ toast('move failed — try again','warn'); });
      };
    });
  }
}

/* ═══════════ CHESS ENGINE (compact, no dependencies) ═══════════
   board: array of 64, '' empty, 'wK' 'bQ' 'wP' … a8..h8 then a7..h7 …
   state: turn 'w'|'b', cast {wk,wq,bk,bq}, ep square idx or -1, half clock */
var SFG_CHESS_START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
function sfgFenToState(fen){
  var parts = (fen||SFG_CHESS_START).split(' ');
  var rows = parts[0].split('/'), board = [], r, f, ch;
  for(r=0;r<8;r++){ var row=rows[r]||'8'; var files=0;
    for(f=0;f<row.length;f++){ ch=row[f];
      if(ch>='1'&&ch<='8'){ for(var e=0;e<+ch;e++){ board.push(''); files++; } }
      else { board.push((ch===ch.toUpperCase()?'w':'b')+ch.toUpperCase()); files++; }
    }
    while(files<8){ board.push(''); files++; }
  }
  var cast={wk:false,wq:false,bk:false,bq:false};
  if(parts[2] && parts[2]!=='-'){ if(parts[2].indexOf('K')>-1)cast.wk=true; if(parts[2].indexOf('Q')>-1)cast.wq=true; if(parts[2].indexOf('k')>-1)cast.bk=true; if(parts[2].indexOf('q')>-1)cast.bq=true; }
  var ep=-1;
  if(parts[3] && parts[3]!=='-'){ ep=(parts[3].charCodeAt(0)-97)+((8-+parts[3][1])*8); }
  return { board:board, turn:parts[1]||'w', cast:cast, ep:ep, half:+(parts[4]||0) };
}
function sfgStateToFen(st){
  var rows=[], i, r, f;
  for(r=0;r<8;r++){ var row=''; var empt=0;
    for(f=0;f<8;f++){ var p=st.board[r*8+f];
      if(!p){ empt++; } else { if(empt){ row+=empt; empt=0; } var ch=p[1]; row += (p[0]==='w')?ch:ch.toLowerCase(); }
    }
    if(empt) row+=empt; rows.push(row);
  }
  var c=(st.cast.wk?'K':'')+(st.cast.wq?'Q':'')+(st.cast.bk?'k':'')+(st.cast.bq?'q':'');
  var ep='-'; if(st.ep>=0){ ep=String.fromCharCode(97+(st.ep%8))+ (8-Math.floor(st.ep/8)); }
  return rows.join('/')+' '+st.turn+' '+(c||'-')+' '+ep+' '+st.half+' 1';
}
var SFG_KNIGHT_D=[[1,2],[2,1],[2,-1],[1,-2],[-1,-2],[-2,-1],[-2,1],[-1,2]];
var SFG_KING_D=[[0,1],[1,1],[1,0],[1,-1],[0,-1],[-1,-1],[-1,0],[-1,1]];
var SFG_BISHOP_D=[[1,1],[1,-1],[-1,1],[-1,-1]];
var SFG_ROOK_D=[[0,1],[1,0],[-1,0],[0,-1]];
function sfgInB(r,f){ return r>=0&&r<8&&f>=0&&f<8; }
function sfgPseudoMoves(st, idx){
  /* moves for piece at idx: [{to, flags}] — flags: 'e' en passant, 'c' castle, 'p'/'P'... promotion handled by to-rank */
  var p = st.board[idx]; if(!p) return [];
  var color=p[0], type=p[1], r=Math.floor(idx/8), f=idx%8, out=[], i, rr, ff, t;
  if(type==='P'){
    var dir = color==='w' ? -1 : 1;
    var start = color==='w' ? 6 : 1;
    rr=r+dir;
    if(sfgInB(rr,f) && !st.board[rr*8+f]){
      out.push({to:rr*8+f,promo:(rr===0||rr===7)});
      if(r===start && !st.board[(r+2*dir)*8+f]) out.push({to:(r+2*dir)*8+f});
    }
    for(i=-1;i<=1;i+=2){
      ff=f+i; rr=r+dir;
      if(sfgInB(rr,ff)){
        t=st.board[rr*8+ff];
        if(t && t[0]!==color) out.push({to:rr*8+ff,promo:(rr===0||rr===7)});
        else if(rr*8+ff===st.ep) out.push({to:rr*8+ff,ep:true});
      }
    }
  } else if(type==='N'){
    for(i=0;i<8;i++){ rr=r+SFG_KNIGHT_D[i][0]; ff=f+SFG_KNIGHT_D[i][1];
      if(sfgInB(rr,ff)){ t=st.board[rr*8+ff]; if(!t||t[0]!==color) out.push({to:rr*8+ff}); } }
  } else if(type==='K'){
    for(i=0;i<8;i++){ rr=r+SFG_KING_D[i][0]; ff=f+SFG_KING_D[i][1];
      if(sfgInB(rr,ff)){ t=st.board[rr*8+ff]; if(!t||t[0]!==color) out.push({to:rr*8+ff}); } }
  } else {
    var dirs = type==='B'?SFG_BISHOP_D : type==='R'?SFG_ROOK_D : SFG_BISHOP_D.concat(SFG_ROOK_D);
    for(i=0;i<dirs.length;i++){ rr=r+dirs[i][0]; ff=f+dirs[i][1];
      while(sfgInB(rr,ff)){ t=st.board[rr*8+ff];
        if(!t){ out.push({to:rr*8+ff}); }
        else { if(t[0]!==color) out.push({to:rr*8+ff}); break; }
        rr+=dirs[i][0]; ff+=dirs[i][1]; }
    }
  }
  return out;
}
function sfgKingIdx(st,color){ var k=color+'K'; for(var i=0;i<64;i++) if(st.board[i]===k) return i; return -1; }
function sfgAttacked(st, idx, byColor){
  /* is square idx attacked by any byColor piece */
  var r=Math.floor(idx/8), f=idx%8, i, rr, ff, t;
  for(i=0;i<8;i++){ rr=r+SFG_KNIGHT_D[i][0]; ff=f+SFG_KNIGHT_D[i][1];
    if(sfgInB(rr,ff) && st.board[rr*8+ff]===byColor+'N') return true; }
  for(i=0;i<8;i++){ rr=r+SFG_KING_D[i][0]; ff=f+SFG_KING_D[i][1];
    if(sfgInB(rr,ff) && st.board[rr*8+ff]===byColor+'K') return true; }
  var pd = byColor==='w' ? [[1,-1],[1,1]] : [[-1,-1],[-1,1]];   /* pawn attack direction: from byColor pawns */
  for(i=0;i<2;i++){ rr=r+pd[i][0]; ff=f+pd[i][1];
    if(sfgInB(rr,ff) && st.board[rr*8+ff]===byColor+'P') return true; }
  var slides=[[SFG_BISHOP_D,'B'],[SFG_ROOK_D,'R']];
  for(var s=0;s<2;s++){ var dirs=slides[s][0], want=slides[s][1];
    for(i=0;i<dirs.length;i++){ rr=r+dirs[i][0]; ff=f+dirs[i][1];
      while(sfgInB(rr,ff)){ t=st.board[rr*8+ff];
        if(t){ if(t[0]===byColor && (t[1]===want || t[1]==='Q')) return true; break; }
        rr+=dirs[i][0]; ff+=dirs[i][1]; } }
  }
  return false;
}
function sfgApplyMove(st, from, mv){
  /* returns new state (mutates a copy). mv: {to, promo?, ep?} */
  var board = st.board.slice();
  var cast = {wk:st.cast.wk,wq:st.cast.wq,bk:st.cast.bk,bq:st.cast.bq};
  var p = board[from], color=p[0], type=p[1];
  var newEp = -1;
  /* a true en-passant capture: destination square was EMPTY before the move
     (a regular capture onto the ep square keeps the captured piece in place) */
  var isEpCapture = mv.ep && !st.board[mv.to];
  board[mv.to] = p; board[from]='';
  if(isEpCapture){ var capIdx = mv.to + (color==='w'?8:-8); board[capIdx]=''; }
  if(mv.promo){ board[mv.to] = color + (mv.promoPiece||'Q'); }
  /* castling: king moves 2 files */
  if(type==='K' && Math.abs((mv.to%8)-(from%8))===2){
    var r=Math.floor(from/8);
    if(mv.to%8===6){ board[r*8+5]=board[r*8+7]; board[r*8+7]=''; }        /* king side */
    else { board[r*8+3]=board[r*8+0]; board[r*8+0]=''; }                   /* queen side */
  }
  if(type==='K'){ if(color==='w'){cast.wk=false;cast.wq=false;} else {cast.bk=false;cast.bq=false;} }
  if(type==='R'){ if(from===63)cast.wk=false; if(from===56)cast.wq=false; if(from===7)cast.bk=false; if(from===0)cast.bq=false; }
  if(mv.to===63)cast.wk=false; if(mv.to===56)cast.wq=false; if(mv.to===7)cast.bk=false; if(mv.to===0)cast.bq=false;
  if(type==='P' && Math.abs(mv.to-from)===16) newEp = (from+mv.to)/2;
  var isCapture = mv.ep || (st.board[mv.to] && st.board[mv.to][0]!==color);
  var half = (type==='P' || isCapture) ? 0 : st.half+1;
  return { board:board, turn:(color==='w'?'b':'w'), cast:cast, ep:newEp, half:half };
}
function sfgLegalMoves(st, from){
  /* pseudo moves filtered: after applying, own king must not be attacked.
     castling generation included here. */
  var out=[], p=st.board[from]; if(!p || p[0]!==st.turn) return out;
  var color=p[0], type=p[1], i, mv, ns;
  var pseudos = sfgPseudoMoves(st, from);
  for(i=0;i<pseudos.length;i++){
    mv=pseudos[i];
    if(mv.promo){ var prs=['Q','R','B','N'];
      for(var j=0;j<prs.length;j++){ ns=sfgApplyMove(st,from,{to:mv.to,promo:true,promoPiece:prs[j]});
        if(!sfgAttacked(ns, sfgKingIdx(ns,color), color==='w'?'b':'w')) out.push({to:mv.to,promo:true,promoPiece:prs[j]}); }
    } else {
      ns=sfgApplyMove(st,from,mv);
      if(!sfgAttacked(ns, sfgKingIdx(ns,color), color==='w'?'b':'w')) out.push(mv);
    }
  }
  if(type==='K' && !sfgAttacked(st, from, color==='w'?'b':'w')){
    var r=Math.floor(from/8);
    if(color==='w'&&st.cast.wk && !st.board[61]&&!st.board[62] && st.board[63]==='wR'
       && !sfgAttacked(st,61,color==='w'?'b':'w') && !sfgAttacked(st,62,color==='w'?'b':'w')) out.push({to:62,castle:'k'});
    if(color==='w'&&st.cast.wq && !st.board[57]&&!st.board[58]&&!st.board[59] && st.board[56]==='wR'
       && !sfgAttacked(st,59,color==='w'?'b':'w') && !sfgAttacked(st,58,color==='w'?'b':'w')) out.push({to:58,castle:'q'});
    if(color==='b'&&st.cast.bk && !st.board[5]&&!st.board[6] && st.board[7]==='bR'
       && !sfgAttacked(st,5,color==='w'?'b':'w') && !sfgAttacked(st,6,color==='w'?'b':'w')) out.push({to:6,castle:'k'});
    if(color==='b'&&st.cast.bq && !st.board[1]&&!st.board[2]&&!st.board[3] && st.board[0]==='bR'
       && !sfgAttacked(st,3,color==='w'?'b':'w') && !sfgAttacked(st,2,color==='w'?'b':'w')) out.push({to:2,castle:'q'});
  }
  return out;
}
function sfgAllMoves(st){
  var out=[], i, j, ms;
  for(i=0;i<64;i++){ if(st.board[i] && st.board[i][0]===st.turn){ ms=sfgLegalMoves(st,i); for(j=0;j<ms.length;j++) out.push({from:i,to:ms[j].to,promo:!!ms[j].promo,promoPiece:ms[j].promoPiece,ep:!!ms[j].ep}); } }
  return out;
}
function sfgGameStatus(st){
  /* returns {over, result, reason} — result 'w'|'b'|'draw' */
  var moves = sfgAllMoves(st);
  var inChk = sfgAttacked(st, sfgKingIdx(st,st.turn), st.turn==='w'?'b':'w');
  if(!moves.length) return inChk ? {over:true, result:(st.turn==='w'?'b':'w'), reason:'checkmate'}
                                 : {over:true, result:'draw', reason:'stalemate'};
  if(st.half>=100) return {over:true, result:'draw', reason:'50-move rule'};
  /* insufficient material */
  var pieces=[], i;
  for(i=0;i<64;i++){ if(st.board[i]) pieces.push(st.board[i]); }
  var nonKings = pieces.filter(function(p){ return p[1]!=='K'; });
  if(!nonKings.length) return {over:true, result:'draw', reason:'insufficient material'};
  if(nonKings.length===1 && (nonKings[0][1]==='N'||nonKings[0][1]==='B')) return {over:true, result:'draw', reason:'insufficient material'};
  if(nonKings.length===2 && nonKings.every(function(p){return p[1]==='B';}) && nonKings[0][0]!==nonKings[1][0]) return {over:true, result:'draw', reason:'insufficient material'};
  return {over:false};
}

/* ---------- promotion chooser (color-aware, drag + click both reach it) ---------- */
function sfgAskPromotion(gid, from, mv, color){
  var old = document.getElementById('sfg-promo'); if(old) old.remove();
  var el = document.createElement('div');
  el.id='sfg-promo';
  el.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:600;display:flex;align-items:center;justify-content:center';
  var skin = c==='b' ? 'b' : 'w';
  var mk = function(piece){
    return '<button data-p="'+piece+'" style="width:56px;height:56px;border:1px solid rgba(139,92,246,.5);background:rgba(20,16,33,.95);border-radius:12px;cursor:pointer;display:grid;place-items:center;padding:5px;transition:background .13s,transform .13s" onmouseover="this.style.background=\'rgba(139,92,246,.25)\';this.style.transform=\'translateY(-2px)\'" onmouseout="this.style.background=\'rgba(20,16,33,.95)\';this.style.transform=\'\'">'+sfgPieceArt(piece, skin)+'</button>';
  };
  el.innerHTML = '<div style="display:flex;gap:8px;padding:14px;background:#141021;border:1px solid rgba(139,92,246,.35);border-radius:16px;box-shadow:0 20px 50px rgba(0,0,0,.7)">'
    + mk('Q')+mk('R')+mk('B')+mk('N')
    + '<button data-p="cancel" style="width:38px;height:56px;border:0;background:transparent;color:#8d84a8;cursor:pointer;font-size:1.1rem">×</button></div>';
  document.body.appendChild(el);
  el.addEventListener('click', function(ev){
    var b = ev.target.closest('button[data-p]'); if(!b) return;
    el.remove();
    if(b.getAttribute('data-p')==='cancel') return;
    sfgPlayChess(gid, null, null, { from:from, to:mv.to, promo:true, promoPiece:b.getAttribute('data-p') });
  });
}

/* ---------- playing a chess move (transaction: players only, my turn only) ---------- */
function sfgPlayChess(gid, st, to, pre){
  /* pre: {from,to} always supplied by the board's click/drag handler; promo fields for the picker */
  if(!db || !gid || !pre || !pre.from) return;
  var from = pre.from;
  db.ref('ttt/'+gid).transaction(function(cur){
    if(!cur || cur.status!=='active') return;
    if(key(cur.p1)!==key(gcUser) && !(cur.p2 && key(cur.p2)===key(gcUser))) return;   /* spectators can never move */
    var s = sfgFenToState(cur.fen);
    var iAmP1 = key(cur.p1)===key(gcUser);
    var myColor = iAmP1 ? 'w' : 'b';
    if(s.turn!==myColor) return;                                  /* not my move anymore */
    /* THE FIX: promotions run through the SAME legality check as every other
       move — the picker used to bypass it, so a stale picker (board changed
       underneath it) could commit an illegal move. */
    var legal = sfgLegalMoves(s, from).filter(function(m){ return m.to===to; });
    if(!legal.length) return;
    var mv = legal[0];
    if(pre.promo){
      if(!mv.promo) return;                                       /* not a promotion square after all */
      mv.promoPiece = pre.promoPiece || 'Q';
    }
    var ns = sfgApplyMove(s, from, mv);
    var stat = sfgGameStatus(ns);
    var upd = { fen:sfgStateToFen(ns) };
    if(stat.over){
      upd.status='done';
      upd.winner = stat.result==='draw' ? 'draw' : (stat.result==='w' ? cur.p1 : cur.p2);
      upd.reason = stat.reason;
    }
    upd.lastMove = { from:from, to:mv.to };
    /* move history for the move list: SAN + captured piece (pre-move board) */
    try{
      var hist = (cur.moves || []).slice();
      var cap = null;
      if(mv.ep){ cap = s.board[mv.to + (myColor==='w'?8:-8)] || null; }
      else if(s.board[mv.to]){ cap = s.board[mv.to]; }
      hist.push({ s: sfgSanFor(s, from, mv), c: cap, f: from, t: mv.to });
      upd.moves = hist;
    }catch(e){ /* history must never block a move */ }
    for(var k in upd) cur[k]=upd[k];
    return cur;
  }).then(function(res){
    var snap = res && res.snapshot ? res.snapshot : null;
    var g = snap ? snap.val() : null;
    if(res && res.committed && g && g.status==='done' && key(g.winner)===key(gcUser)) awardBadge(key(gcUser),'chess_win');
  }).catch(function(){ toast('move failed — try again','warn'); });
}

/* ═══════════ BIG GAME STAGE (the "whole tab" view) ═══════════
   Fixed overlay above the chat (z 460, under the picker/modal layer so
   modals still work on top). Opens automatically when an invite is
   accepted — acceptor: right after the commit; inviter: on the live
   open->active flip. Reopen any time via the expand button on an inline
   board. Close with ×, Esc or clicking the backdrop; the inline board in
   chat keeps living underneath either way. */
var sfgStage = null;
function sfgStageBuild(){
  try{
    if(sfgStage && sfgStage.root && sfgStage.root.isConnected) return sfgStage;
    if(!document.body || typeof document.body.appendChild!=='function') return null;
    var probe = document.createElement('div');
    if(!probe || typeof probe.querySelector!=='function') return null;   /* no real DOM (test sandbox) */
    var old = document.getElementById('sfg-stage'); if(old && old.remove) old.remove();
    var root = document.createElement('div');
    root.id = 'sfg-stage';
    root.innerHTML = '<div class="sfg-stage-panel" role="dialog" aria-label="game board">'
      + '<div class="sfg-stage-head">'
      + '<span class="sfg-ic"><i data-lucide="crown"></i></span>'
      + '<div class="sfg-tt"><b class="sfgst-name">game</b><span class="sfgst-vs"></span></div>'
      + '<button type="button" class="sfg-fs" aria-label="full screen" title="full screen">'+SFG_FS_SVG+'</button>'
      + '<button type="button" class="sfg-x" aria-label="close game">×</button>'
      + '</div>'
      + '<div class="sfgst-body"></div>'
      + '</div>';
    document.body.appendChild(root);
    var st = {
      root: root,
      body: root.querySelector('.sfgst-body'),
      nameEl: root.querySelector('.sfgst-name'),
      vsEl: root.querySelector('.sfgst-vs'),
      icEl: root.querySelector('.sfg-ic'),
      gid: null
    };
    root.querySelector('.sfg-x').onclick = function(){ sfgStageClose(); };
    root.querySelector('.sfg-fs').onclick = function(){ sfgStageFs(); };
    root.addEventListener('click', function(e){ if(e.target===root) sfgStageClose(); });
    if(document.addEventListener){
      document.addEventListener('keydown', function(e){ if(e && e.key==='Escape') sfgStageClose(); });
      ['fullscreenchange','webkitfullscreenchange'].forEach(function(ev){
        document.addEventListener(ev, sfgStageFsSync);
      });
    }
    sfgStage = st;
    return st;
  }catch(e){ return null; }
}
function sfgStageOpen(gid){
  if(!db || !gid) return;
  var st = sfgStageBuild(); if(!st) return;
  st.gid = gid;
  /* open straight into the arena layout (board on top, move list filling
     the whole bottom row) WITHOUT true browser fullscreen — the browser
     tab bar stays visible. The .fs button still toggles real fullscreen. */
  st.root.classList.add('on');
  if(!st.root.classList.contains('fs')) st.root.classList.add('fs');
  sfgBind(gid, st.body, function(g){
    var def = GAME_DEFS[g.game] || GAME_DEFS.ttt;
    st.nameEl.textContent = def.name;
    st.icEl.innerHTML = '<i data-lucide="'+def.icon+'"></i>';
    var iAmP1 = key(g.p1)===key(gcUser);
    var opp = iAmP1 ? g.p2 : g.p1;
    st.vsEl.textContent = opp ? ('vs '+opp+(g.status==='done'?' — finished':'')) : 'waiting…';
    st.body.__sfgGame = g; st.body.__sfgGid = gid;   /* lets hosts re-render on user switch */
    sfgDrawGame(g, gid, st.body, {stage:true});
  });
}
function sfgStageClose(){
  if(!sfgStage || !sfgStage.root) return;
  sfgStage.root.classList.remove('on');
  if(sfgStage.root.classList.contains('fs')){
    sfgStageExitArena();                      /* v4: arena off + exit real fullscreen */
  }
  if(sfgStage.body){
    if(sfgStage.body.__sfgUn){ try{ sfgStage.body.__sfgUn(); }catch(e){} }
    sfgStage.body.innerHTML = '';
  }
  sfgStage.gid = null;
}

/* ---------- dispatcher: read the game record, then render the right board ---------- */
function sfgGameBox(gid, container){
  if(!db || !gid) return;
  db.ref('ttt/'+gid).get().then(function(snap){
    var g = snap.val();
    if(!g){ container.innerHTML='<div class="sfg-note">game no longer exists</div>'; return; }
    sfgRenderBoard(gid, container);
  }).catch(function(){ container.innerHTML='<div class="sfg-note">could not load game</div>'; });
}


/* ═══════════════════════════════════════════════════════════════════
   STARFALL MOVIES — TMDB catalogue, details, trailers and legal
   watch-provider discovery. This intentionally does not embed scraped
   third-party movie streams. Playback stays with the listed providers.
   ═══════════════════════════════════════════════════════════════════ */
var SF_MOVIES_KEY = 'starfall_tmdb_v3_key_v1';
var sfMoviesState = {
  type: 'movie',
  filter: 'trending',
  query: '',
  loaded: false,
  loading: false,
  lastItems: []
};


/* Full-length U.S. public-domain-era classics. The IDs point to Internet
   Archive item records; playback uses the Archive's official embedded player.
   The list intentionally uses fixed, reviewed IDs rather than arbitrary URLs. */
var SF_CLASSIC_MOVIES = [
  {id:'The_General_Buster_Keaton',title:'The General',year:1926,genre:'Comedy',tags:['comedy','adventure'],description:'A train engineer races to recover his beloved locomotive in a fast-moving silent comedy.'},
  {id:'MyMovie_20190318',title:'Sherlock Jr.',year:1924,genre:'Comedy',tags:['comedy'],description:'A movie-theater projectionist dreams himself into the mystery playing on the screen.'},
  {id:'steamboat_bill_ipod',title:'Steamboat Bill Jr.',year:1928,genre:'Comedy',tags:['comedy','adventure'],description:'A young man tries to impress his tough riverboat-captain father.'},
  {id:'silent-safety-last',title:'Safety Last!',year:1923,genre:'Comedy',tags:['comedy','adventure'],description:'A department-store clerk tries to make good in the big city in a classic silent comedy.'},
  {id:'vidzo',title:'The Mark of Zorro',year:1920,genre:'Adventure',tags:['adventure'],description:'A masked hero uses wit and swordplay to stand up for the people of California.'},
  {id:'FairbanksRobinHood1922',title:'Robin Hood',year:1922,genre:'Adventure',tags:['adventure'],description:'Douglas Fairbanks stars in a swashbuckling take on the legendary outlaw.'},
  {id:'vidtb',title:'The Thief of Bagdad',year:1924,genre:'Fantasy',tags:['fantasy','adventure'],description:'A fantasy adventure filled with daring escapes, elaborate sets, and magical spectacle.'},
  {id:'lost_world',title:'The Lost World',year:1925,genre:'Adventure',tags:['adventure','sci-fi'],description:'An expedition discovers a remote land where prehistoric creatures still survive.'},
  {id:'metropolis-1927-english-titles',title:'Metropolis',year:1927,genre:'Sci-Fi',tags:['sci-fi','fantasy'],description:'A landmark science-fiction story about a divided futuristic city.'},
  {id:'sunrise_1927',title:'Sunrise: A Song of Two Humans',year:1927,genre:'Drama',tags:['drama','romance'],description:'A visually inventive silent-era drama about trust, choices, and reconciliation.'}
];
var sfClassicFilter = 'all';
function sfMoviesRenderClassics() {
  var grid = $('sf-movies-classics-grid');
  if (!grid) return;
  var input = $('sf-movies-classic-search');
  var query = input ? input.value.trim().toLowerCase() : '';
  var visible = SF_CLASSIC_MOVIES.filter(function (movie) {
    var categoryMatch = sfClassicFilter === 'all' || movie.tags.indexOf(sfClassicFilter) !== -1;
    var haystack = (movie.title + ' ' + movie.year + ' ' + movie.genre + ' ' + movie.description).toLowerCase();
    return categoryMatch && (!query || haystack.indexOf(query) !== -1);
  });
  if (!visible.length) {
    grid.innerHTML = '<div class="sf-movies-empty">No classics match that search. Try another title or category.</div>';
    return;
  }
  grid.innerHTML = visible.map(function (movie) {
    var poster = 'https://archive.org/services/img/' + encodeURIComponent(movie.id);
    return '<button class="sf-movie-card" type="button" onclick="sfMoviesPlayClassic(\'' + escAttr(movie.id) + '\')" aria-label="Play ' + escAttr(movie.title) + '">' +
      '<span class="sf-movie-poster">' +
        '<img src="' + escAttr(poster) + '" alt="' + escAttr(movie.title) + ' cover" loading="lazy" onerror="this.style.display=\'none\';this.nextElementSibling.style.display=\'flex\'">' +
        '<span class="sf-movie-poster-fallback" style="display:none"><i data-lucide="clapperboard"></i></span>' +
        '<span class="sf-movie-classic-tag">PLAY</span>' +
      '</span>' +
      '<span class="sf-movie-copy"><strong>' + esc(movie.title) + '</strong><small>' + movie.year + ' · ' + esc(movie.genre) + '</small>' +
      '<span class="sf-movie-classic-meta">Full movie · Internet Archive</span></span>' +
    '</button>';
  }).join('');
  if (window.lucide && typeof window.lucide.createIcons === 'function') {
    try { window.lucide.createIcons({attrs:{'stroke-width':2,width:18,height:18}}); } catch (e) {}
  }
}
function sfMoviesSetClassicFilter(filter, button) {
  sfClassicFilter = ['comedy','adventure','fantasy','sci-fi'].indexOf(filter) !== -1 ? filter : 'all';
  $$('[data-sf-classic-filter]').forEach(function (item) {
    item.classList.toggle('active', item.getAttribute('data-sf-classic-filter') === sfClassicFilter);
  });
  sfMoviesRenderClassics();
}
function sfMoviesFilterClassics() {
  sfMoviesRenderClassics();
}
function sfMoviesPlayClassic(id) {
  var movie = SF_CLASSIC_MOVIES.find(function (item) { return item.id === id; });
  var modal = $('sf-movies-player-modal');
  var frame = $('sf-movies-player-frame');
  var title = $('sf-movies-player-title');
  var source = $('sf-movies-player-source');
  if (!movie || !modal || !frame) return;
  if (title) title.textContent = movie.title + ' (' + movie.year + ')';
  if (source) source.href = 'https://archive.org/details/' + encodeURIComponent(movie.id);
  modal.hidden = false;
  /* This is the Internet Archive's official embedded item player, not a scraped stream. */
  frame.src = 'https://archive.org/embed/' + encodeURIComponent(movie.id);
}
function sfMoviesCloseClassicPlayer() {
  var modal = $('sf-movies-player-modal');
  var frame = $('sf-movies-player-frame');
  if (frame) frame.src = 'about:blank';
  if (modal) modal.hidden = true;
}

function sfMoviesGetKey() {
  try { return String(localStorage.getItem(SF_MOVIES_KEY) || '').trim(); }
  catch (e) { return ''; }
}
function sfMoviesSetStatus(message, kind) {
  var el = $('sf-movies-status');
  if (!el) return;
  el.textContent = message || '';
  el.className = 'sf-movies-status' + (message ? ' show' : '') + (kind === 'error' ? ' error' : '');
}
function sfMoviesShowConnect(show) {
  var setup = $('sf-movies-setup'), browser = $('sf-movies-browser');
  if (setup) setup.hidden = !show;
  if (browser) browser.hidden = !!show;
}
function sfMoviesOnOpen() {
  sfMoviesRenderClassics();
  if (!sfMoviesGetKey()) {
    sfMoviesShowConnect(true);
    var input = $('sf-movies-key-input');
    if (input && !input.value) input.value = '';
    return;
  }
  sfMoviesShowConnect(false);
  if (!sfMoviesState.loaded && !sfMoviesState.loading) sfMoviesLoad();
}
function sfMoviesOpenKey() {
  var modal = $('sf-movies-key-modal'), input = $('sf-movies-key-modal-input');
  if (!modal) return;
  if (input) input.value = '';
  modal.hidden = false;
  if (input) setTimeout(function () { input.focus({preventScroll:true}); }, 30);
}
function sfMoviesCloseKey() {
  var modal = $('sf-movies-key-modal');
  if (modal) modal.hidden = true;
}
function sfMoviesSaveKey(event) {
  if (event) event.preventDefault();
  var first = $('sf-movies-key-input'), second = $('sf-movies-key-modal-input');
  var input = second && second.value.trim() ? second : first;
  var key = input ? input.value.trim() : '';
  if (!key) { toast('Enter your TMDB v3 API key first.', 'warn'); return; }
  sfMoviesSetStatus('Checking your TMDB key…');
  sfMoviesFetchWithKey('/trending/movie/day', {}, key).then(function () {
    try { localStorage.setItem(SF_MOVIES_KEY, key); }
    catch (e) { throw new Error('This browser could not save the key. Check its storage settings.'); }
    sfMoviesState.loaded = false;
    sfMoviesCloseKey();
    sfMoviesShowConnect(false);
    sfMoviesSetStatus('Connected to TMDB. Loading movies…');
    sfMoviesLoad();
    toast('TMDB connected.');
  }).catch(function (error) {
    sfMoviesSetStatus(error.message || 'Could not verify that API key.', 'error');
    toast(error.message || 'Could not verify that API key.', 'warn');
  });
}
function sfMoviesRemoveKey() {
  try { localStorage.removeItem(SF_MOVIES_KEY); } catch (e) {}
  sfMoviesState.loaded = false;
  sfMoviesState.lastItems = [];
  sfMoviesCloseKey();
  sfMoviesShowConnect(true);
  var grid = $('sf-movies-grid');
  if (grid) grid.innerHTML = '';
  sfMoviesSetStatus('Saved API key removed.');
  toast('TMDB key removed.');
}
function sfMoviesFetchWithKey(path, params, key) {
  var query = new URLSearchParams();
  query.set('api_key', key);
  query.set('language', 'en-US');
  Object.keys(params || {}).forEach(function (name) {
    if (params[name] !== undefined && params[name] !== null && params[name] !== '') query.set(name, String(params[name]));
  });
  var cleanPath = String(path || '').replace(/^\/+/, '');
  return fetch('https://api.themoviedb.org/3/' + cleanPath + '?' + query.toString(), {
    method: 'GET',
    headers: { 'Accept': 'application/json' }
  }).then(function (response) {
    return response.json().catch(function () { return {}; }).then(function (data) {
      if (!response.ok) {
        var message = data && data.status_message ? data.status_message : 'TMDB returned an error (' + response.status + ').';
        if (response.status === 401) message = 'TMDB did not accept that key. Check the v3 API key and try again.';
        throw new Error(message);
      }
      return data;
    });
  });
}
function sfMoviesApi(path, params) {
  var key = sfMoviesGetKey();
  if (!key) return Promise.reject(new Error('Add your TMDB API key to load movies.'));
  return sfMoviesFetchWithKey(path, params, key);
}
function sfMoviesSafeExternalUrl(value) {
  try {
    var parsed = new URL(String(value || ''), window.location.href);
    return parsed.protocol === 'https:' ? parsed.href : '';
  } catch (e) { return ''; }
}
function sfMoviesSetType(type) {
  sfMoviesState.type = type === 'tv' ? 'tv' : 'movie';
  sfMoviesState.query = '';
  var search = $('sf-movies-search-input');
  if (search) search.value = '';
  $$('[data-sf-movie-type]').forEach(function (button) {
    button.classList.toggle('active', button.getAttribute('data-sf-movie-type') === sfMoviesState.type);
  });
  var unsupported = sfMoviesState.type === 'tv';
  $$('[data-sf-movie-filter="now_playing"], [data-sf-movie-filter="upcoming"]').forEach(function (button) {
    button.hidden = unsupported;
  });
  sfMoviesBrowse('trending');
}
function sfMoviesBrowse(filter) {
  sfMoviesState.filter = filter || 'trending';
  sfMoviesState.query = '';
  var search = $('sf-movies-search-input');
  if (search) search.value = '';
  $$('[data-sf-movie-filter]').forEach(function (button) {
    button.classList.toggle('active', button.getAttribute('data-sf-movie-filter') === sfMoviesState.filter);
  });
  sfMoviesLoad();
}
function sfMoviesSearch(event) {
  if (event) event.preventDefault();
  var input = $('sf-movies-search-input');
  var query = input ? input.value.trim() : '';
  if (!query) { sfMoviesBrowse('trending'); return; }
  sfMoviesState.query = query;
  sfMoviesLoad();
}
function sfMoviesLoad() {
  if (sfMoviesState.loading) return;
  if (!sfMoviesGetKey()) { sfMoviesShowConnect(true); return; }
  sfMoviesState.loading = true;
  sfMoviesShowConnect(false);
  var type = sfMoviesState.type;
  var filter = sfMoviesState.filter;
  var path;
  var title;
  if (sfMoviesState.query) {
    path = 'search/' + type;
    title = 'Results for “' + sfMoviesState.query + '”';
  } else if (filter === 'trending') {
    path = 'trending/' + type + '/week'; title = 'Trending ' + (type === 'movie' ? 'movies' : 'shows');
  } else {
    var available = type === 'tv' ? ['popular', 'top_rated'] : ['popular', 'top_rated', 'now_playing', 'upcoming'];
    if (available.indexOf(filter) === -1) filter = 'popular';
    path = type + '/' + filter;
    var labels = {popular:'Popular',top_rated:'Top Rated',now_playing:'Now Playing',upcoming:'Upcoming'};
    title = labels[filter] + ' ' + (type === 'movie' ? 'movies' : 'shows');
  }
  var heading = $('sf-movies-results-title');
  if (heading) heading.textContent = title;
  var count = $('sf-movies-result-count');
  if (count) count.textContent = '';
  var grid = $('sf-movies-grid');
  if (grid) grid.innerHTML = '<div class="sf-movies-empty">Loading titles…</div>';
  sfMoviesSetStatus('');
  var params = { page: 1, include_adult: false, region: 'US' };
  if (sfMoviesState.query) params.query = sfMoviesState.query;
  sfMoviesApi(path, params).then(function (data) {
    var items = Array.isArray(data.results) ? data.results : [];
    sfMoviesState.lastItems = items;
    sfMoviesState.loaded = true;
    sfMoviesRenderGrid(items);
    if (count) count.textContent = items.length ? items.length + ' titles' : '';
    if (!items.length) sfMoviesSetStatus('No titles found. Try another search.');
  }).catch(function (error) {
    sfMoviesState.loaded = false;
    if (grid) grid.innerHTML = '';
    sfMoviesSetStatus(error.message || 'Could not load the movie catalogue.', 'error');
  }).finally(function () {
    sfMoviesState.loading = false;
  });
}
function sfMoviesRenderGrid(items) {
  var grid = $('sf-movies-grid');
  if (!grid) return;
  if (!items || !items.length) {
    grid.innerHTML = '<div class="sf-movies-empty">No titles found.</div>';
    return;
  }
  grid.innerHTML = items.map(function (item) {
    var id = Number(item.id) || 0;
    var name = item.title || item.name || 'Untitled';
    var date = item.release_date || item.first_air_date || '';
    var year = date ? date.slice(0, 4) : 'Release date unavailable';
    var poster = item.poster_path ? 'https://image.tmdb.org/t/p/w500' + item.poster_path : '';
    var score = typeof item.vote_average === 'number' && item.vote_average > 0 ? item.vote_average.toFixed(1) : '—';
    return '<button class="sf-movie-card" type="button" onclick="sfMoviesDetails(' + id + ')" aria-label="View details for ' + esc(name) + '">' +
      '<span class="sf-movie-poster">' +
        (poster ? '<img src="' + escAttr(poster) + '" alt="' + esc(name) + ' poster" loading="lazy" onerror="this.style.display=\'none\'">' : '<span class="sf-movie-poster-fallback"><i data-lucide="clapperboard"></i></span>') +
        '<span class="sf-movie-score">★ ' + score + '</span>' +
      '</span>' +
      '<span class="sf-movie-copy"><strong>' + esc(name) + '</strong><small>' + esc(year) + '</small></span>' +
    '</button>';
  }).join('');
  if (window.lucide && typeof window.lucide.createIcons === 'function') {
    try { window.lucide.createIcons({attrs:{'stroke-width':2,width:18,height:18}}); } catch (e) {}
  }
}
function sfMoviesCloseDetails() {
  var modal = $('sf-movies-detail');
  if (modal) modal.hidden = true;
}
function sfMoviesPlayTrailer(key) {
  key = String(key || '').trim();
  /* TMDB's YouTube key is treated as an opaque ID, never as a URL. */
  if (!/^[A-Za-z0-9_-]{6,20}$/.test(key)) {
    toast('This trailer has an invalid video ID.', 'warn');
    return;
  }
  var modal = $('sf-movies-trailer-modal');
  var frame = $('sf-movies-trailer-frame');
  if (!modal || !frame) return;
  frame.src = 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(key) + '?autoplay=1&rel=0';
  modal.hidden = false;
}
function sfMoviesCloseTrailer() {
  var modal = $('sf-movies-trailer-modal');
  var frame = $('sf-movies-trailer-frame');
  if (frame) frame.src = 'about:blank';
  if (modal) modal.hidden = true;
}
function sfMoviesDetails(id) {
  var modal = $('sf-movies-detail'), content = $('sf-movies-detail-content');
  if (!modal || !content || !id) return;
  modal.hidden = false;
  content.innerHTML = '<div class="sf-movies-empty">Loading details…</div>';
  var type = sfMoviesState.type;
  var base = type + '/' + encodeURIComponent(id);
  Promise.all([
    sfMoviesApi(base, {}),
    sfMoviesApi(base + '/videos', {}).catch(function () { return {results:[]}; }),
    sfMoviesApi(base + '/watch/providers', {}).catch(function () { return {results:{}}; })
  ]).then(function (responses) {
    if (modal.hidden) return;
    sfMoviesRenderDetails(responses[0], responses[1], responses[2]);
  }).catch(function (error) {
    content.innerHTML = '<div class="sf-movies-empty">' + esc(error.message || 'Could not load details.') + '</div>';
  });
}
function sfMoviesRenderDetails(item, videoData, providerData) {
  var content = $('sf-movies-detail-content');
  if (!content) return;
  var name = item.title || item.name || 'Untitled';
  var release = item.release_date || item.first_air_date || '';
  var runtime = item.runtime || (Array.isArray(item.episode_run_time) && item.episode_run_time[0]) || 0;
  var runtimeText = runtime ? runtime + ' min' : (item.number_of_seasons ? item.number_of_seasons + ' season' + (item.number_of_seasons === 1 ? '' : 's') : '');
  var genres = (item.genres || []).map(function (g) { return '<span>' + esc(g.name) + '</span>'; }).join('');
  var poster = item.poster_path ? 'https://image.tmdb.org/t/p/w500' + item.poster_path : '';
  var backdrop = item.backdrop_path ? 'https://image.tmdb.org/t/p/w1280' + item.backdrop_path : '';
  var score = typeof item.vote_average === 'number' && item.vote_average > 0 ? item.vote_average.toFixed(1) + '/10' : 'Not rated';
  var trailer = ((videoData && videoData.results) || []).filter(function (v) { return v.site === 'YouTube' && v.key && v.type === 'Trailer'; }).sort(function (a,b) { return Number(!!b.official) - Number(!!a.official); })[0];
  var us = providerData && providerData.results ? providerData.results.US : null;
  var providerGroups = us ? ['flatrate','free','ads','rent','buy'] : [];
  var providers = [], seen = {};
  providerGroups.forEach(function (group) {
    (us[group] || []).forEach(function (provider) {
      if (!seen[provider.provider_id]) { seen[provider.provider_id] = true; providers.push(provider); }
    });
  });
  var backdropStyle = backdrop ? ' style="background-image:url(&quot;' + escAttr(backdrop) + '&quot;)"' : '';
  var actionHtml = '';
  if (trailer && /^[A-Za-z0-9_-]{6,20}$/.test(String(trailer.key || ''))) {
    actionHtml += '<button class="btn primary" type="button" onclick="sfMoviesPlayTrailer(\'' + escAttr(trailer.key) + '\')"><i data-lucide="play"></i>Play trailer here</button>';
  }
  var providerLabels = { flatrate: 'Subscription', free: 'Free', ads: 'Free with ads', rent: 'Rent', buy: 'Buy' };
  var providerHtml = '';
  providerGroups.forEach(function (group) {
    var groupProviders = us && Array.isArray(us[group]) ? us[group] : [];
    if (!groupProviders.length) return;
    var chips = groupProviders.map(function (provider) {
      var logo = provider.logo_path ? 'https://image.tmdb.org/t/p/w92' + provider.logo_path : '';
      return '<span class="sf-movies-provider">' + (logo ? '<img src="' + escAttr(logo) + '" alt="" loading="lazy">' : '') + esc(provider.provider_name) + '</span>';
    }).join('');
    providerHtml += '<div class="sf-movies-provider-group"><h4>' + esc(providerLabels[group] || group) + '</h4><div class="sf-movies-providers">' + chips + '</div></div>';
  });
  if (!providerHtml) providerHtml = '<span class="sf-movies-provider">No US provider data listed</span>';
  content.innerHTML =
    '<div class="sf-movies-backdrop"' + backdropStyle + '><div class="sf-movies-detail-main">' +
      (poster ? '<img class="sf-movies-detail-poster" src="' + escAttr(poster) + '" alt="' + esc(name) + ' poster">' : '') +
      '<div class="sf-movies-detail-heading"><h2>' + esc(name) + '</h2><div class="sf-movies-detail-meta">' + esc(release ? release.slice(0,4) : 'Year unavailable') + (runtimeText ? ' · ' + esc(runtimeText) : '') + ' · ★ ' + esc(score) + '</div></div>' +
    '</div></div>' +
    '<div class="sf-movies-detail-body">' +
      (genres ? '<div class="sf-movies-genre-list">' + genres + '</div>' : '') +
      '<h3>Overview</h3><p class="sf-movies-overview">' + esc(item.overview || 'No overview is available for this title.') + '</p>' +
      (actionHtml ? '<div class="sf-movies-detail-actions">' + actionHtml + '</div>' : '') +
      '<h3>Available on</h3>' + providerHtml +
      '<p class="sf-movies-provider-note">These are availability listings, not playback buttons. Provider apps control access and may require an account, subscription, rental, or purchase. To watch a title, use a service you already have access to. Starfall does not host or stream full movies.</p>' +
    '</div>';
  if (window.lucide && typeof window.lucide.createIcons === 'function') {
    try { window.lucide.createIcons({attrs:{'stroke-width':2,width:18,height:18}}); } catch (e) {}
  }
}

document.addEventListener('keydown', function (event) {
  if (event.key !== 'Escape') return;
  sfMoviesCloseDetails();
  sfMoviesCloseTrailer();
  sfMoviesCloseClassicPlayer();
  sfMoviesCloseKey();
});
