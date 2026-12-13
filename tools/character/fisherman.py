"""The fisherman: skeleton and modular pieces as SDF fields.

Coordinates: metres, +Y up, facing +Z, the character's left is +X. T-pose, every bone has an identity
rest rotation, so a joint's offset from its parent is just the difference of world positions.
Shape language from `Fisherman_ex/` (top-heavy, big jacket, short thin legs, big hands and boots,
beanie, big beard) with its own palette and details. Palette slots are listed in SLOTS; the game's
shader holds the colours, so every slot can be re-tinted for customisation.
"""
import numpy as np

from sdf import Box, Clip, Cut, Ellipsoid, Fn, Half, Ring, RoundCone, Shell, Sphere, Union, Xform, mirror, rot_x

# palette slot ids (must match src/character/painted.js)
SLOTS = dict(skin=0, eye=1, mouth=2, hair=3, beanie=4, jacket=5, cuff=6, collar=7, shirt=8,
             pants=9, belt=10, buckle=11, boots=12, sole=13)

# ------------------------------------------------------------------ skeleton
P = 'mixamorig:'
J = {}      # name -> (parent, world position)


def joint(name, parent, pos):
    J[name] = (parent, tuple(float(v) for v in pos))


def side(name, parent, pos):
    """Left joint and its mirror."""
    joint(P + 'Left' + name, (P + 'Left' + parent) if parent and not parent.startswith(P) else parent, pos)
    joint(P + 'Right' + name, (P + 'Right' + parent) if parent and not parent.startswith(P) else parent, mirror(pos))


joint(P + 'Hips', None, (0, 0.70, 0))
joint(P + 'Spine', P + 'Hips', (0, 0.80, 0.0))
joint(P + 'Spine1', P + 'Spine', (0, 0.92, 0.0))
joint(P + 'Spine2', P + 'Spine1', (0, 1.04, 0.0))
joint(P + 'Neck', P + 'Spine2', (0, 1.24, 0.0))
joint(P + 'Head', P + 'Neck', (0, 1.34, 0.02))
joint(P + 'HeadTop_End', P + 'Head', (0, 1.62, 0.02))

side('Shoulder', P + 'Spine2', (0.06, 1.18, 0))
side('Arm', 'Shoulder', (0.21, 1.18, 0))
side('ForeArm', 'Arm', (0.46, 1.18, 0))
side('Hand', 'ForeArm', (0.69, 1.18, 0))
FINGERS = {  # name: (z offset, y offset, segment lengths)
    'Index': (0.032, 0.0, (0.038, 0.030, 0.024)),
    'Middle': (0.0, 0.0, (0.041, 0.032, 0.025)),
    'Ring': (-0.030, 0.0, (0.038, 0.030, 0.024)),
    'Pinky': (-0.056, -0.002, (0.030, 0.024, 0.020)),
}
for f, (z, y, segs) in FINGERS.items():
    x = 0.80 if f != 'Pinky' else 0.79
    parent = 'Hand'
    for i in range(4):
        side(f'Hand{f}{i + 1}', parent, (x, 1.18 + y, z))
        parent = f'Hand{f}{i + 1}'
        if i < 3:
            x += segs[i]
# thumb: forward (+z) and out, slightly down
for i, p in enumerate([(0.715, 1.172, 0.035), (0.738, 1.165, 0.068), (0.760, 1.160, 0.094), (0.778, 1.157, 0.115)]):
    side(f'HandThumb{i + 1}', 'Hand' if i == 0 else f'HandThumb{i}', p)

side('UpLeg', P + 'Hips', (0.10, 0.66, 0))
side('Leg', 'UpLeg', (0.10, 0.37, 0.005))
side('Foot', 'Leg', (0.10, 0.10, -0.01))
side('ToeBase', 'Foot', (0.10, 0.03, 0.12))
side('Toe_End', 'ToeBase', (0.10, 0.03, 0.20))

# extras (not in Mixamo clips, ignored by the retargeter)
joint('beard1', P + 'Head', (0, 1.31, 0.11))
joint('beard2', 'beard1', (0, 1.22, 0.14))
joint('beanieTip', P + 'Head', (0, 1.66, -0.03))
joint('pony1', P + 'Head', (0, 1.47, -0.125))
joint('pony2', 'pony1', (0, 1.39, -0.185))
joint('socket_hand_R', P + 'RightHand', (-0.755, 1.145, 0.0))
joint('socket_hand_L', P + 'LeftHand', (0.755, 1.145, 0.0))
joint('socket_back', P + 'Spine2', (0, 1.08, -0.22))
joint('socket_belt', P + 'Hips', (-0.17, 0.76, 0.02))

L = lambda n: P + 'Left' + n
R = lambda n: P + 'Right' + n
B = lambda n: P + n


def both(make, name, *pts, **kw):
    """A primitive on the left with bone Left<name>, and its mirror on the right."""
    out = [make(*pts, bone=L(name), **kw)]
    m = [mirror(p) if isinstance(p, tuple) and len(p) == 3 else p for p in pts]
    out.append(make(*m, bone=R(name), **kw))
    return out


# ------------------------------------------------------------------ body (skin, hidden under clothes)
NOSE = (0.0, 1.425, 0.155)


def body_parts(kind='m'):
    """The skin. kind 'f' has a smaller nose and a narrower jaw (the body warp does the rest)."""
    f = kind == 'f'
    # head: an egg with a big nose and small ears
    head = [
        (Ellipsoid((0, 1.445, 0.025), (0.104, 0.138, 0.114), bone=B('Head')), 0.0),
        (Ellipsoid((0, 1.385, 0.050 if f else 0.055), (0.074, 0.068, 0.080) if f else (0.088, 0.075, 0.085), bone=B('Head')), 0.03),  # jaw
        (RoundCone((0, 1.475, 0.118), (0, 1.437, 0.142) if f else (0, 1.425, 0.150), 0.013 if f else 0.020, 0.020 if f else 0.036, bone=B('Head')), 0.02),  # nose
        (Sphere((0, 1.435, 0.143) if f else NOSE, 0.021 if f else 0.038, bone=B('Head')), 0.012),
        (Ellipsoid((0.103, 1.44, 0.005), (0.018, 0.034, 0.024), bone=B('Head')), 0.012),
        (Ellipsoid((-0.103, 1.44, 0.005), (0.018, 0.034, 0.024), bone=B('Head')), 0.012),
        (RoundCone((0, 1.21, 0.0), (0, 1.36, 0.02), 0.062, 0.058, bone=B('Neck')), 0.03),
    ]
    torso = [
        (Ellipsoid((0, 0.735, 0), (0.13, 0.08, 0.10), bone=B('Hips')), 0.0),
        (Ellipsoid((0, 0.83, 0.005), (0.16, 0.11, 0.12), bone=B('Spine')), 0.05),
        (Ellipsoid((0, 0.96, 0.01), (0.19, 0.12, 0.135), bone=B('Spine1')), 0.05),
        (Ellipsoid((0, 1.10, 0.005), (0.22, 0.13, 0.145), bone=B('Spine2')), 0.05),
    ]
    torso += [(p, 0.05) for p in both(Ellipsoid, 'Shoulder', (0.14, 1.17, 0), (0.09, 0.065, 0.075))]
    arms = []
    arms += both(RoundCone, 'Arm', (0.19, 1.18, 0), (0.46, 1.18, 0), 0.062, 0.050)
    arms += both(RoundCone, 'ForeArm', (0.46, 1.18, 0), (0.67, 1.18, 0), 0.054, 0.040)
    arms += both(Ellipsoid, 'Hand', (0.745, 1.180, 0.0), (0.062, 0.028, 0.054))
    hands = []
    for f, (z, y, segs) in FINGERS.items():
        x = 0.80 if f != 'Pinky' else 0.79
        r = 0.0175 if f != 'Pinky' else 0.015
        for i in range(3):
            a, b = (x, 1.18 + y, z), (x + segs[i], 1.18 + y, z)
            hands += both(RoundCone, f'Hand{f}{i + 1}', a, b, r * (1 - 0.06 * i), r * (1 - 0.06 * (i + 1)))
            x += segs[i]
        hands += both(RoundCone, 'Hand', (0.76, 1.18, z), (0.80 if f != 'Pinky' else 0.79, 1.18 + y, z), r, r)
    tp = [(0.715, 1.172, 0.035), (0.738, 1.165, 0.068), (0.760, 1.160, 0.094), (0.778, 1.157, 0.115)]
    hands += both(RoundCone, 'HandThumb1', (0.70, 1.175, 0.01), tp[1], 0.024, 0.019)
    hands += both(RoundCone, 'HandThumb2', tp[1], tp[2], 0.019, 0.017)
    hands += both(RoundCone, 'HandThumb3', tp[2], tp[3], 0.017, 0.015)
    legs = []
    legs += both(RoundCone, 'UpLeg', (0.10, 0.66, 0), (0.10, 0.37, 0.005), 0.065, 0.050)
    legs += both(RoundCone, 'Leg', (0.10, 0.37, 0.005), (0.10, 0.10, -0.01), 0.048, 0.038)
    legs += both(Ellipsoid, 'Foot', (0.10, 0.055, 0.04), (0.042, 0.038, 0.08))
    legs += both(Ellipsoid, 'ToeBase', (0.10, 0.04, 0.13), (0.04, 0.03, 0.05))
    kids = head + torso + [(p, 0.03) for p in arms] + [(p, 0.006) for p in hands] + [(p, 0.03) for p in legs]
    return Union(*kids)


BODY = body_parts()


def body_tint(Pt):
    """Ruddy nose, cheeks and knuckles; pale palms."""
    t = np.ones((len(Pt), 3), np.float32)
    def blob(c, s, rgb, k=1.0):
        w = np.exp(-np.sum((Pt - np.asarray(c, np.float32)) ** 2, axis=1) / (s * s))[:, None] * k
        t[:] = t * (1 - w) + np.asarray(rgb, np.float32) * w
    blob(NOSE, 0.035, (1.18, 0.78, 0.72))
    for sx in (1, -1):
        blob((0.07 * sx, 1.43, 0.10), 0.03, (1.10, 0.86, 0.82), 0.7)
        blob((0.81 * sx, 1.19, 0.0), 0.04, (1.08, 0.86, 0.82), 0.6)
        blob((0.105 * sx, 1.44, 0.005), 0.025, (1.10, 0.85, 0.80), 0.8)
    return t


# ------------------------------------------------------------------ pieces
def piece(name, part, slot, field, voxel, tris, weights, **kw):
    return dict(name=name, part=part, slot=SLOTS[slot], field=field, voxel=voxel, tris=tris, weights=weights, **kw)


HEAD_BONES = [B('Head')]
TORSO_BONES = [B(n) for n in ('Hips', 'Spine', 'Spine1', 'Spine2', 'Neck')] + [s(n) for s in (L, R) for n in ('Shoulder', 'Arm')]
JACKET_BONES = TORSO_BONES + [s('ForeArm') for s in (L, R)]
LEG_BONES = [B('Hips'), B('Spine')] + [s(n) for s in (L, R) for n in ('UpLeg', 'Leg')]
BOOT_BONES = [s(n) for s in (L, R) for n in ('Leg', 'Foot', 'ToeBase')]

# eyes: small glossy dots under the brim
EYE_C = [(0.040, 1.478, 0.128), (-0.040, 1.478, 0.128)]
eyes = Union(*[Ellipsoid(c, (0.0135, 0.019, 0.011)) for c in EYE_C])

# brows: bushy, low
brows = Union(*[RoundCone((0.018 * s, 1.503, 0.140), (0.078 * s, 1.512, 0.118), 0.0135, 0.010) for s in (1, -1)], k=0.004)

# beard: a big round mass from the cheeks over the chest, a groove for the mouth, a split moustache
beard_mass = Union(
    Ellipsoid((0, 1.335, 0.095), (0.122, 0.118, 0.092)),
    (Ellipsoid((0, 1.235, 0.125), (0.102, 0.10, 0.072)), 0.05),
    (Ellipsoid((0, 1.165, 0.135), (0.07, 0.06, 0.05)), 0.05),
    (RoundCone((0.098, 1.47, 0.01), (0.085, 1.35, 0.075), 0.028, 0.05), 0.03),
    (RoundCone((-0.098, 1.47, 0.01), (-0.085, 1.35, 0.075), 0.028, 0.05), 0.03),
    k=0.04)
MOUTH = (0.0, 1.372, 0.165)
beard = Cut(Cut(beard_mass, Ellipsoid((0, 1.445, 0.025), (0.098, 0.13, 0.108)), 0.01),
            Ellipsoid(MOUTH, (0.036, 0.0055, 0.040)), 0.006)
moustache = Union(*[RoundCone((0.004 * s, 1.403, 0.178), (0.07 * s, 1.378, 0.140), 0.021, 0.015) for s in (1, -1)], k=0.012)
mouth = Ellipsoid((0, 1.372, 0.150), (0.040, 0.016, 0.022))

# beanie: tall watch cap with a rolled brim and a floppy tip
cap = Clip(Union(Ellipsoid((0, 1.565, 0.005), (0.122, 0.135, 0.128)),
                 (RoundCone((0, 1.64, -0.01), (0, 1.70, -0.05), 0.075, 0.042), 0.05), k=0.0),
           Half((0, 1.525, 0), (0, -1, 0)), 0.006)
brim = Ring((0, 1.538, 0.005), 'y', 0.118, 0.125, 0.020, 0.026, 0.018)
# tilted back: the brim sits higher over the brows and low over the nape
beanie = Xform(Union(cap, (brim, 0.008)), (0, 1.53, 0), rot_x(-0.24))

# hair: thick at the nape and over the ears, under the beanie
hair = Clip(Clip(Cut(Union(Ellipsoid((0, 1.445, 0.012), (0.116, 0.150, 0.126)),
                           (Ellipsoid((0, 1.36, -0.05), (0.10, 0.07, 0.08)), 0.04), k=0.0),
                     Ellipsoid((0, 1.445, 0.025), (0.098, 0.13, 0.106)), 0.004),
                 Fn(lambda Q: Q[:, 2] - 0.02 + (Q[:, 1] - 1.40) * 0.6, (-1, -1, -1), (1, 2, 1)), 0.02),
            Half((0, 1.33, 0), (0, -1, 0)), 0.02)

# jacket: boxy, wide shoulders, open front, sleeves to mid-forearm; a shell so the lining shows
jacket_vol = Union(
    Ellipsoid((0, 1.08, -0.005), (0.275, 0.20, 0.19)),
    (Ellipsoid((0, 0.90, 0.0), (0.245, 0.19, 0.175)), 0.06),
    (Ellipsoid((0, 0.77, 0.0), (0.225, 0.10, 0.165)), 0.05),
    (Ellipsoid((0.20, 1.165, -0.005), (0.13, 0.09, 0.115)), 0.06),
    (Ellipsoid((-0.20, 1.165, -0.005), (0.13, 0.09, 0.115)), 0.06),
    (RoundCone((0.22, 1.175, -0.005), (0.55, 1.18, 0.0), 0.098, 0.080), 0.05),
    (RoundCone((-0.22, 1.175, -0.005), (-0.55, 1.18, 0.0), 0.098, 0.080), 0.05),
    k=0.0)
JACKET_T = 0.016


def front_opening(Pt):
    """V-shaped gap down the front: narrow at the hem, wide at the collar."""
    y = Pt[:, 1]
    w = 0.055 + np.clip((y - 0.72) / 0.48, 0, 1) ** 1.4 * 0.10
    return np.maximum(np.abs(Pt[:, 0]) - w, 0.02 - Pt[:, 2])


jacket = Clip(Clip(Cut(Cut(Shell(jacket_vol, JACKET_T),
                           Fn(front_opening, (-0.3, 0.6, -0.1), (0.3, 1.35, 0.3)), 0.012),
                       Fn(lambda Q: np.maximum(np.hypot(Q[:, 0], Q[:, 2] + 0.01) - 0.105, 1.19 - Q[:, 1]),
                          (-0.2, 1.1, -0.2), (0.2, 1.5, 0.2)), 0.02),
                   Half((0, 0.70, 0), (0, -1, 0)), 0.004),
              Fn(lambda Q: np.abs(Q[:, 0]) - 0.555, (-1, -1, -1), (1, 2, 1)), 0.004)


def jacket_lining(Pt):
    return np.clip(-jacket_vol(Pt) / JACKET_T, 0, 1)


cuffs = Union(*[Ring((0.555 * s, 1.18, 0.0), 'x', 0.072, 0.072, 0.022, 0.034, 0.015) for s in (1, -1)])
# fleece collar: thick roll around the back and sides of the neck, open at the front
collar = Cut(Union(Ring((0, 1.215, -0.02), 'y', 0.150, 0.140, 0.048, 0.050, 0.044),
                   (Ellipsoid((0, 1.24, -0.10), (0.15, 0.07, 0.07)), 0.04), k=0.0),
             Fn(lambda Q: -0.04 - Q[:, 2] + np.abs(Q[:, 0]) * 0.15, (-0.3, 1.0, -0.1), (0.3, 1.5, 0.3)), 0.03)

# shirt: striped sweater, tucked in, crew neck
shirt = Clip(Union(
    Ellipsoid((0, 1.08, 0.0), (0.24, 0.17, 0.165)),
    (Ellipsoid((0, 0.90, 0.01), (0.21, 0.16, 0.152)), 0.06),
    (Ellipsoid((0, 0.79, 0.0), (0.175, 0.07, 0.135)), 0.04),
    (RoundCone((0, 1.19, 0.0), (0, 1.25, 0.0), 0.075, 0.068), 0.04),
    (Ellipsoid((0.14, 1.172, 0.0), (0.105, 0.080, 0.090)), 0.04),
    (Ellipsoid((-0.14, 1.172, 0.0), (0.105, 0.080, 0.090)), 0.04),
    (RoundCone((0.18, 1.17, 0), (0.42, 1.18, 0), 0.07, 0.058), 0.04),
    (RoundCone((-0.18, 1.17, 0), (-0.42, 1.18, 0), 0.07, 0.058), 0.04),
    k=0.0), Half((0, 0.765, 0), (0, -1, 0)), 0.004)

# pants and belt
pants = Clip(Union(
    Ellipsoid((0, 0.74, 0.0), (0.168, 0.09, 0.128)),
    (Ellipsoid((0, 0.80, 0.0), (0.172, 0.05, 0.132)), 0.03),
    (Ellipsoid((0, 0.665, 0.0), (0.135, 0.085, 0.115)), 0.05),
    (RoundCone((0.10, 0.68, 0.0), (0.10, 0.37, 0.006), 0.084, 0.068), 0.05),
    (RoundCone((-0.10, 0.68, 0.0), (-0.10, 0.37, 0.006), 0.084, 0.068), 0.05),
    (RoundCone((0.10, 0.37, 0.006), (0.10, 0.12, -0.005), 0.068, 0.062), 0.02),
    (RoundCone((-0.10, 0.37, 0.006), (-0.10, 0.12, -0.005), 0.068, 0.062), 0.02),
    k=0.0), Half((0, 0.83, 0), (0, 1, 0)), 0.004)
belt = Ring((0, 0.778, 0.0), 'y', 0.172, 0.133, 0.012, 0.024, 0.006)
buckle = Cut(Box((0, 0.778, 0.143), (0.032, 0.026, 0.008), 0.005),
             Box((0, 0.778, 0.153), (0.020, 0.014, 0.008), 0.002), 0.002)

# rubber boots: wide shaft to mid-shin, round toe, chunky sole
def boot(s):
    return Union(
        RoundCone((0.10 * s, 0.315, -0.008), (0.10 * s, 0.10, -0.004), 0.078, 0.074),
        (Ring((0.10 * s, 0.31, -0.008), 'y', 0.080, 0.080, 0.012, 0.018, 0.010), 0.006),
        (Ellipsoid((0.10 * s, 0.085, 0.05), (0.086, 0.07, 0.14)), 0.05),
        k=0.0)


boots = Clip(Union(boot(1), boot(-1)), Half((0, 0.03, 0), (0, -1, 0)), 0.01)
soles = Union(*[Clip(Ellipsoid((0.10 * s, 0.035, 0.05), (0.094, 0.04, 0.155)), Half((0, 0.0, 0), (0, -1, 0)), 0.006)
                for s in (1, -1)])


# ------------------------------------------------------------------ morph targets
def _rot_x(Pt, pivot, ang, w):
    """Rotate points about an x-axis line through pivot by ang*w (per point)."""
    q = Pt - np.asarray(pivot, np.float32)
    a = ang * w
    c, s = np.cos(a), np.sin(a)
    y = q[:, 1] * c - q[:, 2] * s
    z = q[:, 1] * s + q[:, 2] * c
    return np.stack([np.zeros_like(y), y - q[:, 1], z - q[:, 2]], axis=1)


JAW_PIVOT = (0, 1.42, 0.0)


def jaw_w(Pt):
    return np.clip((1.392 - Pt[:, 1]) / 0.03, 0, 1)


def smile_w(Pt):
    return np.clip((np.abs(Pt[:, 0]) - 0.02) / 0.05, 0, 1) * np.exp(-((Pt[:, 1] - 1.39) / 0.04) ** 2)


MORPHS = {
    'eyes': {
        'blink': lambda Q: np.stack([np.zeros(len(Q)), (1.478 - Q[:, 1]) * 0.9, np.zeros(len(Q))], 1),
        'smile': lambda Q: np.stack([np.zeros(len(Q)), (1.470 - Q[:, 1]) * 0.45, np.zeros(len(Q))], 1),
    },
    'brows': {
        'browUp': lambda Q: np.stack([np.zeros(len(Q)), np.full(len(Q), 0.014), np.full(len(Q), -0.003)], 1),
        'browAngry': lambda Q: np.stack([np.zeros(len(Q)), -0.012 * np.clip(1 - (np.abs(Q[:, 0]) - 0.01) / 0.07, 0, 1),
                                         0.004 * np.ones(len(Q))], 1),
    },
    'beard': {
        'jawOpen': lambda Q: _rot_x(Q, JAW_PIVOT, 0.22, jaw_w(Q)),
        'smile': lambda Q: np.stack([0.006 * np.sign(Q[:, 0]) * smile_w(Q), 0.012 * smile_w(Q), np.zeros(len(Q))], 1),
    },
    'moustache': {
        'smile': lambda Q: np.stack([0.004 * np.sign(Q[:, 0]) * smile_w(Q), 0.014 * smile_w(Q), np.zeros(len(Q))], 1),
        'jawOpen': lambda Q: np.stack([np.zeros(len(Q)), np.full(len(Q), 0.003), np.zeros(len(Q))], 1),
    },
    'mouth': {
        'jawOpen': lambda Q: np.stack([np.zeros(len(Q)), np.where(Q[:, 1] < 1.372, -0.024, 0.0), np.zeros(len(Q))], 1),
        'smile': lambda Q: np.stack([np.zeros(len(Q)), 0.008 * np.clip(np.abs(Q[:, 0]) / 0.04, 0, 1), np.zeros(len(Q))], 1),
    },
}


def beard_weights(Pt):
    """Upper beard on the head; below the mouth it hangs from beard1, the tip from beard2."""
    y = Pt[:, 1]
    w2 = np.clip((1.24 - y) / 0.08, 0, 1)
    w1 = np.clip((1.36 - y) / 0.08, 0, 1) - w2 * 0.5
    w1 = np.clip(w1, 0, 1)
    w0 = np.clip(1 - w1 - w2, 0, 1)
    return [(B('Head'), w0), ('beard1', w1), ('beard2', w2)]


def beanie_weights(Pt):
    w = np.clip((Pt[:, 1] - 1.63) / 0.06, 0, 1) * 0.8
    return [(B('Head'), 1 - w), ('beanieTip', w)]


V = 0.006   # default voxel
PIECES = [
    piece('body', 'body', 'skin', BODY, 0.0045, 9000, 'own', tint=body_tint),
    piece('eyes', 'face', 'eye', eyes, 0.0018, 300, [B('Head')], remesh=False),
    piece('mouth', 'face', 'mouth', mouth, 0.003, 200, [B('Head')], remesh=False, cull=False, cover=False),
    piece('brows', 'face', 'hair', brows, 0.0025, 500, [B('Head')], remesh=False),
    piece('beard', 'beard', 'hair', beard, 0.005, 3200, beard_weights),
    piece('moustache', 'beard', 'hair', moustache, 0.003, 700, [B('Head')], remesh=False),
    piece('hair', 'hair', 'hair', hair, 0.005, 1600, [B('Head'), B('Neck')]),
    piece('beanie', 'hat', 'beanie', beanie, 0.005, 2600, beanie_weights),
    piece('jacket', 'torso', 'jacket', jacket, 0.005, 7000, JACKET_BONES, aux=jacket_lining, remesh=False),
    piece('cuffs', 'torso', 'cuff', cuffs, 0.004, 1200, [s(n) for s in (L, R) for n in ('Arm', 'ForeArm')], remesh=False),
    piece('collar', 'torso', 'collar', collar, 0.006, 1500, [B('Spine2'), B('Neck')] + [s('Shoulder') for s in (L, R)]),
    piece('shirt', 'torso', 'shirt', shirt, 0.006, 2600, TORSO_BONES),
    piece('pants', 'legs', 'pants', pants, 0.006, 2600, LEG_BONES),
    piece('belt', 'legs', 'belt', belt, 0.004, 900, [B('Hips'), B('Spine')]),
    piece('buckle', 'legs', 'buckle', buckle, 0.002, 300, [B('Hips')], remesh=False),
    piece('boots', 'feet', 'boots', boots, 0.006, 2600, BOOT_BONES),
    piece('soles', 'feet', 'sole', soles, 0.005, 900, BOOT_BONES),
]
