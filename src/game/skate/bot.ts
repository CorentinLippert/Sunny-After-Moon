// A bot that plays level 3 from the level data: jumps on every cue, tricks while there is air. Used for tests (?autoplay).
import type { Level } from './level';
import { STEP, MOVES, SIGNATURE, type Key, type Sim } from './sim';

export function botKeys(L: Level, s: Sim, musician: string, skill = 1): Key[] {
  const keys: Key[] = [];
  const t = s.t + STEP; // the time of the step these keys go into
  const B = L.B;
  if (t >= L.T.pipe) {
    const nb = L.nearestBeat(t);
    if (Math.abs(nb.d) < STEP / 2 + 1e-6) keys.push('jump');
  } else if (s.mode === 'ride' || s.mode === 'grind' || (s.mode === 'air' && s.airA > 0 && !s.trick && s.airT0 + s.airA - t < 0.16)) {
    for (const c of L.cues) if (c.t > t - STEP / 2 && c.t <= t + STEP / 2 && c.kind !== 'throw') { keys.push('jump'); break; }
  }
  if ((s.mode === 'air' || (s.mode === 'pipe' && s.airA > 0)) && !s.trick && skill > 0) {
    const left = s.airT0 + s.airA - t;
    const sig = SIGNATURE[musician];
    if (left > sig.beats * B + 0.15 && left < sig.beats * B + 0.6) keys.push('spec');
    else if (left > MOVES.flipU.beats * B + 0.15 && left < MOVES.flipU.beats * B + 0.5) keys.push(s.notes % 2 ? 'flipU' : 'flipD');
    else if (left > MOVES.grabR.beats * B + 0.12 && left < MOVES.grabR.beats * B + 0.3) keys.push(s.notes % 2 ? 'grabR' : 'grabL');
    else if (left > MOVES.flip.beats * B + 0.12 && left < MOVES.flip.beats * B + 0.3) keys.push(s.notes % 2 ? 'flip' : 'flipL');
  }
  if (s.hype >= 1 && s.mode === 'ride') keys.push('spec');
  return keys;
}
