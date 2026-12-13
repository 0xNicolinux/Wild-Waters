"""Retargets motion clips from Quaternius' Universal Animation Library (CC0, quaternius.com) onto the fisher's
skeleton and writes them small, for the game.
   python -I tools/anim/bake.py <AnimationLibrary_Godot_Standard.glb>   ->  src/data/mocap.json
World-rotation delta method: our rest rotations are identity; each bone is first aligned to the source's rest
direction, so the source may rest in any pose."""
import json, os, struct, sys
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
FPS = 30
CLIPS = {'idle': 'Idle_Loop', 'walk': 'Walk_Loop', 'run': 'Jog_Fwd_Loop', 'jumpStart': 'Jump_Start',
         'jump': 'Jump_Loop', 'land': 'Jump_Land', 'kneel': 'Fixing_Kneeling',
         'swimIdle': 'Swim_Idle_Loop', 'swim': 'Swim_Fwd_Loop'}
# our bone: (source bone, our child that gives its direction, the source's child)
MAP = {'Hips': ('DEF-hips', None, None), 'Spine': ('DEF-spine.001', None, None), 'Spine1': ('DEF-spine.002', None, None),
       'Spine2': ('DEF-spine.003', None, None), 'Neck': ('DEF-neck', None, None), 'Head': ('DEF-head', None, None)}
for side, s in (('Left', 'L'), ('Right', 'R')):
    MAP[side + 'Shoulder'] = (f'DEF-shoulder.{s}', side + 'Arm', f'DEF-upper_arm.{s}')
    MAP[side + 'Arm'] = (f'DEF-upper_arm.{s}', side + 'ForeArm', f'DEF-forearm.{s}')
    MAP[side + 'ForeArm'] = (f'DEF-forearm.{s}', side + 'Hand', f'DEF-hand.{s}')
    MAP[side + 'Hand'] = (f'DEF-hand.{s}', side + 'HandMiddle1', f'DEF-f_middle.01.{s}')
    MAP[side + 'UpLeg'] = (f'DEF-thigh.{s}', side + 'Leg', f'DEF-shin.{s}')
    MAP[side + 'Leg'] = (f'DEF-shin.{s}', side + 'Foot', f'DEF-foot.{s}')
    MAP[side + 'Foot'] = (f'DEF-foot.{s}', side + 'ToeBase', f'DEF-toe.{s}')


def glb(path):
    b = open(path, 'rb').read()
    n = struct.unpack('<I', b[12:16])[0]
    return json.loads(b[20:20 + n]), b[28 + n:]


def accessor(g, blob, i):
    a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]
    size = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}[a['type']]
    assert a['componentType'] == 5126 and v.get('byteStride', size * 4) == size * 4
    off = v.get('byteOffset', 0) + a.get('byteOffset', 0)
    return np.frombuffer(blob, np.float32, a['count'] * size, off).reshape(a['count'], size).astype(float)


def qmul(a, b):
    ax, ay, az, aw = a; bx, by, bz, bw = b
    return np.array([aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx,
                     aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz])


def qinv(q):
    return q * np.array([-1, -1, -1, 1])


def qrot(q, v):
    return qmul(qmul(q, np.array([*v, 0.0])), qinv(q))[:3]


def qbetween(a, b):
    a = a / np.linalg.norm(a); b = b / np.linalg.norm(b)
    q = np.array([*np.cross(a, b), 1 + a.dot(b)])
    return q / np.linalg.norm(q)


class Rig:
    def __init__(self, g):
        self.nodes = g['nodes']
        self.name = {(n.get('name') or '').replace('mixamorig:', 'mixamorig'): i for i, n in enumerate(self.nodes)}
        self.parent = {c: i for i, n in enumerate(self.nodes) for c in n.get('children', [])}

    def world(self, i, local, memo):
        if i not in memo:
            n = self.nodes[i]
            t, r = local.get(i, (None, None))
            t = np.array(n.get('translation', [0, 0, 0]), float) if t is None else t
            r = np.array(n.get('rotation', [0, 0, 0, 1]), float) if r is None else r
            s = np.array(n.get('scale', [1, 1, 1]), float)
            if i in self.parent:
                pr, pt, ps = self.world(self.parent[i], local, memo)
                memo[i] = (qmul(pr, r), pt + qrot(pr, t * ps), ps * s)
            else:
                memo[i] = (r, t, s)
        return memo[i]


sg, sblob = glb(sys.argv[1])
tg, _ = glb(os.path.join(ROOT, 'public', 'assets', 'fisher_m.glb'))
src, dst = Rig(sg), Rig(tg)
ours = {n: dst.name['mixamorig' + n] for n in MAP}
rest_s, rest_t = {}, {}
spos = lambda name: src.world(src.name[name], {}, rest_s)[1]
tpos = lambda name: dst.world(dst.name['mixamorig' + name], {}, rest_t)[1]
align = {}
for n, (s, child, schild) in MAP.items():
    align[n] = qbetween(tpos(child) - tpos(n), spos(schild) - spos(s)) if child else np.array([0, 0, 0, 1.0])
assert spos('DEF-toe.L')[2] > spos('DEF-foot.L')[2], 'the source must face +z'
scale = tpos('Hips')[1] / spos('DEF-hips')[1]
rest_rot = {n: src.world(src.name[s], {}, rest_s)[0] for n, (s, _, _) in MAP.items()}

anims = {a['name']: a for a in sg['animations']}
out = {'_doc': 'Baked by tools/anim/bake.py from Universal Animation Library by Quaternius (CC0). Local quaternions per frame.', 'fps': FPS, 'bones': list(MAP), 'clips': {}}
for key, name in CLIPS.items():
    a = anims[name]
    tracks, dur = [], 0
    for c in a['channels']:
        s = a['samplers'][c['sampler']]
        times = accessor(sg, sblob, s['input'])[:, 0]
        vals = accessor(sg, sblob, s['output'])
        if s.get('interpolation') == 'CUBICSPLINE':
            vals = vals[1::3]
        tracks.append((c['target']['node'], c['target']['path'], times, vals))
        dur = max(dur, times[-1])
    frames = max(2, int(round(dur * FPS)) + 1)
    rot = {n: [] for n in MAP}
    hips, feet = [], []
    for f in range(frames):
        t = min(dur, f / FPS)
        local = {}
        for node, path, times, vals in tracks:
            if path == 'scale':
                continue
            j = int(np.clip(np.searchsorted(times, t, 'right') - 1, 0, len(times) - 1))
            k = min(j + 1, len(times) - 1)
            u = 0 if k == j else float(np.clip((t - times[j]) / (times[k] - times[j]), 0, 1))
            v0, v1 = vals[j], vals[k]
            if path == 'rotation' and v0.dot(v1) < 0:
                v1 = -v1
            v = v0 + (v1 - v0) * u
            tr, r = local.get(node, (None, None))
            if path == 'rotation':
                r = v / np.linalg.norm(v)
            else:
                tr = v
            local[node] = (tr, r)
        memo = {}
        world = {n: qmul(qmul(src.world(src.name[s], local, memo)[0], qinv(rest_rot[n])), align[n]) for n, (s, _, _) in MAP.items()}
        for n in MAP:
            p = dst.parent.get(ours[n])
            pname = dst.nodes[p]['name'].replace('mixamorig:', '') if p is not None else ''
            q = qmul(qinv(world[pname]), world[n]) if pname in world else world[n]
            if rot[n] and q.dot(rot[n][-1]) < 0:
                q = -q
            rot[n].append(q)
        d = (src.world(src.name['DEF-hips'], local, memo)[1] - spos('DEF-hips')) * scale
        hips.append(d)
        feet.append((src.world(src.name['DEF-foot.L'], local, memo)[1][2] - src.world(src.name['DEF-hips'], local, memo)[1][2]) * scale)
    # ground covered by one cycle: each foot sweeps the whole reach once while planted
    stride = float(2 * (max(feet) - min(feet)))
    out['clips'][key] = {'duration': round(float(dur), 4), 'stride': round(stride, 3),
                         'hips': [round(float(v), 4) for d in hips for v in (d[0], d[1])],
                         'rot': [round(float(v), 4) for i in range(frames) for n in MAP for v in rot[n][i]]}
    print(f'{key:10s} {name:18s} frames {frames:3d} stride {stride:.2f} hips y {min(d[1] for d in hips):+.2f}..{max(d[1] for d in hips):+.2f}')
path = os.path.join(ROOT, 'src', 'data', 'mocap.json')
json.dump(out, open(path, 'w'), separators=(',', ':'))
print('wrote', path, os.path.getsize(path) // 1024, 'KB')
