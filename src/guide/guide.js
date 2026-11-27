// guide.js — the embodied guide. TalkingHead in avatarOnly mode (our scene, our render loop), as in XRPhysics.
// Voice: browser Web Speech for now; lip-sync from estimated word timings. Swap in HeadTTS / a cloud TTS later
// by replacing speak() only. If the avatar can't load, the guide degrades to voice + subtitles.
import * as THREE from 'three';
import { createPanel } from '../ui/panel.js';
import { dirFrom } from '../places/country.js';

const MS_PER_CHAR = 62;

export async function createGuide({ scene, camera, renderer, config, onSay }) {
  const subtitleEl = document.getElementById('subtitle');
  let subtitleTimer = 0;

  // VR subtitle: a panel floating beside the guide (DOM overlays don't exist inside a headset).
  const vrSub = createPanel({ width: 1.3, height: 0.36 });
  vrSub.mesh.visible = false;
  scene.add(vrSub.mesh);

  // soft contact shadow so the avatar "stands" on a photo backdrop instead of floating in front of it
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.45, 32),
    new THREE.MeshBasicMaterial({ map: radialShadow(), transparent: true, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.005;
  scene.add(shadow);

  let head = null;
  let ear = null;
  try {
    const { TalkingHead } = await import('talkinghead');
    head = new TalkingHead(document.createElement('div'), {
      avatarOnly: true,
      avatarOnlyScene: scene,
      avatarOnlyCamera: camera,
      lipsyncModules: ['en'],
      lipsyncLang: 'en',
      avatarMood: 'happy',
    });
    await head.showAvatar({ url: config.avatar, body: config.body, avatarMood: 'happy', lipsyncLang: 'en' });
    // Eye contact: an Object3D that follows the camera (the Vector3 branch of speakTo is buggy).
    ear = new THREE.Object3D();
    scene.add(ear);
    head.speakTo = ear;
  } catch (e) {
    console.warn('[guide] avatar unavailable; continuing with voice + subtitles only', e);
    head = null;
    shadow.visible = false;
  }

  const synth = window.speechSynthesis;
  let voice = null;
  const pickVoice = () => {
    const vs = synth?.getVoices() || [];
    voice = vs.find((v) => /^en(-|_)/i.test(v.lang) && /Samantha|Google US|Female|Zira|Aria|Jenny/i.test(v.name)) ||
      vs.find((v) => /^en/i.test(v.lang)) || null;
  };
  pickVoice();
  synth?.addEventListener?.('voiceschanged', pickVoice);

  function lipSync(text) {
    if (!head) return;
    const words = text.split(/\s+/).filter(Boolean);
    const wtimes = [], wdurations = [];
    let t = 0;
    for (const w of words) {
      const d = Math.max(140, w.replace(/[^\p{L}\p{N}]/gu, '').length * MS_PER_CHAR);
      wtimes.push(t);
      wdurations.push(d);
      t += d + (/[.,!?…:]$/.test(w) ? 220 : 60);
    }
    const sr = head.audioCtx.sampleRate;
    const silent = head.audioCtx.createBuffer(1, Math.ceil((sr * (t + 200)) / 1000), sr);
    head.stopSpeaking();
    head.speakAudio({ audio: silent, words, wtimes, wdurations }, { lipsyncLang: 'en' });
  }

  function showSubtitle(text, seconds) {
    subtitleEl.textContent = text;
    subtitleEl.hidden = false;
    clearTimeout(subtitleTimer);
    subtitleTimer = setTimeout(() => { subtitleEl.hidden = true; vrSub.mesh.visible = false; }, seconds * 1000);
    vrSub.draw([{ text, size: 0.13, weight: 600 }]);
    vrSub.mesh.visible = renderer.xr.isPresenting;
  }

  let muted = false;

  function say(text, { gesture } = {}) {
    if (!text) return;
    const seconds = Math.max(4, (text.length * MS_PER_CHAR) / 1000 + 2.5);
    showSubtitle(text, seconds);
    onSay?.(text);
    if (head && gesture) head.playGesture(gesture, 2.5);
    if (synth && voice && !muted) {
      synth.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.voice = voice;
      u.rate = 1.0;
      let started = false;
      const go = () => { if (!started) { started = true; lipSync(text); } };
      u.onstart = go;
      setTimeout(go, 700); // some browsers never fire onstart
      synth.speak(u);
    } else {
      lipSync(text);
    }
  }

  // Place the guide at { yaw, dist } around the user, facing them.
  function placeAt(spot) {
    const p = dirFrom(spot.yaw).multiplyScalar(spot.dist);
    if (head) {
      head.armature.position.set(p.x, 0, p.z);
      head.armature.rotation.y = Math.atan2(-p.x, -p.z);
    }
    shadow.position.set(p.x, 0.005, p.z);
    // subtitle panel: just beside the guide's head, toward the centre of view
    const side = dirFrom(spot.yaw - 22).multiplyScalar(spot.dist - 0.2);
    vrSub.mesh.position.set(side.x, 1.95, side.z);
    vrSub.mesh.lookAt(0, 1.6, 0);
  }

  return {
    available: !!head,
    say,
    placeAt,
    stop() { synth?.cancel(); head?.stopSpeaking(); },
    setMuted(m) { muted = m; if (m) synth?.cancel(); },
    unlock() { head?.audioCtx.resume(); },
    update(dt) {
      if (!head) return;
      camera.getWorldPosition(ear.position);
      head.animate(dt * 1000);
      if (!renderer.xr.isPresenting) vrSub.mesh.visible = false;
    },
  };
}

function radialShadow() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(0,0,0,0.45)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
