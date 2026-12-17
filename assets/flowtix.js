/* Flowtix — scroll engine, navigation and the pixel mark */
(() => {
  const d = document, root = d.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

  /* ── words: split a heading so scroll can light it up word by word ── */
  const split = el => {
    const words = el.textContent.trim().split(/\s+/);
    el.textContent = '';
    words.forEach((w, i) => {
      const s = d.createElement('span');
      s.className = 'w'; s.style.setProperty('--i', i); s.textContent = w;
      el.append(s, i < words.length - 1 ? ' ' : '');
    });
    el.style.setProperty('--n', words.length);
  };
  d.querySelectorAll('[data-words]').forEach(split);

  /* ── scrub: every [data-scrub] element gets --p (0..1) from its scroll position ── */
  const scrubs = [...d.querySelectorAll('[data-scrub]')].map(el => ({ el, mode: el.dataset.scrub, last: -1 }));
  const hero = d.querySelector('.hero');
  const nav = d.querySelector('.nav');
  const hs = d.querySelector('[data-hscroll]');
  const track = hs && hs.querySelector('.hs-track');
  let vh = innerHeight, lastY = scrollY, queued = false, menuOpen = false;

  function layoutHs() {
    if (!hs) return;
    const on = innerWidth >= 960 && innerHeight >= 560 && !reduce;
    hs.classList.toggle('is-h', on);
    hs.style.height = ''; track.style.transform = ''; hs._dist = 0;
    if (!on) return;
    hs._dist = Math.max(0, track.scrollWidth - innerWidth);
    hs.style.height = (innerHeight + hs._dist) + 'px';
  }

  function update() {
    queued = false;
    vh = innerHeight;
    const y = scrollY;
    const max = Math.max(1, root.scrollHeight - vh);
    root.style.setProperty('--scroll', clamp(y / max).toFixed(4));

    if (nav) {
      nav.classList.toggle('is-stuck', y > 24);
      if (!menuOpen) {
        if (y > lastY + 4 && y > 480) nav.classList.add('is-hidden');
        else if (y < lastY - 4 || y < 480) nav.classList.remove('is-hidden');
      }
    }
    lastY = y;

    for (const s of scrubs) {
      const r = s.el.getBoundingClientRect();
      let p;
      switch (s.mode) {
        case 'pin': p = -r.top / Math.max(1, r.height - vh); break;
        case 'through': p = (vh - r.top) / (vh + r.height); break;
        case 'read': p = (vh * .86 - r.top) / (vh * .5); break;
        case 'center': p = (vh * .56 - r.top) / Math.max(1, r.height); break;
        default: p = (vh * .94 - r.top) / (vh * .46);
      }
      p = clamp(p);
      if (Math.abs(p - s.last) > .0004) { s.last = p; s.el.style.setProperty('--p', p.toFixed(4)); }
    }
    if (hero) hero.classList.toggle('is-b', (scrubs.find(s => s.el === hero) || {}).last > .3);

    if (hs && hs._dist) {
      const r = hs.getBoundingClientRect();
      const p = clamp(-r.top / hs._dist);
      track.style.transform = 'translate3d(' + (-p * hs._dist).toFixed(1) + 'px,0,0)';
      hs.style.setProperty('--p', p.toFixed(4));
    }
  }
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };

  if (reduce) {
    scrubs.forEach(s => s.el.style.setProperty('--p', s.mode === 'pin' ? 0 : 1));
    addEventListener('scroll', () => { if (nav) nav.classList.toggle('is-stuck', scrollY > 24); }, { passive: true });
  } else {
    addEventListener('scroll', queue, { passive: true });
  }
  let rz;
  addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { layoutHs(); queue(); }, 120); });
  addEventListener('load', () => { layoutHs(); queue(); });
  if (d.fonts && d.fonts.ready) d.fonts.ready.then(() => { layoutHs(); queue(); });
  layoutHs(); update();

  /* ── one-shot reveals, step markers, counters ── */
  const once = (sel, cls, margin) => {
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add(cls); io.unobserve(e.target); }
    }), { rootMargin: margin, threshold: .1 });
    d.querySelectorAll(sel).forEach(el => io.observe(el));
  };
  once('[data-reveal]', 'in', '0px 0px -10% 0px');
  once('[data-on]', 'on', '0px 0px -44% 0px');

  const fmt = (el, v) => {
    const dec = +(el.dataset.decimals || 0);
    return (el.dataset.prefix || '') + v.toLocaleString(root.lang || 'en', { minimumFractionDigits: dec, maximumFractionDigits: dec }) + (el.dataset.suffix || '');
  };
  if (!reduce) {
    const cio = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return;
      cio.unobserve(e.target);
      const el = e.target, to = +el.dataset.count, t0 = performance.now(), dur = 1500;
      el._run = 1;
      const step = t => {
        const k = clamp((t - t0) / dur), ease = 1 - Math.pow(1 - k, 4);
        const dec = +(el.dataset.decimals || 0), m = Math.pow(10, dec);
        el.textContent = fmt(el, k < 1 ? Math.round(to * ease * m) / m : to);
        if (k < 1) requestAnimationFrame(step); else el._run = 2;
      };
      requestAnimationFrame(step);
    }), { rootMargin: '0px 0px -6% 0px', threshold: .05 });
    d.querySelectorAll('[data-count]').forEach(el => { el.textContent = fmt(el, 0); cio.observe(el); });
  }

  /* ── mobile menu ── */
  const toggle = d.querySelector('.nav-toggle');
  if (toggle && nav) {
    const set = open => {
      const labels = [toggle.dataset.open || 'Menu', toggle.dataset.close || 'Close'];
      menuOpen = open;
      nav.classList.toggle('is-open', open);
      nav.classList.remove('is-hidden');
      toggle.setAttribute('aria-expanded', open);
      toggle.textContent = labels[+open];
      root.style.overflow = open ? 'hidden' : '';
    };
    toggle.addEventListener('click', () => set(!menuOpen));
    nav.querySelectorAll('.nav-links a').forEach(a => a.addEventListener('click', () => set(false)));
    addEventListener('keydown', e => { if (e.key === 'Escape' && menuOpen) { set(false); toggle.focus(); } });
    matchMedia('(min-width:1100px)').addEventListener('change', () => set(false));
  }

  /* ── language switched: re-split headings, re-format numbers, re-measure ── */
  d.addEventListener('flowtix:lang', () => {
    d.querySelectorAll('[data-words]').forEach(split);
    d.querySelectorAll('[data-count]').forEach(el => { if (el._run !== 1) el.textContent = fmt(el, reduce || el._run === 2 ? +el.dataset.count : 0); });
    layoutHs();
    if (reduce) scrubs.forEach(s => s.el.style.setProperty('--p', s.mode === 'pin' ? 0 : 1)); else { scrubs.forEach(s => { s.last = -1; }); update(); }
  });

  /* ── phone: product cards swipe sideways, the pixels under them follow ── */
  const cards = d.querySelector('.hs-cards'), dots = d.querySelectorAll('.hs-dots i');
  if (cards && dots.length) cards.addEventListener('scroll', () => {
    const c = cards.children[0]; if (!c) return;
    const i = Math.round(cards.scrollLeft / (c.offsetWidth + 14));
    dots.forEach((el, k) => el.classList.toggle('on', k === i));
  }, { passive: true });

  /* ── the mark: the logo rebuilt from its own pixels, released into lanes as you scroll ── */
  const MARK = '30,6,00b3ed;31,6,00b4ee;32,6,00b2ed;33,6,00b0ed;34,6,00afee;35,6,00b0ef;36,6,00aeee;37,6,00adee;38,6,00a9ee;39,6,00a6ee;40,6,00a6ef;41,6,00a3ee;42,6,00a1ee;43,6,009fee;44,6,009fef;45,6,009cee;46,6,009aee;47,6,0098ee;48,6,0096ef;49,6,0095ee;50,6,0093ed;51,6,0091ed;52,6,0092ee;53,6,0091ed;54,6,0090ed;55,6,0091ed;56,6,0090ee;57,6,008fee;58,6,008eed;59,6,008bec;26,7,00b7f3;27,7,00bbf8;28,7,00bcfa;29,7,00bcf9;30,7,00bcfa;31,7,00bbfa;32,7,00bafb;33,7,00b9fa;34,7,00b7f9;35,7,00b5fb;36,7,00b3fb;37,7,00b2fb;38,7,00affa;39,7,00aefb;40,7,00acfc;41,7,00a9fb;42,7,00a8fc;43,7,00a6fb;44,7,00a4fc;45,7,00a3fb;46,7,00a0fa;47,7,009ffb;48,7,009dfd;49,7,009bfb;50,7,0099fa;51,7,0099fd;52,7,0099fc;53,7,0099fc;54,7,0099fc;55,7,009afd;56,7,0099fd;57,7,0097fb;58,7,0096fd;59,7,0094fa;24,8,00b4ee;25,8,00bbf9;26,8,00bcfb;27,8,00bbfa;28,8,00bbfa;29,8,00bbfa;30,8,00bbf9;31,8,00baf9;32,8,00b9f9;33,8,00b7f9;34,8,00b5f9;35,8,00b3fa;36,8,00b0f9;37,8,00aff9;38,8,00adf9;39,8,00abfa;40,8,00a9fa;41,8,00a7fc;42,8,00a4fb;43,8,00a3fc;44,8,00a1f9;45,8,009ff9;46,8,009ef9;47,8,009dfc;48,8,009bfb;49,8,0099fb;50,8,0099fc;51,8,0099fd;52,8,0099fd;53,8,009afd;54,8,0099fd;55,8,0099fd;56,8,0099fd;57,8,0097fc;58,8,0096fd;59,8,0090f2;23,9,00b6f3;24,9,00bcfa;25,9,00bbfa;26,9,00bcfb;27,9,00bcfa;28,9,00bcf9;29,9,00bcfa;30,9,00baf9;31,9,00b8fa;32,9,00b8fa;33,9,00b5fa;34,9,00b4fa;35,9,00b3fa;36,9,00b0f9;37,9,00adf8;38,9,00abf9;39,9,00aafa;40,9,00a7fa;41,9,00a4fb;42,9,00a4fc;43,9,00a2fa;44,9,009ff9;45,9,009ef9;46,9,009dfa;47,9,009bfa;48,9,0098f9;49,9,0099fa;50,9,0099fc;51,9,0099fc;52,9,0099fc;53,9,0099fc;54,9,0099fc;55,9,0099fc;56,9,0097fb;57,9,0097fc;58,9,0096fc;22,10,00b2ef;23,10,00baf9;24,10,00bcfa;25,10,00bdf9;26,10,00bdf9;27,10,00bdf9;28,10,00bdf9;29,10,00bbf9;30,10,00b8f8;31,10,00b7fa;32,10,00b6fb;33,10,00b4f9;34,10,00b2f9;35,10,00b1f9;36,10,00aff9;37,10,00acf9;38,10,00aaf9;39,10,00a8fa;40,10,00a5fa;41,10,00a3fb;42,10,00a1fa;43,10,009ff9;44,10,009ff9;45,10,009ef9;46,10,009cfa;47,10,009afa;48,10,0099f9;49,10,0099f9;50,10,0099f9;51,10,0099fc;52,10,0099fa;53,10,0099fb;54,10,0099fc;55,10,0099fd;56,10,0097fb;57,10,0097fd;58,10,0092f4;22,11,00bcfa;23,11,00bcfa;24,11,00bcf9;25,11,00bdf9;26,11,00bdf9;27,11,00bdfa;28,11,00bbf9;29,11,00b9f9;30,11,00b8f9;31,11,00b6f9;32,11,00b5fa;33,11,00b2f9;34,11,00b0f9;35,11,00b0f9;36,11,00aef9;37,11,00abf8;38,11,00a9fb;39,11,00a6fb;40,11,00a4fa;41,11,00a2fb;42,11,009ffa;43,11,009ff9;44,11,009ef9;45,11,009dfa;46,11,009afa;47,11,0099f9;48,11,0099fa;49,11,0099fb;50,11,0099fb;51,11,0099fd;52,11,0099fa;53,11,0099fa;54,11,0099fb;55,11,0099fd;56,11,0097fd;57,11,0096fd;21,12,00b8f5;22,12,00bcfa;23,12,00bcfa;24,12,00bdf9;25,12,00bdf9;26,12,00bdf9;27,12,00bcf9;28,12,00baf9;29,12,00b8f9;30,12,00b7f9;31,12,00b5f8;32,12,00b4fa;33,12,00b2fb;34,12,00b0f9;35,12,00adf9;36,12,00abfa;37,12,00a9fa;38,12,00a7fb;39,12,00a3fb;40,12,00a3fb;41,12,00a1fa;42,12,009ffa;43,12,009efa;44,12,009dfa;45,12,009cf9;46,12,009afb;47,12,0099f9;48,12,0099fb;49,12,0099fd;50,12,0099fd;51,12,0099fc;52,12,0099fa;53,12,0099fc;54,12,0099fd;55,12,0098fb;56,12,0096fb;57,12,0092f5;21,13,00bcfa;22,13,00bcfa;23,13,00bcfa;24,13,00bcfa;25,13,00bdfa;26,13,00bcf9;27,13,00bbf9;28,13,00bafa;29,13,00b8f9;30,13,00b6f9;31,13,00b4fa;32,13,00b2f9;33,13,00b0f9;34,13,00aff9;35,13,00adf9;36,13,00aafa;37,13,00a7fa;38,13,00a5fa;39,13,00a3fb;40,13,00a1fa;41,13,009ef9;42,13,009efa;43,13,009dfa;44,13,009bfa;45,13,0098f9;46,13,0099f9;47,13,0099fb;48,13,0099fd;49,13,0099fd;50,13,009afd;51,13,009afd;52,13,0099fd;53,13,0099fd;54,13,0099fd;55,13,0097fb;56,13,0096f9;20,14,00b6f0;21,14,00bdfb;22,14,00bdf9;23,14,00bcfa;24,14,00bcfa;25,14,00bdfa;26,14,00baf9;27,14,00b9f8;28,14,00b7f8;29,14,00b7f9;30,14,00b5f9;31,14,00b3f9;32,14,00b0f9;33,14,00aff9;34,14,00acf8;35,14,00abf9;36,14,00a9fa;37,14,00a6fb;38,14,00a3fb;39,14,00a3fb;40,14,009ff9;41,14,009ef9;42,14,009dfa;43,14,009cfa;44,14,009afb;45,14,0098f9;46,14,0099f9;47,14,0098fb;48,14,009afe;49,14,009afd;50,14,0099fd;51,14,0099fd;52,14,009afe;53,14,0099fd;54,14,0097fd;55,14,0097fc;56,14,008eee;20,15,00b7f1;21,15,00bdfa;22,15,00bcfa;23,15,00bcfa;24,15,00bcfa;25,15,00bbf8;26,15,00b9f8;27,15,00b7f9;28,15,00b5f8;29,15,00b5f9;30,15,00b2f9;31,15,00b0f9;32,15,00aff9;33,15,00adf9;34,15,00abf9;35,15,00a9f9;36,15,00a7fa;37,15,00a4f9;38,15,00a3fa;39,15,00a0fb;40,15,009ff9;41,15,009ef9;42,15,009cf9;43,15,0099fa;44,15,0098f9;45,15,0098f9;46,15,0099f9;47,15,0098fb;48,15,0099fd;49,15,009afd;50,15,0097fb;51,15,0097fb;52,15,0097fd;53,15,0097fd;54,15,0097fc;55,15,008eee;20,16,00bbf6;21,16,00bdfa;22,16,00bcfa;23,16,00bcf9;24,16,00baf8;25,16,00b8f7;26,16,00b7f7;27,16,00b6f9;28,16,00b6f9;29,16,00b4fa;30,16,00b1fa;31,16,00b0f9;32,16,00aefb;33,16,00acfa;34,16,00aafa;35,16,00a8fa;36,16,00a6fa;37,16,00a4fb;38,16,00a3fa;39,16,00a0fa;40,16,009ef9;41,16,009efb;42,16,009cfa;43,16,009afb;44,16,009bfc;45,16,009afb;46,16,0099fa;47,16,0099fc;48,16,0099fd;49,16,0099fd;50,16,0099fd;51,16,0097fc;52,16,0096fd;53,16,0094f7;20,17,00befa;21,17,00bdf9;22,17,00bdfa;23,17,00bbf9;24,17,00b9f8;25,17,00baf9;26,17,00b3f5;27,17,00acf1;28,17,00aaf1;29,17,00aaf3;30,17,00a9f3;31,17,00abf5;32,17,00a9f6;33,17,00a7f6;34,17,00a6f6;35,17,00a6f7;36,17,00a4f8;37,17,00a1f7;38,17,009ff7;39,17,009ff6;40,17,009cf6;41,17,009bf8;42,17,0099f6;43,17,0098f7;44,17,0098f7;45,17,0098f8;46,17,0097f8;47,17,0096f7;48,17,0095f7;49,17,0095f6;50,17,0093f5;51,17,0090f2;19,18,00b4ee;20,18,00bdf9;21,18,00bcf9;22,18,00bdfa;23,18,009ce2;24,18,0067bb;25,18,003f9d;26,18,002e8f;27,18,002b8b;28,18,002b8a;29,18,002b8b;19,19,00b7f2;20,19,00bdf9;21,19,00adee;22,19,005ab1;23,19,003193;24,19,003192;25,19,003192;26,19,003091;27,19,002e90;28,19,002e8e;29,19,002c8c;8,20,0035a0;9,20,0037a3;10,20,0037a3;11,20,00329b;19,20,00baf6;20,20,009fe4;21,20,003e9e;22,20,003497;23,20,003599;24,20,00359b;25,20,00359a;26,20,003499;27,20,003397;28,20,003295;29,20,002e8e;8,21,0036a3;9,21,0038a6;10,21,0038a4;11,21,00349e;19,21,00a7ea;20,21,003ea1;21,21,00389e;22,21,003ba1;23,21,003ca4;24,21,003ca5;25,21,003ba4;26,21,003aa1;27,21,00389f;28,21,00379d;29,21,003392;8,22,0036a2;9,22,0038a4;10,22,0038a4;11,22,00349f;19,22,0052b2;20,22,003fa7;21,22,0041ab;22,22,0043ad;23,22,0043af;24,22,0042ad;25,22,0041ab;26,22,0040aa;27,22,003ea8;28,22,003da6;8,23,00349c;9,23,00359e;10,23,00339c;11,23,003298;18,23,006ec5;19,23,0047b2;20,23,0049b5;21,23,004bb8;22,23,004bb9;23,23,004bb8;24,23,0048b6;25,23,0047b5;26,23,0045b3;27,23,0044b2;28,23,003fa7;18,24,0055be;19,24,0052c0;20,24,0054c3;21,24,0056c5;22,24,0054c3;23,24,0053c2;24,24,0051c0;25,24,004fbe;26,24,004dbc;27,24,004bb9;28,24,0047b0;36,24,005cd8;37,24,005ede;38,24,005fde;39,24,005fdf;40,24,005fdf;41,24,005fdf;42,24,005cdc;43,24,005cdc;44,24,005bdc;45,24,005cdc;46,24,005cdc;47,24,005cdd;48,24,005adc;49,24,005adb;50,24,005adc;51,24,0058db;52,24,0055d9;53,24,0054d8;18,25,005ccb;19,25,005dcc;20,25,005ecd;21,25,005ece;22,25,005ccc;23,25,005ac9;24,25,0058c8;25,25,0056c7;26,25,0054c5;27,25,0051c1;33,25,005fda;34,25,0063e1;35,25,0063e3;36,25,0062e2;37,25,0061e2;38,25,0060e1;39,25,0060e2;40,25,0061e2;41,25,0060e2;42,25,005ee0;43,25,005ddf;44,25,005ddf;45,25,005ee0;46,25,005ee0;47,25,005ee1;48,25,005ce0;49,25,005ce0;50,25,005ce0;51,25,005bdf;52,25,0058dd;53,25,0056da;18,26,0066d3;19,26,0067d5;20,26,0067d5;21,26,0065d4;22,26,0063d2;23,26,0061d1;24,26,005fd0;25,26,005dce;26,26,005ccd;27,26,0058c6;32,26,0060e0;33,26,0061e2;34,26,0062e2;35,26,0062e3;36,26,0062e3;37,26,0062e3;38,26,0060e1;39,26,0061e2;40,26,0060e2;41,26,0061e3;42,26,005fe2;43,26,005de0;44,26,005de0;45,26,005de0;46,26,005ce0;47,26,005be0;48,26,005ce0;49,26,005be0;50,26,005be0;51,26,005adf;52,26,0057dc;53,26,0053d5;4,27,002f95;5,27,002a8d;17,27,006dd5;18,27,0070db;19,27,0070dc;20,27,006fdc;21,27,006dda;22,27,006ad9;23,27,0069d8;24,27,0067d7;25,27,0064d4;26,27,0063d3;27,27,005fcc;31,27,0060df;32,27,0060e2;33,27,0060e1;34,27,0061e2;35,27,0062e3;36,27,0060e1;37,27,0060e2;38,27,0060e2;39,27,0060e2;40,27,0061e2;41,27,0060e3;42,27,005ee1;43,27,005ddf;44,27,005ce0;45,27,005be0;46,27,005ce0;47,27,005ce0;48,27,005be0;49,27,005be0;50,27,005adf;51,27,0058dd;52,27,0057dc;3,28,002d92;4,28,00319b;5,28,003098;17,28,0076de;18,28,0079e2;19,28,0079e3;20,28,0078e2;21,28,0075e0;22,28,0072df;23,28,0070dd;24,28,006ddb;25,28,006bda;26,28,006ad9;30,28,005ede;31,28,0062e3;32,28,0060e1;33,28,0060e2;34,28,0060e1;35,28,0061e2;36,28,0060e2;37,28,0061e3;38,28,005fe2;39,28,005fe2;40,28,0060e2;41,28,005fe2;42,28,005ddf;43,28,005de0;44,28,005be0;45,28,005be0;46,28,005be0;47,28,005ce0;48,28,005be0;49,28,005bdf;50,28,0058dd;51,28,0057dc;52,28,0054d6;4,29,002e94;5,29,002c8d;11,29,0098f1;12,29,009af0;13,29,0096ed;17,29,0082ea;18,29,0081e7;19,29,0080e7;20,29,007ee6;21,29,007de5;22,29,007ae4;23,29,0077e2;24,29,0075e0;25,29,0072df;26,29,0070dd;30,29,0061e2;31,29,0061e2;32,29,0061e2;33,29,0061e2;34,29,0060e1;35,29,0060e2;36,29,005de0;37,29,005ddf;38,29,005ddf;39,29,005ddf;40,29,005ddf;41,29,005de0;42,29,005de0;43,29,005ce0;44,29,005ce0;45,29,005ce1;46,29,005ce0;47,29,005ce0;48,29,005adf;49,29,0059de;50,29,0057dc;51,29,0056da;11,30,009df5;12,30,009ef7;13,30,009af1;17,30,008cee;18,30,008bec;19,30,0088ea;20,30,0087ea;21,30,0083e9;22,30,0081e8;23,30,007fe7;24,30,007ce5;25,30,007ae4;26,30,0076dd;29,30,005edd;30,30,0062e2;31,30,0062e3;32,30,0062e3;33,30,0061e2;34,30,0060e2;35,30,0061e3;36,30,005fe1;37,30,005fe1;38,30,005ee1;39,30,005ddf;40,30,005de0;41,30,005ee1;42,30,005ce0;43,30,005be0;44,30,005ce0;45,30,005bdf;46,30,005bdf;47,30,005adf;48,30,005bdf;49,30,0058dd;50,30,0057dd;51,30,0054d6;11,31,009df5;12,31,009ef8;13,31,009af3;16,31,0090ec;17,31,0096f4;18,31,0093f2;19,31,0090f0;20,31,008ded;21,31,008aec;22,31,0088ec;23,31,0086eb;24,31,0083e9;25,31,0081e8;29,31,0062e3;30,31,0062e2;31,31,0062e2;32,31,0063e3;33,31,0061e2;34,31,0060e2;35,31,0061e2;36,31,0060e2;37,31,0061e3;38,31,005ee1;39,31,005de0;40,31,005ee1;41,31,005de0;42,31,005bdf;43,31,005be0;44,31,005bdf;45,31,005bdf;46,31,005bdf;47,31,005adf;48,31,0059de;49,31,0057dc;50,31,0055da;16,32,0095ed;17,32,0098f3;18,32,0097f2;19,32,0092ef;20,32,0092f0;21,32,0090f0;22,32,008eef;23,32,008cee;24,32,008aee;25,32,0087eb;28,32,005dd8;29,32,0062e2;30,32,0062e2;31,32,0062e2;32,32,0062e3;33,32,0061e2;34,32,0060e1;35,32,0060e1;36,32,0060e2;37,32,0060e2;38,32,005de0;39,32,005de0;40,32,005ce0;41,32,005bdf;42,32,005be0;43,32,005ce0;44,32,005be0;45,32,005be0;46,32,005adf;47,32,005ade;48,32,0058dd;49,32,0055da;21,33,0097f3;22,33,0094f2;23,33,0092f1;24,33,0090ef;25,33,008aea;28,33,005fdd;29,33,0062e2;30,33,0061e2;31,33,0062e2;32,33,0062e3;33,33,0062e3;34,33,0061e3;35,33,0060e2;36,33,0060e2;37,33,005ee1;38,33,005de0;39,33,005de0;40,33,005bdf;41,33,005ce0;42,33,005be0;43,33,005be0;44,33,005be0;45,33,005adf;46,33,0059de;47,33,0057dd;48,33,0053d6;21,34,009cf7;22,34,009bf6;23,34,009af5;24,34,0097f4;25,34,008eea;28,34,0061e0;29,34,0062e2;30,34,0062e2;31,34,0061e2;32,34,0061e2;33,34,0060e1;34,34,0060e3;35,34,005edf;36,34,005ede;37,34,005dde;38,34,0059d9;39,34,0058da;40,34,0058da;41,34,0057d9;42,34,0055d8;43,34,0055d8;44,34,0057d9;45,34,0055d7;46,34,0054d7;7,35,005fda;8,35,0062e0;9,35,005bd4;21,35,00a1f9;22,35,009ff7;23,35,009ef8;24,35,009df7;28,35,0062e4;29,35,0062e2;30,35,0061e3;31,35,0053ca;32,35,003999;33,35,002878;34,35,001f66;35,35,001d62;36,35,001c61;37,35,00195b;7,36,0063e2;8,36,0062e2;9,36,005eda;21,36,00a4f6;22,36,00a3f8;23,36,00a0f7;24,36,009af0;27,36,005cda;28,36,0061e2;29,36,005bd9;30,36,00328b;31,36,001e66;32,36,001d63;33,36,001d62;34,36,001c60;35,36,001b5f;36,36,001a5b;37,36,001759;8,37,005cd5;27,37,005ddd;28,37,0055cf;29,37,002679;30,37,00216f;31,37,00226f;32,37,00216f;33,37,00216c;34,37,001f68;35,37,001d64;36,37,001c62;15,38,0093f3;16,38,0091f1;27,38,0057d4;28,38,002981;29,38,002579;30,38,00267a;31,38,00257b;32,38,002579;33,38,002476;34,38,002372;35,38,00216e;36,38,001e66;15,39,0093f3;16,39,0092f3;27,39,00359a;28,39,002984;29,39,002a86;30,39,002a86;31,39,002984;32,39,002982;33,39,00267d;34,39,00257a;35,39,002476;36,39,001f6c;26,40,003aa5;27,40,002d8f;28,40,002f90;29,40,002f8f;30,40,002e8f;31,40,002d8d;32,40,002c8a;33,40,002a86;34,40,002983;35,40,00277f;26,41,003299;27,41,00349a;28,41,00339a;29,41,00339a;30,41,003398;31,41,003297;32,41,003093;33,41,002e8e;34,41,002c8a;35,41,002a86;18,42,009eee;19,42,00a8fb;20,42,00a6f9;21,42,00a6f9;26,42,0036a2;27,42,0038a4;28,42,0038a3;29,42,0037a2;30,42,00369f;31,42,00359e;32,42,00349a;33,42,003296;34,42,002f92;35,42,002b89;12,43,005de3;13,43,0059de;18,43,009eee;19,43,00a7fa;20,43,00a5f9;21,43,00a6fa;26,43,003cad;27,43,003dad;28,43,003cac;29,43,003ca9;30,43,003aa6;31,43,0038a3;32,43,0036a0;33,43,00349c;34,43,003299;35,43,002f8e;12,44,0056d5;18,44,00a0ef;19,44,00a7fa;20,44,00a6f9;21,44,00a6f9;25,44,003cae;26,44,0040b3;27,44,0040b3;28,44,0040b2;29,44,003eb0;30,44,003dad;31,44,003ba9;32,44,0039a5;33,44,0037a3;34,44,0036a0;19,45,009eec;20,45,009fed;21,45,009fed;25,45,0042b7;26,45,0044bb;27,45,0043b9;28,45,0043b8;29,45,0042b6;30,45,0040b2;31,45,003eae;32,45,003dac;33,45,003aa7;34,45,00369f;25,46,0047c1;26,46,0047bf;27,46,0046bf;28,46,0046be;29,46,0045bb;30,46,0043b8;31,46,0041b3;32,46,003faf;33,46,003dad;34,46,0039a3;25,47,004bc7;26,47,004bc6;27,47,004bc4;28,47,0049c1;29,47,0047bf;30,47,0046bd;31,47,0044ba;32,47,0041b4;33,47,003eb1;24,48,004ac6;25,48,004ecb;26,48,004ecb;27,48,004eca;28,48,004cc6;29,48,004ac4;30,48,0048c1;31,48,0046be;32,48,0044bb;33,48,0040b2;24,49,004ecd;25,49,0051cf;26,49,0050cd;27,49,004fcc;28,49,004eca;29,49,004dc8;30,49,004ac4;31,49,0047c0;32,49,0045bd;24,50,0053d5;25,50,0053d3;26,50,0052d0;27,50,0052d0;28,50,0050ce;29,50,004fcb;30,50,004cc7;31,50,004ac4;32,50,0043b8;23,51,0050cf;24,51,0054d8;25,51,0056d6;26,51,0053d3;27,51,0053d2;28,51,0052cf;29,51,004fcc;30,51,004bc8;23,52,0056d7;24,52,0057da;25,52,0058d8;26,52,0055d6;27,52,0053d3;28,52,0052d1;29,52,004cc9;23,53,0058db;24,53,0057db;25,53,0058da;26,53,0057d9;27,53,0052d5;28,53,004ccb;23,54,0059de;24,54,0057db;25,54,0058db;26,54,0053d4;22,55,0055d4;23,55,0059dd;24,55,0057dc;25,55,0053d3;22,56,0056da;23,56,0055d7';
  const cells = MARK.split(';').map(s => { const a = s.split(','); return [+a[0], +a[1], a[2]]; });
  const lift = hex => {           // keep the darkest logo blues readable on the dark ground
    let r = parseInt(hex.slice(0, 2), 16), g = parseInt(hex.slice(2, 4), 16), b = parseInt(hex.slice(4, 6), 16);
    const l = (.2126 * r + .7152 * g + .0722 * b) / 255;
    if (l < .3) { const k = (.3 - l) * 1.5; r += (44 - r) * k; g += (120 - g) * k; b += (255 - b) * k; }
    return 'rgb(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ')';
  };
  const LOOSE = ['#2CC4FF', '#1F5BFF', '#4D8DFF', '#0A6BFF'];

  d.querySelectorAll('canvas[data-flow]').forEach(cv => {
    const host = cv.closest('.hero, .page-hero') || cv.parentElement;
    const anchor = host.querySelector('[data-flow-anchor]');
    const ctx = cv.getContext('2d');
    if (!ctx || !anchor) return;
    let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const P = cells.map(c => ({ gx: c[0], gy: c[1], c: lift(c[2]), loose: 0 }));
    for (let i = 0; i < 190; i++) {
      const a = rnd() * 6.283, rad = 30 + rnd() * 34;
      P.push({ gx: 31 + Math.cos(a) * rad * 1.25, gy: 31 + Math.sin(a) * rad, c: LOOSE[i % 4], loose: 1 });
    }
    for (const p of P) {
      p.s = rnd(); p.d = rnd(); p.u = rnd(); p.lane = rnd(); p.rate = 3.2 + rnd() * 4.6;
      p.v = .035 + rnd() * .05; p.x = 0; p.y = 0; p.a = 0; p.lu = 0;
    }
    let W = 0, H = 0, cell = 4, ox = 0, oy = 0, wide = false, visible = true, raf = 0, t0 = 0, last = 0;
    let mx = -9999, my = -9999, started = false;
    let topBand = .06, markBand = .94;

    function layout() {
      const r = cv.getBoundingClientRect(), a = anchor.getBoundingClientRect();
      const dpr = Math.min(devicePixelRatio || 1, 2);
      W = r.width; H = r.height; wide = W >= 900;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cell = a.width / 64; ox = a.left - r.left; oy = a.top - r.top;
      topBand = Math.max(.02, (oy - cell * 6) / H); markBand = Math.min(.96, (oy + a.height + cell * 6) / H);
      for (const p of P) {
        p.fx = ox + (p.gx + .5) * cell; p.fy = oy + (p.gy + .5) * cell;
        if (!started) {
          const ang = rnd() * 6.283, dist = Math.max(W, H) * (.35 + rnd() * .5);
          p.x = p.fx + Math.cos(ang) * dist; p.y = p.fy + Math.sin(ang) * dist;
        }
      }
    }

    function draw(time, dt, intro, sp) {
      ctx.clearRect(0, 0, W, H);
      const R = wide ? 120 : 84, R2 = R * R;
      for (const p of P) {
        const born = clamp((intro - p.d * .9) / .5);                 // staggered arrival
        const m = clamp(sp * 1.7 - p.d * .7); const e = m * m * (3 - 2 * m); // release into lanes
        const fx = p.fx + Math.sin(time * 1.1 + p.s * 40) * cell * (p.loose ? 1.6 : .14);
        const fy = p.fy + Math.cos(time * .9 + p.s * 31) * cell * (p.loose ? 1.6 : .14);
        const u = (p.u + time * p.v) % 1;
        const band = wide ? (p.lane < .5 ? .08 + p.lane * .5 : .42 + p.lane * .5) : topBand + p.lane * (markBand - topBand);
        const laneY = H * (Math.round(band * 26) / 26);
        const sx = (u * 1.3 - .15) * W, sy = laneY + Math.sin(u * 9.4 + p.lane * 40) * H * .012;
        let tx = fx + (sx - fx) * e, ty = fy + (sy - fy) * e;
        if (e > .6 && u < p.lu) { p.x = tx; p.y = ty; }              // lane wrap: no streak back across the screen
        p.lu = u;
        if (R) {
          const dx = p.x - mx, dy = p.y - my, q = dx * dx + dy * dy;
          if (q < R2 && q > .01) { const dist = Math.sqrt(q), f = (1 - dist / R) * 46; tx += dx / dist * f; ty += dy / dist * f; }
        }
        if (born > 0) {
          const k = 1 - Math.exp(-dt * p.rate * (1 + e * 1.4));
          p.x += (tx - p.x) * k; p.y += (ty - p.y) * k;
        }
        const alpha = born * (p.loose ? .2 + e * .5 : 1 - e * .25);
        if (alpha <= .01) continue;
        const sz = cell * (p.loose ? .62 : .86) * (1 - e * .3);
        const w = sz * (1 + e * 2.6), h = sz * (1 - e * .35);
        ctx.globalAlpha = alpha; ctx.fillStyle = p.c;
        ctx.fillRect(p.x - w / 2, p.y - h / 2, w, h);
      }
      ctx.globalAlpha = 1;
    }

    const progress = () => {
      const r = host.getBoundingClientRect();
      const span = r.height - innerHeight > 80 ? r.height - innerHeight : r.height * .9;
      return clamp(-r.top / span);
    };

    function still() {
      layout();
      for (const p of P) { p.x = p.fx; p.y = p.fy; }
      draw(0, 0, 9, 0);
    }
    function frame(t) {
      raf = 0;
      if (!visible || d.hidden) return;
      if (!t0) { t0 = t; last = t; }
      const dt = Math.min(.05, (t - last) / 1000); last = t;
      draw((t - t0) / 1000, dt, (t - t0) / 1000 / 1.5, progress());
      raf = requestAnimationFrame(frame);
    }
    const kick = () => { if (!raf && visible && !reduce) { last = performance.now(); raf = requestAnimationFrame(frame); } };

    if (reduce) { still(); addEventListener('resize', still); return; }
    layout(); started = true;
    new IntersectionObserver(es => { visible = es[0].isIntersecting; kick(); }).observe(cv);
    d.addEventListener('visibilitychange', kick);
    let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(layout, 140); });
    if (d.fonts && d.fonts.ready) d.fonts.ready.then(layout);
    const point = e => { const r = cv.getBoundingClientRect(); mx = e.clientX - r.left; my = e.clientY - r.top; };
    const release = e => { if (e.pointerType !== 'mouse') { mx = -9999; my = -9999; } };
    addEventListener('pointermove', point, { passive: true });
    addEventListener('pointerdown', point, { passive: true });
    addEventListener('pointerup', release, { passive: true });
    addEventListener('pointercancel', release, { passive: true });
    kick();
  });
})();
