// main.js — renderer, the place manager (hub <-> countries), input for desktop + XR, and the one render loop.
import * as THREE from 'three';
import { VRButton } from 'three/addons/webxr/VRButton.js';
import { GUIDE, HUB, COUNTRIES } from './config.js';
import { createHub } from './places/hub.js';
import { createCountry } from './places/country.js';
import { createTransition } from './fx/transition.js';
import { unlockAudio } from './fx/sfx.js';
import { createMusic } from './fx/music.js';
import { createGuide } from './guide/guide.js';
import { createDialogue } from './guide/dialogue.js';
import { createChat } from './ui/chat.js';
import { createLog } from './util/log.js';

const EYE = 1.6;

// ---------------------------------------------------------------- renderer, scene, camera rig
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
document.body.appendChild(renderer.domElement);
document.body.appendChild(VRButton.createButton(renderer, { optionalFeatures: ['hand-tracking'] }));

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.05, 200);
camera.rotation.order = 'YXZ';
camera.position.set(0, EYE, 0);
const rig = new THREE.Group(); // in XR the headset moves the camera inside this rig
rig.add(camera);
scene.add(rig);

scene.add(new THREE.HemisphereLight(0xffffff, 0x8a7f72, 1.7));
const sun = new THREE.DirectionalLight(0xfff4e0, 1.6);
sun.position.set(2, 5, 3);
scene.add(sun);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------------------------------------------------------------- app services
const log = createLog();
const dialogue = createDialogue({ countries: COUNTRIES, hub: HUB, endpoint: GUIDE.llmEndpoint, log });
const transition = createTransition(camera);
const music = createMusic();
let guide = null; // loads in the background; everything works without it

const chat = createChat({
  async onSend(text) {
    log.event('chat_user', { place: current?.id, text });
    const reply = await dialogue.respond(text, current?.id);
    log.event('chat_guide', { place: current?.id, text: reply });
    say(reply);
  },
});

function say(text, opts) {
  music.duck(text.length * 0.062 + 1.5); // same speaking-rate estimate the guide uses
  if (guide) guide.say(text, opts);
  else chat.add('guide', text);
}

// ---------------------------------------------------------------- places
const places = {};
places.hub = createHub({ hub: HUB, countries: COUNTRIES, go: (id) => goTo(id) });
for (const c of Object.values(COUNTRIES)) {
  places[c.id] = createCountry(c, {
    onHome: () => goTo('hub'),
    onHotspot: (cfg, h) => {
      log.event('hotspot', { place: cfg.id, hotspot: h.id });
      if (h.id === 'goal') dialogue.expectGoal();
      say(h.line, { gesture: h.id === 'goal' ? 'index' : undefined });
    },
  });
}
for (const p of Object.values(places)) {
  p.group.visible = false;
  scene.add(p.group);
}
// Preload each country's backdrop so its door shows a live window into it (and entering is instant).
for (const c of Object.values(COUNTRIES)) {
  const place = places[c.id];
  place.prepare().then(() => places.hub.setPreview(c.id, place.texture, place.panoYaw));
}

let current = null;
let busy = false;
const look = { yaw: 0, pitch: 0 };

async function goTo(id, { instant = false } = {}) {
  const next = places[id];
  if (!next || busy || next === current) return;
  busy = true;
  setHover(null);
  const ready = next.prepare(); // start loading media while the transition plays
  if (!instant) await transition.out(next.tint);
  await ready;
  if (current) {
    current.exit?.();
    current.group.visible = false;
    log.event('leave', { place: current.id });
  }
  current = next;
  current.group.visible = true;
  current.enter?.();
  if (started) music.play(id);
  guide?.stop();
  guide?.placeAt(current.guideSpot);
  look.yaw = 0;
  look.pitch = 0;
  document.getElementById('placeName').textContent = current.name;
  document.getElementById('homeBtn').hidden = current.id === 'hub';
  chat.setPlace(current.name);
  if ((location.hash.slice(1) || 'hub') !== id) history.replaceState(null, '', id === 'hub' ? location.pathname + location.search : `#${id}`);
  log.event('enter', { place: id, backdrop: current.backdrop });
  if (!instant) await transition.into();
  busy = false;
  if (started) say(current.greeting, { gesture: 'handup' });
}

window.addEventListener('hashchange', () => goTo(location.hash.slice(1) || 'hub'));

// ---------------------------------------------------------------- picking (shared by mouse and controllers)
const raycaster = new THREE.Raycaster();
let hovered = null;

function findTarget(obj) {
  for (let o = obj; o; o = o.parent) if (o.userData.onSelect) return o;
  return null;
}
function pickRay() {
  const hits = raycaster.intersectObjects(current?.interactives || [], true);
  for (const h of hits) {
    const t = findTarget(h.object);
    if (t) return t;
  }
  return null;
}
function setHover(t) {
  if (hovered === t) return;
  hovered?.userData.hover?.(false);
  hovered = t;
  hovered?.userData.hover?.(true);
  renderer.domElement.style.cursor = t ? 'pointer' : 'grab';
}
function select(t) {
  if (!t || busy || !started) return;
  t.userData.onSelect();
}

// ---------------------------------------------------------------- desktop: drag to look, click to select
const ndc = new THREE.Vector2();
let drag = null;
const el = renderer.domElement;

function rayFromPointer(e) {
  ndc.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
}
el.addEventListener('pointerdown', (e) => {
  drag = { x: e.clientX, y: e.clientY, yaw: look.yaw, pitch: look.pitch, moved: false };
  el.setPointerCapture(e.pointerId);
});
el.addEventListener('pointermove', (e) => {
  if (renderer.xr.isPresenting) return;
  if (drag) {
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.hypot(dx, dy) > 4) drag.moved = true;
    if (drag.moved) {
      look.yaw = drag.yaw + dx * 0.004;
      look.pitch = THREE.MathUtils.clamp(drag.pitch + dy * 0.004, -1.3, 1.3);
      el.style.cursor = 'grabbing';
    }
    return;
  }
  rayFromPointer(e);
  setHover(pickRay());
});
el.addEventListener('pointerup', (e) => {
  if (drag && !drag.moved) {
    rayFromPointer(e);
    select(pickRay());
  }
  drag = null;
  el.style.cursor = hovered ? 'pointer' : 'grab';
});

const keys = new Set();
window.addEventListener('keydown', (e) => {
  keys.add(e.key.toLowerCase());
  if (e.key === 'Escape' || e.key.toLowerCase() === 'h') goTo('hub');
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

// ---------------------------------------------------------------- XR: controller rays (hands pinch = select too)
const tmpQ = new THREE.Quaternion();
const controllers = [0, 1].map((i) => {
  const c = renderer.xr.getController(i);
  const line = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]),
    new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6 }),
  );
  line.scale.z = 6;
  c.add(line);
  c.userData.line = line;
  c.addEventListener('selectstart', () => select(rayFromController(c)));
  rig.add(c);
  return c;
});
function rayFromController(c) {
  raycaster.ray.origin.setFromMatrixPosition(c.matrixWorld);
  raycaster.ray.direction.set(0, 0, -1).applyQuaternion(c.getWorldQuaternion(tmpQ));
  return pickRay();
}

renderer.xr.addEventListener('sessionstart', () => {
  log.event('xr_start');
  guide?.unlock();
  if (current) say(current.greeting, { gesture: 'handup' });
});
renderer.xr.addEventListener('sessionend', () => {
  log.event('xr_end');
  camera.position.set(0, EYE, 0);
});

// ---------------------------------------------------------------- top bar + start screen
document.getElementById('homeBtn').addEventListener('click', () => goTo('hub'));
document.getElementById('logBtn').addEventListener('click', () => log.download());
const muteBtn = document.getElementById('muteBtn');
let muted = false;
muteBtn.addEventListener('click', () => {
  muted = !muted;
  guide?.setMuted(muted);
  music.setMuted(muted);
  muteBtn.textContent = muted ? '🔇' : '🔊';
});

let started = false;
document.getElementById('startBtn').addEventListener('click', () => {
  started = true;
  unlockAudio();
  guide?.unlock();
  document.getElementById('start').hidden = true;
  log.event('start');
  current?.enter?.();
  if (current) music.play(current.id);
  if (current) say(current.greeting, { gesture: 'handup' });
});

// ---------------------------------------------------------------- boot
const initial = places[location.hash.slice(1)] ? location.hash.slice(1) : 'hub';
goTo(initial, { instant: true });

createGuide({ scene, camera, renderer, config: GUIDE, onSay: (text) => chat.add('guide', text) }).then((g) => {
  guide = g;
  if (current) guide.placeAt(current.guideSpot);
  document.getElementById('startBtn').textContent = 'Enter';
  log.event('guide_ready', { avatar: g.available });
});

// ---------------------------------------------------------------- loop
const timer = new THREE.Timer();
renderer.setAnimationLoop((time) => {
  timer.update(time);
  const dt = Math.min(timer.getDelta(), 0.1);
  const t = timer.getElapsed();

  if (!renderer.xr.isPresenting) {
    const turn = 1.6 * dt;
    if (keys.has('arrowleft') || keys.has('a')) look.yaw += turn;
    if (keys.has('arrowright') || keys.has('d')) look.yaw -= turn;
    if (keys.has('arrowup') || keys.has('w')) look.pitch = Math.min(1.3, look.pitch + turn);
    if (keys.has('arrowdown') || keys.has('s')) look.pitch = Math.max(-1.3, look.pitch - turn);
    camera.rotation.set(look.pitch, look.yaw, 0);
  } else {
    let hit = null;
    for (const c of controllers) hit ||= rayFromController(c);
    setHover(hit);
  }

  current?.update?.(dt, t);
  guide?.update(dt);
  transition.update(dt);
  renderer.render(scene, camera);
});

// handy in the console while building: window.app.goTo('spain')
window.app = { goTo, places, log, dialogue, music, get guide() { return guide; } };
