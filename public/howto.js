(() => {
  'use strict';

  const panel = document.getElementById('how');
  const canvas = document.getElementById('how-canvas');
  const ctx = canvas.getContext('2d');
  const caption = document.getElementById('how-caption');
  const dots = Array.from(document.querySelectorAll('#how-dots i'));

  const W = 320;
  const H = 170;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  ctx.scale(dpr, dpr);

  const SCENE_MS = 3600;
  const CAPTIONS = [
    'Move your mouse (or drag a finger) to steer. Eat the dots to grow.',
    'Swallow cells that are clearly smaller than you.',
    'Run from bigger cells. They will swallow you!',
    'Orbs give powers. Beware: a flickering orb with a pink ring is a fake troll orb! The rare gold star is a jackpot.',
    'Pick Bots to earn coins (gold coins, eating cells, every run) and spend them on animated skins. Pick Friends to show your skins off. Referral codes give free coins.',
  ];
  const YOU = '#1b9aaa';
  const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

  let raf = 0;
  let startTime = 0;
  let shown = -1;

  function blob(x, y, r, color) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0,0,0,0.3)';
    ctx.stroke();
  }

  function cursor(x, y) {
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(0, 16); ctx.lineTo(4, 12); ctx.lineTo(8, 19); ctx.lineTo(11, 17.5); ctx.lineTo(7, 10.5); ctx.lineTo(13, 10.5);
    ctx.closePath();
    ctx.fillStyle = css('--ink');
    ctx.strokeStyle = css('--dish');
    ctx.lineWidth = 1.5;
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function scene(i, t) {
    const y = 85;
    if (i === 0) {
      const x = 40 + t * 220;
      const pellets = [[110, 70, '#f78c1f'], [160, 98, '#ef476f'], [210, 78, '#ffc43d']];
      let eaten = 0;
      for (const [px, py, c] of pellets) {
        if (x >= px) eaten++;
        else { ctx.beginPath(); ctx.arc(px, py, 5, 0, Math.PI * 2); ctx.fillStyle = c; ctx.fill(); }
      }
      const r = 14 + eaten * 3;
      blob(x, y, r, YOU);
      cursor(x + r + 26, y - 6);
    } else if (i === 1) {
      const x = 40 + t * 200;
      const sx = 180 + t * 30;
      const gone = sx - x < 20 - 0.35 * 11;
      if (!gone) blob(sx, y, 11, '#f78c1f');
      blob(x, y, gone ? 24 : 20, YOU);
    } else if (i === 2) {
      blob(-10 + t * 150, y, 34, '#ef476f');
      const x = 130 + t * 150;
      blob(x, y, 14, YOU);
      ctx.fillStyle = '#ef476f';
      ctx.font = '800 22px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('!', x, y - 24);
    } else if (i === 3) {
      const items = [['\u26A1', '#ffc43d', 'Speed'], ['\uD83D\uDEE1\uFE0F', '#3a86ff', 'Shield'], ['\uD83E\uDDF2', '#c04cfd', 'Magnet'], ['\uD83D\uDC8E', '#2bb673', 'Feast']];
      items.forEach(([icon, col, label], k) => {
        const x = 50 + k * 73;
        const pulse = Math.sin(t * Math.PI * 6 + k);
        ctx.beginPath(); ctx.arc(x, y - 8, 27 + pulse * 3, 0, Math.PI * 2); ctx.fillStyle = col + '33'; ctx.fill();
        ctx.beginPath(); ctx.arc(x, y - 8, 19, 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill();
        ctx.lineWidth = 2; ctx.strokeStyle = '#ffffff'; ctx.stroke();
        ctx.font = '22px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(icon, x, y - 7);
        ctx.textBaseline = 'alphabetic';
        ctx.fillStyle = css('--ink'); ctx.font = '700 12px sans-serif';
        ctx.fillText(label, x, y + 44);
      });
    } else {
      const x = 40 + t * 220;
      let got = 0;
      for (const [cx, cy] of [[110, 70], [150, 100], [190, 75], [230, 95]]) {
        if (x >= cx) got++;
        else { ctx.beginPath(); ctx.arc(cx, cy, 8, 0, Math.PI * 2); ctx.fillStyle = '#ffc43d'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#b07a00'; ctx.stroke(); }
      }
      blob(x, y, 18, YOU);
      ctx.font = '20px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('\uD83D\uDC38', x, y + 1);
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = css('--ink'); ctx.font = '800 16px sans-serif';
      ctx.fillText('Coins: ' + got, 270, 28);
    }
  }

  function frame(ts) {
    if (!startTime) startTime = ts;
    const elapsed = ts - startTime;
    const i = Math.floor(elapsed / SCENE_MS) % CAPTIONS.length;
    const t = (elapsed % SCENE_MS) / SCENE_MS;

    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = css('--dish');
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = css('--line');
    ctx.lineWidth = 1;
    for (let x = 0; x <= W; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = 0; y <= H; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }

    ctx.globalAlpha = Math.max(0, Math.min(1, t / 0.08, (1 - t) / 0.08));
    scene(i, t);
    ctx.globalAlpha = 1;

    if (i !== shown) {
      shown = i;
      caption.textContent = CAPTIONS[i];
      dots.forEach((d, k) => d.classList.toggle('on', k === i));
    }
    raf = requestAnimationFrame(frame);
  }

  function open() {
    panel.hidden = false;
    startTime = 0;
    shown = -1;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(frame);
    document.getElementById('how-close').focus();
  }

  function close() {
    panel.hidden = true;
    cancelAnimationFrame(raf);
    try { localStorage.setItem('petri-seen', '1'); } catch (_) { /* ignore */ }
    const name = document.getElementById('name');
    if (name && !document.getElementById('menu').hidden) name.focus();
  }

  document.getElementById('help').addEventListener('click', open);
  document.getElementById('how-close').addEventListener('click', close);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !panel.hidden) close(); });

  // Show it automatically the first time someone visits.
  let seen = false;
  try { seen = !!localStorage.getItem('petri-seen'); } catch (_) { /* storage unavailable: show once per visit */ }
  if (!seen) open();
})();
