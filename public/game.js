(() => {
  'use strict';

  const PALETTE = [0xef476f, 0xf78c1f, 0xffc43d, 0x2bb673, 0x1b9aaa, 0x3a86ff, 0x7b5cff, 0xc04cfd, 0xff6fb5, 0x6c7a89];
  const darker = (c) => ((((c >> 16) & 255) * 0.7) << 16) | ((((c >> 8) & 255) * 0.7) << 8) | ((c & 255) * 0.7);
  const $ = (id) => document.getElementById(id);

  // Power-up orbs: 0 speed, 1 shield, 2 magnet, 3 feast
  const ORB_COLOR = [0xffc43d, 0x3a86ff, 0xc04cfd, 0x2bb673];
  const ORB_ICON = ['\u26A1', '\uD83D\uDEE1\uFE0F', '\uD83E\uDDF2', '\uD83D\uDC8E'];
  const TOAST = ['Speed boost!', 'Shield up!', 'Magnet on!', '+25 mass!'];
  const CHIP_LABEL = ['Speed', 'Shield', 'Magnet'];
  ORB_COLOR.push(0x2bb673); // 4: troll orb, a fake Feast
  ORB_ICON.push(ORB_ICON[3]);
  TOAST.push('Troll orb! -20% mass \uD83D\uDE08');
  ORB_COLOR.push(0xffd700); // 5: rare golden jackpot
  ORB_ICON.push('\u2B50');
  TOAST.push('JACKPOT! +60 mass');

  // ------------------------------------------------------------------ helpers: stats, sound, buzz
  const TITLES = ['Spore', 'Microbe', 'Amoeba', 'Paramecium', 'Plankton', 'Jellyfish', 'Kraken', 'Leviathan', 'Titan', 'Mythic Blob'];
  const xpFor = (l) => l * l * 80;
  const lvlOf = (xp) => Math.floor(Math.sqrt(xp / 80));
  const titleOf = (l) => TITLES[Math.min(l, TITLES.length - 1)];
  function loadStats() {
    const d = { best: 0, xp: 0, games: 0, coins: 0, owned: [0], skin: 0, codes: [] };
    try { Object.assign(d, JSON.parse(localStorage.getItem('petri-stats') || '{}')); } catch (_) { /* ignore */ }
    return d;
  }
  function saveStats(st) { try { localStorage.setItem('petri-stats', JSON.stringify(st)); } catch (_) { /* ignore */ } }
  // ---- daily missions + streak (saved on this device) ----
  const MISSIONS = [
    { k: 'coins', text: 'Collect 25 coins', n: 25, mode: 'add' },
    { k: 'eat', text: 'Eat 3 cells', n: 3, mode: 'add' },
    { k: 'orbs', text: 'Grab 5 power-up orbs', n: 5, mode: 'add' },
    { k: 'mass', text: 'Reach 120 mass in one run', n: 120, mode: 'max' },
    { k: 'combo', text: 'Hit a x15 combo', n: 15, mode: 'max' },
  ];
  const today = () => new Date().toLocaleDateString('en-CA');
  function loadDaily() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem('petri-daily') || 'null'); } catch (_) { /* ignore */ }
    const day = today();
    if (d && d.day === day && d.picks.every((k) => MISSIONS.some((m) => m.k === k))) return d;
    const y = new Date(Date.now() - 864e5).toLocaleDateString('en-CA');
    const streak = d && d.day === day ? d.streak : d && d.day === y ? d.streak + 1 : 1;
    let h = 0;
    for (const ch of day) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const picks = [];
    for (let i = 0; picks.length < 3; i++) { const m = MISSIONS[(h + i * 7) % MISSIONS.length].k; if (!picks.includes(m)) picks.push(m); }
    return { day, streak, picks, prog: {}, done: {}, bonus: Math.min(100, streak * 20), paid: !!(d && d.day === day) };
  }
  const daily = loadDaily();
  function saveDaily() { try { localStorage.setItem('petri-daily', JSON.stringify(daily)); } catch (_) { /* ignore */ } }
  // ---- skins (cool objects drawn on your cell) ----
  const SKINS = [
    { name: 'Classic', icon: '', price: 0 },
    { name: 'Frog', icon: '\uD83D\uDC38', price: 60 },
    { name: 'Pizza', icon: '\uD83C\uDF55', price: 100 },
    { name: 'Alien', icon: '\uD83D\uDC7E', price: 150 },
    { name: 'Pumpkin', icon: '\uD83C\uDF83', price: 200 },
    { name: 'Octopus', icon: '\uD83D\uDC19', price: 250 },
    { name: 'Cactus', icon: '\uD83C\uDF35', price: 300 },
    { name: 'UFO', icon: '\uD83D\uDEF8', price: 400 },
    { name: 'Unicorn', icon: '\uD83E\uDD84', price: 500 },
    { name: 'Fire', icon: '\uD83D\uDD25', price: 650 },
    { name: 'Skull', icon: '\uD83D\uDC80', price: 800 },
    { name: 'Dragon', icon: '\uD83D\uDC09', price: 1000 },
  ];
  // Referral codes: code -> free coins (each code works once per device)
  const CODES = { GLOOP50: 50, RUSH100: 100, SQUISH150: 150, FRIENDS250: 250, JACKPOT500: 500, ARCALION21: 5000 };
  const buzz = (ms) => { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (_) { /* ignore */ } };

  let muted = false;
  try { muted = localStorage.getItem('petri-mute') === '1'; } catch (_) { /* ignore */ }
  let actx = null;
  const SFX = {
    pop: [[620, 0.05, 'sine', 0.05]],
    coin: [[990, 0.05, 'square', 0.03], [1320, 0.08, 'square', 0.03]],
    power: [[520, 0.08, 'triangle', 0.08], [780, 0.12, 'triangle', 0.08]],
    hit: [[140, 0.25, 'sawtooth', 0.1]],
    dodge: [[660, 0.06, 'square', 0.04], [990, 0.1, 'square', 0.04]],
    warn: [[330, 0.15, 'square', 0.05], [330, 0.15, 'square', 0.05], [330, 0.15, 'square', 0.05]],
    dead: [[300, 0.15, 'sawtooth', 0.08], [180, 0.3, 'sawtooth', 0.08]],
    troll: [[400, 0.1, 'square', 0.07], [250, 0.2, 'square', 0.07]],
  };
  function sfx(kind) {
    if (muted) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
      let at = actx.currentTime;
      for (const [f, d, type, v] of SFX[kind]) {
        const o = actx.createOscillator();
        const gn = actx.createGain();
        o.type = type; o.frequency.value = f;
        gn.gain.setValueAtTime(v, at);
        gn.gain.exponentialRampToValueAtTime(0.001, at + d);
        o.connect(gn).connect(actx.destination);
        o.start(at); o.stop(at + d);
        at += d * 1.05;
      }
    } catch (_) { /* audio not available */ }
  }

  const THEMES = {
    light: { outside: 0xcfdcd4, dish: 0xeef4f0, grid: 0xdce7e0 },
    dark: { outside: 0x0b1418, dish: 0x14252b, grid: 0x1f363d },
  };
  const theme = () => THEMES[document.documentElement.dataset.theme] || THEMES.light;

  const socket = io({ transports: ['websocket', 'polling'] });

  let myId = null;
  let WORLD = 4000;
  let playing = false;
  let pellets = [];
  let orbs = []; // [id, x, y, type]
  let prevOrbs = new Map();
  const popped = []; // orbs that vanished since the last frame, for the burst effect
  const ents = new Map(); // id -> { x, y, r, tx, ty, tr, dx, dy, c, name, fx }
  let lastPos = { x: 2000, y: 2000, r: 18 };
  const mouse = { x: innerWidth / 2, y: innerHeight / 2 };
  const joy = { touch: false, on: false, bx: 0, by: 0 }; // floating thumb joystick for phones
  let coinsList = [];
  let lastMass = 0;
  let lastPop = 0;
  let runCoins = 0;
  let shakeReq = false;
  const stats = loadStats();

  // ------------------------------------------------------------------ theme + buttons
  const themeBtn = $('theme');
  function syncThemeButton() {
    themeBtn.textContent = document.documentElement.dataset.theme === 'dark' ? 'Light mode' : 'Dark mode';
  }
  themeBtn.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem('petri-theme', next); } catch (_) { /* ignore */ }
    syncThemeButton();
  });
  syncThemeButton();
  const muteBtn = $('mute');
  const syncMute = () => { muteBtn.textContent = muted ? 'Sound off' : 'Sound on'; };
  muteBtn.addEventListener('click', () => {
    muted = !muted;
    try { localStorage.setItem('petri-mute', muted ? '1' : '0'); } catch (_) { /* ignore */ }
    syncMute();
    sfx('pop');
  });
  syncMute();

  // ------------------------------------------------------------------ menu
  const nameInput = $('name');
  const playBtn = $('play');
  const note = $('menu-note');
  try { nameInput.value = localStorage.getItem('petri-name') || ''; } catch (_) { /* storage unavailable */ }

  function setNote(text, isError) {
    note.textContent = text;
    note.classList.toggle('err', !!isError);
  }

  function showMenuStats() {
    const l = lvlOf(stats.xp);
    $('menu-stats').textContent = stats.games ? 'Level ' + (l + 1) + ' ' + titleOf(l) + '  \u00B7  Best mass ' + stats.best : 'Collect coins, dodge the trolls.';
  }
  showMenuStats();

  let lvAtJoin = 0;
  if (!daily.paid) { daily.paid = true; stats.xp += daily.bonus; saveStats(stats); saveDaily(); }

  function renderMissions() {
    const box = $('missions');
    box.textContent = '';
    const head = document.createElement('div');
    head.className = 'mhead';
    head.textContent = 'Daily challenges  \u00B7  Day ' + daily.streak + ' streak \uD83D\uDD25';
    box.append(head);
    for (const k of daily.picks) {
      const m = MISSIONS.find((x) => x.k === k);
      const v = Math.min(m.n, daily.prog[k] || 0);
      const row = document.createElement('div');
      row.textContent = (daily.done[k] ? '\u2705 ' : '\u2B1C ') + m.text + ' (' + v + '/' + m.n + ')';
      box.append(row);
    }
  }
  function bump(k, v, mode) {
    if (!daily.picks.includes(k) || daily.done[k]) return;
    const m = MISSIONS.find((x) => x.k === k);
    const old = daily.prog[k] || 0;
    const nv = mode === 'add' ? old + v : Math.max(old, v);
    if (nv === old) return;
    daily.prog[k] = nv;
    if (nv >= m.n) {
      daily.done[k] = 1;
      stats.xp += 100;
      saveStats(stats);
      const all = daily.picks.every((x) => daily.done[x]);
      if (all) { stats.xp += 200; saveStats(stats); }
      toast(all ? 'All challenges done! +300 XP' : 'Challenge complete! +100 XP');
      sfx('power');
    }
    saveDaily();
  }
  renderMissions();

  // ---- coins, skins shop, referral codes, menu ----
  function updateCoinsUI() {
    $('coinbox').textContent = '\uD83E\uDE99 ' + stats.coins;
    $('shop-coins').textContent = stats.coins;
  }
  function addCoins(n) { stats.coins += n; saveStats(stats); updateCoinsUI(); }
  function shopNote(t, bad) { const n = $('shop-note'); n.textContent = t; n.classList.toggle('err', !!bad); }

  function renderShop() {
    const grid = $('skin-grid');
    grid.textContent = '';
    SKINS.forEach((sk, i) => {
      const owned = stats.owned.includes(i);
      const el = document.createElement('div');
      el.className = 'skin' + (stats.skin === i ? ' sel' : '') + (owned ? '' : ' lock');
      el.setAttribute('role', 'button');
      el.tabIndex = 0;
      const ic = document.createElement('div');
      ic.className = 'sicon';
      ic.textContent = sk.icon || '\u25CF';
      const nm = document.createElement('div');
      nm.className = 'sname';
      nm.textContent = sk.name;
      const pr = document.createElement('div');
      pr.className = 'sprice';
      pr.textContent = stats.skin === i ? 'Equipped' : owned ? 'Equip' : '\uD83E\uDE99 ' + sk.price;
      el.append(ic, nm, pr);
      const pick = () => {
        if (owned) { stats.skin = i; shopNote(sk.name + ' equipped.'); }
        else if (stats.coins >= sk.price) { stats.coins -= sk.price; stats.owned.push(i); stats.skin = i; sfx('power'); shopNote('Unlocked ' + sk.name + '!'); }
        else { shopNote('Not enough coins yet. Collect more or use a code!', true); return; }
        saveStats(stats);
        renderShop();
        updateCoinsUI();
      };
      el.addEventListener('click', pick);
      el.addEventListener('keydown', (e) => { if (e.key === 'Enter') pick(); });
      grid.append(el);
    });
  }

  function redeem() {
    const code = $('code').value.trim().toUpperCase();
    if (!code) return;
    if (!Object.prototype.hasOwnProperty.call(CODES, code)) { shopNote('That code is not valid.', true); return; }
    if (stats.codes.includes(code)) { shopNote('You already used this code on this device.', true); return; }
    stats.codes.push(code);
    addCoins(CODES[code]);
    $('code').value = '';
    sfx('power');
    shopNote('Code accepted! +' + CODES[code] + ' coins');
  }

  const gmenu = $('gmenu');
  const shop = $('shop');
  const closeMenu = () => { gmenu.hidden = true; };
  $('menubtn').addEventListener('click', () => { $('m-leave').hidden = !playing; gmenu.hidden = !gmenu.hidden; });
  $('m-resume').addEventListener('click', closeMenu);
  $('help').addEventListener('click', closeMenu);
  $('m-leave').addEventListener('click', () => { closeMenu(); if (playing) { socket.disconnect(); socket.connect(); } });
  function openShop() { closeMenu(); shopNote(''); shop.hidden = false; renderShop(); updateCoinsUI(); }
  $('m-shop').addEventListener('click', openShop);
  $('open-shop').addEventListener('click', openShop);
  $('shop-close').addEventListener('click', () => { shop.hidden = true; });
  $('redeem').addEventListener('click', redeem);
  $('code').addEventListener('keydown', (e) => { if (e.key === 'Enter') redeem(); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') { shop.hidden = true; closeMenu(); } });
  renderShop();
  updateCoinsUI();

  function join() {
    if (!socket.connected || playing) return;
    const name = nameInput.value.trim();
    try { localStorage.setItem('petri-name', name); } catch (_) { /* ignore */ }
    ents.clear();
    pellets = [];
    orbs = [];
    coinsList = [];
    runCoins = 0;
    lastMass = 0;
    prevOrbs = new Map();
    lvAtJoin = lvlOf(stats.xp);
    socket.emit('join', { name, skin: stats.skin });
  }

  playBtn.addEventListener('click', join);
  // One tap to try again: no menu in the way ("one more go" is the whole point).
  const retry = () => { $('dead').hidden = true; join(); };
  $('again').addEventListener('click', retry);
  addEventListener('keydown', (e) => { if (!$('dead').hidden && $('shop').hidden && $('gmenu').hidden && e.target.tagName !== 'INPUT' && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); retry(); } });
  nameInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') join(); });

  let toastTimer = 0;
  function toast(text) {
    const el = $('toast');
    el.textContent = text;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 1600);
  }

  // ------------------------------------------------------------------ network
  socket.on('connect', () => {
    playBtn.disabled = false;
    playBtn.textContent = 'Play';
    setNote(joy.touch || matchMedia('(pointer: coarse)').matches ? 'Drag a finger anywhere to steer.' : 'Steer with your mouse.');
  });

  socket.on('disconnect', () => {
    playing = false;
    playBtn.disabled = true;
    playBtn.textContent = 'Reconnecting\u2026';
    setNote('Connection lost. Reconnecting\u2026', true);
    $('hud').hidden = true;
    $('score').hidden = true;
    $('chips').hidden = true;
    $('dead').hidden = true;
    $('menu').hidden = false;
    });

  socket.on('full', (msg) => setNote(String(msg), true));

  socket.on('joined', (d) => {
    myId = d.id;
    WORLD = d.world;
    playing = true;
    nameInput.value = d.name;
    $('menu').hidden = true;
    $('dead').hidden = true;
    $('hud').hidden = false;
    $('score').hidden = false;
    $('chips').hidden = false;
  });

  socket.on('dead', (d) => {
    playing = false;
    sfx('dead');
    buzz(220);
    $('dead-by').textContent = 'Eaten by ' + d.by;
    $('dead-score').textContent = d.score;
    const oldLevel = lvAtJoin;
    const gain = d.score;
    const newBest = d.score > stats.best;
    const gap = stats.best - d.score;
    $('dead-msg').textContent = newBest && stats.games ? 'New personal best!' : gap > 0 && gap <= Math.max(15, stats.best * 0.2) ? 'So close! Just ' + gap + ' short of your best.' : 'Your best: ' + Math.max(stats.best, d.score);
    if (newBest) stats.best = d.score;
    stats.xp += gain;
    stats.games++;
    saveStats(stats);
    const lv = lvlOf(stats.xp);
    const bonusCoins = Math.floor(d.score / 20) + (lv > oldLevel ? 50 : 0);
    addCoins(bonusCoins);
    const lo = xpFor(lv);
    const hi = xpFor(lv + 1);
    $('xpfill').style.width = Math.round(((stats.xp - lo) / (hi - lo)) * 100) + '%';
    $('dead-level').textContent = (lv > oldLevel ? 'LEVEL UP! +50 coins! ' : '') + 'Level ' + (lv + 1) + ' ' + titleOf(lv) + '  \u00B7  +' + gain + ' XP  \u00B7  ' + (hi - stats.xp) + ' to next';
    $('dead-dodge').textContent = 'Coins earned this run: ' + (runCoins + bonusCoins) + ' \uD83E\uDE99';
    showMenuStats();
    renderMissions();
    renderShop();
    updateCoinsUI();
    $('combo').textContent = '';
    $('hud').hidden = true;
    $('score').hidden = true;
    $('chips').hidden = true;
    $('dead').hidden = false;
  });

  socket.on('power', (d) => {
    toast(TOAST[d.t] || 'Power-up!');
    sfx(d.t === 4 ? 'troll' : 'power');
    if (d.t !== 4) bump('orbs', 1, 'add');
    buzz(d.t === 4 ? 120 : 30);
  });
  socket.on('coin', (d) => { addCoins(d.n); runCoins += d.n; bump('coins', d.n, 'add'); sfx('coin'); });
  socket.on('ate', () => { bump('eat', 1, 'add'); buzz(25); });

  socket.on('state', (s) => {
    const seen = new Set();
    for (const [id, x, y, r, c, name, fx, sk] of s.p) {
      seen.add(id);
      let e = ents.get(id);
      if (!e) {
        e = { x, y, r, c, name, tx: x, ty: y, tr: r, dx: 0, dy: 0, fx: 0, skin: 0 };
        ents.set(id, e);
      }
      e.dx = x - e.tx; // movement since the last update, used for the speed trail
      e.dy = y - e.ty;
      e.tx = x; e.ty = y; e.tr = r; e.fx = fx || 0; e.skin = sk | 0;
    }
    for (const id of ents.keys()) if (!seen.has(id)) ents.delete(id);
    pellets = s.f;
    coinsList = s.co || [];
    const nowT = performance.now();
    if (s.you.m > lastMass && lastMass && nowT - lastPop > 90) { sfx('pop'); lastPop = nowT; }
    lastMass = s.you.m;
    bump('mass', s.you.m, 'max');
    bump('combo', s.you.cb, 'max');
    $('combo').textContent = s.you.cb >= 3 ? 'x' + s.you.cb + ' combo' : '';

    // Work out which orbs were picked up since the last update.
    const now = new Map();
    for (const o of s.u) now.set(o[0], o);
    for (const [id, o] of prevOrbs) if (!now.has(id)) popped.push(o);
    prevOrbs = now;
    orbs = s.u;

    $('mass').textContent = s.you.m;
    $('online').textContent = s.n;

    const chips = $('chips').children;
    for (let i = 0; i < 3; i++) {
      const ms = s.you.fx[i];
      chips[i].hidden = ms <= 0;
      if (ms > 0) chips[i].textContent = CHIP_LABEL[i] + ' ' + Math.ceil(ms / 1000) + 's';
    }

    const board = $('board');
    board.textContent = '';
    for (const [name, mass, id] of s.lb) {
      const li = document.createElement('li');
      if (id === myId) li.className = 'me';
      const a = document.createElement('span');
      a.textContent = name;
      const b = document.createElement('span');
      b.textContent = mass;
      li.append(a, b);
      board.append(li);
    }
  });

  // ------------------------------------------------------------------ scene
  class Arena extends Phaser.Scene {
    create() {
      this.g = this.add.graphics();
      this.labels = new Map();
      this.orbIcons = new Map();
      this.skins = new Map();
      this.parts = [];
      this.sendAt = 0;
      const isTouch = (p) => p.wasTouch || (p.event && p.event.pointerType === 'touch');
      this.input.on('pointermove', (p) => { mouse.x = p.x; mouse.y = p.y; });
      this.input.on('pointerdown', (p) => {
        mouse.x = p.x; mouse.y = p.y;
        if (isTouch(p)) { joy.touch = true; joy.on = true; joy.bx = p.x; joy.by = p.y; }
      });
      this.input.on('pointerup', (p) => { if (isTouch(p)) joy.on = false; });
    }

    burst(x, y, color) {
      for (let i = 0; i < 22; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 70 + Math.random() * 190;
        const life = 0.5 + Math.random() * 0.45;
        this.parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life, max: life, color });
      }
    }

    update(time, delta) {
      const W = this.scale.width;
      const H = this.scale.height;
      const dt = delta / 1000;
      const k = 1 - Math.exp(-dt * 18); // frame-rate independent smoothing
      const th = theme();
      const pulse = Math.sin(time / 230);

      for (const e of ents.values()) {
        e.x += (e.tx - e.x) * k;
        e.y += (e.ty - e.y) * k;
        e.r += (e.tr - e.r) * k;
      }

      const me = ents.get(myId);
      if (me) lastPos = { x: me.x, y: me.y, r: me.r };
      const cx = lastPos.x;
      const cy = lastPos.y;
      // Zoom out as we grow, but never show more than the server sends us.
      const sc = Math.max(1 - (lastPos.r - 18) * 0.0025, 0.45, W / 3600, H / 2100);
      const sx = (x) => (x - cx) * sc + W / 2;
      const sy = (y) => (y - cy) * sc + H / 2;

      // Steering: tell the server which way the pointer is relative to screen centre.
      if (playing && time >= this.sendAt) {
        this.sendAt = time + 33;
        if (joy.touch) socket.volatile.emit('input', joy.on ? { x: mouse.x - joy.bx, y: mouse.y - joy.by } : { x: 0, y: 0 });
        else socket.volatile.emit('input', { x: mouse.x - W / 2, y: mouse.y - H / 2 });
      }

      // Burst effect where orbs were collected (only if on screen).
      while (popped.length) {
        const [, ox, oy, ot] = popped.pop();
        const px = sx(ox);
        const py = sy(oy);
        if (px > 0 && px < W && py > 0 && py < H) this.burst(ox, oy, ORB_COLOR[ot]);
      }

      const g = this.g;
      g.clear();
      g.fillStyle(th.outside, 1);
      g.fillRect(0, 0, W, H);
      g.fillStyle(th.dish, 1);
      g.fillRect(sx(0), sy(0), WORLD * sc, WORLD * sc);

      // Grid
      g.lineStyle(1, th.grid, 1);
      const left = cx - W / 2 / sc;
      const right = cx + W / 2 / sc;
      const top = cy - H / 2 / sc;
      const bottom = cy + H / 2 / sc;
      for (let x = Math.max(0, Math.floor(left / 100) * 100); x <= Math.min(WORLD, right); x += 100) g.lineBetween(sx(x), sy(Math.max(0, top)), sx(x), sy(Math.min(WORLD, bottom)));
      for (let y = Math.max(0, Math.floor(top / 100) * 100); y <= Math.min(WORLD, bottom); y += 100) g.lineBetween(sx(Math.max(0, left)), sy(y), sx(Math.min(WORLD, right)), sy(y));

      if (shakeReq) { shakeReq = false; this.cameras.main.shake(200, 0.012); }

      // Pellets
      for (const [x, y, c] of pellets) {
        g.fillStyle(PALETTE[c], 1);
        g.fillCircle(sx(x), sy(y), 5 * sc + 1);
      }

      // Gold coins
      for (const [x, y] of coinsList) {
        const wob = 1 + 0.12 * Math.sin(time / 160 + x);
        g.fillStyle(0xffc43d, 1);
        g.fillCircle(sx(x), sy(y), 9 * sc * wob + 1);
        g.lineStyle(2, 0xb07a00, 1);
        g.strokeCircle(sx(x), sy(y), 9 * sc * wob + 1);
        g.fillStyle(0xfff0a8, 0.9);
        g.fillCircle(sx(x) - 2 * sc, sy(y) - 2 * sc, 3 * sc + 0.5);
      }

      // Power-up orbs: a soft pulsing glow, a solid core and an icon
      const liveOrbs = new Set();
      for (const [id, x, y, t] of orbs) {
        const col = ORB_COLOR[t];
        g.fillStyle(col, 0.16 + 0.07 * pulse);
        g.fillCircle(sx(x), sy(y), (34 + 5 * pulse) * sc);
        g.fillStyle(col, 1);
        g.fillCircle(sx(x), sy(y), 19 * sc);
        g.lineStyle(Math.max(2, 3 * sc), t === 4 ? 0xff6f91 : 0xffffff, 0.9); // the troll orb's tell: a pink ring
        g.strokeCircle(sx(x), sy(y), 19 * sc);
        liveOrbs.add(id);
        let icon = this.orbIcons.get(id);
        if (!icon) {
          icon = this.add.text(0, 0, ORB_ICON[t], { fontSize: '24px' }).setOrigin(0.5).setDepth(9);
          this.orbIcons.set(id, icon);
        }
        icon.setPosition(sx(x), sy(y)).setScale(sc * 1.05).setAlpha(t === 4 && Math.sin(time / 90 + id) > 0.55 ? 0.3 : 1); // ...and it flickers
      }
      for (const [id, t] of this.orbIcons) {
        if (!liveOrbs.has(id)) { t.destroy(); this.orbIcons.delete(id); }
      }

      // Cells, small ones first so big ones draw on top
      const list = [...ents.entries()].sort((a, b) => a[1].r - b[1].r);
      const liveLabels = new Set();
      for (const [id, e] of list) {
        const col = PALETTE[e.c];
        const r = e.r * sc;
        const px = sx(e.x);
        const py = sy(e.y);

        if (e.fx & 4) { // magnet aura
          g.fillStyle(0xc04cfd, 0.07);
          g.fillCircle(px, py, 320 * sc);
          g.lineStyle(2, 0xc04cfd, 0.35 + 0.15 * pulse);
          g.strokeCircle(px, py, 320 * sc);
        }
        if (e.fx & 1) { // speed trail
          for (let i = 3; i >= 1; i--) {
            g.fillStyle(0xffc43d, 0.1 + 0.06 * (4 - i));
            g.fillCircle(sx(e.x - e.dx * i * 2.5), sy(e.y - e.dy * i * 2.5), r * (1 - i * 0.08));
          }
        }

        g.fillStyle(col, 1);
        g.fillCircle(px, py, r);
        g.lineStyle(Math.max(2, 3 * sc), darker(col), 1);
        g.strokeCircle(px, py, r);

        if (e.fx & 2) { // shield ring
          g.fillStyle(0x3a86ff, 0.14);
          g.fillCircle(px, py, r + 8 * sc);
          g.lineStyle(Math.max(3, 4 * sc), 0x6ea8ff, 0.7 + 0.25 * pulse);
          g.strokeCircle(px, py, r + 8 * sc);
        }

        liveLabels.add(id);
        let t = this.labels.get(id);
        if (!t) {
          t = this.add.text(0, 0, e.name, { fontFamily: '"Avenir Next","Trebuchet MS",sans-serif', fontSize: '18px', fontStyle: 'bold', color: '#ffffff', stroke: '#17323a', strokeThickness: 4 }).setOrigin(0.5).setDepth(10);
          this.labels.set(id, t);
        }
        if (e.skin && SKINS[e.skin]) { // skin: a big emoji object drawn on the cell
          let st = this.skins.get(id);
          if (!st || st.getData('k') !== e.skin) {
            if (st) st.destroy();
            st = this.add.text(0, 0, SKINS[e.skin].icon, { fontSize: '48px' }).setOrigin(0.5).setDepth(8).setData('k', e.skin);
            this.skins.set(id, st);
          }
          st.setPosition(px, py).setScale(Math.max(0.15, r / 32));
        }
        t.setVisible(r > 9);
        t.setPosition(px, py + (e.skin ? r * 0.72 : 0));
        t.setScale(Math.max(0.5, Math.min(2.2, r / 30)));
      }
      for (const [id, t] of this.labels) {
        if (!liveLabels.has(id)) { t.destroy(); this.labels.delete(id); }
      }
      for (const [id, t] of this.skins) {
        const en = ents.get(id);
        if (!en || !en.skin) { t.destroy(); this.skins.delete(id); }
      }

      // Particles
      for (let i = this.parts.length - 1; i >= 0; i--) {
        const p = this.parts[i];
        p.life -= dt;
        if (p.life <= 0) { this.parts.splice(i, 1); continue; }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.96;
        p.vy *= 0.96;
        g.fillStyle(p.color, p.life / p.max);
        g.fillCircle(sx(p.x), sy(p.y), (2 + 5 * (p.life / p.max)) * sc + 1);
      }

      // Thumb joystick (phones)
      if (joy.on && playing) {
        const jx = mouse.x - joy.bx;
        const jy = mouse.y - joy.by;
        const jm = Math.hypot(jx, jy) || 1;
        const k2 = Math.min(1, 60 / jm);
        g.lineStyle(3, 0xffffff, 0.4);
        g.strokeCircle(joy.bx, joy.by, 60);
        g.fillStyle(0xffffff, 0.3);
        g.fillCircle(joy.bx + jx * k2, joy.by + jy * k2, 24);
      }
    }
  }

  new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    backgroundColor: '#14252b',
    scale: { mode: Phaser.Scale.RESIZE, width: window.innerWidth, height: window.innerHeight },
    render: { antialias: true },
    scene: Arena,
  });
})();
