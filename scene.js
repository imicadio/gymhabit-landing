// Jedna scena na całą stronę: 448 świecących pasków przestawia się z siłowni w tarczę,
// wykres, ćwiczącą postać, kalendarz nawyków i znak aplikacji. Do tego sztanga i telefon z odbiciami.
import {
  WebGLRenderer, Scene, PerspectiveCamera, Group, Mesh, ShaderMaterial, MeshBasicMaterial, MeshStandardMaterial, MeshPhysicalMaterial,
  InstancedBufferGeometry, InstancedBufferAttribute, PlaneGeometry, CylinderGeometry, RingGeometry, LatheGeometry, ExtrudeGeometry, ShapeGeometry,
  BoxGeometry, TubeGeometry, CatmullRomCurve3, Shape, Vector2, Vector3, Color, Fog, TextureLoader, CanvasTexture, SRGBColorSpace, RepeatWrapping,
  PMREMGenerator, DirectionalLight, WebGLRenderTarget, HalfFloatType, NeutralToneMapping, DynamicDrawUsage,
  EffectComposer, RenderPass, UnrealBloomPass, OutputPass,
} from './three.js';
import { platesFor } from './hint.js';

const N = 448, BACK = '#070c0f', TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const noise = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const RND = Array.from({ length: N * 3 }, (_, i) => noise(i + 1));

/* ---------- Układy pasków ---------- */
// Każdy układ wpisuje do o: początek (0-2), koniec (3-5), grubość, jasność i barwę (0 mięta, 1 turkus, 2 żółty).

const set = (o, ax, ay, az, bx, by, bz, r, power, hue) => { o[0] = ax; o[1] = ay; o[2] = az; o[3] = bx; o[4] = by; o[5] = bz; o[6] = r; o[7] = power; o[8] = hue; };

function hall(o, i, s) {
  const side = i % 2 ? 1 : -1, k = i >> 1, beat = 0.5 + 0.5 * Math.sin(k * 0.33 - s.time * 1.1 + side);
  const h = 1.1 + RND[i] * 2.6 + beat * 1.5 + 2.2 * smooth(0, 120, k);
  const x = side * (6.4 + RND[i + N] * 0.5), z = 7 - k * 0.42;
  set(o, x, 0.12, z, x, h, z, 0.036, 0.5 + 1.5 * beat, clamp(k / 90));
}
const dial = (radius, y, z) => (o, i, s, part) => {
  const a = Math.PI / 2 - (i / N) * TAU, on = i / N < part, edge = Math.abs(i / N - part) < 0.006;
  const long = i % 56 === 0 ? 0.34 : i % 8 === 0 ? 0.14 : 0;
  const from = radius - long, to = radius + 0.42 + (on ? 0.1 * Math.sin(i * 0.21 + s.time * 2.4) : 0) + (edge ? 0.3 : 0);
  set(o, Math.cos(a) * from, y + Math.sin(a) * from, z, Math.cos(a) * to, y + Math.sin(a) * to, z, 0.014, on ? (edge ? 3 : 1.7) : 0.13, i / N);
};
const loadDial = dial(3.7, 4.1, -1.6), restDial = dial(3.0, 3.6, -0.6);
function chart(o, i, s) {
  const c = i % 56, r = (i / 56) | 0, grow = smooth(0, 1, s.p * 2.4 - c / 90 - r * 0.05);
  const h = 0.12 + (0.35 + (c / 55) ** 1.25 * 3.5 * (0.72 + RND[i] * 0.5)) * (1 - r * 0.07) * grow;
  const x = (c - 27.5) * 0.2, z = 0.6 - r * 0.55;
  set(o, x, 0.08, z, x, h, z, 0.032, (0.35 + 1.5 * (c / 55)) * (1 - r * 0.1), c / 55);
}
function wall(o, i, s) {
  const day = i >> 2, c = (day / 7) | 0, r = day % 7, k = i % 4;
  const on = RND[i] < 0.42 + c * 0.034, lit = smooth(0, 0.12, s.p * 1.5 - c / 22 - r * 0.02);
  const x = (c - 7.5) * 0.62 + (k - 1.5) * 0.115, y = 5.9 - r * 0.66, z = -0.9 + ((c - 7.5) / 7.5) ** 2 * 1.3;
  set(o, x, y - 0.21, z, x, y + 0.21, z, 0.03, on ? 0.13 + 1.6 * lit : 0.11, k / 3);
}
// Logo z pliku img/znak.svg (256 x 256) postawione w scenie.
const LOGO = 0.0196, logoAt = (x, y, z = 0) => new Vector3((x - 128) * LOGO, 4.85 + (128 - y) * LOGO, z);
const TILES = [[35, 35], [97, 35], [159, 35], [35, 97], [97, 97], [221, 159], [159, 221], [221, 221]];
const TILE = 50 * LOGO, DEEP = 0.4;
// Obrys kafelka: 28 odcinków po zaokrąglonym kwadracie.
const EDGE = Array.from({ length: 28 }, (_, i) => {
  const q = (i / 28) * TAU, c = Math.cos(q), n = Math.sin(q), l = (Math.abs(c) ** 5 + Math.abs(n) ** 5) ** 0.2;
  return [(c / l) * (TILE / 2 + 0.05), (n / l) * (TILE / 2 + 0.05)];
});
/** Świecące ramki, w które wpadają kafelki: po dwie na kafelek, z przodu i z tyłu. */
function frames(o, i, s) {
  const n = (i / 56) | 0, k = i % 28, back = i % 56 >= 28, [a, b] = [EDGE[k], EDGE[(k + 1) % 28]], at = logoAt(...TILES[n]);
  const z = back ? -DEEP / 2 : DEEP / 2, hit = s.build - landing(n), glow = hit < 0 ? 0.55 : 0.75 + 2.4 * Math.exp(-hit * 3.2);
  set(o, at.x + a[0], at.y + a[1], z, at.x + b[0], at.y + b[1], z, 0.013, glow * (back ? 0.6 : 1), clamp((at.x + a[0] + 2.5) / 5));
}

/* ---------- Przysiad ze sztangą ---------- */

const BODY = 4.5;
function joint(a, b, l1, l2, bend) {
  const d = b.clone().sub(a), len = Math.min(d.length(), l1 + l2 - 1e-3);
  d.normalize();
  const along = (l1 * l1 - l2 * l2 + len * len) / (2 * len);
  const up = bend.clone().addScaledVector(d, -bend.dot(d)).normalize();
  return a.clone().addScaledVector(d, along).addScaledVector(up, Math.sqrt(Math.max(0, l1 * l1 - along * along)));
}
/** s: 0 to stanie, 1 to pełna głębokość. Metry, twarzą do +z. */
function squat(s) {
  const lean = lerp(0.06, 0.72, s), dir = new Vector3(0, Math.cos(lean), Math.sin(lean));
  const hip = new Vector3(0, lerp(0.94, 0.42, s), lerp(-0.02, -0.34, s)), neck = hip.clone().addScaledVector(dir, 0.52);
  const bar = neck.clone().add(new Vector3(0, 0.02 - 0.05 * s, -0.09));
  const side = (x) => {
    const h = hip.clone().add(new Vector3(x * 0.1, 0, 0)), foot = new Vector3(x * 0.19, 0.07, 0), hand = bar.clone().add(new Vector3(x * 0.4, 0, 0));
    const shoulder = neck.clone().add(new Vector3(x * 0.2, -0.03, 0));
    return { h, foot, hand, shoulder, knee: joint(h, foot, 0.45, 0.44, new Vector3(x * 0.45, 0, 1)), elbow: joint(shoulder, hand, 0.27, 0.27, new Vector3(0, -1, -0.35)), toe: new Vector3(x * 0.25, 0.04, 0.2) };
  };
  return { hip, neck, bar, dir, head: neck.clone().addScaledVector(dir, 0.13).add(new Vector3(0, 0.04, 0.02)), l: side(-1), r: side(1) };
}
/** Rura z pasków: [n] dookoła, [segs] odcinków, promienie w metrach. */
function tube(out, a, b, radii, n, flat = 1, part = 0) {
  const d = b.clone().sub(a).normalize(), side = new Vector3(1, 0, 0).addScaledVector(d, -d.x).normalize(), front = d.clone().cross(side);
  const segs = radii.length - 1, at = (g, k) => {
    const q = (k / n) * TAU, r = radii[g];
    return a.clone().lerp(b, g / segs).addScaledVector(side, Math.cos(q) * r).addScaledVector(front, Math.sin(q) * r * flat).multiplyScalar(BODY);
  };
  for (let k = 0; k < n; k++) for (let g = 0; g < segs; g++) out.push([at(g, k), at(g + 1, k), part]);
}
function bodyStripes(p) {
  const out = [];
  tube(out, p.hip.clone().addScaledVector(p.dir, -0.06), p.neck, [0.15, 0.135, 0.2], 44, 0.62);
  for (const s of [p.l, p.r]) {
    tube(out, s.h, s.knee, [0.095, 0.092, 0.056], 24, 1, 1);
    tube(out, s.knee, s.foot, [0.056, 0.062, 0.034], 18, 1, 1);
    tube(out, s.shoulder, s.elbow, [0.062, 0.056, 0.04], 14);
    tube(out, s.elbow, s.hand, [0.041, 0.044, 0.028], 12);
    tube(out, s.foot.clone().add(new Vector3(0, -0.02, -0.05)), s.toe, [0.032, 0.04, 0.02], 6);
  }
  const c = p.head;
  tube(out, c.clone().add(new Vector3(0, -0.125, 0)), c.clone().add(new Vector3(0, 0.125, 0)), [0.04, 0.088, 0.1, 0.086, 0.025], 16, 1.1);
  return out;
}
const REP = 2.7;
/** Osiem powtórzeń w kółko, piąte jest za płytkie. */
const repAt = (time) => {
  const all = time / REP, n = Math.floor(all) % 9, t = all % 1; // dziewiąty cykl to oddech
  return { n, depth: n === 8 ? 0 : (n === 4 ? 0.5 : 1) * 0.5 * (1 - Math.cos(t * TAU)), done: n === 8 ? 8 : n + (t > 0.85 ? 1 : 0), short: n === 4 && t > 0.45 };
};
let bodyNow = [];
function person(o, i, s) {
  const [a, b, leg] = bodyNow[i];
  set(o, a.x, a.y, a.z, b.x, b.y, b.z, 0.013, s.rep.short && leg ? 1.5 : 1.15, s.rep.short && leg ? 2 : clamp(1 - a.y / 7));
}

/* ---------- Rozdziały: kamera, sztanga, telefon ---------- */
// eye to kierunek kamery, fit to szerokość i wysokość kadru. bar i phone: x, y, z, obrót x, obrót y, skala.

const CHAPTERS = [
  { shape: hall, eye: [-0.1, 0.13, 1], look: [0, 1.75, 0], fit: [8.4, 6.6], bar: [-0.3, 1, 0.4, 0, 0.98, 1], phone: [13, 4, 2, 0, -2, 1], kg: 140 },
  { shape: (o, i, s) => loadDial(o, i, s, s.kg / 220), eye: [0.34, 0.06, 1], look: [0, 4.1, 0], fit: [10.6, 9.4], bar: [0, 4.1, 0, 0, 0, 1], phone: [13, 4, 2, 0, -2, 1] },
  { shape: (o, i, s) => restDial(o, i, s, s.rest / 90), eye: [0.12, 0.02, 1], look: [0, 3.6, 0], fit: [7.4, 7.5], bar: [0, 15, -3, 0, 0, 1], phone: [0, 3.6, 0.6, 0, TAU - 0.24, 1.14], screen: 0 },
  { shape: chart, eye: [-0.42, 0.3, 1], look: [0.2, 2.3, 0], fit: [11, 7.4], bar: [0, 15, -3, 0, 0, 1], phone: [1.2, 2.95, 2.9, -0.04, TAU - 0.42, 1.12], screen: 1 },
  { shape: person, eye: [0.8, 0.1, 1], look: [0.2, 3.9, 0], fit: [11.6, 9.4], bar: [0, 6.6, 0, 0, 0, 1], phone: [-2.6, 0.95, 4.2, -0.16, TAU * 1.5 - 0.5, 0.42], screen: 1 },
  { shape: wall, eye: [-0.3, 0.02, 1], look: [0, 3.9, 0], fit: [10.6, 7.4], bar: [0, 15, -3, 0, 0, 1], phone: [2.2, 3.5, 2.5, 0, TAU * 2 - 0.4, 1.08], screen: 2 },
  { shape: frames, eye: [-0.3, 0.05, 1], look: [0, 3.75, 0], fit: [9.4, 8.6], bar: [0, 1, 0.6, 0, 0.22, 1], phone: [13, 4, 2, 0, TAU * 2, 0.9], kg: 140 },
];

/* ---------- Modele ---------- */

function environment(renderer) {
  const room = new Scene(), box = new BoxGeometry();
  const light = (x, y, z, w, h, d, color, power) => {
    const m = new Mesh(box, new MeshBasicMaterial({ color: new Color(color).multiplyScalar(power) }));
    m.position.set(x, y, z); m.scale.set(w, h, d); room.add(m);
  };
  light(0, 0, 0, 40, 40, 40, '#1b2a2e', 1);
  room.children[0].material.side = 1;
  for (let i = 0; i < 7; i++) light(-9 + i * 3, 9, -2 + (i % 2) * 4, 0.35, 0.2, 15, i % 2 ? '#5cf2b8' : '#d9fbff', 13);
  for (let i = 0; i < 6; i++) { light(-12, 1, -10 + i * 4, 0.2, 9, 0.3, '#5ad1dc', 12); light(12, 1, -10 + i * 4, 0.2, 9, 0.3, '#5cf2b8', 9); }
  light(0, 4, 15, 14, 5, 0.2, '#ffffff', 1.5); light(-13, 5, 6, 0.2, 7, 5, '#ffffff', 1.3);
  const maker = new PMREMGenerator(renderer), map = maker.fromScene(room, 0.015).texture;
  maker.dispose();
  return map;
}
function draw(w, h, paint) {
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
  paint(canvas.getContext('2d'));
  const map = new CanvasTexture(canvas);
  map.anisotropy = 8;
  return map;
}
function faceMap(kg) {
  return draw(1024, 1024, (g) => {
    g.translate(512, 512);
    g.fillStyle = '#eafcff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const arc = (text, from, size, step) => { g.font = `800 ${size}px Gabarito, sans-serif`; [...text].forEach((ch, i) => { g.save(); g.rotate(from + (i - (text.length - 1) / 2) * step); g.fillText(ch, 0, -372); g.restore(); }); };
    const label = `${String(kg).replace('.', ',')} kg`;
    arc('GymHabit', 0, 104, 0.2); arc(label, Math.PI, 104, 0.2);
    g.strokeStyle = '#5ad1dc'; g.lineWidth = 9;
    for (const m of [-1, 1]) { g.beginPath(); g.arc(0, 0, 372, m > 0 ? -0.52 : Math.PI - 0.52, m > 0 ? 0.52 : Math.PI + 0.52); g.stroke(); }
  });
}
// Średnica i grubość talerzy, od największego. Pierwszy może wejść cztery razy na stronę.
const PLATE = { 25: [1, 0.3], 20: [1, 0.25], 15: [0.9, 0.21], 10: [0.74, 0.18], 5: [0.56, 0.14], 2.5: [0.44, 0.1], 1.25: [0.35, 0.08] };
const POOL = [25, 25, 25, 25, 20, 15, 10, 5, 2.5, 1.25];

function plateModels() {
  const rubber = new MeshStandardMaterial({ color: '#2b3438', roughness: 0.4, metalness: 0.2 });
  const steel = new MeshStandardMaterial({ color: '#c9d6d9', roughness: 0.2, metalness: 1 });
  return Object.fromEntries(Object.entries(PLATE).map(([kg, [r, w]]) => {
    const h = w / 2, e = 0.03;
    const body = new LatheGeometry([[0.24, -h * 0.7], [r * 0.52, -h * 0.7], [r * 0.56, -h * 0.5], [r * 0.86, -h * 0.5], [r * 0.9, -h], [r - e, -h], [r, -h + e], [r, h - e], [r - e, h], [r * 0.9, h], [r * 0.86, h * 0.5], [r * 0.56, h * 0.5], [r * 0.52, h * 0.7], [0.24, h * 0.7]].map((p) => new Vector2(...p)), 72).rotateZ(-Math.PI / 2);
    const hub = new LatheGeometry([[0.115, -h * 0.8], [0.25, -h * 0.8], [0.25, h * 0.8], [0.115, h * 0.8], [0.115, -h * 0.8]].map((p) => new Vector2(...p)), 40).rotateZ(-Math.PI / 2);
    const face = new RingGeometry(r * 0.56, r * 0.88, 72).rotateY(Math.PI / 2).translate(h * 0.5 + 0.006, 0, 0);
    const print = new MeshBasicMaterial({ map: faceMap(kg), transparent: true, opacity: 0.92 });
    return [kg, () => { const g = new Group(); g.add(new Mesh(body, rubber), new Mesh(hub, steel), new Mesh(face, print)); return g; }];
  }));
}
const SLEEVE = 2.9;
function barbell(models) {
  const group = new Group(), turn = (g) => g.rotateZ(Math.PI / 2);
  const knurl = draw(64, 64, (g) => { g.fillStyle = '#888'; g.fillRect(0, 0, 64, 64); g.strokeStyle = '#111'; g.lineWidth = 9; for (const d of [-64, 0, 64]) { g.beginPath(); g.moveTo(d, 0); g.lineTo(d + 64, 64); g.moveTo(d + 64, 0); g.lineTo(d, 64); g.stroke(); } });
  knurl.wrapS = knurl.wrapT = RepeatWrapping; knurl.repeat.set(7, 90);
  const chrome = new MeshStandardMaterial({ color: '#cfdcdf', roughness: 0.24, metalness: 1, envMapIntensity: 0.8 });
  const grip = new MeshStandardMaterial({ color: '#aab7ba', roughness: 0.34, metalness: 1, bumpMap: knurl, bumpScale: 1.4 });
  const add = (geometry, material, x) => { const m = new Mesh(turn(geometry), material); m.position.x = x; group.add(m); };
  add(new CylinderGeometry(0.063, 0.063, SLEEVE * 2, 28), grip, 0);
  for (const s of [-1, 1]) {
    add(new CylinderGeometry(0.11, 0.11, 1.95, 36), chrome, s * (SLEEVE + 0.97));
    add(new CylinderGeometry(0.19, 0.19, 0.16, 36), chrome, s * (SLEEVE - 0.04));
  }
  const plates = [-1, 1].flatMap((side) => POOL.map((kg, slot) => {
    const mesh = models[kg]();
    if (side < 0) mesh.rotation.y = Math.PI;
    group.add(mesh);
    return { mesh, side, kg, slot, w: PLATE[kg][1] };
  }));
  return { group, plates };
}

function rounded(shape, w, h, r) {
  const x = -w / 2, y = -h / 2;
  shape.moveTo(x + r, y).lineTo(x + w - r, y).absarc(x + w - r, y + r, r, -Math.PI / 2, 0).lineTo(x + w, y + h - r).absarc(x + w - r, y + h - r, r, 0, Math.PI / 2)
    .lineTo(x + r, y + h).absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI).lineTo(x, y + r).absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
  return shape;
}
function phoneModel(screens) {
  const group = new Group(), W = 2.06, H = 4.36, T = 0.2;
  const frame = new MeshStandardMaterial({ color: '#dbe7ea', roughness: 0.26, metalness: 1 });
  const back = new MeshPhysicalMaterial({ color: '#12343a', roughness: 0.32, metalness: 0.4, clearcoat: 1, clearcoatRoughness: 0.12 });
  const slab = (w, h, r, depth, bevel, material, z) => {
    const m = new Mesh(new ExtrudeGeometry(rounded(new Shape(), w - bevel * 2, h - bevel * 2, r - bevel), { depth: depth - bevel * 2, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 5, curveSegments: 20 }).translate(0, 0, -depth / 2 + bevel), material);
    m.position.z = z; group.add(m); return m;
  };
  slab(W, H, 0.36, T, 0.045, frame, 0);
  slab(W - 0.09, H - 0.09, 0.32, 0.02, 0.005, back, -T / 2 - 0.002);
  const flat = (w, h, r, z, material) => { const m = new Mesh(new ShapeGeometry(rounded(new Shape(), w, h, r), 20), material); m.position.z = z; group.add(m); return m; };
  flat(W - 0.05, H - 0.05, 0.335, T / 2 + 0.002, new MeshStandardMaterial({ color: '#020304', roughness: 0.1, metalness: 0.3 }));
  const sw = W - 0.15, sh = H - 0.15, glass = flat(sw, sh, 0.29, T / 2 + 0.006, new MeshBasicMaterial({ map: screens[0] }));
  const uv = glass.geometry.attributes.uv, at = glass.geometry.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, at.getX(i) / sw + 0.5, at.getY(i) / sh + 0.5);
  flat(0.56, 0.15, 0.075, T / 2 + 0.008, new MeshBasicMaterial({ color: '#000' })).position.y = sh / 2 - 0.19;
  // Tył: wyspa z trzema obiektywami.
  slab(0.98, 0.98, 0.26, 0.08, 0.02, back, -T / 2 - 0.03).position.set(0.44, 1.56, -T / 2 - 0.03);
  const lens = new MeshPhysicalMaterial({ color: '#020507', roughness: 0.05, metalness: 0.6, clearcoat: 1 });
  for (const [x, y] of [[0.66, 1.79], [0.66, 1.33], [0.22, 1.56]]) {
    const ring = new Mesh(new CylinderGeometry(0.19, 0.19, 0.08, 36).rotateX(Math.PI / 2), frame), eye = new Mesh(new CylinderGeometry(0.15, 0.15, 0.09, 36).rotateX(Math.PI / 2), lens);
    ring.position.set(x, y, -T / 2 - 0.09); eye.position.set(x, y, -T / 2 - 0.095);
    group.add(ring, eye);
  }
  return { group, show: (i) => { glass.material.map = screens[i]; } };
}

/* ---------- Logo, które układa się z kafelków ---------- */

const FALL = 0.5, landing = (n) => 0.1 + n * 0.14 + FALL, DRAWN = landing(7);
// Chwile, w których siada każdy kafelek i kończy się rysować znak.
const HITS = [...TILES.map((_, n) => landing(n)), DRAWN + 0.75];
const settle = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2);
function logoModel() {
  const group = new Group(), bevel = 0.05;
  const lit = (color, glow) => new MeshStandardMaterial({ color, roughness: 0.3, metalness: 0.1, emissive: new Color(color), emissiveIntensity: glow });
  const cube = new ExtrudeGeometry(rounded(new Shape(), TILE - bevel * 2, TILE - bevel * 2, 12 * LOGO - bevel), { depth: DEEP - bevel * 2, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 4, curveSegments: 10 }).translate(0, 0, bevel - DEEP / 2);
  const dark = lit('#2b5f66', 0.35), teal = lit('#5cd0dc', 0.22), white = lit('#e6eef0', 0.18);
  const add = (geometry, material) => { const m = new Mesh(geometry, material); group.add(m); return m; };
  const tiles = TILES.map((at) => ({ mesh: add(cube, dark), at: logoAt(...at) }));
  const ball = new LatheGeometry(Array.from({ length: 25 }, (_, i) => new Vector2(Math.sin((i / 24) * Math.PI), -Math.cos((i / 24) * Math.PI)).multiplyScalar(31 * LOGO)), 48);
  const stick = new CylinderGeometry(16 * LOGO, 16 * LOGO, 1, 32).translate(0, 0.5, 0);
  const [l, m, r] = [logoAt(35, 159, 0.1), logoAt(97, 221, 0.1), logoAt(221, 35, 0.1)];
  const balls = [[l, 0, teal], [m, 0.25, teal], [r, 0.6, white]].map(([at, wait, material]) => { const mesh = add(ball, material); mesh.position.copy(at); return { mesh, wait }; });
  const sticks = [[l, m, 0.08, 0.2], [m, r, 0.3, 0.36]].map(([a, b, wait, time]) => {
    const mesh = add(stick, teal), d = b.clone().sub(a), length = d.length();
    mesh.position.copy(a); mesh.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), d.normalize());
    return { mesh, length, wait, time };
  });
  return {
    group,
    build(time) {
      tiles.forEach(({ mesh, at }, n) => {
        const t = clamp((time - landing(n) + FALL) / FALL), away = 1 - settle(t), side = n % 2 ? 1 : -1;
        mesh.visible = t > 0;
        mesh.position.set(at.x + side * away * 1.6, at.y + away * 2.6, at.z + away * 6);
        mesh.rotation.set(away * 2.4, away * side * 2.8, away * side);
      });
      balls.forEach(({ mesh, wait }) => { const t = settle(clamp((time - DRAWN - wait) / 0.3)); mesh.visible = t > 0; mesh.scale.setScalar(Math.max(0.001, t)); });
      sticks.forEach(({ mesh, length, wait, time: span }) => { const t = smooth(0, span, time - DRAWN - wait); mesh.visible = t > 0; mesh.scale.y = Math.max(0.001, t * length); });
    },
  };
}

/* ---------- Paski: jedna geometria, jeden shader ---------- */

const stripeVertex = /* glsl */ `
  attribute vec3 aA, aB, aLook;
  uniform float uFlip, uPx;
  varying vec2 vAt; varying vec3 vLook; varying float vLen, vFar;
  void main() {
    vec3 a = aA, b = aB; a.y *= uFlip; b.y *= uFlip;
    vec4 va = viewMatrix * vec4(a, 1.), vb = viewMatrix * vec4(b, 1.);
    vec3 axis = vb.xyz - va.xyz; float len = max(length(axis), 1e-4); axis /= len;
    vec3 mid = mix(va.xyz, vb.xyz, uv.y), side = cross(axis, normalize(-mid));
    side = length(side) > 1e-3 ? normalize(side) : vec3(1., 0., 0.);
    // Nigdy cieńszy niż ok. 1,2 piksela, za to ciemniejszy: bez migotania w oddali.
    float px = -mid.z * uPx * 1.2, r = max(aLook.x, px);
    vec3 pos = mid + side * position.x * 2. * r + axis * (uv.y - .5) * 2. * r;
    vAt = vec2(position.x * 2., (uv.y * (len + 2. * r) - r) / r); vLen = len / r; vLook = vec3(aLook.x / r, aLook.yz); vFar = -mid.z;
    gl_Position = projectionMatrix * vec4(pos, 1.);
  }`;
const stripeFragment = /* glsl */ `
  uniform float uFade, uFog; uniform vec3 uBack;
  varying vec2 vAt; varying vec3 vLook; varying float vLen, vFar;
  void main() {
    float y = vAt.y < 0. ? vAt.y : max(0., vAt.y - vLen), d = length(vec2(vAt.x, y));
    if (d > 1.) discard;
    vec3 mint = vec3(.107, .888, .479), teal = vec3(.102, .638, .716), yellow = vec3(.956, .604, .007);
    vec3 c = vLook.z > 1. ? mix(teal, yellow, vLook.z - 1.) : mix(mint, teal, vLook.z);
    c = mix(c, vec3(1.), .32 * smoothstep(.8, .0, d) * min(vLook.y, 1.)) * vLook.y * mix(.45, 1., vLook.x);
    gl_FragColor = vec4(mix(uBack, c * uFade, exp(-vFar * uFog)), 1.);
  }`;

/* ---------- Scena ---------- */

export async function startScene(canvas, sections, { still, onRest, onSum, onRep }) {
  const renderer = new WebGLRenderer({ canvas, powerPreference: 'high-performance' });
  renderer.toneMapping = NeutralToneMapping;
  await document.fonts.load('800 100px Gabarito').catch(() => {});

  const scene = new Scene(), camera = new PerspectiveCamera(32, 1, 0.1, 160);
  scene.background = new Color(BACK);
  scene.fog = new Fog(BACK, 24, 90);
  scene.environment = environment(renderer);
  const key = new DirectionalLight('#f1fdff', 2.2);
  key.position.set(4, 9, 7);
  scene.add(key);

  const models = plateModels();
  // Telefon i logo dochodzą w addRest(), gdy pierwszy ekran już świeci.
  const bars = [barbell(models), barbell(models)], phones = [], logos = [];
  // Odbicie w podłodze to druga kopia do góry nogami pod półprzezroczystą płytą.
  const mirror = new Group();
  mirror.scale.y = -1;
  mirror.add(bars[1].group);
  scene.add(bars[0].group, mirror);

  const quad = new PlaneGeometry(1, 1), stripes = new InstancedBufferGeometry();
  stripes.index = quad.index;
  stripes.setAttribute('position', quad.attributes.position);
  stripes.setAttribute('uv', quad.attributes.uv);
  stripes.instanceCount = N;
  const [aA, aB, aLook] = ['aA', 'aB', 'aLook'].map((name) => {
    const attribute = new InstancedBufferAttribute(new Float32Array(N * 3), 3).setUsage(DynamicDrawUsage);
    stripes.setAttribute(name, attribute);
    return attribute;
  });
  const uPx = { value: 0.001 };
  for (const [flip, fade] of [[1, 1], [-1, 0.75]]) {
    const mesh = new Mesh(stripes, new ShaderMaterial({ vertexShader: stripeVertex, fragmentShader: stripeFragment, side: 2, uniforms: { uFlip: { value: flip }, uFade: { value: fade }, uFog: { value: 0.016 }, uBack: { value: new Color(BACK) }, uPx } }));
    mesh.frustumCulled = false;
    scene.add(mesh);
  }
  const floor = new Mesh(new PlaneGeometry(240, 240).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: BACK, transparent: true, opacity: 0.8 }));
  scene.add(floor);

  // Tor ciężaru: żółta linia przy końcu gryfu.
  const path = new CatmullRomCurve3(Array.from({ length: 12 }, (_, i) => squat(i / 11).bar.multiplyScalar(BODY).setX(SLEEVE + 2)));
  const trail = new Mesh(new TubeGeometry(path, 60, 0.03, 8), new MeshBasicMaterial({ color: new Color('#facc15').multiplyScalar(1.05) }));
  scene.add(trail);

  const composer = new EffectComposer(renderer, new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4 }));
  const bloom = new UnrealBloomPass(new Vector2(1, 1), 0.55, 0.65, 0.95);
  composer.addPass(new RenderPass(scene, camera)); composer.addPass(bloom); composer.addPass(new OutputPass());

  let ratio = Math.min(devicePixelRatio, 1.75), width = 0, height = 0, tops = [];
  function resize() {
    width = canvas.clientWidth; height = canvas.clientHeight;
    renderer.setPixelRatio(ratio); renderer.setSize(width, height, false);
    composer.setPixelRatio(ratio); composer.setSize(width, height);
    camera.aspect = width / height;
    // Na telefonie obraz dostaje dokładnie tyle miejsca, ile zostaje nad tekstem.
    tops = sections.map((s) => clamp(s.firstElementChild.firstElementChild.offsetTop / height, 0.24, 0.6));
    uPx.value = (Math.tan((camera.fov * Math.PI) / 360) * 2) / (height * ratio) / 2;
  }

  /* ---------- Stan ---------- */

  const state = { time: 0, p: 0, kg: 62.5, rest: 90, rep: repAt(0), build: 0 };
  let shake = 0, pulseAt = -9, shown = -1;
  const pointer = { x: 0, y: 0 }, eased = { x: 0, y: 0 };
  addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { pointer.x = (e.clientX / innerWidth) * 2 - 1; pointer.y = (e.clientY / innerHeight) * 2 - 1; } }, { passive: true });
  const pulse = () => { pulseAt = state.time; };
  addEventListener('pointerdown', (e) => { if (!e.target.closest('a, button, #cover')) pulse(); });

  /** Rozdział i postęp: at = 2,4 to 40% drogi z trzeciego układu do czwartego. */
  function where() {
    const vh = innerHeight;
    let index = 0;
    const boxes = sections.map((s) => s.getBoundingClientRect());
    boxes.forEach((b, i) => { if (b.top <= 0) index = i; });
    const box = boxes[index], room = Math.max(1, box.height - vh), next = boxes[index + 1];
    const p = clamp(-box.top / room);
    // Treść między scenami zasłania obraz, więc następny układ czeka już gotowy pod spodem.
    const mix = next ? clamp(1 - next.top / vh) : 0;
    sections.forEach((s, i) => {
      const copy = s.firstElementChild;
      const seen = i === index ? 1 - smooth(0.08, 0.5, mix) : i === index + 1 ? smooth(0.6, 0.96, mix) : i < index ? 0 : +(i === 0);
      copy.style.opacity = seen; copy.style.visibility = seen < 0.01 ? 'hidden' : '';
    });
    return { index, mix: still ? Math.round(mix) : mix, p };
  }

  /* ---------- Talerze ---------- */

  const slots = bars[0].plates.map(() => ({ x: 7, v: 0, on: 0, goal: null, wait: 0 }));
  let stacked = null;
  function stack(kg) {
    if (kg === stacked) return;
    stacked = kg;
    const wanted = platesFor(kg);
    for (const side of [0, 1]) {
      let x = SLEEVE + 0.06, order = 0;
      const left = [...wanted];
      POOL.forEach((plate, slot) => {
        const s = slots[side * POOL.length + slot], hit = left.indexOf(plate);
        if (hit < 0) { s.goal = null; return; }
        left.splice(hit, 1);
        const w = PLATE[plate][1];
        if (s.goal === null) { s.wait = still ? 0 : order++ * 0.13; s.x = Math.max(s.x, SLEEVE + 4); s.v = 0; }
        s.goal = x + w / 2; x += w + 0.015;
      });
    }
  }
  function movePlates(dt) {
    slots.forEach((s, i) => {
      if (s.wait > 0) s.wait -= dt;
      else if (s.goal === null) { s.v += 40 * dt; s.x += s.v * dt; s.on = Math.max(0, s.on - dt * 4); if (s.on === 0) { s.x = SLEEVE + 4; s.v = 0; } }
      else {
        s.on = Math.min(1, s.on + dt * 7);
        s.v -= 60 * dt; s.x += s.v * dt;
        if (s.x <= s.goal) { if (s.v < -4) { shake = Math.min(1, shake + 0.32); pulse(); } s.x = s.goal; s.v = s.v < -2 ? -s.v * 0.16 : 0; }
        if (still) s.x = s.goal;
      }
      for (const b of bars) { const { mesh, side } = b.plates[i]; mesh.visible = s.on > 0.01; mesh.position.x = side * s.x; mesh.scale.setScalar(Math.max(0.01, s.on)); }
    });
  }

  /* ---------- Klatka ---------- */

  const from = new Float32Array(9), to = new Float32Array(9), eye = new Vector3(), look = new Vector3(), dirA = new Vector3(), dirB = new Vector3();
  const tan = () => Math.tan((camera.fov * Math.PI) / 360);
  const place = (group, a, b, t, lift = 0) => {
    group.position.set(lerp(a[0], b[0], t), lerp(a[1], b[1], t) + lift, lerp(a[2], b[2], t));
    group.rotation.set(lerp(a[3], b[3], t), lerp(a[4], b[4], t), 0);
    group.scale.setScalar(lerp(a[5], b[5], t));
    group.visible = group.position.y < 11 && group.position.x < 11;
  };

  function frame(dt) {
    state.time += dt;
    const { index, mix, p } = where(), a = CHAPTERS[index], b = CHAPTERS[Math.min(index + 1, CHAPTERS.length - 1)];
    const near = mix > 0.5 ? b : a, nearIndex = mix > 0.5 ? index + 1 : index;
    state.p = mix > 0.5 ? 0 : p;
    state.rest = near === CHAPTERS[2] ? 90 * (1 - state.p) : 90;
    state.rep = repAt(state.time);
    if (nearIndex !== shown) { shown = nearIndex; if (near.screen !== undefined) phones.forEach((x) => x.show(near.screen)); }
    onRest(Math.ceil(state.rest)); onSum(smooth(0, 0.7, state.p)); onRep(state.rep);
    stack(near.kg ?? state.kg);
    movePlates(dt);

    // Logo układa się od nowa za każdym razem, gdy koniec strony wjeżdża na ekran.
    const last = CHAPTERS.length - 1, before = state.build;
    if (index === last || (index === last - 1 && mix > 0.78)) state.build = still ? 99 : before + dt;
    else if (index < last - 1 || mix < 0.4) state.build = 0;
    if (!still) for (const hit of HITS) if (before < hit && state.build >= hit) { shake = Math.min(1, shake + (hit === HITS.at(-1) ? 0.5 : 0.16)); if (hit === HITS.at(-1)) pulse(); }
    for (const x of logos) { x.group.visible = state.build > 0; x.build(state.build); }

    const depth = state.rep.depth, bodyPose = squat(depth);
    if (a.shape === person || b.shape === person) bodyNow = bodyStripes(bodyPose);
    const t = smooth(0, 1, mix), wave = (state.time - pulseAt) * 1.4;
    for (let i = 0; i < N; i++) {
      const j = i * 3;
      // Układ, z którego wychodzimy, jest skończony (p = 1), a następny dopiero się zaczyna (p = 0).
      const s = clamp(t * 1.5 - RND[i + 2 * N] * 0.5), e = s * s * (3 - 2 * s), arc = Math.sin(e * Math.PI);
      if (e < 1) { state.p = p; a.shape(from, i, state); }
      if (e > 0) { state.p = 0; b.shape(to, i, state); }
      const u = e === 0 ? from : e === 1 ? to : null;
      const ox = arc * (RND[i] - 0.5) * 5, oy = arc * RND[i + N] * 2.2, oz = arc * (RND[i + 2 * N] - 0.3) * 4;
      const v = (k) => (u ? u[k] : lerp(from[k], to[k], e));
      aA.array[j] = v(0) + ox; aA.array[j + 1] = v(1) + oy; aA.array[j + 2] = v(2) + oz;
      aB.array[j] = v(3) + ox; aB.array[j + 1] = v(4) + oy; aB.array[j + 2] = v(5) + oz;
      // Na wejściu światła zapalają się po kolei w głąb sali.
      const wake = still ? 1 : smooth(0, 0.25, state.time - 0.15 - (i >> 1) * 0.003), flash = Math.exp(-(((i / N) - wave) ** 2) * 90) * 1.6 * Math.exp(-wave);
      aLook.array[j] = v(6); aLook.array[j + 1] = v(7) * (0.04 + 0.96 * wake) * (1 + flash) + arc * 0.4; aLook.array[j + 2] = v(8);
    }
    aA.needsUpdate = aB.needsUpdate = aLook.needsUpdate = true;

    const weight = a.shape === person ? 1 - t : b.shape === person ? t : 0;
    const float = still ? 0 : Math.sin(state.time * 1.2) * 0.07;
    for (const { group } of bars) {
      place(group, a.bar, b.bar, t, near === CHAPTERS[1] ? float : 0);
      group.position.y = lerp(group.position.y, bodyPose.bar.y * BODY, weight ** 3); group.position.z = lerp(group.position.z, bodyPose.bar.z * BODY, weight ** 3);
    }
    for (const { group } of phones) {
      place(group, a.phone, b.phone, t, a.shape === person && mix < 0.5 ? 0 : float);
      group.rotation.y += eased.x * 0.16; group.rotation.x += eased.y * 0.08;
    }
    trail.visible = weight > 0.96;

    eased.x += (pointer.x - eased.x) * Math.min(1, dt * 4); eased.y += (pointer.y - eased.y) * Math.min(1, dt * 4);
    shake *= Math.exp(-dt * 7);
    // Kadr: na szerokim ekranie prawa część okna, na telefonie górna. Tekst ma resztę dla siebie.
    const wide = width > 900, bar = 66 / height, top = lerp(tops[index], tops[Math.min(index + 1, tops.length - 1)], t);
    const centre = wide ? [0.69, 0.52] : [0.5, (bar + top) / 2];
    canvas.nextElementSibling.style.setProperty('--top', `${top * 100}%`);
    const far = (i) => { const [w, h] = CHAPTERS[i].fit; return Math.max(h / (wide ? 0.94 : tops[i] - bar), w / (wide ? 0.6 : 0.98) / camera.aspect) / (2 * tan()); };
    dirA.fromArray(a.eye).normalize(); dirB.fromArray(b.eye).normalize();
    eye.copy(dirA).lerp(dirB, t).normalize();
    look.fromArray(a.look).lerp(dirB.fromArray(b.look), t);
    const drift = still ? 0 : (p - 0.5) * 0.12;
    eye.applyAxisAngle(camera.up, drift * (1 - t) - eased.x * 0.07).multiplyScalar(lerp(far(index), far(Math.min(index + 1, CHAPTERS.length - 1)), t));
    camera.position.copy(look).add(eye);
    camera.position.y = Math.max(0.35, camera.position.y - eased.y * 0.5);
    if (!still) { camera.position.x += Math.sin(state.time * 61) * shake * 0.07; camera.position.y += Math.sin(state.time * 73) * shake * 0.07; }
    camera.lookAt(look);
    camera.setViewOffset(width, height, (0.5 - centre[0]) * width, (0.5 - centre[1]) * height, width, height);
    scene.environmentRotation.y = state.time * 0.05 + (index + mix) * 0.9;
    composer.render(dt);
  }

  // Shadery kompilują się w tle, żeby strona w tym czasie się nie zacinała.
  const compile = (object) => {
    renderer.setRenderTarget(composer.renderTarget1);
    const done = renderer.compileAsync(object, camera, scene);
    renderer.setRenderTarget(null);
    return done;
  };
  async function addRest() {
    const loader = new TextureLoader();
    const screens = await Promise.all(['trening', 'podsumowanie', 'nawyki'].map(async (name) => {
      const map = await loader.loadAsync(new URL(`img/${name}.webp`, import.meta.url).href);
      map.colorSpace = SRGBColorSpace; map.anisotropy = 8;
      return map;
    }));
    const newPhones = [phoneModel(screens), phoneModel(screens)], newLogos = [logoModel(), logoModel()];
    const [front, back] = [0, 1].map((i) => new Group().add(newPhones[i].group, newLogos[i].group));
    await compile(front);
    screens.forEach((map) => renderer.initTexture(map));
    scene.add(front); mirror.add(back);
    phones.push(...newPhones); logos.push(...newLogos);
    shown = -1; state.build = 0;
  }

  resize();
  await compile(scene);
  // Chowający się pasek Safari też zgłasza zmianę rozmiaru, a obraz się wtedy nie zmienia.
  addEventListener('resize', () => { if (canvas.clientWidth !== width || canvas.clientHeight !== height) resize(); });
  document.fonts.ready.then(resize);
  const cover = document.querySelector('#cover');
  const hidden = () => { const b = cover.getBoundingClientRect(); return b.top <= 0 && b.bottom >= innerHeight; };
  let last = performance.now(), slow = 0, frames = 0;
  renderer.setAnimationLoop((now) => {
    const raw = (now - last) / 1000;
    last = now;
    if (hidden()) return;
    // Gdy telefon nie nadąża, zmniejszam rozdzielczość zamiast gubić klatki.
    if (++frames > 40 && raw < 0.25) { slow = lerp(slow, raw, 0.05); if (slow > 0.024 && ratio > 0.9) { ratio = Math.max(0.9, ratio * 0.8); slow = 0.012; frames = 0; resize(); } }
    frame(still ? 0 : Math.min(raw, 0.05));
  });
  addRest().catch(console.error);
  return { load: (kg) => { state.kg = kg; } };
}
