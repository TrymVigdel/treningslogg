/*
 * Glassflater i kategorifeltet: et blått merke som glir til den låste kategorien,
 * og en klar linse som glir etter musepekeren. Samme følelse som i menyen nederst.
 */
(function (root) {
  'use strict';

  const CHIPS = '[data-act="filter"], [data-act="builder-group"], [data-sheet^="g:"]';
  const last = new Map(); // forrige plass, så merket glir også når siden tegnes på nytt

  const keyOf = (bar) => {
    const first = bar.querySelector(CHIPS);
    return first.dataset.act || 'sheet';
  };

  /* Nøyaktig samme plass og størrelse som knappen, med desimaler. offsetWidth runder av og ga en synlig kant. */
  function put(el, chip) {
    const bar = chip.parentNode;
    const b = bar.getBoundingClientRect();
    const c = chip.getBoundingClientRect();
    const zoom = b.width / bar.offsetWidth || 1; // siden kan være litt nedskalert mens den glir inn
    el.style.width = `${c.width / zoom}px`;
    el.style.height = `${c.height / zoom}px`;
    el.style.transform = `translate(${(c.left - b.left) / zoom + bar.scrollLeft}px, ${(c.top - b.top) / zoom + bar.scrollTop}px)`;
  }

  /* Setter opp flatene og flytter merket dit valget er nå. */
  function sync() {
    for (const bar of document.querySelectorAll('#main .filters, #sheet .filters')) {
      if (!bar.querySelector(CHIPS)) continue; // andre brytere, f.eks. måltype
      const chosen = bar.querySelector('.chip.on');
      if (!chosen) continue;
      let mark = bar.querySelector('.chip-mark');
      if (!mark) {
        mark = document.createElement('span');
        const lens = document.createElement('span');
        mark.className = 'chip-mark';
        lens.className = 'chip-lens';
        mark.setAttribute('aria-hidden', 'true');
        lens.setAttribute('aria-hidden', 'true');
        bar.prepend(mark, lens);
        bar.classList.add('has-mark');
        const from = last.get(keyOf(bar));
        mark.style.transition = 'none';
        if (from) Object.assign(mark.style, from);
        else put(mark, chosen);
        void mark.offsetWidth; // fest startplassen før den glir
        mark.style.transition = '';
      }
      put(mark, chosen);
      last.set(keyOf(bar), { width: mark.style.width, height: mark.style.height, transform: mark.style.transform });
    }
  }

  /* Linsa følger pekeren. Uten knapp glir den tilbake til den låste og toner bort. */
  function hover(chip) {
    for (const lens of document.querySelectorAll('.chip-lens')) {
      const bar = lens.parentNode;
      const target = chip && chip.parentNode === bar ? chip : null;
      if (target) {
        if (!lens.classList.contains('shown')) {
          // Start der merket står, så linsa glir ut fra valget.
          lens.style.transition = 'none';
          put(lens, bar.querySelector('.chip.on') || target);
          void lens.offsetWidth;
          lens.style.transition = '';
          lens.classList.add('shown');
        }
        put(lens, target);
      } else if (lens.classList.contains('shown')) {
        const chosen = bar.querySelector('.chip.on');
        if (chosen) put(lens, chosen);
        lens.classList.remove('shown');
      }
    }
  }

  addEventListener('resize', sync);
  root.Chips = { sync, hover, selector: CHIPS };
})(window);
