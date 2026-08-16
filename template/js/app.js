/* ═══════════════════════════════════════════════════════════
   video-to-website — moteur de scroll
   Lenis + GSAP ScrollTrigger + scrub canvas image par image.
   Lit js/manifest.js (généré par scripts/extract-frames.mjs) :
   un ou plusieurs « actes », chacun = une vidéo découpée en images
   et une plage de scroll [start, end] (0→1).
   Mobile / mouvement réduit : bascule sur les clips vidéo autoplay.
   ═══════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  gsap.registerPlugin(ScrollTrigger);

  /* ─────────── Réglages (checklist du skill) ─────────── */
  const FRAME_SPEED = 2.0;   // 1.8-2.2 : l'animation produit se termine vers 55 % de son acte
  const IMAGE_SCALE = 0.86;  // 0.82-0.90 : cover légèrement rétréci, jamais de clipping dans le header
  const DARK_ENTER = 0.60;   // section chiffres : le voile sombre entre…
  const DARK_LEAVE = 0.74;   // …et sort avec elle (aligne sur data-enter/leave de .section-stats)
  const DARK_OPACITY = 0.9;  // 0.88-0.92

  const M = window.SITE_MANIFEST || { acts: [] };
  const ACTS = M.acts;
  if (!ACTS.length) console.warn('[video-to-website] manifest vide : lance scripts/extract-frames.mjs');

  const scrollContainer = document.getElementById('scroll-container');
  const canvasWrap = document.getElementById('canvas-wrap');
  const canvas = document.getElementById('canvas');
  const ctx = canvas.getContext('2d', { alpha: false });
  const videoStage = document.getElementById('video-stage');
  const heroSection = document.querySelector('.hero-standalone');
  const darkOverlay = document.getElementById('dark-overlay');
  const loader = document.getElementById('loader');
  const loaderBar = document.getElementById('loader-bar');
  const loaderPct = document.getElementById('loader-percent');

  /* ─────────── Mode : canvas (desktop) ou vidéo (mobile / reduce-motion) ─────────── */
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const smallScreen = window.matchMedia('(max-width: 860px)').matches;
  const hasVideos = ACTS.every((a) => a.video);
  const VIDEO_MODE = hasVideos && (smallScreen || reduceMotion);
  document.body.classList.add(VIDEO_MODE ? 'mode-video' : 'mode-canvas');

  /* ═══════════ 1. Lenis ═══════════ */
  const lenis = new Lenis({
    duration: 1.2,
    easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
    smoothWheel: true,
  });
  lenis.stop(); // relâché quand tout est chargé
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((time) => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);
  document.querySelectorAll('a[href^="#"]').forEach((a) => {
    a.addEventListener('click', (e) => {
      const id = a.getAttribute('href');
      const target = id.length > 1 && document.querySelector(id);
      if (!target) return;
      e.preventDefault();
      lenis.scrollTo(target, { offset: -window.innerHeight * 0.25, duration: 1.6 });
    });
  });

  /* ═══════════ 2. Hero : titre mot à mot ═══════════ */
  document.querySelectorAll('[data-split-words]').forEach((el) => {
    const words = el.textContent.trim().split(/\s+/);
    el.innerHTML = words.map((w) => `<span class="word"><span>${w}</span></span>`).join(' ');
  });

  /* ═══════════ 3. Chargement des images ═══════════ */
  const frames = ACTS.map((a) => new Array(a.count));
  const total = ACTS.reduce((s, a) => s + a.count, 0);
  let loaded = 0;

  const src = (act, i) => `${act.dir}/frame_${String(i + 1).padStart(4, '0')}.${act.ext}`;

  function loadOne(ai, i) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = img.onerror = () => {
        frames[ai][i] = img;
        loaded++;
        const pct = Math.round((loaded / total) * 100);
        loaderBar.style.width = pct + '%';
        loaderPct.textContent = pct + '%';
        resolve(img);
      };
      img.src = src(ACTS[ai], i);
    });
  }

  async function preloadAll() {
    // phase 1 : les 10 premières images du premier acte (premier rendu rapide)
    const first = [];
    for (let i = 0; i < Math.min(10, ACTS[0]?.count || 0); i++) first.push(loadOne(0, i));
    await Promise.all(first);
    drawFrame(0, 0);
    // phase 2 : le reste, par paquets de 12 pour ne pas saturer le réseau
    const queue = [];
    ACTS.forEach((a, ai) => {
      for (let i = 0; i < a.count; i++) if (!frames[ai][i]) queue.push([ai, i]);
    });
    while (queue.length) await Promise.all(queue.splice(0, 12).map(([ai, i]) => loadOne(ai, i)));
  }

  /* ═══════════ 4. Canvas : cover rembourré + fond échantillonné ═══════════ */
  let bgColor = getComputedStyle(document.documentElement).getPropertyValue('--bg-dark').trim() || '#111';
  let lastSampled = -1;
  const sampler = document.createElement('canvas');
  sampler.width = sampler.height = 8;
  const sctx = sampler.getContext('2d', { willReadFrequently: true });

  function sampleBgColor(img) {
    try {
      sctx.drawImage(img, 0, 0, 8, 8);
      const d = sctx.getImageData(0, 0, 8, 8).data;
      let r = 0, g = 0, b = 0, n = 0;
      // bord de l'image uniquement (première/dernière ligne + colonnes)
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
        if (y === 0 || y === 7 || x === 0 || x === 7) {
          const k = (y * 8 + x) * 4;
          r += d[k]; g += d[k + 1]; b += d[k + 2]; n++;
        }
      }
      bgColor = `rgb(${Math.round(r / n)},${Math.round(g / n)},${Math.round(b / n)})`;
    } catch (_) { /* image cross-origin : on garde la couleur CSS */ }
  }

  function resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(window.innerWidth * dpr);
    canvas.height = Math.round(window.innerHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawFrame(curAct, curIndex);
  }

  let curAct = 0, curIndex = -1;
  function drawFrame(ai, index) {
    const img = frames[ai] && frames[ai][index];
    if (!img || !img.naturalWidth) return;
    const cw = window.innerWidth, ch = window.innerHeight;
    const iw = img.naturalWidth, ih = img.naturalHeight;
    const scale = Math.max(cw / iw, ch / ih) * IMAGE_SCALE;
    const dw = iw * scale, dh = ih * scale;
    const dx = (cw - dw) / 2, dy = (ch - dh) / 2;
    if (index % 20 === 0 && lastSampled !== ai * 10000 + index) { sampleBgColor(img); lastSampled = ai * 10000 + index; }
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, cw, ch);
    ctx.drawImage(img, dx, dy, dw, dh);
    // léger fondu sur les bords : la marge se fond dans le fond échantillonné
    const g = ctx.createLinearGradient(0, dy, 0, dy + 40);
    g.addColorStop(0, bgColor); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(dx, dy, dw, 40);
    const g2 = ctx.createLinearGradient(0, dy + dh - 40, 0, dy + dh);
    g2.addColorStop(0, 'rgba(0,0,0,0)'); g2.addColorStop(1, bgColor);
    ctx.fillStyle = g2; ctx.fillRect(dx, dy + dh - 40, dw, 40);
  }

  /* ═══════════ 5. Progression → acte + image ═══════════ */
  function actAt(p) {
    for (let i = 0; i < ACTS.length; i++) if (p <= ACTS[i].end || i === ACTS.length - 1) return i;
    return 0;
  }
  function frameForProgress(p) {
    const ai = actAt(p);
    const a = ACTS[ai];
    const local = Math.min(1, Math.max(0, (p - a.start) / Math.max(1e-6, a.end - a.start)));
    const accelerated = Math.min(local * FRAME_SPEED, 1);
    return [ai, Math.min(Math.floor(accelerated * a.count), a.count - 1)];
  }

  /* ═══════════ 6. Mode vidéo (mobile) ═══════════ */
  const videoEls = [];
  if (VIDEO_MODE) {
    ACTS.forEach((a) => {
      const v = document.createElement('video');
      v.src = a.video; v.muted = true; v.loop = true; v.playsInline = true; v.autoplay = true; v.preload = 'auto';
      videoStage.appendChild(v);
      videoEls.push(v);
    });
  }
  function showVideo(ai) {
    videoEls.forEach((v, i) => {
      v.classList.toggle('is-live', i === ai);
      if (i === ai) v.play().catch(() => {}); else v.pause();
    });
  }

  /* ═══════════ 7. Le scrub principal ═══════════ */
  ScrollTrigger.create({
    trigger: scrollContainer,
    start: 'top top',
    end: 'bottom bottom',
    scrub: true,
    onUpdate: (self) => {
      const p = self.progress;
      // hero : s'efface dès le début du scroll, le canvas se révèle en cercle
      heroSection.style.opacity = Math.max(0, 1 - p * 15);
      const wipe = Math.min(1, Math.max(0, (p - 0.01) / 0.06));
      canvasWrap.style.clipPath = `circle(${wipe * 75}% at 50% 50%)`;
      videoStage.style.clipPath = canvasWrap.style.clipPath;

      const [ai, idx] = frameForProgress(p);
      if (VIDEO_MODE) { if (ai !== curAct) { curAct = ai; showVideo(ai); } return; }
      if (ai !== curAct || idx !== curIndex) {
        curAct = ai; curIndex = idx;
        requestAnimationFrame(() => drawFrame(ai, idx));
      }
    },
  });

  /* ═══════════ 8. Sections : une entrée différente pour chacune ═══════════ */
  function setupSection(section) {
    const type = section.dataset.animation || 'fade-up';
    const persist = section.dataset.persist === 'true';
    const enter = parseFloat(section.dataset.enter) / 100;
    const leave = parseFloat(section.dataset.leave) / 100;
    // positionnée au milieu de sa plage, dans le conteneur de scroll
    section.style.top = ((enter + leave) / 2 * 100) + '%';

    const children = section.querySelectorAll('.section-label, .section-heading, .section-body, .section-note, .cta-button, .stat');
    const tl = gsap.timeline({ paused: true });
    switch (type) {
      case 'slide-left':  tl.from(children, { x: -80, opacity: 0, stagger: 0.14, duration: 0.9, ease: 'power3.out' }); break;
      case 'slide-right': tl.from(children, { x: 80, opacity: 0, stagger: 0.14, duration: 0.9, ease: 'power3.out' }); break;
      case 'scale-up':    tl.from(children, { scale: 0.85, opacity: 0, stagger: 0.12, duration: 1.0, ease: 'power2.out' }); break;
      case 'rotate-in':   tl.from(children, { y: 40, rotation: 3, opacity: 0, stagger: 0.1, duration: 0.9, ease: 'power3.out' }); break;
      case 'stagger-up':  tl.from(children, { y: 60, opacity: 0, stagger: 0.15, duration: 0.8, ease: 'power3.out' }); break;
      case 'clip-reveal': tl.from(children, { clipPath: 'inset(100% 0 0 0)', opacity: 0, stagger: 0.15, duration: 1.2, ease: 'power4.inOut' }); break;
      default:            tl.from(children, { y: 50, opacity: 0, stagger: 0.12, duration: 0.9, ease: 'power3.out' });
    }
    gsap.set(section, { autoAlpha: 0 });
    let shown = false;
    ScrollTrigger.create({
      trigger: scrollContainer, start: 'top top', end: 'bottom bottom', scrub: true,
      onUpdate: (self) => {
        const p = self.progress;
        const inside = p >= enter - 0.01 && (persist || p <= leave + 0.01);
        if (inside && !shown) { shown = true; gsap.set(section, { autoAlpha: 1 }); tl.play(); }
        else if (!inside && shown) {
          shown = false;
          tl.reverse();
          gsap.to(section, { autoAlpha: 0, duration: 0.35, delay: 0.25 });
        }
      },
    });
  }
  document.querySelectorAll('.scroll-section').forEach(setupSection);

  /* ═══════════ 9. Compteurs ═══════════ */
  document.querySelectorAll('.stat-number').forEach((el) => {
    const target = parseFloat(el.dataset.value);
    const decimals = parseInt(el.dataset.decimals || '0', 10);
    const obj = { v: 0 };
    const render = () => { el.textContent = obj.v.toFixed(decimals).replace('.', ','); };
    render();
    const section = el.closest('.scroll-section');
    const enter = parseFloat(section.dataset.enter) / 100;
    let played = false;
    ScrollTrigger.create({
      trigger: scrollContainer, start: 'top top', end: 'bottom bottom', scrub: true,
      onUpdate: (self) => {
        if (self.progress >= enter && !played) {
          played = true;
          gsap.to(obj, { v: target, duration: 2, ease: 'power1.out', onUpdate: render });
        } else if (self.progress < enter - 0.02 && played) {
          played = false;
          gsap.to(obj, { v: 0, duration: 0.6, ease: 'power1.out', onUpdate: render });
        }
      },
    });
  });

  /* ═══════════ 10. Marquee ═══════════ */
  document.querySelectorAll('.marquee-wrap').forEach((wrap) => {
    const text = wrap.querySelector('.marquee-text');
    const speed = parseFloat(wrap.dataset.scrollSpeed) || -25;
    const enter = parseFloat(wrap.dataset.enter || '0') / 100;
    const leave = parseFloat(wrap.dataset.leave || '100') / 100;
    gsap.to(text, {
      xPercent: speed, ease: 'none',
      scrollTrigger: { trigger: scrollContainer, start: 'top top', end: 'bottom bottom', scrub: true },
    });
    ScrollTrigger.create({
      trigger: scrollContainer, start: 'top top', end: 'bottom bottom', scrub: true,
      onUpdate: (self) => { wrap.style.opacity = self.progress > enter && self.progress < leave ? 1 : 0; },
    });
  });

  /* ═══════════ 11. Voile sombre (section chiffres) ═══════════ */
  (function initDarkOverlay(enter, leave) {
    const fade = 0.04;
    ScrollTrigger.create({
      trigger: scrollContainer, start: 'top top', end: 'bottom bottom', scrub: true,
      onUpdate: (self) => {
        const p = self.progress;
        let o = 0;
        if (p >= enter - fade && p <= enter) o = (p - (enter - fade)) / fade;
        else if (p > enter && p < leave) o = 1;
        else if (p >= leave && p <= leave + fade) o = 1 - (p - leave) / fade;
        darkOverlay.style.opacity = (o * DARK_OPACITY).toFixed(3);
      },
    });
  })(DARK_ENTER, DARK_LEAVE);

  /* ═══════════ 12. Démarrage ═══════════ */
  window.addEventListener('resize', resizeCanvas);
  resizeCanvas();

  function ready() {
    loader.classList.add('is-done');
    document.body.classList.remove('is-loading');
    lenis.start();
    gsap.to('.hero-heading .word > span', { y: 0, duration: 1.1, stagger: 0.08, ease: 'power4.out', delay: 0.15 });
    gsap.from('.hero-tagline, .scroll-indicator', { opacity: 0, y: 20, duration: 0.9, delay: 0.7, stagger: 0.15, ease: 'power3.out' });
    ScrollTrigger.refresh();
    if (VIDEO_MODE) showVideo(0);
  }

  if (VIDEO_MODE || !ACTS.length) {
    loaderBar.style.width = '100%'; loaderPct.textContent = '100%';
    setTimeout(ready, 400);
  } else {
    preloadAll().then(ready);
  }
})();
