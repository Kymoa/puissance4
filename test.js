// node test.js
const assert = require('node:assert');
const { rejouer, comparer } = require('./regles');

assert.strictEqual(rejouer('0101010', 0).gagnant, 0, 'verticale');
assert.strictEqual(rejouer('0011223', 0).gagnant, 0, 'horizontale');
assert.strictEqual(rejouer('01122323363', 0).gagnant, 0, 'diagonale montante');
assert.strictEqual(rejouer('65544343303', 0).gagnant, 0, 'diagonale descendante');
assert.strictEqual(rejouer('0101010', 1).gagnant, 1, 'jaune commence');
assert.strictEqual(rejouer('01010101', 0).grille[1].length, 3, 'rien après la victoire');
assert.strictEqual(rejouer('00000000', 0).grille[0].length, 6, 'colonne pleine');
const nul = rejouer('010101101010232323323232454545545454666666', 0);
assert.strictEqual(nul.gagnant, null);
assert.ok(nul.nul, 'égalité');

const s = (manche, coups, n) => ({ manche, coups, joueurs: [1, n > 1 ? 1 : null] });
assert.ok(comparer(s(2, '', 2), s(1, '0123', 2)) > 0, 'revanche');
assert.ok(comparer(s(1, '01', 2), s(1, '0', 2)) > 0, 'coup en avance');
assert.ok(comparer(s(1, '', 2), s(1, '', 1)) > 0, 'joueur arrivé');
assert.ok(comparer(s(1, '', 1), null) > 0, 'salon effacé');
assert.strictEqual(comparer(s(1, '0', 2), s(1, '0', 2)), 0);
console.log('tout est bon');
