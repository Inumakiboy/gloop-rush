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
  // ---- skins: animated art lives in skins.js ----
  const SKINS = GloopSkins.LIST;
  const phaserPen = GloopSkins.phaserPen;
  // Referral codes: code -> free coins (each code works once per device)
  const CODES = { GLOOP50: 50, RUSH100: 100, SQUISH150: 150, FRIENDS250: 250, JACKPOT500: 500, ARCALION21: 5000 };
  const buzz = (ms) => { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (_) { /* ignore */ } };

  let muted = false;
  try { muted = localStorage.getItem('petri-mute') === '1'; } catch (_) { /* ignore */ }
  let actx = null;
  function audioCtx() {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
    return actx;
  }
  // [start Hz, seconds, wave, volume, optional end Hz (a glide)]
  const SFX = {
    pop: [[620, 0.05, 'sine', 0.05]],
    coin: [[990, 0.05, 'square', 0.03], [1320, 0.08, 'square', 0.03]],
    power: [[520, 0.08, 'triangle', 0.08], [780, 0.12, 'triangle', 0.08]],
    hit: [[140, 0.25, 'sawtooth', 0.1]],
    dodge: [[660, 0.06, 'square', 0.04], [990, 0.1, 'square', 0.04]],
    warn: [[330, 0.15, 'square', 0.05], [330, 0.15, 'square', 0.05], [330, 0.15, 'square', 0.05]],
    dead: [[300, 0.15, 'sawtooth', 0.08, 220], [180, 0.3, 'sawtooth', 0.08, 70]],
    troll: [[400, 0.1, 'square', 0.07], [250, 0.2, 'square', 0.07]],
    eat: [[240, 0.09, 'sine', 0.12, 520], [520, 0.07, 'sine', 0.09, 760]], // a happy gulp
    whoosh: [[260, 0.28, 'triangle', 0.07, 1300]], // speed boost
    shield: [[880, 0.09, 'sine', 0.07], [1175, 0.09, 'sine', 0.07], [1568, 0.18, 'sine', 0.06]],
    magnet: [[700, 0.14, 'triangle', 0.07, 300], [300, 0.14, 'triangle', 0.07, 700]],
    jackpot: [[523, 0.07, 'triangle', 0.08], [659, 0.07, 'triangle', 0.08], [784, 0.07, 'triangle', 0.08], [1047, 0.07, 'triangle', 0.08], [1319, 0.22, 'triangle', 0.08]],
    levelup: [[392, 0.1, 'triangle', 0.09], [523, 0.1, 'triangle', 0.09], [659, 0.1, 'triangle', 0.09], [784, 0.3, 'triangle', 0.09]],
    combo: [[740, 0.06, 'sine', 0.06], [988, 0.1, 'sine', 0.06]],
    tick: [[900, 0.03, 'sine', 0.03]],
  };
  function sfx(kind) {
    if (muted) return;
    try {
      const c = audioCtx();
      let at = c.currentTime;
      for (const [f, d, type, v, f2] of SFX[kind]) {
        const o = c.createOscillator();
        const gn = c.createGain();
        o.type = type; o.frequency.setValueAtTime(f, at);
        if (f2) o.frequency.exponentialRampToValueAtTime(f2, at + d);
        gn.gain.setValueAtTime(v, at);
        gn.gain.exponentialRampToValueAtTime(0.001, at + d);
        o.connect(gn).connect(c.destination);
        o.start(at); o.stop(at + d);
        at += d * 1.05;
      }
    } catch (_) { /* audio not available */ }
  }

  // ---- background music: a calm, endless tune made live in the browser (no audio files to download) ----
  let musicOn = true;
  try { musicOn = localStorage.getItem('petri-music') !== '0'; } catch (_) { /* ignore */ }
  const music = (() => {
    const BPM = 78;
    const STEP = 60 / BPM / 2; // one eighth note
    const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
    // Am7 -> Fmaj7 -> Cmaj7 -> G6, one bar each
    const BARS = [
      { bass: 45, pad: [57, 60, 64, 67], arp: [57, 60, 64, 67, 72] },
      { bass: 41, pad: [53, 57, 60, 64], arp: [53, 57, 60, 64, 69] },
      { bass: 48, pad: [55, 60, 64, 71], arp: [60, 64, 67, 71, 76] },
      { bass: 43, pad: [55, 59, 62, 64], arp: [55, 59, 62, 64, 71] },
    ];
    const SHAPE = [0, 2, 1, 3, 2, 4, 3, 1]; // which chord note each eighth plays
    let master = null; let echo = null; let noiseBuf = null;
    let timer = null; let step = 0; let nextT = 0;

    function build(c) {
      master = c.createGain();
      master.gain.value = 0;
      master.connect(c.destination);
      echo = c.createGain(); // a soft dreamy echo for the plucks
      const dl = c.createDelay(1); dl.delayTime.value = STEP * 3;
      const fb = c.createGain(); fb.gain.value = 0.35;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800;
      const wet = c.createGain(); wet.gain.value = 0.5;
      echo.connect(dl); dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(wet); wet.connect(master);
      noiseBuf = c.createBuffer(1, c.sampleRate * 0.2, c.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    function tone(c, type, freq, at, dur, vol, attack, dest, detune) {
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = type; o.frequency.value = freq; if (detune) o.detune.value = detune;
      g.gain.setValueAtTime(0.0001, at);
      g.gain.linearRampToValueAtTime(vol, at + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      o.connect(g).connect(dest);
      o.start(at); o.stop(at + dur + 0.05);
    }
    function schedule(c, i, at) {
      const bar = BARS[Math.floor(i / 8) % 4];
      const n = i % 8;
      const busy = playing; // a bit livelier while you are in a match
      if (n === 0) { // pad: a slow, soft chord
        const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
        lp.connect(master);
        for (const m of bar.pad) {
          tone(c, 'sine', mtof(m), at, STEP * 8 + 0.6, 0.03, 0.9, lp, -4);
          tone(c, 'triangle', mtof(m), at, STEP * 8 + 0.6, 0.012, 0.9, lp, 5);
        }
        tone(c, 'sine', mtof(bar.bass), at, STEP * 3.5, 0.08, 0.02, master);
      }
      if (n === 4) tone(c, 'sine', mtof(bar.bass), at, STEP * 3, busy ? 0.08 : 0.05, 0.02, master);
      const play = busy ? Math.random() < 0.85 : n % 2 === 0 && Math.random() < 0.8;
      if (play) { // pluck
        const note = bar.arp[SHAPE[n]] + (Math.random() < 0.12 ? 12 : 0);
        const dest = c.createGain(); dest.gain.value = 1;
        dest.connect(master); dest.connect(echo);
        tone(c, 'triangle', mtof(note), at, 0.45, 0.05, 0.008, dest);
      }
      if (busy && n % 2 === 1 && noiseBuf) { // tiny shaker
        const src = c.createBufferSource(); src.buffer = noiseBuf;
        const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 6000;
        const g = c.createGain();
        g.gain.setValueAtTime(0.012, at); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.06);
        src.connect(hp).connect(g).connect(master);
        src.start(at); src.stop(at + 0.08);
      }
    }
    function tick() {
      try {
        const c = audioCtx();
        while (nextT < c.currentTime + 0.3) { schedule(c, step, nextT); nextT += STEP; step++; }
      } catch (_) { /* audio not available */ }
    }
    return {
      start() {
        if (!musicOn || document.hidden) return;
        try {
          const c = audioCtx();
          if (!master) build(c);
          master.gain.cancelScheduledValues(c.currentTime);
          master.gain.setTargetAtTime(0.9, c.currentTime, 0.6); // fade in
          if (!timer) { nextT = c.currentTime + 0.1; timer = setInterval(tick, 90); }
        } catch (_) { /* audio not available */ }
      },
      stop() {
        if (timer) { clearInterval(timer); timer = null; }
        try { if (master && actx) { master.gain.cancelScheduledValues(actx.currentTime); master.gain.setTargetAtTime(0, actx.currentTime, 0.15); } } catch (_) { /* ignore */ }
      },
    };
  })();
  // Browsers only allow sound after a tap or key press, so the music begins with your first one.
  ['pointerdown', 'keydown', 'touchend'].forEach((ev) => window.addEventListener(ev, () => music.start(), { once: false, passive: true }));
  document.addEventListener('visibilitychange', () => { if (document.hidden) music.stop(); else music.start(); });
  document.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('button')) sfx('tick'); });
  const fxQueue = []; // visual effects requested by network events, drawn by the scene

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
  const JOY_R = 64;
  const previews = []; // animated skin preview canvases (menu strip + shop)
  let coinsList = [];
  let lastMass = 0;
  let lastPop = 0;
  let lastCb = 0;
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
  const syncMute = () => { muteBtn.textContent = muted ? 'Sound effects: off' : 'Sound effects: on'; };
  muteBtn.addEventListener('click', () => {
    muted = !muted;
    try { localStorage.setItem('petri-mute', muted ? '1' : '0'); } catch (_) { /* ignore */ }
    syncMute();
    sfx('pop');
  });
  syncMute();
  const musicBtn = $('music');
  const syncMusic = () => { musicBtn.textContent = musicOn ? 'Music: on' : 'Music: off'; };
  musicBtn.addEventListener('click', () => {
    musicOn = !musicOn;
    try { localStorage.setItem('petri-music', musicOn ? '1' : '0'); } catch (_) { /* ignore */ }
    syncMusic();
    if (musicOn) music.start(); else music.stop();
  });
  syncMusic();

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
      ic.append(makePreview(i, 56));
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
        renderStrip();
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

  // ---- animated skin previews (menu strip + shop) ----
  function makePreview(id, size) {
    const cv = document.createElement('canvas');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = size * dpr;
    cv.height = size * dpr;
    cv.style.width = size + 'px';
    cv.style.height = size + 'px';
    const ctx = cv.getContext('2d');
    ctx.scale(dpr, dpr);
    previews.push({ cv, ctx, pen: GloopSkins.canvasPen(ctx), id, size, ph: Math.random() * 10 });
    return cv;
  }
  function tickPreviews(ms) {
    const t = ms / 1000;
    if (!$('menu').hidden || !$('shop').hidden) {
      for (let i = previews.length - 1; i >= 0; i--) {
        const q = previews[i];
        if (!q.cv.isConnected) { previews.splice(i, 1); continue; }
        if (!q.cv.offsetParent) continue;
        q.ctx.clearRect(0, 0, q.size, q.size);
        GloopSkins.draw(q.pen, q.id, q.size / 2, q.size / 2 + q.size * 0.05, q.size * 0.23, t + q.ph, Math.sin(t * 0.7) * 0.8, Math.floor(t / 1.3 + q.id) % 10);
      }
    }
    requestAnimationFrame(tickPreviews);
  }
  requestAnimationFrame(tickPreviews);

  // Pick your skin right on the start screen (only skins you own are shown).
  function renderStrip() {
    const box = $('skin-strip');
    box.textContent = '';
    if (!stats.owned.includes(stats.skin)) stats.skin = 0;
    for (const id of stats.owned.slice().sort((x, y) => x - y)) {
      if (!SKINS[id]) continue;
      const el = document.createElement('div');
      el.className = 'sk' + (stats.skin === id ? ' sel' : '');
      el.setAttribute('role', 'button');
      el.tabIndex = 0;
      const nm = document.createElement('span');
      nm.textContent = id === 0 ? 'Random' : SKINS[id].name;
      el.append(makePreview(id, 56), nm);
      const pick = () => { stats.skin = id; saveStats(stats); renderStrip(); renderShop(); };
      el.addEventListener('click', pick);
      el.addEventListener('keydown', (e) => { if (e.key === 'Enter') pick(); });
      box.append(el);
    }
    const more = document.createElement('div');
    more.className = 'sk more';
    more.textContent = '+ More';
    more.setAttribute('role', 'button');
    more.tabIndex = 0;
    more.addEventListener('click', openShop);
    box.append(more);
  }
  renderStrip();

  // Bots (solo arena, earn coins) or Friends (shared arena, show off skins)
  let mode = 'bots';
  try { if (localStorage.getItem('petri-mode') === 'friends') mode = 'friends'; } catch (_) { /* ignore */ }
  let earn = true;
  function setMode(m) {
    mode = m;
    try { localStorage.setItem('petri-mode', m); } catch (_) { /* ignore */ }
    $('mode-bots').classList.toggle('sel', m === 'bots');
    $('mode-friends').classList.toggle('sel', m === 'friends');
    $('mode-hint').textContent = m === 'bots'
      ? 'Your own arena full of bots. Gold coins and coin rewards are on, so this is where you earn.'
      : 'The shared arena: your friends can join the same link and you all meet here (bots keep it busy). Coins are off, so show off your skins!';
  }
  $('mode-bots').addEventListener('click', () => setMode('bots'));
  $('mode-friends').addEventListener('click', () => setMode('friends'));
  setMode(mode);

  // The name ARC belongs to the boss. The server asks for the code every time that name is used.
  let lastCode = '';
  let bossOk = ''; // remembered only until the page is reloaded, so quick retries don't ask again
  const bossPanel = $('boss');
  function askBoss(wrong) {
    bossPanel.hidden = false;
    $('boss-note').textContent = wrong ? "WRONG CODE! ONLY THE BOSS CAN BE ARC." : '';
    $('boss-note').classList.toggle('err', !!wrong);
    $('boss-code').value = '';
    setTimeout(() => $('boss-code').focus(), 30);
  }
  function submitBoss() {
    const code = $('boss-code').value.trim();
    if (!code) return;
    bossPanel.hidden = true;
    join(code);
  }
  $('boss-go').addEventListener('click', submitBoss);
  $('boss-code').addEventListener('keydown', (e) => { if (e.key === 'Enter') submitBoss(); });
  $('boss-cancel').addEventListener('click', () => { bossPanel.hidden = true; nameInput.value = ''; nameInput.focus(); });
  socket.on('bosscheck', (d) => { playing = false; askBoss(!!(d && d.wrong)); });

  function join(code) {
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
    if (!stats.owned.includes(stats.skin)) stats.skin = 0;
    lastCode = typeof code === 'string' && code ? code : bossOk;
    socket.emit('join', { name, skin: stats.skin, mode, code: lastCode });
  }

  playBtn.addEventListener('click', () => join());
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
    bossPanel.hidden = true;
    $('menu').hidden = false;
    });

  socket.on('full', (msg) => setNote(String(msg), true));

  socket.on('joined', (d) => {
    myId = d.id;
    WORLD = d.world;
    earn = d.earn !== false;
    if (lastCode) bossOk = lastCode;
    bossPanel.hidden = true;
    if (!earn) toast('Friends arena: coins are off here. Show off your skin!');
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
    fxQueue.push({ t: 'death' });
    shakeReq = true;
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
    const bonusCoins = earn ? Math.floor(d.score / 20) + (lv > oldLevel ? 50 : 0) : 0;
    addCoins(bonusCoins);
    const lo = xpFor(lv);
    const hi = xpFor(lv + 1);
    $('xpfill').style.width = Math.round(((stats.xp - lo) / (hi - lo)) * 100) + '%';
    $('dead-level').textContent = (lv > oldLevel ? (earn ? 'LEVEL UP! +50 coins! ' : 'LEVEL UP! ') : '') + 'Level ' + (lv + 1) + ' ' + titleOf(lv) + '  \u00B7  +' + gain + ' XP  \u00B7  ' + (hi - stats.xp) + ' to next';
    $('dead-dodge').textContent = earn ? 'Coins earned this run: ' + (runCoins + bonusCoins) + ' \uD83E\uDE99' : 'Friends arena: no coins here. Switch to Bots to earn some!';
    if (lv > oldLevel) setTimeout(() => { sfx('levelup'); }, 700);
    showMenuStats();
    renderMissions();
    renderShop();
    renderStrip();
    updateCoinsUI();
    $('combo').textContent = '';
    $('hud').hidden = true;
    $('score').hidden = true;
    $('chips').hidden = true;
    $('dead').hidden = false;
  });

  socket.on('power', (d) => {
    toast(TOAST[d.t] || 'Power-up!');
    sfx(['whoosh', 'shield', 'magnet', 'power', 'troll', 'jackpot'][d.t] || 'power');
    fxQueue.push({ t: 'ring', color: ORB_COLOR[d.t] || 0xffffff, big: true });
    if (d.t === 5) fxQueue.push({ t: 'confetti' });
    if (d.t !== 4) bump('orbs', 1, 'add');
    buzz(d.t === 4 ? 120 : 30);
  });
  socket.on('coin', (d) => { addCoins(d.n); runCoins += d.n; bump('coins', d.n, 'add'); sfx('coin'); fxQueue.push({ t: 'coin' }); });
  socket.on('ate', () => { bump('eat', 1, 'add'); buzz(25); sfx('eat'); fxQueue.push({ t: 'ring', color: 0xffffff, big: false }, { t: 'feast' }); });

  socket.on('state', (s) => {
    const seen = new Set();
    for (const [id, x, y, r, c, name, fx, sk] of s.p) {
      seen.add(id);
      let e = ents.get(id);
      if (!e) {
        e = { x, y, r, c, name, tx: x, ty: y, tr: r, dx: 0, dy: 0, fx: 0, skin: 0, ang: 0, ph: Math.random() * 10 };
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
    if (s.you.m > lastMass && lastMass && nowT - lastPop > 90) { sfx('pop'); fxQueue.push({ t: 'nom' }); lastPop = nowT; }
    if (s.you.cb && s.you.cb !== lastCb && s.you.cb % 10 === 0) { sfx('combo'); fxQueue.push({ t: 'ring', color: 0xffc43d, big: false }); }
    lastCb = s.you.cb || 0;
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
      this.pen = phaserPen(this.g);
      this.parts = [];
      this.rings = [];
      this.bubbles = Array.from({ length: 26 }, () => ({ nx: Math.random(), ny: Math.random(), r: 6 + Math.random() * 26, sp: 0.01 + Math.random() * 0.03, ph: Math.random() * 6 }));
      this.sendAt = 0;
      const isTouch = (p) => p.wasTouch || (p.event && p.event.pointerType === 'touch');
      this.input.on('pointermove', (p) => { mouse.x = p.x; mouse.y = p.y; });
      this.input.on('pointerdown', (p) => {
        mouse.x = p.x; mouse.y = p.y;
        if (isTouch(p)) { joy.touch = true; joy.on = true; joy.bx = p.x; joy.by = p.y; }
      });
      this.input.on('pointerup', (p) => { if (isTouch(p)) joy.on = false; });
    }

    burst(x, y, color, n = 22, speed = 1) {
      for (let i = 0; i < n && this.parts.length < 500; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = (70 + Math.random() * 190) * speed;
        const life = 0.5 + Math.random() * 0.45;
        const col = color === 'rainbow' ? GloopSkins.hsl(Math.random() * 360, 90, 60) : color === 'candy' ? PALETTE[(Math.random() * PALETTE.length) | 0] : color;
        this.parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life, max: life, color: col });
      }
    }

    update(time, delta) {
      const W = this.scale.width;
      const H = this.scale.height;
      const dt = delta / 1000;
      const k = 1 - Math.exp(-dt * 13); // frame-rate independent smoothing
      const th = theme();
      const pulse = Math.sin(time / 230);

      for (const e of ents.values()) {
        e.x += (e.tx - e.x) * k;
        e.y += (e.ty - e.y) * k;
        e.r += (e.tr - e.r) * k;
        if ((e.fx & 1) && this.parts.length < 400 && Math.random() < 0.8) { // speed boost leaves a glowing trail
          this.parts.push({ x: e.x - Math.cos(e.ang) * e.r * 0.8 + (Math.random() - 0.5) * e.r * 0.5, y: e.y - Math.sin(e.ang) * e.r * 0.8 + (Math.random() - 0.5) * e.r * 0.5, vx: -Math.cos(e.ang) * 30, vy: -Math.sin(e.ang) * 30, life: 0.4, max: 0.4, color: PALETTE[e.c] });
        }
        const mv = Math.hypot(e.dx, e.dy);
        if (mv > 0.4) { // face the way it is moving (skins look in that direction)
          let da = Math.atan2(e.dy, e.dx) - e.ang;
          da = Math.atan2(Math.sin(da), Math.cos(da));
          e.ang += da * Math.min(1, dt * 8);
        }
      }

      const me = ents.get(myId);
      if (me) lastPos = { x: me.x, y: me.y, r: me.r };
      // Effects asked for by network events (eating, coins, power-ups, dying)
      while (fxQueue.length) {
        const f = fxQueue.shift();
        const an = Math.random() * Math.PI * 2;
        if (f.t === 'ring') this.rings.push({ life: 0.6, max: 0.6, color: f.color, big: f.big });
        else if (f.t === 'nom') this.burst(lastPos.x + Math.cos(an) * lastPos.r, lastPos.y + Math.sin(an) * lastPos.r, me ? PALETTE[me.c] : 0xffffff, 4, 0.4);
        else if (f.t === 'coin') this.burst(lastPos.x, lastPos.y, 0xffd23f, 12, 0.8);
        else if (f.t === 'feast') this.burst(lastPos.x, lastPos.y, 'candy', 26, 1.1);
        else if (f.t === 'confetti') this.burst(lastPos.x, lastPos.y, 'rainbow', 70, 1.6);
        else if (f.t === 'death') this.burst(lastPos.x, lastPos.y, 'candy', 60, 1.5);
      }
      const cx = lastPos.x;
      const cy = lastPos.y;
      // Zoom out as we grow, but never show more than the server sends us.
      // Small screens start more zoomed out, so a small cell has room to turn. The zoom eases instead of jumping.
      const base = Math.max(0.55, Math.min(1, Math.min(W, H) / 620));
      const target = Math.max(base * (1 - (lastPos.r - 18) * 0.0025), 0.3, W / 3800, H / 2200);
      this.scz = this.scz ? this.scz + (target - this.scz) * (1 - Math.exp(-dt * 3)) : target;
      const sc = Math.max(this.scz, W / 3800, H / 2200);
      const sx = (x) => (x - cx) * sc + W / 2;
      const sy = (y) => (y - cy) * sc + H / 2;

      // Steering: tell the server which way the pointer is relative to screen centre.
      if (playing && time >= this.sendAt) {
        this.sendAt = time + 33;
        if (joy.on) { // the stick follows your thumb if you drag past its edge, so long drags never "run out" of stick
          const jdx = mouse.x - joy.bx;
          const jdy = mouse.y - joy.by;
          const jm = Math.hypot(jdx, jdy);
          if (jm > JOY_R) { joy.bx += (jdx / jm) * (jm - JOY_R); joy.by += (jdy / jm) * (jm - JOY_R); }
        }
        if (joy.touch) socket.volatile.emit('input', joy.on ? { x: ((mouse.x - joy.bx) * 80) / JOY_R, y: ((mouse.y - joy.by) * 80) / JOY_R } : { x: 0, y: 0 });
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

      // Drifting background bubbles (they move a little slower than the world, so the dish feels deep)
      const dark = document.documentElement.dataset.theme === 'dark';
      for (const b of this.bubbles) {
        b.ny -= b.sp * dt;
        if (b.ny < -0.1) { b.ny = 1.1; b.nx = Math.random(); }
        const bx = (((b.nx * W - cx * sc * 0.15 + Math.sin(time / 1500 + b.ph) * 12) % W) + W) % W;
        const by = b.ny * H;
        g.fillStyle(dark ? 0x6fd0e6 : 0x7fae9c, dark ? 0.07 : 0.12);
        g.fillCircle(bx, by, b.r);
        g.lineStyle(1.5, dark ? 0x9fe6f5 : 0x6a9a88, dark ? 0.12 : 0.2);
        g.strokeCircle(bx, by, b.r);
      }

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

        GloopSkins.draw(this.pen, e.skin | 0, px, py, r, time / 1000 + e.ph, e.ang, e.c); // the skin IS the body, not an icon inside a circle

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
        t.setVisible(r > 9);
        t.setPosition(px, py + (e.skin ? r * 1.35 + 6 : 0)); // skinned cells keep their name below the art
        t.setScale(Math.max(0.5, Math.min(2.2, r / 30)));
      }
      for (const [id, t] of this.labels) {
        if (!liveLabels.has(id)) { t.destroy(); this.labels.delete(id); }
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

      // Expanding rings around you (eating, power-ups, combos)
      for (let i = this.rings.length - 1; i >= 0; i--) {
        const q = this.rings[i];
        q.life -= dt;
        if (q.life <= 0) { this.rings.splice(i, 1); continue; }
        const kk = 1 - q.life / q.max;
        g.lineStyle(Math.max(2, 5 * sc * (1 - kk)), q.color, 1 - kk);
        g.strokeCircle(sx(lastPos.x), sy(lastPos.y), (lastPos.r + (q.big ? 130 : 70) * kk) * sc);
      }

      // Thumb joystick (phones)
      if (joy.on && playing) {
        const jx = mouse.x - joy.bx;
        const jy = mouse.y - joy.by;
        const jm = Math.hypot(jx, jy) || 1;
        const k2 = Math.min(1, JOY_R / jm);
        g.lineStyle(3, 0xffffff, 0.4);
        g.strokeCircle(joy.bx, joy.by, JOY_R);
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
