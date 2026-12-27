(function () {
  'use strict';

  const APP_VERSION = '2.29.0';
  const L = Logic;
  const $ = (sel, el = document) => el.querySelector(sel);
  const main = $('#main');

  let state;
  let loadError = null;
  try {
    const loaded = Store.load(localStorage);
    state = loaded.state;
    loadError = loaded.error || null;
  } catch (e) {
    state = Store.seed();
    loadError = e.message;
  }

  const ui = { openGroups: new Set(),
    tab: 'train',
    summary: null,
    month: new Date(new Date().getFullYear(), new Date().getMonth(), 1),
    day: L.dayKey(Date.now()),
    editing: null, // id til økt som rettes
    exId: null,
    period: '3m',
    point: null,
    more: null, // null | 'exercises' | {template: id}
    builder: null, // { name, ids, group } mens en ny økt lages
    radar: 'level',
    popped: null,
    celebrated: new Set(),
    updateReady: false,
    persisted: null,
  };

  /* ---------- Hjelpere ---------- */

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const fmt = L.fmt;
  const date = (ts, opts = { day: 'numeric', month: 'short', year: 'numeric' }) => new Date(ts).toLocaleDateString('nb-NO', opts);
  const time = (ts) => new Date(ts).toLocaleTimeString('nb-NO', { hour: '2-digit', minute: '2-digit' });
  const exercise = (id) => state.exercises.find((e) => e.id === id);
  const exName = (item) => (exercise(item.exId) || item).name;
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const groupOf = (exId) => (exercise(exId) || {}).group || 'Annet';
  const allGroups = () => [...new Set([...Store.GROUPS, ...state.exercises.map((e) => e.group)])];
  const MUSCLES = Store.GROUPS.filter((g) => g !== 'Annet');
  // Fra mørk til lys: nivå 1 til 5.
  const LEVEL_COLORS = ['#cd7f3c', '#a9b4c0', '#f2b90f', '#1673f5', '#d8121f'];

  /* Sekskantet merke med stjerne. Avansert og Elite får vinger. */
  function badge(level) {
    const c = level ? LEVEL_COLORS[level - 1] : '#d9dce1';
    const wings = level >= 4 ? `<path fill="${c}" d="M9 12 0 8l3 8-2 0 4 6-1 1 7 5zM39 12l9-4-3 8h2l-4 6 1 1-7 5z"/>` : '';
    return `<svg class="badge" viewBox="0 0 48 44" aria-hidden="true">${wings}<path fill="${c}" d="M24 2 40 11v22L24 42 8 33V11z"/>
      <path fill="#fff" d="m24 12 3 6.6 7 .8-5.200 4.8 1.400 7-6.200-3.6-6.200 3.6 1.400-7-5.200-4.8 7-.8z"/></svg>`;
  }
  const byGroup = () => allGroups()
    .map((g) => [g, state.exercises.filter((e) => e.group === g).sort((a, b) => a.name.localeCompare(b.name, 'nb'))])
    .filter(([, list]) => list.length);
  const kg = (n) => `${Math.round(n).toLocaleString('nb-NO')} kg`;

  /* Lysstyrke per muskel for en liste med øvelser. */
  function musclesFor(exIds) {
    const levels = {};
    for (const exId of exIds) {
      for (const g of (Catalog[exId] || {}).secondary || []) levels[g] = Math.max(levels[g] || 0, 0.4);
      levels[groupOf(exId)] = 1;
    }
    return levels;
  }
  const groupList = (exIds) => esc([...new Set(exIds.map(groupOf))].join(' / '));

  /* Sett og kilo per muskelgruppe siden mandag. */
  function thisWeek() {
    const out = {};
    for (const s of state.sessions.filter((x) => x.start >= L.weekStart(Date.now()))) {
      for (const it of s.items) {
        const g = groupOf(it.exId);
        out[g] ||= { sets: 0, kg: 0 };
        out[g].sets += it.sets.length;
        out[g].kg += L.volume({ items: [it] });
      }
    }
    return out;
  }

  const levelBar = (result) => `<span class="steps5">${[1, 2, 3, 4, 5].map((n) => {
    const fill = !result ? 0 : n <= result.level ? 1 : n === result.level + 1 ? result.progress : 0;
    return `<i><b style="width:${fill * 100}%;background:${result ? LEVEL_COLORS[result.level - 1] : 'none'}"></b></i>`;
  }).join('')}</span>`;

  const nextText = (r) => {
    if (!r.next) return 'Høyeste nivå nådd.';
    const what = r.next.weight ? `${fmt(r.next.weight)} kg × ${r.next.reps}` : `${r.next.reps} reps uten ekstra vekt`;
    return `Neste nivå (${Levels.NAMES[r.level + 1].toLowerCase()}): ca. ${what}`;
  };

  function muscleSheet(group) {
    const profile = state.profile;
    const best = Levels.forGroup(state.sessions, group, profile);
    const week = thisWeek()[group];
    const list = state.exercises.filter((e) => e.group === group);
    let head;
    if (!Levels.measurable(group)) head = '<p class="muted">Denne muskelgruppen har ingen styrkegrenser, så den får ikke nivå.</p>';
    else if (!profile) head = '<p class="muted">Legg inn kroppsvekt under Progresjon for å få nivå.</p>';
    else {
      head = `<p class="level-name">${badge(best ? best.level : 0)}${best ? Levels.NAMES[best.level] : Levels.NAMES[0]}</p>${levelBar(best)}
        ${best ? `<p class="small">Fra ${esc(exName({ exId: best.exId, name: best.exId }))}: ${fmt(best.w)} kg × ${best.r} (${date(best.date)})</p>
        <p class="accent small">${nextText(best)}</p>` : '<p class="muted small">Logg en øvelse under, så får du et nivå.</p>'}`;
    }
    openSheet(`<h2>${esc(group)}</h2>${head}
      <p class="small muted">Denne uka: ${week ? `${plural(week.sets, 'sett', 'sett')}, ${kg(week.kg)}` : 'ikke trent ennå'}</p>
      <h3>Øvelser for ${esc(group.toLowerCase())}</h3><div class="list">${list.map((e) => {
        const r = Levels.forExercise(state.sessions, e.id, profile);
        return `<button class="row" data-sheet="${e.id}"><span>${esc(e.name)}</span><span class="muted small">${r ? Levels.NAMES[r.level] : ''} ›</span></button>`;
      }).join('')}</div>
      <button class="btn" data-sheet="close">Lukk</button>`, (id) => infoSheet(id));
  }

  function infoSheet(exId, fallbackName) {
    const ex = exercise(exId);
    const info = Catalog[exId];
    const last = L.lastPerformance(state.sessions, exId);
    const rec = L.records(state.sessions, exId);
    openSheet(`<h2>${esc(ex ? ex.name : fallbackName)}</h2>
      <p class="eyebrow">${groupList([exId])}${ex ? ` — ${esc(Store.TYPES[ex.type])}` : ''}</p>
      ${BodyMap.svg(musclesFor([exId]), 'large')}
      ${info && info.secondary.length ? `<p class="muted small center">Hjelper til: ${esc(info.secondary.join(', ').toLowerCase())}</p>` : ''}
      ${info ? `<ol class="steps">${info.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>` : ''}
      ${last ? `<p class="muted small">Sist: ${last.sets.map((s) => `${fmt(s.w)} × ${s.r}`).join(', ')}${rec.weight ? ` · rekord ${fmt(rec.weight.value)} kg` : ''}</p>` : ''}
      ${canGraph(exId) ? '<button class="btn primary" data-sheet="graph">Se graf og rekorder</button>' : ''}
      <button class="btn" data-sheet="close">Lukk</button>`, () => openGraph(exId));
  }

  /* Grafen for én øvelse ligger under Progresjon. Knappen vises når øvelsen er logget og grafen ikke alt er oppe. */
  const canGraph = (exId) => !!L.lastPerformance(state.sessions, exId) && !(ui.tab === 'progress' && ui.exId === exId);

  function openGraph(exId) {
    closeSheet();
    goTab('progress', false);
    ui.exId = exId;
    ui.point = null;
    render();
  }

  const sortedSessions = () => [...state.sessions].sort((a, b) => b.start - a.start);

  function save() {
    try {
      Store.save(localStorage, state);
    } catch (e) {
      toast('Kunne ikke lagre. Ta en sikkerhetskopi under Mer.', 'warn');
    }
  }

  function toast(text, kind = '') {
    const el = document.createElement('div');
    el.className = `toast ${kind}`;
    el.textContent = text;
    $('#toasts').append(el);
    setTimeout(() => el.remove(), 3200);
  }

  /* ---------- Ark (bunnpanel) ---------- */

  let sheetClose = null;

  function openSheet(html, onClick) {
    closeSheet();
    const wrap = $('#sheet');
    wrap.innerHTML = `<div class="backdrop" data-sheet="close"></div><div class="panel" role="dialog" aria-modal="true">${html}</div>`;
    wrap.hidden = false;
    wrap.onclick = (ev) => {
      const btn = ev.target.closest('[data-sheet]');
      if (!btn) return;
      if (btn.dataset.sheet === 'close') closeSheet();
      else onClick(btn.dataset.sheet, btn);
    };
  }

  function closeSheet() {
    const wrap = $('#sheet');
    wrap.hidden = true;
    wrap.innerHTML = '';
    wrap.onclick = null;
    if (sheetClose) { const f = sheetClose; sheetClose = null; f(); }
  }

  function ask(title, text, okLabel, danger) {
    return new Promise((resolve) => {
      let answer = false;
      openSheet(
        `<h2>${esc(title)}</h2><p class="muted">${esc(text)}</p>
         <button class="btn ${danger ? 'danger' : 'primary'}" data-sheet="ok">${esc(okLabel)}</button>
         <button class="btn" data-sheet="close">Avbryt</button>`,
        () => { answer = true; closeSheet(); },
      );
      sheetClose = () => resolve(answer);
    });
  }

  function filterSheet() {
    const chip = $('#sheet .filters .chip.on');
    const g = chip ? chip.dataset.sheet.slice(2) : '';
    const query = $('#sheet .search').value.trim().toLowerCase();
    for (const section of document.querySelectorAll('#sheet [data-group]')) {
      let shown = 0;
      for (const row of section.querySelectorAll('[data-name]')) {
        row.hidden = !row.dataset.name.includes(query);
        if (!row.hidden) shown++;
      }
      section.hidden = !shown || (!!g && section.dataset.group !== g);
    }
    $('#sheet .scroll').scrollTop = 0;
  }

  function pickExercise(onPick) {
    const groups = byGroup();
    const sections = groups.map(([g, list]) => `<div data-group="${esc(g)}"><h3>${esc(g)}</h3>${list.map((e) =>
      `<button class="row" data-sheet="${e.id}" data-name="${esc(e.name.toLowerCase())}"><span>${esc(e.name)}</span><span class="muted small">${esc(Store.TYPES[e.type])}</span></button>`).join('')}</div>`).join('');
    const filter = `<div class="filters"><button class="chip on" data-sheet="g:">Alle</button>${groups.map(([g]) =>
      `<button class="chip" data-sheet="g:${esc(g)}">${esc(g)}</button>`).join('')}</div>`;
    const search = '<input type="text" class="search" placeholder="Søk etter øvelse" aria-label="Søk etter øvelse" autocomplete="off">';
    openSheet(`<h2>Velg øvelse</h2>${search}${filter}<div class="scroll group-list">${sections || '<p class="muted">Ingen øvelser.</p>'}</div><button class="btn" data-sheet="close">Avbryt</button>`,
      (value, btn) => {
        if (value.startsWith('g:')) {
          const g = value.slice(2);
          const chips = [...btn.parentNode.querySelectorAll('.chip')];
          const from = chips.findIndex((c) => c.classList.contains('on'));
          for (const c of chips) c.classList.toggle('on', c === btn);
          Chips.sync();
          slideIn([$('#sheet .scroll')], Math.sign(chips.indexOf(btn) - from));
          filterSheet();
          $('#sheet .scroll').scrollTop = 0;
          return;
        }
        closeSheet();
        onPick(exercise(value));
      });
    $('#sheet .search').addEventListener('input', filterSheet);
    fitGroups();
    Chips.sync();
  }

  /* ---------- Økt som pågår ---------- */

  function makeItem(ex, plan) {
    const item = {
      exId: ex.id, name: ex.name, perHand: ex.perHand, bodyweight: ex.bodyweight,
      planSets: plan.sets, repMin: plan.repMin, repMax: plan.repMax,
      step: ex.type === 'kroppsvekt' ? 0 : plan.step == null ? ex.step : plan.step,
      skipped: false, declined: false,
    };
    item.sets = suggestionFor(item).sets.map((s) => ({ w: ex.type === 'kroppsvekt' || (s.w == null && ex.bodyweight) ? 0 : s.w, r: null, done: false }));
    return item;
  }

  function suggestionFor(item) {
    return L.suggest(L.lastPerformance(state.sessions, item.exId),
      { sets: item.planSets, repMin: item.repMin, repMax: item.repMax, step: item.step });
  }

  function startWorkout(templateId) {
    ui.pick = null;
    const t = state.templates.find((x) => x.id === templateId);
    state.active = {
      id: uid(),
      templateId: t ? t.id : null,
      name: t ? t.name : 'Egen økt',
      start: Date.now(),
      items: t ? t.items.filter((i) => exercise(i.exId)).map((i) => makeItem(exercise(i.exId), i)) : [],
    };
    ui.celebrated.clear();
    save();
    render();
    scrollTo(0, 0);
  }

  function workoutProgress() {
    let done = 0;
    let total = 0;
    for (const it of state.active.items) {
      const d = it.sets.filter((s) => s.done).length;
      done += d;
      total += it.skipped ? d : it.sets.length;
    }
    return { done, total };
  }

  function toggleSet(i, j) {
    const item = state.active.items[i];
    const set = item.sets[j];
    if (!set.done) {
      if (set.w == null && item.bodyweight) set.w = 0;
      if (set.w == null || !set.r) {
        const field = $(`[data-input="${set.w == null ? 'w' : 'r'}"][data-i="${i}"][data-j="${j}"]`);
        toast(set.w == null ? 'Skriv inn vekt først' : 'Skriv inn antall reps først');
        if (field) field.focus();
        return;
      }
    }
    set.done = !set.done;
    ui.popped = set.done ? `${i}-${j}` : null;
    save();
    if (set.done) checkRecord(item, set);
    render();
  }

  function checkRecord(item, set) {
    const before = L.records(state.sessions, item.exId);
    if (!before.weight) return;
    let text = '';
    if (set.w > before.weight.value) text = `Ny rekord! ${exName(item)}: ${fmt(set.w)} kg`;
    else if (L.epley(set.w, set.r) > before.max.value + 1e-9) text = `Ny rekord! ${exName(item)}: beregnet maks ${fmt(L.epley(set.w, set.r), 1)} kg`;
    if (text && !ui.celebrated.has(item.exId)) {
      ui.celebrated.add(item.exId);
      toast(text, 'record');
    }
  }

  async function finishWorkout() {
    const a = state.active;
    const { done, total } = workoutProgress();
    if (!done) {
      if (await ask('Ingen sett er fullført', 'Det er ingenting å lagre. Vil du forkaste økta?', 'Forkast økta', true)) discard();
      return;
    }
    if (done < total && !(await ask('Fullføre økta?', `${plural(total - done, 'sett er ikke fullført og blir', 'sett er ikke fullført og blir')} ikke lagret.`, 'Fullfør økt'))) return;
    const session = {
      id: a.id, templateId: a.templateId, name: a.name, start: a.start, end: Date.now(),
      items: a.items.map((it) => ({
        exId: it.exId, name: exName(it), perHand: it.perHand,
        sets: it.sets.filter((s) => s.done).map((s) => ({ w: s.w, r: s.r })),
      })).filter((it) => it.sets.length),
    };
    const records = L.newRecords(state.sessions, session);
    const open = state.goals.filter((g) => Goals.achievedAt(state.sessions, g) == null);
    state.sessions.push(session);
    const reached = open.filter((g) => Goals.achievedAt(state.sessions, g) != null);
    state.active = null;
    ui.summary = { session, records, reached };
    save();
    render();
    scrollTo(0, 0);
    if (records.length || reached.length) confetti();
  }

  function discard() {
    state.active = null;
    save();
    render();
    scrollTo(0, 0);
  }

  function confetti() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const box = document.createElement('div');
    box.className = 'confetti';
    for (let i = 0; i < 40; i++) {
      const p = document.createElement('i');
      p.style.left = `${Math.random() * 100}%`;
      p.style.animationDelay = `${Math.random() * 0.5}s`;
      p.style.background = LEVEL_COLORS[i % 5];
      box.append(p);
    }
    document.body.append(box);
    setTimeout(() => box.remove(), 2600);
  }

  /* ---------- Sikkerhetskopi ---------- */

  function needsBackup() {
    if (!state.sessions.length) return false;
    const since = state.lastExport || Math.min(...state.sessions.map((s) => s.start));
    const days = (Date.now() - since) / 864e5;
    return days > 14 && state.sessions.some((s) => !state.lastExport || s.end > state.lastExport);
  }

  async function exportData() {
    const now = Date.now();
    const name = `treningslogg-${L.dayKey(now)}.json`;
    const text = Store.toBackup(state, now);
    // Delingsmenyen virker i appen på Hjem-skjermen. text/plain er reserve.
    const file = ['application/json', 'text/plain']
      .map((type) => new File([text], name, { type }))
      .find((f) => navigator.canShare && navigator.canShare({ files: [f] }));
    try {
      if (file) {
        await navigator.share({ files: [file] });
      } else {
        const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
        const a = Object.assign(document.createElement('a'), { href: url, download: name });
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
      }
    } catch (e) {
      if (e.name !== 'AbortError') toast('Eksporten feilet. Prøv igjen.', 'warn');
      return;
    }
    state.lastExport = now;
    save();
    render();
  }

  async function importFile(file) {
    let backup;
    try {
      if (file.size > 20e6) throw new Error('Filen er for stor.');
      backup = Store.parseBackup(await file.text());
    } catch (e) {
      openSheet(`<h2>Kunne ikke importere</h2><p class="muted">${esc(e.message)} Ingenting er endret.</p><button class="btn" data-sheet="close">Lukk</button>`, () => {});
      return;
    }
    const d = backup.data;
    const starts = d.sessions.map((s) => s.start);
    const info = [
      backup.exported ? `Eksportert ${date(backup.exported)} kl. ${time(backup.exported)}.` : '',
      `Inneholder ${plural(d.sessions.length, 'økt', 'økter')}, ${plural(d.exercises.length, 'øvelse', 'øvelser')} og ${plural(d.templates.length, 'mal', 'maler')}.`,
      starts.length ? `Øktene er fra ${date(Math.min(...starts))} til ${date(Math.max(...starts))}.` : '',
      d.active ? 'Inneholder også en økt som pågår.' : '',
      `Dette erstatter alt i appen nå (${plural(state.sessions.length, 'økt', 'økter')}).`,
    ].filter(Boolean).join(' ');
    if (!(await ask('Importere sikkerhetskopi?', info, 'Erstatt mine data', true))) return;
    state = d;
    if (backup.exported) state.lastExport = backup.exported;
    ui.editing = null;
    ui.summary = null;
    ui.exId = null;
    save();
    render();
    toast('Importert');
  }

  /* ---------- Visninger: Tren ---------- */

  const goalName = (g) => exName(g);
  const goalText = (g) => (g.type === 'reps' ? `${g.reps} reps i ett sett` : `${fmt(g.weight)} kg × ${g.reps}`);
  const stepOf = (exId) => (exercise(exId) || {}).step || L.DEFAULT_STEP;

  /* Kurve over beste resultat per økt, med målet som stiplet linje. */
  function goalGraph(g) {
    const points = Goals.history(state.sessions, g).slice(-12);
    if (!points.length) return '<span class="muted small goal-empty">Grafen kommer etter første økt med øvelsen.</span>';
    const goal = Goals.target(g);
    const values = [...points.map((p) => p.value), goal];
    const lo = Math.min(...values) * 0.95;
    const hi = Math.max(...values) * 1.02;
    const x = (i) => (points.length === 1 ? 150 : 6 + (i / (points.length - 1)) * 288);
    const y = (v) => 66 - ((v - lo) / (hi - lo || 1)) * 56;
    return `<svg class="goal-graph" viewBox="0 0 300 72" role="img" aria-label="Fremgang mot målet">
      <line class="goal-line" x1="0" x2="300" y1="${y(goal)}" y2="${y(goal)}"/>
      <polyline points="${points.map((p, i) => `${x(i)},${y(p.value)}`).join(' ')}"/>
      ${points.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.value)}" r="3.5"/>`).join('')}</svg>`;
  }

  function goalCard(g) {
    const done = Goals.achievedAt(state.sessions, g);
    const share = Goals.progress(state.sessions, g);
    const pace = Goals.pace(state.sessions, g, Date.now());
    let when = 'Ingen frist';
    if (done) when = `Nådd ${date(done)}`;
    else if (pace) when = pace.daysLeft < 0 ? 'Fristen er passert' : `${plural(pace.daysLeft, 'dag', 'dager')} igjen · ${pace.ahead ? 'foran planen' : 'litt under planen'}`;
    const marks = Goals.milestones(state.sessions, g);
    return `<button class="card goal${done ? ' reached' : ''}" data-act="goal" data-id="${g.id}">
      <span class="split"><span class="goal-title"><b>${esc(goalName(g))}</b><span>${goalText(g)}</span></span>
        ${done ? badge(3) : `<span class="percent">${Math.floor(share * 100)} %</span>`}</span>
      ${goalGraph(g)}
      <span class="dots" aria-label="${marks.filter((m) => m.done).length} av ${marks.length} delmål nådd">${marks.map((m) =>
        `<span class="${m.done ? 'done' : ''}"><i></i>${fmt(m.amount)}${g.type === 'lift' ? ' kg' : ''}</span>`).join('')}</span>
      <span class="muted small">${when}</span></button>`;
  }

  function goalsSection() {
    const open = state.goals.filter((g) => Goals.achievedAt(state.sessions, g) == null);
    const reached = state.goals.filter((g) => Goals.achievedAt(state.sessions, g) != null);
    return `${open.map(goalCard).join('')}
      ${state.goals.length ? '' : '<section class="card"><h2>Hva jobber du mot?</h2><p class="muted">Sett et løftemål eller et repsmål, så får du graf og delmål.</p></section>'}
      <button class="btn ${state.goals.length ? '' : 'primary'}" data-act="new-goal">+ Nytt mål</button>
      ${reached.length ? `<h3>Medaljer (${reached.length})</h3>${reached.map(goalCard).join('')}` : ''}`;
  }

  function goalForm(preset) {
    const p = preset || { type: 'lift', exId: 'benkpress', weight: null, reps: 1, deadline: null };
    const day = p.deadline ? L.dayKey(p.deadline) : '';
    openSheet(`<h2>Nytt mål</h2>
      <div class="filters"><button class="chip${p.type === 'lift' ? ' on' : ''}" data-sheet="type:lift">Løftemål</button>
        <button class="chip${p.type === 'reps' ? ' on' : ''}" data-sheet="type:reps">Reps med kroppsvekt</button></div>
      <label class="field"><span>Øvelse</span><select id="g-ex">${byGroup().map(([g, list]) => `<optgroup label="${esc(g)}">${list.map((e) =>
        `<option value="${e.id}" data-body="${e.bodyweight ? 1 : ''}"${e.id === p.exId ? ' selected' : ''}>${esc(e.name)}</option>`).join('')}</optgroup>`).join('')}</select></label>
      <div class="profile"><label class="field" id="g-weight-field"${p.type === 'reps' ? ' hidden' : ''}><span>Vekt (kg)</span><input type="text" inputmode="decimal" id="g-weight" value="${fmt(p.weight)}"></label>
        <label class="field"><span>Repetisjoner</span><input type="text" inputmode="numeric" id="g-reps" value="${p.reps}"></label></div>
      <label class="field"><span>Frist (valgfri)</span><input type="date" id="g-date" value="${day}" min="${L.dayKey(Date.now() + 864e5)}"></label>
      <button class="btn primary" data-sheet="save">Lagre mål</button><button class="btn" data-sheet="close">Avbryt</button>`,
    (action, btn) => {
      if (action.startsWith('type:')) {
        p.type = action.slice(5);
        for (const c of btn.parentNode.children) c.classList.toggle('on', c === btn);
        $('#g-weight-field').hidden = p.type === 'reps';
        const select = $('#g-ex');
        if (p.type === 'reps' && !select.selectedOptions[0].dataset.body) select.value = exercise('pullups') ? 'pullups' : select.value;
        return;
      }
      const ex = exercise($('#g-ex').value);
      const weight = p.type === 'reps' ? 0 : L.parseNum($('#g-weight').value);
      const reps = L.parseNum($('#g-reps').value);
      if (!ex) return toast('Velg en øvelse');
      if (p.type === 'lift' && !weight) return toast('Skriv inn vekten du sikter på');
      if (reps == null || !Number.isInteger(reps) || reps < 1 || reps > 999) return toast('Skriv inn antall reps');
      const value = $('#g-date').value;
      const goal = {
        id: uid(), type: p.type, exId: ex.id, name: ex.name, weight, reps,
        deadline: value ? new Date(`${value}T23:59:00`).getTime() : null, created: Date.now(), start: 0,
      };
      if (Goals.achievedAt(state.sessions, goal) != null) return toast('Det har du allerede klart. Sikt høyere!');
      goal.start = Goals.current(state.sessions, goal);
      state.goals.push(goal);
      closeSheet();
      commit();
    });
  }

  function nextLine(g) {
    const next = Goals.nextStep(state.sessions, g, stepOf(g.exId));
    if (!next) return '<p class="next-step">Logg øvelsen én gang, så får du neste steg.</p>';
    return `<p class="next-step">Neste steg: ${g.type === 'reps' ? `${next.reps} reps i første sett` : `${fmt(next.weight)} kg × ${next.reps}`}</p>`;
  }

  function goalSheet(id) {
    const g = state.goals.find((x) => x.id === id);
    const done = Goals.achievedAt(state.sessions, g);
    const unit = g.type === 'reps' ? 'reps' : 'kg';
    openSheet(`<h2>${esc(goalName(g))}</h2><p class="eyebrow">${goalText(g)}${g.deadline ? ` · frist ${date(g.deadline)}` : ''}</p>
      ${done ? `<p class="level-name">${badge(3)}Nådd ${date(done)}</p>` : nextLine(g)}
      <ol class="milestones">${Goals.milestones(state.sessions, g).map((m) =>
        `<li class="${m.done ? 'done' : ''}"><i>${m.done ? '✓' : ''}</i>${fmt(m.amount)} ${unit}${g.type === 'lift' ? ` × ${g.reps}` : ''}</li>`).join('')}</ol>
      ${done ? `<button class="btn primary" data-sheet="next">Neste mål: ${goalText(Goals.followUp(g, stepOf(g.exId)))}</button>` : ''}
      <button class="btn danger-text" data-sheet="delete">Slett målet</button>
      <button class="btn" data-sheet="close">Lukk</button>`, async (action) => {
      if (action === 'next') {
        const follow = Goals.followUp(g, stepOf(g.exId));
        closeSheet();
        goalForm({ ...follow, deadline: null });
      } else if (await ask('Slette målet?', `${goalName(g)}: ${goalText(g)}`, 'Slett mål', true)) {
        state.goals = state.goals.filter((x) => x !== g);
        commit();
      }
    });
  }

  function weekBlock() {
    const count = state.sessions.filter((s) => s.start >= L.weekStart(Date.now())).length;
    const week = thisWeek();
    const levels = Object.fromEntries(Object.entries(week).map(([g, v]) => [g, Math.min(1, 0.45 + v.sets * 0.06)]));
    const total = Object.values(week).reduce((n, v) => n + v.kg, 0);
    const trained = MUSCLES.filter((g) => week[g]);
    return `<section class="card week">
      <div class="figures"><div><span>Økter</span><strong>${count}</strong></div>
        <div><span>Volum</span><strong>${Math.round(total).toLocaleString('nb-NO')} kg</strong></div>
        <div><span>Sett</span><strong>${Object.values(week).reduce((n, v) => n + v.sets, 0)}</strong></div></div>
      ${BodyMap.svg(levels, 'week-figure', true)}
      ${trained.length ? `<div class="trained">${trained.map((g) => `<button class="chip" data-act="muscle" data-g="${g}">${g} <b>${week[g].sets}</b></button>`).join('')}</div>`
        : '<p class="muted small center">Musklene farges etter hvert som du trener.</p>'}
    </section>`;
  }

  /* Hva som står for tur, med runden Push → Pull → Legs → Pause. */
  /* Kg × reps fra forrige gang økta ble kjørt. */
  function lastSession(templateId) {
    const last = state.sessions.filter((s) => s.templateId === templateId).sort((a, b) => b.start - a.start)[0];
    if (!last) return '';
    const one = (it, x) => {
      if (exercise(it.exId)?.bodyweight) return x.w ? `+${fmt(x.w)} × ${x.r}` : `${x.r} reps`;
      return `${fmt(x.w)} × ${x.r}`;
    };
    return `<div class="last-session"><h3>Sist · ${date(last.start, { day: 'numeric', month: 'short' })} <span>kg × reps</span></h3><ul>${last.items.filter((it) => it.sets.length).map((it) =>
      `<li><b>${esc(exName(it))}</b><span>${it.sets.map((x) => one(it, x)).join(' · ')}</span></li>`).join('')}</ul></div>`;
  }

  function nextCard({ template, rest, cycle }) {
    if (!template) return '';
    // Man kan velge en annen økt i runden. Anbefalingen blir stående blå.
    const picked = cycle && cycle.find((t) => t.id === ui.pick && (rest === 'today' || t !== template));
    const resting = rest === 'today' && !picked;
    const shown = picked || template;
    const title = picked ? `Valgt: ${esc(picked.name)}` : resting ? 'Pausedag i dag' : `Neste: ${esc(template.name)}`;
    const text = picked ? (rest === 'today' ? 'Anbefalingen er pause i dag.' : `Anbefalt er ${esc(template.name)}.`)
      : resting ? `${esc(template.name)} står for tur i morgen.`
        : rest === 'tomorrow' ? `Pausedag i morgen, så ${esc(template.name)}.` : 'Anbefalt som neste økt.';
    const at = rest ? 3 : cycle ? cycle.indexOf(template) : -1;
    const step = (t, i) => `<li><button class="${[i === at && 'on', t === picked && 'picked'].filter(Boolean).join(' ')}" data-act="pick" data-id="${t.id}" aria-pressed="${t === picked}">${esc(t.name)}</button></li>`;
    const steps = cycle ? `<ol class="cycle" aria-label="Runden">${cycle.map(step).join('')}<li><span${at === 3 ? ' class="on"' : ''}>Pause</span></li></ol>` : '';
    return `<section class="card recommend"><div class="recommend-head"><div><h2>${title}</h2><p class="muted small">${text}</p></div>
      ${(rest && !picked) ? '' : `<button class="pill-btn" data-act="start" data-id="${shown.id}">Start</button>`}</div>${steps}${lastSession(shown.id)}</section>`;
  }

  function viewTrain() {
    if (state.active) return viewWorkout();
    if (ui.summary) return viewSummary();
    if (ui.builder) return viewBuilder();
    const plan = L.recommend(state.templates, state.sessions, Date.now());
    const next = plan.template;
    const order = next ? [next, ...state.templates.filter((t) => t !== next)] : [];
    const rows = order.map((t) => {
      const last = sortedSessions().find((s) => s.templateId === t.id);
      const count = t.items.filter((i) => exercise(i.exId)).length;
      return `<div class="workout-row${t === next ? ' next' : ''}">
        <button class="workout-info" data-act="edit-template" data-id="${t.id}" aria-label="Endre ${esc(t.name)}">
          <b>${esc(t.name)}${t === next ? ` <span class="tag">${plan.rest ? 'Etter pausen' : 'Neste'}</span>` : ''}</b>
          <span class="muted small">${plural(count, 'øvelse', 'øvelser')} · ${last ? `sist ${date(last.start, { day: 'numeric', month: 'short' })}` : 'ikke kjørt ennå'} · endre ›</span></button>
        <button class="pill-btn" data-act="start" data-id="${t.id}">Start</button></div>`;
    }).join('');
    return `<header class="top"><h1>Denne uka</h1></header>
      ${weekBlock()}
      ${nextCard(plan)}
      <h3>Mine mål</h3>
      ${goalsSection()}
      <h3>Økter</h3>
      <section class="card list-card">${rows || '<p class="muted pad">Du har ingen økter ennå.</p>'}</section>
      <button class="btn" data-act="new-workout">+ Lag egen økt</button>
      <button class="btn link" data-act="start" data-id="">Start uten plan</button>`;
  }

  function viewBuilder() {
    const b = ui.builder;
    const groups = byGroup();
    return `<header class="top"><button class="back" data-act="builder-cancel">‹ Avbryt</button><h1>Lag egen økt</h1></header>
      <label class="field"><span>Navn på økta</span><input type="text" data-input="b-name" value="${esc(b.name)}" maxlength="60" placeholder="F.eks. Armdag"></label>
      <h3>Valgt (${b.ids.length})</h3>
      ${b.ids.length > 1 ? '<p class="muted small">Hold på en øvelse og dra for å endre rekkefølgen.</p>' : ''}
      ${b.ids.length ? `<ol class="chosen">${b.ids.map((id, i) => `<li data-sort-item="builder" data-i="${i}"><i class="grip" data-grip aria-hidden="true">≡</i><span>${esc(exercise(id).name)}</span>
        <button class="icon" data-act="builder-up" data-i="${i}" aria-label="Flytt opp"${i ? '' : ' disabled'}>↑</button>
        <button class="icon" data-act="builder-toggle" data-id="${id}" aria-label="Fjern">✕</button></li>`).join('')}</ol>` : '<p class="muted small">Trykk på øvelsene under, i den rekkefølgen du vil ha dem.</p>'}
      <input type="text" class="search" data-input="b-search" value="${esc(b.query || '')}" placeholder="Søk etter øvelse" aria-label="Søk etter øvelse" autocomplete="off">
      <div class="filters"><button class="chip${b.group ? '' : ' on'}" data-act="builder-group" data-g="">Alle</button>${groups.map(([g]) =>
        `<button class="chip${b.group === g ? ' on' : ''}" data-act="builder-group" data-g="${esc(g)}">${esc(g)}</button>`).join('')}</div>
      <div class="group-list">${groups.map(([g, list]) => `<div class="pick-group" data-group="${esc(g)}"><h3>${esc(g)}</h3>${list.map((e) => {
        const on = b.ids.includes(e.id);
        return `<button class="row pick${on ? ' on' : ''}" data-act="builder-toggle" data-id="${e.id}" data-name="${esc(e.name.toLowerCase())}" aria-pressed="${on}"><span>${esc(e.name)}</span><span class="mark">${on ? '✓' : '+'}</span></button>`;
      }).join('')}</div>`).join('')}<p class="muted small no-hit" hidden>Ingen treff.</p></div>
      <button class="btn ghost" data-act="exercise" data-id="">+ Ny øvelse</button>
      <div class="dock save-dock"><button class="btn primary" data-act="builder-save">✓ Lagre økta</button>
        <button class="btn" data-act="builder-start">Lagre og start nå</button></div>`;
  }

  function filterBuilder() {
    const b = ui.builder;
    const query = (b.query || '').trim().toLowerCase();
    let hits = 0;
    for (const section of main.querySelectorAll('.pick-group')) {
      let shown = 0;
      for (const row of section.querySelectorAll('.pick')) {
        row.hidden = !row.dataset.name.includes(query);
        if (!row.hidden) shown++;
      }
      section.hidden = !shown || (!!b.group && section.dataset.group !== b.group);
      if (!section.hidden) hits += shown;
    }
    const none = $('.no-hit', main);
    if (none) none.hidden = hits > 0;
  }

  /* Lista holder samme høyde for alle muskelgrupper: så høy som den største gruppen trenger. */
  function fitGroups() {
    for (const box of document.querySelectorAll('.group-list')) {
      const sections = [...box.children].filter((c) => c.dataset.group);
      if (!sections.length) continue;
      const parts = [...sections, ...box.querySelectorAll('[data-name]')];
      const was = parts.map((p) => p.hidden);
      const folded = sections.filter((s) => s.classList.contains('collapsed'));
      for (const s of folded) s.classList.remove('collapsed');
      for (const p of parts) p.hidden = false;
      box.style.height = box.style.minHeight = '';
      const tallest = Math.ceil(Math.max(...sections.map((s) => s.offsetHeight + parseFloat(getComputedStyle(s).marginBottom))));
      parts.forEach((p, i) => { p.hidden = was[i]; });
      for (const s of folded) s.classList.add('collapsed');
      box.style.minHeight = `${tallest}px`;
      if (box.classList.contains('scroll')) box.style.height = `${tallest}px`; // arket: max-height i stilarket setter taket
    }
  }
  addEventListener('resize', fitGroups);

  /* Kvittering uten å forlate siden. */
  const savedToast = (t) => toast(`✓ «${t.name}» er lagret`, 'saved');

  function saveBuilder() {
    const b = ui.builder;
    if (!b.ids.length) { toast('Velg minst én øvelse'); return null; }
    const t = {
      id: uid(),
      name: b.name.trim() || `Egen økt ${state.templates.length + 1}`,
      items: b.ids.map((exId) => ({ exId, sets: 2, repMin: 8, repMax: 12, step: null })),
    };
    state.templates.push(t);
    ui.builder = null;
    save();
    return t;
  }

  function duration() {
    const sec = Math.max(0, Math.floor((Date.now() - state.active.start) / 1000));
    const min = Math.floor(sec / 60);
    return min >= 60 ? `${Math.floor(min / 60)} t ${min % 60} min` : `${min} min ${sec % 60} s`;
  }
  setInterval(() => {
    const el = document.getElementById('duration');
    if (el && state.active) el.textContent = duration();
  }, 1000);

  function viewWorkout() {
    const a = state.active;
    const { done, total } = workoutProgress();
    const lifted = L.volume({ items: a.items.map((it) => ({ perHand: it.perHand, sets: it.sets.filter((s) => s.done) })) });
    const items = a.items.map((item, i) => {
      const group = groupOf(item.exId);
      const noKg = exercise(item.exId)?.type === 'kroppsvekt';
      const complete = item.sets.length > 0 && item.sets.every((s) => s.done);
      const style = '';
      const ex = `<div class="ex-head"><button class="ex-title" data-act="info" data-i="${i}">
        ${BodyMap.svg(musclesFor([item.exId]), 'thumb')}<span><h2>${esc(exName(item))}</h2>
        <span class="muted small">${esc(group)} · ${item.planSets} × ${item.repMin}–${item.repMax}${item.perHand ? ' · vekt per hantel/arm' : ''}${noKg ? ' · kroppsvekt' : item.bodyweight ? ' · kroppsvekt + ekstra kg' : ''}</span></span></button>
        <button class="icon" data-act="item-menu" data-i="${i}" aria-label="Valg for øvelsen">⋯</button></div>`;
      const other = exercise(Store.partner(item.exId));
      let swap = '';
      if (other && !state.active.items.some((x) => x.exId === other.id)) {
        const both = [exercise(item.exId), other].filter(Boolean).sort((a, b) => a.perHand - b.perHand);
        swap = `<div class="swap" role="group" aria-label="Velg variant">${both.map((v) =>
          `<button class="chip${v.id === item.exId ? ' on' : ''}" aria-pressed="${v.id === item.exId}" data-act="swap" data-i="${i}" data-id="${v.id}">${v.perHand ? 'Én hånd' : 'Begge hender'}</button>`).join('')}</div>`;
      }
      if (item.skipped) {
        return `<section class="card exercise skipped" ${style}>${ex}<button class="btn" data-act="unskip" data-i="${i}">Hoppet over – angre</button></section>`;
      }
      const last = L.lastPerformance(state.sessions, item.exId);
      const sug = suggestionFor(item);
      let advice = '';
      if (sug.increase) {
        advice = `<div class="advice${item.declined ? ' off' : ''}"><p>${esc(sug.reason)}</p>
          <button class="chip" data-act="decline" data-i="${i}">${item.declined ? `Bruk ${fmt(sug.to)} kg` : `Behold ${fmt(sug.from)} kg`}</button></div>`;
      }
      const rows = item.sets.map((s, j) => {
        const p = last && last.sets[j];
        const key = `${i}-${j}`;
        return `<div class="set${s.done ? ' done' : ''}${ui.popped === key ? ' pop' : ''}">
          <button class="num" data-act="set-menu" data-i="${i}" data-j="${j}" aria-label="Sett ${j + 1}, valg">${j + 1}</button>
          <span class="prev">${p ? `${fmt(p.w)} × ${p.r}` : '–'}</span>
          ${noKg && !s.w ? '<span class="no-kg">–</span>' : `<input type="text" inputmode="decimal" autocomplete="off" data-input="w" data-i="${i}" data-j="${j}" value="${fmt(s.w)}" aria-label="${item.bodyweight ? 'Ekstra vekt' : 'Vekt'} i kg, sett ${j + 1}">`}
          <input type="text" inputmode="numeric" autocomplete="off" data-input="r" data-i="${i}" data-j="${j}" value="${s.r == null ? '' : s.r}" aria-label="Repetisjoner, sett ${j + 1}">
          <button class="check" data-act="toggle" data-i="${i}" data-j="${j}" aria-pressed="${s.done}" aria-label="Fullfør sett ${j + 1}">✓</button>
        </div>`;
      }).join('');
      let gain = '';
      if (complete && last) {
        const diff = L.round(Math.max(...item.sets.map((s) => s.w)) - Math.max(...last.sets.map((s) => s.w)));
        gain = diff > 0 ? ` · +${fmt(diff)} kg fra sist` : '';
      }
      return `<section class="card exercise${complete ? ' complete' : ''}" ${style}>${ex}${complete ? `<p class="finished">✓ Ferdig${gain}</p>` : ''}${swap}${advice}
        <div class="set labels"><span>Sett</span><span>Forrige</span><span>${item.bodyweight && !noKg ? '+ Kg' : 'Kg'}</span><span>Reps</span><span></span></div>
        ${rows}
        <button class="btn ghost" data-act="add-set" data-i="${i}">+ Sett</button></section>`;
    }).join('');
    const worked = musclesFor(a.items.filter((it) => it.sets.some((x) => x.done)).map((it) => it.exId));
    return `<header class="top sticky"><div class="top-line"><h1>${esc(a.name)}</h1><button class="pill-btn" data-act="finish">Fullfør</button></div>
        <div class="workout-stats"><div><span>Varighet</span><strong class="accent" id="duration">${duration()}</strong></div>
          <div><span>Volum</span><strong>${kg(lifted)}</strong></div><div><span>Sett</span><strong>${done}/${total}</strong></div>
          ${BodyMap.svg(worked, 'mini')}</div>
        <div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${done}"><i style="width:${total ? (done / total) * 100 : 0}%"></i></div></header>
      ${items}
      <button class="btn" data-act="add-exercise">+ Legg til øvelse</button>
      <button class="btn primary big" data-act="finish">Fullfør økt</button>
      <button class="btn ghost danger-text" data-act="discard">Forkast økt</button>`;
  }

  function viewSummary() {
    const { session, records, reached } = ui.summary;
    const mins = Math.max(1, Math.round((session.end - session.start) / 60000));
    const week = state.sessions.filter((s) => s.start >= L.weekStart(Date.now())).length;
    const stat = (value, label) => `<div class="stat"><strong>${value}</strong><span>${label}</span></div>`;
    return `<header class="top"><h1>Økt lagret</h1></header>
      <p class="muted pad">${esc(session.name)} — ${plural(week, 'økt', 'økter')} denne uka.</p>
      <section class="block">${BodyMap.svg(musclesFor(session.items.map((i) => i.exId)), 'map')}
        <p class="eyebrow center">${groupList(session.items.map((i) => i.exId))}</p></section>
      <div class="stats">${stat(mins >= 60 ? `${Math.floor(mins / 60)} t ${mins % 60} min` : `${mins} min`, 'varighet')}
        ${stat(L.setCount(session), 'sett')}${stat(`${Math.round(L.volume(session)).toLocaleString('nb-NO')} kg`, 'løftet totalt')}
        ${stat(records.length, records.length === 1 ? 'ny rekord' : 'nye rekorder')}</div>
      ${reached.map((g) => `<section class="card medal-card">${badge(3)}<div><h2>Mål nådd</h2><p>${esc(goalName(g))}: ${goalText(g)}</p></div></section>`).join('')}
      ${records.length ? `<section class="card records"><h2>Nye rekorder</h2>${records.map((r) =>
        `<p><span>${esc(r.name)}<br><small class="muted">${r.type === 'weight' ? 'Tyngste vekt' : 'Beregnet maks'}</small></span><strong>${fmt(r.value, 1)} kg</strong></p>`).join('')}</section>` : ''}
      <p class="muted small pad">Vekt per hantel/arm teller to ganger i totalen.</p>
      <button class="btn primary big" data-act="close-summary">Ferdig</button>`;
  }

  /* ---------- Visninger: Historikk ---------- */

  function viewHistory() {
    if (ui.editing) {
      const s = state.sessions.find((x) => x.id === ui.editing);
      if (s) return viewEdit(s);
      ui.editing = null;
    }
    const y = ui.month.getFullYear();
    const m = ui.month.getMonth();
    const byDay = {};
    for (const s of state.sessions) (byDay[L.dayKey(s.start)] ||= []).push(s);
    const today = L.dayKey(Date.now());
    const cells = L.monthCells(y, m).map((d) => {
      if (!d) return '<span></span>';
      const key = L.dayKey(new Date(y, m, d, 12).getTime());
      const cls = ['day', byDay[key] ? 'trained' : '', key === today ? 'today' : '', key === ui.day ? 'selected' : ''].filter(Boolean).join(' ');
      return `<button class="${cls}" data-act="day" data-key="${key}" aria-label="${d}.${byDay[key] ? ' Trent' : ''}">${d}</button>`;
    }).join('');
    const list = (byDay[ui.day] || []).sort((a, b) => a.start - b.start).map((s) => `<section class="card">
        <div class="card-head"><h2>${esc(s.name)}</h2><span class="muted">kl. ${time(s.start)}</span></div>
        ${s.items.map((it) => `<p class="hist"><span>${esc(exName(it))}${it.perHand ? ' <small class="muted">per hantel/arm</small>' : ''}</span>
          <span class="muted">${it.sets.map((x) => `${fmt(x.w)} × ${x.r}`).join(', ')}</span></p>`).join('')}
        <div class="pair"><button class="btn" data-act="edit" data-id="${s.id}">Rediger</button>
        <button class="btn danger-text" data-act="delete-session" data-id="${s.id}">Slett</button></div></section>`).join('');
    const inMonth = state.sessions.filter((s) => { const d = new Date(s.start); return d.getFullYear() === y && d.getMonth() === m; }).length;
    return `<header class="top"><h1>Historikk</h1></header>
      <section class="card calendar">
        <div class="month"><button class="icon" data-act="month" data-d="-1" aria-label="Forrige måned">‹</button>
          <div><h2>${date(ui.month, { month: 'long', year: 'numeric' })}</h2><p class="muted small">${plural(inMonth, 'økt', 'økter')}</p></div>
          <button class="icon" data-act="month" data-d="1" aria-label="Neste måned">›</button></div>
        <div class="grid">${['ma', 'ti', 'on', 'to', 'fr', 'lø', 'sø'].map((d) => `<span class="wd">${d}</span>`).join('')}${cells}</div>
      </section>
      ${list || '<p class="muted pad">Ingen økt valgt dag.</p>'}`;
  }

  function viewEdit(s) {
    return `<header class="top"><h1>Rett økt</h1><p class="muted">${esc(s.name)} · ${date(s.start)} · lagres mens du skriver</p></header>
      ${s.items.map((it, i) => `<section class="card exercise"><h2>${esc(exName(it))}</h2>
        ${it.perHand ? '<p class="muted small">Vekt per hantel/arm</p>' : ''}
        <div class="set edit labels"><span>Sett</span><span>Kg</span><span>Reps</span><span></span></div>
        ${it.sets.map((x, j) => `<div class="set edit"><span class="num">${j + 1}</span>
          <input type="text" inputmode="decimal" data-input="hw" data-i="${i}" data-j="${j}" value="${fmt(x.w)}" aria-label="Vekt">
          <input type="text" inputmode="numeric" data-input="hr" data-i="${i}" data-j="${j}" value="${x.r}" aria-label="Reps">
          <button class="icon" data-act="h-remove" data-i="${i}" data-j="${j}" aria-label="Fjern sett">✕</button></div>`).join('')}
        <button class="btn ghost" data-act="h-add" data-i="${i}">+ Sett</button></section>`).join('')}
      <button class="btn" data-act="h-add-exercise">+ Legg til øvelse</button>
      <button class="btn primary big" data-act="edit-done">Ferdig</button>`;
  }

  /* ---------- Visninger: Progresjon ---------- */

  function progressExercises() {
    const map = new Map(state.exercises.map((e) => [e.id, { id: e.id, name: e.name, group: e.group, n: 0 }]));
    for (const s of state.sessions) {
      for (const it of s.items) {
        if (!map.has(it.exId)) map.set(it.exId, { id: it.exId, name: `${it.name} (slettet)`, group: 'Annet', n: 0 });
        map.get(it.exId).n++;
      }
    }
    return [...map.values()];
  }

  /* Muskelen er en mørk overskriftsblokk, øvelsene er lyse rader under. */
  function exerciseOverview(list, act) {
    const groups = allGroups().map((g) => [g, list.filter((e) => e.group === g).sort((a, b) => (b.n > 0) - (a.n > 0) || a.name.localeCompare(b.name, 'nb'))])
      .filter(([, items]) => items.length);
    const rows = (items) => items.map((e) => {
      const last = L.lastPerformance(state.sessions, e.id);
      const rec = L.records(state.sessions, e.id);
      const level = Levels.forExercise(state.sessions, e.id, state.profile);
      return `<button class="ex-row" data-act="${act}" data-id="${e.id}" data-name="${esc(e.name.toLowerCase())}">
        <span class="ex-text"><b>${esc(e.name)}</b><span>${exercise(e.id) ? `${esc(Store.TYPES[exercise(e.id).type])} · ` : ''}${last ? `sist ${fmt(last.sets[0].w)} × ${last.sets[0].r}` : 'ikke logget'}</span></span>
        ${rec.weight ? `<span class="ex-record"><b>${fmt(rec.weight.value)} kg</b><span>rekord</span></span>` : ''}
        ${level ? badge(level.level) : '<span class="chevron">›</span>'}</button>`;
    }).join('');
    return `<input type="text" class="search" data-input="search" placeholder="Søk etter øvelse" aria-label="Søk etter øvelse" autocomplete="off">
      <div class="filters"><button class="chip on" data-act="filter" data-g="">Alle</button>${groups.map(([g]) =>
        `<button class="chip" data-act="filter" data-g="${esc(g)}">${esc(g)}</button>`).join('')}</div>
      <div class="group-list">${groups.map(([g, items]) => `<section class="muscle-section${ui.openGroups.has(g) ? '' : ' collapsed'}" data-group="${esc(g)}">
        <button class="muscle-head" data-act="open-group" data-g="${esc(g)}" aria-expanded="${ui.openGroups.has(g)}">${BodyMap.svg({ [g]: '#1a8cff' }, 'thumb')}<span><small>Muskelgruppe</small><h2>${esc(g)}</h2></span><b>${items.length}</b><i class="chevron" aria-hidden="true">›</i></button>
        ${rows(items)}</section>`).join('')}</div>`;
  }

  /* Søk og filter skjuler rader uten å tegne siden på nytt. */
  function applyFilter() {
    const chip = $('.filters .chip.on', main);
    const group = chip ? chip.dataset.g : '';
    const query = ($('.search', main)?.value || '').trim().toLowerCase();
    for (const section of main.querySelectorAll('.muscle-section')) {
      let shown = 0;
      for (const row of section.querySelectorAll('.ex-row')) {
        row.hidden = !row.dataset.name.includes(query);
        if (!row.hidden) shown++;
      }
      section.hidden = !shown || (!!group && section.dataset.group !== group);
      // Under «Alle» ligger øvelsene skjult til man trykker på kategorien. Søk viser treffene.
      const open = !!group || !!query || ui.openGroups.has(section.dataset.group);
      section.classList.toggle('collapsed', !open);
      $('.muscle-head', section).setAttribute('aria-expanded', open);
    }
  }

  function profileForm() {
    const p = state.profile || { bodyweight: null, sex: 'm' };
    return `<div class="profile"><label class="field"><span>Kroppsvekt (kg)</span><input type="text" inputmode="decimal" id="p-weight" value="${fmt(p.bodyweight)}"></label>
      <label class="field"><span>Grenser for</span><select id="p-sex"><option value="m">Mann</option><option value="k"${p.sex === 'k' ? ' selected' : ''}>Kvinne</option></select></label></div>
      <button class="btn primary" data-act="save-profile">Lagre</button>`;
  }

  function radar(results) {
    const axes = ['Bryst', 'Skuldre', 'Triceps', 'Legger', 'Bakside lår', 'Lår', 'Biceps', 'Rygg'];
    const levelMode = ui.radar === 'level';
    const count = (from, to, g) => state.sessions.filter((s) => s.start >= from && s.start < to)
      .reduce((n, s) => n + s.items.filter((i) => groupOf(i.exId) === g).reduce((m, i) => m + i.sets.length, 0), 0);
    const now = Date.now() + 1;
    const month = 28 * 864e5;
    const main = axes.map((g) => (levelMode ? (results[g] ? results[g].score : 0) : count(now - month, now, g)));
    const before = levelMode ? null : axes.map((g) => count(now - 2 * month, now - month, g));
    const max = levelMode ? 5 : Math.max(10, ...main, ...before);
    const point = (i, v) => {
      const angle = (Math.PI * 2 * i) / axes.length - Math.PI / 2;
      const r = (v / max) * 92;
      return [170 + Math.cos(angle) * r, 125 + Math.sin(angle) * r];
    };
    const poly = (values) => values.map((v, i) => point(i, v).map((n) => n.toFixed(1)).join(',')).join(' ');
    const rings = [0.2, 0.4, 0.6, 0.8, 1].map((f) => `<polygon class="ring" points="${poly(axes.map(() => max * f))}"/>`).join('');
    const spokes = axes.map((g, i) => {
      const [x, y] = point(i, max);
      const [lx, ly] = point(i, max * 1.17);
      const anchor = lx > 180 ? 'start' : lx < 160 ? 'end' : 'middle';
      // En usynlig kakebit rundt hver akse, så man slipper å treffe nøyaktig.
      const wedge = [i - 0.5, i, i + 0.5].map((k) => point(k, max * 1.3).map((n) => n.toFixed(1)).join(',')).join(' ');
      return `<g data-radar="${i}" data-g="${g}"><polygon class="hit" points="170,125 ${wedge}"/><line class="ring spoke" x1="170" y1="125" x2="${x}" y2="${y}"/><text x="${lx}" y="${ly + 4}" text-anchor="${anchor}">${g}</text></g>`;
    }).join('');
    const dot = (i, v, cls, fill) => {
      const [x, y] = point(i, v);
      return `<circle class="${cls}" data-axis="${i}" cx="${x}" cy="${y}" r="4"${fill ? ` fill="${fill}"` : ''}/>`;
    };
    const dots = levelMode
      ? axes.map((g, i) => (results[g] ? dot(i, main[i], 'dot-level', LEVEL_COLORS[results[g].level - 1]) : '')).join('')
      : axes.map((g, i) => dot(i, before[i], 'dot-before') + dot(i, main[i], 'dot-now')).join('');
    // Tallene boblen viser.
    ui.radarTips = axes.map((g, i) => {
      if (!levelMode) return `<b>${esc(g)}</b><span>Siste 4 uker: ${plural(main[i], 'sett', 'sett')}</span><span>4 uker før: ${plural(before[i], 'sett', 'sett')}</span>`;
      const r = results[g];
      const none = state.profile ? 'Ikke vurdert ennå' : 'Legg inn kroppsvekt for å få nivå';
      return `<b>${esc(g)}</b><span>${r ? `${Levels.NAMES[r.level]} · nivå ${r.level} av 5` : none}</span>`;
    });
    return `<section class="card"><div class="chips">
        <button class="chip${levelMode ? ' on' : ''}" data-act="radar" data-m="level">Nivå</button>
        <button class="chip${levelMode ? '' : ' on'}" data-act="radar" data-m="sets">Sett</button></div>
      <svg class="radar" viewBox="0 0 340 250" role="img" aria-label="Edderkoppdiagram over ${levelMode ? 'nivå' : 'antall sett'} per muskelgruppe">
        ${rings}${spokes}${before ? `<polygon class="before" points="${poly(before)}"/>` : ''}<polygon class="now" points="${poly(main)}"/>${dots}</svg>
      <p class="muted small center">${levelMode ? 'Fra Nybegynner i midten til Elite ytterst' : '<span class="key-now">Siste 4 uker</span> · <span class="key-before">4 uker før</span>'}</p></section>`;
  }

  function viewMuscles() {
    const profile = state.profile;
    const results = Object.fromEntries(MUSCLES.map((g) => [g, Levels.forGroup(state.sessions, g, profile)]));
    const fills = Object.fromEntries(MUSCLES.filter((g) => results[g]).map((g) => [g, LEVEL_COLORS[results[g].level - 1]]));
    return `<header class="top"><h1>Progresjon</h1></header>
      ${profile ? '' : `<section class="card"><h2>Få nivå på musklene</h2><p class="muted small">Styrken måles mot kroppsvekten din. Den lagres bare på telefonen.</p>${profileForm()}</section>`}
      <section class="card">${BodyMap.svg(fills, 'map', true)}
        <div class="scale">${LEVEL_COLORS.map((c, i) => `<span>${badge(i + 1)}${Levels.NAMES[i + 1]}</span>`).join('')}</div></section>
      ${radar(results)}
      <section class="card">${MUSCLES.filter((g) => Levels.measurable(g)).map((g) => {
        const r = results[g];
        return `<button class="level-row" data-act="muscle" data-g="${g}">${badge(r ? r.level : 0)}<span class="level-text">
          <span class="split"><b>${g}</b><span class="muted small">${r ? Levels.NAMES[r.level] : Levels.NAMES[0]}</span></span>${levelBar(r)}</span></button>`;
      }).join('')}</section>
      <p class="muted small pad">Nivået bygger på det beste settet ditt (vekt og reps, maks 12 reps teller) delt på kroppsvekten. Grensene er omtrentlige.</p>
      ${profile ? '<button class="btn link" data-act="edit-profile">Endre kroppsvekt</button>' : ''}`;
  }

  function viewProgress() {
    const chosen = ui.exId && progressExercises().find((e) => e.id === ui.exId);
    if (!chosen) {
      ui.exId = null;
      return viewMuscles();
    }
    const all = ui.exId ? L.series(state.sessions, ui.exId) : [];
    const months = { '1m': 1, '3m': 3, '1y': 12 }[ui.period];
    const from = new Date();
    if (months) from.setMonth(from.getMonth() - months);
    const points = months ? all.filter((p) => p.date >= from.getTime()) : all;
    const rec = ui.exId ? L.records(state.sessions, ui.exId) : {};
    const ex = exercise(ui.exId);
    const card = (label, r, dec) => `<div class="stat"><span>${label}</span><strong>${r ? `${fmt(r.value, dec)} kg` : '–'}</strong><span>${r ? date(r.date) : ''}</span></div>`;
    return `<header class="top"><button class="back" data-act="close-exercise">‹ Progresjon</button><h1>${esc(chosen.name)}</h1></header>
      ${ex ? `<button class="btn ghost" data-act="exercise-info" data-id="${ex.id}">Muskler og utførelse</button>` : ''}
      <div class="periods">${[['1m', '1 md.'], ['3m', '3 md.'], ['1y', '1 år'], ['all', 'Alt']].map(([k, t]) =>
        `<button class="chip${ui.period === k ? ' on' : ''}" data-act="period" data-p="${k}">${t}</button>`).join('')}</div>
      ${ex && ex.perHand ? '<p class="muted small pad">Vekt per hantel/arm</p>' : ''}
      ${chart(points)}
      <h2 class="pad">Personlige rekorder</h2>
      <div class="stats">${card('Tyngste vekt', rec.weight, 2)}${card('Beregnet maks', rec.max, 1)}</div>`;
  }

  function chart(points) {
    if (!points.length) return '<section class="card empty"><p class="muted">Ingen økter i perioden. Logg en økt, så kommer grafen her.</p></section>';
    const W = 340, H = 220, left = 40, right = 12, top = 12, bottom = 26;
    const values = points.flatMap((p) => [p.weight, p.max]);
    let lo = Math.min(...values);
    let hi = Math.max(...values);
    const pad = Math.max((hi - lo) * 0.12, 2.5);
    lo = Math.max(0, lo - pad);
    hi += pad;
    const raw = (hi - lo) / 4;
    const mag = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 2.5, 5, 10].find((k) => k * mag >= raw) * mag;
    lo = Math.floor(lo / step) * step;
    hi = Math.ceil(hi / step) * step;
    const t0 = points[0].date;
    const t1 = points[points.length - 1].date;
    const x = (t) => (t1 === t0 ? (left + W - right) / 2 : left + ((t - t0) / (t1 - t0)) * (W - left - right));
    const y = (v) => top + (1 - (v - lo) / (hi - lo)) * (H - top - bottom);
    let grid = '';
    for (let v = lo; v <= hi + step / 2; v += step) {
      grid += `<line x1="${left}" x2="${W - right}" y1="${y(v)}" y2="${y(v)}" class="gridline"/><text x="${left - 6}" y="${y(v) + 4}" text-anchor="end">${fmt(v, 1)}</text>`;
    }
    const short = (t) => date(t, t1 - t0 > 300 * 864e5 ? { month: 'short', year: '2-digit' } : { day: 'numeric', month: 'short' });
    const labels = t1 === t0
      ? `<text x="${x(t0)}" y="${H - 6}" text-anchor="middle">${short(t0)}</text>`
      : `<text x="${left}" y="${H - 6}">${short(t0)}</text><text x="${W - right}" y="${H - 6}" text-anchor="end">${short(t1)}</text>`;
    const line = (key, cls) => `<polyline class="${cls}" points="${points.map((p) => `${x(p.date)},${y(p[key])}`).join(' ')}"/>
      ${points.map((p) => `<circle class="${cls}" cx="${x(p.date)}" cy="${y(p[key])}" r="${points.length > 40 ? 2 : 3.5}"/>`).join('')}`;
    const sel = ui.point != null && points[ui.point] ? ui.point : points.length - 1;
    const hits = points.map((p, i) => {
      const a = i ? (x(points[i - 1].date) + x(p.date)) / 2 : 0;
      const b = i < points.length - 1 ? (x(p.date) + x(points[i + 1].date)) / 2 : W;
      return `<rect x="${a}" y="0" width="${Math.max(0, b - a)}" height="${H}" fill="transparent" data-act="point" data-n="${i}"/>`;
    }).join('');
    const p = points[sel];
    return `<section class="card chart">
      <p class="readout"><span class="muted">${date(p.date)}</span></p>
      <p class="legend"><span class="k-w">Tyngste <b>${fmt(p.weight)} kg</b></span><span class="k-m">Beregnet maks <b>${fmt(p.max, 1)} kg</b></span></p>
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Graf over tyngste vekt og beregnet maks">${grid}${labels}
        <line class="cursor" x1="${x(p.date)}" x2="${x(p.date)}" y1="${top}" y2="${H - bottom}"/>
        ${line('max', 's-max')}${line('weight', 's-weight')}${hits}</svg></section>`;
  }

  /* ---------- Visninger: Mer ---------- */


  function viewMore() {
    if (ui.more === 'exercises') return viewExercises();
    if (ui.more) {
      const t = state.templates.find((x) => x.id === ui.more.template);
      if (t) return viewTemplate(t);
      ui.more = null;
    }
    return `<header class="top"><h1>Mer</h1></header>
      <section class="card"><button class="row nav" data-act="exercises"><span>Øvelser</span><span class="muted">${state.exercises.length} ›</span></button></section>
      <section class="card"><h2>Mine økter</h2>
        ${state.templates.map((t, i) => `<div class="line"><button class="row nav" data-act="template" data-id="${t.id}"><span>${esc(t.name)}</span><span class="muted">${plural(t.items.length, 'øvelse', 'øvelser')} ›</span></button>
          <button class="icon" data-act="template-up" data-i="${i}" aria-label="Flytt opp"${i ? '' : ' disabled'}>↑</button></div>`).join('')}
        <p class="muted small">Anbefalingen følger runden Push, Pull, Legs og en pausedag.</p>
        <button class="btn ghost" data-act="new-template">+ Lag egen økt</button></section>
      <section class="card" id="backup"><h2>Sikkerhetskopi</h2>
        <p class="muted">${state.lastExport ? `Sist eksportert ${date(state.lastExport)}` : 'Aldri eksportert'}</p>
        ${needsBackup() ? '<p class="small accent">Du har nye økter som ikke er sikkerhetskopiert.</p>' : ''}
        <button class="btn primary" data-act="export">Eksporter</button>
        <label class="btn">Importer<input type="file" accept=".json,application/json,text/plain" data-input="import" hidden></label></section>
      <section class="card"><h2>Data</h2>
        <p class="muted small">Alt lagres bare på denne telefonen. Varig lagring: ${ui.persisted == null ? 'ikke støttet' : ui.persisted ? 'på' : 'ikke innvilget'}.</p>
        <button class="btn danger-text" data-act="wipe">Slett alle data</button></section>
      <p class="muted small pad center">Versjon ${APP_VERSION}<br>Øvelsestekster bygger på exercises-dataset (MIT, © 2026 Hasan Emir Yıldırım)</p>`;
  }

  function viewExercises() {
    return `<header class="top"><button class="back" data-act="back">‹ Mer</button><h1>Øvelser</h1></header>
      <button class="btn primary" data-act="exercise" data-id="">+ Ny øvelse</button>
      ${exerciseOverview(state.exercises.map((e) => ({ id: e.id, name: e.name, group: e.group, n: 0 })), 'exercise')}`;
  }

  function viewTemplate(t) {
    const field = (i, key, label, value, mode, placeholder = '') =>
      `<label><span>${label}</span><input type="text" inputmode="${mode}" data-input="t" data-i="${i}" data-k="${key}" value="${value}" placeholder="${placeholder}"></label>`;
    return `<header class="top"><button class="back" data-act="back">‹ ${ui.more.from === 'train' ? 'Tren' : 'Mer'}</button><h1>Rediger mal</h1></header>
      <label class="field"><span>Navn</span><input type="text" data-input="t-name" value="${esc(t.name)}" maxlength="60"></label>
      ${t.items.map((it, i) => {
        const e = exercise(it.exId);
        if (!e) return '';
        return `<section class="card" data-sort-item="template" data-i="${i}"><div class="sort-head"><h2>${esc(e.name)}</h2><i class="grip" data-grip aria-hidden="true">≡</i></div>
          <div class="plan">${field(i, 'sets', 'Sett', it.sets, 'numeric')}${field(i, 'repMin', 'Reps fra', it.repMin, 'numeric')}
          ${field(i, 'repMax', 'Reps til', it.repMax, 'numeric')}</div>
          <div class="tools"><button class="icon" data-act="t-move" data-i="${i}" data-d="-1" aria-label="Flytt opp"${i ? '' : ' disabled'}>↑</button>
          <button class="icon" data-act="t-move" data-i="${i}" data-d="1" aria-label="Flytt ned"${i < t.items.length - 1 ? '' : ' disabled'}>↓</button>
          <button class="btn ghost danger-text" data-act="t-remove" data-i="${i}">Fjern</button></div></section>`;
      }).join('')}
      <button class="btn" data-act="t-add">+ Legg til øvelse</button>
      <button class="btn ghost danger-text" data-act="t-delete">Slett mal</button>
      <div class="dock save-dock"><button class="btn primary" data-act="t-save">✓ Lagre økta</button></div>`;
  }

  function exerciseSheet(id) {
    const e = exercise(id) || { name: '', group: 'Bryst', step: L.DEFAULT_STEP, perHand: false, type: '' };
    openSheet(`<h2>${id ? 'Rediger øvelse' : 'Ny øvelse'}</h2>
      <label class="field"><span>Navn</span><input type="text" id="f-name" value="${esc(e.name)}" maxlength="60"></label>
      <label class="field"><span>Muskelgruppe</span><select id="f-group">${[...new Set([...Store.GROUPS, e.group])].map((g) =>
        `<option${g === e.group ? ' selected' : ''}>${esc(g)}</option>`).join('')}</select></label>
      <label class="field"><span>Type</span><select id="f-type">${e.type ? '' : '<option value="">Velg type</option>'}${Object.entries(Store.TYPES).map(([k, t]) =>
        `<option value="${k}"${k === e.type ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
      <label class="switch" id="f-hand-row"${e.type.startsWith('kroppsvekt') ? ' hidden' : ''}><input type="checkbox" id="f-hand"${e.perHand ? ' checked' : ''}> Vekt per hantel eller arm</label>
      <button class="btn primary" data-sheet="save">Lagre</button>
      ${id && canGraph(id) ? '<button class="btn" data-sheet="graph">Se graf og rekorder</button>' : ''}
      ${id ? '<button class="btn danger-text" data-sheet="delete">Slett øvelse</button>' : ''}
      <button class="btn" data-sheet="close">Avbryt</button>`, async (action) => {
      if (action === 'graph') return openGraph(id);
      if (action === 'save') {
        const name = $('#f-name').value.trim();
        if (!name) return toast('Skriv inn et navn');
        const type = $('#f-type').value;
        if (!type) return toast('Velg type');
        const bodyweight = type.startsWith('kroppsvekt');
        const values = { name, group: $('#f-group').value, step: e.step, type, bodyweight, perHand: !bodyweight && $('#f-hand').checked };
        ui.openGroups.add(values.group);
        if (id) Object.assign(exercise(id), values);
        else {
          const added = uid();
          state.exercises.push({ id: added, ...values });
          if (ui.builder) ui.builder.ids.push(added);
        }
        save();
        closeSheet();
        render();
      } else if (action === 'delete') {
        if (!(await ask(`Slette ${e.name}?`, 'Den fjernes fra malene. Gamle økter beholdes.', 'Slett øvelse', true))) return;
        state.exercises = state.exercises.filter((x) => x.id !== id);
        for (const t of state.templates) t.items = t.items.filter((i) => i.exId !== id);
        if (ui.builder) ui.builder.ids = ui.builder.ids.filter((x) => x !== id);
        save();
        render();
      }
    });
    $('#f-type').addEventListener('change', (ev) => {
      const type = ev.target.value;
      $('#f-hand-row').hidden = type.startsWith('kroppsvekt');
      if (!id) $('#f-hand').checked = type === 'manualer';
    });
  }

  /* ---------- Tegning ---------- */

  let swipe = null;
  let sorter = null;
  let peeking = false; // fingeren holdes på en muskel
  const VIEWS = { train: viewTrain, history: viewHistory, progress: viewProgress, more: viewMore };

  function render() {
    hideBubble();
    main.innerHTML = VIEWS[ui.tab]();
    ui.popped = null;
    for (const b of document.querySelectorAll('[data-tab]')) {
      const on = b.dataset.tab === ui.tab;
      b.classList.toggle('on', on);
      if (on) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    }
    $('#update').hidden = !ui.updateReady;
    if (swipe) swipe.sync();
    if (ui.builder) filterBuilder();
    fitGroups();
    Chips.sync();
  }

  const EASE = 'cubic-bezier(.22,1,.36,1)';
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  /* Myk inngang fra den siden man kommer fra. dir: 1 fra høyre, -1 fra venstre. */
  function slideIn(elements, dir) {
    if (!dir || calm.matches) return;
    for (const el of elements) {
      el.animate([{ opacity: 0, transform: `translateX(${dir * 26}px) scale(.99)` }, { opacity: 1, transform: 'none' }], { duration: 480, easing: EASE });
    }
  }

  function goTab(tab, animate = true) {
    const order = Object.keys(VIEWS);
    const dir = Math.sign(order.indexOf(tab) - order.indexOf(ui.tab));
    ui.tab = tab;
    ui.pick = null;
    ui.exId = null;
    ui.builder = null;
    ui.editing = null;
    ui.more = null;
    ui.point = null;
    render();
    scrollTo(0, 0);
    if (animate) slideIn([main], dir);
  }

  /* Tegner en fane uten å bytte til den, til sveipingen. */
  function previewTab(tab) {
    const keep = { exId: ui.exId, editing: ui.editing, more: ui.more, point: ui.point };
    Object.assign(ui, { exId: null, editing: null, more: null, point: null });
    const html = VIEWS[tab]();
    Object.assign(ui, keep);
    return html;
  }

  /* ---------- Trykk ---------- */

  const session = () => state.sessions.find((s) => s.id === ui.editing);
  const template = () => state.templates.find((t) => ui.more && t.id === ui.more.template);
  const commit = () => { save(); render(); };
  const move = (list, i, d) => { const j = i + d; if (j >= 0 && j < list.length) [list[i], list[j]] = [list[j], list[i]]; };

  const actions = {
    start: (d) => startWorkout(d.id),
    toggle: (d) => toggleSet(+d.i, +d.j),
    'add-set': (d) => {
      const item = state.active.items[+d.i];
      const prev = item.sets[item.sets.length - 1] || { w: item.bodyweight ? 0 : null, r: item.repMin };
      item.sets.push({ w: prev.w, r: null, done: false });
      commit();
    },
    'set-menu': (d) => {
      const item = state.active.items[+d.i];
      openSheet(`<h2>Sett ${+d.j + 1} – ${esc(exName(item))}</h2><button class="btn danger-text" data-sheet="remove">Fjern settet</button><button class="btn" data-sheet="close">Avbryt</button>`,
        () => { item.sets.splice(+d.j, 1); closeSheet(); commit(); });
    },
    'item-menu': (d) => {
      const i = +d.i;
      const items = state.active.items;
      const item = items[i];
      openSheet(`<h2>${esc(exName(item))}</h2>
        ${i > 0 ? '<button class="btn" data-sheet="up">Flytt opp</button>' : ''}
        ${i < items.length - 1 ? '<button class="btn" data-sheet="down">Flytt ned</button>' : ''}
        <button class="btn" data-sheet="skip">${item.skipped ? 'Ta med likevel' : 'Hopp over i dag'}</button>
        <button class="btn danger-text" data-sheet="remove">Fjern fra økta</button>
        <p class="muted small">Malen endres ikke.</p>
        <button class="btn" data-sheet="close">Avbryt</button>`, async (action) => {
        if (action === 'remove' && item.sets.some((s) => s.done)
          && !(await ask('Fjerne øvelsen?', 'De fullførte settene slettes fra økta.', 'Fjern', true))) return;
        if (action === 'up') move(items, i, -1);
        if (action === 'down') move(items, i, 1);
        if (action === 'skip') item.skipped = !item.skipped;
        if (action === 'remove') items.splice(i, 1);
        closeSheet();
        commit();
      });
    },
    muscle: (d) => muscleSheet(d.g),
    goal: (d) => goalSheet(d.id),
    'new-goal': () => goalForm(),
    radar: (d) => { ui.radar = d.m; render(); },
    'open-group': (d) => {
      if (ui.openGroups.has(d.g)) ui.openGroups.delete(d.g);
      else ui.openGroups.add(d.g);
      applyFilter();
    },
    filter: (d) => {
      const chips = [...main.querySelectorAll('.filters .chip')];
      const from = chips.findIndex((c) => c.classList.contains('on'));
      for (const c of chips) c.classList.toggle('on', c.dataset.g === d.g);
      if (!d.g) ui.openGroups.clear(); // «Alle» folder sammen alle kategoriene
      applyFilter();
      Chips.sync();
      // Øvelsene glir inn fra samme side som merket kommer.
      const dir = Math.sign(chips.findIndex((c) => c.dataset.g === d.g) - from);
      slideIn([...main.querySelectorAll('.muscle-section')].filter((s) => !s.hidden).slice(0, 3), dir);
    },
    'open-exercise': (d) => { ui.exId = d.id; ui.point = null; render(); scrollTo(0, 0); },
    'close-exercise': () => { ui.exId = null; render(); scrollTo(0, 0); },
    'exercise-info': (d) => infoSheet(d.id),
    'save-profile': () => {
      const bodyweight = L.parseNum($('#p-weight').value);
      if (bodyweight == null || bodyweight < 30 || bodyweight > 300) return toast('Skriv inn kroppsvekt mellom 30 og 300 kg');
      state.profile = { bodyweight, sex: $('#p-sex').value };
      closeSheet();
      commit();
    },
    'edit-profile': () => openSheet(`<h2>Kroppsvekt</h2>${profileForm().replace('data-act="save-profile"', 'data-sheet="save"')}<button class="btn" data-sheet="close">Avbryt</button>`,
      () => actions['save-profile']()),

    'new-workout': () => { ui.builder = { name: '', ids: [], group: '', from: ui.tab }; ui.tab = 'train'; render(); scrollTo(0, 0); },
    'builder-cancel': () => { ui.tab = ui.builder.from; ui.builder = null; render(); scrollTo(0, 0); },
    'builder-group': (d) => {
      const chips = [...main.querySelectorAll('.filters .chip')];
      const from = chips.findIndex((c) => c.classList.contains('on'));
      ui.builder.group = d.g;
      for (const c of chips) c.classList.toggle('on', c.dataset.g === d.g);
      filterBuilder();
      Chips.sync();
      slideIn([$('.group-list', main)], Math.sign(chips.findIndex((c) => c.dataset.g === d.g) - from));
    },
    'builder-toggle': (d) => {
      const { ids } = ui.builder;
      const i = ids.indexOf(d.id);
      if (i < 0) ids.push(d.id);
      else ids.splice(i, 1);
      // Hold øvelsen man trykket på i ro når lista over vokser.
      const spot = () => $(`.pick[data-id="${d.id}"]`);
      const before = spot() && spot().getBoundingClientRect().top;
      render();
      if (before != null && spot()) scrollBy(0, spot().getBoundingClientRect().top - before);
    },
    'builder-up': (d) => { move(ui.builder.ids, +d.i, -1); render(); },
    pick: (d) => {
      ui.pick = ui.pick === d.id ? null : d.id;
      const y = scrollY;
      render();
      scrollTo(0, y);
    },
    swap: (d) => {
      const item = state.active.items[+d.i];
      if (item.exId === d.id) return;
      if (item.sets.some((x) => x.done)) return toast('Fjern haken på settene før du bytter');
      const sets = item.sets.length;
      state.active.items[+d.i] = makeItem(exercise(d.id), { sets, repMin: item.repMin, repMax: item.repMax, step: null });
      save();
      render();
    },
    'builder-save': () => {
      const { from } = ui.builder;
      const t = saveBuilder();
      if (!t) return;
      ui.tab = from;
      render();
      scrollTo(0, 0);
      savedToast(t);
    },
    't-save': () => {
      const t = template();
      save();
      actions.back();
      savedToast(t);
    },
    'builder-start': () => { const t = saveBuilder(); if (t) startWorkout(t.id); },
    'edit-template': (d) => { ui.more = { template: d.id, from: ui.tab }; ui.tab = 'more'; render(); scrollTo(0, 0); },

    info: (d) => { const item = state.active.items[+d.i]; infoSheet(item.exId, item.name); },
    unskip: (d) => { state.active.items[+d.i].skipped = false; commit(); },
    decline: (d) => {
      const item = state.active.items[+d.i];
      item.declined = !item.declined;
      const sug = suggestionFor(item);
      const source = item.declined ? sug.keep : sug.sets;
      item.sets.forEach((s, j) => {
        if (s.done) return;
        const v = source[Math.min(j, source.length - 1)];
        s.w = v.w;
      });
      commit();
    },
    'add-exercise': () => pickExercise((ex) => {
      state.active.items.push(makeItem(ex, { sets: 2, repMin: 8, repMax: 12, step: null }));
      commit();
    }),
    finish: () => finishWorkout(),
    discard: async () => { if (await ask('Forkaste økta?', 'Alt du har logget i denne økta slettes.', 'Forkast økt', true)) discard(); },
    'close-summary': () => { ui.summary = null; render(); scrollTo(0, 0); },
    'goto-backup': () => { ui.tab = 'more'; ui.more = null; render(); $('#backup').scrollIntoView({ block: 'center' }); },

    month: (d) => { ui.month = new Date(ui.month.getFullYear(), ui.month.getMonth() + +d.d, 1); ui.day = null; render(); },
    day: (d) => { ui.day = d.key; render(); },
    edit: (d) => { ui.editing = d.id; render(); scrollTo(0, 0); },
    'edit-done': () => { ui.editing = null; render(); scrollTo(0, 0); },
    'delete-session': async (d) => {
      const s = state.sessions.find((x) => x.id === d.id);
      if (!(await ask('Slette økta?', `${s.name} ${date(s.start)} slettes for godt.`, 'Slett økt', true))) return;
      state.sessions = state.sessions.filter((x) => x !== s);
      commit();
    },
    'h-add': (d) => {
      const sets = session().items[+d.i].sets;
      sets.push({ ...(sets[sets.length - 1] || { w: 0, r: 8 }) });
      commit();
    },
    'h-remove': async (d) => {
      const s = session();
      if (L.setCount(s) === 1) return toast('Siste sett. Slett heller hele økta.');
      if (!(await ask('Slette settet?', 'Settet fjernes fra økta.', 'Slett sett', true))) return;
      s.items[+d.i].sets.splice(+d.j, 1);
      s.items = s.items.filter((it) => it.sets.length);
      commit();
    },
    'h-add-exercise': () => pickExercise((ex) => {
      session().items.push({ exId: ex.id, name: ex.name, perHand: ex.perHand, sets: [{ w: 0, r: 8 }] });
      commit();
    }),

    period: (d) => { ui.period = d.p; ui.point = null; render(); },
    point: (d) => { ui.point = +d.n; render(); },

    exercises: () => { ui.more = 'exercises'; render(); scrollTo(0, 0); },
    exercise: (d) => exerciseSheet(d.id),
    template: (d) => { ui.more = { template: d.id }; render(); scrollTo(0, 0); },
    'template-up': (d) => { move(state.templates, +d.i, -1); commit(); },
    'new-template': () => actions['new-workout'](),
    back: () => { ui.tab = ui.more?.from || ui.tab; ui.more = null; render(); scrollTo(0, 0); },
    't-move': (d) => { move(template().items, +d.i, +d.d); commit(); },
    't-remove': (d) => { template().items.splice(+d.i, 1); commit(); },
    't-add': () => pickExercise((ex) => { template().items.push({ exId: ex.id, sets: 2, repMin: 8, repMax: 12, step: null }); commit(); }),
    't-delete': async () => {
      const t = template();
      if (!(await ask(`Slette ${t.name}?`, 'Malen slettes. Gamle økter beholdes.', 'Slett mal', true))) return;
      state.templates = state.templates.filter((x) => x !== t);
      ui.more = null;
      commit();
    },
    export: () => exportData(),
    wipe: async () => {
      if (!(await ask('Slette alle data?', 'Økter, øvelser og maler slettes for godt, og startinnholdet legges inn på nytt. Ta en sikkerhetskopi først.', 'Slett alt', true))) return;
      state = Store.seed();
        ui.exId = null;
      commit();
    },
  };

  main.addEventListener('click', (ev) => {
    const el = ev.target.closest('[data-act]');
    if (el && !el.disabled) actions[el.dataset.act](el.dataset);
  });

  /*
   * Musepeker uten trykk: en muskelgruppe låses når pekeren har ligget på den i et halvt sekund, og blir stående til en annen holdes eller trykkes. Klikk virker straks.
   */
  const DWELL_MS = 500;
  let dwell = null;
  let dwellTimer = 0;

  function stopDwell() {
    clearTimeout(dwellTimer);
    if (dwell) dwell.classList.remove('dwell');
    dwell = null;
  }

  document.addEventListener('pointermove', (ev) => {
    if (ev.pointerType !== 'mouse' || ev.buttons) return;
    const chip = ev.target.closest(Chips.selector);
    Chips.hover(chip);
    if (chip === dwell) return;
    stopDwell();
    if (!chip || chip.classList.contains('on')) return;
    dwell = chip;
    chip.classList.add('dwell');
    dwellTimer = setTimeout(() => {
      const el = dwell;
      stopDwell();
      if (el.isConnected && el.matches(':hover')) el.click(); // siden kan være rullet unna i mellomtiden
    }, DWELL_MS);
  });
  document.documentElement.addEventListener('pointerleave', () => { stopDwell(); Chips.hover(null); });
  document.addEventListener('pointerdown', stopDwell);

  /* Glassboble som glir etter pekeren over musklene på figuren. Klikk åpner detaljene som før. */
  let bubble = null;
  let hovered = '';
  let hideTimer = 0;

  /* Et lite pusterom, så boblen kan gli videre over gapet mellom to muskler. */
  function hideSoon() {
    if (bubble && !hideTimer) hideTimer = setTimeout(hideBubble, 180);
  }

  function hideBubble() {
    clearTimeout(hideTimer);
    hideTimer = 0;
    if (bubble) bubble.remove();
    bubble = null;
    hovered = '';
    for (const p of document.querySelectorAll('.muscle.hover')) p.classList.remove('hover');
    for (const el of document.querySelectorAll('.radar .active')) el.classList.remove('active');
  }

  function bubbleText(group) {
    const level = Levels.forGroup(state.sessions, group, state.profile);
    const week = thisWeek()[group];
    return `<b>${esc(group)}</b><span>${level ? `${Levels.NAMES[level.level]} · ` : ''}${week ? `${plural(week.sets, 'sett', 'sett')} denne uka` : 'ikke trent denne uka'}</span>`;
  }

  const BUBBLE_TARGET = 'svg [data-act="muscle"], svg [data-radar]';

  function showBubble(target, ev) {
    clearTimeout(hideTimer);
    hideTimer = 0;
    const group = target.dataset.g;
    const axis = target.dataset.radar;
    const key = axis == null ? group : `radar:${axis}`;
    const fresh = !bubble;
    if (fresh) {
      bubble = document.createElement('div');
      bubble.className = 'muscle-bubble';
      bubble.setAttribute('aria-hidden', 'true');
      document.body.appendChild(bubble);
    }
    if (key !== hovered) {
      hovered = key;
      bubble.innerHTML = axis == null ? bubbleText(group) : ui.radarTips[axis];
      for (const p of document.querySelectorAll('main .muscle')) p.classList.toggle('hover', p.dataset.g === group);
      for (const el of document.querySelectorAll('main .radar [data-radar], main .radar [data-axis]')) {
        el.classList.toggle('active', (el.dataset.radar ?? el.dataset.axis) === axis);
      }
    }
    const half = bubble.offsetWidth / 2;
    const x = Math.max(half + 8, Math.min(document.documentElement.clientWidth - half - 8, ev.clientX));
    if (fresh) bubble.style.transition = 'none';
    bubble.style.transform = `translate(${x - half}px, ${ev.pageY - bubble.offsetHeight - 16}px)`;
    if (fresh) { void bubble.offsetWidth; bubble.style.transition = ''; }
  }

  document.addEventListener('pointermove', (ev) => {
    if (ev.pointerType !== 'mouse') return;
    const target = ev.target.closest(BUBBLE_TARGET);
    if (target) showBubble(target, ev);
    else hideSoon();
  });
  // Trykk på grafen viser tallene. Trykk utenfor lukker boblen.
  document.addEventListener('click', (ev) => {
    const target = ev.target.closest('svg [data-radar]');
    if (target) showBubble(target, ev);
    else if (hovered.startsWith('radar:')) hideBubble();
  });

  /*
   * Finger: hold på en muskel eller i grafen for å se boblen, og dra videre for å se de andre. Den forsvinner når man slipper.
   * Et kort trykk åpner detaljene som før.
   */
  const PEEK_MS = 180;
  let press = null;
  let swallowClick = false;

  function endPress() {
    if (!press) return;
    clearTimeout(press.timer);
    if (peeking) {
      peeking = false;
      hideBubble();
      // Slippet etter et hold skal ikke også åpne detaljene.
      swallowClick = true;
      setTimeout(() => { swallowClick = false; }, 400);
    }
    press = null;
  }

  // Boblen legges godt over fingeren, ellers står fingeren foran den.
  const peekAt = (target, x, y) => showBubble(target, { clientX: x, pageY: y + scrollY - 34 });

  /*
   * Gruppen i grafen regnes ut fra vinkelen rundt midten, ikke fra hva fingeren treffer.
   * Man må et stykke forbi skillet før den bytter, og helt inne i midten bytter den ikke,
   * så den ikke hopper fram og tilbake.
   */
  function radarUnder(x, y) {
    const svg = document.querySelector('main svg.radar');
    if (!svg) return null;
    const m = svg.getScreenCTM();
    const dx = (x - m.e) / m.a - 170;
    const dy = (y - m.f) / m.d - 125;
    let axis = +hovered.slice(6);
    const at = (Math.atan2(dy, dx) + Math.PI / 2) / (Math.PI / 4);
    const off = ((at - axis) % 8 + 12) % 8 - 4;
    if (Math.hypot(dx, dy) > 20 && Math.abs(off) > 0.68) axis = (Math.round(at) % 8 + 8) % 8;
    return svg.querySelector(`[data-radar="${axis}"]`);
  }

  document.addEventListener('pointerdown', (ev) => {
    swallowClick = false;
    if (ev.pointerType === 'mouse') return;
    endPress();
    const target = ev.target.closest(BUBBLE_TARGET);
    if (!target) return;
    press = { id: ev.pointerId, x: ev.clientX, y: ev.clientY };
    press.timer = setTimeout(() => {
      if (!target.isConnected) return;
      peeking = true;
      peekAt(target, press.x, press.y);
      // I grafen følger boblen fingeren direkte. Gli og uskarphet får den til å hakke her.
      if (target.dataset.radar != null) bubble.classList.add('direct');
    }, PEEK_MS);
  });
  document.addEventListener('pointermove', (ev) => {
    if (!press || ev.pointerId !== press.id) return;
    if (!peeking) {
      if (Math.hypot(ev.clientX - press.x, ev.clientY - press.y) > 10) endPress(); // vanlig rulling eller sveip
      return;
    }
    // Berøringen «eier» elementet den startet på, så vi må spørre hva som ligger under fingeren nå.
    const under = hovered.startsWith('radar:') ? radarUnder(ev.clientX, ev.clientY)
      : document.elementFromPoint(ev.clientX, ev.clientY)?.closest(BUBBLE_TARGET);
    if (under) peekAt(under, ev.clientX, ev.clientY);
  });
  document.addEventListener('pointerup', endPress);
  document.addEventListener('pointercancel', endPress);
  document.addEventListener('touchmove', (ev) => { if (peeking && ev.cancelable) ev.preventDefault(); }, { passive: false });
  document.addEventListener('contextmenu', (ev) => { if (press) ev.preventDefault(); });
  document.addEventListener('click', (ev) => {
    if (!swallowClick) return;
    swallowClick = false;
    ev.stopPropagation();
    ev.preventDefault();
  }, true);

  // Musa ute av vinduet, eller siden rullet unna: boblen skal ikke bli hengende.
  document.documentElement.addEventListener('pointerleave', (ev) => { if (ev.pointerType === 'mouse') hideBubble(); });
  addEventListener('scroll', hideBubble, { passive: true });

  $('#tabs').addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-tab]');
    if (!b) return;
    goTab(b.dataset.tab);
  });

  /* ---------- Skriving: lagres for hvert tastetrykk ---------- */

  main.addEventListener('input', (ev) => {
    const el = ev.target;
    const { input, i, j, k } = el.dataset;
    if (input === 'search') return applyFilter();
    const n = L.parseNum(el.value);
    const whole = n != null && Number.isInteger(n) && n <= 999 ? n : null;
    if (input === 'w' || input === 'r') {
      // Et fullført sett må alltid ha gyldig vekt og reps.
      const set = state.active.items[+i].sets[+j];
      const value = input === 'w' ? n : whole;
      if (set.done && (value == null || (input === 'r' && value < 1))) return;
      set[input] = value;
    }
    else if (input === 'hw') { if (n == null) return; session().items[+i].sets[+j].w = n; }
    else if (input === 'hr') { if (whole == null) return; session().items[+i].sets[+j].r = whole; }
    else if (input === 'b-name') { ui.builder.name = el.value; return; }
    else if (input === 'b-search') { ui.builder.query = el.value; return filterBuilder(); }
    else if (input === 't-name') template().name = el.value.trim() || 'Uten navn';
    else if (input === 't') {
      const item = template().items[+i];
      if (whole == null || whole < 1 || (k === 'sets' && whole > 20)) return;
      item[k] = whole;
    } else return;
    save();
  });

  let before = null;
  main.addEventListener('focusin', (ev) => {
    const el = ev.target;
    if (el.dataset.input === 'w') before = state.active.items[+el.dataset.i].sets[+el.dataset.j].w;
    if (el.matches('input[inputmode]')) el.select();
  });

  main.addEventListener('change', (ev) => {
    const el = ev.target;
    const { input, i, j, k } = el.dataset;
    if (input === 'import') { if (el.files[0]) importFile(el.files[0]); el.value = ''; }
    else if (input === 'w') {
      // Ny vekt følger med til senere sett som hadde samme vekt.
      const sets = state.active.items[+i].sets;
      const value = sets[+j].w;
      sets.forEach((s, x) => {
        if (x <= +j || s.done || s.w !== before) return;
        s.w = value;
        const other = $(`[data-input="w"][data-i="${i}"][data-j="${x}"]`);
        if (other) other.value = fmt(value);
      });
      before = value;
      el.value = fmt(value);
      save();
    } else if (input === 'r') {
      const set = state.active.items[+i].sets[+j];
      el.value = set.r == null ? '' : set.r;
    } else if (input === 'hw' || input === 'hr') {
      const set = session().items[+i].sets[+j];
      el.value = input === 'hw' ? fmt(set.w) : set.r;
    } else if (input === 't') {
      const item = template().items[+i];
      if (item.repMax < item.repMin) {
        if (k === 'repMin') item.repMax = item.repMin;
        else item.repMin = item.repMax;
        save();
      }
      render();
    }
  });

  /* ---------- Oppstart ---------- */

  render();
  sorter = Sortable((list, from, to) => {
    const items = list === 'builder' ? ui.builder.ids : template().items;
    items.splice(to, 0, items.splice(from, 1)[0]);
    if (list === 'builder') render();
    else commit();
  });
  // Ikke sveip bort fra en økt som er under bygging; da ville den forsvinne.
  swipe = Swipe({ tabs: Object.keys(VIEWS), current: () => ui.tab, canSwipe: () => !ui.builder && $('#sheet').hidden && !sorter.active() && !peeking, preview: previewTab, go: goTab });
  if (loadError) toast('Lagrede data kunne ikke leses. En kopi er tatt vare på. Importer en sikkerhetskopi under Mer.', 'warn');

  if (navigator.storage && navigator.storage.persist) {
    navigator.storage.persist().then((ok) => { ui.persisted = ok; if (ui.tab === 'more' && !ui.more) render(); }).catch(() => {});
  }

  // To faner: les inn det den andre har lagret.
  addEventListener('storage', (ev) => {
    if (ev.key !== Store.KEY) return;
    state = Store.load(localStorage).state;
    render();
  });

  if ('serviceWorker' in navigator) {
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController) return;
      ui.updateReady = true;
      $('#update').hidden = false;
    });
    navigator.serviceWorker.register('sw.js').then((reg) => {
      document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
    }).catch(() => {});
    $('#update').addEventListener('click', () => location.reload());
  }
})();
