from collections import defaultdict
from math import sqrt
import bpy, bmesh
from mathutils import Vector
import numpy as np

# Batch faces by finish. Coordinates within each wall are along, inward, up.
faces = defaultdict(list)
up = Vector((0, 0, 1))


def frame(a, b):
    global origin, along, inward
    origin = a
    along = (b - a).normalized()
    inward = up.cross(along)
    return (b - a).length


def point(x, y, z):
    return origin + x * along + y * inward + z * up


def face(mat, *corners):
    vs = [point(*v) for v in corners]
    normal = (vs[1] - vs[0]).cross(vs[2] - vs[0]).normalized()
    u = along if abs(normal.dot(along)) < 0.8 else inward
    v = up if abs(normal.z) < 0.8 else inward
    faces[mat].append((vs, [(q.dot(u) / 4, q.dot(v) / 4) for q in vs]))


def panel(mat, l, r, b, t, y=0):
    face(mat, (l, y, b), (r, y, b), (r, y, t), (l, y, t))


def box(mat, l, r, a, d, b, t):
    panel(mat, l, r, b, t, a)
    panel(mat, r, l, b, t, d)
    for x, y, z in [(l, d, a), (r, a, d)]:
        face(mat, (x, y, b), (x, z, b), (x, z, t), (x, y, t))
    for h, y, z in [(t, a, d), (b, d, a)]:
        face(mat, (l, y, h), (r, y, h), (r, z, h), (l, z, h))


def nosing(mat, l, r, y, back, b, t):
    # Chamfer the exposed leading edge of a stone sill or stair.
    cut = 0.025
    panel(mat, l, r, b, t - cut, y)
    face(mat, (l, y, t - cut), (r, y, t - cut), (r, y + cut, t), (l, y + cut, t))
    face(mat, (l, y + cut, t), (r, y + cut, t), (r, back, t), (l, back, t))
    face(mat, (l, back, b), (r, back, b), (r, y, b), (l, y, b))
    for x in (l, r):
        pts = [(x, y, b), (x, back, b), (x, back, t), (x, y + cut, t), (x, y, t - cut)]
        face(mat, *(pts if x == r else pts[::-1]))


def strip(mat, a, b, depth, width):
    x, z = a
    X, Z = b
    scale = width / sqrt((X - x) ** 2 + (Z - z) ** 2)
    dx, dz = (z - Z) * scale, (X - x) * scale
    face(mat, (x, depth, z), (X, depth, Z), (X + dx, depth, Z + dz), (x + dx, depth, z + dz))


def glazing(mat, l, r, sill, head, depth, corners):
    # Keep a separate unit square per opening, including its arched fanlight.
    pts = [point(x, depth, z) for x, z in corners]
    offset = int((origin.x + 30) * 17 + l * 7 + sill * 11) % 127
    uv = [(offset + (x - l) / (r - l), (z - sill) / (head - sill)) for x, z in corners]
    faces[mat].append((pts, uv))


def assemble(scene, materials):
    for mat, parts in faces.items():
        mesh = bpy.data.meshes.new(mat)
        verts, polygons, coords = [], [], []
        for pts, uv in parts:
            polygons.append(range(len(verts), len(verts) + len(pts)))
            verts.extend(pts)
            coords.extend(uv)
        mesh.from_pydata(verts, [], polygons)
        if (
            mat in ('Stone', 'Slate', 'Wall')
            or 'glass' in mat.lower()
            or any(node.type == 'TEX_IMAGE' for node in materials[mat].node_tree.nodes)
        ):
            mesh.uv_layers.new().data.foreach_set('uv', np.array(coords, dtype=np.float32).ravel())
        # Weld adjacent panels for editing. Tangent generation accepts triangles and quads.
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=0.00001)
        bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
        bm.to_mesh(mesh)
        bm.free()
        mesh.materials.append(materials[mat])
        obj = bpy.data.objects.new(mat, mesh)
        scene.collection.objects.link(obj)
