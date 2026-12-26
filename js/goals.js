/* Mål: løft (vekt × reps) og antall reps med egen kroppsvekt. Rene beregninger. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Goals = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Ett løft er selve maksen; ellers Epley.
  const epley = (w, r) => (r <= 1 ? w : w * (1 + Math.min(r, 12) / 30));
  const to25 = (n) => Math.round(n / 2.5) * 2.5;

  function setsFor(session, exId) {
    return session.items.filter((i) => i.exId === exId).flatMap((i) => i.sets);
  }

  const score = (goal, set) => (goal.type === 'reps' ? set.r : epley(set.w, set.r));
  const target = (goal) => (goal.type === 'reps' ? goal.reps : epley(goal.weight, goal.reps));
  const meets = (goal, set) => (goal.type === 'reps' ? set.r >= goal.reps : set.w >= goal.weight && set.r >= goal.reps);

  /* Beste resultat så langt, i samme enhet som målet. */
  function current(sessions, goal) {
    let best = 0;
    for (const s of sessions) for (const set of setsFor(s, goal.exId)) best = Math.max(best, score(goal, set));
    return best;
  }

  /* Beste resultat per økt, eldste først. Til grafen. */
  function history(sessions, goal) {
    return [...sessions].sort((a, b) => a.start - b.start)
      .map((s) => ({ date: s.start, value: Math.max(0, ...setsFor(s, goal.exId).map((set) => score(goal, set))) }))
      .filter((p) => p.value > 0);
  }

  /* Første gang målet ble nådd, eller null. Regnes alltid fra øktene. */
  function achievedAt(sessions, goal) {
    let first = null;
    for (const s of sessions) {
      if ((first == null || s.start < first) && setsFor(s, goal.exId).some((set) => meets(goal, set))) first = s.start;
    }
    return first;
  }

  function progress(sessions, goal) {
    if (achievedAt(sessions, goal) != null) return 1;
    return Math.min(0.99, current(sessions, goal) / target(goal));
  }

  /* Delmål fra der du startet fram til målet. */
  function milestones(sessions, goal) {
    const end = target(goal);
    const start = goal.start > 0 && goal.start < end ? goal.start : end * 0.7;
    const now = current(sessions, goal);
    const done = achievedAt(sessions, goal) != null;
    const out = [];
    for (let k = 1; k <= 4; k++) {
      let value = start + ((end - start) * k) / 4;
      let amount;
      if (k === 4) amount = goal.type === 'reps' ? goal.reps : goal.weight;
      else if (goal.type === 'reps') amount = Math.round(value);
      else amount = to25(value / epley(1, goal.reps));
      value = goal.type === 'reps' ? amount : epley(amount, goal.reps);
      if (out.length && out[out.length - 1].amount === amount) out.pop();
      out.push({ amount, done: done || (k < 4 && now >= value - 1e-9) });
    }
    return out;
  }

  /* Et konkret sett å prøve neste gang, ut fra forrige gang øvelsen ble gjort. */
  function nextStep(sessions, goal, step) {
    const last = [...sessions].sort((a, b) => b.start - a.start).find((s) => setsFor(s, goal.exId).length);
    if (!last) return null;
    const best = setsFor(last, goal.exId).reduce((a, b) => (score(goal, b) > score(goal, a) ? b : a));
    if (goal.type === 'reps') return { weight: 0, reps: Math.min(goal.reps, best.r + 1) };
    // Sterk nok på papiret: prøv selve målet.
    if (score(goal, best) >= target(goal)) return { weight: goal.weight, reps: goal.reps };
    if ((best.w >= goal.weight || best.r < 8 || !step) && best.r < 12) return { weight: best.w, reps: best.r + 1 };
    const weight = Math.min(goal.weight, best.w + step);
    const reps = Math.max(3, Math.floor(30 * (epley(best.w, best.r) / weight - 1)) + 1);
    return { weight, reps: Math.min(12, reps) };
  }

  /* Frist: dager igjen, og om du er foran en rett linje fra start til mål. */
  function pace(sessions, goal, now) {
    if (!goal.deadline) return null;
    const daysLeft = Math.ceil((goal.deadline - now) / 864e5);
    const end = target(goal);
    const start = Math.min(goal.start || 0, end);
    const share = Math.max(0, Math.min(1, (now - goal.created) / Math.max(1, goal.deadline - goal.created)));
    return { daysLeft, ahead: current(sessions, goal) >= start + (end - start) * share - 1e-9 };
  }

  /* Forslag til neste mål når dette er nådd. */
  function followUp(goal, step) {
    if (goal.type === 'reps') return { ...goal, reps: goal.reps + 3 };
    return { ...goal, weight: goal.weight + 2 * (step || 2.5) };
  }

  return { current, target, history, achievedAt, progress, milestones, nextStep, pace, followUp };
});
