'use strict';

const path = require('path');
const fs = require('fs');
const http = require('http');
const express = require('express');
const { Server } = require('socket.io');

// ---------------------------------------------------------------------------
// Config (override with environment variables)
// ---------------------------------------------------------------------------
const PORT = Number(process.env.PORT) || 3000;
const MAX_HUMANS = Number(process.env.MAX_PLAYERS) || 60; // players per server
const TARGET_POP = Number(process.env.TARGET_POP) || 12; // bots fill up to this many cells
const MAX_PER_IP = Number(process.env.MAX_PER_IP) || 4; // simultaneous connections per IP

const WORLD = 4000;
const TICK = 30; // simulation steps per second
const DT = 1 / TICK;
const PELLET_TARGET = 450;
const START_MASS = 20;
const COLOR_COUNT = 10;
const SKIN_COUNT = 12; // cosmetic skins (the client has the list)
const COIN_TARGET = 60; // gold coins lying around the arena
const VIEW_HALF_W = 1900; // what a client can see; used to cull what we send
const VIEW_HALF_H = 1100;
const IDLE_KICK_MS = 120000;
const POWERUP_TARGET = 5; // glowing power-up orbs in the world at once
const SPEED_MS = 6000;
const SHIELD_MS = 5000;
const MAGNET_MS = 7000;
const FEAST_MASS = 25;
const TROLL_P = 0.12; // chance a power-up is a fake "troll" orb (it looks like Feast but flickers)
const SPAWN_SAFE_MS = 3000; // new cells cannot be hurt by walls for a moment
const COMBO_MS = 1300; // eat again within this time to keep a combo going

const radiusOf = (m) => 4 * Math.sqrt(m);
const speedOf = (m) => Math.max(95, 250 * Math.pow(m / START_MASS, -0.22)); // a gentler start so small cells are easy to steer
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const rnd = (a, b) => a + Math.random() * (b - a);
const r1 = (n) => Math.round(n * 10) / 10;

// ---------------------------------------------------------------------------
// Name moderation
// ---------------------------------------------------------------------------
function loadList(file) {
  try {
    return fs
      .readFileSync(path.join(__dirname, file), 'utf8')
      .split(/\r?\n/)
      .map((l) => l.trim().toLowerCase())
      .filter((l) => l && !l.startsWith('#'));
  } catch {
    return [];
  }
}
const BLOCKED = loadList('blocklist.txt');
const RESERVED = ['admin', 'moderator', 'official', 'server'];
const BOSS_NAME = 'arc'; // only the boss may use this name
const BOSS_CODE = 'arcalion21';

function flatten(s) {
  return s
    .toLowerCase()
    .replace(/0/g, 'o')
    .replace(/1/g, 'i')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/5/g, 's')
    .replace(/[^a-z]/g, '');
}

// True when the typed name is "ARC" in disguise (capitals, spaces, dots, 4rc, accents, look-alike letters).
function isBossName(raw) {
  const s = String(raw == null ? '' : raw)
    .normalize('NFKC')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u0430\u0410]/g, 'a')
    .replace(/[\u0441\u0421]/g, 'c');
  return flatten(s) === BOSS_NAME;
}

function cleanName(raw) {
  let s = String(raw == null ? '' : raw)
    .normalize('NFKC')
    .replace(/[^\p{L}\p{N} _.\-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 16);
  const flat = flatten(s);
  const bad = BLOCKED.some((w) => flat.includes(w)) || RESERVED.some((w) => flat.includes(w));
  if (!s || bad) s = 'Cell' + Math.floor(rnd(100, 999));
  return s;
}

// ---------------------------------------------------------------------------
// Rooms
//   Bots room    : a private solo arena per player, full of bots. Gold coins and coin rewards live here.
//   Friends room : one shared arena for every player who picks "Friends" (bots still fill the empty space).
// ---------------------------------------------------------------------------
let nextId = 1;
const rooms = new Set();

const BOT_NAMES = ['Amoeba', 'Blob', 'Nucleus', 'Spore', 'Plasmid', 'Microbe', 'Gloop', 'Mito', 'Cilia', 'Vacuole', 'Zygote', 'Paramecium'];

function makeRoom(solo) {
  const room = {
    solo,
    earn: solo, // coins can only be earned in the bots room
    world: solo ? 3000 : WORLD,
    pelletTarget: solo ? 300 : PELLET_TARGET,
    coinTarget: solo ? 45 : 0,
    popTarget: TARGET_POP,
    players: new Map(), // id -> player (alive only)
    pellets: new Map(),
    powerups: new Map(), // t: 0 speed, 1 shield, 2 magnet, 3 feast, 4 troll, 5 jackpot
    coins: new Map(),
    leaderboard: [],
  };
  for (let i = 0; i < room.pelletTarget; i++) spawnPellet(room);
  for (let i = 0; i < 3; i++) spawnPowerup(room);
  for (let i = 0; i < room.coinTarget; i++) spawnCoin(room);
  rooms.add(room);
  return room;
}

function spawnPellet(room) {
  const id = nextId++;
  room.pellets.set(id, { id, x: rnd(20, room.world - 20), y: rnd(20, room.world - 20), c: (Math.random() * COLOR_COUNT) | 0 });
}

function spawnPowerup(room) {
  const id = nextId++;
  room.powerups.set(id, { id, x: rnd(300, room.world - 300), y: rnd(300, room.world - 300), t: Math.random() < TROLL_P ? 4 : Math.random() < 0.04 ? 5 : (Math.random() * 4) | 0 }); // 5 = rare golden jackpot
}

function spawnCoin(room) {
  const id = nextId++;
  room.coins.set(id, { id, x: rnd(30, room.world - 30), y: rnd(30, room.world - 30) });
}

function pickSpawn(room) {
  // Try a few random spots and keep the one furthest from everyone else.
  let best = { x: room.world / 2, y: room.world / 2 };
  let bestD = -1;
  for (let i = 0; i < 12; i++) {
    const x = rnd(200, room.world - 200);
    const y = rnd(200, room.world - 200);
    let nearest = Infinity;
    for (const p of room.players.values()) nearest = Math.min(nearest, Math.hypot(p.x - x, p.y - y));
    if (nearest > bestD) {
      bestD = nearest;
      best = { x, y };
    }
  }
  return best;
}

function createPlayer(room, name, socket, bot) {
  const spawn = pickSpawn(room);
  const p = {
    id: nextId++,
    room,
    name,
    x: spawn.x,
    y: spawn.y,
    m: START_MASS,
    dx: 0,
    dy: 0,
    vx: 0, // actual velocity: it eases towards the wanted direction so turning feels smooth
    vy: 0,
    color: (Math.random() * COLOR_COUNT) | 0,
    socket,
    bot,
    alive: true,
    lastInput: Date.now(),
    think: 0,
    fx: { speed: 0, shield: 0, magnet: 0 }, // time (ms) when each effect ends
    combo: 0,
    comboUntil: 0,
    skin: 0,
    hurtUntil: Date.now() + SPAWN_SAFE_MS,
  };
  room.players.set(p.id, p);
  return p;
}

function roomHumans(room) {
  let n = 0;
  for (const p of room.players.values()) if (!p.bot) n++;
  return n;
}

function humans() {
  let n = 0;
  for (const room of rooms) n += roomHumans(room);
  return n;
}

function kill(room, victim, killer) {
  victim.alive = false;
  room.players.delete(victim.id);
  if (victim.socket) {
    victim.socket.data.player = null;
    victim.socket.emit('dead', { by: killer.name, score: Math.round(victim.m) });
  }
}

function applyPower(room, p, type) {
  const now = Date.now();
  if (type === 0) p.fx.speed = now + SPEED_MS;
  else if (type === 1) p.fx.shield = now + SHIELD_MS;
  else if (type === 2) p.fx.magnet = now + MAGNET_MS;
  else if (type === 3) p.m += FEAST_MASS;
  else if (type === 5) { p.m += 60; if (p.socket && room.earn) p.socket.emit('coin', { n: 25 }); } // golden jackpot
  else { p.m = Math.max(START_MASS, p.m * 0.8); p.combo = 0; } // troll orb
  if (p.socket) p.socket.emit('power', { t: type });
}

// ---------------------------------------------------------------------------
// Bots (so the arena never feels empty)
// ---------------------------------------------------------------------------
function botThink(room, p, list) {
  if (--p.think > 0) return;
  p.think = 6 + ((Math.random() * 6) | 0);
  const r = radiusOf(p.m);
  let tx = null;
  let ty = null;
  let best = Infinity;
  let threat = null;
  let threatD = Infinity;
  for (const o of list) {
    if (o === p) continue;
    const ro = radiusOf(o.m);
    const d = Math.hypot(o.x - p.x, o.y - p.y);
    if (ro > r * 1.12 && d < ro + 350 && d < threatD) {
      threat = o;
      threatD = d;
    } else if (r > ro * 1.15 && d < 500 && d < best) {
      best = d;
      tx = o.x;
      ty = o.y;
    }
  }
  if (threat) {
    tx = p.x - (threat.x - p.x);
    ty = p.y - (threat.y - p.y);
  } else if (tx === null) {
    let bd = Infinity;
    for (const f of room.pellets.values()) {
      const d = (f.x - p.x) ** 2 + (f.y - p.y) ** 2;
      if (d < bd) {
        bd = d;
        tx = f.x;
        ty = f.y;
      }
    }
  }
  if (tx === null) {
    tx = room.world / 2;
    ty = room.world / 2;
  }
  const vx = tx - p.x;
  const vy = ty - p.y;
  const m = Math.hypot(vx, vy) || 1;
  p.dx = vx / m;
  p.dy = vy / m;
}

function maintainPopulation(room) {
  if (room.powerups.size < POWERUP_TARGET && Math.random() < 0.6) spawnPowerup(room);
  const humanCount = roomHumans(room);
  const bots = [...room.players.values()].filter((p) => p.bot);
  const want = Math.max(0, room.popTarget - humanCount);
  for (let i = bots.length; i < want; i++) {
    createPlayer(room, BOT_NAMES[(Math.random() * BOT_NAMES.length) | 0], null, true);
  }
  if (bots.length > want) {
    bots.sort((a, b) => a.m - b.m);
    for (let i = 0; i < bots.length - want; i++) room.players.delete(bots[i].id);
  }
  const now = Date.now();
  for (const p of room.players.values()) {
    if (!p.bot && now - p.lastInput > IDLE_KICK_MS) p.socket.disconnect(true);
  }
}

// ---------------------------------------------------------------------------
// Simulation
// ---------------------------------------------------------------------------
function step(room) {
  const list = [...room.players.values()];
  const now = Date.now();
  const world = room.world;

  for (const p of list) {
    if (p.bot) botThink(room, p, list);
    const r = radiusOf(p.m);
    const sp = speedOf(p.m) * (now < p.fx.speed ? 1.6 : 1);
    const ease = 1 - Math.exp(-DT * 7); // about 0.14 s to reach the wanted speed: smooth starts, stops and turns
    p.vx += (p.dx * sp - p.vx) * ease;
    p.vy += (p.dy * sp - p.vy) * ease;
    p.x = clamp(p.x + p.vx * DT, r, world - r);
    p.y = clamp(p.y + p.vy * DT, r, world - r);
    if (p.m > START_MASS) p.m = Math.max(START_MASS, p.m * (1 - 0.004 * DT)); // slow decay keeps giants in check

    const reach = radiusOf(p.m) + 4;
    const magnet = now < p.fx.magnet;
    for (const f of room.pellets.values()) {
      let ddx = f.x - p.x;
      let ddy = f.y - p.y;
      let d2 = ddx * ddx + ddy * ddy;
      if (magnet && d2 > 0 && d2 < 320 * 320) {
        // Magnet: nearby pellets slide towards the player.
        const d = Math.sqrt(d2);
        const pull = 420 * DT;
        f.x -= (ddx / d) * pull;
        f.y -= (ddy / d) * pull;
        ddx = f.x - p.x;
        ddy = f.y - p.y;
        d2 = ddx * ddx + ddy * ddy;
      }
      if (d2 < reach * reach) {
        room.pellets.delete(f.id);
        p.combo = now < p.comboUntil ? p.combo + 1 : 1;
        p.comboUntil = now + COMBO_MS;
        p.m += 1 + (p.combo % 10 === 0 ? 3 : 0); // every 10th pellet in a combo is worth extra
      }
    }

    for (const u of room.powerups.values()) {
      if (Math.hypot(u.x - p.x, u.y - p.y) < radiusOf(p.m) + 16) {
        room.powerups.delete(u.id);
        applyPower(room, p, u.t);
      }
    }

    for (const c of room.coins.values()) {
      if (Math.hypot(c.x - p.x, c.y - p.y) < radiusOf(p.m) + 12) {
        room.coins.delete(c.id);
        if (p.socket) p.socket.emit('coin', { n: 1 });
      }
    }
  }

  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i];
      const b = list[j];
      if (!a.alive || !b.alive) continue;
      const big = a.m >= b.m ? a : b;
      const small = big === a ? b : a;
      const rb = radiusOf(big.m);
      const rs = radiusOf(small.m);
      if (rb < rs * 1.12) continue; // must be clearly larger to eat
      if (now < small.fx.shield) continue; // shielded cells cannot be eaten
      if (Math.hypot(a.x - b.x, a.y - b.y) < rb - rs * 0.35) {
        big.m += small.m * 0.85;
        big.combo = (now < big.comboUntil ? big.combo : 0) + 5;
        big.comboUntil = now + COMBO_MS;
        if (big.socket) {
          if (room.earn) big.socket.emit('coin', { n: 3 });
          big.socket.emit('ate', {});
        }
        kill(room, small, big);
      }
    }
  }

  while (room.pellets.size < room.pelletTarget) spawnPellet(room);
  while (room.coins.size < room.coinTarget) spawnCoin(room);
}

function broadcast(room, tick) {
  const all = [...room.players.values()];
  if (tick % 15 === 0) {
    room.leaderboard = all
      .slice()
      .sort((a, b) => b.m - a.m)
      .slice(0, 8)
      .map((p) => [p.name, Math.round(p.m), p.id]);
  }
  const online = roomHumans(room);
  const now = Date.now();
  for (const p of all) {
    if (p.bot) continue;
    const ps = [];
    for (const o of all) {
      const ro = radiusOf(o.m);
      if (Math.abs(o.x - p.x) < VIEW_HALF_W + ro && Math.abs(o.y - p.y) < VIEW_HALF_H + ro) {
        const mask = (now < o.fx.speed ? 1 : 0) | (now < o.fx.shield ? 2 : 0) | (now < o.fx.magnet ? 4 : 0);
        ps.push([o.id, r1(o.x), r1(o.y), r1(ro), o.color, o.name, mask, o.skin]);
      }
    }
    const fs_ = [];
    for (const f of room.pellets.values()) {
      if (Math.abs(f.x - p.x) < VIEW_HALF_W && Math.abs(f.y - p.y) < VIEW_HALF_H) fs_.push([Math.round(f.x), Math.round(f.y), f.c]);
    }
    const us = [];
    for (const u of room.powerups.values()) {
      if (Math.abs(u.x - p.x) < VIEW_HALF_W && Math.abs(u.y - p.y) < VIEW_HALF_H) us.push([u.id, Math.round(u.x), Math.round(u.y), u.t]);
    }
    const cs = [];
    for (const c of room.coins.values()) if (Math.abs(c.x - p.x) < VIEW_HALF_W && Math.abs(c.y - p.y) < VIEW_HALF_H) cs.push([Math.round(c.x), Math.round(c.y)]);
    const fx = [Math.max(0, p.fx.speed - now), Math.max(0, p.fx.shield - now), Math.max(0, p.fx.magnet - now)];
    p.socket.volatile.emit('state', { you: { id: p.id, m: Math.round(p.m), fx, cb: now < p.comboUntil ? p.combo : 0 }, p: ps, f: fs_, u: us, co: cs, lb: room.leaderboard, n: online });
  }
}

const friendsRoom = makeRoom(false);

let tickCount = 0;
setInterval(() => {
  tickCount++;
  for (const room of rooms) {
    step(room);
    if (tickCount % TICK === 0) {
      maintainPopulation(room);
      if (room.solo && roomHumans(room) === 0) rooms.delete(room); // nobody left in this solo arena
    }
    broadcast(room, tickCount);
  }
}, 1000 / TICK);

// ---------------------------------------------------------------------------
// HTTP + sockets
// ---------------------------------------------------------------------------
const app = express();
app.disable('x-powered-by');
app.get('/healthz', (_req, res) => res.json({ ok: true, players: humans() }));
app.get('/vendor/phaser.min.js', (_req, res) => res.sendFile(require.resolve('phaser/dist/phaser.min.js')));
app.use(express.static(path.join(__dirname, 'public')));

const server = http.createServer(app);
const io = new Server(server, { maxHttpBufferSize: 1e4, pingInterval: 10000, pingTimeout: 8000 });

const ipCount = new Map();

io.on('connection', (socket) => {
  const ip = String(socket.handshake.headers['x-forwarded-for'] || socket.handshake.address || '')
    .split(',')[0]
    .trim();
  const c = (ipCount.get(ip) || 0) + 1;
  if (c > MAX_PER_IP) {
    socket.emit('full', 'Too many connections from your network.');
    socket.disconnect(true);
    return;
  }
  ipCount.set(ip, c);

  socket.data.player = null;
  let windowStart = Date.now();
  let count = 0;
  let lastJoin = 0;
  let wrongCodes = 0;
  const allow = () => {
    const now = Date.now();
    if (now - windowStart > 1000) {
      windowStart = now;
      count = 0;
    }
    return ++count <= 90; // ignore anything spamming more than 90 messages/second
  };

  socket.on('join', (data) => {
    if (!allow() || socket.data.player) return;
    const now = Date.now();
    if (now - lastJoin < 1500) return;

    // The name ARC belongs to the boss: everyone, even the boss, has to give the code.
    if (isBossName(data && data.name)) {
      const code = String((data && data.code) || '').trim().toLowerCase();
      if (!code) {
        socket.emit('bosscheck', { ask: true });
        return;
      }
      if (code !== BOSS_CODE) {
        socket.emit('bosscheck', { wrong: true });
        if (++wrongCodes >= 8) socket.disconnect(true);
        return;
      }
    }

    lastJoin = now;
    if (humans() >= MAX_HUMANS) {
      socket.emit('full', 'This server is full. Try again in a minute.');
      return;
    }
    const room = data && data.mode === 'friends' ? friendsRoom : makeRoom(true);
    const name = cleanName(data && data.name);
    const p = createPlayer(room, name, socket, false);
    const pick = Number(data && data.color); // cosmetic only, so the server just checks it is a valid colour
    if (Number.isInteger(pick) && pick >= 0 && pick < COLOR_COUNT) p.color = pick;
    const sk = Number(data && data.skin); // cosmetic only
    if (Number.isInteger(sk) && sk >= 0 && sk < SKIN_COUNT) p.skin = sk;
    socket.data.player = p;
    socket.emit('joined', { id: p.id, world: room.world, name, mode: room.solo ? 'bots' : 'friends', earn: room.earn });
  });

  // The client only says which way it wants to go. Position, speed and size are all computed here.
  socket.on('input', (d) => {
    if (!allow()) return;
    const p = socket.data.player;
    if (!p || !p.alive || !d) return;
    const x = Number(d.x);
    const y = Number(d.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const m = Math.hypot(x, y);
    if (m < 1) {
      p.dx = 0;
      p.dy = 0;
    } else {
      // A small dead zone, then a smooth ramp up to full speed: tiny finger or mouse wobbles no longer jerk the cell around.
      const s = clamp((m - 6) / 74, 0, 1);
      const f = s * s * (3 - 2 * s);
      p.dx = (x / m) * f;
      p.dy = (y / m) * f;
    }
    p.lastInput = Date.now();
  });

  socket.on('disconnect', () => {
    const p = socket.data.player;
    if (p) p.room.players.delete(p.id);
    const left = (ipCount.get(ip) || 1) - 1;
    if (left <= 0) ipCount.delete(ip);
    else ipCount.set(ip, left);
  });
});

server.listen(PORT, () => {
  console.log(`Petri running on http://localhost:${PORT}`);
  // Show the address a phone on the same Wi-Fi can use.
  for (const list of Object.values(require('os').networkInterfaces())) {
    for (const i of list || []) if (i.family === 'IPv4' && !i.internal) console.log(`On your phone (same Wi-Fi): http://${i.address}:${PORT}`);
  }
});
