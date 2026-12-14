/* =====================================================================
   LES BRAISES DE MAGNUS — serveur Google Apps Script
   À coller dans Extensions > Apps Script de la feuille Google.
   Le mot de passe de Lalorian se met dans :
   Paramètres du projet > Propriétés du script > MDP_PATRON
   ===================================================================== */

var FEUILLE = 'Journal';
var TYPES_OK = ['reglages', 'employe', 'employe_retire', 'apport', 'apport_valide', 'apport_refuse',
                'paie', 'vente', 'mouvement', 'ajustement', 'annuler',
                'client', 'client_retire', 'commande', 'commande_statut', 'commande_annulee', 'note',
                'contrat', 'contrat_statut', 'contrat_fin'];
var VENTE_DEFAUT = { pauvre: 4, classique: 8, briquette: 12, coke: 20 };  // doit suivre REGLAGES_DEFAUT de commun.js
var CHARBONS = ['pauvre', 'classique', 'briquette', 'coke'];

function doGet() {
  return rep({ ok: true, msg: 'Serveur des Braises de Magnus en marche.' });
}

function doPost(e) {
  try { return traiter(e); }
  catch (err) { return rep({ ok: false, err: 'Erreur du serveur : ' + err.message }); }
}

function traiter(e) {
  var q;
  try { q = JSON.parse(e.postData.contents); } catch (x) { return rep({ ok: false, err: 'Requête illisible' }); }
  // Mot de passe de Lalorian : au-delà de 10 erreurs en une heure, plus aucun essai n'est accepté pendant une heure.
  var essai = typeof q.mdp === 'string' && q.mdp !== '';
  if (essai && compteur('echecs_patron') >= 10) { return rep({ ok: false, err: 'Trop d\'essais de mot de passe. Réessaie dans une heure.' }); }
  var patron = essai && verifMdp(q.mdp);
  if (essai && !patron) { ajouterAuCompteur('echecs_patron', 3600); Utilities.sleep(1500); }

  if (q.action === 'connexion') {
    if (!patron) return rep({ ok: false, err: 'Mot de passe incorrect' });
    return rep({ ok: true });
  }

  // Lecture : Lalorian voit tout ; sans mot de passe, seulement les réglages utiles et la liste des employés.
  if (q.action === 'lire') {
    if (patron) return rep({ ok: true, evts: lire() });
    return rep({ ok: true, evts: lecturePublique(lire()) });
  }

  // Un employé ne reçoit que ce qui le concerne : ses apports, ses paies, ses mots.
  if (q.action === 'employe_lire') {
    var nomE = String(q.nom || '').trim();
    if (!nomE) return rep({ ok: true, evts: [] });
    return rep({ ok: true, evts: lectureEmploye(lire(), nomE) });
  }

  // ----- Espace client -----
  if (q.action === 'client_connexion' || q.action === 'client_lire' ||
      (q.action === 'ecrire' && ['commande', 'commande_annulee', 'contrat', 'contrat_fin'].indexOf(q.type) >= 0)) {
    var cleEchec = 'echecs_client_' + cle(q.client).slice(0, 60);
    if (compteur(cleEchec) >= 8) return rep({ ok: false, err: 'Trop d\'essais. Réessaie dans une heure.' });
    var E = etatClients(lire());
    var c = E.clients[cle(q.client)];
    if (!c || !c.actif || !c.code || c.code !== String(q.code || '')) { ajouterAuCompteur(cleEchec, 3600); Utilities.sleep(1500); return rep({ ok: false, err: 'Nom ou code incorrect' }); }
    if (q.action === 'client_connexion') return rep({ ok: true });
    var siens = E.contrats.filter(function (x) { return cle(x.client) === cle(c.nom); });
    if (q.action === 'client_lire') {
      var statuts = {};
      Object.keys(E.statutsContrats).forEach(function (r) { siens.forEach(function (k) { if (r.indexOf(k.id + '@') === 0) statuts[r] = E.statutsContrats[r]; }); });
      return rep({ ok: true, client: { nom: c.nom }, prix: prixClient(E, c), majoration: E.majoration, lieuRetrait: E.lieuRetrait,
        commandes: E.commandes.filter(function (x) { return cle(x.client) === cle(c.nom); }), contrats: siens, statuts: statuts });
    }
    if (q.type === 'contrat') {
      var k = preparerCommande(E, c, q.data || {});
      if (typeof k === 'string') return rep({ ok: false, err: k });
      var jour = Math.floor(Number((q.data || {}).jour));
      if (!(jour >= 1 && jour <= 7)) return rep({ ok: false, err: 'Choisis le jour de la semaine.' });
      k.jour = jour; k.frequence = [1, 2, 4].indexOf(Number(q.data.frequence)) >= 0 ? Number(q.data.frequence) : 1; k.debut = Number(q.data.date) || Date.now();
      return rep({ ok: true, evt: ajouter('contrat', k) });
    }
    if (q.type === 'contrat_fin') {
      var kf = null; siens.forEach(function (x) { if (x.id === (q.data || {}).ref) kf = x; });
      if (!kf || (kf.statut !== 'propose' && kf.statut !== 'actif')) return rep({ ok: false, err: 'Ce contrat est déjà arrêté.' });
      return rep({ ok: true, evt: ajouter('contrat_fin', { ref: kf.id, par: 'client' }) });
    }
    if (q.type === 'commande') {
      var cmd = preparerCommande(E, c, q.data || {});
      if (typeof cmd === 'string') return rep({ ok: false, err: cmd });
      return rep({ ok: true, evt: ajouter('commande', cmd) });
    }
    var ref = String((q.data || {}).ref || ''), trouve = null;
    if (ref.indexOf('@') > 0) {   // une échéance de contrat
      var idk = ref.split('@')[0], st = (E.statutsContrats[ref] || {}).statut;
      siens.forEach(function (x) { if (x.id === idk && x.statut === 'actif') trouve = x; });
      if (!trouve || st === 'terminee' || st === 'refusee' || st === 'annulee') return rep({ ok: false, err: 'Cette commande ne peut plus être annulée.' });
      return rep({ ok: true, evt: ajouter('commande_annulee', { ref: ref, client: c.nom }) });
    }
    E.commandes.forEach(function (x) { if (x.id === ref) trouve = x; });
    if (!trouve || cle(trouve.client) !== cle(c.nom) || trouve.statut !== 'attente') return rep({ ok: false, err: 'Cette commande ne peut plus être annulée.' });
    return rep({ ok: true, evt: ajouter('commande_annulee', { ref: ref, client: c.nom }) });
  }

  if (q.action === 'ecrire') {
    if (TYPES_OK.indexOf(q.type) < 0) return rep({ ok: false, err: 'Type inconnu' });
    var data = q.data || {};
    if (q.type === 'commande' || q.type === 'commande_annulee' || q.type === 'contrat') return rep({ ok: false, err: 'Réservé aux clients' });
    if (q.type === 'apport') {
      data = nettoyerApport(data);
      if (!data) return rep({ ok: false, err: 'Apport incomplet : il faut un nom et au moins un charbon.' });
      if (!patron) {   // anti-abus : 15 déclarations par nom et 60 en tout toutes les 10 minutes
        var cleNom = 'apports_' + cle(data.employe).slice(0, 60);
        if (compteur('apports') >= 60 || compteur(cleNom) >= 15) return rep({ ok: false, err: 'Trop de déclarations d\'un coup. Réessaie dans quelques minutes.' });
        ajouterAuCompteur('apports', 600); ajouterAuCompteur(cleNom, 600);
      }
    } else if (!patron) {
      return rep({ ok: false, err: 'Réservé à Lalorian' });
    }
    return rep({ ok: true, evt: ajouter(q.type, data) });
  }

  return rep({ ok: false, err: 'Action inconnue' });
}

function ajouter(type, data) {
  var verrou = LockService.getScriptLock();
  verrou.waitLock(15000);
  try {
    var ev = { id: Utilities.getUuid().slice(0, 8), ts: Date.now(), type: type, data: data };
    feuille().appendRow([ev.id, new Date(ev.ts), ev.type, JSON.stringify(ev.data), ev.ts]);
    return ev;
  } finally { verrou.releaseLock(); }
}

function cle(s) {
  return String(s || '').trim().replace(/\s+/g, ' ').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

// Relit le journal pour connaître les clients, leurs prix et l'état de leurs commandes.
function etatClients(evts) {
  var E = { clients: {}, commandes: [], contrats: [], statutsContrats: {}, majoration: 15, lieuRetrait: 'Entrepôt des Braises', vente: JSON.parse(JSON.stringify(VENTE_DEFAUT)) };
  var annules = {};
  evts.forEach(function (e) { if (e.type === 'annuler') annules[e.data.ref] = true; });
  evts.sort(function (a, b) { return a.ts - b.ts; });
  var parId = {};
  evts.forEach(function (e) {
    if (annules[e.id]) return;
    var d = e.data || {};
    if (e.type === 'reglages') {
      if (d.tarifs) CHARBONS.forEach(function (t) { if (d.tarifs[t] && d.tarifs[t].vente !== undefined) E.vente[t] = Number(d.tarifs[t].vente) || 0; });
      if (d.majoration !== undefined && isFinite(Number(d.majoration))) E.majoration = Math.max(0, Number(d.majoration));
      if (typeof d.lieuRetrait === 'string' && d.lieuRetrait) E.lieuRetrait = d.lieuRetrait;
    } else if (e.type === 'client') {
      var k = cle(d.nom), a = E.clients[k] || {};
      E.clients[k] = { nom: String(d.nom).trim(), code: d.code !== undefined ? String(d.code) : a.code, tarifs: d.tarifs || a.tarifs || {}, actif: true };
    } else if (e.type === 'client_retire') {
      if (E.clients[cle(d.nom)]) E.clients[cle(d.nom)].actif = false;
    } else if (e.type === 'commande') {
      var c = { id: e.id, ts: e.ts, client: d.client, lignes: d.lignes, prix: d.prix, mode: d.mode, date: d.date, heure: d.heure, lieu: d.lieu, note: d.note,
                sousTotal: d.sousTotal, majoration: d.majoration, total: d.total, statut: 'attente', motif: '' };
      parId[e.id] = c; E.commandes.push(c);
    } else if (e.type === 'commande_statut') {
      if (parId[d.ref] && parId[d.ref].lignes && !parId[d.ref].jour) { parId[d.ref].statut = d.statut; parId[d.ref].motif = d.motif || ''; }
      else if (String(d.ref).indexOf('@') > 0) E.statutsContrats[d.ref] = { statut: d.statut, motif: d.motif || '', ts: e.ts, id: e.id };
    } else if (e.type === 'commande_annulee') {
      if (parId[d.ref] && !parId[d.ref].jour && parId[d.ref].statut === 'attente') parId[d.ref].statut = 'annulee';
      else if (String(d.ref).indexOf('@') > 0) {
        var s0 = (E.statutsContrats[d.ref] || {}).statut;
        if (s0 !== 'terminee' && s0 !== 'refusee') E.statutsContrats[d.ref] = { statut: 'annulee', motif: 'Annulée par le client', ts: e.ts, id: e.id };
      }
    } else if (e.type === 'contrat') {
      var k = JSON.parse(JSON.stringify(d)); k.id = e.id; k.ts = e.ts; k.statut = 'propose';
      parId[e.id] = k; E.contrats.push(k);
    } else if (e.type === 'contrat_statut') {
      var k2 = parId[d.ref];
      if (k2 && k2.jour && k2.statut === 'propose') { k2.statut = d.statut === 'actif' ? 'actif' : 'refuse'; k2.motif = d.motif || ''; if (k2.statut === 'actif') k2.actifDepuis = e.ts; }
    } else if (e.type === 'contrat_fin') {
      var k3 = parId[d.ref];
      if (k3 && k3.jour && (k3.statut === 'propose' || k3.statut === 'actif')) { k3.statut = k3.actifDepuis ? 'termine' : 'refuse'; k3.fin = e.ts; }
    }
  });
  E.commandes.sort(function (a, b) { return b.ts - a.ts; });
  E.contrats.sort(function (a, b) { return b.ts - a.ts; });
  return E;
}

function prixClient(E, c) {
  var p = {};
  CHARBONS.forEach(function (t) {
    var v = c.tarifs ? c.tarifs[t] : undefined;
    p[t] = (v === undefined || v === null || v === '') ? E.vente[t] : (Number(v) || 0);
  });
  return p;
}

// Même calcul que preparerCommande() dans commun.js : le prix vient du serveur, pas du navigateur du client.
function preparerCommande(E, c, d) {
  var prixU = prixClient(E, c), lignes = {}, pieces = 0, sous = 0;
  CHARBONS.forEach(function (t) {
    var n = Math.floor(Number(d.lignes && d.lignes[t]));
    n = prixU[t] > 0 && isFinite(n) && n > 0 ? Math.min(n, 100000) : 0;
    lignes[t] = n; pieces += n; sous += n * prixU[t];
  });
  if (!pieces) return 'Choisis au moins une marchandise.';
  var mode = d.mode === 'livraison' ? 'livraison' : 'emporter';
  var heure = /^\d{2}:\d{2}$/.test(d.heure || '') ? d.heure : '';
  if (!heure) return "Indique l'heure souhaitée.";
  var lieu = String(d.lieu || '').trim().slice(0, 120);
  if (mode === 'livraison' && !lieu) return 'Indique où te livrer.';
  sous = Math.round(sous * 100) / 100;
  var maj = mode === 'livraison' ? Math.round(sous * E.majoration) / 100 : 0;
  return { client: c.nom, lignes: lignes, prix: prixU, mode: mode, date: Number(d.date) || Date.now(), heure: heure,
           lieu: mode === 'livraison' ? lieu : '', note: String(d.note || '').trim().slice(0, 200),
           sousTotal: sous, majoration: maj, total: Math.round(sous + maj) };
}

function nettoyerApport(d) {
  var nom = String(d.employe || '').trim().replace(/\s+/g, ' ').slice(0, 40);
  if (!nom) return null;
  var lignes = {}, total = 0;
  CHARBONS.forEach(function (c) {
    var n = Math.floor(Number(d.lignes && d.lignes[c]));
    n = isFinite(n) && n > 0 ? Math.min(n, 100000) : 0;
    lignes[c] = n; total += n;
  });
  if (!total) return null;
  var date = Number(d.date);
  if (!isFinite(date) || Math.abs(date - Date.now()) > 400 * 86400000) date = Date.now();
  return { employe: nom, lignes: lignes, lieu: String(d.lieu || '').slice(0, 80), date: date, note: String(d.note || '').slice(0, 200) };
}

function compteur(k) { return Number(CacheService.getScriptCache().get(k) || 0); }
function ajouterAuCompteur(k, secondes) {
  var c = CacheService.getScriptCache();
  c.put(k, String(Number(c.get(k) || 0) + 1), secondes);
}

// Sans mot de passe : la liste des employés et les réglages dont la page des employés a besoin.
function lecturePublique(evts) {
  return evts.filter(function (e) { return ['reglages', 'employe', 'employe_retire'].indexOf(e.type) >= 0; }).map(function (e) {
    if (e.type !== 'reglages') return e;
    var d = e.data || {}, t = {};
    if (d.tarifs) CHARBONS.forEach(function (c) { if (d.tarifs[c] && d.tarifs[c].achat !== undefined) t[c] = { achat: d.tarifs[c].achat }; });
    return { id: e.id, ts: e.ts, type: e.type, data: { tarifs: t, jourPaie: d.jourPaie, lieuPaie: d.lieuPaie, lieux: d.lieux } };
  });
}

// Ce qui concerne un seul employé.
function lectureEmploye(evts, nom) {
  var k = cle(nom), ids = {};
  evts.forEach(function (e) {
    var d = e.data || {};
    if ((e.type === 'apport' || e.type === 'paie' || e.type === 'note') && cle(d.employe) === k) ids[e.id] = true;
  });
  evts.forEach(function (e) {
    if ((e.type === 'apport_valide' || e.type === 'apport_refuse') && ids[(e.data || {}).ref]) ids[e.id] = true;
  });
  return evts.filter(function (e) {
    return ids[e.id] || (e.type === 'annuler' && ids[(e.data || {}).ref]);
  });
}

function verifMdp(m) {
  var vrai = PropertiesService.getScriptProperties().getProperty('MDP_PATRON');
  return !!vrai && typeof m === 'string' && m === vrai;
}

// Trouve la feuille Google des données. Si le script n'est pas attaché à une feuille,
// il en crée une (« Les Braises de Magnus — données ») et la retrouve ensuite tout seul.
function classeur() {
  var ss = null;
  try { ss = SpreadsheetApp.getActiveSpreadsheet(); } catch (x) { ss = null; }
  if (ss) return ss;
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('ID_FEUILLE');
  if (id) return SpreadsheetApp.openById(id);
  ss = SpreadsheetApp.create('Les Braises de Magnus — données');
  props.setProperty('ID_FEUILLE', ss.getId());
  return ss;
}

// À lancer une fois depuis l'éditeur (bouton Exécuter) : autorise le script,
// prépare la feuille « Journal » et affiche son adresse dans le journal d'exécution.
function initialiser() {
  var ss = classeur();
  feuille();
  Logger.log('Données enregistrées ici : ' + ss.getUrl());
  Logger.log('Mot de passe défini : ' + (PropertiesService.getScriptProperties().getProperty('MDP_PATRON') ? 'oui' : 'NON, ajoute MDP_PATRON'));
}

function feuille() {
  var ss = classeur();
  var f = ss.getSheetByName(FEUILLE);
  if (!f) {
    f = ss.insertSheet(FEUILLE);
    f.appendRow(['ID', 'Date', 'Type', 'Données', 'ts']);
    f.setFrozenRows(1);
  }
  return f;
}

function lire() {
  var v = feuille().getDataRange().getValues();
  var out = [];
  for (var i = 1; i < v.length; i++) {
    var r = v[i];
    if (!r[0]) continue;
    var data = {};
    try { data = JSON.parse(r[3]); } catch (x) { continue; }
    out.push({ id: String(r[0]), ts: Number(r[4]) || new Date(r[1]).getTime(), type: String(r[2]), data: data });
  }
  return out;
}

function rep(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

// À lancer depuis l'éditeur (bouton Exécuter) si Lalorian est bloqué après trop d'erreurs de mot de passe.
function debloquer() {
  CacheService.getScriptCache().remove('echecs_patron');
  Logger.log('Connexion de Lalorian débloquée.');
}
