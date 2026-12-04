// A bot that plays level 3 from the level data: jumps on every cue, tricks while there is air. Used for tests (?autoplay).
import type { Level } from './level';
import { STEP, TRICK, SIGNATURE, type Key, type Sim } from './sim';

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
    if (left > sig.beats * B + 0.15 && left < sig.beats * B + 0.6) keys.push('special');
    else if (left > TRICK.up.beats * B + 0.15 && left < TRICK.up.beats * B + 0.5) keys.push('up');
    else if (left > TRICK.left.beats * B + 0.12 && left < TRICK.left.beats * B + 0.3) keys.push(s.notes % 2 ? 'right' : 'left');
  }
  if (s.hype >= 1) keys.push('hype');
  return keys;
}
