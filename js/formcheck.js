// Rep counting + form checks from pose landmarks (MediaPipe 33-point layout).
// Pure logic: give it landmarks per frame, it returns reps / hold time / the current tip.
// Coordinates are normalized image coords (x right, y DOWN). Works best from a side view.

const J = { nose: 0, sh: [11, 12], el: [13, 14], wr: [15, 16], hip: [23, 24], kn: [25, 26], an: [27, 28] };

const deg = (a, b, c) => {
  const v1x = a.x - b.x, v1y = a.y - b.y, v2x = c.x - b.x, v2y = c.y - b.y;
  const d = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y);
  if (!d) return 180;
  return (Math.acos(Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / d))) * 180) / Math.PI;
};
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const vis = (p) => (p ? p.visibility ?? 1 : 0);

// Pick the side of the body facing the camera and pull out the joints we use.
function body(lm) {
  const score = (s) => [J.sh, J.el, J.wr, J.hip, J.kn, J.an].reduce((a, k) => a + vis(lm[k[s]]), 0);
  const s = score(0) >= score(1) ? 0 : 1, o = 1 - s;
  const g = (k) => lm[k[s]];
  const b = { nose: lm[J.nose], sh: g(J.sh), el: g(J.el), wr: g(J.wr), hip: g(J.hip), kn: g(J.kn), an: g(J.an) };
  b.elO = lm[J.el[o]]; b.shO = lm[J.sh[o]]; b.wrO = lm[J.wr[o]]; b.hipO = lm[J.hip[o]]; b.knO = lm[J.kn[o]]; b.anO = lm[J.an[o]];
  b.elbow = deg(b.sh, b.el, b.wr);
  b.elbowO = deg(b.shO, b.elO, b.wrO);
  // feet are often out of frame: fall back to the knee for body-line checks
  b.legs = vis(b.kn) > 0.4;
  b.feet = b.legs && vis(b.an) > 0.4;
  const end = b.feet ? b.an : b.legs ? b.kn : null;
  b.knee = b.feet ? deg(b.hip, b.kn, b.an) : 180;
  b.hipAng = deg(b.sh, b.hip, b.kn); // torso vs thigh
  b.line = end ? deg(b.sh, b.hip, end) : 180; // straight body = 180
  b.torso = dist(b.sh, b.hip) || 0.2;
  b.sag = 0;
  if (!end) return b;
  // + = hips below the shoulder–ankle line (sag), − = above it (piked), in torso lengths
  const dx = end.x - b.sh.x;
  const lineY = Math.abs(dx) > 1e-3 ? b.sh.y + ((b.hip.x - b.sh.x) / dx) * (end.y - b.sh.y) : b.hip.y;
  b.sag = (b.hip.y - lineY) / b.torso;
  return b;
}
const need = (lm, parts) => parts.every((k) => {
  const idx = typeof J[k] === 'number' ? [J[k]] : J[k];
  return idx.some((i) => vis(lm[i]) > 0.4);
});

const TIPS = {
  view: 'Step back. I need your whole body, side on.',
  lower: 'Go lower. Full range.',
  lockout: 'Lock out your arms at the top.',
  sag: 'Hips sagging. Squeeze your glutes.',
  pike: 'Hips too high. Straight line.',
  legs: 'Keep your legs straight.',
  chin: 'Chin over the bar.',
  hang: 'All the way down. Straighten your arms.',
  swing: 'Stop swinging. Control it.',
  slow: 'Slower. Five seconds down.',
  depth: 'Deeper. Shoulders down to elbow height.',
  knees: 'Knees higher.',
  toes: 'Toes all the way to the bar.',
  armsStraight: 'Keep your arms straight.',
  hipsUp: 'Hips higher. Make an upside-down V.',
  lsitLegs: 'Lift your legs to hip height.',
  hollowLegs: 'Legs up off the floor.',
  tuckKnees: 'Pull your knees in tighter.',
  bodyLine: 'Keep your body in one straight line.',
};

/* ---------- configs ---------- */
const PUSH = { metric: (b) => b.elbow, down: 100, up: 150, partial: 128, parts: ['sh', 'el', 'wr', 'hip'], partialTip: 'lower', topTip: 'lockout', form: pushForm };
function pushForm(b) {
  if (b.sag > 0.22) return 'sag';
  if (b.sag < -0.3) return 'pike';
  if (b.knee < 145) return 'legs';
  return null;
}
const PULL = { metric: (b) => b.elbow, pull: true, parts: ['nose', 'sh', 'wr', 'hip'], swing: true };
const HANG = { parts: ['sh', 'wr', 'hip', 'kn'], swing: true };

const CFG = {
  pushup: { ...PUSH }, widepush: { ...PUSH }, diamond: { ...PUSH }, decline: { ...PUSH, partial: 125 }, ppp: { ...PUSH, down: 105, partial: 130 },
  parpush: { ...PUSH, down: 95 },
  archer: { ...PUSH, metric: (b) => Math.min(b.elbow, b.elbowO), down: 105, perSide: true },
  pike: { ...PUSH, down: 105, up: 132, partial: 122, form: (b) => (b.line > 135 ? 'hipsUp' : null) },
  dips: { metric: (b) => b.elbow, down: 98, up: 150, partial: 125, parts: ['sh', 'el', 'wr'], partialTip: 'depth', topTip: 'lockout', form: null },
  dipneg: { metric: (b) => b.elbow, neg: true, top: 145, bottom: 100, parts: ['sh', 'el', 'wr'] },
  pullup: { ...PULL }, chinup: { ...PULL },
  pullneg: { ...PULL, pull: false, neg: true, negPull: true },
  rows: { metric: (b) => b.elbow, down: 100, up: 145, partial: 125, parts: ['sh', 'el', 'wr', 'hip'], partialTip: 'lower', topTip: 'hang', form: (b) => (Math.abs(b.sag) > 0.25 ? 'bodyLine' : null), rowTip: true },
  kneeraise: { ...HANG, metric: (b) => b.hipAng, down: 100, up: 150, partial: 128, partialTip: 'knees' },
  legraise: { ...HANG, parts: ['sh', 'wr', 'hip', 'kn'], metric: (b) => b.hipAng, down: 105, up: 150, partial: 130, partialTip: 'knees', form: (b, ph) => (ph === 'down' && b.knee < 145 ? 'legs' : null) },
  t2b: { ...HANG, parts: ['sh', 'wr', 'hip', 'kn'], metric: (b) => b.hipAng, down: 60, up: 150, partial: 95, partialTip: 'toes' },
  scappull: { scap: true, parts: ['sh', 'el', 'wr', 'hip'] },
  // holds: ok(b) → null when form is good, else a tip key
  plank: { hold: true, parts: ['sh', 'el', 'hip'], ok: (b) => (b.sag > 0.2 ? 'sag' : b.sag < -0.28 ? 'pike' : b.knee < 145 ? 'legs' : null) },
  hollow: { hold: true, parts: ['sh', 'hip', 'kn'], ok: (b) => ((b.feet ? b.an : b.kn).y > b.hip.y - 0.02 * b.torso ? 'hollowLegs' : b.line < 120 ? 'bodyLine' : null) },
  deadhang: { hold: true, parts: ['sh', 'el', 'wr'], ok: (b) => (b.elbow < 150 ? 'armsStraight' : null) },
  tuck: { hold: true, parts: ['sh', 'hip', 'kn'], ok: (b) => (b.hipAng > 105 ? 'tuckKnees' : null) },
  oneleg: { hold: true, parts: ['sh', 'hip', 'kn'], ok: (b) => (Math.min(b.hipAng, deg(b.shO || b.sh, b.hipO || b.hip, b.knO || b.kn)) > 115 ? 'lsitLegs' : null) },
  lsit: { hold: true, parts: ['sh', 'hip', 'kn'], ok: (b) => (b.hipAng > 118 ? 'lsitLegs' : b.knee < 140 ? 'legs' : null) },
};

export const supports = (ex) => !!CFG[ex];
export const tipText = (k) => TIPS[k] || '';

export function createAnalyzer(ex) {
  const c = CFG[ex];
  if (!c) return null;
  const st = {
    reps: 0, attempts: 0, clean: 0, holdMs: 0, phase: 'top', min: 999, max: 0, issues: {}, repIssue: null,
    sm: null, lastT: null, okSince: null, swingX: [], scapBase: null, negStart: null, lastOk: false, glitch: 0, streak: {},
  };
  let events = []; // 'rep' | {tip}
  const tip = (k) => { if (!k) return; st.issues[k] = (st.issues[k] || 0) + 1; events.push({ tip: k }); };
  const repFlag = (k) => { if (k && !st.repIssue) st.repIssue = k; };
  const countRep = () => {
    if (st.now - (st.lastRepT ?? -1e9) < 700) return; // nobody does a real rep in under 0.7s: tracking jitter
    st.lastRepT = st.now;
    st.reps++; st.attempts++;
    if (!st.repIssue) st.clean++; else tip(st.repIssue);
    st.repIssue = null;
    events.push('rep');
  };

  function update(lm, t) {
    events = [];
    st.now = t;
    if (!lm || !need(lm, c.parts)) { st.lastT = t; return out(false); }
    const b = body(lm);
    const dt = st.lastT == null ? 0 : Math.min(250, t - st.lastT);
    st.lastT = t;

    if (c.swing) {
      st.swingX.push((b.hip.x - b.wr.x) / b.torso);
      if (st.swingX.length > 45) st.swingX.shift();
      if (st.swingX.length > 30) {
        const m = st.swingX.reduce((a, x) => a + x, 0) / st.swingX.length;
        const sd = Math.sqrt(st.swingX.reduce((a, x) => a + (x - m) ** 2, 0) / st.swingX.length);
        if (sd > 0.35) repFlag('swing');
      }
    }

    if (c.hold) {
      const fault = c.ok(b);
      st.badRun = fault ? (st.badRun || 0) + 1 : 0;
      const bad = st.badRun >= 5 ? fault : null;
      if (!bad) { st.holdMs += dt; st.okSince = st.okSince ?? t; }
      else { st.okSince = null; if (st.lastOk) tip(bad); }
      st.lastOk = !bad;
      return out(true, bad);
    }

    if (c.scap) {
      // shoulders pull down away from the hands: distance shoulder→wrist grows
      const m = dist(b.sh, b.wr) / b.torso;
      st.sm = st.sm == null ? m : st.sm * 0.6 + m * 0.4;
      if (b.elbow < 145) repFlag('armsStraight');
      if (st.phase === 'top') { st.scapBase = Math.min(st.scapBase ?? st.sm, st.sm); if (st.sm > st.scapBase + 0.08) st.phase = 'down'; }
      else if (st.sm < st.scapBase + 0.035) { countRep(); st.phase = 'top'; st.scapBase = st.sm; }
      return out(true);
    }

    const raw = c.metric(b);
    if (st.sm != null && Math.abs(raw - st.sm) > 55 && st.glitch < 3) { st.glitch++; return out(true); }
    st.glitch = 0;
    st.sm = st.sm == null ? raw : st.sm * 0.55 + raw * 0.45;
    const m = st.sm;
    if (c.form) {
      const f = c.form(b, st.phase);
      Object.keys(st.streak).forEach((k) => { if (k !== f) st.streak[k] = 0; });
      if (f && (st.streak[f] = (st.streak[f] || 0) + 1) >= 4) repFlag(f);
    }

    if (c.pull) {
      // Works from the front or the side: how far the shoulders hang below the hands, in torso lengths.
      // Dead hang ≈ arm length; top of a rep ≈ near zero with the chin over the hands.
      const handY = (b.wr.y + (b.wrO?.y ?? b.wr.y)) / 2, shY = (b.sh.y + (b.shO?.y ?? b.sh.y)) / 2;
      const h = (shY - handY) / b.torso;
      st.ph = st.ph == null ? h : st.ph * 0.5 + h * 0.5;
      st.ref = Math.max(st.ref ?? 0.6, st.ph); // dead-hang reference (grows to the longest hang seen)
      const r = st.ph / st.ref; // 1 = dead hang, 0 = shoulders at hand height
      const chinOver = b.nose.y < handY + 0.03 * b.torso;
      if (st.phase === 'top') { // hanging, waiting for a pull
        st.min = Math.min(st.min, r);
        st.topRun = r < 0.45 && chinOver ? (st.topRun || 0) + 1 : 0;
        if (st.topRun >= 2) { countRep(); st.phase = 'up'; st.max = 0; st.topRun = 0; }
        else if (st.min < 0.7 && r > 0.88) { tip('chin'); st.attempts++; st.min = 999; } // pulled partway, dropped
        else if (r > 0.88) st.min = 999;
      } else { // at the top, waiting to come down
        st.max = Math.max(st.max, r);
        if (r > 0.88) { st.phase = 'top'; st.min = 999; }
        else if (st.max > 0.75 && r < 0.4 && chinOver) { tip('hang'); st.attempts++; st.max = 0; } // re-pulled without a full hang: doesn't count
      }
      return out(true);
    }

    if (c.neg) {
      // count the slow lowering; time from leaving the top to reaching the bottom
      let atTop, atBottom;
      if (c.negPull) {
        const handY = (b.wr.y + (b.wrO?.y ?? b.wr.y)) / 2, shY = (b.sh.y + (b.shO?.y ?? b.sh.y)) / 2;
        const h = (shY - handY) / b.torso;
        st.ph = st.ph == null ? h : st.ph * 0.5 + h * 0.5;
        st.ref = Math.max(st.ref ?? 0.6, st.ph);
        atTop = st.ph / st.ref < 0.45 && b.nose.y < handY + 0.05 * b.torso;
        atBottom = st.ph / st.ref > 0.88;
      } else { atTop = m > c.top; atBottom = m < c.bottom; }
      if (st.phase === 'top') { if (atTop) st.phase = 'armed'; }
      else if (st.phase === 'armed') { if (!atTop) { st.phase = 'lowering'; st.negStart = t; } }
      else if (st.phase === 'lowering') {
        if (atTop) { st.phase = 'armed'; }
        else if (atBottom) { const secs = (t - st.negStart) / 1000; if (secs < 1.5) repFlag('slow'); /* timed over the middle of the descent */ countRep(); st.phase = 'top'; }
      }
      return out(true);
    }

    // generic bend/extend: metric goes DOWN during the effort (elbow / hip angle)
    if (st.phase === 'top') {
      if (m < c.up) st.min = Math.min(st.min, m);
      if (m < c.down) { st.phase = 'down'; st.max = 0; }
      else if (m > c.up && st.min < c.partial) { tip(c.partialTip); st.attempts++; st.min = 999; } // half rep
      else if (m > c.up) st.min = 999;
    } else {
      st.max = Math.max(st.max, m);
      if (m > c.up) { countRep(); st.phase = 'top'; st.min = 999; }
      else if (st.max > c.down + 25 && m < c.down) { tip(c.topTip); st.max = 0; } // came back down without finishing the rep
    }
    return out(true);
  }

  function out(visible, holdTip) {
    return {
      visible, reps: c.perSide ? Math.floor(st.reps / 2) : st.reps, raw: st.reps, holdMs: st.holdMs,
      holding: c.hold ? visible && !holdTip : false, holdTip: holdTip || null, events, phase: st.phase, metric: st.sm,
    };
  }
  function report() {
    const top = Object.entries(st.issues).sort((a, b) => b[1] - a[1])[0];
    return {
      reps: c.perSide ? Math.floor(st.reps / 2) : st.reps, attempts: st.attempts, clean: st.clean,
      holdSec: Math.round(st.holdMs / 1000), topIssue: top ? top[0] : null, issues: { ...st.issues },
    };
  }
  return { update, report, hold: !!c.hold, perSide: !!c.perSide };
}
export const measure = (lm) => body(lm);
