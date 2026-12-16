// The weekly schedule + streak math. Classic script: shared by the app (window) and the service worker.
(function (G) {
  // getDay(): 0 Sunday … 6 Saturday
  const TRAIN = { 1: 'pull', 3: 'push', 5: 'full' };
  const NAMES = { pull: 'Pull day', push: 'Push day', full: 'Full upper body' };
  const REST = {
    2: { title: 'Recovery', note: 'Easy walking or mobility. No hard strength training.' },
    4: { title: 'Recovery', note: 'Walking or light mobility.' },
    6: { title: 'Active recovery', note: 'Optional easy treadmill walking.' },
    0: { title: 'Complete rest', note: 'Let your body recover.' },
  };
  const WEEKDAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const pad = (n) => String(n).padStart(2, '0');
  const dstr = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const add = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return dstr(d); };
  const dow = (s) => parse(s).getDay();
  const trainKey = (s) => TRAIN[dow(s)] || null;

  function nextTraining(after) { // first training date strictly after `after`
    let d = after;
    for (let i = 0; i < 8; i++) { d = add(d, 1); if (trainKey(d)) return { date: d, key: trainKey(d), weekday: WEEKDAY[dow(d)] }; }
    return null;
  }

  // Streak = workouts in a row where rest days don't count against you.
  // A missed TRAINING day breaks it; a workout on a rest day still adds to it.
  function streakInfo(datesIn, today = dstr(new Date())) {
    const dates = datesIn instanceof Set ? datesIn : new Set(datesIn);
    const sorted = [...dates].sort();
    const first = sorted[0];
    const doneToday = dates.has(today);
    let cur = 0;
    if (first) {
      let d = doneToday ? today : add(today, -1);
      while (d >= first) {
        if (dates.has(d)) cur++;
        else if (trainKey(d)) break;
        d = add(d, -1);
      }
    }
    let best = 0, run = 0;
    if (first) {
      for (let d = first; d <= today; d = add(d, 1)) {
        if (dates.has(d)) run++;
        else if (trainKey(d) && d < today) run = 0;
        best = Math.max(best, run);
      }
    }
    let missed = 0; // training days skipped since the last workout (not counting today)
    if (sorted.length) for (let d = add(sorted[sorted.length - 1], 1); d < today; d = add(d, 1)) if (trainKey(d)) missed++;
    return { cur, best, doneToday, missed, total: dates.size, todayKey: trainKey(today), rest: trainKey(today) ? null : REST[dow(today)] };
  }

  G.CALI_SCHED = { TRAIN, NAMES, REST, WEEKDAY, trainKey, nextTraining, streakInfo, dstr, add, dow };
})(typeof self !== 'undefined' ? self : globalThis);
