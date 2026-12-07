/* after. studio — scroll-driven 3D scene
   One floating "tag" card hangs in the hero, then flips through the work:
   each flip shows the next project on its face while the page colour,
   the giant word behind it and the floating shapes change with it. */

import * as THREE from './vendor/three.module.min.js';
import Lenis from './vendor/lenis.mjs';

const root = document.documentElement;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const scenes = [...document.querySelectorAll('[data-scene]')];
const keys = scenes.map(s => s.dataset.scene);
const giantWords = new Map([...document.querySelectorAll('.giant-word')].map(el => [el.dataset.for, el]));
const themeMeta = document.querySelector('meta[name="theme-color"]');
const PI = Math.PI;

/* ---------- smooth scrolling (wheel/trackpad glide; touch stays native) ---------- */
const lenis = reduceMotion ? null : new Lenis({
  autoRaf: true,
  anchors: true,       // nav links glide to their section
  lerp: 0.075,         // lower = smoother, heavier glide
  wheelMultiplier: 0.9,
});

/* ---------- helpers ---------- */
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * t * (t * (t * 6 - 15) + 10); };
const hexToRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mixHex = (a, b, t) => {
  const A = hexToRgb(a), B = hexToRgb(b);
  return '#' + A.map((v, i) => Math.round(lerp(v, B[i], t)).toString(16).padStart(2, '0')).join('');
};

/* ---------- scroll position -> continuous scene index ---------- */
let tops = [];
function measure() { tops = scenes.map(s => s.getBoundingClientRect().top + scrollY); }

// Each scene holds still for the first half of its scroll, then eases into the next.
function sceneProgress() {
  const y = scrollY;
  const last = scenes.length - 1;
  // the final scene is reached when the page bottom is reached
  const maxY = document.documentElement.scrollHeight - innerHeight;
  for (let k = 0; k < last; k++) {
    const end = Math.min(tops[k + 1], maxY);
    if (y < end) {
      const f = clamp((y - tops[k]) / (end - tops[k]));
      const hold = scenes[k].classList.contains('scene-services') ? 0.1 : 0.4;
      return k + smooth(hold, 1, f);
    }
  }
  return last;
}

/* ---------- page colours, giant words, reveals ---------- */
function paint(s) {
  const i = Math.floor(s), t = s - i;
  const a = scenes[i].dataset, b = (scenes[i + 1] || scenes[i]).dataset;
  const bg = mixHex(a.bg, b.bg, t), ink = mixHex(a.ink, b.ink, t);
  root.style.setProperty('--bg', bg);
  root.style.setProperty('--ink', ink);
  themeMeta.setAttribute('content', bg);

  keys.forEach((k, idx) => {
    const el = giantWords.get(k);
    if (!el) return;
    const d = s - idx;
    const w = clamp(1 - Math.abs(d) * 1.4);
    el.style.opacity = w;
    el.style.transform = `translate(-50%, calc(-50% + ${(-d * 22).toFixed(2)}vh)) scale(${(0.92 + w * 0.08).toFixed(3)})`;
  });
}

const io = new IntersectionObserver(entries => {
  entries.forEach(e => { if (e.isIntersecting) e.target.classList.add('in'); });
}, { threshold: 0.12 });
scenes.forEach(s => io.observe(s));

/* ---------- pointer ---------- */
const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
addEventListener('pointermove', e => {
  pointer.x = e.clientX / innerWidth * 2 - 1;
  pointer.y = e.clientY / innerHeight * 2 - 1;
}, { passive: true });

/* ---------- WebGL ---------- */
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas: document.querySelector('.stage'), antialias: true, alpha: true });
} catch (e) { renderer = null; }

if (!renderer) {
  root.classList.add('no-webgl');
  const loop = () => { paint(sceneProgress()); requestAnimationFrame(loop); };
  measure(); addEventListener('resize', measure); loop();
  finishLoading();
} else {
  start3D().catch(err => { console.error(err); finishLoading(); });
}

function finishLoading() { root.classList.add('loaded'); }

async function start3D() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
  camera.position.set(0, 0, 10);

  scene.add(new THREE.AmbientLight(0xffffff, 1.6));
  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(3, 5, 6); scene.add(key);
  const rim = new THREE.DirectionalLight(0xffe2cc, 1.2); rim.position.set(-5, -2, -3); scene.add(rim);

  /* --- the card --- */
  const W = 1.6, H = W * 844 / 390, R = 0.2, DEPTH = 0.04, BEVEL = 0.025;
  const shape = roundedRect(W, H, R);
  const body = new THREE.Mesh(
    new THREE.ExtrudeGeometry(shape, { depth: DEPTH, bevelEnabled: true, bevelThickness: BEVEL, bevelSize: BEVEL * 0.8, bevelSegments: 4, curveSegments: 10 }),
    new THREE.MeshStandardMaterial({ color: 0x1b1b1b, roughness: 0.35, metalness: 0.3 })
  );
  body.geometry.translate(0, 0, -DEPTH / 2);

  const faceGeo = new THREE.ShapeGeometry(shape, 12);
  remapUV(faceGeo, W, H);
  const frontMat = new THREE.MeshBasicMaterial({ toneMapped: false });
  const backMat = new THREE.MeshBasicMaterial({ toneMapped: false });
  const front = new THREE.Mesh(faceGeo, frontMat);
  front.position.z = DEPTH / 2 + BEVEL + 0.002;
  const back = new THREE.Mesh(faceGeo, backMat);
  back.rotation.y = PI;
  back.position.z = -(DEPTH / 2 + BEVEL + 0.002);

  const card = new THREE.Group();          // spins around its own vertical axis
  card.add(body, front, back);
  card.position.y = -H / 2;                // hang from the top edge
  const pivot = new THREE.Group();         // swings from the string
  pivot.add(card);
  scene.add(pivot);

  // string
  const stringMat = new THREE.LineBasicMaterial({ color: 0x161616, transparent: true });
  const string = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, -0.08, 0), new THREE.Vector3(0, 12, 0)]),
    stringMat
  );
  pivot.add(string);

  // soft shadow on the "wall" behind
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(W * 1.9, H * 1.35),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, depthWrite: false, alphaMap: shadowTexture() })
  );
  shadow.position.z = -1.6;
  scene.add(shadow);

  /* --- textures --- */
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const loader = new THREE.TextureLoader();
  const load = url => new Promise(res => loader.load(url, t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso; res(t); }, undefined, () => res(null)));
  await Promise.race([document.fonts.ready, wait(2500)]);
  const [piacere, dbfit, santos] = await Promise.all(['piacere', 'dbfit', 'santos'].map(n => load(`assets/work/${n}-mob.jpg`)));
  const tagTex = await tagTexture(maxAniso, 'dark');
  const tagLight = await tagTexture(maxAniso, 'light');
  // Which picture each face shows depends on how far the card has turned:
  // front faces the camera at 0, 2π, 4π, 6π; back faces it at π, 3π, 5π.
  const frontTexFor = ry => [tagTex, dbfit, tagTex, tagLight][clamp(Math.round(ry / (2 * PI)), 0, 3)] || tagTex;
  const backTexFor = ry => (ry < 2 * PI ? piacere : ry < 4 * PI ? santos : tagTex) || tagTex;

  /* --- floating shapes per scene --- */
  const shapes = buildShapes(scene);

  /* --- poses per scene --- */
  // x, y: centre of the card's top edge (world units). ry: turns. s: scale.
  const posesDesktop = {
    hero:      { x: 0,    y: 1.75, z: 0,   ry: 0,            rx: 0,    rz: 0,     s: 1,    str: 1 },
    manifesto: { x: 0,    y: 1.5,  z: 0.9, ry: 0.42,         rx: 0.08, rz: -0.16, s: 0.95, str: 0 },
    piacere:   { x: -0.2, y: 1.6,  z: 0.4, ry: PI - 0.28,    rx: 0.05, rz: 0.08,  s: 0.92, str: 0 },
    dbfit:     { x: -0.2, y: 1.6,  z: 0.4, ry: 2 * PI + 0.28, rx: 0.05, rz: -0.08, s: 0.92, str: 0 },
    santos:    { x: -0.2, y: 1.6,  z: 0.4, ry: 3 * PI - 0.28, rx: 0.05, rz: 0.08,  s: 0.92, str: 0 },
    services:  { x: -2.7, y: 1.55, z: 0,   ry: 4 * PI - 0.5, rx: 0.1,  rz: 0.12,  s: 0.85, str: 0 },
    contact:   { x: 2.6,  y: 1.75, z: 0,   ry: 6 * PI,       rx: 0,    rz: 0,     s: 0.8,  str: 1 },
  };
  const posesMobile = {
    hero:      { x: 0, y: 1.9,  z: 0,   ry: 0,             rx: 0,    rz: 0,     s: 0.8,  str: 1 },
    manifesto: { x: 0, y: 2.0,  z: 0.5, ry: 0.42,          rx: 0.08, rz: -0.14, s: 0.72, str: 0 },
    piacere:   { x: 0, y: 2.25, z: 0,   ry: PI - 0.25,     rx: 0.05, rz: 0.06,  s: 0.68, str: 0 },
    dbfit:     { x: 0, y: 2.25, z: 0,   ry: 2 * PI + 0.25, rx: 0.05, rz: -0.06, s: 0.68, str: 0 },
    santos:    { x: 0, y: 2.25, z: 0,   ry: 3 * PI - 0.25, rx: 0.05, rz: 0.06,  s: 0.68, str: 0 },
    services:  { x: 0, y: 4.2,  z: 0,   ry: 4 * PI - 0.4,  rx: 0.1,  rz: 0.1,   s: 0.001, str: 0 },
    contact:   { x: 0, y: 2.45, z: 0,   ry: 6 * PI,        rx: 0,    rz: 0,     s: 0.5,  str: 1 },
  };
  let poses = posesDesktop;
  let viewHalfW = 1;

  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    viewHalfW = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.z * camera.aspect;
    poses = w <= 820 ? posesMobile : posesDesktop;
    measure();
  }
  resize();
  addEventListener('resize', resize);
  addEventListener('load', () => { measure(); lenis && lenis.resize(); });

  const P = { ...poses.hero };
  const tmp = {};
  const clock = new THREE.Clock();
  let lastFront = null, lastBack = null;

  function frame() {
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;
    const s = sceneProgress();
    paint(s);

    // target pose = blend of the two neighbouring scene poses
    const i = Math.floor(s), f = s - i;
    const A = poses[keys[i]], B = poses[keys[Math.min(i + 1, keys.length - 1)]];
    for (const k in A) tmp[k] = lerp(A[k], B[k], f);

    const ease = 1 - Math.exp(-dt * (reduceMotion ? 30 : 3.4));
    for (const k in P) P[k] = lerp(P[k], tmp[k], ease);

    pointer.sx = lerp(pointer.sx, pointer.x, 1 - Math.exp(-dt * 4));
    pointer.sy = lerp(pointer.sy, pointer.y, 1 - Math.exp(-dt * 4));
    root.style.setProperty('--mx', pointer.sx.toFixed(3));
    root.style.setProperty('--my', pointer.sy.toFixed(3));

    const idle = reduceMotion ? 0 : 1;
    pivot.position.set(P.x, P.y + Math.sin(t * 0.9) * 0.05 * idle * (1 - P.str), P.z);
    pivot.scale.setScalar(P.s);
    pivot.rotation.z = P.rz + Math.sin(t * 1.1) * 0.05 * idle * P.str + pointer.sx * -0.04;
    card.rotation.y = P.ry + pointer.sx * 0.22 + Math.sin(t * 0.6) * 0.04 * idle;
    card.rotation.x = P.rx + pointer.sy * 0.12;

    string.visible = P.str > 0.02;
    stringMat.opacity = P.str;

    // swap face pictures (each swap happens while that face is turned away)
    const ry = P.ry;
    const fTex = frontTexFor(ry), bTex = backTexFor(ry);
    if (fTex !== lastFront) { frontMat.map = fTex; frontMat.needsUpdate = true; lastFront = fTex; }
    if (bTex !== lastBack) { backMat.map = bTex; backMat.needsUpdate = true; lastBack = bTex; }

    // shadow follows the card
    const darkness = 1 - lightness(getComputedStyle(root).getPropertyValue('--bg'));
    shadow.position.x = P.x + 0.35 * P.s;
    shadow.position.y = P.y - (H / 2 + 0.35) * P.s;
    shadow.scale.set(P.s * (0.35 + 0.65 * Math.abs(Math.cos(card.rotation.y))), P.s, 1);
    shadow.rotation.z = pivot.rotation.z;
    shadow.material.opacity = 0.32 * (1 - darkness * 0.6);

    shapes.update(s, t * idle, dt, viewHalfW);
    stringMat.color.set(getComputedStyle(root).getPropertyValue('--ink').trim() || '#161616');

    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }

  measure();
  requestAnimationFrame(frame);
  setTimeout(finishLoading, 250);
}

/* ---------- floating shapes ---------- */
function buildShapes(scene) {
  const group = new THREE.Group();
  scene.add(group);
  const geo = {
    sphere: new THREE.SphereGeometry(1, 32, 24),
    capsule: new THREE.CapsuleGeometry(0.45, 1.1, 8, 20),
    torus: new THREE.TorusGeometry(0.8, 0.3, 20, 48),
  };
  const mat = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.45, metalness: 0.05 });

  // brand-dot orange for the studio scenes, client colours for each project
  const sets = {
    hero:      { kind: ['sphere'], colors: ['#E8590C'], n: 5, size: [0.1, 0.22] },
    manifesto: { kind: ['sphere'], colors: ['#E8590C', '#161616'], n: 7, size: [0.1, 0.3] },
    piacere:   { kind: ['sphere'], colors: ['#E9B8A8', '#C9D8B6', '#F3E3C8', '#C98E78'], n: 9, size: [0.16, 0.34], flat: 0.6 },
    dbfit:     { kind: ['capsule', 'sphere'], colors: ['#F0E8DB', '#E8553B', '#3E7A5E'], n: 9, size: [0.12, 0.26] },
    santos:    { kind: ['sphere', 'torus'], colors: ['#C2A067', '#6B2322', '#A85F3C'], n: 9, size: [0.12, 0.28] },
    services:  { kind: ['sphere'], colors: ['#E8590C'], n: 3, size: [0.08, 0.16] },
    contact:   { kind: ['sphere'], colors: ['#E8590C', '#ECECEC'], n: 5, size: [0.08, 0.2], y: [0.9, 2.8] },
  };

  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const items = [];
  keys.forEach((k, idx) => {
    const set = sets[k]; if (!set) return;
    for (let j = 0; j < set.n; j++) {
      const kind = set.kind[j % set.kind.length];
      const m = new THREE.Mesh(geo[kind], mat(set.colors[j % set.colors.length]));
      const side = j % 2 ? 1 : -1;
      const base = {
        x: side * (0.35 + rnd() * 0.6),           // fraction of half view width, kept off-centre
        y: set.y ? lerp(set.y[0], set.y[1], rnd()) : (rnd() * 2 - 1) * 2.6,
        z: -2.5 + rnd() * 3.5,
        r: lerp(set.size[0], set.size[1], rnd()),
        sp: 0.4 + rnd() * 0.8, ph: rnd() * 10,
        rot: new THREE.Euler(rnd() * 6, rnd() * 6, rnd() * 6),
        flat: set.flat || 1,
      };
      m.rotation.copy(base.rot);
      m.visible = false;
      group.add(m);
      items.push({ m, idx, base });
    }
  });

  return {
    update(s, t, dt, halfW) {
      for (const { m, idx, base } of items) {
        const d = s - idx;
        const w = clamp(1 - Math.abs(d) * 1.25);
        m.visible = w > 0.01;
        if (!m.visible) continue;
        const e = w * w * (3 - 2 * w);
        m.scale.set(base.r * e, base.r * e * base.flat, base.r * e);
        m.position.set(
          base.x * Math.max(halfW, 1.6) + Math.sin(t * base.sp + base.ph) * 0.15,
          base.y + Math.cos(t * base.sp * 0.8 + base.ph) * 0.18 + d * 5.5,   // fly past while scrolling
          base.z
        );
        m.rotation.x += dt * 0.3 * base.sp;
        m.rotation.y += dt * 0.4 * base.sp;
      }
    },
  };
}

/* ---------- geometry & texture helpers ---------- */
function roundedRect(w, h, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
function remapUV(geo, w, h) {
  const pos = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / w + 0.5, pos.getY(i) / h + 0.5);
  uv.needsUpdate = true;
}
function wait(ms) { return new Promise(r => setTimeout(r, ms)); }
function lightness(hex) {
  hex = hex.trim(); if (!hex.startsWith('#')) return 1;
  const [r, g, b] = hexToRgb(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

function shadowTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 128, 256);
  g.filter = 'blur(18px)';
  g.fillStyle = '#fff';
  g.beginPath(); g.roundRect(30, 40, 68, 176, 14); g.fill();
  return new THREE.CanvasTexture(c);
}

// The hang tag face: dark card with the after. wordmark, like a label.
async function tagTexture(aniso, tone) {
  const light = tone === 'light';
  const fg = light ? '22,22,22' : '236,236,236';
  const w = 780, h = 1688;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = light ? '#ECECEC' : '#161616'; g.fillRect(0, 0, w, h);

  // punched hole for the string
  g.fillStyle = light ? '#d6d6d6' : '#2a2a2a';
  g.beginPath(); g.arc(w / 2, 90, 26, 0, PI * 2); g.fill();
  g.fillStyle = light ? '#bdbdbd' : '#0c0c0c';
  g.beginPath(); g.arc(w / 2, 90, 18, 0, PI * 2); g.fill();

  g.fillStyle = `rgba(${fg},.55)`;
  g.font = '500 22px Montserrat, Arial, sans-serif';
  g.textAlign = 'center';
  spaced(g, 'DIGITAL STUDIO', w / 2, 250, 9);

  // wordmark from the inline SVG symbols
  const letters = document.querySelector('#logo-letters path').getAttribute('d');
  const dot = document.querySelector('#logo-dot path').getAttribute('d');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="32 32 1032 318" width="1032" height="318"><g transform="translate(0,380) scale(0.1,-0.1)"><path fill="${light ? '#161616' : '#ECECEC'}" d="${letters}"/><path fill="#E8590C" d="${dot}"/></g></svg>`;
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  await img.decode().catch(() => {});
  const lw = 560, lh = lw * 318 / 1032;
  g.drawImage(img, (w - lw) / 2, h * 0.44 - lh / 2, lw, lh);

  g.fillStyle = `rgba(${fg},.75)`;
  g.font = '300 34px Montserrat, Arial, sans-serif';
  g.fillText("There's before.", w / 2, h * 0.44 + lh / 2 + 80);
  g.fillText("And then there's after.", w / 2, h * 0.44 + lh / 2 + 128);

  // label details at the bottom
  g.strokeStyle = `rgba(${fg},.18)`; g.lineWidth = 2;
  g.beginPath(); g.moveTo(70, h - 300); g.lineTo(w - 70, h - 300); g.stroke();
  g.fillStyle = `rgba(${fg},.55)`;
  g.font = '500 20px Montserrat, Arial, sans-serif';
  g.textAlign = 'left'; spaced(g, 'WEBSITES', 70, h - 240, 6);
  spaced(g, '3D & MOTION', 70, h - 200, 6);
  g.textAlign = 'right'; spaced(g, 'NO. 001', w - 70, h - 240, 6);
  spaced(g, 'EST. 2026', w - 70, h - 200, 6);
  // barcode
  g.fillStyle = `rgba(${fg},.8)`;
  let x = 70; let s2 = 3;
  while (x < w - 70) { const bw = 2 + ((s2 = (s2 * 7 + 3) % 11) % 4) * 2; g.fillRect(x, h - 150, bw, 70); x += bw + 4 + (s2 % 3) * 3; }

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso;
  return t;
}
function spaced(g, text, x, y, sp) {
  if ('letterSpacing' in g) { g.letterSpacing = sp + 'px'; g.fillText(text, x, y); g.letterSpacing = '0px'; return; }
  g.fillText(text.split('').join(' '), x, y);
}
