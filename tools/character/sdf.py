"""Signed-distance primitives and a tiny CSG tree for character modelling.

Every node evaluates on an (N, 3) float32 array of points and returns N distances (metres).
Nodes carry an axis-aligned bound so unions only evaluate the points near each child, and the
mesher knows how big a grid to make. Far from the surface values are clamped to +-BAND: only the
zero crossing matters to marching cubes.
Formulas after Inigo Quilez, "distance functions" (iquilezles.org/articles/distfunctions).
"""
import numpy as np

BAND = 0.05


def _v(x):
    return np.asarray(x, dtype=np.float32)


def smin(a, b, k):
    """Polynomial smooth minimum (blend radius k metres)."""
    if k <= 0:
        return np.minimum(a, b)
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0.0, 1.0)
    return b + (a - b) * h - k * h * (1.0 - h)


def smax(a, b, k):
    return -smin(-a, -b, k)


class Node:
    lo: np.ndarray
    hi: np.ndarray

    def __call__(self, P):
        return self.eval(_v(P))

    def near(self, P, m):
        return np.all((P >= self.lo - m) & (P <= self.hi + m), axis=1)


# ------------------------------------------------------------------ primitives
class Prim(Node):
    """A primitive with optional extra data: bone (skinning owner), tint (rgb multiplier)."""

    def __init__(self, bone=None, tint=None):
        self.bone, self.tint = bone, tint


class Sphere(Prim):
    def __init__(self, c, r, **kw):
        super().__init__(**kw)
        self.c, self.r = _v(c), float(r)
        self.lo, self.hi = self.c - r, self.c + r

    def eval(self, P):
        return np.linalg.norm(P - self.c, axis=1) - self.r


class Ellipsoid(Prim):
    """Axis-aligned (or rotated by `rot`, a 3x3 world->local matrix) ellipsoid, radii r."""

    def __init__(self, c, r, rot=None, **kw):
        super().__init__(**kw)
        self.c, self.r = _v(c), _v(r)
        self.rot = None if rot is None else _v(rot)
        m = float(self.r.max()) if rot is not None else self.r
        self.lo, self.hi = self.c - m, self.c + m

    def eval(self, P):
        q = P - self.c
        if self.rot is not None:
            q = q @ self.rot.T
        k0 = np.linalg.norm(q / self.r, axis=1)
        k1 = np.linalg.norm(q / (self.r * self.r), axis=1)
        return k0 * (k0 - 1.0) / np.maximum(k1, 1e-9)


class RoundCone(Prim):
    """Capsule from a (radius r1) to b (radius r2)."""

    def __init__(self, a, b, r1, r2=None, **kw):
        super().__init__(**kw)
        self.a, self.b = _v(a), _v(b)
        self.r1, self.r2 = float(r1), float(r1 if r2 is None else r2)
        m = max(self.r1, self.r2)
        self.lo = np.minimum(self.a, self.b) - m
        self.hi = np.maximum(self.a, self.b) + m

    def eval(self, P):
        a, b, r1, r2 = self.a, self.b, self.r1, self.r2
        ba = b - a
        l2 = float(ba @ ba)
        rr = r1 - r2
        a2 = l2 - rr * rr
        il2 = 1.0 / l2
        pa = P - a
        y = pa @ ba
        z = y - l2
        w = pa * l2 - np.outer(y, ba)
        x2 = np.einsum('ij,ij->i', w, w)
        y2 = y * y * l2
        z2 = z * z * l2
        k = np.sign(rr) * rr * rr * x2
        d_end = np.sqrt(x2 + z2) * il2 - r2
        d_start = np.sqrt(x2 + y2) * il2 - r1
        d_mid = (np.sqrt(np.maximum(x2 * a2 * il2, 0.0)) + y * rr) * il2 - r1
        return np.where(np.sign(z) * a2 * z2 > k, d_end, np.where(np.sign(y) * a2 * y2 < k, d_start, d_mid))


class Box(Prim):
    """Rounded box, half-size h, corner radius r."""

    def __init__(self, c, h, r=0.0, **kw):
        super().__init__(**kw)
        self.c, self.h, self.r = _v(c), _v(h), float(r)
        self.lo, self.hi = self.c - self.h - r, self.c + self.h + r

    def eval(self, P):
        q = np.abs(P - self.c) - self.h
        return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(axis=1), 0) - self.r


class Ring(Prim):
    """Torus around an axis ('x', 'y' or 'z') through c: major radii (ra, rb) in the plane (an
    ellipse, approximately), tube half-size (tw along the plane radius, th along the axis), rounded by tr."""

    AX = {'x': (0, 1, 2), 'y': (1, 0, 2), 'z': (2, 0, 1)}

    def __init__(self, c, axis, ra, rb, tw, th=None, tr=None, **kw):
        super().__init__(**kw)
        self.c, self.ax = _v(c), self.AX[axis]
        self.ra, self.rb, self.tw = float(ra), float(rb), float(tw)
        self.th = float(tw if th is None else th)
        self.tr = float(min(self.tw, self.th) if tr is None else tr)
        e = np.zeros(3, np.float32)
        e[self.ax[0]] = self.th
        e[self.ax[1]] = self.ra + self.tw
        e[self.ax[2]] = self.rb + self.tw
        self.lo, self.hi = self.c - e, self.c + e

    def eval(self, P):
        q = P - self.c
        h, u, v = q[:, self.ax[0]], q[:, self.ax[1]], q[:, self.ax[2]]
        # radial distance to the ellipse, scaled back to metres at the mean radius
        s = 0.5 * (self.ra + self.rb)
        rad = np.sqrt((u / self.ra) ** 2 + (v / self.rb) ** 2) * s - s
        qx, qy = np.abs(rad) - (self.tw - self.tr), np.abs(h) - (self.th - self.tr)
        out = np.sqrt(np.maximum(qx, 0) ** 2 + np.maximum(qy, 0) ** 2)
        return out + np.minimum(np.maximum(qx, qy), 0) - self.tr


class Half(Prim):
    """Half-space: negative where dot(P - c, n) < 0 (n points out of the solid). Unbounded."""

    def __init__(self, c, n, **kw):
        super().__init__(**kw)
        self.c = _v(c)
        n = _v(n)
        self.n = n / np.linalg.norm(n)
        self.lo, self.hi = np.full(3, -1e3, np.float32), np.full(3, 1e3, np.float32)

    def eval(self, P):
        return (P - self.c) @ self.n


class Fn(Prim):
    """Any field from a function, with a given bound."""

    def __init__(self, f, lo, hi, **kw):
        super().__init__(**kw)
        self.f, self.lo, self.hi = f, _v(lo), _v(hi)

    def eval(self, P):
        return self.f(P)


# ------------------------------------------------------------------ operators
class Union(Node):
    """Smooth union; each child is (node, k) or a node (k = default)."""

    def __init__(self, *children, k=0.0):
        self.kids = [c if isinstance(c, tuple) else (c, k) for c in children]
        self.lo = np.min([c.lo for c, _ in self.kids], axis=0)
        self.hi = np.max([c.hi for c, _ in self.kids], axis=0)

    def eval(self, P):
        d = np.full(len(P), BAND, np.float32)
        for c, k in self.kids:
            m = c.near(P, BAND + k)
            if m.any():
                d[m] = smin(d[m], np.minimum(c.eval(P[m]), BAND), k)
        return d

    def prims(self):
        out = []
        for c, _ in self.kids:
            out += c.prims() if hasattr(c, 'prims') else [c]
        return out


class Cut(Node):
    """a minus b, smooth edge k."""

    def __init__(self, a, b, k=0.0):
        self.a, self.b, self.k = a, b, k
        self.lo, self.hi = a.lo, a.hi

    def eval(self, P):
        d = self.a.eval(P)
        m = self.b.near(P, BAND + self.k)
        if m.any():
            d[m] = smax(d[m], -np.minimum(self.b.eval(P[m]), BAND), self.k)
        return d

    def prims(self):
        return self.a.prims() if hasattr(self.a, 'prims') else [self.a]


class Clip(Node):
    """Intersection with b (keep a only inside b), smooth edge k. b may be unbounded."""

    def __init__(self, a, b, k=0.0):
        self.a, self.b, self.k = a, b, k
        self.lo, self.hi = np.maximum(a.lo, b.lo), np.minimum(a.hi, b.hi)

    def eval(self, P):
        return smax(self.a.eval(P), self.b.eval(P), self.k)

    def prims(self):
        return self.a.prims() if hasattr(self.a, 'prims') else [self.a]


class Shell(Node):
    """Hollow version of a: a skin of thickness t on the inside of its surface."""

    def __init__(self, a, t):
        self.a, self.t = a, t
        self.lo, self.hi = a.lo, a.hi

    def eval(self, P):
        d = self.a.eval(P)
        return np.maximum(d, -(d + self.t))

    def prims(self):
        return self.a.prims() if hasattr(self.a, 'prims') else [self.a]


def mirror(p):
    """The same point on the character's right side (-x)."""
    return (-p[0], p[1], p[2])


class Xform(Node):
    """`a` rotated by R (3x3, object = R @ local) about pivot."""

    def __init__(self, a, pivot, R):
        self.a, self.p, self.R = a, _v(pivot), _v(R)
        c = np.array([[x, y, z] for x in (a.lo[0], a.hi[0]) for y in (a.lo[1], a.hi[1]) for z in (a.lo[2], a.hi[2])], np.float32)
        w = (c - self.p) @ self.R.T + self.p
        self.lo, self.hi = w.min(0), w.max(0)

    def eval(self, P):
        return self.a.eval((P - self.p) @ self.R + self.p)

    def prims(self):
        return self.a.prims() if hasattr(self.a, 'prims') else [self.a]


def rot_x(a):
    c, s = np.cos(a), np.sin(a)
    return np.array([[1, 0, 0], [0, c, -s], [0, s, c]], np.float32)
