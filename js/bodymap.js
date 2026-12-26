/* Figuren (img/figur.png) med fargelagte, trykkbare muskelfelt fra figure.js. */
(function (root) {
  'use strict';

  const ACCENT = '#1a8cff';

  /* levels: { gruppe: tall 0..1 (styrken på blåfargen) eller en farge } */
  function svg(levels, cls = '', tap = false) {
    const lit = Object.keys(levels).filter((g) => levels[g]);
    let view = `0 0 ${Figure.width} ${Figure.height}`;
    if (cls === 'thumb') {
      // Miniatyren viser bare den siden der hovedmuskelen sitter.
      const main = lit.find((g) => levels[g] === 1) || lit[0];
      view = ['Rygg', 'Triceps', 'Sete', 'Bakside lår', 'Legger'].includes(main) ? '440 0 415 980' : '0 0 465 980';
    }
    const muscles = Object.entries(Figure.paths).map(([group, d]) => {
      const v = levels[group];
      if (!v && !tap) return '';
      const fill = typeof v === 'string' ? v : ACCENT;
      const opacity = !v ? 0 : typeof v === 'number' ? v : 1;
      return `<path class="muscle" d="${d}" fill="${fill}" fill-opacity="${opacity}"${tap ? ` data-act="muscle" data-g="${group}"` : ''}/>`;
    }).join('');
    return `<svg class="body ${cls}" viewBox="${view}" role="img" aria-label="Muskler: ${lit.join(', ') || 'ingen markert'}">
      <image href="img/figur.png" width="${Figure.width}" height="${Figure.height}"/>${muscles}</svg>`;
  }

  root.BodyMap = { ACCENT, svg };
})(self);
