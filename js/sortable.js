/*
 * Dra for å sortere. En liste merkes med data-sort-item="navn" på radene og data-i = plassen i dataene.
 * Håndtaket (data-grip) og rader i en liste med mus løftes med en gang. Ellers holder man fingeren
 * (eller musa) hvor som helst på raden til den «trykkes ut», og drar så.
 */
(function (root) {
  'use strict';

  const HOLD_MS = 100;
  const SLACK = 8; // beveger man seg mer før løftet, er det en vanlig rulling

  root.Sortable = function (onMove) {
    let pending = null;
    let drag = null;

    function frame() {
      if (!drag) return;
      // Rull siden når man holder øvelsen helt oppe eller nede.
      const edge = drag.y < 90 ? -1 : drag.y > innerHeight - 140 ? 1 : 0;
      if (edge) scrollBy(0, edge * 7);
      const { item, rows, from, mids, space } = drag;
      const dy = drag.y + scrollY - drag.startY;
      // De andre radene viker i takt med fingeren: de går ned mens den løftede går opp, og motsatt.
      let to = from;
      item.style.transform = `translateY(${dy}px)`;
      rows.forEach((row, i) => {
        if (i === from) return;
        const side = Math.sign(i - from);
        const covered = (dy * side - (Math.abs(mids[i] - mids[from]) - space)) / space;
        const part = Math.min(1, Math.max(0, (covered - 0.05) / 0.7));
        if (part >= 0.5) to = side > 0 ? Math.max(to, i) : Math.min(to, i);
        row.style.transform = part ? `translateY(${-side * part * space}px)` : '';
      });
      drag.to = to;
      melt(item, rows);
      drag.raf = requestAnimationFrame(frame);
    }

    /* Hvor mye den løftede dekker en annen rad (0–1). Begge får tallet i --melt, så stilarket smelter dem sammen. */
    function melt(item, rows) {
      const a = item.getBoundingClientRect();
      let most = 0;
      for (const row of rows) {
        if (row === item) continue;
        const b = row.getBoundingClientRect();
        const apart = Math.abs(a.top + a.height / 2 - b.top - b.height / 2);
        const part = Math.sqrt(Math.max(0, 1 - apart / ((a.height + b.height) / 2)));
        most = Math.max(most, part);
        row.classList.toggle('melting', part > 0);
        row.style.setProperty('--melt', part.toFixed(3));
      }
      item.style.setProperty('--melt', most.toFixed(3));
    }

    function cancelPending() {
      if (!pending) return;
      clearTimeout(pending.timer);
      pending.item.classList.remove('pressing');
      pending = null;
    }

    function lift({ item, x, y, id }) {
      item.classList.remove('pressing');
      const rows = [...item.parentNode.querySelectorAll(':scope > [data-sort-item]')];
      if (!item.isConnected || rows.length < 2) return;
      const from = rows.indexOf(item);
      drag = {
        item, rows, from, to: from, y, startY: y + scrollY, id,
        mids: rows.map((r) => r.getBoundingClientRect().top + scrollY + r.getBoundingClientRect().height / 2),
        space: rows[from].offsetHeight + Math.max(0, rows[1].offsetTop - rows[0].offsetTop - rows[0].offsetHeight),
      };
      rows.forEach((r) => r.classList.add('sort-row'));
      item.classList.add('sorting');
      if (navigator.vibrate) navigator.vibrate(12); // finnes ikke på iPhone
      drag.raf = requestAnimationFrame(frame);
    }

    function start(ev) {
      if (drag || ev.button > 0 || !ev.isPrimary && ev.pointerType === 'touch' && pending) return cancelPending();
      const item = ev.target.closest('[data-sort-item]');
      if (!item) return;
      const grip = ev.target.closest('[data-grip]');
      if (!grip && ev.target.closest('button, input, select, textarea, label')) return;
      if (item.parentNode.querySelectorAll(':scope > [data-sort-item]').length < 2) return;
      const press = { item, x: ev.clientX, y: ev.clientY, id: ev.pointerId };
      if (grip || (ev.pointerType === 'mouse' && item.tagName === 'LI')) {
        ev.preventDefault();
        lift(press);
        return;
      }
      pending = press;
      item.classList.add('pressing');
      pending.timer = setTimeout(() => { const p = pending; pending = null; lift(p); }, HOLD_MS);
    }

    function end(ev) {
      if (pending && ev.pointerId === pending.id) cancelPending();
      if (!drag || ev.pointerId !== drag.id) return;
      cancelAnimationFrame(drag.raf);
      const { item, rows, from, to } = drag;
      drag = null;
      rows.forEach((r) => {
        r.classList.remove('sort-row', 'sorting', 'melting');
        r.style.transform = '';
        r.style.removeProperty('--melt');
      });
      if (ev.type === 'pointerup' && to !== from && item.isConnected) {
        onMove(item.dataset.sortItem, +item.dataset.i, +rows[to].dataset.i);
      }
    }

    document.addEventListener('pointerdown', start);
    document.addEventListener('pointermove', (ev) => {
      if (pending && ev.pointerId === pending.id && Math.hypot(ev.clientX - pending.x, ev.clientY - pending.y) > SLACK) cancelPending();
      if (drag && ev.pointerId === drag.id) drag.y = ev.clientY;
    });
    document.addEventListener('pointerup', end);
    document.addEventListener('pointercancel', end);
    // Når øvelsen er løftet skal fingeren flytte den, ikke rulle siden. Må være lyttet til på forhånd.
    document.addEventListener('touchmove', (ev) => { if (drag && ev.cancelable) ev.preventDefault(); }, { passive: false });
    // Langt trykk skal ikke åpne telefonens meny.
    document.addEventListener('contextmenu', (ev) => { if (drag || pending) ev.preventDefault(); });

    return { active: () => !!drag };
  };
})(window);
