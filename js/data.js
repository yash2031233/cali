// Exercises, skill trees (tracks) and the two training days.
// type: 'reps' | 'neg' (slow negatives, counted in reps) | 'hold' (seconds)

export const EXERCISES = {
  armcircles: { name: 'Arm circles', type: 'reps', anim: 'armcircles',
    cues: ['Stand tall with straight arms', 'Make big, slow circles: 10 forward, 10 backward', 'Keep your ribs down and core tight'] },
  scappull: { name: 'Scapular pulls', type: 'reps', anim: 'scappull',
    cues: ['Hang from the bar with straight arms', 'Pull your shoulder blades down and back so your body rises a few cm', 'Arms stay straight: the movement comes from your shoulders', 'Lower slowly and repeat'] },
  pushup: { name: 'Push-ups', type: 'reps', anim: 'pushup',
    cues: ['Hands under shoulders, body in one straight line', 'Lower until your chest is a fist above the floor', 'Elbows about 45° from your body, not flared out', 'Push the floor away and lock out at the top'] },
  widepush: { name: 'Wide push-ups', type: 'reps', anim: 'widepush',
    cues: ['Hands wider than shoulders', 'Body straight, squeeze glutes', 'Lower chest between your hands', 'Press back up to full lockout'] },
  diamond: { name: 'Diamond push-ups', type: 'reps', anim: 'diamond',
    cues: ['Hands together under your chest, thumbs and index fingers touching', 'Elbows track back along your sides', 'Lower until your chest touches your hands', 'Press up, squeezing your triceps'] },
  closegrip: { short: 'Close-grip PU', name: 'Close-grip push-ups', type: 'reps', anim: 'diamond',
    cues: ['Hands shoulder-width or a little narrower', 'Elbows tucked tight along your ribs', 'Body in one straight line, glutes squeezed', 'Chest to the floor, press to full lockout'] },
  decline: { name: 'Decline push-ups', type: 'reps', anim: 'decline',
    cues: ['Feet up on a box or bench', 'Hands slightly wider than shoulders', 'Keep hips in line, no sagging', 'Lower your forehead toward the floor and press up'] },
  parpush: { short: 'Parallette PU', name: 'Deep parallette push-ups', type: 'reps', anim: 'parpush',
    cues: ['Grip the parallettes, arms straight under shoulders', 'Lower until your chest drops below your hands', 'Elbows back, body rigid', 'Drive up to full lockout'] },
  archer: { short: 'Archer PU', name: 'Archer push-ups', type: 'reps', anim: 'archer', perSide: true,
    cues: ['Hands very wide, fingers turned out', 'Shift your weight to one side and bend that arm', 'The other arm stays almost straight, like drawing a bow', 'Push back to the middle, then switch sides (reps are per side)'] },
  ppp: { short: 'Planche PU', name: 'Pseudo-planche push-ups', type: 'reps', anim: 'ppp',
    cues: ['On parallettes, lean your shoulders well past your hands', 'Keep that forward lean the whole rep', 'Elbows tucked tight to your sides', 'Lower slowly, press up without losing the lean'] },
  pike: { short: 'Pike PU', name: 'Pike push-ups', type: 'reps', anim: 'pike',
    cues: ['Hips high in an upside-down V', 'Hands shoulder-width, feet walked in close', 'Lower the top of your head toward the floor in front of your hands', 'Press back up: this builds toward handstand push-ups'] },
  dips: { short: 'Dips', name: 'Dips', type: 'reps', anim: 'dips',
    cues: ['Start locked out on the bars, shoulders down away from ears', 'Lean slightly forward, knees bent behind you', 'Lower until your shoulders are just below your elbows', 'Press back up to a full lockout'] },
  dipneg: { short: 'Dip negatives', name: 'Dip negatives', type: 'neg', anim: 'dipneg',
    cues: ['Jump or step up to the top position, arms locked', 'Lower yourself as slowly as you can: aim for 5 seconds', 'Stay in control all the way down', 'Step back up and repeat. This is how you build your first dips'] },
  pullup: { short: 'Pull-ups', name: 'Pull-ups', type: 'reps', anim: 'pullup',
    cues: ['Overhand grip, a little wider than shoulders', 'Start from a dead hang with straight arms', 'Pull your elbows down to your ribs until your chin clears the bar', 'Lower all the way down with control: no kipping'] },
  chinup: { short: 'Chin-ups', name: 'Chin-ups', type: 'reps', anim: 'chinup',
    cues: ['Underhand grip, shoulder-width', 'Start from a dead hang', 'Pull until your chin clears the bar', 'Lower slowly to straight arms'] },
  pullneg: { name: 'Pull-up negatives', type: 'neg', anim: 'pullneg',
    cues: ['Jump or step up so your chin is over the bar', 'Lower yourself as slowly as you can: aim for 5 seconds', 'Fight gravity the whole way to straight arms', 'The fastest way to more pull-ups'] },
  rows: { short: 'Rows', name: 'Inverted rows', type: 'reps', anim: 'rows',
    cues: ['Lie under a bar set at about hip height (or a sturdy table edge)', 'Body straight from heels to head', 'Pull your chest to the bar, squeezing your shoulder blades', 'Lower to straight arms with control'] },
  deadhang: { name: 'Dead hang', type: 'hold', anim: 'deadhang',
    cues: ['Hang from the bar with straight arms', 'Shoulders slightly engaged, not shrugged to your ears', 'Breathe and hold as long as you can', 'Builds grip strength for pull-ups'] },
  kneeraise: { short: 'Knee raises', name: 'Hanging knee raises', type: 'reps', anim: 'kneeraise',
    cues: ['Hang from the bar, no swinging', 'Bring your knees up to your chest', 'Curl your pelvis up at the top', 'Lower slowly'] },
  legraise: { short: 'Leg raises', name: 'Hanging leg raises', type: 'reps', anim: 'legraise',
    cues: ['Hang still from the bar', 'Keep legs straight and together', 'Raise them until they are level with your hips', 'Lower slowly without swinging'] },
  t2b: { short: 'Toes-to-bar', name: 'Toes-to-bar', type: 'reps', anim: 't2b',
    cues: ['Hang with straight arms', 'Press the bar down slightly and lift your legs', 'Bring your toes all the way up to the bar', 'Lower with control'] },
  tuck: { short: 'Tuck L-sit', name: 'Tuck L-sit', type: 'hold', anim: 'tuck',
    cues: ['Hands on the parallettes, arms locked', 'Push your shoulders down hard and lift your hips', 'Pull knees to your chest, feet off the floor', 'Hold and breathe'] },
  oneleg: { short: 'One-leg L-sit', name: 'One-leg L-sit', type: 'hold', anim: 'oneleg',
    cues: ['Same as tuck L-sit, arms locked, shoulders down', 'Extend one leg straight out', 'Keep the other knee tucked', 'Switch legs each set'] },
  lsit: { short: 'L-sit', name: 'L-sit', type: 'hold', anim: 'lsit',
    cues: ['Arms locked, shoulders pushed down', 'Both legs straight out in front, level with your hips', 'Point your toes and squeeze your quads', 'Hold and breathe'] },
  hollow: { name: 'Hollow body hold', type: 'hold', anim: 'hollow',
    cues: ['Lie on your back, arms overhead', 'Press your lower back into the floor', 'Lift shoulders and legs a few inches', 'Hold the banana shape without arching'] },
  plank: { name: 'Plank', type: 'hold', anim: 'plank',
    cues: ['Forearms on the floor, elbows under shoulders', 'Body in one straight line from head to heels', 'Squeeze glutes and brace your abs', 'Hold without letting your hips sag'] },
};

// Skill trees. You start at level 0 and level up when every set hits the target.
// Skill trees are switched off. Kept only so older workouts in your history still show their level-ups.
export const TRACKS = {
  pull: { short: 'Pull-ups', name: 'Pull-ups', group: 'Pull', levels: [
    { ex: 'pullup', sets: 3, target: 2, min: 1 },
    { ex: 'pullup', sets: 3, target: 3 },
    { ex: 'pullup', sets: 3, target: 5 },
    { ex: 'pullup', sets: 3, target: 8 },
    { ex: 'pullup', sets: 3, target: 10 },
  ] },
  rows: { short: 'Rows', name: 'Rows', group: 'Pull', levels: [
    { ex: 'rows', sets: 3, target: 8 },
    { ex: 'rows', sets: 3, target: 12 },
    { ex: 'rows', sets: 4, target: 15 },
  ] },
  push: { short: 'Push-ups', name: 'Push-up strength', group: 'Push', levels: [
    { ex: 'parpush', sets: 3, target: 8 },
    { ex: 'parpush', sets: 3, target: 12 },
    { ex: 'archer', sets: 3, target: 5 },
    { ex: 'archer', sets: 3, target: 8 },
    { ex: 'ppp', sets: 3, target: 8 },
  ] },
  pike: { short: 'Handstand', name: 'Pike / handstand path', group: 'Push', levels: [
    { ex: 'pike', sets: 2, target: 6 },
    { ex: 'pike', sets: 3, target: 8 },
    { ex: 'pike', sets: 3, target: 12 },
    { ex: 'pike', sets: 4, target: 15 },
  ] },
  hangcore: { short: 'Hanging', name: 'Hanging core', group: 'Core', levels: [
    { ex: 'kneeraise', sets: 2, target: 10 },
    { ex: 'kneeraise', sets: 3, target: 12 },
    { ex: 'legraise', sets: 3, target: 8 },
    { ex: 'legraise', sets: 3, target: 12 },
    { ex: 't2b', sets: 3, target: 5 },
  ] },
  // Not in the current plan. Kept so older workouts in your history still display.
  dips: { retired: true, short: 'Dips', name: 'Dips', group: 'Push', levels: [
    { ex: 'dipneg', sets: 4, target: 3 }, { ex: 'dips', sets: 4, target: 3 }, { ex: 'dips', sets: 3, target: 6 }, { ex: 'dips', sets: 3, target: 10 }, { ex: 'dips', sets: 3, target: 15 },
  ] },
  lsit: { retired: true, short: 'L-sit', name: 'L-sit', group: 'Core', levels: [
    { ex: 'tuck', sets: 4, target: 10 }, { ex: 'tuck', sets: 4, target: 20 }, { ex: 'oneleg', sets: 4, target: 10 }, { ex: 'lsit', sets: 4, target: 10 }, { ex: 'lsit', sets: 4, target: 20 },
  ] },
};

// Block kinds: warm (warm-up), main (main lifts, long rest), acc (accessory), weak (weak-point practice)
// Fixed sets × reps, no leveling. Weekly plan: Monday pull, Wednesday push, Friday full upper body (see js/schedule.js for the week).
export const DAYS = {
  pull: { name: 'Pull day', blocks: [
    { kind: 'warm', ex: 'scappull', sets: 2, target: 8 },
    { kind: 'main', ex: 'pullup', sets: 3, target: 2, min: 1 },
    { kind: 'acc', ex: 'rows', sets: 3, target: 8 },
    { kind: 'acc', ex: 'pullneg', sets: 2, target: 2 },
    { kind: 'acc', ex: 'kneeraise', sets: 2, target: 10 },
    { kind: 'acc', ex: 'deadhang', sets: 1, target: 30 },
  ] },
  push: { name: 'Push day', blocks: [
    { kind: 'warm', ex: 'armcircles', sets: 1, target: 20 },
    { kind: 'main', ex: 'parpush', sets: 3, target: 8 },
    { kind: 'acc', ex: 'pike', sets: 2, target: 6 },
    { kind: 'acc', ex: 'closegrip', sets: 2, target: 6 },
    { kind: 'acc', ex: 'hollow', sets: 2, target: 20 },
    { kind: 'acc', ex: 'plank', sets: 1, target: 30 },
  ] },
  full: { name: 'Full upper body', blocks: [
    { kind: 'main', ex: 'pullup', sets: 2, target: 1 },
    { kind: 'acc', ex: 'pushup', sets: 2, target: 10 },
    { kind: 'acc', ex: 'rows', sets: 2, target: 8 },
    { kind: 'acc', ex: 'pike', sets: 2, target: 5 },
    { kind: 'acc', ex: 'kneeraise', sets: 2, target: 8 },
    { kind: 'acc', ex: 'plank', sets: 1, target: 30 },
  ] },
};

// Max-rep tests (every 4 weeks)
export const TESTS = [
  { key: 'pushups', name: 'Push-ups', unit: 'reps', color: '#e8e8e8' },
  { key: 'pullups', name: 'Pull-ups', unit: 'reps', color: '#4c7dff' },
  { key: 'dips', name: 'Dips', unit: 'reps', color: '#c9a24c' },
  { key: 'lsit', name: 'Tuck L-sit', unit: 's', color: '#4fae8c' },
];
