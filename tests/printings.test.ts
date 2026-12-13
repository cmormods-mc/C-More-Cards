// Printings of the same card share art, so the reveal offers a choice between
// them. These are the mix-ups seen in the 960-scan simulation.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { baseName, closePrintings, printingLabel } from '../src/recognition/printings';
import type { Match } from '../src/recognition/search';
import type { CardRecord } from '../src/data/types';

const match = (id: number, name: string, distance: number, game: CardRecord['game'] = 'riftbound'): Match => ({
  card: { id, game, name, set: 'Unleashed', number: null, rarity: null, imageUrl: '', url: '', prices: {}, hash: '' },
  distance,
  confidence: 1 - distance / 256,
});

test('base names ignore printing tags and comma spacing', () => {
  assert.equal(baseName('Ivern, Green Father (Signature)'), baseName('Ivern,Green Father (Overnumbered)'));
  assert.equal(baseName('Master Yi, Wuju Bladesman (Metal) (Best Of)'), baseName('Master Yi, Wuju Bladesman'));
  assert.notEqual(baseName('Ivern, Nurturer'), baseName('Ivern, Green Father'));
});

test('printing labels read the tags in order', () => {
  assert.equal(printingLabel('Master Yi, Wuju Bladesman (Metal) (Best Of)'), 'Metal · Best Of');
  assert.equal(printingLabel('Ivern, Green Father (Signature)'), 'Signature');
  assert.equal(printingLabel('Sinister Poro'), 'Regular');
});

test('close printings of the best match are offered, best first', () => {
  const matches = [
    match(1, 'Ivern, Green Father (Overnumbered)', 14),
    match(2, 'Ivern, Green Father (Signature)', 16),
    match(3, 'Ivern, Nurturer', 30),
    match(4, 'Ivern, Green Father', 40),
  ];
  assert.deepEqual(closePrintings(matches).map((m) => m.card.id), [1, 2]);
});

test('no picker when the best match has no close printings', () => {
  assert.deepEqual(closePrintings([match(1, 'Sinister Poro', 12), match(2, 'Stellacorn Herder', 15)]).map((m) => m.card.id), [1]);
  assert.deepEqual(closePrintings([]), []);
  // A card with the same name in another game is not a printing.
  assert.deepEqual(closePrintings([match(1, 'Gust', 10), match(2, 'Gust', 11, 'magic')]).map((m) => m.card.id), [1]);
});
