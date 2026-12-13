// Camera coach: live camera + pose tracking (MediaPipe, on-device) + rep counting + spoken form tips.
import { createAnalyzer, tipText } from './formcheck.js';

const BASE = new URL('../vendor/mediapipe/', import.meta.url).href;
let landmarker = null, loading = null;

async function getLandmarker() {
  if (landmarker) return landmarker;
  if (!loading) {
    loading = (async () => {
      const { FilesetResolver, PoseLandmarker } = await import('../vendor/mediapipe/vision_bundle.mjs');
      const files = await FilesetResolver.forVisionTasks(`${BASE}wasm`);
      const opts = (delegate) => ({
        baseOptions: { modelAssetPath: `${BASE}pose_landmarker_full.task`, delegate },
        runningMode: 'VIDEO', numPoses: 1, minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
      });
      try { landmarker = await PoseLandmarker.createFromOptions(files, opts('GPU')); }
      catch (e) { console.warn('GPU pose failed, using CPU', e); landmarker = await PoseLandmarker.createFromOptions(files, opts('CPU')); }
      return landmarker;
    })().catch((e) => { loading = null; throw e; });
  }
  return loading;
}

const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28], [27, 31], [28, 32]];

/* ---------- voice ---------- */
let voiceOn = true;
function say(text, interrupt = false) {
  if (!voiceOn || !('speechSynthesis' in window)) return;
  try {
    if (interrupt) speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 1.08; u.pitch = 0.9;
    speechSynthesis.speak(u);
  } catch (e) { /* no voice */ }
}

/**
 * open({ ex, name, target, hold, perSide, voice, onDone(value, report), onCancel, source })
 * source: optional canvas/video to analyze instead of the camera (used for testing).
 */
export function open(o) {
  voiceOn = o.voice !== false;
  const an = createAnalyzer(o.ex);
  const el = document.createElement('div');
  el.id = 'coach';
  el.innerHTML = `
    <div class="cv-wrap"><video playsinline muted autoplay></video><canvas></canvas></div>
    <div class="co-top">
      <button class="icon-btn" data-c="cancel" aria-label="Close"><svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
      <div class="co-title"><b>${o.name}</b><small>Goal ${o.hold ? `${o.target}s` : `${o.target}${o.perSide ? ' per side' : ''}`}</small></div>
      <button class="icon-btn" data-c="flip" aria-label="Switch camera"><svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l2-2.5h6L17 8h3v11H4z"/><path d="M9.5 13.5a2.5 2.5 0 0 0 4.6 1.3M14.5 12.5a2.5 2.5 0 0 0-4.6-1.3"/></svg></button>
    </div>
    <div class="co-status"></div>
    <div class="co-count"><b>0</b><span>${o.hold ? 'seconds' : o.perSide ? 'per side' : 'reps'}</span></div>
    <div class="co-tip"></div>
    <div class="co-bottom">
      <div class="co-score"></div>
      <button class="btn btn-primary" data-c="done">Done</button>
    </div>`;
  document.body.appendChild(el);
  const video = el.querySelector('video'), canvas = el.querySelector('canvas'), g = canvas.getContext('2d');
  const statusEl = el.querySelector('.co-status'), countEl = el.querySelector('.co-count b'), tipEl = el.querySelector('.co-tip');
  const scoreEl = el.querySelector('.co-score'), doneBtn = el.querySelector('[data-c=done]');
  let stream = null, raf = 0, closed = false, facing = 'user', lastTipAt = 0, lastTipKey = '', lastSpokenSec = -1, lastVisWarn = 0, lastTs = 0;
  let res = { reps: 0, holdMs: 0, visible: false };
  const status = (t) => { statusEl.textContent = t; statusEl.hidden = !t; };

  function showTip(k, speak = true) {
    const now = performance.now();
    if (!k) return;
    tipEl.textContent = tipText(k);
    tipEl.classList.remove('show'); void tipEl.offsetWidth; tipEl.classList.add('show');
    if (speak && (now - lastTipAt > 3500) && !(k === lastTipKey && now - lastTipAt < 8000)) { say(tipText(k)); lastTipAt = now; lastTipKey = k; }
  }

  async function startCamera() {
    if (o.source) return;
    if (stream) stream.getTracks().forEach((t) => t.stop());
    status('Starting camera…');
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      video.srcObject = stream;
      await video.play();
      el.classList.toggle('mirror', facing === 'user');
    } catch (e) {
      console.warn(e);
      status('Camera blocked. Allow camera access for this app in your phone settings.');
      throw e;
    }
  }

  function draw(lm, ok) {
    const src = o.source || video;
    const w = src.videoWidth || src.width, h = src.videoHeight || src.height;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    g.clearRect(0, 0, w, h);
    if (o.source) g.drawImage(o.source, 0, 0, w, h);
    if (!lm) return;
    const lw = Math.max(3, w / 200);
    g.lineCap = 'round';
    g.strokeStyle = ok ? 'rgba(255,255,255,.9)' : 'rgba(255,255,255,.45)';
    g.lineWidth = lw;
    BONES.forEach(([a, b]) => {
      if ((lm[a].visibility ?? 1) < 0.4 || (lm[b].visibility ?? 1) < 0.4) return;
      g.beginPath(); g.moveTo(lm[a].x * w, lm[a].y * h); g.lineTo(lm[b].x * w, lm[b].y * h); g.stroke();
    });
    [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28].forEach((i) => {
      if ((lm[i].visibility ?? 1) < 0.4) return;
      g.beginPath(); g.arc(lm[i].x * w, lm[i].y * h, lw * 1.5, 0, Math.PI * 2);
      g.fillStyle = '#3563e9'; g.fill();
      g.lineWidth = lw * 0.6; g.strokeStyle = '#fff'; g.stroke();
    });
  }

  function loop() {
    if (closed) return;
    raf = requestAnimationFrame(loop);
    const src = o.source || video;
    if (!o.source && video.readyState < 2) return;
    let ts = performance.now();
    if (ts <= lastTs) ts = lastTs + 1;
    lastTs = ts;
    let lm = null;
    try { lm = landmarker.detectForVideo(src, ts).landmarks?.[0] || null; } catch (e) { console.warn(e); return; }
    res = an.update(lm, ts);
    draw(lm, res.visible);
    if (!res.visible) {
      status(lm ? tipText('view') : 'Looking for you… stand side on, whole body in frame');
      if (ts - lastVisWarn > 9000 && lm) { say(tipText('view')); lastVisWarn = ts; }
    } else status('');
    res.events.forEach((ev) => {
      if (ev === 'rep') {
        countEl.textContent = res.reps;
        countEl.classList.remove('bump'); void countEl.offsetWidth; countEl.classList.add('bump');
        if (!an.perSide || res.raw % 2 === 0) say(String(res.reps), true);
      } else showTip(ev.tip);
    });
    if (an.hold) {
      const s = Math.floor(res.holdMs / 1000);
      countEl.textContent = s;
      el.classList.toggle('holding', res.holding);
      if (res.holdTip) { tipEl.textContent = tipText(res.holdTip); tipEl.classList.add('show'); if (performance.now() - lastTipAt > 5000) { say(tipText(res.holdTip)); lastTipAt = performance.now(); } }
      else if (res.holding) tipEl.classList.remove('show');
      if (s !== lastSpokenSec && s > 0 && (s % 10 === 0 || s === o.target)) { say(s === o.target ? 'Goal. Keep going if you can.' : `${s}`); lastSpokenSec = s; }
    }
    const rep = an.report();
    const value = an.hold ? rep.holdSec : rep.reps;
    doneBtn.textContent = `Log ${value}${an.hold ? 's' : ''}`;
    scoreEl.textContent = !an.hold && rep.attempts ? `${rep.clean}/${rep.attempts} clean` : '';
  }

  function close() {
    closed = true;
    cancelAnimationFrame(raf);
    if (stream) stream.getTracks().forEach((t) => t.stop());
    try { speechSynthesis.cancel(); } catch (e) { /* ignore */ }
    el.remove();
  }

  el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-c]');
    if (!b) return;
    if (b.dataset.c === 'cancel') { close(); o.onCancel?.(); }
    if (b.dataset.c === 'flip') { facing = facing === 'user' ? 'environment' : 'user'; try { await startCamera(); } catch (err) { /* shown */ } }
    if (b.dataset.c === 'done') {
      const rep = an.report();
      close();
      o.onDone?.(an.hold ? rep.holdSec : rep.reps, rep);
    }
  });

  say(an.hold ? 'Get in position. The timer runs while your form is good.' : 'Get in position, side on. I’ll count.', true);
  (async () => {
    try {
      await startCamera();
      status('Loading body tracking…');
      await getLandmarker();
      if (closed) return;
      status('');
      loop();
    } catch (e) {
      console.warn(e);
      if (!statusEl.textContent.startsWith('Camera')) status('Body tracking could not start on this device.');
    }
  })();
  return { close, analyzer: an };
}
