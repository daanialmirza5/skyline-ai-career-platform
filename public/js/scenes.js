// Skyline 3D scenes — matte "clay diorama" look built with three.js.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const C = {
  paper: 0xefe9de, card: 0xf8f4ec, sand: 0xe0d4bd, sandDark: 0xcdbd9f,
  ink: 0x24221e, orange: 0xff5a1f, cobalt: 0x3048e8, cream: 0xf6f0e4,
};
const clay = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.88, metalness: 0, ...extra });

function webglOK() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
}

function createStage(el, opts = {}) {
  if (!webglOK()) {
    el.innerHTML = '<div class="webgl-fallback">3D view needs WebGL — enable hardware acceleration to see your skyline.</div>';
    return null;
  }
  const wrap = document.createElement('div');
  wrap.className = 'canvas-wrap';
  el.appendChild(wrap);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  wrap.appendChild(renderer.domElement);

  let labels = null;
  if (opts.labels) {
    labels = new CSS2DRenderer();
    labels.domElement.className = 'labels-layer';
    wrap.appendChild(labels.domElement);
  }

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(opts.fov || 32, 1, 0.1, 300);
  camera.position.set(...(opts.cam || [12, 10, 14]));
  const look = new THREE.Vector3(0, opts.lookY || 0, 0);
  camera.lookAt(look);

  scene.add(new THREE.HemisphereLight(0xfffaf0, 0xb9ab92, 1.55));
  const sun = new THREE.DirectionalLight(0xfff4e6, 2.3);
  sun.position.set(7, 14, 9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  const ext = opts.shadowExtent || 14;
  sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext; sc.near = 1; sc.far = 60;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0xdfe4ff, 0.45);
  fill.position.set(-8, 5, -6);
  scene.add(fill);

  // soft contact-shadow catcher
  const catcher = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.ShadowMaterial({ opacity: 0.13 }));
  catcher.rotation.x = -Math.PI / 2;
  catcher.position.y = opts.groundY ?? -0.62;
  catcher.receiveShadow = true;
  scene.add(catcher);

  let controls = null;
  if (opts.controls) {
    controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(look);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.enablePan = false;
    controls.minPolarAngle = 0.35;
    controls.maxPolarAngle = 1.32;
    Object.assign(controls, opts.controls);
  }

  const frames = [];
  const clock = new THREE.Clock();
  let raf = 0, alive = true;
  const resize = () => {
    const w = wrap.clientWidth || 1, h = wrap.clientHeight || 1;
    renderer.setSize(w, h, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    labels?.setSize(w, h);
    camera.aspect = w / h;
    // Portrait containers: widen the vertical FOV so the horizontal view stays the same and the scene still fits.
    const baseFov = opts.fov || 32;
    camera.fov = camera.aspect < 1 && w < 640
      ? Math.min(75, (2 * Math.atan(Math.tan((baseFov * Math.PI) / 360) / camera.aspect) * 180) / Math.PI)
      : baseFov;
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
      alive = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
      controls?.dispose();
      scene.traverse((o) => {
        o.geometry?.dispose();
        if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
        if (o.isCSS2DObject) o.element.remove();
      });
      renderer.dispose();
      renderer.forceContextLoss();
      wrap.remove();
    },
  };
}

function tag(html, cls = '') {
  const d = document.createElement('div');
  d.className = `tag3d ${cls}`;
  d.innerHTML = html;
  return new CSS2DObject(d);
}

/* =========================================================
   HERO — a living clay city whose towers rise in waves
   ========================================================= */
export function mountHero(el) {
  const st = createStage(el, { cam: [17.5, 14, 17.5], fov: 28, lookY: 1.2, labels: true, shadowExtent: 11, groundY: -0.65 });
  if (!st) return () => {};
  const root = new THREE.Group();
  st.scene.add(root);

  const base = new THREE.Mesh(new THREE.CylinderGeometry(7.4, 7.6, 0.7, 72), clay(C.sand));
  base.position.y = -0.35; base.receiveShadow = true; base.castShadow = true;
  root.add(base);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(7.42, 0.05, 8, 90), clay(C.ink));
  lip.rotation.x = Math.PI / 2; lip.position.y = 0.0;
  root.add(lip);

  const geo = new RoundedBoxGeometry(1, 1, 1, 3, 0.09);
  const palette = [C.cream, C.cream, C.cream, C.cream, C.card, C.ink, C.ink, C.cobalt, C.orange];
  const towers = [];
  const step = 1.22;
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let x = -6; x <= 6; x += step) {
    for (let z = -6; z <= 6; z += step) {
      const d = Math.hypot(x, z);
      if (d > 6.3) continue;
      const color = palette[Math.floor(rnd() * palette.length)];
      const m = new THREE.Mesh(geo, clay(color));
      m.castShadow = true; m.receiveShadow = true;
      const s = 0.82 + rnd() * 0.12;
      m.scale.set(s, 1, s);
      m.position.set(x + (rnd() - 0.5) * 0.1, 0, z + (rnd() - 0.5) * 0.1);
      const baseH = 0.4 + (1 - d / 6.3) * 3.2 + rnd() * 1.4;
      towers.push({ m, d, baseH, phase: rnd() * 6.28, amp: 0.4 + rnd() * 1.1 });
      root.add(m);
    }
  }
  // "you" — an orange orb hovering over the tallest tower
  const center = towers.reduce((a, b) => (a.baseH > b.baseH ? a : b));
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.42, 40, 40), clay(C.orange, { roughness: 0.55 }));
  orb.castShadow = true;
  root.add(orb);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.035, 10, 64), clay(C.ink));
  root.add(ring);
  const youTag = tag('YOU', 'orange');
  orb.add(youTag); youTag.position.set(0, 0.85, 0);

  // floating skill tags on a few towers
  const names = ['Python', 'SQL', 'React', 'ML', 'DSA', 'Cloud'];
  const tagged = towers.filter((t) => t !== center).sort((a, b) => b.baseH - a.baseH).filter((_, i) => i % 3 === 0).slice(0, names.length);
  tagged.forEach((t, i) => { const tg = tag(names[i], i % 2 ? 'ink' : ''); t.tag = tg; root.add(tg); });

  let tx = 0, ty = 0;
  const onMove = (e) => { tx = (e.clientX / window.innerWidth - 0.5) * 0.5; ty = (e.clientY / window.innerHeight - 0.5) * 0.18; };
  window.addEventListener('pointermove', onMove);

  st.onFrame((t) => {
    const intro = Math.min(1, t / 1.6);
    const ease = 1 - Math.pow(1 - intro, 3);
    towers.forEach((tw) => {
      const wave = Math.sin(t * 0.9 - tw.d * 0.75 + tw.phase * 0.25) * 0.5 + 0.5;
      const h = Math.max(0.12, (tw.baseH + wave * tw.amp) * Math.min(1, ease * 1.15 - tw.d * 0.02));
      tw.m.scale.y = h;
      tw.m.position.y = h / 2;
      if (tw.tag) tw.tag.position.set(tw.m.position.x, h + 0.45, tw.m.position.z);
    });
    orb.position.set(center.m.position.x, center.m.scale.y + 1.05 + Math.sin(t * 2) * 0.18, center.m.position.z);
    ring.position.copy(orb.position);
    ring.rotation.set(Math.PI / 2 + Math.sin(t) * 0.3, t * 0.8, 0);
    root.rotation.y += (tx + t * 0.06 - root.rotation.y) * 0.04;
    root.rotation.x += (ty - root.rotation.x) * 0.05;
  });

  return () => { window.removeEventListener('pointermove', onMove); st.dispose(); };
}

/* =========================================================
   SKYLINE — your skills (solid) vs the role's needs (ghost)
   ========================================================= */
const UNIT = 0.78;
export function mountSkyline(el, towers, opts = {}) {
  const n = towers.length;
  const cols = Math.ceil(Math.sqrt(n));
  const rows = Math.ceil(n / cols);
  const sp = 2.05;
  const span = Math.max(cols, rows) * sp;
  const dist = opts.compact ? 7 + span * 1.25 : 8 + span * 1.35;
  const st = createStage(el, {
    cam: [dist * 0.78, dist * 0.72, dist * 0.92], fov: 30, lookY: 1.2, labels: !opts.compact || opts.labels, shadowExtent: span + 4,
    groundY: -0.55,
    controls: { autoRotate: true, autoRotateSpeed: opts.compact ? 0.9 : 0.55, minDistance: dist * 0.55, maxDistance: dist * 1.5, enableZoom: !opts.compact },
  });
  if (!st) return { update() {}, dispose() {} };

  const plinth = new THREE.Mesh(new RoundedBoxGeometry(cols * sp + 1.1, 0.5, rows * sp + 1.1, 4, 0.2), clay(C.sand));
  plinth.position.y = -0.25; plinth.receiveShadow = true; plinth.castShadow = true;
  st.scene.add(plinth);
  // engraved grid lines
  const gridMat = new THREE.LineBasicMaterial({ color: C.sandDark });
  const gridPts = [];
  for (let i = 0; i <= cols; i++) { const x = (i - cols / 2) * sp; gridPts.push(new THREE.Vector3(x, 0.005, -rows * sp / 2), new THREE.Vector3(x, 0.005, rows * sp / 2)); }
  for (let j = 0; j <= rows; j++) { const z = (j - rows / 2) * sp; gridPts.push(new THREE.Vector3(-cols * sp / 2, 0.005, z), new THREE.Vector3(cols * sp / 2, 0.005, z)); }
  st.scene.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(gridPts), gridMat));

  const solidGeo = new RoundedBoxGeometry(1.15, 1, 1.15, 3, 0.1);
  const items = towers.map((t, i) => {
    const x = (i % cols - (cols - 1) / 2) * sp;
    const z = (Math.floor(i / cols) - (rows - 1) / 2) * sp;
    const mat = clay(t.have >= t.need ? C.ink : C.cobalt);
    const solid = new THREE.Mesh(solidGeo, mat);
    solid.castShadow = true; solid.receiveShadow = true;
    solid.position.set(x, 0, z);
    solid.scale.y = 0.001;
    st.scene.add(solid);

    const needH = t.need * UNIT;
    const ghostMat = new THREE.MeshStandardMaterial({ color: C.orange, transparent: true, opacity: 0.1, roughness: 0.4, depthWrite: false });
    const ghost = new THREE.Mesh(new THREE.BoxGeometry(1.42, needH, 1.42), ghostMat);
    ghost.position.set(x, needH / 2, z);
    st.scene.add(ghost);
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(ghost.geometry), new THREE.LineBasicMaterial({ color: C.orange, transparent: true, opacity: 0.95 }));
    ghost.add(edges);
    // target cap
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.04, 1.42), new THREE.MeshBasicMaterial({ color: C.orange, transparent: true, opacity: 0.55 }));
    cap.position.y = needH / 2;
    ghost.add(cap);

    let label = null;
    if (!opts.compact || opts.labels) {
      label = tag('', 'tower-label');
      st.scene.add(label);
    }
    return { t: { ...t }, solid, ghost, label, cur: 0, x, z };
  });

  const setLabel = (it) => {
    if (!it.label) return;
    const met = it.t.have >= it.t.need;
    it.label.element.className = `tag3d tower-label ${met ? 'ink' : ''}`;
    it.label.element.innerHTML = `<span class="nm">${it.t.short || it.t.name}</span><span class="lv">${it.t.have.toFixed(1)} / ${it.t.need}</span>`;
  };
  items.forEach(setLabel);

  const t0 = performance.now();
  st.onFrame((t, dt) => {
    const el2 = (performance.now() - t0) / 1000;
    const k = 1 - Math.exp(-dt * 4.5);
    items.forEach((it, i) => {
      const delay = i * 0.09;
      const target = Math.max(0.06, it.t.have * UNIT);
      if (el2 > delay) it.cur += (target - it.cur) * k;
      it.solid.scale.y = Math.max(0.001, it.cur);
      it.solid.position.y = it.cur / 2;
      if (it.label) it.label.position.set(it.x, Math.max(it.cur, it.t.need * UNIT) + 0.55, it.z);
    });
  });

  return {
    update(next) {
      next.forEach((nt) => {
        const it = items.find((x) => x.t.id === nt.id);
        if (!it) return;
        const wasMet = it.t.have >= it.t.need;
        it.t.have = nt.have;
        const met = nt.have >= it.t.need;
        if (met !== wasMet) it.solid.material.color.set(met ? C.ink : C.cobalt);
        setLabel(it);
      });
    },
    pulse(id) {
      const it = items.find((x) => x.t.id === id);
      if (!it) return;
      const m = it.solid.material;
      m.color.set(C.orange);
      clearTimeout(it.pulseT);
      it.pulseT = setTimeout(() => m.color.set(it.t.have >= it.t.need ? C.ink : C.cobalt), 700);
    },
    dispose: () => st.dispose(),
  };
}

/* =========================================================
   ORBIT — career paths orbit "you"; closer + bigger = better fit
   ========================================================= */
export function mountOrbit(el, matches, roleMap, { onPick } = {}) {
  const st = createStage(el, {
    cam: [0, 12, 19.5], fov: 34, lookY: 0, labels: true, shadowExtent: 14, groundY: -2.4,
    controls: { autoRotate: false, minDistance: 11, maxDistance: 30, minPolarAngle: 0.5, maxPolarAngle: 1.35 },
  });
  if (!st) return { select() {}, dispose() {} };

  const you = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 48), clay(C.cream));
  you.castShadow = true;
  st.scene.add(you);
  const youRing = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.07, 12, 80), clay(C.orange));
  youRing.rotation.x = Math.PI / 2.4;
  st.scene.add(youRing);
  const youTag = tag('YOU', 'orange');
  youTag.position.set(0, 1.6, 0);
  st.scene.add(youTag);

  const pickables = [];
  const bodies = matches.map((m, i) => {
    const role = roleMap[m.roleId];
    const radius = 2.5 + i * 0.52;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.012, 6, 160), new THREE.MeshBasicMaterial({ color: C.ink, transparent: true, opacity: i < 3 ? 0.45 : 0.16 }));
    ring.rotation.x = Math.PI / 2;
    st.scene.add(ring);
    const size = 0.28 + m.score * 0.55;
    const color = i < 3 ? C.orange : i < 6 ? C.ink : C.cream;
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(size, 0), clay(color, { flatShading: true, roughness: 0.7 }));
    gem.castShadow = true;
    gem.userData.roleId = m.roleId;
    st.scene.add(gem);
    pickables.push(gem);
    const lb = tag(`${role.name}<small>${m.pct}%</small>`, i < 3 ? '' : 'muted');
    if (i >= 3) lb.element.style.opacity = '0.72';
    st.scene.add(lb);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(size * 1.7, 0.04, 8, 48), clay(C.ink));
    halo.visible = false;
    st.scene.add(halo);
    return { m, gem, lb, halo, radius, angle: i * 2.39996 + 0.6, speed: 0.22 / Math.sqrt(radius), y: Math.sin(i * 1.7) * 0.55, size };
  });

  let hovered = null, selected = null;
  const ray = new THREE.Raycaster();
  const ptr = new THREE.Vector2();
  const cvs = st.renderer.domElement;
  const toPtr = (e) => {
    const r = cvs.getBoundingClientRect();
    ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ptr, st.camera);
    return ray.intersectObjects(pickables)[0]?.object || null;
  };
  let downAt = null;
  cvs.addEventListener('pointermove', (e) => { hovered = toPtr(e); cvs.style.cursor = hovered ? 'pointer' : 'grab'; });
  cvs.addEventListener('pointerdown', (e) => { downAt = [e.clientX, e.clientY]; });
  cvs.addEventListener('pointerup', (e) => {
    if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 6) return;
    const hit = toPtr(e);
    if (hit) onPick?.(hit.userData.roleId);
  });

  st.onFrame((t, dt) => {
    you.rotation.y += dt * 0.2;
    youRing.rotation.z += dt * 0.5;
    you.position.y = Math.sin(t * 1.2) * 0.08;
    bodies.forEach((b) => {
      b.angle += b.speed * dt * (selected ? 0.35 : 1);
      const x = Math.cos(b.angle) * b.radius, z = Math.sin(b.angle) * b.radius;
      const y = b.y + Math.sin(t * 1.1 + b.radius) * 0.15;
      b.gem.position.set(x, y, z);
      b.gem.rotation.y += dt * 0.9;
      b.gem.rotation.x = Math.sin(t + b.radius) * 0.3;
      const target = b.gem === hovered || b.m.roleId === selected ? 1.3 : 1;
      b.gem.scale.lerp(new THREE.Vector3(target, target, target), 0.15);
      b.lb.position.set(x, y + b.size + 0.55, z);
      b.halo.visible = b.m.roleId === selected;
      b.halo.position.set(x, y, z);
      b.halo.rotation.set(Math.PI / 2 + Math.sin(t * 2) * 0.2, 0, t);
    });
  });

  return {
    select(id) { selected = id; },
    dispose: () => st.dispose(),
  };
}

/* =========================================================
   CAMPUS — the whole batch as a city: one tower per (skill × branch),
   height = % of that branch with the skill VERIFIED.
   ========================================================= */
export function mountCampus(el, matrix, branches, opts = {}) {
  const cols = matrix.length, rows = branches.length, sp = 1.45;
  const span = Math.max(cols, rows) * sp;
  const dist = 5 + span * 1.08;
  const st = createStage(el, {
    cam: [dist * 0.55, dist * 0.6, dist * 0.98], fov: 30, lookY: 0.6, labels: true, shadowExtent: span + 4, groundY: -0.55,
    controls: { autoRotate: !opts.still, autoRotateSpeed: 0.35, minDistance: dist * 0.45, maxDistance: dist * 1.6 },
  });
  if (!st) return { dispose() {} };
  const W = cols * sp + 1.2, D = rows * sp + 1.2;
  const plinth = new THREE.Mesh(new RoundedBoxGeometry(W, 0.5, D, 4, 0.2), clay(C.sand));
  plinth.position.y = -0.25; plinth.receiveShadow = true; plinth.castShadow = true;
  st.scene.add(plinth);
  const geo = new RoundedBoxGeometry(1.0, 1, 1.0, 3, 0.08);
  const items = [];
  const colorFor = (v) => (v < 12 ? C.orange : v < 30 ? C.cream : v < 55 ? C.cobalt : C.ink);
  matrix.forEach((m, i) => {
    const x = (i - (cols - 1) / 2) * sp;
    const lab = tag(m.short || m.name, 'tower-label');
    lab.position.set(x, 0.1, (rows / 2) * sp + 0.75);
    st.scene.add(lab);
    branches.forEach((b, j) => {
      const z = (j - (rows - 1) / 2) * sp;
      const v = m.branches[b]?.verified || 0;
      const mesh = new THREE.Mesh(geo, clay(colorFor(v)));
      mesh.castShadow = true; mesh.receiveShadow = true;
      mesh.position.set(x, 0, z); mesh.scale.y = 0.001;
      st.scene.add(mesh);
      items.push({ mesh, target: 0.12 + (v / 100) * 4.2, delay: (i + j) * 0.04, cur: 0 });
    });
  });
  branches.forEach((b, j) => {
    const lab = tag(b, 'ink');
    lab.position.set(-(cols / 2) * sp - 0.85, 0.1, (j - (rows - 1) / 2) * sp);
    st.scene.add(lab);
  });
  const t0 = performance.now();
  st.onFrame((t, dt) => {
    const el2 = (performance.now() - t0) / 1000;
    const k = 1 - Math.exp(-dt * 3.5);
    items.forEach((it) => {
      if (el2 > it.delay) it.cur += (it.target - it.cur) * k;
      it.mesh.scale.y = Math.max(0.001, it.cur);
      it.mesh.position.y = it.cur / 2;
    });
  });
  return { dispose: () => st.dispose() };
}
