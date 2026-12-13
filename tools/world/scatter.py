"""Where every tree, shrub, boulder and snag stands around the lake.
   python -I tools/world/scatter.py  ->  public/assets/scatter.bin/.json
Ported from crossps/world-turtle-3js tools/scatter.py (MIT License, Copyright (c) 2026 crossps), used with the
author's permission. Changes: the lake's biomes and species; avoid zones (village, docks) instead of the flight corridor."""
import os, sys, json
import numpy as np
from scipy.ndimage import map_coordinates, maximum_filter

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
from noise import fbm, smooth

WD = json.load(open(os.path.join(ROOT, 'src', 'data', 'world.json')))
XMIN, ZMIN, CELL = WD['xmin'], WD['zmin'], float(WD['cell'])
tz = np.load(os.path.join(ROOT, 'work', 'terrain.npz'))
relief = tz['relief']; water = tz['water']; ao_map = tz['ao']
NZ, NX = relief.shape
rng = np.random.default_rng(5)

gz, gx = np.gradient(relief, CELL)
slope = np.hypot(gx, gz)
water_near = maximum_filter(water, size=9)
water_far = maximum_filter(water, size=31)
W = {k: tz[k] for k in ('wf', 'wa', 'ws', 'wm', 'wb')}


def samp(a, x, z, order=1):
    return map_coordinates(a, [(z - ZMIN) / CELL, (x - XMIN) / CELL], order=order, mode='nearest')


def jitter_grid(spacing, zlo=-2950, zhi=2950, xlo=-2950, xhi=2950):
    xs = np.arange(xlo, xhi, spacing); zs = np.arange(zlo, zhi, spacing * 0.866)
    X, Z = np.meshgrid(xs, zs)
    X = X + (np.arange(len(zs)) % 2)[:, None] * spacing * 0.5
    X = X.ravel() + rng.uniform(-0.42, 0.42, X.size) * spacing
    Z = Z.ravel() + rng.uniform(-0.42, 0.42, Z.size) * spacing
    return X, Z


# ---- how much each point belongs to each shore region (src/data/regions.json), blending over ~100 m
RG = json.load(open(os.path.join(ROOT, 'src', 'data', 'regions.json')))
ANCH = {a['id']: (a['x'], a['z']) for a in RG['anchors']}
FLORA = RG['flora']
VIL = WD['village']


def region(name, X, Z):
    d = np.stack([np.hypot(X - x, Z - z) for x, z in ANCH.values()])
    w = np.exp(-(d - d.min(0)) / 110.0)
    return w[list(ANCH).index(name)] / w.sum(0)


def village(X, Z):
    """1 inside the village clearing, fading out"""
    return smooth(FLORA['vila']['clearing'][1], FLORA['vila']['clearing'][0], np.hypot(X - VIL['x'], Z - VIL['z']))


def shallows(X, Z, lo, hi):
    rel = samp(relief, X, Z)
    return (rel > lo) & (rel < hi)


def clear(X, Z, pad=0.0):
    ok = np.ones(len(X), bool)
    for a in WD['avoid']:
        ok &= np.hypot(X - a['x'], Z - a['z']) > a['r'] + pad
    return ok


types = {}


def emit(name, X, Z, scale, tint, sink=0.3, pad=6.0):
    """record x y z scale yaw tint shadow ao (shadow is recomputed on the GPU for the moving sun)"""
    ok = clear(X, Z, pad)
    X, Z, scale, tint = X[ok], Z[ok], scale[ok], tint[ok]
    y = samp(relief, X, Z) - sink * scale
    n = len(X)
    ao = samp(ao_map, X, Z)
    rec = np.stack([X, y, Z, scale, rng.uniform(0, 2 * np.pi, n), tint, np.ones(n), ao], 1).astype(np.float32)
    types[name] = np.concatenate([types.get(name, np.zeros((0, 8), np.float32)), rec])
    return n


def pick(X, Z, prob):
    return rng.random(len(X)) < np.clip(prob, 0, 1)


def land(X, Z, minrel=0.8, maxslope=1.4):
    return (samp(relief, X, Z) > minrel) & (samp(water, X, Z) < 0.25) & (samp(slope, X, Z) < maxslope)


# ---- conifer forest on the slopes, thinning toward the tree line
X, Z = jitter_grid(9.0)
rel = samp(relief, X, Z)
tl = 330 + 60 * fbm(X / 400, Z / 400, 3)
dens = smooth(-0.25, 0.15, fbm(X / 210 + 3, Z / 210, 4))
p = (samp(W['wf'], X, Z) * (0.35 + 0.65 * dens) + samp(W['wm'], X, Z) * 0.10 * dens + samp(W['ws'], X, Z) * 0.25 * dens) * smooth(tl + 10, tl - 70, rel)
p = p * (1 - FLORA['vila']['pineCut'] * village(X, Z)) + FLORA['mata']['pineBoost'] * region('mata', X, Z) * samp(W['wm'], X, Z) * dens
k = pick(X, Z, p) & land(X, Z, 1.5, 1.2)
X, Z = X[k], Z[k]
s = np.exp(rng.normal(-0.1, 0.2, len(X))) * (1 + (FLORA['mata']['pineScale'] - 1) * region('mata', X, Z))
tint = np.clip(0.5 + fbm(X / 120 + 9, Z / 120, 4) * 1.1 + rng.normal(0, 0.12, len(X)), 0, 0.999)
high = samp(relief, X, Z) > 230 + 60 * fbm(X / 300, Z / 300, 3)
turn = ~high & (rng.random(len(X)) < FLORA['enseada']['autumnShare'] * region('enseada', X, Z) * (samp(relief, X, Z) < 90))
emit('autumn', X[turn], Z[turn], s[turn], 0.3 + 0.69 * tint[turn], 0.6)
high_or_turn = high | turn
emit('pine', X[~high_or_turn], Z[~high_or_turn], s[~high_or_turn], tint[~high_or_turn] * 0.8, 0.8)
emit('snowpine', X[high], Z[high], s[high] * 0.85, tint[high], 0.8)

# ---- autumn hillsides: gold and rust broadleaf among the pines
X, Z = jitter_grid(9.8)
dens = smooth(-0.22, 0.12, fbm(X / 210 + 13, Z / 210, 4))
k = pick(X, Z, samp(W['wa'], X, Z) ** 1.2 * (0.34 + 0.66 * dens)) & land(X, Z, 1.5, 1.3)
X, Z = X[k], Z[k]
s = np.exp(rng.normal(-0.12, 0.2, len(X)))
tint = np.clip(0.5 + fbm(X / 85 + 19, Z / 85, 4) * 1.25 + rng.normal(0, 0.13, len(X)), 0, 0.999)
conif = (fbm(X / 150 + 40, Z / 150, 3) > 0.2) | (rng.random(len(X)) < region('mata', X, Z) * 0.8)
conif &= rng.random(len(X)) > region('enseada', X, Z)
tint = np.clip(tint + 0.2 * region('enseada', X, Z), 0, 0.999)
emit('autumn', X[~conif], Z[~conif], s[~conif], tint[~conif], 0.6)
emit('pine', X[conif], Z[conif], s[conif] * 0.9, tint[conif] * 0.35, 0.8)

# ---- groves of broad crowns in the valley meadows and on the islands
X, Z = jitter_grid(12.0)
grove = smooth(0.05, 0.3, fbm(X / 140 + 7, Z / 140, 4))
p = samp(W['wm'], X, Z) * 0.75 * grove + samp(W['wf'], X, Z) * 0.08 * grove
p *= (1 - FLORA['vila']['pineCut'] * village(X, Z)) * (1 - 0.7 * region('mata', X, Z))
k = pick(X, Z, p) & land(X, Z, 1.6, 0.9) & (samp(relief, X, Z) < 160)
X, Z = X[k], Z[k]
s = np.exp(rng.normal(-0.35, 0.18, len(X)))
tint = np.clip(0.55 + fbm(X / 90 + 2, Z / 90, 4) * 1.0 + rng.normal(0, 0.12, len(X)), 0, 0.999)
turn = rng.random(len(X)) < FLORA['enseada']['autumnShare'] * region('enseada', X, Z)
emit('autumn', X[turn], Z[turn], s[turn], 0.3 + 0.69 * tint[turn], 0.6)
X, Z, s, tint = X[~turn], Z[~turn], s[~turn], tint[~turn]
va = rng.random(len(X)) < 0.55
emit('broad_a', X[va], Z[va], s[va], tint[va], 0.8)
emit('broad_b', X[~va], Z[~va], s[~va], tint[~va], 0.8)
# blossoming crowns, a few
X, Z = jitter_grid(55)
k = pick(X, Z, samp(W['wm'], X, Z) * 0.45 * smooth(0.0, 0.25, fbm(X / 180, Z / 180 + 4, 3))) & land(X, Z, 2.0, 0.7)
emit('flower', X[k], Z[k], rng.uniform(0.45, 0.65, k.sum()), rng.random(k.sum()), 0.4)
X, Z = jitter_grid(16, VIL['z'] - 260, VIL['z'] + 260, VIL['x'] - 260, VIL['x'] + 260)
k = pick(X, Z, FLORA['vila']['blossom'] * smooth(230, 110, np.hypot(X - VIL['x'], Z - VIL['z']))) & land(X, Z, 1.5, 0.7)
emit('flower', X[k], Z[k], rng.uniform(0.25, 0.4, k.sum()), rng.random(k.sum()), 0.2)

# ---- understory of ferns by the water and under the pines, seen only close
X, Z = jitter_grid(4.6, -1900, 1900, -1900, 1900)
p = (samp(W['wf'], X, Z) * 0.35 + samp(W['wm'], X, Z) * 0.12) * (0.4 + 0.6 * (samp(water_far, X, Z) > 0.3)) * smooth(-0.1, 0.25, fbm(X / 60, Z / 60 + 3, 3))
p = p + FLORA['cachoeira']['ferns'] * region('cachoeira', X, Z) * (samp(W['wf'], X, Z) + samp(W['wm'], X, Z) + 0.3)
k = pick(X, Z, p) & land(X, Z, 0.9, 1.0)
emit('fern', X[k], Z[k], rng.uniform(0.45, 0.95, k.sum()), rng.random(k.sum()), 0.2, pad=2)

# ---- shrubs in the meadows
X, Z = jitter_grid(11.0)
k = pick(X, Z, (samp(W['wm'], X, Z) * 0.22 + samp(W['wa'], X, Z) * 0.12) * smooth(0.0, 0.25, fbm(X / 150 + 8, Z / 150, 3))) & land(X, Z, 1.2, 0.8)
emit('shrub', X[k], Z[k], rng.uniform(0.5, 1.1, k.sum()), rng.random(k.sum()) * 0.5, 0.25, pad=2)

# ---- boulders: on the shores, in the forest, among the peaks
X, Z = jitter_grid(15)
wr = samp(W['ws'], X, Z) * 0.07 + samp(W['wf'], X, Z) * 0.02 + samp(W['wm'], X, Z) * 0.01
wr = wr + 0.35 * (samp(water_near, X, Z) > 0.5) * (samp(slope, X, Z) > 0.03)
wr = wr + FLORA['cachoeira']['rocks'] * region('cachoeira', X, Z) * (samp(water_near, X, Z) > 0.5) * (samp(slope, X, Z) < 0.8)
k = pick(X, Z, wr) & (samp(relief, X, Z) > -2.5) & (samp(water, X, Z) < 0.95)
sc = rng.pareto(2.2, k.sum()) * 1.3 + 0.7
emit('rock', X[k], Z[k], np.minimum(sc, 12), rng.random(k.sum()), 0.35, pad=2)

# ---- a drowned grove: snags standing in the shallows of the north-east bay
X, Z = jitter_grid(13, 150, 900, 300, 1000)
rel = samp(relief, X, Z)
k = pick(X, Z, 0.55 * smooth(0.0, 0.3, fbm(X / 90 + 61, Z / 90, 3))) & (rel < -0.6) & (rel > -5.5)
emit('snag', X[k], Z[k], rng.uniform(0.6, 1.2, k.sum()), rng.random(k.sum()), 0.4, pad=0)
X, Z = jitter_grid(29)
k = pick(X, Z, (samp(W['wf'], X, Z) + samp(W['ws'], X, Z)) * 0.05) & land(X, Z, 2.0, 1.0)
emit('snag', X[k], Z[k], rng.uniform(0.5, 1.0, k.sum()), rng.random(k.sum()), 0.4)

# ---- the northern wood: fallen trunks and mushrooms on its floor
X, Z = jitter_grid(21, -1900, -300, -800, 800)
k = pick(X, Z, FLORA['mata']['logs'] * region('mata', X, Z)) & land(X, Z, 1.2, 0.35)
emit('log', X[k], Z[k], rng.uniform(0.7, 1.15, k.sum()), rng.random(k.sum()), 0.05, pad=2)
X, Z = jitter_grid(7.5, -1700, -450, -650, 650)
k = pick(X, Z, FLORA['mata']['mushrooms'] * region('mata', X, Z) * smooth(0.0, 0.3, fbm(X / 40 + 5, Z / 40, 3))) & land(X, Z, 1.0, 0.8)
emit('mushroom', X[k], Z[k], rng.uniform(0.7, 1.4, k.sum()), rng.random(k.sum()), 0.02, pad=2)

# ---- reeds and lily pads in the shallows, thick in the east cove and round the reed islet
jun = next(i for i in WD['islands'] if i['name'] == 'Ilhota dos Juncos')
X, Z = jitter_grid(2.6, -1300, 1300, -1300, 1300)
near_jun = smooth(jun['r'] + 70, jun['r'] + 20, np.hypot(X - jun['x'], Z - jun['z']))
patch = smooth(0.0, 0.3, fbm(X / 26 + 2, Z / 26, 3))
p = patch * np.maximum(FLORA['enseada']['reeds'] * region('enseada', X, Z) + FLORA['reedsElsewhere'], near_jun * 0.8)
k = pick(X, Z, p) & shallows(X, Z, -0.9, 0.15) & (samp(water, X, Z) > 0.4)
emit('reed', X[k], Z[k], rng.uniform(0.7, 1.2, k.sum()), rng.random(k.sum()), 0.0, pad=0)
X, Z = jitter_grid(2.9, -1300, 1300, -1300, 1300)
near_jun = smooth(jun['r'] + 90, jun['r'] + 30, np.hypot(X - jun['x'], Z - jun['z']))
p = smooth(0.08, 0.3, fbm(X / 34 + 31, Z / 34, 3)) * np.maximum(FLORA['enseada']['lilies'] * region('enseada', X, Z), near_jun * 0.3)
k = pick(X, Z, p) & shallows(X, Z, -2.4, -0.5)
a = np.stack([X[k], np.full(k.sum(), 0.035), Z[k], rng.uniform(0.6, 1.3, k.sum()), rng.uniform(0, 2 * np.pi, k.sum()), rng.random(k.sum()), np.ones(k.sum()), np.ones(k.sum())], 1).astype(np.float32)
types['lily'] = a                    # they float: no sinking into the lake bed
print('lily       ', len(a))

# ---- write
off = 0
index = {}
blob = []
for name, a in types.items():
    index[name] = dict(off=off, n=len(a))
    off += len(a) * 32
    blob.append(a)
    print('%-10s %7d' % (name, len(a)))
out = os.path.join(ROOT, 'public', 'assets'); os.makedirs(out, exist_ok=True)
np.concatenate(blob).tofile(os.path.join(out, 'scatter.bin'))
json.dump(index, open(os.path.join(out, 'scatter.json'), 'w'))
print('total', off // 32)
