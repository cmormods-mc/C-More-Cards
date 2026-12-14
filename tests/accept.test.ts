// The acceptance rule, checked against the first 10 real phone scans
// (Riftbound, 2026-12-13). Each row: the card held, then the four closest
// results the app logged.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decide } from '../src/recognition/accept';
import type { Match } from '../src/recognition/search';

const m = (name: string, distance: number, id = Math.floor(Math.random() * 1e9)): Match => ({
  card: { id, game: 'riftbound', name, set: '', number: null, rarity: null, imageUrl: '', url: '', prices: {}, hash: '' },
  distance,
  confidence: 1 - distance / 256,
});

const realScans: { held: string; closest: Match[]; right: boolean }[] = [
  { held: 'Ivern, Nurturer', right: false, closest: [m('Void Gate (Oversized)', 64), m('Ivern, Nurturer', 70), m("Vilemaw's Lair", 74), m('Fortified Position', 76)] },
  { held: 'Mind Rune', right: false, closest: [m('Sivir, Mercenary', 78), m('Void Gate', 78), m('Black Rose Sanctum', 80), m('Gangplank, Naval', 80)] },
  { held: 'Mind Rune', right: false, closest: [m('Last Rites', 82), m('Order Rune (R06a)', 88), m("Doran's Ring", 88), m('Calm Rune (R02b)', 89)] },
  { held: 'Mind Rune', right: false, closest: [m('Aphelios, Exalted (Overnumbered)', 84), m('Jax, Unrelenting', 86), m('Aphelios, Exalted (Signature)', 86), m('Ornn, Blacksmith (Alternate Art)', 88)] },
  { held: 'Mind Rune', right: false, closest: [m('Yasuo, Unforgiven (Overnumbered)', 85), m("Mel, Soul's Reflection (Overnumbered)", 89), m('Zed, Without a Sound (Alternate Art)', 89), m('Viktor, Innovator (Overnumbered)', 90)] },
  { held: 'Zilean, Time Mage', right: true, closest: [m('Zilean, Time Mage', 60), m('Zilean, Time Mage', 63), m('Lillia, Fae Fawn', 81), m('Viktor, Innovator (Overnumbered)', 82)] },
  { held: 'Ezreal, Prodigal Explorer', right: true, closest: [m('Ezreal, Prodigal Explorer', 45), m('Ezreal, Prodigal Explorer (Metal) (Best Of)', 55), m('Ezreal, Prodigal Explorer (Metal) (Prize Wall)', 55), m('Sprite Queen', 78)] },
  { held: 'Needlessly Large Yordle', right: true, closest: [m('Needlessly Large Yordle', 48), m('Sivir, Mercenary', 72), m('Vex, Mocking', 74), m('Swain, Visionary', 77)] },
  { held: 'Vi, Peacekeeper', right: false, closest: [m('Body Rune (R04a)', 79), m('Altar to Unity', 79), m("Bandle Scouts' Academy", 82), m('Ravenbloom Conservatory', 83)] },
  { held: 'Heedless Resurrection', right: true, closest: [m('Heedless Resurrection', 61), m('Viktor, Leader (Alternate Art)', 81), m('Showstopper', 81), m('Mel, Newly Awakened', 83)] },
];

test('real scans: right answers are accepted, wrong ones are not', () => {
  for (const scan of realScans) {
    assert.equal(decide(scan.closest).accepted, scan.right, `${scan.held}: best was ${scan.closest[0].card.name} (${scan.closest[0].distance})`);
  }
});

test('other printings of the best card do not count as rivals', () => {
  // Ezreal's Metal printings sit 10 points behind; the rival is Sprite Queen, 33 behind.
  assert.equal(decide(realScans[6].closest).gap, 33);
});

test('very close matches are accepted even without a gap; far ones never', () => {
  assert.equal(decide([m('A', 38), m('B', 40)]).accepted, true);
  assert.equal(decide([m('A', 75), m('B', 120)]).accepted, false);
  assert.equal(decide([m('A', 66)]).accepted, true);
  assert.equal(decide([]).accepted, false);
});
