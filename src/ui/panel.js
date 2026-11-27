// panel.js — text on a plane (canvas texture). Used for portal labels, hotspot labels and the VR subtitle.
// Works identically on desktop and in a headset, unlike DOM overlays.
import * as THREE from 'three';

export function createPanel({
  width = 1, height = 0.3, px = 1024,
  bg = 'rgba(15, 23, 42, 0.82)', radius = 0.18, depthTest = true,
} = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = px;
  canvas.height = Math.round((px * height) / width);
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest, depthWrite: false, toneMapped: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);

  // blocks: [{ text, size (fraction of canvas height), weight, color }]
  function draw(blocks) {
    const W = canvas.width, H = canvas.height, pad = H * 0.12;
    ctx.clearRect(0, 0, W, H);
    if (bg) {
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.roundRect(0, 0, W, H, Math.min(W, H) * radius);
      ctx.fill();
    }
    const laid = [];
    for (const b of blocks) {
      const fs = Math.round(H * (b.size || 0.3));
      ctx.font = `${b.weight || 600} ${fs}px system-ui, -apple-system, "Segoe UI", sans-serif`;
      for (const line of wrap(ctx, b.text, W - pad * 2)) laid.push({ line, fs, font: ctx.font, color: b.color || '#f8fafc' });
    }
    const total = laid.reduce((s, l) => s + l.fs * 1.22, 0);
    let y = (H - total) / 2;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (const l of laid) {
      ctx.font = l.font;
      ctx.fillStyle = l.color;
      ctx.fillText(l.line, W / 2, y + l.fs * 0.1);
      y += l.fs * 1.22;
    }
    tex.needsUpdate = true;
  }

  return { mesh, draw };
}

function wrap(ctx, text, maxW) {
  const out = [];
  for (const para of String(text).split('\n')) {
    let line = '';
    for (const word of para.split(/\s+/)) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxW && line) {
        out.push(line);
        line = word;
      } else line = test;
    }
    out.push(line);
  }
  return out;
}
