'use strict';
/* Espace Lalorian : tout est calculé, il n'a qu'à cliquer. */

let S = calculer([]);
let MDP = sessionStorage.getItem('braises_mdp') || '';
let occupe = false;

// ---------- CONNEXION ----------
async function connecter(mdp) {
  await api('connexion', { mdp });
  MDP = mdp; sessionStorage.setItem('braises_mdp', mdp);
  $('#ecran-connexion').classList.add('cache');
  $('#espace').classList.remove('cache');
  $('#deconnexion').classList.remove('cache');
  $('#onglets').classList.remove('cache');
  await recharger();
}
function deconnecter() { sessionStorage.removeItem('braises_mdp'); location.reload(); }

async function recharger() {
  try { const r = await api('lire', { mdp: MDP }); S = calculer(r.evts); }
  catch (e) { toast(e.message, 'err'); }
  toutDessiner();
}

async function ecrire(type, data, msg) {
  if (occupe) return false;
  occupe = true;
  try { await api('ecrire', { type, data, mdp: MDP }); if (msg) toast(msg); await recharger(); return true; }
  catch (e) { toast(e.message, 'err'); return false; }
  finally { occupe = false; }
}
function annuler(id, quoi) {
  if (!confirm(`Annuler ${quoi} ?`)) return;
  ecrire('annuler', { ref: id }, 'Annulé.');
}

// ---------- DESSIN ----------
function toutDessiner() {
  const n = S.enAttente.length;
  $('#pa-rec').textContent = n; $('#pa-rec').classList.toggle('cache', !n);
  const nbDus = Object.values(S.employes).filter(x => x.du > 0).length;
  $('#pa-paie').textContent = nbDus; $('#pa-paie').classList.toggle('cache', !nbDus);
  const nc = S.commandes.filter(c => c.statut === 'attente').length + S.contrats.filter(k => k.statut === 'propose').length;
  $('#pa-cmd').textContent = nc; $('#pa-cmd').classList.toggle('cache', !nc);
  dessinerBord(); dessinerReceptions(); dessinerPaies(); dessinerVentes(); dessinerEmployes(); dessinerComptes(); dessinerReglages();
  dessinerCommandes(); dessinerContrats(); dessinerClients(); dessinerNotes();
}

// ---------- COMMANDES ----------
const BADGE_CMD = { attente: 'attente', acceptee: 'valide', terminee: 'paye', refusee: 'refuse', annulee: 'refuse' };
function badgeCmd(c) { return `<span class="statut ${BADGE_CMD[c.statut] || 'attente'}">${STATUTS_COMMANDE[c.statut] || c.statut}</span>`; }
function dessinerCommandes() {
  const a = S.commandes.filter(c => c.statut === 'attente' || c.statut === 'acceptee').sort((x, y) => (x.date - y.date) || x.heure.localeCompare(y.heure));
  $('#liste-commandes').innerHTML = a.length ? a.map(c => {
    const manque = TYPES.filter(t => c.lignes[t.id] > S.stock[t.id]).map(t => t.nom.toLowerCase());
    return `<div class="reception">
      <div class="tete"><strong>${esc(c.client)}</strong><span>${c.contrat ? '<span class="statut valide">contrat</span> · ' : ''}${badgeCmd(c)}${c.contrat ? '' : ` · reçue le ${fmtHeure(c.ts)}`}</span></div>
      <p style="margin:0 0 6px"><strong>${c.mode === 'livraison' ? 'Livraison' : 'À emporter'}</strong> le ${fmtDate(c.date)} à <strong>${esc(c.heure)}</strong>${c.mode === 'livraison' ? ` — ${esc(c.lieu)}` : ` — ${esc(S.reglages.lieuRetrait)}`}</p>
      <p style="margin:0 0 6px">${esc(detailLignes(c.lignes))}</p>
      ${c.note ? `<p class="note" style="margin:0 0 6px">« ${esc(c.note)} »</p>` : ''}
      ${manque.length ? `<p class="note" style="color:var(--rouge);margin:0 0 6px">Réserve insuffisante : ${esc(manque.join(', '))}.</p>` : ''}
      <div class="pied">
        <div><span class="etiquette">À encaisser</span> <span class="somme">${argent(c.total)}</span>${c.majoration ? ` <small class="note">dont ${argent(c.majoration)} de livraison</small>` : ''}</div>
        <div class="actions">
          <button class="bouton danger petit" data-cmd-refuser="${c.id}">Refuser</button>
          ${c.statut === 'attente' ? `<button class="bouton petit" data-cmd-statut="acceptee" data-ref="${c.id}">Accepter</button>` : `<button class="bouton petit" data-cmd-statut="terminee" data-ref="${c.id}">Terminée (${c.mode === 'livraison' ? 'livrée' : 'récupérée'})</button>`}
        </div>
      </div>
    </div>`;
  }).join('') : `<p class="vide">Aucune commande à traiter.</p>`;
  const h = S.commandes.filter(c => !['attente', 'acceptee'].includes(c.statut)).slice(0, 150);
  $('#histo-commandes').innerHTML = h.length ? `<table class="tableau"><thead><tr><th>Pour le</th><th>Client</th><th>Commande</th><th>Mode</th><th class="n">Total</th><th>État</th><th></th></tr></thead><tbody>${h.map(c => `
    <tr><td>${fmtCourt(c.date)} ${esc(c.heure)}</td><td>${esc(c.client)}</td><td>${esc(detailLignes(c.lignes))}${c.motif ? `<br><small class="note">${esc(c.motif)}</small>` : ''}</td>
    <td>${c.mode === 'livraison' ? 'Livraison' : 'À emporter'}</td><td class="n or">${argent(c.total)}</td><td>${badgeCmd(c)}</td>
    <td class="n">${c.statutId ? `<button class="lien" data-annuler="${c.statutId}" data-quoi="ce changement (la commande reviendra à son état précédent)">annuler</button>` : ''}</td></tr>`).join('')}</tbody></table>` : `<p class="vide">Aucune commande traitée.</p>`;
}

// ---------- CONTRATS ----------
function dessinerContrats() {
  const l = [...S.contrats].sort((a, b) => ({ propose: 0, actif: 1 }[a.statut] ?? 2) - ({ propose: 0, actif: 1 }[b.statut] ?? 2) || b.ts - a.ts);
  $('#liste-contrats').innerHTML = l.length ? `<table class="tableau"><thead><tr><th>Client</th><th>Quand</th><th>Commande</th><th>Mode</th><th class="n">À chaque fois</th><th>État</th><th></th></tr></thead><tbody>${l.map(k => `
    <tr class="${['refuse', 'termine'].includes(k.statut) ? 'annule' : ''}"><td><strong>${esc(k.client)}</strong></td><td>${esc(resumeContrat(k))}<br><small class="note">à partir du ${fmtCourt(k.debut)}</small></td>
    <td>${esc(detailLignes(k.lignes))}${k.note ? `<br><small class="note">« ${esc(k.note)} »</small>` : ''}</td>
    <td>${k.mode === 'livraison' ? `Livraison<br><small class="note">${esc(k.lieu)}</small>` : 'À emporter'}</td>
    <td class="n or">${argent(k.total)}</td>
    <td><span class="statut ${{ propose: 'attente', actif: 'paye', refuse: 'refuse', termine: 'refuse' }[k.statut]}">${STATUTS_CONTRAT[k.statut]}</span></td>
    <td class="n">${k.statut === 'propose' ? `<button class="bouton danger petit" data-ct-refuser="${k.id}">Refuser</button> <button class="bouton petit" data-ct-accepter="${k.id}">Accepter</button>`
      : k.statut === 'actif' ? `<button class="lien" data-ct-arreter="${k.id}">arrêter</button>` : ''}</td></tr>`).join('')}</tbody></table>` : `<p class="vide">Aucun contrat. Les clients peuvent en proposer depuis leur page.</p>`;
}

// ---------- CLIENTS ----------
let clientEdite = null;
function dessinerClients() {
  const l = Object.values(S.clients).sort((a, b) => (b.actif - a.actif) || a.nom.localeCompare(b.nom));
  $('#liste-clients').innerHTML = l.length ? `<table class="tableau"><thead><tr><th>Client</th><th>Code</th><th>Ses prix</th><th class="n">Commandes</th><th class="n">Dépensé</th><th></th></tr></thead><tbody>${l.map(c => {
    const p = prixPourClient(S, c);
    return `<tr class="${c.actif ? '' : 'annule'}"><td><strong>${esc(c.nom)}</strong></td><td>${esc(c.code || '—')}</td>
      <td><small>${TYPES.map(t => `${esc(t.court)} ${p[t.id] > 0 ? fmt(p[t.id]) : '<span class="note">—</span>'}`).join(' · ')}</small></td>
      <td class="n">${c.nbCommandes}</td><td class="n or">${argent(c.depense)}</td>
      <td class="n">${c.actif ? `<button class="lien" data-cl-modifier="${esc(c.nom)}">modifier</button> · <button class="lien" data-cl-retirer="${esc(c.nom)}">retirer</button>` : `<button class="lien" data-cl-reactiver="${esc(c.nom)}">réactiver</button>`}</td></tr>`;
  }).join('')}</tbody></table>` : `<p class="vide">Aucun client. Crée le premier ci-dessous.</p>`;
  if (!$('#v-clients').contains(document.activeElement)) remplirFormClient();
}
function remplirFormClient() {
  const c = clientEdite ? S.clients[cle(clientEdite)] : null;
  $('#titre-form-client').textContent = c ? `Modifier ${c.nom}` : 'Nouveau client';
  $('#cl-ok').textContent = c ? 'Enregistrer les modifications' : 'Créer le client';
  $('#cl-annuler').classList.toggle('cache', !c);
  $('#cl-nom').value = c ? c.nom : $('#cl-nom').value; $('#cl-nom').readOnly = !!c;
  $('#cl-code').value = c ? (c.code || '') : $('#cl-code').value;
  $('#cl-tarifs').innerHTML = TYPES.map(t => {
    const v = c && c.tarifs && c.tarifs[t.id] !== undefined && c.tarifs[t.id] !== '' ? c.tarifs[t.id] : '';
    return `<tr><td style="width:50px">${imgType(t)}</td><td>${esc(t.nom)}</td><td>${argent(S.reglages.tarifs[t.id].vente)}</td>
      <td><input type="number" min="0" step="0.01" data-cl="${t.id}" value="${v}" placeholder="${fmt(S.reglages.tarifs[t.id].vente)}"></td></tr>`;
  }).join('');
  $$('#cl-tarifs img').forEach(i => { i.style.width = '34px'; });
}

// ---------- MOTS POUR LES OUVRIERS ----------
function dessinerNotes() {
  const sel = $('#n-employe'), av = sel.value;
  const act = Object.values(S.employes).filter(x => x.actif).sort((a, b) => a.nom.localeCompare(b.nom));
  sel.innerHTML = act.map(x => `<option>${esc(x.nom)}</option>`).join('');
  if (act.some(x => x.nom === av)) sel.value = av;
  $('#liste-notes').innerHTML = S.notes.length ? `<table class="tableau"><thead><tr><th>Laissé le</th><th>Pour</th><th>Message</th><th></th></tr></thead><tbody>${S.notes.map(n => `
    <tr><td>${fmtHeure(n.ts)}</td><td>${esc(n.employe)}</td><td>${esc(n.texte)}</td><td class="n"><button class="lien" data-annuler="${n.id}" data-quoi="ce mot (il disparaîtra de la page de ${esc(n.employe)})">retirer</button></td></tr>`).join('')}</tbody></table>` : `<p class="vide">Aucun mot laissé.</p>`;
}

function dessinerBord() {
  $('#bord-stock').innerHTML = TYPES.map(t => {
    const q = S.stock[t.id], prix = S.reglages.tarifs[t.id].vente;
    return `<div class="tuile stock ${q <= 0 ? 'bas' : ''}">${imgType(t)}<div class="v">${fmt(q)}</div><div class="l">${esc(t.nom)}</div><div class="d">vaut ${argent(Math.max(0, q) * prix)}</div></div>`;
  }).join('');
  const sem = debutSemaine(Date.now());
  const ventesSem = S.ventes.filter(v => v.ts >= sem).reduce((s, v) => s + v.total, 0);
  $('#bord-chiffres').innerHTML = `
    <div class="tuile"><div class="v">${fmt(S.caisse)}</div><div class="l">En caisse</div><div class="d">${MONNAIE}</div></div>
    <div class="tuile cliquable ${S.aPayer ? 'alerte' : ''}" data-aller="paies"><div class="v">${fmt(S.aPayer)}</div><div class="l">À payer</div><div class="d">${esc(S.reglages.jourPaie)}</div></div>
    <div class="tuile cliquable ${S.enAttente.length ? 'alerte' : ''}" data-aller="receptions"><div class="v">${S.enAttente.length}</div><div class="l">À réceptionner</div><div class="d">apport${S.enAttente.length > 1 ? 's' : ''} en attente</div></div>
    <div class="tuile"><div class="v">${fmt(ventesSem)}</div><div class="l">Ventes de la semaine</div><div class="d">depuis lundi</div></div>`;
  const der = S.apports.slice(0, 6);
  $('#bord-apports').innerHTML = der.length ? `<table class="tableau"><tbody>${der.map(a => `<tr><td>${fmtCourt(a.date)}</td><td><strong>${esc(a.employe)}</strong><br><small class="note">${esc(detailLignes(a.lignes))}</small></td><td>${badge(a)}</td></tr>`).join('')}</tbody></table>` : `<p class="vide">Aucun apport.</p>`;
  const sel = $('#aj-type'), av = sel.value;
  sel.innerHTML = TYPES.map(t => `<option value="${t.id}">${esc(t.nom)}</option>`).join('');
  if (av) sel.value = av;
  majEcart();
}
function majEcart() {
  const t = $('#aj-type').value, v = $('#aj-qte').value;
  const actuel = S.stock[t] ?? 0;
  if (v === '') { $('#aj-ecart').textContent = `Le site compte actuellement ${fmt(actuel)}.`; return; }
  const d = Math.floor(Number(v)) - actuel;
  $('#aj-ecart').textContent = `Le site compte ${fmt(actuel)} : ${d === 0 ? 'aucun écart' : `écart de ${d > 0 ? '+' : ''}${fmt(d)}`}.`;
}

function badge(a) {
  if (a.statut === 'attente') return `<span class="statut attente">À réceptionner</span>`;
  if (a.statut === 'refuse') return `<span class="statut refuse">Refusé</span>`;
  if (a.paie) return `<span class="statut paye">Payé</span>`;
  return `<span class="statut valide">À payer</span>`;
}

function dessinerReceptions() {
  const att = [...S.enAttente].sort((a, b) => a.ts - b.ts);
  $('#liste-attente').innerHTML = att.length ? att.map(a => `
    <div class="reception" data-id="${a.id}">
      <div class="tete"><strong>${esc(a.employe)}${chercherEmploye(S, a.employe)?.connu ? '' : ' <span class="statut attente">nouveau</span>'}</strong><span>${fmtDate(a.date)} · ${esc(a.lieu)} · déclaré le ${fmtHeure(a.ts)}</span></div>
      <div class="qtes">${TYPES.map(t => `<label>${imgType(t)}<span>${esc(t.court)}</span><input type="number" min="0" step="1" value="${a.lignes[t.id] || 0}" data-t="${t.id}"></label>`).join('')}</div>
      <div class="pied">
        <div><span class="etiquette">À lui payer</span> <span class="somme" data-somme>${argent(montantAchat(a.lignes, S.reglages))}</span></div>
        <div class="actions">
          <button class="bouton danger petit" data-refuser>Refuser</button>
          <button class="bouton petit" data-valider>Réceptionner</button>
        </div>
      </div>
    </div>`).join('') : `<p class="vide">Rien à réceptionner. Tout est à jour.</p>`;

  const h = S.apports.filter(a => a.statut !== 'attente').slice(0, 150);
  $('#histo-apports').innerHTML = h.length ? `<table class="tableau"><thead><tr><th>Date</th><th>Employé</th><th>Apport</th><th>Lieu</th><th class="n">Paie</th><th>État</th><th></th></tr></thead><tbody>${h.map(a => `
    <tr><td>${fmtCourt(a.date)}</td><td>${esc(a.employe)}</td><td>${esc(detailLignes(a.lignes))}${a.motif ? `<br><small class="note">${esc(a.motif)}</small>` : ''}</td><td>${esc(a.lieu)}</td>
    <td class="n or">${a.statut === 'refuse' ? '—' : argent(a.montant)}</td><td>${badge(a)}</td>
    <td class="n">${a.paie ? '' : `<button class="lien" data-annuler="${a.statut === 'valide' ? a.valId : a.refId}" data-quoi="${a.statut === 'valide' ? 'cette réception (l\'apport repassera en attente)' : 'ce refus'}">annuler</button>`}</td></tr>`).join('')}</tbody></table>` : `<p class="vide">Aucun apport traité.</p>`;
}

function lireCarte(carte) {
  const l = lignesVides();
  $$('input[data-t]', carte).forEach(i => { l[i.dataset.t] = entier(i.value); });
  return l;
}

function dessinerPaies() {
  $('#paie-rappel').textContent = `Paie : ${S.reglages.jourPaie} — ${S.reglages.lieuPaie}. Donne la somme indiquée puis clique sur « Payé ».`;
  const dus = Object.values(S.employes).filter(x => x.du > 0).sort((a, b) => b.du - a.du);
  $('#liste-paies').innerHTML = dus.length ? dus.map(x => {
    const ap = S.apports.filter(a => a.statut === 'valide' && !a.paie && cle(a.employe) === cle(x.nom));
    const p = TYPES.reduce((o, t) => (o[t.id] = ap.reduce((s, a) => s + (a.lignes[t.id] || 0), 0), o), {});
    return `<div class="paie-ligne"><div><strong>${esc(x.nom)}</strong><div class="det">${ap.length} apport${ap.length > 1 ? 's' : ''} : ${esc(detailLignes(p))}</div></div>
      <div style="display:flex;align-items:center;gap:16px"><span class="gros-chiffre"><span class="valeur" style="font-size:34px">${fmt(x.du)}</span><span class="unite">${MONNAIE}</span></span>
      <button class="bouton petit" data-payer="${esc(x.nom)}">Payé</button></div></div>`;
  }).join('') + `<p class="note" style="margin-top:14px">Total à sortir de la caisse : <strong>${argent(S.aPayer)}</strong></p>` : `<p class="vide">Personne n'attend de paie.</p>`;

  const h = [...S.paies].sort((a, b) => b.ts - a.ts);
  $('#histo-paies').innerHTML = h.length ? `<table class="tableau"><thead><tr><th>Date</th><th>Employé</th><th class="n">Montant</th><th></th></tr></thead><tbody>${h.map(p => `<tr><td>${fmtHeure(p.ts)}</td><td>${esc(p.employe)}</td><td class="n or">${argent(p.montant)}</td><td class="n"><button class="lien" data-annuler="${p.id}" data-quoi="la paie de ${esc(p.employe)}">annuler</button></td></tr>`).join('')}</tbody></table>` : `<p class="vide">Aucune paie versée.</p>`;
}

function dessinerVentes() {
  const z = $('#v-lignes');
  const avant = {};
  $$('[data-vq]', z).forEach(i => { avant[i.dataset.vq] = i.value; });
  z.innerHTML = TYPES.map(t => `
    <div class="vente-ligne">${imgType(t)}
      <div class="nom">${esc(t.nom)}</div>
      <div><small>En réserve</small>${fmt(S.stock[t.id])}</div>
      <div><small>Quantité</small><input type="number" min="0" step="1" data-vq="${t.id}" value="${avant[t.id] || ''}" placeholder="0"></div>
      <div><small>Prix l'unité</small><input type="number" min="0" step="0.01" data-vp="${t.id}" value="${S.reglages.tarifs[t.id].vente}"></div>
      <div class="st" data-vst="${t.id}">—</div>
    </div>`).join('');
  majVente();
  const h = [...S.ventes].sort((a, b) => b.ts - a.ts);
  $('#histo-ventes').innerHTML = h.length ? `<table class="tableau"><thead><tr><th>Date</th><th>Client</th><th>Charbon</th><th class="n">Total</th><th></th></tr></thead><tbody>${h.map(v => `<tr><td>${fmtHeure(v.ts)}</td><td>${esc(v.client || '—')}</td><td>${esc(detailLignes(v.lignes))}</td><td class="n or">${argent(v.total)}</td><td class="n"><button class="lien" data-annuler="${v.id}" data-quoi="cette vente">annuler</button></td></tr>`).join('')}</tbody></table>` : `<p class="vide">Aucune vente.</p>`;
}
function lireVente() {
  const lignes = lignesVides(), prixL = {};
  let total = 0, trop = false;
  for (const t of TYPES) {
    const q = entier($(`[data-vq="${t.id}"]`).value), p = prix($(`[data-vp="${t.id}"]`).value);
    lignes[t.id] = q; prixL[t.id] = p; total += q * p;
    const exces = q > S.stock[t.id];
    if (exces) trop = true;
    const st = $(`[data-vst="${t.id}"]`);
    st.textContent = q ? argent(q * p) : '—';
    st.classList.toggle('trop', exces);
    st.title = exces ? 'Plus que la réserve' : '';
  }
  return { lignes, prix: prixL, total: arrondi(total), trop };
}
function majVente() {
  const v = lireVente();
  $('#v-total').textContent = fmt(v.total);
  $('#v-ok').disabled = !totalPieces(v.lignes);
}

function dessinerEmployes() {
  const l = Object.values(S.employes).sort((a, b) => (b.actif - a.actif) || a.nom.localeCompare(b.nom));
  $('#liste-employes').innerHTML = l.length ? `<table class="tableau"><thead><tr><th>Nom</th><th>Poste</th><th class="n">Charbons apportés</th><th class="n">Gagné en tout</th><th class="n">À payer</th><th>Dernier apport</th><th></th></tr></thead><tbody>${l.map(x => `
    <tr class="${x.actif ? '' : 'annule'}"><td><strong>${esc(x.nom)}</strong>${x.connu ? '' : ' <span class="statut attente">pas dans la liste</span>'}</td><td>${esc(x.poste || '—')}</td>
    <td class="n">${fmt(x.pieces)}</td><td class="n">${argent(x.paye + x.du)}</td><td class="n or">${x.du ? argent(x.du) : '—'}</td><td>${x.dernier ? fmtCourt(x.dernier) : '—'}</td>
    <td class="n">${x.actif ? `<button class="lien" data-retirer="${esc(x.nom)}">retirer</button>` : `<button class="lien" data-ajouter="${esc(x.nom)}" data-poste="${esc(x.poste)}">${x.connu ? 'réintégrer' : 'ajouter'}</button>`}</td></tr>`).join('')}</tbody></table>` : `<p class="vide">Aucun employé. Ajoute le premier ci-dessous.</p>`;
}

function dessinerComptes() {
  $('#c-chiffres').innerHTML = `
    <div class="tuile"><div class="v">${fmt(S.caisse)}</div><div class="l">En caisse</div></div>
    <div class="tuile"><div class="v">${fmt(S.totalVentes)}</div><div class="l">Ventes</div><div class="d">depuis le début</div></div>
    <div class="tuile"><div class="v">${fmt(S.totalPaies)}</div><div class="l">Paies versées</div><div class="d">depuis le début</div></div>
    <div class="tuile"><div class="v">${fmt(S.totalMouv)}</div><div class="l">Autres entrées / sorties</div></div>`;

  const sem = {};
  const s = ts => (sem[debutSemaine(ts)] ||= { v: 0, p: 0, m: 0, c: 0 });
  S.ventes.forEach(v => { s(v.ts).v += v.total; });
  S.paies.forEach(p => { s(p.ts).p += p.montant; });
  S.mouvements.forEach(m => { s(m.ts).m += m.montant; });
  S.apports.filter(a => a.statut === 'valide').forEach(a => { s(a.valideLe || a.ts).c += totalPieces(a.lignes); });
  const cles = Object.keys(sem).map(Number).sort((a, b) => b - a);
  $('#c-semaines').innerHTML = cles.length ? `<table class="tableau"><thead><tr><th>Semaine du</th><th class="n">Charbon reçu</th><th class="n">Ventes</th><th class="n">Paies</th><th class="n">Résultat</th></tr></thead><tbody>${cles.map(k => {
    const x = sem[k], r = x.v - x.p + x.m;
    return `<tr><td>${new Date(k).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}</td><td class="n">${fmt(x.c)}</td><td class="n">${fmt(x.v)}</td><td class="n">${fmt(x.p)}</td><td class="n ${r < 0 ? 'moins' : 'plus'}">${r > 0 ? '+' : ''}${fmt(r)}</td></tr>`;
  }).join('')}</tbody></table>` : `<p class="vide">Rien pour l'instant.</p>`;

  const lignes = [
    ...S.ventes.map(v => ({ ts: v.ts, id: v.id, quoi: `Vente${v.client ? ' — ' + v.client : ''}`, det: detailLignes(v.lignes), m: v.total, an: 'cette vente' })),
    ...S.paies.map(p => ({ ts: p.ts, id: p.id, quoi: `Paie — ${p.employe}`, det: '', m: -p.montant, an: `la paie de ${p.employe}` })),
    ...S.mouvements.map(m => ({ ts: m.ts, id: m.id, quoi: m.libelle, det: '', m: m.montant, an: 'cette ligne' })),
  ].sort((a, b) => a.ts - b.ts);
  let solde = 0; lignes.forEach(l => { solde += l.m; l.solde = solde; });
  lignes.reverse();
  $('#c-journal').innerHTML = lignes.length ? `<table class="tableau"><thead><tr><th>Date</th><th>Opération</th><th class="n">Montant</th><th class="n">Caisse après</th><th></th></tr></thead><tbody>${lignes.map(l => `
    <tr><td>${fmtHeure(l.ts)}</td><td>${esc(l.quoi)}${l.det ? `<br><small class="note">${esc(l.det)}</small>` : ''}</td><td class="n ${l.m < 0 ? 'moins' : 'plus'}">${l.m > 0 ? '+' : ''}${fmt(l.m)}</td><td class="n or">${fmt(l.solde)}</td>
    <td class="n"><button class="lien" data-annuler="${l.id}" data-quoi="${esc(l.an)}">annuler</button></td></tr>`).join('')}</tbody></table>` : `<p class="vide">Le livre est vide.</p>`;
}

function dessinerReglages() {
  if ($('#v-reglages').contains(document.activeElement)) return; // ne pas écraser une saisie en cours
  const r = S.reglages;
  $('#r-tarifs').innerHTML = TYPES.map(t => `<tr><td style="width:50px">${imgType(t)}</td><td>${esc(t.nom)}</td>
    <td><input type="number" min="0" step="0.01" data-ra="${t.id}" value="${r.tarifs[t.id].achat}"></td>
    <td><input type="number" min="0" step="0.01" data-rv="${t.id}" value="${r.tarifs[t.id].vente}"></td>
    <td class="n or" data-rm="${t.id}"></td></tr>`).join('');
  $$('#r-tarifs img').forEach(i => { i.style.width = '36px'; });
  $('#r-jour').value = r.jourPaie; $('#r-lieu').value = r.lieuPaie; $('#r-lieux').value = r.lieux.join('\n');
  $('#r-maj').value = r.majoration; $('#r-retrait').value = r.lieuRetrait;
  majMarges();
}
function majMarges() {
  for (const t of TYPES) {
    const a = prix($(`[data-ra="${t.id}"]`).value), v = prix($(`[data-rv="${t.id}"]`).value);
    const c = $(`[data-rm="${t.id}"]`); const m = Math.round((v - a) * 100) / 100; c.textContent = `${m > 0 ? '+' : ''}${fmt(m)} / unité`; c.classList.toggle('moins', v - a < 0);
  }
}

// ---------- ACTIONS ----------
function brancher() {
  $('#form-connexion').addEventListener('submit', async e => {
    e.preventDefault();
    try { await connecter($('#mdp').value); } catch (err) { toast(err.message, 'err'); }
  });
  $('#deconnexion').addEventListener('click', deconnecter);
  $('#btn-reinit').addEventListener('click', () => { demoReinitialiser(); location.reload(); });

  $('#onglets').addEventListener('click', e => { const b = e.target.closest('[data-vue]'); if (b) allerA(b.dataset.vue); });
  document.addEventListener('click', e => {
    const t = e.target.closest('[data-aller]'); if (t) allerA(t.dataset.aller);
    const an = e.target.closest('[data-annuler]'); if (an) annuler(an.dataset.annuler, an.dataset.quoi);
    const r = e.target.closest('[data-retirer]');
    if (r && confirm(`Retirer ${r.dataset.retirer} de l'équipe ? Son historique est conservé.`)) ecrire('employe_retire', { nom: r.dataset.retirer }, 'Employé retiré.');
    const aj = e.target.closest('[data-ajouter]'); if (aj) ecrire('employe', { nom: aj.dataset.ajouter, poste: aj.dataset.poste }, 'Employé ajouté.');
    const p = e.target.closest('[data-payer]');
    if (p) {
      const nom = p.dataset.payer, x = chercherEmploye(S, nom);
      const refs = S.apports.filter(a => a.statut === 'valide' && !a.paie && cle(a.employe) === cle(nom)).map(a => a.id);
      if (x && refs.length && confirm(`Confirmer : ${x.nom} a reçu ${argent(x.du)} ?`)) ecrire('paie', { employe: x.nom, montant: x.du, refs }, `Paie de ${x.nom} enregistrée.`);
    }
  });

  // Réceptions
  $('#liste-attente').addEventListener('input', e => {
    const c = e.target.closest('.reception'); if (!c) return;
    $('[data-somme]', c).textContent = argent(montantAchat(lireCarte(c), S.reglages));
  });
  $('#liste-attente').addEventListener('click', async e => {
    const c = e.target.closest('.reception'); if (!c) return;
    const a = S.enAttente.find(x => x.id === c.dataset.id); if (!a) return;
    if (e.target.closest('[data-valider]')) {
      const l = lireCarte(c);
      if (!totalPieces(l)) { toast('Aucune quantité : refuse plutôt cet apport.', 'err'); return; }
      const x = chercherEmploye(S, a.employe);
      const ok = await ecrire('apport_valide', { ref: a.id, lignes: l, montant: montantAchat(l, S.reglages) }, `Apport de ${a.employe} réceptionné.`);
      if (ok && !(x && x.connu)) await ecrire('employe', { nom: a.employe, poste: '' }, `${a.employe} ajouté à l'équipe.`);
    }
    if (e.target.closest('[data-refuser]')) {
      const motif = prompt(`Pourquoi refuser l'apport de ${a.employe} ? (facultatif)`);
      if (motif !== null) ecrire('apport_refuse', { ref: a.id, motif: motif.slice(0, 120) }, 'Apport refusé.');
    }
  });

  // Ventes
  $('#v-lignes').addEventListener('input', majVente);
  $('#form-vente').addEventListener('submit', async e => {
    e.preventDefault();
    const v = lireVente();
    if (!totalPieces(v.lignes)) return;
    if (v.trop && !confirm('Tu vends plus que ce qu\'il y a en réserve. Continuer quand même ?')) return;
    const ok = await ecrire('vente', { client: $('#v-client').value.trim().slice(0, 60), lignes: v.lignes, prix: v.prix, total: v.total }, `Vente de ${argent(v.total)} enregistrée.`);
    if (ok) { $('#v-client').value = ''; $$('[data-vq]').forEach(i => { i.value = ''; }); majVente(); }
  });

  // Employés
  $('#form-employe').addEventListener('submit', async e => {
    e.preventDefault();
    const nom = normNom($('#e-nom').value); if (!nom) return;
    const x = chercherEmploye(S, nom);
    if (x && x.actif && x.connu) { toast(`${x.nom} fait déjà partie de l'équipe.`, 'err'); return; }
    if (await ecrire('employe', { nom, poste: $('#e-poste').value.trim().slice(0, 40) }, `${nom} ajouté.`)) e.target.reset();
  });

  // Comptes
  $('#form-mouv').addEventListener('submit', async e => {
    e.preventDefault();
    const m = entier($('#m-montant').value) * Number($('#m-sens').value);
    if (!m) return;
    const libelle = $('#m-libelle').value.trim().slice(0, 80);
    if (await ecrire('mouvement', { libelle, montant: m }, null)) {
      e.target.reset();
      LIVRAISON.montrer(m > 0 ? `Entrée enregistrée : +${fmt(m)} septims` : `Sortie enregistrée : −${fmt(-m)} septims`, `${libelle} · caisse : ${argent(S.caisse)}`, 'parchemin');
    }
  });

  // Réserves
  $('#aj-type').addEventListener('change', majEcart);
  $('#aj-qte').addEventListener('input', majEcart);
  $('#form-ajust').addEventListener('submit', async e => {
    e.preventDefault();
    const t = $('#aj-type').value, reel = Math.max(0, Math.floor(Number($('#aj-qte').value)));
    const delta = reel - S.stock[t];
    if (!delta) { toast('Aucun écart, rien à corriger.'); return; }
    if (await ecrire('ajustement', { type: t, delta, motif: $('#aj-motif').value.trim().slice(0, 80) || 'Inventaire' }, 'Réserve corrigée.')) { $('#aj-qte').value = ''; $('#aj-motif').value = ''; majEcart(); }
  });

  // Commandes
  $('#liste-commandes').addEventListener('click', e => {
    const b = e.target.closest('[data-cmd-statut]');
    if (b) { const c = S.commandes.find(x => x.id === b.dataset.ref);
      if (b.dataset.cmdStatut === 'terminee' && c && TYPES.some(t => c.lignes[t.id] > S.stock[t.id]) && !confirm("La réserve ne suffit pas pour cette commande. La terminer quand même ?")) return;
      const accepte = b.dataset.cmdStatut === 'acceptee';
      ecrire('commande_statut', { ref: b.dataset.ref, statut: b.dataset.cmdStatut }, null)
        .then(ok => {
          if (!ok || !c) return;
          if (accepte) LIVRAISON.montrer(`Commande de ${c.client} acceptée`, `${c.mode === 'livraison' ? 'Livraison' : 'Retrait'} le ${fmtDate(c.date)} à ${c.heure} · ${argent(c.total)}`);
          else LIVRAISON.montrer(`+${fmt(c.total)} septims en caisse`, `Commande de ${c.client} terminée · vente enregistrée`, 'tresor');
        }); }
    const r = e.target.closest('[data-cmd-refuser]');
    if (r) { const motif = prompt('Pourquoi refuser cette commande ? (le client le verra, facultatif)');
      if (motif !== null) ecrire('commande_statut', { ref: r.dataset.cmdRefuser, statut: 'refusee', motif: motif.slice(0, 120) }, 'Commande refusée.'); }
  });

  // Contrats
  $('#liste-contrats').addEventListener('click', e => {
    const a = e.target.closest('[data-ct-accepter]');
    if (a) { const k = S.contrats.find(x => x.id === a.dataset.ctAccepter);
      ecrire('contrat_statut', { ref: a.dataset.ctAccepter, statut: 'actif' }, null)
        .then(ok => { if (ok && k) LIVRAISON.montrer(`Contrat avec ${k.client} accepté`, `${resumeContrat(k)} · ${argent(k.total)} à chaque fois`, 'parchemin'); }); }
    const r = e.target.closest('[data-ct-refuser]');
    if (r) { const motif = prompt('Pourquoi refuser ce contrat ? (le client le verra, facultatif)');
      if (motif !== null) ecrire('contrat_statut', { ref: r.dataset.ctRefuser, statut: 'refuse', motif: motif.slice(0, 120) }, 'Contrat refusé.'); }
    const f = e.target.closest('[data-ct-arreter]');
    if (f && confirm('Arrêter ce contrat ? Les prochaines commandes ne seront plus créées.')) ecrire('contrat_fin', { ref: f.dataset.ctArreter, par: 'lalorian' }, 'Contrat arrêté.');
  });

  // Clients
  $('#liste-clients').addEventListener('click', e => {
    const m = e.target.closest('[data-cl-modifier]');
    if (m) { clientEdite = m.dataset.clModifier; remplirFormClient(); $('#p-form-client').scrollIntoView({ behavior: 'smooth' }); }
    const r = e.target.closest('[data-cl-retirer]');
    if (r && confirm(`Retirer ${r.dataset.clRetirer} ? Il ne pourra plus se connecter. Son historique est conservé.`)) ecrire('client_retire', { nom: r.dataset.clRetirer }, 'Client retiré.');
    const a = e.target.closest('[data-cl-reactiver]');
    if (a) { const c = S.clients[cle(a.dataset.clReactiver)]; ecrire('client', { nom: c.nom, code: c.code, tarifs: c.tarifs }, 'Client réactivé.'); }
  });
  $('#cl-annuler').addEventListener('click', () => { clientEdite = null; $('#cl-nom').value = ''; $('#cl-code').value = ''; remplirFormClient(); });
  $('#form-client').addEventListener('submit', async e => {
    e.preventDefault();
    const nom = normNom($('#cl-nom').value), code = $('#cl-code').value.trim().slice(0, 40);
    if (!nom || !code) return;
    const ex = S.clients[cle(nom)];
    if (!clientEdite && ex && ex.actif) { toast(`${ex.nom} existe déjà : clique sur « modifier ».`, 'err'); return; }
    const tarifs = {};
    $$('[data-cl]').forEach(i => { if (i.value !== '') tarifs[i.dataset.cl] = Math.max(0, Math.round(Number(i.value) * 100) / 100); });
    document.activeElement?.blur();
    if (await ecrire('client', { nom, code, tarifs }, clientEdite ? 'Client modifié.' : `Client ${nom} créé.`)) {
      clientEdite = null; $('#cl-nom').value = ''; $('#cl-code').value = ''; remplirFormClient();
    }
  });

  // Mots pour les ouvriers
  $('#form-note').addEventListener('submit', async e => {
    e.preventDefault();
    const employe = $('#n-employe').value, texte = $('#n-texte').value.trim().slice(0, 200);
    if (!employe || !texte) return;
    if (await ecrire('note', { employe, texte }, `Mot laissé à ${employe}.`)) $('#n-texte').value = '';
  });

  // Réglages
  $('#r-tarifs').addEventListener('input', majMarges);
  $('#form-reglages').addEventListener('submit', async e => {
    e.preventDefault();
    const tarifs = {};
    for (const t of TYPES) tarifs[t.id] = { achat: prix($(`[data-ra="${t.id}"]`).value), vente: prix($(`[data-rv="${t.id}"]`).value) };
    const lieux = $('#r-lieux').value.split('\n').map(s => s.trim()).filter(Boolean).slice(0, 20);
    document.activeElement?.blur();
    await ecrire('reglages', { tarifs, jourPaie: $('#r-jour').value.trim(), lieuPaie: $('#r-lieu').value.trim(), lieux: lieux.length ? lieux : REGLAGES_DEFAUT.lieux,
      majoration: Math.max(0, Number($('#r-maj').value) || 0), lieuRetrait: $('#r-retrait').value.trim() || REGLAGES_DEFAUT.lieuRetrait }, 'Réglages enregistrés.');
  });
}

function allerA(vue) {
  $$('#onglets [data-vue]').forEach(b => b.classList.toggle('actif', b.dataset.vue === vue));
  $$('.vue').forEach(v => v.classList.toggle('active', v.id === 'v-' + vue));
  if (location.hash !== '#' + vue) history.replaceState(null, '', '#' + vue);
  const v = $('#v-' + vue);
  if (v && v.getBoundingClientRect().top < 0) v.scrollIntoView({ behavior: 'smooth' });
}

function init() {
  // Aperçu de la popup de livraison sans rien accepter : patron.html?apercu (se rejoue toutes les 7 secondes)
  if (location.href.includes('apercu')) {
    // Les deux popups l'une après l'autre : la charrette (commande acceptée), puis le trésor (commande terminée).
    let tour = 0;
    const jouer = () => [
      () => LIVRAISON.montrer('Commande de Taverne du Givre acceptée (aperçu)', `Livraison le ${fmtDate(Date.now() + 86400000)} à 10:00 · 64 septims`),
      () => LIVRAISON.montrer('+64 septims en caisse (aperçu)', 'Commande de Taverne du Givre terminée · vente enregistrée', 'tresor'),
      () => LIVRAISON.montrer('Contrat avec Taverne du Givre accepté (aperçu)', 'chaque semaine, le mardi à 09:00 · 105 septims à chaque fois', 'parchemin'),
    ][tour++ % 3]();
    setTimeout(jouer, 400); setInterval(jouer, 7000);
  }
  allumerBraises($('#braises'), 12);
  if (DEMO) $('#bandeau-demo').classList.remove('cache');
  brancher();
  const h = location.hash.slice(1).split('?')[0].replace(/[^a-z]/g, '');
  if (h && $('#v-' + h)) allerA(h);
  if (MDP) connecter(MDP).catch(() => { sessionStorage.removeItem('braises_mdp'); MDP = ''; });
  // Actualise toute seule toutes les 2 minutes pour voir les nouveaux apports.
  setInterval(() => { if (MDP && !occupe && !document.hidden && !document.activeElement?.matches('input, textarea, select')) recharger(); }, 120000);
}
init();
