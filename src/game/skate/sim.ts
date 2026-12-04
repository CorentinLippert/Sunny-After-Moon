// Deterministic simulation of level 3: fixed 120 Hz steps, driven only by the song time and the key presses.
// The same inputs always give the same run, so a run can be saved as its inputs and replayed (for the clip).
import { G, V, type Cue, type Level } from './level';

export const STEP = 1 / 120;
export const MAX_MULT = 10;
// Four buttons like on a PlayStation pad: ✕ jump, □ flip tricks, ○ grab tricks, △ special.
// Holding a direction while pressing □ / ○ / △ gives another trick (the input layer sends e.g. 'flipU').
export type Btn = 'flip' | 'grab' | 'spec';
export type Dir = '' | 'L' | 'R' | 'U' | 'D';
export type Move = `${Btn}${Dir}`;
export type Key = 'jump' | Move | 'grabUp';
export const DIRS: Dir[] = ['', 'L', 'R', 'U', 'D'];

export type AnimName = 'kickflip' | 'shuvit' | 'grab' | 'backflip' | 'frontflip' | 'superman' | 'helicopter' | 'hattrick' | 'airguitar' | 'spin';
export interface TrickDef { anim: AnimName; beats: number; pts: number; name: string; hold?: boolean }
/** the trick catalogue (△ is always the musician's signature trick) */
export const MOVES: Record<Exclude<Move, `spec${Dir}`>, TrickDef> = {
  flip: { anim: 'kickflip', beats: 0.55, pts: 250, name: 'Kickflip' },
  flipL: { anim: 'shuvit', beats: 0.55, pts: 300, name: '360 Shove-it' },
  flipR: { anim: 'spin', beats: 0.8, pts: 450, name: '360 Varial' },
  flipU: { anim: 'frontflip', beats: 1.35, pts: 900, name: 'Frontflip' },
  flipD: { anim: 'backflip', beats: 1.35, pts: 900, name: 'Backflip' },
  grab: { anim: 'grab', beats: 0.5, pts: 150, name: 'Indy Grab', hold: true },
  grabL: { anim: 'airguitar', beats: 1.0, pts: 500, name: 'Air Guitar' },
  grabR: { anim: 'superman', beats: 1.0, pts: 600, name: 'Superman' },
  grabU: { anim: 'hattrick', beats: 1.1, pts: 650, name: 'Hat Trick' },
  grabD: { anim: 'grab', beats: 0.5, pts: 200, name: 'Crail Grab', hold: true },
};
export const moveDef = (m: Move, musician: string): TrickDef => (m.startsWith('spec') ? SIGNATURE[musician] ?? SIGNATURE.corentin : MOVES[m as keyof typeof MOVES]);
/** each musician's signature trick (special key) */
export const SIGNATURE: Record<string, TrickDef> = {
  sam: { anim: 'helicopter', beats: 1.6, pts: 1500, name: 'Dreadcopter' },
  yorick: { anim: 'hattrick', beats: 1.4, pts: 1500, name: 'Mic Drop Hat' },
  corentin: { anim: 'superman', beats: 1.4, pts: 1500, name: 'Sax Superman' },
  hans: { anim: 'airguitar', beats: 1.4, pts: 1500, name: 'Mohawk Shred' },
  tijl: { anim: 'spin', beats: 1.2, pts: 1500, name: 'Keytar 360' },
  wim: { anim: 'helicopter', beats: 1.6, pts: 1500, name: 'Drumstick Copter' },
  simon: { anim: 'airguitar', beats: 1.4, pts: 1500, name: 'Brown Note Bass' },
  tomas: { anim: 'hattrick', beats: 1.4, pts: 1500, name: 'Djembe Hat Trick' },
};

/** which instrument each musician plays (the jam pick-up) */
export const INSTRUMENT: Record<string, string> = {
  sam: 'guitar', yorick: 'mic', corentin: 'sax', hans: 'guitar', tijl: 'keytar', wim: 'snare', simon: 'bass', tomas: 'djembe',
};
export const INSTRUMENT_NAME: Record<string, string> = {
  guitar: 'Guitar', mic: 'Mic', sax: 'Sax', keytar: 'Keytar', snare: 'Snare', bass: 'Bass', djembe: 'Djembe',
};
export const JAM_BEATS = 8, JAM_PTS = 300;

export type Mode = 'ride' | 'air' | 'grind' | 'bail' | 'pipe' | 'end';
export interface SimEvent { t: number; type: 'judge' | 'trick' | 'bank' | 'bail' | 'note' | 'grind' | 'hype' | 'land' | 'lost' | 'launch' | 'wheels' | 'jam'; text: string; value?: number }

export interface Sim {
  t: number; x: number; y: number; vy: number; mode: Mode; angle: number; facing: 1 | -1;
  trick: { def: TrickDef; t0: number; dur: number } | null;
  grabbing: boolean;
  combo: { pot: number; mult: number; names: string[] };
  score: number; best: number; notes: number; perfects: number; bails: number;
  hype: number; hypeUntil: number;
  bailT: number; landT: number; airT0: number; airA: number;
  wheelsOff: boolean;
  events: SimEvent[];
  step(keys: Key[]): void;
  taken: Set<number>;
  /** jam pick-ups taken, and until when the musician plays the instrument */
  pickups: Set<number>; jamUntil: number;
}

export function createSim(L: Level, musician: string): Sim {
  const B = L.B;
  const usedCue = new Set<Cue>();
  const hitCue = new Set<Cue>();
  const sig = SIGNATURE[musician] ?? SIGNATURE.corentin;
  let railEnd = 0, railTop = 0, railCue: Cue | null = null;
  let lastBeatI = -1;
  let jamBeat = -1;
  // half-pipe state
  const P = L.pipe;
  let pipeWall = 0; // time the skater reaches the next wall
  let pipeBuffered = -1;
  let pipeBanked = false;

  const s: Sim = {
    t: 0, x: 0, y: L.trackY(0), vy: 0, mode: 'ride', angle: 0, facing: 1,
    trick: null, grabbing: false,
    combo: { pot: 0, mult: 0, names: [] },
    score: 0, best: 0, notes: 0, perfects: 0, bails: 0,
    hype: 0, hypeUntil: -1,
    bailT: -9, landT: 0, airT0: 0, airA: 0, wheelsOff: false,
    events: [], taken: new Set(), pickups: new Set(), jamUntil: -1,
    step,
  };
  const ev = (type: SimEvent['type'], text: string, value?: number) => s.events.push({ t: s.t, type, text, value });
  const hyped = () => s.t < s.hypeUntil;
  const addTrick = (name: string, pts: number, mult = 1) => {
    s.combo.pot += pts; s.combo.mult += mult; s.combo.names.push(name);
    s.hype = Math.min(1, s.hype + 0.012 * mult);
    ev('trick', name, pts);
  };
  const bank = () => {
    if (s.combo.pot <= 0) { s.combo = { pot: 0, mult: 0, names: [] }; return; }
    const v = Math.round(s.combo.pot * Math.min(MAX_MULT, Math.max(1, s.combo.mult)) * (hyped() ? 2 : 1));
    s.score += v; s.best = Math.max(s.best, v);
    ev('bank', s.combo.names.length > 1 ? `${s.combo.names.length} trick combo` : s.combo.names[0] ?? '', v);
    s.combo = { pot: 0, mult: 0, names: [] };
  };
  const bail = (why: string) => {
    if (s.mode === 'bail') return;
    s.bails++;
    if (s.combo.pot > 0) ev('lost', 'Combo lost', s.combo.pot);
    s.combo = { pot: 0, mult: 0, names: [] };
    s.trick = null; s.grabbing = false;
    s.mode = s.mode === 'pipe' ? 'pipe' : 'bail'; s.bailT = s.t;
    ev('bail', why);
  };
  // the cue you are jumping for (a stab hop can sit on the half-beat): the nearest one within reach
  const jumpCue = (t: number) => {
    let best: Cue | undefined;
    for (const c of L.cues) if (Math.abs(c.t - t) < 0.2 && (!best || Math.abs(c.t - t) < Math.abs(best.t - t))) best = c;
    return best;
  };
  const judge = (t: number) => {
    const c = jumpCue(t);
    const d = c ? Math.abs(c.t - t) : Math.abs(L.nearestBeat(t).d);
    if (d < 0.075) { s.perfects++; s.hype = Math.min(1, s.hype + 0.03); ev('judge', 'PERFECT'); return 2; }
    if (d < 0.15) { ev('judge', 'GOOD'); return 1; }
    return 0;
  };
  const ground = (x: number, t: number) => L.groundAt(x, t);
  let gAir = G; // stab hops on the half-beat use double gravity: a snappy, higher hop
  const takeOff = (air: number, j: number, label?: string, g = G) => {
    const g0 = s.y, x1 = V * (s.t + air), g1 = ground(x1, s.t + air) ?? L.trackY(x1);
    gAir = g;
    s.vy = (g1 - g0) / air + (g * air) / 2;
    s.mode = 'air'; s.airT0 = s.t; s.airA = air;
    if (label) addTrick(label, label === 'Ollie' || label === 'Hop' ? 50 : 200, j === 2 ? 2 : 1);
    else if (j === 2) s.combo.mult += 1;
  };
  const kickerAt = (t: number) => L.cues.find((c) => (c.kind === 'kicker' || c.kind === 'mega' || c.kind === 'launch' || c.kind === 'throw') && !usedCue.has(c) && Math.abs(c.t - t) < 0.2);

  function startTrick(m: Move) {
    if (s.trick) return;
    const def = moveDef(m, musician);
    s.trick = { def, t0: s.t, dur: def.beats * B };
    if (def.hold) s.grabbing = true;
  }


  function land(onRail = false) {
    const tr = s.trick;
    // a trick that is three quarters done is a sloppy landing (half points), less than that is a bail
    const done = tr && !tr.def.hold ? (s.t - tr.t0) / tr.dur : 1;
    if (tr && done < 0.75) { bail('Bail! Too slow'); s.y = ground(s.x, s.t) ?? s.y; return; }
    if (tr) {
      const held = tr.def.hold ? Math.min(3, (s.t - tr.t0) / (B * 0.5)) : 1;
      const sloppy = done < 1 - 0.1 / tr.dur;
      if (sloppy) ev('judge', 'SLOPPY');
      addTrick(tr.def.name, Math.round(tr.def.pts * held * (sloppy ? 0.5 : 1)));
    }
    s.trick = null; s.grabbing = false;
    s.mode = onRail ? 'grind' : 'ride'; s.landT = s.t; s.vy = 0;
    ev('land', '');
  }

  function step(keys: Key[]) {
    s.t += STEP;
    const t = s.t;
    s.x = V * t;
    // --- the end
    if (t >= L.T.end && s.mode !== 'end') { if (s.mode !== 'bail') bank(); s.mode = 'end'; s.trick = null; ev('bank', 'FOR THE PEOPLE!', 0); }
    if (s.mode === 'end') return;
    // --- hype
    // △ on the ground with a full meter: FOR THE PEOPLE mode
    if (keys.some((k) => k.startsWith('spec')) && s.hype >= 1 && !hyped() && s.mode !== 'air' && !(s.mode === 'pipe' && s.airA > 0)) { s.hypeUntil = t + 16 * B; s.hype = 0; ev('hype', 'FOR THE PEOPLE MODE ×2'); }
    if (keys.includes('grabUp')) s.grabbing = false;
    // --- crowd: wheels off
    if (t >= L.T.crowd && !s.wheelsOff) { s.wheelsOff = true; if (s.mode !== 'bail') bank(); ev('wheels', 'Wheels off! Crowdsurf!'); }
    if (t >= L.T.pipe - 3 * B && !pipeBanked) { pipeBanked = true; if (s.mode !== 'bail' && s.mode !== 'air') bank(); }

    // --- half-pipe on the stage
    if (t >= L.T.pipe) return pipeStep(keys);

    // --- bail: lie down two beats, then ride on
    if (s.mode === 'bail') {
      const g = ground(s.x, t);
      s.y = g ?? s.y; s.vy = 0;
      if (t - s.bailT > 2 * B) { s.mode = 'ride'; s.landT = t; }
      return;
    }

    // --- inputs
    for (const k of keys) {
      // pressed just before touching down (stab hops follow each other): land now and jump again
      if (k === 'jump' && s.mode === 'air' && s.airA > 0 && s.airT0 + s.airA - t < 0.16 && !s.trick) { s.y = ground(s.x, t) ?? s.y; land(); }
      if (k === 'jump' && (s.mode === 'ride' || s.mode === 'grind')) {
        const kick = kickerAt(t);
        const j = judge(t);
        const hop = jumpCue(t);
        if (kick) { usedCue.add(kick); launch(kick, j); }
        else { if (s.mode === 'grind') bankGrind(); if (hop?.kind === 'hop') takeOff(hop.air, j, 'Hop', hop.air < 0.7 * B ? 2 * G : G); else takeOff(L.airFor(t, 1), j, 'Ollie'); }
      } else if (k !== 'jump' && k !== 'grabUp' && s.mode === 'air') startTrick(k);
    }

    // --- kickers launch you anyway (ramps), and the big launch / throw are mandatory
    if (s.mode === 'ride' || s.mode === 'grind') {
      const kick = L.cues.find((c) => (c.kind === 'kicker' || c.kind === 'mega' || c.kind === 'launch' || c.kind === 'throw') && !usedCue.has(c) && t >= c.t + 0.15 && t < c.t + 0.5);
      if (kick) { usedCue.add(kick); launch(kick, 0); }
    }

    const g = ground(s.x, t);
    if (s.mode === 'ride') {
      if (g === null) { s.mode = 'air'; s.vy = 0; gAir = G; s.airT0 = t; s.airA = 0; }
      else {
        s.y = g;
        // riding on the cables / the crowd keeps the combo going and pays per beat
        const sec = L.section(t);
        const nb = L.nearestBeat(t);
        if ((sec === 'cables' || sec === 'crowdsurf') && nb.i !== lastBeatI && Math.abs(nb.d) < STEP) {
          lastBeatI = nb.i;
          if (s.combo.names.length === 0 || s.combo.names[s.combo.names.length - 1] !== (sec === 'cables' ? 'Sax Solo Cable Grind' : 'Crowdsurf')) addTrick(sec === 'cables' ? 'Sax Solo Cable Grind' : 'Crowdsurf', 100);
          else s.combo.pot += 40;
        } else if (sec !== 'cables' && sec !== 'crowdsurf' && t - s.landT > 1.3 * B && s.combo.pot > 0) bank();
      }
    } else if (s.mode === 'grind') {
      s.y = L.deckY(s.x) + (railCue?.kind === 'rack' ? 1.1 : 0.6);
      const nb = L.nearestBeat(t);
      if (nb.i !== lastBeatI && Math.abs(nb.d) < STEP) { lastBeatI = nb.i; s.combo.pot += 100; ev('grind', '+100'); }
      if (t >= railEnd) { bankGrind(); s.mode = 'air'; s.vy = 2; gAir = G; s.airT0 = t; s.airA = 0; }
    } else if (s.mode === 'air') {
      const yPrev = s.y;
      s.y += s.vy * STEP; s.vy -= gAir * STEP;
      // rails: land on the top while coming down
      if (s.vy < 0) {
        for (const c of L.cues) {
          if ((c.kind !== 'rail' && c.kind !== 'rack') || usedCue.has(c)) continue;
          const xa = V * (c.t + c.air * 0.5), xb = V * c.t1!;
          if (s.x < xa || s.x > xb) continue;
          const top = L.deckY(s.x) + (c.kind === 'rack' ? 1.1 : 0.6);
          if (s.y <= top && yPrev >= top - 0.25) {
            usedCue.add(c); railCue = c; railEnd = c.t1!; railTop = top; s.y = top;
            land(true);
            if (s.mode === 'grind') addTrick(c.kind === 'rack' ? 'Barrier Grind' : '50-50 Grind', 150);
          }
        }
      }
      const g2 = ground(s.x, t);
      if (s.mode === 'air' && g2 !== null && s.y <= g2 && s.vy <= 0) {
        if (g2 - s.y > 1.2) { bail('Fell off!'); s.y = g2; } // came in under a ledge / out of a gap
        else { s.y = g2; land(); }
      }
      if (s.mode === 'air' && g2 === null && t - s.airT0 > 3 && s.airA === 0) { bail('Fell!'); }
      if (s.trick && !s.trick.def.hold && t - s.trick.t0 >= s.trick.dur) {
        // trick done mid-air: book it, a new one can start
        addTrick(s.trick.def.name, s.trick.def.pts); s.trick = null;
      } else if (s.trick && s.trick.def.hold && !s.grabbing && t - s.trick.t0 >= s.trick.dur) {
        const held = Math.min(3, (t - s.trick.t0) / (B * 0.5));
        addTrick(s.trick.def.name, Math.round(s.trick.def.pts * held)); s.trick = null;
      }
    }

    // --- obstacles
    for (const c of L.cues) {
      if (c.x === undefined || c.kind === 'gap' || hitCue.has(c)) continue;
      if (Math.abs(s.x - c.x) > c.w!) continue;
      const base = L.deckY(c.x, c.t + c.air / 2);
      if (s.y - base < c.h! && s.mode !== 'bail') { hitCue.add(c); bail(c.kind === 'hop' ? 'Crashed into the gear!' : c.kind === 'guard' ? 'Security!' : c.kind === 'bird' ? 'Seagull!' : c.kind === 'barrier' ? 'Barrier!' : 'Crate!'); }
    }
    // --- jam pick-ups: grab your instrument, play it for 8 beats, points on every beat
    L.pickups.forEach((p, i) => {
      if (s.pickups.has(i) || Math.abs(s.x - p.x) > 1.0 || Math.abs(s.y + 0.9 - p.y) > 1.5 || s.mode === 'bail') return;
      s.pickups.add(i); s.jamUntil = t + JAM_BEATS * B; jamBeat = L.nearestBeat(t).i;
      ev('jam', `${INSTRUMENT_NAME[INSTRUMENT[musician] ?? 'guitar']} JAM!`);
    });
    if (t < s.jamUntil) {
      const nb = L.nearestBeat(t);
      if (nb.i !== jamBeat && Math.abs(nb.d) < STEP) { jamBeat = nb.i; const v = JAM_PTS * (hyped() ? 2 : 1); s.score += v; s.hype = Math.min(1, s.hype + 0.02); ev('jam', `+${v}`, v); }
    }
    // --- notes
    L.notes.forEach((n, i) => {
      if (s.taken.has(i) || Math.abs(s.x - n.x) > 0.7) return;
      if (Math.abs(s.y + 0.9 - n.y) < 1.1) { s.taken.add(i); s.notes++; s.score += 25 * (hyped() ? 2 : 1); s.hype = Math.min(1, s.hype + 0.01); ev('note', '♪'); }
    });
    s.angle = s.mode === 'ride' || s.mode === 'grind' ? Math.atan2((ground(s.x + 0.3, t) ?? s.y) - (ground(s.x - 0.3, t) ?? s.y), 0.6) : s.angle * 0.95;
  }

  function bankGrind() { /* grind points are already in the pot */ }

  function launch(c: Cue, j: number) {
    const label = c.kind === 'launch' ? 'TOWER LAUNCH' : c.kind === 'throw' ? 'Crowd Toss' : c.kind === 'mega' ? 'MEGA Air' : 'Big Air';
    if (c.kind === 'launch' || c.kind === 'throw') ev('launch', label);
    takeOff(Math.max(c.air * 0.8, c.t + c.air - s.t), j, undefined); // land on the beat even when you jumped a bit early or late
    addTrick(label, c.kind === 'launch' ? 1000 : c.kind === 'mega' ? 500 : c.kind === 'throw' ? 600 : 300, j === 2 ? 2 : 1);
  }

  // half-pipe: across the pipe in one beat, then up at the wall: jump on the beat for a big air (2 beats), else a small one (1 beat)
  let pipeAir = 0, pipeAirT = 0, pipeSide: 1 | -1 = -1, pipeInit = false, pipeRideT = 0;
  function pipeStep(keys: Key[]) {
    const t = s.t;
    if (!pipeInit) {
      pipeInit = true; if (s.trick) land(); else if (s.mode === 'air') land();
      s.mode = 'pipe'; pipeSide = -1; pipeRideT = t; pipeWall = L.beatAt(L.nearestBeat(t).i + 1); pipeAir = 0; s.facing = 1;
    }
    for (const k of keys) {
      if (k === 'jump') pipeBuffered = t;
      else if (k !== 'grabUp' && pipeAir > 0) startTrick(k);
    }
    if (pipeAir === 0) {
      // riding across, from pipeSide to -pipeSide, arriving at pipeWall
      const u0 = pipeSide, u1 = -pipeSide as 1 | -1;
      const k = Math.min(1, (t - pipeRideT) / Math.max(0.05, pipeWall - pipeRideT));
      const u = u0 + (u1 - u0) * (0.5 - 0.5 * Math.cos(Math.PI * k));
      s.x = P.x + u * P.half; s.y = P.y + P.h * Math.pow(Math.abs(u), 6);
      s.facing = u1 > 0 ? 1 : -1;
      s.angle = Math.atan(P.h * 6 * Math.pow(Math.abs(u), 5) / P.half) * Math.sign(u);
      if (t >= pipeWall) {
        const big = pipeBuffered >= 0 && Math.abs(pipeBuffered - pipeWall) < 0.16;
        const j = big ? judge(pipeBuffered) : 0;
        pipeBuffered = -1;
        pipeAir = L.airFor(pipeWall, big ? 2 : 1); pipeAirT = t; pipeSide = u1;
        s.vy = (G * pipeAir) / 2; s.y = P.y + P.h; s.mode = 'pipe';
        addTrick(big ? 'Pipe Air' : 'Pipe Hop', big ? 300 : 60, j === 2 ? 2 : 1);
        s.airT0 = t; s.airA = pipeAir;
        if (s.mode === 'pipe' && s.bailT === t) { /* noop */ }
      }
    } else {
      const tau = t - pipeAirT;
      s.x = P.x + pipeSide * P.half; s.y = P.y + P.h + (G * pipeAir / 2) * tau - (G * tau * tau) / 2;
      s.angle = 0;
      if (tau > pipeAir * 0.5) s.facing = pipeSide > 0 ? -1 : 1;
      if (s.trick && !s.trick.def.hold && t - s.trick.t0 >= s.trick.dur) { addTrick(s.trick.def.name, s.trick.def.pts); s.trick = null; }
      if (tau >= pipeAir) {
        const tr = s.trick;
        if (tr && !tr.def.hold && t - tr.t0 < tr.dur * 0.75) { bail('Bail!'); }
        else { if (tr) addTrick(tr.def.name, tr.def.pts); s.trick = null; s.grabbing = false; if (pipeAir < 1.5 * B) bank(); }
        pipeAir = 0; pipeRideT = t; pipeWall = L.beatAt(L.nearestBeat(t).i + 1);
      }
    }
    if (s.bailT > t - 2 * B && s.bailT <= t) { /* lying on the deck: the cycle goes on */ }
  }

  return s;
}
