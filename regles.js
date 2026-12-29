// Règles pures du jeu : une partie = une suite de colonnes jouées ("3342…").
(function (racine) {
  const COLS = 7, LIGNES = 6;

  // Rejoue les coups. starter : 0 (rouge) ou 1 (jaune). Les coups illégaux sont ignorés.
  function rejouer(coups, starter) {
    const grille = Array.from({ length: COLS }, () => []); // grille[colonne][ligne], ligne 0 = bas
    let joueur = starter, gagnant = null, alignes = [], joues = 0, dernier = null;
    for (const car of String(coups)) {
      const c = Number(car);
      if (gagnant !== null || !(c >= 0 && c < COLS) || car === ' ' || grille[c].length >= LIGNES) continue;
      const l = grille[c].length;
      grille[c].push(joueur);
      joues++;
      dernier = [c, l];
      alignes = victoire(grille, c, l);
      if (alignes.length) gagnant = joueur;
      else joueur = 1 - joueur;
    }
    return { grille, tour: joueur, gagnant, alignes, nul: gagnant === null && joues === COLS * LIGNES, dernier };
  }

  function victoire(grille, c, l) {
    const j = grille[c][l];
    const trouves = [];
    for (const [dc, dl] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
      const ligne = [[c, l]];
      for (const s of [1, -1]) {
        let x = c + dc * s, y = l + dl * s;
        while (grille[x] && grille[x][y] === j) {
          ligne.push([x, y]);
          x += dc * s;
          y += dl * s;
        }
      }
      if (ligne.length >= 4) trouves.push(...ligne);
    }
    return trouves;
  }

  // Avancement d'un salon : manche, puis coups, puis joueurs assis.
  function comparer(a, b) {
    const rang = (s) => (s ? [s.manche, s.coups.length, s.joueurs.filter(Boolean).length] : [0, 0, 0]);
    const ra = rang(a), rb = rang(b);
    for (let i = 0; i < 3; i++) if (ra[i] !== rb[i]) return ra[i] - rb[i];
    return 0;
  }

  const api = { COLS, LIGNES, rejouer, comparer };
  if (typeof module !== 'undefined') module.exports = api;
  else racine.Regles = api;
})(this);
