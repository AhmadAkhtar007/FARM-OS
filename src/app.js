'use strict';
{
  const $ = (id) => document.getElementById(id),
    root = document.documentElement;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt() + ';');
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const still = matchMedia('(prefers-reduced-motion:reduce)');
  const wideQ = matchMedia('(min-width:1120px) and (min-height:480px)');
  const stage = $('stage'),
    screen_ = $('screen'),
    box = $('mapbox'),
    map = $('map');
  const rand = (seed) => () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const north = FIELDS.findIndex((f) => f.n === 'North Field');
  const S = { view: 'angle', layer: 'satellite', sel: north, range: '7 Days', day: 26, k: 1, x: 0, y: 0 };
  try {
    const v = localStorage.getItem('farm-view');
    if (v === 'flat' || v === 'angle') S.view = v;
  } catch {}

  const ARR = '<svg class="i" viewBox="0 0 20 20"><path d="M4.5 15.500 15.5 4.500M7 4.5h8.500V13"/></svg>';
  document.querySelectorAll('.arr').forEach((b) => (b.innerHTML = ARR));
  $('rays').innerHTML = Array.from(
    { length: 12 },
    (_, i) => `<path d="M11.2 5.500 12 1.5l.8 4z" transform="rotate(${i * 30} 12 12)"/>`,
  ).join('');

  /* ---------- camera: the measured tilt of the monitor, in a 2048 x 1536 frame ---------- */
  const M = [
    [1.39188333, -0.0196405174, -66.0986825],
    [0.337833705, 1.26939369, -340.858329],
    [3.80736308e-5, -4.85124419e-5, 1],
  ];
  const cam = { s: 1, tx: 0, ty: 0, x0: 0, x1: 0, y0: 0, y1: 0 };
  let H = null,
    z = 1,
    sw = 1440,
    sh = 976;
  const mul = (a, b) => a.map((r) => b[0].map((_, j) => r[0] * b[0][j] + r[1] * b[1][j] + r[2] * b[2][j]));
  const inv = (m) => {
    const [a, b, c] = m[0],
      [d, e, f] = m[1],
      [g, h, i] = m[2],
      A = e * i - f * h,
      B = f * g - d * i,
      C = d * h - e * g,
      D = a * A + b * B + c * C;
    return [
      [A, c * h - b * i, b * f - c * e],
      [B, a * i - c * g, c * d - a * f],
      [C, b * g - a * h, a * e - b * d],
    ].map((r) => r.map((v) => v / D));
  };
  const ap = (m, x, y) => {
    const w = m[2][0] * x + m[2][1] * y + m[2][2];
    return [(m[0][0] * x + m[0][1] * y + m[0][2]) / w, (m[1][0] * x + m[1][1] * y + m[1][2]) / w];
  };
  const isAngle = () => root.classList.contains('angle');

  function desk() {
    const L = ap(M, -13, 979),
      R = [1922, 1381],
      C = [1858, 1417],
      D = [L[0] + 34, 1027 + (L[0] + 34) * 0.2099];
    const p = (a) => a.map((q) => q.map((v) => v.toFixed(1)).join()).join(' ');
    $('desk').innerHTML = `<defs>
   <linearGradient id="g1" x1="0" x2="1"><stop offset="0" stop-color="#0a0a0a"/><stop offset=".12" stop-color="#1c1c1c"/><stop offset=".26" stop-color="#474747"/><stop offset=".42" stop-color="#404040"/><stop offset=".51" stop-color="#0b0b0b"/><stop offset="1" stop-color="#040404"/></linearGradient>
   <linearGradient id="g2" x1="0" y1="0" x2=".06" y2=".42"><stop offset="0" stop-color="#060606"/><stop offset=".4" stop-color="#171717"/><stop offset="1" stop-color="#4b4b4b"/></linearGradient>
   <linearGradient id="g3" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#2c2c2c"/><stop offset="1" stop-color="#1d1d1d"/></linearGradient>
   <filter id="b1" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="1.1"/></filter><filter id="b2" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="16"/></filter></defs>
   <g filter="url(#b1)"><path d="M307 1060H862V2300H304Z" fill="#040404"/><path d="M324 1060H862V2300H322Z" fill="url(#g2)"/>
   <path d="M536 1110h103v66c0 26-14 43-34 42-38-2-69-36-69-76Z" fill="#303030"/>
   <path d="M822 1540 1006 1418q14-8 32-4l600 116q40 8 60 22l40 800H700Z" fill="#050505"/><path d="M1034 1413 1640 1530q42 8 60 22l40 800H1010l-6-920q8-22 30-19Z" fill="url(#g3)"/><path d="M1000 1440q0-26 34-27l-4 940h-40Z" fill="#050505" filter="url(#b1)"/>
   <polygon points="${p([L, R, C, D])}" fill="url(#g1)"/></g>`;
  }
  function place() {
    const F = [
      [cam.s, 0, cam.tx],
      [0, cam.s, cam.ty],
      [0, 0, 1],
    ];
    H = mul(F, M);
    const h = H,
      v = [
        h[0][0],
        h[1][0],
        0,
        h[2][0],
        h[0][1],
        h[1][1],
        0,
        h[2][1],
        0,
        0,
        1,
        0,
        h[0][2],
        h[1][2],
        0,
        h[2][2],
      ];
    stage.style.transform = 'matrix3d(' + v.map((n) => +n.toFixed(9)).join() + ')';
    $('desk').style.transform = `translate(${cam.tx}px,${cam.ty}px) scale(${cam.s})`;
  }
  function pan(x, y) {
    cam.tx = clamp(x, cam.x0, cam.x1);
    cam.ty = clamp(y, cam.y0, cam.y1);
    place();
  }
  function size() {
    const W = innerWidth,
      V = innerHeight,
      wide = wideQ.matches,
      ang = wide && S.view === 'angle',
      was = [sw, sh];
    root.classList.toggle('angle', ang);
    root.classList.toggle('flat', !ang);
    document
      .querySelectorAll('#views button')
      .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === (ang ? 'angle' : 'flat'))));
    if (ang) {
      const s = (cam.s = Math.max(V / 1536, W / 2600)),
        right = W - 2048 * s;
      cam.x0 = right;
      cam.x1 = Math.max(right, 130 * s);
      cam.y1 = 380 * s;
      cam.y0 = Math.min(0, V - 1470 * s);
      z = 1;
      pan(right, W / V > 1.45 ? 150 * s : 0);
      sw = 1440;
      sh = 976;
    } else {
      stage.style.transform = '';
      if (wide) {
        z = clamp(Math.min(W / 1440, V / 976), 0.78, 2.2);
        root.style.setProperty('--z', z);
        stage.style.setProperty('--sw', W / z + 'px');
        stage.style.setProperty('--sh', Math.max(V / z, 966) + 'px');
      } else z = 1;
      sw = box.offsetWidth;
      sh = box.offsetHeight;
      document.body.style.overflowY = wide && V / z < 965 ? 'auto' : '';
    }
    if (!wide) box.parentElement.style.setProperty('--zt', 0);
    zoomTop();
    if (was[0] !== sw || was[1] !== sh || !S.ready) {
      S.ready = 1;
      reset();
    } else draw();
    trend();
    bars();
    for (const k of 'TS') if (MC[k].w !== mw($(MC[k].id))) mach(k);
  }
  function zoomTop() {
    const el = document.querySelector('.zoom');
    el.style.top = wideQ.matches ? '' : box.offsetTop + box.offsetHeight - 240 + 'px';
  }
  /* pointer position on the stage, through the tilt */
  const toStage = (x, y) => {
    if (isAngle()) return ap(inv(H), x, y);
    const r = box.getBoundingClientRect(),
      q = r.width / box.offsetWidth || 1;
    return [(x - r.left) / q, (y - r.top) / q];
  };

  /* ---------- map ---------- */
  const phone = () => !wideQ.matches;
  const base = () => (phone() ? Math.max(sw / 640, sh / 540) : Math.max(sw / 1440, sh / 976));
  const focus = () => (phone() ? [985, 352] : [720, 488]);
  const K = () => base() * S.k;
  const at = (mx, my) => [S.x + (mx + 80) * K(), S.y + (my + 54) * K()];
  let calm = 0;
  function draw() {
    const k = K();
    S.x = clamp(S.x, sw - 1600 * k, 0);
    S.y = clamp(S.y, sh - 1084 * k, 0);
    if (map.style.willChange !== 'transform' && S.busy) map.style.willChange = 'transform';
    clearTimeout(calm);
    calm = setTimeout(() => {
      map.style.willChange = '';
      S.busy = 0;
    }, 180);
    map.style.transform = `translate(${S.x.toFixed(2)}px,${S.y.toFixed(2)}px) scale(${k.toFixed(5)})`;
    const f = FIELDS[S.sel],
      u = clamp((S.k - 1) / 0.6, 0, 1),
      [px, py] = at(...f.c.map((v, i) => (f.pin ? f.pin[i] + (v - f.pin[i]) * u : v))),
      solo = root.classList.contains('solo');
    const pin = $('pin'),
      tag = $('tag'),
      r = phone() ? 40 : 56.5,
      L = phone() || solo ? 0 : 478,
      B = phone() || solo ? sh : sh - 316;
    const vis = px > L + 10 && px < sw - 4 && py > 4 && py < B;
    pin.hidden = tag.hidden = !vis;
    if (vis) {
      PO.pin = [px, py];
      pin.style.transform = `translate(${px}px,${py}px)`;
      let tx = px + r;
      if (tx + 191 > sw - (phone() ? 6 : 68)) tx = px - r - 191;
      let ty = py + 1.2;
      if (phone() && (tx < 6 || tx + 191 > sw - 6)) {
        tx = clamp(px - 95, 6, sw - 197);
        ty = py + 64;
      }
      PO.tag = [Math.max(L + 6, tx), ty];
      tag.style.transform = `translate(${PO.tag[0]}px,${ty}px)`;
    }
    glass(k);
    const q = 1 / k;
    for (const [c, w] of [
      ['ln', 3.3],
      ['g2', 6],
      ['gl', 15],
    ]) {
      const e = document.querySelector('#over .' + c);
      if (e) e.style.strokeWidth = w * q;
    }
    $('zout').disabled = S.k <= 1.001;
    $('zin').disabled = S.k >= 5;
  }
  /* frosted panels: a small blurred copy of the map, kept in line with it */
  const GL = [
    ['dock', () => [$('dock').offsetLeft, $('dock').offsetTop]],
    ['pin', () => pos('pin')],
    ['tag', () => pos('tag')],
  ].map(([id, at]) => {
    const b = document.createElement('span');
    b.className = 'bl';
    b.innerHTML = '<i></i>';
    $(id).prepend(b);
    return [id, at, b.firstChild];
  });
  const PO = { pin: [0, 0], tag: [0, 0] },
    pos = (k) => {
      const e = $(k),
        c = getComputedStyle(e);
      return [PO[k][0] + parseFloat(c.marginLeft), PO[k][1] + parseFloat(c.marginTop)];
    };
  function glass(k) {
    for (const [id, at, i] of GL) {
      if ($(id).hidden || (id === 'dock' && (phone() || root.classList.contains('solo')))) continue;
      const [l, t] = at();
      i.style.transform = `translate(${(S.x - l).toFixed(2)}px,${(S.y - t).toFixed(2)}px) scale(${(k * 5).toFixed(4)})`;
    }
  }
  function centre(mx, my, k, cx = sw / 2, cy = sh / 2) {
    S.k = k;
    S.x = cx - (mx + 80) * K();
    S.y = cy - (my + 54) * K();
    draw();
  }
  function reset() {
    centre(...focus(), 1);
  }
  let fly = 0;
  function glide(to) {
    cancelAnimationFrame(fly);
    if (still.matches) {
      Object.assign(S, to);
      draw();
      return;
    }
    const a = { k: S.k, x: S.x, y: S.y },
      t0 = performance.now(),
      la = Math.log(a.k),
      lb = Math.log(to.k),
      b0 = base();
    const step = (t) => {
      S.busy = 1;
      const u = clamp((t - t0) / 480, 0, 1),
        e = 1 - (1 - u) ** 3,
        k = Math.exp(la + (lb - la) * e),
        w = Math.abs(to.k - a.k) < 1e-6 ? e : (k - a.k) / (to.k - a.k);
      S.k = k;
      S.x = a.x + (to.x - a.x) * w;
      S.y = a.y + (to.y - a.y) * w;
      draw();
      if (u < 1) fly = requestAnimationFrame(step);
    };
    fly = requestAnimationFrame(step);
  }
  function goal(mx, my, k, cx, cy) {
    const q = base() * k;
    return {
      k,
      x: clamp(cx - (mx + 80) * q, sw - 1600 * q, 0),
      y: clamp(cy - (my + 54) * q, sh - 1084 * q, 0),
    };
  }
  function flyTo(i, k = Math.max(S.k, 1.6)) {
    const f = FIELDS[i],
      d = !phone() && !root.classList.contains('solo');
    glide(goal(...f.c, k, d ? (478 + sw - 70) / 2 : sw / 2, d ? (sh - 316 + 60) / 2 : sh / 2));
  }
  function zoomAt(f, sx, sy) {
    const k = clamp(S.k * f, 1, 5),
      r = k / S.k;
    glide({ k, x: sx - (sx - S.x) * r, y: sy - (sy - S.y) * r });
  }
  const mid = () =>
    phone() || root.classList.contains('solo') ? [sw / 2, sh / 2] : [(478 + sw) / 2, (sh - 316) / 2];

  /* outline with rounded corners */
  function round(P, r = 7) {
    return (
      P.map((p, i) => {
        const a = P[(i + P.length - 1) % P.length],
          b = P[(i + 1) % P.length],
          t = (q) => {
            const d = Math.hypot(q[0] - p[0], q[1] - p[1]),
              m = Math.min(r, d / 2.2) / d;
            return [(p[0] + (q[0] - p[0]) * m).toFixed(1), (p[1] + (q[1] - p[1]) * m).toFixed(1)];
          };
        return (i ? 'L' : 'M') + t(a) + 'Q' + p + ' ' + t(b);
      }).join('') + 'Z'
    );
  }
  function outline() {
    const d = round(FIELDS[S.sel].p);
    $('over').innerHTML =
      FIELDS.map((f, i) => `<path class="hit" data-i="${i}" d="${round(f.p, 3)}"/>`).join('') +
      `<g pointer-events="none"><path class="gl" d="${d}"/><path class="fill" d="${d}"/><path class="g2" d="${d}"/><path class="ln" d="${d}"/></g>`;
  }
  function select(i, move) {
    S.sel = i;
    const f = FIELDS[i];
    outline();
    $('tagN').textContent = f.n;
    $('tagH').textContent = f.h + '% Health';
    $('tagD').textContent = (f.d > 0 ? '+' : '') + f.d + '%';
    $('tag').setAttribute('aria-label', `${f.n}, ${f.h}% health. Open details`);
    draw();
    if (move) flyTo(i);
    gauge();
    trend();
    cells();
    list();
    if (!$('sheet').hidden && shown === 'field') sheet('field');
  }

  /* dragging, pinching, wheel */
  const pts = new Map();
  let moved = 0,
    last = null,
    pinch = 0;
  box.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.tag') || e.button) return;
    cancelAnimationFrame(fly);
    pts.set(e.pointerId, toStage(e.clientX, e.clientY));
    moved = 0;
    last = toStage(e.clientX, e.clientY);
    pinch = 0;
  });
  addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId)) return;
    const p = toStage(e.clientX, e.clientY);
    pts.set(e.pointerId, p);
    if (pts.size === 2) {
      const [a, b] = [...pts.values()],
        d = Math.hypot(a[0] - b[0], a[1] - b[1]),
        cx = (a[0] + b[0]) / 2,
        cy = (a[1] + b[1]) / 2;
      if (pinch) {
        const k = clamp((S.k * d) / pinch, 1, 5),
          r = k / S.k;
        S.k = k;
        S.x = cx - (cx - S.x) * r;
        S.y = cy - (cy - S.y) * r;
        draw();
      }
      pinch = d;
      moved = 99;
      return;
    }
    moved += Math.hypot(p[0] - last[0], p[1] - last[1]);
    if (moved > 4) {
      S.busy = 1;
      box.classList.add('drag');
      S.x += p[0] - last[0];
      if (!(phone() && e.pointerType === 'touch' && S.k < 1.05)) S.y += p[1] - last[1];
      draw();
    }
    last = p;
  });
  for (const n of ['pointerup', 'pointercancel'])
    addEventListener(n, (e) => {
      if (!pts.delete(e.pointerId)) return;
      pinch = 0;
      last = [...pts.values()][0];
      box.classList.remove('drag');
    });
  box.addEventListener('click', (e) => {
    const h = e.target.closest('.hit');
    if (h && moved <= 4) select(+h.dataset.i);
  });
  box.addEventListener(
    'wheel',
    (e) => {
      if (isAngle() && !e.ctrlKey && !e.altKey) return;
      if (phone() && !e.ctrlKey) return;
      e.preventDefault();
      e.stopPropagation();
      cancelAnimationFrame(fly);
      S.busy = 1;
      const [sx, sy] = toStage(e.clientX, e.clientY),
        k = clamp(S.k * Math.exp(-e.deltaY * (e.deltaMode ? 16 : 1) * 0.0016), 1, 5),
        r = k / S.k;
      S.k = k;
      S.x = sx - (sx - S.x) * r;
      S.y = sy - (sy - S.y) * r;
      draw();
    },
    { passive: false },
  );
  addEventListener(
    'wheel',
    (e) => {
      if (!isAngle() || e.ctrlKey) return;
      const sc = e.target.closest?.('.sc,.pop,.sheet');
      if (
        sc &&
        sc.scrollHeight > sc.clientHeight + 2 &&
        (e.deltaY < 0 ? sc.scrollTop > 0 : sc.scrollTop + sc.clientHeight < sc.scrollHeight - 1)
      )
        return;
      const m = e.deltaMode ? 16 : 1;
      pan(cam.tx - e.deltaX * m * 0.5, cam.ty - e.deltaY * m * 0.5);
    },
    { passive: true },
  );
  /* on the desk around the monitor, a drag moves the camera */
  let desk0 = null;
  document.body.addEventListener('pointerdown', (e) => {
    if (isAngle() && !stage.contains(e.target) && !$('views').contains(e.target))
      desk0 = [e.clientX - cam.tx, e.clientY - cam.ty];
  });
  addEventListener('pointermove', (e) => {
    if (desk0) pan(e.clientX - desk0[0], e.clientY - desk0[1]);
  });
  addEventListener('pointerup', () => (desk0 = null));
  /* keep the focused control in sight when the monitor runs off screen */
  stage.addEventListener('focusin', (e) => {
    if (!isAngle() || !e.target.matches(':focus-visible')) return;
    const r = e.target.getBoundingClientRect();
    let x = cam.tx,
      y = cam.ty;
    if (r.left < 10) x += 24 - r.left;
    if (r.right > innerWidth - 10) x -= r.right - innerWidth + 24;
    if (r.top < 10) y += 24 - r.top;
    if (r.bottom > innerHeight - 10) y -= r.bottom - innerHeight + 24;
    pan(x, y);
  });

  $('home').onclick = () => {
    glide(goal(...focus(), 1, sw / 2, sh / 2));
  };
  $('zin').onclick = () => zoomAt(1.5, ...mid());
  $('zout').onclick = () => zoomAt(1 / 1.5, ...mid());
  $('full').onclick = (e) => {
    const on = root.classList.toggle('solo');
    e.currentTarget.setAttribute('aria-pressed', String(on));
    hideSheet();
    if (phone()) size();
    else draw();
  };
  $('tag').onclick = () => sheet('field');

  /* ---------- layers ---------- */
  const LAY = [
    ['satellite', 'Satellite'],
    ['ndvi', 'NDVI'],
    ['soil', 'Soil'],
  ];
  $('layers').innerHTML = LAY.map(
    ([k, n]) =>
      `<button type="button" role="radio" data-l="${k}"><i style="background-image:url(assets/thumb-${k}.jpg)"></i>${n}</button>`,
  ).join('');
  function layer(k) {
    S.layer = k;
    map.dataset.l = k;
    for (const [, , i] of GL) i.style.backgroundImage = `url(assets/blur-${k}.jpg)`;
    const im = map.querySelector(`.lay[data-l=${k}]`);
    const show = () => {
      if (S.layer !== k) return;
      map
        .querySelectorAll('.lay')
        .forEach((e) => e.classList.toggle('on', e === im || e.dataset.l === 'satellite'));
    };
    if (!im.getAttribute('src')) {
      im.onload = show;
      im.onerror = () => {
        im.removeAttribute('src');
        toast("That layer didn't load. Check your connection and try again.");
        layer('satellite');
      };
      im.src = 'assets/' + k + '.webp';
    } else show();
    $('layers')
      .querySelectorAll('button')
      .forEach((b) => {
        const on = b.dataset.l === k;
        b.setAttribute('aria-checked', String(on));
        b.tabIndex = on ? 0 : -1;
      });
    const g = $('legend');
    g.hidden = k === 'satellite';
    g.innerHTML =
      k === 'ndvi'
        ? 'Plant vigour<i style="background:linear-gradient(90deg,#8a3018,#c8641e,#d9b428,#9cc22a,#3f9e26,#14801e)"></i><span>Low<span>High</span></span>'
        : 'Soil moisture<i style="background:linear-gradient(90deg,#c79d6b,#93683f,#74492e,#33211a)"></i><span>Dry<span>Wet</span></span>';
  }
  $('layers').onclick = (e) => {
    const b = e.target.closest('button');
    if (b) layer(b.dataset.l);
  };
  $('layers').onkeydown = (e) => {
    const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (!d) return;
    e.preventDefault();
    const i = (LAY.findIndex((l) => l[0] === S.layer) + d + 3) % 3;
    layer(LAY[i][0]);
    $('layers').children[i].focus();
  };

  /* ---------- gauge ---------- */
  function gauge() {
    const f = FIELDS[S.sel],
      u = clamp((f.h - 50) / 50, 0, 1),
      cx = 116,
      cy = 116,
      P = (r, a) => [(cx - r * Math.cos(a)).toFixed(2), (cy - r * Math.sin(a)).toFixed(2)];
    let s = '';
    const e = Math.PI * u;
    s += `<path d="M${P(83.8, e)}A83.8 83.8 0 0 1 ${P(83.8, Math.PI)}L${P(103.8, Math.PI)}A103.8 103.8 0 0 0 ${P(103.8, e)}Z" fill="#3e403e"/>`;
    for (let a = 0.008; a < e - 0.03; a += 0.0385)
      s += `<path d="M${P(83.8, a)}L${P(103.8, a)}" stroke="#d5ef98" stroke-width="2.05"/>`;
    s += `<path d="M${P(76.5, e)}L${P(110, e)}" stroke="#d9f59b" stroke-width="2" stroke-linecap="round"/>`;
    $('gauge').innerHTML = s;
    $('gauge').setAttribute('aria-label', `Crop health of ${f.n}: ${f.h}%, on a scale from 50 to 100`);
    $('gV').textContent = f.h + '%';
    $('gT').textContent = f.n;
    const r = rand(S.sel * 91 + 3),
      n = S.sel === north,
      hu = n ? 62 : Math.round(50 + r() * 24),
      te = n ? 28 : Math.round(25 + r() * 6);
    $('hum').textContent = hu + '%';
    $('humR').textContent = n ? 'Max 80% · Min 10%' : `Max ${hu + 14}% · Min ${hu - 31}%`;
    $('tmp').textContent = te + '°C';
    $('tmpR').textContent = n ? 'Max 42° · Min 19°' : `Max ${te + 8}° · Min ${te - 9}°`;
  }

  /* ---------- trend ---------- */
  const RNG = {
    '7 Days': ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
    '30 Days': ['Oct 28', 'Nov 4', 'Nov 11', 'Nov 18', 'Nov 25'],
    Season: ['Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov'],
  };
  function series() {
    const f = FIELDS[S.sel];
    if (S.sel === north && S.range === '7 Days') return { p: TREND7, a: [34, 41], b: [59, 69] };
    const r = rand(S.sel * 131 + S.range.length * 977),
      n = 88,
      p = [];
    let v = f.h * 0.5,
      w = 0;
    const ph = r() * 6;
    for (let i = 0; i < n; i++) {
      w = w * 0.72 + (r() - 0.5) * 5.4;
      const u = i / (n - 1),
        t = S.range === 'Season' ? 26 * Math.sin(Math.PI * (u * 0.92 + 0.05)) - 12 : 6 * Math.sin(u * 7 + ph);
      p.push([u, clamp(v + t + w, 4, 97)]);
    }
    let hi = 8,
      lo = 8;
    const g = (i) => p[i + 9][1] - p[i][1];
    for (let i = 8; i < n - 12; i++) if (g(i) > g(hi)) hi = i;
    lo = -1;
    for (let i = 6; i < n - 11; i++) if (Math.abs(i - hi) > 14 && (lo < 0 || g(i) < g(lo))) lo = i;
    return { p, a: [hi, hi + 9], b: [lo, lo + 9] };
  }
  let TR = null;
  function trend() {
    const el = $('trend'),
      W = el.clientWidth || 430,
      x0 = 34.5,
      x1 = W - 13.5,
      y = (v) => 157.2 - v * 1.4185,
      x = (u) => x0 + u * (x1 - x0),
      { p, a, b } = series();
    el.setAttribute('viewBox', `0 0 ${W} 190`);
    let s = `<defs><linearGradient id="ta" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#c3cf86" stop-opacity="0"/><stop offset="1" stop-color="#c3cf86" stop-opacity=".16"/></linearGradient><linearGradient id="tb" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity=".12"/></linearGradient></defs>`;
    for (const [q, g] of [
      [a, 'ta'],
      [b, 'tb'],
    ])
      s += `<rect x="${x(p[q[0]][0])}" y="${Math.min(y(p[q[0]][1]), y(p[q[1]][1])) + 12}" width="${x(p[q[1]][0]) - x(p[q[0]][0])}" height="${157.2 - Math.min(y(p[q[0]][1]), y(p[q[1]][1])) - 12}" fill="url(#${g})"/>`;
    for (const v of [100, 75, 50, 25, 0])
      s +=
        `<path d="M${x0} ${y(v)}H${x1}" stroke="#fff" stroke-opacity=".13" stroke-dasharray="4.5 4.200"/>` +
        `<text x="${x0 - 4}" y="${y(v) + 4.5}" text-anchor="end" fill="#8d918b">${v || ''}</text>`;
    for (const i of a)
      s += `<path d="M${x0} ${y(p[i][1])}H${x(p[i][0])}" stroke="#d6e08a" stroke-opacity=".85" stroke-dasharray="4 3.6"/>`;
    const d = (i, j) => {
      let o = '';
      for (let q = i; q <= j; q++) {
        const X = x(p[q][0]),
          Y = y(p[q][1]);
        if (q === i) o = `M${X.toFixed(1)} ${Y.toFixed(1)}`;
        else {
          const pX = x(p[q - 1][0]),
            pY = y(p[q - 1][1]),
            h = (X - pX) * 0.42;
          o += `C${(pX + h).toFixed(1)} ${pY.toFixed(1)} ${(X - h).toFixed(1)} ${Y.toFixed(1)} ${X.toFixed(1)} ${Y.toFixed(1)}`;
        }
      }
      return o;
    };
    const o = [a, b].sort((m, n) => m[0] - n[0]),
      c = (q) => (q === a ? '#dff391' : '#fff');
    for (const [i, j] of [
      [0, o[0][0]],
      [o[0][1], o[1][0]],
      [o[1][1], p.length - 1],
    ])
      s += `<path d="${d(i, j)}" fill="none" stroke="#7d817b" stroke-width="1.2"/>`;
    for (const q of o)
      s +=
        `<path d="${d(...q)}" fill="none" stroke="${c(q)}" stroke-width="1.5"/>` +
        q.map((i) => `<circle cx="${x(p[i][0])}" cy="${y(p[i][1])}" r="2.3" fill="${c(q)}"/>`).join('');
    const L = RNG[S.range],
      sp = (x1 - x0) / L.length;
    s +=
      L.map(
        (t, i) =>
          `<text x="${x0 + sp * (i + 0.53)}" y="184.5" text-anchor="middle" fill="#a3a7a1">${t}</text>`,
      ).join('') + '<g id="cur"></g>';
    el.innerHTML = s;
    el.setAttribute(
      'aria-label',
      `${FIELDS[S.sel].n} health index, ${S.range}: ends at ${Math.round(p[p.length - 1][1])} of 100. Arrow keys read the points.`,
    );
    TR = { p, x, y, i: -1, x0, x1, L };
    $('ttip').hidden = true;
  }
  const localX = (el, e) => {
    if (!isAngle()) {
      const r = el.getBoundingClientRect();
      return ((e.clientX - r.left) / r.width) * el.clientWidth;
    }
    const [sx] = toStage(e.clientX, e.clientY);
    let x = sx,
      n = el.parentElement;
    x -= n.offsetLeft + n.clientLeft + parseFloat(getComputedStyle(el).left);
    while ((n = n.offsetParent) && n !== screen_) x -= n.offsetLeft;
    return x;
  };
  function mark(i) {
    if (!TR) return;
    if (i < 0) {
      $('ttip').hidden = true;
      $('cur').innerHTML = '';
      TR.i = -1;
      return;
    }
    TR.i = i;
    const [u, v] = TR.p[i],
      X = TR.x(u),
      Y = TR.y(v),
      el = $('trend'),
      t = $('ttip');
    $('cur').innerHTML =
      `<path d="M${X} 14V157" stroke="#fff" stroke-opacity=".3"/><circle cx="${X}" cy="${Y}" r="3.5" fill="#1d201e" stroke="${'#dff391'}" stroke-width="1.5"/>`;
    t.textContent =
      TR.L[Math.min(TR.L.length - 1, Math.floor(u * TR.L.length))] + ': ' + Math.round(v) + ' of 100';
    t.hidden = false;
    t.style.left =
      clamp(
        el.offsetLeft + X || parseFloat(getComputedStyle(el).left) + X,
        70,
        el.parentElement.clientWidth - 70,
      ) + 'px';
    t.style.top = 77 + Y - 12 + 'px';
  }
  $('trend').addEventListener('pointermove', (e) => {
    const u = clamp((localX($('trend'), e) - TR.x0) / (TR.x1 - TR.x0), 0, 1);
    let b = 0;
    TR.p.forEach((q, i) => {
      if (Math.abs(q[0] - u) < Math.abs(TR.p[b][0] - u)) b = i;
    });
    mark(b);
  });
  $('trend').addEventListener('pointerleave', () => mark(-1));
  $('trend').addEventListener('blur', () => mark(-1));
  $('trend').addEventListener('keydown', (e) => {
    const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (d) {
      e.preventDefault();
      mark(clamp(TR.i + d, 0, TR.p.length - 1));
    }
  });

  /* ---------- stress zones ---------- */
  const RAMP = [
    [0, [205, 242, 154]],
    [20, [217, 229, 136]],
    [38, [223, 211, 119]],
    [52, [228, 191, 101]],
    [66, [235, 176, 83]],
    [78, [230, 154, 80]],
    [88, [223, 116, 79]],
    [100, [217, 86, 73]],
  ];
  const tint = (v) => {
    let i = 1;
    while (i < RAMP.length - 1 && v > RAMP[i][0]) i++;
    const [a, A] = RAMP[i - 1],
      [b, B] = RAMP[i],
      u = clamp((v - a) / (b - a), 0, 1);
    return `rgb(${A.map((c, k) => Math.round(c + (B[k] - c) * u))})`;
  };
  function grid() {
    if (S.sel === north && S.day === 26) return STRESS;
    const f = FIELDS[S.sel],
      r = rand(S.sel * 57 + 11),
      q = rand(S.sel * 57 + S.day),
      late = (S.day - 26) * 0.1,
      bl =
        S.sel === north
          ? [
              [14.5, 3, 4.5, 1.6, 90],
              [4, 0.5, 3, 1.2, 62],
            ]
          : Array.from({ length: 3 }, () => [
              r() * 18,
              r() * 4,
              2 + r() * 3,
              1 + r(),
              34 + (100 - f.h) * 1.5 * (0.6 + r() * 0.6),
            ]);
    return STRESS.map((row, y) =>
      row.map((_, x) => {
        let v = q() * 22;
        for (const [bx, by, rx, ry, a] of bl)
          v = Math.max(
            v,
            a * (1 + late * 1.1) * Math.exp(-(((x - bx - late * 3) / rx) ** 2 + ((y - by) / ry) ** 2) * 0.5) +
              q() * 12,
          );
        return Math.round(clamp(v, 2, 99));
      }),
    );
  }
  let G = STRESS;
  function cells() {
    G = grid();
    const el = $('cells');
    if (!el.children.length) el.innerHTML = '<i></i>'.repeat(95);
    G.flat().forEach((v, i) => (el.children[i].style.background = tint(v)));
    const all = G.flat(),
      hot = all.filter((v) => v > 78).length,
      ok = hot < 14,
      m = Math.round(all.reduce((a, b) => a + b) / 95);
    $('plant').textContent = ok ? 'Good for Planting' : 'Hold Planting';
    $('plant').classList.toggle('no', !ok);
    $('cells').setAttribute('role', 'img');
    $('cells').setAttribute(
      'aria-label',
      `Stress across 95 zones of ${FIELDS[S.sel].n}: average ${m}%, ${hot} zones under high stress`,
    );
    $('proj').textContent =
      `+${S.sel === north && S.day === 26 ? 12 : Math.max(2, Math.round(20 - m * 0.3))}% yield increase based on projection`;
    $('dayT').textContent = 'November ' + S.day;
  }
  $('cells').addEventListener('pointerover', (e) => {
    const i = [...$('cells').children].indexOf(e.target);
    if (i < 0) return;
    const c = e.target,
      t = $('ctip');
    t.textContent = `Zone ${'ABCDE'[(i / 19) | 0]}${(i % 19) + 1}: ${G.flat()[i]}% stress`;
    t.hidden = false;
    t.style.left =
      clamp(
        $('cells').offsetLeft + c.offsetLeft - (phone() ? $('cells').offsetLeft : 0) + 7,
        66,
        c.closest('.box').clientWidth - 66,
      ) + 'px';
    t.style.top = $('cells').offsetTop + c.offsetTop - (phone() ? $('cells').offsetTop : 0) - 7 + 'px';
  });
  $('cells').addEventListener('pointerleave', () => ($('ctip').hidden = true));

  /* ---------- field list and tabs ---------- */
  const hc = (h) => (h > 84 ? '#cdf08c' : h > 69 ? '#e0cf72' : '#e99c50');
  function list() {
    const o = FIELDS.map((f, i) => [f, i]).sort((a, b) => b[0].h - a[0].h || a[1] - b[1]);
    $('pF').innerHTML = o
      .map(
        ([f, i]) =>
          `<button type="button" data-i="${i}" aria-current="${i === S.sel}"><span>${esc(f.n)}</span><i style="--w:${f.h}%;--c:${hc(f.h)}"></i>${f.h}%<small>${f.a} ha</small></button>`,
      )
      .join('');
  }
  $('pF').onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const i = +b.dataset.i;
    select(i, true);
    $('pF').querySelector(`[data-i="${i}"]`)?.focus({ preventScroll: true });
    if (phone()) box.scrollIntoView({ block: 'center', behavior: still.matches ? 'auto' : 'smooth' });
  };
  const tab = (f) => {
    for (const [t, p, on] of [
      ['tO', 'pO', !f],
      ['tF', 'pF', f],
    ]) {
      $(t).setAttribute('aria-selected', String(on));
      $(t).tabIndex = on ? 0 : -1;
      $(p).hidden = !on;
    }
    $('left').scrollTop = 0;
    if (!f) trend();
  };
  $('tO').onclick = () => tab(false);
  $('tF').onclick = () => tab(true);
  for (const t of ['tO', 'tF'])
    $(t).onkeydown = (e) => {
      if (/Arrow(Left|Right)/.test(e.key)) {
        const f = t === 'tO';
        tab(f);
        $(f ? 'tF' : 'tO').focus();
      }
    };

  /* ---------- machines ---------- */
  const wheel = (x, y, r, n) => {
    let lug = '';
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.2832,
        c = Math.cos(a),
        s = Math.sin(a),
        b = a + 0.13;
      lug += `M${(x + c * r).toFixed(1)} ${(y + s * r).toFixed(1)}L${(x + Math.cos(b) * (r - 2.6)).toFixed(1)} ${(y + Math.sin(b) * (r - 2.6)).toFixed(1)}`;
    }
    return `<circle cx="${x}" cy="${y}" r="${r}"/><circle cx="${x}" cy="${y}" r="${r - 2.8}"/><circle cx="${x}" cy="${y}" r="${(r * 0.56).toFixed(1)}"/><circle cx="${x}" cy="${y}" r="${(r * 0.28).toFixed(1)}"/><circle cx="${x}" cy="${y}" r="${(r * 0.1).toFixed(1)}"/><path d="${lug}"/>`;
  };
  const ART = {
    T:
      `<path d="M12 45 9.5 30q-.5-3.5 3-4.5L42 20.5h8M10 33l32-4M12.5 26l1 6.5M15 45q-2-9 5-14M20 27.5l12-2M20 29.7l12-2M20 32l12-2M50 20.5 53 4h27l4.5 21M56.5 7H78l3.5 17M50.5 8 47 38h13M52 4.5 51 3h31l-1.5 2M67 7v31M74 2.5V.500h4v2M44 20V8.5M46.500 20V7l1.5-1.500M57 24l4-3 2 8h5M61 21l-3.5-4M55 38v14h11V38M56.5 42h8M56.5 46h8M55 52h11M42 38h13M42 48h13M66 25q9-6 22-3l9 5q3 2 3.5 6l-2.5.5q-6-8-18-6.5-9 1.5-13 10M3 37h8v7H3zM3 40.5h8M0 38.5h3v4H0z"/>` +
      wheel(28, 50, 13, 18) +
      wheel(82, 44.5, 19, 26),
    S:
      `<path d="M9 44V11q0-3 3-3h5q3 0 3 3v33M9 15h11M9 20h11M9 25h11M9 30h11M9 35h11M9 40h11M22 44q-1.5-24 9-29 5-2 9 1v28M27 44V33h12v11M29 33v-5h8v5M31 28v-9M44 42V29h13v13zM44 34h13M20 46h64M22 51h48M20 46 6 47l-5 7h14l7-3M8 54v7M4 61h8M36 46v5M50 46v5M58 45 92 21M64 46 96 24M92 5v36M96 5v36M90 5h9M96 22l5 5v13"/><path d="M24 6 108 11M24 11l82 6M24 6v5M108 11l3 1v7l-5-2v-6M28 6.500l5 5M36 7l5 5M44 7.500l5 5M52 8l5 5M60 8.500l5 5M68 9l5 5M76 9.500l5 5M84 10l5 5.500M100 11l5 6M32 12v3.500M42 12.800v3.500M52 13.500v3.500M62 14.300v3.500M72 15v3.500M82 15.700v3.500M101 17v4M106 17v4"/><path d="M66 41q4-12 17-12t17 13"/>` +
      wheel(83, 48, 14, 22),
  };
  const MC = {
    T: {
      id: 'mT',
      n: 'Tractor T-04',
      t: '18.11.2026, 09:42',
      st: 'Online',
      f: 'Mill Field',
      job: 'Cultivating',
      a: 6,
      b: 23,
      p: 0.577,
      tank: 'Fuel',
      v0: 82,
      v1: 50.8,
      ha: 21.5,
      sp: 8,
      step: [
        [0.033, 0.845],
        [0.2, 0.845],
        [0.2, 0.47],
        [0.446, 0.47],
        [0.446, 0.72],
        [0.66, 0.72],
        [0.66, 0.285],
        [0.95, 0.285],
      ],
    },
    S: {
      id: 'mS',
      n: 'Sprayer S-01',
      t: '18.11.2026, 09:40',
      st: 'Working',
      f: 'Low Field',
      job: 'Spraying',
      a: 7,
      b: 17,
      p: 0.364,
      tank: 'Tank',
      v0: 88,
      v1: -41.1,
      ha: 18.7,
      sp: 6,
      step: [
        [0.033, 0.315],
        [0.234, 0.315],
        [0.234, 0.75],
        [0.514, 0.75],
        [0.514, 0.405],
        [0.745, 0.405],
        [0.745, 0.775],
        [0.95, 0.775],
      ],
    },
  };
  const hr = (h) => {
    h = Math.round(h) % 24;
    return String(h % 12 || 12).padStart(2, '0') + (h < 12 ? ' AM' : ' PM');
  };
  const clock = (h) => {
    const m = Math.round(h * 60);
    return `${(m / 60) | 0}:${String(m % 60).padStart(2, '0')}`;
  };
  const read = (m, p = m.p) => {
    const base0 = m.step.find((q, i) => i % 2 && q[0] >= 0.033 + p * 0.917) || m.step[7],
      ref = m.step.find((q, i) => i % 2 && q[0] >= 0.033 + m.p0 * 0.917) || m.step[7];
    const v = m.st === 'Paused' ? 0 : Math.max(2, Math.round(m.sp + (ref[1] - base0[1]) * 9));
    return { lv: Math.round(clamp(m.v0 + (m.v1 - m.v0) * p, 3, 100)), ha: (m.ha * p).toFixed(1), v };
  };
  for (const m of Object.values(MC)) m.p0 = m.p;
  const mw = (el) => (el.clientWidth > 215 ? el.clientWidth - 32 : 175);
  function mach(k) {
    const m = MC[k],
      el = $(m.id),
      W = (m.w = mw(el)),
      HH = 61.4;
    let g = '';
    for (let i = 0; i < 8; i++) g += `M${((i * (W - 5.6)) / 7 + 0.5).toFixed(1)} 0V${HH}`;
    for (let i = 0; i < 5; i++) g += `M0 ${(i * 15.35).toFixed(1)}H${W - 1}`;
    const P = m.step.map((q) => [q[0] * W, q[1] * HH]);
    el.innerHTML = `<h2>${m.n}</h2><time>${m.t}</time><button type="button" class="arr" data-sheet="${k}" aria-label="Open ${m.n}">${ARR}</button><svg class="art" viewBox="0 0 112 64" aria-hidden="true">${ART[k]}</svg><span class="st"></span><span class="gps"><svg class="i" viewBox="0 0 24 24"><path d="M2.5 9.200a14 14 0 0 1 19 0M5.7 12.800a9.3 9.300 0 0 1 12.6 0M8.9 16.200a4.7 4.700 0 0 1 6.2 0M12 19.3v.1"/></svg>GPS · LTE</span>
  <svg class="step" viewBox="0 0 ${W} 63" role="img" aria-label="Work rate through the shift"><path d="${g}" stroke="#fff" stroke-opacity=".085" fill="none"/><path d="M${P.map((q) => q.map((v) => v.toFixed(1)).join(' ')).join('L')}" fill="none" stroke="#d9f59b" stroke-width="1.3"/><g class="d"></g></svg>
  <p class="hrs"><span>${hr(m.a)}</span><span>${hr(m.b)}</span></p><input type="range" min="0" max="1000" aria-label="${m.n} time of day"><dl><div><dt>${m.tank}</dt><dd class="lv"></dd></div><div><dt>Area</dt><dd class="ar"></dd></div><div><dt>Speed</dt><dd class="sp"></dd></div></dl>`;
    const r = el.querySelector('input');
    r.value = m.p * 1000;
    r.oninput = () => {
      m.p = r.value / 1000;
      upd(k, true);
    };
    upd(k);
  }
  function upd(k, moving) {
    const m = MC[k],
      el = $(m.id),
      o = read(m),
      q = (s) => el.querySelector(s),
      s = q('.st');
    s.textContent = m.st;
    s.className = 'st' + ({ Working: ' w', Paused: ' p' }[m.st] || '');
    q('.lv').textContent = o.lv + '%';
    q('.ar').textContent = o.ha + ' ha';
    q('.sp').textContent = o.v + ' km/h';
    const r = q('input');
    r.style.setProperty('--p', (m.p * 97 + 1.5).toFixed(1) + '%');
    r.setAttribute('aria-valuetext', clock(m.a + (m.b - m.a) * m.p));
    const x = moving ? 0.033 + m.p * 0.917 : 0.95,
      i = m.step.findIndex((t, j) => j % 2 && t[0] >= x - 1e-6),
      y = m.step[i < 0 ? 7 : i][1];
    q('.d').innerHTML =
      `<circle cx="${x * m.w}" cy="${y * 61.4}" r="6" fill="#d9f59b" fill-opacity=".28" stroke="#d9f59b" stroke-opacity=".7"/><circle cx="${x * m.w}" cy="${y * 61.4}" r="2.5" fill="#fff"/>`;
  }
  mach('T');
  mach('S');

  /* ---------- irrigation ---------- */
  const IR = [
      [-2, 1, 1.5, -1],
      [-1, -2, 2, -2.5],
    ],
    sg = (v) => (v > 0 ? '+' : '') + v + 'm';
  const CLK =
    '<svg class="i" viewBox="0 0 12 12"><circle cx="6" cy="6" r="5.2"/><path d="M6 3v3.2l1.800 1"/></svg>';
  function irr() {
    $('iT').innerHTML =
      `<colgroup><col style="width:17.3%"><col style="width:20.8%"><col style="width:20.8%"><col style="width:20.8%"><col></colgroup><thead><tr><th>Zone</th>${[1, 2, 3, 4].map((n) => `<th>Z${n}</th>`).join('')}</tr></thead><tbody>${IR.map((r, i) => `<tr><th scope="row">Zone ${'AB'[i]}</th>${r.map((v) => (v > 0 ? `<td class="l">${CLK}${sg(v)}</td>` : `<td>${v ? sg(v) : '0m'}</td>`)).join('')}</tr>`).join('')}</tbody>`;
    $('iV').textContent = Math.max(...IR.flat().map(Math.abs));
  }
  irr();

  /* ---------- yield ---------- */
  let kg = 142580,
    YB = -1;
  const yv = (n) => {
    const s = n.toLocaleString('en-US');
    return s.slice(0, -3) + '<i>' + s.slice(-3) + '</i>';
  };
  const slot = (i) => {
      const m = 360 + i * 30;
      return clock(m / 60);
    },
    kgAt = (i) => Math.round((YIELD[i] * 9120) / 10) * 10;
  function bars() {
    const el = $('bars'),
      W = el.clientWidth || 328,
      n = YIELD.length,
      w = W / n;
    el.setAttribute('viewBox', `0 0 ${W} 74`);
    let s =
      '<defs><linearGradient id="yg" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#b4d383" stop-opacity=".45"/><stop offset=".3" stop-color="#b0cf80"/><stop offset=".8" stop-color="#b3d283"/><stop offset="1" stop-color="#b3d283" stop-opacity=".8"/></linearGradient><linearGradient id="yf" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity=".09"/></linearGradient></defs><rect width="' +
      W +
      '" height="71" fill="url(#yf)"/>';
    for (let i = 0; i <= n; i++)
      s += `<path d="M${(i * w).toFixed(1)} 0V71" stroke="#dfe5de" stroke-opacity=".3" stroke-width=".9"/>`;
    s += `<path d="M0 12H${W}" stroke="#fff" stroke-opacity=".17" stroke-dasharray="3 3"/>`;
    YIELD.forEach((v, i) => {
      const x = i * w,
        y = 71 - v * 71,
        hot = YB < 0 ? i === 17 || i === 19 : i === YB;
      if (hot)
        s += `<rect x="${x}" y="0" width="${w + 1}" height="71" fill="url(#yg)" stroke="#bfe08a" stroke-width=".7"/>`;
      s += `<path d="M${x + 1} ${y.toFixed(1)}h${(w - 2).toFixed(1)}" stroke="${hot ? '#fff' : '#b6bbb5'}" stroke-width="${hot ? 1.2 : 0.9}"/><circle cx="${x + w / 2}" cy="${y.toFixed(1)}" r="1.5" fill="${hot ? '#fff' : '#c4c9c3'}"/>`;
    });
    el.innerHTML = s;
    el.setAttribute(
      'aria-label',
      'Harvest per half hour from 6:00 to 18:00. Best at ' +
        slot(19) +
        ', ' +
        kgAt(19).toLocaleString('en-US') +
        ' kg. Arrow keys read the bars.',
    );
    const t = $('ytip');
    t.hidden = YB < 0;
    if (YB >= 0) {
      t.textContent = `${slot(YB)}: ${kgAt(YB).toLocaleString('en-US')} kg`;
      const cs = getComputedStyle(el);
      t.style.left =
        clamp(parseFloat(cs.left) + (YB + 0.5) * w, 64, el.parentElement.clientWidth - 64) + 'px';
      t.style.top = parseFloat(cs.top) - 4 + 'px';
    }
  }
  $('bars').addEventListener('pointermove', (e) => {
    const i = clamp(
      Math.floor((localX($('bars'), e) / $('bars').clientWidth) * YIELD.length),
      0,
      YIELD.length - 1,
    );
    if (i !== YB) {
      YB = i;
      bars();
    }
  });
  $('bars').addEventListener('pointerleave', () => {
    YB = -1;
    bars();
  });
  $('bars').addEventListener('blur', () => {
    YB = -1;
    bars();
  });
  $('bars').addEventListener('keydown', (e) => {
    const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (d) {
      e.preventDefault();
      YB = clamp(YB + d, 0, YIELD.length - 1);
      bars();
    }
  });
  const count = () => ($('yV').innerHTML = yv(kg));
  count();
  setInterval(() => {
    if (document.hidden) return;
    kg += 1 + Math.floor(Math.random() * 6);
    count();
  }, 6000);

  /* ---------- menus ---------- */
  const opts = (a, cur) =>
    a
      .map(
        (v) =>
          `<button type="button" role="menuitemradio" aria-checked="${v === cur}" data-v="${v}">${v}</button>`,
      )
      .join('');
  const AL = [
    ['High stress in North Field', 'Zones D13 to D17 passed 85%', north],
    ['Sprayer tank at 41%', 'Refill before the next pass', FIELDS.findIndex((f) => f.n === 'Low Field')],
    [
      'East Gold health at 52%',
      'Lowest of all fields this week',
      FIELDS.findIndex((f) => f.n === 'East Gold'),
    ],
  ];
  const POP = {
    rng: () => opts(Object.keys(RNG), S.range),
    day: () =>
      opts(
        [26, 25, 24, 23, 22, 21, 20].map((d) => 'November ' + d),
        'November ' + S.day,
      ),
    net: () =>
      '<p><b>All links are up</b>Weather station, 14 soil probes and both machines reported in the last minute.</p><p><b>Signal</b>GPS strong, LTE 3 of 4 bars</p>',
    bell: () =>
      AL.length
        ? AL.map(
            (a, i) =>
              `<button type="button" data-a="${i}"><span>${a[0]}<br><small>${a[1]}</small></span></button>`,
          ).join('')
        : '<p>No new alerts.</p>',
    me: () =>
      '<p><b>Farm manager</b>Willow Bend Farm, 248 ha</p><p>Everything on this screen is sample data. Changes last until you reload.</p>',
  };
  let open = null;
  function shut() {
    if (!open) return;
    $(open).hidden = true;
    document.querySelector(`[data-pop=${open}]`)?.setAttribute('aria-expanded', 'false');
    open = null;
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-pop]'),
      s = e.target.closest('[data-sheet]');
    if (b) {
      const k = b.dataset.pop,
        same = open === k;
      shut();
      if (!same) {
        open = k;
        $(k).innerHTML = POP[k]();
        $(k).hidden = false;
        b.setAttribute('aria-expanded', 'true');
        if (k === 'bell') $('dot').hidden = true;
        ($(k).querySelector('[aria-checked=true]') || $(k).querySelector('button'))?.focus({
          preventScroll: true,
        });
      }
      return;
    }
    if (s) {
      back = s;
      shut();
      sheet(s.dataset.sheet);
      return;
    }
    const o = e.target.closest('.pop button');
    if (o && open) {
      const k = open;
      shut();
      if (k === 'rng') {
        S.range = o.dataset.v;
        $('rngT').textContent = S.range;
        trend();
      } else if (k === 'day') {
        S.day = +o.dataset.v.slice(9);
        cells();
      } else if (k === 'bell') select(AL[+o.dataset.a][2], true);
      document.querySelector(`[data-pop=${k}]`).focus({ preventScroll: true });
      return;
    }
    if (open && !e.target.closest('.pop')) shut();
    if (!e.target.closest('.find')) $('qr').hidden = true;
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (open) {
        const k = open;
        shut();
        document.querySelector(`[data-pop=${k}]`).focus();
      } else if (!$('sheet').hidden) hideSheet();
    }
    const p = e.target.closest('.pop:not(#qr)'),
      d = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (p && d) {
      e.preventDefault();
      const b = [...p.querySelectorAll('button')];
      b[(b.indexOf(e.target) + d + b.length) % b.length]?.focus();
    }
    if (e.key === '/' && !/INPUT/.test(e.target.tagName)) {
      e.preventDefault();
      $('q').focus();
    }
  });

  /* search */
  let hits = [],
    hi = 0;
  const q = $('q'),
    qr = $('qr');
  function find() {
    const t = q.value.trim().toLowerCase();
    if (!t) {
      qr.hidden = true;
      q.setAttribute('aria-expanded', 'false');
      return;
    }
    hits = [
      ...FIELDS.map((f, i) => ({ n: f.n, s: f.crop + ', ' + f.h + '%', go: () => select(i, true) })),
      ...Object.entries(MC).map(([k, m]) => ({ n: m.n, s: m.st, go: () => sheet(k) })),
      { n: 'Irrigation Offset', s: 'Zones A and B', go: () => sheet('irr') },
    ]
      .filter((h) => (h.n + ' ' + h.s).toLowerCase().includes(t))
      .slice(0, 6);
    hi = 0;
    qr.innerHTML = hits.length
      ? hits
          .map(
            (h, i) =>
              `<button type="button" role="option" tabindex="-1" class="${i ? '' : 'at'}" data-h="${i}"><span>${esc(h.n)}</span><small>${esc(h.s)}</small></button>`,
          )
          .join('')
      : '<p>No field or machine matches.</p>';
    qr.hidden = false;
    q.setAttribute('aria-expanded', 'true');
  }
  const take = (i) => {
    if (!hits[i]) return;
    const h = hits[i];
    q.value = '';
    qr.hidden = true;
    q.setAttribute('aria-expanded', 'false');
    q.blur();
    back = null;
    h.go();
  };
  q.oninput = find;
  q.onfocus = find;
  q.onkeydown = (e) => {
    const d = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (d && hits.length) {
      e.preventDefault();
      hi = (hi + d + hits.length) % hits.length;
      [...qr.children].forEach((b, i) => b.classList.toggle('at', i === hi));
    } else if (e.key === 'Enter') take(hi);
    else if (e.key === 'Escape') {
      q.value = '';
      find();
    }
  };
  qr.onpointerdown = (e) => {
    const b = e.target.closest('[data-h]');
    if (b) {
      e.preventDefault();
      take(+b.dataset.h);
    }
  };

  /* ---------- sheets ---------- */
  let shown = '',
    back = null;
  const kv = (a) =>
    `<div class="kv">${a.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('')}</div>`;
  const SH = {
    field() {
      const f = FIELDS[S.sel],
        all = G.flat(),
        hot = all.filter((v) => v > 78).length;
      return [
        f.n,
        `${f.crop}, ${f.a} ha`,
        kv([
          ['Health', f.h + '%'],
          ['This week', (f.d > 0 ? '+' : '') + f.d + '%'],
          ['Area', f.a + ' ha'],
          ['High stress', hot + ' zones'],
          ['Humidity', $('hum').textContent],
          ['Air', $('tmp').textContent],
        ]) +
          `<div class="acts"><button type="button" class="go1" data-do="zoom">Zoom to field</button><button type="button" data-do="ndvi">Show NDVI</button><button type="button" data-do="tractor">Send tractor</button></div>`,
      ];
    },
    ai() {
      const f = FIELDS[S.sel],
        all = G.flat(),
        mx = Math.max(...all),
        i = all.indexOf(mx),
        av = Math.round(all.reduce((a, b) => a + b) / 95),
        z0 = `${'ABCDE'[(i / 19) | 0]}${(i % 19) + 1}`;
      return [
        'AI Insights for ' + f.n,
        'Sample insights, written in advance. No AI is running here.',
        `<ul><li><b>${mx > 78 ? `Water zone ${z0} first` : 'No zone needs water today'}</b>${mx > 78 ? `Stress peaks there at ${mx}% and falls off within a few zones. A longer run on that line should cover it.` : `The highest reading is ${mx}% in zone ${z0}, inside the normal range.`}</li><li><b>${av < 45 ? 'Planting can go ahead' : 'Hold planting for now'}</b>Average stress is ${av}% on November ${S.day}, against a limit of 45%.</li><li><b>Health is ${f.d >= 0 ? 'up' : 'down'} ${Math.abs(f.d)}% this week</b>${f.d >= 0 ? 'Keep the current spray and irrigation plan.' : 'Check the field edge on foot before the next spray.'}</li></ul><div class="acts"><button type="button" class="go1" data-do="irr">Adjust irrigation</button><button type="button" data-do="ndvi">Show NDVI</button></div>`,
      ];
    },
    irr() {
      return [
        'Irrigation Offset',
        'Minutes added to or taken from each run. Steps of half a minute.',
        IR.map(
          (r, i) =>
            `<div class="zr"><span>Zone ${'AB'[i]}</span>${r.map((v, j) => `<div><button type="button" data-z="${i},${j},.5" aria-label="Zone ${'AB'[i]}, Z${j + 1}: add half a minute">+</button><b>${v ? sg(v) : '0m'}</b><button type="button" data-z="${i},${j},-.5" aria-label="Zone ${'AB'[i]}, Z${j + 1}: take off half a minute">−</button></div>`).join('')}</div>`,
        ).join('') +
          '<div class="acts"><button type="button" data-do="zero">Set all to zero</button><button type="button" data-do="orig">Undo changes</button></div>',
      ];
    },
    yld() {
      const b = [...YIELD.keys()].sort((x, y) => YIELD[y] - YIELD[x])[0];
      return [
        'Live Yield Volume',
        'Today, 6:00 to 18:00',
        kv([
          ['Harvested', kg.toLocaleString('en-US') + ' kg'],
          ['Best half hour', slot(b)],
          ['Peak', kgAt(b).toLocaleString('en-US') + ' kg'],
          ['Per hectare', Math.round(kg / 21.5).toLocaleString('en-US') + ' kg'],
          ['Average', Math.round(kg / 25).toLocaleString('en-US') + ' kg'],
          ['Target', '150,000 kg'],
        ]) + `${Math.min(100, Math.round(kg / 1500))}% of today's target is in.`,
      ];
    },
  };
  for (const k of 'TS')
    SH[k] = () => {
      const m = MC[k],
        o = read(m);
      return [
        m.n,
        `${m.job} in ${m.f}`,
        kv([
          ['Status', m.st],
          [m.tank, o.lv + '%'],
          ['Speed', o.v + ' km/h'],
          ['Covered', o.ha + ' ha'],
          ['Time', clock(m.a + (m.b - m.a) * m.p)],
          ['Shift ends', hr(m.b)],
        ]) +
          `<div class="acts"><button type="button" class="go1" data-do="where${k}">Show on map</button><button type="button" data-do="pause${k}">${m.st === 'Paused' ? 'Resume' : 'Pause'}</button></div>`,
      ];
    };
  function sheet(k) {
    shown = k;
    const [t, n, b] = SH[k](),
      el = $('sheet');
    el.innerHTML = `<button type="button" class="x" aria-label="Close"><svg class="i" viewBox="0 0 12 12"><path d="m1.5 1.500 9 9M10.5 1.500l-9 9"/></svg></button><h2 id="shT">${esc(t)}</h2><p class="note">${esc(n)}</p>${b}`;
    const was = el.hidden;
    el.hidden = false;
    if (was) {
      el.scrollTop = 0;
      el.querySelector('.x').focus({ preventScroll: true });
    }
  }
  function hideSheet() {
    if ($('sheet').hidden) return;
    $('sheet').hidden = true;
    (back?.isConnected
      ? back
      : back
        ? document.querySelector(`[data-sheet=${shown}]`)
        : $('tag').hidden
          ? $('home')
          : $('tag')
    )?.focus({ preventScroll: true });
    back = null;
  }
  const byName = (n) => FIELDS.findIndex((f) => f.n === n);
  $('sheet').onclick = (e) => {
    if (e.target.closest('.x')) return hideSheet();
    const zb = e.target.closest('[data-z]'),
      a = e.target.closest('[data-do]')?.dataset.do;
    if (zb) {
      const [i, j, d] = zb.dataset.z.split(',').map(Number),
        l = zb.getAttribute('aria-label');
      IR[i][j] = clamp(IR[i][j] + d, -10, 10);
      irr();
      sheet('irr');
      $('sheet').querySelector(`[aria-label="${l}"]`).focus();
      return;
    }
    if (!a) return;
    e.stopPropagation();
    if (a === 'zero' || a === 'orig') {
      [
        [-2, 1, 1.5, -1],
        [-1, -2, 2, -2.5],
      ].forEach((r, i) => r.forEach((v, j) => (IR[i][j] = a === 'zero' ? 0 : v)));
      irr();
      sheet('irr');
      $('sheet').querySelector(`[data-do=${a}]`).focus();
    } else if (a === 'irr') sheet('irr');
    else if (a === 'zoom') {
      hideSheet();
      flyTo(S.sel, 2.2);
    } else if (a === 'ndvi') {
      hideSheet();
      layer('ndvi');
    } else if (a === 'tractor') {
      const f = FIELDS[S.sel];
      MC.T.f = f.n;
      MC.T.st = 'Working';
      upd('T', MC.T.p !== MC.T.p0);
      hideSheet();
      toast(`Tractor T-04 is set to ${f.n} (demo)`);
    } else if (a.startsWith('where')) {
      hideSheet();
      select(byName(MC[a[5]].f), true);
      if (phone()) box.scrollIntoView({ block: 'center' });
    } else if (a.startsWith('pause')) {
      const m = MC[a[5]];
      if (m.st === 'Paused') m.st = m.was;
      else {
        m.was = m.st;
        m.st = 'Paused';
      }
      upd(a[5], m.p !== m.p0);
      sheet(a[5]);
      $('sheet').querySelector(`[data-do=${a}]`).focus();
    }
  };
  let tt;
  function toast(t) {
    const e = $('toast');
    e.textContent = t;
    e.classList.add('on');
    clearTimeout(tt);
    tt = setTimeout(() => e.classList.remove('on'), 3200);
  }

  /* ---------- start ---------- */
  $('views').onclick = (e) => {
    const v = e.target.closest('button')?.dataset.v;
    if (!v) return;
    S.view = v;
    try {
      localStorage.setItem('farm-view', v);
    } catch {}
    S.ready = 0;
    size();
  };
  addEventListener('resize', size);
  desk();
  layer('satellite');
  size();
  select(S.sel);
  document.fonts?.ready.then(() => {
    trend();
    draw();
  });
}
