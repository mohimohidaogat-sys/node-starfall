// language: JavaScript, file: app.js, target: browser (Firebase compat SDK)
var gcNameStyle = null;
console.log('[Starfall] script starting');
window.addEventListener('error',function(e){ console.error('[Starfall] error:',e.message,e.filename,e.lineno); });

var CONFIG = {
  ai: {
    apiKey: "",
    endpoint: "https://ai-taupe-nine-58.vercel.app/api/proxy",
    model: "qwen/qwen-2.5-7b-instruct",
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
(function injectExtraStyles(){
  if(document.getElementById('starfall-extra-styles')) return;
  var css = [
    '.sf-react-row{display:flex;gap:5px;margin-top:5px;flex-wrap:wrap;align-items:center;opacity:0;transition:opacity .2s ease}',
    '.gc-msg:hover .sf-react-row,.sf-react-row.has-reactions{opacity:1}',
    '.sf-react-chip{background:rgba(217,70,239,.08);border:1px solid rgba(217,70,239,.22);border-radius:999px;padding:3px 10px 3px 8px;font-size:.72rem;cursor:pointer;display:inline-flex;align-items:center;gap:5px;color:#b8b8c0;font-family:var(--font-ui);transition:all .16s ease;line-height:1.15}',
    '.sf-react-chip:hover{background:rgba(217,70,239,.2);border-color:rgba(217,70,239,.5);transform:translateY(-1px)}',
    '.sf-react-chip.mine{background:rgba(217,70,239,.35);border-color:rgba(192,38,211,.65);color:#fff;box-shadow:0 0 10px rgba(217,70,239,.3)}',
    '.sf-react-chip .emo{font-size:.92rem;line-height:1;display:flex;align-items:center}',
    '.sf-react-chip .cnt{font-weight:800;font-size:.66rem;opacity:.92}',
    '.sf-react-add{background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.08);border-radius:999px;width:26px;height:26px;display:inline-flex;align-items:center;justify-content:center;padding:0;cursor:pointer;font-size:.9rem;color:#6b6b78;transition:all .18s ease;line-height:1;font-family:var(--font-ui)}',
    '.sf-react-add:hover{background:rgba(217,70,239,.3);border-color:rgba(192,38,211,.55);color:#fff;transform:scale(1.12)}',
    '.sf-name-link{cursor:pointer}',
    '.sf-name-link:hover{text-decoration:underline}',
    '.sf-badge-chip{display:inline-flex;align-items:center;gap:4px;background:rgba(217,70,239,.18);border:1px solid rgba(217,70,239,.42);color:#fff;font-size:.62rem;font-weight:800;padding:3px 9px;border-radius:9px}',
    '.sf-badges-row{display:flex;gap:5px;flex-wrap:wrap;margin:10px 0;justify-content:center}',
    '.sf-ttt-wrap{margin-top:8px;background:rgba(0,0,0,.35);border:1px solid rgba(217,70,239,.25);border-radius:12px;padding:10px;display:inline-block}',
    '.sf-ttt-board{display:grid;grid-template-columns:repeat(3,44px);grid-template-rows:repeat(3,44px);gap:4px}',
    '.sf-ttt-cell{background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.08);display:flex;align-items:center;justify-content:center;font-size:1.4rem;font-weight:800;border-radius:9px;cursor:default;font-family:var(--font-ui);transition:all .15s}',
    '.sf-ttt-cell.x{color:#00E5FF}',
    '.sf-ttt-cell.o{color:#f472b6}',
    '.sf-ttt-cell.win{background:rgba(52,211,153,.22);border-color:rgba(52,211,153,.5)}',
    '.sf-ttt-cell.clickable{cursor:pointer}',
    '.sf-ttt-cell.clickable:hover{background:rgba(217,70,239,.18);border-color:rgba(217,70,239,.5);transform:scale(1.04)}',
    '.sf-section-label{font-size:.6rem;color:#43434b;font-weight:800;letter-spacing:1.8px;text-transform:uppercase;padding:10px 12px 4px}',
    '.sf-req-row{display:flex;align-items:center;gap:8px;padding:9px 11px;background:rgba(217,70,239,.08);border:1px solid rgba(217,70,239,.22);border-radius:11px;margin:4px 6px;font-size:.78rem}',
    '.sf-req-row .nm{flex:1;font-weight:700;cursor:pointer}',
    '.sf-req-btn{background:#c026d3;border:none;color:#fff;padding:4px 12px;border-radius:8px;font-size:.7rem;font-weight:700;cursor:pointer;font-family:var(--font-ui)}',
    '.sf-req-btn.no{background:transparent;border:1px solid rgba(255,255,255,.1);color:#6b6b75}',
    '.sf-req-btn.no:hover{background:rgba(248,113,113,.15);border-color:rgba(248,113,113,.4);color:#ffb4b4}',
    '.sf-status-input{width:100%;background:#141416;border:1px solid rgba(255,255,255,.08);color:#fff;padding:10px 14px;border-radius:10px;outline:none;font-size:.84rem;font-family:var(--font-ui)}',
    '.sf-status-input:focus{border-color:#d946ef}',
    '.sf-emoji-pop{position:fixed;z-index:100000;background:#0f0f14;border:1px solid rgba(217,70,239,.35);border-radius:12px;padding:7px 9px;box-shadow:0 16px 40px rgba(0,0,0,.8);animation:ddPop .16s ease}',
    '.sf-emoji-pop button{background:transparent;border:none;font-size:1.15rem;padding:4px 5px;border-radius:50%;cursor:pointer;transition:transform .15s}',
    '.sf-emoji-pop button:hover{transform:scale(1.3);background:rgba(217,70,239,.2)}',
    '.sf-img-wrap{position:relative;display:inline-block;max-width:240px;max-height:200px;border-radius:8px;overflow:hidden;background:rgba(0,0,0,.25)}',
    '.sf-img-wrap img{max-width:240px;max-height:200px;border-radius:8px;display:block;opacity:0;transition:opacity .2s ease}',
    '.sf-img-wrap.loaded img{opacity:1}',
    '.sf-img-wrap.errored{background:rgba(248,113,113,.08);border:1px solid rgba(248,113,113,.25);padding:10px 14px;font-size:.72rem;color:#fca5a5}',
    '.sf-img-wrap.errored img{display:none}',
    '.sf-img-wrap.errored::after{content:"image failed to load"}',
    '.sf-img-shimmer{position:absolute;inset:0;background:linear-gradient(90deg,rgba(255,255,255,.02) 0%,rgba(217,70,239,.12) 50%,rgba(255,255,255,.02) 100%);background-size:200% 100%;animation:sfShimmer 1.4s ease-in-out infinite}',
    '.sf-img-wrap.loaded .sf-img-shimmer,.sf-img-wrap.errored .sf-img-shimmer{display:none}',
    '@keyframes sfShimmer{0%{background-position:200% 0}100%{background-position:-200% 0}}',
    '.sf-pending{opacity:.85}',
    '.msg.bot .katex{color:#fff;font-size:1.02em}',
    '.msg.bot .katex-display{margin:10px 0;overflow-x:auto;overflow-y:hidden;padding:4px 0}'
  ].join('\n');
  var s = document.createElement('style');
  s.id = 'starfall-extra-styles';
  s.textContent = css;
  document.head.appendChild(s);
})();

/* ============ STAR CANVAS ============ */
(function(){
  var canvas=document.getElementById('stars'); if(!canvas) return;
  var ctx=canvas.getContext('2d'); var DPR=Math.min(window.devicePixelRatio||1,1.5);
  var stars=[],shooting=[],W=0,H=0,lastShooting=0;
  function resize(){ W=innerWidth; H=innerHeight; canvas.width=W*DPR; canvas.height=H*DPR; canvas.style.width=W+'px'; canvas.style.height=H+'px'; build(); }
  function build(){ var count=Math.min(200,Math.floor((W*H)/10000)); stars=[]; for(var i=0;i<count;i++){ var z=Math.random()*0.85+0.15; stars.push({x:Math.random()*W,y:Math.random()*H,z:z,r:Math.random()*1.2+0.3,base:0.3+Math.random()*0.4,phase:Math.random()*Math.PI*2,speed:0.008+Math.random()*0.018}); } }
  function frame(t){
    ctx.setTransform(DPR,0,0,DPR,0,0); ctx.clearRect(0,0,W,H);
    for(var i=0;i<stars.length;i++){ var s=stars[i]; s.phase+=s.speed; var tw=0.6+0.4*Math.sin(s.phase); s.y+=s.z*0.06; if(s.y>H+2){ s.y=-2; s.x=Math.random()*W; } ctx.globalAlpha=s.base*tw; ctx.fillStyle=s.z>0.65?'#f0e8ff':s.z>0.35?'#c8d0ff':'#8a94c8'; ctx.beginPath(); ctx.arc(s.x,s.y,s.r*(0.65+0.35*tw),0,Math.PI*2); ctx.fill(); }
    if(t-lastShooting>5500+Math.random()*8000 && shooting.length<2){ lastShooting=t; var angle=Math.PI*0.22+Math.random()*0.2; var speed=8+Math.random()*5; shooting.push({x:W*0.15+Math.random()*W*0.7,y:Math.random()*H*0.35,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,life:0,maxLife:55+Math.random()*35}); }
    for(var j=shooting.length-1;j>=0;j--){ var sh=shooting[j]; sh.x+=sh.vx; sh.y+=sh.vy; sh.life++; if(sh.life>sh.maxLife||sh.x>W+120||sh.y>H+120){ shooting.splice(j,1); continue; } var lr=1-sh.life/sh.maxLife; var grad=ctx.createLinearGradient(sh.x,sh.y,sh.x-sh.vx*12,sh.y-sh.vy*12); grad.addColorStop(0,'rgba(255,255,255,'+lr+')'); grad.addColorStop(0.4,'rgba(200,190,255,'+(lr*0.5)+')'); grad.addColorStop(1,'rgba(200,190,255,0)'); ctx.globalAlpha=1; ctx.strokeStyle=grad; ctx.lineWidth=2; ctx.lineCap='round'; ctx.beginPath(); ctx.moveTo(sh.x,sh.y); ctx.lineTo(sh.x-sh.vx*12,sh.y-sh.vy*12); ctx.stroke(); }
    ctx.globalAlpha=1; requestAnimationFrame(frame);
  }
  addEventListener('resize',resize,{passive:true}); resize(); requestAnimationFrame(frame);
})();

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
  try{ var pd = Object.getOwnPropertyDescriptor(Document.prototype,'title') || Object.getOwnPropertyDescriptor(HTMLDocument.prototype,'title'); if(pd && pd.set && pd.get){ var os=pd.set, og=pd.get; Object.defineProperty(document,'title',{configurable:true,get:function(){return og.call(this);},set:function(v){ if(v===_cloakedTitle){ os.call(this,v); } else { console.log('[Starfall] blocked title hijack:',v); } }}); } }catch(e){}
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
function goTab(id,el){
  currentTab=id;
  if(id !== 'chat'){ clearReply('global'); clearReply('dm'); clearReply('group'); }
  $$('.tab').forEach(function(t){ t.classList.remove('active'); });
  $$('.nav-link').forEach(function(n){ n.classList.remove('active'); });
  var tab=$(id); if(tab) tab.classList.add('active');
  if(el) el.classList.add('active');
  if(id!=='proxy') proxyExitFs();
  var main=$('main-area');
  main.classList.toggle('route-visible',id!=='proxy');
  main.style.cssText='padding:0;overflow:hidden;height:100%;display:flex;flex-direction:column;';
  setAppRoute(id==='chat'&&!gcUser?'login':(STARFALL_APP_ROUTES[id]||id));
  if(id==='settings') refreshPfp();
  if(id==='shop') loadStarShop();
  if(id==='proxy') loadProxyTab();
}
var proxyController=null;
var proxyConnection=null;
var proxyFrame=null;
var proxyInitPromise=null;
var proxyTabs=[{id:1,title:'Home',url:'',isHome:true,frame:null,requestId:0,statusMessage:'',loading:false}];
var activeProxyTabId=1;
var nextProxyTabId=2;
var WEBSITE_SHORTCUTS_KEY='starfall_website_shortcuts';

function showProxyStatus(message, visible){
  var status=$('proxy-status');
  if(!status) return;
  status.textContent=message;
  status.style.display=visible?'flex':'none';
}
function initializeProxy(){
  if(!proxyInitPromise){
    proxyInitPromise=(async function(){
      if(typeof window.$scramjetLoadController!=='function') throw new Error('Scramjet assets did not load. Restart Starfall with npm start and open http://127.0.0.1:8082.');
      if(!window.BareMux || typeof window.BareMux.BareMuxConnection!=='function') throw new Error('BareMux assets did not load. Restart Starfall with npm start and refresh http://127.0.0.1:8082.');
      if(typeof window.registerSW!=='function') throw new Error('The proxy service-worker setup script did not load.');
      var loaded=window.$scramjetLoadController();
      var ScramjetController=loaded.ScramjetController;
      if(typeof ScramjetController!=='function') throw new Error('Could not load the Scramjet controller.');
      proxyController=new ScramjetController({files:{wasm:'/scram/scramjet.wasm.wasm',all:'/scram/scramjet.all.js',sync:'/scram/scramjet.sync.js'}});
      proxyConnection=new window.BareMux.BareMuxConnection('/baremux/worker.js');
      await proxyController.init();
      await window.registerSW();
      var websocketProtocol=location.protocol==='https:'?'wss':'ws';
      var websocketUrl=websocketProtocol+'://'+location.host+'/wisp/';
      if((await proxyConnection.getTransport())!=='/epoxy/index.mjs'){
        await proxyConnection.setTransport('/epoxy/index.mjs',[{wisp:websocketUrl}]);
      }
    })().catch(function(error){
      proxyInitPromise=null;
      proxyController=null;
      proxyConnection=null;
      throw error;
    });
  }
  return proxyInitPromise;
}
function resolveProxyAddress(raw){
  var value=raw.trim();
  if(!value) throw new Error('Enter a search or web address.');
  if(/^[a-z][a-z0-9+.-]*:/i.test(value) && !/^https?:\/\//i.test(value)){
    throw new Error('Only http:// and https:// web addresses are supported.');
  }
  var url;
  if(/^https?:\/\//i.test(value)){
    url=new URL(value);
  } else {
    try {
      var candidate=new URL('https://'+value);
      if(!candidate.hostname.includes('.') || /\s/.test(value)){
        return 'https://search.brave.com/search?q='+encodeURIComponent(value);
      }
      url=candidate;
    } catch(e){
      return 'https://search.brave.com/search?q='+encodeURIComponent(value);
    }
  }
  if(url.protocol!=='http:' && url.protocol!=='https:') throw new Error('Only http:// and https:// web addresses are supported.');
  if(url.username || url.password) throw new Error('Web addresses cannot include a username or password.');
  return url.href;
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
    return;
  }
  if(home) home.style.display='none';
  if(wrap) wrap.classList.add('is-open');
  proxyTabs.forEach(function(item){
    if(item.frame) item.frame.frame.style.display=item.id===tab.id?'block':'none';
  });
  showProxyStatus(tab.statusMessage,Boolean(tab.statusMessage));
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
  if(tab.frame && tab.frame.frame.parentNode) tab.frame.frame.remove();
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
    await initializeProxy();
    if(tab.requestId!==requestId) return;
    if(!tab.frame){
      tab.frame=proxyController.createFrame();
      tab.frame.frame.id='proxy-frame-'+tab.id;
      tab.frame.frame.classList.add('proxy-tab-frame');
      tab.frame.frame.setAttribute('allow','autoplay; fullscreen; clipboard-read; clipboard-write');
      tab.frame.frame.addEventListener('load',function(){
        tab.loading=false;
        tab.statusMessage='';
        if(tab.id===activeProxyTabId) showProxyStatus('',false);
      });
      tab.frame.addEventListener('urlchange',function(event){
        tab.url=event.url;
        tab.title=browserTitleForUrl(event.url);
        if(tab.id===activeProxyTabId){
          $('proxy-address').value=event.url;
          var homeAddress=$('proxy-home-address');
          if(homeAddress) homeAddress.value=event.url;
        }
        renderProxyTabs();
      });
      $('proxy-wrap').appendChild(tab.frame.frame);
    }
    tab.frame.frame.style.display=tab.id===activeProxyTabId?'block':'none';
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
    button.innerHTML='<span class="proxy-shortcut-icon"><i data-lucide="globe-2"></i></span><span></span>';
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
function openAppSwitcher(){
  openModal('modal-app-switcher');
  if(window.lucide&&typeof window.lucide.createIcons==='function'){
    window.lucide.createIcons({attrs:{'stroke-width':2,width:18,height:18}});
  }
}
function toggleAppRail(){
  openAppSwitcher();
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
window.openAppSwitcher=openAppSwitcher;
window.toggleAppRail=toggleAppRail;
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
  if(e.key==='`' || e.key==='~'){ e.preventDefault(); panic(); }
  if(e.altKey && e.key.toLowerCase()==='c'){ e.preventDefault(); setCloak('classroom'); var s=$('cloak-sel'); if(s) s.value='classroom'; }
  if(e.key==='Escape'){
    if(document.body.classList.contains('pfs-active')) proxyExitFs();
    ['modal-ban','modal-newgrp','modal-mnggrp','gif-modal','img-view','modal-addgame','profile-modal','modal-timeout'].forEach(function(id){ var el=$(id); if(el) el.style.display='none'; });
    closeMsgDropdown();
  }
});

/* ============ GAME VAULT ============ */
var games=[], GAMES_KEY='starfall_games_v10';
var GTA_GAME_URL='https://v.clearfieldswimming.com/';
var GTA_GAME_IMAGE='/gta-v-cover.svg';
var SUBWAY_SURFERS_IMAGE='https://p7.hiclipart.com/preview/416/401/159/subway-surfers-smash-champs-android-kiloo-subway-surfer.jpg';
var SUBWAY_SURFERS_FALLBACK='/subway-surfers.jpg';
var DEFAULT_GAMES = [
  {name:'GTA V',url:GTA_GAME_URL,img:GTA_GAME_IMAGE,cat:'Action',openNewTab:true},
  {name:'Subway Surfers',url:'https://www.madkidgames.com/full/subway-surfers',img:SUBWAY_SURFERS_IMAGE,cat:'Runner'},
  {name:'Stick War Legacy',url:'https://www.madkidgames.com/full/stick-war-legacy',img:'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcThjHvEnMhxkXiq3CjUU1sA46Vv7isvUxeFcUGfahS2cA&s=10',cat:'Strategy'},
  {name:'Angry Birds 2',url:'https://www.madkidgames.com/full/angry-birds-2',img:'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcStwMNfJ6hqb3ubBmy-hr9YAYRSlBTytdh4sPA2XDBBNw&s=10',cat:'Puzzle'},
  {name:'Offroad Outlaws',url:'https://www.madkidgames.com/full/offroad-outlaws',img:'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTretEU03VgdNwuAPCiPdA8IQTYSawswU1-cEeMv0ZEmw&s=10',cat:'Racing'},
  {name:'Bus Simulator Ultimate',url:'https://www.madkidgames.com/full/bus-simulator-ultimate',img:'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcSMRBVOfYqtKm7246tgDtvhKSyggwOnz0bbGw_Z7-2TIg&s=10',cat:'Simulation'},
  {name:'Bowmasters Archery Shooting',url:'https://www.madkidgames.com/full/bowmasters-archery-shooting',img:'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcSlx6W01apEqwmds0ns6-ZxRQUjdj-cba5AVDsnxP9fuA&s=10',cat:'Action'},
  {name:'Bad Piggies',url:'https://www.madkidgames.com/full/bad-piggies',img:'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRljY3B7gtg3L2ugQyVUru6owqeIFlnK1nrbxhQt-DtRA&s=10',cat:'Puzzle'},
  {name:'Free Kick Football 3D Soccer',url:'https://www.madkidgames.com/full/free-kick-football-3d-soccer',img:'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQ78BP1mumdov9EREGib23ytxMKdZ1pnmD5UsFOuC7IEg&s=10',cat:'Sports'},
  {name:'Airplane Flight Simulator Evo',url:'https://www.madkidgames.com/full/airplane-flight-simulator-evo',img:'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTtuzJ4ovu-PhNVyCAlqTqhZLF-lV9u7ovSxTB1O67K_w&s=10',cat:'Simulation'},
  {name:'Toca Boca Life After School',url:'https://www.madkidgames.com/full/toca-boca-life-after-school',img:'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcR3VchSEsiRKJs0Sb7U3nBRXss-QkG5JiWvwYL12DCX6g&s=10',cat:'Simulation'},
  {name:'Geometry Dash',url:'https://challengerush.com/',img:'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRX0KEyviDLN8dTBL2HMNSXnVni6_eCE_jkMuhMcKok6Q&s=10',cat:'Action'},
  {name:'now.gg',url:'https://nowgg.fun',img:'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTfummUDkvio1q7E5u8DiMMfQ9TqdhyGYsc4PswET7h6w&s=10',cat:'Multi-Game'},
  {name:'Polytrack',url:'https://poly-track.io/polytrack-unblocked',img:'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQRJAFeX6v_5KPE_kxvcaby7soaFuBD0zfaDZrdRsoECw&s=10',cat:'Racing'},
  {name:'Clash Royale',url:'https://clash-royale.io/',img:'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcSWtACUA9a2kjsLPUKu8ay4WPxRiror2E_4OH6V8IQUrQ&s=10',cat:'Strategy'}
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
  popularGames = ['slope','retro-bowl','1v1-lol','moto-x3m','shell-shockers','krunker','drift-hunters','basketball-stars','fnaf','granny','among-us','subway-surfers','geometry-dash','bitlife','bloxd-io','smash-karts','cookie-clicker','tetris','2048','happy-wheels','paper-io-2','agar-io','slither-io','diep-io','run-3','vex-4','vex-5','cuphead','minecraft','deltarune','undertale','garten-of-banban','poppy-playtime','snow-rider-3d','tiny-fishing','monkey-mart','crossy-road','flappy-bird','wordle','fruit-ninja'];
  try { localStorage.setItem(POPULAR_KEY, JSON.stringify(popularGames)); } catch(e) {}
}
function isPopularGame(g) {
  if (!g || !g.url) return false;
  var u = g.url.toLowerCase();
  for (var i = 0; i < popularGames.length; i++) if (u.indexOf(popularGames[i]) !== -1) return true;
  return false;
}
function togglePopularGame(url) {
  var u = (url || '').toLowerCase();
  for (var i = 0; i < popularGames.length; i++) {
    if (u.indexOf(popularGames[i]) !== -1) {
      popularGames.splice(i, 1);
      try { localStorage.setItem(POPULAR_KEY, JSON.stringify(popularGames)); } catch(e) {}
      renderGames();
      if (typeof toast === 'function') toast('Removed from Popular', 'success');
      return;
    }
  }
  var slug = u.split('/').filter(Boolean).pop() || u;
  slug = slug.replace(/\.html?$/i, '').replace(/[^a-z0-9-]/g, '');
  if (slug) popularGames.push(slug);
  try { localStorage.setItem(POPULAR_KEY, JSON.stringify(popularGames)); } catch(e) {}
  renderGames();
  if (typeof toast === 'function') toast('Added to Popular', 'success');
}
window.togglePopularGame = togglePopularGame;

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
  if (has('fnaf','granny','bendy','backrooms','poppy','banban','resident evil','amnesia')) return 'Horror';
  if (has('doom','quake','krunker','shell shock','cod zombies','aimlab','ultrakill','cuphead','csgo','shooter','sniper','buckshot')) return 'Shooter';
  if (has('drift','racing','kart','moto x3m','stunt car','burnout','polytrack','madalin','superbike','highway')) return 'Racing';
  if (has('basket','soccer','football','tennis','golf','bowling','pool','chess','boxing','penalty','archery','darts','skate','tony hawk','hockey')) return 'Sports';
  if (has('parkour','obby','vex','geometry dash','temple run','subway surf','doodle jump','crossy road','flappy','slope','run 3')) return 'Parkour';
  if (has('2048','tetris','wordle','sudoku','hangman','minesweeper','puzzle','snake','pac-man','pong','uno')) return 'Puzzle';
  if (has('fighter','karate','mortal kombat','street fighter','batman','action')) return 'Action';
  if (has('idle','clicker','cookie','bitlife','monkey mart','tiny fishing','capitalist','tycoon','sim')) return 'Idle';
  if (has('.io','multiplayer','zombs','agar','paper.io','slither','diep','bloxd')) return 'Multiplayer';
  if (has('minecraft','sandbox','craft')) return 'Sandbox';
  return 'Other';
}

/* ── Render grid ────────────────────────────────────────────── */
function renderGames() {
  var grid = $('game-grid'); if (!grid) return;
  var countEl = $('game-count');
  if (!games.length) {
    grid.innerHTML = '<div class="empty-state"><div class="art">🎮</div><h3>No games yet</h3><p>Add your own — any URL that runs in an iframe works.</p><button class="btn primary" onclick="openAddGameModal()">+ Add Your First Game</button></div>';
    if (countEl) countEl.textContent = '0 games';
    return;
  }
  var q = ($('game-search').value || '').toLowerCase().trim();
  var shown = games.filter(function(g){
    return !q || g.name.toLowerCase().indexOf(q) !== -1 || (g.cat||'').toLowerCase().indexOf(q) !== -1;
  });
  var html = '';
  for (var i = 0; i < shown.length; i++) {
    var g = shown[i], idx = games.indexOf(g);
    var isPop = isPopularGame(g);
    var warn = getGameWarning(g);
    html += '<div class="game-card" style="animation-delay:' + (i*0.03) + 's" data-idx="' + idx + '">';
    html += '<button class="fav' + (isPop?' on':'') + '" type="button" title="' + (isPop?'Remove from Popular':'Add to Popular') + '" data-fav="' + idx + '"><i data-lucide="star"></i></button>';
    html += '<div class="thumb">';
    if (g.img) {
      html += '<img src="' + escAttr(g.img) + '" ' + (g.name === 'Subway Surfers' ? 'data-fallback="' + SUBWAY_SURFERS_FALLBACK + '" ' : '') + 'loading="' + (g.name === 'Subway Surfers' ? 'eager':'lazy') + '" decoding="async" alt="" onerror="if(this.dataset.fallback){this.onerror=null;this.src=this.dataset.fallback}else{this.style.display=\'none\';this.parentNode.querySelector(\'.ph\').style.display=\'flex\'}">';
    }
    html += '<div class="ph" ' + (g.img?'style="display:none"':'') + '>' + esc(initial(g.name)) + '</div>';
    html += '</div>';
    if (warn) html += '<div class="warn-badge"><i data-lucide="alert-triangle"></i>Slow</div>';
    html += '<div class="meta"><div class="name">' + esc(g.name) + '</div></div>';
    html += '<button class="rm" title="Remove" data-rm="' + idx + '">×</button>';
    html += '</div>';
  }
  grid.innerHTML = html;
  if (window.lucide && lucide.createIcons) { try { lucide.createIcons({ attrs: { 'stroke-width': 2, width: 14, height: 14 } }); } catch(e) {} }
  grid.querySelectorAll('.game-card').forEach(function(card){
    card.onclick = function(e){
      if (e.target.closest('[data-rm]') || e.target.closest('[data-fav]')) return;
      var game = games[+card.dataset.idx];
      if (game.openNewTab) { window.open(game.url, '_blank', 'noopener,noreferrer'); recordGamePlay(); return; }
      launchGame(game.url);
    };
  });
  grid.querySelectorAll('[data-rm]').forEach(function(btn){
    btn.onclick = function(e){ e.stopPropagation(); removeGame(+btn.dataset.rm); };
  });
  grid.querySelectorAll('[data-fav]').forEach(function(btn){
    btn.onclick = function(e){ e.stopPropagation(); togglePopularGame(games[+btn.dataset.fav].url); };
  });
  if (countEl) countEl.textContent = q
    ? (shown.length + ' result' + (shown.length === 1 ? '' : 's') + ' of ' + games.length)
    : games.length + ' game' + (games.length === 1 ? '' : 's');
}

function filterGames(q) { renderGames(); }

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
    var modal = $('game-warning-modal'); if (modal) modal.style.display = 'flex';
    return;
  }
  _doLaunchGame(url);
}
window.launchGame = launchGame;

function closeGame()    { var f = $('game-frame'); if (f) f.src = ''; var v = $('game-view'); if (v) v.classList.remove('open'); currentGameUrl = ''; }
function reloadGame()   { var f = $('game-frame'); if (f) f.src = f.src; }
function openExternal() { if (currentGameUrl) window.open(currentGameUrl, 'sf-ext'); }
function recordGamePlay() {
  try {
    var c = parseInt(localStorage.getItem('starfall_games_played') || '0', 10) + 1;
    localStorage.setItem('starfall_games_played', String(c));
    if (gcUser && c >= 10 && typeof awardBadge === 'function') awardBadge(key(gcUser), 'gamer');
  } catch(e) {}
}

function launchRandomGame() {
  if (!games.length) { if (typeof toast === 'function') toast('No games yet', 'warn'); return; }
  var pick = games[Math.floor(Math.random() * games.length)];
  if (pick) { if (typeof toast === 'function') toast('Launching ' + pick.name, 'success'); launchGame(pick.url); }
}
window.launchRandomGame = launchRandomGame;

/* ── "Launch anyway" on the warning modal ─────────────────── */
document.addEventListener('DOMContentLoaded', function(){
  var contBtn = $('game-warn-continue');
  if (contBtn) contBtn.onclick = function(){
    var url = _pendingWarnUrl;
    _pendingWarnUrl = null;
    if (typeof closeModal === 'function') closeModal('game-warning-modal');
    if (url) _doLaunchGame(url);
  };
});

/* ══════════════════════════════════════════════════════════════
   ADD GAME modal helpers (category pills, auto-thumb, preview)
   ══════════════════════════════════════════════════════════════ */
var AG_CATS = [
  { id:'Other',       label:'Other',       icon:'layers' },
  { id:'Sports',      label:'Sports',      icon:'trophy' },
  { id:'Shooter',     label:'Shooter',     icon:'crosshair' },
  { id:'Parkour',     label:'Parkour',     icon:'footprints' },
  { id:'Racing',      label:'Racing',      icon:'car' },
  { id:'Horror',      label:'Horror',      icon:'ghost' },
  { id:'Puzzle',      label:'Puzzle',      icon:'puzzle' },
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
  '- Always use LaTeX for math. Inline math in $...$, display math in $$...$$.',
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
var AI_MODEL_CHAIN = ['google/gemini-2.0-flash-exp:free','qwen/qwen-2.5-7b-instruct','meta-llama/llama-3.1-8b-instruct','qwen/qwen3-8b','deepseek/deepseek-chat-v3-0324'];
var AI_VISION_CHAIN = ['qwen/qwen2.5-vl-72b-instruct:free','meta-llama/llama-3.2-11b-vision-instruct:free','qwen/qwen-2.5-vl-7b-instruct:free','mistralai/pixtral-12b:free'];

async function orChat(opts){
  var messages=[];
  if(opts.system) messages.push({role:'system',content:opts.system});
  (opts.messages||[]).forEach(function(m){ messages.push(m); });
  var chain = opts.chain && opts.chain.length ? opts.chain : AI_MODEL_CHAIN;
  if(opts.skipChain) chain = opts.model ? [opts.model] : chain;
  else if(opts.model) chain = [opts.model].concat(chain.filter(function(m){ return m !== opts.model; }));
  
  var lastError = null;
  
  for(var i=0;i<chain.length;i++){
    var modelId = chain[i];
    var body = { model: modelId, messages: messages, max_tokens: opts.max_tokens||2000, stream: false };
    var resp;
    var controller = new AbortController();
    var timeoutId = setTimeout(function(){ controller.abort(); }, 12000);
    try {
      resp = await fetch(CONFIG.ai.endpoint, {method:'POST', headers: orHeaders(), body: JSON.stringify(body), signal: controller.signal});
    } catch(netErr) {
      var networkMessage = netErr.name==='AbortError'
        ? 'The AI service did not respond within 12 seconds.'
        : 'Starfall could not reach its AI service from this network. Ask your school network administrator to allow HTTPS access to starfall.rinibegum1984.workers.dev.';
      console.warn('[Starfall] AI request failed:', netErr.message);
      throw new Error(networkMessage);
    } finally {
      clearTimeout(timeoutId);
    }

    if(!resp.ok){
      var msg='HTTP '+resp.status;
      try { var e=await resp.json(); if(e && e.error && e.error.message) msg=e.error.message; }catch(x){}
      lastError = new Error(msg);
      if(resp.status===401) throw new Error('Worker auth failed.');
      if(resp.status===402) throw new Error('Out of credits.');
      continue;
    }

    var d = await resp.json();
    var m = (d && d.choices && d.choices[0] && d.choices[0].message) || {};
    var out = typeof m.content === 'string' ? m.content : '';
    if(!out && typeof m.reasoning === 'string') out = m.reasoning;
    if(!out){ lastError = new Error('Empty response'); continue; }
    if(i > 0) console.log('[AI] success with fallback model ' + modelId);
    return stripThink(out);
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
      if(r && r.verdict){ if(i>0) console.log('[Starfall] vision fell back to ' + modelId); return r; }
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
function cleanup(){ unsubs.forEach(function(f){ try{ f(); }catch(e){} }); unsubs=[]; }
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
function toggleRoomMembers(){
  $('gc-shell').classList.toggle('members-open');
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
  var txt = (msg.text || '').trim() || (msg.imgUrl?'[image]':(msg.gifUrl?'[gif]':(msg.tttGameId?'[game]':'')));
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
  newcomer:{label:'newcomer',icon:'🌱',desc:'Joined Starfall'},
  chatterbox:{label:'chatterbox',icon:'💬',desc:'Sent 100 messages'},
  social:{label:'social',icon:'🤝',desc:'Made a friend'},
  ttt_win:{label:'tictactoe',icon:'🏆',desc:'Won tic-tac-toe'},
  reactor:{label:'reactor',icon:'⚡',desc:'Used 25 reactions'},
  gamer:{label:'gamer',icon:'🎮',desc:'Played 10 games'}
};
async function awardBadge(userKey, badgeId){
  if(!db || !userKey || !badgeId || !BADGE_DEFS[badgeId]) return;
  try{ var ref=db.ref('users/'+userKey+'/badges/'+badgeId); var snap=await ref.get(); if(snap.exists()) return; await ref.set(Date.now()); if(gcUser && key(gcUser)===userKey) toast('🏅 Badge unlocked: '+BADGE_DEFS[badgeId].label,'success'); if(userCache[userKey]){ if(!userCache[userKey].badges) userCache[userKey].badges={}; userCache[userKey].badges[badgeId]=Date.now(); } }catch(e){ console.warn('[Starfall] award badge failed:',e.message); }
}
async function incrementStat(userKey, statName, amount){
  if(!db || !userKey) return 0;
  try{ var ref=db.ref('users/'+userKey+'/stats/'+statName); var result=await ref.transaction(function(cur){ return (cur||0)+(amount||1); }); return (result && result.snapshot ? result.snapshot.val() : 0) || 0; }catch(e){ return 0; }
}
function renderBadges(badges){ if(!badges) return ''; var ids=Object.keys(badges); if(!ids.length) return ''; return '<div class="sf-badges-row">'+ids.map(function(id){ var def=BADGE_DEFS[id]; if(!def) return ''; return '<span class="sf-badge-chip" title="'+escAttr(def.desc)+'">'+def.icon+' '+esc(def.label)+'</span>'; }).join('')+'</div>'; }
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
async function openProfile(userKey, editable){
  if(!db || !userKey) return;
  var modal=ensureProfileModal(); var inner=$('profile-modal-inner');
  modal.style.display='flex'; inner.innerHTML='<div style="text-align:center;padding:20px;color:#6b6b75">loading…</div>';
  var data=await getUserData(userKey);
  if(!data){ inner.innerHTML='<div style="text-align:center;padding:20px;color:#f87171">user not found</div>'; return; }
  var isMe = key(gcUser||'')===userKey;
  var canEdit = editable !== false && isMe;
  var isFriend = !!myFriends[userKey];
  var badges = data.badges || {}; var stats = data.stats || {};
  var html='';
  html+='<div class="sf-profile-av">';
  if(data.pfp && (data.pfp.indexOf('data:')===0 || data.pfp.indexOf('http')===0)) html+='<img src="'+escAttr(data.pfp)+'">';
  else if(data.pfp) html+=esc(data.pfp);
  else html+=esc(initial(data.username));
  html+='</div>';
  html+='<div class="sf-profile-name"><span class="sf-profile-name-text">'+esc(data.username)+'</span>';
  var isAdm = CONFIG.admins.super.concat(CONFIG.admins.limited).some(function(a){ return a.toLowerCase()===(data.username||'').toLowerCase(); });
  if(isAdm) html+=' <span class="gc-badge">ADMIN</span>';
  if(isOwnerName(data.username)) html+=' <span class="gc-badge" style="background:rgba(217,70,239,.3);color:#f0abfc">OWNER</span>';
  html+='</div>';
  if(!canEdit){
    html+='<div class="sf-profile-status">'+(data.status?esc(data.status):'')+'</div>';
    if(data.bio) html+='<div class="sf-profile-bio">'+esc(data.bio)+'</div>';
    if(data.thought) html+='<div class="sf-profile-thought-input" style="text-align:center;font-style:italic;color:#7c7c8a">"'+esc(data.thought)+'"</div>';
    html+='<div class="sf-profile-meta">joined '+fmtDate(data.createdAt)+'</div>';
  } else {
    html+='<div class="sf-profile-meta">joined '+fmtDate(data.createdAt)+'</div>';
    html+='<div class="sf-profile-bio-label">status</div><input type="text" class="sf-status-input" id="pf-status-input" maxlength="40" placeholder="set your status..." value="'+escAttr(data.status||'')+'" />';
    html+='<div class="sf-profile-bio-label">bio</div><textarea class="sf-profile-edit-field" id="pf-bio-input" maxlength="300" placeholder="write a bio...">'+esc(data.bio||'')+'</textarea>';
    html+='<div class="sf-profile-bio-label">thought of the day</div><input type="text" class="sf-profile-thought-input" id="pf-thought-input" maxlength="140" placeholder="a thought..." value="'+escAttr(data.thought||'')+'" />';
    html+='<button class="sf-profile-save btn primary block" id="pf-save">Save profile</button>';
  }
  html+='<div class="sf-profile-stats"><span>💬 '+(stats.messages||0)+' msgs</span><span>⚡ '+(stats.reactions||0)+' reacts</span></div>';
  html+=renderBadges(badges);
  html+='<div class="sf-profile-actions">';
  if(canEdit){ html+='<button class="btn" onclick="closeModal(\'profile-modal\')">Close</button>'; }
  else { if(isFriend) html+='<button class="btn" id="pf-unfriend">Unfriend</button>'; else html+='<button class="btn primary" id="pf-addfriend">Add Friend</button>'; html+='<button class="btn" id="pf-dm">DM</button>'; }
  html+='</div>';
  inner.innerHTML=html;
  inner.dataset.cosmeticUser=userKey;
  applyCustomProfileBanner(inner,data.profileBanner||'');
  var pNameText=inner.querySelector('.sf-profile-name-text');
  if(pNameText){ var pStyle=parseNameStyle(data.nameStyle); if(pStyle) applyNameStyle(pNameText, pStyle); }
  queueCosmeticHydration([data.username]);
  if(canEdit){
    var sb=$('pf-save');
    if(sb) sb.onclick=async function(){ var statusV = $('pf-status-input').value.trim(); var bioV = $('pf-bio-input').value.trim(); var thoughtV = $('pf-thought-input').value.trim(); try{ await db.ref('users/'+userKey).update({ status: statusV || null, bio: bioV || null, thought: thoughtV || null }); if(userCache[userKey]){ userCache[userKey].status = statusV; userCache[userKey].bio = bioV; userCache[userKey].thought = thoughtV; } toast('profile saved','success'); }catch(e){ toast('failed: '+e.message,'warn'); } };
  } else {
    var ab=$('pf-addfriend'); if(ab) ab.onclick=function(){ sendFriendRequest(userKey,data.username); };
    var ub=$('pf-unfriend'); if(ub) ub.onclick=function(){ removeFriend(userKey); };
    var db2=$('pf-dm'); if(db2) db2.onclick=function(){ closeModal('profile-modal'); startDmTo(data.username); };
  }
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
var TTT_LINES=[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
function clearTttSubs(){ Object.keys(tttSubs).forEach(function(gid){ try{ tttSubs[gid](); }catch(e){} }); tttSubs={}; }
async function createTttGame(opponent){ if(!db || !gcUser || !opponent) return null; var ref=db.ref('ttt').push(); try{ await ref.set({p1:gcUser,p2:opponent,board:'---------',turn:'x',status:'active',createdAt:Date.now()}); return ref.key; }catch(e){ return null; } }
function findTttWinner(board){ for(var i=0;i<TTT_LINES.length;i++){ var a=TTT_LINES[i][0], b=TTT_LINES[i][1], c=TTT_LINES[i][2]; if(board[a]!=='-' && board[a]===board[b] && board[b]===board[c]) return {line:TTT_LINES[i], sym:board[a]}; } return null; }
function renderTttBoard(gid, container){ if(!db || !gid || tttSubs[gid]) return; var ref=db.ref('ttt/'+gid); var handler=function(snap){ var g=snap.val(); if(!g){ container.innerHTML='<div style="font-size:.75rem;color:#6b6b75;padding:6px">game no longer exists</div>'; return; } drawTtt(gid,g,container); }; ref.on('value',handler); tttSubs[gid]=function(){ try{ ref.off('value',handler); }catch(e){} delete tttSubs[gid]; }; }
function drawTtt(gid, g, container){
  var board=g.board||'---------';
  var xIsMe=(g.p1===gcUser); var mySym=xIsMe?'x':'o';
  var isMyTurn=(g.turn===mySym) && (g.status==='active');
  var win=findTttWinner(board);
  var html='<div class="sf-ttt-wrap"><div style="font-size:.7rem;color:#6b6b75;margin-bottom:6px;text-align:center">';
  if(g.status==='done'){ if(g.winner==='draw') html+='draw'; else if(g.winner===gcUser) html+='🏆 you won'; else html+='you lost'; }
  else if(isMyTurn) html+='your turn ('+mySym.toUpperCase()+')';
  else html+='waiting…';
  html+='</div><div class="sf-ttt-board">';
  for(var i=0;i<9;i++){ var v=board[i]; var cls='sf-ttt-cell'; if(v==='x') cls+=' x'; if(v==='o') cls+=' o'; if(win && win.line.indexOf(i)!==-1) cls+=' win'; if(isMyTurn && v==='-') cls+=' clickable'; html+='<div class="'+cls+'" data-cell="'+i+'">'+(v==='-'?'':v.toUpperCase())+'</div>'; }
  html+='</div></div>';
  container.innerHTML=html;
  if(!isMyTurn) return;
  container.querySelectorAll('.sf-ttt-cell.clickable').forEach(function(cell){ cell.onclick=async function(){ var idx=parseInt(cell.dataset.cell,10); if(isNaN(idx)) return; if(board[idx]!=='-') return; var newBoard=board.substr(0,idx)+mySym+board.substr(idx+1); var w=findTttWinner(newBoard); var updates={board:newBoard}; if(w){ updates.status='done'; updates.winner = (w.sym==='x')?g.p1:g.p2; } else if(newBoard.indexOf('-')===-1){ updates.status='done'; updates.winner='draw'; } else { updates.turn = (mySym==='x')?'o':'x'; } try{ await db.ref('ttt/'+gid).update(updates); if(w && updates.winner===gcUser) awardBadge(key(gcUser),'ttt_win'); }catch(e){} }; });
}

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
function setShopFilter(f){ shopFilter=f; renderStarShop(); }
function setShopSearch(v){ shopQuery=v; renderStarShop(); }
function shopCategoryLabel(category){
  return {decoration:'Avatar decoration',effect:'Profile effect',nameplate:'Nameplate'}[category]||category;
}
function renderStarShop(){
  if(!shopState) return;
  var balanceEl=$('shop-balance'); if(balanceEl) balanceEl.textContent=shopState.stars.toLocaleString()+' Stars';
  var earningsEl=$('shop-earnings'); if(earningsEl) earningsEl.textContent='Daily login: +'+shopState.dailyLoginReward+' Stars once per day · Public chat: +'+shopState.chatMessageReward+' Star per eligible message, up to '+shopState.chatDailyRewardCap+' Stars/day (one reward per minute).';
  var equippedItems=Object.keys(shopState.equipped||{}).map(function(category){
    return (shopState.catalog||[]).find(function(item){ return item.id===shopState.equipped[category]; });
  }).filter(Boolean);
  var eqEl=$('shop-equipped-status');
  if(eqEl) eqEl.textContent=equippedItems.length
    ? 'Equipped: '+equippedItems.map(function(item){ return item.name; }).join(', ')+'. One item per cosmetic type.'
    : 'No rewards equipped. You can equip one item per cosmetic type.';
  var grantEl=$('shop-grant'); if(grantEl) grantEl.hidden=!shopState.canGrant;
  var owned=shopState.owned||[], equipped=shopState.equipped||{}, catalog=shopState.catalog||[];
  var pillDefs=[['all','All'],['decoration','Avatar decorations'],['effect','Profile effects'],['nameplate','Nameplates']];
  var counts={all:catalog.length};
  pillDefs.forEach(function(p){ if(p[0]!=='all') counts[p[0]]=catalog.filter(function(i){ return i.category===p[0]; }).length; });
  var pillWrap=$('shop-pills');
  if(pillWrap){
    pillWrap.innerHTML=pillDefs.map(function(p){
      var n=counts[p[0]]||0;
      if(n===0 && p[0]!=='all') return '';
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
    if(isEquipped){
      btn='<button class="btn ghost shop-card-btn" type="button" '+(pending?'disabled':'')+' onclick="unequipShopItem(\''+escAttr(item.category)+'\')">'+(pending?'Working…':'Unequip')+'</button>';
    } else if(hasItem){
      btn='<button class="btn primary shop-card-btn" type="button" '+(pending?'disabled':'')+' onclick="equipShopItem(\''+escAttr(item.id)+'\',\''+escAttr(item.category)+'\')">'+(pending?'Working…':'Equip')+'</button>';
    } else {
      var canBuy=shopState.stars>=item.price&&!pending;
      btn='<button class="btn primary shop-card-btn" type="button" '+(canBuy?'':'disabled')+' onclick="purchaseShopItem(\''+escAttr(item.id)+'\')">'+(pending?'Working…':'Buy')+'</button>';
    }
    var stateLabel=isEquipped?'<span class="equipped-dot"></span>Equipped':(hasItem?'Owned':'Locked');
    var price=hasItem?'':'<span class="shop-card-price">✦ '+item.price+'</span>';
    return '<article class="shop-card'+(isEquipped?' is-equipped':'')+'">'
      +'<div class="shop-card-preview shop-card-preview--'+escAttr(item.category)+'" style="--shop-color:'+escAttr(item.color)+'">'+shopItemPreview(item)+'</div>'
      +'<div class="shop-card-body">'
      +'<div class="shop-card-name">'+esc(item.name)+'</div>'
      +'<div class="shop-card-desc">'+esc(item.description)+'</div>'
      +'<div class="shop-card-footer">'+price+'<span class="shop-card-state">'+stateLabel+'</span>'+btn+'</div>'
      +'</div></article>';
  };
  var grid=$('shop-grid'); if(!grid) return;
  grid.innerHTML=items.length?items.map(renderShopCard).join(''):'<div class="shop-empty">No items match your search.</div>';
}
function shopItemPreview(item){
  var pfp=gcPfp||'';
  function avatarInner(){
    if(pfp && (pfp.indexOf('data:')===0 || pfp.indexOf('http')===0)) return '<img src="'+escAttr(pfp)+'" alt="">';
    if(pfp) return esc(pfp);
    return esc(initial(gcUser||'S'));
  }
  var who=gcUser||'you';
  if(item.category==='decoration'){
    return '<div class="shop-preview-avatar-wrap"><div class="shop-preview-avatar-img">'+avatarInner()+'</div><img class="shop-deco-img" src="'+escAttr(item.asset)+'" alt="" loading="lazy" decoding="async"></div>';
  }
  if(item.category==='effect'){
    return '<div class="shop-preview-profile"><img class="shop-effect-img" src="'+escAttr(item.asset)+'" alt="" loading="lazy" decoding="async"><div class="shop-preview-profile-av">'+avatarInner()+'</div><div class="shop-preview-profile-name">'+esc(who)+'</div></div>';
  }
  if(item.category==='nameplate'){
    var styleAttr=item.asset?' style="--np:url('+escAttr(item.asset)+')"':'';
    return '<div class="shop-preview-nameplate-real"'+(item.asset?' data-has-img="1"':'')+styleAttr+'><div class="shop-np-av">'+avatarInner()+'</div><div class="shop-np-name">'+esc(who)+'</div></div>';
  }
  return '<div class="shop-preview-fallback">'+esc(item.name)+'</div>';
}
function refreshVisibleCosmetics(){
  if(!gcUser) return;
  var cosmetics={};
  Object.keys(shopState.equipped||{}).forEach(function(category){
    var item=(shopState.catalog||[]).find(function(candidate){ return candidate.id===shopState.equipped[category]; });
    if(item) cosmetics[category]={name:item.name,color:item.color,style:item.style,asset:item.asset};
  });
  applyShopCosmetics({[key(gcUser)]:cosmetics});
  queueCosmeticHydration([gcUser]);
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
function queueCosmeticHydration(usernames){
  if(!gcUser||shopCosmeticsUnavailable) return;
  (usernames||[]).forEach(function(username){ var userKey=key(username); if(userKey) shopCosmeticQueue.add(userKey); });
  if(shopCosmeticTimer) return;
  shopCosmeticTimer=setTimeout(async function(){
    shopCosmeticTimer=null;
    var users=Array.from(shopCosmeticQueue).slice(0,40);
    users.forEach(function(userKey){ shopCosmeticQueue.delete(userKey); });
    if(!users.length) return;
    try{
      var query=encodeURIComponent(users.join(','));
      var result=await shopApi('/cosmetics?users='+query);
      applyShopCosmetics(result.cosmetics||{});
      if(shopCosmeticQueue.size) queueCosmeticHydration([]);
    }catch(error){
      if(error.status!==401&&!isShopStorageUnavailable(error.message)&&error.message.indexOf('Sign in')===-1){
        console.warn('[Starfall] profile cosmetics unavailable:',error.message);
      }
      if(isShopStorageUnavailable(error.message)) shopCosmeticsUnavailable=true;
    }
  },100);
}
function applyShopCosmetics(cosmetics){
  var NAME_COLORS=['#f472b6','#22d3ee','#fbbf24','#ef4444','#a78bfa','#34d399','#f9fafb'];
var NAME_GRADIENTS=['linear-gradient(90deg,#34d399,#22d3ee,#818cf8)','linear-gradient(90deg,#fb7185,#fbbf24)','linear-gradient(90deg,#c4b5fd,#7c3aed,#1e1b4b)','linear-gradient(90deg,#22d3ee,#c084fc)'];
var nameStyleDraft={type:'solid',color:'#f472b6',gradient:NAME_GRADIENTS[0],glow:false,font:''};
function parseNameStyle(raw){
  if(!raw || typeof raw!=='object') return null;
  var out={};
  if(raw.type==='gradient' && typeof raw.gradient==='string' && /^linear-gradient\(/i.test(raw.gradient)){ out.type='gradient'; out.gradient=raw.gradient; }
  else if(typeof raw.color==='string' && /^#[0-9a-f]{3,8}$/i.test(raw.color)){ out.type='solid'; out.color=raw.color; }
  else return null;
  if(raw.glow===true) out.glow=true;
  if(raw.font==='serif'||raw.font==='mono') out.font=raw.font;
  return out;
}
function normalizeNameStyle(d){
  if(!d) return null;
  var out={};
  if(d.type==='gradient'){ out.type='gradient'; out.gradient=d.gradient||NAME_GRADIENTS[0]; }
  else { out.type='solid'; out.color=d.color||'#f472b6'; }
  if(d.glow) out.glow=true;
  if(d.font==='serif'||d.font==='mono') out.font=d.font;
  return out;
}
function applyNameStyle(el, style){
  if(!el || !style) return;
  el.style.removeProperty('background-image');
  el.style.removeProperty('background-clip');
  el.style.removeProperty('-webkit-background-clip');
  el.style.removeProperty('-webkit-text-fill-color');
  el.style.removeProperty('text-shadow');
  el.style.removeProperty('font-family');
  el.classList.remove('name-gradient');
  if(style.type==='gradient' && style.gradient){
    el.classList.add('name-gradient');
    el.style.backgroundImage=style.gradient;
    el.style.setProperty('-webkit-background-clip','text');
    el.style.backgroundClip='text';
    el.style.setProperty('-webkit-text-fill-color','transparent');
    el.style.color='transparent';
  } else if(style.color){
    el.style.removeProperty('-webkit-text-fill-color');
    el.style.color=style.color;
  }
  if(style.glow){
    var g=style.type==='solid'?style.color:'#c4b5fd';
    el.style.textShadow='0 0 8px '+g+', 0 0 16px '+g;
  }
  if(style.font==='serif') el.style.fontFamily='Georgia, "Times New Roman", serif';
  else if(style.font==='mono') el.style.fontFamily='ui-monospace, "SF Mono", Menlo, Consolas, monospace';
}
async function loadNameStyle(){
  if(!db || !gcUser){ nameStyleDraft={type:'solid',color:'#f472b6',gradient:NAME_GRADIENTS[0],glow:false,font:''}; renderNameStyleEditor(); return; }
  try{
    var snap=await db.ref('users/'+key(gcUser)+'/nameStyle').get();
    var saved=snap.exists()?snap.val():null;
    gcNameStyle=saved||null;
    if(saved){
      nameStyleDraft={type:saved.type==='gradient'?'gradient':'solid',color:saved.color||'#f472b6',gradient:saved.gradient||NAME_GRADIENTS[0],glow:saved.glow===true,font:saved.font||''};
    } else {
      nameStyleDraft={type:'solid',color:'#f472b6',gradient:NAME_GRADIENTS[0],glow:false,font:''};
    }
  }catch(e){}
  renderNameStyleEditor();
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
}
function setNameStyleType(t){ nameStyleDraft.type=t; renderNameStyleEditor(); }
function pickNameColor(c){ nameStyleDraft.color=c; nameStyleDraft.type='solid'; renderNameStyleEditor(); }
function pickNameGradient(idx){ nameStyleDraft.gradient=NAME_GRADIENTS[idx]||NAME_GRADIENTS[0]; nameStyleDraft.type='gradient'; renderNameStyleEditor(); }
function resetNameStyle(){ nameStyleDraft={type:'solid',color:'#f472b6',gradient:NAME_GRADIENTS[0],glow:false,font:''}; renderNameStyleEditor(); }
async function saveNameStyle(){
  if(!db || !gcUser) return;
  var glowEl=$('name-style-glow'); if(glowEl) nameStyleDraft.glow=glowEl.checked;
  var fontEl=$('name-style-font'); if(fontEl) nameStyleDraft.font=fontEl.value||'';
  var style=normalizeNameStyle(nameStyleDraft);
  try{
    await db.ref('users/'+key(gcUser)+'/nameStyle').set(style);
    gcNameStyle=style;
    if(userCache[key(gcUser)]) userCache[key(gcUser)].nameStyle=style;
    try{ await db.ref('presence/'+key(gcUser)).update({nameStyle:style}); }catch(e){}
    renderNameStyleEditor();
    renderMemberList();
    toast('Name style saved','success');
  }catch(e){ toast('Could not save name style: '+e.message,'warn'); }
}
function renderSettingsProfileCard(){
  var av=$('settings-profile-av'), nameEl=$('settings-profile-name'), handle=$('settings-profile-handle'), banner=$('settings-profile-banner');
  if(av){
    if(gcPfp && (gcPfp.indexOf('data:')===0 || gcPfp.indexOf('http')===0)) av.innerHTML='<img src="'+escAttr(gcPfp)+'" alt="">';
    else if(gcPfp) av.innerHTML=esc(gcPfp);
    else av.innerHTML=esc(initial(gcUser||''));
  }
  if(nameEl){
    nameEl.textContent=gcUser||'not signed in';
    nameEl.style.removeProperty('background-image');
    nameEl.style.removeProperty('background-clip');
    nameEl.style.removeProperty('-webkit-background-clip');
    nameEl.style.removeProperty('-webkit-text-fill-color');
    nameEl.style.removeProperty('text-shadow');
    nameEl.style.removeProperty('font-family');
    nameEl.style.color='#fff';
    if(gcNameStyle){ var st=parseNameStyle(gcNameStyle); if(st) applyNameStyle(nameEl, st); }
  }
  if(handle) handle.textContent='@'+(key(gcUser||'')||'you');
  if(banner && gcUser){
    getUserData(key(gcUser)).then(function(data){
      banner.innerHTML='';
      var parsed=data&&data.profileBanner?parseBannerValue(data.profileBanner):null;
      if(parsed){
        var img=document.createElement('img');
        img.src=parsed.url; img.alt=''; img.className='settings-profile-banner-img';
        banner.appendChild(img);
      }
    });
  }
}
  Object.keys(cosmetics).forEach(function(userKey){
    document.querySelectorAll('[data-cosmetic-user="'+userKey+'"]').forEach(function(root){
      var oldTag=root.querySelector('.sf-name-tag');
      if(oldTag) oldTag.remove();
      root.querySelectorAll('.gc-member-avatar,.sf-profile-av').forEach(function(avatar){
        avatar.classList.remove('shop-frame');
        avatar.style.removeProperty('--shop-color');
        avatar.style.removeProperty('--shop-style');
      });
      root.querySelectorAll('.sf-msg-avatar').forEach(function(avatar){
        avatar.classList.remove('shop-frame');
        avatar.style.removeProperty('--shop-color');
        avatar.style.removeProperty('--shop-style');
      });
      root.querySelectorAll('.shop-avatar-decoration').forEach(function(decoration){ decoration.remove(); });
      root.querySelectorAll('.shop-has-deco').forEach(function(avatar){ avatar.classList.remove('shop-has-deco'); });
      root.querySelectorAll('.shop-profile-effect').forEach(function(effectEl){ effectEl.remove(); });
      root.classList.remove('shop-has-effect');
      if(root.dataset.shopNameplateClass){
        root.classList.remove(root.dataset.shopNameplateClass);
        root.classList.remove('shop-nameplate','shop-nameplate--image');
        root.style.removeProperty('--shop-nameplate-image');
        delete root.dataset.shopNameplateClass;
      }
      root.style.removeProperty('--shop-color');
      root.style.removeProperty('--shop-style');
      root.classList.remove('shop-profile-cosmetic');
      if(root.dataset.shopProfileCosmeticClass){
        root.classList.remove(root.dataset.shopProfileCosmeticClass);
        delete root.dataset.shopProfileCosmeticClass;
      }
      root.style.removeProperty('--profile-cosmetic-color');
      root.querySelectorAll('.gc-bubble').forEach(function(bubble){
        bubble.classList.remove('shop-theme');
        bubble.style.removeProperty('--shop-color');
      });
      var oldBanner=root.querySelector('.sf-profile-banner');
      if(oldBanner) oldBanner.remove();
    });
  });
  Object.keys(cosmetics).forEach(function(userKey){
    var items=cosmetics[userKey]||{};
    document.querySelectorAll('[data-cosmetic-user="'+userKey+'"]').forEach(function(root){
      var tag=items.tag;
      var name=root.matches('.gc-msg')?root.querySelector('.gc-who .name'):root.querySelector('.gc-member-name,.sf-profile-name');
      if(tag&&name&&!name.querySelector('.sf-name-tag')){
        var badge=document.createElement('span');
        badge.className='sf-name-tag';
        badge.textContent=tag.name;
        badge.style.setProperty('--shop-color',tag.color);
        name.appendChild(badge);
      }
      var frame=items.frame;
      if(frame){
        root.querySelectorAll('.gc-member-avatar,.sf-profile-av').forEach(function(avatar){
          avatar.classList.add('shop-frame');
          avatar.style.setProperty('--shop-color',frame.color);
          avatar.style.setProperty('--shop-style',frame.style||'orbit');
        });
        root.querySelectorAll('.sf-msg-avatar').forEach(function(avatar){
          avatar.classList.add('shop-frame');
          avatar.style.setProperty('--shop-color',frame.color);
          avatar.style.setProperty('--shop-style',frame.style||'orbit');
        });
      }
         var decoration=items.decoration;
      if(decoration&&decoration.asset){
        root.querySelectorAll('.gc-member-avatar,.sf-profile-av').forEach(function(avatar){
          var existing=avatar.querySelector('.shop-avatar-decoration');
          if(existing && existing.getAttribute('src')===decoration.asset){ avatar.classList.add('shop-has-deco'); return; }
          if(existing) existing.remove();
          var overlay=document.createElement('img');
          overlay.className='shop-avatar-decoration';
          overlay.src=decoration.asset;
          overlay.alt='';
          overlay.decoding='async';
          overlay.draggable=false;
          overlay.setAttribute('aria-hidden','true');
          avatar.classList.add('shop-has-deco');
          avatar.appendChild(overlay);
        });
      }
           var effect=items.effect;
      if(effect&&effect.asset&&root.id==='profile-modal-inner'){
        var existingEffect=root.querySelector('.shop-profile-effect');
        if(existingEffect && existingEffect.getAttribute('src')===effect.asset){ root.classList.add('shop-has-effect'); return; }
        if(existingEffect) existingEffect.remove();
        var effectEl=document.createElement('img');
        effectEl.className='shop-profile-effect';
        effectEl.src=effect.asset;
        effectEl.alt='';
        effectEl.decoding='async';
        effectEl.draggable=false;
        effectEl.setAttribute('aria-hidden','true');
        root.classList.add('shop-has-effect');
        root.appendChild(effectEl);
      }
      var theme=items.theme;
      if(theme){
        root.querySelectorAll('.gc-bubble').forEach(function(bubble){
          bubble.classList.add('shop-theme');
          bubble.style.setProperty('--shop-color',theme.color);
        });
      }
      var banner=items.banner;
      var nameplate=items.nameplate;
      if(nameplate&&root.classList.contains('gc-member')){
        var className='shop-nameplate--'+String(nameplate.style||'starlit').replace(/[^a-z0-9-]/gi,'');
        root.classList.add('shop-nameplate',className);
        root.dataset.shopNameplateClass=className;
        root.style.setProperty('--shop-color',nameplate.color);
        if(nameplate.asset&&/^https:\/\//.test(nameplate.asset)){
          root.classList.add('shop-nameplate--image');
          root.style.setProperty('--shop-nameplate-image','url("'+nameplate.asset+'")');
        }
      }
      if(root.id==='profile-modal-inner'){
        var profileCosmetic=items.banner||items.frame||items.nameplate||items.tag||items.theme;
        if(profileCosmetic&&profileCosmetic.color){
          root.classList.add('shop-profile-cosmetic');
          root.style.setProperty('--profile-cosmetic-color',profileCosmetic.color);
          if(items.banner){
            var profileStyle='shop-profile-cosmetic--'+String(items.banner.style||'nebula').replace(/[^a-z0-9-]/gi,'');
            root.classList.add(profileStyle);
            root.dataset.shopProfileCosmeticClass=profileStyle;
          }
        }
      }
    });
  });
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
    if(plainPw){ try{ var hs = await db.ref('users/'+key(username)+'/passwordHash').get(); var storedHash = hs.val() || ''; if(storedHash.indexOf('v2$')!==0){ var saltHex = randomSaltHex(); var newHash = await hashPassword(plainPw, saltHex); await db.ref('users/'+key(username)+'/passwordHash').set('v2$'+saltHex+'$'+newHash); console.log('[Starfall] password hash upgraded to v2'); } }catch(e){ console.warn('[Starfall] hash upgrade failed:', e.message); } }
  }
  if(!pfp){ try{ var s=await db.ref('users/'+key(username)+'/pfp').get(); if(s.exists()) gcPfp=s.val(); }catch(e){} }
  try{ localStorage.setItem('star_session',username); }catch(e){}
  $('gc-auth').style.display='none';
  $('gc-shell').style.display='flex';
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
    var presRef=db.ref('presence'); var presH=function(snap){ presence=snap.val()||{}; renderFriendList(); renderMemberList(); };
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
  clearTttSubs();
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
function refreshPfp(){
  var card=$('pfp-card'); if(!card) return;
  card.style.display='block';
  var editor=$('pfp-editor'), lo=$('pfp-logged-out');
  if(!gcUser){ if(lo) lo.style.display='block'; if(editor) editor.style.display='none'; return; }
  if(lo) lo.style.display='none'; if(editor) editor.style.display='block';
  renderPfpDisplay();
  getUserData(key(gcUser)).then(function(data){ renderCustomProfileBannerPreview(data&&data.profileBanner||''); });
  if(!$('pfp-grid').children.length){ PFP_EMOJIS.forEach(function(e){ var d=document.createElement('div'); d.className='pfp-opt'; d.textContent=e; d.onclick=function(){ setPfp(e); }; $('pfp-grid').appendChild(d); }); }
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
function msgEl(msg, msgKey, path, opts){
  opts=opts||{};
  if(msg.system){ var d=document.createElement('div'); d.className='gc-msg system'; d.innerHTML='<div class="gc-bubble">'+esc(msg.text||'')+'</div>'; return d; }
  var sender=msg.username || msg.from || '?';
  var self=sender===gcUser;
  var isAdm=CONFIG.admins.super.concat(CONFIG.admins.limited).some(function(a){ return a.toLowerCase()===sender.toLowerCase(); });
  var owner=isOwnerName(sender);
  var d=document.createElement('div');
  d.className='gc-msg '+(self?'self':'other');
  d.dataset.cosmeticUser=key(sender);
  if(opts.prev && (opts.prev.username||opts.prev.from)===sender) d.classList.add('grouped');
  var pfp=msg.pfp||'';
  var avHtml = self ? '' : (pfp&&pfp.indexOf('data:')===0 ? '<span class="sf-msg-avatar"><img src="'+escAttr(pfp)+'" alt=""></span>' : pfp ? '<span class="sf-msg-avatar">'+esc(pfp)+'</span>' : '<span class="sf-msg-avatar">'+esc(initial(sender))+'</span>');
  var contentInner='';
  if(msg.imgUrl) contentInner='<div class="sf-img-wrap"><div class="sf-img-shimmer"></div><img src="'+escAttr(msg.imgUrl)+'" loading="lazy" decoding="async" onload="this.parentNode.classList.add(\'loaded\')" onerror="this.parentNode.classList.add(\'errored\')" onclick="event.stopPropagation();viewImg(\''+escAttr(msg.imgUrl)+'\')"></div>';
  else if(msg.gifUrl) contentInner='<div class="sf-img-wrap"><div class="sf-img-shimmer"></div><img src="'+escAttr(msg.gifUrl)+'" loading="lazy" decoding="async" onload="this.parentNode.classList.add(\'loaded\')" onerror="this.parentNode.classList.add(\'errored\')" onclick="event.stopPropagation();viewImg(\''+escAttr(msg.gifUrl)+'\')"></div>';
  else contentInner=esc(msg.text||'');
  var quoteHtml='';
  if(msg.replyTo && msg.replyTo.username){ quoteHtml = '<div class="gc-reply-quote" data-quote-user="'+escAttr(msg.replyTo.username)+'"><span class="who">'+esc(msg.replyTo.username)+'</span><span class="text">'+esc(msg.replyTo.text||'')+'</span></div>'; }
  var nameCls='name sf-name-link'+(isAdm?' admin':'');
  var nameStyle=owner ? ' style="color:#d946ef"' : '';
  var who = self ? '' : '<div class="gc-who">'+avHtml+'<span class="'+nameCls+'"'+nameStyle+' data-profile="'+escAttr(sender)+'">'+esc(sender)+'</span>'+(isAdm?'<span class="gc-badge">ADMIN</span>':'')+'<span class="time">'+fmtTime(msg.timestamp)+'</span></div>';
  var timeSelf = self ? '<div class="gc-who" style="justify-content:flex-end"><span class="time">'+fmtTime(msg.timestamp)+'</span></div>' : '';
  d.innerHTML = who + timeSelf + '<div class="gc-bubble '+(self?'self':'other')+'">'+quoteHtml+contentInner+'</div>';
  var reactNode=renderReactions(msg, msgKey, path);
  d.appendChild(reactNode);
  if(msg.tttGameId){ var boardBox=document.createElement('div'); d.appendChild(boardBox); setTimeout(function(){ renderTttBoard(msg.tttGameId, boardBox); },0); }
  var bubble=d.querySelector('.gc-bubble');
  if(bubble){
    bubble.onclick=function(ev){
      if(ev.target.tagName==='IMG') return;
      var q = ev.target.closest && ev.target.closest('.gc-reply-quote');
      if(q){ var qUser = q.dataset.quoteUser; if(qUser){ openProfile(key(qUser), false); } return; }
      if(window.getSelection && String(window.getSelection()).length) return;
      ev.stopPropagation(); showMsgDropdown(msg, msgKey, path, bubble);
    };
  }
  var nameLink=d.querySelector('.sf-name-link');
  if(nameLink) nameLink.onclick=function(ev){ ev.stopPropagation(); openProfile(key(sender), false); };
  if(reactNode){ reactNode.addEventListener('click',function(ev){ ev.stopPropagation(); }); }
  try{ scanIncoming(msg, path+'/'+msgKey); }catch(e){}
  queueCosmeticHydration([sender]);
  return d;
}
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
    el.appendChild(msgEl(msg,snap.key,path,{prev:prev}));
    el.scrollTop=el.scrollHeight;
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
function reload(el,path,room){ db.ref(path).orderByChild('timestamp').limitToLast(room?300:120).once('value',function(s){ var frag=document.createDocumentFragment(); var prev=null, n=0; s.forEach(function(c){ var m=c.val(); if(room&&!messageInRoom(m,room)) return; n++; frag.appendChild(msgEl(m,c.key,path,{prev:prev})); prev=m; }); el.innerHTML=''; if(n===0) el.innerHTML='<div class="gc-placeholder"><div class="ic">💬</div><p>nothing here yet. say something.</p></div>'; else el.appendChild(frag); el.scrollTop=el.scrollHeight; }); }
async function sendGlobal(){
  if(!db || !gcUser) return;
  var inp=$('gc-global-input'); var text=inp.value.trim(); if(!text) return;
  var to = await checkTimeout(gcUser); if(to){ var rem = Math.max(0, to.expiresAt-Date.now()); var mins = Math.ceil(rem/60000); toast('You are timed out for '+mins+' more minute'+(mins===1?'':'s')+'.','warn'); return; }
  inp.value='';
  var qc=quickCheck(text); if(qc!=='clean'){ await handleQuickBan(qc); return; }
  if(await checkSpam()) return;
  var ref=null;
  var payload = {username:gcUser,text:text,timestamp:Date.now(),pfp:gcPfp||'',nameStyle:gcNameStyle||null,channel:activeChatRoom};
  var rp = getReplyPayload('global'); if(rp) payload.replyTo = rp;
  var path=chatRoomPath(activeChatRoom);
  try{ ref=await db.ref(path).push(payload); }catch(e){ inp.value=text; toast('message failed: '+e.message,'warn'); return; }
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
  if(headActions && !headActions.querySelector('.ttt-btn')){
    var b=document.createElement('button'); b.className='btn small ghost ttt-btn'; b.textContent='tic-tac-toe'; b.style.marginRight='6px';
    b.onclick=async function(){ if(!dmTo) return; var gid=await createTttGame(dmTo); if(!gid){ toast('failed to start game','warn'); return; } var cid=dmCid(gcUser,dmTo); var now=Date.now(); try{ await db.ref('dms/'+cid).push({from:gcUser,text:'',tttGameId:gid,timestamp:now}); db.ref('userDMs/'+key(gcUser)+'/'+cid).update({lastMsg:'🎮 tic-tac-toe',lastTime:now,otherUser:dmTo}); db.ref('userDMs/'+key(dmTo)+'/'+cid).update({lastMsg:'🎮 tic-tac-toe',lastTime:now,otherUser:gcUser}); }catch(e){ toast('failed: '+e.message,'warn'); } };
    headActions.insertBefore(b, headActions.firstChild);
  }
  loadDmMessages(target);
}
function loadDmMessages(target){
  if(!db || !gcUser) return;
  var el=$('gc-dm-msgs'); el.innerHTML='';
  clearTttSubs();
  var cid=dmCid(gcUser,target);
  var ref=db.ref('dms/'+cid).orderByChild('timestamp').limitToLast(120);
  var prev=null;
  var h=function(snap){ var ph=el.querySelector('.gc-placeholder'); if(ph) ph.remove(); var msg=snap.val(); checkAndClearPendingImage(msg); el.appendChild(msgEl(msg,snap.key,'dms/'+cid,{prev:prev})); el.scrollTop=el.scrollHeight; prev=msg; };
  ref.on('child_added',h); addUnsub(function(){ ref.off('child_added',h); });
  setTimeout(function(){ watchTyping('dm','gc-dm-typing'); },200);
}
async function sendDm(){
  if(!db || !gcUser || !dmTo) return;
  var inp=$('gc-dm-input'); var text=inp.value.trim(); if(!text) return;
  var to = await checkTimeout(gcUser); if(to){ var rem = Math.max(0, to.expiresAt-Date.now()); var mins = Math.ceil(rem/60000); toast('You are timed out for '+mins+' more minute'+(mins===1?'':'s')+'.','warn'); return; }
  inp.value='';
  if(text.toLowerCase()==='/ttt'){
    var gid=await createTttGame(dmTo); if(!gid){ toast('failed','warn'); return; }
    var cid0=dmCid(gcUser,dmTo); var now0=Date.now();
    try{ await db.ref('dms/'+cid0).push({from:gcUser,text:'',tttGameId:gid,timestamp:now0}); db.ref('userDMs/'+key(gcUser)+'/'+cid0).update({lastMsg:'🎮 tic-tac-toe',lastTime:now0,otherUser:dmTo}); db.ref('userDMs/'+key(dmTo)+'/'+cid0).update({lastMsg:'🎮 tic-tac-toe',lastTime:now0,otherUser:gcUser}); }catch(e){}
    return;
  }
  var qc=quickCheck(text); if(qc!=='clean'){ await handleQuickBan(qc); return; }
  if(await checkSpam()) return;
  var cid=dmCid(gcUser,dmTo); var now=Date.now();
  var ref=null;
  var payload = {from:gcUser,text:text,timestamp:now,nameStyle:gcNameStyle||null};
  var rp = getReplyPayload('dm'); if(rp) payload.replyTo = rp;
  try{ ref=await db.ref('dms/'+cid).push(payload); db.ref('userDMs/'+key(gcUser)+'/'+cid).update({lastMsg:text,lastTime:now,otherUser:dmTo}); db.ref('userDMs/'+key(dmTo)+'/'+cid).update({lastMsg:text,lastTime:now,otherUser:gcUser}); }catch(e){ inp.value=text; return; }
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
  var el=$('gc-grp-msgs'); el.innerHTML='';
  clearTttSubs();
  var ref=db.ref('groupMessages/'+gid).orderByChild('timestamp').limitToLast(120);
  var prev=null;
  var h=function(snap){ var msg=snap.val(); checkAndClearPendingImage(msg); el.appendChild(msgEl(msg,snap.key,'groupMessages/'+gid,{prev:prev})); el.scrollTop=el.scrollHeight; prev=msg; };
  ref.on('child_added',h); addUnsub(function(){ ref.off('child_added',h); });
  setTimeout(function(){ watchTyping('group','gc-grp-typing'); },200);
}
async function sendGrp(){
  if(!db || !gcUser || !activeGrp) return;
  var inp=$('gc-grp-input'); var text=inp.value.trim(); if(!text) return;
  var to = await checkTimeout(gcUser); if(to){ var rem = Math.max(0, to.expiresAt-Date.now()); var mins = Math.ceil(rem/60000); toast('You are timed out for '+mins+' more minute'+(mins===1?'':'s')+'.','warn'); return; }
  inp.value='';
  var qc=quickCheck(text); if(qc!=='clean'){ await handleQuickBan(qc); return; }
  if(await checkSpam()) return;
  var now=Date.now();
  var ref=null;
  var payload={username:gcUser,text:text,timestamp:now,pfp:gcPfp||'',nameStyle:gcNameStyle||null};
  var rp = getReplyPayload('group'); if(rp) payload.replyTo = rp;
  try{ ref=await db.ref('groupMessages/'+activeGrp).push(payload); var ml=(activeGrpData && activeGrpData.memberList)||[]; for(var i=0;i<ml.length;i++){ db.ref('userGroups/'+key(ml[i])+'/'+activeGrp).update({lastMsg:text,lastTime:now}); } }catch(e){ inp.value=text; return; }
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
  var path = kind==='global' ? 'typing/global' : kind==='dm' && dmTo ? 'typing/dm_'+dmCid(gcUser,dmTo) : kind==='group' && activeGrp ? 'typing/grp_'+activeGrp : null;
  if(!path) return;
  var ref=db.ref(path+'/'+key(gcUser));
  ref.set(Date.now());
  clearTimeout(typingTimers[kind]);
  typingTimers[kind]=setTimeout(function(){ ref.remove().catch(function(){}); },4000);
}
function watchTyping(kind,elId){
  if(!db || !gcUser) return;
  var path = kind==='global' ? 'typing/global' : kind==='dm' && dmTo ? 'typing/dm_'+dmCid(gcUser,dmTo) : kind==='group' && activeGrp ? 'typing/grp_'+activeGrp : null;
  if(!path) return null;
  var ref=db.ref(path);
  var h=function(snap){ var v=snap.val()||{}; var now=Date.now(); var names=Object.keys(v).filter(function(u){ return key(u)!==key(gcUser) && now-v[u]<4500; }); var el=$(elId); if(!el) return; if(names.length) el.textContent = names.length===1 ? names[0]+' is typing...' : names.length+' people are typing...'; else el.textContent=''; };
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
  console.log('[Starfall] upload start. size='+(f.size)+' type='+f.type);

  toast('preparing image...');
  var compressed;
  try{ compressed = await compressImage(f, 1600, 0.8); }
  catch(e){ compressed = f; }
  console.log('[Starfall] compressed size='+(compressed.size||'?')+' type='+(compressed.type||'?'));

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
  console.log('[Starfall] uploaded:', hostedUrl);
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
    console.log('[Starfall] pushed to firebase');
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
var aiMode='auto', aiHistory=[], aiBusy=false;
var aiConversationId=0;
function updateAiTitle(title){
  var label=title||'New Chat';
  var heading=$('ai-chat-title'),item=$('ai-history-item');
  if(heading) heading.textContent=label;
  if(item){
    var text=item.querySelector('span');
    if(text) text.textContent=label;
    item.title=label;
  }
}
function newAiChat(){
  aiConversationId++;
  aiHistory=[];
  var messages=$('ai-msgs'),content=$('ai-content'),search=$('ai-history-search'),empty=$('ai-search-empty');
  if(messages) messages.replaceChildren();
  if(content) content.classList.remove('has-messages');
  if(search) search.value='';
  if(empty) empty.style.display='none';
  updateAiTitle('New Chat');
}
function filterAiMessages(query){
  var term=(query||'').trim().toLowerCase(),matches=0;
  $$('#ai-msgs .msg').forEach(function(message){
    var match=!term||message.textContent.toLowerCase().includes(term);
    message.style.display=match?'':'none';
    if(match) matches++;
  });
  var empty=$('ai-search-empty');
  if(empty) empty.style.display=term&&matches===0?'block':'none';
}
function useAiSuggestion(prompt){
  var input=$('ai-input');
  if(!input||aiBusy) return;
  input.value=prompt;
  askAi();
}
function setAiMode(m,el){ aiMode=m; $$('.ai-mode-row .pill').forEach(function(p){ p.classList.remove('active'); }); if(el) el.classList.add('active'); newAiChat(); }
$('ai-send').addEventListener('click',askAi);
$('ai-input').addEventListener('keydown',function(e){ if(e.key==='Enter') askAi(); });
async function askAi(){
  if(aiBusy) return;
  var inp=$('ai-input'); var q=inp.value.trim(); if(!q) return;
  var conversationId=aiConversationId;
  aiBusy=true; inp.value='';
  addAiMsg(q,'user');
  aiHistory.push({role:'user',content:q});
  var tid='ai_'+Date.now(); addAiTyping(tid);
  try{
    var reply=await orChat({model:CONFIG.ai.model,system:AI_SYSTEMS[aiMode]||AI_SYSTEMS.auto,max_tokens:2000,messages:aiHistory.slice(-12)});
    if(conversationId!==aiConversationId) return;
    reply=(reply||'').trim()||'no response';
    removeAiTyping(tid); addAiMsg(reply,'bot');
    aiHistory.push({role:'assistant',content:reply});
    if(aiHistory.length>20) aiHistory=aiHistory.slice(-20);
  }catch(e){ removeAiTyping(tid); if(conversationId===aiConversationId) addAiMsg('Error: '+(e.message||'Unknown error'),'bot'); }
  finally { aiBusy=false; }
}
function renderMath(el){
  if(typeof renderMathInElement !== 'function'){
    console.warn('[Starfall] KaTeX not loaded — check the <head> for auto-render');
    return;
  }
  try{
    renderMathInElement(el, {
      delimiters: [
        {left:'$$', right:'$$', display:true},
        {left:'\\[', right:'\\]', display:true},
        {left:'\\(', right:'\\)', display:false},
        {left:'$',  right:'$',  display:false}
      ],
      ignoredTags: ['script','noscript','style','textarea','pre','code','option'],
      throwOnError: false,
      errorColor: '#f87171'
    });
  }catch(e){ console.warn('[Starfall] KaTeX render failed:', e.message); }
}
function fmtAi(t){
  var mathBlocks=[];
  var text=t.replace(/(\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\))/g, function(m){ mathBlocks.push(m); return '%%MATHBLOCK'+(mathBlocks.length-1)+'%%'; });
  text=esc(text)
    .replace(/```(\w*)\n?([\s\S]*?)```/g,function(_,l,c){ return '<pre><code>'+c+'</code></pre>'; })
    .replace(/`([^`]+)`/g,'<code>$1</code>')
    .replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>')
    .replace(/\*(.+?)\*/g,'<em>$1</em>')
    .replace(/\n\n/g,'<br><br>')
    .replace(/\n/g,'<br>');
  text=text.replace(/%%MATHBLOCK(\d+)%%/g, function(_,i){ return mathBlocks[+i]; });
  return text;
}
function addAiMsg(text,who){
  var el=$('ai-msgs');
  var content=$('ai-content');
  if(content) content.classList.add('has-messages');
  if(who==='user' && aiHistory.length===0){
    var title=text.length>34?text.slice(0,31)+'...':text;
    updateAiTitle(title);
  }
  var d=document.createElement('div');
  d.className='msg '+who;
  if(who==='user'){ d.textContent=text; }
  else { d.innerHTML=fmtAi(text); renderMath(d); }
  el.appendChild(d); el.scrollTop=el.scrollHeight;
}
function addAiTyping(id){ var el=$('ai-msgs'); var d=document.createElement('div'); d.className='typing-ind'; d.id=id; d.innerHTML='<span></span><span></span><span></span>'; el.appendChild(d); el.scrollTop=el.scrollHeight; }
function removeAiTyping(id){ var e=$(id); if(e) e.remove(); }
function clearAiHistory(){ aiHistory=[]; $('ai-msgs').innerHTML=''; }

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
window.setReply = setReply;
window.clearReply = clearReply;
window.openTimeoutModal = openTimeoutModal;

function bootApp(){ console.log('[Starfall] booting'); initCloak(); refreshPfp(); loadGames(); }
if(document.readyState==='complete' || document.readyState==='interactive'){ setTimeout(bootApp,0); }
else { document.addEventListener('DOMContentLoaded',bootApp); }
/* ========================================================= */
/* === STARFALL OVERRIDES (Do not delete) === */
/* ========================================================= */

renderStarShop = function() {
  if(!shopState) return;
  var balanceEl=$('shop-balance'); if(balanceEl) balanceEl.textContent=shopState.stars.toLocaleString()+' Stars';
  var earningsEl=$('shop-earnings'); if(earningsEl) earningsEl.textContent='Daily login: +'+shopState.dailyLoginReward+' Stars once per day · Public chat: +'+shopState.chatMessageReward+' Star per eligible message, up to '+shopState.chatDailyRewardCap+' Stars/day (one reward per minute).';
  var equippedItems=Object.keys(shopState.equipped||{}).map(function(category){ return (shopState.catalog||[]).find(function(item){ return item.id===shopState.equipped[category]; }); }).filter(Boolean);
  var eqEl=$('shop-equipped-status');
  if(eqEl) eqEl.textContent=equippedItems.length ? 'Equipped: '+equippedItems.map(function(item){ return item.name; }).join(', ')+'. One item per cosmetic type.' : 'No rewards equipped. You can equip one item per cosmetic type.';
  var grantEl=$('shop-grant'); if(grantEl) grantEl.hidden=!shopState.canGrant;
  var owned=shopState.owned||[], equipped=shopState.equipped||{}, catalog=shopState.catalog||[];
  var pillDefs=[['all','All'],['decoration','Avatar decorations'],['effect','Profile effects'],['nameplate','Nameplates']];
  var counts={all:catalog.length};
  pillDefs.forEach(function(p){ if(p[0]!=='all') counts[p[0]]=catalog.filter(function(i){ return i.category===p[0]; }).length; });
  var pillWrap=$('shop-pills');
  if(pillWrap){
    pillWrap.innerHTML=pillDefs.map(function(p){
      var n=counts[p[0]]||0;
      if(n===0 && p[0]!=='all') return '';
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
  grid.innerHTML=items.length?items.map(renderShopCard).join(''):'<div class="shop-empty">No items match your search.</div>';
};

  

 



setShopFilter = function(f){ shopFilter=f; renderStarShop(); };
setShopSearch = function(v){ shopQuery=v; renderStarShop(); };
var shopFilter='all';
var shopQuery='';

applyShopCosmetics = function(cosmetics) {
  Object.keys(cosmetics).forEach(function(userKey){
    document.querySelectorAll('[data-cosmetic-user="'+userKey+'"]').forEach(function(root){
      var oldTag=root.querySelector('.sf-name-tag'); if(oldTag) oldTag.remove();
      root.querySelectorAll('.gc-member-avatar,.sf-profile-av,.sf-msg-avatar').forEach(function(avatar){ avatar.classList.remove('shop-frame'); avatar.style.removeProperty('--shop-color'); avatar.style.removeProperty('--shop-style'); });
      root.querySelectorAll('.shop-has-deco').forEach(function(avatar){ avatar.classList.remove('shop-has-deco'); });
      root.classList.remove('shop-has-effect');
      if(root.dataset.shopNameplateClass){ root.classList.remove(root.dataset.shopNameplateClass); root.classList.remove('shop-nameplate','shop-nameplate--image'); root.style.removeProperty('--shop-nameplate-image'); delete root.dataset.shopNameplateClass; }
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
      var decoration=items.decoration;
      if(decoration&&decoration.asset){
        root.querySelectorAll('.gc-member-avatar,.sf-profile-av').forEach(function(avatar){
          var existing=avatar.querySelector('.shop-avatar-decoration');
          if(existing && existing.getAttribute('src')===decoration.asset){ avatar.classList.add('shop-has-deco'); return; }
          if(existing) existing.remove();
          var overlay=document.createElement('img'); overlay.className='shop-avatar-decoration'; overlay.src=decoration.asset; overlay.alt=''; overlay.decoding='async'; overlay.draggable=false; avatar.classList.add('shop-has-deco'); avatar.appendChild(overlay);
        });
      }
      var effect=items.effect;
      if(effect&&effect.asset&&root.id==='profile-modal-inner'){
        var existingEffect=root.querySelector('.shop-profile-effect');
        if(existingEffect && existingEffect.getAttribute('src')===effect.asset){ root.classList.add('shop-has-effect'); return; }
        if(existingEffect) existingEffect.remove();
        var effectEl=document.createElement('img'); effectEl.className='shop-profile-effect'; effectEl.src=effect.asset; effectEl.onerror=function(){ console.warn('[Starfall] effect 404:',effect.asset); }; effectEl.alt=''; effectEl.decoding='async'; effectEl.draggable=false; root.classList.add('shop-has-effect'); root.appendChild(effectEl);
      }
      var theme=items.theme;
      if(theme){ root.querySelectorAll('.gc-bubble').forEach(function(bubble){ bubble.classList.add('shop-theme'); bubble.style.setProperty('--shop-color',theme.color); }); }
      var nameplate=items.nameplate;
      if(nameplate&&root.classList.contains('gc-member')){
        var className='shop-nameplate--'+String(nameplate.style||'starlit').replace(/[^a-z0-9-]/gi,'');
        root.classList.add('shop-nameplate',className); root.dataset.shopNameplateClass=className; root.style.setProperty('--shop-color',nameplate.color);
        if(nameplate.asset&&/^https:\/\//.test(nameplate.asset)){ root.classList.add('shop-nameplate--image'); root.style.setProperty('--shop-nameplate-image','url("'+nameplate.asset+'")'); }
      }
    });
  });
};

// Name Style
var NAME_COLORS=['#f472b6','#22d3ee','#fbbf24','#ef4444','#a78bfa','#34d399','#f9fafb'];
var NAME_GRADIENTS=['linear-gradient(90deg,#34d399,#22d3ee,#818cf8)','linear-gradient(90deg,#fb7185,#fbbf24)','linear-gradient(90deg,#c4b5fd,#7c3aed,#1e1b4b)','linear-gradient(90deg,#22d3ee,#c084fc)'];
var nameStyleDraft={type:'solid',color:'#f472b6',gradient:NAME_GRADIENTS[0],glow:false,font:''};
parseNameStyle = function(raw){ if(!raw || typeof raw!=='object') return null; var out={}; if(raw.type==='gradient' && typeof raw.gradient==='string' && /^linear-gradient\(/i.test(raw.gradient)){ out.type='gradient'; out.gradient=raw.gradient; } else if(typeof raw.color==='string' && /^#[0-9a-f]{3,8}$/i.test(raw.color)){ out.type='solid'; out.color=raw.color; } else return null; if(raw.glow===true) out.glow=true; if(raw.font==='serif'||raw.font==='mono') out.font=raw.font; return out; };
normalizeNameStyle = function(d){ if(!d) return null; var out={}; if(d.type==='gradient'){ out.type='gradient'; out.gradient=d.gradient||NAME_GRADIENTS[0]; } else { out.type='solid'; out.color=d.color||'#f472b6'; } if(d.glow) out.glow=true; if(d.font==='serif'||d.font==='mono') out.font=d.font; return out; };
applyNameStyle = function(el, style){ if(!el || !style) return; el.style.removeProperty('background-image'); el.style.removeProperty('background-clip'); el.style.removeProperty('-webkit-background-clip'); el.style.removeProperty('-webkit-text-fill-color'); el.style.removeProperty('text-shadow'); el.style.removeProperty('font-family'); el.classList.remove('name-gradient'); if(style.type==='gradient' && style.gradient){ el.classList.add('name-gradient'); el.style.backgroundImage=style.gradient; el.style.setProperty('-webkit-background-clip','text'); el.style.backgroundClip='text'; el.style.setProperty('-webkit-text-fill-color','transparent'); el.style.color='transparent'; } else if(style.color){ el.style.removeProperty('-webkit-text-fill-color'); el.style.color=style.color; } if(style.glow){ var g=style.type==='solid'?style.color:'#c4b5fd'; el.style.textShadow='0 0 8px '+g+', 0 0 16px '+g; } if(style.font==='serif') el.style.fontFamily='Georgia, "Times New Roman", serif'; else if(style.font==='mono') el.style.fontFamily='ui-monospace, "SF Mono", Menlo, Consolas, monospace'; };
loadNameStyle = async function(){ if(!db || !gcUser){ nameStyleDraft={type:'solid',color:'#f472b6',gradient:NAME_GRADIENTS[0],glow:false,font:''}; renderNameStyleEditor(); return; } try{ var snap=await db.ref('users/'+key(gcUser)+'/nameStyle').get(); var saved=snap.exists()?snap.val():null; gcNameStyle=saved||null; if(saved){ nameStyleDraft={type:saved.type==='gradient'?'gradient':'solid',color:saved.color||'#f472b6',gradient:saved.gradient||NAME_GRADIENTS[0],glow:saved.glow===true,font:saved.font||''}; } else { nameStyleDraft={type:'solid',color:'#f472b6',gradient:NAME_GRADIENTS[0],glow:false,font:''}; } }catch(e){} renderNameStyleEditor(); };
renderNameStyleEditor = function(){
  var preview=$('name-style-preview'); if(preview){ preview.textContent=gcUser||'you'; preview.style.removeProperty('background-image'); preview.style.removeProperty('background-clip'); preview.style.removeProperty('-webkit-background-clip'); preview.style.removeProperty('-webkit-text-fill-color'); preview.style.removeProperty('text-shadow'); preview.style.removeProperty('font-family'); preview.style.color='#fff'; var ps=normalizeNameStyle(nameStyleDraft); if(ps) applyNameStyle(preview, ps); }
  var swatches=$('name-style-swatches'); if(swatches){ swatches.innerHTML=NAME_COLORS.map(function(c){ return '<button type="button" class="name-swatch'+(nameStyleDraft.type==='solid'&&nameStyleDraft.color===c?' active':'')+'" style="--swatch:'+c+'" onclick="pickNameColor(\''+c+'\')" aria-label="Color '+c+'"></button>'; }).join(''); }
  var gradWrap=$('name-style-gradients'); if(gradWrap){ gradWrap.innerHTML=NAME_GRADIENTS.map(function(g,idx){ return '<button type="button" class="name-swatch name-swatch-grad'+(nameStyleDraft.type==='gradient'&&nameStyleDraft.gradient===g?' active':'')+'" style="background:'+g+'" onclick="pickNameGradient('+idx+')" aria-label="Gradient '+(idx+1)+'"></button>'; }).join(''); }
  document.querySelectorAll('.name-style-toggle button').forEach(function(b){ b.classList.toggle('active', b.dataset.type===nameStyleDraft.type); });
  var solidRow=$('name-style-solid-row'), gradRow=$('name-style-gradient-row'); if(solidRow) solidRow.hidden=nameStyleDraft.type!=='solid'; if(gradRow) gradRow.hidden=nameStyleDraft.type!=='gradient';
  var glowEl=$('name-style-glow'); if(glowEl) glowEl.checked=!!nameStyleDraft.glow;
  var fontEl=$('name-style-font'); if(fontEl) fontEl.value=nameStyleDraft.font||'';
};
setNameStyleType = function(t){ nameStyleDraft.type=t; renderNameStyleEditor(); };
pickNameColor = function(c){ nameStyleDraft.color=c; nameStyleDraft.type='solid'; renderNameStyleEditor(); };
pickNameGradient = function(idx){ nameStyleDraft.gradient=NAME_GRADIENTS[idx]||NAME_GRADIENTS[0]; nameStyleDraft.type='gradient'; renderNameStyleEditor(); };
resetNameStyle = function(){ nameStyleDraft={type:'solid',color:'#f472b6',gradient:NAME_GRADIENTS[0],glow:false,font:''}; renderNameStyleEditor(); };
saveNameStyle = async function(){ if(!db || !gcUser) return; var glowEl=$('name-style-glow'); if(glowEl) nameStyleDraft.glow=glowEl.checked; var fontEl=$('name-style-font'); if(fontEl) nameStyleDraft.font=fontEl.value||''; var style=normalizeNameStyle(nameStyleDraft); try{ await db.ref('users/'+key(gcUser)+'/nameStyle').set(style); gcNameStyle=style; delete userCache[key(gcUser)]; try{ await db.ref('presence/'+key(gcUser)).update({nameStyle:style}); }catch(e){} renderNameStyleEditor(); renderSettingsProfileCard(); renderMemberList(); toast('Name style saved','success'); }catch(e){ toast('Could not save name style: '+e.message,'warn'); } };

window.setNameStyleType=setNameStyleType; window.pickNameColor=pickNameColor; window.pickNameGradient=pickNameGradient; window.resetNameStyle=resetNameStyle; window.saveNameStyle=saveNameStyle; window.setShopFilter=setShopFilter; window.setShopSearch=setShopSearch;

// Gradient
var profileGradientDraft={a:'#7c3aed',b:'#22d3ee',angle:135};
normalizeProfileGradient = function(g){ if(!g||typeof g!=='object') return null; var ok=function(c){ return typeof c==='string'&&/^#[0-9a-f]{3,8}$/i.test(c); }; if(!ok(g.a)||!ok(g.b)) return null; var angle=Number(g.angle); if(!isFinite(angle)) angle=135; angle=Math.max(0,Math.min(360,angle)); return {a:g.a,b:g.b,angle:angle}; };
profileGradientCss = function(g){ return 'linear-gradient('+g.angle+'deg,'+g.a+','+g.b+')'; };
applyProfileGradient = function(root,value){ if(!root) return; var old=root.querySelector(':scope > .sf-profile-gradient'); if(old) old.remove(); var g=normalizeProfileGradient(value); if(!g) return; var layer=document.createElement('div'); layer.className='sf-profile-gradient'; layer.style.backgroundImage=profileGradientCss(g); root.insertBefore(layer,root.firstChild); };
renderGradientEditor = function(){
  var preview=$('gradient-preview'); if(preview) preview.style.backgroundImage=profileGradientCss(profileGradientDraft);
  var a=$('grad-color-a'), b=$('grad-color-b'), ang=$('grad-angle'), lbl=$('grad-angle-label');
  if(a) a.value=profileGradientDraft.a; if(b) b.value=profileGradientDraft.b; if(ang) ang.value=String(profileGradientDraft.angle); if(lbl) lbl.textContent=profileGradientDraft.angle+'°';
  if(preview) preview.textContent=gcUser||'your profile';
};
updateGradientDraft = function(){ var a=$('grad-color-a'), b=$('grad-color-b'), ang=$('grad-angle'); if(a) profileGradientDraft.a=a.value; if(b) profileGradientDraft.b=b.value; if(ang) profileGradientDraft.angle=Number(ang.value)||0; renderGradientEditor(); };
loadProfileGradient = async function(){ if(!db||!gcUser){ renderGradientEditor(); return; } try{ var snap=await db.ref('users/'+key(gcUser)+'/profileGradient').get(); var g=normalizeProfileGradient(snap.exists()?snap.val():null); profileGradientDraft=g||{a:'#7c3aed',b:'#22d3ee',angle:135}; }catch(e){} renderGradientEditor(); };
saveProfileGradient = async function(){ if(!db||!gcUser) return; var g=normalizeProfileGradient(profileGradientDraft); try{ await db.ref('users/'+key(gcUser)+'/profileGradient').set(g); delete userCache[key(gcUser)]; var inner=$('profile-modal-inner'); if(inner&&inner.dataset.cosmeticUser===key(gcUser)) applyProfileGradient(inner,g); toast('Profile gradient saved','success'); }catch(e){ toast('Could not save gradient: '+e.message,'warn'); } };
resetProfileGradient = async function(){ if(!db||!gcUser) return; profileGradientDraft={a:'#7c3aed',b:'#22d3ee',angle:135}; renderGradientEditor(); try{ await db.ref('users/'+key(gcUser)+'/profileGradient').remove(); delete userCache[key(gcUser)]; var inner=$('profile-modal-inner'); if(inner) applyProfileGradient(inner,null); }catch(e){} };
window.updateGradientDraft=updateGradientDraft; window.saveProfileGradient=saveProfileGradient; window.resetProfileGradient=resetProfileGradient;

renderSettingsProfileCard = function(){
  var av=$('settings-profile-av'), nameEl=$('settings-profile-name'), handle=$('settings-profile-handle'), banner=$('settings-profile-banner');
  if(av){ if(gcPfp && (gcPfp.indexOf('data:')===0 || gcPfp.indexOf('http')===0)) av.innerHTML='<img src="'+escAttr(gcPfp)+'" alt="">'; else if(gcPfp) av.innerHTML=esc(gcPfp); else av.innerHTML=esc(initial(gcUser||'')); }
  if(nameEl){ nameEl.textContent=gcUser||'not signed in'; nameEl.style.removeProperty('background-image'); nameEl.style.removeProperty('background-clip'); nameEl.style.removeProperty('-webkit-background-clip'); nameEl.style.removeProperty('-webkit-text-fill-color'); nameEl.style.removeProperty('text-shadow'); nameEl.style.removeProperty('font-family'); nameEl.style.color='#fff'; if(gcNameStyle){ var st=parseNameStyle(gcNameStyle); if(st) applyNameStyle(nameEl, st); } }
  if(handle) handle.textContent='@'+(key(gcUser||'')||'you');
  if(banner && gcUser){ getUserData(key(gcUser)).then(function(data){ banner.innerHTML=''; var parsed=data&&data.profileBanner?parseBannerValue(data.profileBanner):null; if(parsed){ var img=document.createElement('img'); img.src=parsed.url; img.alt=''; img.className='settings-profile-banner-img'; banner.appendChild(img); } }); }
};

openProfile = async function(userKey, editable){
  if(!db || !userKey) return;
  var modal=ensureProfileModal(); var inner=$('profile-modal-inner');
  modal.style.display='flex'; inner.innerHTML='<div style="text-align:center;padding:20px;color:#6b6b75">loading…</div>';
  delete userCache[userKey];
  var data=await getUserData(userKey);
  if(!data){ inner.innerHTML='<div style="text-align:center;padding:20px;color:#f87171">user not found</div>'; return; }
  var isMe = key(gcUser||'')===userKey; var canEdit = editable !== false && isMe; var isFriend = !!myFriends[userKey]; var badges = data.badges || {}; var stats = data.stats || {};
  var html='<div class="sf-profile-av">'; if(data.pfp && (data.pfp.indexOf('data:')===0 || data.pfp.indexOf('http')===0)) html+='<img src="'+escAttr(data.pfp)+'">'; else if(data.pfp) html+=esc(data.pfp); else html+=esc(initial(data.username)); html+='</div>';
  html+='<div class="sf-profile-name"><span class="sf-profile-name-text">'+esc(data.username)+'</span>';
  var isAdm = CONFIG.admins.super.concat(CONFIG.admins.limited).some(function(a){ return a.toLowerCase()===(data.username||'').toLowerCase(); }); if(isAdm) html+=' <span class="gc-badge">ADMIN</span>'; if(isOwnerName(data.username)) html+=' <span class="gc-badge" style="background:rgba(217,70,239,.3);color:#f0abfc">OWNER</span>'; html+='</div>';
  if(!canEdit){ html+='<div class="sf-profile-status">'+(data.status?esc(data.status):'')+'</div>'; if(data.bio) html+='<div class="sf-profile-bio">'+esc(data.bio)+'</div>'; if(data.thought) html+='<div class="sf-profile-thought-input" style="text-align:center;font-style:italic;color:#7c7c8a">"'+esc(data.thought)+'"</div>'; html+='<div class="sf-profile-meta">joined '+fmtDate(data.createdAt)+'</div>'; } 
  else { html+='<div class="sf-profile-meta">joined '+fmtDate(data.createdAt)+'</div>'; html+='<div class="sf-profile-bio-label">status</div><input type="text" class="sf-status-input" id="pf-status-input" maxlength="40" placeholder="set your status..." value="'+escAttr(data.status||'')+'" />'; html+='<div class="sf-profile-bio-label">bio</div><textarea class="sf-profile-edit-field" id="pf-bio-input" maxlength="300" placeholder="write a bio...">'+esc(data.bio||'')+'</textarea>'; html+='<div class="sf-profile-bio-label">thought of the day</div><input type="text" class="sf-profile-thought-input" id="pf-thought-input" maxlength="140" placeholder="a thought..." value="'+escAttr(data.thought||'')+'" />'; html+='<button class="sf-profile-save btn primary block" id="pf-save">Save profile</button>'; }
  html+='<div class="sf-profile-stats"><span>💬 '+(stats.messages||0)+' msgs</span><span>⚡ '+(stats.reactions||0)+' reacts</span></div>'; html+=renderBadges(badges); html+='<div class="sf-profile-actions">'; if(canEdit){ html+='<button class="btn" onclick="closeModal(\'profile-modal\')">Close</button>'; } else { if(isFriend) html+='<button class="btn" id="pf-unfriend">Unfriend</button>'; else html+='<button class="btn primary" id="pf-addfriend">Add Friend</button>'; html+='<button class="btn" id="pf-dm">DM</button>'; } html+='</div>';
  inner.innerHTML=html; inner.dataset.cosmeticUser=userKey;
  applyCustomProfileBanner(inner,data.profileBanner||'');
  applyProfileGradient(inner,data.profileGradient||null);
  var pNameText=inner.querySelector('.sf-profile-name-text'); if(pNameText){ var pStyle=parseNameStyle(data.nameStyle); if(pStyle) applyNameStyle(pNameText, pStyle); }
  queueCosmeticHydration([data.username]);
  if(canEdit){ var sb=$('pf-save'); if(sb) sb.onclick=async function(){ var statusV = $('pf-status-input').value.trim(); var bioV = $('pf-bio-input').value.trim(); var thoughtV = $('pf-thought-input').value.trim(); try{ await db.ref('users/'+userKey).update({ status: statusV || null, bio: bioV || null, thought: thoughtV || null }); delete userCache[userKey]; toast('profile saved','success'); }catch(e){ toast('failed: '+e.message,'warn'); } }; } 
  else { var ab=$('pf-addfriend'); if(ab) ab.onclick=function(){ sendFriendRequest(userKey,data.username); }; var ub=$('pf-unfriend'); if(ub) ub.onclick=function(){ removeFriend(userKey); }; var db2=$('pf-dm'); if(db2) db2.onclick=function(){ closeModal('profile-modal'); startDmTo(data.username); }; }
};

resolveProxyAddress = function(raw){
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

renderSettingsProfileCard = function(){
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
          banner.appendChild(img);
        }
      }
    }).catch(function(){});
  }
};
window.renderSettingsProfileCard = renderSettingsProfileCard;

// Refresh settings card after any profile save
var _origOpenProfile = openProfile;
openProfile = async function(userKey, editable){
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

renderNameStyleEditor = function(){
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

setNameStyleType = function(t){ nameStyleDraft.type=t; renderNameStyleEditor(); scheduleNameStyleSave(); };
pickNameColor = function(c){ nameStyleDraft.color=c; nameStyleDraft.type='solid'; renderNameStyleEditor(); scheduleNameStyleSave(); };
pickNameGradient = function(idx){ nameStyleDraft.gradient=NAME_GRADIENTS[idx]||NAME_GRADIENTS[0]; nameStyleDraft.type='gradient'; renderNameStyleEditor(); scheduleNameStyleSave(); };
resetNameStyle = function(){ nameStyleDraft={type:'solid',color:'#f472b6',gradient:NAME_GRADIENTS[0],glow:false,font:''}; renderNameStyleEditor(); scheduleNameStyleSave(); };
updateNameStyleDraft = function(){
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

saveNameStyle = async function(silent){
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

renderGradientEditor = function(){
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
    if(g){
      var layer=document.createElement('div');
      layer.className='sf-profile-gradient';
      layer.style.backgroundImage=profileGradientCss(g);
      card.insertBefore(layer, card.firstChild);
    }
  }
};

updateGradientDraft = function(){
  var a=$('grad-color-a'), b=$('grad-color-b'), ang=$('grad-angle');
  if(a) profileGradientDraft.a=a.value;
  if(b) profileGradientDraft.b=b.value;
  if(ang) profileGradientDraft.angle=Number(ang.value)||0;
  renderGradientEditor();
  scheduleGradientSave();
};
window.updateGradientDraft=updateGradientDraft;

saveProfileGradient = async function(silent){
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

resetProfileGradient = async function(){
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

refreshPfp = function(){
  var card=$('pfp-card'); if(!card) return; card.style.display='block';
  var editor=$('pfp-editor'), lo=$('pfp-logged-out');
  if(!gcUser){ if(lo) lo.style.display='block'; if(editor) editor.style.display='none'; return; }
  if(lo) lo.style.display='none'; if(editor) editor.style.display='block';
  renderPfpDisplay(); renderSettingsProfileCard();
  getUserData(key(gcUser)).then(function(data){ renderCustomProfileBannerPreview(data&&data.profileBanner||''); });
  loadNameStyle(); loadProfileGradient();
  if(!$('pfp-grid').children.length){ PFP_EMOJIS.forEach(function(e){ var d=document.createElement('div'); d.className='pfp-opt'; d.textContent=e; d.onclick=function(){ setPfp(e); }; $('pfp-grid').appendChild(d); }); }
};

window.goTab = function(id,el){
  currentTab=id;
  if(id !== 'chat'){ clearReply('global'); clearReply('dm'); clearReply('group'); }
  $$('.tab').forEach(function(t){ t.classList.remove('active'); });
  $$('.nav-link').forEach(function(n){ n.classList.remove('active'); });
  var tab=$(id); if(tab) tab.classList.add('active'); if(el) el.classList.add('active');
  if(id!=='proxy') proxyExitFs();
  var main=$('main-area'); main.classList.toggle('route-visible',id!=='proxy');
  main.style.cssText='padding:0;overflow:hidden;height:100%;display:flex;flex-direction:column;';
  setAppRoute(id==='chat'&&!gcUser?'login':(STARFALL_APP_ROUTES[id]||id));
  if(id==='settings'){ refreshPfp(); try{ renderNameStyleEditor(); renderGradientEditor(); }catch(e){} }
  if(id==='shop') loadStarShop();
  if(id==='proxy') loadProxyTab();
};

/* --- Bulletproof Overrides --- */
shopItemPreview = function(item) {
  var pfp = gcPfp || '';
  var who = gcUser || 'you';
  
  function getAvatar() {
    if (pfp && (pfp.indexOf('data:') === 0 || pfp.indexOf('http') === 0)) return '<img src="' + escAttr(pfp) + '" alt="">';
    if (pfp) return esc(pfp);
    return esc(initial(gcUser || 'S'));
  }

  if (item.category === 'decoration') {
    return `<div class="shop-preview-deco-row"><div class="shop-preview-avatar-wrap"><div class="shop-preview-avatar-img">${getAvatar()}</div><img class="shop-deco-img" src="${escAttr(item.asset)}" alt="" loading="lazy"></div><div class="shop-preview-deco-name">${esc(who)}</div></div>`;
  }

  if (item.category === 'effect') {
    return `<div class="shop-preview-profile" style="background-image: url('${escAttr(item.asset)}')"><div class="shop-preview-effect-overlay"><div class="shop-preview-profile-av">${getAvatar()}</div><div class="shop-preview-profile-name">${esc(who)}</div></div></div>`;
  }

  if (item.category === 'nameplate') {
    var styleAttr = item.asset ? ` style="--np:url(${escAttr(item.asset)})"` : '';
    return `<div class="shop-preview-nameplate-real"${item.asset ? ' data-has-img="1"' : ''}${styleAttr}><div class="shop-np-av">${getAvatar()}</div><div class="shop-np-name">${esc(who)}</div></div>`;
  }

  return `<div class="shop-preview-fallback">${esc(item.name)}</div>`;
};

window.goTab = function(id, el) {
  currentTab = id;
  if (id !== 'chat') { 
    clearReply('global'); 
    clearReply('dm'); 
    clearReply('group'); 
  }
  document.querySelectorAll('.tab').forEach(function(t){ t.classList.remove('active'); });
  document.querySelectorAll('.nav-link').forEach(function(n){ n.classList.remove('active'); });
  
  var tab = document.getElementById(id); 
  if (tab) tab.classList.add('active'); 
  if (el) el.classList.add('active');
  
  if (id !== 'proxy') proxyExitFs();
  
  var main = document.getElementById('main-area'); 
  if (main) {
    main.classList.toggle('route-visible', id !== 'proxy');
    main.style.cssText = 'padding:0;overflow:hidden;height:100%;display:flex;flex-direction:column;';
  }
  
  setAppRoute(id === 'chat' && !gcUser ? 'login' : (STARFALL_APP_ROUTES[id] || id));
  
  if (id === 'settings') { 
    refreshPfp(); 
    try { 
      renderNameStyleEditor(); 
      renderGradientEditor(); 
    } catch(e) {} 
  }
  if (id === 'shop') loadStarShop();
  if (id === 'proxy') loadProxyTab();
};

/* ── Game Vault: categories, popular, warnings ── */
var GAME_WARNINGS = [
  { match: ['buckshot'], title: 'Buckshot Roulette', slow: true, lowfps: true, message: 'This game takes a while to load on first play and may run at low FPS.' },
  { match: ['doom-3','doom 3'], title: 'Doom 3', slow: true, lowfps: true, message: 'Heavy 3D game — slow first load, low FPS on slower devices.' }
];
function getGameWarning(g) {
  if (!g) return null;
  var n = (g.name || '').toLowerCase();
  var u = (g.url || '').toLowerCase();
  for (var i = 0; i < GAME_WARNINGS.length; i++) {
    var w = GAME_WARNINGS[i];
    for (var j = 0; j < w.match.length; j++) {
      var m = w.match[j];
      if (n.indexOf(m) !== -1 || u.indexOf(m) !== -1) return w;
    }
  }
  return null;
}

var _pendingWarnUrl = null;
launchGame = function(url) {
  var g = null;
  for (var i = 0; i < games.length; i++) if (games[i].url === url) { g = games[i]; break; }
  var w = g ? getGameWarning(g) : null;
  if (w) {
    _pendingWarnUrl = url;
    var titleEl  = document.getElementById('game-warn-title');
    var bodyEl   = document.getElementById('game-warn-body');
    var badgesEl = document.getElementById('game-warn-badges');
    if (titleEl) titleEl.textContent = w.title || 'Heads up';
    if (bodyEl)  bodyEl.textContent  = w.message || '';
    var badges = '';
    if (w.slow)   badges += '<span><i data-lucide="clock"></i>Slow load</span>';
    if (w.lowfps) badges += '<span><i data-lucide="activity"></i>Low FPS</span>';
    if (badgesEl) badgesEl.innerHTML = badges;
    if (window.lucide && lucide.createIcons) { try { lucide.createIcons(); } catch(e) {} }
    var modal = document.getElementById('game-warning-modal');
    if (modal) modal.style.display = 'flex';
    return;
  }
  _doLaunchGame(url);
};
window.launchGame = launchGame;

function _doLaunchGame(url) {
  if (!url) return;
  currentGameUrl = url;
  var frame = document.getElementById('game-frame');
  if (frame) frame.src = url;
  var view = document.getElementById('game-view');
  if (view) view.classList.add('open');
  if (typeof recordGamePlay === 'function') { try { recordGamePlay(); } catch(e) {} }
}

document.addEventListener('DOMContentLoaded', function() {
  var contBtn = document.getElementById('game-warn-continue');
  if (contBtn) contBtn.onclick = function() {
    var url = _pendingWarnUrl;
    _pendingWarnUrl = null;
    if (typeof closeModal === 'function') closeModal('game-warning-modal');
    if (url) _doLaunchGame(url);
  };
});

/* ── AI: proper chat history ── */
var AI_CHATS_KEY = 'starfall_ai_chats_v1';
var AI_CURRENT_KEY = 'starfall_ai_current_v1';

function aiLoadChats() { try { return JSON.parse(localStorage.getItem(AI_CHATS_KEY) || '[]'); } catch(e) { return []; } }
function aiSaveChats(c) { try { localStorage.setItem(AI_CHATS_KEY, JSON.stringify(c)); } catch(e) {} }
function aiGetCurrentId() { try { return localStorage.getItem(AI_CURRENT_KEY) || null; } catch(e) { return null; } }
function aiSetCurrentId(id) { try { localStorage.setItem(AI_CURRENT_KEY, id); } catch(e) {} }

function aiRenderHistoryList() {
  var wrap = document.getElementById('ai-history-list');
  if (!wrap) return;
  var chats = aiLoadChats();
  var currentId = aiGetCurrentId();
  if (!chats.length) { wrap.innerHTML = '<div class="ai-history-empty">No chats yet</div>'; return; }
  var html = '';
  var sorted = chats.slice().sort(function(a,b){ return (b.updatedAt||0) - (a.updatedAt||0); });
  sorted.forEach(function(c){
    var active = c.id === currentId ? ' active' : '';
    var title = c.title || 'Untitled';
    html += '<button type="button" class="ai-history-item' + active + '" onclick="aiSwitchChat(\'' + c.id + '\')"><i data-lucide="message-circle"></i><span>' + esc(title) + '</span></button>';
  });
  wrap.innerHTML = html;
  if (window.lucide && lucide.createIcons) { try { lucide.createIcons(); } catch(e) {} }
}

function aiSaveCurrentMessages(msgs) {
  var chats = aiLoadChats();
  var id = aiGetCurrentId();
  for (var i = 0; i < chats.length; i++) {
    if (chats[i].id === id) {
      chats[i].messages = msgs || [];
      chats[i].updatedAt = Date.now();
      if (chats[i].title === 'New Chat' || !chats[i].title) {
        var firstUser = (msgs || []).filter(function(m){ return m.role === 'user'; })[0];
        if (firstUser && firstUser.text) chats[i].title = firstUser.text.slice(0, 40);
      }
      aiSaveChats(chats);
      aiRenderHistoryList();
      return;
    }
  }
}

function aiSwitchChat(id) {
  if (typeof aiMsgs !== 'undefined' && aiMsgs.length) aiSaveCurrentMessages(aiMsgs);
  aiSetCurrentId(id);
  var chats = aiLoadChats();
  var current = chats.filter(function(c){ return c.id === id; })[0];
  var msgs = (current && current.messages) || [];
  if (typeof aiMsgs !== 'undefined') { aiMsgs.length = 0; msgs.forEach(function(m){ aiMsgs.push(m); }); }
  var el = document.getElementById('ai-msgs');
  if (el) {
    el.innerHTML = '';
    msgs.forEach(function(m){
      var div = document.createElement('div');
      div.className = 'msg ' + (m.role === 'user' ? 'user' : 'bot');
      div.textContent = m.text;
      el.appendChild(div);
    });
  }
  var content = document.getElementById('ai-content');
  if (content) content.classList.toggle('has-messages', msgs.length > 0);
  var titleEl = document.getElementById('ai-chat-title');
  if (titleEl) titleEl.textContent = (current && current.title) || 'New Chat';
  aiRenderHistoryList();
}
window.aiSwitchChat = aiSwitchChat;

newAiChat = function() {
  if (typeof aiMsgs !== 'undefined' && aiMsgs.length) aiSaveCurrentMessages(aiMsgs);
  var newId = 'chat_' + Date.now() + '_' + Math.random().toString(36).slice(2,8);
  var chats = aiLoadChats();
  chats.push({ id: newId, title: 'New Chat', messages: [], createdAt: Date.now(), updatedAt: Date.now() });
  aiSaveChats(chats);
  aiSetCurrentId(newId);
  if (typeof aiMsgs !== 'undefined') aiMsgs.length = 0;
  var el = document.getElementById('ai-msgs');
  if (el) el.innerHTML = '';
  var content = document.getElementById('ai-content');
  if (content) content.classList.remove('has-messages');
  var titleEl = document.getElementById('ai-chat-title');
  if (titleEl) titleEl.textContent = 'New Chat';
  aiRenderHistoryList();
};
window.newAiChat = newAiChat;

document.addEventListener('DOMContentLoaded', function(){
  var chats = aiLoadChats();
  if (!chats.length) {
    var id = 'chat_' + Date.now();
    chats.push({ id: id, title: 'New Chat', messages: [], createdAt: Date.now(), updatedAt: Date.now() });
    aiSaveChats(chats);
    aiSetCurrentId(id);
  } else if (!aiGetCurrentId()) {
    aiSetCurrentId(chats[chats.length - 1].id);
  }
  aiRenderHistoryList();
});

/* ── BULLETPROOF RANDOM (Replaces the old version) ── */
function _sfLaunchRandomGame() {
  var pool = (typeof games !== 'undefined' && Array.isArray(games)) ? games : [];
  
  // Skip Nite games (they block iframes and show black screens)
  var safe = [];
  for (var i = 0; i < pool.length; i++) {
    var g = pool[i];
    if (!g || !g.url) continue;
    if (g.url.toLowerCase().indexOf('nite.games') !== -1) continue;
    safe.push(g);
  }
  if (!safe.length) safe = pool;
  if (!safe.length) return;

  var pick = safe[Math.floor(Math.random() * safe.length)];
  var name = (pick && pick.name) ? pick.name : 'Game';

  if (typeof toast === 'function') {
    try { toast('Launching ' + name, 'success'); } catch(e) {}
  }

  // Launch directly — no warning modal for Random
  currentGameUrl = pick.url;
  var frame = document.getElementById('game-frame');
  if (frame) frame.src = pick.url;
  var view = document.getElementById('game-view');
  if (view) view.classList.add('open');
  try { recordGamePlay(); } catch(e) {}

  console.log('[Starfall] Random →', name, '→', pick.url);
}
window.launchRandomGame = _sfLaunchRandomGame;

/* Clone the button to strip ALL previous listeners, then add one clean click */
function _sfRebindRandom() {
  var btn = document.getElementById('vault-random-btn');
  if (!btn) {
    // Fallback: find by text if ID is missing
    var cands = document.querySelectorAll('.vault-actions .btn, .vault-hero .btn, #vault button');
    for (var i = 0; i < cands.length; i++) {
      if ((cands[i].textContent || '').toLowerCase().indexOf('random') !== -1) {
        btn = cands[i]; break;
      }
    }
  }
  if (!btn) { console.warn('[Starfall] Random button not found'); return; }
  if (btn._sfClean) return;  // already rebound
  
  var clone = btn.cloneNode(true);
  clone.id = 'vault-random-btn';
  clone._sfClean = true;
  clone.setAttribute('onclick', '');  // strip inline onclick
  clone.onclick = function(e) {
    e.preventDefault();
    e.stopPropagation();
    _sfLaunchRandomGame();
  };
  btn.parentNode.replaceChild(clone, btn);
  console.log('[Starfall] Random button rebound ✔');
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', _sfRebindRandom);
else _sfRebindRandom();
setTimeout(_sfRebindRandom, 500);
setTimeout(_sfRebindRandom, 1500);
/* ── Force-bind Random button (bypass onclick) ── */
(function(){
  function bindRandom() {
    // Try id first, fall back to finding by text
    var btn = document.getElementById('vault-random-btn');
    if (!btn) {
      var all = document.querySelectorAll('.vault-actions .btn, .vault-hero .btn');
      for (var i = 0; i < all.length; i++) {
        if ((all[i].textContent || '').toLowerCase().indexOf('random') !== -1) {
          btn = all[i];
          break;
        }
      }
    }
    if (!btn) {
      console.warn('[Starfall] Random button not found in DOM yet');
      return;
    }
    if (btn._randomBound) return;
    btn._randomBound = true;
    btn.onclick = null;  // kill any stale onclick
    btn.addEventListener('click', function(e){
      e.preventDefault();
      e.stopPropagation();
      console.log('[Starfall] Random clicked');
      if (typeof launchRandomGame === 'function') {
        launchRandomGame();
      } else {
        console.error('[Starfall] launchRandomGame is not defined');
      }
    });
    console.log('[Starfall] Random button bound ✔');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bindRandom);
  } else {
    bindRandom();
  }
  // Retry in case the vault section renders late
  setTimeout(bindRandom, 500);
  setTimeout(bindRandom, 1500);
  setTimeout(bindRandom, 3000);
})();

/* ── BULLETPROOF RANDOM ── */
function _sfLaunchRandomGame() {
  var pool = (typeof games !== 'undefined' && Array.isArray(games)) ? games : [];
  
  // Skip Nite games (they block iframes and show black screens)
  var safe = [];
  for (var i = 0; i < pool.length; i++) {
    var g = pool[i];
    if (!g || !g.url) continue;
    if (g.url.toLowerCase().indexOf('nite.games') !== -1) continue;
    safe.push(g);
  }
  if (!safe.length) safe = pool;
  if (!safe.length) return;

  var pick = safe[Math.floor(Math.random() * safe.length)];
  var name = (pick && pick.name) ? pick.name : 'Game';

  if (typeof toast === 'function') {
    try { toast('Launching ' + name, 'success'); } catch(e) {}
  }

  // Launch directly — no name/index lookup, no warning modal for Random
  currentGameUrl = pick.url;
  var frame = document.getElementById('game-frame');
  if (frame) frame.src = pick.url;
  var view = document.getElementById('game-view');
  if (view) view.classList.add('open');
  try { recordGamePlay(); } catch(e) {}

  console.log('[Starfall] Random →', name, '→', pick.url);
}
window.launchRandomGame = _sfLaunchRandomGame;

/* Clone the button to strip ALL previous listeners, then add one clean click */
function _sfRebindRandom() {
  var btn = document.getElementById('vault-random-btn');
  if (!btn) {
    // Fallback: find by text
    var cands = document.querySelectorAll('.vault-actions .btn, .vault-hero .btn, #vault button');
    for (var i = 0; i < cands.length; i++) {
      if ((cands[i].textContent || '').toLowerCase().indexOf('random') !== -1) {
        btn = cands[i]; break;
      }
    }
  }
  if (!btn) { console.warn('[Starfall] Random button not found'); return; }
  if (btn._sfClean) return;  // already rebound
  
  var clone = btn.cloneNode(true);
  clone.id = 'vault-random-btn';
  clone._sfClean = true;
  clone.setAttribute('onclick', '');  // strip inline onclick
  clone.onclick = function(e) {
    e.preventDefault();
    e.stopPropagation();
    _sfLaunchRandomGame();
  };
  btn.parentNode.replaceChild(clone, btn);
  console.log('[Starfall] Random button rebound ✔');
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', _sfRebindRandom);
else _sfRebindRandom();
setTimeout(_sfRebindRandom, 500);
setTimeout(_sfRebindRandom, 1500);

/* ── Warning modal: bulletproof continue ── */
window.sfWarnContinue = function() {
  var url = window._sfPendingWarnUrl;
  window._sfPendingWarnUrl = null;
  if (typeof closeModal === 'function') {
    try { closeModal('game-warning-modal'); } catch(e) {}
  }
  // Fallback close if closeModal fails
  var modal = document.getElementById('game-warning-modal');
  if (modal) modal.style.display = 'none';
  
  if (!url) { console.warn('[Starfall] no pending warn url'); return; }
  
  currentGameUrl = url;
  var frame = document.getElementById('game-frame');
  if (frame) frame.src = url;
  var view = document.getElementById('game-view');
  if (view) view.classList.add('open');
  try { recordGamePlay(); } catch(e) {}
  console.log('[Starfall] Warned game launched:', url);
};


window.launchGame = function(url) {
  var g = null;
  for (var i = 0; i < games.length; i++) if (games[i].url === url) { g = games[i]; break; }
  var w = g ? getGameWarning(g) : null;
  if (w) {
    window._sfPendingWarnUrl = url;
    var t = document.getElementById('game-warn-title');
    var b = document.getElementById('game-warn-body');
    var badgesEl = document.getElementById('game-warn-badges');
    if (t) t.textContent = w.title || 'Heads up';
    if (b) b.textContent = w.message || '';
    var badges = '';
    if (w.slow)   badges += '<span><i data-lucide="clock"></i>Slow load</span>';
    if (w.lowfps) badges += '<span><i data-lucide="activity"></i>Low FPS</span>';
    if (badgesEl) badgesEl.innerHTML = badges;
    if (window.lucide && lucide.createIcons) { try { lucide.createIcons(); } catch(e) {} }
    var modal = document.getElementById('game-warning-modal');
    if (modal) modal.style.display = 'flex';
    return;
  }
  // No warning — launch directly
  currentGameUrl = url;
  var frame = document.getElementById('game-frame');
  if (frame) frame.src = url;
  var view = document.getElementById('game-view');
  if (view) view.classList.add('open');
  try { recordGamePlay(); } catch(e) {}
};

/* ── Bulletproof game launcher (overwrites old ones) ── */
window._doLaunchGame = function(url) {
  if (!url) return;
  currentGameUrl = url;

  // Kill any existing overlay
  var old = document.getElementById('game-view');
  if (old) old.remove();

  // Build fresh — inline styles, attached straight to body
  var view = document.createElement('div');
  view.id = 'game-view';
  view.style.cssText =
    'position:fixed;top:0;left:0;right:0;bottom:0;' +
    'width:100vw;height:100vh;background:#000;' +
    'z-index:2147483647;display:block;';

  var bar = document.createElement('div');
  bar.style.cssText =
    'position:absolute;top:14px;left:14px;' +
    'z-index:2147483647;display:flex;gap:6px;';
  bar.innerHTML =
    '<button class="btn" onclick="closeGame()"><i data-lucide="x"></i>Close</button>' +
    '<button class="btn ghost" onclick="reloadGame()"><i data-lucide="rotate-cw"></i>Reload</button>' +
    '<button class="btn primary" onclick="openExternal()"><i data-lucide="external-link"></i>Open in New Tab</button>';

  var frame = document.createElement('iframe');
  frame.id = 'game-frame';
  frame.src = url;
  frame.allow = 'autoplay; fullscreen; camera; microphone; clipboard-read; clipboard-write; encrypted-media; picture-in-picture';
  frame.style.cssText =
    'position:absolute;top:0;left:0;width:100%;height:100%;' +
    'border:0;background:#000;';

  view.appendChild(bar);
  view.appendChild(frame);
  document.body.appendChild(view);

  if (window.lucide && lucide.createIcons) {
    try { lucide.createIcons(); } catch(e) {}
  }
  try { recordGamePlay(); } catch(e) {}
};

window.closeGame = function() {
  var v = document.getElementById('game-view');
  if (v) v.remove();
  currentGameUrl = '';
};

window.reloadGame = function() {
  var f = document.getElementById('game-frame');
  if (f) f.src = f.src;
};

window.openExternal = function() {
  if (currentGameUrl) window.open(currentGameUrl, '_blank', 'noopener,noreferrer');
};

/* Make sure launchGame uses this new launcher instead of the broken CSS one */
window.launchGame = function(url) {
  var g = null;
  for (var i = 0; i < games.length; i++) if (games[i].url === url) { g = games[i]; break; }
  var w = g ? getGameWarning(g) : null;
  
  if (w) {
    window._sfPendingWarnUrl = url;
    var t = document.getElementById('game-warn-title');
    var b = document.getElementById('game-warn-body');
    var badgesEl = document.getElementById('game-warn-badges');
    if (t) t.textContent = w.title || 'Heads up';
    if (b) b.textContent = w.message || '';
    var badges = '';
    if (w.slow)   badges += '<span><i data-lucide="clock"></i>Slow load</span>';
    if (w.lowfps) badges += '<span><i data-lucide="activity"></i>Low FPS</span>';
    if (badgesEl) badgesEl.innerHTML = badges;
    if (window.lucide && lucide.createIcons) { try { lucide.createIcons(); } catch(e) {} }
    var modal = document.getElementById('game-warning-modal');
    if (modal) modal.style.display = 'flex';
    return;
  }
  
  // No warning — call the new builder!
  _doLaunchGame(url);
};

/* ══════════════════════════════════════════════════════════════
   ABSOLUTE FINAL launchGame — self-contained, no dependencies
   ══════════════════════════════════════════════════════════════ */
window.launchGame = function(url) {
  if (!url) { console.warn('[SF] launchGame called with no url'); return; }
  console.log('[SF] launchGame →', url);

  // 1. Warning check (Buckshot + Doom 3 only)
  var g = null;
  for (var i = 0; i < games.length; i++) {
    if (games[i].url === url) { g = games[i]; break; }
  }
  var w = (g && typeof getGameWarning === 'function') ? getGameWarning(g) : null;
  if (w) {
    window._sfPendingWarnUrl = url;
    var t = document.getElementById('game-warn-title');
    var b = document.getElementById('game-warn-body');
    var badgesEl = document.getElementById('game-warn-badges');
    if (t) t.textContent = w.title || 'Heads up';
    if (b) b.textContent = w.message || '';
    var badges = '';
    if (w.slow)   badges += '<span><i data-lucide="clock"></i>Slow load</span>';
    if (w.lowfps) badges += '<span><i data-lucide="activity"></i>Low FPS</span>';
    if (badgesEl) badgesEl.innerHTML = badges;
    if (window.lucide && lucide.createIcons) { try { lucide.createIcons(); } catch(e) {} }
    var modal = document.getElementById('game-warning-modal');
    if (modal) modal.style.display = 'flex';
    console.log('[SF] warning shown, waiting for Continue');
    return;
  }

  // 2. No warning — open the game overlay
  currentGameUrl = url;

  // Remove any existing overlay (avoids stacking / stale styles)
  var old = document.getElementById('game-view');
  if (old) old.remove();

  // Create fresh overlay — inline style, max z-index, explicit size
  var overlay = document.createElement('div');
  overlay.id = 'game-view';
  overlay.setAttribute('style',
    'position:fixed !important;' +
    'top:0 !important;left:0 !important;' +
    'width:100vw !important;height:100vh !important;' +
    'background:#000 !important;' +
    'z-index:2147483647 !important;' +
    'display:block !important;' +
    'margin:0 !important;padding:0 !important;' +
    'visibility:visible !important;opacity:1 !important;'
  );

  var bar = document.createElement('div');
  bar.setAttribute('style',
    'position:absolute !important;top:14px !important;left:14px !important;' +
    'z-index:2147483647 !important;display:flex !important;gap:6px !important;'
  );
  bar.innerHTML =
    '<button class="btn" onclick="closeGame()">Close</button>' +
    '<button class="btn ghost" onclick="reloadGame()">Reload</button>' +
    '<button class="btn primary" onclick="openExternal()">Open in New Tab</button>';

  var frame = document.createElement('iframe');
  frame.id = 'game-frame';
  frame.src = url;
  frame.setAttribute('allow', 'autoplay; fullscreen; camera; microphone; clipboard-read; clipboard-write; encrypted-media; picture-in-picture');
  frame.setAttribute('style',
    'position:absolute !important;' +
    'top:0 !important;left:0 !important;' +
    'width:100% !important;height:100% !important;' +
    'border:0 !important;background:#000 !important;' +
    'display:block !important;'
  );

  overlay.appendChild(bar);
  overlay.appendChild(frame);
  document.body.appendChild(overlay);

  // Force layout refresh
  void overlay.offsetHeight;

  // Verify it landed
  var rect = overlay.getBoundingClientRect();
  console.log('[SF] overlay created:', rect.width + 'x' + rect.height);

  if (window.lucide && lucide.createIcons) { try { lucide.createIcons(); } catch(e) {} }
  try { recordGamePlay(); } catch(e) {}
};

window.closeGame = function() {
  var v = document.getElementById('game-view');
  if (v) v.remove();
  currentGameUrl = '';
  console.log('[SF] game closed');
};

window.reloadGame = function() {
  var f = document.getElementById('game-frame');
  if (f) f.src = f.src;
};

window.openExternal = function() {
  if (currentGameUrl) window.open(currentGameUrl, '_blank', 'noopener,noreferrer');
};

/* Continue button on warning modal */
window.sfWarnContinue = function() {
  var url = window._sfPendingWarnUrl;
  window._sfPendingWarnUrl = null;
  var m = document.getElementById('game-warning-modal');
  if (m) m.style.display = 'none';
  if (url) window.launchGame(url);
};

console.log('[Starfall] ready');
