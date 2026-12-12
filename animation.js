'use strict';
/* =====================================================================
   Popup en pixel art : le charbonnier vide son sac sur le tas,
   des braises s'envolent et une pièce d'or apparaît.
   Tout est dessiné ici, pixel par pixel : aucune image à fournir.
   Aperçu sans rien envoyer : ouvrir index.html?apercu
   ===================================================================== */

const PIX = (() => {
  const L = 128, H = 64, SOL = 54;          // taille de la scène (en pixels "géants") et hauteur du sol

  // Couleurs du personnage (inspiré de Lorian Tavoriel) : une lettre = une couleur, "." = transparent
  const PAL = { H: '#2e1c10', h: '#5b3820', j: '#8a5832', s: '#f0c49a', S: '#c98f68', e: '#3fae5a', E: '#1d3a22', u: '#5a4766', U: '#3a2d42', g: '#5d6334', G: '#3d4122', n: '#808850', t: '#5a4c5e', T: '#3e3342', l: '#6b4526', L: '#45291a', y: '#d9a84e', p: '#3a3430', P: '#26201c', f: '#6a4426', F: '#3a2414', k: '#a08c64', K: '#6e5e40', o: '#cbb98e', d: '#d4d4cc', D: '#8a8a86' };

  // Le charbonnier (16 x 24), tourné vers la droite, sac de charbon sur le dos
  const MARCHE_1 = [
    '.....H.HHH.H....',
    '....HHhhhHhHH...',
    '...HhhjjhhhhH...',
    '..HhhjhhhhjhhH..',
    '..HhhhhhhhhhhhH.',
    '..HhhhhHhsshhH..',
    '.kHhhhHhssEeSH..',
    'kkkHhhhhsssssH..',
    'kokkUuuuuSsH....',
    'kokkuuuuuuU.....',
    'kkkgngggguuU....',
    'KkkgnnggggGls...',
    'KkkgggggGGtls...',
    'KKkGgtttytLl....',
    '.KKGgtLlLlttD...',
    '..KGgttttttTd...',
    '...GgtttttTTd...',
    '..GGGppppppG....',
    '..G.pppPpppp....',
    '....ppP..ppp....',
    '...ppp....pp....',
    '...fff....ff....',
    '..ffFf....fff...',
    '..FFFF....FFFF..',
  ];
  const MARCHE_2 = MARCHE_1.slice(0, 18).concat([
    '.....pppppp.....',
    '.....ppppp......',
    '.....pp.pp......',
    '.....ff.ff......',
    '....fff.fff.....',
    '....FFF.FFFF....',
  ]);
  const VIDE = [
    '................',
    '................',
    '....H.HHH.H.....',
    '...HHhhhHhHHkk..',
    '..HhhjjhhhhHkok.',
    '..HhjhhhhjhhHkkk',
    '..HhhhhhhhhhhkoK',
    '...HhhhhHhssHkkK',
    '...HhhhHhsEeskKK',
    '....HhhhhssssKK.',
    '....UuuuuuuSsK..',
    '...gnggguuuuss..',
    '..ggnnggggGl....',
    '..GgggggGGtl....',
    '..Ggtttyttl.....',
    '..GgtLlLltt.....',
    '...Ggttttttt....',
    '...GgttttttT....',
    '...GGppppppG....',
    '....pppPpppp....',
    '....ppP..ppp....',
    '...ppp....pp....',
    '...fff....fff...',
    '..FFFF....FFFF..',
  ];
  const sansSac = s => s.map(l => l.replace(/[kKo]/g, '.'));
  const miroir = s => s.map(l => [...l].reverse().join(''));
  const RETOUR_1 = miroir(sansSac(MARCHE_1)), RETOUR_2 = miroir(sansSac(MARCHE_2));

  // Petit générateur pseudo-aléatoire stable (le décor ne bouge pas d'une fois sur l'autre)
  const hasard = n => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
  const ETOILES = Array.from({ length: 34 }, (_, i) => ({ x: Math.floor(hasard(i) * L), y: Math.floor(hasard(i + 99) * 34), p: hasard(i + 7) * 6 }));

  let ctx, f = 0, tas = 5, morceaux = [], braises = [], minuteur = null, dernier = 0;

  const px = (x, y, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), 1, 1); };
  function sprite(s, x, y) {
    for (let r = 0; r < s.length; r++) for (let c = 0; c < s[r].length; c++) {
      const k = s[r][c]; if (k !== '.') px(x + c, y + r, PAL[k]);
    }
  }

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

  const CENTRE = 92;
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

    // --- le charbonnier ---
    const haut = SOL - 24;
    if (f <= 22) sprite(f % 2 ? MARCHE_1 : MARCHE_2, Math.round(-16 + f * 3.7), haut);
    else if (f <= 42) {
      const x = 66;
      sprite(VIDE, x, haut);
      if (f >= 24 && f <= 36) for (let i = 0; i < 2; i++) morceaux.push({ x: x + 14, y: haut + 9, vx: 0.5 + Math.random() * 0.9, vy: -0.4 - Math.random() * 0.4 });
    } else {
      const x = 66 - (f - 43) * 3.2;
      if (x > -16) sprite(f % 2 ? RETOUR_1 : RETOUR_2, Math.round(x), haut);
    }

    // --- les morceaux de charbon qui tombent ---
    morceaux = morceaux.filter(m => {
      m.vy += 0.35; m.x += m.vx; m.y += m.vy;
      if (m.y >= hautDuTas()) { tas++; return false; }
      px(m.x, m.y, Math.random() < 0.2 ? '#4c4d5c' : '#24252e');
      return true;
    });

    // --- les braises qui s'envolent ---
    if (f > 24 && Math.random() < 0.55) braises.push({ x: CENTRE - 6 + Math.random() * 12, y: hautDuTas(), v: 0.4 + Math.random() * 0.5, vie: 12 + Math.random() * 14 });
    braises = braises.filter(b => {
      b.y -= b.v; b.x += Math.sin((b.y + f) / 3) * 0.3; b.vie--;
      if (b.vie <= 0) return false;
      px(b.x, b.y, b.vie > 14 ? '#ffd27a' : b.vie > 6 ? '#e07a2e' : '#8a3a1a');
      return true;
    });

    // --- la pièce d'or ---
    if (f >= 38) piece(Math.max(hautDuTas() - 14, hautDuTas() - 2 - (f - 38) * 1.2) + Math.round(Math.sin(f / 4)));
    if (f === 40) document.getElementById('px-gain')?.classList.add('visible');
    f++;
  }

  function boucle(t) {
    if (!minuteur) return;
    if (t - dernier >= 95) { dernier = t; image(); }
    minuteur = requestAnimationFrame(boucle);
  }

  function popup() {
    let p = document.getElementById('px-popup');
    if (p) return p;
    p = document.createElement('div');
    p.id = 'px-popup'; p.className = 'px-popup'; p.hidden = true;
    p.innerHTML = `
      <div class="px-carte" role="dialog" aria-modal="true" aria-labelledby="px-titre">
        <div class="px-scene"><canvas id="px-canvas" width="${L}" height="${H}"></canvas><div class="px-gain" id="px-gain"></div></div>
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
    f = 0; tas = 5; morceaux = []; braises = [];
    const g = document.getElementById('px-gain');
    g.classList.remove('visible'); g.textContent = `+${fmt(infos.montant)} ${MONNAIE}`;
    document.getElementById('px-detail').innerHTML = infos.detail || '';
    document.getElementById('px-paie').innerHTML = infos.jourPaie ? `Lalorian doit encore le réceptionner. Paie : <strong>${esc(infos.jourPaie)}</strong>, <strong>${esc(infos.lieuPaie)}</strong>.` : '';
    const rej = document.getElementById('px-rejouer');
    rej.classList.toggle('cache', !infos.apercu);
    rej.onclick = () => jouer(infos);
    p.hidden = false;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { for (let i = 0; i < 60; i++) image(); return; }
    cancelAnimationFrame(minuteur); dernier = 0;
    minuteur = requestAnimationFrame(boucle);
    document.getElementById('px-fermer').focus();
  }

  return { jouer, fermer };
})();
