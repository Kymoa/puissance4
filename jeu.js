const NPOINT = 'https://api.npoint.io/1ce1bbf1c98adb8b44bc';
const { COLS, LIGNES, rejouer, comparer } = Regles;
const $ = (id) => document.getElementById(id);
const NOMS = ['Rouge', 'Jaune'];
const UN_JOUR = 24 * 3600 * 1000;

let code = null;      // salon ouvert
let salon = null;     // ce que ce navigateur sait du salon
let moi = null;       // 0, 1 ou null
let minuteur = null, enCours = false, aRefaire = false, echecs = 0, envoi = false;
let manchePeinte = null;

// ---------- identité ----------
function hasard(n, alphabet) {
  return Array.from(crypto.getRandomValues(new Uint32Array(n)), (v) => alphabet[v % alphabet.length]).join('');
}
function lire(stock, cle) { try { return stock.getItem(cle); } catch { return null; } }
function ecrire(stock, cle, v) { try { stock.setItem(cle, v); } catch { /* navigation privée */ } }

// Un identifiant par onglet : on peut essayer à deux sur le même PC.
let monId = lire(sessionStorage, 'p4-id') || hasard(12, 'abcdefghijklmnopqrstuvwxyz0123456789');
ecrire(sessionStorage, 'p4-id', monId);

// ---------- npoint ----------
// npoint met les réponses en cache une heure : chaque lecture doit avoir une adresse unique.
async function lireBin() {
  const r = await fetch(`${NPOINT}?t=${Date.now()}-${Math.random().toString(36).slice(2)}`, { cache: 'no-store' });
  if (!r.ok) throw new Error(`lecture ${r.status}`);
  const doc = await r.json();
  if (!doc.rooms || typeof doc.rooms !== 'object') doc.rooms = {};
  return doc;
}
async function ecrireBin(doc) {
  const r = await fetch(NPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(doc),
  });
  if (!r.ok) throw new Error(`écriture ${r.status}`);
}
// Le bin est public : on ne fait confiance à rien de ce qu'il contient.
function propre(s) {
  if (!s || !Array.isArray(s.joueurs) || !s.joueurs[0]) return null;
  const joueur = (j) => (j && typeof j.id === 'string' ? { id: j.id, nom: String(j.nom || '').slice(0, 16) } : null);
  return {
    manche: Number(s.manche) || 1,
    premier: s.premier === 1 ? 1 : 0,
    coups: /^[0-6]{0,42}$/.test(s.coups) ? s.coups : '',
    score: [Number(s.score?.[0]) || 0, Number(s.score?.[1]) || 0],
    joueurs: [joueur(s.joueurs[0]), joueur(s.joueurs[1])],
    maj: Number(s.maj) || 0,
  };
}

// ---------- synchronisation ----------
// Une seule boucle : si on est en avance sur npoint on envoie, sinon on reprend npoint.
// Un coup écrasé par une autre partie est donc renvoyé tout seul au passage suivant.
async function synchro() {
  if (!code) return;
  if (enCours) { aRefaire = true; return; }
  enCours = true;
  clearTimeout(minuteur);
  const codeVise = code;
  try {
    const doc = await lireBin();
    if (codeVise !== code) return;
    const distant = propre(doc.rooms[code]);
    if (comparer(salon, distant) > 0) {
      doc.rooms[code] = salon;
      await ecrireBin(doc);
      aRefaire = true; // relire pour confirmer
    } else if (distant) {
      salon = distant;
      envoi = false;
    }
    echecs = 0;
    $('reseau').hidden = true;
    peindre();
  } catch (e) {
    echecs++;
    if (echecs > 1) $('reseau').hidden = false;
  } finally {
    enCours = false;
    if (code) {
      let attente = document.hidden ? 6000 : 1500;
      if (echecs) attente = Math.min(15000, 1500 * 2 ** echecs);
      if (aRefaire) attente = 500;
      aRefaire = false;
      minuteur = setTimeout(synchro, attente);
    }
  }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) synchro(); });

// ---------- salons ----------
function monNom(defaut) {
  const n = $('nom').value.trim().slice(0, 16);
  ecrire(localStorage, 'p4-nom', n);
  return n || defaut;
}

async function creer() {
  occupe(true);
  try {
    const doc = await lireBin();
    let c;
    do c = hasard(4, 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'); while (doc.rooms[c]);
    // ménage : les parties abandonnées depuis plus d'un jour disparaissent
    for (const [k, s] of Object.entries(doc.rooms)) {
      if (!s || Date.now() - (s.maj || 0) > UN_JOUR) delete doc.rooms[k];
    }
    const neuf = { manche: 1, premier: 0, coups: '', score: [0, 0], joueurs: [{ id: monId, nom: monNom('Rouge') }, null], maj: Date.now() };
    doc.rooms[c] = neuf;
    await ecrireBin(doc);
    entrer(c, neuf);
  } catch {
    erreur('npoint ne répond pas. Vérifie ta connexion puis réessaie.');
  } finally {
    occupe(false);
  }
}

async function rejoindre(c) {
  c = c.trim().toUpperCase();
  if (!/^[A-Z0-9]{4}$/.test(c)) return erreur('Un code de partie fait 4 caractères.');
  occupe(true);
  try {
    const doc = await lireBin();
    const s = propre(doc.rooms[c]);
    if (!s) return erreur(`Aucune partie « ${c} ». Vérifie le code avec ton ami.`);
    // reprendre sa place après avoir fermé l'onglet
    const ancien = lire(localStorage, `p4-place-${c}`);
    let place = s.joueurs.findIndex((j) => j && j.id === monId);
    // lien rouvert sur le même appareil : ne pas occuper la place destinée à l'ami
    const gardee = s.joueurs.findIndex((j) => j && j.id === ancien);
    if (place < 0 && gardee >= 0 && !s.joueurs[1]
        && confirm('Tu as déjà une place dans cette partie. La reprendre ?')) {
      place = gardee;
      monId = ancien;
      ecrire(sessionStorage, 'p4-id', monId);
    } else if (place < 0 && !s.joueurs[1]) {
      s.joueurs[1] = { id: monId, nom: monNom('Jaune') };
      s.maj = Date.now();
    } else if (place < 0) {
      place = s.joueurs.findIndex((j) => j && j.id === ancien);
      if (place < 0) return erreur(`La partie « ${c} » a déjà deux joueurs.`);
      monId = ancien;
      ecrire(sessionStorage, 'p4-id', monId);
    }
    entrer(c, s);
  } catch {
    erreur('npoint ne répond pas. Vérifie ta connexion puis réessaie.');
  } finally {
    occupe(false);
  }
}

function entrer(c, s) {
  code = c;
  salon = s;
  manchePeinte = null;
  envoi = false;
  ecrire(localStorage, `p4-place-${c}`, monId);
  history.replaceState(null, '', `?salon=${c}`);
  $('accueil').hidden = true;
  $('partie').hidden = false;
  erreur('');
  peindre();
  synchro();
}

function quitter(message) {
  code = null;
  salon = null;
  clearTimeout(minuteur);
  history.replaceState(null, '', location.pathname);
  $('partie').hidden = true;
  $('accueil').hidden = false;
  $('reseau').hidden = true;
  erreur(message || '');
}

function erreur(t) { $('erreur').textContent = t; }
function occupe(oui) { for (const b of document.querySelectorAll('#accueil button')) b.disabled = oui; }

// ---------- jouer ----------
function monTour(e) {
  return moi !== null && salon.joueurs[1] && e.gagnant === null && !e.nul && e.tour === moi;
}

function jouer(c) {
  if (!salon) return;
  const e = rejouer(salon.coups, salon.premier);
  if (!monTour(e) || e.grille[c].length >= LIGNES) return;
  const coups = salon.coups + c;
  const apres = rejouer(coups, salon.premier);
  const score = [...salon.score];
  if (apres.gagnant !== null) score[apres.gagnant]++;
  salon = { ...salon, coups, score, maj: Date.now() };
  envoi = true;
  peindre();
  synchro();
}

function revanche() {
  salon = { ...salon, manche: salon.manche + 1, premier: 1 - salon.premier, coups: '', maj: Date.now() };
  peindre();
  synchro();
}

// ---------- affichage ----------
const colonnes = [];
for (let c = 0; c < COLS; c++) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'colonne';
  b.addEventListener('click', () => jouer(c));
  $('colonnes').append(b);
  colonnes.push(b);
}
for (let i = 0; i < COLS * LIGNES; i++) $('facade').append(document.createElement('i'));

function peindre() {
  moi = salon.joueurs.findIndex((j) => j && j.id === monId);
  if (moi < 0) return quitter('Quelqu’un a pris la place avant toi : la partie est complète.');

  const e = rejouer(salon.coups, salon.premier);
  const jetons = $('jetons');
  if (manchePeinte !== salon.manche) {
    jetons.replaceChildren();
    manchePeinte = salon.manche;
  }
  const nouveaux = [];
  e.grille.forEach((col, c) => col.forEach((j, l) => {
    let d = jetons.querySelector(`[data-p="${c}-${l}"]`);
    if (!d) {
      d = document.createElement('b');
      d.dataset.p = `${c}-${l}`;
      d.style.setProperty('--c', c);
      d.style.setProperty('--l', LIGNES - 1 - l);
      jetons.append(d);
      nouveaux.push(d);
    }
    d.className = `j${j}`;
  }));
  // seul un coup isolé tombe ; au rechargement tout est déjà en place
  if (nouveaux.length === 1) nouveaux[0].classList.add('tombe');

  const fini = e.gagnant !== null || e.nul;
  if (e.gagnant !== null) {
    const bons = new Set(e.alignes.map(([c, l]) => `${c}-${l}`));
    for (const d of jetons.children) d.classList.add(bons.has(d.dataset.p) ? 'gagne' : 'eteint');
  }
  if (e.dernier && !fini) jetons.querySelector(`[data-p="${e.dernier.join('-')}"]`).classList.add('dernier');

  const adversaire = salon.joueurs[1 - moi];
  const actif = monTour(e);
  colonnes.forEach((b, c) => {
    const plein = e.grille[c].length >= LIGNES;
    b.setAttribute('aria-disabled', !actif || plein);
    b.setAttribute('aria-label', `Colonne ${c + 1}${plein ? ', pleine' : ''}, ${e.grille[c].map((j) => NOMS[j]).join(', ') || 'vide'}`);
  });
  $('plateau').dataset.tour = actif ? moi : '';

  for (const i of [0, 1]) {
    const j = salon.joueurs[i];
    $(`nom${i}`).textContent = j ? j.nom : 'En attente…';
    $(`toi${i}`).hidden = i !== moi;
    $(`score${i}`).textContent = salon.score[i];
    $(`carte${i}`).classList.toggle('actif', !fini && !!salon.joueurs[1] && e.tour === i);
  }

  let message;
  if (!salon.joueurs[1]) message = 'Envoie le lien à ton ami';
  else if (e.gagnant === moi) message = 'Tu as gagné !';
  else if (e.gagnant !== null) message = `${adversaire.nom} a gagné`;
  else if (e.nul) message = 'Grille pleine : égalité';
  else if (actif) message = 'À toi de jouer';
  else message = envoi ? 'Envoi du coup…' : `${adversaire.nom} réfléchit…`;
  if ($('etat').textContent !== message) $('etat').textContent = message;

  $('invitation').hidden = !!salon.joueurs[1];
  $('code').textContent = code;
  $('revanche').hidden = !fini;
}

// ---------- commandes ----------
$('nom').value = lire(localStorage, 'p4-nom') || '';
$('creer').addEventListener('click', creer);
$('form-code').addEventListener('submit', (ev) => { ev.preventDefault(); rejoindre($('saisie').value); });
$('revanche').addEventListener('click', revanche);
$('quitter').addEventListener('click', () => quitter());
$('copier').addEventListener('click', async () => {
  const lien = location.href;
  try {
    await navigator.clipboard.writeText(lien);
    $('copier').textContent = 'Lien copié';
  } catch {
    prompt('Copie ce lien :', lien);
  }
  setTimeout(() => { $('copier').textContent = 'Copier le lien'; }, 2000);
});
document.addEventListener('keydown', (ev) => {
  // ev.code : sur un clavier français, la rangée des chiffres donne & é " ' ( - è sans Maj
  const touche = /^(?:Digit|Numpad)([1-7])$/.exec(ev.code);
  if (touche && !ev.ctrlKey && !ev.altKey && !ev.metaKey && ev.target.tagName !== 'INPUT') jouer(Number(touche[1]) - 1);
});

const invite = new URLSearchParams(location.search).get('salon');
if (invite) {
  $('saisie').value = invite.toUpperCase().slice(0, 4);
  // déjà assis dans cet onglet (rechargement) : on reprend directement
  lireBin().then((doc) => {
    const s = propre(doc.rooms[invite.toUpperCase()]);
    if (s && s.joueurs.some((j) => j && j.id === monId)) entrer(invite.toUpperCase(), s);
    else erreur('Tu es invité : écris ton pseudo puis clique sur Rejoindre.');
  }).catch(() => erreur('npoint ne répond pas. Vérifie ta connexion puis réessaie.'));
}
