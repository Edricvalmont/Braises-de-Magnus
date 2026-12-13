'use strict';
/* =====================================================================
   Petite popup en haut de l'écran quand Lalorian accepte une commande :
   l'Altmer passe sur la route avec sa charrette de charbon.
   Elle ne bloque rien : on peut cliquer partout pendant qu'elle s'affiche.
   Planche : images/caleche.png (8 images de 302 x 140 côte à côte)
   ===================================================================== */
const LIVRAISON = (() => {
  const IMG = new Image(); IMG.src = 'images/caleche.png';
  const FL = 302, FH = 140, N = 8;
  const W = 960, H = 200, SOL = 172, DUREE = 5200;   // taille réelle du canvas (affiché à moitié pour rester net)
  let el, ctx, raf = null, t0 = 0, minuteur = null, poussiere = [];
  const hasard = n => { const x = Math.sin(n * 91.7) * 43758.5453; return x - Math.floor(x); };

  function creer() {
    el = document.createElement('div');
    el.className = 'cal-popup';
    el.setAttribute('role', 'status');
    el.innerHTML = `<canvas width="${W}" height="${H}"></canvas><div class="cal-texte"><strong></strong><span></span></div>`;
    document.body.appendChild(el);
    ctx = el.querySelector('canvas').getContext('2d');
  }

  function decor(dx) {
    const g = ctx.createLinearGradient(0, 0, 0, SOL);
    g.addColorStop(0, '#0b1428'); g.addColorStop(1, '#1b2a4a');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // étoiles
    for (let i = 0; i < 40; i++) {
      const a = 0.35 + 0.65 * Math.abs(Math.sin(dx / 300 + i));
      ctx.fillStyle = `rgba(243, 226, 184, ${a * 0.8})`; ctx.fillRect(Math.floor(hasard(i) * W), Math.floor(hasard(i + 50) * 90), 3, 3);
    }
    // collines au loin
    ctx.fillStyle = '#16223e';
    ctx.beginPath(); ctx.moveTo(0, SOL - 30);
    for (let x = 0; x <= W; x += 16) ctx.lineTo(x, SOL - 40 - 22 * Math.sin(x / 120) - 12 * Math.sin(x / 47 + 1));
    ctx.lineTo(W, SOL); ctx.lineTo(0, SOL); ctx.fill();
    // herbe et route
    ctx.fillStyle = '#1f2d24'; ctx.fillRect(0, SOL - 14, W, 14);
    ctx.fillStyle = '#4a3624'; ctx.fillRect(0, SOL - 4, W, H - SOL + 4);
    ctx.fillStyle = '#5c4430'; ctx.fillRect(0, SOL + 4, W, 6);
    ctx.fillStyle = '#3a2a1c'; ctx.fillRect(0, SOL + 18, W, 4);
    // cailloux et touffes d'herbe
    for (let i = 0; i < 28; i++) {
      const x = Math.floor(hasard(i + 200) * W), y = SOL + 2 + Math.floor(hasard(i + 300) * (H - SOL - 6));
      ctx.fillStyle = i % 3 ? '#6b5540' : '#2b2018'; ctx.fillRect(x, y, 6, 4);
    }
    for (let i = 0; i < 22; i++) {
      const x = Math.floor(hasard(i + 400) * W);
      ctx.fillStyle = '#2f4a2e'; ctx.fillRect(x, SOL - 20, 4, 8); ctx.fillRect(x + 6, SOL - 18, 4, 6);
    }
  }

  function image(t) {
    const e = t - t0;
    const x = -FL + (e / DUREE) * (W + FL * 1.1);     // la charrette traverse l'écran
    decor(e);
    // poussière soulevée par les roues
    if (Math.random() < 0.7) poussiere.push({ x: x + 40 + Math.random() * 120, y: SOL - 4, v: 0.6 + Math.random(), vie: 30 });
    poussiere = poussiere.filter(p => {
      p.vie--; p.y -= p.v * 0.5; p.x -= p.v;
      ctx.fillStyle = `rgba(150, 120, 90, ${p.vie / 60})`; ctx.fillRect(p.x, p.y, 5, 5);
      return p.vie > 0;
    });
    if (IMG.complete && IMG.naturalWidth) {
      const n = Math.floor(e / 85) % N;
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(IMG, n * FL, 0, FL, FH, Math.round(x), SOL - FH + 6, FL, FH);
    }
    if (e < DUREE) raf = requestAnimationFrame(image); else raf = null;
  }

  // Affiche la popup. titre : texte en gras, detail : petite ligne en dessous.
  function montrer(titre, detail) {
    if (!el) creer();
    el.querySelector('strong').textContent = titre;
    el.querySelector('span').textContent = detail || '';
    cancelAnimationFrame(raf); clearTimeout(minuteur); poussiere = [];
    el.classList.remove('part'); void el.offsetWidth; el.classList.add('visible');
    t0 = performance.now();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { t0 -= DUREE / 2; image(performance.now()); cancelAnimationFrame(raf); }
    else raf = requestAnimationFrame(image);
    minuteur = setTimeout(() => { el.classList.add('part'); setTimeout(() => el.classList.remove('visible', 'part'), 500); }, DUREE + 300);
  }
  return { montrer };
})();
