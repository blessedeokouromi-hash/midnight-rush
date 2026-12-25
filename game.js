(() => {
'use strict';

var $ = function (id) { return document.getElementById(id); };
var canvas = $('game');
var ctx = canvas.getContext('2d');
var hud = $('hud'), scoreEl = $('score'), speedEl = $('speed'), comboEl = $('combo');
var nitroBtn = $('nitro'), menuEl = $('menu'), overEl = $('over');
var playBtn = $('playBtn'), againBtn = $('againBtn'), homeBtn = $('homeBtn');
var bestEl = $('best'), resultEl = $('result');

var LANES = 3;
var LIME = '#C6F91F';
var NAVY = '#0B1020';
var ROAD = '#10162B';
var EDGE = '#1A2140';
var GOLD = '#D6AE55';
var TRAFFIC_COLORS = ['#2A3854', '#22304A', '#31405F', '#3B2F52', '#1E2A44'];

var store = {
  get: function (k, d) {
    try { var v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); }
    catch (e) { return d; }
  },
  set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
};

var runs = store.get('mr_runs', []);
if (!runs || !runs.length) runs = [];
var best = runs.length ? runs[0].d : 0;
var ghost = store.get('mr_ghost', null);

var S = { MENU: 0, PLAY: 1, OVER: 2 };
var state = S.MENU;
var last = 0;

var W = 0, H = 0, DPR = 1;
var roadX = 0, roadW = 0, laneW = 0, carW = 0, carH = 0, pxm = 1, playerY = 0;

function layout() {
  roadW = Math.min(W * 0.94, 460);
  roadX = (W - roadW) / 2;
  laneW = roadW / LANES;
  carW = laneW * 0.62;
  carH = carW * 2.05;
  pxm = carH / 4.4;
  playerY = H - Math.max(96, H * 0.17) - carH;
}

function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width = Math.round(W * DPR);
  canvas.height = Math.round(H * DPR);
  canvas.style.width = W + 'px';
  canvas.style.height = H + 'px';
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  layout();
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', function () { setTimeout(resize, 120); });

function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function easeOut(t) { return 1 - (1 - t) * (1 - t); }
function fmt(n) { return Math.round(n).toLocaleString('en'); }
function rand(a, b) { return a + Math.random() * (b - a); }

// ---------- audio ----------
var AC = null;
function beep(freq, dur, type, vol, slide) {
  try {
    if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)();
    if (AC.state === 'suspended') AC.resume();
    var o = AC.createOscillator(), g = AC.createGain();
    o.type = type || 'square';
    o.frequency.value = freq;
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, AC.currentTime + dur);
    g.gain.value = vol || 0.04;
    o.connect(g); g.connect(AC.destination);
    o.start();
    g.gain.exponentialRampToValueAtTime(0.0001, AC.currentTime + dur);
    o.stop(AC.currentTime + dur);
  } catch (e) {}
}
function buzz(ms) { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {} }

// ---------- state ----------
var G = null;
function freshGame() {
  return {
    dist: 0, points: 0, bonus: 0,
    base: 30, max: 80, speed: 30, top: 30,
    from: 1, to: 1, lt: 1, laneX: 1,
    misses: 0, combo: 0, comboT: 0, prog: 0,
    charges: 1, nitroT: 0,
    traffic: [], spawnT: 0.9,
    popups: [], shake: 0, flash: 0,
    runT: 0, samples: [], sT: 0, ghostDone: false
  };
}

function laneCenterX(lane) { return roadX + laneW * (lane + 0.5); }

function startGame() {
  G = freshGame();
  state = S.PLAY;
  menuEl.classList.add('hidden');
  overEl.classList.add('hidden');
  hud.classList.remove('hidden');
  nitroBtn.classList.remove('hidden');
  nitroBtn.textContent = 'NITRO ×1';
  comboEl.classList.add('hidden');
  beep(220, 0.14, 'sawtooth', 0.05, 440);
  popup(W / 2, H * 0.35, 'GO', LIME, 0.9);
}

function decimate(samples) {
  if (samples.length <= 700) return samples.slice();
  var step = Math.ceil(samples.length / 700);
  var out = [];
  for (var i = 0; i < samples.length; i += step) out.push(samples[i]);
  var l = samples[samples.length - 1];
  if (out[out.length - 1] !== l) out.push(l);
  return out;
}

function endGame() {
  state = S.OVER;
  G.flash = 1;
  buzz(120);
  beep(180, 0.4, 'sawtooth', 0.07, 40);
  var d = Math.floor(G.dist);
  var isBest = d > best;
  if (isBest) {
    best = d;
    runs.unshift({ d: d, t: Date.now() });
    runs = runs.slice(0, 5);
    store.set('mr_runs', runs);
    ghost = { d: d, s: decimate(G.samples) };
    store.set('mr_ghost', ghost);
  }
  var html = '<div class="big">' + fmt(G.points) + '</div>' +
    '<div class="sub">' + fmt(d) + ' m · top ' + fmt(G.top * 3.6) + ' km/h · ' + G.misses + ' near misses</div>';
  if (isBest) html += '<div class="gold">NEW BEST — your ghost now paces ' + fmt(d) + ' m</div>';
  else if (ghost) html += '<div class="sub">ghost pace: ' + fmt(ghost.d) + ' m (' + fmt(ghost.d - d) + ' m ahead)</div>';
  resultEl.innerHTML = html;
  hud.classList.add('hidden');
  nitroBtn.classList.add('hidden');
  overEl.classList.remove('hidden');
}

function toMenu() {
  state = S.MENU;
  hud.classList.add('hidden');
  overEl.classList.add('hidden');
  nitroBtn.classList.add('hidden');
  renderMenu();
  menuEl.classList.remove('hidden');
}

function renderMenu() {
  var lines = [];
  for (var i = 0; i < Math.min(3, runs.length); i++) lines.push(fmt(runs[i].d) + ' m');
  var html = runs.length ? 'BEST RUNS — ' + lines.join(' · ') : 'no runs yet — set the first pace';
  html += '<br>' + (ghost ? 'your ghost is saved and races you every run' : 'finish a run to create your ghost');
  bestEl.innerHTML = html;
}

function popup(x, y, txt, col, life) {
  G.popups.push({ x: x, y: y, txt: txt, col: col || LIME, t: 0, life: life || 1.1 });
}

function useNitro() {
  if (state !== S.PLAY || !G || G.charges <= 0 || G.nitroT > 0) return;
  G.charges--;
  G.nitroT = 2.6;
  nitroBtn.textContent = G.charges > 0 ? 'NITRO ×' + G.charges : 'NITRO';
  beep(90, 0.5, 'sawtooth', 0.06, 320);
  popup(W / 2, playerY - carH, 'NITRO!', LIME, 0.9);
}

function move(dir) {
  if (state !== S.PLAY || !G) return;
  var to = clamp(G.to + dir, 0, LANES - 1);
  if (to !== G.to) { G.from = G.to; G.to = to; G.lt = 0; }
}

function nearMiss(cx, y) {
  G.misses++;
  G.combo++;
  G.comboT = 2.2;
  var pts = 40 + G.combo * 10;
  G.bonus += pts;
  G.prog++;
  popup(cx, y, 'NEAR MISS +' + pts, G.combo > 1 ? GOLD : LIME, 0.9);
  if (G.combo > 1) {
    comboEl.textContent = 'NEAR MISS ×' + G.combo;
    comboEl.classList.remove('hidden');
  }
  if (G.prog >= 2) {
    G.prog = 0;
    if (G.charges < 3) {
      G.charges++;
      nitroBtn.textContent = 'NITRO ×' + G.charges;
      popup(cx, y - 42, 'NITRO +1', LIME, 0.8);
    }
  }
  beep(660, 0.07, 'square', 0.05);
  buzz(18);
}

function crash() {
  G.shake = 1;
  endGame();
}

function spawnWave() {
  var two = Math.random() < clamp(0.18 + (G.base - 30) / 120, 0.15, 0.6);
  var lanesArr = [0, 1, 2];
  for (var i = 2; i > 0; i--) {
    var j = Math.floor(Math.random() * (i + 1));
    var t = lanesArr[i]; lanesArr[i] = lanesArr[j]; lanesArr[j] = t;
  }
  var n = two ? 2 : 1;
  for (var k = 0; k < n; k++) {
    var truck = Math.random() < 0.18;
    var spdF = truck ? rand(0.42, 0.55) : rand(0.48, 0.75);
    G.traffic.push({
      lane: lanesArr[k],
      y: -carH * (truck ? 1.7 : 1.1) - rand(0, 60),
      spd: G.base * spdF,
      w: truck ? carW * 0.8 : carW,
      h: truck ? carH * 1.6 : carH,
      col: TRAFFIC_COLORS[Math.floor(Math.random() * TRAFFIC_COLORS.length)],
      done: false
    });
  }
}

// ---------- ghost playback ----------
function sampleAt(s, t) {
  if (t <= s[0][0]) return s[0][1];
  for (var i = 1; i < s.length; i++) {
    if (t <= s[i][0]) {
      var a = s[i - 1], b = s[i];
      var f = (t - a[0]) / ((b[0] - a[0]) || 1);
      return a[1] + (b[1] - a[1]) * f;
    }
  }
  return s[s.length - 1][1];
}
function sampleLaneAt(s, t) {
  var lane = s[0][2];
  for (var i = 0; i < s.length; i++) {
    if (s[i][0] <= t) lane = s[i][2];
    else break;
  }
  return lane;
}

// ---------- update ----------
function update(dt) {
  G.runT += dt;
  G.base = Math.min(G.max, G.base + 0.85 * dt);
  var mult = G.nitroT > 0 ? 1.55 : 1;
  G.speed = G.base * mult;
  if (G.speed > G.top) G.top = G.speed;
  if (G.nitroT > 0) G.nitroT = Math.max(0, G.nitroT - dt);
  if (G.lt < 1) G.lt = Math.min(1, G.lt + dt / 0.13);
  G.laneX = G.from + (G.to - G.from) * easeOut(G.lt);
  G.dist += G.speed * dt;
  G.points = Math.floor(G.dist + G.bonus);

  if (G.comboT > 0) {
    G.comboT -= dt;
    if (G.comboT <= 0) { G.combo = 0; comboEl.classList.add('hidden'); }
  }

  G.sT += dt;
  if (G.sT >= 0.4) {
    G.sT = 0;
    G.samples.push([Math.round(G.runT * 10) / 10, Math.round(G.dist), G.to]);
  }

  G.spawnT -= dt;
  if (G.spawnT <= 0) {
    spawnWave();
    var gap = clamp(36 / G.base, 0.5, 1.2);
    G.spawnT = gap * rand(0.85, 1.3);
  }

  var px = laneCenterX(G.laneX);
  for (var i = G.traffic.length - 1; i >= 0; i--) {
    var c = G.traffic[i];
    c.y += (G.speed - c.spd) * pxm * dt;
    var cx = laneCenterX(c.lane);
    if (!c.done && c.y > playerY) {
      c.done = true;
      if (Math.abs(c.lane - Math.round(G.laneX)) === 1 && Math.abs(c.y - playerY) < carH * 1.1) nearMiss(cx, c.y);
    }
    if (Math.abs(cx - px) < (c.w + carW) * 0.42 && Math.abs(c.y - playerY) < (c.h + carH) * 0.44) { crash(); return; }
    if (c.y > H + carH * 2.5) G.traffic.splice(i, 1);
  }

  for (var j = G.popups.length - 1; j >= 0; j--) {
    var p = G.popups[j];
    p.t += dt;
    p.y -= 46 * dt;
    if (p.t >= p.life) G.popups.splice(j, 1);
  }

  scoreEl.textContent = fmt(G.points);
  speedEl.textContent = fmt(G.speed * 3.6) + ' km/h' + (G.nitroT > 0 ? ' · NITRO' : '');
}

// ---------- draw ----------
function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawCarBody(cx, y, w, h, col, ghost) {
  var x = cx - w / 2;
  if (ghost) {
    ctx.save();
    ctx.globalAlpha = 0.45;
    ctx.strokeStyle = LIME;
    ctx.lineWidth = 2;
    rr(x, y, w, h, 8); ctx.stroke();
    ctx.fillStyle = 'rgba(198,249,31,0.10)';
    rr(x, y, w, h, 8); ctx.fill();
    ctx.fillStyle = LIME;
    ctx.font = '700 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('GHOST', cx, y + h + 14);
    ctx.restore();
    return;
  }
  ctx.save();
  rr(x, y, w, h, 8);
  ctx.fillStyle = col;
  ctx.fill();
  ctx.fillStyle = 'rgba(5,8,18,0.55)';
  rr(x + w * 0.18, y + h * 0.3, w * 0.64, h * 0.32, 6);
  ctx.fill();
  ctx.fillStyle = 'rgba(160,190,255,0.16)';
  rr(x + w * 0.2, y + h * 0.18, w * 0.6, h * 0.1, 4);
  ctx.fill();
  ctx.fillStyle = '#FF4D5E';
  ctx.fillRect(x + 3, y + h - 7, w * 0.22, 4);
  ctx.fillRect(x + w - 3 - w * 0.22, y + h - 7, w * 0.22, 4);
  ctx.restore();
}

function drawPlayer() {
  var cx = laneCenterX(G.laneX);
  var tilt = (G.to - G.from) * (1 - easeOut(G.lt)) * 0.14;
  ctx.save();
  ctx.translate(cx, playerY + carH / 2);
  ctx.rotate(tilt);
  ctx.translate(-cx, -(playerY + carH / 2));
  if (G.nitroT > 0) {
    ctx.save();
    ctx.shadowColor = LIME;
    ctx.shadowBlur = 26;
    drawCarBody(cx, playerY, carW, carH, '#141D33');
    ctx.restore();
    speedLines();
  } else {
    drawCarBody(cx, playerY, carW, carH, '#141D33');
  }
  ctx.strokeStyle = LIME;
  ctx.lineWidth = 2;
  rr(cx - carW / 2, playerY, carW, carH, 8);
  ctx.stroke();
  ctx.fillStyle = LIME;
  ctx.fillRect(cx - 3, playerY + 6, 6, carH - 30);
  ctx.restore();
}

function speedLines() {
  ctx.strokeStyle = 'rgba(198,249,31,0.35)';
  ctx.lineWidth = 2;
  for (var i = 0; i < 8; i++) {
    var x = rand(roadX, roadX + roadW);
    var y = rand(0, H);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y + rand(40, 120));
    ctx.stroke();
  }
}

function drawRoad(distScroll, alpha) {
  ctx.fillStyle = EDGE;
  ctx.fillRect(roadX - 10, 0, 10, H);
  ctx.fillRect(roadX + roadW, 0, 10, H);
  ctx.fillStyle = ROAD;
  ctx.fillRect(roadX, 0, roadW, H);
  var dash = carH * 0.85, gap = carH * 0.75, period = dash + gap;
  var off = distScroll % period;
  ctx.fillStyle = 'rgba(198,249,31,' + alpha + ')';
  for (var l = 1; l < LANES; l++) {
    var x = roadX + laneW * l - 2;
    for (var y = -period + off; y < H; y += period) ctx.fillRect(x, y, 4, dash);
  }
}

var idleOff = 0;
function drawIdle() {
  drawRoad(idleOff, 0.18);
  idleOff += 3.5;
}

function draw() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.fillStyle = NAVY;
  ctx.fillRect(0, 0, W, H);

  if (state === S.PLAY && G) {
    if (G.shake > 0) {
      var s = G.shake * 7;
      ctx.translate(rand(-s, s), rand(-s, s));
    }
    drawRoad(G.dist * pxm, 0.28);

    if (ghost && ghost.s && ghost.s.length) {
      var gd = sampleAt(ghost.s, G.runT);
      var glane = sampleLaneAt(ghost.s, G.runT);
      var gy = playerY - (gd - G.dist) * pxm;
      if (gy > -carH * 1.5 && gy < H + carH * 1.5) drawCarBody(laneCenterX(glane), gy, carW, carH, null, true);
      if (!G.ghostDone && G.runT >= ghost.s[ghost.s.length - 1][0]) {
        G.ghostDone = true;
        popup(W / 2, H * 0.3, 'GHOST FINISHED — keep pushing!', GOLD, 1.4);
      }
    }

    for (var i = 0; i < G.traffic.length; i++) {
      var c = G.traffic[i];
      drawCarBody(laneCenterX(c.lane), c.y, c.w, c.h, c.col, false);
    }

    drawPlayer();

    ctx.textAlign = 'center';
    for (var j = 0; j < G.popups.length; j++) {
      var p = G.popups[j];
      ctx.globalAlpha = Math.max(0, 1 - p.t / p.life);
      ctx.fillStyle = p.col;
      ctx.font = '800 14px system-ui, sans-serif';
      ctx.fillText(p.txt, p.x, p.y);
      ctx.globalAlpha = 1;
    }

    if (G.flash > 0) {
      ctx.fillStyle = 'rgba(255,77,94,' + (G.flash * 0.55).toFixed(3) + ')';
      ctx.fillRect(-20, -20, W + 40, H + 40);
      G.flash = Math.max(0, G.flash - 0.02);
    }
  } else {
    drawIdle();
  }
}

// ---------- loop ----------
function frame(ts) {
  requestAnimationFrame(frame);
  if (!last) last = ts;
  var dt = Math.min(0.05, (ts - last) / 1000);
  last = ts;
  if (state === S.PLAY && G) update(dt);
  draw();
}

// ---------- input ----------
var touch = null;
canvas.addEventListener('touchstart', function (e) {
  if (e.touches.length) {
    var t = e.touches[0];
    touch = { x: t.clientX, y: t.clientY, moved: false };
  }
}, { passive: true });
canvas.addEventListener('touchmove', function (e) {
  if (!touch || !e.touches.length) return;
  var t = e.touches[0];
  var dx = t.clientX - touch.x, dy = t.clientY - touch.y;
  if (Math.abs(dx) > 30 && Math.abs(dx) > Math.abs(dy)) {
    move(dx > 0 ? 1 : -1);
    touch.x = t.clientX;
    touch.y = t.clientY;
    touch.moved = true;
  }
  e.preventDefault();
}, { passive: false });
canvas.addEventListener('touchend', function (e) {
  if (touch && !touch.moved && state === S.PLAY) {
    var x = e.changedTouches[0].clientX;
    move(x < W / 2 ? -1 : 1);
  }
  touch = null;
}, { passive: true });

window.addEventListener('keydown', function (e) {
  if (e.repeat) return;
  var k = e.key;
  if (k === 'ArrowLeft' || k === 'a' || k === 'A') move(-1);
  else if (k === 'ArrowRight' || k === 'd' || k === 'D') move(1);
  else if (k === ' ' || k === 'n' || k === 'N') useNitro();
  else if (k === 'Enter' && (state === S.MENU || state === S.OVER)) startGame();
});

nitroBtn.addEventListener('pointerdown', function (e) { e.preventDefault(); useNitro(); });
playBtn.addEventListener('click', startGame);
againBtn.addEventListener('click', startGame);
homeBtn.addEventListener('click', toMenu);

window.addEventListener('pointerdown', function () {
  try {
    if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)();
    if (AC.state === 'suspended') AC.resume();
  } catch (e) {}
}, { once: true });

// ---------- boot ----------
resize();
renderMenu();
requestAnimationFrame(frame);

if ('serviceWorker' in navigator) {
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('sw.js').catch(function () {});
  });
}
})();
