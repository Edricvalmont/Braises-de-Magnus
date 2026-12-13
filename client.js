'use strict';
/* Espace client : choisir sa marchandise, retrait ou livraison, et suivre ses commandes. */

let V = null;                       // ce que le serveur renvoie pour ce client (prix, commandes…)
let ID = { client: '', code: '' };  // identifiants du client connecté
let mode = 'emporter', typeCmd = 'unique';
const lignes = lignesVides();
let envoi = false;

const BADGE = { attente: 'attente', acceptee: 'valide', terminee: 'paye', refusee: 'refuse', annulee: 'refuse' };

async function connecter(client, code) {
  await api('client_connexion', { client, code });
  ID = { client, code };
  sessionStorage.setItem('braises_client', JSON.stringify(ID));
  try { localStorage.setItem('braises_client_nom', client); } catch (e) { /* vide */ }
  $('#ecran-connexion').classList.add('cache');
  $('#espace').classList.remove('cache');
  $$('[data-connecte]').forEach(x => x.classList.remove('cache'));
  $('#hero-bouton').setAttribute('href', '#p-commande');
  await recharger();
}
function deconnecter() { sessionStorage.removeItem('braises_client'); location.reload(); }

async function recharger() {
  try { V = await api('client_lire', ID); }
  catch (e) { toast(e.message, 'err'); return; }
  dessinerCartes(); dessinerMode(); majTotal(); dessinerCommandes(); dessinerContrats();
  $('#bonjour-client').textContent = `Bonjour ${V.client.nom}. Indique la quantité de chaque marchandise : le prix est celui de ton tarif.`;
}

function proposes() { return TYPES.filter(t => (V.prix[t.id] || 0) > 0); }

function dessinerCartes() {
  const z = $('#charbons');
  const types = proposes();
  if (z.dataset.types === types.map(t => t.id).join()) { majTotal(); return; }
  z.dataset.types = types.map(t => t.id).join();
  for (const t of TYPES) if (!types.includes(t)) lignes[t.id] = 0;
  z.innerHTML = types.length ? types.map(t => `
    <div class="carte-charbon" data-type="${t.id}">
      <div class="vignette">${imgType(t)}</div>
      <h3>${esc(t.nom)}</h3>
      <div class="prix" data-prix="${t.id}"></div>
      <div class="stepper">
        <button type="button" data-moins="${t.id}" aria-label="Retirer 1">−</button>
        <input type="number" min="0" step="1" inputmode="numeric" value="${lignes[t.id]}" data-qte="${t.id}" aria-label="Nombre de ${esc(t.nom)}">
        <button type="button" data-plus="${t.id}" aria-label="Ajouter 1">+</button>
      </div>
      <div class="raccourcis"><button type="button" data-ajout="${t.id}" data-n="10">+10</button><button type="button" data-ajout="${t.id}" data-n="50">+50</button><button type="button" data-zero="${t.id}">0</button></div>
      <div class="sous-total" data-st="${t.id}"></div>
    </div>`).join('') : `<p class="vide">Aucune marchandise ne t'est proposée pour l'instant. Vois avec Lalorian.</p>`;
}

function dessinerMode() {
  $$('#choix-mode .choix').forEach(b => b.classList.toggle('actif', b.dataset.mode === mode));
  $('#txt-retrait').textContent = `Tu viens la chercher : ${V.lieuRetrait}`;
  $('#txt-livraison').textContent = `On te l'apporte : +${fmt(V.majoration)} % sur le total`;
  const liv = mode === 'livraison';
  $('#bloc-lieu').classList.toggle('cache', !liv);
  const ct = typeCmd === 'contrat';
  $$('#choix-type .choix').forEach(b => b.classList.toggle('actif', b.dataset.type === typeCmd));
  $('#bloc-contrat').classList.toggle('cache', !ct);
  $('#lbl-date').textContent = ct ? 'À partir du' : liv ? 'Jour de livraison' : 'Jour du retrait';
  $('#lbl-heure').textContent = liv ? 'Heure de livraison' : 'Heure du retrait';
  $('#commander').textContent = ct ? 'Proposer le contrat' : 'Passer commande';
  $('#txt-envoi').textContent = ct ? "Lalorian accepte le contrat une fois. Ensuite, la commande revient toute seule à chaque échéance : tu n'as plus rien à refaire." : "Lalorian reçoit ta commande et l'accepte. Tu suis son état juste en dessous.";
}

function chiffre() { return chiffrerCommande(lignes, V.prix, mode, V.majoration); }

function majTotal() {
  if (!V) return;
  for (const t of proposes()) {
    const p = V.prix[t.id], q = lignes[t.id];
    $(`[data-prix="${t.id}"]`).textContent = `${fmt(p)} ${MONNAIE} l'unité`;
    $(`[data-st="${t.id}"]`).innerHTML = q ? `${fmt(q)} × ${fmt(p)} = <b>${argent(q * p)}</b>` : '';
    $(`.carte-charbon[data-type="${t.id}"]`).classList.toggle('active', q > 0);
    const i = $(`[data-qte="${t.id}"]`); if (i && Number(i.value) !== q && document.activeElement !== i) i.value = q;
  }
  const c = chiffre(), n = totalPieces(lignes);
  $('#r-sous').textContent = argent(c.sousTotal);
  $('#r-ligne-maj').classList.toggle('cache', mode !== 'livraison');
  $('#r-maj').textContent = `+ ${argent(c.majoration)} (${fmt(V.majoration)} %)`;
  $('#r-total').textContent = fmt(c.total);
  $('#r-detail').textContent = n ? `${detailLignes(lignes)}${mode === 'livraison' ? ', livré' : ', à emporter'}${typeCmd === 'contrat' ? ` — ${resumeContrat({ frequence: Number($('#c-freq').value), jour: Number($('#c-jour').value), heure: $('#c-heure').value || '?' })}, à chaque fois` : ''}.` : 'Aucune marchandise choisie.';
  $('#commander').disabled = envoi || !n || !$('#c-heure').value || (mode === 'livraison' && !$('#c-lieu').value.trim());
}

function dessinerContrats() {
  const l = V.contrats;
  $('#mes-contrats').innerHTML = l.length ? `<table class="tableau"><thead><tr><th>Quand</th><th>Commande</th><th>Mode</th><th class="n">À chaque fois</th><th>État</th><th></th></tr></thead><tbody>${l.map(k => `
    <tr><td>${esc(resumeContrat(k))}<br><small class="note">depuis le ${fmtCourt(k.debut)}</small></td>
    <td>${esc(detailLignes(k.lignes))}</td><td>${k.mode === 'livraison' ? `Livraison<br><small class="note">${esc(k.lieu)}</small>` : 'À emporter'}</td>
    <td class="n or">${argent(k.total)}</td>
    <td><span class="statut ${{ propose: 'attente', actif: 'paye', refuse: 'refuse', termine: 'refuse' }[k.statut]}">${STATUTS_CONTRAT[k.statut]}</span>${k.motif ? `<br><small class="note">${esc(k.motif)}</small>` : ''}</td>
    <td class="n">${['propose', 'actif'].includes(k.statut) ? `<button class="lien" data-fin-contrat="${k.id}">arrêter</button>` : ''}</td></tr>`).join('')}</tbody></table>` : `<p class="vide">Aucun contrat. Choisis « Contrat régulier » plus haut pour ne plus avoir à refaire ta commande.</p>`;
}

function dessinerCommandes() {
  const l = [...V.commandes, ...deroulerContrats(V.contrats, V.statuts, Date.now())].sort((a, b) => b.date - a.date || b.ts - a.ts);
  $('#mes-commandes').innerHTML = l.length ? `<table class="tableau"><thead><tr><th>Pour le</th><th>Commande</th><th>Mode</th><th class="n">Total</th><th>État</th><th></th></tr></thead><tbody>${l.map(c => `
    <tr><td>${fmtCourt(c.date)}<br><small class="note">à ${esc(c.heure)}</small></td>
    <td>${esc(detailLignes(c.lignes))}${c.contrat ? ' <span class="statut valide">contrat</span>' : ''}${c.note ? `<br><small class="note">« ${esc(c.note)} »</small>` : ''}</td>
    <td>${c.mode === 'livraison' ? `Livraison<br><small class="note">${esc(c.lieu)}</small>` : 'À emporter'}</td>
    <td class="n or">${argent(c.total)}</td>
    <td><span class="statut ${BADGE[c.statut] || 'attente'}">${STATUTS_COMMANDE[c.statut] || c.statut}</span>${c.motif ? `<br><small class="note">${esc(c.motif)}</small>` : ''}</td>
    <td class="n">${c.statut === 'attente' || (c.contrat && c.statut === 'acceptee') ? `<button class="lien" data-annuler-cmd="${c.id}">${c.contrat ? 'sauter cette fois' : 'annuler'}</button>` : ''}</td></tr>`).join('')}</tbody></table>` : `<p class="vide">Tu n'as pas encore passé de commande.</p>`;
}

async function commander() {
  if (envoi) return;
  envoi = true; majTotal();
  const data = { lignes: { ...lignes }, mode, date: dateVersTs($('#c-date').value), heure: $('#c-heure').value, lieu: $('#c-lieu').value.trim(), note: $('#c-note').value.trim(), jour: Number($('#c-jour').value), frequence: Number($('#c-freq').value) };
  const ct = typeCmd === 'contrat';
  try {
    const r = await api('ecrire', { type: ct ? 'contrat' : 'commande', data, ...ID });
    toast(ct ? `Contrat proposé : ${argent(r.evt.data.total)} ${resumeContrat(r.evt.data)}.` : `Commande envoyée : ${argent(r.evt.data.total)}.`);
    Object.assign(lignes, lignesVides()); $('#c-note').value = '';
    await recharger();
    $(ct ? '#p-mes-contrats' : '#p-mes-commandes').scrollIntoView({ behavior: 'smooth' });
  } catch (e) { toast(e.message, 'err'); }
  envoi = false; majTotal();
}

function brancher() {
  $('#form-connexion').addEventListener('submit', async e => {
    e.preventDefault();
    try { await connecter(normNom($('#c-nom').value), $('#c-code').value); } catch (err) { toast(err.message, 'err'); }
  });
  $('#deconnexion').addEventListener('click', deconnecter);
  $('#btn-reinit').addEventListener('click', () => { demoReinitialiser(); sessionStorage.removeItem('braises_client'); location.reload(); });
  $('#charbons').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset;
    if (d.moins) lignes[d.moins] = Math.max(0, lignes[d.moins] - 1);
    if (d.plus) lignes[d.plus] = entier(lignes[d.plus] + 1);
    if (d.ajout) lignes[d.ajout] = entier(lignes[d.ajout] + Number(d.n));
    if (d.zero) lignes[d.zero] = 0;
    majTotal();
  });
  $('#charbons').addEventListener('input', e => { const id = e.target.dataset.qte; if (id) { lignes[id] = entier(e.target.value); majTotal(); } });
  $('#choix-mode').addEventListener('click', e => { const b = e.target.closest('[data-mode]'); if (b) { mode = b.dataset.mode; dessinerMode(); majTotal(); } });
  $('#choix-type').addEventListener('click', e => { const b = e.target.closest('[data-type]'); if (b) { typeCmd = b.dataset.type; dessinerMode(); majTotal(); } });
  ['#c-heure', '#c-lieu', '#c-date', '#c-jour', '#c-freq'].forEach(s => $(s).addEventListener('input', majTotal));
  $('#mes-contrats').addEventListener('click', async e => {
    const b = e.target.closest('[data-fin-contrat]'); if (!b) return;
    if (!confirm('Arrêter ce contrat ? Les prochaines commandes ne seront plus créées.')) return;
    try { await api('ecrire', { type: 'contrat_fin', data: { ref: b.dataset.finContrat }, ...ID }); toast('Contrat arrêté.'); await recharger(); }
    catch (err) { toast(err.message, 'err'); }
  });
  $('#commander').addEventListener('click', commander);
  $('#mes-commandes').addEventListener('click', async e => {
    const b = e.target.closest('[data-annuler-cmd]'); if (!b) return;
    if (!confirm(b.textContent.includes('sauter') ? 'Sauter cette échéance ? Le contrat continue pour les suivantes.' : 'Annuler cette commande ?')) return;
    try { await api('ecrire', { type: 'commande_annulee', data: { ref: b.dataset.annulerCmd }, ...ID }); toast('Commande annulée.'); await recharger(); }
    catch (err) { toast(err.message, 'err'); }
  });
}

function init() {
  allumerBraises($('#braises'));
  if (DEMO) $('#bandeau-demo').classList.remove('cache');
  brancher();
  $('#c-date').value = aujourdhui();
  $('#c-jour').value = String(((new Date().getDay() + 6) % 7) + 1);
  try { $('#c-nom').value = localStorage.getItem('braises_client_nom') || ''; } catch (e) { /* vide */ }
  let garde = null;
  try { garde = JSON.parse(sessionStorage.getItem('braises_client')); } catch (e) { /* vide */ }
  if (garde && garde.client) connecter(garde.client, garde.code).catch(() => sessionStorage.removeItem('braises_client'));
  // Actualise toute seule toutes les 2 minutes pour voir l'état des commandes.
  setInterval(() => { if (ID.client && !envoi && !document.hidden && !document.activeElement?.matches('input, textarea, select')) recharger(); }, 120000);
}
init();
