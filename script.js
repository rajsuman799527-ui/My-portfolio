const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;

/* =========================================================
   SOUND ENGINE (Web Audio, no files needed)
   ========================================================= */
const Sound = (() => {
  let ctx = null, master = null, on = true;
  try { on = localStorage.getItem('sr-sound') !== 'off'; } catch (e) {}

  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.5;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp); comp.connect(ctx.destination);
  }
  const ready = () => ctx && on && ctx.state === 'running';

  function tone({ f = 600, f2, type = 'sine', t = 0, d = 0.12, v = 0.15, a = 0.005 }) {
    if (!ready()) return;
    const now = ctx.currentTime + t;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, now);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, now + d);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(v, now + a);
    g.gain.exponentialRampToValueAtTime(0.0001, now + d);
    o.connect(g); g.connect(master);
    o.start(now); o.stop(now + d + 0.02);
  }
  function noise({ t = 0, d = 0.6, from = 300, to = 4000, v = 0.12, q = 1.2 }) {
    if (!ready()) return;
    const now = ctx.currentTime + t;
    const len = ctx.sampleRate * d;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(); src.buffer = buf;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = q;
    bp.frequency.setValueAtTime(from, now);
    bp.frequency.exponentialRampToValueAtTime(to, now + d);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(v, now + d * 0.4);
    g.gain.exponentialRampToValueAtTime(0.0001, now + d);
    src.connect(bp); bp.connect(g); g.connect(master);
    src.start(now);
  }

  const fx = {
    tick:  () => tone({ f: 1400, f2: 900, type: 'triangle', d: 0.05, v: 0.07 }),
    click: () => { tone({ f: 220, f2: 90, type: 'sine', d: 0.14, v: 0.28 }); tone({ f: 1800, f2: 1200, type: 'triangle', d: 0.04, v: 0.08 }); },
    key:   () => tone({ f: 1800 + Math.random() * 500, type: 'square', d: 0.02, v: 0.018, a: 0.001 }),
    whoosh:() => noise({ d: 0.7, from: 200, to: 5000, v: 0.2 }),
    whooshDown: () => noise({ d: 0.55, from: 4500, to: 250, v: 0.15 }),
    pop:   () => tone({ f: 380, f2: 760, type: 'sine', d: 0.12, v: 0.16 }),
    reveal:() => { tone({ f: 520, f2: 880, type: 'sine', d: 0.18, v: 0.05 }); },
    swing: () => tone({ f: 180, f2: 110, type: 'sine', d: 0.18, v: 0.1 }),
    chime: () => [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone({ f, type: 'sine', t: i * 0.09, d: 0.9, v: 0.12, a: 0.01 })),
    success: () => { tone({ f: 660, type: 'sine', d: 0.2, v: 0.14 }); tone({ f: 990, type: 'sine', t: 0.1, d: 0.35, v: 0.14 }); },
    boot:  () => { tone({ f: 110, f2: 440, type: 'sawtooth', d: 0.9, v: 0.05, a: 0.2 }); noise({ d: 0.9, from: 150, to: 2500, v: 0.08 }); },
  };

  function setOn(v) {
    on = v;
    try { localStorage.setItem('sr-sound', v ? 'on' : 'off'); } catch (e) {}
    const b = $('#soundBtn');
    b.setAttribute('aria-pressed', String(v));
    $('#soundTxt').textContent = v ? 'Sound On' : 'Sound Off';
    if (v) { init(); setTimeout(fx.pop, 30); }
  }
  return { init, play: n => fx[n] && fx[n](), setOn, get on() { return on; }, get ready() { return ready(); } };
})();

(function bootSound() {
  const unlock = () => { Sound.init(); if (!document.body.classList.contains('unlockedFx')) { document.body.classList.add('unlockedFx'); if ($('#loader') && !$('#loader').classList.contains('done')) Sound.play('boot'); } };
  ['pointerdown', 'keydown', 'touchstart'].forEach(e => addEventListener(e, unlock, { once: true, passive: true }));
  $('#soundBtn').onclick = () => { Sound.init(); Sound.setOn(!Sound.on); };
  $('#soundBtn').setAttribute('aria-pressed', String(Sound.on));
  $('#soundTxt').textContent = Sound.on ? 'Sound On' : 'Sound Off';
  // hover / click sounds on any element with data-snd
  $$('[data-snd]').forEach(el => {
    const type = el.dataset.snd;
    if (fine) el.addEventListener('mouseenter', () => Sound.play('tick'));
    el.addEventListener('click', () => Sound.play(type === 'tick' ? 'click' : type));
  });
  $$('.skill,.proj,.soc,.link-row').forEach(el => { if (fine && !el.dataset.snd) el.addEventListener('mouseenter', () => Sound.play('tick')); });
})();

/* =========================================================
   LOADER
   ========================================================= */
(function loader() {
  const bar = $('#ldbar'), cnt = $('#count');
  const total = still ? 300 : 3200;
  const t0 = performance.now();
  let lastTick = 0;
  function step(now) {
    const p = Math.min((now - t0) / total, 1);
    const e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;   // easeInOutQuad
    const n = Math.round(e * 100);
    cnt.textContent = n;
    bar.style.width = n + '%';
    if (n - lastTick >= 10) { lastTick = n; Sound.play('tick'); }
    if (p < 1) requestAnimationFrame(step); else finish();
  }
  function finish() {
    Sound.play('chime');
    setTimeout(() => {
      Sound.play('whoosh');
      $('#loader').classList.add('done');
      setTimeout(() => { document.body.classList.remove('loading'); startTyping(); }, 500);
    }, 450);
  }
  requestAnimationFrame(step);
})();

/* =========================================================
   TYPING EFFECT
   ========================================================= */
const words = ['AI Enthusiast', 'Python Learner', 'Class 10 Student'];
function startTyping() {
  const el = $('#typed');
  if (still) { el.textContent = words[0]; return; }
  let w = 0, c = 0, del = false;
  (function tick() {
    const word = words[w];
    c += del ? -1 : 1;
    el.textContent = word.slice(0, c);
    if (!del) Sound.play('key');
    let wait = del ? 45 : 95;
    if (!del && c === word.length) { del = true; wait = 1700; }
    else if (del && c === 0) { del = false; w = (w + 1) % words.length; wait = 400; }
    setTimeout(tick, wait);
  })();
}

/* =========================================================
   SCROLL: header, progress, active link, reveal
   ========================================================= */
const header = $('header');
const sections = $$('main section[id]');
let lastY = scrollY, scrollV = 0;
function onScroll() {
  const max = document.documentElement.scrollHeight - innerHeight;
  $('#progress').style.width = (max > 0 ? scrollY / max * 100 : 0) + '%';
  header.classList.toggle('stuck', scrollY > 30);
  let cur = 'home';
  sections.forEach(s => { if (scrollY >= s.offsetTop - innerHeight / 2.5) cur = s.id; });
  if (max > 0 && scrollY >= max - 8) cur = 'contact';
  $$('#nav a').forEach(a => a.classList.toggle('active', a.hash === '#' + cur));
  scrollV += scrollY - lastY; lastY = scrollY;
}
addEventListener('scroll', onScroll, { passive: true });
onScroll();

const io = new IntersectionObserver(list => list.forEach(e => {
  if (e.isIntersecting) {
    e.target.classList.add('show');
    if (e.target.classList.contains('fly') || e.target.classList.contains('proj')) {
      const i = +(getComputedStyle(e.target).getPropertyValue('--i')) || 0;
      setTimeout(() => Sound.play('reveal'), i * 140 + 150);
      setTimeout(() => e.target.classList.add('tilting'), 1500 + i * 140);
    }
    io.unobserve(e.target);
  }
}), { threshold: 0.18, rootMargin: '0px 0px -6% 0px' });
$$('.reveal,.fly').forEach(el => io.observe(el));

/* mobile menu */
$('#menu').onclick = () => {
  const open = $('#nav').classList.toggle('open');
  $('#menu').setAttribute('aria-expanded', open);
  Sound.play('pop');
};
$$('#nav a').forEach(a => a.addEventListener('click', () => { $('#nav').classList.remove('open'); $('#menu').setAttribute('aria-expanded', 'false'); }));

/* =========================================================
   INTERACTIONS: tilt, spotlight, magnetic, cursor glow
   ========================================================= */
if (!still && fine) {
  $$('.tilt').forEach(card => {
    card.addEventListener('mousemove', e => {
      const r = card.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      card.style.setProperty('--mx', x * 100 + '%');
      card.style.setProperty('--my', y * 100 + '%');
      if (card.classList.contains('tilting') || !card.classList.contains('fly') && !card.classList.contains('reveal')) {
        card.style.transform = `perspective(800px) rotateX(${(0.5 - y) * 12}deg) rotateY(${(x - 0.5) * 12}deg) translateY(-6px)`;
      }
    });
    card.addEventListener('mouseleave', () => { card.style.transform = ''; });
  });

  $$('.magnetic').forEach(b => {
    b.addEventListener('mousemove', e => {
      const r = b.getBoundingClientRect();
      b.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * 0.25}px,${(e.clientY - r.top - r.height / 2) * 0.35}px)`;
    });
    b.addEventListener('mouseleave', () => { b.style.transform = ''; });
  });

  const glow = $('#glow');
  addEventListener('mousemove', e => { glow.style.opacity = 1; glow.style.transform = `translate(${e.clientX}px,${e.clientY}px)`; }, { passive: true });
  document.addEventListener('mouseleave', () => glow.style.opacity = 0);

  // monitor 3D parallax
  const mon = $('#monitor');
  $('.hero').addEventListener('mousemove', e => {
    const x = e.clientX / innerWidth - 0.5, y = e.clientY / innerHeight - 0.5;
    mon.style.transform = `rotateY(${x * 10}deg) rotateX(${-y * 8}deg)`;
  });
  $('.hero').addEventListener('mouseleave', () => mon.style.transform = '');
}

/* =========================================================
   LANYARD BADGE (pendulum physics + drag + scroll swing)
   ========================================================= */
(function lanyard() {
  const el = $('#lanyard');
  if (!el) return;
  let ang = still ? 0 : 14, vel = 0, dragging = false, lastSwingSound = 0;
  const K = 38, C = 1.6;       // spring + damping
  let last = performance.now();
  const pivot = () => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + 80 * (r.height / el.offsetHeight) }; };

  el.addEventListener('pointerdown', e => {
    dragging = true; el.setPointerCapture(e.pointerId); Sound.play('click');
  });
  el.addEventListener('pointermove', e => {
    if (!dragging) return;
    const p = pivot();
    let a = Math.atan2(e.clientX - p.x, e.clientY - p.y) * 180 / Math.PI * -1;
    a = Math.max(-75, Math.min(75, a));
    vel = (a - ang) * 22;
    ang = a;
  });
  const release = () => { if (dragging) { dragging = false; Sound.play('swing'); } };
  el.addEventListener('pointerup', release);
  el.addEventListener('pointercancel', release);

  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.033); last = now;
    if (!dragging) {
      vel += (-K * ang - C * vel) * dt;
      vel += scrollV * -0.35 * dt * 60 * 0.12;          // swing when scrolling
      ang += vel * dt;
      if (Math.abs(ang) > 25 && now - lastSwingSound > 700 && Math.abs(vel) > 60) { lastSwingSound = now; Sound.play('swing'); }
    }
    scrollV *= 0.85;
    el.style.transform = `rotate(${ang}deg)`;
    requestAnimationFrame(frame);
  }
  if (!still) requestAnimationFrame(frame);
})();

/* =========================================================
   CONTACT: copy email
   ========================================================= */
$('#copy').onclick = async () => {
  const btn = $('#copy'), txt = $('#copyTxt');
  const email = $('#email').textContent.trim();
  let ok = false;
  try { await navigator.clipboard.writeText(email); ok = true; }
  catch (e) {
    try { const r = document.createRange(); r.selectNodeContents($('#email')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); ok = document.execCommand('copy'); } catch (e2) {}
  }
  txt.textContent = ok ? 'Copied!' : 'Press Ctrl+C';
  if (ok) { btn.classList.add('copied'); Sound.play('success'); }
  setTimeout(() => { txt.textContent = 'Copy'; btn.classList.remove('copied'); }, 2000);
};

$('#year').textContent = new Date().getFullYear();
