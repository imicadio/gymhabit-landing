// Jedna scena 3D na całą stronę: tysiące klocków, które przy przewijaniu składają
// się w logo, sztangę, wykres, ćwiczącą sylwetkę i kalendarz. Ruch klocków liczy karta graficzna.
import {
  WebGLRenderer, Scene, PerspectiveCamera, Mesh, ShaderMaterial, MeshBasicMaterial,
  InstancedBufferGeometry, InstancedBufferAttribute, PlaneGeometry, SphereGeometry, TubeGeometry,
  CatmullRomCurve3, Curve, Matrix4, Vector2, Vector3, Vector4, Color, WebGLRenderTarget, HalfFloatType,
  RoundedBoxGeometry, EffectComposer, RenderPass, UnrealBloomPass, OutputPass, ShaderPass,
} from './vendor/three.js';

const COUNT = 9000;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
// Stały szum: ten sam układ przy każdym wejściu.
const noise = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

/* ---------- Kształty z klocków: [x, y, z, kolor] ---------- */
// Kolor od 0 (ciemny kafelek) do 1 (turkus), 2 to biel, 3 to żółty.

const sdBox = (x, y, z, a, b, c, r) => {
  const qx = Math.abs(x) - a + r, qy = Math.abs(y) - b + r, qz = Math.abs(z) - c + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
};
const sdCapsule = (x, y, z, a, b, ra, rb) => {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2];
  const h = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz));
  return Math.hypot(px - bx * h, py - by * h, pz - bz * h) - lerp(ra, rb, h);
};

/** Klocki siatki o boku [h], które leżą na powierzchni bryły. */
function shell(out, sd, min, max, h, color, extra = []) {
  for (let x = min[0]; x <= max[0]; x += h) for (let y = min[1]; y <= max[1]; y += h) for (let z = min[2]; z <= max[2]; z += h) {
    const d = sd(x, y, z);
    if (d <= 0 && d > -h * 1.05) out.push([x, y, z, color, ...extra]);
  }
}

const mark = (x, y, z = 0) => [(x - 128) / 64, (256 - y) / 64 + 0.35, z];
const L = mark(35, 159, 0.12), M = mark(97, 221, 0.12), R = mark(221, 35, 0.12);
const LOGO_TILES = [[35, 35], [97, 35], [159, 35], [35, 97], [97, 97], [221, 159], [159, 221], [221, 221]];

function logoShape() {
  const out = [], h = 0.083;
  for (const t of LOGO_TILES) {
    const [cx, cy] = mark(...t);
    shell(out, (x, y, z) => sdBox(x - cx, y - cy, z, 0.39, 0.39, 0.22, 0.14), [cx - 0.373, cy - 0.373, -0.2], [cx + 0.4, cy + 0.4, 0.22], h, 0.4);
  }
  const box = (p, r) => [p.map((v) => v - r), p.map((v) => v + r)];
  const ball = (p, color) => shell(out, (x, y, z) => Math.hypot(x - p[0], y - p[1], z - p[2]) - 0.484, ...box(p, 0.49), h, color);
  const rod = (a, b) => shell(out, (x, y, z) => Math.max(sdCapsule(x, y, z, a, b, 0.25, 0.25), 0.44 - Math.hypot(x - a[0], y - a[1], z - a[2]), 0.44 - Math.hypot(x - b[0], y - b[1], z - b[2])),
    a.map((v, i) => Math.min(v, b[i]) - 0.3), a.map((v, i) => Math.max(v, b[i]) + 0.3), h, 1);
  ball(L, 1); ball(M, 1); ball(R, 2); rod(L, M); rod(M, R);
  return out;
}

// Sztanga 62,5 kg: gryf 20 i po każdej stronie talerze 15, 5 i 1,25. Talerze zaczynają się za x = 2,4.
const PLATES = [[2.62, 0.17, 1.5, 1], [3.02, 0.12, 1.02, 2], [3.3, 0.08, 0.62, 3]];
export const LOAD = [20, 50, 60, 62.5];
function barbellShape() {
  const out = [], h = 0.1;
  const rod = (from, to, r, color) => shell(out, (x, y, z) => Math.max(Math.hypot(y, z) - r, Math.abs(x - (from + to) / 2) - (to - from) / 2), [from, -r, -r], [to, r, r], h * 0.9, color);
  rod(-2.4, 2.4, 0.1, 0.75);
  for (const s of [-1, 1]) {
    rod(s < 0 ? -4.1 : 2.4, s < 0 ? -2.4 : 4.1, 0.17, 0.55);
    for (const [at, half, r, color] of PLATES) {
      const x0 = s * at;
      shell(out, (x, y, z) => { const q = Math.hypot(y, z); return Math.max(q - r, 0.27 - q, Math.abs(x - x0) - half); }, [x0 - half, -r, -r], [x0 + half, r, r], h, color);
    }
  }
  // Rowek na dużym talerzu, żeby było widać, jak się toczy.
  for (const p of out) { const q = Math.hypot(p[1], p[2]); if (p[3] === 1 && (Math.abs(q - 1.02) < 0.08 || (q > 0.45 && q < 0.95 && Math.abs(Math.sin(Math.atan2(p[2], p[1]) * 1.5)) < 0.3))) p[3] = 0.3; }
  return out;
}

const barHeight = (c, r) => clamp(0.1 + (c / 15) * 0.62 + (noise(c + r * 16) - 0.45) * 0.4 - Math.abs(r - 3) * 0.05, 0.05, 1) * 3.4;
function barShape() {
  const out = [], h = 0.18;
  for (let c = 0; c < 16; c++) for (let r = 0; r < 7; r++) {
    const top = Math.max(1, Math.round(barHeight(c, r) / h));
    for (let y = 0; y < top; y++) for (let i = 0; i < 9; i++) {
      if (i === 4 && y < top - 1) continue;
      out.push([(c - 7.5) * 0.64 + ((i % 3) - 1) * h, y * h + h / 2 + 0.08, (r - 3) * 0.64 + (Math.floor(i / 3) - 1) * h, 0.1 + 0.9 * (y / 19) ** 0.8]);
    }
  }
  return out;
}

const cellLevel = (c, r) => clamp(Math.floor(noise(c + r * 16 + 7) * 3.2 + (c / 15) * 2.2), 0, 4) / 4;
function calendarShape() {
  const out = [], h = 0.109;
  for (let c = 0; c < 16; c++) for (let r = 0; r < 7; r++) {
    const level = cellLevel(c, r);
    for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) for (let k = 0; k < 2; k++) {
      out.push([(c - 7.5) * 0.64 + (i - 2) * h, 4.5 - r * 0.64 + (j - 2) * h, k * h + level * 0.32, level]);
    }
  }
  return out;
}

/* ---------- Sylwetka: części ciała w układach kości ---------- */

const BODY = 2.05;
const PART = { torso: 0, head: 1, thighL: 2, thighR: 3, shinL: 4, shinR: 5, armL: 6, armR: 7, foreL: 8, foreR: 9, footL: 10, footR: 11, bell: 12 };
function bodyShape() {
  const out = [], h = 0.0265;
  const add = (part, sd, min, max, color) => shell(out, sd, min, max, h, color, [PART[part]]);
  const limb = (part, length, bulges, color = 1) => add(part, (x, y, z) => Math.min(...bulges.map(([y0, y1, r0, r1, dx = 0]) => sdCapsule(x, y, z, [dx, y0, 0], [dx, y1, 0], r0, r1))),
    [-0.13, -0.09, -0.13], [0.14, length + 0.09, 0.13], color);
  // Tułów: biodra, talia, klatka z plecami.
  add('torso', (x, y, z) => {
    const t = clamp(y / 0.52), wide = lerp(0.135, 0.205, smooth(0.25, 0.85, t)) - 0.022 * Math.sin(clamp(t * 2.2) * Math.PI), deep = lerp(0.1, 0.125, smooth(0.3, 0.8, t));
    const e = Math.hypot(x / deep, z / wide);
    return Math.max((e - 1) * deep, -0.06 - y, y - 0.56 + 0.35 * z * z * 4);
  }, [-0.14, -0.07, -0.23], [0.15, 0.57, 0.23], 0.85);
  add('head', (x, y, z) => Math.min(Math.hypot((x - 0.02) / 0.105, (y - 0.25) / 0.13, z / 0.088) - 1, (Math.hypot(x, z) - 0.055 + Math.max(0, y - 0.16) * 5) / 0.1) * 0.1, [-0.12, 0.0, -0.1], [0.14, 0.39, 0.1], 1);
  for (const s of ['L', 'R']) {
    limb('thigh' + s, 0.45, [[0.02, 0.25, 0.092, 0.084, 0.012], [0.25, 0.45, 0.08, 0.056]], 0.8);
    limb('shin' + s, 0.45, [[0, 0.16, 0.054, 0.06, -0.014], [0.16, 0.44, 0.058, 0.034]], 0.8);
    limb('arm' + s, 0.32, [[0, 0.05, 0.07, 0.066], [0.05, 0.2, 0.05, 0.054, 0.01], [0.2, 0.32, 0.05, 0.038]]);
    limb('fore' + s, 0.31, [[0, 0.12, 0.042, 0.046], [0.12, 0.28, 0.044, 0.027], [0.3, 0.34, 0.04, 0.036]]);
    add('foot' + s, (x, y, z) => sdBox(x - 0.06, y, z, 0.14, 0.04, 0.05, 0.03), [-0.1, -0.04, -0.05], [0.21, 0.05, 0.05], 2);
  }
  add('bell', (x, y, z) => {
    const ball = Math.hypot(x, y + 0.17, z) - 0.135, ring = Math.hypot(Math.hypot(x, y + 0.015) - 0.085, z) - 0.024;
    return Math.min(ball, ring);
  }, [-0.14, -0.31, -0.14], [0.15, 0.12, 0.14], 2);
  return out;
}

/** Trzeci punkt trójkąta o bokach [l1] i [l2]: łokieć albo kolano. */
function joint(a, b, l1, l2, bend) {
  const d = new Vector3().subVectors(b, a), len = Math.min(d.length(), (l1 + l2) * 0.999);
  d.normalize();
  const along = (l1 * l1 - l2 * l2 + len * len) / (2 * len);
  const up = bend.clone().addScaledVector(d, -bend.dot(d)).normalize();
  return a.clone().addScaledVector(d, along).addScaledVector(up, Math.sqrt(Math.max(0, l1 * l1 - along * along)));
}

const handPath = new CatmullRomCurve3([
  [-0.2, 0.52, 0.02], [0.2, 0.72, 0.08], [0.46, 1.15, 0.16], [0.34, 1.7, 0.22], [0.03, 2.12, 0.24],
].map((p) => new Vector3(...p)));
const FORWARD = new Vector3(1, 0, 0), SIDE = new Vector3(0, 0, 1);

/** Rwanie kettlebell: 0 to ciężar między nogami, 1 to ręka nad głową. */
function pose(s) {
  const up = smooth(0, 0.6, s), lean = (1 - up) * 1.1;
  const dir = new Vector3(Math.sin(lean), Math.cos(lean), 0);
  const hip = (z) => new Vector3(lerp(-0.3, 0, up), lerp(0.7, 0.94, up), z);
  const shoulder = (z) => hip(z).addScaledVector(dir, 0.5);
  const hl = hip(-0.1), hr = hip(0.1), sl = shoulder(-0.22), sr = shoulder(0.22);
  const al = new Vector3(0, 0.08, -0.24), ar = new Vector3(0, 0.08, 0.24);
  const hand = handPath.getPoint(s), reach = new Vector3().subVectors(hand, sr);
  if (reach.length() > 0.62) hand.copy(sr).addScaledVector(reach.normalize(), 0.62);
  const free = sl.clone().add(new Vector3(lerp(-0.25, 0.1, up), -0.46, -0.3));
  return {
    lean, dir, hip: hip(0), hl, hr, kl: joint(hl, al, 0.45, 0.45, FORWARD), kr: joint(hr, ar, 0.45, 0.45, FORWARD), al, ar, sl, sr,
    el: joint(sl, free, 0.31, 0.31, new Vector3(-1, 0, -0.4)), er: joint(sr, hand, 0.32, 0.31, new Vector3(-0.3, -0.2, 1)), free, hand,
  };
}

function frameAt(m, origin, toward) {
  const y = toward.clone().normalize(), z = SIDE.clone().addScaledVector(y, -SIDE.dot(y)).normalize(), x = new Vector3().crossVectors(y, z);
  return m.makeBasis(x.multiplyScalar(BODY), y.multiplyScalar(BODY), z.multiplyScalar(BODY)).setPosition(origin.clone().multiplyScalar(BODY));
}
function setBones(bones, s) {
  const p = pose(s), v = (a, b) => new Vector3().subVectors(b, a);
  frameAt(bones[0], p.hip, p.dir);
  frameAt(bones[1], p.hip.clone().addScaledVector(p.dir, 0.53), p.dir.clone().lerp(new Vector3(0, 1, 0), 0.6));
  [[p.hl, p.kl], [p.hr, p.kr], [p.kl, p.al], [p.kr, p.ar], [p.sl, p.el], [p.sr, p.er], [p.el, p.free], [p.er, p.hand]].forEach(([a, b], i) => frameAt(bones[i + 2], a, v(a, b)));
  frameAt(bones[10], p.al.clone().setY(0.045), new Vector3(0, 1, 0));
  frameAt(bones[11], p.ar.clone().setY(0.045), new Vector3(0, 1, 0));
  // Ciężar wisi na przedłużeniu ręki, a u góry przewraca się na przedramię.
  const out = v(p.er, p.hand).normalize().negate(), rest = new Vector3(0.75, 0.55, -0.6).normalize();
  frameAt(bones[12], p.hand, out.lerp(rest, smooth(0.72, 1, s)));
}

/* ---------- Shadery ---------- */

const COMMON = /* glsl */ `
  uniform float uTime, uBurst, uPointerPower;
  uniform vec3 uRayFrom, uRayDir;
  uniform vec4 uRings[4];
  mat3 spin(vec3 a, float t) {
    float c = cos(t), s = sin(t), k = 1. - c;
    return mat3(c + a.x*a.x*k, a.x*a.y*k + a.z*s, a.x*a.z*k - a.y*s, a.x*a.y*k - a.z*s, c + a.y*a.y*k, a.y*a.z*k + a.x*s, a.x*a.z*k + a.y*s, a.y*a.z*k - a.x*s, c + a.z*a.z*k);
  }
  // Fala po uderzeniu: x, z środka, czas startu, siła.
  float ripple(vec2 p) {
    float sum = 0.;
    for (int i = 0; i < 4; i++) {
      float age = uTime - uRings[i].z;
      if (age < 0. || age > 4.) continue;
      float d = distance(p, uRings[i].xy) - age * 7.;
      sum += exp(-d * d * 1.1) * exp(-age * 1.15) * uRings[i].w;
    }
    return sum;
  }
  // Prostokąty tekstu na ekranie: klocki je omijają, a podłoga pod nimi gaśnie.
  uniform vec4 uCalm[4];
  uniform float uWide;
  float calm(vec2 s, float soft) {
    float q = 0.;
    for (int i = 0; i < 4; i++) {
      vec2 d = max(abs(s - uCalm[i].xy) - uCalm[i].zw, 0.);
      d.x *= uWide;
      q = max(q, 1. - smoothstep(0., soft, length(d)));
    }
    return q;
  }`;

const cubeVertex = /* glsl */ `
  attribute vec4 aLogo, aBarbell, aBars, aBody, aCells, aRand;
  attribute float aPart;
  uniform mat4 uBones[13];
  uniform float uFrom, uTo, uMix, uIntro, uFlip, uCells, uLift;
  uniform float uSize[6], uLoad[3];
  varying vec3 vNormal, vWorld;
  varying float vTone, vGlow;
  ${COMMON}
  float plate(vec4 b) {
    float x = abs(b.x);
    if (b.w < -.5 || x < 2.41 || length(b.yz) < .24) return 1.;
    return x < 2.85 ? uLoad[0] : x < 3.18 ? uLoad[1] : uLoad[2];
  }
  // Talerza, którego jeszcze nie założono, nie widać.
  float present(float k) { return k > .5 && k < 1.5 ? smoothstep(0., .3, plate(aBarbell)) : 1.; }
  vec4 shape(float k) {
    if (k < .5 || k > 4.5) return aLogo;
    if (k < 1.5) {
      vec4 b = aBarbell;
      if (b.w < -.5) return b;
      float l = plate(b);
      if (l < 1.) {
        // Talerz wtacza się po gryfie z boku.
        float e = 1. - l, turn = e * 6.;
        b.x += sign(b.x) * e * 4.5;
        b.yz = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * b.yz;
      }
      b.y += 1.56 + uLift;
      return b;
    }
    if (k < 2.5) return aBars;
    if (k < 3.5) return vec4((uBones[int(aPart + .5)] * vec4(aBody.xyz, 1.)).xyz, aBody.w);
    vec4 c = aCells;
    // Tygodnie zapalają się po kolei, kolumna za kolumną.
    float week = (c.x + 5.) / 10.;
    float lit = smoothstep(week - .02, week + .05, uCells);
    float flash = exp(-pow((week - uCells) * 14., 2.));
    c.z = c.z * lit + flash * .55;
    c.w = c.w < -.5 ? c.w : mix(0., c.w, lit) + flash * .5 * step(.1, c.w);
    return c;
  }
  void main() {
    vec4 A = shape(uFrom), B = shape(uTo);
    float t = smoothstep(0., 1., clamp(uMix * 1.7 - aRand.x * .7, 0., 1.)), air = sin(t * 3.14159);
    vec3 p = mix(A.xyz, B.xyz, t);
    float tone = mix(max(A.w, 0.), max(B.w, 0.), t);
    // Klocki bez miejsca w kształcie krążą dookoła jako drobiny.
    float mote = mix(step(A.w, -.5), step(B.w, -.5), t);
    float size = mix(uSize[int(uFrom + .5)], uSize[int(uTo + .5)], t);
    vec3 drift = vec3(sin(uTime * .21 + aRand.y * 40.) , sin(uTime * .33 + aRand.z * 50.), cos(uTime * .25 + aRand.w * 60.));
    p += drift * mote * .7;
    size *= mix(1., .13 + aRand.z * .2, mote) * (1. - air * .5) * mix(present(uFrom), present(uTo), t);

    // Przejście: wir, który rozrywa stary kształt i składa nowy.
    float turn = air * (1.4 + aRand.y * 2.6);
    p.xz = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * p.xz;
    p.xz *= 1. + air * (.25 + aRand.z * 1.1);
    p.y += air * (aRand.w - .25) * 3.2;

    // Wejście: galaktyka drobin zwija się w logo.
    float born = smoothstep(0., 1., clamp(uIntro * 1.8 - aRand.x * .8, 0., 1.)), out_ = 1. - born;
    float arm = aRand.y * 6.283 + out_ * 5., far = 3. + aRand.z * 11.;
    p = mix(vec3(cos(arm) * far, 2. + (aRand.w - .5) * 5. * aRand.x, sin(arm) * far), p, born);

    // Dotknięcie rozsadza bryłę, a kursor rozsuwa klocki.
    vec3 away = normalize(p - vec3(0., 2., 0.) + (aRand.xyz - .5) * 1.6);
    p += away * uBurst * (1.2 + aRand.y * 4.2);
    vec3 rel = p - uRayFrom, off = rel - uRayDir * dot(rel, uRayDir);
    float near = exp(-dot(off, off) * 2.6) * uPointerPower * (1. - air);
    p += normalize(off + (aRand.xyz - .5) * .3 + 1e-4) * near * (.16 + aRand.w * .55) - uRayDir * near * .35;

    float wild = clamp(air + out_ + uBurst * 1.4 + near * .6 + mote, 0., 1.);
    mat3 rot = spin(normalize(aRand.yzw - .5 + 1e-3), wild * (3. + aRand.x * 7.) + mote * uTime * (.4 + aRand.x));
    float wave = ripple(p.xz);
    p.y += wave * .22 * exp(-max(p.y, 0.) * .5);
    vec4 spot = projectionMatrix * viewMatrix * vec4(p * vec3(1., uFlip, 1.), 1.);
    size *= 1. - calm(spot.xy / max(spot.w, .01), uWide < 1. ? .07 : .16);
    vec3 world = p + rot * position * size * (1. + near * .25);
    vNormal = rot * normal;
    world.y *= uFlip; vNormal.y *= uFlip;
    vWorld = world;
    vTone = tone;
    vGlow = air * .12 + out_ * .16 + near * .5 + uBurst * .22 + mote * .35 * (.5 + .5 * sin(uTime * 1.3 + aRand.x * 30.)) + wave * .3
      + (air + out_ + uBurst) * .9 * step(.9, aRand.w);
    // Klocki tuż przed kamerą znikają, zamiast zasłaniać tekst.
    float gap = distance(cameraPosition, p);
    world = mix(p * vec3(1., uFlip, 1.), world, smoothstep(3., 6., gap));
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
  }`;

const cubeFragment = /* glsl */ `
  uniform float uFlip, uScan;
  uniform vec2 uFog;
  uniform vec3 uFogColor;
  varying vec3 vNormal, vWorld;
  varying float vTone, vGlow;
  void main() {
    vec3 n = normalize(vNormal), v = normalize(cameraPosition - vWorld);
    vec3 dark = vec3(.02, .1, .118), teal = vec3(.107, .63, .716), white = vec3(.62, .67, .68);
    vec3 yellow = vec3(.95, .6, .02);
    vec3 base = vTone > 2. ? mix(white, yellow, vTone - 2.) : vTone > 1. ? mix(teal, white, vTone - 1.) : mix(dark, teal, vTone * vTone * .75 + vTone * .25);
    vec3 key = normalize(vec3(-.45, .8, .6));
    float light = max(dot(n, key), 0.), fill = max(dot(n, normalize(vec3(.8, .1, .35))), 0.);
    float shine = pow(clamp(dot(n, normalize(key + v)), 0., 1.), 38.);
    float edge = pow(1. - clamp(dot(n, v), 0., 1.), 3.);
    vec3 color = base * (.2 + light * 1.05 + fill * .28) + shine * .3 + vec3(.1, .62, .72) * edge * .3;
    // Wygładzanie krawędzi wychodzi poza zakres, stąd przycięcia: jeden zły piksel rozlałby się w plamę światła.
    float glow = clamp(vGlow, 0., 1.6);
    color += mix(vec3(.12, .85, 1.), vec3(.75, 1., 1.), clamp(glow - .6, 0., 1.)) * glow * .8;
    // Jasne kafelki lekko świecą same z siebie.
    color += teal * smoothstep(.7, 1., vTone) * (1. - step(1.2, vTone)) * .1;
    // Skaner jeździ po sylwetce, jakby kamera ją mierzyła.
    float scan = (abs(vWorld.y) - uScan) * 9.;
    color += vec3(.2, .9, 1.) * exp(-scan * scan) * .9;
    float fog = smoothstep(uFog.x, uFog.y, distance(cameraPosition, vWorld));
    color = mix(color, uFogColor, fog);
    float alpha = 1.;
    if (uFlip < 0.) { if (vWorld.y > 0.) discard; color *= .7; alpha = exp(vWorld.y * .75); }
    gl_FragColor = vec4(clamp(color, 0., 3.), alpha);
  }`;

const floorVertex = /* glsl */ `
  attribute vec3 aSpot;
  uniform float uFill, uIntro;
  varying vec3 vNormal, vWorld;
  varying float vLight, vTop;
  ${COMMON}
  void main() {
    vec3 p = position * vec3(.88, .3, .88);
    vec2 spot = aSpot.xy;
    float wave = ripple(spot);
    // Kursor świeci na podłogę tam, gdzie jego promień w nią trafia.
    float k = uRayDir.y < -.02 ? -uRayFrom.y / uRayDir.y : 1e4;
    vec2 hit = uRayFrom.xz + uRayDir.xz * k;
    float near = exp(-dot(spot - hit, spot - hit) * .28) * uPointerPower;
    float calm = sin(spot.x * .35 + uTime * .7) * sin(spot.y * .4 - uTime * .5);
    p.y += -.17 + calm * .05 + wave * .75 + near * .28;
    p.xz += spot;
    vWorld = p; vNormal = normal; vTop = step(.5, normal.y);
    float filled = step(aSpot.z, uFill * .62) * (.35 + .65 * fract(aSpot.z * 37.));
    vLight = wave * 1.2 + near * .55 + filled * .55 + step(.955, aSpot.z) * (.12 + .12 * sin(uTime + aSpot.z * 900.));
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
  }`;

const floorFragment = /* glsl */ `
  uniform vec2 uFog, uScreen;
  uniform float uIntro;
  varying vec3 vNormal, vWorld;
  varying float vLight, vTop;
  ${COMMON}
  void main() {
    vec3 v = normalize(cameraPosition - vWorld);
    float light = max(dot(vNormal, normalize(vec3(-.45, .8, .6))), 0.);
    vec3 color = vec3(.004, .014, .017) * (.35 + light * 1.1);
    color += vec3(.09, .3, .35) * pow(1. - clamp(dot(vNormal, v), 0., 1.), 4.) * .25;
    // Światło sceny na podłodze, najmocniejsze pod bryłą.
    color += vec3(.01, .085, .1) * exp(-dot(vWorld.xz, vWorld.xz) * .045) * light;
    color += vec3(.07, .52, .61) * clamp(vLight, 0., 1.8) * (.35 + .65 * clamp(vTop, 0., 1.));
    color *= 1. - .93 * calm(gl_FragCoord.xy / uScreen * 2. - 1., .5);
    float d = distance(cameraPosition, vWorld);
    float alpha = (1. - smoothstep(uFog.x * 1.05, uFog.y * 1.05, d)) * mix(1., .82, clamp(vTop, 0., 1.)) * smoothstep(0., .5, uIntro);
    gl_FragColor = vec4(clamp(color, 0., 3.), alpha);
  }`;

const skyFragment = /* glsl */ `
  uniform vec2 uScreen, uSpot;
  uniform float uTime, uPulse;
  void main() {
    vec2 q = gl_FragCoord.xy / uScreen;
    float wide = uScreen.x / uScreen.y;
    vec3 color = mix(vec3(.0045, .021, .025), vec3(.002, .0036, .0043), smoothstep(0., 1., (q.x + 1. - q.y) * .72));
    vec2 d = (q - uSpot) * vec2(wide, 1.);
    color += vec3(.003, .034, .041) * exp(-dot(d, d) * 5.) * (1. + uPulse * 1.8);
    // Snopy światła z góry.
    vec2 top = (q - vec2(uSpot.x - .1, 1.35)) * vec2(wide, 1.);
    float a = atan(top.x, -top.y);
    float rays = pow(.5 + .5 * sin(a * 23. + uTime * .13), 3.) * pow(.5 + .5 * sin(a * 11. - uTime * .09), 2.);
    color += vec3(.008, .07, .082) * rays * exp(-length(top) * 1.5) * .9;
    color += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 340.;
    gl_FragColor = vec4(color, 1.);
  }`;

// Przy szybkim ruchu i uderzeniu obraz rozszczepia się na kolory od środka.
const warpShader = {
  uniforms: { tDiffuse: { value: null }, uPower: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uPower;
    varying vec2 vUv;
    void main() {
      vec2 off = (vUv - .5) * uPower;
      vec3 c = vec3(0.);
      for (int i = 0; i < 4; i++) {
        float k = float(i) / 3.;
        c.r += texture2D(tDiffuse, vUv - off * (.35 + k)).r;
        c.g += texture2D(tDiffuse, vUv - off * k * .8).g;
        c.b += texture2D(tDiffuse, vUv + off * (.35 + k) * .5).b;
      }
      gl_FragColor = vec4(c / 4., 1.);
    }`,
};

/* ---------- Kamera ---------- */

// shift: przesunięcie obrazu w bok na szerokim ekranie, żeby zostało miejsce na tekst.
const VIEWS = [
  { from: [-3.6, 2.5, 10.4], to: [0, 2.15, 0], shift: 0.21 },
  { from: [3.6, 2.7, 12.6], to: [0, 1.95, 0], shift: 0, phone: [9.5, 3.4, 9] },
  { from: [-8.4, 5.6, 13.4], to: [0.6, 1.5, 0], shift: -0.27 },
  { from: [4.6, 1.3, 7.6], to: [0, 2.25, 0], shift: 0.2 },
  { from: [-8.6, 2.6, 13], to: [0, 2.45, 0], shift: -0.24 },
  { from: [3.2, 2.5, 18.5], to: [0, 1.95, 0], shift: 0 },
].map((v) => ({ from: new Vector3(...(v.phone && innerWidth <= 900 ? v.phone : v.from)), to: new Vector3(...v.to), shift: v.shift }));
const SIZES = [0.0815, 0.098, 0.17, 0.0262 * BODY, 0.103, 0.0815];
const REP_SECONDS = 2.6;

/** Rysuje scenę i trzyma ją w zgodzie z przewijaniem strony. */
export function startScene(canvas, sections, { still, onRep, onLoad, tags = {} }) {
  const renderer = new WebGLRenderer({ canvas, powerPreference: 'high-performance' });
  const phone = matchMedia('(pointer: coarse)').matches;
  const scene = new Scene(), camera = new PerspectiveCamera(36, 1, 0.1, 90);
  const composer = new EffectComposer(renderer, new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples: phone ? 2 : 4 }));
  const bloom = new UnrealBloomPass(new Vector2(4, 4), 0.34, 0.6, 0.8);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(bloom);
  const warp = new ShaderPass(warpShader);
  composer.addPass(warp);
  composer.addPass(new OutputPass());

  const shared = {
    uTime: { value: 0 }, uBurst: { value: 0 }, uPointerPower: { value: 0 }, uIntro: { value: still ? 1 : 0 },
    uRayFrom: { value: new Vector3() }, uRayDir: { value: new Vector3(0, 0, -1) },
    uRings: { value: Array.from({ length: 4 }, () => new Vector4(0, 0, -99, 0)) },
    uCalm: { value: Array.from({ length: 4 }, () => new Vector4(0, 0, -9, -9)) }, uWide: { value: 1 }, uScreen: { value: new Vector2(1, 1) },
    uFog: { value: new Vector2(14, 30) }, uFogColor: { value: new Color('#0b1416') },
  };

  /* ---------- Tło, podłoga, klocki ---------- */

  const sky = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
    uniforms: { uScreen: shared.uScreen, uSpot: { value: new Vector2(0.5, 0.5) }, uTime: shared.uTime, uPulse: { value: 0 } },
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 1., 1.); }', fragmentShader: skyFragment, depthTest: false, depthWrite: false,
  }));
  sky.renderOrder = -3;

  const cubes = new InstancedBufferGeometry();
  const cube = new RoundedBoxGeometry(1, 1, 1, 1, 0.12);
  cubes.index = cube.index;
  cubes.setAttribute('position', cube.attributes.position);
  cubes.setAttribute('normal', cube.attributes.normal);
  cubes.instanceCount = COUNT;
  const parts = new Float32Array(COUNT);
  const attribute = (list, start, isBody) => {
    const data = new Float32Array(COUNT * 4), step = 7919; // krok względnie pierwszy z COUNT miesza kolejność
    for (let i = 0; i < COUNT; i++) {
      const k = (i * step + start) % COUNT;
      const item = k < list.length ? list[k] : null;
      if (item) { data.set(item.slice(0, 4), i * 4); if (isBody) parts[i] = item[4]; }
      else {
        const a = noise(i + start) * 6.283, r = 3 + noise(i * 3 + start) * 7;
        // Drobiny sylwetki są w układzie tułowia, więc mają mniejsze liczby.
        const scale = isBody ? 1 / BODY : 1;
        data.set([Math.cos(a) * r * scale, (noise(i * 5 + start) * 6 - (isBody ? 1.8 : 0)) * scale, Math.sin(a) * r * scale, -1], i * 4);
      }
    }
    return new InstancedBufferAttribute(data, 4);
  };
  // Gdy klocków jest za dużo, wypada równo co któryś, a nie cały koniec kształtu.
  const fit = (list) => (list.length <= COUNT ? list : Array.from({ length: COUNT }, (_, i) => list[Math.floor((i * list.length) / COUNT)]));
  cubes.setAttribute('aLogo', attribute(fit(logoShape()), 0));
  cubes.setAttribute('aBarbell', attribute(fit(barbellShape()), 611));
  cubes.setAttribute('aBars', attribute(fit(barShape()), 1301));
  cubes.setAttribute('aBody', attribute(fit(bodyShape()), 2903, true));
  cubes.setAttribute('aCells', attribute(fit(calendarShape()), 4507));
  cubes.setAttribute('aPart', new InstancedBufferAttribute(parts, 1));
  cubes.setAttribute('aRand', new InstancedBufferAttribute(Float32Array.from({ length: COUNT * 4 }, (_, i) => noise(i * 1.37 + 5)), 4));
  const morph = {
    uFrom: { value: 0 }, uTo: { value: 0 }, uMix: { value: 0 }, uCells: { value: 0 }, uSize: { value: SIZES },
    uLoad: { value: [0, 0, 0] }, uLift: { value: 0 }, uScan: { value: -9 },
    uBones: { value: Array.from({ length: 13 }, () => new Matrix4()) },
  };
  const cubeMesh = (flip) => {
    const mesh = new Mesh(cubes, new ShaderMaterial({ uniforms: { ...shared, ...morph, uFlip: { value: flip } }, vertexShader: cubeVertex, fragmentShader: cubeFragment, transparent: flip < 0, side: 2 }));
    mesh.frustumCulled = false;
    mesh.renderOrder = flip < 0 ? -2 : 1;
    return mesh;
  };
  const reflection = cubeMesh(-1);

  const floor = new InstancedBufferGeometry(), tile = new RoundedBoxGeometry(1, 1, 1, 2, 0.1), spots = [];
  for (let x = -26; x <= 26; x++) for (let z = -24; z <= 20; z++) spots.push(x, z, noise(x * 57 + z * 131));
  floor.index = tile.index;
  floor.setAttribute('position', tile.attributes.position);
  floor.setAttribute('normal', tile.attributes.normal);
  floor.setAttribute('aSpot', new InstancedBufferAttribute(new Float32Array(spots), 3));
  floor.instanceCount = spots.length / 3;
  const fill = { value: 0 };
  const floorMesh = new Mesh(floor, new ShaderMaterial({ uniforms: { ...shared, uFill: fill }, vertexShader: floorVertex, fragmentShader: floorFragment, transparent: true }));
  floorMesh.frustumCulled = false;
  floorMesh.renderOrder = -1;
  scene.add(sky, reflection, floorMesh, cubeMesh(1));

  /* ---------- Świetlne linie ---------- */

  const glow = (color, power) => new MeshBasicMaterial({ color: new Color(color).multiplyScalar(power) });
  class HandTrail extends Curve {
    getPoint(t, target = new Vector3()) { return target.copy(pose(t).hand).multiplyScalar(BODY); }
  }
  const trail = new Mesh(new TubeGeometry(new HandTrail(), 120, 0.03, 8), glow('#facc15', 2.2));
  // Linia wzrostu nad wykresem: tydzień po tygodniu, przed słupkami.
  const weeks = Array.from({ length: 16 }, (_, c) => new Vector3((c - 7.5) * 0.64, 0.7 + (c / 15) ** 1.35 * 2.9 + (noise(c + 40) - 0.5) * 0.4, 2.6));
  const growth = new CatmullRomCurve3(weeks);
  const line = new Mesh(new TubeGeometry(growth, 160, 0.034, 8), glow('#bdf6ff', 1.7));
  const comet = new Mesh(new SphereGeometry(0.13, 24, 16), glow('#ffffff', 2.2));
  scene.add(trail, line, comet);
  // Szkielet, który widzi kamera: kości i stawy świecą przez sylwetkę.
  const skeleton = Array.from({ length: 22 }, (_, i) => {
    const mesh = new Mesh(comet.geometry, new MeshBasicMaterial({ color: new Color(i < 10 ? '#d9fbff' : '#facc15').multiplyScalar(i < 10 ? 1.1 : 1.6), transparent: true, depthTest: false }));
    mesh.renderOrder = 5;
    scene.add(mesh);
    return mesh;
  });
  const UP = new Vector3(0, 1, 0);
  function drawSkeleton(p, seen) {
    skeleton.forEach((m) => { m.visible = seen > 0.01; m.material.opacity = seen; });
    if (seen <= 0.01) return;
    const neck = p.hip.clone().addScaledVector(p.dir, 0.5);
    const bones = [[p.hip, neck], [p.sl, p.sr], [p.sl, p.el], [p.el, p.free], [p.sr, p.er], [p.er, p.hand], [p.hl, p.kl], [p.kl, p.al], [p.hr, p.kr], [p.kr, p.ar]];
    bones.forEach(([from, to], i) => {
      const d = new Vector3().subVectors(to, from);
      skeleton[i].position.copy(from).add(to).multiplyScalar(BODY / 2);
      skeleton[i].scale.set(0.13, (d.length() * BODY) / 0.26, 0.13);
      skeleton[i].quaternion.setFromUnitVectors(UP, d.normalize());
    });
    [neck, p.sl, p.sr, p.el, p.er, p.hand, p.hl, p.hr, p.kl, p.kr, p.al, p.ar].forEach((at, i) => { skeleton[i + 10].position.copy(at).multiplyScalar(BODY); skeleton[i + 10].scale.setScalar(0.42); });
  }
  const reveal = (mesh, part) => { const n = mesh.geometry.index.count; mesh.visible = part > 0.003; mesh.geometry.setDrawRange(0, Math.floor((clamp(part) * n) / 48) * 48); };

  /* ---------- Fale i dotyk ---------- */

  let ringAt = 0, burstAt = -99, shakeAt = -99, shakePower = 1, time = 0;
  const ring = (x, z, power) => { Object.assign(shared.uRings.value[ringAt++ % 4], { x, y: z, z: time, w: power }); };
  const pointer = { x: 0, y: 0, on: 0, goal: 0 }, eased = { x: 0, y: 0 };
  function follow(ev) {
    pointer.x = (ev.clientX / innerWidth) * 2 - 1;
    pointer.y = 1 - (ev.clientY / innerHeight) * 2;
    pointer.goal = 1;
  }
  if (!still) {
    addEventListener('pointermove', follow, { passive: true });
    document.documentElement.addEventListener('pointerleave', () => (pointer.goal = 0));
    for (const end of ['pointerup', 'pointercancel']) addEventListener(end, (ev) => { if (ev.pointerType !== 'mouse') pointer.goal = 0; });
    addEventListener('click', (ev) => {
      if (ev.target.closest('a, button, header, #cover, .pass') || time - burstAt < 0.7) return;
      burstAt = shakeAt = time;
      shakePower = 1;
      ring(0, 0, 1.3);
    });
  }

  /* ---------- Klatka ---------- */

  let sharp = 1, slow = 0, drawn = 0, before = 0, settled = false, width = 0, height = 0, stage = still ? 0 : null, began = 0, landed = still, reps = 0, lastBeat = 0, last = 0, cells = 0;
  let loaded = 0, plates = -1, lift = 0, fall = 0, speed = 0, stageWas = 0;
  const eye = new Vector3(), aim = new Vector3(), spotAt = new Vector3();

  function resize() {
    width = innerWidth;
    height = canvas.clientHeight;
    const ratio = Math.min(devicePixelRatio, phone ? 1.5 : 1.75) * sharp;
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    composer.setPixelRatio(ratio);
    composer.setSize(width, height);
    bloom.setSize((width * ratio) / 2, (height * ratio) / 2);
    shared.uScreen.value.set(width * ratio, height * ratio);
    shared.uWide.value = width / height;
    camera.aspect = width / height;
  }

  /** Numer sekcji z ułamkiem, bez wygładzania. */
  function target() {
    const mid = innerHeight / 2;
    const centers = sections.map((el) => { const b = el.getBoundingClientRect(); return b.top + b.height / 2 - mid; });
    if (centers[0] >= 0) return 0;
    const i = centers.findLastIndex((c) => c <= 0);
    return i === centers.length - 1 ? i : i - centers[i] / (centers[i + 1] - centers[i]);
  }

  // Gdzie na ekranie jest teraz tekst. Karnet na końcu ma własne tło.
  const range = document.createRange();
  function findText() {
    const boxes = [];
    for (const section of sections.slice(0, -1)) {
      const frame = section.getBoundingClientRect();
      if (frame.bottom < 0 || frame.top > innerHeight) continue;
      const calm = section.querySelectorAll('.calm');
      for (const el of calm.length ? calm : [section.firstElementChild]) {
        range.selectNodeContents(el);
        const box = range.getBoundingClientRect();
        if (box.bottom > 0 && box.top < innerHeight) boxes.push(box);
      }
    }
    shared.uCalm.value.forEach((v, i) => {
      const box = boxes[i];
      if (box) v.set(((box.left + box.right) / width) - 1, 1 - (box.top + box.bottom) / height, box.width / width, box.height / height);
      else v.set(0, 0, -9, -9);
    });
  }

  /** Talerze zakłada przewijanie. Gdy są wszystkie, sztanga spada na podłogę. */
  function loadBar(seen) {
    const box = sections[1].getBoundingClientRect(), goal = still ? 3 : clamp((-box.top / (box.height - innerHeight) - 0.22) / 0.46) * 3;
    loaded += (goal - loaded) * (still ? 1 : 1 - Math.exp(-last * 9));
    const load = morph.uLoad.value;
    for (let i = 0; i < 3; i++) load[i] = smooth(0, 0.92, loaded - i);
    const now = load.filter((v) => v > 0.97).length;
    if (now !== plates) {
      if (now > plates && now > 0 && seen > 0.9) { ring(-3, 0, 0.5); ring(3, 0, 0.5); shakeAt = time; shakePower = 0.5; }
      plates = now;
      onLoad?.(now, LOAD[now]);
    }
    if (still) lift = 0;
    else if (now < 3) { lift += (0.5 - lift) * (1 - Math.exp(-last * 5)); fall = 0; }
    else if (lift > 0 || fall !== 0) {
      fall -= 17 * last;
      lift += fall * last;
      if (lift <= 0) {
        if (fall < -2 && seen > 0.9) { ring(0, 0, 1.9 * Math.min(1, -fall / 4)); shakeAt = time; shakePower = -fall / 2.4; }
        lift = 0;
        fall = fall < -1.2 ? -fall * 0.3 : 0;
      }
    }
    morph.uLift.value = lift;
  }

  const pin = new Vector3(), pinAt = new Vector3();
  function tag(el, at, text, seen, left = 0.5) {
    if (!el) return;
    el.style.opacity = seen;
    if (seen < 0.01) return;
    if (el.textContent !== text) el.textContent = text;
    pin.copy(at).project(camera);
    const size = el.offsetWidth, before = size * left + 12, after = size * (1 - left) + 12;
    el.style.transform = `translate(${clamp((pin.x + 1) * width / 2, before, width - after).toFixed(1)}px, ${((1 - pin.y) * height / 2).toFixed(1)}px) translate(${-100 * left}%, -100%)`;
  }

  function draw() {
    findText();
    const a = Math.min(Math.floor(stage), 5), b = Math.min(a + 1, 5), raw = stage - a;
    // Kształt stoi, dopóki tekst sekcji jest na ekranie.
    const f = smooth(0.3, 0.7, raw), here = (k) => (a === k ? 1 - f : b === k ? f : 0);
    const intro = still ? 9 : time - began;
    shared.uTime.value = time;
    shared.uIntro.value = clamp(intro / 2.3);
    if (!landed && intro > 2) { landed = true; ring(0, 0, 1.5); shakeAt = time; }
    morph.uFrom.value = a;
    morph.uTo.value = b;
    morph.uMix.value = f;

    const since = time - burstAt;
    shared.uBurst.value = since < 3 ? 1.05 * since * 5 * Math.exp(1 - since * 5) : 0;
    pointer.on += (pointer.goal - pointer.on) * 0.09;
    shared.uPointerPower.value = pointer.on;
    eased.x += (pointer.x - eased.x) * 0.06;
    eased.y += (pointer.y - eased.y) * 0.06;

    // Powtórzenie: szybki zryw, chwila na górze, spokojny powrót.
    const beat = still ? 0.45 : (time / REP_SECONDS) % 1, body = here(3);
    if (here(1) > 0) loadBar(here(1));
    const rep = smooth(0.04, 0.34, beat) * (1 - smooth(0.58, 0.97, beat));
    if (body > 0) setBones(morph.uBones.value, rep);
    const form = pose(rep), seen = smooth(0.96, 1, body);
    drawSkeleton(form, seen);
    morph.uScan.value = seen > 0 && !still ? 2.1 + Math.sin(time * 1.1) * 2.3 : -9;
    if (body > 0.95) {
      if (lastBeat < 0.34 && beat >= 0.34) { onRep?.(++reps); ring(0, 0, 0.95); }
    } else if (body === 0) reps = 0;
    lastBeat = beat;
    reveal(trail, body < 0.97 ? 0 : beat < 0.34 ? rep : 1);

    const chart = smooth(0.75, 1, here(2));
    reveal(line, chart);
    comet.visible = chart > 0.01;
    if (comet.visible) comet.position.copy(growth.getPointAt(clamp(chart, 0.001, 0.999)));

    // Kalendarz wypełnia się, a potem stoi pełny.
    cells = here(4) > 0.9 ? Math.min(1.2, cells + (still ? 2 : last * 0.42)) : here(4) === 0 ? -0.1 : cells;
    morph.uCells.value = cells;
    fill.value = here(5);

    const VA = VIEWS[a], VB = VIEWS[b], wide = width > 900;
    eye.lerpVectors(VA.from, VB.from, f);
    aim.lerpVectors(VA.to, VB.to, f);
    const back = wide ? Math.max(1, 1.5 / camera.aspect) : clamp(0.98 / camera.aspect, 1.1, 2.2);
    // Kamera wlatuje w środek chmury, a w spoczynku wolno krąży.
    eye.sub(aim).multiplyScalar(back * (1 - 0.14 * Math.sin(f * Math.PI)) * (1 + (1 - clamp(intro / 2.6)) * 0.5));
    const orbit = (raw - f) * 0.9 + (still ? 0 : Math.sin(time * 0.23) * 0.07) + eased.x * 0.12;
    eye.applyAxisAngle(new Vector3(0, 1, 0), orbit);
    camera.position.copy(aim).add(eye);
    camera.position.y = Math.max(0.7, camera.position.y - eased.y * 0.5);
    const shake = Math.exp(-(time - shakeAt) * 6) * 0.09 * shakePower;
    if (!still && shake > 0.001) camera.position.add(new Vector3(Math.sin(time * 71), Math.cos(time * 83), 0).multiplyScalar(shake));
    camera.lookAt(aim);
    const distance = camera.position.distanceTo(aim);
    shared.uFog.value.set(distance * 1.05, distance * 2.1);
    const end = clamp(stage - 4), x = wide ? lerp(VA.shift, VB.shift, f) : 0, y = wide ? end * 0.225 : 0.235 + end * 0.05;
    camera.setViewOffset(width, height, -x * width, y * height, width, height);
    camera.updateMatrixWorld();
    shared.uRayFrom.value.copy(camera.position);
    shared.uRayDir.value.set(pointer.x, pointer.y, 0.5).unproject(camera).sub(camera.position).normalize();
    spotAt.copy(aim).project(camera);
    sky.material.uniforms.uSpot.value.set(spotAt.x / 2 + 0.5, spotAt.y / 2 + 0.5);
    sky.material.uniforms.uPulse.value = Math.exp(-(time - shakeAt) * 2.2) + shared.uBurst.value;

    tag(tags.kilos, comet.position, `${Math.round(lerp(8200, 14600, chart) / 100) * 100} kg`.replace(/(\d)(\d{3}) /, '$1\u00a0$2 '), smooth(0.2, 0.5, chart), 0.86);
    const bend = Math.round((form.dir.angleTo(new Vector3().subVectors(form.kr, form.hr)) * 180) / Math.PI);
    tag(tags.hip, pinAt.copy(form.hip).multiplyScalar(BODY).add(new Vector3(0, 0.1, 0)), `Biodra ${bend}°`, seen);
    const week = clamp(Math.ceil(cells * 16), 1, 16);
    tag(tags.week, pinAt.set((week - 8.5) * 0.64, 5, 0.3), week === 16 ? 'Ten tydzień' : `Tydzień ${week}`, here(4) > 0.99 && cells > 0 ? 1 : 0);

    speed += (Math.abs(stage - stageWas) / Math.max(last, 0.008) - speed) * 0.15;
    stageWas = stage;
    warp.uniforms.uPower.value = still ? 0 : Math.min(0.05, speed * 0.012 * Math.sin(f * Math.PI) + shared.uBurst.value * 0.03 + (shake > 0.001 ? shake * 0.16 : 0));
    composer.render();
  }

  function frame(now) {
    if (document.hidden) return;
    last = clamp(now / 1000 - time, 0, 0.1);
    time = still ? 5 : now / 1000;
    const goal = target();
    if (stage === null) {
      stage = goal;
      began = goal < 0.5 ? time : time - 9;
      landed = goal >= 0.5;
    }
    stage += (goal - stage) * (still ? 1 : 1 - Math.exp(-last * 7));
    if (Math.abs(goal - stage) < 0.0004) stage = goal;
    // Sekcje z pełnym tłem zasłaniają scenę, więc nie ma czego rysować.
    const cover = document.querySelector('#cover').getBoundingClientRect();
    const shown = cover.top > 0 || cover.bottom < innerHeight;
    if (shown) draw();
    // Gdy sprzęt nie nadąża, scena traci trochę ostrości zamiast płynności.
    // Jeśli to nic nie dało, ekran sam ma limit klatek (np. oszczędzanie baterii), więc ostrość wraca.
    if (still || !shown || settled || time - began < 3) return void (slow = drawn = 0);
    slow += last;
    if (++drawn === 40) {
      const pace = slow / 40;
      if (before && pace > before * 0.92) { sharp /= 0.75; settled = true; resize(); }
      else if (pace > 0.021 && sharp > 0.5) { before = pace; sharp *= 0.75; resize(); }
      else before = 0;
      slow = drawn = 0;
    }
  }

  resize();
  addEventListener('resize', () => { resize(); if (still) frame(0); });
  if (still) { addEventListener('scroll', () => frame(0), { passive: true }); frame(0); }
  else renderer.setAnimationLoop(frame);
}
