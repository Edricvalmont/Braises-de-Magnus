'use strict';
/* =====================================================================
   Popup en pixel art : le Rougegarde vide son sac sur le tas,
   l'Altmer lance des septims depuis son trône, des braises s'envolent.
   Tout est dessiné ici, pixel par pixel : aucune image à fournir.
   Aperçu sans rien envoyer : ouvrir index.html?apercu
   ===================================================================== */

const PIX = (() => {
  const L = 128, H = 64, SOL = 54;          // taille de la scène (en pixels "géants") et hauteur du sol

  // Les personnages : planches dans le dossier images
  //  rougegarde.png : ligne 1 = marche vers la droite (8 images), ligne 2 = vers la gauche (8 images),
  //                   ligne 3 = il verse son sac (2 images) ; cases de 104 x 164
  //  altmer.png     : l'Altmer sur son trône qui lance des septims (8 images) ; cases de 212 x 214
  const charger = src => { const i = new Image(); i.src = src; return i; };
  const ROUGE = charger('images/rougegarde.png'), ALTMER = charger('images/altmer.png');
  const R_L = 104, R_H = 164, R_ECH = 0.23;     // taille du Rougegarde dans la scène
  const A_L = 212, A_H = 214, A_ECH = 0.19;      // taille de l'Altmer et de son trône
  const pret = i => i.complete && i.naturalWidth;
  function rougegarde(n, ligne, x) {
    if (!pret(ROUGE)) return;
    ctx.drawImage(ROUGE, n * R_L, ligne * R_H, R_L, R_H, Math.round(x * 4) / 4, SOL - R_H * R_ECH + 1, R_L * R_ECH, R_H * R_ECH);
  }
  // Position des pieds dans chaque image (bord gauche, bord droit) et pas à faire pour passer à l'image suivante.
  // Le pied posé au sol reste immobile d'une image à l'autre : le personnage marche au lieu de glisser.
  const D_PIEDS = [[11, 87], [28, 66], [24, 72], [10, 86], [12, 88], [20, 80], [24, 71], [11, 88]], D_PAS = [21, 4, 14, -2, 8, 9, 13, 1];
  const G_PIEDS = [[16, 92], [37, 75], [31, 79], [17, 93], [15, 91], [23, 83], [32, 79], [15, 92]], G_PAS = [-21, -4, -14, 2, -8, -9, -13, -1];
  const V_PIEDS = [[25, 71], [22, 68]], BOUCHE = [76.0, 114.8];
  let rg = null, tVerse = -1;

  function altmer(n) {
    if (!pret(ALTMER)) return;
    ctx.drawImage(ALTMER, n * A_L, 0, A_L, A_H, L - A_L * A_ECH - 1, SOL - A_H * A_ECH + 3, A_L * A_ECH, A_H * A_ECH);
  }

  // Petit générateur pseudo-aléatoire stable (le décor ne bouge pas d'une fois sur l'autre)
  const hasard = n => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
  const ETOILES = Array.from({ length: 34 }, (_, i) => ({ x: Math.floor(hasard(i) * L), y: Math.floor(hasard(i + 99) * 34), p: hasard(i + 7) * 6 }));

  let ctx, f = 0, tas = 5, morceaux = [], braises = [], minuteur = null, dernier = 0;

  const px = (x, y, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), 1, 1); };

  function decor() {
    // ciel bleu nuit en bandes
    const bandes = ['#0a1224', '#0c152a', '#0e1830', '#111c36', '#13203c', '#162442'];
    for (let y = 0; y < SOL; y++) { ctx.fillStyle = bandes[Math.min(5, Math.floor(y / 9))]; ctx.fillRect(0, y, L, 1); }
    // étoiles qui scintillent
    for (const e of ETOILES) if (Math.sin(f / 3 + e.p) > -0.3) px(e.x, e.y, Math.sin(f / 3 + e.p) > 0.7 ? '#f3e2b8' : '#8a93b8');
    // lune
    ctx.fillStyle = '#e8d9a8'; ctx.fillRect(14, 8, 5, 5); ctx.fillRect(13, 9, 7, 3);
    ctx.fillStyle = '#0c152a'; ctx.fillRect(16, 7, 5, 4);
    // montagnes au loin
    for (let x = 0; x < L; x++) {
      const h = 10 + Math.round(6 * Math.sin(x / 9) + 4 * Math.sin(x / 4.3 + 1));
      ctx.fillStyle = '#18233f'; ctx.fillRect(x, SOL - h, 1, h);
      ctx.fillStyle = '#1d2a4a'; if (h > 15) ctx.fillRect(x, SOL - h, 1, 2);
    }
    // sol
    ctx.fillStyle = '#1b1f2a'; ctx.fillRect(0, SOL, L, H - SOL);
    ctx.fillStyle = '#262b38'; ctx.fillRect(0, SOL, L, 1);
    for (let i = 0; i < 26; i++) px(Math.floor(hasard(i + 300) * L), SOL + 2 + Math.floor(hasard(i + 400) * 8), '#2e3444');
  }

  const CENTRE = 62;
  const hauteurTas = () => Math.min(13, 2 + Math.floor(tas / 2));
  function dessinerTas() {
    const h = hauteurTas();
    for (let r = 0; r < h; r++) {
      const demi = Math.round((h - r) * 1.35 + 1);
      for (let x = CENTRE - demi; x <= CENTRE + demi; x++) {
        const v = hasard(x * 31 + r * 17);
        let c = v < 0.35 ? '#17181e' : v < 0.7 ? '#24252e' : v < 0.92 ? '#33343f' : '#4c4d5c';
        if (v > 0.965 && Math.sin(f / 2 + x) > 0) c = '#e07a2e';   // braises dans le charbon
        px(x, SOL - 1 - r, c);
      }
    }
  }
  const hautDuTas = () => SOL - hauteurTas();

  function piece(y) {
    const largeurs = [7, 5, 3, 1, 3, 5];
    const w = largeurs[Math.floor(f / 2) % largeurs.length];
    for (let r = -3; r <= 3; r++) {
      const demi = Math.max(0, Math.round((w / 2) * Math.sqrt(1 - (r / 3.6) ** 2)));
      for (let c = -demi; c <= demi; c++) {
        let col = '#e9c46a';
        if (c === -demi && w > 1) col = '#fff1b8';
        if (c === demi && w > 1) col = '#b8862e';
        if (Math.abs(r) === 3) col = '#b8862e';
        px(CENTRE + c, y + r, col);
      }
    }
    if (f % 6 < 3) { px(CENTRE + 5, y - 4, '#fff1b8'); px(CENTRE - 5, y + 2, '#fff1b8'); }
  }

  function image() {
    decor();
    dessinerTas();

    // --- l'Altmer sur son trône : il lance des septims pendant que le sac se vide ---
    const t = tVerse < 0 ? -1 : f - tVerse;
    altmer(t >= 0 && t < 28 ? 1 + Math.floor(t / 2) % 7 : 0);

    // --- le Rougegarde ---
    const ARRET = 37, E = R_ECH;
    if (rg.etat === 'arrive') {
      rougegarde(rg.k, 0, rg.x);
      rg.x += D_PAS[rg.k] * E; rg.k = (rg.k + 1) % 8;
      if (rg.x >= ARRET) { rg.etat = 'verse'; tVerse = f + 1; rg.x += (D_PIEDS[rg.k][0] - V_PIEDS[0][0]) * E; }
    } else if (rg.etat === 'verse') {
      const v = Math.floor((f - tVerse) / 4) % 2;
      rougegarde(v, 2, rg.x + (V_PIEDS[0][0] - V_PIEDS[v][0]) * E);
      if (f - tVerse >= 1 && f - tVerse <= 18) for (let i = 0; i < 2; i++) morceaux.push({ x: rg.x + BOUCHE[0] * E, y: SOL - R_H * E + 1 + BOUCHE[1] * E, vx: 0.1 + Math.random() * 0.6, vy: 0.1 + Math.random() * 0.4 });
      if (f - tVerse >= 24) { rg.etat = 'repart'; rg.k = 0; rg.x += ((V_PIEDS[0][0] + V_PIEDS[0][1]) - (G_PIEDS[0][0] + G_PIEDS[0][1])) / 2 * E; }
    } else if (rg.x > -32) {
      rougegarde(rg.k, 1, rg.x);
      rg.x += G_PAS[rg.k] * E; rg.k = (rg.k + 1) % 8;
    }

    // --- les morceaux de charbon qui tombent ---
    morceaux = morceaux.filter(m => {
      m.vy += 0.35; m.x += m.vx; m.y += m.vy;
      if (m.y >= hautDuTas()) { tas++; return false; }
      px(m.x, m.y, Math.random() < 0.2 ? '#4c4d5c' : '#24252e');
      return true;
    });

    // --- les braises qui s'envolent ---
    if (tVerse >= 0 && f > tVerse + 2 && Math.random() < 0.55) braises.push({ x: CENTRE - 6 + Math.random() * 12, y: hautDuTas(), v: 0.4 + Math.random() * 0.5, vie: 12 + Math.random() * 14 });
    braises = braises.filter(b => {
      b.y -= b.v; b.x += Math.sin((b.y + f) / 3) * 0.3; b.vie--;
      if (b.vie <= 0) return false;
      px(b.x, b.y, b.vie > 14 ? '#ffd27a' : b.vie > 6 ? '#e07a2e' : '#8a3a1a');
      return true;
    });

    // --- la pièce d'or ---
    if (tVerse >= 0 && f >= tVerse + 14) piece(Math.max(hautDuTas() - 14, hautDuTas() - 2 - (f - tVerse - 14) * 1.2) + Math.round(Math.sin(f / 4)));
    if (tVerse >= 0 && f === tVerse + 16) document.getElementById('px-gain')?.classList.add('visible');
    f++;
  }

  function boucle(t) {
    if (!minuteur) return;
    if (t - dernier >= 80) { dernier = t; image(); }
    minuteur = requestAnimationFrame(boucle);
  }

  function popup() {
    let p = document.getElementById('px-popup');
    if (p) return p;
    p = document.createElement('div');
    p.id = 'px-popup'; p.className = 'px-popup'; p.hidden = true;
    p.innerHTML = `
      <div class="px-carte" role="dialog" aria-modal="true" aria-labelledby="px-titre">
        <div class="px-scene"><canvas id="px-canvas" width="${L * 4}" height="${H * 4}"></canvas><div class="px-gain" id="px-gain"></div></div>
        <h3 id="px-titre">Apport enregistré</h3>
        <p id="px-detail"></p>
        <p class="note" id="px-paie"></p>
        <button class="bouton" id="px-fermer">Fermer</button>
        <button class="lien cache" id="px-rejouer" style="display:block;margin:12px auto 0">rejouer l'animation</button>
      </div>`;
    document.body.appendChild(p);
    p.addEventListener('click', e => { if (e.target === p) fermer(); });
    document.getElementById('px-fermer').addEventListener('click', fermer);
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !p.hidden) fermer(); });
    return p;
  }

  function fermer() {
    const p = document.getElementById('px-popup'); if (!p) return;
    cancelAnimationFrame(minuteur); minuteur = null; p.hidden = true;
  }

  // Lance la popup. infos = { montant, detail, jourPaie, lieuPaie, apercu }
  function jouer(infos) {
    const p = popup();
    ctx = document.getElementById('px-canvas').getContext('2d');
    ctx.setTransform(4, 0, 0, 4, 0, 0); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    f = 0; tas = 5; morceaux = []; braises = []; rg = { etat: 'arrive', x: -8, k: 0 }; tVerse = -1;
    const g = document.getElementById('px-gain');
    g.classList.remove('visible'); g.textContent = `+${fmt(infos.montant)} ${MONNAIE}`;
    document.getElementById('px-detail').innerHTML = infos.detail || '';
    document.getElementById('px-paie').innerHTML = infos.jourPaie ? `Lalorian doit encore le réceptionner. Paie : <strong>${esc(infos.jourPaie)}</strong>, <strong>${esc(infos.lieuPaie)}</strong>.` : '';
    const rej = document.getElementById('px-rejouer');
    rej.classList.toggle('cache', !infos.apercu);
    rej.onclick = () => jouer(infos);
    p.hidden = false;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { for (let i = 0; i < 90; i++) image(); return; }
    cancelAnimationFrame(minuteur); dernier = 0;
    minuteur = requestAnimationFrame(boucle);
    document.getElementById('px-fermer').focus();
  }

  return { jouer, fermer };
})();
