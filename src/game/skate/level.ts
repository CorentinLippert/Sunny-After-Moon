// Level 3 "For the People": everything is placed on the song's half-time beat (~86 BPM).
// The skater's x is the song time x V, so every cue is met on the beat (like a music level).
// Pure data + maths (no three.js), shared by the simulation, the renderer and the bot.

export interface SongMap {
  duration: number; beat: number; beats: number[];
  sections: { t: number; kind: string }[];
  energy: number[]; hits: number[]; tonal: number[];
  /** mid-band hit strength on each beat (on) and on the half-beat after it (off), 0..1: the staccato stabs */
  on?: number[]; off?: number[];
}

export const V = 8; // metres per second
export const G = 32; // gravity
export const DX = 0.5; // track profile sample spacing (m)

export type CueKind = 'crate' | 'barrier' | 'gap' | 'kicker' | 'mega' | 'rail' | 'rack' | 'launch' | 'bird' | 'guard' | 'floatie' | 'throw' | 'hop';
export interface Cue {
  i: number; // index of the beat to jump on
  t: number; // time of that beat
  kind: CueKind;
  air: number; // seconds of airtime when you take off here
  t1?: number; // rails / racks: end time of the grind
  h?: number; // obstacle height
  x?: number; // obstacle / gap centre (m)
  w?: number; // obstacle / gap half width (m)
}
export interface Pickup { t: number; x: number; y: number }
export interface Note { t: number; x: number; y: number }

/** Pseudo random with a fixed seed: the level is the same for everybody (fair leaderboard). */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export interface Level {
  map: SongMap;
  B: number;
  cues: Cue[];
  notes: Note[];
  pickups: Pickup[];
  /** start times of the big parts */
  T: { launch: number; cables: number; catwalk: number; crowd: number; pipe: number; end: number };
  section(t: number): string;
  trackY(x: number): number; // the scaffold track (ride sections)
  catY(x: number): number; // the catwalk over the crowd after the cables
  /** what you ride on at x (at time t, default x / V): track, cables, catwalk or crowd */
  deckY(x: number, t?: number): number;
  terrainY(x: number): number; // festival ground
  cableY(x: number): number;
  crowdY(x: number, t: number): number;
  /** what the skater stands on at time t / position x, or null in a gap */
  groundAt(x: number, t: number): number | null;
  gaps: [number, number][]; // x ranges without track
  drops: number[]; // x of the ledges in the break
  pylons: number[]; // x of the light towers holding the cables
  nearestBeat(t: number): { i: number; t: number; d: number };
  beatAt(i: number): number;
  /** airtime of a launch at t that lands `beats` beats later */
  airFor(t: number, beats: number): number;
  pipe: { x: number; y: number; half: number; h: number };
}

export function buildLevel(map: SongMap): Level {
  const B = map.beat, beats = map.beats;
  const beatAt = (i: number) => (i < 0 ? beats[0] + i * B : i < beats.length ? beats[i] : beats[beats.length - 1] + (i - beats.length + 1) * B);
  const indexAt = (t: number) => {
    let lo = 0, hi = beats.length - 1;
    if (t <= beats[0]) return Math.round((t - beats[0]) / B);
    if (t >= beats[hi]) return hi + Math.round((t - beats[hi]) / B);
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (beats[m] <= t) lo = m; else hi = m; }
    return t - beats[lo] < beats[hi] - t ? lo : hi;
  };
  const nearestBeat = (t: number) => { const i = indexAt(t); const bt = beatAt(i); return { i, t: bt, d: t - bt }; };
  const snap = (t: number) => beatAt(indexAt(t));
  const airFor = (t: number, n: number) => beatAt(indexAt(t) + n) - beatAt(indexAt(t));
  const secs = map.sections;
  const section = (t: number) => { let k = secs[0].kind; for (const s of secs) if (t >= s.t) k = s.kind; return k; };
  const secStart = (kind: string, from = 0) => secs.find((s) => s.kind === kind && s.t >= from)!.t;

  const T = {
    launch: snap(secStart('launch')),
    cables: 0, catwalk: snap(secStart('catwalk')), crowd: snap(secStart('crowdsurf')), pipe: snap(secStart('halfpipe')), end: snap(secStart('end')),
  };
  T.cables = beatAt(indexAt(T.launch) + 5);
  const R = rng(20241); // fixed seed
  const E = (i: number) => map.energy[Math.max(0, Math.min(map.energy.length - 1, i))] ?? 0.5;
  const H = (i: number) => map.hits[Math.max(0, Math.min(map.hits.length - 1, i))] ?? 0.5;
  const ON = (i: number) => map.on?.[i] ?? 0, OFF = (i: number) => map.off?.[i] ?? 0;
  const TON = (i: number) => map.tonal[Math.max(0, Math.min(map.tonal.length - 1, i))] ?? 0.5;

  // ---- track profile (downhill; steeper when the music is louder) + ledges in the break
  const X0 = -60, XL = V * T.launch + 4;
  const n = Math.ceil((XL - X0) / DX) + 1;
  const prof = new Float32Array(n);
  const drops: number[] = [];
  // ledges to drop off in the break (if the break is long enough before the launch)
  const breakT0 = secs.find((x) => x.kind === 'break')?.t ?? 1e9;
  for (let k = 0; k < 4; k++) { const d = V * beatAt(indexAt(breakT0) + 2 + k * 4 + 2); if (d < V * (T.launch - 6 * B)) drops.push(d); }
  let y = 60;
  for (let k = 0; k < n; k++) {
    const x = X0 + k * DX, t = x / V;
    // smoothed loudness over two bars
    const i = indexAt(t);
    let e = 0; for (let j = -4; j < 4; j++) e += E(i + j); e /= 8;
    const sec = section(t);
    const deg = (sec === 'intro' ? 4 : 3) + 10 * e + (sec === 'chorus' ? 4 : 0) + 2.5 * Math.sin(t * 0.45);
    y -= Math.tan((deg * Math.PI) / 180) * DX;
    for (const d of drops) if (x - DX < d && x >= d) y -= 3.2;
    prof[k] = y;
  }
  const trackY = (x: number) => {
    const f = (x - X0) / DX; const k = Math.max(0, Math.min(n - 2, Math.floor(f))); const u = Math.min(1, Math.max(0, f - k));
    return prof[k] + (prof[k + 1] - prof[k]) * u;
  };
  const yLaunch = trackY(V * T.launch);
  const field = yLaunch - 10; // main festival field, after the track ends
  const terrainY = (x: number) => (x < XL ? trackY(x) - 9 - 1.5 * Math.sin(x * 0.03) : x < XL + 40 ? lerpS(trackY(XL) - 9, field, (x - XL) / 40) : field);

  // ---- cables (the sax solo): FOH tower top -> light towers every 8 beats -> the delay tower, then a catwalk over the crowd to the stage
  const xc0 = V * T.cables, xcw = V * T.catwalk, xc1 = V * T.crowd;
  const towerTop = field + 18, cableEnd = field + 9;
  const pylons: number[] = [xc0 - 2];
  for (let i = indexAt(T.cables) + 8; beatAt(i) < T.catwalk - 1; i += 8) pylons.push(V * beatAt(i));
  pylons.push(xcw + 3);
  const cableY = (x: number) => {
    const u = Math.min(1, Math.max(0, (x - xc0) / (xcw - xc0)));
    let base = towerTop + (cableEnd - towerTop) * u;
    for (let k = 0; k < pylons.length - 1; k++) if (x >= pylons[k] && x <= pylons[k + 1]) base -= 1.4 * Math.sin(Math.PI * (x - pylons[k]) / (pylons[k + 1] - pylons[k]));
    return base;
  };
  // the catwalk: from the delay tower down to the front of the stage, rolling on a 4-bar wave
  const catY = (x: number) => {
    const u = Math.min(1, Math.max(0, (x - xcw) / (xc1 - xcw)));
    const wave = 0.9 * Math.sin((Math.PI * 2 * (x - xcw)) / (V * 16 * B)) * Math.min(1, (x - xcw) / 20) * Math.min(1, (xc1 - x) / 20);
    return cableEnd + (field + 2.7 - cableEnd) * u + wave;
  };
  const crowdY = (x: number, t: number) => field + 1.9 + 0.22 * Math.sin(((t - T.crowd) / B) * Math.PI * 2) + 0.15 * Math.sin(x * 0.7);

  // ---- cues
  const cues: Cue[] = [];
  const notes: Note[] = [];
  let busyUntil = -1; // beat index until which nothing new may start
  const add = (i: number, kind: CueKind, airBeats: number, extra: Partial<Cue> = {}) => {
    const t = beatAt(i), air = airFor(t, airBeats);
    const c: Cue = { i, t, kind, air, ...extra };
    if (['crate', 'barrier', 'bird', 'guard', 'floatie'].includes(kind)) { c.x = V * (t + air / 2); c.w = kind === 'barrier' ? 0.5 : 0.45; c.h = c.h ?? (kind === 'crate' ? 0.8 : kind === 'barrier' ? 1.1 : kind === 'guard' ? 1.0 : kind === 'floatie' ? 0.9 : 0.7); }
    if (kind === 'gap') { c.x = V * (t + air / 2); c.w = V * air * 0.22; }
    cues.push(c);
    busyUntil = i + airBeats + (kind === 'rail' || kind === 'rack' ? Math.round(((extra.t1 ?? t) - t) / B) : 0);
    return c;
  };
  // staccato: a short hop on every stab, on the beat or on the half-beat (a half-beat hop when the next stab is half a beat later)
  const STAB = 0.5;
  const stabs = (i: number) => [ON(i) > STAB ? 0 : -1, OFF(i) > STAB ? 1 : -1].filter((h) => h >= 0).map((h) => 2 * i + h); // half-beat indices
  const halfAt = (h: number) => { const i = Math.floor(h / 2); return h % 2 ? (beatAt(i) + beatAt(i + 1)) / 2 : beatAt(i); };
  const staccatoBar = (ib: number) => { let n = 0; for (let j = 0; j < 4; j++) n += stabs(ib + j).length; return n >= 2; };
  let busyHalf = -1; // half-beat index until which no hop may start
  const addHop = (h: number, halves: number) => {
    const t = halfAt(h), air = halfAt(h + halves) - t;
    const c: Cue = { i: Math.floor(h / 2), t, kind: 'hop', air, x: V * (t + air / 2), w: halves === 1 ? 0.15 : 0.2, h: halves === 1 ? 0.4 : 0.8 };
    cues.push(c); busyHalf = h + halves; busyUntil = Math.ceil((h + halves) / 2) - 1;
    return c;
  };
  const arcNotes = (t: number, air: number, count: number) => {
    const y0 = groundRide(V * t), y1 = groundRide(V * (t + air));
    const vy = (y1 - y0) / air + (G * air) / 2;
    for (let k = 1; k <= count; k++) {
      const tau = (air * k) / (count + 1);
      notes.push({ t: t + tau, x: V * (t + tau), y: y0 + vy * tau - (G * tau * tau) / 2 + 1.0 });
    }
  };
  const groundRide = (x: number, t = x / V) => (t < T.cables ? trackY(x) : t < T.catwalk ? cableY(x) : t < T.crowd ? catY(x) : crowdY(x, t));

  const i0 = indexAt(11), iEnd = indexAt(T.pipe) - 4;
  for (let i = i0; i < iEnd; i++) {
    const t = beatAt(i);
    if (t >= T.launch - 0.01 && t < T.cables - 0.01) continue;
    const sec = section(t);
    const barBeat = (i - i0) % 4, bar = Math.floor((i - i0) / 4);
    const stacc = (sec === 'drive' || sec === 'verse' || sec === 'break' || sec === 'catwalk') && staccatoBar(i - barBeat) && (beatAt(i + 6) < T.launch || (sec === 'catwalk' && beatAt(i + 4) < T.crowd));
    if (stacc) {
      if (i < busyUntil) continue;
      for (const h of stabs(i)) {
        if (h < busyHalf) continue;
        const spansDrop = drops.some((d) => d > V * halfAt(h) - 1 && d < V * halfAt(h + 2) + 1);
        if (spansDrop) continue;
        const next = stabs(i).concat(stabs(i + 1)).find((n) => n > h);
        addHop(h, next === h + 1 ? 1 : 2);
      }
      continue;
    }
    if (i <= busyUntil || 2 * i < busyHalf) continue;
    if (Math.abs(t - T.launch) < 0.01) continue;
    if (beatAt(i + 5) > T.launch && t < T.launch) continue; // keep the run-up to the big launch clear
    if (beatAt(i + 3) > T.crowd && t < T.crowd) continue; // and the drop into the crowd
    if (t >= T.catwalk - 0.01 && t < beatAt(indexAt(T.catwalk) + 2)) continue; // and the step from the cables onto the catwalk
    if (sec === 'build') {
      if (barBeat === 0) add(i, 'crate', 1);
      else if (barBeat === 2 && TON(i) > 0.5) notes.push({ t: t + B / 2, x: V * (t + B / 2), y: groundRide(V * (t + B / 2)) + 2.6 });
    } else if (sec === 'drive' || sec === 'catwalk') {
      if (barBeat !== 0 && barBeat !== 2) continue;
      if (bar % 2 === 0 && barBeat === 0) { const c = add(i, 'kicker', 2); arcNotes(c.t, c.air, 3); }
      else if (barBeat === 0) add(i, 'crate', 1);
      else add(i, H(i) > 0.4 && sec === 'drive' ? 'gap' : 'barrier', 1); // no holes in the catwalk
    } else if (sec === 'verse') {
      if (barBeat !== 0 && barBeat !== 2) continue;
      let e = 0; for (let j = 0; j < 4; j++) e += E(i + j); e /= 4;
      if (e < 0.3) { if (barBeat === 0) notes.push({ t: t + B / 2, x: V * (t + B / 2), y: groundRide(V * (t + B / 2)) + 2.6 }); continue; }
      const pick = (bar + Math.floor(R() * 3)) % 5;
      if (barBeat === 0 && pick === 0) add(i, 'rail', 1, { t1: beatAt(i + 4) });
      else if (barBeat === 0 && pick === 1) add(i, 'rack', 1, { t1: beatAt(i + 3) });
      else if (pick === 2) add(i, H(i) > 0.5 ? 'gap' : 'crate', 1);
      else if (pick === 3) add(i, 'barrier', 1);
      else if (barBeat === 0) { const c = add(i, 'kicker', 2); arcNotes(c.t, c.air, 3); }
    } else if (sec === 'break') {
      const spansDrop = drops.some((d) => d > V * t - 1 && d < V * beatAt(i + 1) + 1);
      if (barBeat === 0 && !spansDrop) add(i, 'crate', 1);
      if (barBeat === 2 && TON(i) > 0.3) notes.push({ t: t + B / 2, x: V * (t + B / 2), y: groundRide(V * (t + B / 2)) + 2.6 });
    } else if (sec === 'chorus') {
      if (barBeat !== 0) continue;
      const mega = bar % 4 === 3;
      const c = add(i, mega ? 'mega' : 'kicker', mega ? 3 : 2); arcNotes(c.t, c.air, mega ? 5 : 3);
    } else if (sec === 'cables') {
      if (barBeat === 0 && bar % 2 === 0) add(i, 'bird', 1);
      else if (barBeat === 2 && H(i) > 0.55) add(i, 'bird', 1, { h: 0.6 });
      else if (barBeat === 1 && TON(i) > 0.6) notes.push({ t: t + B / 2, x: V * (t + B / 2), y: groundRide(V * (t + B / 2)) + 2.6 });
    } else if (sec === 'crowdsurf') {
      if (barBeat === 0) add(i, bar % 2 ? 'floatie' : 'guard', 1);
      else if (barBeat === 2 && H(i) > 0.5) add(i, 'floatie', 1);
    }
  }
  // the big moments
  const L = add(indexAt(T.launch), 'launch', 5); arcNotes(L.t, L.air, 7);
  const th = add(indexAt(T.pipe) - 2, 'throw', 2);
  void th;

  // jam pick-ups ("super coins"): your own instrument, floating at the top of some big airs
  const pickups: Pickup[] = [];
  const apex = (c: Cue): Pickup => {
    const y0 = groundRide(V * c.t, c.t), y1 = groundRide(V * (c.t + c.air), c.t + c.air);
    const vy = (y1 - y0) / c.air + (G * c.air) / 2, tau = c.air * 0.5;
    return { t: c.t + tau, x: V * (c.t + tau), y: y0 + vy * tau - (G * tau * tau) / 2 + 1.0 };
  };
  {
    cues.sort((a, b) => a.t - b.t);
    const jumps = cues.filter((c) => c.kind === 'kicker' || c.kind === 'mega' || c.kind === 'launch');
    const firstIn = (sec: string, kind: string, n = 0) => jumps.filter((c) => section(c.t) === sec && c.kind === kind)[n];
    for (const c of [firstIn('drive', 'kicker', 1), firstIn('chorus', 'mega'), jumps.filter((c) => c.kind === 'mega')[2], L, firstIn('catwalk', 'kicker', 1)]) {
      if (!c) continue;
      const p = apex(c); pickups.push(p);
      for (let k = notes.length - 1; k >= 0; k--) if (Math.abs(notes[k].x - p.x) < 2.5) notes.splice(k, 1);
    }
  }

  const gaps: [number, number][] = cues.filter((c) => c.kind === 'gap').map((c) => [c.x! - c.w!, c.x! + c.w!]);

  const groundAt = (x: number, t: number): number | null => {
    if (t < T.cables - 0.02) {
      if (x > XL) return null;
      for (const [a, b] of gaps) if (x > a && x < b) return null;
      return trackY(x);
    }
    if (t < T.catwalk) return cableY(x);
    if (t < T.crowd) return catY(x);
    return crowdY(x, t);
  };

  const pipe = { x: V * T.pipe + 18, y: field + 2.2, half: 6.5, h: 4.2 };
  cues.sort((a, b) => a.t - b.t);
  return { map, B, cues, notes, pickups, T, section, trackY, terrainY, cableY, crowdY, catY, deckY: groundRide, groundAt, gaps, drops, pylons, nearestBeat, beatAt, airFor, pipe };
}

function lerpS(a: number, b: number, u: number) { u = Math.min(1, Math.max(0, u)); u = u * u * (3 - 2 * u); return a + (b - a) * u; }
