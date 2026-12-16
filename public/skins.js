(function (root) {
  'use strict';

  // Every skin is drawn with a tiny "pen" so the same art works inside the game (Phaser) and on the menu previews (canvas).
  // draw(pen, x, y, r, t, ang, c): r = cell radius, t = seconds (drives the animation), ang = direction the cell faces, c = colour index.
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const PAL = [0xef476f, 0xf78c1f, 0xffc43d, 0x2bb673, 0x1b9aaa, 0x3a86ff, 0x7b5cff, 0xc04cfd, 0xff6fb5, 0x6c7a89];
  const OW = 0.07; // outline width as a fraction of the radius

  function shade(c, k) {
    const r = clamp(Math.round(((c >> 16) & 255) * k), 0, 255);
    const g = clamp(Math.round(((c >> 8) & 255) * k), 0, 255);
    const b = clamp(Math.round((c & 255) * k), 0, 255);
    return (r << 16) | (g << 8) | b;
  }
  function hsl(h, s, l) {
    h = ((h % 360) + 360) % 360;
    s /= 100;
    l /= 100;
    const k = (n) => (n + h / 30) % 12;
    const a = s * Math.min(l, 1 - l);
    const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    return (Math.round(f(0) * 255) << 16) | (Math.round(f(8) * 255) << 8) | Math.round(f(4) * 255);
  }
  function canvasPen(ctx) {
    const css = (c, a) => 'rgba(' + ((c >> 16) & 255) + ',' + ((c >> 8) & 255) + ',' + (c & 255) + ',' + (a == null ? 1 : a) + ')';
    let fs = '#000';
    let ls = '#000';
    let lw = 1;
    return {
      fill(c, a) { fs = css(c, a); },
      line(w, c, a) { lw = w; ls = css(c, a); },
      circle(x, y, r) { ctx.fillStyle = fs; ctx.beginPath(); ctx.arc(x, y, Math.max(0, r), 0, TAU); ctx.fill(); },
      ring(x, y, r) { ctx.strokeStyle = ls; ctx.lineWidth = lw; ctx.beginPath(); ctx.arc(x, y, Math.max(0, r), 0, TAU); ctx.stroke(); },
      tri(a, b, c, d, e, f) { ctx.fillStyle = fs; ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(c, d); ctx.lineTo(e, f); ctx.closePath(); ctx.fill(); },
      ell(x, y, w, h) { ctx.fillStyle = fs; ctx.beginPath(); ctx.ellipse(x, y, Math.max(0, w / 2), Math.max(0, h / 2), 0, 0, TAU); ctx.fill(); },
      seg(a, b, c, d) { ctx.strokeStyle = ls; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(c, d); ctx.stroke(); },
    };
  }
  function phaserPen(g) {
    const al = (a) => (a == null ? 1 : a);
    return {
      fill(c, a) { g.fillStyle(c, al(a)); },
      line(w, c, a) { g.lineStyle(w, c, al(a)); },
      circle(x, y, r) { g.fillCircle(x, y, Math.max(0, r)); },
      ring(x, y, r) { g.strokeCircle(x, y, Math.max(0, r)); },
      tri(a, b, c, d, e, f) { g.fillTriangle(a, b, c, d, e, f); },
      ell(x, y, w, h) { g.fillEllipse(x, y, Math.max(0, w), Math.max(0, h)); },
      seg(a, b, c, d) { g.lineBetween(a, b, c, d); },
    };
  }

  // ---- little helpers ----
  function body(p, x, y, rad, col, ow) {
    p.fill(shade(col, 0.55));
    p.circle(x, y, rad + ow);
    p.fill(col);
    p.circle(x, y, rad);
  }
  function eye(p, x, y, rad, a, open) {
    const o = open == null ? 1 : open;
    p.fill(0xffffff);
    p.ell(x, y, rad * 2, rad * 2 * Math.max(0.12, o));
    if (o > 0.5) {
      p.fill(0x1b1b2b);
      p.circle(x + Math.cos(a) * rad * 0.35, y + Math.sin(a) * rad * 0.35, rad * 0.58);
      p.fill(0xffffff);
      p.circle(x + Math.cos(a) * rad * 0.35 - rad * 0.18, y + Math.sin(a) * rad * 0.35 - rad * 0.2, rad * 0.18);
    }
  }
  function curve(p, x, y, r, u0, u1, fn) { // draws a polyline y = fn(u)
    const n = 8;
    let px = x + u0 * r;
    let py = y + fn(u0) * r;
    for (let i = 1; i <= n; i++) {
      const u = u0 + ((u1 - u0) * i) / n;
      const nx = x + u * r;
      const ny = y + fn(u) * r;
      p.seg(px, py, nx, ny);
      px = nx;
      py = ny;
    }
  }

  // ---- the skins ----
  function classic(p, x, y, r, t, a, c) {
    const col = PAL[((c % PAL.length) + PAL.length) % PAL.length];
    const R = r * (1 + 0.035 * Math.sin(t * 3));
    body(p, x, y, R, col, Math.max(1.5, R * OW));
    p.fill(0xffffff, 0.3);
    p.circle(x + Math.cos(t * 1.3 - 2) * R * 0.45, y + Math.sin(t * 1.3 - 2) * R * 0.45, R * 0.2); // a shine that drifts around
    const k = (t * 0.7) % 1; // a soft ripple
    p.line(Math.max(1, R * 0.05), 0xffffff, 0.4 * (1 - k));
    p.ring(x, y, R * (0.35 + 0.6 * k));
  }

  function frog(p, x, y, r, t, a) {
    const g = 0x55c24a;
    const ow = r * OW;
    const sq = 1 + 0.05 * Math.sin(t * 4);
    for (const s of [-1, 1]) { // back feet
      p.fill(shade(g, 0.55)); p.circle(x + s * 0.82 * r, y + 0.78 * r, 0.3 * r + ow);
      p.fill(g); p.circle(x + s * 0.82 * r, y + 0.78 * r, 0.3 * r);
    }
    p.fill(shade(g, 0.55)); p.ell(x, y + 0.05 * r, r * 2.1 * sq + 2 * ow, (r * 1.8) / sq + 2 * ow);
    p.fill(g); p.ell(x, y + 0.05 * r, r * 2.1 * sq, (r * 1.8) / sq);
    p.fill(0xd6f7a8); p.ell(x, y + 0.42 * r, r * 1.25, r * 0.8); // belly
    const blink = t % 3.3 > 3.15;
    for (const s of [-1, 1]) { // bulging eyes
      const ex = x + s * 0.5 * r;
      const ey = y - 0.78 * r;
      p.fill(shade(g, 0.55)); p.circle(ex, ey, 0.4 * r + ow);
      p.fill(g); p.circle(ex, ey, 0.4 * r);
      eye(p, ex, ey, 0.3 * r, a, blink ? 0.1 : 1);
      p.fill(0xff8fa3, 0.5); p.circle(x + s * 0.78 * r, y + 0.22 * r, 0.14 * r); // cheeks
    }
    p.line(Math.max(1.5, r * 0.07), 0x2d6a2a, 1);
    curve(p, x, y + 0.14 * r, r, -0.55, 0.55, (u) => 0.22 * (1 - (u / 0.55) * (u / 0.55)));
    if (t % 4 > 3.6) { p.fill(0xff6f91); p.ell(x, y + 0.5 * r, 0.22 * r, 0.55 * r); } // tongue flick
  }

  function pizza(p, x, y, r, t) {
    const rot = t * 0.6;
    const pulse = 1 + 0.025 * Math.sin(t * 5);
    p.fill(0x8a5a22); p.circle(x, y, r * 1.06 * pulse);
    p.fill(0xe8a84c); p.circle(x, y, r * pulse);
    p.fill(0xffd45c); p.circle(x, y, r * 0.84 * pulse);
    for (let i = 0; i < 3; i++) { // bubbling cheese
      const k = (t * 0.9 + i / 3) % 1;
      p.fill(0xfff0a0, 0.6 * (1 - k));
      p.circle(x + Math.cos(i * 2.1 + rot) * r * 0.4, y + Math.sin(i * 2.1 + rot) * r * 0.4, r * 0.1 * (0.4 + k));
    }
    for (let i = 0; i < 6; i++) { // pepperoni
      const an = rot + (i * TAU) / 6;
      const px = x + Math.cos(an) * r * 0.5;
      const py = y + Math.sin(an) * r * 0.5;
      p.fill(0x8e1b1b); p.circle(px, py, r * 0.22);
      p.fill(0xd43a2f); p.circle(px, py, r * 0.19);
    }
    p.fill(0x8e1b1b); p.circle(x, y, r * 0.2);
    p.fill(0xd43a2f); p.circle(x, y, r * 0.17);
    for (let i = 0; i < 3; i++) { // olives
      const an = rot * 1.4 + 0.7 + (i * TAU) / 3;
      p.line(Math.max(1.5, r * 0.06), 0x2a2a2a, 1);
      p.ring(x + Math.cos(an) * r * 0.28, y + Math.sin(an) * r * 0.28, r * 0.06);
    }
    p.line(Math.max(1.5, r * 0.06), 0xffffff, 0.3); // steam
    for (let i = 0; i < 3; i++) {
      const k = (t * 0.5 + i / 3) % 1;
      const sx = x + (i - 1) * r * 0.45 + Math.sin(t * 3 + i) * r * 0.08;
      p.seg(sx, y - r * (1 + k * 0.5), sx + Math.sin(t * 4 + i) * r * 0.1, y - r * (1.25 + k * 0.5));
    }
  }

  function alien(p, x, y, r, t, a) {
    const g = 0x8fe36b;
    const ow = r * OW;
    for (const s of [-1, 1]) { // antennae
      const sw = Math.sin(t * 3 + s) * r * 0.18;
      const tx = x + s * 0.75 * r + sw;
      const ty = y - 1.55 * r;
      p.line(Math.max(2, r * 0.08), shade(g, 0.55), 1);
      p.seg(x + s * 0.45 * r, y - 0.8 * r, tx, ty);
      p.fill(hsl(t * 90 + (s > 0 ? 120 : 0), 90, 60), 0.35 + 0.2 * Math.sin(t * 6)); p.circle(tx, ty, 0.3 * r);
      p.fill(hsl(t * 90 + (s > 0 ? 120 : 0), 95, 65)); p.circle(tx, ty, 0.17 * r);
    }
    p.fill(shade(g, 0.55)); p.ell(x, y, r * 1.95 + 2 * ow, r * 2.05 + 2 * ow);
    p.fill(g); p.ell(x, y, r * 1.95, r * 2.05);
    p.fill(0xb8f5a0, 0.6); p.ell(x - 0.35 * r, y - 0.55 * r, 0.5 * r, 0.3 * r);
    for (const s of [-1, 1]) { // big black eyes
      p.fill(0x101018); p.ell(x + s * 0.5 * r, y + 0.02 * r, 0.72 * r, 0.5 * r);
      p.ell(x + s * 0.55 * r, y - 0.03 * r, 0.58 * r, 0.58 * r);
      p.fill(0xffffff, 0.9); p.circle(x + s * 0.4 * r + Math.cos(a) * 0.05 * r, y - 0.1 * r + Math.sin(a) * 0.05 * r, 0.09 * r);
    }
    p.line(Math.max(1.5, r * 0.06), 0x2d6a2a, 1);
    curve(p, x, y + 0.6 * r, r, -0.2, 0.2, (u) => 0.1 * (1 - (u / 0.2) * (u / 0.2)));
  }

  function pumpkin(p, x, y, r, t) {
    const o = 0xff8c1a;
    const ow = r * OW;
    p.fill(shade(o, 0.5)); p.ell(x, y + 0.05 * r, r * 2.15 + 2 * ow, r * 1.85 + 2 * ow);
    p.fill(shade(o, 0.85)); p.ell(x, y + 0.05 * r, r * 2.15, r * 1.85);
    p.fill(o); p.ell(x, y + 0.05 * r, r * 1.5, r * 1.85);
    p.fill(0xffa94a); p.ell(x, y + 0.05 * r, r * 0.8, r * 1.85);
    p.line(Math.max(1.5, r * 0.05), shade(o, 0.6), 0.8);
    for (const k of [-0.5, 0.5]) { // ribs
      let px = x + k * r;
      let py = y + 0.05 * r - 0.92 * r;
      for (let i = 1; i <= 8; i++) {
        const ph = -Math.PI / 2 + (Math.PI * i) / 8;
        const nx = x + k * r * 1.05 * Math.cos(ph);
        const ny = y + 0.05 * r + 0.92 * r * Math.sin(ph);
        p.seg(px, py, nx, ny);
        px = nx;
        py = ny;
      }
    }
    p.fill(0x3d8b37); p.ell(x + 0.08 * r + Math.sin(t * 2) * 0.03 * r, y - 0.95 * r, 0.32 * r, 0.5 * r); // stem
    p.line(Math.max(1.5, r * 0.06), 0x3d8b37, 1);
    p.seg(x + 0.2 * r, y - 1.05 * r, x + 0.55 * r, y - 1.2 * r + Math.sin(t * 3) * 0.05 * r);
    const fl = 0.8 + 0.2 * Math.sin(t * 13) * Math.sin(t * 7.3); // candle flicker
    p.fill(0xffe066, 0.25 * fl); p.circle(x, y + 0.05 * r, r * 0.95);
    p.fill(0xffe066, fl);
    p.tri(x - 0.62 * r, y - 0.05 * r, x - 0.18 * r, y - 0.05 * r, x - 0.4 * r, y - 0.5 * r);
    p.tri(x + 0.18 * r, y - 0.05 * r, x + 0.62 * r, y - 0.05 * r, x + 0.4 * r, y - 0.5 * r);
    p.tri(x - 0.1 * r, y + 0.2 * r, x + 0.1 * r, y + 0.2 * r, x, y + 0.02 * r);
    for (let i = 0; i < 5; i++) { // jagged mouth
      const mx = x - 0.6 * r + i * 0.3 * r;
      p.tri(mx, y + 0.35 * r, mx + 0.3 * r, y + 0.35 * r, mx + 0.15 * r, y + (i % 2 ? 0.62 : 0.78) * r);
    }
  }

  function octopus(p, x, y, r, t, a) {
    const col = 0xb05cff;
    const ow = r * OW;
    for (let i = 0; i < 8; i++) { // wiggling tentacles all the way round
      const base = (i * TAU) / 8 + t * 0.25;
      for (let s = 8; s >= 0; s--) {
        const an = base + Math.sin(t * 4 + i + s * 0.5) * 0.3;
        const d = r * (0.7 + s * 0.1);
        const rr = r * (0.24 - s * 0.02);
        const tx = x + Math.cos(an) * d;
        const ty = y + Math.sin(an) * d;
        p.fill(shade(col, 0.55)); p.circle(tx, ty, rr + ow * 0.6);
        p.fill(shade(col, 0.95)); p.circle(tx, ty, rr);
      }
    }
    body(p, x, y, r * 0.98, col, ow);
    p.fill(0xdcb0ff, 0.5); p.ell(x - 0.35 * r, y - 0.55 * r, 0.55 * r, 0.3 * r);
    const blink = t % 4 > 3.85;
    for (const s of [-1, 1]) {
      eye(p, x + s * 0.36 * r, y - 0.05 * r, 0.27 * r, a, blink ? 0.1 : 1);
      p.fill(0xff8fc0, 0.55); p.circle(x + s * 0.62 * r, y + 0.3 * r, 0.12 * r);
    }
    p.line(Math.max(1.5, r * 0.06), 0x4a1c80, 1);
    curve(p, x, y + 0.4 * r, r, -0.18, 0.18, (u) => 0.08 * (1 - (u / 0.18) * (u / 0.18)));
  }

  function cactus(p, x, y, r, t, a) {
    const g = 0x3fa34d;
    const ow = r * OW;
    for (let i = 0; i < 20; i++) { // spines
      const an = (i * TAU) / 20 + Math.sin(t * 2 + i) * 0.03;
      const len = 1.22 + 0.06 * Math.sin(t * 3 + i * 1.7);
      p.line(Math.max(1.5, r * 0.06), 0xf3e9c6, 0.95);
      p.seg(x + Math.cos(an) * r * 0.92, y + Math.sin(an) * r * 0.92, x + Math.cos(an) * r * len, y + Math.sin(an) * r * len);
    }
    body(p, x, y, r, g, ow);
    p.line(Math.max(1.5, r * 0.05), 0x2b7a36, 0.8);
    for (const k of [-0.55, 0, 0.55]) {
      let px = x + k * r;
      let py = y - 0.85 * r;
      for (let i = 1; i <= 8; i++) {
        const ph = -Math.PI / 2 + (Math.PI * i) / 8;
        const nx = x + k * r * Math.cos(ph);
        const ny = y + 0.85 * r * Math.sin(ph);
        p.seg(px, py, nx, ny);
        px = nx;
        py = ny;
      }
    }
    p.fill(0xffffff, 0.2); p.ell(x - 0.3 * r, y - 0.5 * r, 0.5 * r, 0.3 * r);
    for (const s of [-1, 1]) { p.fill(0x14281a); p.ell(x + s * 0.3 * r, y + 0.0 * r, 0.2 * r, 0.3 * r); p.fill(0xffffff); p.circle(x + s * 0.3 * r + Math.cos(a) * 0.03 * r - 0.03 * r, y - 0.06 * r, 0.05 * r); }
    p.fill(0xff8fa3, 0.55); p.circle(x - 0.55 * r, y + 0.22 * r, 0.1 * r); p.circle(x + 0.55 * r, y + 0.22 * r, 0.1 * r);
    const fx = x + Math.sin(t * 2) * 0.05 * r; // flower on top
    const fy = y - 1.0 * r + Math.sin(t * 3) * 0.03 * r;
    for (let i = 0; i < 5; i++) {
      const an = t * 0.8 + (i * TAU) / 5;
      p.fill(0xff5fa2); p.circle(fx + Math.cos(an) * 0.2 * r, fy + Math.sin(an) * 0.2 * r - 0.1 * r, 0.16 * r);
    }
    p.fill(0xffd23f); p.circle(fx, fy - 0.1 * r, 0.12 * r);
  }

  function ufo(p, x, y0, r, t) {
    const y = y0 + Math.sin(t * 3) * r * 0.06;
    p.fill(0xfff59d, 0.1 + 0.07 * Math.sin(t * 8)); // tractor beam
    p.tri(x - 0.55 * r, y + 0.3 * r, x + 0.55 * r, y + 0.3 * r, x + 1.15 * r, y + 1.55 * r);
    p.tri(x - 0.55 * r, y + 0.3 * r, x - 1.15 * r, y + 1.55 * r, x + 1.15 * r, y + 1.55 * r);
    p.fill(0x7dd8ff, 0.55); p.circle(x, y - 0.3 * r, 0.66 * r); // glass dome
    p.fill(0x8fe36b); p.circle(x, y - 0.22 * r, 0.27 * r); // pilot
    p.fill(0x101018); p.ell(x - 0.1 * r, y - 0.22 * r, 0.1 * r, 0.07 * r); p.ell(x + 0.1 * r, y - 0.22 * r, 0.1 * r, 0.07 * r);
    p.fill(0xffffff, 0.45); p.ell(x - 0.25 * r, y - 0.62 * r, 0.3 * r, 0.14 * r);
    p.fill(0x4b5563); p.ell(x, y + 0.2 * r, r * 2.3 + r * 0.1, r * 0.8 + r * 0.1);
    p.fill(0xaab4c2); p.ell(x, y + 0.2 * r, r * 2.3, r * 0.8);
    p.fill(0xdde3ea); p.ell(x, y + 0.08 * r, r * 1.7, r * 0.4);
    for (let i = 0; i < 7; i++) { // spinning rim lights
      const ph = t * 2.5 + (i * TAU) / 7;
      const front = Math.sin(ph) > 0;
      p.fill(hsl(t * 80 + i * 50, 90, 60), front ? 1 : 0.45);
      p.circle(x + Math.cos(ph) * r * 0.98, y + 0.22 * r + Math.sin(ph) * r * 0.2, r * (front ? 0.1 : 0.07));
    }
  }

  function unicorn(p, x, y, r, t, a) {
    const ow = r * OW;
    for (let i = 0; i < 7; i++) { // rainbow mane
      const an = Math.PI * (1.05 + i * 0.13) + Math.sin(t * 3 + i) * 0.06;
      p.fill(shade(hsl(t * 70 + i * 40, 85, 62), 0.7)); p.circle(x + Math.cos(an) * r * 1.0, y + Math.sin(an) * r * 1.0, r * 0.4 + ow * 0.6);
      p.fill(hsl(t * 70 + i * 40, 85, 64)); p.circle(x + Math.cos(an) * r * 1.0, y + Math.sin(an) * r * 1.0, r * 0.4);
    }
    for (const s of [-1, 1]) { // ears
      p.fill(0xd48ab8); p.tri(x + s * 0.7 * r, y - 0.6 * r, x + s * 0.25 * r, y - 0.9 * r, x + s * 0.72 * r, y - 1.2 * r);
      p.fill(0xffc2e2); p.tri(x + s * 0.6 * r, y - 0.7 * r, x + s * 0.35 * r, y - 0.88 * r, x + s * 0.62 * r, y - 1.04 * r);
    }
    body(p, x, y, r * 0.98, 0xfff4fb, ow);
    p.fill(0xd48ab8); p.tri(x - 0.2 * r, y - 0.82 * r, x + 0.2 * r, y - 0.82 * r, x, y - 1.85 * r); // horn
    p.fill(0xffd23f); p.tri(x - 0.16 * r, y - 0.84 * r, x + 0.16 * r, y - 0.84 * r, x, y - 1.8 * r);
    p.line(Math.max(1.5, r * 0.05), 0xff9f1c, 1);
    for (let i = 0; i < 4; i++) { const yy = y - (1.0 + i * 0.2) * r; const w = (0.15 - i * 0.03) * r; p.seg(x - w, yy + 0.08 * r, x + w, yy - 0.04 * r); }
    const blink = t % 3.7 > 3.55;
    for (const s of [-1, 1]) {
      eye(p, x + s * 0.38 * r, y - 0.02 * r, 0.24 * r, a, blink ? 0.1 : 1);
      p.line(Math.max(1.5, r * 0.05), 0x2a2140, 1);
      p.seg(x + s * 0.38 * r + s * 0.2 * r, y - 0.2 * r, x + s * 0.38 * r + s * 0.34 * r, y - 0.32 * r);
      p.fill(0xff8fc0, 0.55); p.circle(x + s * 0.65 * r, y + 0.3 * r, 0.13 * r);
    }
    p.line(Math.max(1.5, r * 0.06), 0xb5568f, 1);
    curve(p, x, y + 0.42 * r, r, -0.2, 0.2, (u) => 0.1 * (1 - (u / 0.2) * (u / 0.2)));
    for (let i = 0; i < 3; i++) { // twinkles
      const k = (t * 0.8 + i / 3) % 1;
      const an = i * 2.3 + t * 0.4;
      p.fill(0xffffff, Math.sin(k * Math.PI));
      p.circle(x + Math.cos(an) * r * 1.5, y + Math.sin(an) * r * 1.3, r * 0.07 + r * 0.08 * Math.sin(k * Math.PI));
    }
  }

  function fire(p, x, y, r, t) {
    const by = y + 0.2 * r;
    for (let i = 0; i < 4; i++) { p.fill(0xff6a1a, (0.035 + 0.012 * Math.sin(t * 7)) ); p.circle(x, y - 0.2 * r, r * (1.0 + i * 0.12)); } // soft glow
    const OFF = [-0.75, -0.4, 0, 0.4, 0.75];
    const H = [0.95, 1.35, 1.8, 1.35, 0.95];
    const layers = [[0xff3b1a, 1], [0xff9a1f, 0.74], [0xffe14d, 0.48], [0xfffbe0, 0.24]];
    for (const [col, s] of layers) {
      p.fill(col);
      p.circle(x, by, r * 0.8 * s);
      for (let i = 0; i < 5; i++) {
        const fl = 0.85 + 0.25 * Math.sin(t * 9 + i * 2.1) + 0.1 * Math.sin(t * 15 + i);
        const sway = Math.sin(t * 6 + i * 1.3) * 0.18 * r * s;
        p.tri(x + OFF[i] * r * s - 0.38 * r * s, by, x + OFF[i] * r * s + 0.38 * r * s, by, x + OFF[i] * r * s * 0.85 + sway, by - H[i] * r * fl * s);
      }
    }
    for (const s of [-1, 1]) { // angry little eyes
      p.fill(0x2a0d05); p.ell(x + s * 0.27 * r, by - 0.08 * r, 0.2 * r, 0.3 * r);
      p.fill(0xffffff); p.circle(x + s * 0.27 * r, by - 0.14 * r, 0.05 * r);
      p.line(Math.max(1.5, r * 0.06), 0x2a0d05, 1);
      p.seg(x + s * 0.12 * r, by - 0.34 * r, x + s * 0.42 * r, by - 0.24 * r);
    }
    for (let i = 0; i < 5; i++) { // rising embers
      const k = (t * 0.55 + i * 0.21) % 1;
      p.fill(i % 2 ? 0xffb02e : 0xff6a1a, 1 - k);
      p.circle(x + Math.sin(t * 3 + i * 2) * r * 0.7, by - r * (0.9 + k * 1.3), r * 0.07 * (1 - k * 0.6));
    }
  }

  function skull(p, x, y, r, t) {
    const bone = 0xf4f1e8;
    const ow = r * OW;
    const shake = Math.sin(t * 40) * (t % 3 < 0.6 ? r * 0.02 : 0);
    x += shake;
    for (let i = 0; i < 4; i++) { p.fill(0x5cff7a, 0.025 + 0.01 * Math.sin(t * 4)); p.circle(x, y, r * (1.0 + i * 0.12)); } // soft ghostly aura
    for (let i = 0; i < 3; i++) { // spirit wisps
      const k = (t * 0.45 + i / 3) % 1;
      p.fill(0x7dffa0, 0.5 * (1 - k)); p.circle(x + (i - 1) * r * 0.7 + Math.sin(t * 3 + i) * r * 0.12, y - r * (1 + k * 0.8), r * 0.12 * (1 - k * 0.5));
    }
    const chat = t % 3 < 0.9 ? Math.abs(Math.sin(t * 14)) * 0.13 * r : 0;
    p.fill(0x8a8576); p.ell(x, y + 0.68 * r + chat, r * 1.15 + 2 * ow * 0.6, r * 0.6 + 2 * ow * 0.6); // jaw
    p.fill(0xe6e2d6); p.ell(x, y + 0.68 * r + chat, r * 1.15, r * 0.6);
    p.line(Math.max(1.5, r * 0.05), 0x8a8576, 1);
    for (let i = -2; i <= 2; i++) p.seg(x + i * 0.2 * r, y + 0.5 * r + chat, x + i * 0.2 * r, y + 0.88 * r + chat);
    body(p, x, y - 0.05 * r, r * 0.95, bone, ow);
    p.line(Math.max(1.5, r * 0.05), 0x8a8576, 0.9); // crack
    p.seg(x + 0.3 * r, y - 0.95 * r, x + 0.22 * r, y - 0.68 * r); p.seg(x + 0.22 * r, y - 0.68 * r, x + 0.36 * r, y - 0.5 * r);
    for (const s of [-1, 1]) {
      p.fill(0x0d0d14); p.circle(x + s * 0.38 * r, y - 0.12 * r, 0.3 * r);
      p.fill(0x5cff7a, 0.65 + 0.3 * Math.sin(t * 9 + s)); p.circle(x + s * 0.38 * r, y - 0.12 * r, 0.11 * r);
    }
    p.fill(0x0d0d14); p.tri(x - 0.1 * r, y + 0.25 * r, x + 0.1 * r, y + 0.25 * r, x, y + 0.02 * r);
  }

  function dragon(p, x, y, r, t, a) {
    const red = 0xd7263d;
    const ow = r * OW;
    const flap = Math.sin(t * 7);
    for (const s of [-1, 1]) { // flapping wings
      const rx = x + s * 0.7 * r;
      const ry = y - 0.1 * r;
      const tipx = x + s * 2.15 * r;
      const tipy = y - 0.55 * r - flap * 0.8 * r;
      const lowx = x + s * 1.7 * r;
      const lowy = y + 0.6 * r - flap * 0.25 * r;
      p.fill(0x7a1626); p.tri(rx, ry, tipx, tipy, lowx, lowy);
      p.fill(0xb52a3f); p.tri(rx, ry + 0.05 * r, x + s * 1.75 * r, tipy + 0.2 * r, x + s * 1.4 * r, lowy - 0.1 * r);
      p.line(Math.max(2, r * 0.07), 0x4a0d19, 1);
      p.seg(rx, ry, tipx, tipy); p.seg(rx, ry, lowx, lowy);
    }
    for (const s of [-1, 1]) { // horns
      p.fill(0xe9dcb8); p.tri(x + s * 0.3 * r, y - 0.8 * r, x + s * 0.62 * r, y - 0.72 * r, x + s * 0.72 * r, y - 1.5 * r);
    }
    body(p, x, y, r * 0.98, red, ow);
    p.fill(0xf2a04a); p.ell(x, y + 0.6 * r, r * 1.3, r * 0.6); // belly scales
    p.line(Math.max(1.5, r * 0.04), 0xc9772a, 0.8);
    for (let i = -2; i <= 2; i++) p.seg(x + i * 0.22 * r, y + 0.4 * r, x + i * 0.22 * r, y + 0.85 * r);
    const blink = t % 4.2 > 4.05;
    for (const s of [-1, 1]) { // yellow slit eyes
      p.fill(0xffd400); p.ell(x + s * 0.4 * r, y - 0.22 * r, 0.42 * r, blink ? 0.06 * r : 0.34 * r);
      if (!blink) { p.fill(0x101018); p.ell(x + s * 0.4 * r + Math.cos(a) * 0.05 * r, y - 0.22 * r, 0.09 * r, 0.3 * r); }
      p.line(Math.max(2, r * 0.06), 0x5a0f1d, 1);
      p.seg(x + s * 0.18 * r, y - 0.5 * r, x + s * 0.62 * r, y - 0.38 * r);
    }
    p.fill(0x5a0f1d); p.circle(x - 0.12 * r, y + 0.18 * r, 0.05 * r); p.circle(x + 0.12 * r, y + 0.18 * r, 0.05 * r); // nostrils
    const breath = t % 2.6 < 0.9; // fire breath in the direction it faces
    for (let i = 0; i < 4; i++) {
      const k = i / 3;
      if (breath) {
        p.fill(i < 2 ? 0xffb02e : 0xff5a1a, 0.9 - k * 0.3);
        p.circle(x + Math.cos(a) * r * (1 + k * 0.8), y + Math.sin(a) * r * (1 + k * 0.8) + Math.sin(t * 20 + i) * r * 0.05, r * (0.12 + k * 0.12));
      }
    }
    for (let i = 0; i < 2; i++) { // nostril smoke
      const k = (t * 0.7 + i * 0.5) % 1;
      p.fill(0xcccccc, 0.45 * (1 - k)); p.circle(x + (i ? 0.12 : -0.12) * r + Math.sin(t * 3 + i) * r * 0.1, y + 0.1 * r - k * r * 0.6, r * (0.05 + 0.08 * k));
    }
  }

  const LIST = [
    { name: 'Random colour', price: 0, draw: classic },
    { name: 'Frog', price: 60, draw: frog },
    { name: 'Pizza', price: 100, draw: pizza },
    { name: 'Alien', price: 150, draw: alien },
    { name: 'Pumpkin', price: 200, draw: pumpkin },
    { name: 'Octopus', price: 250, draw: octopus },
    { name: 'Cactus', price: 300, draw: cactus },
    { name: 'UFO', price: 400, draw: ufo },
    { name: 'Unicorn', price: 500, draw: unicorn },
    { name: 'Fire', price: 650, draw: fire },
    { name: 'Skull', price: 800, draw: skull },
    { name: 'Dragon', price: 1000, draw: dragon },
  ];

  function draw(p, id, x, y, r, t, a, c) {
    const sk = LIST[id] || LIST[0];
    sk.draw(p, x, y, r, t, a || 0, c | 0);
  }

  const api = { LIST, PAL, draw, canvasPen, phaserPen, hsl };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GloopSkins = api;
})(typeof window !== 'undefined' ? window : this);
