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
RETEX = {'male_casualsuit03': 'outfit_%s.png', 'shoes03': 'boots_%s.png', 'skin': 'skin_%s.png'}   # ours (retex.py)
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
    """props hang from these (rod in the hands, gear on the back and belt); same spots as the old rig"""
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
    t_pose(rig, meshes)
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
