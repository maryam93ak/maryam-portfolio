/* One field of 490 marks: 300 interviews, 140 surveys, 50 usability tests and focus groups.
   The same marks rearrange into a new picture for every section. Decoration only; all content is in the HTML. */
(() => {
  'use strict';
  const R = document.documentElement;
  R.classList.add('js');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  // some browsers block storage (cookies off, in-app browsers): then the page simply forgets the visitor's choice
  const store = { get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* not kept */ } } };
  // my own visits stay out of the visitor count: open any page with ?count=off once in each browser (?count=on undoes it).
  // runs before the analytics script, which reads window.vaq when it loads
  const ask = new URLSearchParams(location.search).get('count');
  if (ask === 'off' || ask === 'on') {
    store.set('count', ask === 'off' ? 'off' : null);
    const u = new URL(location.href); u.searchParams.delete('count'); history.replaceState(history.state, '', u);
  }
  window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };
  window.va('beforeSend', (e) => (store.get('count') === 'off' ? null : e));
  if (store.get('count') === 'off') {
    const mp = document.querySelector('footer.site .motion-pill');
    if (mp) mp.before('Your visits are not counted. ');
  }
  R.dataset.motion = store.get('motion') || (reduce.matches ? 'off' : 'on');
  R.dataset.plain = 'off'; store.set('plain', null);
  const motionOn = () => R.dataset.motion === 'on';
  const plainOn = () => R.dataset.plain === 'on';
  // a finger on the screen: the page is never scrolled under it (a phone keeps its own place while a finger is down,
  // so a scroll then would be undone and the page would seem stuck)
  let touching = false, touchEndAt = 0;
  addEventListener('touchstart', () => { touching = true; }, { passive: true });
  const lift = (e) => { if (!e.touches || !e.touches.length) { touching = false; touchEndAt = performance.now(); } };
  addEventListener('touchend', lift, { passive: true }); addEventListener('touchcancel', lift, { passive: true });
  // a touch whose end never arrives (a swipe back, the page put away, a switch to a trackpad or keys) does not count
  const unstick = () => { if (touching) { touching = false; touchEndAt = performance.now(); } };
  ['pageshow', 'blur', 'wheel', 'keydown'].forEach((t) => addEventListener(t, unstick, { passive: true }));
  document.addEventListener('visibilitychange', unstick);
  // the screen height the page is laid out for. On phones the address bar slides in and out as you scroll, changing
  // the window's height by a few dozen pixels; the layout ignores that, so nothing on the page moves when the bar slides.
  // A real change (turning the phone, a new window size) still lays the page out again
  const touchUI = matchMedia('(hover: none) and (pointer: coarse)');
  let SW = innerWidth, SH = innerHeight, barOnly = false, realAt = -1e4, BAR = 0;
  addEventListener('resize', () => {
    // never taller than the screen, and a real change (a rotation can arrive in two steps) is never taken for the bar
    barOnly = touchUI.matches && innerWidth === SW && innerHeight >= SH && innerHeight - SH < 120 && performance.now() - realAt > 1000;
    if (barOnly) BAR = Math.max(BAR, innerHeight - SH);
    else { if (innerWidth !== SW) BAR = 0; SW = innerWidth; SH = innerHeight; realAt = performance.now(); }
  });

  const rng =(seed) => () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const lerp = (a, b, t) => a + (b - a) * t;

  // the page loops. Past the true end there is a short stretch: scrolling into it, the last screen fades out, the marks
  // gather back into the opening's orbit (see blend) and the opening fades in where it sits at the top. At the end of
  // the stretch you are simply at the top, carrying on. Stop halfway and it finishes the way you were going; jump
  // straight to the bottom (End key, scrollbar) and you land on the true end, not in the loop.
  // The opening's face here is for the eyes only: hidden from screen readers, not focusable, no second h1.
  const LOOP = (() => {
    const hero = document.getElementById('arrival'), foot = document.querySelector('footer.site'), main = document.getElementById('main');
    if (!hero || !foot || !main) return null;
    const face = hero.cloneNode(true);
    face.removeAttribute('id'); face.removeAttribute('data-marks'); face.removeAttribute('data-label'); face.removeAttribute('aria-labelledby');
    face.classList.add('loop-face'); face.setAttribute('aria-hidden', 'true'); face.inert = true;
    face.querySelectorAll('[id]').forEach((e) => e.removeAttribute('id'));
    face.querySelectorAll('[data-rise]').forEach((e) => e.classList.add('in'));
    face.querySelectorAll('a, button').forEach((e) => e.setAttribute('tabindex', '-1'));
    const h1 = face.querySelector('h1');
    if (h1) { const d = document.createElement('div'); d.className = 'h1-again'; d.innerHTML = h1.innerHTML; h1.replaceWith(d); }
    const gap = document.createElement('section');
    gap.id = 'again'; gap.className = 'loop-gap'; gap.dataset.marks = 'scatter'; gap.dataset.label = 'Hello'; gap.dataset.part = 'arrival'; gap.dataset.loop = '';
    gap.setAttribute('aria-hidden', 'true');
    foot.after(gap); document.body.appendChild(face);
    let lastY = scrollY, dir = 0, idleT = 0, gliding = false, shown = -1, wrapAt = -1e4;
    // end: where the stretch starts; top: the furthest you can actually scroll into it (with the address bar hidden
    // the window is a little taller, so the very last pixels of the stretch cannot be reached)
    const geo = () => { const z = gap.offsetHeight, end = gap.offsetTop - SH, top = Math.min(end + z - BAR, R.scrollHeight - innerHeight); return { z, end, top }; };
    function paint() {
      const { end, top } = geo(), p = top > end ? clamp((scrollY - end) / (top - end)) : 0; // over the reachable stretch, so the fade is whole at the wrap
      const out = 1 - smooth(.04, .55, p), inn = smooth(.38, .92, p); // a brief overlap, so the screen is never bare
      const k = out.toFixed(3) + '|' + inn.toFixed(3);
      if (k === shown) return p;
      shown = k;
      main.style.opacity = out < .9995 ? out.toFixed(3) : ''; foot.style.opacity = main.style.opacity; // (rounds to 1: no opacity at all)
      face.style.opacity = inn.toFixed(3); face.style.visibility = inn > 0 ? 'visible' : 'hidden';
      return p;
    }
    // finish a stop halfway, the way you were going. The glide is over when it arrives, when a finger takes the page
    // back, or when the page stops moving, so nothing waits on a fixed clock
    function glide(p) {
      const g = geo(), fwd = dir ? dir > 0 : p >= .5, to = fwd ? g.top : g.end;
      gliding = true;
      const t0 = performance.now(); let seen = scrollY, still = t0;
      scrollTo({ top: to, behavior: motionOn() ? 'smooth' : 'instant' });
      const check = (now) => {
        if (touching || Math.abs(scrollY - to) < 2 || now - t0 > 1500) { gliding = false; return; }
        if (scrollY !== seen) { seen = scrollY; still = now; } else if (now - still > 150) { gliding = false; return; }
        requestAnimationFrame(check);
      };
      requestAnimationFrame(check);
    }
    let endAt = -1e4; // the browser's own glide to the bottom can run on after a correction, so the true end holds for a moment
    addEventListener('keydown', (e) => { if (e.key === 'End' || (e.key === 'ArrowDown' && (e.metaKey || e.ctrlKey))) endAt = performance.now(); });
    ['wheel', 'touchstart'].forEach((t) => addEventListener(t, () => { endAt = -1e4; }, { passive: true }));
    function onScroll() {
      const y = scrollY, { z, end, top } = geo();
      if (performance.now() - endAt < 1200 && y > end - 2) { lastY = end; dir = 0; clearTimeout(idleT); if (y > end + .5) scrollTo({ top: end, behavior: 'instant' }); paint(); return; }
      if (performance.now() - wrapAt < 600 && y > end - 10 && !touching) { lastY = 0; scrollTo({ top: 0, behavior: 'instant' }); return; } // a glide still landing after the wrap
      if (Math.abs(y - lastY) >= 3) dir = Math.sign(y - lastY); // the way you were going; a pixel of jitter does not count
      // a jump straight to the bottom lands on the true end (never a phone's fling)
      if (!gliding && !touching && performance.now() - touchEndAt > 1500 && lastY < end - 2 && y > end + z * .3 && y - lastY > innerHeight * .8) { lastY = y; scrollTo({ top: end, behavior: 'instant' }); return; }
      lastY = y;
      if (z > 0 && y >= top - .5) {
        if (touching) return; // it wraps as the finger lifts (see touchend below)
        main.style.opacity = ''; foot.style.opacity = ''; face.style.opacity = '0'; face.style.visibility = 'hidden'; shown = -1; gliding = false;
        lastY = 0; wrapAt = performance.now(); scrollTo({ top: 0, behavior: 'instant' });
        return;
      }
      const p = paint();
      clearTimeout(idleT);
      if (p > 0 && p < 1 && !gliding && !touching) idleT = setTimeout(() => { if (!touching && !gliding) glide(p); }, 260);
    }
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('touchstart', () => clearTimeout(idleT), { passive: true });
    addEventListener('touchend', (e) => { if (!e.touches || !e.touches.length) onScroll(); }, { passive: true });
    // a watchdog, so a stop halfway always finishes even if a glide was interrupted
    let lastMove = 0; addEventListener('scroll', () => { lastMove = performance.now(); }, { passive: true });
    setInterval(() => {
      if (gliding || touching || performance.now() - Math.max(lastMove, touchEndAt) < 500) return;
      const g = geo(), p = g.top > g.end ? (scrollY - g.end) / (g.top - g.end) : 0;
      if (g.z > 0 && scrollY >= g.top - .5) { onScroll(); return; } // resting at the very end: wrap
      if (p > .002 && p < .998) glide(p);
    }, 400);
    const setGap = () => { gap.style.height = Math.round(SH * .7) + 'px'; };
    addEventListener('resize', () => { if (!barOnly) setGap(); shown = -1; paint(); });
    setGap();
    return { gap, paint };
  })();


  /* ---------- the marks ---------- */
  const N = 490;
  const r0 = rng(7);
  const TY = [];
  for (let i = 0; i < 300; i++) TY.push(0);
  for (let i = 0; i < 140; i++) TY.push(1);
  for (let i = 0; i < 50; i++) TY.push(2);
  for (let i = N - 1; i > 0; i--) { const j = Math.floor(r0() * (i + 1)); [TY[i], TY[j]] = [TY[j], TY[i]]; }
  const NO = new Array(N), seen = [0, 0, 0];
  for (let i = 0; i < N; i++) NO[i] = ++seen[TY[i]];
  const WORKS = [...document.querySelectorAll('.works li')].map((li) => {
    const img = li.querySelector('img');
    return { c: +li.dataset.c, y: +li.dataset.y, src: img.getAttribute('src'), w: +img.getAttribute('width'), h: +img.getAttribute('height'), alt: img.alt, cap: li.querySelector('figcaption').textContent };
  });
  const WORK_OF = new Int16Array(N).fill(-1), WORK_IDX = [];
  for (let i = 0; i < N && WORK_IDX.length < WORKS.length; i++) if (TY[i] === 0) { WORK_OF[i] = WORK_IDX.length; WORK_IDX.push(i); }
  const RA = Array.from({ length: N }, () => r0()), RB = Array.from({ length: N }, () => r0()), RC = Array.from({ length: N }, () => r0());

  /* ---------- layouts: normalised to the stage, centre at 0, width 1 ---------- */
  // one route per result, most recent company first: SnappBox (gold), Balad Maps (teal), Jahesh (pale)
  const HUBS = { sb: { at: [-.2, .1], name: 'SNAPPBOX', col: '217,171,62' }, bl: { at: [.22, -.14], name: 'BALAD MAPS', col: '143,208,204' }, jh: { at: [.3, .33], name: 'JAHESH ACCELERATOR', col: '207,198,182' } };
  const ROUTES = [
    { hub: 'sb', to: [-.46, -.2], c1: [-.3, .02], c2: [-.44, -.06], w: 3, tag: '+18%' },
    { hub: 'sb', to: [-.44, .42], c1: [-.28, .22], c2: [-.4, .36], w: 3, tag: '+22%' },
    { hub: 'sb', to: [-.06, .46], c1: [-.16, .26], c2: [-.12, .42], w: 2, tag: '+10%' },
    { hub: 'sb', to: [-.16, -.42], c1: [-.26, -.08], c2: [-.12, -.3], w: 3, tag: '-12%' },
    { hub: 'bl', to: [.46, -.38], c1: [.32, -.16], c2: [.42, -.28], w: 3, tag: '+4%' },
    { hub: 'bl', to: [.06, -.46], c1: [.16, -.3], c2: [.08, -.38], w: 2, tag: '691' },
    { hub: 'bl', to: [.47, .08], c1: [.32, -.1], c2: [.42, .02], w: 2, tag: '+5%' },
    { hub: 'jh', to: [.47, .44], c1: [.36, .36], c2: [.42, .44], w: 1, tag: '' },
  ];
  ROUTES.forEach((r) => { r.from = HUBS[r.hub].at; });
  const routeOf = new Uint8Array(N);
  {
    const bag = []; ROUTES.forEach((r, k) => { for (let n = 0; n < r.w; n++) bag.push(k); });
    for (let i = 0; i < N; i++) routeOf[i] = bag[Math.floor(RA[i] * bag.length)];
  }
  const bez = (r, u) => {
    const v = 1 - u, a = v * v * v, b = 3 * v * v * u, c = 3 * v * u * u, d = u * u * u;
    return [a * r.from[0] + b * r.c1[0] + c * r.c2[0] + d * r.to[0], a * r.from[1] + b * r.c1[1] + c * r.c2[1] + d * r.to[1]];
  };
  const YEARS = [-.42, -.24, -.1, .1, .26, .42];
  let curS = { cx: 0, cy: 0, s: 1 }, FR = null, SPOT = null;
  const mobile = () => innerWidth <= 900;
  // on phones the marks gather into a space between the lines of text, so the new mark is visible there too
  const gatherCentre = () => {
    const S = curS;
    if (mobile() && SPOT && SPOT.height > 20) return [((SPOT.left + SPOT.right) / 2 - S.cx) / S.s, ((SPOT.top + SPOT.bottom) / 2 - S.cy) / S.s, Math.min(.12, (SPOT.height * .42) / S.s)];
    return [0, 0, .06];
  };
  // years as rings: tight and closed at first; each ring opens only while the visitor stays
  const RINGS = 10, RING_OF = new Uint8Array(N), RING_POS = new Float32Array(N);
  {
    const per = []; let left = N;
    for (let k = 0; k < RINGS; k++) { const n = k === RINGS - 1 ? left : Math.round(N * (6 + k * 3) / (RINGS * 6 + 3 * RINGS * (RINGS - 1) / 2)); per.push(n); left -= n; }
    let i2 = 0; per.forEach((n, k) => { for (let j2 = 0; j2 < n && i2 < N; j2++, i2++) { RING_OF[i2] = k; RING_POS[i2] = j2 / n; } });
  }
  let OPEN = 0, OPENT = 0, OPENE = 0; // how open the rings are, and where they are heading: OPEN eases toward OPENT, so the rings never jump
  const LINES = [];
  {
    const lens = [34, 31, 34, 22, 0, 34, 29, 34, 33, 17, 0, 34, 26, 34, 30, 12];
    let row = 0, k = 0;
    for (let i = 0; i < N; i++) {
      while (k >= (lens[row % lens.length] || 0)) { row++; k = 0; if (row > 60) break; }
      LINES.push([-.42 + k * .025, -.43 + row * .05]); k++;
    }
  }
  // the Playground walk writes its picture here every frame (see the playground section below)
  const DXn = new Float32Array(N), DYn = new Float32Array(N), DA = new Float32Array(N).fill(1), DSZ = new Float32Array(N).fill(1);
  let RT = 0; // the rings' own clock, so they can slow to a stop when you step into the Playground
  let TXR = null; // the band of marks around the line after Contact
  // desktop: the ring sits in the page beside the poem, and the band pours into it one mark at a time
  const NOTE_EL = document.querySelector('.you-note'), WLINE_EL = document.querySelector('.wander-line'); let phoneOp = 1;
  let RG = null, POUR = 0, POUR_S = 0, POUR_Y = 0, lastScrollAt = 0, prankKey = '';
  const POUR_D = 36, POUR_R = 16, PRANK = new Float32Array(N), PSHIFT = new Float32Array(N); // marks falling at once; marks per second while you stay
  addEventListener('scroll', () => { lastScrollAt = performance.now(); }, { passive: true });
  let DOCH = 0, TEXIN = { lo: -400, hi: 0 }, TEXOUT = { lo: -100, hi: 300 }; // page height; when the band forms, and when it hands its marks to the rings
  const L = {
    scatter: (i, t) => {
      const k = i % 6, rr = .13 + k * .068 + (RA[i] - .5) * .045, sp = .055 / (1 + k * .55);
      const an = RB[i] * 6.2832 + (motionOn() ? t * sp : 0), ex = rr * Math.cos(an), ey = rr * Math.sin(an) * .46, tilt = -.32;
      return [.04 + ex * Math.cos(tilt) - ey * Math.sin(tilt), -.02 + ex * Math.sin(tilt) + ey * Math.cos(tilt)];
    },
    grid: (i) => { const c = i % 35, r = Math.floor(i / 35); return [(c / 34 - .5) * .86, (r / 13 - .5) * .34]; },
    sunflower: (i) => { const rr = .475 / Math.sqrt(N) * Math.sqrt(i + .5), th = i * 2.39996323; return [rr * Math.cos(th), rr * Math.sin(th)]; },
    routes: (i, t) => {
      const r = ROUTES[routeOf[i]], u = (RB[i] + (motionOn() ? t * (.018 + RC[i] * .012) : 0)) % 1;
      const p = bez(r, u), q = bez(r, Math.min(1, u + .01)), dx = q[0] - p[0], dy = q[1] - p[1], dl = Math.hypot(dx, dy) || 1;
      const off = (RC[i] - .5) * .02;
      return [p[0] - dy / dl * off, p[1] + dx / dl * off];
    },
    depth: (i) => [DXn[i], DYn[i]],
    // after Contact: a dense band of marks, spaced like At a glance, across the page: on desktop to the right of the line
    texture: (i) => {
      const S = curS, G = TXR;
      if (!G) return [0, 0];
      // desktop: one block to the right of the line; phones: half above it and half below
      const half = !G.b || i < N / 2, j = !G.b || half ? i : i - Math.ceil(N / 2), n = !G.b ? N : half ? Math.ceil(N / 2) : N - Math.ceil(N / 2);
      const B = half ? G.a : G.b, bx0 = B[0], by0 = B[1], bx1 = B[2], by1 = B[3];
      const cols = G.cols, rows = Math.max(1, Math.ceil(n / cols));
      // filled row by row; the last, shorter row is centred so the block stays tidy
      const rr = Math.floor(j / cols), inRow = rr < rows - 1 ? cols : n - (rows - 1) * cols, c = j % cols + (rr === rows - 1 ? (cols - inRow) / 2 : 0);
      const x = bx0 + c * G.sp, y = (by0 + by1) / 2 - (rows - 1) * G.sp / 2 + rr * G.sp;
      return [(x - S.cx) / S.s, (y - S.cy) / S.s];
    },
    lines: (i) => LINES[i],
    timeline: (i) => {
      if (WORK_OF[i] >= 0) { const w = WORKS[WORK_OF[i]]; return [YEARS[w.c], w.y]; }
      const k = Math.floor(RA[i] * YEARS.length), n = Math.floor(RB[i] * 40);
      return [YEARS[k] + (RC[i] - .5) * .05, (n % 2 ? -1 : 1) * (.03 + (n >> 1) * .012)];
    },
    // years as rings; on desktop they sit in the page beside the poem, so the band can pour into them
    rings: (i) => { const q = ringShape(i), G = RG, S = curS; return G ? [(G.cx - S.cx) / S.s + q[0], (G.cy - S.cy) / S.s + q[1]] : q; },
    gather: (i) => {
      const c = gatherCentre(), rr = c[2] / Math.sqrt(N) * Math.sqrt(i + .5), th = i * 2.39996323;
      return [c[0] + rr * Math.cos(th), c[1] + rr * Math.sin(th)];
    },
  };
  function ringShape(i) {
    const k = RING_OF[i], o = smooth(k / RINGS * .6 - .02, k / RINGS * .6 + .42, OPEN); // overlapping steps, inner first
    const rr = lerp(.02 + k * .004, .05 + k * .042, o), dir = k % 2 ? 1 : -1;
    const an = RING_POS[i] * 6.2832 + (motionOn() ? RT * .05 * dir / (1 + k * .15) : 0) + k * .4;
    return [rr * Math.cos(an), rr * Math.sin(an)];
  }
  const ALPHA = { rings: .95, scatter: .78, grid: .8, sunflower: 1, routes: .95, depth: .95, texture: .8, lines: .85, timeline: .9, gather: 1 };

  /* ---------- canvas ---------- */
  const cv = document.getElementById('marks');
  const ctx = cv ? cv.getContext('2d') : null;
  let W = 0, H = 0, DPR = 1, glued = false, glueY = 0; // glued: the canvas rides in the page (see frame)
  const setVh = () => R.style.setProperty('--vh', (SH / 100) + 'px');
  setVh();
  const resize = () => {
    const bar = barOnly; // only the address bar moved: the page keeps its layout
    if (!bar) setVh();
    if (!cv) return;
    DPR = Math.min(devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight;
    fit();
    if (!bar) { if (PG) PG.layout(); if (WD) WD.layout(); }
    measure(); dirty = true;
  };
  // resizing a canvas wipes it, so only when its size really changes (it is redrawn on the next frame either way). Glued
  // into the page it stops at the page's own width, so a desktop scrollbar never makes the page scroll sideways
  const fit = () => {
    const w = glued ? R.clientWidth : W, cw = Math.round(w * DPR), ch = Math.round(H * DPR);
    if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
    if (cv.style.width !== w + 'px') cv.style.width = w + 'px'; // zooming changes the size on screen but often not in pixels
    if (cv.style.height !== H + 'px') cv.style.height = H + 'px';
  };
  // the picture's place on the screen follows the layout's height, so it holds still while the address bar slides
  const stage = () => {
    if (W > 900) {
      const left = Math.max(W * .5, COLR + 56), right = W - 200, top = SH * .11, bottom = SH * .93, s = Math.min(right - left, bottom - top);
      return { cx: (left + right) / 2, cy: (top + bottom) / 2, s };
    }
    const s = Math.min(W, SH) * .95;
    return { cx: W / 2, cy: SH * .52, s };
  };

  /* ---------- sections ---------- */
  const secs = [...document.querySelectorAll('[data-marks]')];
  const W_IDX = secs.findIndex((s) => s.dataset.marks === 'texture'), R_IDX = secs.findIndex((s) => s.dataset.marks === 'rings');
  const RCOL = R_IDX >= 0 ? secs[R_IDX].querySelector('.col') : null;
  let COLR = 0, bounds = [];
  function measure() {
    // the picture always starts to the right of the widest text column, so text and marks never overlap
    COLR = 0;
    secs.forEach((sec) => {
      if (sec.dataset.marks === 'scatter' || sec.dataset.marks === 'depth') return;
      sec.querySelectorAll(':scope > .col, :scope > article, :scope .col').forEach((el) => { COLR = Math.max(COLR, el.getBoundingClientRect().right); });
    });
    if (!COLR) COLR = Math.min(W * .46, 16 * 38) + Math.max(24, W * .06);
    // section boundaries: the picture crosses halfway exactly when the label changes
    bounds = secs.slice(1).map((s) => s.offsetTop);
    DOCH = document.documentElement.scrollHeight;
  }
  function blend() {
    const c = scrollY + H / 2, n = secs.length;
    let cur = 0;
    while (cur < n - 1 && bounds[cur] <= c) cur++;
    if (!motionOn()) return { a: cur, b: cur, w: 0, cur };
    // the nearest boundary decides the morph: halfway at the boundary itself, where the label switches.
    // Around the band the timing comes from the band itself: it is whole as it reaches the middle of the screen,
    // and hands its marks to the rings straight away.
    let lay = 0;
    for (let k = 0; k < bounds.length; k++) {
      const d = c - bounds[k], into = secs[k + 1].dataset.marks, from = secs[k].dataset.marks;
      let lo = into === 'texture' ? TEXIN.lo : from === 'texture' ? TEXOUT.lo : -H * .18;
      let hi = into === 'texture' ? TEXIN.hi : from === 'texture' ? TEXOUT.hi : H * .18;
      // into the loop: the marks gather into the opening's orbit across the stretch past the end, as the opening fades in
      if (secs[k + 1].dataset.loop !== undefined) { const z = secs[k + 1].offsetHeight; lo = z * .08 - H * .5; hi = z * .9 - H * .5; }
      // near the end of the page, finish the change before the page runs out, so the last picture always completes
      const dMax = DOCH - H / 2 - bounds[k] - 8;
      if (hi > dMax) { hi = Math.max(dMax, lo + 40); lo = Math.min(lo, hi - H * .2); }
      if (d > lo && d < hi) return { a: k, b: k + 1, w: smooth(lo, hi, d), cur };
      if (d >= hi) lay = k + 1; // past this morph: the picture belongs to the next part, whatever the label says
    }
    return { a: lay, b: lay, w: 0, cur };
  }

  /* ---------- state ---------- */
  const X = new Float32Array(N), Y = new Float32Array(N), TX = new Float32Array(N), TYp = new Float32Array(N);
  for (let i = 0; i < N; i++) { const a = RA[i] * 6.283, d = 1.2 + RB[i] * .8; X[i] = Math.cos(a) * d; Y[i] = Math.sin(a) * d; }
  const OX = new Float32Array(N), OY = new Float32Array(N), PX = new Float32Array(N), PY = new Float32Array(N);
  const PAGE = new Float32Array(N), PTX = new Float32Array(N), PTY = new Float32Array(N); let lastSY = null, ptOk = false; // how much of each mark's place is pinned to the page (the band) rather than the screen
  let lastSig = '', still = 0;
  let started = false, dirty = true, last = performance.now(), T = 0, pointer = null, active = -1, hiRoute = -1, youAt = 0;
  const gold = '#d9ab3e', goldRim = 'rgba(0,0,0,0)', goldLine = '#d9ab3e', teal = '#8fd0cc', pale = '#cfc6b6', inkc = 'rgba(239,232,218,';

  function targets(bl) {
    const la = secs[bl.a].dataset.marks, lb = secs[bl.b].dataset.marks;
    const fa = L[la], fb = L[lb];
    // desktop: the whole band moves as one piece, every mark on the same clock. On the way in it drops to the band's
    // height first and then spreads along it; on the way out it slides right first and then settles into the ring,
    // so the marks over the text column are clear of it before they come down
    const wide = !mobile(), bIn = wide && lb === 'texture' && la !== 'texture', bOut = wide && la === 'texture' && lb !== 'texture';
    const inY = smooth(0, .55, bl.w), inX = smooth(.2, 1, bl.w), outX = smooth(0, .7, bl.w), outY = smooth(.3, 1, bl.w);
    // desktop, from the whole band on: it rains into the ring. The marks leave from the band's bottom-right corner
    // first, a little out of order, and each falls under gravity, swaying slightly, into its place in the ring. Over
    // the poem's column the band never rains: what is left of it flows right, to above the ring, as the right part empties.
    // it rains wherever the band looks whole, including the last stretch of its forming
    const pourOn = wide && RG && TXR && (la === 'texture' || lb === 'texture') && (POUR > .5 || !bIn || bl.w >= .85);
    if (pourOn) rankPour();
    const S = curS, K = RG && RG.k;
    for (let i = 0; i < N; i++) {
      const e = pourOn ? clamp((POUR - PRANK[i]) / POUR_D) : 0;
      if (pourOn && e > 0) {
        // falls first, then is drawn into the ring as it nears it
        const p = L.texture(i), r = L.rings(i), x0 = p[0] + PSHIFT[i] / S.s, sway = (RB[i] - .5) * 36 / S.s * Math.sin(e * Math.PI) * (1 - e * .5);
        TX[i] = lerp(x0, r[0], Math.pow(e, 2.2)) + sway; TYp[i] = lerp(p[1], r[1], Math.pow(e, 1.4)); PAGE[i] = 1;
      } else if (pourOn && !bIn) {
        const p = L.texture(i); TX[i] = p[0] + bandShift() / S.s; TYp[i] = p[1]; PAGE[i] = 1;
      } else {
        const p = fa(i, T), q = bl.w > 0 ? fb(i, T) : p;
        let wx = bl.w, wy = bl.w;
        if (bIn) { wx = inX; wy = inY; } else if (bOut) { wx = outX; wy = outY; }
        TX[i] = lerp(p[0], q[0], wx); TYp[i] = lerp(p[1], q[1], wy);
        PAGE[i] = (ONPAGE(la) ? 1 - wy : 0) + (ONPAGE(lb) && bl.w > 0 ? wy : 0);
        if (pourOn) TX[i] += bandShift() / S.s; // what is left of the band keeps its place while the rain goes on
      }
      if (K) keepOut(i, K, S);
    }
    return { la, lb, alpha: lerp(ALPHA[la], ALPHA[lb], pourOn ? POUR / (N + POUR_D) : bl.w) };
  }
  // pictures that sit in the page and scroll with the text: the band, the ring on desktop, and on phones the cluster
  // that gathers in the space between Contact's lines
  const ONPAGE = (n) => n === 'texture' || (n === 'rings' && !!RG && !RG.stuck) || (n === 'gather' && mobile() && !!SPOT && SPOT.height > 20);
  // desktop: no mark is drawn across the poem's lines. A mark above the poem and over its column stays above until it
  // is clear of the column; a mark beside it on the right stays right until it is above it
  function keepOut(i, K, S) {
    const cx = S.cx + X[i] * S.s, cy = S.cy + Y[i] * S.s;
    let tx = S.cx + TX[i] * S.s, ty = S.cy + TYp[i] * S.s;
    if (cy <= K.t && cx > K.l && cx < K.r && ty > K.t) ty = K.t - 10;
    else if (cx >= K.r && cy > K.t && cy < K.b && tx < K.r) tx = K.r + 10;
    else return;
    TX[i] = (tx - S.cx) / S.s; TYp[i] = (ty - S.cy) / S.s;
  }
  // the rain's order: from the band's bottom-right corner inward, a little out of order, like real rain
  function rankPour() {
    const cols = TXR.cols, rows = Math.ceil(N / cols), key = cols + '|' + Math.round(RG.cx) + '|' + Math.round(TXR.a[0]);
    if (key === prankKey) return;
    prankKey = key;
    const last = N - (rows - 1) * cols, col = (i) => (i % cols) + (Math.floor(i / cols) === rows - 1 ? (cols - last) / 2 : 0);
    const idx = Array.from({ length: N }, (_, i) => i), score = (i) => (cols - 1 - col(i)) * rows + (rows - 1 - Math.floor(i / cols)) + (RC[i] - .5) * rows * 1.6;
    idx.sort((a, b) => score(a) - score(b)).forEach((i, n) => { PRANK[i] = n; });
    for (let i = 0; i < N; i++) PSHIFT[i] = bandShift(PRANK[i]);
  }
  // how far what is left of the band has flowed right once q marks have fallen: its right edge never sits left of the ring
  function bandShift(q = POUR) {
    const rows = Math.ceil(N / TXR.cols), right = TXR.a[0] + (TXR.cols - 1 - q / rows) * TXR.sp, drain = RG.cx + TXR.sp * 2;
    return Math.max(0, drain - right);
  }
  const weightOf = (bl, name) => (secs[bl.a].dataset.marks === name ? 1 - bl.w : 0) + (secs[bl.b].dataset.marks === name ? bl.w : 0);

  function frame(now) {
    const dt0 = (now - last) / 1000, dt = Math.min(.05, dt0); last = now;
    if (!ctx || plainOn() || document.hidden) { requestAnimationFrame(frame); return; }
    const anim = motionOn();
    if (anim) T += dt;
    const S = stage(); curS = S;
    const spot = document.querySelector('.you-spot');
    SPOT = spot ? spot.getBoundingClientRect() : null;
    const bl = blend(), depthW = weightOf(bl, 'depth'), textureW = weightOf(bl, 'texture');
    // the label follows the middle of the screen, except around the band, where it changes halfway through each morph,
    // the same moment the picture is half one and half the other
    // desktop: the ring's place, in the page beside the poem
    // it rides with the poem until the poem passes the middle of the screen, then holds there, exactly where the
    // Playground's tunnel takes it over, so the hand-off has nothing to correct
    if (RCOL && W > 900) {
      // and as it opens it stays whole on the screen
      const r = RCOL.getBoundingClientRect(), mid = (r.top + r.bottom) / 2, rOut = lerp(.056, .428, OPEN) * S.s;
      const cy = Math.min(Math.max(mid, S.cy), H - rOut - 24);
      RG = { cx: S.cx, cy, stuck: cy !== mid, k: r.bottom > -20 && r.top < H + 20 ? { l: r.left - 8, t: r.top - 8, r: r.right + 8, b: r.bottom + 8 } : null };
    } else RG = null;
    // the pour, counted in marks: scrolling pours at the scroll's own pace, either way; staying pours slowly by itself
    const la0 = secs[bl.a].dataset.marks, lb0 = secs[bl.b].dataset.marks, FULL = N + POUR_D;
    const forming = lb0 === 'texture' && bl.a !== bl.b;
    // it rains from where the band is 85% formed; going back up, what has fallen climbs back over a longer stretch of
    // scroll (to yR, well into the forming), so the climb is as calm as the fall
    const yA = W_IDX >= 0 ? secs[W_IDX].offsetTop - H / 2 + TEXIN.lo + .7555 * (TEXIN.hi - TEXIN.lo) : 0, yR = yA - H * .2; // (pages without the band have none)
    const pourZone = !!RG && anim && (la0 === 'texture' || lb0 === 'texture') && (!forming || scrollY >= yA || POUR > .5);
    if (pourZone) {
      const s2 = (la0 === 'texture' && lb0 !== 'texture' ? bl.w : 0) * FULL;
      if (scrollY < POUR_Y) POUR = POUR_Y > yR ? POUR * clamp((scrollY - yR) / (POUR_Y - yR)) : 0;
      else POUR += Math.max(0, s2 - POUR_S);
      POUR_S = s2; POUR_Y = scrollY;
      if (now - lastScrollAt > 350 && scrollY >= yA) POUR += dt * POUR_R;
      POUR = clamp(POUR, s2, FULL);
    } else { POUR = bl.cur > W_IDX ? FULL : 0; POUR_S = POUR; POUR_Y = scrollY; }
    const pourF = POUR / FULL;
    // the label follows the middle of the screen, except around the band, where it changes halfway through each morph,
    // the same moment the picture is half one and half the other
    const tI = secs[bl.a].dataset.marks === 'texture' ? bl.a : bl.b;
    setNow(secs[pourZone ? (pourF >= .5 ? R_IDX : W_IDX) : textureW > 0 ? (textureW >= .5 ? tI : tI === bl.a ? bl.b : bl.a) : bl.cur]);
    let wdMoving = false;
    if (WD && (textureW > 0 || WD.live())) wdMoving = WD.update(now, dt, pointer);
    else TXR = null;
    if (anim) RT += dt * (PG && depthW > .5 ? PG.ringSpeed() : 1);
    const pgMoving = PG && depthW > 0 ? PG.update(now, dt, S) : false;
    if (PG && depthW === 0) PG.rest();
    if (PG && depthW > .5 && anim && !document.hidden) PG.perf(dt0);
    // the band and the ring belong to the page: they scroll with the text exactly, and only the change of shape drifts.
    // This uses last frame's weights, and a jump (a link, Home, End) is not a scroll: nothing is dragged along by it
    const dS = lastSY === null ? 0 : scrollY - lastSY; lastSY = scrollY;
    if (anim && dS && Math.abs(dS) < H * .6) for (let i = 0; i < N; i++) if (PAGE[i] > 0) { Y[i] -= dS * PAGE[i] / S.s; PTY[i] -= dS * PAGE[i] / S.s; }
    if (Math.abs(dS) >= H * .6) ptOk = false; // a jump is not a scroll: nothing is carried across it
    const st = targets(bl);
    const listenW = weightOf(bl, 'sunflower'), routeW = weightOf(bl, 'routes'), gatherW = weightOf(bl, 'gather');
    const ringsW = weightOf(bl, 'rings');
    // the ring is the picture: beside the poem, after the rain, or before the walk pins
    const ringShow = ringsW > .5 || (pourZone && pourF > .9 && now - lastScrollAt > 350) || (depthW > 0 && !!PG && PG.pinTop() > 0 && scrollY < PG.pinTop() - 2);
    if (!anim) OPENT = 1;
    else if (ringShow) {
      const sp = pointerSpeed();
      if (sp > 1400) OPENT = Math.max(0, OPENT - dt * 1.6);
      else OPENT = Math.min(1, OPENT + dt * (sp < 260 ? .085 : .03));
    } else if (depthW < .5) OPENT = Math.max(0, OPENT - dt * .4); // inside the Playground the rings stay as open as you left them
    // from the poem to the walk, the ring opens with the scroll, so even a visitor who hurries past the poem arrives at an
    // open ring, the mouth of the tunnel, instead of watching a closed one burst open; never faster than a steady opening
    let floor = PG ? PG.openFloor() : 0;
    if (anim && RCOL && PG && PG.pinTop() > 0) {
      const r = RCOL.getBoundingClientRect(), yPoem = scrollY + (r.top + r.bottom) / 2 - H / 2, yPin = PG.pinTop();
      if (yPin > yPoem + 40) floor = Math.max(floor, smooth(yPoem, yPin, scrollY));
    }
    // what the visitor does (staying, rushing, a click) eases the rings; the scroll's part follows the scroll exactly,
    // the way every other picture on the page changes with it, so the opening never seems to speed up
    OPENE = anim ? OPENE + clamp((OPENT - OPENE) * (1 - Math.exp(-dt * 2.6)), -dt * .7, dt * .7) : OPENT;
    OPEN = anim ? Math.max(OPENE, floor) : OPENT;
    const timeW = weightOf(bl, 'timeline');
    // phones: as the band hands over, the marks dim quickly to the quiet level they keep behind the poem
    const texOp = bl.a !== bl.b && secs[bl.a].dataset.marks === 'texture' ? Math.pow(1 - bl.w, 3) : textureW;
    const dip = PG && depthW > 0 ? PG.dip(now) : 1;
    // phones: the marks dim whenever they actually pass over Contact's note or the 'Wandering...' line, and the field
    // eases in and out of that quiet level, so it never blinks
    let mOp = Math.max(gatherW, texOp, depthW * (PG ? PG.mob() : 1));
    if (mobile() && anim && (gatherW > 0 || textureW > 0)) {
      const boxes = [NOTE_EL, WLINE_EL].filter(Boolean).map((e) => e.getBoundingClientRect()).filter((b) => b.bottom > 0 && b.top < H);
      let over = 0;
      // a little ahead of the text, so the marks are already quiet when they reach it
      for (let i = 0; i < N && over < 4; i++) for (const b of boxes) if (PX[i] > b.left - 16 && PX[i] < b.right + 16 && PY[i] > b.top - 48 && PY[i] < b.bottom + 48) { over++; break; }
      if (over >= 4) mOp = 0;
    }
    if (mobile()) phoneOp = anim ? phoneOp + (mOp - phoneOp) * (1 - Math.exp(-dt * (mOp < phoneOp ? 18 : 3))) : mOp;
    cv.style.opacity = mobile() ? ((.26 + .74 * phoneOp) * dip).toFixed(2) : (dip < 1 ? dip.toFixed(2) : '');

    // positions in pixels, with a soft follow so scrolling feels like drifting
    const px = PX, py = PY;
    let moving = false;
    const carry = anim && started && ptOk ? smooth(.12, .6, depthW) : 0;
    const cutIn = depthW > .99 && !ptOk; // a jump inside the walk is a cut (hidden by the dip): the marks are simply there
    for (let i = 0; i < N; i++) {
      if (anim) {
        // while the ring shows, every mark keeps the same pace, so the rings keep their shape as they open or close
        // and while it rains, a calmer pace, so a fast scroll never flings a mark
        // on the way into the walk each mark takes on its place's own motion, so it moves exactly with the walk, and the
        // little distance it was trailing by closes calmly. Nothing ever has to catch up in a rush
        const bx = X[i] + (TX[i] - PTX[i]) * carry, by = Y[i] + (TYp[i] - PTY[i]) * carry;
        const k = cutIn ? 1 : started ? 1 - Math.exp(-dt * ((ringShow || ringsW > .5 ? 5.5 : pourZone ? 3.4 : 4 + RC[i] * 3) + 12 * smooth(.3, 1, depthW))) : 1 - Math.exp(-dt * (1.4 + RC[i] * 1.6));
        const nx = bx + (TX[i] - bx) * k, ny = by + (TYp[i] - by) * k;
        if (Math.abs(nx - X[i]) + Math.abs(ny - Y[i]) > 1e-5) moving = true;
        X[i] = nx; Y[i] = ny;
      } else { X[i] = TX[i]; Y[i] = TYp[i]; }
      px[i] = S.cx + X[i] * S.s; py[i] = S.cy + Y[i] * S.s;
      PTX[i] = TX[i]; PTY[i] = TYp[i];
    }
    ptOk = true;
    if (performance.now() - t0 > 2600) started = true;

    // the pointer: in the hello section the orbits part around it; in listening the marks lean in and the nearest one speaks
    // every picture parts around the cursor; only the listening field leans in toward it
    const helloW = Math.max(0, 1 - listenW);
    let best = -1, bd = 28;
    const kO = anim ? 1 - Math.exp(-dt * 9) : 1;
    for (let i = 0; i < N; i++) {
      let dxo = 0, dyo = 0;
      if (pointer && anim) {
        const dx = pointer.x - px[i], dy = pointer.y - py[i], d = Math.hypot(dx, dy);
        if (listenW > .6 && TY[i] === 0 && d < bd) { bd = d; best = i; }
        if (d < 140 && d > .1) {
          const f = Math.pow(1 - d / 140, 2);
          if (helloW > .05) { const g = f * 30 * helloW; dxo -= dx / d * g - dy / d * g * .45; dyo -= dy / d * g + dx / d * g * .45; }
          if (listenW > .05 && d < 110) { const g = Math.pow(1 - d / 110, 2) * 13 * listenW; dxo += dx / d * g; dyo += dy / d * g; }
        }
      } else if (pointer && listenW > .6) {
        const d = Math.hypot(pointer.x - px[i], pointer.y - py[i]);
        if (TY[i] === 0 && d < bd) { bd = d; best = i; }
      }
      if (Math.abs(dxo - OX[i]) + Math.abs(dyo - OY[i]) > .05) moving = true;
      if (WORK_OF[i] >= 0 && timeW > .3 && !mobile()) { dxo = 0; dyo = 0; }
      OX[i] += (dxo - OX[i]) * kO; OY[i] += (dyo - OY[i]) * kO;
      px[i] += OX[i]; py[i] += OY[i];
    }
    if (best >= 0 && best !== active) speak(best);
    let hw = -1;
    if (timeW > .6 && !mobile()) {
      if (pointer && pointer.type !== 'touch') { let wd = 24; WORK_IDX.forEach((i, n) => { const d = Math.hypot(pointer.x - px[i], pointer.y - py[i]); if (d < wd) { wd = d; hw = n; } }); }
      if (hw < 0 && tapWork >= 0 && now - tapAt < 3500) hw = tapWork;
    }
    if (hw >= 0) { hoverWork = hw; hwSince = now; } else if (now - hwSince > 260) hoverWork = -1;
    R.classList.toggle('over-work', hw >= 0 && !!pointer && pointer.type === 'mouse');

    // skip the redraw when nothing on screen can have changed
    const timeLayout = anim && (st.la === 'scatter' || st.lb === 'scatter' || st.la === 'routes' || st.lb === 'routes' || gatherW > .5);
    const sig = [Math.round(scrollY), W, H, hiRoute, active, hoverWork, hiWorks.join('.'), pointer ? Math.round(pointer.x) + ',' + Math.round(pointer.y) : '', PG && depthW > 0 ? PG.sig() : ''].join('|');
    if (pgMoving || wdMoving || (pourZone && POUR > 0 && POUR < FULL)) moving = true;
    if (!moving && !timeLayout && !dirty && sig === lastSig && started) { still++; if (still > 2) { requestAnimationFrame(frame); return; } } else still = 0;
    lastSig = sig; dirty = false;
    // a picture that belongs to the page (the band, the ring beside the poem, the phone's cluster in Contact, the frame
    // around a photo with motion off) is drawn on a canvas that scrolls with the page: between two frames the browser
    // carries it along with the text, so it never trails behind. Every other picture stays fixed to the screen
    let onPage = !!PG && depthW > .999 && PG.calm();
    if (!onPage && depthW === 0) { onPage = true; for (let i = 0; i < N; i++) if (PAGE[i] < .999) { onPage = false; break; } }
    const glue = onPage && !scrollX && scrollY >= 0 && scrollY + H <= R.scrollHeight, gy = glue ? scrollY : 0;
    if (glue !== glued || gy !== glueY) {
      const turn = glue !== glued;
      glued = glue; glueY = gy; cv.style.position = glue ? 'absolute' : ''; cv.style.transform = glue ? `translate3d(0, ${gy}px, 0)` : '';
      if (turn) fit();
    }
    // draw
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const sc = clamp(S.s / 620, .75, 1.35);

    if (routeW > .02) {
      ROUTES.forEach((r, k) => {
        const hi = hiRoute === k, col = HUBS[r.hub].col, faded = hiRoute >= 0 && !hi;
        ctx.strokeStyle = `rgba(${col},${(hi ? .9 : faded ? .1 : .3) * routeW})`;
        ctx.lineWidth = hi ? 1.8 : 1;
        ctx.beginPath();
        ctx.moveTo(S.cx + r.from[0] * S.s, S.cy + r.from[1] * S.s);
        ctx.bezierCurveTo(S.cx + r.c1[0] * S.s, S.cy + r.c1[1] * S.s, S.cx + r.c2[0] * S.s, S.cy + r.c2[1] * S.s, S.cx + r.to[0] * S.s, S.cy + r.to[1] * S.s);
        ctx.stroke();
        const tx = S.cx + r.to[0] * S.s, ty = S.cy + r.to[1] * S.s;
        ctx.fillStyle = `rgba(${col},${routeW * (faded ? .3 : 1)})`;
        ctx.beginPath(); ctx.arc(tx, ty, hi ? 6 : 4.5, 0, 6.283); ctx.fill();
        if (r.tag && !mobile()) {
          ctx.font = `400 ${Math.round((hi ? 30 : 24) * sc)}px "Instrument Serif", Georgia, serif`;
          ctx.textAlign = r.to[0] > 0 ? 'right' : 'left';
          ctx.fillStyle = `rgba(239,232,218,${routeW * (faded ? .25 : .9)})`;
          ctx.fillText(r.tag, tx + (r.to[0] > 0 ? -12 : 12), ty + (r.to[1] < 0 ? -10 : 26) * sc);
        }
      });
    }

    const a = st.alpha, hl = hiRoute >= 0 && routeW > .3;
    if (depthW > .02) {
      if (PG) PG.drawLattice(ctx, px, py, depthW);
      // the walk: every mark has its own nearness, so draw in a few alpha steps with sizes per mark
      for (const pass of [0, 1, 2]) {
        for (let b = 1; b <= 6; b++) {
          ctx.beginPath();
          let any = false;
          for (let i = 0; i < N; i++) {
            if (TY[i] !== pass) continue;
            const da = 1 + (DA[i] - 1) * depthW;
            if (da < .03 || Math.min(6, Math.ceil(da * 6)) !== b) continue;
            any = true;
            const z = (1 + (DSZ[i] - 1) * depthW) * sc, x = px[i], y = py[i];
            if (pass === 0) { const rr = 2.6 * z; ctx.moveTo(x + rr, y); ctx.arc(x, y, rr, 0, 6.283); }
            else if (pass === 1) { const rr = 2.3 * z; ctx.moveTo(x + rr, y); ctx.arc(x, y, rr, 0, 6.283); }
            else { const d = 2.7 * z; ctx.moveTo(x, y - d); ctx.lineTo(x + d, y); ctx.lineTo(x, y + d); ctx.lineTo(x - d, y); ctx.closePath(); }
          }
          if (!any) continue;
          ctx.globalAlpha = a * b / 6;
          if (pass === 0) { ctx.fillStyle = gold; ctx.fill(); }
          else if (pass === 1) { ctx.strokeStyle = teal; ctx.lineWidth = 1.25; ctx.stroke(); }
          else { ctx.fillStyle = pale; ctx.fill(); }
        }
      }
    } else for (const pass of [0, 1, 2]) {
      for (const bright of [false, true]) {
        ctx.beginPath();
        let any = false;
        for (let i = 0; i < N; i++) {
          if (TY[i] !== pass) continue;
          const on = !hl || routeOf[i] === hiRoute;
          if (on !== bright) continue;
          any = true;
          const x = px[i], y = py[i], far = st.la === 'scatter' && st.lb === 'scatter' && RC[i] < .45 ? .75 : 1;
          if (pass === 0) { const rr = 2.6 * sc * far; ctx.moveTo(x + rr, y); ctx.arc(x, y, rr, 0, 6.283); }
          else if (pass === 1) { const rr = 2.3 * sc * far; ctx.moveTo(x + rr, y); ctx.arc(x, y, rr, 0, 6.283); }
          else { const d = 2.7 * sc * far; ctx.moveTo(x, y - d); ctx.lineTo(x + d, y); ctx.lineTo(x, y + d); ctx.lineTo(x - d, y); ctx.closePath(); }
        }
        if (!any) continue;
        ctx.globalAlpha = bright ? a : a * .22;
        if (pass === 0) { ctx.fillStyle = gold; ctx.fill(); ctx.strokeStyle = goldRim; ctx.lineWidth = .6; ctx.stroke(); }
        else if (pass === 1) { ctx.strokeStyle = teal; ctx.lineWidth = 1.25; ctx.stroke(); }
        else { ctx.fillStyle = pale; ctx.fill(); }
      }
    }
    ctx.globalAlpha = 1;
    // pieces of work: larger gold marks, and a thin line to the open window
    if (timeW > .02 && !mobile()) {
      WORK_IDX.forEach((i, n) => {
        const on = hoverWork === n, lit = hiWorks.includes(n);
        ctx.globalAlpha = timeW;
        ctx.fillStyle = gold; ctx.beginPath(); ctx.arc(px[i], py[i], (on ? 7 : 5.5) * sc, 0, 6.283); ctx.fill();
        ctx.strokeStyle = 'rgba(217,171,62,' + (on || lit ? .9 : .4) + ')'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(px[i], py[i], (on ? 14 : lit ? 12 : 10) * sc, 0, 6.283); ctx.stroke();
      });
      ctx.globalAlpha = 1;
      if (hoverWork >= 0) placeWork(hoverWork, px[WORK_IDX[hoverWork]], py[WORK_IDX[hoverWork]]);
    }
    if (hoverWork < 0 || timeW <= .02 || mobile()) hideWork();

    // company names go on top of the marks, on their own plate, so they stay readable
    if (routeW > .02 && !mobile()) {
      ctx.font = `500 ${Math.round(12 * sc)}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      Object.values(HUBS).forEach((h) => {
        const x = S.cx + h.at[0] * S.s, y = S.cy + h.at[1] * S.s, ly = y + 26 * sc;
        ctx.globalAlpha = routeW;
        ctx.strokeStyle = `rgba(${h.col},.95)`; ctx.lineWidth = 1.4;
        ctx.fillStyle = '#163f45'; ctx.fillRect(x - 7, y - 7, 14, 14); ctx.strokeRect(x - 7, y - 7, 14, 14);
        const tw = ctx.measureText(h.name).width + 16 * sc, th = 20 * sc;
        ctx.fillStyle = 'rgba(22,63,69,.92)';
        ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x - tw / 2, ly - th / 2, tw, th, 4); else ctx.rect(x - tw / 2, ly - th / 2, tw, th); ctx.fill();
        ctx.strokeStyle = `rgba(${h.col},.55)`; ctx.lineWidth = 1; ctx.stroke();
        ctx.fillStyle = '#efe8da'; ctx.fillText(h.name, x, ly + .5);
      });
      ctx.globalAlpha = 1; ctx.textBaseline = 'alphabetic';
    }
    // halo on the voice that is speaking
    if (active >= 0 && listenW > .6) {
      ctx.strokeStyle = goldLine; ctx.globalAlpha = listenW; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(px[active], py[active], 12, 0, 6.283); ctx.stroke(); ctx.globalAlpha = 1;
    }
    // the Playground overview: your mark rests in the empty centre, and this one never retracts
    if (PG && depthW > .5) {
      const yw = PG.you();
      if (yw && yw.w > 0) {
        ctx.globalAlpha = yw.w; ctx.fillStyle = gold; ctx.beginPath(); ctx.arc(yw.x, yw.y, 4.5 * sc, 0, 6.283); ctx.fill();
        const pulse = anim ? (now / 1600) % 1 : .4;
        ctx.strokeStyle = goldLine; ctx.lineWidth = 1; ctx.globalAlpha = yw.w * (1 - pulse) * .8;
        ctx.beginPath(); ctx.arc(yw.x, yw.y, 6 + pulse * 22, 0, 6.283); ctx.stroke(); ctx.globalAlpha = 1;
      }
    }
    // the last section: one new mark appears, and it is you
    if (gatherW > .85) { if (!youAt) youAt = now; } else youAt = 0;
    const youT = youAt ? clamp((now - youAt - 1400) / 1600) : 0;
    if (youT > 0) {
      const gc = gatherCentre(), yx = S.cx + (gc[0] + (mobile() ? .2 : .16)) * S.s, yy = S.cy + (gc[1] - (mobile() ? .05 : .1)) * S.s;
      ctx.globalAlpha = youT;
      ctx.fillStyle = gold; ctx.beginPath(); ctx.arc(yx, yy, 4.5 * sc, 0, 6.283); ctx.fill(); ctx.strokeStyle = goldLine; ctx.lineWidth = 1.2; ctx.stroke();
      const pulse = anim ? (now / 1600) % 1 : .4;
      ctx.strokeStyle = goldLine; ctx.globalAlpha = youT * (1 - pulse) * .8; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(yx, yy, 6 + pulse * 22, 0, 6.283); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    requestAnimationFrame(frame);
  }

  /* ---------- earlier work: a small window opens from a piece's mark ---------- */
  let hoverWork = -1, hwSince = 0, tapWork = -1, tapAt = 0, hiWorks = [];
  const pop = document.createElement('figure'); pop.className = 'workpop'; pop.setAttribute('aria-hidden', 'true');
  const popImg = document.createElement('img'); popImg.alt = ''; const popCap = document.createElement('figcaption');
  pop.append(popImg, popCap); document.body.appendChild(pop);
  let popFor = -1;
  function placeWork(n, x, y) {
    const w = WORKS[n], pw = 240, ih = Math.min(220, (pw - 16) * w.h / w.w), ph = ih + 52;
    if (popFor !== n) { popImg.src = w.src; popImg.alt = w.alt; popCap.textContent = w.cap; popFor = n; }
    let left = x - 34 - pw, top = y - 34 - ph;
    if (left < COLR + 16) left = x + 34;
    if (left + pw > W - 90) left = Math.max(COLR + 16, W - 90 - pw);
    if (top < 80) top = y + 34;
    if (top + ph > H - 12) top = H - 12 - ph;
    pop.style.transform = `translate(${left}px, ${top}px)`; pop.style.left = '0'; pop.style.top = '0';
    pop.classList.add('show');
    const cxp = left + pw / 2 < x ? left + pw : left, cyp = top + ph / 2 < y ? top + ph : top;
    ctx.strokeStyle = 'rgba(217,171,62,.75)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(cxp, cyp); ctx.stroke();
  }
  function hideWork() { if (pop.classList.contains('show')) pop.classList.remove('show'); }
  addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' || mobile()) return;
    let best2 = -1, bd2 = 34;
    WORK_IDX.forEach((i, n) => { const d = Math.hypot(e.clientX - PX[i], e.clientY - PY[i]); if (d < bd2) { bd2 = d; best2 = n; } });
    if (best2 >= 0) { tapWork = best2; tapAt = performance.now(); }
  });
  document.querySelectorAll('[data-works]').forEach((li) => {
    const ids = li.dataset.works.split(',').map(Number);
    const on = () => { hiWorks = ids; li.classList.add('on'); }, off = () => { hiWorks = []; li.classList.remove('on'); };
    li.addEventListener('mouseenter', on); li.addEventListener('mouseleave', off); li.addEventListener('focusin', on); li.addEventListener('focusout', off);
  });

  /* ---------- the voices ---------- */
  const quotes = [
    "I don't take the faster route if I don't understand why it's faster.",
    'The app said twelve minutes. I planned my whole afternoon around that number.',
    "When the courier is late, I'm not angry at him. I'm angry at the promise.",
    "I tip in cash because I'm never sure the app gives it to them.",
    "I've used this every day for years. Nobody ever asked me what I think.",
    'I trust the map, but I trust my uncle\'s shortcut more.',
    "Moving house is stressful enough. Don't make me guess the price.",
    'I only order for the office. I need it to be boring and correct.',
    'If the route changes, tell me why. Otherwise it feels like a trick.',
    'Honestly? I just want to know when to leave the house.',
    "I wasn't lost. I just wasn't sure, and that's worse.",
    "The best part is that I don't have to call anyone.",
  ];
  const fig = document.getElementById('voice'), qEl = document.getElementById('voice-q'), cEl = document.getElementById('voice-c');
  let swapT = 0;
  function speak(i) {
    active = i;
    if (!fig) return;
    fig.classList.add('swap');
    clearTimeout(swapT);
    swapT = setTimeout(() => {
      qEl.textContent = quotes[(i * 7) % quotes.length];
      cEl.textContent = 'From an interview, retold from memory';
      fig.classList.remove('swap');
    }, motionOn() ? 280 : 0);
  }
  const another = document.getElementById('another');
  const INTERVIEWS = []; for (let i = 0; i < N; i++) if (TY[i] === 0) INTERVIEWS.push(i);
  if (another) another.addEventListener('click', () => speak(INTERVIEWS[Math.floor(Math.random() * INTERVIEWS.length)]));
  let pv = 0, plast = null;
  const pointerSpeed = () => { pv *= .9; return pv; };
  addEventListener('pointermove', (e) => {
    const now2 = performance.now();
    if (plast) { const d = Math.hypot(e.clientX - plast.x, e.clientY - plast.y), dtm = Math.max(8, now2 - plast.t); pv = Math.max(pv * .8, d / dtm * 1000); }
    plast = { x: e.clientX, y: e.clientY, t: now2 };
    pointer = { x: e.clientX, y: e.clientY, type: e.pointerType };
  }, { passive: true });
  addEventListener('pointerdown', () => { if (document.getElementById('between') && Math.abs(document.getElementById('between').getBoundingClientRect().top) < innerHeight * .6) OPENT *= .25; });
  document.addEventListener('pointerleave', () => { pointer = null; });

  /* ---------- routes: the case list lights its route ---------- */
  const baseRoute = document.body.dataset.route !== undefined ? +document.body.dataset.route : -1;
  hiRoute = baseRoute;
  document.querySelectorAll('[data-route]').forEach((el) => {
    const k = +el.dataset.route;
    const on = () => { hiRoute = k; el.classList.add('on'); };
    const off = () => { hiRoute = baseRoute; el.classList.remove('on'); };
    el.addEventListener('mouseenter', on); el.addEventListener('mouseleave', off);
    el.addEventListener('focusin', on); el.addEventListener('focusout', off);
  });

  /* ---------- header label, side markers, reveals ---------- */
  const nowEl = document.querySelector('.brand .now');
  const railLinks = [...document.querySelectorAll('.rail a')], headLinks = [...document.querySelectorAll('.head nav a[href^="#"]')];
  let curName = '', curId = '';
  function setNow(sec) {
    if (!sec || sec.id === curId) return;
    curId = sec.id;
    const id = sec.dataset.part || sec.id, name = sec.dataset.label || ''; // the last part's three sections share one marker
    if (name !== curName && nowEl) { nowEl.textContent = name; curName = name; }
    railLinks.forEach((a) => (a.getAttribute('href') === '#' + id ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
    headLinks.forEach((a) => (a.getAttribute('href') === '#' + id ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
  }
  // while the marks are drawn, the frame keeps the label (see frame); in plain reading the middle of the screen decides
  const io = new IntersectionObserver((ents) => {
    ents.forEach((en) => { if (en.isIntersecting && (plainOn() || !ctx)) setNow(en.target); });
  }, { rootMargin: '-48% 0px -48% 0px' });
  secs.forEach((s) => io.observe(s));
  const rise = new IntersectionObserver((ents) => ents.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('in'); rise.unobserve(en.target); } }), { rootMargin: '0px 0px -2% 0px' });
  document.querySelectorAll('[data-rise]').forEach((el) => rise.observe(el));
  document.addEventListener('focusin', (e) => { const r2 = e.target.closest && e.target.closest('[data-rise]'); if (r2) r2.classList.add('in'); });

  /* ---------- playground: a space you walk into ----------
     The growth rings from the pause turn out to have depth. You walk in through them; the pieces wait slightly
     turned away and turn to face you as you come near. At every piece the walk comes to rest and all the marks
     gather into a frame around it. At the end the pieces gather into one overview around your mark. Everything
     is a function of scroll, so scrolling up plays it backwards. With motion off it is a calm list. */
  const PG = (() => {
    const sec = document.getElementById('playground');
    if (!sec) return null;
    const head = sec.querySelector('.play-head'), track = sec.querySelector('.play-track'), pin = sec.querySelector('.play-pin');
    const side = sec.querySelector('.play-side'), space = sec.querySelector('.play-space');
    const countEl = sec.querySelector('.play-count'), allBtn = sec.querySelector('.play-all'), bar = sec.querySelector('.play-bar'), rail = document.querySelector('.rail');
    const links = [...sec.querySelectorAll('.play-index a')];
    const P = [...sec.querySelectorAll('.piece')].map((f, k) => {
      const img = f.querySelector('img'), cap = f.querySelector('figcaption');
      return { f, img, a: f.querySelector('a.open'), cap, k, iw: +img.getAttribute('width'), ih: +img.getAttribute('height'), sm: img.dataset.sm, full: img.dataset.full, srcset: img.getAttribute('srcset'),
        nat: +(img.dataset.nat || 0), w: 0, h: 0, capH: 0, X: 0, Y: 0, Z: 0, sg: 1, sx: 0, sy: 0, s: 1, yaw: 0, alpha: 0, a3: 0, dz: 9, ov: 0, wantFull: false, hasFull: false, last: '' };
    });
    const NP = P.length, NG1 = sec.querySelectorAll('.pieces')[0].children.length;
    const GNAME = [...sec.querySelectorAll('.play-space h3.grp')].map((h) => h.textContent.trim()); // the two groups, named in the page
    const OVK = 4 / Math.sqrt(NP + 1); // the closing overview keeps the same size however many pieces there are
    const E = 2.4, PL = .17, PERS = 1100, GA = 2.39996323, GAP = 17;
    const stopQ = (k) => E + k + (k >= NG1 ? .5 : 0);
    const QL = stopQ(NP - 1);
    // desktop gets one more stretch at the end, to step back out into the two-column page
    let QEND = QL + 3, D0 = .85, trackH = 0, full = 0, fullKey = '';
    const zOf = (k) => 4.4 + 2.4 * k + (k >= NG1 ? 1.2 : 0);
    // ring k (0 innermost) sits at its own depth: outer rings near, inner rings far, so the head-on view is today's rings
    const RING_Z = Array.from({ length: RINGS }, (_, k) => 3.0 - (k / (RINGS - 1)) * 1.9);
    const GROUP = new Uint8Array(N), FP = new Float32Array(N);
    for (let i = 0; i < N; i++) { GROUP[i] = Math.min(NP - 1, Math.floor(i * NP / N)); FP[i] = (i * 0.618034) % 1; }
    // the tunnel: the Listening field's rule (each mark one golden angle on from the last) wrapped around the walk, so you move through it
    const FF = new Float32Array(N), TUN = new Uint8Array(N), RANK = new Float32Array(N);
    for (let i = 0; i < N; i++) FF[i] = ((i >> 1) * 0.618034) % 1;
    let RW = 300;
    let on3d = false, B = 1, trackTop = 0, box = { l: 0, r: 0, t: 0, h: 0, w: 0 }, fc = { x: 0, y: 0 }, maskL = -1e4, maskR = 1e4, lastW = 0, lastH = 0;
    let q = -9, qs = -9, qPrev = -9, vz = 0, lastScroll = 0, lastY = 0, lastDir = 0, settled = true, restClock = 0, cur = -1, seenTo = -1, cutAt = -1e4, holdUntil = 0, lite = false, slowRun = 0;
    let youW = 0, youX = 0, youY = 0, camZ = 0, active = false, fullE = 0, pgFloor = 0, cutLen = 260;
    // a way out: a close button at the top left while you are inside the walk. It eases you out to where the walk ends,
    // the list on the left and every piece gathered on the right
    const exitBtn = document.createElement('button');
    exitBtn.type = 'button'; exitBtn.className = 'walk-exit'; exitBtn.setAttribute('aria-label', 'Leave the walk and see all the pieces'); exitBtn.title = 'Leave the walk';
    exitBtn.innerHTML = '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M1 1L9 9M9 1L1 9"/></svg>';
    document.body.appendChild(exitBtn);
    const ex = (x) => x * x * (3 - 2 * x);

    function perimeter(t, x0, y0, x1, y1) {
      const w = x1 - x0, h = y1 - y0, per = 2 * (w + h), d = t * per;
      if (d < w) return [x0 + d, y0];
      if (d < w + h) return [x1, y0 + (d - w)];
      if (d < 2 * w + h) return [x1 - (d - w - h), y1];
      return [x0, y1 - (d - 2 * w - h)];
    }

    function layout() {
      on3d = motionOn();
      sec.classList.toggle('pg-3d', on3d);
      const inSide = on3d && !mobile();
      if (inSide && head.parentNode !== side) side.prepend(head);
      if (!inSide && head.parentNode !== sec) sec.prepend(head);
      [side, rail, bar].forEach((el) => { if (el) { el.style.opacity = ''; el.style.visibility = ''; el.style.transform = ''; el.style.pointerEvents = ''; } });
      fullKey = '';
      if (!on3d) {
        track.style.height = ''; lastW = 0;
        // each photo's box is reserved before the file arrives, so the page never grows under the reader
        P.forEach((p) => { p.f.style.cssText = ''; p.cap.style.width = ''; p.img.style.cssText = 'width: 100%; aspect-ratio: ' + p.iw + ' / ' + p.ih; p.a.style.width = 'min(100%, ' + (mobile() ? '92vw' : '40vw') + ', calc(var(--vh, 1vh) * ' + (78 * p.iw / p.ih).toFixed(3) + '))'; p.f.removeAttribute('aria-current'); p.a.removeAttribute('tabindex'); if (p.srcset) p.img.setAttribute('srcset', p.srcset); p.last = ''; p.off = undefined; });
        closeSheet(); return;
      }
      // phones: ignore the address bar sliding in and out
      if (mobile() && W === lastW && Math.abs(H - lastH) < 120 && lastH) { trackTop = track.getBoundingClientRect().top + scrollY; return; }
      lastW = W; lastH = H;
      B = (mobile() ? .4 : .46) * H;
      QEND = QL + (mobile() ? 2.3 : 3);
      D0 = mobile() ? .6 : .85;
      trackH = Math.round(QEND * B + H);
      track.style.height = trackH + 'px';
      if (!mobile()) {
        // inside the walk the whole page is the space: the piece rests in the middle, between the header and the bar
        const w2 = Math.min(W * .6, 1000), h2 = H - 64 - 28 - 52 - 84;
        box = { l: (W - w2) / 2, r: (W + w2) / 2, t: 64 + 28, h: h2 };
        maskL = -1e4; maskR = 1e4;
      } else {
        box = { l: 32, r: W - 32, t: 64 + 24, h: H * .5 };
        maskL = -1e4; maskR = 1e4;
      }
      box.w = box.r - box.l;
      fc = { x: (box.l + box.r) / 2, y: box.t + box.h / 2 };
      space.style.setProperty('--mL', maskL + 'px'); space.style.setProperty('--mR', maskR + 'px');
      P.forEach((p) => {
        const s2 = Math.min(box.w / p.iw, box.h / p.ih, p.nat ? 1.25 * p.nat / Math.max(p.iw, p.ih) : 9);
        p.w = Math.round(p.iw * s2); p.h = Math.round(p.ih * s2);
        p.f.style.width = p.w + 'px'; p.img.style.height = p.h + 'px'; p.a.style.width = '';
        p.img.removeAttribute('srcset');
        if (!p.hasFull && p.img.getAttribute('src') !== p.sm) p.img.setAttribute('src', p.sm);
        p.cap.style.width = Math.max(p.w, Math.min(box.w, 320)) + 'px';
        p.last = ''; p.off = undefined;
      });
      P.forEach((p) => { p.capH = p.cap.offsetHeight || 20; });
      // the path: each piece one golden angle on from the last, widening the further in you go
      const A = mobile() ? W * .34 : W * .25;
      const sp = (k) => [A * Math.sqrt(k + 2) * Math.cos(k * GA + .6), A * .62 * Math.sqrt(k + 2) * Math.sin(k * GA + .6)];
      const s0 = sp(0);
      P.forEach((p) => { const v = sp(p.k); p.X = v[0] - s0[0]; p.Y = v[1] - s0[1]; p.Z = zOf(p.k); });
      P.forEach((p) => { p.sg = p.k ? (Math.sign(p.X - P[p.k - 1].X) || 1) : -1; });
      RW = Math.max(W, H) * .39;
      trackTop = track.getBoundingClientRect().top + scrollY;
    }
    const retop = () => { if (on3d) trackTop = track.getBoundingClientRect().top + scrollY; };
    if ('ResizeObserver' in window) { let rq = 0; new ResizeObserver(() => { cancelAnimationFrame(rq); rq = requestAnimationFrame(retop); }).observe(document.querySelector('main') || document.body); }

    // where the camera stands at scroll position v (beats)
    function camera(v) {
      const q0 = stopQ(0);
      if (v <= D0) return [0, 0, 0];
      if (v < q0) return [0, 0, (P[0].Z - 1) * smooth(D0, q0 - PL, v)];
      for (let k = 0; k < NP - 1; k++) {
        if (v < stopQ(k + 1)) {
          const e = smooth(stopQ(k) + PL, stopQ(k + 1) - PL, v), a = P[k], b = P[k + 1];
          return [lerp(a.X, b.X, e), lerp(a.Y, b.Y, e), lerp(a.Z - 1, b.Z - 1, e)];
        }
      }
      const l = P[NP - 1];
      return [l.X, l.Y, l.Z - 1 + 1.4 * smooth(QL + PL, QL + 1.1, v)];
    }

    function setCurrent(k) {
      if (k === cur) return;
      cur = k; seenTo = Math.max(seenTo, k);
      links.forEach((a, j) => {
        if (j === k) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
        a.classList.toggle('seen', j < k || j <= seenTo);
      });
      P.forEach((p) => { if (on3d) p.a.setAttribute('tabindex', p.k === k ? '0' : '-1'); });
      if (countEl) countEl.textContent = k < NG1 ? `${GNAME[0]}, ${k + 1} of ${NG1}` : `${GNAME[1]}, ${k - NG1 + 1} of ${NP - NG1}`;
    }

    function wantImages(k) {
      const reach = 1;
      P.forEach((p) => {
        const want = Math.abs(p.k - k) <= reach;
        if (want && !p.hasFull && !p.loading) {
          p.loading = true;
          const im = new Image(); im.src = p.full;
          im.decode().catch(() => {}).then(() => { p.loading = false; if (on3d && Math.abs(p.k - cur) <= reach + 1) { p.img.setAttribute('src', p.full); p.hasFull = true; } });
        } else if (!want && p.hasFull && Math.abs(p.k - k) > reach + 1) { p.img.setAttribute('src', p.sm); p.hasFull = false; }
      });
    }

    // motion off: the marks hug whichever figure is nearest the middle of the screen, as the old Playground did
    function calm(S) {
      let best = null, bd = 1e9;
      P.forEach((p) => { const r2 = p.img.getBoundingClientRect(); const d = Math.abs((r2.top + r2.bottom) / 2 - H / 2); if (d < bd && r2.height > 10) { bd = d; best = p; } });
      if (!best) return false;
      const a2 = best.img.getBoundingClientRect(), c2 = best.cap.getBoundingClientRect();
      const x0 = Math.min(a2.left, c2.left), x1 = Math.max(a2.right, c2.right), y0 = a2.top, y1 = Math.max(a2.bottom, c2.bottom);
      for (let i = 0; i < N; i++) {
        const m = 14 + TY[i] * 7, pt = perimeter(FP[i], x0 - m, y0 - m, x1 + m, y1 + m);
        DXn[i] = (pt[0] - S.cx) / S.s; DYn[i] = (pt[1] - S.cy) / S.s; DA[i] = 1; DSZ[i] = 1;
      }
      setCurrent(best.k);
      return false;
    }

    // the side column, the side markers and the bar trade places as the page changes logic
    function fades() {
      if (mobile()) return;
      const k2 = fullE.toFixed(2) + (side.classList.contains('sheet') ? 's' : '');
      if (k2 === fullKey) return;
      fullKey = k2;
      const v = +fullE.toFixed(2), sheet = side.classList.contains('sheet');
      if (!sheet) {
        side.style.opacity = String(1 - v); side.style.transform = v ? `translateY(${(-26 * v).toFixed(1)}px) scale(${(1 - .04 * v).toFixed(3)})` : '';
        side.style.visibility = v > .98 ? 'hidden' : ''; side.style.pointerEvents = v > .5 ? 'none' : '';
      }
      if (rail) { rail.style.opacity = String(1 - v); rail.style.visibility = v > .98 ? 'hidden' : ''; rail.style.pointerEvents = v > .5 ? 'none' : ''; }
      if (bar) { bar.style.opacity = String(v); bar.style.visibility = v < .02 ? 'hidden' : 'visible'; bar.style.pointerEvents = v < .5 ? 'none' : ''; }
    }

    // leaving the walk by a jump: put the page back as it is outside the walk (side markers, side column, pieces)
    let clean = true;
    function rest() {
      if (clean || !on3d) return;
      clean = true; full = 0; fullE = 0; fullKey = ''; qs = -9; qPrev = -9; pgFloor = 0; fades(); exitBtn.classList.remove('on'); // a fresh start next time, so nothing blinks
      P.forEach((p) => { p.f.style.opacity = '0'; p.f.style.transform = 'none'; p.f.classList.add('still'); p.off = true; p.f.style.pointerEvents = 'none'; p.last = ''; });
    }
    function update(now, dt, S) {
      if (!on3d) return calm(S);
      clean = false;
      const sy0 = scrollY, oy = sy0 < trackTop ? trackTop - sy0 : sy0 > trackTop + trackH - H ? trackTop + trackH - H - sy0 : 0;
      q = (sy0 - trackTop) / B;
      if (Math.abs(q - qs) > 3) { if (qs > -8) cutAt = now; qs = q; }
      else qs += (q - qs) * (1 - Math.exp(-dt / .08));
      if (Math.abs(q - qs) < 1e-4) qs = q;
      const cam = camera(qs);
      vz = lerp(vz, (cam[2] - camZ) / Math.max(dt, .001), .2); camZ = cam[2];
      // open the pause's rings under the first scrolls, and let them stop turning
      pgFloor = qs > -.2 ? smooth(0, .6, qs) : 0; // stepping in opens the rings with the scroll (see frame)
      // desktop: the two-column page gives way to the whole page, and comes back at the end
      const desk = !mobile();
      const pan = desk ? smooth(0, .9, qs) : smooth(.6, stopQ(0) - PL, qs);
      // on the way out the overview glides back to the right first, then the text returns beside it
      const tOut = desk ? smooth(QL + 1.95, QL + 2.55, qs) : 0;
      full = desk ? smooth(0, .8, qs) * (1 - smooth(QL + 2.3, QL + 2.85, qs)) : 0;
      // the side column, the side markers and the bar swap over briefly as you pass the halfway point, so none of them
      // ever rests half-faded
      fullE += ((full > .5 ? 1 : 0) - fullE) * (1 - Math.exp(-dt * 7)); if (Math.abs(fullE - Math.round(fullE)) < .004) fullE = Math.round(fullE);
      fades();
      exitBtn.classList.toggle('on', desk ? full > .5 && qs < QL + 2.2 : qs > stopQ(0) - .6 && qs < QL + 1.2);
      const cx = lerp(S.cx, fc.x, pan), cy = lerp(S.cy - oy, fc.y, pan);
      // which piece is in front, and are we resting there
      let kn = 0, db = 1e9;
      for (let k = 0; k < NP; k++) { const d = Math.abs(qs - stopQ(k)); if (d < db) { db = d; kn = k; } }
      const inside = qs > E - .6 && qs < QL + .6;
      const resting = inside && db < PL * .95 && now - lastScroll > 200 && Math.abs(q - qs) < .01;
      const rc0 = restClock;
      restClock = resting ? Math.min(1.6, restClock + dt) : Math.max(0, restClock - dt * 5);
      const restW = clamp(restClock / .6), near = smooth(PL * 1.8, PL * .5, db);
      if (inside) { setCurrent(kn); wantImages(kn); }
      const capA = inside ? smooth(PL, PL * .3, db) : 0;
      // the closing overview
      const mb = Math.min(box.w, box.h) * OVK, ovR = lerp(mb * .125, S.s * OVK * .125, tOut), tb = lerp(mb * .16, S.s * OVK * .16, tOut);
      const ocx = lerp(fc.x, S.cx, tOut), ocy = lerp(fc.y, S.cy, tOut);
      youW = smooth(QL + 1.45, QL + 1.9, qs); youX = ocx; youY = ocy + oy;
      const entry = desk ? smooth(.55, 1.3, qs) : smooth(.3, 1.1, qs);
      // pieces
      for (const p of P) {
        const dz = p.Z - cam[2]; p.dz = dz;
        let sx = 0, sy = 0, s = 1, yaw = 0, a3 = 0;
        if (dz > .05) {
          s = 1 / dz; sx = cx + (p.X - cam[0]) * s; sy = cy + (p.Y - cam[1]) * s;
          const facing = dz >= 1 ? smooth(2.4, 1.15, dz) : smooth(.84, .99, dz);
          yaw = 8 * p.sg * (1 - facing) * smooth(7.5, 4, dz);
          // far pieces sit in the fog; a passing piece fades before it can come at you
          a3 = (dz > 1 ? lerp(.4, 1, smooth(7, 1.5, dz)) * smooth(12.5, 9, dz) : smooth(.84, .985, dz)) * entry;
          if (lite && Math.abs(p.k - kn) > 1) a3 = 0;
        }
        const ov = ex(clamp((qs - (QL + .55 + .63 * p.k / Math.max(1, NP - 1))) / .6));
        p.ov = ov;
        if (ov > 0) {
          const rr = ovR * Math.sqrt(p.k + 2), an = p.k * GA + .6, os = tb / Math.max(p.w, p.h);
          const ox = ocx + rr * Math.cos(an), oyy = ocy + rr * Math.sin(an);
          if (a3 < .01) { sx = ox; sy = oyy; s = os; } else { sx = lerp(sx, ox, ov); sy = lerp(sy, oyy, ov); s = lerp(s, os, ov); }
          yaw *= 1 - ov;
        }
        let alpha = Math.max(a3 * (1 - ov), ov);
        p.a3 = a3;
        if (p.k !== kn && inside) alpha *= 1 - Math.max(restW, near);
        p.sx = sx; p.sy = sy; p.s = s; p.yaw = yaw; p.alpha = alpha;
        // a piece nobody can see is set aside: flat, with no layer of its own, and left alone until it comes near (the one
        // in front and two either side stay ready). It stays in the page, so a screen reader still finds every piece
        if (alpha < .002 && Math.abs(p.k - kn) > 2) { if (p.off !== true) { p.off = true; p.f.style.opacity = '0'; p.f.style.transform = 'none'; p.f.classList.add('still'); p.f.style.pointerEvents = 'none'; p.last = ''; } continue; }
        if (p.off !== false) p.off = false;
        const still = Math.abs(s - 1) < .002 && Math.abs(yaw) < .02;
        const tx = sx - p.w / 2, ty = sy - p.h / 2;
        const tr = still ? `translate3d(${Math.round(tx)}px, ${Math.round(ty)}px, 0)` : `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) scale(${s.toFixed(4)}) perspective(${PERS}px) rotateY(${yaw.toFixed(2)}deg)`;
        const key = tr + '|' + alpha.toFixed(3) + '|' + (p.k === kn ? capA.toFixed(2) : 0);
        if (key !== p.last) {
          p.last = key;
          p.f.style.transform = tr; p.f.style.opacity = alpha.toFixed(3);
          p.f.style.zIndex = String(Math.max(1, Math.round(1000 - dz * 40)));
          p.f.style.pointerEvents = alpha > .15 ? 'auto' : 'none';
          p.f.style.setProperty('--capa', p.k === kn && ov < .01 ? capA.toFixed(2) : '0');
          p.f.classList.toggle('still', still);
        }
      }
      // the tunnel is the Listening field seen from inside: the marks keep their golden-angle order, and walking forward
      // moves every mark one step outward along the spiral, so the sunflower flows past you and refills from the centre
      const tunVis = 1 - smooth(QL + .3, QL + 1.2, qs), turn = motionOn() ? T * .02 : 0;
      const flow = cam[2] * N / 8.5;
      // the far end of the tunnel leans toward where the walk is heading
      const ahead = P[Math.min(NP - 1, kn + 1)], adz = Math.max(1.2, ahead.Z - cam[2]);
      const farX = cx + (ahead.X - cam[0]) / adz * .45, farY = cy + (ahead.Y - cam[1]) / adz * .45;
      const fpc = P[kn], ftau = !inside ? 0 : fpc.dz >= 1 ? smooth(2.4, 1.15, fpc.dz) : smooth(.84, .99, fpc.dz);
      // marks
      const fpiece = P[kn], fx0 = fc.x - fpiece.w / 2, fx1 = fc.x + fpiece.w / 2, fy0 = fc.y - fpiece.h / 2, fy1 = fc.y + fpiece.h / 2 + GAP + fpiece.capH;
      const cr = capA > .05 ? P[kn].cap.getBoundingClientRect() : null, capBox = cr && cr.width > 0 ? { l: cr.left - 10, r: cr.right + 10, t: cr.top - 8, b: cr.bottom + 8 } : null;
      for (let i = 0; i < N; i++) {
        let x = 0, y = 0, a = 0, z = 1;
        const rz = RING_Z[RING_OF[i]], rdz = rz - cam[2];
        TUN[i] = 0;
        if (rdz > .4 && qs < stopQ(0)) {
          // still part of its ring
          const fl = ringShape(i), fx = S.cx + fl[0] * S.s, fy = S.cy + fl[1] * S.s, g = rz / rdz;
          x = cx + (fx - S.cx) * g; y = cy + oy + (fy - S.cy) * g;
          a = rdz > .7 ? 1 : smooth(.4, .7, rdz); z = Math.min(1.8, g);
        } else {
          {
            // the same spacing as the Listening field (radius grows with the square root of the order), a little tighter at the centre
            const u = (((i + flow) % N) + N) % N / N, rr = RW * Math.pow(u, .62), th = i * GA - turn;
            RANK[i] = u * N; TUN[i] = qs >= stopQ(0) || rdz <= .4 ? 1 : 0;
            const ccx = lerp(farX, cx, Math.sqrt(u)), ccy = lerp(farY, cy, Math.sqrt(u));
            x = ccx + rr * Math.cos(th); y = ccy + rr * Math.sin(th) + oy;
            a = smooth(0, .06, u) * smooth(1, .92, u) * lerp(.5, 1, smooth(.04, .4, u)) * tunVis * (qs < stopQ(0) ? smooth(.4, .12, rdz) : 1);
            z = .55 + 1.45 * u * u;
          }
          // every other mark leans in to frame the piece you are arriving at, the way the Listening field leans toward you
          if ((i & 1) === 0 && ftau > 0 && fpc.ov < .01) {
            const m = 14 + TY[i] * 7, pt = perimeter(FF[i], -fpc.w / 2 - m, -fpc.h / 2 - m, fpc.w / 2 + m, fpc.h / 2 + GAP + fpc.capH + m);
            const yr = fpc.yaw * .017453, cs = Math.cos(yr), sn = Math.sin(yr), f = PERS / (PERS + pt[0] * sn);
            const fx = fpc.sx + fpc.s * pt[0] * cs * f, fy = fpc.sy + fpc.s * pt[1] * f + oy;
            x = lerp(x, fx, ftau); y = lerp(y, fy, ftau); a = lerp(a, fpc.a3 > 0 ? 1 : 0, ftau); z = lerp(z, Math.min(1.4, fpc.s), ftau);
            if (ftau > .3) TUN[i] = 0;
          }
          // the closing overview: each piece keeps its own marks around it
          const gp = P[GROUP[i]];
          if (gp.ov > 0) {
            if (gp.ov > .3) TUN[i] = 0;
            const m = (5 + TY[i] * 3) / Math.max(gp.s, .05), pt = perimeter(FP[i], -gp.w / 2 - m, -gp.h / 2 - m, gp.w / 2 + m, gp.h / 2 + m);
            x = lerp(x, gp.sx + gp.s * pt[0], gp.ov); y = lerp(y, gp.sy + gp.s * pt[1] + oy, gp.ov); a = lerp(a, gp.ov, gp.ov); z = lerp(z, .8, gp.ov);
          }
        }
        // keep the marks off the text column and the side markers, and off the caption of the piece in front of you
        if (capBox && x > capBox.l && x < capBox.r && y > capBox.t && y < capBox.b) a = 0;
        if (x < maskL + 64) a *= smooth(maskL, maskL + 64, x);
        if (x > maskR - 60) a *= smooth(maskR, maskR - 60, x);
        DXn[i] = (x - S.cx) / S.s; DYn[i] = (y - S.cy) / S.s; DA[i] = a; DSZ[i] = z;
      }
      // a gentle settle: once you pause just short of a piece, finish the step for you, only ever in the direction you were going
      if (!settled && !touching && now - Math.max(lastScroll, touchEndAt) > 220 && now > holdUntil && inside && !window.__pgNoSettle) {
        settled = true;
        for (let k = 0; k < NP; k++) {
          const d = (stopQ(k) - q) * B;
          if (Math.abs(d) > 1.5 && Math.abs(d) < Math.min(90, PL * 1.6 * B) && Math.sign(d) === lastDir) { holdUntil = now + 700; scrollTo({ top: scrollY + d, behavior: 'smooth' }); break; }
        }
      }
      active = Math.abs(q - qs) > 1e-4 || restClock !== rc0 || (youW > 0 && motionOn());
      if (Math.abs(qs - qPrev) > 1e-4) { qPrev = qs; active = true; }
      return active;
    }

    // jumping to a piece: glide when it is close, cut with a short fade when it is far
    function go(k, focusIt) {
      if (!on3d) { P[k].f.scrollIntoView({ block: 'center', behavior: motionOn() ? 'smooth' : 'auto' }); if (focusIt) P[k].a.focus({ preventScroll: true }); return; }
      const yAt = () => track.getBoundingClientRect().top + scrollY + stopQ(k) * B, far = Math.abs(k - (cur < 0 ? 0 : cur)) > 3 || q < E - .6 || q > QL + .6;
      holdUntil = performance.now() + (far ? 600 : 1400);
      if (far) { cutAt = performance.now(); cutLen = 260; space.classList.add('cut'); setTimeout(() => { scrollTo({ top: yAt(), behavior: 'instant' }); setTimeout(() => space.classList.remove('cut'), 60); }, 130); }
      else scrollTo({ top: yAt(), behavior: 'smooth' });
      if (focusIt) setTimeout(() => P[k].a.focus({ preventScroll: true }), far ? 260 : 900);
    }

    function leave() {
      const qT = mobile() ? QEND - .02 : QL + 2.95;
      exitBtn.classList.remove('on'); holdUntil = performance.now() + 1200;
      cutAt = performance.now(); cutLen = 760; space.classList.add('slow', 'cut'); // a slow dissolve, out of the walk and into the overview
      setTimeout(() => { retop(); scrollTo({ top: trackTop + qT * B, behavior: 'instant' }); setTimeout(() => { space.classList.remove('cut'); setTimeout(() => space.classList.remove('slow'), 500); }, 90); }, 340);
    }
    exitBtn.addEventListener('click', leave);
    function closeSheet() { side.classList.remove('sheet'); if (allBtn) allBtn.setAttribute('aria-expanded', 'false'); fullKey = ''; if (!mobile()) { side.style.opacity = ''; side.style.visibility = ''; side.style.transform = ''; side.style.pointerEvents = ''; } }
    if (allBtn) allBtn.addEventListener('click', () => {
      const o = !side.classList.contains('sheet');
      if (!o) { closeSheet(); return; }
      side.classList.add('sheet'); allBtn.setAttribute('aria-expanded', 'true'); fullKey = '';
      side.style.opacity = ''; side.style.visibility = ''; side.style.transform = ''; side.style.pointerEvents = '';
      const a2 = side.querySelector('a[aria-current]') || side.querySelector('.play-index a'); if (a2) a2.focus({ preventScroll: true });
    });
    links.forEach((a2) => a2.addEventListener('click', (e) => { closeSheet(); if (!on3d) return; e.preventDefault(); go(+a2.dataset.k, true); }));

    // opening a piece
    const dlg = sec.querySelector('.play-open'), dImg = dlg.querySelector('img'), dCap = dlg.querySelector('figcaption');
    let openK = -1, tStart = null;
    function openPiece(k) {
      openK = (k + NP) % NP; const p = P[openK];
      dImg.src = p.full; dImg.width = p.iw; dImg.height = p.ih; dImg.alt = p.img.alt; dCap.textContent = p.cap.textContent;
      if (!dlg.open) dlg.showModal();
    }
    P.forEach((p) => p.a.addEventListener('click', (e) => {
      e.preventDefault();
      if (on3d && p.k !== cur) { go(p.k, false); return; }
      openPiece(p.k);
    }));
    dlg.querySelectorAll('[data-step]').forEach((b2) => b2.addEventListener('click', () => openPiece(openK + +b2.dataset.step)));
    dlg.querySelector('[data-close]').addEventListener('click', () => dlg.close());
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
    dlg.addEventListener('wheel', () => dlg.close(), { passive: true });
    dlg.addEventListener('touchstart', (e) => { tStart = e.touches.length === 1 ? e.touches[0].clientY : null; }, { passive: true });
    dlg.addEventListener('touchmove', (e) => { if (tStart !== null && e.touches.length === 1 && Math.abs(e.touches[0].clientY - tStart) > 48) dlg.close(); }, { passive: true });
    dlg.addEventListener('close', () => { const k = openK; if (k < 0) return; if (on3d && k !== cur) go(k, true); else P[k].a.focus({ preventScroll: true }); });
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && side.classList.contains('sheet')) { closeSheet(); allBtn.focus(); } });
    addEventListener('scroll', () => { const y = scrollY; if (y !== lastY) lastDir = Math.sign(y - lastY); lastY = y; lastScroll = performance.now(); if (performance.now() > holdUntil) settled = false; }, { passive: true });

    // switching motion keeps your place
    function modeChange() {
      const k = cur < 0 ? 0 : cur, wasIn = (() => { const r2 = sec.getBoundingClientRect(); return r2.top < H * .5 && r2.bottom > H * .5; })();
      layout(); measure();
      if (wasIn) {
        if (on3d) scrollTo({ top: trackTop + stopQ(k) * B, behavior: 'instant' });
        else P[k].f.scrollIntoView({ block: 'center', behavior: 'instant' });
      }
    }
    // the spiral arms of the field: each mark joined to the marks 21 and 34 places on, the two families of spirals a sunflower shows
    function drawLattice(c2, px2, py2, wgt) {
      if (!on3d) return;
      const LMAX2 = Math.pow(RW * .26, 2);
      c2.lineWidth = .8;
      for (const strong of [false, true]) {
        c2.beginPath(); let any = false;
        for (let i = 0; i < N; i++) {
          if (!TUN[i]) continue;
          for (const st of [21, 34]) {
            const j = (i + st) % N;
            if (!TUN[j] || RANK[i] + st >= N) continue;
            const al = Math.min(DA[i], DA[j]), lx = px2[i] - px2[j], ly = py2[i] - py2[j];
            if (al < .08 || (al > .55) !== strong || lx * lx + ly * ly > LMAX2) continue; // no long stray lines
            c2.moveTo(px2[i], py2[i]); c2.lineTo(px2[j], py2[j]); any = true;
          }
        }
        if (!any) continue;
        c2.strokeStyle = `rgba(217,171,62,${((strong ? .2 : .09) * wgt).toFixed(3)})`; c2.stroke();
      }
    }
    // a lighter walk on slow devices
    function perf(dt) { if (lite) return; slowRun = dt > .024 ? slowRun + 1 : 0; if (slowRun > 20) { lite = true; R.classList.add('lite'); } }

    const hashGo = () => { const m = location.hash.match(/^#p-/) && P.find((p) => '#' + p.f.id === location.hash); if (m) requestAnimationFrame(() => go(m.k, false)); };
    addEventListener('hashchange', hashGo);
    addEventListener('load', () => { (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => setTimeout(hashGo, 60)); });

    return {
      layout, update, modeChange, perf, drawLattice, rest,
      openFloor: () => (on3d ? pgFloor : 0),
      ringSpeed: () => (on3d ? 1 - smooth(0, .6, (scrollY - trackTop) / B) : 1),
      retop,
      pinTop: () => (on3d ? trackTop : -1), // where the walk pins, in page pixels
      calm: () => !on3d, // motion off: the pieces are a list in the page
      mob: () => (on3d ? smooth(-.6, 0, q) : 1),
      dip: (now) => { const t2 = (now - cutAt) / cutLen; return t2 >= 0 && t2 < 1 ? .25 + .75 * Math.abs(t2 * 2 - 1) : 1; },
      sig: () => qs.toFixed(3) + ':' + restClock.toFixed(2) + ':' + (youW > 0 ? Math.round(performance.now() / 40) : 0),
      you: () => ({ w: on3d ? youW : 0, x: youX, y: youY }),
      vz: () => (on3d ? vz : 0),
      debug: () => ({ q, qs, restClock, cur, on3d, B, trackTop, box, fc, daMax: Math.max(...DA), daMean: DA.reduce((x, y) => x + y, 0) / N, dx: Array.from(DXn.slice(0, 5)), da: Array.from(DA.slice(0, 5)) }),
    };
  })();

  /* ---------- after Contact: the marks weave a band across the page, and a line surfaces in the middle of it ----------
     The line answers the cursor the same way the marks do: it parts around it and settles back. */
  const WD = (() => {
    const sec = document.getElementById('wander');
    if (!sec) return null;
    const h = sec.querySelector('.wander-line');
    h.setAttribute('aria-label', h.textContent.replace(/\s+/g, ' ').trim());
    const LT = [];
    const split = (node) => {
      [...node.childNodes].forEach((n) => {
        if (n.nodeType === 3) {
          const frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach((part) => {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(' ')); return; }
            const w = document.createElement('span'); w.className = 'w'; w.setAttribute('aria-hidden', 'true');
            [...part].forEach((ch) => { const l = document.createElement('span'); l.className = 'l'; l.textContent = ch; w.appendChild(l); LT.push({ el: l, ox: 0, oy: 0, cx: 0, cy: 0, last: '' }); });
            frag.appendChild(w);
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1) split(n);
      });
    };
    split(h);
    sec.classList.add('split');
    const place = () => LT.forEach((o) => { o.cx = o.el.offsetLeft + o.el.offsetWidth / 2; o.cy = o.el.offsetTop + o.el.offsetHeight / 2; }); // the line is their offset parent
    place();
    addEventListener('resize', place);
    if (document.fonts) document.fonts.ready.then(place);
    // The band is a short strip in the page, right under Contact's last lines. It forms as it rises into view, and the
    // moment it is whole the next text follows: the marks move on into the rings and the line fades. Nothing waits.
    const prev = sec.previousElementSibling, prevCol = prev ? prev.querySelector('.col') : null, after = sec.nextElementSibling, foot = document.querySelector('footer.site');
    // where the band's centre sits on screen: whole, starts handing over, handed over. Desktop sits it higher, so the
    // ring it pours into is in view below it
    const OUT1 = .08; let WHOLE = .6, OUT0 = .56;
    let GC = 1, GR = 1, SP = 12, GAP = 48;
    LT.forEach((o) => { o.op = 0; });
    function geo() {
      const mob = mobile(), lw = h.offsetWidth, lh = h.offsetHeight, half = Math.ceil(N / 2);
      const pad = Math.max(19.2, Math.min(W * .06, 104)), sp = mob ? 12 : Math.max(11, Math.min(14, W / 105)), gap = mob ? 24 : 48;
      // desktop: the line sits at the text column's left edge and the marks fill the width to its right, up to the side markers
      let cols = mob ? Math.floor((W - 2 * pad) / sp) + 1 : Math.floor((W - Math.max(pad, 110) - (h.getBoundingClientRect().right + gap + sp)) / sp) + 1;
      cols = Math.max(1, cols);
      const per = mob ? half : N, rows = Math.ceil(per / cols); cols = Math.ceil(per / rows);
      return { mob, lh, sp, gap, cols, rows, bandH: mob ? 2 * rows * sp + 2 * gap + lh : Math.max(rows * sp, lh) };
    }
    // the grid is dealt once per screen size, so no mark ever swaps places while you scroll
    function layout() {
      const g = geo(); GC = g.cols; GR = g.rows; SP = g.sp; GAP = g.gap;
      WHOLE = g.mob ? .6 : .37; OUT0 = WHOLE - .04;
      const secH = Math.round(g.bandH + 2 * (g.mob ? 20 : 28));
      sec.style.height = secH + 'px';
      // the band follows Contact's last line closely: its first row sits a short step under it.
      // Measured without the rise offset, so it holds before the text has risen.
      sec.style.marginTop = '';
      const docTop = (el) => { let y = 0; for (let e = el; e; e = e.offsetParent) y += e.offsetTop; return y; };
      const lastText = prevCol;
      let pull = 0;
      if (prev && lastText) {
        const firstRow = g.mob ? 20 : 28 + (g.bandH - g.rows * g.sp) / 2; // from the band's top edge to its first row of marks
        pull = Math.max(0, docTop(prev) + prev.offsetHeight - (docTop(lastText) + lastText.offsetHeight) - Math.max(0, (g.mob ? 44 : 64) - firstRow));
      }
      sec.style.marginTop = pull ? -Math.round(pull) + 'px' : '';
      // a link to the band lands with it whole, in its place on screen (the page already keeps the header's height clear)
      const headH = parseFloat(getComputedStyle(R).scrollPaddingTop) || 0;
      sec.style.scrollMarginTop = Math.max(0, Math.round((WHOLE - .02) * H - secH / 2 - headH)) + 'px';
      // the page runs on a little past the hand-off, so the rings are whole while the poem is still in view
      const last = !(after && after.nextElementSibling && after.nextElementSibling.matches('section'));
      if (after) after.style.minHeight = motionOn() && last ? Math.max(0, Math.round(SH * (1.1 - OUT1) - secH / 2 - (foot ? foot.offsetHeight : 0))) + 'px' : '';
      // the morphs, in scroll distance from each section's top (see blend)
      const top = sec.offsetTop, at = (v) => secH / 2 + H / 2 - v * H; // the band's centre at v of the screen height
      // the band starts to form only once Contact is fully in place, and is whole by the time it reaches WHOLE on screen
      // (a little higher if Contact sits close above it, so the change never feels rushed)
      const home = prev ? prev.offsetTop + prev.offsetHeight / 2 - top : -Infinity, lo = Math.max(at(WHOLE) - H * .42, home);
      const hi = Math.max(at(WHOLE), lo + H * .22);
      TEXIN = { lo, hi };
      const oLo = Math.max(at(OUT0), hi + H * .04) - secH;
      let oHi = Math.max(at(OUT1), hi + H * .52) - secH;
      // desktop: the ring is whole by the time the poem reaches the middle of the screen, where a visitor rests to read it
      const bcol = after ? after.querySelector('.col') : null;
      if (bcol && !g.mob) oHi = Math.max(oLo + H * .3, Math.min(oHi, docTop(bcol) + bcol.offsetHeight / 2 - after.offsetTop - H * .1));
      TEXOUT = { lo: oLo, hi: oHi };
    }
    layout();
    if (document.fonts) document.fonts.ready.then(() => { place(); layout(); measure(); });
    function hide() {}
    // the line is part of the page: always there, no fade; it only needs updating while it is on screen
    const live = () => { const r = h.getBoundingClientRect(); return r.bottom > -40 && r.top < H + 40; };
    function update(now, dt, ptr) {
      const anim = motionOn(), r = h.getBoundingClientRect();
      const kO = anim ? 1 - Math.exp(-dt * 9) : 1;
      let moving = false;
      LT.forEach((o) => {
        let dxo = 0, dyo = 0;
        if (ptr && anim) {
          const dx = ptr.x - (r.left + o.cx), dy = ptr.y - (r.top + o.cy), d = Math.hypot(dx, dy);
          if (d < 140 && d > .1) { const f2 = Math.pow(1 - d / 140, 2) * 30; dxo -= dx / d * f2 - dy / d * f2 * .45; dyo -= dy / d * f2 + dx / d * f2 * .45; }
        }
        o.ox += (dxo - o.ox) * kO; o.oy += (dyo - o.oy) * kO;
        if (Math.abs(dxo - o.ox) + Math.abs(dyo - o.oy) > .05) moving = true;
        const key = o.ox.toFixed(1) + ',' + o.oy.toFixed(1);
        if (key !== o.last) { o.last = key; o.el.style.transform = key === '0.0,0.0' ? '' : `translate3d(${o.ox.toFixed(1)}px, ${o.oy.toFixed(1)}px, 0)`; }
      });
      // the band: desktop, one block to the right of the line; phones, a block above and below it
      if (!mobile()) {
        const y = r.top + r.height / 2, bx0 = r.right + GAP + SP;
        TXR = { sp: SP, cols: GC, a: [bx0, y, bx0 + (GC - 1) * SP, y], b: null };
      } else {
        const bx0 = (W - (GC - 1) * SP) / 2, bx1 = bx0 + (GC - 1) * SP, ta = r.top - GAP - (GR - 1) * SP / 2, tb = r.bottom + GAP + (GR - 1) * SP / 2;
        TXR = { sp: SP, cols: GC, a: [bx0, ta, bx1, ta], b: [bx0, tb, bx1, tb] };
      }
      return moving;
    }
    return { update, hide, layout, live };
  })();

  /* ---------- toggles ---------- */
  const plainBtn = document.getElementById('plain'), motionBtns = [...document.querySelectorAll('.motion-pill')];
  const sync = () => {
    if (plainBtn) { plainBtn.setAttribute('aria-pressed', plainOn()); plainBtn.textContent = plainOn() ? 'Back to the full page' : 'Plain reading'; }
    motionBtns.forEach((b) => { b.setAttribute('aria-pressed', motionOn()); b.textContent = motionOn() ? 'Motion on' : 'Motion off'; });
  };
  sync();
  if (plainBtn) plainBtn.addEventListener('click', () => { R.dataset.plain = plainOn() ? 'off' : 'on'; store.set('plain', R.dataset.plain); sync(); requestAnimationFrame(() => { measure(); }); });
  motionBtns.forEach((b) => b.addEventListener('click', () => { R.dataset.motion = motionOn() ? 'off' : 'on'; store.set('motion', R.dataset.motion); sync(); if (PG) PG.modeChange(); if (WD) { WD.layout(); measure(); } }));

  /* ---------- the cursor: a Persian plum dot, with a small light when you click ---------- */
  if (matchMedia('(pointer: fine)').matches) {
    R.classList.add('has-dot');
    const dot = document.createElement('div'); dot.className = 'cursor-dot gone'; dot.setAttribute('aria-hidden', 'true');
    document.body.appendChild(dot);
    let cx = -100, cy = -100, queued = false;
    const place = () => { queued = false; dot.style.transform = `translate3d(${cx}px, ${cy}px, 0)`; };
    addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') return; cx = e.clientX; cy = e.clientY; dot.classList.remove('gone'); if (!queued) { queued = true; requestAnimationFrame(place); } }, { passive: true });
    document.addEventListener('mouseleave', () => dot.classList.add('gone'));
    const HOT = 'a, button, summary, label, [data-piece], .feature, [data-route], [data-works], .doors li';
    document.addEventListener('pointerover', (e) => {
      const t = e.target.closest ? e.target : null;
      const onRail = !!(t && t.closest('.rail a'));
      dot.classList.toggle('on-rail', onRail);
      dot.classList.toggle('hover', !onRail && !!(t && t.closest(HOT)));
    });
    addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse') return;
      dot.classList.add('down');
      const l = document.createElement('div'); l.className = 'cursor-light'; l.setAttribute('aria-hidden', 'true');
      l.style.setProperty('--at', `translate3d(${e.clientX}px, ${e.clientY}px, 0)`);
      document.body.appendChild(l); l.addEventListener('animationend', () => l.remove());
    });
    addEventListener('pointerup', () => dot.classList.remove('down'));
  }

  /* ---------- desktop only: soft out-of-focus lights drifting toward the lens ---------- */
  (() => {
    const wide = matchMedia('(min-width: 901px) and (pointer: fine)');
    const bc = document.createElement('canvas'); bc.id = 'bokeh'; bc.setAttribute('aria-hidden', 'true');
    if (cv) cv.after(bc); else document.body.prepend(bc);
    const bx = bc.getContext('2d');
    const sprite = (rgb) => {
      const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
      const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      gr.addColorStop(0, `rgba(${rgb},.34)`); gr.addColorStop(.45, `rgba(${rgb},.26)`); gr.addColorStop(.75, `rgba(${rgb},.1)`); gr.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return c;
    };
    const SPR = [sprite('217,171,62'), sprite('143,208,204'), sprite('120,190,186'), sprite('239,232,218')];
    const rb = rng(31), P = [];
    const spawn = (p, far) => { p.x = (rb() * 2 - 1) * 1.3; p.y = (rb() * 2 - 1) * 1.1; p.z = far ? 2.2 + rb() * 1.2 : .45 + rb() * 3; p.k = Math.floor(rb() * 10) % 4; p.r = 18 + rb() * 30; p.v = .05 + rb() * .07; p.a = .55 + rb() * .45; p.ph = rb() * 6.28; return p; };
    for (let i = 0; i < 26; i++) P.push(spawn({}, false));
    let bw = 0, bh = 0, last2 = performance.now(), acc = 0;
    // drawn at a third of the resolution and scaled up: the lights stay out of focus without a live blur, at a fraction of the cost
    const LR = .3;
    const size = () => { bw = innerWidth; bh = innerHeight; bc.width = Math.round(bw * LR); bc.height = Math.round(bh * LR); bc.style.width = bw + 'px'; bc.style.height = bh + 'px'; bx.setTransform(LR, 0, 0, LR, 0, 0); };
    size(); addEventListener('resize', size);
    let mx = 0, my = 0;
    addEventListener('pointermove', (e) => { mx = e.clientX / innerWidth - .5; my = e.clientY / innerHeight - .5; }, { passive: true });
    const tick = (now) => {
      const dt = Math.min(.05, (now - last2) / 1000); last2 = now; acc += dt;
      if (!wide.matches || plainOn() || document.hidden || R.classList.contains('lite')) { bx.clearRect(0, 0, bw, bh); requestAnimationFrame(tick); return; }
      if (acc < 1 / 40) { requestAnimationFrame(tick); return; }
      const step = acc; acc = 0;
      const anim = motionOn();
      bx.clearRect(0, 0, bw, bh);
      const f = Math.min(bw, bh) * .55, sy = scrollY;
      for (const p of P) {
        if (anim) { p.z -= (p.v + (PG ? PG.vz() * .45 : 0)) * step; p.x += Math.sin(now / 4000 + p.ph) * .004 * step; if (p.z < .35) spawn(p, true); else if (p.z > 3.6) { spawn(p, false); p.z = .5 + rb() * .3; } }
        const sx = bw / 2 + (p.x / p.z) * f - mx * 40 / p.z, syy = bh / 2 + (p.y / p.z) * f - my * 30 / p.z - ((sy * .04) / p.z) % (bh * 1.4);
        const r = p.r / p.z;
        if (sx < -r || sx > bw + r) continue;
        const fadeIn = Math.min(1, (3.4 - p.z) / 1.1), fadeOut = Math.min(1, (p.z - .35) / .45);
        bx.globalAlpha = Math.max(0, Math.min(fadeIn, fadeOut)) * p.a * .3;
        const y2 = ((syy % (bh + 2 * r)) + bh + 2 * r) % (bh + 2 * r) - r;
        bx.drawImage(SPR[p.k], sx - r, y2 - r, r * 2, r * 2);
      }
      bx.globalAlpha = 1;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  })();

  addEventListener('resize', resize);
  addEventListener('load', () => { measure(); if (PG) PG.retop(); });
  const t0 = performance.now();
  resize();
  if (!motionOn()) started = true;
  requestAnimationFrame(frame);
  window.__marks = { get T() { return T; }, N, tgt: (i) => [curS.cx + TX[i] * curS.s, curS.cy + TYp[i] * curS.s], txr: () => TXR, pg: () => PG && PG.debug(), px: (i) => [PX[i], PY[i]], works: () => WORK_IDX.map((i) => [PX[i], PY[i]]) };
})();
