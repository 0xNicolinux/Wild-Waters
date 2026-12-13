"""Body types. Every piece (skin and clothes) of the fisherman is defined once in `fisherman.py`, in the
"source" space of body 'm'. Another body is a smooth space warp M: target point -> source point, so the
fields are read as field(M(P)): longer legs, narrower shoulders and waist, slimmer limbs, a bust. Skin,
clothes, joints and morph targets all go through the same warp, so any garment fits any body.
Body-specific features (face, lashes, hair) are added in source space before the warp.
"""
import numpy as np
from scipy.interpolate import PchipInterpolator

import fisherman as F
from sdf import Clip, Cut, Ellipsoid, Fn, Node, RoundCone, Union

B = F.B


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3 - 2 * t)


class BodyWarp:
    """Target -> source map for a body type. Identity when `params` is None."""

    def __init__(self, p=None):
        self.p = p
        if p is None:
            return
        self.Y = PchipInterpolator(*zip(*p['y']))
        self.SX = PchipInterpolator(*zip(*p['sx']))
        self.SZ = PchipInterpolator(*zip(*p['sz']))
        self.KL = PchipInterpolator(*zip(*p['leg_k']))

    def __call__(self, P):
        if self.p is None:
            return P
        p = self.p
        x, y, z = P[:, 0], P[:, 1], P[:, 2]
        ax = np.abs(x)
        sg = np.where(x < 0, -1.0, 1.0)
        sx, sz = self.SX(y), self.SZ(y)
        # torso / head / arms: scaled about the centre line, then the arm continues at its own length scale
        a = p['arm_start']
        xt = np.where(ax < a, ax / sx, a / sx + (ax - a) / p['arm_len'])
        ys = self.Y(y)
        zs = z / sz
        # bust: pushes the chest front (and everything over it) forward
        b = p['bust']
        g = np.exp(-((ax - b[1]) / b[3]) ** 2 - ((y - b[2]) / b[3]) ** 2) * smooth(0.0, 0.10, z) * b[0]
        # arms: thickness scaled about the arm axis
        wa = smooth(a - 0.01, a + 0.07, ax)
        ys = ys * (1 - wa) + (p['arm_y'][1] + (y - p['arm_y'][0]) / p['arm_k']) * wa
        zs = (zs - g * (1 - wa)) * (1 - wa) + (z / p['arm_k']) * wa
        # legs: thickness scaled about each leg's axis, below the hips
        wl = smooth(p['hip_blend'][0], p['hip_blend'][1], y)
        kl = self.KL(y)
        lx = ax / kl + smooth(0.0, 0.06, ax) * (p['leg_x'][1] - p['leg_x'][0] / kl)
        xt = xt * (1 - wl) + lx * wl
        zs = zs * (1 - wl) + (z / kl) * wl
        return np.stack([sg * xt, ys, zs], 1).astype(np.float32)

    def jacobian(self, P, e=1e-4):
        """dM/dP per point, (N, 3, 3) with J[:, i, j] = d src_i / d target_j."""
        J = np.zeros((len(P), 3, 3), np.float32)
        for j in range(3):
            d = np.zeros(3, np.float32)
            d[j] = e
            J[:, :, j] = (self(P + d) - self(P - d)) / (2 * e)
        return J

    def forward(self, S, iters=30):
        """Source -> target (inverse of M) by Newton's method."""
        S = np.asarray(S, np.float32)
        if self.p is None:
            return S.copy()
        P = S.copy()
        for _ in range(iters):
            r = self(P) - S
            if np.abs(r).max() < 1e-6:
                break
            P = P - np.linalg.solve(self.jacobian(P), r[..., None])[..., 0]
        return P


class Warp(Node):
    """A source-space field seen through a body warp."""

    def __init__(self, a, warp):
        self.a, self.w = a, warp
        lo, hi = a.lo, a.hi
        g = np.stack(np.meshgrid(*[np.linspace(lo[i], hi[i], 7) for i in range(3)], indexing='ij'), -1).reshape(-1, 3)
        t = warp.forward(g)
        self.lo, self.hi = t.min(0) - 0.02, t.max(0) + 0.02

    def eval(self, P):
        return self.a.eval(self.w(P))


FEMALE = dict(
    # (target y, source y): longer legs, shorter torso, same head
    y=[(-0.3, -0.3), (0.0, 0.0), (0.10, 0.10), (0.40, 0.37), (0.72, 0.66), (0.84, 0.78), (1.21, 1.18), (1.27, 1.24),
       (1.60, 1.58), (2.1, 2.08)],
    # width and depth factors (target / source) by target height
    sx=[(-0.3, 0.92), (0.30, 0.92), (0.60, 1.0), (0.84, 0.97), (0.96, 0.80), (1.12, 0.84), (1.21, 0.84), (1.30, 0.86),
        (1.45, 0.92), (2.1, 0.92)],
    sz=[(-0.3, 0.92), (0.60, 0.96), (0.84, 0.95), (0.96, 0.84), (1.12, 0.86), (1.21, 0.86), (1.30, 0.90), (1.45, 0.95),
        (2.1, 0.95)],
    leg_k=[(-0.3, 0.90), (0.30, 0.90), (0.37, 0.84), (0.72, 0.88), (2.1, 0.88)],
    leg_x=(0.093, 0.10),            # leg axis x: target, source
    hip_blend=(0.80, 0.66),         # legs mapping fades in below this (target y)
    arm_start=0.172, arm_len=0.95, arm_k=0.84, arm_y=(1.21, 1.18),
    bust=(0.030, 0.085, 1.10, 0.068),   # strength, x, y, size (target)
)

# ------------------------------------------------------------------ body 'f' features (source space)
EYE_F = [(0.040 * s, 1.479, 0.128) for s in (1, -1)]
eyes_f = Union(*[Ellipsoid(c, (0.0145, 0.021, 0.0115)) for c in EYE_F],
               *[RoundCone((0.047 * s, 1.494, 0.132), (0.066 * s, 1.505, 0.123), 0.0042, 0.0018) for s in (1, -1)],
               *[RoundCone((0.040 * s, 1.499, 0.135), (0.054 * s, 1.511, 0.131), 0.0036, 0.0016) for s in (1, -1)])
brows_f = Union(*[RoundCone((0.020 * s, 1.514, 0.141), (0.050 * s, 1.523, 0.134), 0.0058, 0.0052) for s in (1, -1)],
                *[RoundCone((0.050 * s, 1.523, 0.134), (0.076 * s, 1.514, 0.119), 0.0052, 0.0032) for s in (1, -1)], k=0.003)
MOUTH_F = (0.0, 1.368, 0.129)
mouth_f = Ellipsoid(MOUTH_F, (0.024, 0.0055, 0.009))
pony = Union(RoundCone((0, 1.505, -0.090), (0, 1.462, -0.160), 0.034, 0.042),
             (RoundCone((0, 1.462, -0.160), (0, 1.372, -0.196), 0.042, 0.032), 0.02),
             (RoundCone((0, 1.372, -0.196), (0, 1.300, -0.182), 0.032, 0.010), 0.02), k=0.0)
fringe = Union(Ellipsoid((0.018, 1.532, 0.102), (0.088, 0.016, 0.036)),
               *[(RoundCone((0.094 * s, 1.505, 0.040), (0.090 * s, 1.405, 0.068), 0.021, 0.009), 0.015) for s in (1, -1)],
               k=0.0)
# full cap of hair (shows when the hat is off), hairline over the forehead, parted volume on top
cap_f = Clip(Cut(Ellipsoid((0, 1.462, 0.008), (0.114, 0.150, 0.124)), Ellipsoid((0, 1.445, 0.025), (0.098, 0.13, 0.106)), 0.004),
             Fn(lambda Q: 1.508 - Q[:, 1] + np.maximum(Q[:, 2] - 0.02, 0) * 0.3 - np.maximum(0.02 - Q[:, 2], 0) * 1.4,
                (-1, -1, -1), (1, 3, 1)), 0.02)
hair_f = Union(F.hair, (cap_f, 0.02), (pony, 0.03), (fringe, 0.015))


def hair_f_weights(Ps):
    m = smooth(-0.11, -0.15, Ps[:, 2]) * smooth(1.53, 1.49, Ps[:, 1])
    u = np.clip((1.46 - Ps[:, 1]) / 0.12, 0, 1)
    return [(B('Head'), 1 - m), ('pony1', m * (1 - u)), ('pony2', m * u)]


def body_tint_f(Ps):
    t = np.ones((len(Ps), 3), np.float32)

    def blob(c, s, rgb, k=1.0):
        w = np.exp(-np.sum((Ps - np.asarray(c, np.float32)) ** 2, axis=1) / (s * s))[:, None] * k
        t[:] = t * (1 - w) + np.asarray(rgb, np.float32) * w
    blob((0, 1.368, 0.13), 0.020, (1.30, 0.66, 0.66), 0.9)        # lips
    blob((0, 1.437, 0.145), 0.022, (1.08, 0.88, 0.84), 0.6)       # nose tip
    for sx in (1, -1):
        blob((0.066 * sx, 1.43, 0.105), 0.028, (1.12, 0.84, 0.80), 0.8)   # cheeks
        blob((0.80 * sx, 1.20, 0.0), 0.040, (1.05, 0.90, 0.86), 0.5)      # knuckles
        for f in F.FINGERS:
            tx, ty, tz = F.finger_points(f)[3]
            blob((tx * sx, ty, tz), 0.022, (1.08, 0.86, 0.83), 0.6)
    # freckles across the nose and cheeks
    rng = np.random.default_rng(7)
    for _ in range(26):
        a = rng.uniform(-0.075, 0.075)
        c = (a, 1.447 + rng.uniform(-0.012, 0.012) - abs(a) * 0.2, 0.0)
        blob((c[0], c[1], 0.14 - abs(a) * 0.35), 0.0042, (0.78, 0.62, 0.52), 0.85)
    return t


FEMALE_MORPHS = {
    'mouth': {
        'jawOpen': lambda Q: np.stack([np.zeros(len(Q)), np.where(Q[:, 1] < MOUTH_F[1], -0.020, 0.002), np.zeros(len(Q))], 1),
        'smile': lambda Q: np.stack([np.zeros(len(Q)), 0.007 * np.clip(np.abs(Q[:, 0]) / 0.024, 0, 1) ** 2, np.zeros(len(Q))], 1),
    },
    'eyes': {
        'blink': lambda Q: np.stack([np.zeros(len(Q)), (1.479 - Q[:, 1]) * 0.9 + np.where(Q[:, 1] > 1.49, -0.006, 0), np.zeros(len(Q))], 1),
        'smile': lambda Q: np.stack([np.zeros(len(Q)), (1.471 - Q[:, 1]) * 0.4, np.zeros(len(Q))], 1),
    },
}


def variant(kind):
    """Pieces, skeleton, morphs and defaults for body 'm' or 'f'. Fields and weight/tint/aux functions of
    the pieces take *source* points: the builder maps target points through `warp` first."""
    warp = BodyWarp(FEMALE if kind == 'f' else None)
    body = F.BODY if kind == 'm' else F.body_parts('f')
    swap = {}
    morphs = {k: dict(v) for k, v in F.MORPHS.items()}
    if kind == 'f':
        swap = dict(body=dict(field=body, tint=body_tint_f), hands=dict(tint=body_tint_f), eyes=dict(field=eyes_f), brows=dict(field=brows_f),
                    mouth=dict(field=mouth_f), hair=dict(field=hair_f, weights=hair_f_weights, tris=3200))
        for k, v in FEMALE_MORPHS.items():
            morphs[k] = {**morphs.get(k, {}), **v}
    pieces = []
    for pc in F.PIECES:
        q = {**pc, **swap.get(pc['name'], {})}
        q['src_field'] = q['field']
        q['field'] = Warp(q['field'], warp) if kind == 'f' else q['field']
        pieces.append(q)
    joints = {n: (par, tuple(float(c) for c in warp.forward(np.asarray([pos], np.float32))[0])) for n, (par, pos) in F.J.items()}
    hidden = ['beard'] if kind == 'f' else []
    return dict(kind=kind, warp=warp, body=body, pieces=pieces, joints=joints, morphs=morphs, hidden=hidden)
