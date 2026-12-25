(() => {
'use strict';

var $ = function (id) { return document.getElementById(id); };
var canvas = $('game');
var ctx = canvas.getContext('2d');
var hud = $('hud'), posEl = $('pos'), lapEl = $('lap'), speedEl = $('speed');
var timeEl = $('time'), bestlineEl = $('bestline'), progressEl = $('progress');
var centerEl = $('center'), nitroBtn = $('nitro');
var menuEl = $('menu'), overEl = $('over'), overTitle = $('overTitle');
var playBtn = $('playBtn'), againBtn = $('againBtn'), homeBtn = $('homeBtn');
var bestEl = $('best'), resultEl = $('result');

// ---------- constants ----------
var CAR_IMG = ['assets/vanta.png', 'assets/ion.png', 'assets/neon.png', 'assets/ember.png'].map(function (s) {
  var im = new Image(); im.src = s;
  im.onload = function () { try { renderCarPick(); } catch (e) {} };
  return im;
});
var SKY_IMG = new Image(); SKY_IMG.src = 'assets/skyline.jpg';
function imgOK(i) { return i && i.complete && i.naturalWidth > 0; }
var SEG_LEN = 200, RUMBLE = 3, LANES = 3, ROAD_W = 2200, DRAW_DIST = 200;
var CAM_H = 1050, FOV = 100, FOG_DENSITY = 4, CENTRIFUGAL = 0.32;
var CAM_DEPTH = 1 / Math.tan((FOV / 2) * Math.PI / 180);
var PLAYER_Z = CAM_H * CAM_DEPTH;
var MAX_SPEED = SEG_LEN * 60;            // 12000 units/s
var ACCEL = MAX_SPEED / 5;
var OFF_DECEL = -MAX_SPEED / 2;
var LAPS = 2, RIVALS = 7;
var NITRO_TIME = 2.8, NITRO_MULT = 1.45;

var LIME = '#C6F91F';
var NAVY = '#0B1020';
var GOLD = '#D6AE55';
var DANGER = '#FF4D5E';

var COLOR_LIGHT = { road: '#141B33', grass: '#0A0F1E', rumble: '#2A3A5C', lane: 'rgba(226,232,244,0.6)' };
var COLOR_DARK  = { road: '#111830', grass: '#080C19', rumble: '#1B2740', lane: 'rgba(226,232,244,0.02)' };
var COLOR_START = { road: '#16203C', grass: '#0A0F1E', rumble: '#243354', lane: 'rgba(226,232,244,0.35)' };
function hexShades(hex, steps) {
  var out = [], c = parseInt(hex.slice(1), 16), r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255;
  for (var i = 0; i < steps; i++) {
    var f = 0.82 + i * 0.12;
    var cl = function (v) { return Math.max(0, Math.min(255, Math.round(v * f))); };
    out.push('rgb(' + cl(r) + ',' + cl(g) + ',' + cl(b) + ')');
  }
  return out;
}
var ROAD_SHADES_L = hexShades(COLOR_LIGHT.road, 4);
var ROAD_SHADES_D = hexShades(COLOR_DARK.road, 4);

var store = {
  get: function (k, d) {
    try { var v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); }
    catch (e) { return d; }
  },
  set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
};

var stats = store.get('mr2_stats', { best: null, wins: 0 });
if (!stats || typeof stats !== 'object') stats = { best: null, wins: 0 };
if (typeof stats.coins !== 'number') stats.coins = 250;
if (!Array.isArray(stats.owned) || !stats.owned.length) stats.owned = [0];
if (!stats.upg || typeof stats.upg !== 'object') stats.upg = {};
var ghost = store.get('mr2_ghost', null);

// ---------- cars ----------
var CARS = [
  { id: 'vanta', name: 'VANTA GT', body: '#1A2233', dark: '#0C111D', accent: LIME, light: LIME, accel: 1.0, top: 1.0, steer: 1.0, startNitro: 1, blurb: 'the balanced GT' },
  { id: 'ion', name: 'ION R', body: '#2E7CF6', dark: '#14336B', accent: '#9CC5FF', light: '#9CC5FF', accel: 0.92, top: 1.06, steer: 0.95, startNitro: 1, blurb: 'highest top speed' },
  { id: 'neon', name: 'NEON S', body: '#C9D2E8', dark: '#7E8AA6', accent: '#0E1526', light: LIME, accel: 1.12, top: 0.94, steer: 1.15, startNitro: 1, blurb: 'launches hardest, best grip' },
  { id: 'ember', name: 'EMBER X', body: '#F25C2E', dark: '#7E2A12', accent: '#FFD9A0', light: '#FFB35C', accel: 1.05, top: 0.98, steer: 1.0, startNitro: 2, blurb: 'starts with double nitro' }
];
var carIdx = store.get('mr2_car', 0) % CARS.length;
if (carIdx < 0 || carIdx >= CARS.length) carIdx = 0;
if (stats.owned.indexOf(carIdx) < 0) stats.owned.push(carIdx);

// ---------- coins & shop ----------
var CAR_PRICE = [0, 1500, 2500, 4000];
var UPG_MAX = 5;
function owns(i) { return stats.owned.indexOf(i) >= 0; }
function saveStats() { store.set('mr2_stats', stats); }
function upgOf(i) { if (!stats.upg[i] || typeof stats.upg[i] !== 'object') stats.upg[i] = { a: 0, t: 0, s: 0 }; return stats.upg[i]; }
function upgCost(lvl) { return 200 + lvl * 200; }
function effCar(i) {
  var c = CARS[i], u = upgOf(i);
  return { id: c.id, name: c.name, body: c.body, dark: c.dark, accent: c.accent, light: c.light, startNitro: c.startNitro, blurb: c.blurb,
    accel: c.accel * (1 + 0.05 * (u.a || 0)), top: c.top * (1 + 0.05 * (u.t || 0)), steer: c.steer * (1 + 0.05 * (u.s || 0)) };
}
function updateCoins() { var b = $('coinsBadge'); if (b) b.innerHTML = '<i></i>' + fmtInt(stats.coins) + ' COINS'; }
function shopMsg(t) { var m = $('shopMsg'); if (!m) return; m.textContent = t; m.classList.add('show'); clearTimeout(shopMsg._t); shopMsg._t = setTimeout(function () { m.classList.remove('show'); }, 1900); }
var RIVAL_BODY = ['#2E7CF6', '#C9D2E8', '#E23A3A', '#19C6D6', '#8A5CF6', '#F2A62E', '#3E4C66'];
var SUPA_URL = 'https://ncpquoviqczrxupiihvv.supabase.co';
var SUPA_ANON = 'sb_publishable_VHgrTvVRHEXMnltKq7at6A_jEd1D-P5';
var supa = null;
var lastResult = null;
function supaInit() {
  if (supa) return supa;
  if (SUPA_URL === 'PENDING' || typeof window.supabase === 'undefined') return null;
  try { supa = window.supabase.createClient(SUPA_URL, SUPA_ANON); } catch (e) { supa = null; }
  return supa;
}
function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
function shadeHex(hex, f) {
  var n = parseInt(hex.slice(1), 16);
  var r = Math.round(((n >> 16) & 255) * f), g = Math.round(((n >> 8) & 255) * f), b = Math.round((n & 255) * f);
  return 'rgb(' + r + ',' + g + ',' + b + ')';
}

// ---------- math helpers ----------
function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function lerp(a, b, t) { return a + (b - a) * t; }
function easeIn(a, b, p) { return a + (b - a) * p * p; }
function easeOut(a, b, p) { return a + (b - a) * (1 - (1 - p) * (1 - p)); }
function easeInOut(a, b, p) { return a + (b - a) * ((-Math.cos(p * Math.PI) / 2) + 0.5); }
function fmtInt(n) { return Math.round(n).toLocaleString('en'); }
function fmtTime(s) {
  var m = Math.floor(s / 60), sec = s - m * 60;
  return m + ':' + (sec < 10 ? '0' : '') + sec.toFixed(1);
}
function ordinal(n) {
  if (n === 1) return '1st';
  if (n === 2) return '2nd';
  if (n === 3) return '3rd';
  return n + 'th';
}
function rand(a, b) { return a + Math.random() * (b - a); }
function fogF(t) { return 1 / Math.exp(t * t * FOG_DENSITY); }

// ---------- audio ----------
var AC = null;
function audio() {
  try {
    if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)();
    if (AC.state === 'suspended') AC.resume();
  } catch (e) {}
  return AC;
}
function beep(freq, dur, type, vol, slide) {
  try {
    var a = audio(); if (!a) return;
    var o = a.createOscillator(), g = a.createGain();
    o.type = type || 'square';
    o.frequency.value = freq;
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, a.currentTime + dur);
    g.gain.value = vol || 0.04;
    o.connect(g); g.connect(a.destination);
    o.start();
    g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + dur);
    o.stop(a.currentTime + dur);
  } catch (e) {}
}
function buzz(ms) { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {} }

var engOsc = null, engGain = null;
function engineStart() {
  try {
    var a = audio(); if (!a || engOsc) return;
    engOsc = a.createOscillator();
    engGain = a.createGain();
    var filt = a.createBiquadFilter();
    filt.type = 'lowpass'; filt.frequency.value = 420;
    engOsc.type = 'sawtooth';
    engOsc.frequency.value = 42;
    engGain.gain.value = 0.015;
    engOsc.connect(filt); filt.connect(engGain); engGain.connect(a.destination);
    engOsc.start();
  } catch (e) {}
}
function engineUpdate(speed, nitro) {
  try {
    if (!engOsc) return;
    engOsc.frequency.value = 42 + (speed / MAX_SPEED) * 95 + (nitro ? 38 : 0);
  } catch (e) {}
}
function engineStop() {
  try { if (engOsc) { engOsc.stop(); engOsc = null; engGain = null; } } catch (e) {}
}

// ---------- track ----------
var segments = [], trackLength = 0;

function lastY() {
  return segments.length === 0 ? 0 : segments[segments.length - 1].p2.world.y;
}
function addSegment(curve, y) {
  var n = segments.length;
  segments.push({
    index: n,
    p1: { world: { y: lastY(), z: n * SEG_LEN }, camera: {}, screen: {} },
    p2: { world: { y: y, z: (n + 1) * SEG_LEN }, camera: {}, screen: {} },
    curve: curve,
    colorSet: Math.floor(n / RUMBLE) % 2 ? COLOR_DARK : COLOR_LIGHT,
    shade: (n * 2654435761 >>> 0) % 4,
    sprites: [],
    items: []
  });
}
function addRoad(enter, hold, leave, curve, y) {
  var startY = lastY();
  var endY = startY + y * SEG_LEN;
  var total = enter + hold + leave;
  var n, i;
  for (n = 0; n < enter; n++) addSegment(easeIn(0, curve, n / enter), easeInOut(startY, endY, n / total));
  for (n = 0; n < hold; n++) addSegment(curve, easeInOut(startY, endY, (enter + n) / total));
  for (n = 0; n < leave; n++) addSegment(easeInOut(curve, 0, n / leave), easeInOut(startY, endY, (enter + hold + n) / total));
}
var SECTIONS = [
  [30, 40, 30, 0, 0],
  [30, 30, 30, 2, 0],
  [30, 40, 30, -4, 0],
  [30, 40, 30, 4, 40],
  [30, 30, 30, -3, -20],
  [30, 30, 30, 0, 0],
  [30, 40, 30, -5, 20],
  [30, 30, 30, 3, -40],
  [25, 25, 25, -2, 0],
  [25, 25, 25, 2, 10],
  [25, 25, 25, -3, -10],
  [25, 25, 25, 3, 0],
  [30, 40, 30, 5, 30],
  [30, 30, 30, -4, -30],
  [30, 30, 30, 0, 0]
];
function buildTrack() {
  segments = [];
  for (var i = 0; i < SECTIONS.length; i++) {
    var s = SECTIONS[i];
    addRoad(s[0], s[1], s[2], s[3], s[4]);
  }
  for (i = 0; i < 5; i++) {
    segments[i].colorSet = COLOR_START;
    segments[i].isStartBand = (i === 2 || i === 3);
  }
  // neon light poles, alternating sides
  for (i = 20; i < segments.length; i += 22) {
    segments[i].sprites.push({ type: 'pole', offset: (Math.floor(i / 22) % 2 === 0) ? -1.45 : 1.45 });
  }
  // nitro pickups along the laps
  var laneCycle = [-0.67, 0, 0.67];
  var k = 0;
  for (i = 25; i < segments.length - 10; i += 36) {
    segments[i].items.push({ type: 'nitro', offset: laneCycle[k % 3], taken: false });
    k++;
  }
  trackLength = segments.length * SEG_LEN;
}
function findSegment(z) {
  return segments[Math.floor(z / SEG_LEN) % segments.length];
}

// ---------- canvas / layout ----------
var W = 0, H = 0, DPR = 1;
var skyCv = null, skyH = 0, stars = [];
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 1.5);
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width = Math.round(W * DPR);
  canvas.height = Math.round(H * DPR);
  canvas.style.width = W + 'px';
  canvas.style.height = H + 'px';
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.fillStyle = '#0A0F1E';
  ctx.fillRect(0, 0, W, H);
  buildSkyline();
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', function () { setTimeout(resize, 120); });

function buildSkyline() {
  var SW = Math.max(Math.round(W * 2), 1600);
  skyH = Math.max(130, Math.round(H * 0.18));
  skyCv = document.createElement('canvas');
  skyCv.width = SW; skyCv.height = skyH;
  var c = skyCv.getContext('2d');
  var x = 0;
  while (x < SW) {
    var bw = 22 + Math.random() * 72;
    var bh = skyH * (0.3 + Math.random() * 0.66);
    c.fillStyle = '#0D1326';
    c.fillRect(x, skyH - bh, bw, bh);
    var cols = Math.floor(bw / 9), rows = Math.floor(bh / 12);
    for (var i = 0; i < cols; i++) {
      for (var j = 0; j < rows; j++) {
        if (Math.random() < 0.055) {
          c.fillStyle = Math.random() < 0.7 ? 'rgba(198,249,31,0.45)' : 'rgba(214,174,85,0.5)';
          c.fillRect(x + 3 + i * 9, skyH - bh + 5 + j * 12, 3, 5);
        }
      }
    }
    x += bw + 4 + Math.random() * 20;
  }
  stars = [];
  for (var s = 0; s < 90; s++) {
    stars.push({ x: Math.random(), y: Math.random() * 0.85, r: Math.random() * 1.3 + 0.4, tw: Math.random() * Math.PI * 2 });
  }
}

// ---------- race state ----------
var S = { MENU: 0, COUNTDOWN: 1, RACING: 2, FINISHED: 3 };
var state = S.MENU;
var last = 0;

var G = null;
function freshRace() {
  return {
    position: 0, playerX: 0, speed: 0,
    car: effCar(carIdx),
    charges: CARS[carIdx].startNitro, nitroT: 0,
    raceT: 0, laps: 0, overtakes: 0,
    hitCooldown: 0, shake: 0, flash: 0,
    rivals: [], samples: [], sT: 0, ghostDone: false,
    popups: [], countT: 3.4, shownCount: 4, finishDelay: 0,
    skyOffset: 0
  };
}
function playerDist() { return G.position + PLAYER_Z; }
function playerCarZ() { return ((G.position + PLAYER_Z) % trackLength + trackLength) % trackLength; }

function buildRivals() {
  var arr = [];
  var lanes = [-0.67, 0.67, 0];
  for (var i = 0; i < RIVALS; i++) {
    var lane = lanes[i % 3];
    arr.push({
      total: 2500 + 4200 * i,
      z: 0,
      base: MAX_SPEED * (0.80 - 0.03 * i),
      offset: lane,
      target: lane,
      wobbleT: rand(1.5, 4),
      spec: { body: RIVAL_BODY[i % RIVAL_BODY.length], accent: '#0E1526', light: '#FF3B4E', sprite: (i + 1) % 4 },
      ahead: true
    });
  }
  for (i = 0; i < arr.length; i++) arr[i].z = arr[i].total % trackLength;
  return arr;
}

function isPortrait() { return window.innerHeight > window.innerWidth; }
var rotateEl = null;
function updateRotate() {
  if (!rotateEl) rotateEl = $('rotate');
  if (!rotateEl) return;
  var inRace = G && (state === S.COUNTDOWN || state === S.RACING);
  if (inRace && isPortrait()) rotateEl.classList.remove('hidden');
  else rotateEl.classList.add('hidden');
}
window.addEventListener('resize', updateRotate);
window.addEventListener('orientationchange', updateRotate);
function goLandscape() {
  try {
    var el = document.documentElement;
    var fs = el.requestFullscreen || el.webkitRequestFullscreen;
    if (fs && !document.fullscreenElement) { var p = fs.call(el); if (p && p.catch) p.catch(function () {}); }
  } catch (e) {}
  try {
    if (screen.orientation && screen.orientation.lock) {
      var q = screen.orientation.lock('landscape'); if (q && q.catch) q.catch(function () {});
    }
  } catch (e) {}
}
function exitLandscape() {
  try { if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock(); } catch (e) {}
  try { if (document.exitFullscreen && document.fullscreenElement) document.exitFullscreen(); } catch (e) {}
}
function startRace() {
  goLandscape();
  if (!owns(carIdx)) { shopMsg('unlock this car first — win races for coins'); renderCarPick(); return; }
  G = freshRace();
  G.rivals = buildRivals();
  for (var i = 0; i < segments.length; i++) {
    for (var j = 0; j < segments[i].items.length; j++) segments[i].items[j].taken = false;
  }
  state = S.COUNTDOWN;
  menuEl.classList.add('hidden');
  overEl.classList.add('hidden');
  hud.classList.remove('hidden');
  nitroBtn.classList.remove('hidden');
  centerEl.classList.remove('hidden');
  buildProgress();
  posEl.textContent = ordinal(RIVALS + 1);
  lapEl.textContent = 'LAP 1/' + LAPS;
  speedEl.textContent = '0 km/h';
  timeEl.textContent = '0:00.0';
  updateProgress();
  updateNitroBtn();
  bestlineEl.textContent = stats.best ? 'BEST ' + fmtTime(stats.best) : 'no time set';
  engineStart();
}

function buildProgress() {
  progressEl.innerHTML = '';
  for (var i = 0; i < RIVALS; i++) {
    var d = document.createElement('i');
    progressEl.appendChild(d);
  }
  var you = document.createElement('i');
  you.className = 'you';
  progressEl.appendChild(you);
}
function updateProgress() {
  var kids = progressEl.children;
  var span = LAPS * trackLength;
  for (var i = 0; i < RIVALS; i++) {
    kids[i].style.left = (clamp(G.rivals[i].total / span, 0, 1) * 100).toFixed(2) + '%';
  }
  kids[RIVALS].style.left = (clamp(playerDist() / span, 0, 1) * 100).toFixed(2) + '%';
}
function updateNitroBtn() {
  nitroBtn.textContent = G.charges > 0 ? 'NITRO ×' + G.charges : 'NITRO';
}

function popup(x, y, txt, col, life) {
  G.popups.push({ x: x, y: y, txt: txt, col: col || LIME, t: 0, life: life || 1.1 });
}

function useNitro() {
  if (state !== S.RACING || G.charges <= 0 || G.nitroT > 0) return;
  G.charges--;
  G.nitroT = NITRO_TIME;
  updateNitroBtn();
  beep(90, 0.5, 'sawtooth', 0.06, 340);
  popup(W / 2, H * 0.62, 'NITRO!', LIME, 0.9);
}

function endRace() {
  state = S.FINISHED;
  G.finishDelay = 1.1;
  engineStop();
  beep(523, 0.14, 'square', 0.06);
  setTimeout(function () { beep(659, 0.14, 'square', 0.06); }, 140);
  setTimeout(function () { beep(784, 0.3, 'square', 0.06); }, 280);
  buzz(60);

  var rank = 1;
  for (var i = 0; i < G.rivals.length; i++) if (G.rivals[i].total > playerDist()) rank++;
  var t = G.raceT;
  var isBest = !stats.best || t < stats.best;
  if (isBest) {
    stats.best = t;
    ghost = { t: t, s: decimate(G.samples) };
    store.set('mr2_ghost', ghost);
  }
  if (rank === 1) stats.wins++;
  var PAYOUT = [600, 400, 300, 200, 150, 100, 75, 50];
  var earned = (PAYOUT[rank - 1] || 50) + G.overtakes * 30 + (isBest ? 250 : 0);
  stats.coins += earned;
  store.set('mr2_stats', stats);

  var html = '<div class="big">' + ordinal(rank) + '</div>' +
    '<div class="sub">TIME ' + fmtTime(t) + ' · ' + G.overtakes + ' overtakes</div>' +
    '<div class="gold">+' + fmtInt(earned) + ' COINS EARNED</div>';
  if (isBest) html += '<div class="gold">NEW BEST TIME — your ghost now paces ' + fmtTime(t) + '</div>';
  else if (stats.best) html += '<div class="sub">best: ' + fmtTime(stats.best) + '</div>';
  resultEl.innerHTML = html;
  lastResult = { rank: rank, time: t, overtakes: G.overtakes, car: G.car.name };
  $('scoreName').value = '';
  $('saveMsg').textContent = '';
  $('saveScore').disabled = false;
  overTitle.textContent = rank === 1 ? 'VICTORY' : (rank <= 3 ? 'PODIUM' : 'FINISHED');
  overTitle.className = rank === 1 || rank <= 3 ? '' : 'lost';
  hud.classList.add('hidden');
  nitroBtn.classList.add('hidden');
  centerEl.classList.add('hidden');
}

function showResults() {
  overEl.classList.remove('hidden');
}

function toMenu() {
  state = S.MENU;
  exitLandscape();
  updateRotate();
  hud.classList.add('hidden');
  overEl.classList.add('hidden');
  nitroBtn.classList.add('hidden');
  centerEl.classList.add('hidden');
  engineStop();
  renderMenu();
  menuEl.classList.remove('hidden');
}

function renderMenu() {
  var html = stats.best
    ? 'BEST TIME — ' + fmtTime(stats.best) + ' · wins: ' + stats.wins
    : 'no time set yet — be the first ghost';
  html += '<br>' + (ghost ? 'your ghost races you every run' : 'finish one race to create your ghost');
  bestEl.innerHTML = html;
  renderCarPick();
  loadBoard();
}

function renderCarPick() {
  var car = CARS[carIdx], eff = effCar(carIdx), locked = !owns(carIdx), u = upgOf(carIdx);
  $('carName').textContent = car.name;
  $('carBlurb').textContent = locked ? car.blurb + ' · locked' : car.blurb;
  var rows = [['ACCELERATION', eff.accel, 'a'], ['TOP SPEED', eff.top, 't'], ['HANDLING', eff.steer, 's'], ['NITRO', car.startNitro, null]];
  var html = '';
  for (var i = 0; i < rows.length; i++) {
    var pct = clamp(Math.round((rows[i][1] - 0.8) * 320), 18, 100);
    html += '<div class="stat"><span>' + rows[i][0] + '</span><i style="background:linear-gradient(90deg,#C6F91F ' + pct + '%,rgba(138,148,184,0.25) ' + pct + '%)"></i>';
    if (locked) { html += '</div>'; continue; }
    if (rows[i][2]) {
      var lvl = u[rows[i][2]] || 0, pips = '';
      for (var p = 0; p < UPG_MAX; p++) pips += '<b class="' + (p < lvl ? 'on' : '') + '"></b>';
      html += '<em class="pips">' + pips + '</em>' + (lvl < UPG_MAX
        ? '<button class="upbtn" data-act="up" data-car="' + carIdx + '" data-key="' + rows[i][2] + '">+' + fmtInt(upgCost(lvl)) + '</button>'
        : '<span class="maxed">MAX</span>');
    } else {
      html += '<em class="pips"><b class="on"></b><b class="on"></b></em><span class="maxed">×' + car.startNitro + '</span>';
    }
    html += '</div>';
  }
  if (locked) html += '<button class="unlockbtn" data-act="buy" data-car="' + carIdx + '">UNLOCK — ' + fmtInt(CAR_PRICE[carIdx]) + ' COINS</button>';
  html += '<div id="shopMsg"></div>';
  $('carStats').innerHTML = html;
  updateCoins();
  playBtn.textContent = locked ? 'UNLOCK ' + car.name.split(' ')[0] + ' FIRST' : 'START RACE';
  playBtn.classList.toggle('locked', locked);
  var cv = $('carCanvas');
  if (cv) {
    var cc = cv.getContext('2d');
    cc.clearRect(0, 0, cv.width, cv.height);
    cc.fillStyle = 'rgba(255,255,255,0.05)';
    cc.beginPath();
    cc.ellipse(150, 116, 100, 11, 0, 0, Math.PI * 2);
    cc.fill();
    var pv = CAR_IMG[carIdx % CAR_IMG.length];
    if (imgOK(pv)) {
      var dw2 = 216, dh2 = dw2 * pv.height / pv.width;
      cc.drawImage(pv, 150 - dw2 / 2, 114 - dh2, dw2, dh2);
    } else {
      modernCar(cc, 150, 108, 150, car);
    }
  }
}
function saveCar() { store.set('mr2_car', carIdx); }
function loadBoard() {
  var el = $('board');
  var s = supaInit();
  if (!s) { el.innerHTML = '<div class="dimline">cloud leaderboard connecting…</div>'; return; }
  s.from('mr2_scores').select('name,time_ms,position,car').order('time_ms', { ascending: true }).limit(5)
    .then(function (res) {
      if (res.error || !res.data || !res.data.length) {
        el.innerHTML = '<div class="dimline">no times posted yet — be the first</div>';
        return;
      }
      var rows = res.data.map(function (r, i) {
        return (i + 1) + '. <b>' + esc(r.name) + '</b> — ' + fmtTime(r.time_ms / 1000) + ' · ' + esc(r.car || '') + ' · ' + ordinal(r.position);
      });
      el.innerHTML = '<div class="boardtitle">GLOBAL LEADERBOARD</div>' + rows.join('<br>');
    });
}

function decimate(samples) {
  if (samples.length <= 800) return samples.slice();
  var step = Math.ceil(samples.length / 800);
  var out = [];
  for (var i = 0; i < samples.length; i += step) out.push(samples[i]);
  var l = samples[samples.length - 1];
  if (out[out.length - 1] !== l) out.push(l);
  return out;
}

function sampleAt2(s, t) {
  if (t <= s[0][0]) return [s[0][1], s[0][2]];
  for (var i = 1; i < s.length; i++) {
    if (t <= s[i][0]) {
      var a = s[i - 1], b = s[i];
      var f = (t - a[0]) / ((b[0] - a[0]) || 1);
      return [a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
    }
  }
  var l = s[s.length - 1];
  return [l[1], l[2]];
}

// ---------- update ----------
function update(dt) {
  if (state === S.COUNTDOWN) {
    G.countT -= dt;
    var c = Math.ceil(G.countT - 0.4);
    if (c >= 1 && c !== G.shownCount) {
      G.shownCount = c;
      centerEl.textContent = String(c);
      beep(440, 0.12, 'square', 0.05);
    }
    if (G.countT <= 0.4 && G.shownCount !== 0) {
      G.shownCount = 0;
      centerEl.textContent = 'GO';
      beep(880, 0.3, 'square', 0.06);
    }
    if (G.countT <= 0) {
      state = S.RACING;
      setTimeout(function () { centerEl.classList.add('hidden'); }, 500);
    }
    engineUpdate(0, false);
    return;
  }

  if (state !== S.RACING) return;

  G.raceT += dt;
  G.hitCooldown = Math.max(0, G.hitCooldown - dt);
  if (G.nitroT > 0) G.nitroT = Math.max(0, G.nitroT - dt);
  if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 3);

  var speedPercent = G.speed / MAX_SPEED;
  var playerSegment = findSegment(playerCarZ());

  // speed
  var cap = MAX_SPEED * G.car.top * (G.nitroT > 0 ? NITRO_MULT : 1);
  G.speed += ACCEL * G.car.accel * dt;
  if (G.speed > cap) G.speed = Math.max(cap, G.speed - MAX_SPEED * 0.5 * dt);

  // off-road
  if (Math.abs(G.playerX) > 1) {
    if (G.speed > MAX_SPEED * 0.3) G.speed += OFF_DECEL * dt;
    G.shake = Math.max(G.shake, 0.35);
  }
  G.speed = clamp(G.speed, 0, MAX_SPEED * NITRO_MULT);

  // steering
  var dx = dt * 2.2 * speedPercent * G.car.steer;
  var steer = steerInput();
  G.playerX += steer * dx * 1.15;
  G.playerX -= dx * speedPercent * playerSegment.curve * CENTRIFUGAL;
  G.playerX = clamp(G.playerX, -2.4, 2.4);

  // move
  var prevDist = G.position;
  G.position += G.speed * dt;
  G.skyOffset += playerSegment.curve * G.speed * dt * 0.045;
  engineUpdate(G.speed, G.nitroT > 0);

  // laps
  var lapsNow = Math.floor(playerDist() / trackLength);
  if (lapsNow > G.laps) {
    G.laps = lapsNow;
    if (G.laps >= LAPS) {
      popup(W / 2, H * 0.35, 'FINISH!', GOLD, 1.4);
      endRace();
      return;
    }
    popup(W / 2, H * 0.35, 'LAP ' + (G.laps + 1) + '/' + LAPS, GOLD, 1.2);
    beep(700, 0.15, 'square', 0.05);
  }

  // rivals
  var pd = playerDist();
  for (var i = 0; i < G.rivals.length; i++) {
    var r = G.rivals[i];
    var factor = 1;
    if (r.total < pd - 8000) factor = 1.1;
    else if (r.total > pd + 15000) factor = 0.92;
    r.speed = r.base * factor;
    r.total += r.speed * dt;
    r.z = ((r.total % trackLength) + trackLength) % trackLength;
    r.wobbleT -= dt;
    if (r.wobbleT <= 0) {
      r.wobbleT = rand(2, 5);
      r.target = [-0.67, 0, 0.67][Math.floor(Math.random() * 3)];
    }
    r.offset += (r.target - r.offset) * Math.min(1, dt * 1.1);
    var aheadNow = r.total > pd;
    if (r.ahead && !aheadNow) {
      G.overtakes++;
      popup(W / 2, H * 0.45, 'OVERTAKE', GOLD, 0.9);
      beep(660, 0.08, 'square', 0.05);
    }
    r.ahead = aheadNow;

    // collision
    var dz = r.z - playerCarZ();
    if (dz > trackLength / 2) dz -= trackLength;
    if (dz < -trackLength / 2) dz += trackLength;
    if (G.hitCooldown <= 0 && Math.abs(dz) < 450 && Math.abs(r.offset - G.playerX) < 0.38) {
      G.speed = Math.min(G.speed, r.speed * 0.8);
      G.hitCooldown = 0.8;
      G.shake = 1;
      G.flash = 0.6;
      beep(120, 0.25, 'sawtooth', 0.08, 60);
      buzz(80);
      popup(W / 2, H * 0.5, 'BUMP', DANGER, 0.8);
    }
  }

  // pickups
  var pz = playerCarZ();
  for (var k = -1; k <= 1; k++) {
    var seg = segments[(Math.floor(pz / SEG_LEN) + k + segments.length) % segments.length];
    for (var m = 0; m < seg.items.length; m++) {
      var item = seg.items[m];
      if (!item.taken && Math.abs(item.offset - G.playerX) < 0.3) {
        item.taken = true;
        if (G.charges < 3) {
          G.charges++;
          updateNitroBtn();
          popup(W / 2, H * 0.5, '+ NITRO', LIME, 0.8);
        } else {
          popup(W / 2, H * 0.5, 'NITRO FULL', LIME, 0.7);
        }
        beep(880, 0.12, 'square', 0.05);
        buzz(20);
      }
    }
  }

  // ghost recording
  G.sT += dt;
  if (G.sT >= 0.3) {
    G.sT = 0;
    G.samples.push([Math.round(G.raceT * 10) / 10, Math.round(playerDist()), Math.round(G.playerX * 100) / 100]);
  }

  // popups
  for (var j = G.popups.length - 1; j >= 0; j--) {
    var p = G.popups[j];
    p.t += dt;
    p.y -= 46 * dt;
    if (p.t >= p.life) G.popups.splice(j, 1);
  }

  // hud
  var rank = 1;
  for (i = 0; i < G.rivals.length; i++) if (G.rivals[i].total > pd) rank++;
  posEl.textContent = ordinal(rank);
  lapEl.textContent = 'LAP ' + Math.min(G.laps + 1, LAPS) + '/' + LAPS;
  speedEl.textContent = fmtInt(G.speed / 100) + ' km/h' + (G.nitroT > 0 ? ' · NITRO' : '');
  timeEl.textContent = fmtTime(G.raceT);
  updateProgress();
}

// ---------- input ----------
var keyL = false, keyR = false;
var touches = {};
function steerInput() {
  var hasL = false, hasR = false;
  for (var k in touches) {
    if (touches[k] === 'L') hasL = true;
    else if (touches[k] === 'R') hasR = true;
  }
  if (hasL && hasR) return 0;
  if (hasL) return -1;
  if (hasR) return 1;
  if (keyL && keyR) return 0;
  if (keyL) return -1;
  if (keyR) return 1;
  return 0;
}

window.addEventListener('keydown', function (e) {
  if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keyL = true;
  if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keyR = true;
  if ((e.key === ' ' || e.key === 'n' || e.key === 'N') && !e.repeat) useNitro();
  if (e.key === 'Enter' && (state === S.MENU || state === S.FINISHED)) startRace();
});
window.addEventListener('keyup', function (e) {
  if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keyL = false;
  if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keyR = false;
});

function touchSide(x) { return x < W / 2 ? 'L' : 'R'; }
canvas.addEventListener('touchstart', function (e) {
  for (var i = 0; i < e.changedTouches.length; i++) {
    var t = e.changedTouches[i];
    touches[t.identifier] = touchSide(t.clientX);
  }
}, { passive: true });
canvas.addEventListener('touchmove', function (e) {
  for (var i = 0; i < e.changedTouches.length; i++) {
    var t = e.changedTouches[i];
    if (touches[t.identifier] !== undefined) touches[t.identifier] = touchSide(t.clientX);
  }
  e.preventDefault();
}, { passive: false });
function touchEnd(e) {
  for (var i = 0; i < e.changedTouches.length; i++) delete touches[e.changedTouches[i].identifier];
}
canvas.addEventListener('touchend', touchEnd, { passive: true });
canvas.addEventListener('touchcancel', touchEnd, { passive: true });

nitroBtn.addEventListener('pointerdown', function (e) { e.preventDefault(); useNitro(); });
playBtn.addEventListener('click', startRace);
againBtn.addEventListener('click', startRace);
homeBtn.addEventListener('click', toMenu);
$('carPrev').addEventListener('click', function () { carIdx = (carIdx + CARS.length - 1) % CARS.length; saveCar(); renderCarPick(); });
$('carNext').addEventListener('click', function () { carIdx = (carIdx + 1) % CARS.length; saveCar(); renderCarPick(); });

$('carStats').addEventListener('click', function (e) {
  var b = e.target.closest ? e.target.closest('[data-act]') : null;
  if (!b) return;
  var act = b.getAttribute('data-act'), ci = parseInt(b.getAttribute('data-car'), 10) || 0;
  if (act === 'buy') {
    if (owns(ci)) { carIdx = ci; saveCar(); renderCarPick(); return; }
    var price = CAR_PRICE[ci];
    if (stats.coins >= price) {
      stats.coins -= price; stats.owned.push(ci); saveStats(); updateCoins();
      carIdx = ci; saveCar(); renderCarPick(); beep(880, 0.12, 'square', 0.05);
    } else shopMsg('need ' + fmtInt(price - stats.coins) + ' more coins — win races to earn');
  } else if (act === 'up') {
    var u = upgOf(ci), key = b.getAttribute('data-key'), lvl = u[key] || 0;
    if (lvl >= UPG_MAX) return;
    var cost = upgCost(lvl);
    if (stats.coins >= cost) {
      stats.coins -= cost; u[key] = lvl + 1; saveStats(); updateCoins();
      renderCarPick(); beep(880, 0.12, 'square', 0.05);
    } else shopMsg('need ' + fmtInt(cost - stats.coins) + ' more coins');
  }
});
$('saveScore').addEventListener('click', function () {
  var s = supaInit();
  var msg = $('saveMsg');
  if (!s) { msg.textContent = 'cloud not connected'; return; }
  if (!lastResult) return;
  var name = ($('scoreName').value || '').trim() || 'Player';
  $('saveScore').disabled = true;
  msg.textContent = 'saving…';
  s.from('mr2_scores').insert({
    name: name,
    time_ms: Math.round(lastResult.time * 1000),
    position: lastResult.rank,
    overtakes: lastResult.overtakes,
    car: lastResult.car
  }).then(function (res) {
    if (res.error) { msg.textContent = 'could not save — try again'; $('saveScore').disabled = false; }
    else { msg.textContent = 'saved — check the menu leaderboard'; loadBoard(); }
  });
});

window.addEventListener('pointerdown', audio, { once: true });

// ---------- render ----------
function project(p, cameraX, cameraY, cameraZ) {
  p.camera.x = (p.world.x || 0) - cameraX;
  p.camera.y = (p.world.y || 0) - cameraY;
  p.camera.z = (p.world.z || 0) - cameraZ;
  p.screen.scale = CAM_DEPTH / p.camera.z;
  p.screen.x = Math.round(W / 2 + p.screen.scale * p.camera.x * W / 2);
  p.screen.y = Math.round(H / 2 - p.screen.scale * p.camera.y * H / 2);
  p.screen.w = Math.round(p.screen.scale * ROAD_W * W / 2);
}

function poly(x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.lineTo(x3, y3);
  ctx.lineTo(x4, y4);
  ctx.closePath();
  ctx.fill();
}

function rrPath(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function renderSegment(seg) {
  var s1 = seg.p1.screen, s2 = seg.p2.screen;
  var c = seg.colorSet;
  ctx.fillStyle = c.grass;
  ctx.fillRect(0, s2.y, W, s1.y - s2.y);
  var r1 = s1.w / 6, r2 = s2.w / 6;
  poly(s1.x - s1.w - r1, s1.y, s1.x - s1.w, s1.y, s2.x - s2.w, s2.y, s2.x - s2.w - r2, s2.y, c.rumble);
  poly(s1.x + s1.w + r1, s1.y, s1.x + s1.w, s1.y, s2.x + s2.w, s2.y, s2.x + s2.w + r2, s2.y, c.rumble);
  var rc = seg.shade === undefined ? c.road : (c === COLOR_LIGHT ? ROAD_SHADES_L : ROAD_SHADES_D)[seg.shade];
  poly(s1.x - s1.w, s1.y, s1.x + s1.w, s1.y, s2.x + s2.w, s2.y, s2.x - s2.w, s2.y, rc);
  if (s1.w > 18) {
    var lw1 = s1.w * 2 / LANES, lw2 = s2.w * 2 / LANES;
    var mw1 = s1.w / 32, mw2 = s2.w / 32;
    var l1 = s1.x - s1.w, l2 = s2.x - s2.w;
    for (var l = 1; l < LANES; l++) {
      var mx1 = l1 + lw1 * l, mx2 = l2 + lw2 * l;
      poly(mx1 - mw1, s1.y, mx1 + mw1, s1.y, mx2 + mw2, s2.y, mx2 - mw2, s2.y, c.lane);
    }
  }
  if (s1.w > 14) {
    var ew1 = Math.max(1, s1.w / 42), ew2 = Math.max(1, s2.w / 42);
    var elc = 'rgba(226,232,244,0.42)';
    poly(s1.x - s1.w + ew1, s1.y, s1.x - s1.w + ew1 * 2.4, s1.y, s2.x - s2.w + ew2 * 2.4, s2.y, s2.x - s2.w + ew2, s2.y, elc);
    poly(s1.x + s1.w - ew1 * 2.4, s1.y, s1.x + s1.w - ew1, s1.y, s2.x + s2.w - ew2, s2.y, s2.x + s2.w - ew2 * 2.4, s2.y, elc);
  }
  if (seg.isStartBand && s1.w > 6) {
    var bandCols = 12, bandRows = 2, bandLen = 0.10;
    for (var bq = 0; bq < bandCols; bq++) {
      for (var bp = 0; bp < bandRows; bp++) {
        if ((bq + bp) % 2) continue;
        var bx1 = lerp(s1.x - s1.w, s1.x + s1.w, bq / bandCols);
        var bx2 = lerp(s1.x - s1.w, s1.x + s1.w, (bq + 1) / bandCols);
        var bx3 = lerp(s2.x - s2.w, s2.x + s2.w, (bq + 1) / bandCols);
        var bx4 = lerp(s2.x - s2.w, s2.x + s2.w, bq / bandCols);
        var by1 = lerp(s1.y, s2.y, bp / bandRows * bandLen);
        var by2 = lerp(s1.y, s2.y, (bp + 1) / bandRows * bandLen);
        poly(bx1, by1, bx2, by1, bx3, by2, bx4, by2, '#EDF2FF');
      }
    }
  }
  if (seg.fog < 0.995) {
    ctx.fillStyle = 'rgba(11,16,32,' + (1 - seg.fog).toFixed(3) + ')';
    ctx.fillRect(0, s2.y, W, s1.y - s2.y);
  }
}

function drawPole(seg, sprite) {
  var s = seg.p1.screen;
  var ph = s.scale * 1100 * H / 2;
  if (ph < 3) return;
  var x = s.x + s.w * sprite.offset;
  var pw = Math.max(2, s.w * 0.014);
  ctx.globalAlpha = seg.fog;
  ctx.fillStyle = '#2A3A5C';
  ctx.fillRect(x - pw / 2, s.y - ph, pw, ph);
  ctx.save();
  ctx.shadowColor = 'rgba(255,205,120,0.9)';
  ctx.shadowBlur = 14;
  ctx.fillStyle = '#FFD68C';
  ctx.fillRect(x - pw * 1.8, s.y - ph, pw * 3.6, Math.max(2, ph * 0.05));
  ctx.restore();
  if (ph > 26) {
    var hg = ctx.createRadialGradient(x, s.y - ph, 0, x, s.y - ph, ph * 0.55);
    hg.addColorStop(0, 'rgba(255,214,140,0.28)');
    hg.addColorStop(1, 'rgba(255,214,140,0)');
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.arc(x, s.y - ph, ph * 0.55, 0, Math.PI * 2);
    ctx.fill();
    var rl = Math.max(12, ph * 0.4);
    var rf = ctx.createLinearGradient(0, s.y, 0, s.y + rl);
    rf.addColorStop(0, 'rgba(255,214,140,0.15)');
    rf.addColorStop(1, 'rgba(255,214,140,0)');
    ctx.fillStyle = rf;
    ctx.fillRect(x - ph * 0.09, s.y, ph * 0.18, rl);
  }
  ctx.globalAlpha = 1;
}

function drawPickup(seg, item, time) {
  var s = seg.p1.screen;
  if (s.w < 10) return;
  var x = s.x + s.w * item.offset;
  var y = s.y - s.scale * 320 * H / 2;
  var r = Math.max(3, s.w * 0.055);
  var pulse = 1 + 0.18 * Math.sin(time * 6);
  ctx.save();
  ctx.globalAlpha = seg.fog;
  ctx.shadowColor = LIME;
  ctx.shadowBlur = 12;
  ctx.fillStyle = LIME;
  ctx.beginPath();
  ctx.moveTo(x, y - r * pulse);
  ctx.lineTo(x + r * 0.7 * pulse, y);
  ctx.lineTo(x, y + r * pulse);
  ctx.lineTo(x - r * 0.7 * pulse, y);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function modernCar(c2, cx, baseY, w, o) {
  if (!o) return;
  var h = w * 0.6;
  if (o.ghost) {
    c2.strokeStyle = LIME;
    c2.lineWidth = Math.max(1, w * 0.03);
    rrPath(cx - w / 2, baseY - h, w, h, w * 0.14);
    c2.stroke();
    c2.fillStyle = 'rgba(198,249,31,0.12)';
    c2.fill();
    return;
  }
  c2.fillStyle = 'rgba(0,0,0,0.4)';
  c2.beginPath();
  c2.ellipse(cx, baseY, w * 0.52, h * 0.1, 0, 0, Math.PI * 2);
  c2.fill();
  var g = c2.createLinearGradient(0, baseY - h, 0, baseY);
  g.addColorStop(0, o.body);
  g.addColorStop(1, o.dark || shadeHex(o.body, 0.55));
  c2.fillStyle = g;
  c2.beginPath();
  c2.moveTo(cx - w * 0.5, baseY);
  c2.lineTo(cx - w * 0.5, baseY - h * 0.42);
  c2.quadraticCurveTo(cx - w * 0.44, baseY - h * 0.56, cx - w * 0.3, baseY - h * 0.64);
  c2.lineTo(cx - w * 0.2, baseY - h * 0.88);
  c2.quadraticCurveTo(cx, baseY - h * 1.0, cx + w * 0.2, baseY - h * 0.88);
  c2.lineTo(cx + w * 0.3, baseY - h * 0.64);
  c2.quadraticCurveTo(cx + w * 0.44, baseY - h * 0.56, cx + w * 0.5, baseY - h * 0.42);
  c2.lineTo(cx + w * 0.5, baseY);
  c2.closePath();
  c2.fill();
  c2.fillStyle = 'rgba(120,170,255,0.22)';
  c2.beginPath();
  c2.moveTo(cx - w * 0.17, baseY - h * 0.9);
  c2.quadraticCurveTo(cx, baseY - h * 1.0, cx + w * 0.17, baseY - h * 0.9);
  c2.lineTo(cx + w * 0.22, baseY - h * 0.66);
  c2.lineTo(cx - w * 0.22, baseY - h * 0.66);
  c2.closePath();
  c2.fill();
  c2.save();
  c2.shadowColor = o.light;
  c2.shadowBlur = w * 0.14;
  c2.fillStyle = o.light;
  c2.fillRect(cx - w * 0.44, baseY - h * 0.36, w * 0.88, Math.max(1.5, h * 0.05));
  c2.restore();
  c2.fillStyle = 'rgba(4,7,16,0.85)';
  c2.fillRect(cx - w * 0.4, baseY - h * 0.16, w * 0.8, h * 0.16);
  c2.strokeStyle = 'rgba(255,255,255,0.12)';
  c2.lineWidth = 1;
  for (var f = 0; f < 4; f++) {
    var fx = cx - w * 0.3 + f * w * 0.2;
    c2.beginPath();
    c2.moveTo(fx, baseY - h * 0.15);
    c2.lineTo(fx, baseY - h * 0.02);
    c2.stroke();
  }
  c2.fillStyle = o.accent;
  c2.fillRect(cx - w * 0.46, baseY - h * 1.06, w * 0.92, Math.max(1.5, h * 0.05));
  c2.fillStyle = 'rgba(20,28,50,0.9)';
  c2.fillRect(cx - w * 0.06, baseY - h * 1.04, w * 0.12, h * 0.18);
}

function drawCarSprite(seg, car) {
  var pct = (car.z % SEG_LEN) / SEG_LEN;
  var s1 = seg.p1.screen, s2 = seg.p2.screen;
  var sw = lerp(s1.w, s2.w, pct);
  var w = sw * 0.45;
  if (w < 3 || w > W) return;
  if (car.ghost && w > 250) return; // ghost fades out before it dwarfs the screen at the camera
  var x = lerp(s1.x, s2.x, pct) + sw * car.offset - w / 2;
  var y = lerp(s1.y, s2.y, pct);
  var h = w * 0.75;
  var clipY = seg.clip;
  if (y - h > clipY) return;
  ctx.save();
  if (clipY < H) {
    ctx.beginPath();
    ctx.rect(0, 0, W, Math.max(0, clipY));
    ctx.clip();
  }
  if (car.ghost) {
    ctx.globalAlpha = 0.4 * Math.max(0, Math.min(1, (250 - w) / 120));
    ctx.strokeStyle = LIME;
    ctx.lineWidth = Math.max(1, w * 0.03);
    rrPath(x, y - h, w, h, w * 0.14);
    ctx.stroke();
    ctx.fillStyle = 'rgba(198,249,31,0.12)';
    ctx.fill();
    ctx.globalAlpha = 1;
  } else {
    ctx.globalAlpha = seg.fog;
    var img = car.spec && typeof car.spec.sprite === 'number' ? CAR_IMG[car.spec.sprite] : null;
    if (imgOK(img)) {
      var dh = w * img.height / img.width;
      ctx.fillStyle = 'rgba(0,0,0,0.42)';
      ctx.beginPath();
      ctx.ellipse(x + w / 2, y, w * 0.5, w * 0.07, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.drawImage(img, x, y - dh, w, dh);
    } else {
      modernCar(ctx, x + w / 2, y, w, car.spec);
    }
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function drawPlayer() {
  var pw = Math.min(W * 0.3, 224);
  var px = W / 2;
  var py = H - Math.max(78, H * 0.125);
  var lean = steerInput() * 0.055;
  var bounce = (G && state === S.RACING && Math.abs(G.playerX) > 1) ? rand(-3, 3) : 0;
  py += bounce;
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(lean);
  ctx.translate(-px, -py);
  var spec = G ? G.car : CARS[carIdx];
  if (G && G.nitroT > 0) {
    ctx.save();
    ctx.shadowColor = spec.light;
    ctx.shadowBlur = 18;
    ctx.fillStyle = spec.light;
    for (var i = 0; i < 2; i++) {
      var fx = px + (i === 0 ? -pw * 0.22 : pw * 0.22);
      var fl = rand(pw * 0.15, pw * 0.35);
      ctx.beginPath();
      ctx.moveTo(fx - pw * 0.05, py);
      ctx.lineTo(fx, py + fl);
      ctx.lineTo(fx + pw * 0.05, py);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
  var pimg = CAR_IMG[carIdx % CAR_IMG.length];
  if (imgOK(pimg)) {
    var ph2 = pw * pimg.height / pimg.width;
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.ellipse(px, py, pw * 0.5, pw * 0.07, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.drawImage(pimg, px - pw / 2, py - ph2, pw, ph2);
  } else {
    modernCar(ctx, px, py, pw, spec);
  }
  ctx.restore();
}

function drawSky(time) {
  var grad = ctx.createLinearGradient(0, 0, 0, H / 2);
  grad.addColorStop(0, '#05070F');
  grad.addColorStop(0.7, '#0B1020');
  grad.addColorStop(1, '#131B36');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H / 2 + 2);
  if (imgOK(SKY_IMG)) {
    var ih = Math.round(H * 0.46);
    var dw3 = Math.round(ih * SKY_IMG.width / SKY_IMG.height);
    var off3 = ((G ? G.skyOffset : 0) * 40 + (G ? G.playerX : 0) * 90);
    off3 = ((off3 % dw3) + dw3) % dw3;
    var y3 = H / 2 - ih + 10;
    ctx.drawImage(SKY_IMG, -off3, y3, dw3, ih);
    ctx.drawImage(SKY_IMG, -off3 + dw3, y3, dw3, ih);
    if (-off3 + dw3 * 2 < W) ctx.drawImage(SKY_IMG, -off3 + dw3 * 2, y3, dw3, ih);
    ctx.fillStyle = 'rgba(5,8,18,0.20)';
    ctx.fillRect(0, 0, W, H / 2 + 2);
    var hb = ctx.createLinearGradient(0, H / 2 - 70, 0, H / 2 + 2);
    hb.addColorStop(0, 'rgba(11,16,32,0)');
    hb.addColorStop(1, 'rgba(11,16,32,0.88)');
    ctx.fillStyle = hb;
    ctx.fillRect(0, H / 2 - 70, W, 72);
  } else {
  // stars
  // stars
  for (var i = 0; i < stars.length; i++) {
    var st = stars[i];
    ctx.globalAlpha = 0.35 + 0.35 * Math.sin(time * 2 + st.tw);
    ctx.fillStyle = '#DDE4F5';
    ctx.fillRect(st.x * W, st.y * H * 0.42, st.r, st.r);
  }
  ctx.globalAlpha = 1;
  // moon
  ctx.save();
  ctx.shadowColor = 'rgba(232,236,245,0.8)';
  ctx.shadowBlur = 34;
  ctx.fillStyle = 'rgba(232,236,245,0.9)';
  ctx.beginPath();
  ctx.arc(W * 0.79, H * 0.14, Math.min(W, H) * 0.045, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // skyline parallax
  if (skyCv) {
    var SW = skyCv.width;
    var off = ((G ? G.skyOffset : 0) + (G ? G.playerX : 0) * 26) % SW;
    if (off < 0) off += SW;
    var y = H / 2 - skyH + 2;
    ctx.drawImage(skyCv, -off, y);
    ctx.drawImage(skyCv, -off + SW, y);
  }
  }
  // horizon glow
  var glow = ctx.createLinearGradient(0, H / 2 - 46, 0, H / 2 + 8);
  glow.addColorStop(0, 'rgba(198,249,31,0)');
  glow.addColorStop(1, 'rgba(198,249,31,0.10)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, H / 2 - 46, W, 54);
}

function speedStreaks() {
  ctx.strokeStyle = 'rgba(198,249,31,0.30)';
  ctx.lineWidth = 2;
  for (var i = 0; i < 10; i++) {
    var x = rand(0, W);
    var y = rand(0, H);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y + rand(50, 140));
    ctx.stroke();
  }
}

function draw(time) {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  drawSky(time);
  ctx.fillStyle = '#0A0F1E';
  ctx.fillRect(0, H / 2, W, H / 2);
  if (G) {
    if (G.shake > 0) {
      var s = G.shake * 6;
      ctx.translate(rand(-s, s), rand(-s, s));
    }
  }

  var baseSegment = findSegment(G ? G.position : 0);
  var basePercent = ((G ? G.position : 0) % SEG_LEN) / SEG_LEN;
  var camZraw = G ? G.position : 0;
  var pz = G ? playerCarZ() : PLAYER_Z;
  var playerSegment = findSegment(pz);
  var playerPercent = (pz % SEG_LEN) / SEG_LEN;
  var playerY = lerp(playerSegment.p1.world.y, playerSegment.p2.world.y, playerPercent);

  var maxy = H;
  var x = 0, dx = -(baseSegment.curve * basePercent);
  var n, seg;
  for (n = 0; n < DRAW_DIST; n++) {
    seg = segments[(baseSegment.index + n) % segments.length];
    var looped = seg.index < baseSegment.index;
    var camZ = camZraw - (looped ? trackLength : 0);
    project(seg.p1, (G ? G.playerX : 0) * ROAD_W - x, playerY + CAM_H, camZ);
    project(seg.p2, (G ? G.playerX : 0) * ROAD_W - x - dx, playerY + CAM_H, camZ);
    x += dx;
    dx += seg.curve;
    seg.clip = maxy;
    seg.fog = fogF(n / DRAW_DIST);
    if (seg.p1.camera.z <= CAM_DEPTH || seg.p2.screen.y >= maxy || seg.p2.screen.y >= seg.p1.screen.y) continue;
    renderSegment(seg);
    maxy = seg.p2.screen.y;
  }

  // sprite pass, far to near
  var buckets = {};
  if (G) {
    var camMod = ((camZraw % trackLength) + trackLength) % trackLength;
    function bucketFor(car) {
      var rel = ((car.z - camMod) % trackLength + trackLength) % trackLength;
      if (rel >= DRAW_DIST * SEG_LEN || rel < 140) return;
      var idx = Math.floor((camMod + rel) / SEG_LEN) % segments.length;
      var bn = (idx - baseSegment.index + segments.length) % segments.length;
      if (bn < 1) return;
      if (!buckets[bn]) buckets[bn] = [];
      buckets[bn].push(car);
    }
    for (var r = 0; r < G.rivals.length; r++) bucketFor(G.rivals[r]);
    if (ghost && ghost.s && ghost.s.length && state === S.RACING) {
      var gs = sampleAt2(ghost.s, G.raceT);
      var gz = ((gs[0] % trackLength) + trackLength) % trackLength;
      if (!G.ghostDone && G.raceT >= ghost.t) {
        G.ghostDone = true;
        popup(W / 2, H * 0.3, 'GHOST FINISHED — keep pushing!', GOLD, 1.4);
      }
      bucketFor({ z: gz, offset: gs[1], ghost: true });
    }
  }

  for (n = DRAW_DIST - 1; n > 0; n--) {
    seg = segments[(baseSegment.index + n) % segments.length];
    var i;
    for (i = 0; i < seg.sprites.length; i++) {
      if (seg.sprites[i].type === 'pole') drawPole(seg, seg.sprites[i]);
    }
    for (i = 0; i < seg.items.length; i++) {
      if (!seg.items[i].taken) drawPickup(seg, seg.items[i], time);
    }
    if (buckets[n]) {
      var bucket = buckets[n].slice().sort(function (a, b) { return b.z - a.z; });
      for (i = 0; i < bucket.length; i++) drawCarSprite(seg, bucket[i]);
    }
  }

  drawPlayer();

  if (G) {
    if (G.nitroT > 0) speedStreaks();
    ctx.textAlign = 'center';
    for (var j = 0; j < G.popups.length; j++) {
      var p = G.popups[j];
      ctx.globalAlpha = Math.max(0, 1 - p.t / p.life);
      ctx.fillStyle = p.col;
      ctx.font = '800 15px system-ui, sans-serif';
      ctx.fillText(p.txt, p.x, p.y);
      ctx.globalAlpha = 1;
    }
    if (G.flash > 0) {
      ctx.fillStyle = 'rgba(255,77,94,' + (G.flash * 0.4).toFixed(3) + ')';
      ctx.fillRect(-20, -20, W + 40, H + 40);
      G.flash = Math.max(0, G.flash - 0.02);
    }
  }
}

// ---------- loop ----------
function frame(ts) {
  requestAnimationFrame(frame);
  if (!last) last = ts;
  var dt = Math.min(0.05, (ts - last) / 1000);
  last = ts;
  var time = ts / 1000;
  try {
    if (G && (state === S.COUNTDOWN || state === S.RACING) && !isPortrait()) update(dt);
    if (G && state === S.FINISHED && G.finishDelay > 0) {
      G.finishDelay -= dt;
      if (G.finishDelay <= 0) showResults();
    }
    draw(time);
  } catch (e) { /* next frame repaints fully */ }
}

// ---------- boot ----------
buildTrack();
resize();
renderMenu();
requestAnimationFrame(frame);

if ('serviceWorker' in navigator) {
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('sw.js').catch(function () {});
  });
}
})();
