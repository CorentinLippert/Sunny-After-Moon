// node test: the bot must play level 3 to the end. Build + run:
//   npx rolldown scripts/game/skate_bot_test.ts -o /tmp/skate_test.mjs -p node && node /tmp/skate_test.mjs [musician]
import { readFileSync } from 'node:fs';
import { buildLevel } from '../../src/game/skate/level';
import { createSim } from '../../src/game/skate/sim';
import { botKeys } from '../../src/game/skate/bot';

const map = JSON.parse(readFileSync('public/game/levels/for-the-people.json', 'utf8'));
const L = buildLevel(map);
const who = process.argv[2] || 'corentin';
const s = createSim(L, who);
const counts: Record<string, number> = {};
L.cues.forEach((c) => (counts[c.kind] = (counts[c.kind] ?? 0) + 1));
console.log('cues', counts, 'notes', L.notes.length, 'T', L.T);
let n = 0;
while (s.mode !== 'end' && n < 400 * 120) { s.step(botKeys(L, s, who)); n++; }
const bails = s.events.filter((e) => e.type === 'bail');
console.log('end t', s.t.toFixed(1), 'score', s.score, 'best combo', s.best, 'notes', s.notes, '/', L.notes.length, 'perfects', s.perfects, 'bails', s.bails);
for (const b of bails.slice(0, 15)) console.log('  bail at', b.t.toFixed(2), b.text, L.section(b.t));
const tricks: Record<string, number> = {};
s.events.filter((e) => e.type === 'trick').forEach((e) => (tricks[e.text] = (tricks[e.text] ?? 0) + 1));
console.log(tricks);
console.log('pick-ups', L.pickups.map((p) => p.t.toFixed(1)).join(' '), 'taken', s.pickups.size, 'jam events', s.events.filter((e) => e.type === 'jam').length);
