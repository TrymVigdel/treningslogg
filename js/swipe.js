/* Sveip mellom fanene, og en glasslinse i fanelinja som følger fingeren. */
(function (root) {
  'use strict';

  const EASE = 'cubic-bezier(.22,1,.36,1)'; // rolig utrulling, uten å sprette forbi

  root.Swipe = function ({ tabs, current, canSwipe, preview, go }) {
    const main = document.getElementById('main');
    const nav = document.getElementById('tabs');
    const lens = nav.querySelector('.lens');
    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    const index = () => tabs.indexOf(current());
    let landing = null; // fullfører sveipet som fortsatt glir på plass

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
      aim(index() - drag.dx / innerWidth);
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
      if (calm.matches) { clear(); if (change) go(next, false); settle(); return; }
      const left = change ? innerWidth - Math.abs(drag.dx) : Math.abs(drag.dx);
      const ms = Math.round(Math.max(150, Math.min(260, left / Math.max(1.2, Math.abs(speed)))));
      move(change ? -side * innerWidth : 0, ms);
      aim(change ? index() + side : index());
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
        settle();
      };
      timer = setTimeout(finish, ms);
      landing = finish;
    }
    document.addEventListener('touchend', release);
    document.addEventListener('touchcancel', release);

    /* ---------- Fanelinja: en glasslinse på fjærer ---------- */

    const row = nav.querySelector('.tabrow');
    const mag = nav.querySelector('.mag');
    const [fill, shine, rim] = ['.fill', '.clear', '.rim'].map((c) => nav.querySelector(c));
    for (const b of row.children) mag.appendChild(b.cloneNode(true));
    for (const b of mag.children) b.tabIndex = -1;

    // x = midten av linsen, p = 0 (grå pille) til 1 (løftet linse), pull = linja gir etter forbi enden.
    const x = { v: 0, s: 0, to: 0 };
    const p = { v: 0, s: 0, to: 0 };
    const pull = { v: 0, s: 0, to: 0 };
    let width = 0;
    let cell = 0;
    let lensW = 0;
    let pillW = 0;
    let finger = null;
    let hover = false;
    let frame = 0;
    let last = 0;

    const centre = (pos) => cell * (pos + 0.5);
    const nearest = (at) => Math.max(0, Math.min(tabs.length - 1, Math.round(at / cell - 0.5)));

    function spring(o, k, c, dt) {
      o.s += (k * (o.to - o.v) - c * o.s) * dt;
      o.v += o.s * dt;
    }

    function draw() {
      const lift = Math.max(0, Math.min(1.15, p.v));
      const stretch = calm.matches ? 0 : Math.min(0.18, Math.abs(x.s) / 4500);
      const sx = (pillW / lensW + (1 - pillW / lensW) * lift) * (1 + stretch);
      const sy = (55 / 72 + (1 - 55 / 72) * lift) * (1 - stretch * 0.6);
      const cx = x.v + pull.v;
      lens.style.transform = `translate3d(${cx - lensW / 2}px,0,0) scale(${sx},${sy})`;
      // Kopien motskaleres, så ikonene bare forstørres og ikke strekkes sammen med linsen.
      const m = calm.matches ? 1 : 1 + 0.15 * Math.min(1, lift);
      mag.style.transform = `scale(${m / sx},${m / sy}) translate(${-cx}px,-31px)`;
      const up = lift > 0.02;
      lens.classList.toggle('up', up);
      mag.style.opacity = up ? 1 : 0;
      fill.style.opacity = 1 - Math.min(1, lift * 2);
      shine.style.opacity = rim.style.opacity = Math.min(1, lift);
      // Hull i den vanlige raden der linsen er, ellers vises ikonene dobbelt gjennom glasset.
      const a = cx - (lensW * sx) / 2 + 7;
      const b = cx + (lensW * sx) / 2 - 7;
      row.style.clipPath = up
        ? `polygon(0 0, ${a}px 0, ${a}px 100%, ${b}px 100%, ${b}px 0, 100% 0, 100% 100%, 0 100%)`
        : '';
      nav.style.transform = calm.matches || (!lift && !pull.v) ? '' : `translate3d(${pull.v}px,0,0) scale(${1 + 0.04 * lift})`;
    }

    function tick(now) {
      let dt = Math.min(0.032, (now - last) / 1000);
      last = now;
      // Etter et kort trykk holder linsen seg løftet til den er nesten fremme.
      if (!finger && !hover && Math.abs(x.to - x.v) < cell * 0.12) p.to = 0;
      if (calm.matches) {
        x.v = x.to; p.v = p.to; x.s = p.s = pull.v = pull.s = 0;
      } else {
        for (; dt > 0; dt -= 0.004) {
          const h = Math.min(dt, 0.004);
          spring(x, 520, 36, h);
          spring(p, 420, 30, h);
          spring(pull, 170, 26, h); // kritisk dempet: ingen tilbakesprett
        }
      }
      const rest = Math.abs(x.to - x.v) < 0.2 && Math.abs(x.s) < 4 && Math.abs(p.to - p.v) < 0.004 && Math.abs(p.s) < 0.05
        && Math.abs(pull.to - pull.v) < 0.05 && Math.abs(pull.s) < 1;
      if (rest) { x.v = x.to; p.v = p.to; pull.v = pull.to; x.s = p.s = pull.s = 0; }
      draw();
      frame = rest ? 0 : requestAnimationFrame(tick);
    }

    function run() {
      if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); }
    }

    /* pos er et desimaltall: 1,5 er midt mellom fane 1 og 2. */
    function aim(pos) {
      x.to = centre(Math.max(0, Math.min(tabs.length - 1, pos)));
      run();
    }
    const settle = () => aim(index());

    function measure() {
      width = nav.offsetWidth;
      cell = width / tabs.length;
      lensW = Math.min(cell + 16, 112);
      pillW = Math.min(cell - 4, 88);
      lens.style.width = `${lensW}px`;
      mag.style.width = `${width}px`;
      x.v = x.to = centre(index());
      draw();
    }

    /* Fingerens plass på linja, også mens den er skalert opp. */
    function where(ev) {
      const box = nav.getBoundingClientRect();
      return ((ev.clientX - box.left) / box.width) * width;
    }
    const inside = (at) => Math.max(centre(0), Math.min(centre(tabs.length - 1), at));

    function follow(ev) {
      x.to = inside(where(ev));
      const over = where(ev) - x.to;
      pull.to = (5 * over) / (Math.abs(over) + 30); // forbi enden: høyst 5 px
      p.to = 1;
      run();
    }

    nav.addEventListener('pointerdown', (ev) => {
      if (!ev.isPrimary || finger != null) return;
      try { nav.setPointerCapture(ev.pointerId); } catch (e) { /* uten fangst virker det også */ }
      finger = ev.pointerId;
      follow(ev);
    });
    nav.addEventListener('pointermove', (ev) => {
      if (ev.pointerId === finger) return follow(ev);
      // Musepeker over linja: linsa følger med, og siden byttes uten trykk.
      // Ikke mens en økt bygges; da ville den forsvinne bare man sveiper forbi.
      if (finger != null || ev.pointerType !== 'mouse' || !canSwipe()) return;
      hover = true;
      follow(ev);
      const over = tabs[nearest(x.to)];
      if (over !== current()) go(over);
    });
    nav.addEventListener('pointerleave', (ev) => {
      if (ev.pointerType !== 'mouse' || finger != null) return;
      hover = false;
      pull.to = 0;
      settle();
    });
    // Siden byttes først når man slipper.
    function end(ev) {
      if (ev.pointerId !== finger) return;
      finger = null;
      pull.to = 0;
      if (ev.type === 'pointerup') {
        const i = nearest(inside(where(ev)));
        aim(i);
        go(tabs[i]);
      } else settle();
    }
    nav.addEventListener('pointerup', end);
    nav.addEventListener('pointercancel', end);
    nav.addEventListener('lostpointercapture', end);
    nav.addEventListener('contextmenu', (ev) => ev.preventDefault());
    // Pekerklikk er alt håndtert over. Klikk fra tastatur og skjermleser (detail 0) slipper gjennom.
    nav.addEventListener('click', (ev) => { if (ev.detail) ev.stopImmediatePropagation(); }, true);
    addEventListener('resize', measure);

    measure();
    return { sync: () => { if (!landing && !finger && !hover && !(drag && drag.axis === 'x')) settle(); } };
  };
})(window);
