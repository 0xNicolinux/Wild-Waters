"""Build a fisher (m or f) in Blender with MPFB2 (MakeHuman, CC0 assets).

Run inside Blender (the blender MCP sends this file's text, then calls build('m') or build('f')).
Blender's MCP safe mode allows only bpy/bmesh/mathutils/stdlib: no file I/O here, operators only.

Steps: clear -> create human -> body macros -> Mixamo rig -> skin, eyes, brows, lashes, teeth -> clothes.
The rig is added after the macros: MPFB does not refit a rig when the body changes later.
"""
import bpy

DATA = '/home/nicolinux/.config/blender/5.2/extensions/.user/blender_org/mpfb/data/'

# body macros (0..1), MPFB "Model" panel. Height 0.56 -> about 1.79 m for him.
MACROS = {
    'm': dict(gender=1.0, age=0.62, muscle=1.0, weight=0.62, height=0.56, proportions=1.0),
    'f': dict(gender=0.0, age=0.47, muscle=0.62, weight=0.48, height=0.50, proportions=1.0, cupsize=0.5, firmness=0.6),
}
SKIN = {'m': 'young_caucasian_male', 'f': 'young_caucasian_female'}
PARTS = [('eyes/high-poly/high-poly.mhclo', 'Eyes'), ('eyelashes/eyelashes01/eyelashes01.mhclo', 'Eyelashes'),
         ('teeth/teeth_base/teeth_base.mhclo', 'Teeth'), ('tongue/tongue01/tongue01.mhclo', 'Tongue')]
BROWS = {'m': 'eyebrow001', 'f': 'eyebrow010'}
CLOTHES = {
    'm': [('clothes/male_casualsuit03/male_casualsuit03.mhclo', 'Clothes'), ('clothes/shoes03/shoes03.mhclo', 'Clothes'),
          ('hair/short02/short02.mhclo', 'Hair')],
    'f': [('clothes/male_casualsuit03/male_casualsuit03.mhclo', 'Clothes'), ('clothes/shoes03/shoes03.mhclo', 'Clothes'),
          ('hair/ponytail01/ponytail01.mhclo', 'Hair')],
}


def _only(ob):
    for x in bpy.context.selected_objects:
        x.select_set(False)
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)


def clear():
    for ob in list(bpy.data.objects):
        if ob.type in ('MESH', 'ARMATURE', 'CURVE', 'EMPTY'):
            bpy.data.objects.remove(ob)
    for coll in (bpy.data.meshes, bpy.data.materials, bpy.data.armatures, bpy.data.images):
        for d in list(coll):
            if d.users == 0:
                coll.remove(d)


def set_macros(kind):
    s = bpy.context.scene
    m = MACROS[kind]
    s.mpfb_macropanel_gender = m['gender']
    s.mpfb_macropanel_age = m['age']
    s.mpfb_macropanel_muscle = m['muscle']
    s.mpfb_macropanel_weight = m['weight']
    s.mpfb_macropanel_height = m['height']
    s.mpfb_macropanel_proportions = m['proportions']
    if 'cupsize' in m:
        s.mpfb_macropanel_cupsize = m['cupsize']
        s.mpfb_macropanel_firmness = m['firmness']


def load(human, rel, typ):
    _only(human)
    bpy.ops.mpfb.load_library_clothes(filepath=DATA + rel, object_type=typ)


def build(kind):
    clear()
    bpy.ops.mpfb.create_human()
    human = bpy.context.active_object
    human.name = 'fisher_' + kind
    _only(human)
    set_macros(kind)
    bpy.context.scene.MPFB_ADR_standard_rig = 'mixamo'
    _only(human)
    bpy.ops.mpfb.add_standard_rig()
    _only(human)
    bpy.ops.mpfb.load_library_skin(filepath=DATA + 'skins/%s/%s.mhmat' % (SKIN[kind], SKIN[kind]))
    for rel, typ in PARTS + [('eyebrows/%s/%s.mhclo' % (BROWS[kind], BROWS[kind]), 'Eyebrows')] + CLOTHES[kind]:
        load(human, rel, typ)
    return human


# ------------------------------------------------------------------ finishing for the game
TEX = '/home/nicolinux/Downloads/Wild-Waters/tools/character/blender/tex/'
OUT = '/home/nicolinux/Downloads/Wild-Waters/public/assets/fisher3_%s.glb'
RETEX = {'male_casualsuit03': 'outfit_%s.png', 'shoes03': 'boots_%s.png', 'skin': 'skin_%s.png',
         'vest': 'vest_%s.png', 'hat': 'hat_%s.png'}   # ours (retex.py)
SKIN_RETEX = ('m',)      # bodies whose skin has our painted stubble
CARDS = ('eyebrow', 'eyelash', 'short', 'ponytail', 'hair', 'bob', 'braid', 'long')


def keep_neckline(ob):
    """the open shirt collar shows the chest: keep the skin there (out of the shirt's delete group)"""
    groups = [g for g in ob.vertex_groups if g.name.startswith('Delete.') and 'suit' in g.name]
    top = max(v.co.z for v in ob.data.vertices)
    keep = [v.index for v in ob.data.vertices if v.co.z > 0.70 * top and abs(v.co.x) < 0.13 and v.co.y < 0.03]
    for g in groups:
        g.remove(keep)
    return len(keep)


def bake(ob):
    """macro shape keys into the mesh, the mask (skin under clothes) applied, subdivision dropped"""
    _only(ob)
    if ob.data.shape_keys:
        bpy.ops.object.shape_key_remove(all=True, apply_mix=True)
    if ob.type == 'MESH' and '.' not in ob.name:
        keep_neckline(ob)
    for m in list(ob.modifiers):
        if m.type == 'SUBSURF':
            ob.modifiers.remove(m)
        elif m.type == 'MASK':
            bpy.ops.object.modifier_apply(modifier=m.name)


def drop_cornea(ob):
    """the eye's cornea is mapped on the blue disc in a corner of the eye texture: we paint our own glint"""
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    uv = bm.loops.layers.uv.active
    gone = [f for f in bm.faces if sum(l[uv].uv.x for l in f.loops) / len(f.loops) > 0.85
            and sum(l[uv].uv.y for l in f.loops) / len(f.loops) < 0.15]
    bmesh.ops.delete(bm, geom=gone, context='FACES')
    bm.to_mesh(ob.data)
    bm.free()
    return len(gone)


def t_pose(rig, meshes):
    """arms straight out, legs straight down, applied as the rest pose (the game's clips expect it)"""
    from mathutils import Vector, Matrix
    _only(rig)
    bpy.ops.object.mode_set(mode='POSE')
    for pb in rig.pose.bones:
        pb.matrix_basis = Matrix.Identity(4)

    def point(name, target):
        pb = rig.pose.bones[name]
        bpy.context.view_layer.update()
        h = pb.head.copy()
        d = (pb.tail - pb.head).normalized()
        R = d.rotation_difference(Vector(target).normalized()).to_matrix().to_4x4()
        pb.matrix = Matrix.Translation(h) @ R @ Matrix.Translation(-h) @ pb.matrix
        bpy.context.view_layer.update()
    for s, sx in (('Left', 1), ('Right', -1)):
        for b in ('Arm', 'ForeArm', 'Hand'):
            point('mixamorig:' + s + b, (sx, 0, 0))
        point('mixamorig:' + s + 'UpLeg', (0, 0, -1))
        point('mixamorig:' + s + 'Leg', (0, 0, -1))
    bpy.ops.object.mode_set(mode='OBJECT')
    for ob in meshes:
        _only(ob)
        for m in list(ob.modifiers):
            if m.type == 'ARMATURE':
                bpy.ops.object.modifier_apply(modifier=m.name)
    _only(rig)
    bpy.ops.object.mode_set(mode='POSE')
    bpy.ops.pose.select_all(action='SELECT')
    bpy.ops.pose.armature_apply(selected=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    for ob in meshes:
        m = ob.modifiers.new('Armature', 'ARMATURE')
        m.object = rig


def sockets(rig):
    """props hang from these (rod in the hands, gear on the back and belt); the game re-places the hand ones
    in the palm after it straightens the arms (fisherman.js HAND_SOCKET)"""
    from mathutils import Vector
    _only(rig)
    bpy.ops.object.mode_set(mode='EDIT')
    eb = rig.data.edit_bones

    def add(name, parent, head):
        b = eb.new(name)
        b.head = Vector(head)
        b.tail = Vector(head) + Vector((0, 0, 0.05))
        b.parent = eb[parent]
        b.use_deform = False
    lw, rw = eb['mixamorig:LeftHand'].head.copy(), eb['mixamorig:RightHand'].head.copy()
    add('socket_hand_L', 'mixamorig:LeftHand', lw + Vector((0.095, 0, -0.040)))
    add('socket_hand_R', 'mixamorig:RightHand', rw + Vector((-0.095, 0, -0.040)))
    sp, hp = eb['mixamorig:Spine2'].head.copy(), eb['mixamorig:Hips'].head.copy()
    add('socket_back', 'mixamorig:Spine2', (0, 0.20, sp.z - 0.03))
    add('socket_belt', 'mixamorig:Hips', (-0.17, -0.03, hp.z - 0.03))
    bpy.ops.object.mode_set(mode='OBJECT')


def simple_material(ob, kind):
    """one Principled BSDF with the base colour image (what glTF carries); named after the piece"""
    old = ob.data.materials[0] if ob.data.materials else None
    piece = ob.name.split('.', 1)[1] if '.' in ob.name else 'skin'
    img = None
    if piece in RETEX and (piece != 'skin' or kind in SKIN_RETEX):
        img = bpy.data.images.load(TEX + RETEX[piece] % kind, check_existing=True)
    elif old and old.use_nodes:
        imgs = [n.image for n in old.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image]
        good = [i for i in imgs if 'normal' not in i.name.lower() and '_ao' not in i.name.lower()]
        img = (good or imgs or [None])[0]
    m = bpy.data.materials.new(piece)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    bsdf.inputs['Roughness'].default_value = 0.8
    if img:
        if max(img.size) > 1024 and piece != 'skin':
            img.scale(1024, 1024)
        t = nt.nodes.new('ShaderNodeTexImage')
        t.image = img
        nt.links.new(t.outputs['Color'], bsdf.inputs['Base Color'])
        if any(k in piece for k in CARDS):
            nt.links.new(t.outputs['Alpha'], bsdf.inputs['Alpha'])
    ob.data.materials.clear()
    ob.data.materials.append(m)


def finish(kind):
    rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    meshes = [o for o in bpy.data.objects if o.type == 'MESH']
    for ob in meshes:
        bake(ob)
        if ob.name.endswith('high-poly') or ob.name.endswith('low-poly'):
            drop_cornea(ob)
    human = next(o for o in meshes if '.' not in o.name)
    shirt = next(o for o in meshes if 'suit' in o.name)
    hair = [o for o in meshes if any(k in o.name for k in ('short', 'ponytail', 'bob', 'braid', 'long'))]
    meshes.append(make_vest(kind, shirt, rig))
    meshes.append(make_hat(kind, rig, [human] + hair))
    # bound as modelled (relaxed A pose): the game turns the limbs into its T at load (fisherman.js
    # zeroRestRotations), so arms down deform little; t_pose() is kept for reference only
    sockets(rig)
    for ob in meshes:
        simple_material(ob, kind)
    for x in bpy.context.selected_objects:
        x.select_set(False)
    for o in meshes + [rig]:
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=OUT % kind, export_format='GLB', use_selection=True, export_skins=True,
                              export_animations=False, export_morph=True, export_yup=True, export_apply=False,
                              export_image_format='JPEG', export_jpeg_quality=88, export_def_bones=False)
    return [(o.name, len(o.data.polygons)) for o in meshes]


# ------------------------------------------------------------------ the fishing vest (a clean mesh of its own)
VEST = dict(rows=46, cols=128, off=0.013, thick=0.006,
            gap=0.075, vtop=0.95,                          # front opening half-angle (rad); V opens up to vtop rad
            pit_w=0.58)                                    # armhole half angle (rad)
# heights are taken from the rig (offsets measured on him, scaled by torso length for her):
# hem below the hips, top at the neck, V from below the chest, armhole centred under the shoulder joint
VEST_AT = dict(hem=('Hips', -0.024), top=('Neck', -0.006), v0=('Spine2', -0.073), pit=('LeftArm', -0.087), pit_h=0.125)
POCKETS = [  # (angle from the front centre, height, width, height) on each side; flap on top
    (0.42, 1.07, 0.085, 0.090), (0.95, 1.06, 0.070, 0.085), (0.40, 1.30, 0.065, 0.060),
]


def make_vest(kind, shirt, rig):
    """Loft the vest round the torso: each ring is found by casting rays from the spine outwards against the
    shirt (the first hit is the torso, never the arm hanging beside it), pushed out a little. Columns are spread
    so the front opening and the V neck fall exactly on the first and last column; armholes are cut and their
    edges smoothed. Weights come from the shirt (data transfer), UVs are simple (u round, v up)."""
    import bmesh
    import math
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    V = dict(VEST)
    bz = {n: rig.data.bones['mixamorig:' + n].head_local.z for n in ('Hips', 'Spine2', 'Neck', 'LeftArm')}
    s = (bz['Neck'] - bz['Hips']) / 0.527                  # torso length relative to his
    for k in ('hem', 'top', 'v0', 'pit'):
        bone, dz = VEST_AT[k]
        V[k] = bz[bone] + dz * s
    V['pit_h'] = VEST_AT['pit_h'] * s
    dg = bpy.context.evaluated_depsgraph_get()
    tree = BVHTree.FromObject(shirt, dg)
    spine = [rig.data.bones['mixamorig:' + n].head_local for n in ('Hips', 'Spine', 'Spine1', 'Spine2', 'Neck')]

    def height(p):
        return p.z

    def axis_y(z):                                   # the spine's depth at this height
        pts = sorted(spine, key=height)
        for a, b in zip(pts, pts[1:]):
            if a.z <= z <= b.z:
                t = (z - a.z) / max(b.z - a.z, 1e-6)
                return a.y + (b.y - a.y) * t
        return pts[0].y if z < pts[0].z else pts[-1].y

    def opening(z):                                  # half-angle of the front opening at this height
        if z < V['v0']:
            return V['gap']
        t = (z - V['v0']) / (V['top'] - V['v0'])
        return V['gap'] + (V['vtop'] - V['gap']) * t ** 1.3

    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new('UVMap')
    grid = []
    for i in range(V['rows']):
        z = V['hem'] + (V['top'] - V['hem']) * i / (V['rows'] - 1)
        o = Vector((0, axis_y(z), z))
        g = opening(z)
        row = []
        for j in range(V['cols']):
            u = j / (V['cols'] - 1)
            th = g + u * (2 * math.pi - 2 * g)       # from the left front edge round the back to the right one
            d = Vector((math.sin(th), -math.cos(th), 0))
            hit = tree.ray_cast(o, d, 0.6)
            if hit[0] is None:                       # no cloth this way (above the shoulder): keep the row below's reach
                p = o + d * ((grid[-1][j].co - Vector((0, axis_y(z), grid[-1][j].co.z))).length if grid else 0.15)
            else:
                far = hit[0]                         # the outermost cloth within 3 cm (the shirt tail over the jeans)
                while True:
                    nxt = tree.ray_cast(far + d * 0.001, d, 0.03)
                    if nxt[0] is None:
                        break
                    far = nxt[0]
                p = far + d * V['off']
            row.append(bm.verts.new(p))
        grid.append(row)
    pit_c, pit_h, pit_w = V['pit'], V['pit_h'], V['pit_w']
    for i in range(V['rows'] - 1):
        for j in range(V['cols'] - 1):
            z = V['hem'] + (V['top'] - V['hem']) * (i + 0.5) / (V['rows'] - 1)
            g = opening(z)
            th = g + (j + 0.5) / (V['cols'] - 1) * (2 * math.pi - 2 * g)
            q = (z - pit_c) / pit_h
            if abs(q) < 1:
                w = pit_w * math.sqrt(1 - q * q)
                if abs(th - math.pi / 2) < w or abs(th - 3 * math.pi / 2) < w:
                    continue
            f = bm.faces.new((grid[i][j], grid[i][j + 1], grid[i + 1][j + 1], grid[i + 1][j]))
            for l, (a, b) in zip(f.loops, ((j, i), (j + 1, i), (j + 1, i + 1), (j, i + 1))):
                l[uvl].uv = (a / (V['cols'] - 1), b / (V['rows'] - 1))
    bmesh.ops.delete(bm, geom=[x for x in bm.verts if not x.link_faces], context='VERTS')
    edge = [x for x in bm.verts if x.is_boundary]
    for _ in range(6):
        bmesh.ops.smooth_vert(bm, verts=edge, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    me = bpy.data.meshes.new('vest')
    bm.to_mesh(me)
    bm.free()
    vest = bpy.data.objects.new('fisher_%s.vest' % kind, me)
    bpy.context.collection.objects.link(vest)
    _only(vest)
    bpy.ops.object.shade_smooth()
    # pockets with flaps, laid on the vest's surface
    vt = BVHTree.FromObject(vest, bpy.context.evaluated_depsgraph_get())
    bm = bmesh.new()
    bm.from_mesh(me)
    for sx in (1, -1):
        for th0, z, w, h in POCKETS:
            z = bz['Hips'] + (z - 1.009) * s
            o = Vector((0, axis_y(z), z))
            d = Vector((math.sin(th0) * sx, -math.cos(th0), 0))
            hit = vt.ray_cast(o, d, 0.6)
            if hit[0] is None:
                continue
            n = hit[1].normalized()
            up = Vector((0, 0, 1))
            side = up.cross(n).normalized()
            up = n.cross(side).normalized()
            for (cz, hh, dd, ww) in ((0.0, h, 0.011, w), (h * 0.5 + 0.008, 0.024, 0.016, w * 1.06)):
                c = hit[0] + n * dd * 0.5 + up * cz
                r = bmesh.ops.create_cube(bm, size=1.0)
                for vv in r['verts']:
                    lx, ly, lz = vv.co.x, vv.co.y, vv.co.z
                    vv.co = c + side * lx * ww + up * ly * hh + n * lz * dd
    bm.to_mesh(me)
    bm.free()
    sol = vest.modifiers.new('Solidify', 'SOLIDIFY')
    sol.thickness = V['thick']
    sol.offset = -1
    bpy.ops.object.modifier_apply(modifier=sol.name)
    bev = vest.modifiers.new('Bevel', 'BEVEL')
    bev.width = 0.0015
    bev.segments = 1
    bev.limit_method = 'ANGLE'
    bpy.ops.object.modifier_apply(modifier=bev.name)
    # skin it like the shirt under it
    for g in shirt.vertex_groups:
        vest.vertex_groups.new(name=g.name)
    dt = vest.modifiers.new('weights', 'DATA_TRANSFER')
    dt.object = shirt
    dt.use_vert_data = True
    dt.data_types_verts = {'VGROUP_WEIGHTS'}
    dt.vert_mapping = 'POLYINTERP_NEAREST'
    dt.layers_vgroup_select_src = 'ALL'
    dt.layers_vgroup_select_dst = 'NAME'
    bpy.ops.object.modifier_apply(modifier=dt.name)
    arm = vest.modifiers.new('Armature', 'ARMATURE')
    arm.object = rig
    vest.parent = rig
    return vest


# ------------------------------------------------------------------ hats, lathed round the measured head
HATS = {
    # profile from the brim edge up to the crown's centre: (added radius or scale, height above the band, v)
    'm': dict(drop=0.088, rows=[('add', 0.068, -0.028, 0.0), ('add', 0.010, -0.004, 0.25), ('add', 0.007, 0.000, 0.30),
                                ('add', 0.007, 0.030, 0.42), ('scale', 0.93, 0.056, 0.60), ('scale', 0.62, 0.076, 0.85),
                                ('scale', 0.0, 0.082, 1.0)]),
    'f': dict(drop=0.080, rows=[('add', 0.006, -0.002, 0.30), ('add', 0.006, 0.020, 0.42), ('scale', 0.97, 0.055, 0.60),
                                ('scale', 0.72, 0.092, 0.85), ('scale', 0.0, 0.103, 1.0)], bill=(0.075, 0.70)),
}


def make_hat(kind, rig, heads):
    """A hat lathed round the head: the band follows the head's real outline (rays against hair and skull at
    band height), the crown domes over the hair; for her a cap with a curved bill in front."""
    import bmesh
    import math
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    H = HATS[kind]
    dg = bpy.context.evaluated_depsgraph_get()
    trees = [BVHTree.FromObject(o, dg) for o in heads]
    top = max((o.matrix_world @ v.co).z for o in heads for v in o.data.vertices)
    hb = rig.data.bones['mixamorig:Head'].head_local
    zb = top - H['drop']
    c = Vector((0, hb.y, zb))
    cols = 72
    rb = []
    for j in range(cols):
        th = 2 * math.pi * j / cols
        d = Vector((math.sin(th), -math.cos(th), 0))
        far = 0.05
        for t in trees:
            hit = t.ray_cast(c + d * 0.25, -d, 0.25)       # from outside in: the outermost hair or skin
            if hit[0] is not None:
                far = max(far, (hit[0] - c).length)
        rb.append(far)
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new('UVMap')
    rings = []
    for kind_r, a, dz, v in H['rows']:
        ring = []
        for j in range(cols):
            th = 2 * math.pi * j / cols
            d = Vector((math.sin(th), -math.cos(th), 0))
            r = rb[j] + a if kind_r == 'add' else rb[j] * a
            ring.append((bm.verts.new(c + d * r + Vector((0, 0, dz))), v))
        rings.append(ring)
    for i in range(len(rings) - 1):
        for j in range(cols):
            k = (j + 1) % cols
            quad = (rings[i][j], rings[i][k], rings[i + 1][k], rings[i + 1][j])
            f = bm.faces.new([q[0] for q in quad])
            for l, (q, uu) in zip(f.loops, zip(quad, (j / cols, (j + 1) / cols, (j + 1) / cols, j / cols))):
                l[uvl].uv = (uu, q[1])
    if 'bill' in H:                                      # cap bill: a curved tongue out of the front of the band
        length, span = H['bill']
        b0 = rings[0]
        n = 12
        def around(j):                                   # angle from the back, so the front columns sort in order
            return (2 * math.pi * j / cols + math.pi) % (2 * math.pi)
        js = sorted((j for j in range(cols) if abs(around(j) - math.pi) < span), key=around)
        prev = None
        for step in range(n + 1):
            t = step / n
            row = []
            for j in js:
                th = 2 * math.pi * j / cols
                d = Vector((math.sin(th), -math.cos(th), 0))
                edge = 1 - (abs(((th + math.pi) % (2 * math.pi)) - math.pi) / span) ** 2
                r = rb[j] + 0.006 + length * t * edge
                row.append(bm.verts.new(c + d * r + Vector((0, 0, -0.004 - 0.018 * t * t * edge))))
            if prev:
                for a in range(len(js) - 1):
                    f = bm.faces.new((prev[a], prev[a + 1], row[a + 1], row[a]))
                    for l, (uu, vv) in zip(f.loops, ((a / len(js), 0.32), ((a + 1) / len(js), 0.32),
                                                     ((a + 1) / len(js), 0.34), (a / len(js), 0.34))):
                        l[uvl].uv = (uu, vv)
            prev = row
    me = bpy.data.meshes.new('hat')
    bm.to_mesh(me)
    bm.free()
    hat = bpy.data.objects.new('fisher_%s.hat' % kind, me)
    bpy.context.collection.objects.link(hat)
    _only(hat)
    bpy.ops.object.shade_smooth()
    sol = hat.modifiers.new('Solidify', 'SOLIDIFY')
    sol.thickness = 0.004
    sol.offset = 1
    bpy.ops.object.modifier_apply(modifier=sol.name)
    g = hat.vertex_groups.new(name='mixamorig:Head')
    g.add(list(range(len(me.vertices))), 1.0, 'REPLACE')
    arm = hat.modifiers.new('Armature', 'ARMATURE')
    arm.object = rig
    hat.parent = rig
    return hat
