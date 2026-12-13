// 3D exercise demos: a shaded athlete figure posed with inverse kinematics.
// Each animation is a loop of key poses in the side (x/y) plane; x = forward, y = up, z = sideways.
import * as THREE from './three.module.min.js';

const D2R = Math.PI / 180;
const dir2 = (a) => [Math.cos(a * D2R), Math.sin(a * D2R)];
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const ZV = V(0, 0, 1);
const YUP = V(0, 1, 0);

// body proportions (metres)
const B = { spine: 0.52, ua: 0.30, fa: 0.27, th: 0.44, sh: 0.43, shW: 0.19, hipW: 0.095 };
const COL = { skin: 0xc68863, shirt: 0x2f3b4c, shorts: 0x161b26, shoe: 0xeef1f5, sole: 0x2a2f38, hair: 0x1b130e, metal: 0xa9b2bd, wood: 0x9a6a3c, floor: 0x161719, mat: 0x283346, box: 0x3a4250 };

/* ---------------- geometry helpers ---------------- */
function lathe(profile, seg = 22) {
  const g = new THREE.LatheGeometry(profile.map(([t, r]) => new THREE.Vector2(Math.max(r, 0.0005), t)), seg);
  g.computeVertexNormals();
  return g;
}
const mat = (color, rough = 0.6, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });

class Seg {
  constructor(geo, m, parent) {
    this.mesh = new THREE.Mesh(geo, m);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    parent.add(this.mesh);
  }
  set(a, b) {
    const d = new THREE.Vector3().subVectors(b, a);
    const len = Math.max(d.length(), 1e-4);
    this.mesh.position.copy(a);
    this.mesh.scale.set(1, len, 1);
    this.mesh.quaternion.setFromUnitVectors(YUP, d.divideScalar(len));
  }
}
function ball(r, m, parent, sy = 1) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), m);
  mesh.scale.y = sy;
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}
function setBasis(obj, origin, X, Y, Z, sx = 1, sy = 1, sz = 1) {
  obj.matrixAutoUpdate = false;
  obj.matrix.makeBasis(X.clone().multiplyScalar(sx), Y.clone().multiplyScalar(sy), Z.clone().multiplyScalar(sz));
  obj.matrix.setPosition(origin);
  obj.matrixWorldNeedsUpdate = true;
}

/* ---------------- the athlete ---------------- */
function makeAthlete() {
  const g = new THREE.Group();
  const skin = mat(COL.skin, 0.55), shirt = mat(COL.shirt, 0.85), shorts = mat(COL.shorts, 0.9);
  const shoe = mat(COL.shoe, 0.7), hair = mat(COL.hair, 0.95), dark = mat(0x111111, 0.4);

  const torso = new THREE.Mesh(lathe([[-0.06, 0], [-0.05, 0.13], [0.05, 0.148], [0.25, 0.138], [0.45, 0.132], [0.68, 0.158], [0.85, 0.176], [0.96, 0.165], [1.01, 0.13], [1.05, 0.06], [1.055, 0]], 28), shirt);
  const hips = new THREE.Mesh(lathe([[-0.17, 0], [-0.16, 0.115], [-0.1, 0.152], [0.06, 0.156], [0.2, 0.146], [0.205, 0]], 28), shorts);
  [torso, hips].forEach((m) => { m.castShadow = true; m.receiveShadow = true; g.add(m); });

  const head = new THREE.Group();
  ball(0.1, skin, head, 1.12);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.104, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.52), hair);
  cap.scale.y = 1.1; cap.rotation.z = 0.45; cap.position.y = 0.01;
  head.add(cap);
  const nose = ball(0.017, skin, head); nose.position.set(0.098, -0.01, 0);
  [-1, 1].forEach((s) => {
    const eye = ball(0.011, dark, head); eye.position.set(0.088, 0.025, 0.036 * s);
    const ear = ball(0.022, skin, head, 1.4); ear.position.set(0, 0, 0.1 * s);
  });
  g.add(head);
  const neck = new Seg(lathe([[0, 0.052], [1, 0.045]], 16), skin, g);

  const side = () => ({
    delt: ball(0.064, skin, g),
    ua: new Seg(lathe([[0, 0.05], [0.25, 0.052], [0.5, 0.049], [0.82, 0.039], [1, 0.036]]), skin, g),
    elbow: ball(0.037, skin, g),
    fa: new Seg(lathe([[0, 0.037], [0.2, 0.042], [0.6, 0.033], [1, 0.026]]), skin, g),
    hand: new Seg(lathe([[0, 0.028], [0.45, 0.034], [0.85, 0.027], [1, 0.012], [1.01, 0]]), skin, g),
    sleeve: new Seg(lathe([[0, 0.1], [0.6, 0.092], [1, 0.087]]), shorts, g),
    th: new Seg(lathe([[0, 0.085], [0.3, 0.08], [0.8, 0.058], [1, 0.05]]), skin, g),
    knee: ball(0.052, skin, g),
    shin: new Seg(lathe([[0, 0.05], [0.22, 0.056], [0.65, 0.038], [1, 0.031]]), skin, g),
    foot: new Seg(lathe([[0, 0], [0.02, 0.04], [0.4, 0.048], [0.85, 0.04], [1, 0.02], [1.01, 0]], 18), shoe, g),
  });
  const sides = [side(), side()];

  function pose(p) {
    const Y = V(...dir2(p.spine), 0);
    const X = new THREE.Vector3().crossVectors(Y, ZV);
    if (p.supine) X.negate();
    const Zb = new THREE.Vector3().crossVectors(X, Y);
    const sc = p.sh ? V(...p.sh) : V(...p.hip).addScaledVector(Y, B.spine);
    const pel = sc.clone().addScaledVector(Y, -B.spine);
    setBasis(torso, pel, X, Y, Zb, 0.62, B.spine, 1);
    setBasis(hips, pel, X, Y, Zb, 0.7, B.spine, 1);

    // head
    const hd = V(...dir2(p.spine + (p.head || 0)), 0);
    const nb = sc.clone().addScaledVector(hd, 0.085);
    neck.set(sc.clone().addScaledVector(Y, -0.02), nb);
    const hc = nb.clone().addScaledVector(hd, 0.095);
    const hX = new THREE.Vector3().crossVectors(hd, ZV);
    if (p.supine) hX.negate();
    setBasis(head, hc, hX, hd, new THREE.Vector3().crossVectors(hX, hd));

    const joints = { sc, pel, hc, wrists: [], ankles: [] };
    [1, -1].forEach((s, i) => {
      const S = sides[i];
      // arms
      const shJ = sc.clone().addScaledVector(Y, -0.035).add(V(0, 0, s * B.shW));
      if (p.sh && p.sh[2]) shJ.z = p.sh[2] + s * B.shW;
      let el, wr;
      if (p.hands) {
        const t = V(p.hands[i][0], p.hands[i][1], p.hands[i][2]);
        const pole = V(p.armPole[0], p.armPole[1], p.armPole[2] * s);
        [el, wr] = ik(shJ, t, B.ua, B.fa, pole);
      } else {
        const [ua, bend] = p.armFK[i];
        el = shJ.clone().add(V(...dir2(ua).map((v) => v * B.ua), s * 0.03));
        wr = el.clone().add(V(...dir2(ua + bend).map((v) => v * B.fa), s * 0.01));
      }
      S.delt.position.copy(shJ);
      S.ua.set(shJ, el); S.elbow.position.copy(el); S.fa.set(el, wr);
      const hdv = p.handDir ? V(...p.handDir).normalize() : new THREE.Vector3().subVectors(wr, el).normalize();
      S.hand.set(wr, wr.clone().addScaledVector(hdv, 0.09));
      // legs
      const hipJ = pel.clone().addScaledVector(Y, -0.045).add(V(0, 0, s * B.hipW));
      let kn, an;
      if (p.feet) {
        const t = V(...p.feet[i]);
        const pole = p.legPole ? V(p.legPole[0], p.legPole[1], p.legPole[2] * s) : X.clone();
        [kn, an] = ik(hipJ, t, B.th, B.sh, pole);
      } else {
        const [tha, bend] = p.legFK[i];
        kn = hipJ.clone().add(V(...dir2(tha).map((v) => v * B.th), s * 0.01));
        an = kn.clone().add(V(...dir2(tha - bend).map((v) => v * B.sh), 0));
      }
      S.sleeve.set(hipJ.clone().addScaledVector(Y, 0.03), hipJ.clone().lerp(kn, 0.42));
      S.th.set(hipJ, kn); S.knee.position.copy(kn); S.shin.set(kn, an);
      const sd = new THREE.Vector3().subVectors(an, kn).normalize();
      const fd = p.footDir ? V(...p.footDir).normalize() : (p.supine ? V(sd.y, -sd.x, 0) : V(-sd.y, sd.x, 0));
      S.foot.set(an.clone().addScaledVector(fd, -0.05), an.clone().addScaledVector(fd, 0.2));
      joints.wrists.push(wr); joints.ankles.push(an, an.clone().addScaledVector(fd, 0.2));
    });
    return joints;
  }
  return { group: g, pose };
}

// two-bone IK: returns [middle joint, end joint]
function ik(root, target, a, b, pole) {
  const d = new THREE.Vector3().subVectors(target, root);
  let dist = d.length();
  const u = d.clone().divideScalar(dist || 1);
  dist = Math.min(Math.max(dist, Math.abs(a - b) + 1e-3), a + b - 1e-4);
  const x = (a * a - b * b + dist * dist) / (2 * dist);
  const h = Math.sqrt(Math.max(a * a - x * x, 0));
  const pp = pole.clone().addScaledVector(u, -pole.dot(u));
  if (pp.lengthSq() < 1e-8) pp.set(0, 0, 1);
  pp.normalize();
  const mid = root.clone().addScaledVector(u, x).addScaledVector(pp, h);
  const end = root.clone().addScaledVector(u, dist);
  return [mid, end];
}

/* ---------------- equipment ---------------- */
function makeEquipment(scene) {
  const metal = mat(COL.metal, 0.35, 0.8), wood = mat(COL.wood, 0.6), black = mat(0x22262e, 0.5, 0.3);
  const E = {};
  const cyl = (r, len, m, parent, axis = 'y') => {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 18), m);
    if (axis === 'z') c.rotation.x = Math.PI / 2;
    if (axis === 'x') c.rotation.z = Math.PI / 2;
    c.castShadow = true; c.receiveShadow = true;
    parent.add(c); return c;
  };
  const station = (h, w) => {
    const grp = new THREE.Group();
    const bar = cyl(0.017, w + 0.1, metal, grp, 'z'); bar.position.set(0, h, 0);
    [-1, 1].forEach((s) => { const p = cyl(0.03, h, black, grp); p.position.set(-0.04, h / 2, s * w / 2); });
    scene.add(grp); return grp;
  };
  E.bar = station(2.4, 1.25);
  E.lowbar = station(1.0, 1.1);
  E.dipbars = new THREE.Group();
  [-1, 1].forEach((s) => {
    const b = cyl(0.022, 0.8, metal, E.dipbars, 'x'); b.position.set(0, 1.35, s * 0.3);
    [-0.32, 0.32].forEach((x) => { const p = cyl(0.03, 1.35, black, E.dipbars); p.position.set(x, 0.675, s * 0.3); });
  });
  scene.add(E.dipbars);
  E.parallettes = new THREE.Group();
  [-1, 1].forEach((s) => {
    const b = cyl(0.018, 0.42, wood, E.parallettes, 'x'); b.position.set(0, 0.25, s * 0.28);
    [-0.18, 0.18].forEach((x) => {
      const p = cyl(0.015, 0.25, black, E.parallettes); p.position.set(x, 0.125, s * 0.28);
      const f = cyl(0.014, 0.2, black, E.parallettes, 'z'); f.position.set(x, 0.014, s * 0.28);
    });
  });
  scene.add(E.parallettes);
  E.box = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.45, 0.6), mat(COL.box, 0.8));
  E.box.position.set(-1.38, 0.225, 0); E.box.castShadow = true; E.box.receiveShadow = true;
  scene.add(E.box);
  return E;
}

/* ---------------- animations ---------------- */
const hz = (x, y, z) => [[x, y, z], [x, y, -z]];
function norm(p) {
  const q = { head: 0, supine: false, hands: null, armPole: [-1, 0, 0.5], armFK: null, handDir: null, feet: null, legPole: null, legFK: null, footDir: null, ...p };
  if (q.legFK && typeof q.legFK[0] === 'number') q.legFK = [q.legFK, q.legFK];
  if (q.armFK && typeof q.armFK[0] === 'number') q.armFK = [q.armFK, q.armFK];
  if (!q.hands && !q.armFK) q.armFK = [[-90, 10], [-90, 10]];
  if (!q.feet && !q.legFK) q.legFK = [[-90, 0], [-90, 0]];
  return q;
}
const A = {};
function def(key, equip, dur, keys, extra = {}) {
  A[key] = { equip, dur, keys: keys.map(([t, p]) => [t, norm(p)]), thumbT: 0.45, ...extra };
}
function loop(a, b, hold = 0.1) { return [[0, a], [0.5 - hold, b], [0.5 + hold, b], [1, a]]; }

// --- hanging ---
const HANG = { sh: [0, 1.82, 0], spine: 92, hands: hz(0.02, 2.35, 0.3), armPole: [0.2, -1, 0.5], legFK: [-95, 20] };
const PU_TOP = { ...HANG, sh: [-0.12, 2.29, 0], spine: 102, head: -6, armPole: [0.3, -1, 0.9], legFK: [-100, 35] };
def('pullup', ['bar'], 2.8, loop(HANG, PU_TOP));
const CH = { ...HANG, hands: hz(0.02, 2.35, 0.17), armPole: [1, -1, 0.3] };
def('chinup', ['bar'], 2.8, loop(CH, { ...CH, sh: [-0.11, 2.29, 0], spine: 100, legFK: [-100, 35] }));
def('pullneg', ['bar'], 6, [[0, PU_TOP], [0.12, PU_TOP], [0.84, HANG], [0.92, HANG], [1, PU_TOP]], { thumbT: 0.3 });
def('scappull', ['bar'], 2.2, loop(HANG, { ...HANG, sh: [0, 1.88, 0], spine: 95 }), { thumbT: 0.5 });
def('deadhang', ['bar'], 4, loop(HANG, { ...HANG, spine: 94, legFK: [-93, 14] }, 0.05));
const KR0 = { ...HANG, legFK: [-92, 8] };
def('kneeraise', ['bar'], 2.6, loop(KR0, { ...HANG, spine: 97, legFK: [12, 110] }));
def('legraise', ['bar'], 2.8, loop(KR0, { ...HANG, spine: 100, legFK: [0, 0] }));
def('t2b', ['bar'], 2.8, loop(KR0, { ...HANG, spine: 122, legFK: [95, 0], head: -10 }));

// --- rows (supine under a low bar) ---
const ROW0 = { sh: [0, 0.4, 0], spine: 15, supine: true, hands: hz(0, 0.95, 0.28), armPole: [-1, -1, 0.4], legFK: [195, 0] };
def('rows', ['lowbar'], 2.6, loop(ROW0, { ...ROW0, sh: [-0.17, 0.8, 0], spine: 32, legFK: [212, 0] }));

// --- push-ups ---
const PUSH = (hands, pole = [-1, 0.2, 0.9]) => ({ hands, handDir: [1, 0, 0], armPole: pole });
const pu = (extra) => [
  { sh: [0, 0.62, 0], spine: 22, legFK: [202, 0], ...extra },
  { sh: [0.095, 0.2, 0], spine: 4.6, legFK: [184.6, 0], ...extra },
];
def('pushup', [], 2.2, loop(...pu(PUSH(hz(0.02, 0.05, 0.25)))));
def('widepush', [], 2.2, loop(...pu(PUSH(hz(0.02, 0.05, 0.42), [-0.6, 0.3, 1]))));
def('diamond', [], 2.2, loop(...pu(PUSH(hz(0.06, 0.05, 0.05), [-1, 0.3, 0.15]))));
def('decline', ['box'], 2.2, loop(
  { sh: [0.125, 0.62, 0], spine: 4.8, legFK: [184.8, 0], ...PUSH(hz(0.1, 0.05, 0.27)) },
  { sh: [0.1, 0.22, 0], spine: -11.3, legFK: [168.7, 0], ...PUSH(hz(0.1, 0.05, 0.27)) }));
def('parpush', ['parallettes'], 2.4, loop(
  { sh: [0, 0.85, 0], spine: 32.3, legFK: [212.3, 0], ...PUSH(hz(0, 0.29, 0.28)) },
  { sh: [0.2, 0.3, 0], spine: 8.6, legFK: [188.6, 0], ...PUSH(hz(0, 0.29, 0.28)) }));
def('ppp', ['parallettes'], 2.6, loop(
  { sh: [0.15, 0.86, 0], spine: 32.8, legFK: [212.8, 0], ...PUSH(hz(0, 0.29, 0.28), [-1, 0, 0.25]) },
  { sh: [0.33, 0.36, 0], spine: 11, legFK: [191, 0], ...PUSH(hz(0, 0.29, 0.28), [-1, 0, 0.25]) }));
const AR = PUSH(hz(0.02, 0.05, 0.45), [-0.5, 0.3, 1]);
const AR_TOP = { sh: [0.02, 0.56, 0], spine: 19.4, legFK: [199.4, 0], ...AR };
const arch = (z) => ({ sh: [0.097, 0.18, z], spine: 3.8, legFK: [183.8, 0], ...AR });
def('archer', [], 4.4, [[0, AR_TOP], [0.2, arch(0.27)], [0.3, arch(0.27)], [0.5, AR_TOP], [0.7, arch(-0.27)], [0.8, arch(-0.27)], [1, AR_TOP]], { thumbT: 0.25 });
const PK = { hands: hz(0.08, 0.05, 0.22), handDir: [1, 0, 0], armPole: [-1, 0.3, 0.6], feet: hz(-0.6, 0.08, 0.11), legPole: [0.4, -1, 0] };
def('pike', [], 2.4, loop({ hip: [-0.42, 0.9, 0], spine: -60, ...PK }, { hip: [-0.3, 0.82, 0], spine: -72, ...PK }));

// --- dips ---
const DIP_T = { sh: [0, 1.98, 0], spine: 82, hands: hz(0, 1.4, 0.3), handDir: [1, 0, 0], armPole: [-1, 0, 0.3], legFK: [-105, 75] };
const DIP_B = { ...DIP_T, sh: [0.1, 1.63, 0], spine: 70, legFK: [-112, 85] };
def('dips', ['dipbars'], 2.6, loop(DIP_T, DIP_B));
def('dipneg', ['dipbars'], 6, [[0, DIP_T], [0.12, DIP_T], [0.82, DIP_B], [0.9, DIP_B], [1, DIP_T]], { thumbT: 0.5 });

// --- L-sits (parallettes) ---
const LS = { sh: [0.02, 0.87, 0], spine: 92, hands: hz(0, 0.29, 0.28), handDir: [1, 0, 0], armPole: [-1, 0, 0.3] };
const TUCK = { ...LS, legFK: [60, 140] };
const TUCK2 = { ...LS, sh: [0.02, 0.875, 0], legFK: [62, 142] };
const LFULL = { ...LS, spine: 94, legFK: [0, 0] };
def('tuck', ['parallettes'], 3, loop(TUCK, TUCK2, 0.15));
def('oneleg', ['parallettes'], 5, [[0, TUCK], [0.25, { ...LS, legFK: [[0, 0], [60, 140]] }], [0.75, { ...LS, sh: [0.02, 0.875, 0], legFK: [[2, 0], [61, 141]] }], [1, TUCK]], { thumbT: 0.5 });
def('lsit', ['parallettes'], 5, [[0, TUCK], [0.25, LFULL], [0.75, { ...LFULL, sh: [0.02, 0.875, 0], legFK: [2, 0] }], [1, TUCK]], { thumbT: 0.5 });

// --- floor core ---
const PL = { sh: [0, 0.38, 0], spine: 12.5, hands: hz(0.27, 0.05, 0.13), handDir: [1, 0, 0], armPole: [-0.2, -1, 0], legFK: [192.5, 0] };
def('plank', [], 4, loop(PL, { ...PL, sh: [0, 0.385, 0], spine: 12.8, legFK: [192.8, 0] }, 0.15));
const HO = { hip: [0, 0.11, 0], spine: 160, supine: true, head: 12, armFK: [170, 0], legFK: [15, 0] };
def('hollow', [], 4, loop(HO, { ...HO, spine: 158, legFK: [17, 0] }, 0.15));

// --- warm-up ---
const STAND = (a) => ({ sh: [0, 1.5, 0], spine: 90, legFK: [-90, 0], armFK: [a, 0] });
def('armcircles', [], 2.4, [[0, STAND(-90)], [0.25, STAND(0)], [0.5, STAND(90)], [0.75, STAND(180)], [1, STAND(270)]], { linear: true, thumbT: 0.3 });

export const ANIMS = Object.keys(A);

/* ---------------- sampling ---------------- */
function lerpVal(a, b, u) {
  if (typeof a === 'number' && typeof b === 'number') return a + (b - a) * u;
  if (Array.isArray(a) && Array.isArray(b)) return a.map((v, i) => lerpVal(v, b[i], u));
  return a;
}
function sample(anim, t) {
  const k = anim.keys;
  let i = 0;
  while (i < k.length - 2 && t > k[i + 1][0]) i++;
  const [t0, p0] = k[i], [t1, p1] = k[i + 1];
  let u = t1 > t0 ? Math.min(1, Math.max(0, (t - t0) / (t1 - t0))) : 0;
  if (!anim.linear) u = u * u * (3 - 2 * u);
  const out = {};
  for (const key in p0) out[key] = lerpVal(p0[key], p1[key], u);
  return out;
}

/* ---------------- world (scene + camera) ---------------- */
function makeWorld() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b0b0c);
  scene.fog = new THREE.Fog(0x0b0b0c, 6, 14);
  const camera = new THREE.PerspectiveCamera(34, 1, 0.05, 40);
  scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x1a1d24, 1.25));
  const key = new THREE.DirectionalLight(0xfff3e6, 2.4);
  key.position.set(2.2, 4.5, 3.2);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 0.5, far: 14 });
  key.shadow.bias = -0.0005; key.shadow.radius = 4;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x7fb2ff, 1.1);
  rim.position.set(-3, 2.5, -2.5);
  scene.add(rim);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(9, 48), mat(COL.floor, 0.95));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
  scene.add(floor);
  const matM = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.012, 0.9), mat(COL.mat, 0.9));
  matM.position.set(-0.5, 0.006, 0); matM.receiveShadow = true;
  scene.add(matM);
  const equip = makeEquipment(scene);
  const athlete = makeAthlete();
  scene.add(athlete.group);

  let cur = null, frame = null;
  function setAnim(key2) {
    cur = A[key2] || A.pushup;
    Object.entries(equip).forEach(([k, o]) => { o.visible = cur.equip.includes(k); });
    // frame the camera around the whole motion
    const box = new THREE.Box3();
    for (let i = 0; i <= 12; i++) {
      const j = athlete.pose(sample(cur, i / 12));
      [j.sc, j.pel, j.hc, ...j.wrists, ...j.ankles].forEach((p) => box.expandByPoint(p));
    }
    box.expandByScalar(0.14);
    if (cur.equip.includes('bar')) box.expandByPoint(V(0, 2.45, 0));
    if (cur.equip.length || box.min.y < 0.4) box.expandByPoint(V(box.min.x, 0, 0));
    const c = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    frame = { c, size };
    return cur;
  }
  function placeCamera(aspect, az) {
    const { c, size } = frame;
    const fov = camera.fov * D2R;
    const needH = size.y * 1.08, needW = Math.max(size.x, size.z) * 1.08;
    const dist = Math.max(needH / (2 * Math.tan(fov / 2)), needW / (2 * Math.tan(fov / 2) * aspect)) + 0.6;
    camera.aspect = aspect;
    camera.position.set(c.x + Math.sin(az) * dist, c.y + dist * 0.16, c.z + Math.cos(az) * dist);
    camera.lookAt(c.x, c.y - 0.02, c.z);
    camera.updateProjectionMatrix();
  }
  function poseAt(t) { athlete.pose(sample(cur, t)); }
  return { scene, camera, setAnim, placeCamera, poseAt, get anim() { return cur; } };
}

function makeRenderer(opts = {}) {
  const r = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'low-power', ...opts });
  r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  r.outputColorSpace = THREE.SRGBColorSpace;
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.05;
  r.shadowMap.enabled = true;
  r.shadowMap.type = THREE.PCFSoftShadowMap;
  return r;
}

/* ---------------- public API ---------------- */
const BASE_AZ = 0.62; // three-quarter view from the front-side

// Live, looping view inside an element. Drag to rotate.
export function mount(el) {
  const renderer = makeRenderer();
  el.appendChild(renderer.domElement);
  const world = makeWorld();
  world.setAnim('pushup');
  let running = false, raf = 0, t0 = performance.now(), az = 0, drag = null, lastKey = null;

  const size = () => {
    const w = el.clientWidth || 300, h = el.clientHeight || 230;
    renderer.setSize(w, h, false);
    return w / h;
  };
  let aspect = size();
  const ro = new ResizeObserver(() => { aspect = size(); });
  ro.observe(el);

  const cv = renderer.domElement;
  cv.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, az }; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', (e) => { if (drag) az = drag.az + (e.clientX - drag.x) * 0.01; });
  const end = () => { drag = null; };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);

  function frame(now) {
    raf = requestAnimationFrame(frame);
    const anim = world.anim;
    const t = (((now - t0) / 1000) % anim.dur) / anim.dur;
    world.poseAt(t);
    const sway = drag ? 0 : Math.sin(now / 5000) * 0.18;
    world.placeCamera(aspect, BASE_AZ + az + sway);
    renderer.render(world.scene, world.camera);
  }
  return {
    setAnim(key) { if (key !== lastKey) { lastKey = key; world.setAnim(key); t0 = performance.now(); az = 0; } },
    resume() { if (!running) { running = true; aspect = size(); raf = requestAnimationFrame(frame); } },
    pause() { running = false; cancelAnimationFrame(raf); },
    destroy() { this.pause(); ro.disconnect(); renderer.dispose(); cv.remove(); },
  };
}

// Still thumbnail (data URL) for lists. Cached.
let thumbR = null, thumbW = null;
const cache = {};
export function thumb(key, px = 160) {
  if (cache[key]) return cache[key];
  if (!thumbR) {
    thumbR = makeRenderer({ preserveDrawingBuffer: true });
    thumbR.setPixelRatio(1);
    thumbW = makeWorld();
  }
  thumbR.setSize(px, px, false);
  const anim = thumbW.setAnim(key);
  thumbW.poseAt(anim.thumbT);
  thumbW.placeCamera(1, BASE_AZ);
  thumbR.render(thumbW.scene, thumbW.camera);
  cache[key] = thumbR.domElement.toDataURL('image/jpeg', 0.85);
  return cache[key];
}


// Side-on looping render to a canvas: a stand-in camera feed for testing the camera coach.
export function feed(key, { w = 640, h = 480, az = Math.PI / 2, speed = 1 } = {}) {
  const r = makeRenderer({ preserveDrawingBuffer: true });
  r.setPixelRatio(1);
  r.setSize(w, h, false);
  const world = makeWorld();
  world.setAnim(key);
  let raf = 0;
  const t0 = performance.now();
  const frame = (now) => {
    raf = requestAnimationFrame(frame);
    const anim = world.anim;
    world.poseAt(((((now - t0) / 1000) * speed) % anim.dur) / anim.dur);
    world.placeCamera(w / h, az);
    r.render(world.scene, world.camera);
  };
  raf = requestAnimationFrame(frame);
  return { canvas: r.domElement, dur: world.anim.dur / speed, stop() { cancelAnimationFrame(raf); r.dispose(); } };
}
