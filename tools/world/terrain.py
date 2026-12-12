"""Builds the mountain lake: relief per biome, hydraulic erosion, carved river and falls, biome weights,
water mask, baked ambient occlusion and 8-direction horizon maps (for a moving sun).
   python -I tools/world/terrain.py   ->  public/assets/terrain_*.bin, work/terrain.npz, work/terrain.png

Structure, erosion, carving and AO are ported from crossps/world-turtle-3js tools/terrain.py
(MIT License, Copyright (c) 2026 crossps), used with the author's permission.
Deviation: the film bakes one sun shadow; this game has a day cycle, so we bake horizon angles instead."""
import os, sys, json, time
import numpy as np
from numba import njit, prange
from scipy.ndimage import gaussian_filter

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
from noise import fbm, ridged, smooth

WD = json.load(open(os.path.join(ROOT, 'src', 'data', 'world.json')))
XMIN, XMAX, ZMIN, ZMAX, CELL = WD['xmin'], WD['xmax'], WD['zmin'], WD['zmax'], float(WD['cell'])
NX, NZ = int((XMAX - XMIN) / CELL) + 1, int((ZMAX - ZMIN) / CELL) + 1
LAKE_R, LAKE_D = WD['lake']['radius'], WD['lake']['depth']
RIV = WD['river']; FALL = WD['waterfall']

t0 = time.time()
x = XMIN + np.arange(NX) * CELL
z = ZMIN + np.arange(NZ) * CELL
X, Z = np.meshgrid(x, z)              # [iz, ix]
R = np.hypot(X, Z)


def river_x(zz):
    zz = np.asarray(zz, float)
    return RIV['x'] + 90 * np.sin((zz - FALL['z']) / 330.0) + 34 * np.sin((zz - FALL['z']) / 140.0) * smooth(FALL['z'] + 40, FALL['z'] + 300, zz)


D_RIV = np.abs(X - river_x(Z))

# ---------------------------------------------------------------- the lake's outline
ang = np.arctan2(Z, X)
wx = X + 170 * fbm(X / 520, Z / 520, 4) + 45 * fbm(X / 120, Z / 120, 3); wz = Z + 170 * fbm(X / 520 + 9, Z / 520 + 9, 4) + 45 * fbm(X / 120 + 4, Z / 120, 3)
rad = LAKE_R * (1 + 0.34 * fbm(np.cos(ang) * 1.6 + 7, np.sin(ang) * 1.6 - 3, 4) + 0.12 * fbm(np.cos(ang) * 5, np.sin(ang) * 5, 3))
# a long arm reaching toward the falls, and an elongated basin
rad = rad * (1 + 0.55 * np.exp(-((ang - 1.75) / 0.28) ** 2) + 0.25 * np.exp(-((ang + 2.4) / 0.4) ** 2))
F = np.hypot(wx * 0.92, wz * 1.08) / rad             # <1 lake, >1 land

# ---------------------------------------------------------------- biome weights (before relief, like the reference)
# ws alpine (snow & rock), wf conifer forest, wa autumn hillsides, wm meadows/valleys, wb beach
warp = 300 * fbm(X / 900 + 3.1, Z / 900, 4) + 90 * fbm(X / 260, Z / 260 + 9.4, 4)
RW = R + warp
ws = smooth(WD['mountainStart'] + 350, WD['mountainStart'] + 900, RW)
autumn_n = fbm(X / 700 + 21, Z / 700 - 4, 4)
wa = smooth(0.12, 0.30, autumn_n) * smooth(1.08, 1.35, F) * (1 - ws)
wm = smooth(1.55, 1.05, F + 0.25 * fbm(X / 300, Z / 300, 3)) * (1 - ws) * (1 - wa)
wf = np.clip(1 - ws - wa - wm, 0, 1)
print('weights', round(time.time() - t0, 1))

# ---------------------------------------------------------------- relief per biome
bowl = -LAKE_D * np.clip(1 - F, 0, 1) ** 0.62 * (0.8 + 0.4 * fbm(X / 170, Z / 170, 3)) + 1.6 * fbm(X / 22, Z / 22, 3)
shore = (F - 1) * 34
hills = (0.5 + 0.5 * fbm(X / 420, Z / 420, 6)) * 70 * smooth(1.0, 1.6, F) + 40 * (ridged(X / 540 + 7, Z / 540, 6) - 0.35) * smooth(1.2, 1.9, F)
# alpine ranges: the reference's snow relief, rising into a ring around the valley
m = ridged(X / 760 + 2.2, Z / 760 + 8.8, 7)
big = smooth(0.0, 0.55, 0.5 + fbm(X / 1300, Z / 1300 + 5, 3))
hs = 90 + 640 * np.clip(m - 0.18, 0, None) ** 1.25 * (0.55 + 0.6 * big) + 26 * fbm(X / 130, Z / 130, 4)
ring = smooth(WD['mountainStart'], WD['mountainStart'] + 1000, RW)
land = shore + hills + hs * ring + 12 * fbm(X / 90, Z / 90, 4) * smooth(1.0, 1.3, F)
k = smooth(0.97, 1.10, F)
relief = bowl * (1 - k) + land * k
# beaches flatten around the waterline
relief = relief - relief * 0.6 * np.exp(-(relief / 3.0) ** 2) * smooth(0.9, 1.2, F)
# islands
for isl in WD['islands']:
    d = np.hypot(X - isl['x'], Z - isl['z']) / isl['r'] + 0.45 * fbm(X / 70 + isl['x'], Z / 70, 4)
    top = isl['h'] * np.clip(1 - d, 0, 1) ** 0.7 * (0.85 + 0.3 * fbm(X / 30, Z / 30, 3))
    relief = np.where(d < 1.35, np.maximum(relief, top - np.clip(d - 1, 0, None) * 30 - 0.4), relief)
print('relief', round(time.time() - t0, 1), relief.min(), relief.max())


# ---------------------------------------------------------------- hydraulic erosion (droplets) — verbatim from the reference
@njit(cache=True)
def erode(h, mask, n, seed, ins, cap_k, dep_k, ero_k, evap, maxlife):
    np.random.seed(seed)
    nz, nx = h.shape
    dep_map = np.zeros_like(h)
    for it in range(n):
        px = np.random.random() * (nx - 3) + 1
        pz = np.random.random() * (nz - 3) + 1
        if np.random.random() > mask[int(pz), int(px)]:
            continue
        dx = 0.0; dz = 0.0; vel = 1.0; water = 1.0; sed = 0.0
        for life in range(maxlife):
            ix = int(px); iz = int(pz); fx = px - ix; fz = pz - iz
            h00 = h[iz, ix]; h10 = h[iz, ix + 1]; h01 = h[iz + 1, ix]; h11 = h[iz + 1, ix + 1]
            gx = (h10 - h00) * (1 - fz) + (h11 - h01) * fz
            gz = (h01 - h00) * (1 - fx) + (h11 - h10) * fx
            hold = h00 * (1 - fx) * (1 - fz) + h10 * fx * (1 - fz) + h01 * (1 - fx) * fz + h11 * fx * fz
            dx = dx * ins - gx * (1 - ins); dz = dz * ins - gz * (1 - ins)
            ln = np.sqrt(dx * dx + dz * dz)
            if ln < 1e-9:
                break
            dx /= ln; dz /= ln
            px += dx; pz += dz
            if px < 1 or px >= nx - 2 or pz < 1 or pz >= nz - 2:
                break
            jx = int(px); jz = int(pz); gx_ = px - jx; gz_ = pz - jz
            hnew = h[jz, jx] * (1 - gx_) * (1 - gz_) + h[jz, jx + 1] * gx_ * (1 - gz_) + h[jz + 1, jx] * (1 - gx_) * gz_ + h[jz + 1, jx + 1] * gx_ * gz_
            dh = hnew - hold
            cap = max(-dh, 0.05) * vel * water * cap_k
            if sed > cap or dh > 0:
                amt = min(dh, sed) if dh > 0 else (sed - cap) * dep_k
                sed -= amt
                h[iz, ix] += amt * (1 - fx) * (1 - fz); h[iz, ix + 1] += amt * fx * (1 - fz)
                h[iz + 1, ix] += amt * (1 - fx) * fz; h[iz + 1, ix + 1] += amt * fx * fz
                dep_map[iz, ix] += amt
            else:
                amt = min((cap - sed) * ero_k, -dh)
                for oz in range(-1, 3):
                    for ox in range(-1, 3):
                        qz = iz + oz; qx = ix + ox
                        if 0 <= qz < nz and 0 <= qx < nx:
                            wx = max(0.0, 1.6 - np.hypot(ox - fx, oz - fz))
                            h[qz, qx] -= amt * wx * 0.2326
                sed += amt
            vel = np.sqrt(max(vel * vel - dh * 0.8, 0.01))
            vel = min(vel, 6.0)
            water *= (1 - evap)
    return dep_map


hh = (relief / CELL).copy()
emask = np.clip(ws * 1.0 + wf * 0.8 + wa * 0.6 + wm * 0.3, 0, 1) * smooth(1.0, 1.15, F)
before = hh.copy()
dep = erode(hh, emask, 1_400_000, 3, 0.07, 3.2, 0.22, 0.32, 0.018, 64)
delta = gaussian_filter(hh - before, 0.6)
relief = (before + delta) * CELL
dep = gaussian_filter(dep, 1.5)
print('erosion', round(time.time() - t0, 1), 'range', relief.min(), relief.max())

# ---------------------------------------------------------------- carved things (after erosion) — the reference's carve()
water_mask = np.zeros_like(relief)


def carve(center_x, zlo, zhi, half, bank, depth, fadez=90.0, level=0.0):
    """a river: bed below its water level, soft banks"""
    global relief, water_mask
    d = np.abs(X - center_x) + 9 * fbm(X / 45, Z / 45 + 2, 3)
    along = smooth(zlo - fadez, zlo + fadez, Z) * smooth(zhi + 1, zhi - fadez * 0.25, Z)
    k = smooth(half + bank, half, d) * along
    shore_ = np.minimum(relief, level + 2.0 + np.clip(d - half, 0, None) * 0.55)
    relief = relief * (1 - k) + shore_ * k
    k2 = smooth(half + 3, half - 14, d) * along
    relief = relief * (1 - k2) + (level - depth) * k2
    if level == 0.0:
        water_mask = np.maximum(water_mask, k2)
    return k2


# lower river: from the falls down to the lake, at lake level
carve(river_x(Z), RIV['zLake'] - 200, FALL['z'] + 10, 22.0, 90.0, 3.5, 60.0)
# plunge pool below the falls
pool = np.hypot(X - river_x(FALL['z']), (Z - (FALL['z'] - 60)) * 1.15) + 8 * fbm(X / 40, Z / 40, 3)
k = smooth(85, 60, pool)
relief = relief * (1 - k) + np.minimum(relief, -6.0) * k
water_mask = np.maximum(water_mask, k)
# the hanging valley above the falls: its stream sits on a plateau, so its water is a mask (like the reference's oasis)
PL = RIV['plateau']
lip = smooth(220, 80, np.abs(X - river_x(FALL['z'])))
up = smooth(FALL['z'] - 10, FALL['z'] + 30, Z)
plateau = up * smooth(RIV['zEnd'] + 200, RIV['zEnd'], Z)
relief = np.where(plateau * lip > 0, np.maximum(relief, (PL + 4 + 5 * fbm(X / 50, Z / 50, 3)) * plateau * lip + relief * (1 - plateau * lip)), relief)
upper = carve(river_x(Z), FALL['z'] + 5, RIV['zEnd'], 16.0, 70.0, 2.0, 40.0, level=PL)
oasis = smooth(18, 10, D_RIV) * smooth(FALL['z'] - 2, FALL['z'] + 12, Z) * smooth(RIV['zEnd'], RIV['zEnd'] - 30, Z)
relief = relief * (1 - oasis) + (PL - 1.0) * oasis
# sea level water
sea = smooth(0.4, -0.6, relief)
water_mask = np.maximum(water_mask * smooth(1.0, -0.5, relief), sea)
water_mask = np.maximum(water_mask, oasis)
# beach weight: just above the water line around the lake
wb = smooth(4.5, 1.2, relief) * smooth(-2.0, 0.6, relief) * smooth(1.35, 1.0, F) * smooth(-0.15, 0.2, fbm(X / 160 + 31, Z / 160, 4))
print('carved', round(time.time() - t0, 1))

relief = relief.astype(np.float32)
H = relief.astype(np.float64)


# ---------------------------------------------------------------- baked light
@njit(cache=True, parallel=True)
def horizons(h, cell, ndir):
    """max elevation angle of the skyline in ndir azimuths (0 = +x, counter-clockwise toward +z)"""
    nz, nx = h.shape
    out = np.zeros((nz, nx, ndir))
    for iz in prange(nz):
        for ix in range(nx):
            y0 = h[iz, ix] + 2.0
            for d in range(ndir):
                a = d * 6.283185307 / ndir
                dx = np.cos(a); dz = np.sin(a)
                best = 0.0; t = cell * 1.5
                for k in range(110):
                    px = ix + dx * t / cell; pz = iz + dz * t / cell
                    if px < 0 or px >= nx - 1 or pz < 0 or pz >= nz - 1:
                        break
                    jx = int(px); jz = int(pz); fx = px - jx; fz = pz - jz
                    hh_ = h[jz, jx] * (1 - fx) * (1 - fz) + h[jz, jx + 1] * fx * (1 - fz) + h[jz + 1, jx] * (1 - fx) * fz + h[jz + 1, jx + 1] * fx * fz
                    s = (hh_ - y0) / t
                    if s > best:
                        best = s
                    t += max(cell, t * 0.045)
                    if t > 3500:
                        break
                out[iz, ix, d] = np.arctan(best) / 1.5707963
    return out


@njit(cache=True, parallel=True)
def ambient(h, cell):
    nz, nx = h.shape
    out = np.ones((nz, nx))
    for iz in prange(nz):
        for ix in range(nx):
            y0 = h[iz, ix] + 0.5
            acc = 0.0
            for d in range(10):
                a = d * 0.62831853 + 0.17
                dx = np.cos(a); dz = np.sin(a)
                best = 0.0
                t = cell
                for k in range(12):
                    jx = int(round(ix + dx * t / cell)); jz = int(round(iz + dz * t / cell))
                    if jx < 0 or jx >= nx or jz < 0 or jz >= nz:
                        break
                    s = (h[jz, jx] - y0) / t
                    if s > best:
                        best = s
                    t *= 1.45
                acc += best / np.sqrt(1 + best * best)
            out[iz, ix] = 1.0 - acc / 10.0
    return out


hz = horizons(np.maximum(H, 0.0), CELL, 8)
hz = np.stack([gaussian_filter(hz[..., i], 0.8) for i in range(8)], -1)
ao = ambient(np.maximum(H, -0.5), CELL)
print('light', round(time.time() - t0, 1))

# ---------------------------------------------------------------- write
out = os.path.join(ROOT, 'public', 'assets'); work = os.path.join(ROOT, 'work')
os.makedirs(out, exist_ok=True); os.makedirs(work, exist_ok=True)
np.ascontiguousarray(relief, np.float32).tofile(os.path.join(out, 'terrain_relief.bin'))


def rgba(a, b, c, d):
    return (np.clip(np.stack([a, b, c, d], -1), 0, 1) * 255 + 0.5).astype(np.uint8)


rgba(wf, wa, ws, wm).tofile(os.path.join(out, 'terrain_ma.bin'))
rgba(wb, oasis, np.zeros_like(wb), water_mask).tofile(os.path.join(out, 'terrain_mb.bin'))
dep_n = np.clip(gaussian_filter(dep, 1.0) / (np.percentile(dep, 99.3) + 1e-9), 0, 1)
rgba(np.ones_like(ao), ao, dep_n, np.zeros_like(ao)).tofile(os.path.join(out, 'terrain_light.bin'))
(np.clip(hz, 0, 1) * 255 + 0.5).astype(np.uint8).reshape(NZ, NX, 2, 4).transpose(2, 0, 1, 3).tofile(os.path.join(out, 'terrain_hz.bin'))
json.dump(dict(nx=NX, nz=NZ, xmin=XMIN, zmin=ZMIN, cell=CELL, plateau=PL), open(os.path.join(out, 'terrain.json'), 'w'))
np.savez_compressed(os.path.join(work, 'terrain.npz'), relief=relief, wf=wf.astype(np.float32), wa=wa.astype(np.float32),
                    ws=ws.astype(np.float32), wm=wm.astype(np.float32), wb=wb.astype(np.float32), water=water_mask.astype(np.float32),
                    oasis=oasis.astype(np.float32), ao=ao.astype(np.float32), F=F.astype(np.float32))

# ---------------------------------------------------------------- a map to look at
from PIL import Image
cols = np.array([[30, 70, 40], [190, 130, 40], [228, 234, 244], [90, 150, 60]], float)
rgb = sum(w[..., None] * c for w, c in zip((wf, wa, ws, wm), cols))
gzz, gxx = np.gradient(H, CELL)
nrm = np.dstack([-gxx, np.ones_like(H), -gzz]); nrm /= np.linalg.norm(nrm, axis=2, keepdims=True)
sun = np.array(WD['sunBake'], float); sun /= np.linalg.norm(sun)
lam = np.clip(nrm @ sun, 0, 1)
rgb = rgb * (0.28 + 0.95 * lam[..., None]) * (0.5 + 0.5 * ao[..., None])
rgb = rgb * (1 - wb[..., None]) + wb[..., None] * np.array([214, 190, 140.0])
rgb = np.where(water_mask[..., None] > 0.5, np.array([30, 110, 160.0]), rgb)
Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8)).resize((NX // 2, NZ // 2), Image.LANCZOS).save(os.path.join(work, 'terrain.png'))
print('done', round(time.time() - t0, 1))
