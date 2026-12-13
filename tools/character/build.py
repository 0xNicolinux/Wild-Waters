"""Build the fisher characters: mesh every SDF piece, remesh, skin, bake AO, tints and coverage masks,
add morph targets; write one GLB per body type plus a coloured OBJ (zip) for Mixamo's auto-rigger.

Run: .venv/bin/python -I tools/character/build.py [m|f ...]
  -> public/assets/fisher_<body>.glb, exports/mixamo/fisher_<body>.zip
Notes and decisions: docs/architecture/character-pipeline.md
"""
import io
import json
import struct
import sys
import time
import zipfile
from pathlib import Path

import numpy as np
import pyfqmr
import pymeshlab
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from skimage.measure import marching_cubes

sys.path.insert(0, str(Path(__file__).parent))
import fisherman as F  # noqa: E402
from sdf import BAND  # noqa: E402
from variants import variant  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
PALETTE = json.loads((ROOT / 'src' / 'data' / 'character-palette.json').read_text())
SIGMA = 0.014        # skin-weight falloff (m)
CHUNK = 1 << 20
ALWAYS = ('body', 'face')                                   # parts that are never hidden
COVER = ('hat', 'hair', 'beard', 'torso', 'legs', 'feet')   # parts that can hide what is under them
INSIDE = -0.0025


def evaluate(field, P):
    out = np.empty(len(P), np.float32)
    for i in range(0, len(P), CHUNK):
        out[i:i + CHUNK] = field.eval(P[i:i + CHUNK].astype(np.float32))
    return out


def gradient(field, P, e=0.0008):
    g = np.zeros_like(P)
    for i in range(3):
        d = np.zeros(3, np.float32)
        d[i] = e
        g[:, i] = evaluate(field, P + d) - evaluate(field, P - d)
    n = np.linalg.norm(g, axis=1, keepdims=True)
    return g / np.maximum(n, 1e-9)


def decimate_components(v, t, target):
    """pyfqmr per connected component (it can drop a whole component when the target is low)."""
    n_comp, lab = connected_components(coo_matrix((np.ones(len(t) * 3), (np.repeat(t[:, 0], 3), t.reshape(-1))),
                                                  shape=(len(v), len(v))), directed=False)
    flab = lab[t[:, 0]]
    vs, ts, base = [], [], 0
    for c in range(n_comp):
        tc = t[flab == c]
        if len(tc) < 8:
            continue
        used = np.unique(tc)
        remap = np.zeros(len(v), np.int64)
        remap[used] = np.arange(len(used))
        s = pyfqmr.Simplify()
        s.setMesh(v[used].astype(np.float64), remap[tc].astype(np.int32))
        s.simplify_mesh(target_count=max(16, int(target * len(tc) / len(t))), aggressiveness=6,
                        preserve_border=True, verbose=False)
        vc, tc2, _ = s.getMesh()
        vs.append(vc)
        ts.append(tc2 + base)
        base += len(vc)
    return np.concatenate(vs).astype(np.float32), np.concatenate(ts).astype(np.int64)


def remesh(v, t, target, field):
    """Isotropic remeshing (even, well-shaped triangles deform better at the joints), curvature-adaptive,
    reprojected onto the marching-cubes surface."""
    ms = pymeshlab.MeshSet()
    ms.add_mesh(pymeshlab.Mesh(v.astype(np.float64), t.astype(np.int32)))
    ms.meshing_decimation_quadric_edge_collapse(targetfacenum=int(target * 4), preservetopology=True, qualitythr=0.5)
    m = ms.current_mesh()
    vv, tt = m.vertex_matrix(), m.face_matrix()
    area = 0.5 * np.linalg.norm(np.cross(vv[tt[:, 1]] - vv[tt[:, 0]], vv[tt[:, 2]] - vv[tt[:, 0]]), axis=1).sum()
    L = float(np.sqrt(4 * area / (np.sqrt(3) * target)))
    ms.meshing_isotropic_explicit_remeshing(iterations=8, adaptive=True, targetlen=pymeshlab.PureValue(L),
                                            featuredeg=60)
    m = ms.current_mesh()
    # (the remesher already reprojects onto the input surface; an extra pull along the SDF gradient
    # jumps between the two sheets of thin shells such as the jacket)
    return m.vertex_matrix().astype(np.float32), m.face_matrix().astype(np.int64)


def mesh_piece(pc):
    f, h = pc['field'], pc['voxel']
    lo, hi = f.lo - 3 * h, f.hi + 3 * h
    axes = [np.arange(lo[i], hi[i] + h, h, dtype=np.float32) for i in range(3)]
    G = np.stack(np.meshgrid(*axes, indexing='ij'), -1).reshape(-1, 3)
    vol = evaluate(f, G).reshape(len(axes[0]), len(axes[1]), len(axes[2]))
    v, t, _, _ = marching_cubes(vol, 0.0, spacing=(h, h, h))
    v = (v + lo).astype(np.float32)
    if pc.get('remesh', True):
        return remesh(v, t, pc['tris'], f)
    return decimate_components(v, t, pc['tris'])


def orient(v, t, n):
    fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    if np.sum(np.einsum('ij,ij->i', fn, n[t[:, 0]] + n[t[:, 1]] + n[t[:, 2]])) < 0:
        t = t[:, [0, 2, 1]]
    return t


def min_field(pieces, P):
    d = np.full(len(P), BAND, np.float32)
    for pc in pieces:
        m = pc['field'].near(P, 0.0)
        if m.any():
            d[m] = np.minimum(d[m], evaluate(pc['field'], P[m]))
    return d


def cull_hidden(v, t, inside):
    """Drop triangles whose corners are all inside a piece that is always drawn with this one; reindex."""
    hid = inside < INSIDE
    keep = ~(hid[t[:, 0]] & hid[t[:, 1]] & hid[t[:, 2]])
    t = t[keep]
    used = np.unique(t)
    remap = -np.ones(len(v), np.int64)
    remap[used] = np.arange(len(used))
    return used, remap[t]


def ambient(P, n, pieces):
    hs, ws = (0.006, 0.014, 0.026, 0.045), (0.35, 0.3, 0.2, 0.15)
    occ = np.zeros(len(P), np.float32)
    for hh, w in zip(hs, ws):
        d = min_field(pieces, P + n * hh)
        occ += np.clip((hh - d) / hh, 0, 1) * w
    return np.clip(1.0 - occ, 0.0, 1.0)


def skin(Ps, spec, bones, body, sigma=SIGMA):
    """(N,4) joint indices and weights, from source-space points."""
    idx = {b: i for i, b in enumerate(bones)}
    if callable(spec):
        pairs = spec(Ps)
        names = [b for b, _ in pairs]
        W = np.stack([w for _, w in pairs], 1).astype(np.float32)
    else:
        prims = [p for p in body.prims() if spec == 'own' or p.bone in spec]
        names = sorted({p.bone for p in prims})
        D = np.full((len(Ps), len(names)), 1e3, np.float32)
        for p in prims:
            j = names.index(p.bone)
            D[:, j] = np.minimum(D[:, j], p.eval(Ps))
        W = np.exp(-(D - D.min(1, keepdims=True)) / sigma)
    order = np.argsort(-W, axis=1)[:, :4]
    w4 = np.take_along_axis(W, order, 1)
    w4[w4 < 0.02 * w4[:, :1]] = 0
    w4 /= w4.sum(1, keepdims=True)
    if w4.shape[1] < 4:
        pad = 4 - w4.shape[1]
        w4 = np.pad(w4, ((0, 0), (0, pad)))
        order = np.pad(order, ((0, 0), (0, pad)))
    j4 = np.vectorize(lambda k: idx[names[k]])(order).astype(np.uint16)
    j4[w4 == 0] = 0
    return j4, w4.astype(np.float32)


# ------------------------------------------------------------------ glTF
class GLB:
    def __init__(self):
        self.bin = bytearray()
        self.views, self.accs = [], []

    def add(self, arr, typ, target=None, minmax=False):
        arr = np.ascontiguousarray(arr)
        while len(self.bin) % 4:
            self.bin.append(0)
        view = dict(buffer=0, byteOffset=len(self.bin), byteLength=arr.nbytes)
        if target:
            view['target'] = target
        self.bin += arr.tobytes()
        self.views.append(view)
        ct = {np.dtype('float32'): 5126, np.dtype('uint16'): 5123, np.dtype('uint32'): 5125, np.dtype('uint8'): 5121}[arr.dtype]
        acc = dict(bufferView=len(self.views) - 1, componentType=ct, count=int(arr.shape[0]), type=typ)
        if minmax:
            acc['min'] = [float(x) for x in np.atleast_2d(arr).min(0)]
            acc['max'] = [float(x) for x in np.atleast_2d(arr).max(0)]
        self.accs.append(acc)
        return len(self.accs) - 1

    def write(self, path, gltf):
        gltf['buffers'] = [dict(byteLength=len(self.bin))]
        gltf['bufferViews'], gltf['accessors'] = self.views, self.accs
        js = json.dumps(gltf, separators=(',', ':')).encode()
        js += b' ' * (-len(js) % 4)
        bn = bytes(self.bin) + b'\0' * (-len(self.bin) % 4)
        total = 12 + 8 + len(js) + 8 + len(bn)
        with open(path, 'wb') as fh:
            fh.write(struct.pack('<III', 0x46546C67, 2, total))
            fh.write(struct.pack('<II', len(js), 0x4E4F534A) + js)
            fh.write(struct.pack('<II', len(bn), 0x004E4942) + bn)


# ------------------------------------------------------------------ Mixamo upload
def write_mixamo_zip(path, kind, meshes):
    """One OBJ (centimetres, T-pose, origin between the feet) with a material per palette slot, zipped with
    its MTL. Only the default outfit; surfaces hidden under it are left out."""
    pal = PALETTE['bodies'][kind]
    names = {v: k for k, v in PALETTE['slots'].items()}
    obj, mtl = io.StringIO(), io.StringIO()
    obj.write(f'# Wild Waters fisher ({kind}) for Mixamo auto-rigging\nmtllib fisher_{kind}.mtl\no fisher_{kind}\n')
    base = 1
    used = set()
    for m in meshes:
        v, n, t = m['v'], m['n'], m['t']
        for p in v:
            obj.write(f'v {p[0] * 100:.4f} {p[1] * 100:.4f} {p[2] * 100:.4f}\n')
        for q in n:
            obj.write(f'vn {q[0]:.4f} {q[1]:.4f} {q[2]:.4f}\n')
        slot = names[m['slot']]
        used.add(slot)
        obj.write(f'g {m["name"]}\nusemtl {slot}\n')
        for a, b, c in t + base:
            obj.write(f'f {a}//{a} {b}//{b} {c}//{c}\n')
        base += len(v)
    for slot in sorted(used):
        h = pal[slot].lstrip('#')
        r, g, b = (int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))
        mtl.write(f'newmtl {slot}\nKd {r:.4f} {g:.4f} {b:.4f}\nKa 0 0 0\nKs 0 0 0\nd 1\nillum 1\n\n')
    path.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(path, 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr(f'fisher_{kind}.obj', obj.getvalue())
        z.writestr(f'fisher_{kind}.mtl', mtl.getvalue())


def build(kind):
    t0 = time.time()
    V = variant(kind)
    warp, pieces, J = V['warp'], V['pieces'], V['joints']
    bones = list(J.keys())
    world = {b: np.asarray(J[b][1], np.float32) for b in bones}
    g = GLB()
    nodes, meshes = [], []
    for b in bones:
        parent, pos = J[b]
        off = world[b] - (world[parent] if parent else 0)
        nodes.append(dict(name=b, translation=[float(x) for x in off], children=[]))
    for i, b in enumerate(bones):
        if J[b][0]:
            nodes[bones.index(J[b][0])]['children'].append(i)
    for n in nodes:
        if not n['children']:
            del n['children']
    ibm = np.zeros((len(bones), 16), np.float32)
    for i, b in enumerate(bones):
        m = np.eye(4, dtype=np.float32)
        m[:3, 3] = -world[b]
        ibm[i] = m.T.reshape(-1)          # column-major
    stats, mesh_nodes, mixamo = [], [], []
    for pc in pieces:
        v, t = mesh_piece(pc)
        n = gradient(pc['field'], v)
        if pc.get('cull', True):
            same = [q for q in pieces if q is not pc and (q['part'] == pc['part'] or q['part'] in ALWAYS)
                    and q.get('cover', True)]
            used, t = cull_hidden(v, t, min_field(same, v))
            v, n = v[used], n[used]
        t = orient(v, t, n)
        cov = np.zeros((len(v), 6), np.float32)
        if pc.get('cover', True):
            for k, part in enumerate(COVER):
                if part != pc['part']:
                    cov[:, k] = (min_field([q for q in pieces if q['part'] == part], v) < INSIDE).astype(np.float32)
        Ps = warp(v)
        tint = pc['tint'](Ps) if pc.get('tint') else np.ones((len(v), 3), np.float32)
        ao = ambient(v, n, pieces)
        col = np.concatenate([tint, ao[:, None]], 1).astype(np.float32)
        aux = np.stack([np.full(len(v), pc['slot'], np.float32),
                        pc['aux'](Ps) if pc.get('aux') else np.zeros(len(v), np.float32)], 1)
        j4, w4 = skin(Ps, pc['weights'], bones, V['body'], pc.get('sigma', SIGMA))
        attrs = dict(POSITION=g.add(v, 'VEC3', 34962, True), NORMAL=g.add(n.astype(np.float32), 'VEC3', 34962),
                     COLOR_0=g.add(col, 'VEC4', 34962), JOINTS_0=g.add(j4, 'VEC4', 34962),
                     WEIGHTS_0=g.add(w4, 'VEC4', 34962), _AUX=g.add(aux.astype(np.float32), 'VEC2', 34962),
                     _COVA=g.add(cov[:, :3].copy(), 'VEC3', 34962), _COVB=g.add(cov[:, 3:].copy(), 'VEC3', 34962))
        idx = t.astype(np.uint16 if len(v) < 65536 else np.uint32).reshape(-1)
        prim = dict(attributes=attrs, indices=g.add(idx, 'SCALAR', 34963), mode=4)
        mesh = dict(name=pc['name'], primitives=[prim])
        morphs = V['morphs'].get(pc['name'], {})
        if morphs:
            Jm = warp.jacobian(v) if warp.p is not None else None
            tg = []
            for fn in morphs.values():
                d = fn(Ps).astype(np.float32)
                if Jm is not None:
                    d = np.linalg.solve(Jm, d[..., None])[..., 0].astype(np.float32)
                tg.append(dict(POSITION=g.add(d, 'VEC3', 34962, True)))
            prim['targets'] = tg
            mesh['extras'] = dict(targetNames=list(morphs.keys()))
            mesh['weights'] = [0.0] * len(morphs)
        meshes.append(mesh)
        mesh_nodes.append(len(nodes))
        nodes.append(dict(name=pc['name'], mesh=len(meshes) - 1, skin=0, extras=dict(part=pc['part'], slot=pc['slot'])))
        stats.append(f"{pc['name']:10s} {len(t):6d} tris {len(v):6d} verts")
        # Mixamo export: default outfit only, without what it hides
        if pc['part'] not in V['hidden'] and pc['name'] != 'mouth':
            hid = np.zeros(len(v), bool)
            for k, part in enumerate(COVER):
                if part not in V['hidden']:
                    hid |= cov[:, k] > 0.5
            keep = ~(hid[t[:, 0]] & hid[t[:, 1]] & hid[t[:, 2]])
            mixamo.append(dict(name=pc['name'], slot=pc['slot'], v=v, n=n, t=t[keep]))
    root = len(nodes)
    nodes.append(dict(name=f'fisher_{kind}', children=[0] + mesh_nodes))
    gltf = dict(
        asset=dict(version='2.0', generator='wild-waters tools/character/build.py'),
        scene=0, scenes=[dict(nodes=[root])], nodes=nodes, meshes=meshes,
        skins=[dict(joints=list(range(len(bones))), skeleton=0, inverseBindMatrices=g.add(ibm, 'MAT4'))],
        extras=dict(body=kind, hidden=V['hidden'], cover=list(COVER)),
    )
    out = ROOT / 'public' / 'assets' / f'fisher_{kind}.glb'
    out.parent.mkdir(parents=True, exist_ok=True)
    g.write(out, gltf)
    write_mixamo_zip(ROOT / 'exports' / 'mixamo' / f'fisher_{kind}.zip', kind, mixamo)
    print('\n'.join(stats))
    print(f'[{kind}] total tris {sum(int(s.split()[1]) for s in stats)}  bones {len(bones)}  -> {out.name} '
          f'({out.stat().st_size // 1024} KB) + exports/mixamo/fisher_{kind}.zip  {time.time() - t0:.1f}s')


if __name__ == '__main__':
    for k in (sys.argv[1:] or ['m', 'f']):
        build(k)
