'use strict';
/* =====================================================================
   Petite popup en haut de l'écran pour Lalorian. Elle ne bloque rien :
   on peut cliquer partout pendant qu'elle s'affiche.
   - scène 'caleche' (commande acceptée) : l'Altmer passe sur la route avec sa charrette.
     Planche images/caleche.png : 8 images de 302 x 140.
   - scène 'tresor' (commande terminée) : l'Altmer assis sur ses septims lance des pièces.
     Planche images/tresor.png : 8 images de 139 x 150.
   ===================================================================== */
const LIVRAISON = (() => {
  const charger = src => { const i = new Image(); i.src = src; return i; };
  const IMG = charger('images/caleche.png'), TRESOR = charger('images/tresor.png');
  const FL = 302, FH = 140, N = 8, TL = 139, TH = 150;
  let scene = 'caleche', pieces = [];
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

  function salleDuTresor(e) {
    ctx.fillStyle = '#0c1326'; ctx.fillRect(0, 0, W, H);
    const g = ctx.createRadialGradient(W / 2, H * 0.72, 10, W / 2, H * 0.72, 330);
    g.addColorStop(0, 'rgba(236, 190, 90, .45)'); g.addColorStop(0.45, 'rgba(180, 120, 50, .14)'); g.addColorStop(1, 'rgba(12, 19, 38, 0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // dalles du sol
    ctx.fillStyle = '#18203a'; ctx.fillRect(0, SOL, W, H - SOL);
    ctx.fillStyle = '#222c4a';
    for (let x = 0; x < W; x += 64) ctx.fillRect(x, SOL, 2, H - SOL);
    ctx.fillRect(0, SOL, W, 2);
    // petits tas de pièces de part et d'autre
    for (let i = 0; i < 60; i++) {
      const cote = i % 2 ? 1 : -1, x = W / 2 + cote * (170 + hasard(i) * 260), y = SOL - 2 - hasard(i + 9) * 10 * (1 - Math.abs(x - W / 2) / 480);
      ctx.fillStyle = hasard(i + 3) > 0.5 ? '#e9c46a' : '#b8862e'; ctx.fillRect(x, y, 8, 4);
    }
  }

  function tresor(e) {
    salleDuTresor(e);
    const cycle = 8 * 150 + 500, k = e % cycle, n = Math.min(7, Math.floor(k / 150));
    // pièces lancées en plus de celles du dessin, quand il lève les bras
    if (n >= 3 && n <= 5 && Math.random() < 0.8) pieces.push({ x: W / 2 - 10 + Math.random() * 60, y: 70, vx: -3 + Math.random() * 6, vy: -5 - Math.random() * 4, vie: 60 });
    pieces = pieces.filter(p => {
      p.vy += 0.35; p.x += p.vx; p.y += p.vy; p.vie--;
      const larg = [8, 6, 3, 6][Math.floor(p.vie / 3) % 4];
      ctx.fillStyle = p.vie % 6 < 3 ? '#ffe39a' : '#e9b94e'; ctx.fillRect(p.x - larg / 2, p.y, larg, 8);
      return p.vie > 0 && p.y < SOL;
    });
    if (TRESOR.complete && TRESOR.naturalWidth) {
      const k2 = 1.2, w = TL * k2, h = TH * k2;
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(TRESOR, n * TL, 0, TL, TH, Math.round(W / 2 - w / 2), SOL - h + 14, w, h);
    }
    // étincelles
    for (let i = 0; i < 10; i++) {
      if (Math.sin(e / 180 + i * 1.7) > 0.6) { ctx.fillStyle = '#fff1b8'; ctx.fillRect(W / 2 - 200 + hasard(i + 70) * 400, 20 + hasard(i + 80) * 120, 4, 4); }
    }
  }

  function image(t) {
    const e = t - t0;
    if (scene === 'tresor') { tresor(e); if (e < DUREE) raf = requestAnimationFrame(image); else raf = null; return; }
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

  // Affiche la popup. titre : texte en gras, detail : petite ligne en dessous,
  // sc : 'caleche' (par défaut) ou 'tresor'.
  function montrer(titre, detail, sc) {
    if (!el) creer();
    scene = sc === 'tresor' ? 'tresor' : 'caleche'; pieces = [];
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
