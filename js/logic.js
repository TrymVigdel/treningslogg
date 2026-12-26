/* Rene beregninger. Ingen DOM og ingen lagring, så filen kan testes i Node. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Logic = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const DEFAULT_STEP = 5;

  /* "22,5" -> 22.5. Tom eller ugyldig tekst gir null. */
  function parseNum(text) {
    if (typeof text === 'number') return Number.isFinite(text) && text >= 0 ? text : null;
    const s = String(text == null ? '' : text).trim().replace(',', '.');
    if (!/^(\d+(\.\d*)?|\.\d+)$/.test(s)) return null;
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
  }

  function fmt(n, decimals = 2) {
    if (n == null || !Number.isFinite(n)) return '';
    return n.toLocaleString('nb-NO', { maximumFractionDigits: decimals, useGrouping: false });
  }

  const round = (n) => Math.round(n * 100) / 100;

  function epley(w, r) {
    return w * (1 + r / 30);
  }

  const byStart = (a, b) => a.start - b.start;

  /* Settene fra forrige gang øvelsen ble gjort, eller null. */
  function lastPerformance(sessions, exId) {
    let best = null;
    for (const s of sessions) {
      if (best && s.start <= best.date) continue;
      const sets = [];
      for (const it of s.items) if (it.exId === exId) sets.push(...it.sets);
      if (sets.length) best = { date: s.start, sets };
    }
    return best;
  }

  /*
   * Forslag til i dag. plan = { sets, repMin, repMax, step }.
   * Øker når minst like mange sett som planlagt nådde toppen av området
   * på samme vekt (den tyngste) forrige gang.
   */
  function suggest(last, plan) {
    const count = plan.sets;
    const sets = [];
    if (!last) {
      for (let i = 0; i < count; i++) sets.push({ w: null, r: plan.repMin });
      return { increase: false, sets, reason: '' };
    }
    const at = (i) => last.sets[Math.min(i, last.sets.length - 1)];
    const top = Math.max(...last.sets.map((s) => s.w));
    const hits = last.sets.filter((s) => s.w === top && s.r >= plan.repMax).length;
    const increase = plan.step > 0 && hits >= count;
    for (let i = 0; i < count; i++) {
      sets.push(increase ? { w: round(top + plan.step), r: plan.repMin } : { w: at(i).w, r: at(i).r });
    }
    const reason = increase
      ? `Du klarte ${count} × ${plan.repMax} på ${fmt(top)} kg. Prøv ${fmt(round(top + plan.step))} kg.`
      : '';
    const keep = [];
    for (let i = 0; i < count; i++) keep.push({ w: at(i).w, r: at(i).r });
    return { increase, sets, keep, reason, from: top, to: increase ? round(top + plan.step) : top };
  }

  /* Mandag kl. 00:00 i uka datoen ligger i. */
  function weekStart(ts) {
    const d = new Date(ts);
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return d.getTime();
  }

  function dayKey(ts) {
    const d = new Date(ts);
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }

  /* Celler for en måned, mandag først. null = tom rute. */
  function monthCells(year, month) {
    const lead = (new Date(year, month, 1).getDay() + 6) % 7;
    const days = new Date(year, month + 1, 0).getDate();
    const cells = Array(lead).fill(null);
    for (let d = 1; d <= days; d++) cells.push(d);
    while (cells.length % 7) cells.push(null);
    return cells;
  }

  /* Neste mal i rekkefølgen etter den sist gjennomførte. */
  function nextTemplate(templates, sessions) {
    if (!templates.length) return null;
    const sorted = [...sessions].sort(byStart).reverse();
    for (const s of sorted) {
      const i = templates.findIndex((t) => t.id === s.templateId);
      if (i >= 0) return templates[(i + 1) % templates.length];
    }
    return templates[0];
  }

  /*
   * Anbefalt neste økt: Push, Pull, Legs, en pausedag, og så forfra.
   * rest er 'today' eller 'tomorrow' når pausedagen etter Legs gjelder. Mangler en av de tre malene,
   * følges rekkefølgen på malene uten pausedag.
   */
  const CYCLE = ['push', 'pull', 'bein'];
  function recommend(templates, sessions, now) {
    const cycle = CYCLE.map((id) => templates.find((t) => t.id === id)).filter(Boolean);
    if (cycle.length < CYCLE.length) return { template: nextTemplate(templates, sessions), rest: null, cycle: null };
    const last = [...sessions].sort(byStart).reverse().find((s) => CYCLE.includes(s.templateId));
    if (!last) return { template: cycle[0], rest: null, cycle };
    const template = cycle[(CYCLE.indexOf(last.templateId) + 1) % CYCLE.length];
    let rest = null;
    if (last.templateId === CYCLE[CYCLE.length - 1]) {
      const midnight = (ts) => new Date(ts).setHours(0, 0, 0, 0);
      const days = Math.round((midnight(now) - midnight(last.start)) / 864e5); // tåler sommertid
      rest = days <= 0 ? 'tomorrow' : days === 1 ? 'today' : null;
    }
    return { template, rest, cycle };
  }

  /* Ett punkt per økt: tyngste vekt og høyeste beregnede maks. */
  function series(sessions, exId) {
    const out = [];
    for (const s of [...sessions].sort(byStart)) {
      let weight = null;
      let max = null;
      for (const it of s.items) {
        if (it.exId !== exId) continue;
        for (const set of it.sets) {
          weight = weight == null ? set.w : Math.max(weight, set.w);
          const m = epley(set.w, set.r);
          max = max == null ? m : Math.max(max, m);
        }
      }
      if (weight != null) out.push({ date: s.start, weight, max });
    }
    return out;
  }

  /* Rekorder med datoen de først ble satt. */
  function records(sessions, exId) {
    let weight = null;
    let max = null;
    for (const p of series(sessions, exId)) {
      if (!weight || p.weight > weight.value) weight = { value: p.weight, date: p.date };
      if (!max || p.max > max.value + 1e-9) max = { value: p.max, date: p.date };
    }
    return { weight, max };
  }

  /* Nye rekorder i én økt mot alle tidligere. Første gang teller ikke. */
  function newRecords(previous, session) {
    const out = [];
    const ids = [...new Set(session.items.map((i) => i.exId))];
    for (const exId of ids) {
      const before = records(previous, exId);
      if (!before.weight) continue;
      const now = records([session], exId);
      if (!now.weight) continue;
      const name = session.items.find((i) => i.exId === exId).name;
      if (now.weight.value > before.weight.value) out.push({ exId, name, type: 'weight', value: now.weight.value });
      if (now.max.value > before.max.value + 1e-9) out.push({ exId, name, type: 'max', value: now.max.value });
    }
    return out;
  }

  /* Totalt løftet. Hantelvekt gjelder per hantel og teller derfor dobbelt. */
  function volume(session) {
    let total = 0;
    for (const it of session.items) {
      for (const s of it.sets) total += s.w * s.r * (it.perHand ? 2 : 1);
    }
    return total;
  }

  const setCount = (session) => session.items.reduce((n, i) => n + i.sets.length, 0);

  return {
    DEFAULT_STEP, parseNum, fmt, round, epley, lastPerformance, suggest, weekStart, dayKey,
    monthCells, nextTemplate, recommend, series, records, newRecords, volume, setCount,
  };
});
