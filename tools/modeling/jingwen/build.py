"""Blender 5.3. Local metres, +Y north. Run in a fresh Blender scene."""

from math import cos, sin, pi, sqrt
from pathlib import Path
import json
import os

import bpy
import numpy as np
from mathutils import Vector

here = Path(__file__).resolve().parent
campus = here.parents[2] / 'campuses/shouxi'
for folder in (here / 'textures', here / 'views', campus / 'assets/models'):
    folder.mkdir(exist_ok=True)
p = json.loads((here / 'parameters.json').read_text())
building = next(b for b in json.loads((campus / 'campus.json').read_text())['建筑'] if b['OSMid'] == p['id'])
ox, oz = p['originXZ']
ring = [Vector((x - ox, oz - z, 0)) for x, z in building['轮廓']]
if bpy.app.background:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.name = '039 敬文图书馆'
else:
    scene = bpy.data.scenes.new('039 敬文图书馆')
bpy.context.window.scene = scene
materials = {}
rng = np.random.default_rng(39)


def texture(name, rgb, data=False):
    h, w = rgb.shape[:2]
    img = bpy.data.images.new(name, width=w, height=h, alpha=False)
    img.colorspace_settings.name = 'Non-Color' if data else 'sRGB'
    rgba = np.ones((h, w, 4), dtype=np.float32)
    rgba[:, :, :3] = rgb.clip(0, 1)
    img.pixels.foreach_set(rgba.ravel())
    img.filepath_raw = str(here / 'textures' / (name + '.png'))
    img.save()
    img.pack()
    return img


def material(name, color, rough=0.72, metal=0, grid=None):
    mat = materials[name] = bpy.data.materials.new(name)
    mat.use_backface_culling = True
    tree = mat.node_tree
    shader = next(n for n in tree.nodes if n.type == 'BSDF_PRINCIPLED')
    base = np.array(list(bytes.fromhex(color))) / 255
    shader.inputs['Base Color'].default_value = (*base**2.2, 1)
    shader.inputs['Roughness'].default_value = rough
    shader.inputs['Metallic'].default_value = metal
    if not grid:
        return
    # Four metres per tile. Pigment, grout occlusion and micro-relief share a pattern.
    y, x = np.indices((256, 256))
    nx, ny = grid
    gx, gy = x * nx // 256, y * ny // 256
    grout = ((x * nx % 256 < nx) | (y * ny % 256 < ny)).astype(float)
    if name in ('Porcelain', 'Grey tile'):
        grout *= 0.12
    grain = np.round(rng.normal(0, 0.01, x.shape) * 100) / 100
    variation = rng.normal(0, 0.008, (ny, nx))[gy, gx] + grain
    # Seamless, subdued vertical weathering with several wavelengths.
    for freq in (1, 3, 7, 15, 29):
        variation += (
            0.006 * np.sin(x * freq * pi / 128 + rng.uniform(0, 6.28)) * (1 + 0.45 * np.cos(y * pi / 128))
        )
    dy, dx = np.gradient(variation - 0.24 * grout)
    for i, (suffix, pixels) in enumerate(
        [
            ('base', base * (1 + variation - 0.15 * grout)[:, :, None]),
            ('normal', np.stack([0.5 - dx, 0.5 - dy, np.ones_like(dx)], axis=2)),
            (
                'orm',
                np.stack([1 - 0.28 * grout, rough + variation + 0.09 * grout, np.zeros_like(dx)], axis=2),
            ),
        ]
    ):
        tex = tree.nodes.new('ShaderNodeTexImage')
        tex.location = (-820, 330 - i * 330)
        tex.image = texture(name + '-' + suffix, pixels, i != 0)
        if i == 0:
            tree.links.new(tex.outputs[0], shader.inputs['Base Color'])
        elif i == 1:
            normal = tree.nodes.new('ShaderNodeNormalMap')
            normal.location = (-460, 0)
            tree.links.new(tex.outputs[0], normal.inputs['Color'])
            tree.links.new(normal.outputs[0], shader.inputs['Normal'])
        else:
            split = tree.nodes.new('ShaderNodeSeparateColor')
            split.location = (-460, -340)
            tree.links.new(tex.outputs[0], split.inputs[0])
            tree.links.new(split.outputs[1], shader.inputs['Roughness'])
            tree.links.new(split.outputs[2], shader.inputs['Metallic'])
            group = bpy.data.node_groups.get('glTF Material Output')
            if group is None:
                group = bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree')
                group.interface.new_socket(name='Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
            ao = tree.nodes.new('ShaderNodeGroup')
            ao.location = (-210, -450)
            ao.node_tree = group
            tree.links.new(split.outputs[0], ao.inputs[0])


material('Porcelain', 'd5d3cc', grid=(8, 16))
material('Grey tile', '92969c', grid=(8, 16))
material('Granite', '8b8684', grid=(3, 8))
material('Paving', 'aaa49b', grid=(5, 8))
material('Concrete', 'bebcb4')
material('Roof', '777d85', grid=(4, 4))
material('Aluminium', '646365', 0.41, 0.62)
material('Glass', '435055', 0.27, 0.18)
material('Upper glass', '8d9da5', 0.24, 0.24)
material('Middle glass', '63757c', 0.28, 0.22)
material('Skylight', '477980', 0.26, 0.31)
material('Bronze', 'a47c4c', 0.43, 0.73)
material('Door', '7d2635', 0.48, 0.28)

import sys
sys.path.insert(0, str(here.parent))
import parts
from parts import faces, up, frame, point, face, panel, box, nosing, strip, glazing

faces.clear()
levels = p['levels']
roof = levels[-1]
cap = roof + p['parapet']
recess = p['reveal']


def bay(i, count, pitch, floor, front):
    l, r = i * pitch, (i + 1) * pitch
    c = (l + r) / 2
    b, t = levels[floor : floor + 2]
    wall = 'Granite' if floor == 0 else 'Grey tile' if floor in (1, 2) and 0 < i < count - 1 else 'Porcelain'
    if front and floor == 0 and 2 <= i < count - 2:
        glazing('Glass', l, r, 0.4, t, 0.12, [(l, 0.4), (r, 0.4), (r, t), (l, t)])
        for j in range(4):
            x = l + pitch * j / 4
            box('Aluminium', x - 0.04, x + 0.04, -0.04, 0.12, 0.4, t)
        box('Aluminium', l, r, -0.04, 0.12, 3.42, 3.52)
        if i != count // 2:
            for z in (1.62, 1.80):
                panel('Skylight', l, r, z, z + 0.10, 0.106)
        return
    arch = floor == 3
    w = min(pitch * 0.71, p['windowWidth']) * (0.82 if arch else 1)
    a, d = c - w / 2, c + w / 2
    s = b + (1.04 if floor == 0 else 0.94 if floor in (1, 2) else 0.74)
    h = t - 0.66
    spring = h - 1.32 if arch else h
    # Continue the grey field to the end reveals, keeping the corner piers pale.
    middle = floor in (1, 2) and count > 1
    panel('Grey tile' if middle and i else wall, l, a, b, t)
    panel('Grey tile' if middle and i < count - 1 else wall, d, r, b, t)
    panel(wall, a, d, b, s)
    if floor == 0:
        for row in range(3, 9):
            z = row * 0.48
            panel('Aluminium', l, a, z, z + 0.038, -0.012)
            panel('Aluminium', d, r, z, z + 0.038, -0.012)
    glass = ['Glass', 'Glass', 'Middle glass', 'Upper glass'][floor]
    glazing(glass, a, d, s, h, recess, [(a, s), (d, s), (d, spring), (a, spring)])
    arc = (
        [(c - w / 2 * cos(pi * j / 16), spring + 1.32 * sin(pi * j / 16)) for j in range(17)]
        if arch
        else [(a, h), (d, h)]
    )
    for (x, z), (X, Z) in zip(arc, arc[1:]):
        face(wall, (x, 0, z), (X, 0, Z), (X, 0, t), (x, 0, t))
        face('Concrete', (x, recess, z), (X, recess, Z), (X, 0, Z), (x, 0, z))
        strip('Aluminium', (X, Z), (x, z), recess - 0.04, 0.092)
        if arch:
            glazing(glass, a, d, s, h, recess, [(c, spring), (X, Z), (x, z)])
    for x, sign in [(a, 1), (d, -1)]:
        y, Y = (0, recess) if sign == 1 else (recess, 0)
        face('Concrete', (x, y, s), (x, Y, s), (x, Y, spring), (x, y, spring))
        panel('Aluminium', x - 0.065, x + 0.065, s, spring, recess - 0.04)
    nosing('Concrete', a - 0.11, d + 0.11, -0.105, recess, s - 0.105, s + 0.02)
    cross = spring if arch else h - 0.88
    box('Aluminium', a, d, recess - 0.065, recess, cross - 0.04, cross + 0.04)
    for x in [c] if arch else [c - w / 6, c + w / 6]:
        box('Aluminium', x - 0.036, x + 0.036, recess - 0.06, recess, s, cross)
    if arch:

        def fan(k):
            return c + 0.57 * cos(k * pi / 12), spring + 0.61 * sin(k * pi / 12)

        for j in range(12):
            strip('Aluminium', fan(j), fan(j + 1), recess - 0.06, 0.065)


outline = [11, 6, 5, 4, 3, 2, 1, 0, 15, 14, 13, 12]
for j, idx in enumerate(outline):
    length = frame(ring[idx], ring[outline[(j + 1) % len(outline)]])
    count = p['frontBays'] if idx in (11, 1) else p['sideBays'] if length > 35 else 1 if length > 5 else 0
    if count:
        for floor in range(4):
            for i in range(count):
                bay(i, count, length / count, floor, idx == 11)
    else:
        panel('Granite', 0, length, 0, levels[1])
        panel('Porcelain', 0, length, levels[1], roof)
    for row in (1, 2, 9):
        z = row * 0.48
        if idx == 11:
            for l, r in [(0, length * 2 / count), (length * (1 - 2 / count), length)]:
                panel('Aluminium', l, r, z, z + 0.038, -0.012)
        else:
            panel('Aluminium', 0, length, z, z + 0.038, -0.012)
    box('Concrete', 0, length, -0.06, 0.1, 0, 0.48)
    for z in levels[1:-1]:
        box('Grey tile' if z == levels[2] else 'Concrete', 0, length, -0.045, 0.1, z - 0.04, z + 0.01)
    box('Porcelain', 0, length, 0, 0.34, roof - 0.01, cap)
    box('Concrete', -0.08, length + 0.08, -0.13, 0.44, cap, cap + 0.14)
    if length > 35:
        for x in (0.54, length - 0.54):
            for k in range(12):
                a, d = k * pi / 6, (k + 1) * pi / 6
                l, y = x + 0.17 * cos(a), -0.2 + 0.17 * sin(a)
                r, Y = x + 0.17 * cos(d), -0.2 + 0.17 * sin(d)
                face('Aluminium', (l, y, 0.12), (r, Y, 0.12), (r, Y, cap), (l, y, cap))
            for z in levels[1:]:
                box('Aluminium', x - 0.2, x + 0.2, -0.39, 0.01, z - 0.055, z + 0.055)

# Flat roof follows the recessed side walls, independent of the entrance canopy.
faces['Roof'].append(
    ([ring[k] + roof * up for k in outline], [(ring[k].x / 4, ring[k].y / 4) for k in outline])
)
width = frame(ring[11], ring[6])
cw, cd, rise = p['crown']
cx = width / 2
cy = 26
box('Concrete', cx - cw / 2, cx + cw / 2, cy - cd / 2, cy + cd / 2, roof, roof + rise)


def pane(x, y):
    return (x, y, roof + rise + 0.06 + 0.85 * (1 - abs(y - cy) / (cd / 2)))


for sign in (-1, 1):
    y = cy + sign * cd / 2
    l, r = cx - cw / 2, cx + cw / 2
    a, d = sorted([cy, y])
    face('Skylight', pane(l, a), pane(r, a), pane(r, d), pane(l, d))
    # End aprons seal the triangular gables below the sloping glass.
    for x in (l, r):
        outer, inner = (a, d) if x == r else (d, a)
        face('Concrete', (x, outer, roof + rise), (x, inner, roof + rise), pane(x, inner), pane(x, outer))
    box('Concrete', l, r, y - 0.09, y + 0.09, roof + rise, roof + rise + 0.14)
    for i in range(17):
        x = l + i * cw / 16
        face(
            'Aluminium',
            *[
                (X, Y, Z + 0.028)
                for X, Y, Z in (
                    pane(x - 0.065, a),
                    pane(x + 0.065, a),
                    pane(x + 0.065, d),
                    pane(x - 0.065, d),
                )
            ],
        )
        if i % 4 == 0:
            face(
                'Concrete',
                *[
                    (X, Y, Z + 0.064)
                    for X, Y, Z in (
                        pane(x - 0.13, a),
                        pane(x + 0.13, a),
                        pane(x + 0.13, d),
                        pane(x - 0.13, d),
                    )
                ],
            )
    for i in range(9):
        yy = a + (d - a) * i / 8
        z = pane(cx, yy)[2]
        box('Concrete' if i % 4 == 0 else 'Aluminium', l, r, yy - 0.06, yy + 0.06, z + 0.01, z + 0.09)

frame((ring[9] + ring[8]) / 2, ring[8])
# The plaza surface is already raised above the campus origin.
parts.origin = parts.origin + up * 0.095
pw, depth, soffit, top = p['portico']
half = pw / 2
# The porch is slightly trapezoidal on the campus plan.
corners = [ring[k] + up * 0.545 for k in (9, 8, 7, 10)]
faces['Paving'].append((corners, [(q.x / 4, q.y / 4) for q in corners]))
for a, b in zip(corners, corners[1:] + corners[:1]):
    faces['Granite'].append(
        (
            [a - 0.545 * up, b - 0.545 * up, b, a],
            [(0, 0), ((b - a).length / 4, 0), ((b - a).length / 4, 0.136), (0, 0.136)],
        )
    )
for i in range(3):
    box('Paving', -7.3, 7.3, -1.29 + i * 0.43, -0.86 + i * 0.43, -0.095, 0.15 * (i + 1) - 0.01)
    z = 0.15 * (i + 1)
    y = -1.29 + i * 0.43
    nosing('Granite', -7.3, 7.3, y - 0.032, y + 0.43, z - 0.055, z)
for side in (-1, 1):
    x = 8.23 * side
    # Side ramps and stone cheek walls.
    l, r = x - 0.86, x + 0.86
    face('Paving', (l, -2.7, 0), (r, -2.7, 0), (r, 0, 0.45), (l, 0, 0.45))
    for a in (l, r):
        pts = [(a, -2.7, 0), (a, 0, 0), (a, 0, 0.45)]
        face('Granite', *(pts if a == r else pts[::-1]))
for x in (-8.5, -3, 3, 8.5):
    box('Porcelain', x - 0.37, x + 0.37, 0.24, 1.03, 0.45, soffit)
    box('Granite', x - 0.4, x + 0.4, 0.21, 1.06, 0.45, 1.24)
    box('Concrete', x - 0.44, x + 0.44, 0.17, 1.1, soffit - 0.12, soffit)
box('Concrete', -half, half, 0, depth + 0.52, soffit, top)
nosing('Aluminium', -half - 0.05, half + 0.05, -0.075, 0.025, soffit + 0.10, soffit + 0.18)
box('Concrete', -half, half, -0.08, depth + 0.52, soffit - 0.1, soffit)
panel('Aluminium', -half, half, soffit + 1.12, soffit + 1.146, -0.016)
for x in (-6, 0, 6):
    box('Aluminium', x - 0.55, x + 0.55, 2, 2.42, soffit - 0.18, soffit - 0.1)
    box('Porcelain', x - 0.47, x + 0.47, 2.04, 2.38, soffit - 0.19, soffit - 0.18)
box('Concrete', -half - 0.14, half + 0.14, -0.14, depth + 0.52, top, top + 0.14)
box('Aluminium', -half, half, -0.025, 0.1, soffit, soffit + 0.13)
for x in range(-8, 9, 2):
    panel('Aluminium', x - 0.012, x + 0.012, soffit + 0.13, top, -0.01)
# Door head, jambs and safety stripes on the glazed entrance.
box('Aluminium', -2.48, 2.48, depth - 0.72, depth + 0.04, 3.55, 3.68)
for side in (-1, 1):
    x = side * 2.43
    box('Aluminium', x - 0.05, x + 0.05, depth - 0.72, depth + 0.04, 0.45, 3.55)
for i in range(-2, 2):
    x = i * 1.19
    box('Door', x, x + 1.18, depth - 0.66, depth - 0.43, 0.45, 3.55)
    a, d = x + 0.13, x + 1.05
    glazing('Glass', a, d, 1.03, 3.38, depth - 0.67, [(a, 1.03), (d, 1.03), (d, 3.38), (a, 3.38)])
    for edge in (a, d):
        box('Aluminium', edge - 0.025, edge + 0.025, depth - 0.705, depth - 0.665, 1.01, 3.4)
    u = x + (0.99 if i % 2 == 0 else 0.18)
    box('Bronze', u - 0.028, u + 0.028, depth - 0.76, depth - 0.67, 1.38, 2.14)

font = bpy.data.fonts.load(os.getenv('YZU_FONT', '/usr/share/fonts/google-noto-sans-sc-fonts/NotoSansSC-Bold.otf'))
curve = bpy.data.curves.new('馆名', 'FONT')
curve.font = font
curve.body = '敬 文 图 书 馆'
curve.align_x = curve.align_y = 'CENTER'
curve.size = 2.75
curve.space_character = 1.7
curve.extrude = 0.055
curve.bevel_depth = 0.018
curve.bevel_resolution = 1
curve.resolution_u = 3
sign = bpy.data.objects.new('敬文图书馆', curve)
scene.collection.objects.link(sign)
sign.location = point(0, -0.1, (soffit + top) / 2)
sign.rotation_euler = (pi / 2, 0, parts.along.to_2d().angle_signed(Vector((1, 0))))
curve.materials.append(materials['Bronze'])

parts.assemble(scene, materials)
glb = campus / 'assets/models/jingwen.glb'
bpy.ops.export_scene.gltf(
    filepath=str(glb), use_active_scene=True, export_animations=False, export_yup=True, export_tangents=True
)
scene.world = bpy.data.worlds.new('Overcast daylight')
background = next(n for n in scene.world.node_tree.nodes if n.type == 'BACKGROUND')
background.inputs[0].default_value = (1.08, 1.19, 1.32, 1)
bpy.ops.object.light_add(type='SUN', rotation=(0.72, 0.28, 0.33))
sun = bpy.context.object
sun.data.energy = 2.5
sun.data.angle = 0.18
bpy.ops.mesh.primitive_plane_add(size=500, location=(0, 0, -0.01))
floor = bpy.context.object
floor.name = 'Preview plaza'
floor.location.z = 0.094
floor.data.materials.append(materials['Paving'])
bpy.ops.object.camera_add()
cam = scene.camera = bpy.context.object
scene.render.engine = 'CYCLES'
scene.cycles.samples = 10
scene.cycles.max_bounces = 3
scene.render.resolution_x = 960
scene.render.resolution_y = 720
scene.render.resolution_percentage = 100
scene.render.use_persistent_data = bpy.app.background
views = {
    'photo': ((48.643, -40.019, 1.7), (28.877, -24.712, 6.98), 32.286),
    'front': ((5, -86, 9), (1, -21, 9), 42),
    'west': ((-88, -6, 10), (0, 0, 10), 39),
    'east': ((88, 6, 10), (0, 0, 10), 39),
    'aerial': ((56, -64, 87), (0, 0, 8), 42),
    'entry': ((3, -42, 1.65), (2, -26, 4.1), 22),
    'window': ((19, -35, 12), (15, -24, 13.9), 46),
    'roof': ((25, -26, 36), (0, 0, 19), 32),
}
for name in os.environ.get('VIEWS', ' '.join(views)).split():
    pos, target, lens = views[name]
    cam.location = pos
    cam.rotation_euler = (Vector(target) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    cam.data.lens = lens
    scene.render.filepath = str(here / 'views' / f'{name}.png')
    bpy.ops.render.render(write_still=True)

if bpy.app.background:
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(here / 'jingwen.blend'), compress=True, copy=True)
