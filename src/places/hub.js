// hub.js — the arrival room: a calm, light, low-poly space with one door per country.
// Loads instantly (no downloads), so first impressions never wait on a heavy scene.
import * as THREE from 'three';
import { createPanel } from '../ui/panel.js';

const PORTAL_W = 1.5;
const PORTAL_H = 2.5;
const RADIUS = 5;
const SPREAD = THREE.MathUtils.degToRad(30);

export function createHub({ hub, countries, go }) {
  const group = new THREE.Group();
  const interactives = [];
  const portalMats = {};

  // ---- sky: dusk gradient
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(60, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        top: { value: new THREE.Color('#14204a') },
        mid: { value: new THREE.Color('#5a6fb0') },
        bottom: { value: new THREE.Color('#f5c29a') },
      },
      vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 bottom; varying vec3 vDir;
        void main(){ float h = vDir.y;
          vec3 c = h > 0.0 ? mix(mix(bottom, mid, smoothstep(0.0, 0.25, h)), top, smoothstep(0.25, 0.9, h)) : bottom * 0.55;
          gl_FragColor = vec4(c, 1.0); }`,
    }),
  );
  group.add(sky);

  // ---- floor: soft stone disc with rings and three light paths toward the doors
  const floorTex = canvasTexture(1024, (ctx, s) => {
    const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, '#f1ece4');
    g.addColorStop(0.7, '#d8d0c4');
    g.addColorStop(1, '#a99f92');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    ctx.strokeStyle = 'rgba(80, 70, 60, 0.18)';
    for (let r = 40; r < s / 2; r += 52) {
      ctx.lineWidth = r % 104 < 52 ? 2 : 1;
      ctx.beginPath();
      ctx.arc(s / 2, s / 2, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  });
  const floor = new THREE.Mesh(new THREE.CircleGeometry(9, 64), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.9 }));
  floor.rotation.x = -Math.PI / 2;
  group.add(floor);

  // ---- a ring of slim columns gives scale without walls
  const colMat = new THREE.MeshStandardMaterial({ color: '#eae4da', roughness: 0.8 });
  const colGeo = new THREE.CylinderGeometry(0.12, 0.14, 4, 12);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    if (Math.abs(Math.atan2(Math.sin(a), -Math.cos(a))) < SPREAD * 1.6) continue; // keep the view to the doors open
    const c = new THREE.Mesh(colGeo, colMat);
    c.position.set(Math.sin(a) * 8.2, 2, -Math.cos(a) * 8.2);
    group.add(c);
  }

  // ---- title
  const title = createPanel({ width: 3.2, height: 0.55, bg: null });
  title.draw([
    { text: hub.goalPrompt, size: 0.5, weight: 700, color: '#ffffff' },
    { text: 'Step through a door', size: 0.22, weight: 500, color: '#e2e8f0' },
  ]);
  title.mesh.position.set(0, 3.55, -RADIUS - 0.3);
  group.add(title.mesh);

  // ---- portals
  const list = Object.values(countries);
  list.forEach((c, i) => {
    const a = (i - (list.length - 1) / 2) * SPREAD;
    const portal = makePortal(c);
    portal.position.set(Math.sin(a) * RADIUS, 0, -Math.cos(a) * RADIUS);
    portal.lookAt(0, 0, 0);
    group.add(portal);
    interactives.push(portal);
  });

  function makePortal(c) {
    const root = new THREE.Group();
    root.name = `portal-${c.id}`;
    const frameMat = new THREE.MeshStandardMaterial({ color: c.portal[0], roughness: 0.5, emissive: c.portal[0], emissiveIntensity: 0.15 });
    const t = 0.14;
    const postGeo = new THREE.BoxGeometry(t, PORTAL_H + t, t);
    for (const sx of [-1, 1]) {
      const post = new THREE.Mesh(postGeo, frameMat);
      post.position.set(sx * (PORTAL_W / 2 + t / 2), (PORTAL_H + t) / 2, 0);
      root.add(post);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(PORTAL_W + t * 3, t * 1.4, t * 1.6), frameMat);
    lintel.position.y = PORTAL_H + t * 0.7;
    root.add(lintel);

    // The "window": a view into the country's own panorama (set via setPreview once it has loaded).
    // Each door shows ~80° of the scene around its landmark. Moving your head (VR) shifts the view a little,
    // as if looking through a real opening. Until the texture arrives, it shows a swirl in the country's colours.
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        time: { value: Math.random() * 10 },
        c1: { value: new THREE.Color(c.portal[0]) },
        c2: { value: new THREE.Color(c.portal[1]) },
        hover: { value: 0 },
        map: { value: null },
        hasMap: { value: 0 },
        yawOffset: { value: 0 },
        toLocal: { value: new THREE.Matrix3() },
      },
      vertexShader: `varying vec2 vUv; varying vec3 vWorld;
        void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform float time; uniform vec3 c1; uniform vec3 c2; uniform float hover;
        uniform sampler2D map; uniform float hasMap; uniform float yawOffset; uniform mat3 toLocal;
        varying vec2 vUv; varying vec3 vWorld;
        const float PI = 3.14159265;
        void main(){
          vec2 p = vUv * 2.0 - 1.0; p.x *= ${(PORTAL_W / PORTAL_H).toFixed(3)};
          float r = length(p); float a = atan(p.y, p.x);
          float s = 0.5 + 0.5 * sin(a * 3.0 + r * 9.0 - time * (1.6 + hover * 2.0));
          vec3 swirl = mix(c1, c2, s) + vec3(1.0) * (1.0 - smoothstep(0.0, 0.75, r)) * (0.35 + 0.35 * hover);

          // view direction in the door's own frame (looking straight through the door = -z)
          vec3 d = normalize(toLocal * (vWorld - cameraPosition));
          float vy = atan(d.x, -d.z), vp = asin(clamp(d.y, -1.0, 1.0));
          vec2 span = vec2(${(80 / 360).toFixed(4)}, ${((80 * PORTAL_H) / PORTAL_W / 180).toFixed(4)});
          float zoom = 1.0 - 0.06 * hover;                       // lean in on hover
          vec2 uv = vec2(0.5 + yawOffset, 0.43) + (vUv - 0.5) * span * zoom + vec2(vy / (2.0 * PI), vp / PI) * 0.6;
          uv.x = fract(uv.x);
          vec3 view = texture2D(map, uv).rgb;

          // portal rim: the country's colours shimmer around the edge of the opening
          vec2 e = abs(vUv - 0.5) * 2.0;
          float edge = smoothstep(0.86, 1.0, max(e.x, e.y));
          float shimmer = 0.5 + 0.5 * sin((vUv.x + vUv.y) * 18.0 - time * 3.0);
          vec3 rim = mix(c1, c2, shimmer);
          vec3 col = mix(view * (0.92 + 0.18 * hover), rim, edge * 0.85);
          col = mix(swirl, col, hasMap);
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    mat.userData.root = root;
    portalMats[c.id] = mat;
    const surface = new THREE.Mesh(new THREE.PlaneGeometry(PORTAL_W, PORTAL_H), mat);
    surface.position.y = PORTAL_H / 2;
    root.add(surface);

    const glow = new THREE.Mesh(
      new THREE.RingGeometry(0.6, 1.0, 48),
      new THREE.MeshBasicMaterial({ color: c.portal[0], transparent: true, opacity: 0.35, depthWrite: false }),
    );
    glow.rotation.x = -Math.PI / 2;
    glow.position.set(0, 0.01, 0.9);
    root.add(glow);

    const label = createPanel({ width: 1.7, height: 0.52 });
    label.draw([
      { text: `${c.name}  ·  ${c.native}`, size: 0.34, weight: 700 },
      { text: c.city, size: 0.2, weight: 500, color: '#cbd5e1' },
    ]);
    label.mesh.position.set(0, PORTAL_H + 0.62, 0.02);
    root.add(label.mesh);

    root.userData.onSelect = () => go(c.id);
    root.userData.hover = (on) => {
      mat.uniforms.hover.value = on ? 1 : 0;
      frameMat.emissiveIntensity = on ? 0.6 : 0.15;
      glow.material.opacity = on ? 0.7 : 0.35;
      root.scale.setScalar(on ? 1.04 : 1);
    };
    return root;
  }

  return {
    id: hub.id,
    name: hub.name,
    greeting: hub.greeting,
    tint: '#ffffff',
    group,
    interactives,
    guideSpot: { yaw: -15, dist: 2.4 },
    prepare: async () => {},
    // Show a country's panorama inside its door. Same texture object the country scene uses.
    setPreview(id, texture, panoYawDeg = 0) {
      const mat = portalMats[id];
      if (!mat || !texture) return;
      texture.wrapS = THREE.RepeatWrapping; // the view may wrap past the panorama's seam
      texture.needsUpdate = true;
      mat.uniforms.map.value = texture;
      mat.uniforms.hasMap.value = 1;
      mat.uniforms.yawOffset.value = panoYawDeg / 360;
      const root = mat.userData.root;
      root.updateMatrixWorld(true);
      // world -> door frame: inverse of the door's world rotation
      mat.uniforms.toLocal.value.setFromMatrix4(new THREE.Matrix4().extractRotation(root.matrixWorld)).transpose();
    },
    update(dt) {
      for (const m of Object.values(portalMats)) m.uniforms.time.value += dt;
    },
  };
}

function canvasTexture(size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
