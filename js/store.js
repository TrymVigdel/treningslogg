/* Startinnhold, lagring i localStorage og kontroll av sikkerhetskopier. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Store = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* Prefiks, fordi alle sider på samme github.io-adresse deler localStorage. */
  const KEY = 'treningslogg.v1';
  const APP = 'treningslogg';
  const VERSION = 1;
  const GROUPS = ['Bryst', 'Rygg', 'Skuldre', 'Biceps', 'Triceps', 'Lår', 'Bakside lår', 'Sete', 'Legger', 'Mage', 'Annet'];

  /* Hva øvelsen gjøres med. «kroppsvekt» har ikke kg-felt, «kroppsvekt-vekt» lar deg legge på ekstra vekt. */
  const TYPES = { maskin: 'Maskin', stang: 'Stang', manualer: 'Manualer', kabel: 'Kabel', kroppsvekt: 'Kroppsvekt', 'kroppsvekt-vekt': 'Kroppsvekt med vekt' };
  const SEED_TYPES = {
    stang: ['benkpress', 'incline-benkpress', 'skulderpress', 'preacher-curl', 'jm-press', 'kneboy', 'frontboy', 'markloft', 'rumensk-markloft', 'hip-thrust'],
    maskin: ['incline-smith', 'pec-deck', 'rear-delt-fly', 'beinpress', 'hacksquat', 'utspark', 'larcurl', 'sittende-larcurl', 'tahev'],
    manualer: ['incline-manualer', 'bicepscurl', 'bulgarsk-utfall'],
    kabel: ['sidehev', 'hammercurl', 'close-grip-row', 'wide-grip-row', 'nedtrekk', 'sittende-roing', 'face-pull', 'pushdown', 'pushdown-en-hand'],
    kroppsvekt: ['pushups', 'situps', 'hengende-beinhev'],
    'kroppsvekt-vekt': ['pullups', 'chins', 'dips'],
  };
  const seedType = (exId) => Object.keys(SEED_TYPES).find((t) => SEED_TYPES[t].includes(exId));
  const isBody = (type) => type.startsWith('kroppsvekt');

  /* Eldre data har bare avkryssingen «kroppsvekt». Finn typen ut fra den og startlista. */
  function typeOf(e) {
    if (Object.prototype.hasOwnProperty.call(TYPES, e.type)) return e.type;
    const known = seedType(e.id);
    if (known && isBody(known) === !!e.bodyweight) return known;
    if (e.bodyweight) return 'kroppsvekt-vekt';
    return e.perHand ? 'manualer' : 'maskin';
  }

  // [id, navn, muskelgruppe, per hantel/arm]
  const SEED_EXERCISES = [
    ['benkpress', 'Benkpress', 'Bryst'],
    ['incline-smith', 'Incline press, Smith', 'Bryst'],
    ['incline-manualer', 'Incline press, manualer', 'Bryst', true],
    ['pec-deck', 'Pec deck', 'Bryst'],
    ['pullups', 'Pull-ups', 'Rygg'],
    ['close-grip-row', 'Close grip roing', 'Rygg'],
    ['wide-grip-row', 'Wide grip roing', 'Rygg'],
    ['skulderpress', 'Skulderpress', 'Skuldre'],
    ['sidehev', 'Sidehev (lateral raise)', 'Skuldre', true],
    ['rear-delt-fly', 'Rear delt fly', 'Skuldre'],
    ['preacher-curl', 'Preacher curl', 'Biceps'],
    ['hammercurl', 'Hammercurl', 'Biceps', true],
    ['pushdown', 'Triceps pushdown', 'Triceps'],
    ['pushdown-en-hand', 'Triceps pushdown, én hånd', 'Triceps', true],
    ['jm-press', 'JM press', 'Triceps'],
    ['kneboy', 'Knebøy', 'Lår'],
    ['frontboy', 'Frontbøy', 'Lår'],
    ['beinpress', 'Beinpress', 'Lår'],
    ['hacksquat', 'Hack squat', 'Lår'],
    ['bulgarsk-utfall', 'Bulgarsk utfall', 'Lår', true],
    ['utspark', 'Utspark (leg extension)', 'Lår'],
    ['markloft', 'Markløft', 'Bakside lår'],
    ['rumensk-markloft', 'Rumensk markløft', 'Bakside lår'],
    ['larcurl', 'Lårcurl', 'Bakside lår'],
    ['sittende-larcurl', 'Sittende lårcurl', 'Bakside lår'],
    ['hip-thrust', 'Hip thrust', 'Sete'],
    ['tahev', 'Tåhev', 'Legger'],
    ['situps', 'Sit-ups', 'Mage'],
    ['hengende-beinhev', 'Hengende beinhev', 'Mage'],
  ];

  // Øvelsene som kom i startinnhold nr. 2. Legges til én gang hos dem som har nr. 1.
  const SEED_REV = 11;
  // Startøvelser for push og pull som ikke inngår i øktene. Tas bort hvis ingen økt bruker dem.
  const DROPPED_IN_8 = ['pushups', 'nedtrekk', 'sittende-roing', 'chins', 'face-pull', 'bicepscurl', 'dips'];
  // Øvelser man velger mellom under en økt: økta har én av dem, og man kan bytte til den andre.
  const PAIRS = [['incline-smith', 'incline-manualer'], ['pushdown', 'pushdown-en-hand']];
  // Teksten på valgknappene.
  const VARIANTS = { 'incline-smith': 'Smith', 'incline-manualer': 'Manualer', pushdown: 'Begge hender', 'pushdown-en-hand': 'Én hånd' };
  const variants = (exId) => (PAIRS.find((p) => p.includes(exId)) || []).map((x) => ({ id: x, label: VARIANTS[x] }));
  const partner = (exId) => { const pair = PAIRS.find((p) => p.includes(exId)); return pair ? pair.find((x) => x !== exId) : null; };
  const ADDED_IN_2 = ['incline-benkpress', 'pec-deck', 'pullups', 'close-grip-row', 'wide-grip-row', 'preacher-curl',
    'pushdown-en-hand', 'jm-press', 'frontboy', 'hacksquat', 'bulgarsk-utfall', 'sittende-larcurl'];

  const SEED_TEMPLATES = [
    ['push', 'Push', ['benkpress', 'incline-smith', 'pec-deck', 'skulderpress', 'sidehev', 'jm-press', 'pushdown']],
    ['pull', 'Pull', ['pullups', 'close-grip-row', 'wide-grip-row', 'rear-delt-fly', 'preacher-curl', 'hammercurl']],
    ['bein', 'Legs', ['kneboy', 'markloft', 'beinpress', 'utspark', 'larcurl', 'tahev']],
  ];

  const seedExercise = ([id, name, group, perHand]) => ({
    id, name, group, step: 5, perHand: !!perHand, type: seedType(id), bodyweight: isBody(seedType(id)),
  });

  function seed() {
    return {
      seedRev: SEED_REV,
      exercises: SEED_EXERCISES.map(seedExercise),
      templates: SEED_TEMPLATES.map(([id, name, list]) => ({
        id, name, items: list.map((exId) => ({ exId, sets: 2, repMin: 8, repMax: 12, step: null })),
      })),
      sessions: [],
      active: null,
      lastExport: null,
      profile: null,
      goals: [],
    };
  }

  /* Oppgraderer lagrede data én gang, uten å røre økter. */
  function upgrade(state) {
    if (state.seedRev >= SEED_REV) return false;
    if (state.seedRev < 2) {
      for (const row of SEED_EXERCISES) {
        if (ADDED_IN_2.includes(row[0]) && !state.exercises.some((e) => e.id === row[0])) state.exercises.push(seedExercise(row));
      }
    }
    // Nr. 3: to sett er standard. Maler med tre sett får to.
    if (state.seedRev < 3) for (const t of state.templates) for (const i of t.items) if (i.sets === 3) i.sets = 2;
    // Nr. 4: rear delt fly inn, skrå hantelpress ut. Gamle økter beholder navnet sitt.
    // Nr. 5: rear delt fly inn i Pull, foran curlene.
    if (state.seedRev < 5) addFly(state);
    // Nr. 7: hammercurl og sidehev gjøres i kabel.
    for (const e of state.exercises) if (e.id === 'hammercurl' || e.id === 'sidehev') e.type = 'kabel';
    // Nr. 6: hver øvelse har en type. Pull-ups skal finnes, med mulighet for ekstra vekt.
    for (const e of state.exercises) { e.type = typeOf(e); e.bodyweight = isBody(e.type); }
    if (state.seedRev < 6) addPullups(state);
    if (state.seedRev < 8) tidyPushPull(state);
    // Nr. 9: eksempeluka er borte, også der den var lagt inn.
    state.sessions = state.sessions.filter((s) => !s.id.startsWith('eks-'));
    // Nr. 10: Bein heter Legs. Navn man har valgt selv beholdes. Id-en er uendret.
    for (const t of state.templates) if (t.id === 'bein' && t.name === 'Bein') t.name = 'Legs';
    for (const s of [...state.sessions, state.active]) if (s && s.templateId === 'bein' && s.name === 'Bein') s.name = 'Legs';
    if (state.seedRev < 11) splitIncline(state);
    state.seedRev = SEED_REV;
    return true;
  }

  /* Nr. 11: incline gjøres i Smith eller med manualer. Den gamle øvelsen blir bare hvis noe viser til den. */
  function splitIncline(state) {
    for (const exId of ['incline-smith', 'incline-manualer']) {
      if (!state.exercises.some((e) => e.id === exId)) state.exercises.push(seedExercise(SEED_EXERCISES.find((row) => row[0] === exId)));
    }
    for (const t of state.templates) {
      const has = t.items.some((i) => i.exId === 'incline-smith' || i.exId === 'incline-manualer');
      t.items = t.items.filter((i) => !(has && i.exId === 'incline-benkpress'));
      for (const i of t.items) if (i.exId === 'incline-benkpress') i.exId = 'incline-smith';
    }
    const items = [...state.sessions, state.active].flatMap((s) => (s ? s.items : []));
    if (![...items, ...state.goals].some((x) => x.exId === 'incline-benkpress')) {
      state.exercises = state.exercises.filter((e) => e.id !== 'incline-benkpress');
    }
  }

  function addPullups(state) {
    let pullups = state.exercises.find((e) => e.id === 'pullups');
    if (!pullups) state.exercises.push(pullups = seedExercise(SEED_EXERCISES.find((row) => row[0] === 'pullups')));
    pullups.type = 'kroppsvekt-vekt';
    pullups.bodyweight = true;
    const back = state.templates.find((t) => t.id === 'pull');
    if (back && !back.items.some((i) => i.exId === 'pullups')) back.items.unshift({ exId: 'pullups', sets: 2, repMin: 8, repMax: 12, step: null });
  }

  function tidyPushPull(state) {
    for (const t of state.templates) {
      for (const [first, second] of PAIRS) {
        if (t.items.some((i) => i.exId === first)) t.items = t.items.filter((i) => i.exId !== second);
      }
    }
    const used = new Set(state.templates.flatMap((t) => t.items.map((i) => i.exId)));
    state.exercises = state.exercises.filter((e) => !DROPPED_IN_8.includes(e.id) || used.has(e.id));
  }

  function addFly(state) {
    const fly = SEED_EXERCISES.find((row) => row[0] === 'rear-delt-fly');
    if (!state.exercises.some((e) => e.id === fly[0])) state.exercises.push(seedExercise(fly));
    state.exercises = state.exercises.filter((e) => e.id !== 'skra-hantelpress');
    for (const t of state.templates) t.items = t.items.filter((i) => i.exId !== 'skra-hantelpress');
    const pull = state.templates.find((t) => t.id === 'pull');
    if (pull && !pull.items.some((i) => i.exId === fly[0])) {
      const at = pull.items.findIndex((i) => i.exId === 'preacher-curl');
      pull.items.splice(at < 0 ? pull.items.length : at, 0, { exId: fly[0], sets: 2, repMin: 8, repMax: 12, step: null });
    }
  }

  /* ---------- Kontroll: bygger en ren kopi, eller kaster feil ---------- */

  function fail(msg) { throw new Error(msg); }
  const obj = (v, what) => (v && typeof v === 'object' && !Array.isArray(v) ? v : fail(`Ugyldig ${what}`));
  const arr = (v, what) => (Array.isArray(v) ? v : fail(`Mangler liste: ${what}`));
  const str = (v, what) => (typeof v === 'string' && v.length <= 200 ? v : fail(`Ugyldig tekst: ${what}`));
  const id = (v) => (typeof v === 'string' && /^[\w-]{1,80}$/.test(v) ? v : fail('Ugyldig id'));
  const num = (v, what) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : fail(`Ugyldig tall: ${what}`));
  const int = (v, what, min, max) => (Number.isInteger(v) && v >= min && v <= max ? v : fail(`Ugyldig tall: ${what}`));
  const optNum = (v, what) => (v == null ? null : num(v, what));

  function cleanProfile(p) {
    const bodyweight = num(obj(p, 'profil').bodyweight, 'kroppsvekt');
    if (bodyweight < 30 || bodyweight > 300) fail('Ugyldig tall: kroppsvekt');
    return { bodyweight, sex: p.sex === 'k' ? 'k' : 'm' };
  }

  function cleanGoal(g) {
    obj(g, 'mål');
    const type = g.type === 'reps' ? 'reps' : 'lift';
    return {
      id: id(g.id), type, exId: id(g.exId), name: str(g.name, 'øvelsesnavn'),
      weight: num(g.weight, 'vekt'), reps: int(g.reps, 'reps', 1, 999),
      deadline: optNum(g.deadline, 'frist'), created: num(g.created, 'tidspunkt'), start: num(g.start, 'startverdi'),
    };
  }

  function cleanPlan(p) {
    return { sets: int(p.sets, 'sett', 1, 20), repMin: int(p.repMin, 'reps', 1, 999), repMax: int(p.repMax, 'reps', 1, 999) };
  }

  function cleanSession(s, active) {
    obj(s, 'økt');
    const out = {
      id: id(s.id),
      templateId: s.templateId == null ? null : id(s.templateId),
      name: str(s.name, 'øktnavn'),
      start: num(s.start, 'tidspunkt'),
      items: arr(s.items, 'øvelser i økt').map((it) => {
        obj(it, 'øvelse i økt');
        const base = { exId: id(it.exId), name: str(it.name, 'øvelsesnavn'), perHand: !!it.perHand };
        if (!active) {
          base.sets = arr(it.sets, 'sett').map((x) => ({ w: num(x.w, 'vekt'), r: int(x.r, 'reps', 0, 999) }));
          return base;
        }
        const plan = cleanPlan({ sets: it.planSets, repMin: it.repMin, repMax: it.repMax });
        return Object.assign(base, {
          planSets: plan.sets,
          repMin: plan.repMin,
          repMax: plan.repMax,
          step: num(it.step, 'vekttrinn'),
          bodyweight: !!it.bodyweight,
          skipped: !!it.skipped,
          declined: !!it.declined,
          sets: arr(it.sets, 'sett').map((x) => ({
            w: optNum(x.w, 'vekt'),
            r: x.r == null ? null : int(x.r, 'reps', 0, 999),
            done: !!x.done,
          })),
        });
      }),
    };
    if (!active) out.end = num(s.end, 'tidspunkt');
    return out;
  }

  function clean(data) {
    obj(data, 'data');
    return {
      seedRev: data.seedRev == null ? 1 : int(data.seedRev, 'versjon', 1, 1000),
      exercises: arr(data.exercises, 'øvelser').map((e) => ({
        id: id(obj(e, 'øvelse').id),
        name: str(e.name, 'øvelsesnavn'),
        group: str(e.group, 'muskelgruppe'),
        step: num(e.step, 'vekttrinn'),
        perHand: !!e.perHand,
        type: typeOf(e),
        bodyweight: isBody(typeOf(e)),
      })),
      templates: arr(data.templates, 'maler').map((t) => ({
        id: id(obj(t, 'mal').id),
        name: str(t.name, 'malnavn'),
        items: arr(t.items, 'øvelser i mal').map((i) =>
          Object.assign({ exId: id(obj(i, 'øvelse i mal').exId), step: optNum(i.step, 'vekttrinn') }, cleanPlan(i))),
      })),
      sessions: arr(data.sessions, 'økter').map((s) => cleanSession(s, false)),
      active: data.active == null ? null : cleanSession(data.active, true),
      lastExport: optNum(data.lastExport, 'eksportdato'),
      profile: data.profile == null ? null : cleanProfile(data.profile),
      goals: data.goals == null ? [] : arr(data.goals, 'mål').map(cleanGoal),
    };
  }

  function toBackup(state, now) {
    return JSON.stringify({ app: APP, version: VERSION, exported: new Date(now).toISOString(), data: state }, null, 2);
  }

  function parseBackup(text) {
    let file;
    try { file = JSON.parse(text); } catch (e) { fail('Filen er ikke gyldig JSON.'); }
    if (!file || file.app !== APP) fail('Dette er ikke en sikkerhetskopi fra Treningslogg.');
    if (file.version !== VERSION) fail(`Ukjent versjonsnummer (${String(file.version).slice(0, 20)}).`);
    return { exported: Date.parse(file.exported) || null, data: clean(file.data) };
  }

  /* ---------- Lagring ---------- */

  function load(storage) {
    const raw = storage.getItem(KEY);
    if (raw == null) {
      const state = seed();
      save(storage, state);
      return { state };
    }
    try {
      const state = clean(JSON.parse(raw));
      if (upgrade(state)) save(storage, state);
      return { state };
    } catch (e) {
      // Ta vare på det uleselige innholdet før noe nytt skrives.
      storage.setItem(`${KEY}.skadet.${Date.now()}`, raw);
      return { state: seed(), error: e.message };
    }
  }

  function save(storage, state) {
    storage.setItem(KEY, JSON.stringify(state));
  }

  return { KEY, VERSION, GROUPS, TYPES, partner, variants, seed, upgrade, clean, toBackup, parseBackup, load, save };
});
