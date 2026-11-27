// transition.js — the "teleport": light streaks rush past, the view washes out to the destination's
// colour, the scene swaps, and the new place fades in. Everything is parented to the camera, so it
// works the same on desktop and in a headset (no DOM overlay, no forced camera motion = no motion sickness).
import * as THREE from 'three';
import { whoosh } from './sfx.js';

const N = 220;
const DEPTH = 30;

export function createTransition(camera) {
  const fadeMat = new THREE.MeshBasicMaterial({
    color: 0xffffff, transparent: true, opacity: 0, side: THREE.BackSide,
    depthTest: false, depthWrite: false, toneMapped: false,
  });
  const fade = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 8), fadeMat);
  fade.renderOrder = 1000;
  fade.visible = false;
  fade.frustumCulled = false;
  camera.add(fade);

  const pos = new Float32Array(N * 6);
  const len = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 0.6 + Math.random() * 2.2;
    const z = -Math.random() * DEPTH;
    len[i] = 0.5 + Math.random() * 2.5;
    pos.set([Math.cos(a) * r, Math.sin(a) * r, z, Math.cos(a) * r, Math.sin(a) * r, z - len[i]], i * 6);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const streakMat = new THREE.LineBasicMaterial({
    color: 0xffffff, transparent: true, opacity: 0, depthTest: false, depthWrite: false,
    blending: THREE.AdditiveBlending, toneMapped: false,
  });
  const streaks = new THREE.LineSegments(geo, streakMat);
  streaks.renderOrder = 999;
  streaks.frustumCulled = false;
  streaks.visible = false;
  camera.add(streaks);

  let anim = null;
  const smooth = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };

  function out(color = '#ffffff') {
    fadeMat.color.set(color);
    streakMat.color.set(color).lerp(new THREE.Color('#ffffff'), 0.4);
    fade.visible = streaks.visible = true;
    whoosh(1.7);
    return new Promise((resolve) => { anim = { phase: 'out', t: 0, dur: 1.0, resolve }; });
  }

  function into() {
    return new Promise((resolve) => { anim = { phase: 'in', t: 0, dur: 0.9, resolve }; });
  }

  function update(dt) {
    if (!anim) return;
    anim.t += dt;
    const k = Math.min(anim.t / anim.dur, 1);
    let speed;
    if (anim.phase === 'out') {
      speed = 6 + 55 * k * k;
      streakMat.opacity = Math.min(1, k * 1.5);
      fadeMat.opacity = smooth(0.45, 1, k);
    } else {
      speed = 55 * (1 - k);
      streakMat.opacity = 1 - k;
      fadeMat.opacity = 1 - smooth(0, 0.75, k);
    }
    for (let i = 0; i < N; i++) {
      let z = pos[i * 6 + 2] + speed * dt;
      if (z > 1) z -= DEPTH + 1;
      pos[i * 6 + 2] = z;
      pos[i * 6 + 5] = z - len[i] * (1 + speed * 0.04);
    }
    geo.attributes.position.needsUpdate = true;
    if (k >= 1) {
      const { resolve, phase } = anim;
      anim = null;
      if (phase === 'in') fade.visible = streaks.visible = false;
      resolve();
    }
  }

  return { out, into, update, get busy() { return !!anim; } };
}
