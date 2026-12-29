/* Sveip mellom fanene, og en glasslinse i fanelinja som følger fingeren. */
(function (root) {
  'use strict';

  const EASE = 'cubic-bezier(.22,1,.36,1)'; // rolig utrulling, uten å sprette forbi

  const HELD = '1.25, 1.45';

  root.Swipe = function ({ tabs, current, canSwipe, preview, go }) {
    const main = document.getElementById('main');
    const nav = document.getElementById('tabs');
    const lens = nav.querySelector('.lens');
    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    const index = () => tabs.indexOf(current());
    let landing = null; // fullfører sveipet som fortsatt glir på plass

    /* pos er et desimaltall: 1,5 er midt mellom fane 1 og 2. */
    function place(pos, scale = 1) {
      lens.style.transform = `translateX(${pos * 100}%) scale(${scale})`;
    }
    function settle() {
      lens.classList.remove('dragging', 'lifted', 'held');
      place(index());
    }

    /* ---------- Sveip på selve siden ---------- */

    let drag = null;

    function ghostFor(tab, side) {
      const el = document.createElement('div');
      el.className = 'page-ghost';
      el.setAttribute('aria-hidden', 'true');
      el.inert = true;
      el.innerHTML = `<div class="page">${preview(tab)}</div>`;
      document.body.appendChild(el);
      return { el, tab, side };
    }

    /*
     * Siden som går ut synker litt bakover og blekner, den som kommer inn vokser fram.
     * Begge ligger som ferdige lag (will-change), så skaleringen ikke får teksten til å tegnes om og hakke.
     */
    function move(x, ms) {
      const width = innerWidth;
      const part = Math.min(1, Math.abs(x) / width);
      const t = ms ? `transform ${ms}ms ${EASE}, opacity ${ms}ms ${EASE}` : 'none';
      const px = Math.round(x * devicePixelRatio) / devicePixelRatio; // hele skjermpiksler, ellers skjelver teksten
      main.style.transition = t;
      main.style.transform = `translate3d(${px}px,0,0) scale(${1 - part * 0.04})`;
      main.style.opacity = 1 - part * 0.35;
      if (drag && drag.ghost) {
        const { el, side } = drag.ghost;
        el.style.transition = t;
        el.style.transform = `translate3d(${side * width + px}px,0,0) scale(${0.96 + part * 0.04})`;
        el.style.opacity = 0.65 + part * 0.35;
      }
    }

    function reset() {
      main.style.transition = main.style.transform = main.style.opacity = main.style.transformOrigin = main.style.willChange = '';
    }

    function clear() {
      if (drag) cancelAnimationFrame(drag.frame);
      if (drag && drag.ghost) drag.ghost.el.remove();
      drag = null;
      reset();
      nav.classList.remove('swiping');
    }

    document.addEventListener('touchstart', (ev) => {
      if (ev.touches.length !== 1) return;
      if (drag) { clear(); settle(); } // forrige sveip fikk aldri noen avslutning
      if (!canSwipe()) return;
      if (ev.target.closest('.tabs, .sheet, .update, .filters, [data-grip], input, select, textarea')) return;
      const t = ev.touches[0];
      drag = { target: ev.target, x: t.clientX, y: t.clientY, dx: 0, axis: null, ghost: null, frame: 0, speed: 0, lastX: t.clientX, lastAt: ev.timeStamp };
    }, { passive: true });

    function paint() {
      if (!drag) return;
      drag.frame = 0;
      if (!calm.matches) move(drag.dx);
      nav.classList.add('swiping');
      lens.classList.add('dragging');
      place(index() - drag.dx / innerWidth);
    }

    function moved(ev) {
      if (!drag) return;
      if (!canSwipe()) { clear(); settle(); return; } // en øvelse er løftet for sortering
      const t = ev.touches[0];
      if (!drag.axis) {
        const dx = t.clientX - drag.x;
        const dy = t.clientY - drag.y;
        if (Math.hypot(dx, dy) < 10) return;
        drag.axis = Math.abs(dx) > Math.abs(dy) * 1.4 ? 'x' : 'y';
        if (drag.axis === 'y') { drag = null; return; }
        if (landing) {
          // Nytt sveip før forrige var ferdig: land den straks, så man slipper å vente.
          const next = drag;
          drag = null;
          landing();
          drag = next;
          if (!drag.target.isConnected) {
            // Siden fingeren startet på er byttet ut, og da når ikke hendelsene fram til dokumentet.
            drag.target.addEventListener('touchmove', moved, { passive: false });
            drag.target.addEventListener('touchend', release);
            drag.target.addEventListener('touchcancel', release);
          }
        }
        drag.x = t.clientX; // start fra null, så siden ikke hopper
        main.style.transformOrigin = `50% ${scrollY + innerHeight / 2}px`; // midt på skjermen, ikke midt på siden
        main.style.willChange = 'transform, opacity';
      }
      ev.preventDefault();
      // Glattet fart, brukt til å velge hvor raskt siden skal lande.
      const step = (t.clientX - drag.lastX) / Math.max(1, ev.timeStamp - drag.lastAt);
      drag.speed = drag.speed * 0.6 + step * 0.4;
      drag.lastX = t.clientX;
      drag.lastAt = ev.timeStamp;
      const dx = t.clientX - drag.x;
      const side = dx < 0 ? 1 : -1;
      const next = tabs[index() + side];
      if (drag.ghost && drag.ghost.side !== side) { drag.ghost.el.remove(); drag.ghost = null; }
      if (next && !drag.ghost && !calm.matches) drag.ghost = ghostFor(next, side);
      drag.dx = next ? dx : dx * 0.18; // strikk i endene
      if (!drag.frame) drag.frame = requestAnimationFrame(paint);
    }
    document.addEventListener('touchmove', moved, { passive: false });

    function release(ev) {
      if (!drag) return;
      if (drag.axis !== 'x') { drag = null; return; }
      if (ev.touches.length) return; // en annen finger ligger fortsatt på
      cancelAnimationFrame(drag.frame);
      const side = drag.dx < 0 ? 1 : -1;
      const next = tabs[index() + side];
      const speed = -drag.speed * side; // positiv: på vei mot neste side
      const change = ev.type === 'touchend' && next && speed > -0.2
        && (Math.abs(drag.dx) > innerWidth * 0.25 || (speed > 0.3 && Math.abs(drag.dx) > 20));
      const from = current();
      nav.classList.remove('swiping');
      lens.classList.remove('dragging');
      if (calm.matches) { clear(); if (change) go(next, false); settle(); return; }
      const left = change ? innerWidth - Math.abs(drag.dx) : Math.abs(drag.dx);
      const ms = Math.round(Math.max(150, Math.min(260, left / Math.max(1.2, Math.abs(speed)))));
      lens.style.transitionDuration = `${ms}ms`;
      move(change ? -side * innerWidth : 0, ms);
      place(change ? index() + side : index());
      const ghost = drag.ghost;
      drag = null;
      let timer = 0;
      const finish = () => {
        clearTimeout(timer);
        landing = null;
        reset();
        // Har man trykket en annen fane mens siden gled, gjelder trykket.
        const swap = change && current() === from;
        if (swap) {
          // Siden tegnes usynlig mens kopien fortsatt vises. Ellers blinker det når den bygges opp.
          main.style.visibility = 'hidden';
          go(next, false);
        }
        const show = () => {
          if (ghost) ghost.el.remove();
          main.style.visibility = '';
        };
        if (swap && ghost) requestAnimationFrame(() => requestAnimationFrame(show));
        else show();
        lens.style.transitionDuration = '';
        settle();
      };
      timer = setTimeout(finish, ms);
      landing = finish;
    }
    document.addEventListener('touchend', release);
    document.addEventListener('touchcancel', release);

    /* ---------- Dra linsa i fanelinja ---------- */

    let bar = null;
    let swallow = false;

    const posAt = (clientX) => {
      const box = nav.getBoundingClientRect();
      const cell = (box.width - 12) / tabs.length;
      return Math.max(0, Math.min(tabs.length - 1, (clientX - box.left - 6) / cell - 0.5));
    };

    function follow(x, held) {
      lens.classList.toggle('held', !!held); // holdt nede: linsa sitter fast på pekeren
      lens.classList.add('dragging', 'lifted');
      place(posAt(x), held ? HELD : 1.06); // holdt med finger eller knapp: tydelig større
    }

    nav.addEventListener('pointerdown', (ev) => {
      swallow = false;
      bar = { x: ev.clientX, moved: false };
      // Boblen vokser fram rundt fanen med en gang, og blir stor til man slipper.
      lens.classList.add('dragging', 'lifted');
      place(Math.round(posAt(ev.clientX)), HELD);
    });
    nav.addEventListener('pointermove', (ev) => {
      if (!bar) {
        // Musepeker over linja: linsa følger med, og siden byttes uten trykk.
        // Ikke mens en økt bygges; da ville den forsvinne bare man sveiper forbi.
        if (ev.pointerType !== 'mouse' || !canSwipe()) return;
        follow(ev.clientX);
        const over = tabs[Math.round(posAt(ev.clientX))];
        if (over !== current()) go(over);
        return;
      }
      if (!bar.moved && Math.abs(ev.clientX - bar.x) < 8) return;
      if (!bar.moved) { bar.moved = true; try { nav.setPointerCapture(ev.pointerId); } catch (e) { /* uten fangst virker det også */ } }
      follow(ev.clientX, true);
    });
    nav.addEventListener('pointerleave', (ev) => {
      if (ev.pointerType !== 'mouse' || (bar && bar.moved)) return;
      bar = null;
      settle();
    });
    const drop = (ev) => {
      if (!bar) return;
      const moved = bar.moved;
      bar = null;
      if (!moved) return settle(); // et trykk: klikket bytter fane etterpå
      swallow = true;
      const next = tabs[Math.round(posAt(ev.clientX))];
      if (ev.type === 'pointerup' && next !== current()) go(next);
      settle();
    };
    nav.addEventListener('pointerup', drop);
    nav.addEventListener('pointercancel', drop);
    nav.addEventListener('click', (ev) => { if (swallow) { swallow = false; ev.stopImmediatePropagation(); } }, true);

    settle();
    return { sync: () => { if (!landing && !bar && !lens.classList.contains('lifted')) place(index()); } };
  };
})(window);
