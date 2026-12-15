"""Create the editable rainbow trout, using the game's own geometry and paint.
From the project root:
    node tools/fish/truta.mjs
    timeout 60 blender -b --factory-startup -noaudio --python-exit-code 1 -P tools/fish/truta.py
"""
import json
from pathlib import Path
from math import sin, pi, radians

import bpy
import bmesh
from mathutils import Vector, Quaternion

root = Path(__file__).resolve().parents[2]
work = root / 'work'
parts = json.loads((work / 'truta.json').read_text())
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.frame_start, scene.frame_end, scene.render.fps = 0, 29, 30
scene.render.resolution_x, scene.render.resolution_y = 1200, 675
scene.render.resolution_percentage = 100
scene.view_settings.view_transform = 'AgX'
scene.world = bpy.data.worlds.new('Lake')
scene.world.use_nodes = True
scene.world.node_tree.nodes.get('Background').inputs['Color'].default_value = (.018, .065, .085, 1.)
scene.render.engine = 'CYCLES'
scene.cycles.samples = 12
scene.cycles.use_denoising = True
scene.render.film_transparent = False
bpy.context.preferences.filepaths.save_version = 0

def link(name, data):
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    return obj

atlas = bpy.data.images.load(str(work / 'truta.png'))
atlas.pack()
materials = {}

def material(color):
    if color in materials:
        return materials[color]
    mat = bpy.data.materials.new(color or 'Truta • Escamas e raios')
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    bsdf = nodes.get('Principled BSDF')
    bsdf.inputs['Roughness'].default_value = .23 if color else .39
    bsdf.inputs['Metallic'].default_value = 0 if color else .09
    if color:
        rgba = tuple((v / 255) ** 2.2 for v in bytes.fromhex(color[1:])) + (1,)
        bsdf.inputs['Base Color'].default_value = rgba
        mat.diffuse_color = rgba
    else:
        tex = nodes.new('ShaderNodeTexImage')
        tex.image = atlas
        tex.location = (-520, 240)
        mat.node_tree.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
    materials[color] = mat
    return mat

rig = link('Truta', bpy.data.armatures.new('Truta'))
rig.data.display_type = 'STICK'
rig.show_in_front = True
bpy.context.view_layer.objects.active = rig
rig.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
bones = rig.data.edit_bones

def bone(name, start, end, parent=None):
    b = bones.new(name)
    b.head, b.tail = start, end
    if parent:
        b.parent = bones[parent]
        b.use_connect = (b.parent.tail - b.head).length < 1e-6

bone('root', (.12, 0, 0), (.12, 0, .08))
bone('head', (.12, 0, 0), (.49, 0, 0), 'root')
spine = ['spine.01', 'spine.02', 'spine.03', 'peduncle', 'tail']
joints = [.12, -.015, -.15, -.265, -.355, -.51]
for i, name in enumerate(spine):
    bone(name, (joints[i], 0, 0), (joints[i + 1], 0, 0), spine[i-1] if i else 'root')
bone('dorsal', (.01, 0, .108), (.015, 0, .195), 'spine.01')
bone('adipose', (-.226, 0, .05), (-.245, 0, .098), 'spine.03')
bone('anal', (-.22, 0, -.055), (-.25, 0, -.125), 'spine.03')
for side, y in [('R', -1), ('L', 1)]:
    bone('pectoral.' + side, (.225, y*.047, -.063), (.123, y*.095, -.07), 'head')
    bone('pelvic.' + side, (-.032, y*.023, -.092), (-.1, y*.061, -.138), 'spine.02')
bpy.ops.object.mode_set(mode='OBJECT')

# Blend across short joint zones. The head and the narrow tip of the tail
# remain rigid. Fins share the body weights along the seam, flex at the rays.
def body_weights(x):
    prev = 'head'
    for joint, name in zip(joints, spine):
        width = .026 if name == 'tail' else .044
        if x > joint + width:
            return {prev: 1.0}
        if x > joint - width:
            t = (joint + width - x) / (2 * width)
            t = t*t*(3 - 2*t)
            return {prev: 1-t, name: t}
        prev = name
    return {prev: 1.0}

def groups(values, n):
    return zip(*[iter(values)] * n)

for part in parts:
    name = part['name']
    mesh = bpy.data.meshes.new(name)
    # Three.js +Y up -> Blender +Z up. +X always points at the nose.
    vertices = [(x, -z, y) for x, y, z in groups(part['vertices'], 3)]
    triangles = list(groups(part['faces'], 3))
    uv = list(groups(part['uv'], 2))
    # Restore the original quad grids on the body and the fans for editing.
    faces = []
    for a, b in groups(triangles, 2):
        # Body caps are fans sharing the first index. Eyes are UV spheres.
        if not part.get('color') and a[0] != b[0]:
            faces.append((a[0], a[1], b[2], a[2]))
        else:
            faces.extend((a, b))
    mesh.from_pydata(vertices, [], faces)
    mesh.materials.append(material(part.get('color')))
    obj = link(name, mesh)
    layer = mesh.uv_layers.new(name='Atlas')
    for loop in mesh.loops:
        layer.data[loop.index].uv = uv[loop.vertex_index]
    for i, (x, _, _) in enumerate(vertices):
        weights = body_weights(x)
        if name not in ('body', 'tail') and not part.get('color'):
            t = min(1, max(0, (uv[i][1] - .02) / .46))
            weights = {k: w*(1-t) for k, w in weights.items()}
            weights[name] = t
        for k, w in weights.items():
            if w > 0:
                group = obj.vertex_groups.get(k) or obj.vertex_groups.new(name=k)
                group.add([i], w, 'REPLACE')
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=1e-6)
    bm.to_mesh(mesh)
    bm.free()
    for poly in mesh.polygons:
        poly.use_smooth = True
    obj.parent = rig
    obj.modifiers.new('Swim', 'ARMATURE').object = rig

# Bone axes differ by fin. Express each oscillation in armature rest space.
def rotate(name, axis, degrees, frame):
    p = rig.pose.bones[name]
    local_axis = p.bone.matrix_local.to_quaternion().inverted() @ Vector(axis)
    p.rotation_quaternion = Quaternion(local_axis, radians(degrees))
    p.keyframe_insert(data_path='rotation_quaternion', frame=frame, group=name)

for frame in range(0, 31, 2):
    t = frame * 2*pi / 30
    rotate('root', (1, 0, 0), 2.3*sin(t-.5), frame)
    rotate('head', (0, 0, 1), -2.6*sin(t+.6), frame)
    for i, name in enumerate(spine):
        rotate(name, (0, 0, 1), [3, 6, 9, 13, 18][i]*sin(t-.96*i), frame)
    for name, phase in [('dorsal', .6), ('adipose', 2.7), ('anal', 2.2)]:
        rotate(name, (1, 0, 0), 7*sin(t-phase), frame)
    for side, sign in [('R', 1), ('L', -1)]:
        rotate('pectoral.'+side, (0, 0, 1), sign*(6+12*sin(t+sign*.4)), frame)
        rotate('pelvic.'+side, (0, 0, 1), sign*(4+8*sin(t-.95+sign*.3)), frame)
rig.animation_data.action.name = 'Swim'
for layer in rig.animation_data.action.layers:
    for strip in layer.strips:
        for bag in strip.channelbags:
            for fc in bag.fcurves:
                fc.modifiers.new('CYCLES')
scene.frame_set(0)
scene.frame_end = 30  # duplicate endpoint for seamless interpolation in glTF
bpy.ops.export_scene.gltf(filepath=str(root / 'public/assets/truta_preview.glb'),
                          export_format='GLB', export_animations=True, export_frame_range=True,
                          export_animation_mode='ACTIONS', export_yup=True, export_force_sampling=True)
scene.frame_end = 29

def aim(obj, location):
    obj.location = location
    obj.rotation_euler = (Vector((0, 0, .02)) - obj.location).to_track_quat('-Z', 'Y').to_euler()

camera = link('Perfil', bpy.data.cameras.new('Perfil'))
camera.data.type = 'ORTHO'
camera.data.ortho_scale = 1.21
aim(camera, (.38, -2, .32))
scene.camera = camera
for name, loc, energy, color in [
    ('Sol', (.4, -.85, 1.5), 44, (1, .91, .77)),
    ('Reflexo', (.1, -1.25, -.5), 16, (.62, .86, 1)),
    ('Contorno', (-.5, .65, .9), 60, (.55, .93, 1)),
]:
    light = bpy.data.lights.new(name, type='AREA')
    light.energy, light.color, light.size = energy, color, .9
    aim(link(name, light), loc)
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == 'VIEW_3D':
            view = area.spaces.active
            view.region_3d.view_perspective = 'CAMERA'
            view.shading.color_type = 'TEXTURE'
            view.overlay.show_overlays = False
bpy.ops.wm.save_as_mainfile(filepath=str(work / 'truta.blend'), compress=True)
print('Truta saved', flush=True)
