(() => {
'use strict';

var $ = function (id) { return document.getElementById(id); };
var canvas = $('game');
var ctx = canvas.getContext('2d');
var hud = $('hud'), posEl = $('pos'), lapEl = $('lap'), speedEl = $('speed');
var timeEl = $('time'), bestlineEl = $('bestline'), progressEl = $('progress');
var centerEl = $('center'), nitroBtn = $('nitro');
var fireBtn = $('fire'), driftBtn = $('drift'), brakeBtn = $('brake');
var menuEl = $('menu'), overEl = $('over'), overTitle = $('overTitle');
var playBtn = $('playBtn'), againBtn = $('againBtn'), homeBtn = $('homeBtn');
var bestEl = $('best'), resultEl = $('result');

// ---------- constants ----------
var CAR_IMG = ['assets/vanta.png', 'assets/ion.png', 'assets/neon.png', 'assets/ember.png'].map(function (s) {
  var im = new Image(); im.src = s;
  im.onload = function () { try { renderCarPick(); } catch (e) {} };
  return im;
});
var SKY_SRC = ['assets/skyline.jpg', 'assets/tropic.jpg', 'assets/volcano.jpg'];
var SKY_IMGS = SKY_SRC.map(function (s) { var im = new Image(); im.src = s; return im; });
var SKY_IMG = SKY_IMGS[0];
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

var TRACKS = [
  { name: 'NEON CITY', theme: 'city',
    pal: { roadL: '#141B33', roadD: '#111830', grassL: '#0A0F1E', grassD: '#080C19', rumL: '#2A3A5C', rumD: '#1B2740' },
    sections: SECTIONS },
  { name: 'TROPICAL BAY', theme: 'tropic',
    pal: { roadL: '#17251E', roadD: '#141F1A', grassL: '#0B1D16', grassD: '#081511', rumL: '#2E5C46', rumD: '#1E4030' },
    sections: [
      [30, 40, 30, 0, 0], [30, 30, 30, 3, 0], [30, 35, 30, -3, 15], [40, 50, 40, 2, 25], [30, 30, 30, -2, -15],
      [30, 45, 30, -5, 30], [30, 30, 30, 4, -20], [25, 25, 25, 0, 0], [35, 45, 35, -3, 10], [25, 30, 25, 5, -25],
      [30, 35, 30, -4, 20], [30, 30, 30, 2, 0], [30, 40, 30, -2, -10], [35, 45, 35, 4, 15], [30, 30, 30, 0, 0]
    ] },
  { name: 'VOLCANO RUN', theme: 'volcano',
    pal: { roadL: '#241C1C', roadD: '#1F1717', grassL: '#170E0E', grassD: '#120B0B', rumL: '#5C2A2A', rumD: '#3A1C1C' },
    sections: [
      [30, 40, 30, 0, 0], [25, 25, 25, 4, 20], [25, 25, 25, -5, 35], [30, 40, 30, -4, -30], [25, 25, 25, 3, 0],
      [30, 45, 30, 6, 40], [30, 35, 30, -6, -45], [25, 25, 25, 2, 15], [30, 40, 30, -3, -20], [25, 30, 25, 5, 30],
      [30, 35, 30, -4, 10], [30, 30, 30, 3, -15], [25, 25, 25, -2, 0], [30, 40, 30, 4, 25], [30, 30, 30, 0, 0]
    ] }
];
var MODES = ['QUICK RACE', 'TIME TRIAL', 'KNOCKOUT'];
var DIFFS = ['EASY', 'NORMAL', 'HARD'];
var DIFF_SCALE = [0.745, 0.80, 0.865];
var setup = store.get('mr2_setup', { track: 0, mode: 0, diff: 1 });
if (!setup || typeof setup.track !== 'number') setup = { track: 0, mode: 0, diff: 1 };
function saveSetup() { store.set('mr2_setup', setup); }
function setPalette(t) {
  var p = t.pal;
  COLOR_LIGHT = { road: p.roadL, grass: p.grassL, rumble: p.rumL, lane: 'rgba(226,232,244,0.6)' };
  COLOR_DARK  = { road: p.roadD, grass: p.grassD, rumble: p.rumD, lane: 'rgba(226,232,244,0.02)' };
  COLOR_START = { road: p.roadL, grass: p.grassL, rumble: p.rumL, lane: 'rgba(226,232,244,0.35)' };
  ROAD_SHADES_L = hexShades(p.roadL, 4);
  ROAD_SHADES_D = hexShades(p.roadD, 4);
}
var ITEM_LIST = [];
var DROPS_LIST = [];

function buildTrack() {
  var t = TRACKS[setup.track] || TRACKS[0];
  setPalette(t);
  segments = [];
  ITEM_LIST = [];
  var sc = t.sections;
  for (var i = 0; i < sc.length; i++) addRoad(sc[i][0], sc[i][1], sc[i][2], sc[i][3], sc[i][4]);
  for (i = 0; i < segments.length; i++) { segments[i].drops = []; segments[i].ideal = 0; }
  for (i = 0; i < 5; i++) {
    segments[i].colorSet = COLOR_START;
    segments[i].isStartBand = (i === 2 || i === 3);
  }
  var poleGap = t.theme === 'volcano' ? 18 : 22;
  for (i = 20; i < segments.length; i += poleGap) {
    segments[i].sprites.push({ type: 'pole', offset: (Math.floor(i / poleGap) % 2 === 0) ? -1.45 : 1.45 });
  }
  var laneCycle = [-0.67, 0, 0.67];
  var k = 0;
  for (i = 25; i < segments.length - 10; i += 36) {
    segments[i].items.push({ type: 'nitro', offset: laneCycle[k % 3], taken: false });
    k++;
  }
  var bk = 0;
  for (i = 55; i < segments.length - 10; i += 40) {
    var box = { type: 'box', offset: laneCycle[(bk + 1) % 3], taken: false, respT: 0 };
    segments[i].items.push(box); ITEM_LIST.push(box); bk++;
  }
  DROPS_LIST = [];
  if (setup.track > 0) {
    for (i = 90; i < segments.length - 20; i += 68) {
      var stO = { type: 'oil', offset: (i % 2 ? 0.45 : -0.45), life: 1e9, owner: 'x', arm: 0, used: false, seg: segments[i] };
      segments[i].drops.push(stO);
      DROPS_LIST.push(stO);
    }
  }
  for (i = 0; i < segments.length; i++) segments[i].ideal = clamp(segments[i].curve * 0.55, -0.75, 0.75);
  var pass, a, b;
  for (pass = 0; pass < 2; pass++) {
    for (i = 0; i < segments.length; i++) {
      a = segments[(i - 1 + segments.length) % segments.length];
      b = segments[(i + 1) % segments.length];
      segments[i].ideal = (segments[i].ideal * 2 + a.ideal + b.ideal) / 4;
    }
  }
  trackLength = segments.length * SEG_LEN;
  buildBackdrop(t.theme);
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
  buildBackdrop(setup.track !== undefined && TRACKS[setup.track] ? TRACKS[setup.track].theme : 'city');
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', function () { setTimeout(resize, 120); });

function buildBackdrop(theme) {
  var SW = Math.max(Math.round(W * 2), 1600);
  skyH = Math.max(130, Math.round(H * 0.18));
  skyCv = document.createElement('canvas');
  skyCv.width = SW; skyCv.height = skyH;
  var c = skyCv.getContext('2d');
  stars = [];
  var s;
  if (theme === 'tropic') {
    var gt = c.createLinearGradient(0, 0, 0, skyH);
    gt.addColorStop(0, '#04141A'); gt.addColorStop(0.65, '#0A2A33'); gt.addColorStop(1, '#0E3A40');
    c.fillStyle = gt; c.fillRect(0, 0, SW, skyH);
    c.fillStyle = 'rgba(240,248,255,0.9)';
    c.beginPath(); c.arc(SW * 0.18, skyH * 0.3, skyH * 0.1, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(240,248,255,0.06)';
    c.beginPath(); c.arc(SW * 0.18, skyH * 0.3, skyH * 0.19, 0, Math.PI * 2); c.fill();
    var wg = c.createLinearGradient(0, skyH * 0.72, 0, skyH);
    wg.addColorStop(0, 'rgba(38,196,196,0.4)'); wg.addColorStop(1, 'rgba(38,196,196,0)');
    c.fillStyle = wg; c.fillRect(0, skyH * 0.72, SW, skyH * 0.28);
    var x = 10;
    while (x < SW) {
      var ph = skyH * (0.5 + Math.random() * 0.4);
      var px = x, base = skyH * 0.99;
      c.strokeStyle = '#05130E'; c.fillStyle = '#05130E'; c.lineWidth = Math.max(2, ph * 0.05);
      c.beginPath(); c.moveTo(px, base); c.quadraticCurveTo(px + ph * 0.12, base - ph * 0.6, px + ph * 0.2, base - ph); c.stroke();
      for (var f = 0; f < 5; f++) {
        var ang = -2.4 + f * 0.55;
        c.beginPath();
        c.ellipse(px + ph * 0.2 + Math.cos(ang) * ph * 0.24, base - ph + Math.sin(ang) * ph * 0.18, ph * 0.3, ph * 0.05, ang, 0, Math.PI * 2);
        c.fill();
      }
      x += 64 + Math.random() * 90;
    }
    for (s = 0; s < 40; s++) stars.push({ x: Math.random(), y: Math.random() * 0.55, r: Math.random() * 1.2 + 0.4, tw: Math.random() * Math.PI * 2 });
  } else if (theme === 'volcano') {
    var gv = c.createLinearGradient(0, 0, 0, skyH);
    gv.addColorStop(0, '#180708'); gv.addColorStop(0.7, '#2E0E0A'); gv.addColorStop(1, '#48160D');
    c.fillStyle = gv; c.fillRect(0, 0, SW, skyH);
    c.fillStyle = '#0D0506';
    c.beginPath(); c.moveTo(0, skyH);
    var mx = 0;
    while (mx < SW) {
      var peak = skyH * (0.25 + Math.random() * 0.55);
      mx += 60 + Math.random() * 70;
      c.lineTo(mx - 30, peak); c.lineTo(mx, Math.min(skyH, peak + 40));
    }
    c.lineTo(SW, skyH); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(255,110,40,0.8)'; c.lineWidth = 2;
    c.beginPath();
    for (var mx2 = 0; mx2 <= SW; mx2 += 8) c.lineTo(mx2, skyH * 0.8 + Math.sin(mx2 * 0.05) * 4);
    c.stroke();
    for (s = 0; s < 70; s++) stars.push({ x: Math.random(), y: Math.random() * 0.85, r: Math.random() * 1.6 + 0.5, tw: Math.random() * Math.PI * 2 });
  } else {
    var x2 = 0;
    while (x2 < SW) {
      var bw = 22 + Math.random() * 72;
      var bh = skyH * (0.3 + Math.random() * 0.66);
      c.fillStyle = '#0D1326';
      c.fillRect(x2, skyH - bh, bw, bh);
      var cols = Math.floor(bw / 9), rows = Math.floor(bh / 12);
      for (var i = 0; i < cols; i++) {
        for (var j = 0; j < rows; j++) {
          if (Math.random() < 0.055) {
            c.fillStyle = Math.random() < 0.7 ? 'rgba(198,249,31,0.45)' : 'rgba(214,174,85,0.5)';
            c.fillRect(x2 + 3 + i * 9, skyH - bh + 5 + j * 12, 3, 5);
          }
        }
      }
      x2 += bw + 4 + Math.random() * 20;
    }
    for (s = 0; s < 90; s++) stars.push({ x: Math.random(), y: Math.random() * 0.85, r: Math.random() * 1.3 + 0.4, tw: Math.random() * Math.PI * 2 });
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
    skyOffset: 0,
    item: null, shieldT: 0, slipT: 0, slowT: 0, spinT: 0, miniT: 0,
    driftT: 0, drifting: false, driftDir: 0, smoke: [], rockets: [],
    pickupCd: 0, smokeCd: 0, mode: setup.mode, track: setup.track, diff: setup.diff,
    lapsTotal: 2, eliminated: []
  };
}
function playerDist() { return G.position + PLAYER_Z; }
function playerCarZ() { return ((G.position + PLAYER_Z) % trackLength + trackLength) % trackLength; }

var RIVAL_SPECS = [
  { name: 'VIPER', skill: 0.95, brave: 0.9, aggr: 0.9 },
  { name: 'ONYX', skill: 0.9, brave: 0.7, aggr: 0.6 },
  { name: 'JOLT', skill: 0.85, brave: 0.85, aggr: 0.8 },
  { name: 'RAZOR', skill: 0.92, brave: 0.6, aggr: 0.7 },
  { name: 'HAVOC', skill: 0.88, brave: 0.95, aggr: 0.95 },
  { name: 'GHOST9', skill: 0.83, brave: 0.75, aggr: 0.5 },
  { name: 'TALON', skill: 0.9, brave: 0.8, aggr: 0.75 }
];
function buildRivals() {
  var arr = [];
  var lanes = [-0.67, 0.67, 0];
  var scale = DIFF_SCALE[setup.diff] || 0.8;
  for (var i = 0; i < RIVALS; i++) {
    var lane = lanes[i % 3];
    arr.push({
      total: 2500 + 4200 * i,
      z: 0,
      base: MAX_SPEED * (scale - 0.028 * i),
      offset: lane,
      target: lane,
      spec: { body: RIVAL_BODY[i % RIVAL_BODY.length], accent: '#0E1526', light: '#FF3B4E', sprite: (i + 1) % 4,
              name: RIVAL_SPECS[i].name, skill: RIVAL_SPECS[i].skill, brave: RIVAL_SPECS[i].brave, aggr: RIVAL_SPECS[i].aggr },
      ahead: true,
      item: null, itemT: 0, shieldT: 0, slowT: 0, spinT: 0, turboT: 0, slipT: 0,
      wander: 0, wanderT: rand(1, 3)
    });
  }
  for (i = 0; i < arr.length; i++) arr[i].z = arr[i].total % trackLength;
  return arr;
}
function nearestRivalAheadOf(i) {
  var r0 = G.rivals[i], best = null, bd = 1e18;
  for (var j = 0; j < G.rivals.length; j++) {
    if (j === i) continue;
    var d = G.rivals[j].total - r0.total;
    if (d > 0 && d < bd) { bd = d; best = j; }
  }
  return best;
}
function pickItemForRival(idx) {
  var ahead = G.rivals[idx].total > playerDist();
  var w = ahead
    ? [['shield', 25], ['mine', 22], ['oil', 20], ['turbo', 13], ['electric', 20], ['rocket', 0]]
    : [['turbo', 28], ['rocket', 30], ['shield', 10], ['electric', 14], ['mine', 10], ['oil', 8]];
  var sum = 0, i;
  for (i = 0; i < w.length; i++) sum += w[i][1];
  var roll = Math.random() * sum;
  for (i = 0; i < w.length; i++) { roll -= w[i][1]; if (roll <= 0) return w[i][0]; }
  return 'turbo';
}
function useRivalItem(i, r) {
  var it = r.item;
  r.item = null;
  var pd = playerDist();
  if (it === 'turbo') {
    r.turboT = 2;
  } else if (it === 'shield') {
    r.shieldT = 5;
  } else if (it === 'mine' || it === 'oil') {
    var sI = segments[Math.floor(r.z / SEG_LEN) % segments.length];
    var dD = { type: it, offset: r.offset, life: 25, owner: 'r' + i, arm: it === 'mine' ? 0.7 : 0, used: false, seg: sI };
    sI.drops.push(dD);
    DROPS_LIST.push(dD);
  } else if (it === 'rocket') {
    var tgt = (pd > r.total) ? 'p' : nearestRivalAheadOf(i);
    G.rockets.push({ z: r.z, off: r.offset, spd: MAX_SPEED * 1.7, tgt: tgt === null ? null : G.rivals[tgt], life: 4, owner: 'r' });
  } else if (it === 'electric') {
    if (pd > r.total && pd - r.total < 6000) {
      if (G.shieldT > 0) {
        // shield holds
      } else {
        G.slowT = 1.3;
        G.flash = Math.max(G.flash, 0.4);
        popup(W / 2, H * 0.5, 'ZAPPED BY ' + r.spec.name, '#66D9F2', 0.9);
        beep(880, 0.15, 'square', 0.05, -300);
        buzz(40);
      }
    } else {
      var t2 = nearestRivalAheadOf(i);
      if (t2 !== null && G.rivals[t2].total - r.total < 6000) G.rivals[t2].slowT = 1.3;
    }
  }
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
  buildTrack();
  G = freshRace();
  G.lapsTotal = G.mode === 2 ? 5 : (G.mode === 1 ? 3 : 2);
  G.rivals = G.mode === 1 ? [] : buildRivals();
  for (var i = 0; i < segments.length; i++) {
    for (var j = 0; j < segments[i].items.length; j++) segments[i].items[j].taken = false;
  }
  DROPS_LIST = [];
  state = S.COUNTDOWN;
  menuEl.classList.add('hidden');
  overEl.classList.add('hidden');
  hud.classList.remove('hidden');
  nitroBtn.classList.remove('hidden');
  showRaceBtns();
  centerEl.classList.remove('hidden');
  buildProgress(G.rivals.length);
  posEl.textContent = G.mode === 1 ? '—' : ordinal(G.rivals.length + 1);
  lapEl.textContent = 'LAP 1/' + G.lapsTotal;
  speedEl.textContent = '0 km/h';
  timeEl.textContent = '0:00.0';
  updateProgress();
  updateNitroBtn();
  if (G.mode === 1) {
    ghost = store.get('mr2_ghost_t' + G.track, null);
    bestlineEl.textContent = (stats.bestT && stats.bestT[G.track]) ? 'RECORD ' + fmtTime(stats.bestT[G.track]) : 'no record yet';
  } else if (G.track === 0) {
    ghost = store.get('mr2_ghost', null);
    bestlineEl.textContent = stats.best ? 'BEST ' + fmtTime(stats.best) : 'no time set';
  } else {
    ghost = null;
    bestlineEl.textContent = TRACKS[G.track].name;
  }
  engineStart();
}

function buildProgress(count) {
  progressEl.innerHTML = '';
  for (var i = 0; i < count; i++) {
    var d = document.createElement('i');
    progressEl.appendChild(d);
  }
  var you = document.createElement('i');
  you.className = 'you';
  progressEl.appendChild(you);
}
function updateProgress() {
  var kids = progressEl.children;
  var span = G.lapsTotal * trackLength;
  for (var i = 0; i < G.rivals.length; i++) {
    kids[i].style.left = (clamp(G.rivals[i].total / span, 0, 1) * 100).toFixed(2) + '%';
  }
  kids[kids.length - 1].style.left = (clamp(playerDist() / span, 0, 1) * 100).toFixed(2) + '%';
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

  var mode = G.mode;
  var t = G.raceT;
  var earned = 0, isBest = false, html = '', title, titleCls = '', rank = 1;

  if (mode === 1) {
    stats.bestT = stats.bestT || {};
    var rec = stats.bestT[G.track];
    isBest = !rec || t < rec;
    if (isBest) {
      stats.bestT[G.track] = t;
      ghost = { t: t, s: decimate(G.samples) };
      store.set('mr2_ghost_t' + G.track, ghost);
      earned = 200;
    }
    stats.coins += earned;
    store.set('mr2_stats', stats);
    html = '<div class="big">' + fmtTime(t) + '</div>' +
      '<div class="sub">TIME TRIAL · ' + TRACKS[G.track].name + '</div>' +
      (earned ? '<div class="gold">+' + fmtInt(earned) + ' COINS EARNED</div>'
              : '<div class="sub">no record reward — beat ' + fmtTime(stats.bestT[G.track]) + '</div>');
    if (isBest) html += '<div class="gold">NEW TRACK RECORD — your ghost now paces ' + fmtTime(t) + '</div>';
    title = 'TIME TRIAL';
    lastResult = null;
  } else {
    if (G.rankFinal) rank = G.rankFinal;
    else {
      rank = 1;
      for (var i = 0; i < G.rivals.length; i++) if (G.rivals[i].total > playerDist()) rank++;
    }
    isBest = !stats.best || t < stats.best;
    var countsForBest = mode === 0 && G.track === 0 && !G.eliminatedMe;
    if (countsForBest && isBest) {
      stats.best = t;
      ghost = { t: t, s: decimate(G.samples) };
      store.set('mr2_ghost', ghost);
    }
    if (rank === 1 && !G.eliminatedMe) stats.wins++;
    var PAYOUT = [600, 400, 300, 200, 150, 100, 75, 50];
    earned = (PAYOUT[rank - 1] || 50) + G.overtakes * 30 + (countsForBest && isBest ? 250 : 0);
    stats.coins += earned;
    store.set('mr2_stats', stats);
    html = '<div class="big">' + (G.eliminatedMe ? 'OUT' : ordinal(rank)) + '</div>' +
      '<div class="sub">' + (mode === 2 ? 'KNOCKOUT · ' : '') + TRACKS[G.track].name +
      ' · TIME ' + fmtTime(t) + ' · ' + G.overtakes + ' overtakes</div>' +
      '<div class="gold">+' + fmtInt(earned) + ' COINS EARNED</div>';
    if (countsForBest && isBest) html += '<div class="gold">NEW BEST TIME — your ghost now paces ' + fmtTime(t) + '</div>';
    else if (stats.best) html += '<div class="sub">best: ' + fmtTime(stats.best) + '</div>';
    title = G.eliminatedMe ? 'KNOCKED OUT' : (rank === 1 ? 'VICTORY' : (rank <= 3 ? 'PODIUM' : 'FINISHED'));
    titleCls = (rank === 1 || rank <= 3) && !G.eliminatedMe ? '' : 'lost';
    lastResult = { rank: rank, time: t, overtakes: G.overtakes, car: G.car.name };
  }

  resultEl.innerHTML = html;
  $('scoreName').value = '';
  $('saveMsg').textContent = '';
  $('saveScore').disabled = false;
  $('saveScore').classList.toggle('hidden', mode === 1);
  $('scoreName').classList.toggle('hidden', mode === 1);
  overTitle.textContent = title;
  overTitle.className = titleCls;
  hud.classList.add('hidden');
  hideRaceBtns();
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
  hideRaceBtns();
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
  renderSetupRows();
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
  G.shieldT = Math.max(0, G.shieldT - dt);
  G.slipT = Math.max(0, G.slipT - dt);
  G.slowT = Math.max(0, G.slowT - dt);
  G.miniT = Math.max(0, G.miniT - dt);
  G.pickupCd = Math.max(0, G.pickupCd - dt);
  if (G.spinT > 0) G.spinT = Math.max(0, G.spinT - dt);

  var speedPercent = G.speed / MAX_SPEED;
  var playerSegment = findSegment(playerCarZ());

  // speed + brake
  var cap = MAX_SPEED * G.car.top * (G.nitroT > 0 ? NITRO_MULT : 1) * (G.miniT > 0 ? 1.14 : 1) * (G.slowT > 0 ? 0.72 : 1);
  if (G.spinT > 0) {
    G.speed = Math.max(MAX_SPEED * 0.1, G.speed - MAX_SPEED * 1.6 * dt);
  } else {
    if (brakeHeld()) G.speed -= MAX_SPEED * 1.05 * dt;
    else G.speed += ACCEL * G.car.accel * dt;
    if (G.speed > cap) G.speed = Math.max(cap, G.speed - MAX_SPEED * 0.5 * dt);
  }

  // off-road
  if (Math.abs(G.playerX) > 1) {
    if (G.speed > MAX_SPEED * 0.3) G.speed += OFF_DECEL * dt;
    G.shake = Math.max(G.shake, 0.35);
  }
  G.speed = clamp(G.speed, 0, MAX_SPEED * NITRO_MULT);

  // drift
  var steer = steerInput();
  var wantDrift = driftHeld() && G.speed > MAX_SPEED * 0.3 && steer !== 0 && G.spinT <= 0;
  if (wantDrift && !G.drifting) { G.drifting = true; G.driftDir = steer; }
  if (G.drifting) {
    if (!driftHeld() || G.speed < MAX_SPEED * 0.2) {
      if (G.driftT > 0.9) {
        G.miniT = 0.9;
        popup(W / 2, H * 0.55, 'DRIFT BOOST', LIME, 0.9);
        beep(760, 0.12, 'square', 0.05, 120);
      }
      G.drifting = false; G.driftT = 0;
    } else {
      G.driftT += dt;
      G.smokeCd -= dt;
      if (G.smokeCd <= 0 && G.smoke.length < 44) {
        G.smokeCd = 0.03;
        G.smoke.push({ x: W / 2 - G.driftDir * 52 + rand(-6, 6), y: H - Math.max(78, H * 0.125) + rand(-4, 4), r: rand(7, 12), life: rand(0.5, 0.8), t: 0 });
      }
    }
  }

  // steering
  var dx = dt * 2.2 * speedPercent * G.car.steer;
  var sEff = steer;
  if (G.slipT > 0) sEff = sEff * (0.35 + 0.85 * Math.sin(G.slipT * 22));
  if (G.spinT > 0) sEff *= 0.25;
  G.playerX += sEff * dx * (G.drifting ? 1.55 : 1.15);
  G.playerX -= dx * speedPercent * playerSegment.curve * CENTRIFUGAL * (G.drifting ? 1.3 : 1);
  G.playerX = clamp(G.playerX, -2.4, 2.4);

  // move
  var prevDist = G.position;
  G.position += G.speed * dt;
  G.skyOffset += playerSegment.curve * G.speed * dt * 0.045;
  engineUpdate(G.speed, G.nitroT > 0);

  // laps + knockout eliminations
  var lapsNow = Math.floor(playerDist() / trackLength);
  if (lapsNow > G.laps) {
    G.laps = lapsNow;
    if (G.mode === 2 && G.laps < G.lapsTotal && G.rivals.length > 3) {
      var minIdx = -1, minTotal = playerDist();
      for (var ei = 0; ei < G.rivals.length; ei++) {
        if (G.rivals[ei].total < minTotal) { minTotal = G.rivals[ei].total; minIdx = ei; }
      }
      if (minIdx === -1) {
        G.rankFinal = G.rivals.length + 1;
        G.eliminatedMe = true;
        popup(W / 2, H * 0.35, 'KNOCKED OUT!', DANGER, 1.4);
        endRace();
        return;
      }
      var gone = G.rivals.splice(minIdx, 1)[0];
      popup(W / 2, H * 0.35, gone.spec.name + ' ELIMINATED', DANGER, 1.3);
      beep(160, 0.4, 'sawtooth', 0.07);
      buildProgress(G.rivals.length);
    }
    if (G.laps >= G.lapsTotal) {
      popup(W / 2, H * 0.35, 'FINISH!', GOLD, 1.4);
      endRace();
      return;
    }
    popup(W / 2, H * 0.35, 'LAP ' + (G.laps + 1) + '/' + G.lapsTotal, GOLD, 1.2);
    beep(700, 0.15, 'square', 0.05);
  }

  // rivals
  var pd = playerDist();
  for (var i = 0; i < G.rivals.length; i++) {
    var r = G.rivals[i];
    var rSegIdx = Math.floor(r.z / SEG_LEN) % segments.length;
    var look = segments[(rSegIdx + 10) % segments.length];
    r.shieldT = Math.max(0, r.shieldT - dt);
    r.slowT = Math.max(0, r.slowT - dt);
    if (r.spinT > 0) r.spinT = Math.max(0, r.spinT - dt);
    r.turboT = Math.max(0, r.turboT - dt);
    r.wanderT -= dt;
    if (r.wanderT <= 0) { r.wanderT = rand(1.5, 4); r.wander = rand(-0.14, 0.14); }

    // racing line: cut apexes, per-driver skill plus a little wander
    var tgt = look.ideal * (0.55 + 0.45 * r.spec.skill) + (r.wander || 0);
    var otOther = null, otDz = 2600;
    if (pd > r.total && pd - r.total < otDz && Math.abs(G.playerX - r.offset) < 0.42) { otOther = { off: G.playerX }; otDz = pd - r.total; }
    for (var j = 0; j < G.rivals.length; j++) {
      if (j === i) continue;
      var oj = G.rivals[j];
      var dj = oj.total - r.total;
      if (dj > 0 && dj < otDz && Math.abs(oj.offset - r.offset) < 0.42) { otOther = oj; otDz = dj; }
    }
    if (otOther) tgt += (r.offset >= otOther.off ? 0.55 : -0.55) * (0.6 + 0.5 * r.spec.aggr);
    if (Math.abs(r.offset) > 1.15) tgt = 0;
    r.target = clamp(tgt, -1.05, 1.05);
    r.offset += (r.target - r.offset) * Math.min(1, dt * 1.7);

    // corner braking + effects
    var curveAhead = Math.abs(look.curve);
    var factor = (1 - Math.min(0.32, curveAhead * 0.05 * (1.15 - r.spec.brave))) *
      (r.turboT > 0 ? 1.25 : 1) * (r.slowT > 0 ? 0.6 : 1) * (r.spinT > 0 ? 0.3 : 1);
    if (r.total < pd - 8000) factor *= 1.08;
    else if (r.total > pd + 15000) factor *= 0.9;
    r.speed = r.base * factor;
    r.total += r.speed * dt;
    r.z = ((r.total % trackLength) + trackLength) % trackLength;

    // rival grabs item boxes
    var rseg = segments[rSegIdx];
    for (var mm = 0; mm < rseg.items.length; mm++) {
      var ritem = rseg.items[mm];
      if (ritem.type !== 'box' || ritem.taken || r.item) continue;
      if (Math.abs(ritem.offset - r.offset) < 0.32 && Math.random() < 0.5 + 0.3 * r.spec.aggr) {
        ritem.taken = true;
        ritem.respT = 8;
        r.item = pickItemForRival(i);
        r.itemT = rand(1.5, 5) / (0.6 + 0.5 * r.spec.aggr);
      }
    }
    if (r.item) {
      r.itemT -= dt;
      if (r.itemT <= 0) useRivalItem(i, r);
    }

    // rival hits drops
    var rseg2 = segments[rSegIdx];
    for (mm = rseg2.drops.length - 1; mm >= 0; mm--) {
      var rd = rseg2.drops[mm];
      if (rd.used || rd.arm > 0 || rd.owner === 'r' + i) continue;
      if (Math.abs(rd.offset - r.offset) > 0.34) continue;
      if (rd.type === 'mine') {
        if (rd.owner !== 'x') rd.used = true; else rd.arm = 5;
        if (r.shieldT > 0) r.shieldT = 0;
        else { r.spinT = 1.5; r.slowT = 1.6; }
      } else {
        if (rd.owner !== 'x') rd.used = true; else rd.arm = 5;
        r.slipT = 1.4;
      }
    }
    if (r.slipT > 0) {
      r.slipT = Math.max(0, r.slipT - dt);
      r.offset += Math.sin(Date.now() / 60 + i * 2) * 0.02;
    }

    var aheadNow = r.total > pd;
    if (r.ahead && !aheadNow) {
      G.overtakes++;
      popup(W / 2, H * 0.45, 'OVERTAKE', GOLD, 0.9);
      beep(660, 0.08, 'square', 0.05);
    }
    r.ahead = aheadNow;

    // collision with player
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
  var pzi = Math.floor(pz / SEG_LEN);
  for (var k2 = -1; k2 <= 1; k2++) {
    var seg = segments[(pzi + k2 + segments.length) % segments.length];
    for (var m = 0; m < seg.items.length; m++) {
      var item = seg.items[m];
      if (item.taken || Math.abs(item.offset - G.playerX) > 0.3) continue;
      if (item.type === 'box') {
        if (G.item) continue;
        item.taken = true; item.respT = 8;
        G.item = pickItemFor(playerRank());
        updateItemHud();
        popup(W / 2, H * 0.5, ITEM_NAMES[G.item] + '!', '#66D9F2', 0.9);
        beep(980, 0.1, 'square', 0.05);
        buzz(20);
      } else {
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

  // item box respawn
  for (k2 = 0; k2 < ITEM_LIST.length; k2++) {
    var bi = ITEM_LIST[k2];
    if (bi.taken && bi.respT > 0) { bi.respT -= dt; if (bi.respT <= 0) bi.taken = false; }
  }

  // drop arming and expiry
  for (k2 = DROPS_LIST.length - 1; k2 >= 0; k2--) {
    var d2 = DROPS_LIST[k2];
    if (d2.arm > 0) d2.arm = Math.max(0, d2.arm - dt);
    if (d2.life < 1e8) {
      d2.life -= dt;
      if (d2.life <= 0) {
        var di2 = d2.seg.drops.indexOf(d2);
        if (di2 !== -1) d2.seg.drops.splice(di2, 1);
        DROPS_LIST.splice(k2, 1);
      }
    }
  }

  // road hazards: mines and oil
  for (k2 = -2; k2 <= 2; k2++) {
    var dseg = segments[(pzi + k2 + segments.length) % segments.length];
    var ddz = wrapDz(dseg.index * SEG_LEN + SEG_LEN / 2 - pz);
    if (Math.abs(ddz) > 240) continue;
    for (m = dseg.drops.length - 1; m >= 0; m--) {
      var d = dseg.drops[m];
      if (d.arm > 0) { d.arm = Math.max(0, d.arm - dt); continue; }
      if (d.used || d.owner === 'p') continue;
      if (Math.abs(d.offset - G.playerX) > 0.36) continue;
      if (G.shieldT > 0) {
        if (d.owner !== 'x') d.used = true;
        else d.arm = 5;
        popup(W / 2, H * 0.5, 'BLOCKED', '#66D9F2', 0.8);
        beep(520, 0.1, 'sine', 0.05);
        continue;
      }
      if (d.type === 'mine') {
        d.used = true;
        hitPlayer('MINE HIT!');
      } else {
        if (d.owner !== 'x') d.used = true;
        else d.arm = 5;
        G.slipT = 1.5;
        popup(W / 2, H * 0.5, 'OIL SLICK!', '#8A94B8', 0.9);
        beep(180, 0.2, 'sine', 0.05, -80);
        buzz(40);
      }
    }
  }

  // rockets in flight
  for (var rk = G.rockets.length - 1; rk >= 0; rk--) {
    var rc = G.rockets[rk];
    rc.z = ((rc.z + rc.spd * dt) % trackLength + trackLength) % trackLength;
    rc.life -= dt;
    if (rc.life <= 0) { G.rockets.splice(rk, 1); continue; }
    if (rc.owner === 'r' && rc.tgt === 'p') {
      rc.off += clamp(G.playerX - rc.off, -0.9 * dt, 0.9 * dt);
      var pdz = wrapDz(playerCarZ() - rc.z);
      if (Math.abs(pdz) < 420 && Math.abs(rc.off - G.playerX) < 0.5) {
        G.rockets.splice(rk, 1);
        if (G.shieldT > 0) { popup(W / 2, H * 0.5, 'BLOCKED', '#66D9F2', 0.9); beep(520, 0.1, 'sine', 0.05); }
        else hitPlayer('ROCKET HIT!');
        continue;
      }
    } else if (rc.owner === 'p' && rc.tgt) {
      var ti = G.rivals.indexOf(rc.tgt);
      if (ti === -1) { G.rockets.splice(rk, 1); continue; }
      var trr = G.rivals[ti];
      var rdz = wrapDz(trr.z - rc.z);
      if (Math.abs(rdz) < 460 && Math.abs(rc.off - trr.offset) < 0.55) {
        G.rockets.splice(rk, 1);
        if (trr.shieldT > 0) { trr.shieldT = 0; popup(W / 2, H * 0.5, 'BLOCKED', '#66D9F2', 0.9); }
        else {
          trr.spinT = 1.5; trr.slowT = 1.8;
          popup(W / 2, H * 0.45, 'ROCKET HIT!', GOLD, 1);
          beep(140, 0.3, 'sawtooth', 0.07, 40);
          buzz(50);
        }
        continue;
      }
    } else if (rc.owner === 'r') {
      // rival-fired rocket at another rival
      if (rc.tgt && rc.tgt !== 'p') {
        var ti2 = G.rivals.indexOf(rc.tgt);
        if (ti2 === -1) { G.rockets.splice(rk, 1); continue; }
        var rz2 = wrapDz(G.rivals[ti2].z - rc.z);
        if (Math.abs(rz2) < 460 && Math.abs(rc.off - G.rivals[ti2].offset) < 0.55) {
          G.rockets.splice(rk, 1);
          if (G.rivals[ti2].shieldT > 0) G.rivals[ti2].shieldT = 0;
          else { G.rivals[ti2].spinT = 1.5; G.rivals[ti2].slowT = 1.8; }
          continue;
        }
      }
    }
  }

  // smoke particles
  for (var sm = G.smoke.length - 1; sm >= 0; sm--) {
    var p = G.smoke[sm];
    p.t += dt; p.y -= 46 * dt; p.r += 30 * dt;
    if (p.t >= p.life) G.smoke.splice(sm, 1);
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
  posEl.textContent = G.mode === 1 ? '—' : ordinal(rank);
  lapEl.textContent = 'LAP ' + Math.min(G.laps + 1, G.lapsTotal) + '/' + G.lapsTotal;
  speedEl.textContent = fmtInt(G.speed / 100) + ' km/h' + (G.nitroT > 0 ? ' · NITRO' : '');
  timeEl.textContent = fmtTime(G.raceT);
  updateProgress();
}


// ---------- phase 1: items ----------
var ITEM_NAMES = { turbo: 'TURBO', shield: 'SHIELD', rocket: 'ROCKET', mine: 'MINE', oil: 'OIL', electric: 'ZAP' };
function wrapDz(dz) {
  if (dz > trackLength / 2) dz -= trackLength;
  if (dz < -trackLength / 2) dz += trackLength;
  return dz;
}
function playerRank() {
  if (!G) return 1;
  var pd = playerDist(), rk = 1;
  for (var i = 0; i < G.rivals.length; i++) if (G.rivals[i].total > pd) rk++;
  return rk;
}
function pickItemFor(rank) {
  var total = G.rivals.length + 1;
  var w;
  if (rank <= 2) w = [['shield', 30], ['mine', 24], ['oil', 22], ['electric', 14], ['turbo', 10], ['rocket', 0]];
  else if (rank >= total - 1) w = [['turbo', 34], ['rocket', 26], ['shield', 12], ['electric', 14], ['mine', 8], ['oil', 6]];
  else w = [['turbo', 20], ['rocket', 20], ['shield', 15], ['oil', 15], ['mine', 15], ['electric', 15]];
  var sum = 0, i;
  for (i = 0; i < w.length; i++) sum += w[i][1];
  var roll = Math.random() * sum;
  for (i = 0; i < w.length; i++) { roll -= w[i][1]; if (roll <= 0) return w[i][0]; }
  return 'turbo';
}
function nearestAheadRival() {
  if (!G) return null;
  var pd = playerDist(), best = null, bd = 1e18;
  for (var i = 0; i < G.rivals.length; i++) {
    var d = G.rivals[i].total - pd;
    if (d > 0 && d < bd) { bd = d; best = i; }
  }
  return best;
}
function fireItem() {
  if (state !== S.RACING || !G || !G.item) return;
  var it = G.item;
  G.item = null;
  updateItemHud();
  var pz = playerCarZ();
  var segI = findSegment(pz);
  if (it === 'turbo') {
    G.nitroT = Math.max(G.nitroT, 3.0);
    popup(W / 2, H * 0.5, 'TURBO!', LIME, 0.9);
    beep(980, 0.16, 'square', 0.06, 200);
  } else if (it === 'shield') {
    G.shieldT = 6;
    popup(W / 2, H * 0.5, 'SHIELD UP', '#66D9F2', 0.9);
    beep(620, 0.14, 'sine', 0.06, 300);
  } else if (it === 'rocket') {
    var t = nearestAheadRival();
    G.rockets.push({ z: pz, off: G.playerX, spd: MAX_SPEED * 1.7, tgt: t === null ? null : G.rivals[t], life: 4, owner: 'p' });
    beep(320, 0.25, 'sawtooth', 0.07, 240);
    popup(W / 2, H * 0.5, 'ROCKET AWAY', GOLD, 0.8);
  } else if (it === 'mine') {
    var dM = { type: 'mine', offset: G.playerX, life: 25, owner: 'p', arm: 0.7, used: false, seg: segI };
    segI.drops.push(dM);
    DROPS_LIST.push(dM);
    beep(200, 0.12, 'square', 0.05, 80);
  } else if (it === 'oil') {
    var dO = { type: 'oil', offset: G.playerX, life: 25, owner: 'p', arm: 0, used: false, seg: segI };
    segI.drops.push(dO);
    DROPS_LIST.push(dO);
    beep(180, 0.15, 'sine', 0.05, -60);
  } else if (it === 'electric') {
    var eT = nearestAheadRival(), zapped = false;
    if (eT !== null && G.rivals[eT].total - playerDist() < 6000) {
      var er = G.rivals[eT];
      if (er.shieldT > 0) { er.shieldT = 0; popup(W / 2, H * 0.5, 'BLOCKED', '#66D9F2', 0.9); }
      else {
        er.slowT = 1.4; er.spinT = Math.max(er.spinT, 0.5);
        popup(W / 2, H * 0.45, 'ZAPPED ' + er.spec.name, '#66D9F2', 0.9);
        zapped = true;
      }
    }
    if (!zapped) popup(W / 2, H * 0.5, 'NO TARGET IN RANGE', '#8A94B8', 0.8);
    beep(880, 0.18, 'square', 0.06, -400);
  }
}
function hitPlayer(label) {
  G.spinT = 1.5;
  G.speed *= 0.35;
  G.shake = 1;
  G.flash = 0.6;
  popup(W / 2, H * 0.5, label, DANGER, 1);
  beep(110, 0.3, 'sawtooth', 0.08, 50);
  buzz(90);
}
function updateItemHud() {
  if (!fireBtn) return;
  if (G && G.item) { fireBtn.textContent = ITEM_NAMES[G.item]; fireBtn.classList.add('has'); }
  else { fireBtn.textContent = 'NO ITEM'; fireBtn.classList.remove('has'); }
}
function showRaceBtns() {
  if (!fireBtn) return;
  fireBtn.classList.remove('hidden');
  driftBtn.classList.remove('hidden');
  brakeBtn.classList.remove('hidden');
  updateItemHud();
}
function hideRaceBtns() {
  if (!fireBtn) return;
  fireBtn.classList.add('hidden');
  driftBtn.classList.add('hidden');
  brakeBtn.classList.add('hidden');
  if (driftTouch) { driftTouch = false; driftBtn.classList.remove('on'); }
}

// ---------- phase 1: draw helpers ----------
function drawDrop(seg, d, time) {
  var s = seg.p1.screen;
  if (s.w < 10) return;
  var x = s.x + s.w * d.offset;
  var y = s.y - s.scale * 30 * H / 2;
  var r = Math.max(3, s.w * 0.06);
  ctx.save();
  ctx.globalAlpha = seg.fog;
  if (d.type === 'oil') {
    ctx.fillStyle = 'rgba(10,12,20,0.85)';
    ctx.beginPath(); ctx.ellipse(x, y, r * 1.8, r * 0.7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(120,140,255,0.4)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.ellipse(x, y, r * 1.8, r * 0.7, 0, 0, Math.PI * 2); ctx.stroke();
  } else {
    ctx.fillStyle = '#15181F';
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    var blink = (Math.sin(time * 9) + 1) / 2;
    ctx.fillStyle = 'rgba(255,77,94,' + (0.4 + 0.6 * blink) + ')';
    ctx.beginPath(); ctx.arc(x, y, r * 0.45, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}
function drawRocket(rc) {
  var segI = findSegment(rc.z);
  var s = segI.p1.screen;
  if (s.w < 8) return;
  var x = s.x + s.w * rc.off;
  var y = s.y - s.scale * 240 * H / 2;
  var r = Math.max(2, s.w * 0.03);
  ctx.save();
  ctx.globalAlpha = segI.fog;
  ctx.shadowColor = '#FFB347';
  ctx.shadowBlur = 10;
  ctx.fillStyle = '#FFD27A';
  ctx.beginPath(); ctx.ellipse(x, y, r * 2.2, r * 0.8, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,140,60,0.5)';
  ctx.beginPath(); ctx.ellipse(x - r * 3, y, r * 1.4, r * 0.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
function drawSmokeFx() {
  if (!G || !G.smoke.length) return;
  for (var i = 0; i < G.smoke.length; i++) {
    var p = G.smoke[i];
    ctx.globalAlpha = 0.34 * (1 - p.t / p.life);
    ctx.fillStyle = '#B9C2D8';
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// ---------- phase 1: setup rows ----------
function renderSetupRows() {
  buildRow('modeRow', MODES, setup.mode, function (i) { setup.mode = i; saveSetup(); });
  buildRow('trackRow', (function () { var out = []; for (var i = 0; i < TRACKS.length; i++) out.push(TRACKS[i].name); return out; })(), setup.track, function (i) { setup.track = i; saveSetup(); });
  buildRow('diffRow', DIFFS, setup.diff, function (i) { setup.diff = i; saveSetup(); });
}
function buildRow(id, labels, sel, onpick) {
  var el = document.getElementById(id);
  if (!el) return;
  el.innerHTML = '';
  for (var i = 0; i < labels.length; i++) {
    (function (idx) {
      var b = document.createElement('button');
      b.className = 'chip' + (idx === sel ? ' on' : '');
      b.textContent = labels[idx];
      b.addEventListener('click', function () { onpick(idx); beep(700, 0.06, 'square', 0.04); renderSetupRows(); });
      el.appendChild(b);
    })(i);
  }
}

// ---------- input ----------
var keyL = false, keyR = false;
var keyBrake = false, keyDrift = false;
var brakeTouch = false, driftTouch = false;
var touches = {};
function brakeHeld() { return keyBrake || brakeTouch; }
function driftHeld() { return keyDrift || driftTouch; }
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
  if ((e.key === ' ' || e.key === 'e' || e.key === 'E') && !e.repeat) fireItem();
  if ((e.key === 'n' || e.key === 'N') && !e.repeat) useNitro();
  if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') keyBrake = true;
  if (e.key === 'Shift' || e.key === 'x' || e.key === 'X') keyDrift = true;
  if (e.key === 'Enter' && (state === S.MENU || state === S.FINISHED)) startRace();
});
window.addEventListener('keyup', function (e) {
  if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keyL = false;
  if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keyR = false;
  if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') keyBrake = false;
  if (e.key === 'Shift' || e.key === 'x' || e.key === 'X') keyDrift = false;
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
fireBtn.addEventListener('pointerdown', function (e) { e.preventDefault(); fireItem(); });
driftBtn.addEventListener('pointerdown', function (e) { e.preventDefault(); driftTouch = true; driftBtn.classList.add('on'); });
driftBtn.addEventListener('pointerup', function () { driftTouch = false; driftBtn.classList.remove('on'); });
driftBtn.addEventListener('pointercancel', function () { driftTouch = false; driftBtn.classList.remove('on'); });
driftBtn.addEventListener('pointerleave', function () { driftTouch = false; driftBtn.classList.remove('on'); });
brakeBtn.addEventListener('pointerdown', function (e) { e.preventDefault(); brakeTouch = true; });
brakeBtn.addEventListener('pointerup', function () { brakeTouch = false; });
brakeBtn.addEventListener('pointercancel', function () { brakeTouch = false; });
brakeBtn.addEventListener('pointerleave', function () { brakeTouch = false; });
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
  ctx.save();
  ctx.globalAlpha = seg.fog;
  if (item.type === 'box') {
    ctx.strokeStyle = '#66D9F2';
    ctx.lineWidth = Math.max(1.5, r * 0.22);
    ctx.shadowColor = '#66D9F2';
    ctx.shadowBlur = 10;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(time * 2.2);
    ctx.strokeRect(-r, -r, r * 2, r * 2);
    ctx.restore();
    ctx.fillStyle = '#66D9F2';
    ctx.font = '700 ' + Math.max(7, r * 1.4) + 'px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', x, y);
  } else {
    var pulse = 1 + 0.18 * Math.sin(time * 6);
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
  }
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
  var spinAng = (G && G.spinT > 0) ? (1.5 - G.spinT) * 7 : 0;
  var bounce = (G && state === S.RACING && Math.abs(G.playerX) > 1) ? rand(-3, 3) : 0;
  py += bounce;
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(lean + spinAng);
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
  if (G && G.shieldT > 0 && state === S.RACING) {
    var flick = 0.5 + 0.35 * Math.sin(Date.now() / 80);
    ctx.strokeStyle = 'rgba(102,217,242,' + flick + ')';
    ctx.lineWidth = 3;
    ctx.shadowColor = '#66D9F2';
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.ellipse(px, py - pw * 0.28, pw * 0.62, pw * 0.55, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;
  }
}

function drawSky(time) {
  var grad = ctx.createLinearGradient(0, 0, 0, H / 2);
  grad.addColorStop(0, '#05070F');
  grad.addColorStop(0.7, '#0B1020');
  grad.addColorStop(1, '#131B36');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H / 2 + 2);
  var skyImg = SKY_IMGS[G ? G.track : 0] || SKY_IMGS[0];
  if (imgOK(skyImg)) {
    var ih = Math.round(H * 0.46);
    var dw3 = Math.round(ih * skyImg.width / skyImg.height);
    var off3 = ((G ? G.skyOffset : 0) * 40 + (G ? G.playerX : 0) * 90);
    off3 = ((off3 % dw3) + dw3) % dw3;
    var y3 = H / 2 - ih + 10;
    ctx.drawImage(skyImg, -off3, y3, dw3, ih);
    ctx.drawImage(skyImg, -off3 + dw3, y3, dw3, ih);
    if (-off3 + dw3 * 2 < W) ctx.drawImage(skyImg, -off3 + dw3 * 2, y3, dw3, ih);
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
    for (i = 0; i < seg.drops.length; i++) {
      if (!seg.drops[i].used && seg.drops[i].arm <= 0) drawDrop(seg, seg.drops[i], time);
    }
    if (buckets[n]) {
      var bucket = buckets[n].slice().sort(function (a, b) { return b.z - a.z; });
      for (i = 0; i < bucket.length; i++) drawCarSprite(seg, bucket[i]);
    }
  }

  if (G && G.rockets) {
    for (var rki = 0; rki < G.rockets.length; rki++) drawRocket(G.rockets[rki]);
  }
  drawPlayer();
  drawSmokeFx();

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

// dev-only FPS meter, active only with ?dev=1 in the URL
if (/[?&]dev=1/.test(location.search)) {
  var devFps = document.createElement('div');
  devFps.style.cssText = 'position:fixed;top:2px;left:50%;transform:translateX(-50%);z-index:99;color:#B4FF39;font:700 11px monospace;background:rgba(0,0,0,0.55);padding:2px 8px;border-radius:6px;';
  document.body.appendChild(devFps);
  var devFrames = 0, devLast = performance.now();
  (function devTick() {
    requestAnimationFrame(devTick);
    devFrames++;
    var now = performance.now();
    if (now - devLast >= 1000) {
      devFps.textContent = Math.round(devFrames * 1000 / (now - devLast)) + ' FPS';
      devFrames = 0; devLast = now;
    }
  })();
}
