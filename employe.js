'use strict';
/* Page des employés : déclarer un apport de charbon et voir sa paie. */

let S = calculer([]);
const lignes = lignesVides();
let envoiEnCours = false;

function dessinerCartes() {
  $('#charbons').innerHTML = TYPES.map(t => `
    <div class="carte-charbon" data-type="${t.id}">
      <div class="vignette">${imgType(t)}</div>
      <h3>${esc(t.nom)}</h3>
      <div class="prix" data-prix="${t.id}"></div>
      <div class="stepper">
        <button type="button" data-moins="${t.id}" aria-label="Retirer 1">−</button>
        <input type="number" min="0" step="1" inputmode="numeric" value="0" data-qte="${t.id}" aria-label="Nombre de ${esc(t.nom)}">
        <button type="button" data-plus="${t.id}" aria-label="Ajouter 1">+</button>
      </div>
      <div class="raccourcis"><button type="button" data-ajout="${t.id}" data-n="10">+10</button><button type="button" data-ajout="${t.id}" data-n="50">+50</button><button type="button" data-zero="${t.id}">0</button></div>
      <div class="sous-total" data-st="${t.id}"></div>
    </div>`).join('');

  $('#charbons').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset;
    if (d.moins) lignes[d.moins] = Math.max(0, lignes[d.moins] - 1);
    if (d.plus) lignes[d.plus] = entier(lignes[d.plus] + 1);
    if (d.ajout) lignes[d.ajout] = entier(lignes[d.ajout] + Number(d.n));
    if (d.zero) lignes[d.zero] = 0;
    majQuantites();
  });
  $('#charbons').addEventListener('input', e => {
    const id = e.target.dataset.qte; if (!id) return;
    lignes[id] = entier(e.target.value);
    majTotal();
  });
  $('#charbons').addEventListener('change', majQuantites);
}

function majQuantites() {
  for (const t of TYPES) { const i = $(`[data-qte="${t.id}"]`); if (Number(i.value) !== lignes[t.id]) i.value = lignes[t.id]; }
  majTotal();
}

function majTotal() {
  const reg = S.reglages;
  for (const t of TYPES) {
    const prix = Number(reg.tarifs[t.id].achat) || 0;
    $(`[data-prix="${t.id}"]`).textContent = `${fmt(prix)} ${MONNAIE} l'unité`;
    const q = lignes[t.id];
    $(`[data-st="${t.id}"]`).innerHTML = q ? `${fmt(q)} × ${fmt(prix)} = <b>${argent(q * prix)}</b>` : '';
    $(`.carte-charbon[data-type="${t.id}"]`).classList.toggle('active', q > 0);
  }
  const total = montantAchat(lignes, reg);
  const pieces = totalPieces(lignes);
  $('#total').textContent = fmt(total);
  $('#total-detail').textContent = pieces ? `Pour ${fmt(pieces)} charbon${pieces > 1 ? 's' : ''} : ${detailLignes(lignes)}.` : "Aucun charbon pour l'instant.";
  $('#envoyer').disabled = envoiEnCours || !pieces || !normNom($('#nom').value);
}

function dessinerReglages() {
  const reg = S.reglages;
  $('#quand').textContent = reg.jourPaie || '—';
  $('#ou').textContent = reg.lieuPaie || '—';
  const sel = $('#lieu'), avant = sel.value;
  sel.innerHTML = reg.lieux.map(l => `<option>${esc(l)}</option>`).join('');
  if (reg.lieux.includes(avant)) sel.value = avant;
  const actifs = Object.values(S.employes).filter(x => x.actif).sort((a, b) => a.nom.localeCompare(b.nom));
  $('#liste-employes').innerHTML = actifs.map(x => `<option value="${esc(x.nom)}">`).join('');
}

function dessinerCompte() {
  const nom = normNom($('#nom').value);
  const z = $('#compte'), bj = $('#bonjour');
  if (!nom) { bj.innerHTML = ''; z.innerHTML = `<p class="vide">Écris ton nom pour voir ce qu'on te doit.</p>`; return; }
  const x = chercherEmploye(S, nom);
  const mes = S.apports.filter(a => cle(a.employe) === cle(nom));
  if (x && x.connu && x.actif) bj.innerHTML = `<div class="bonjour">Bonjour ${esc(x.nom)}</div><p class="note">${esc(x.poste || 'Employé des Braises')}</p>`;
  else bj.innerHTML = `<div class="bonjour">Bonjour ${esc(nom)}</div><p class="note">Tu n'es pas encore dans la liste : Lalorian t'ajoutera à ta première réception.</p>`;
  const mots = S.notes.filter(n => cle(n.employe) === cle(nom)).slice(0, 3);
  bj.innerHTML += mots.map(n => `<div class="mot"><p>${esc(n.texte)}</p><small>Mot de Lalorian · ${fmtHeure(n.ts)}</small></div>`).join('');

  const attente = x ? x.attente : 0, du = x ? x.du : 0, paye = x ? x.paye : 0;
  const ligne = a => {
    let st;
    if (a.statut === 'attente') st = `<span class="statut attente">À réceptionner</span>`;
    else if (a.statut === 'refuse') st = `<span class="statut refuse" title="${esc(a.motif)}">Refusé</span>`;
    else if (a.paie) st = `<span class="statut paye">Payé le ${fmtCourt(a.paie.ts)}</span>`;
    else st = `<span class="statut valide">À toucher</span>`;
    const m = a.statut === 'attente' ? montantAchat(a.lignes, S.reglages) : a.montant;
    return `<tr><td>${fmtCourt(a.date)}</td><td>${esc(detailLignes(a.lignes))}${a.statut === 'refuse' && a.motif ? `<br><small class="note">${esc(a.motif)}</small>` : ''}</td><td class="n or">${a.statut === 'refuse' ? '—' : argent(m)}</td><td>${st}</td></tr>`;
  };
  z.innerHTML = `
    <div class="tuiles">
      <div class="tuile ${attente ? 'alerte' : ''}"><div class="v">${fmt(attente)}</div><div class="l">En attente</div><div class="d">pas encore réceptionné</div></div>
      <div class="tuile"><div class="v">${fmt(du)}</div><div class="l">À toucher</div><div class="d">${esc(S.reglages.jourPaie)}</div></div>
      <div class="tuile"><div class="v">${fmt(paye)}</div><div class="l">Déjà touché</div><div class="d">depuis le début</div></div>
    </div>
    <div class="defile" style="margin-top:18px;max-height:260px">
      ${mes.length ? `<table class="tableau"><thead><tr><th>Date</th><th>Apport</th><th class="n">Paie</th><th>État</th></tr></thead><tbody>${mes.slice(0, 40).map(ligne).join('')}</tbody></table>` : `<p class="vide">Aucun apport pour l'instant.</p>`}
    </div>`;
}

// La page ne reçoit que la liste des employés et les réglages, plus les données
// de l'employé dont le nom est écrit (rien sur les autres).
let evtsPublics = [], evtsPerso = [], nomCharge = '';
async function recharger() {
  try {
    const nom = normNom($('#nom').value);
    const [pub, perso] = await Promise.all([api('lire'), nom ? api('employe_lire', { nom }) : Promise.resolve({ evts: [] })]);
    evtsPublics = pub.evts; evtsPerso = perso.evts; nomCharge = nom;
    S = calculer([...evtsPublics, ...evtsPerso]);
  }
  catch (e) { toast(e.message, 'err'); }
  dessinerReglages(); majTotal(); dessinerCompte();
}
let attenteNom = null;
async function chargerEmploye() {
  const nom = normNom($('#nom').value);
  if (nom === nomCharge) return;
  try { const r = nom ? await api('employe_lire', { nom }) : { evts: [] }; if (normNom($('#nom').value) !== nom) return; evtsPerso = r.evts; nomCharge = nom; S = calculer([...evtsPublics, ...evtsPerso]); }
  catch (e) { toast(e.message, 'err'); }
  majTotal(); dessinerCompte();
}

async function envoyer() {
  const nom = normNom($('#nom').value);
  if (!nom || !totalPieces(lignes)) return;
  envoiEnCours = true; majTotal();
  const data = { employe: nom, lignes: { ...lignes }, lieu: $('#lieu').value, date: dateVersTs($('#date').value) };
  const total = montantAchat(lignes, S.reglages);
  try {
    await api('ecrire', { type: 'apport', data });
    $('#confirmation').innerHTML = `<div class="message"><h3>Apport enregistré</h3>
      <p>${esc(detailLignes(data.lignes))} — <strong>${argent(total)}</strong> pour ${esc(nom)}.</p>
      <p class="note">Lalorian doit encore le réceptionner. Paie : <strong>${esc(S.reglages.jourPaie)}</strong>, <strong>${esc(S.reglages.lieuPaie)}</strong>.</p></div>`;
    PIX.jouer({ montant: total, detail: `${esc(detailLignes(data.lignes))} pour ${esc(nom)}.`, jourPaie: S.reglages.jourPaie, lieuPaie: S.reglages.lieuPaie });
    Object.assign(lignes, lignesVides()); majQuantites();
    await recharger();
  } catch (e) { toast(e.message, 'err'); }
  envoiEnCours = false; majTotal();
}

function init() {
  allumerBraises($('#braises'));
  if (DEMO) $('#bandeau-demo').classList.remove('cache');
  $('#btn-reinit').addEventListener('click', () => { demoReinitialiser(); localStorage.removeItem('braises_nom'); location.reload(); });
  dessinerCartes();
  $('#date').value = aujourdhui();
  const nomGarde = localStorage.getItem('braises_nom') || '';
  $('#nom').value = nomGarde;
  $('#nom').addEventListener('input', () => {
    try { localStorage.setItem('braises_nom', normNom($('#nom').value)); } catch (e) { /* vide */ }
    majTotal(); dessinerCompte();
    clearTimeout(attenteNom); attenteNom = setTimeout(chargerEmploye, 450);
  });
  $('#envoyer').addEventListener('click', envoyer);
  dessinerReglages(); majTotal(); dessinerCompte();
  const pret = recharger();
  // Aperçu de l'animation sans rien envoyer : index.html?apercu
  if (location.href.includes('apercu')) pret.then(() => {
    PIX.jouer({ montant: 15, detail: '25 charbon classique, 8 briquette de charbon pour Ulfgar.', jourPaie: S.reglages.jourPaie, lieuPaie: S.reglages.lieuPaie, apercu: true });
  });
}
init();
