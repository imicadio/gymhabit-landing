// Jedna scena 3D na całą stronę. 112 klocków (16 tygodni × 7 dni) i 13 kulek ze
// znaku GymHabit układa się w kolejne rzeczy: logo, wykres, sylwetkę, kalendarz.
import {
  WebGLRenderer, Scene, PerspectiveCamera, Fog, Group, InstancedMesh, Mesh,
  MeshPhysicalMaterial, MeshStandardMaterial, SphereGeometry, CylinderGeometry,
  TorusGeometry, TubeGeometry, Curve, CatmullRomCurve3, Matrix4, Vector3, Quaternion, Euler,
  Color, DirectionalLight, HemisphereLight, PMREMGenerator, PCFShadowMap,
  RoundedBoxGeometry, RoomEnvironment,
} from './vendor/three.js';

const COLS = 16, ROWS = 7, COUNT = COLS * ROWS;
const TEAL = '#5cd0dc', TILE = '#2b5f66', WHITE = '#f2f5f6', TRAIL = '#facc15';
const LEVELS = ['#16343a', '#1f525a', '#2b7a84', '#40a8b4', '#5cd0dc'].map((c) => new Color(c));

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
// Stały szum: ten sam układ przy każdym wejściu.
const noise = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

/* ---------- Układy klocków ---------- */

const logo = (x, y, z = 0) => new Vector3((x - 128) / 64, (256 - y) / 64 + 0.12, z);
const LOGO_TILES = [[35, 35], [97, 35], [159, 35], [35, 97], [97, 97], [221, 159], [159, 221], [221, 221]];
// Klocki z rogów podłogi, żeby pod znakiem nie było dziur.
const LOGO_INDEX = new Map([0, 1, 2, 16, 17, 95, 110, 111].map((i, k) => [i, k]));

function floor(i, pitch, color, height = 0.12) {
  const c = i % COLS, r = Math.floor(i / COLS);
  return {
    p: new Vector3((c - 7.5) * pitch, height / 2 - 0.12, (r - 3) * pitch),
    s: new Vector3(pitch * 0.86, height, pitch * 0.86), color,
  };
}

function logoTile(i, floorColor) {
  const k = LOGO_INDEX.get(i);
  if (k === undefined) return floor(i, 0.97, floorColor);
  return { p: logo(...LOGO_TILES[k]), s: new Vector3(0.78, 0.78, 0.42), color: new Color(TILE) };
}

function bar(i) {
  const c = i % COLS, r = Math.floor(i / COLS);
  const v = clamp(0.12 + (c / 15) * 0.55 + (noise(i) - 0.45) * 0.42 - Math.abs(r - 3) * 0.05, 0.03, 1);
  return floor(i, 0.62, LEVELS[clamp(Math.round(v * 5), 0, 4)], 0.12 + v * 2.7);
}

function calendar(i) {
  const c = i % COLS, r = Math.floor(i / COLS);
  const level = clamp(Math.floor(noise(i + 7) * 3.2 + (c / 15) * 2.2), 0, 4);
  return {
    p: new Vector3((c - 7.5) * 0.62, 4.15 - r * 0.62, 0),
    s: new Vector3(0.53, 0.53, 0.16 + level * 0.07), color: LEVELS[level],
  };
}

const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const TILES = [
  range(COUNT, (i) => logoTile(i, LEVELS[0])),
  range(COUNT, bar),
  range(COUNT, (i) => floor(i, 0.62, LEVELS[noise(i) > 0.8 ? 1 : 0])),
  range(COUNT, calendar),
  range(COUNT, (i) => logoTile(i, LEVELS[1 + Math.floor(noise(i + 3) * 3.99)])),
];

/* ---------- Kulki i łączniki ---------- */

// 0-2 lewa noga (kostka, kolano, biodro), 3-5 prawa, 6-7 barki, 8-9 lewa ręka, 10-11 prawa, 12 głowa
const BONES = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [2, 6], [3, 7], [6, 7], [6, 8], [8, 9], [7, 10], [10, 11]];
// Do której z trzech kulek znaku trafia każdy staw: 0 lewa, 1 dolna, 2 górna biała.
const SIGN = [0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 2, 2, 2];
const HAND = 11, HEAD = 12;

const onSign = (a, b, c) => SIGN.map((k) => [a, b, c][k].clone());
const SIGN_POINTS = [logo(35, 159, 0.1), logo(97, 221, 0.1), logo(221, 35, 0.1)];

/** Trzeci punkt trójkąta o bokach [l1] i [l2]: łokieć albo kolano. */
function joint(a, b, l1, l2, bend) {
  const d = new Vector3().subVectors(b, a), len = Math.min(d.length(), (l1 + l2) * 0.999);
  d.normalize();
  const along = (l1 * l1 - l2 * l2 + len * len) / (2 * len);
  const up = bend.clone().addScaledVector(d, -bend.dot(d)).normalize();
  return a.clone().addScaledVector(d, along).addScaledVector(up, Math.sqrt(Math.max(0, l1 * l1 - along * along)));
}

const handPath = new CatmullRomCurve3([
  [-0.2, 0.52, 0.02], [0.2, 0.72, 0.08], [0.46, 1.15, 0.16], [0.34, 1.7, 0.2], [0.03, 2.12, 0.2],
].map((p) => new Vector3(...p)));

/** Rwanie kettlebell: 0 to ciężar między nogami, 1 to ręka nad głową. */
function pose(s) {
  const up = smooth(0, 0.6, s), lean = (1 - up) * 1.1;
  const hipY = lerp(0.68, 0.93, up), hipX = lerp(-0.3, 0, up);
  const dir = new Vector3(Math.sin(lean), Math.cos(lean), 0);
  const hip = (z) => new Vector3(hipX, hipY, z);
  const shoulder = (z) => hip(z).addScaledVector(dir, 0.55);
  const ankle = (z) => new Vector3(0, 0.07, z);
  const forward = new Vector3(1, 0, 0);
  const hl = hip(-0.11), hr = hip(0.11), sl = shoulder(-0.2), sr = shoulder(0.2);
  const al = ankle(-0.24), ar = ankle(0.24);
  const hand = handPath.getPoint(s);
  const reach = new Vector3().subVectors(hand, sr);
  if (reach.length() > 0.62) hand.copy(sr).addScaledVector(reach.normalize(), 0.62);
  const free = sl.clone().add(new Vector3(lerp(-0.25, 0.08, up), -0.46, -0.3));
  const points = [
    al, joint(hl, al, 0.45, 0.45, forward), hl, hr, joint(hr, ar, 0.45, 0.45, forward), ar,
    sl, sr, joint(sl, free, 0.31, 0.31, new Vector3(-1, 0, -0.4)), free,
    joint(sr, hand, 0.32, 0.31, new Vector3(-0.3, -0.2, 1)), hand,
    hip(0).addScaledVector(dir, 0.55).add(new Vector3(lean * 0.05, 0.27, 0)),
  ];
  const fore = new Vector3().subVectors(hand, points[10]).normalize();
  const bell = hand.clone().addScaledVector(fore, 0.17).lerp(hand.clone().add(new Vector3(-0.13, -0.09, 0.09)), smooth(0.7, 1, s));
  return { points: points.map((p) => p.multiplyScalar(BODY)), bell: bell.multiplyScalar(BODY) };
}
const BODY = 1.85;

const JOINTS = [
  { points: () => onSign(...SIGN_POINTS), r: 0.484, bone: 0.25 },
  { points: () => onSign(new Vector3(-4.3, 1.5, 0), new Vector3(-1.4, 1.05, 0), new Vector3(4.65, 3.75, 0)).map((p) => p.setZ(2.1)), r: 0.21, bone: 0.075 },
  { points: (s) => pose(s).points, r: 0.13, bone: 0.075 },
  { points: () => onSign(...SIGN_POINTS.map((p) => p.clone().multiplyScalar(0.42).add(new Vector3(4.1, 0.1, 0.75)))), r: 0.2, bone: 0.105 },
  { points: () => onSign(...SIGN_POINTS), r: 0.484, bone: 0.25 },
];

/* ---------- Kamera ---------- */

// shift: przesunięcie obrazu w bok na szerokim ekranie, żeby zostało miejsce na tekst.
const VIEWS = [
  { from: [-4.2, 3.1, 11.5], to: [0, 1.95, 0], shift: 0.2 },
  { from: [-8.8, 6.4, 14.5], to: [0, 1.3, 0], shift: -0.25 },
  { from: [5.2, 2.5, 9], to: [0, 1.95, 0], shift: 0.2 },
  { from: [-9.5, 3.2, 14.5], to: [0, 2.2, 0], shift: -0.25 },
  { from: [3.8, 3.9, 21], to: [0, 1.2, 0], shift: 0 },
].map((v) => ({ from: new Vector3(...v.from), to: new Vector3(...v.to), shift: v.shift }));

/** Rysuje scenę i trzyma ją w zgodzie z przewijaniem strony. */
export function startScene(canvas, sections, { still }) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;

  const scene = new Scene();
  scene.fog = new Fog('#10191b', 13, 25);
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.24;
  const camera = new PerspectiveCamera(33, 1, 0.1, 60);
  const world = new Group();
  scene.add(world, new HemisphereLight('#9deaf4', '#0b1416', 0.8));
  const sun = new DirectionalLight('#ffffff', 2.1);
  sun.position.set(-5, 9, 7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 5;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 8, bottom: -6, near: 1, far: 28 });
  scene.add(sun);

  const instanced = (geometry, material, count) => {
    const mesh = new InstancedMesh(geometry, material, count);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    world.add(mesh);
    return mesh;
  };
  const gloss = { roughness: 0.28, metalness: 0.05, clearcoat: 0.8, clearcoatRoughness: 0.25 };
  const tiles = instanced(new RoundedBoxGeometry(1, 1, 1, 4, 0.17), new MeshPhysicalMaterial({ ...gloss, roughness: 0.42 }), COUNT);
  const joints = instanced(new SphereGeometry(1, 40, 28), new MeshPhysicalMaterial(gloss), 13);
  const bones = instanced(new CylinderGeometry(1, 1, 1, 32), new MeshPhysicalMaterial({ ...gloss, color: TEAL }), BONES.length);
  range(13, (i) => joints.setColorAt(i, new Color(SIGN[i] === 2 && i !== 10 && i !== HEAD ? WHITE : TEAL)));

  const bell = new Group();
  const iron = new MeshPhysicalMaterial({ ...gloss, color: WHITE });
  const ball = new Mesh(new SphereGeometry(0.25, 40, 28), iron);
  const handle = new Mesh(new TorusGeometry(0.15, 0.045, 16, 40), iron);
  handle.position.y = 0.25;
  ball.castShadow = handle.castShadow = true;
  bell.add(ball, handle);
  world.add(bell);

  class HandTrail extends Curve {
    getPoint(t, target = new Vector3()) { return target.copy(pose(t).points[HAND]); }
  }
  const trailGeometry = new TubeGeometry(new HandTrail(), 90, 0.035, 10);
  const trail = new Mesh(trailGeometry, new MeshStandardMaterial({ color: TRAIL, emissive: TRAIL, emissiveIntensity: 0.55 }));
  world.add(trail);

  /* ---------- Klatka ---------- */

  const m = new Matrix4(), q = new Quaternion(), e = new Euler(), p = new Vector3(), s = new Vector3(), color = new Color();
  const Y = new Vector3(0, 1, 0), eye = new Vector3(), aim = new Vector3();
  let width = 0, height = 0, stage = still ? 0 : null, started = 0, px = 0, py = 0, rx = 0, ry = 0;

  function resize() {
    width = innerWidth;
    height = canvas.clientHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
  }

  /** Numer sekcji z ułamkiem. Układ stoi, dopóki tekst sekcji jest na środku. */
  function target() {
    const mid = innerHeight / 2;
    const centers = sections.map((el) => { const b = el.getBoundingClientRect(); return b.top + b.height / 2 - mid; });
    if (centers[0] >= 0) return 0;
    const i = centers.findLastIndex((c) => c <= 0);
    if (i === centers.length - 1) return i;
    return i + smooth(0.25, 0.75, -centers[i] / (centers[i + 1] - centers[i]));
  }

  function draw(now) {
    const a = Math.floor(stage), b = Math.min(a + 1, TILES.length - 1), f = stage - a;
    const intro = still ? 9 : (now - started) / 1000;

    for (let i = 0; i < COUNT; i++) {
      const A = TILES[a][i], B = TILES[b][i], n = noise(i + 50);
      const t = smooth(0, 1, clamp(f * 1.5 - ((i % COLS) / 15) * 0.35 - n * 0.15));
      const drop = still ? 1 : smooth(0, 1, clamp((intro - 0.1 - n * 0.7) / 0.8));
      const hop = Math.sin(t * Math.PI);
      p.lerpVectors(A.p, B.p, t);
      p.y += hop * (0.5 + n * 1.3) + (1 - drop) * (3 + n * 4);
      s.lerpVectors(A.s, B.s, t).multiplyScalar(Math.max(drop, 0.001));
      q.setFromEuler(e.set(hop * (n - 0.5) * 2.4 + (1 - drop) * 2, hop * (noise(i + 9) - 0.5) * 2.4, (1 - drop) * (n - 0.5) * 3));
      tiles.setMatrixAt(i, m.compose(p, q, s));
      tiles.setColorAt(i, color.lerpColors(A.color, B.color, t));
    }
    tiles.instanceMatrix.needsUpdate = tiles.instanceColor.needsUpdate = true;

    // Powtórzenie trwa 3 s: szybki zryw, chwila na górze, spokojny powrót.
    const beat = still ? 0.45 : (now / 3000) % 1;
    const rep = smooth(0.04, 0.36, beat) * (1 - smooth(0.6, 0.98, beat));
    const JA = JOINTS[a], JB = JOINTS[b], PA = JA.points(rep), PB = JB.points(rep), t = smooth(0, 1, f);
    const points = PA.map((v, i) => v.lerp(PB[i], t));
    // Na wejściu znak rysuje się od lewej kulki.
    if (intro < 2.4) {
      const first = smooth(1, 1.35, intro), second = smooth(1.35, 2, intro);
      const [L, M, R] = SIGN_POINTS, low = L.clone().lerp(M, first), top = low.clone().lerp(R, second);
      points.forEach((v, i) => { if (a === 0 && f < 0.01) v.copy([L, low, top][SIGN[i]]); });
    }
    const body = a === 2 ? 1 - t : b === 2 ? t : 0;
    const grow = still ? 1 : smooth(0.7, 1.1, intro);
    const radius = lerp(JA.r, JB.r, t) * grow, bone = lerp(JA.bone, JB.bone, t) * grow;
    q.identity();
    points.forEach((v, i) => {
      const own = i === HEAD ? lerp(0.96, 1.9, body) : i === 10 ? 0.97 : 1;
      joints.setMatrixAt(i, m.compose(v, q, s.setScalar(Math.max(radius * own, 0.0001))));
    });
    joints.instanceMatrix.needsUpdate = true;
    BONES.forEach(([from, to], i) => {
      p.subVectors(points[to], points[from]);
      const length = p.length();
      q.setFromUnitVectors(Y, length > 0.001 ? p.divideScalar(length) : Y);
      const mid = p.copy(points[from]).add(points[to]).multiplyScalar(0.5);
      bones.setMatrixAt(i, m.compose(mid, q, s.set(bone, Math.max(length, 0.0001), bone)));
    });
    bones.instanceMatrix.needsUpdate = true;

    bell.visible = trail.visible = body > 0.6;
    if (bell.visible) {
      const now3 = pose(rep);
      bell.position.copy(now3.bell);
      bell.quaternion.setFromUnitVectors(Y, p.subVectors(now3.points[HAND], now3.bell).normalize());
      bell.scale.setScalar(smooth(0.6, 1, body));
      const count = trailGeometry.index.count;
      trailGeometry.setDrawRange(0, body < 0.98 ? 0 : beat > 0.36 ? count : Math.floor((rep * count) / 60) * 60);
    }

    const VA = VIEWS[a], VB = VIEWS[b], wide = width > 900;
    eye.lerpVectors(VA.from, VB.from, t);
    aim.lerpVectors(VA.to, VB.to, t);
    const back = wide ? Math.max(1, 1.55 / camera.aspect) : clamp(1.02 / camera.aspect, 1.15, 2.1);
    camera.position.copy(aim).add(eye.sub(aim).multiplyScalar(back));
    camera.lookAt(aim);
    // Mgła zaczyna się za środkiem układu, żeby nie gasiła jego kolorów.
    const distance = camera.position.distanceTo(aim);
    scene.fog.near = distance;
    scene.fog.far = distance * 1.9;
    const last = clamp(stage - 3);
    const x = wide ? lerp(VA.shift, VB.shift, t) : 0, y = wide ? last * 0.24 : 0.2;
    camera.setViewOffset(width, height, -x * width, y * height, width, height);
    world.rotation.set(ry * 0.08, rx * 0.22, 0);
    renderer.render(scene, camera);
  }

  function frame(now) {
    if (document.hidden) return;
    const goal = target();
    if (stage === null) { stage = goal; started = goal < 0.5 ? now : now - 9000; }
    stage += (goal - stage) * (still ? 1 : 0.11);
    if (Math.abs(goal - stage) < 0.0005) stage = goal;
    rx += (px - rx) * 0.06;
    ry += (py - ry) * 0.06;
    // Sekcja z przykładową aplikacją zasłania scenę, więc nie ma czego rysować.
    const cover = document.querySelector('#demo').getBoundingClientRect();
    if (cover.top > 0 || cover.bottom < innerHeight) draw(now);
  }

  resize();
  addEventListener('resize', () => { resize(); if (still) frame(0); });
  if (still) addEventListener('scroll', () => frame(0), { passive: true });
  else addEventListener('pointermove', (ev) => { if (ev.pointerType === 'mouse') { px = (ev.clientX / innerWidth) * 2 - 1; py = (ev.clientY / innerHeight) * 2 - 1; } });
  if (still) frame(0);
  else renderer.setAnimationLoop(frame);
}
