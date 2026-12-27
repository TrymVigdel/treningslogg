/*
 * Styrkenivå ut fra vekt, repetisjoner og kroppsvekt.
 * Grensene er omtrentlige tommelfingerregler, ikke en fasit. Maskiner og kabler varierer mye.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Levels = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const NAMES = ['Ikke målt', 'Nybegynner', 'Litt trent', 'Middels', 'Avansert', 'Elite'];
  const MAX_REPS = 12; // Epley blir for snill ved høye reps.
  const LOWER = ['Lår', 'Bakside lår', 'Sete', 'Legger'];

  /* Beregnet maks delt på kroppsvekt som gir nivå 2, 3, 4 og 5 (menn). bw = kroppsvekten løftes med. */
  const std = (t, group, bw) => ({ t, group, bw: !!bw });
  const STANDARDS = {
    benkpress: std([0.75, 1.0, 1.35, 1.75], 'Bryst'),
    'incline-benkpress': std([0.6, 0.85, 1.15, 1.45], 'Bryst'),
    'incline-smith': std([0.6, 0.85, 1.15, 1.45], 'Bryst'),
    'incline-manualer': std([0.22, 0.32, 0.43, 0.55], 'Bryst'),
    'pec-deck': std([0.5, 0.75, 1.05, 1.4], 'Bryst'),
    pullups: std([1.05, 1.25, 1.5, 1.8], 'Rygg', true),
    chins: std([1.05, 1.25, 1.5, 1.8], 'Rygg', true),
    'close-grip-row': std([0.7, 1.0, 1.35, 1.75], 'Rygg'),
    'wide-grip-row': std([0.65, 0.95, 1.25, 1.65], 'Rygg'),
    'sittende-roing': std([0.7, 1.0, 1.35, 1.75], 'Rygg'),
    nedtrekk: std([0.6, 0.85, 1.15, 1.45], 'Rygg'),
    skulderpress: std([0.5, 0.7, 0.95, 1.2], 'Skuldre'),
    sidehev: std([0.08, 0.13, 0.2, 0.28], 'Skuldre'),
    'rear-delt-fly': std([0.25, 0.4, 0.6, 0.85], 'Skuldre'),
    'preacher-curl': std([0.3, 0.5, 0.7, 0.95], 'Biceps'),
    bicepscurl: std([0.14, 0.22, 0.32, 0.43], 'Biceps'),
    hammercurl: std([0.15, 0.24, 0.35, 0.47], 'Biceps'),
    pushdown: std([0.3, 0.5, 0.75, 1.0], 'Triceps'),
    'pushdown-en-hand': std([0.15, 0.25, 0.38, 0.5], 'Triceps'),
    'jm-press': std([0.5, 0.75, 1.0, 1.3], 'Triceps'),
    dips: std([1.05, 1.25, 1.55, 1.9], 'Triceps', true),
    kneboy: std([1.0, 1.4, 1.9, 2.4], 'Lår'),
    frontboy: std([0.8, 1.1, 1.5, 1.9], 'Lår'),
    beinpress: std([1.6, 2.3, 3.2, 4.2], 'Lår'),
    hacksquat: std([1.0, 1.5, 2.1, 2.8], 'Lår'),
    utspark: std([0.6, 0.95, 1.35, 1.8], 'Lår'),
    'bulgarsk-utfall': std([0.15, 0.25, 0.4, 0.55], 'Lår'),
    markloft: std([1.25, 1.7, 2.2, 2.75], 'Bakside lår'),
    'rumensk-markloft': std([0.9, 1.3, 1.75, 2.25], 'Bakside lår'),
    larcurl: std([0.45, 0.7, 0.95, 1.25], 'Bakside lår'),
    'sittende-larcurl': std([0.45, 0.7, 0.95, 1.25], 'Bakside lår'),
    'hip-thrust': std([1.0, 1.6, 2.3, 3.0], 'Sete'),
    tahev: std([0.8, 1.3, 1.9, 2.6], 'Legger'),
  };

  const epley = (w, r) => w * (1 + Math.min(r, MAX_REPS) / 30);

  function thresholds(exId, profile) {
    const s = STANDARDS[exId];
    const factor = profile.sex === 'k' ? (LOWER.includes(s.group) ? 0.75 : 0.6) : 1;
    // Kroppsvektøvelser: kvinnegrensene senkes mindre, siden egen vekt allerede er med.
    const f = s.bw && profile.sex === 'k' ? 0.8 : factor;
    return s.t.map((x) => x * f);
  }

  /* Hva som må til for neste nivå, skrevet som noe man kan prøve i salen. */
  function target(exId, profile, oneRm) {
    const s = STANDARDS[exId];
    let weight = oneRm / (1 + 8 / 30) - (s.bw ? profile.bodyweight : 0);
    if (s.bw && weight <= 0) {
      const reps = Math.max(1, Math.ceil(30 * (oneRm / profile.bodyweight - 1) - 1e-9));
      if (reps <= MAX_REPS) return { weight: 0, reps };
    }
    weight = Math.max(0, Math.ceil(weight / 2.5 - 1e-9) * 2.5);
    return { weight, reps: 8 };
  }

  /* Nivået for én øvelse, eller null hvis den ikke kan måles eller ikke er gjort. */
  function forExercise(sessions, exId, profile) {
    if (!STANDARDS[exId] || !profile) return null;
    const { bw } = STANDARDS[exId];
    let best = null;
    for (const session of sessions) {
      for (const item of session.items) {
        if (item.exId !== exId) continue;
        for (const set of item.sets) {
          const load = set.w + (bw ? profile.bodyweight : 0);
          if (!load || !set.r) continue;
          const oneRm = epley(load, set.r);
          if (!best || oneRm > best.oneRm) best = { oneRm, w: set.w, r: set.r, date: session.start };
        }
      }
    }
    if (!best) return null;
    const t = thresholds(exId, profile);
    const ratio = best.oneRm / profile.bodyweight;
    const level = 1 + t.filter((x) => ratio >= x - 1e-9).length;
    const floor = level > 1 ? t[level - 2] : 0;
    const progress = level < 5 ? Math.max(0, Math.min(1, (ratio - floor) / (t[level - 1] - floor))) : 1;
    const next = level < 5 ? target(exId, profile, t[level - 1] * profile.bodyweight) : null;
    return { exId, level, progress, next, w: best.w, r: best.r, date: best.date, score: level + (level < 5 ? progress : 0) };
  }

  /* Muskelgruppens nivå er nivået på den beste øvelsen i gruppen. */
  function forGroup(sessions, group, profile) {
    let best = null;
    for (const exId of Object.keys(STANDARDS)) {
      if (STANDARDS[exId].group !== group) continue;
      const result = forExercise(sessions, exId, profile);
      if (result && (!best || result.score > best.score)) best = result;
    }
    return best;
  }

  const measurable = (group) => Object.values(STANDARDS).some((s) => s.group === group);

  return { NAMES, STANDARDS, forExercise, forGroup, measurable };
});
