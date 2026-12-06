// Skyline Campus 3D — soft, calm pastel scenes (three.js r160). Gentle motion, soft shadows, no harsh contrast.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const C = {
  base: 0xf1f5f9, white: 0xffffff, slate: 0xcbd5e1, slateDark: 0x94a3b8,
  teal: 0x2dd4bf, tealDeep: 0x0d9488, mint: 0xa7f3d0, indigo: 0x818cf8, indigoDeep: 0x6366f1, lavender: 0xc7d2fe,
  peach: 0xfed7aa, coral: 0xfda4af, sky: 0xbae6fd,
};
const soft = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.04, ...extra });

function webglOK() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
}

function createStage(el, opts = {}) {
  if (!webglOK()) { el.innerHTML = '<div class="webgl-fallback">3D view needs WebGL — enable hardware acceleration to see it.</div>'; return null; }
  const wrap = document.createElement('div');
  wrap.className = 'canvas-wrap';
  el.appendChild(wrap);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  wrap.appendChild(renderer.domElement);
  let labels = null;
  if (opts.labels) { labels = new CSS2DRenderer(); labels.domElement.className = 'labels-layer'; wrap.appendChild(labels.domElement); }

  const scene = new THREE.Scene();
  if (opts.fog) scene.fog = new THREE.Fog(opts.fog, opts.fogNear || 30, opts.fogFar || 70);
  const camera = new THREE.PerspectiveCamera(opts.fov || 32, 1, 0.1, 300);
  camera.position.set(...(opts.cam || [12, 10, 14]));
  const look = new THREE.Vector3(0, opts.lookY || 0, 0);
  camera.lookAt(look);

  scene.add(new THREE.HemisphereLight(0xffffff, 0xdbe4f0, 1.35));
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(8, 16, 10);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  const ext = opts.shadowExtent || 14;
  Object.assign(key.shadow.camera, { left: -ext, right: ext, top: ext, bottom: -ext, near: 1, far: 70 });
  key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02; key.shadow.radius = 6;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xc7d2fe, 0.55);
  rim.position.set(-10, 6, -8);
  scene.add(rim);
  const catcher = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), new THREE.ShadowMaterial({ opacity: 0.07 }));
  catcher.rotation.x = -Math.PI / 2;
  catcher.position.y = opts.groundY ?? -0.62;
  catcher.receiveShadow = true;
  scene.add(catcher);

  let controls = null;
  if (opts.controls) {
    controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(look);
    controls.enableDamping = true; controls.dampingFactor = 0.06; controls.enablePan = false;
    controls.minPolarAngle = 0.35; controls.maxPolarAngle = 1.3;
    Object.assign(controls, opts.controls);
  }
  const frames = [];
  const clock = new THREE.Clock();
  let raf = 0, alive = true;
  const resize = () => {
    const w = wrap.clientWidth || 1, h = wrap.clientHeight || 1;
    renderer.setSize(w, h, false);
    renderer.domElement.style.width = '100%'; renderer.domElement.style.height = '100%';
    labels?.setSize(w, h);
    camera.aspect = w / h;
    const baseFov = opts.fov || 32;
    camera.fov = camera.aspect < 1 && w < 640 ? Math.min(75, (2 * Math.atan(Math.tan((baseFov * Math.PI) / 360) / camera.aspect) * 180) / Math.PI) : baseFov;
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(wrap);
  resize();
  const loop = () => {
    if (!alive) return;
    raf = requestAnimationFrame(loop);
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;
    frames.forEach((f) => f(t, dt));
    controls?.update();
    renderer.render(scene, camera);
    labels?.render(scene, camera);
  };
  loop();
  return {
    THREE, scene, camera, renderer, controls, wrap,
    onFrame: (f) => frames.push(f),
    dispose() {
      alive = false; cancelAnimationFrame(raf); ro.disconnect(); controls?.dispose();
      scene.traverse((o) => { o.geometry?.dispose(); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose()); if (o.isCSS2DObject) o.element.remove(); });
      renderer.dispose(); renderer.forceContextLoss(); wrap.remove();
    },
  };
}

function tag(html, cls = '') {
  const d = document.createElement('div');
  d.className = `tag3d ${cls}`;
  d.innerHTML = html;
  return new CSS2DObject(d);
}
const lerpColor = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), Math.max(0, Math.min(1, t)));

/* =========================================================
   HERO — a floating pastel campus; evidence orbs orbit gently
   ========================================================= */
export function mountHero(el) {
  const st = createStage(el, { cam: [21, 15, 23], fov: 30, lookY: 1.6, labels: true, shadowExtent: 12, groundY: -1.1, fog: 0xf5f7fb, fogNear: 36, fogFar: 75 });
  if (!st) return () => {};
  const root = new THREE.Group();
  st.scene.add(root);

  const disc = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 7.2, 0.5, 96), soft(C.white, { roughness: 0.35 }));
  disc.position.y = -0.25; disc.receiveShadow = true; disc.castShadow = true;
  root.add(disc);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(7.25, 0.06, 12, 120), soft(C.lavender, { roughness: 0.3 }));
  lip.rotation.x = Math.PI / 2; lip.position.y = 0.0;
  root.add(lip);

  const geo = new RoundedBoxGeometry(1, 1, 1, 4, 0.16);
  const towers = [];
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const sp = 1.3;
  for (let x = -5.2; x <= 5.2; x += sp) {
    for (let z = -5.2; z <= 5.2; z += sp) {
      const d = Math.hypot(x, z);
      if (d > 5.9) continue;
      const tColor = rnd();
      const color = tColor < 0.42 ? lerpColor(C.mint, C.teal, rnd()) : tColor < 0.8 ? lerpColor(C.lavender, C.indigo, rnd()) : tColor < 0.92 ? new THREE.Color(C.white) : new THREE.Color(C.peach);
      const m = new THREE.Mesh(geo, soft(color));
      m.castShadow = true; m.receiveShadow = true;
      const s = 0.78 + rnd() * 0.12;
      m.scale.set(s, 1, s);
      m.position.set(x, 0, z);
      towers.push({ m, d, base: 0.5 + (1 - d / 5.9) * 3.4 + rnd() * 1.1, phase: rnd() * 6.28, amp: 0.25 + rnd() * 0.55 });
      root.add(m);
    }
  }
  // orbit rings with evidence orbs
  const orbs = [];
  [[7.6, 0.18, C.teal], [8.6, -0.12, C.indigo], [9.6, 0.08, C.lavender]].forEach(([r, tilt, col], i) => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.018, 8, 200), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.45 }));
    ring.rotation.x = Math.PI / 2 + tilt; ring.position.y = 2.2 + i * 0.35;
    root.add(ring);
    for (let k = 0; k < 3; k++) {
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.2 + (k === 0 ? 0.08 : 0), 32, 32), soft(col, { emissive: col, emissiveIntensity: 0.25 }));
      orb.castShadow = true;
      root.add(orb);
      orbs.push({ orb, ring, r, speed: 0.12 + i * 0.05, off: (k / 3) * Math.PI * 2 + i });
    }
  });
  const youOrb = new THREE.Mesh(new THREE.SphereGeometry(0.42, 48, 48), soft(C.white, { emissive: C.teal, emissiveIntensity: 0.12, roughness: 0.25 }));
  youOrb.castShadow = true;
  root.add(youOrb);
  const youTag = tag('You · verified', 'accent');
  youOrb.add(youTag); youTag.position.set(0, 0.85, 0);
  const center = towers.reduce((a, b) => (a.base > b.base ? a : b));
  const names = ['Python ✓', 'SQL', 'DSA ✓', 'Docker', 'React ✓', 'ML'];
  towers.filter((t) => t !== center).sort((a, b) => b.base - a.base).filter((_, i) => i % 4 === 1).slice(0, names.length)
    .forEach((t, i) => { const tg = tag(names[i], names[i].includes('✓') ? 'ok' : ''); t.tag = tg; root.add(tg); });

  let tx = 0, ty = 0;
  const onMove = (e) => { tx = (e.clientX / window.innerWidth - 0.5) * 0.35; ty = (e.clientY / window.innerHeight - 0.5) * 0.12; };
  window.addEventListener('pointermove', onMove);
  st.onFrame((t) => {
    const ease = 1 - Math.pow(1 - Math.min(1, t / 1.8), 3);
    towers.forEach((tw) => {
      const wave = Math.sin(t * 0.7 - tw.d * 0.6 + tw.phase * 0.2) * 0.5 + 0.5;
      const h = Math.max(0.1, (tw.base + wave * tw.amp) * Math.min(1, ease * 1.1 - tw.d * 0.015));
      tw.m.scale.y = h; tw.m.position.y = h / 2;
      if (tw.tag) tw.tag.position.set(tw.m.position.x, h + 0.5, tw.m.position.z);
    });
    orbs.forEach((o) => {
      const a = t * o.speed + o.off;
      const v = new THREE.Vector3(Math.cos(a) * o.r, 0, Math.sin(a) * o.r).applyEuler(new THREE.Euler(o.ring.rotation.x - Math.PI / 2, 0, 0));
      o.orb.position.set(v.x, v.y + o.ring.position.y, v.z);
    });
    youOrb.position.set(center.m.position.x, center.m.scale.y + 0.9 + Math.sin(t * 1.6) * 0.15, center.m.position.z);
    root.position.y = Math.sin(t * 0.8) * 0.08;
    root.rotation.y += (tx + t * 0.045 - root.rotation.y) * 0.03;
    root.rotation.x += (ty - root.rotation.x) * 0.04;
  });
  return () => { window.removeEventListener('pointermove', onMove); st.dispose(); };
}

/* =========================================================
   SKILL SKYLINE — student evidence (solid) vs role need (ghost)
   ========================================================= */
const UNIT = 0.78;
export function mountSkyline(el, towers, opts = {}) {
  const n = towers.length;
  const cols = Math.ceil(Math.sqrt(n)), rows = Math.ceil(n / cols);
  const sp = 2.05, span = Math.max(cols, rows) * sp;
  const dist = 8 + span * 1.3;
  const st = createStage(el, {
    cam: [dist * 0.78, dist * 0.68, dist * 0.92], fov: 30, lookY: 1.1, labels: true, shadowExtent: span + 4, groundY: -0.5,
    controls: { autoRotate: true, autoRotateSpeed: 0.45, minDistance: dist * 0.55, maxDistance: dist * 1.5 },
  });
  if (!st) return { update() {}, dispose() {} };
  const plinth = new THREE.Mesh(new RoundedBoxGeometry(cols * sp + 1.1, 0.4, rows * sp + 1.1, 5, 0.18), soft(C.white, { roughness: 0.35 }));
  plinth.position.y = -0.2; plinth.receiveShadow = true; plinth.castShadow = true;
  st.scene.add(plinth);
  const geo = new RoundedBoxGeometry(1.1, 1, 1.1, 4, 0.16);
  const items = towers.map((t, i) => {
    const x = (i % cols - (cols - 1) / 2) * sp, z = (Math.floor(i / cols) - (rows - 1) / 2) * sp;
    const met = t.have >= t.need;
    const solid = new THREE.Mesh(geo, soft(met ? C.teal : C.indigo));
    solid.castShadow = true; solid.receiveShadow = true; solid.position.set(x, 0, z); solid.scale.y = 0.001;
    st.scene.add(solid);
    const needH = t.need * UNIT;
    const ghost = new THREE.Mesh(new RoundedBoxGeometry(1.42, needH, 1.42, 3, 0.12), new THREE.MeshStandardMaterial({ color: C.lavender, transparent: true, opacity: 0.22, roughness: 0.2, depthWrite: false }));
    ghost.position.set(x, needH / 2, z);
    st.scene.add(ghost);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.03, 1.44), new THREE.MeshBasicMaterial({ color: C.indigoDeep, transparent: true, opacity: 0.55 }));
    cap.position.y = needH / 2; ghost.add(cap);
    const label = tag('', 'tower-label');
    st.scene.add(label);
    return { t: { ...t }, solid, label, cur: 0, x, z };
  });
  const setLabel = (it) => { const met = it.t.have >= it.t.need; it.label.element.className = `tag3d tower-label ${met ? 'ok' : ''}`; it.label.element.innerHTML = `<span class="nm">${it.t.short || it.t.name}</span><span class="lv">${it.t.have.toFixed(1)} / ${it.t.need}</span>`; };
  items.forEach(setLabel);
  const t0 = performance.now();
  st.onFrame((t, dt) => {
    const el2 = (performance.now() - t0) / 1000, k = Math.min(1, 1 - Math.exp(-Math.max(dt, 1 / 60) * 6));
    items.forEach((it, i) => {
      const target = Math.max(0.06, it.t.have * UNIT);
      if (el2 > i * 0.06) it.cur += (target - it.cur) * (el2 > 2.5 ? 1 : k);
      it.solid.scale.y = Math.max(0.001, it.cur); it.solid.position.y = it.cur / 2;
      it.label.position.set(it.x, Math.max(it.cur, it.t.need * UNIT) + 0.55, it.z);
    });
  });
  return {
    update(next) { next.forEach((nt) => { const it = items.find((x) => x.t.id === nt.id); if (!it) return; it.t.have = nt.have; it.solid.material.color.set(nt.have >= it.t.need ? C.teal : C.indigo); setLabel(it); }); },
    dispose: () => st.dispose(),
  };
}

/* =========================================================
   CAMPUS — the batch as a calm city: tower = skill × branch, height = % verified
   ========================================================= */
export function mountCampus(el, matrix, branches, opts = {}) {
  const cols = matrix.length, rows = branches.length, sp = 1.45;
  const span = Math.max(cols, rows) * sp;
  const dist = 5 + span * 1.08;
  const st = createStage(el, {
    cam: [dist * 0.55, dist * 0.58, dist * 0.98], fov: 30, lookY: 0.6, labels: true, shadowExtent: span + 4, groundY: -0.45,
    controls: { autoRotate: !opts.still, autoRotateSpeed: 0.3, minDistance: dist * 0.45, maxDistance: dist * 1.6 },
  });
  if (!st) return { dispose() {} };
  const plinth = new THREE.Mesh(new RoundedBoxGeometry(cols * sp + 1.2, 0.36, rows * sp + 1.2, 5, 0.16), soft(C.white, { roughness: 0.35 }));
  plinth.position.y = -0.18; plinth.receiveShadow = true; plinth.castShadow = true;
  st.scene.add(plinth);
  const geo = new RoundedBoxGeometry(0.98, 1, 0.98, 4, 0.14);
  const scale = [[0, C.coral], [15, C.peach], [30, C.mint], [50, C.teal], [70, C.indigoDeep]];
  const colorFor = (v) => { for (let i = scale.length - 1; i >= 0; i--) if (v >= scale[i][0]) { const nx = scale[i + 1]; return nx ? lerpColor(scale[i][1], nx[1], (v - scale[i][0]) / (nx[0] - scale[i][0])) : new THREE.Color(scale[i][1]); } return new THREE.Color(C.coral); };
  const items = [];
  matrix.forEach((m, i) => {
    const x = (i - (cols - 1) / 2) * sp;
    const lab = tag(m.short || m.name, 'tower-label');
    lab.position.set(x, 0.1, (rows / 2) * sp + 0.8);
    st.scene.add(lab);
    branches.forEach((b, j) => {
      const z = (j - (rows - 1) / 2) * sp;
      const v = m.branches[b]?.verified || 0;
      const mesh = new THREE.Mesh(geo, soft(colorFor(v)));
      mesh.castShadow = true; mesh.receiveShadow = true; mesh.position.set(x, 0, z); mesh.scale.y = 0.001;
      st.scene.add(mesh);
      items.push({ mesh, target: 0.45 + Math.sqrt(v / 100) * 7, delay: (i + j) * 0.04, cur: 0 });
    });
  });
  branches.forEach((b, j) => { const lab = tag(b, 'accent'); lab.position.set(-(cols / 2) * sp - 0.9, 0.1, (j - (rows - 1) / 2) * sp); st.scene.add(lab); });
  const t0 = performance.now();
  const ease = (x) => 1 - Math.pow(1 - Math.max(0, Math.min(1, x)), 3);
  st.onFrame(() => {
    const el2 = (performance.now() - t0) / 1000; // wall-clock based: identical result at 5 fps or 120 fps
    items.forEach((it) => { it.cur = it.target * ease((el2 - it.delay) / 1.1); it.mesh.scale.y = Math.max(0.001, it.cur); it.mesh.position.y = it.cur / 2; });
  });
  return { dispose: () => st.dispose() };
}
