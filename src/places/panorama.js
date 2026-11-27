// panorama.js — what surrounds the user in a country: a 360° video, a 360° image, or (until those exist)
// a painted placeholder. Swap the backdrop by dropping a file into assets/panoramas/ — no code changes.
// Later the same slot can hold a Gaussian splat (Spark renderer) without touching the rest of the app.
import * as THREE from 'three';

export async function loadPanorama(cfg) {
  for (const url of cfg.media || []) {
    if (!(await exists(url))) continue;
    try {
      if (/\.(mp4|webm|mov)$/i.test(url)) {
        const video = document.createElement('video');
        Object.assign(video, { src: url, loop: true, muted: true, playsInline: true, crossOrigin: 'anonymous', preload: 'auto' });
        await new Promise((ok, fail) => {
          video.addEventListener('loadeddata', ok, { once: true });
          video.addEventListener('error', fail, { once: true });
        });
        const texture = new THREE.VideoTexture(video);
        texture.colorSpace = THREE.SRGBColorSpace;
        return { texture, video, source: url };
      }
      const texture = await new THREE.TextureLoader().loadAsync(url);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 8;
      return { texture, source: url };
    } catch (e) {
      console.warn(`[panorama] could not load ${url}`, e);
    }
  }
  return { texture: placeholderTexture(cfg), source: 'placeholder' };
}

export async function exists(url) {
  try {
    const r = await fetch(url, { method: 'HEAD', cache: 'no-store' });
    return r.ok;
  } catch {
    return false;
  }
}

// ------------------------------------------------------------------ placeholder painter
// Equirectangular canvas: x = longitude (u = 0.5 straight ahead after the sphere's rotation), y = latitude.
function placeholderTexture(cfg) {
  const W = 4096, H = 2048, HZ = H / 2;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const p = cfg.palette;
  const rnd = seeded(cfg.id);

  // sky
  let g = ctx.createLinearGradient(0, 0, 0, HZ);
  g.addColorStop(0, p.skyTop);
  g.addColorStop(1, p.skyHorizon);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, HZ);
  // a few soft clouds
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  for (let i = 0; i < 14; i++) {
    const x = rnd() * W, y = HZ * (0.25 + rnd() * 0.45), w = 120 + rnd() * 260;
    for (let k = 0; k < 4; k++) {
      ctx.beginPath();
      ctx.ellipse(x + k * w * 0.3, y + (k % 2) * 8, w * 0.35, w * 0.1, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // ground
  g = ctx.createLinearGradient(0, HZ, 0, H);
  g.addColorStop(0, p.groundFar);
  g.addColorStop(0.35, p.ground);
  g.addColorStop(1, shade(p.ground, -0.25));
  ctx.fillStyle = g;
  ctx.fillRect(0, HZ, W, H - HZ);
  // paving rows: closer together near the horizon, like perspective
  ctx.strokeStyle = 'rgba(0,0,0,0.10)';
  ctx.lineWidth = 2;
  for (let i = 1; i < 40; i++) {
    const y = HZ + (H - HZ) * Math.pow(i / 40, 1.8);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }

  // skyline (degrees above horizon -> pixels)
  const deg = (d) => (d / 180) * H;
  const SKY = { china: chinaSkyline, spain: spainSkyline, nigeria: nigeriaSkyline }[cfg.style] || genericSkyline;
  SKY(ctx, { W, HZ, deg, p, rnd });

  // labels: front (u = 0.5) and back (u = 0 / 1)
  for (const u of [0.5, 0, 1]) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(15,23,42,0.55)';
    ctx.beginPath();
    ctx.roundRect(u * W - 300, HZ + 300, 600, 96, 20);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = '700 36px system-ui, sans-serif';
    ctx.fillText(`${cfg.name.toUpperCase()} · ${cfg.city}`, u * W, HZ + 343);
    ctx.font = '500 18px system-ui, sans-serif';
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(`placeholder 360° — drop assets/panoramas/${cfg.id}.jpg or .mp4`, u * W, HZ + 376);
    ctx.restore();
  }

  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function block(ctx, x, w, h, HZ, color, windowColor, rnd, rows = 0) {
  ctx.fillStyle = color;
  ctx.fillRect(x, HZ - h, w, h);
  if (!rows || !windowColor) return;
  ctx.fillStyle = windowColor;
  const cols = Math.max(2, Math.floor(w / 26));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (rnd() < 0.15) continue;
      const wx = x + (c + 0.3) * (w / cols), wy = HZ - h + (r + 0.35) * (h / rows);
      ctx.fillRect(wx, wy, (w / cols) * 0.4, (h / rows) * 0.45);
    }
  }
}

function chinaSkyline(ctx, { W, HZ, deg, p, rnd }) {
  // far towers
  for (let x = 0; x < W; ) {
    const w = 50 + rnd() * 110, h = deg(10 + rnd() * 24);
    block(ctx, x, w, h, HZ, shade(p.buildings[Math.floor(rnd() * 4)], 0.15), shade(p.window, -0.1), rnd, Math.floor(h / 22));
    if (rnd() < 0.2) { // spire
      ctx.fillStyle = p.buildings[2];
      ctx.fillRect(x + w / 2 - 3, HZ - h - deg(4), 6, deg(4));
    }
    x += w + rnd() * 40;
  }
  // near traditional pavilions with upturned eaves
  for (const u of [0.18, 0.42, 0.72]) pavilion(ctx, u * W, HZ, deg(9), deg(11), p.accent, '#3a3f45');
}

function pavilion(ctx, cx, HZ, h, w, wall, roof) {
  ctx.fillStyle = wall;
  ctx.fillRect(cx - w * 0.35, HZ - h * 0.55, w * 0.7, h * 0.55);
  for (let tier = 0; tier < 2; tier++) {
    const y = HZ - h * (0.55 + tier * 0.28), rw = w * (1 - tier * 0.3);
    ctx.fillStyle = roof;
    ctx.beginPath();
    ctx.moveTo(cx - rw / 2 - 18, y - 14);
    ctx.quadraticCurveTo(cx - rw / 2, y, cx - rw * 0.3, y - h * 0.12);
    ctx.lineTo(cx + rw * 0.3, y - h * 0.12);
    ctx.quadraticCurveTo(cx + rw / 2, y, cx + rw / 2 + 18, y - 14);
    ctx.lineTo(cx + rw * 0.25, y - h * 0.24);
    ctx.lineTo(cx - rw * 0.25, y - h * 0.24);
    ctx.closePath();
    ctx.fill();
    if (tier === 0) { ctx.fillStyle = wall; ctx.fillRect(cx - rw * 0.22, y - h * 0.24 - h * 0.12, rw * 0.44, h * 0.12); }
  }
}

function spainSkyline(ctx, { W, HZ, deg, p, rnd }) {
  for (let x = 0; x < W; ) {
    const w = 140 + rnd() * 160, h = deg(14 + rnd() * 7);
    const color = p.buildings[Math.floor(rnd() * 4)];
    block(ctx, x, w, h, HZ, color, null, rnd);
    // shuttered windows + balconies, 4 floors
    for (let f = 0; f < 4; f++) {
      const y = HZ - h + (f + 0.25) * (h / 4.2);
      for (let wx = x + 18; wx < x + w - 30; wx += 46) {
        ctx.fillStyle = shade(p.accent, 0.1);
        ctx.fillRect(wx, y, 20, h / 4.2 * 0.55);
        if (f > 0) { ctx.fillStyle = '#2b2522'; ctx.fillRect(wx - 6, y + h / 4.2 * 0.55, 32, 4); }
      }
    }
    // arcade at street level
    ctx.fillStyle = shade(color, -0.3);
    for (let ax = x + 12; ax < x + w - 40; ax += 52) {
      ctx.beginPath();
      ctx.arc(ax + 20, HZ - 34, 20, Math.PI, 0);
      ctx.lineTo(ax + 40, HZ);
      ctx.lineTo(ax, HZ);
      ctx.fill();
    }
    ctx.fillStyle = shade(color, -0.2);
    ctx.fillRect(x, HZ - h - 8, w, 8); // cornice
    x += w + 4;
  }
  // bell tower (Giralda-ish)
  const cx = 0.6 * 4096, tw = 90;
  ctx.fillStyle = p.buildings[1];
  ctx.fillRect(cx - tw / 2, HZ - deg(38), tw, deg(38));
  ctx.fillStyle = p.buildings[3];
  ctx.fillRect(cx - tw * 0.35, HZ - deg(45), tw * 0.7, deg(7));
  ctx.beginPath();
  ctx.moveTo(cx - tw * 0.2, HZ - deg(45));
  ctx.lineTo(cx, HZ - deg(50));
  ctx.lineTo(cx + tw * 0.2, HZ - deg(45));
  ctx.fill();
  // orange trees
  for (let i = 0; i < 10; i++) tree(ctx, rnd() * 4096, HZ + 10, 40 + rnd() * 20, '#3f6b2f', '#f0902a', rnd);
}

function nigeriaSkyline(ctx, { W, HZ, deg, p, rnd }) {
  for (let x = 0; x < W; ) {
    const w = 120 + rnd() * 200, h = deg(8 + rnd() * 18);
    const color = p.buildings[Math.floor(rnd() * 4)];
    block(ctx, x, w, h, HZ, color, p.window, rnd, Math.floor(h / 30));
    if (rnd() < 0.5) { // breeze-block screen
      ctx.fillStyle = shade(color, -0.25);
      for (let by = HZ - h + 10; by < HZ - 10; by += 18) for (let bx = x + 8; bx < x + w * 0.45; bx += 18) {
        ctx.beginPath(); ctx.arc(bx, by, 5, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.fillStyle = '#3b2b22';
    ctx.fillRect(x - 10, HZ - h - 10, w + 20, 10); // cantilevered roof
    x += w + rnd() * 60;
  }
  for (let i = 0; i < 18; i++) palm(ctx, rnd() * 4096, HZ + 6, deg(12 + rnd() * 10), rnd);
}

function genericSkyline(ctx, { W, HZ, deg, p, rnd }) {
  for (let x = 0; x < W; ) {
    const w = 80 + rnd() * 160, h = deg(8 + rnd() * 18);
    block(ctx, x, w, h, HZ, p.buildings[Math.floor(rnd() * p.buildings.length)], p.window, rnd, 4);
    x += w + rnd() * 30;
  }
}

function tree(ctx, x, base, r, leaf, fruit, rnd) {
  ctx.fillStyle = '#4a3326';
  ctx.fillRect(x - 4, base - r * 1.6, 8, r * 1.6);
  ctx.fillStyle = leaf;
  ctx.beginPath(); ctx.arc(x, base - r * 1.8, r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = fruit;
  for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.arc(x + (rnd() - 0.5) * r * 1.4, base - r * 1.8 + (rnd() - 0.5) * r * 1.2, 4, 0, Math.PI * 2); ctx.fill(); }
}

function palm(ctx, x, base, h, rnd) {
  ctx.strokeStyle = '#5b4636';
  ctx.lineWidth = 9;
  const lean = (rnd() - 0.5) * 40;
  ctx.beginPath(); ctx.moveTo(x, base); ctx.quadraticCurveTo(x + lean * 0.3, base - h * 0.5, x + lean, base - h); ctx.stroke();
  ctx.strokeStyle = '#2f6e3a';
  ctx.lineWidth = 7;
  const tx = x + lean, ty = base - h;
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2, L = 70 + rnd() * 30;
    ctx.beginPath(); ctx.moveTo(tx, ty);
    ctx.quadraticCurveTo(tx + Math.cos(a) * L * 0.6, ty - 30, tx + Math.cos(a) * L, ty + Math.abs(Math.sin(a)) * 30 + 10);
    ctx.stroke();
  }
}

function shade(hex, amt) {
  const c = new THREE.Color(hex);
  return amt >= 0 ? `#${c.lerp(new THREE.Color('#ffffff'), amt).getHexString()}` : `#${c.lerp(new THREE.Color('#000000'), -amt).getHexString()}`;
}

function seeded(str) {
  let h = 2166136261;
  for (const ch of str) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}
