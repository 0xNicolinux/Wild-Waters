"""From project root: blender -b -noaudio --factory-startup --python-exit-code 1 -P tools/character/blender/market_hat.py
Fit the market keeper's hat to the existing MPFB rig. Only the accessory ships.
"""
import bpy
from math import cos, sin, pi
from mathutils import Vector
from pathlib import Path

assets = Path.cwd() / 'public/assets'
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(assets / 'fisher3_f.glb'))
rig = next(o for o in bpy.context.scene.objects if o.type == 'ARMATURE')
head = rig.matrix_world @ rig.data.bones['mixamorig:Head'].head_local
bpy.data.objects['fisher_f.hat'].hide_render = True
bpy.data.objects['fisher_f.hat'].hide_set(True)
verts, faces, colors = [], [], []

def patch(rows, cols, at, paint):
    start = len(verts)
    for i in range(rows + 1):
        for j in range(cols):
            verts.append(at(i, 2*pi*j/cols))
    for i in range(rows):
        for j in range(cols):
            a = start + i*cols + j
            b = start + i*cols + (j+1) % cols
            faces.append((a,b,b+cols,a+cols))
            colors.append(paint(i,j))

# The brim lifts at the sides. The edge is rolled under and bound with ochre cord.
straw = ['e9bb6a','db9e50','f2ca80','eab364']
profile = [(.087,.105),(.150,.097),(.161,.096),(.164,.098),(.162,.101)]
profile += [(.158-i*.008,.101+.009*i/8) for i in range(9)]
profile += [(.092,.118),(.085,.156),(.078,.178),(.066,.187),(.040,.185),(.0001,.182)]
def ring(r,h,t):
    wave = max(0, (r-.09)/.074)
    return (r*cos(t), -.017+1.16*r*sin(t), h+wave*(.008*cos(2*t)+.004*sin(3*t)+.030*max(0,-sin(t)))+.003*cos(t))
def weave(i,j):
    if i < 2: return 'b3793b'
    if i < 5: return ['97532f','c17a3c'][j%2]
    return straw[(i+j%2)%4]
patch(len(profile)-1,48,lambda i,t:ring(*profile[i],t),weave)
band = [(.095,.113),(.095,.117),(.090,.139),(.090,.142)]
patch(3,48,lambda i,t:ring(*band[i],t),lambda i,j:['912f25','c4432b','f47742'][i])

# A small river daisy and two leaves on the right side of the band.
def oval(center, axis, side, normal, color):
    def point(i,t):
        a = (i/4-.5)*pi
        return center + axis*sin(a) + (side*cos(t)+normal*sin(t))*cos(a)
    patch(4,8,point,lambda i,j:color)

n = Vector((.76,-.65,.16)).normalized()
u = Vector((.65,.76,0)).normalized()
v = n.cross(u)
c = Vector((.073,-.085,.135))
for a in [.58, 2.85]:
    d = u*cos(a)+v*sin(a)
    oval(c+d*.028-n*.006,d*.031,n.cross(d)*.009,n*.004,'36786b')
for k in range(9):
    a = k*2*pi/9
    d = u*cos(a)+v*sin(a)
    oval(c+d*.014,d*.013,n.cross(d)*.006,n*.004,'fff0c4')
oval(c+n*.004,u*.010,v*.010,n*.006,'f4a021')

mesh = bpy.data.meshes.new('Straw, ribbon and river daisy')
mesh.from_pydata(verts, [], faces)
attr = mesh.color_attributes.new(name='Color',type='BYTE_COLOR',domain='CORNER')
for face, color in zip(mesh.polygons, colors):
    face.use_smooth = True
    for loop in face.loop_indices:
        attr.data[loop].color_srgb = [b/255 for b in bytes.fromhex(color)] + [1]
obj = bpy.data.objects.new('market_hat', mesh)
bpy.context.collection.objects.link(obj)
mat = bpy.data.materials.new('Straw')
mat.use_nodes = True
nodes = mat.node_tree.nodes
vc = nodes.new('ShaderNodeVertexColor')
vc.layer_name = 'Color'
mat.node_tree.links.new(vc.outputs[0],nodes.get('Principled BSDF').inputs['Base Color'])
mesh.materials.append(mat)
bpy.ops.object.select_all(action='DESELECT')
obj.select_set(True)
bpy.context.view_layer.objects.active = obj
bpy.ops.export_scene.gltf(filepath=str(assets / 'market_hat.glb'), use_selection=True,
                          export_format='GLB', export_vertex_color='ACTIVE', export_materials='NONE')
obj.location = head
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == 'VIEW_3D':
            view = area.spaces.active
            view.region_3d.view_location = head
            view.region_3d.view_distance = .78
            view.region_3d.view_rotation = Vector((-.26, 1, -.04)).to_track_quat('-Z', 'Y')
            view.overlay.show_overlays = False
            view.shading.color_type = 'TEXTURE'

bpy.context.preferences.filepaths.save_version = 0
Path('work').mkdir(exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=str(Path.cwd()/'work/market_keeper_v2.blend'), compress=True)
