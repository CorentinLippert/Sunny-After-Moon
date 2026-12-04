"""Beat grid + per-beat energy for level 3 "For the People".
  python3 scripts/game/analyse_for_the_people.py song.mp3 public/game/levels/for-the-people.json
The song is ~172 BPM in double time; the level runs on the half-time beat (~86 BPM, one skate "beat" = 0.697 s).
Per beat it stores loudness (0-1), percussive strength (0-1) and how tonal it is (0-1), which the game uses to place
obstacles, kickers, rails and notes. Section boundaries were picked by ear + agglomerative segmentation.
"""
import sys, json
import numpy as np, librosa

path, out = sys.argv[1], sys.argv[2]
y, sr = librosa.load(path, sr=22050, mono=True)
dur = len(y) / sr
H, P = librosa.effects.hpss(y)
hop = 256
full = librosa.onset.onset_strength(y=y, sr=sr, hop_length=hop)
# steady double-time beats (tight tracking follows the small tempo drift of the recording)
tempo, bt = librosa.beat.beat_track(onset_envelope=full, sr=sr, hop_length=hop, units='time', start_bpm=172, tightness=1600)
S = np.abs(librosa.stft(y, n_fft=1024, hop_length=hop)); f = librosa.fft_frequencies(sr=sr, n_fft=1024)
low = librosa.onset.onset_strength(S=librosa.amplitude_to_db(S[f < 150]), sr=sr, hop_length=hop)
onp = librosa.onset.onset_strength(y=P, sr=sr, hop_length=hop)

def at(t, env=None):
    env = onp if env is None else env
    return env[min(len(env) - 1, int(t * sr / hop))]

# half-time grid: the phase (even or odd double-time beats) where the kick lands most
even, odd = bt[0::2], bt[1::2]
grid = even if sum(at(t, low) for t in even) >= sum(at(t, low) for t in odd) else odd
a = float(np.median(np.diff(grid)))
print('half-time beat', a, 'first', grid[0], 'n', len(grid))

rms = librosa.feature.rms(y=y, hop_length=hop)[0]
rh = librosa.feature.rms(y=H, hop_length=hop)[0]
rp = librosa.feature.rms(y=P, hop_length=hop)[0]
def seg(arr, t0, t1):
    i0, i1 = int(t0 * sr / hop), max(int(t0 * sr / hop) + 1, int(t1 * sr / hop))
    return float(arr[i0:i1].mean())
E, PE, TON = [], [], []
for i, t in enumerate(grid):
    t1 = grid[i + 1] if i + 1 < len(grid) else dur
    E.append(seg(rms, t, t1)); PE.append(float(max(at(t), at(t + a / 2)))); TON.append(seg(rh, t, t1) / (seg(rp, t, t1) + 1e-6))
norm = lambda v: (np.array(v) - np.percentile(v, 5)) / (np.percentile(v, 95) - np.percentile(v, 5) + 1e-9)
E, PE, TON = [np.clip(norm(v), 0, 1) for v in (E, PE, TON)]
# staccato stabs: onset strength on the beat and on the off-beat (half-beat), mid/high band (horns, guitars, keys)
mid = librosa.onset.onset_strength(S=librosa.amplitude_to_db(S[(f > 400) & (f < 6000)]), sr=sr, hop_length=hop)
def peak(env, t, w=0.05):
    i0, i1 = int((t - w) * sr / hop), int((t + w) * sr / hop) + 1
    return float(env[max(0, i0):max(i0 + 1, i1)].max())
ON = [peak(mid, t) for t in grid]; OFF = [peak(mid, t + a / 2) for t in grid]
allv = np.array(ON + OFF); lo, hi = np.percentile(allv, 10), np.percentile(allv, 97)
ON = np.clip((np.array(ON) - lo) / (hi - lo), 0, 1); OFF = np.clip((np.array(OFF) - lo) / (hi - lo), 0, 1)

SECTIONS = [  # (start s, kind) from the analysis + listening (thread notes 2026-12-03/04)
    # 2026-12-04: the sax solo (Demucs 'other' stem loud, no vocals) runs 2:20.7-2:54.6 -> tower launch 5 beats before, cables during the solo
    (0.0, 'intro'), (9.6, 'build'), (20.8, 'drive'), (43.1, 'verse'), (88.9, 'chorus'), (113.8, 'verse'),
    (136.2, 'break'), (137.2, 'launch'), (140.7, 'cables'), (174.5, 'catwalk'), (229.6, 'crowdsurf'),
    (255.4, 'halfpipe'), (305.0, 'end'),
]
json.dump({
    'song': 'for-the-people', 'duration': round(dur, 3), 'beat': round(float(a), 5),
    'beats': [round(float(t), 3) for t in grid],
    'sections': [{'t': t, 'kind': k} for t, k in SECTIONS],
    'energy': [round(float(v), 2) for v in E], 'hits': [round(float(v), 2) for v in PE], 'tonal': [round(float(v), 2) for v in TON],
    'on': [round(float(v), 2) for v in ON], 'off': [round(float(v), 2) for v in OFF],
}, open(out, 'w'))
print('beats', len(grid))
