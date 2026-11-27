// country.js — one generic "place" built entirely from a config entry (src/config.js).
// The user stands still at the centre (a 360 backdrop only looks right from where it was captured);
// the guide stands ~2 m ahead-right; glowing hotspots anchor the coaching topics to directions in the scene.
import * as THREE from 'three';
import { loadPanorama, exists } from './panorama.js';
import { createPanel } from '../ui/panel.js';

const PANO_RADIUS = 40;
const HOTSPOT_DIST = 3.2;
const EYE = 1.6;

export function dirFrom(yawDeg, pitchDeg = 0) {
  const y = THREE.MathUtils.degToRad(yawDeg), p = THREE.MathUtils.degToRad(pitchDeg);
  return new THREE.Vector3(Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p));
}

export function createCountry(cfg, { onHotspot, onHome }) {
  const group = new THREE.Group();
  group.name = `country-${cfg.id}`;
  const interactives = [];
  const hotspots = [];

  // ---- 360 backdrop (texture assigned in prepare())
  const panoGeo = new THREE.SphereGeometry(PANO_RADIUS, 64, 32);
  panoGeo.scale(-1, 1, 1);
  const panoMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const pano = new THREE.Mesh(panoGeo, panoMat);
  pano.position.y = EYE; // capture height = eye height, so the horizon sits where the eye expects it
  pano.rotation.y = -Math.PI / 2 + THREE.MathUtils.degToRad(cfg.panoYaw || 0); // image centre straight ahead
  group.add(pano);

  // ---- hotspots
  for (const h of cfg.hotspots) {
    const root = new THREE.Group();
    const color = new THREE.Color(cfg.palette.accent).lerp(new THREE.Color('#ffffff'), 0.25);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.075, 24, 12), new THREE.MeshBasicMaterial({ color, toneMapped: false }));
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.12, 0.15, 40),
      new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }),
    );
    const hit = new THREE.Mesh(new THREE.CircleGeometry(0.28, 16), new THREE.MeshBasicMaterial({ visible: false }));
    const label = createPanel({ width: 0.8, height: 0.17 });
    label.draw([{ text: h.label, size: 0.5, weight: 700 }]);
    label.mesh.position.y = -0.3;
    root.add(orb, ring, hit, label.mesh);
    root.position.copy(dirFrom(h.yaw, h.pitch).multiplyScalar(HOTSPOT_DIST)).add(new THREE.Vector3(0, EYE, 0));
    root.lookAt(0, EYE, 0);
    root.userData.onSelect = () => {
      root.userData.visited = true;
      orb.material.color.set('#9ca3af');
      onHotspot(cfg, h);
    };
    root.userData.hover = (on) => root.scale.setScalar(on ? 1.25 : 1);
    root.userData.ring = ring;
    root.userData.phase = Math.random() * 6;
    group.add(root);
    interactives.push(root);
    hotspots.push(root);
  }

  // ---- "back to the portal" button, low on the left (for VR; desktop also has the top bar)
  const home = createPanel({ width: 0.44, height: 0.12 });
  home.draw([{ text: '⟲  Back to the portal', size: 0.38, weight: 700 }]);
  home.mesh.position.copy(dirFrom(-30, -40).multiplyScalar(1.5)).add(new THREE.Vector3(0, EYE, 0));
  home.mesh.lookAt(0, EYE, 0);
  home.mesh.userData.onSelect = onHome;
  home.mesh.userData.hover = (on) => home.mesh.scale.setScalar(on ? 1.1 : 1);
  group.add(home.mesh);
  interactives.push(home.mesh);

  // ---- media state
  let media = null;
  let loading = null;
  let ambient = null;

  function prepare() {
    loading ||= (async () => {
      media = await loadPanorama(cfg);
      panoMat.map = media.texture;
      panoMat.needsUpdate = true;
      console.info(`[${cfg.id}] backdrop: ${media.source}`);
      if (cfg.ambient && (await exists(cfg.ambient))) {
        ambient = new Audio(cfg.ambient);
        ambient.loop = true;
        ambient.volume = 0.45;
      }
    })();
    return loading;
  }

  return {
    id: cfg.id,
    name: `${cfg.name} · ${cfg.city}`,
    greeting: cfg.greeting,
    tint: cfg.tint,
    group,
    interactives,
    guideSpot: { yaw: 20, dist: 2.2 },
    prepare,
    get backdrop() { return media?.source; },
    get texture() { return media?.texture; }, // shared with the hub's portal preview (one GPU copy)
    panoYaw: cfg.panoYaw || 0,
    enter() {
      media?.video?.play().catch(() => {});
      ambient?.play().catch(() => {});
    },
    exit() {
      media?.video?.pause();
      ambient?.pause();
    },
    update(dt, t) {
      for (const h of hotspots) {
        const s = 1 + 0.12 * Math.sin(t * 2.2 + h.userData.phase);
        h.userData.ring.scale.setScalar(h.userData.visited ? 1 : s);
      }
    },
  };
}
