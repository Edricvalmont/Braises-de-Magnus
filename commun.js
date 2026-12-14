'use strict';
/* =====================================================================
   LES BRAISES DE MAGNUS — code commun (employés + Lalorian)
   ===================================================================== */

// ---------- CONFIGURATION ----------
// Colle ici l'URL du serveur Google Apps Script (se termine par /exec).
// Laisse vide pour le mode démo : les données restent dans le navigateur.
const SERVEUR_URL = 'https://script.google.com/macros/s/AKfycby1An3JAbMe1max0ty4ECzovdZZsUH-yJZ4l8hQobAqAc7g9rhdtKSA-kuwXABDtXvZ/exec';

const MONNAIE = 'septims';

const IMG = {
  charbon:  'https://images.uesp.net/b/b2/SR-icon-misc-Charcoal.png',
  charbon2: 'https://images.uesp.net/3/3c/SR-icon-misc-Charcoal2.png',
  or:       'https://images.uesp.net/5/52/SR-item-Gold-heads.png',
};

// Les 4 charbons. "filtre" teinte l'image pour les distinguer.
const TYPES = [
  { id: 'pauvre',    nom: 'Charbon pauvre',       court: 'Pauvre',    img: IMG.charbon2, filtre: 'grayscale(.7) brightness(.75)' },
  { id: 'classique', nom: 'Charbon classique',    court: 'Classique', img: IMG.charbon,  filtre: 'none' },
  { id: 'briquette', nom: 'Briquette de charbon', court: 'Briquette', img: IMG.charbon2, filtre: 'sepia(.55) saturate(1.4) brightness(1.05)' },
  { id: 'coke',      nom: 'Coke',                 court: 'Coke',      img: IMG.charbon,  filtre: 'grayscale(1) brightness(1.45) contrast(1.15)' },
];

// Valeurs de départ. Lalorian les change dans « Réglages » (pas besoin de toucher au code).
const REGLAGES_DEFAUT = {
  tarifs: {
    pauvre:    { achat: 2,  vente: 4 },
    classique: { achat: 4,  vente: 8 },
    briquette: { achat: 6,  vente: 12 },
    coke:      { achat: 10, vente: 20 },
  },
  jourPaie: 'Chaque Fredas, au soir',
  lieuPaie: 'Au comptoir des Braises',
  lieux: ['Entrepôt des Braises'],
  majoration: 15,                       // % ajouté au total quand le client se fait livrer
  lieuRetrait: 'Entrepôt des Braises',  // où le client vient chercher sa commande
};

// Ce que l'on peut lire sans mot de passe (même règle que serveur.gs) :
// la liste des employés et les réglages utiles à leur page…
function lecturePublique(evts) {
  return evts.filter(e => ['reglages', 'employe', 'employe_retire'].includes(e.type)).map(e => {
    if (e.type !== 'reglages') return e;
    const d = e.data || {}, t = {};
    if (d.tarifs) for (const ty of TYPES) if (d.tarifs[ty.id] && d.tarifs[ty.id].achat !== undefined) t[ty.id] = { achat: d.tarifs[ty.id].achat };
    return { id: e.id, ts: e.ts, type: e.type, data: { tarifs: t, jourPaie: d.jourPaie, lieuPaie: d.lieuPaie, lieux: d.lieux } };
  });
}
// …et, pour un employé, uniquement ce qui le concerne.
function lectureEmploye(evts, nom) {
  const k = cle(nom), ids = new Set();
  for (const e of evts) if (['apport', 'paie', 'note'].includes(e.type) && cle((e.data || {}).employe) === k) ids.add(e.id);
  for (const e of evts) if (['apport_valide', 'apport_refuse'].includes(e.type) && ids.has((e.data || {}).ref)) ids.add(e.id);
  return evts.filter(e => ids.has(e.id) || (e.type === 'annuler' && ids.has((e.data || {}).ref)));
}

// ---------- OUTILS ----------
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const DEMO = !SERVEUR_URL;

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function fmt(n) { return (Number(n) || 0).toLocaleString('fr-FR', { maximumFractionDigits: 2 }); }
// Prix à l'unité : accepte les centièmes (0,4 ou 0.65).
function prix(v) { const n = Number(String(v ?? '').replace(',', '.')); return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0; }
// Les sommes à payer ou encaisser sont arrondies au septim le plus proche.
function arrondi(n) { return Math.round(Number(n) || 0); }
function argent(n) { return `${fmt(n)} ${MONNAIE}`; }
function fmtDate(ts) { return new Date(ts).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }); }
function fmtCourt(ts) { return new Date(ts).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' }); }
function fmtHeure(ts) { return new Date(ts).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); }
function aujourdhui() { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); }
function dateVersTs(iso) { const [y, m, j] = String(iso).split('-').map(Number); return y ? new Date(y, m - 1, j, 12).getTime() : Date.now(); }
function normNom(s) { return String(s || '').trim().replace(/\s+/g, ' ').slice(0, 40); }
function cle(s) { return normNom(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
function entier(v) { const n = Math.floor(Number(v)); return Number.isFinite(n) && n > 0 ? Math.min(n, 100000) : 0; }
function lignesVides() { return Object.fromEntries(TYPES.map(t => [t.id, 0])); }
function totalPieces(l) { return TYPES.reduce((s, t) => s + (Number(l?.[t.id]) || 0), 0); }
function montantAchat(l, reg) { return arrondi(TYPES.reduce((s, t) => s + (Number(l?.[t.id]) || 0) * (Number(reg.tarifs[t.id]?.achat) || 0), 0)); }
function detailLignes(l) {
  const p = TYPES.filter(t => l?.[t.id] > 0).map(t => `${fmt(l[t.id])} ${t.nom.toLowerCase()}`);
  return p.length ? p.join(', ') : '—';
}
function typeDe(id) { return TYPES.find(t => t.id === id); }
function imgType(t, cls = '') { return `<img class="${cls}" src="${t.img}" alt="" style="filter:${t.filtre}" loading="lazy">`; }
function debutSemaine(ts) { const d = new Date(ts); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.getTime(); }

function toast(msg, genre = 'ok') {
  let z = $('#toasts');
  if (!z) { z = document.createElement('div'); z.id = 'toasts'; document.body.appendChild(z); }
  const t = document.createElement('div');
  t.className = `toast ${genre}`; t.textContent = msg; z.appendChild(t);
  setTimeout(() => t.classList.add('part'), 3800);
  setTimeout(() => t.remove(), 4400);
}

// ---------- ACCÈS AUX DONNÉES ----------
async function api(action, charge = {}) {
  if (DEMO) return demoApi(action, charge);
  let r;
  try {
    r = await fetch(SERVEUR_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action, ...charge }) });
  } catch (e) { throw new Error('Serveur injoignable. Réessaie dans un instant.'); }
  let j;
  try { j = await r.json(); } catch (e) { throw new Error('Réponse illisible du serveur. Vérifie le déploiement Apps Script.'); }
  if (!j.ok) throw new Error(j.err || 'Erreur du serveur');
  return j;
}

// Mode démo : même fonctionnement que le serveur, stocké dans le navigateur.
const CLE_DEMO = 'braises_demo_v1';
function demoCharger() {
  try { const v = JSON.parse(localStorage.getItem(CLE_DEMO)); if (Array.isArray(v)) return v; } catch (e) { /* vide */ }
  const v = demoGraines(); demoSauver(v); return v;
}
function demoSauver(v) { try { localStorage.setItem(CLE_DEMO, JSON.stringify(v)); } catch (e) { /* vide */ } }
function demoApi(action, p) {
  const evts = demoCharger();
  const patron = p.mdp === 'demo';
  if (action === 'connexion') { if (!patron) throw new Error('Mot de passe incorrect (démo : demo)'); return { ok: true }; }
  if (action === 'lire') return { ok: true, evts: patron ? evts : lecturePublique(evts) };
  if (action === 'employe_lire') return { ok: true, evts: normNom(p.nom) ? lectureEmploye(evts, p.nom) : [] };
  const nouvel = (type, data) => { const e = { id: Math.random().toString(36).slice(2, 10), ts: Date.now(), type, data }; evts.push(e); demoSauver(evts); return { ok: true, evt: e }; };
  if (action === 'client_connexion' || action === 'client_lire' || (action === 'ecrire' && ['commande', 'commande_annulee', 'contrat', 'contrat_fin'].includes(p.type))) {
    const S = calculer(evts), c = S.clients[cle(p.client)];
    if (!c || !c.actif || !c.code || c.code !== String(p.code || '')) throw new Error('Nom ou code incorrect (démo : Taverne du Givre / givre)');
    if (action === 'client_connexion') return { ok: true };
    if (action === 'client_lire') return { ok: true, ...vueClient(S, c) };
    if (p.type === 'commande') return nouvel('commande', preparerCommande(S, c, p.data || {}));
    if (p.type === 'contrat') return nouvel('contrat', preparerContrat(S, c, p.data || {}));
    if (p.type === 'contrat_fin') {
      const k = S.contrats.find(x => x.id === (p.data || {}).ref);
      if (!k || cle(k.client) !== cle(c.nom) || !['propose', 'actif'].includes(k.statut)) throw new Error('Ce contrat est déjà arrêté.');
      return nouvel('contrat_fin', { ref: k.id, par: 'client' });
    }
    const cmd = S.commandes.find(x => x.id === (p.data || {}).ref);
    if (!cmd || cle(cmd.client) !== cle(c.nom) || !(cmd.statut === 'attente' || (cmd.contrat && cmd.statut === 'acceptee'))) throw new Error('Cette commande ne peut plus être annulée.');
    return nouvel('commande_annulee', { ref: cmd.id, client: c.nom });
  }
  if (action === 'ecrire') {
    if (p.type !== 'apport' && !patron) throw new Error('Réservé à Lalorian');
    const e = { id: Math.random().toString(36).slice(2, 10), ts: Date.now(), type: p.type, data: p.data || {} };
    evts.push(e); demoSauver(evts); return { ok: true, evt: e };
  }
  throw new Error('Action inconnue');
}
function demoReinitialiser() { localStorage.removeItem(CLE_DEMO); }
function demoGraines() {
  const J = 86400000, n = Date.now();
  let k = 0;
  const e = (jours, type, data) => ({ id: 'demo' + (++k), ts: n - jours * J, type, data });
  return [
    e(20, 'employe', { nom: 'Ulfgar', poste: 'Charbonnier' }),
    e(20, 'employe', { nom: 'Sigrun', poste: 'Charbonnière' }),
    e(14, 'employe', { nom: 'Torvar', poste: 'Bûcheron' }),
    e(19, 'mouvement', { libelle: 'Fonds de départ', montant: 500 }),
    e(12, 'apport', { employe: 'Ulfgar', lignes: { pauvre: 20, classique: 30, briquette: 0, coke: 0 }, lieu: 'Entrepôt des Braises', date: n - 12 * J }),
    e(11, 'apport_valide', { ref: 'demo5', lignes: { pauvre: 20, classique: 30, briquette: 0, coke: 0 }, montant: 160 }),
    e(10, 'apport', { employe: 'Sigrun', lignes: { pauvre: 0, classique: 15, briquette: 10, coke: 4 }, lieu: 'Entrepôt des Braises', date: n - 10 * J }),
    e(10, 'apport_valide', { ref: 'demo7', lignes: { pauvre: 0, classique: 15, briquette: 10, coke: 4 }, montant: 160 }),
    e(8, 'paie', { employe: 'Ulfgar', montant: 160, refs: ['demo5'] }),
    e(8, 'paie', { employe: 'Sigrun', montant: 160, refs: ['demo7'] }),
    e(6, 'vente', { client: 'Forge de Fortdhiver', lignes: { pauvre: 10, classique: 25, briquette: 5, coke: 2 }, prix: { pauvre: 4, classique: 8, briquette: 12, coke: 20 }, total: 340 }),
    e(4, 'apport', { employe: 'Torvar', lignes: { pauvre: 40, classique: 0, briquette: 0, coke: 0 }, lieu: 'Entrepôt des Braises', date: n - 4 * J }),
    e(3, 'apport_valide', { ref: 'demo12', lignes: { pauvre: 40, classique: 0, briquette: 0, coke: 0 }, montant: 80 }),
    e(2, 'vente', { client: 'Taverne du Givre', lignes: { pauvre: 30, classique: 0, briquette: 0, coke: 0 }, prix: { pauvre: 4, classique: 8, briquette: 12, coke: 20 }, total: 120 }),
    e(1, 'mouvement', { libelle: 'Réparation de la meule', montant: -45 }),
    e(0.3, 'apport', { employe: 'Ulfgar', lignes: { pauvre: 0, classique: 25, briquette: 8, coke: 0 }, lieu: 'Entrepôt des Braises', date: n }),
    e(0.1, 'apport', { employe: 'Sigrun', lignes: { pauvre: 5, classique: 0, briquette: 0, coke: 6 }, lieu: 'Entrepôt des Braises', date: n }),
    e(5, 'client', { nom: 'Taverne du Givre', code: 'givre', tarifs: { pauvre: 3.5, classique: 7, briquette: 0, coke: 0 } }),
    e(5, 'client', { nom: 'Forge de Fortdhiver', code: 'forge', tarifs: { pauvre: 4, classique: 7.5, briquette: 11, coke: 18 } }),
    e(0.5, 'commande', { client: 'Forge de Fortdhiver', lignes: { pauvre: 0, classique: 20, briquette: 5, coke: 2 }, prix: { pauvre: 4, classique: 7.5, briquette: 11, coke: 18 }, mode: 'livraison', date: n + J, heure: '10:00', lieu: 'Forge de Fortdhiver, place du marché', note: 'Déposer près du soufflet', sousTotal: 241, majoration: 36.15, total: 277 }),
    e(3, 'contrat', { client: 'Taverne du Givre', lignes: { pauvre: 20, classique: 5, briquette: 0, coke: 0 }, prix: { pauvre: 3.5, classique: 7, briquette: 0, coke: 0 }, mode: 'emporter', heure: '09:00', lieu: '', note: '', sousTotal: 105, majoration: 0, total: 105, jour: 2, frequence: 1, debut: n - 3 * J }),
    e(1, 'note', { employe: 'Ulfgar', texte: 'Ta paie est dans le tonneau, derrière le four.' }),
  ];
}

// ---------- CLIENTS ET COMMANDES ----------
// Prix à l'unité pour un client : sa grille, ou le prix de vente normal si rien n'est indiqué. 0 = non proposé.
function prixPourClient(S, c) {
  const p = {};
  for (const t of TYPES) {
    const v = c && c.tarifs ? c.tarifs[t.id] : undefined;
    p[t.id] = v === undefined || v === null || v === '' ? Number(S.reglages.tarifs[t.id].vente) || 0 : Number(v) || 0;
  }
  return p;
}
function chiffrerCommande(lignes, prixU, mode, maj) {
  const sous = Math.round(TYPES.reduce((s, t) => s + (Number(lignes[t.id]) || 0) * (Number(prixU[t.id]) || 0), 0) * 100) / 100;
  const m = mode === 'livraison' ? Math.round(sous * (Number(maj) || 0)) / 100 : 0;
  return { sousTotal: sous, majoration: m, total: arrondi(sous + m) };
}
// Prépare une commande envoyée par un client (même calcul que le serveur).
function preparerCommande(S, c, d) {
  const prixU = prixPourClient(S, c), lignes = lignesVides();
  for (const t of TYPES) lignes[t.id] = prixU[t.id] > 0 ? entier(d.lignes && d.lignes[t.id]) : 0;
  if (!totalPieces(lignes)) throw new Error('Choisis au moins une marchandise.');
  const mode = d.mode === 'livraison' ? 'livraison' : 'emporter';
  const heure = /^\d{2}:\d{2}$/.test(d.heure || '') ? d.heure : '';
  if (!heure) throw new Error("Indique l'heure souhaitée.");
  const lieu = String(d.lieu || '').trim().slice(0, 120);
  if (mode === 'livraison' && !lieu) throw new Error('Indique où te livrer.');
  return { client: c.nom, lignes, prix: prixU, mode, date: Number(d.date) || Date.now(), heure, lieu: mode === 'livraison' ? lieu : '', note: String(d.note || '').trim().slice(0, 200), ...chiffrerCommande(lignes, prixU, mode, S.reglages.majoration) };
}
// Ce qu'un client a le droit de voir : ses prix et ses commandes.
function vueClient(S, c) {
  return {
    client: { nom: c.nom }, prix: prixPourClient(S, c), majoration: S.reglages.majoration, lieuRetrait: S.reglages.lieuRetrait,
    contrats: S.contrats.filter(x => cle(x.client) === cle(c.nom)),
    statuts: Object.fromEntries(Object.entries(S.statutsContrats).filter(([r]) => S.contrats.some(x => cle(x.client) === cle(c.nom) && r.startsWith(x.id + '@')))),
    commandes: S.commandes.filter(x => !x.contrat && cle(x.client) === cle(c.nom)).map(x => ({ id: x.id, ts: x.ts, lignes: x.lignes, prix: x.prix, mode: x.mode, date: x.date, heure: x.heure, lieu: x.lieu, note: x.note, sousTotal: x.sousTotal, majoration: x.majoration, total: x.total, statut: x.statut, motif: x.motif || '' })),
  };
}
// ---------- CONTRATS (commandes qui reviennent toutes seules) ----------
const JOURS = ['', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const FREQUENCES = { 1: 'chaque semaine', 2: 'toutes les 2 semaines', 4: 'toutes les 4 semaines' };
const STATUTS_CONTRAT = { propose: 'Proposé', actif: 'Actif', refuse: 'Refusé', termine: 'Arrêté' };
const JOUR_MS = 86400000, AVANCE_JOURS = 7;   // les échéances apparaissent 7 jours à l'avance
function midi(ts) { const d = new Date(ts); d.setHours(12, 0, 0, 0); return d.getTime(); }
function resumeContrat(c) { return `${FREQUENCES[c.frequence] || 'chaque semaine'}, le ${JOURS[c.jour] || '?'} à ${c.heure}`; }
// Crée les commandes d'un contrat actif, de son début jusqu'à 7 jours à l'avance.
// statuts[ref] = dernier changement d'état d'une échéance (acceptée par défaut).
function deroulerContrats(contrats, statuts, maintenant) {
  const out = [];
  for (const c of contrats) {
    if (!(c.statut === 'actif' || (c.statut === 'termine' && c.actifDepuis))) continue;
    let d = midi(Math.max(c.debut || 0, c.actifDepuis || 0));
    const iso = x => ((new Date(x).getDay() + 6) % 7) + 1;
    let n = 0; while (iso(d) !== c.jour && n++ < 7) d += JOUR_MS;
    const limite = Math.min(c.fin ? midi(c.fin) : Infinity, midi(maintenant) + AVANCE_JOURS * JOUR_MS);
    for (let k = 0; d <= limite && k < 400; k++, d = midi(d + 7 * c.frequence * JOUR_MS)) {
      const j = new Date(d), ref = `${c.id}@${j.getFullYear()}-${String(j.getMonth() + 1).padStart(2, '0')}-${String(j.getDate()).padStart(2, '0')}`;
      const st = statuts[ref] || {};
      out.push({ id: ref, ts: d, client: c.client, lignes: c.lignes, prix: c.prix, mode: c.mode, date: d, heure: c.heure, lieu: c.lieu, note: c.note,
        sousTotal: c.sousTotal, majoration: c.majoration, total: c.total, statut: st.statut || 'acceptee', motif: st.motif || '', statutTs: st.ts, statutId: st.id, contrat: c.id });
    }
  }
  return out;
}
function preparerContrat(S, c, d) {
  const base = preparerCommande(S, c, d);
  const jour = Math.floor(Number(d.jour)); if (!(jour >= 1 && jour <= 7)) throw new Error('Choisis le jour de la semaine.');
  const frequence = [1, 2, 4].includes(Number(d.frequence)) ? Number(d.frequence) : 1;
  return { ...base, jour, frequence, debut: Number(d.date) || Date.now() };
}

const STATUTS_COMMANDE = { attente: 'En attente', acceptee: 'Acceptée', refusee: 'Refusée', terminee: 'Terminée', annulee: 'Annulée' };

// ---------- CALCULS (Lalorian n'a rien à calculer) ----------
function calculer(evts) {
  const annules = new Set(evts.filter(e => e.type === 'annuler').map(e => e.data.ref));
  const S = {
    reglages: JSON.parse(JSON.stringify(REGLAGES_DEFAUT)),
    employes: {}, apports: [], ventes: [], paies: [], mouvements: [], ajustements: [],
    clients: {}, commandes: [], notes: [], contrats: [], statutsContrats: {},
    stock: lignesVides(), caisse: 0,
  };
  const parId = {};
  const emp = nom => {
    const c = cle(nom);
    if (!S.employes[c]) S.employes[c] = { nom: normNom(nom), poste: '', actif: false, connu: false, attente: 0, du: 0, paye: 0, pieces: 0, nbApports: 0, dernier: 0 };
    return S.employes[c];
  };
  const tries = [...evts].sort((a, b) => a.ts - b.ts);
  for (const e of tries) {
    if (annules.has(e.id)) continue;
    const d = e.data || {};
    switch (e.type) {
      case 'reglages':
        if (d.tarifs) for (const t of TYPES) if (d.tarifs[t.id]) S.reglages.tarifs[t.id] = { ...S.reglages.tarifs[t.id], ...d.tarifs[t.id] };
        for (const k of ['jourPaie', 'lieuPaie']) if (typeof d[k] === 'string') S.reglages[k] = d[k];
        if (Array.isArray(d.lieux) && d.lieux.length) S.reglages.lieux = d.lieux;
        if (typeof d.lieuRetrait === 'string' && d.lieuRetrait) S.reglages.lieuRetrait = d.lieuRetrait;
        if (d.majoration !== undefined && Number.isFinite(Number(d.majoration))) S.reglages.majoration = Math.max(0, Number(d.majoration));
        break;
      case 'client': {
        const k = cle(d.nom); const ancien = S.clients[k] || { nbCommandes: 0, depense: 0, depuis: e.ts };
        S.clients[k] = { ...ancien, nom: normNom(d.nom), code: d.code !== undefined ? String(d.code) : ancien.code, tarifs: d.tarifs || ancien.tarifs || {}, actif: true };
        break;
      }
      case 'client_retire': { const c = S.clients[cle(d.nom)]; if (c) c.actif = false; break; }
      case 'commande': {
        const c = { id: e.id, ts: e.ts, client: normNom(d.client), lignes: { ...lignesVides(), ...d.lignes }, prix: d.prix || {}, mode: d.mode === 'livraison' ? 'livraison' : 'emporter', date: Number(d.date) || e.ts, heure: d.heure || '', lieu: d.lieu || '', note: d.note || '', sousTotal: Number(d.sousTotal) || 0, majoration: Number(d.majoration) || 0, total: Number(d.total) || 0, statut: 'attente' };
        parId[e.id] = c; S.commandes.push(c);
        break;
      }
      case 'commande_statut': {
        const c = parId[d.ref];
        if (c && c.lignes) { c.statut = d.statut; c.motif = d.motif || ''; c.statutTs = e.ts; c.statutId = e.id; }
        else if (String(d.ref).includes('@')) S.statutsContrats[d.ref] = { statut: d.statut, motif: d.motif || '', ts: e.ts, id: e.id };
        break;
      }
      case 'commande_annulee': {
        const c = parId[d.ref];
        if (c && c.lignes && c.statut === 'attente') { c.statut = 'annulee'; c.statutTs = e.ts; }
        else if (String(d.ref).includes('@') && !['terminee', 'refusee'].includes((S.statutsContrats[d.ref] || {}).statut)) S.statutsContrats[d.ref] = { statut: 'annulee', motif: 'Annulée par le client', ts: e.ts, id: e.id };
        break;
      }
      case 'contrat': {
        const k = { id: e.id, ts: e.ts, client: normNom(d.client), lignes: { ...lignesVides(), ...d.lignes }, prix: d.prix || {}, mode: d.mode === 'livraison' ? 'livraison' : 'emporter', heure: d.heure || '', lieu: d.lieu || '', note: d.note || '',
          sousTotal: Number(d.sousTotal) || 0, majoration: Number(d.majoration) || 0, total: Number(d.total) || 0, jour: Number(d.jour) || 1, frequence: Number(d.frequence) || 1, debut: Number(d.debut) || e.ts, statut: 'propose' };
        parId[e.id] = k; S.contrats.push(k);
        break;
      }
      case 'contrat_statut': { const k = parId[d.ref]; if (k && k.jour && k.statut === 'propose') { k.statut = d.statut === 'actif' ? 'actif' : 'refuse'; k.motif = d.motif || ''; if (k.statut === 'actif') k.actifDepuis = e.ts; k.statutId = e.id; } break; }
      case 'contrat_fin': { const k = parId[d.ref]; if (k && k.jour && ['propose', 'actif'].includes(k.statut)) { k.statut = k.actifDepuis ? 'termine' : 'refuse'; k.fin = e.ts; k.finId = e.id; k.par = d.par || ''; } break; }
      case 'note': S.notes.push({ id: e.id, ts: e.ts, employe: normNom(d.employe), texte: d.texte || '' }); break;
      case 'employe': { const x = emp(d.nom); x.nom = normNom(d.nom); x.poste = d.poste || x.poste; x.actif = true; x.connu = true; x.depuis = x.depuis || e.ts; break; }
      case 'employe_retire': { const x = emp(d.nom); x.actif = false; break; }
      case 'apport': {
        const a = { id: e.id, ts: e.ts, date: d.date || e.ts, employe: normNom(d.employe), lignes: { ...lignesVides(), ...d.lignes }, lieu: d.lieu || '', note: d.note || '', statut: 'attente', montant: 0, paie: null };
        parId[e.id] = a; S.apports.push(a); emp(a.employe);
        break;
      }
      case 'apport_valide': { const a = parId[d.ref]; if (a && a.statut === 'attente') { a.statut = 'valide'; if (d.lignes) a.lignes = { ...lignesVides(), ...d.lignes }; a.montant = Number(d.montant) || 0; a.valideLe = e.ts; a.valId = e.id; } break; }
      case 'apport_refuse': { const a = parId[d.ref]; if (a && a.statut === 'attente') { a.statut = 'refuse'; a.motif = d.motif || ''; a.refId = e.id; } break; }
      case 'paie': {
        const p = { id: e.id, ts: e.ts, employe: normNom(d.employe), montant: Number(d.montant) || 0, refs: d.refs || [] };
        S.paies.push(p);
        for (const r of p.refs) if (parId[r]) parId[r].paie = p;
        break;
      }
      case 'vente': S.ventes.push({ id: e.id, ts: e.ts, client: d.client || '', lignes: { ...lignesVides(), ...d.lignes }, prix: d.prix || {}, total: Number(d.total) || 0 }); break;
      case 'mouvement': S.mouvements.push({ id: e.id, ts: e.ts, libelle: d.libelle || '', montant: Number(d.montant) || 0 }); break;
      case 'ajustement': S.ajustements.push({ id: e.id, ts: e.ts, type: d.type, delta: Number(d.delta) || 0, motif: d.motif || '' }); break;
    }
  }
  // Annuler une réception remet l'apport en attente : géré car l'événement est ignoré.
  for (const a of S.apports) {
    const x = emp(a.employe);
    if (a.statut === 'attente') x.attente += montantAchat(a.lignes, S.reglages);
    if (a.statut === 'valide') {
      for (const t of TYPES) S.stock[t.id] += Number(a.lignes[t.id]) || 0;
      x.pieces += totalPieces(a.lignes); x.nbApports++;
      if (!a.paie) x.du += a.montant;
    }
    if (a.statut !== 'refuse') x.dernier = Math.max(x.dernier, a.date || a.ts);
  }
  for (const p of S.paies) emp(p.employe).paye += p.montant;
  // Les contrats actifs créent leurs commandes tout seuls.
  S.commandes.push(...deroulerContrats(S.contrats, S.statutsContrats, Date.now()));
  // Une commande terminée (livrée ou récupérée) devient une vente : la réserve baisse, la caisse monte.
  for (const c of S.commandes) {
    if (c.statut === 'terminee') S.ventes.push({ id: c.statutId, ts: c.statutTs, client: c.client, lignes: c.lignes, prix: c.prix, total: c.total, commande: c.id, mode: c.mode });
    const cl = S.clients[cle(c.client)];
    if (cl) { cl.nbCommandes++; if (c.statut === 'terminee') cl.depense += c.total; }
  }
  S.commandes.sort((a, b) => b.ts - a.ts);
  S.notes.sort((a, b) => b.ts - a.ts);
  S.contrats.sort((a, b) => b.ts - a.ts);
  for (const v of S.ventes) for (const t of TYPES) S.stock[t.id] -= Number(v.lignes[t.id]) || 0;
  for (const j of S.ajustements) if (S.stock[j.type] !== undefined) S.stock[j.type] += j.delta;

  S.totalVentes = S.ventes.reduce((s, v) => s + v.total, 0);
  S.totalPaies = S.paies.reduce((s, p) => s + p.montant, 0);
  S.totalMouv = S.mouvements.reduce((s, m) => s + m.montant, 0);
  S.caisse = S.totalVentes - S.totalPaies + S.totalMouv;
  S.aPayer = Object.values(S.employes).reduce((s, x) => s + x.du, 0);
  S.enAttente = S.apports.filter(a => a.statut === 'attente');
  S.valeurStock = arrondi(TYPES.reduce((s, t) => s + Math.max(0, S.stock[t.id]) * (Number(S.reglages.tarifs[t.id].vente) || 0), 0));
  S.apports.sort((a, b) => b.ts - a.ts);
  return S;
}

function chercherEmploye(S, nom) { return S.employes[cle(nom)] || null; }

// Petites étincelles qui scintillent dans la bannière
function allumerBraises(conteneur, nb = 22) {
  if (!conteneur || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (let i = 0; i < nb; i++) {
    const b = document.createElement('i');
    b.className = 'braise';
    b.style.left = (Math.random() * 100) + '%';
    b.style.top = (Math.random() * 100) + '%';
    b.style.animationDelay = (-Math.random() * 6) + 's';
    b.style.animationDuration = (3 + Math.random() * 5) + 's';
    const t = 1.5 + Math.random() * 2.5; b.style.width = b.style.height = t + 'px';
    conteneur.appendChild(b);
  }
}
