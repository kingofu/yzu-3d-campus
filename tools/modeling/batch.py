"""Blender background build. Wall indices refer to campus.json, all architectural details estimated."""

import json, sys, math, os
from pathlib import Path
import bpy
from mathutils import Vector

here = Path(__file__).resolve().parent
sys.path.insert(0, str(here))
import parts, landmarks, residential
from parts import frame, face, panel, box, nosing, glazing, faces, assemble, up
from register import main as scan

# edge, bay pitch, glass fraction, wall, frame, accent, estimated roof blocks (x,z,w,d,rise)
specs = {
    'e8ed1f79': (12, 4.1, 0.59, 'b6a393', 'dedad1', '806e62', []),
    'cd72efe9': (8, 4.65, 0.66, '838589', '544738', 'b8b7ac', [(148, 38, 48, 12, 2.45)]),
    'ea5aea36': (14, 3.7, 0.71, '969795', '66483b', 'b9b7a9', [(-5, 51, 47, 16, 2.65)]),
    '40825895': (6, 3.58, 0.8, 'c3bfb7', '484642', 'ebe3d0', []),
    'a504161d': (2, 4.1, 0.73, 'd7d4c9', '848982', 'c8b797', []),
    'a84f2f48': (28, 4.2, 0.54, 'acaaa1', '777a76', 'dfdad0', []),
    '5b8b26e6': (2, 3.9, 0.48, 'ddd1b9', '77716b', 'b4aaa0', []),
    'ffee8d27': (9, 3.38, 0.42, 'dedcd1', '544b40', 'c5ab82', []),
    'da8063ad': (6, 4.7, 0.56, 'cdcabe', '797773', 'e6e3db', []),
    'e87c0488': (9, 3.75, 0.69, 'd6caa8', 'e5e2d9', 'b5a482', []),
    'a02ffa7c': (
        2,
        3.9,
        0.52,
        'a5a49e',
        '463932',
        'ddd7c8',
        [(75, 92, 46, 19, 3), (29, 94, 15, 19, 2), (117, 89, 15, 18, 2)],
    ),
    '0fdf3092': (6, 4.8, 0.79, 'bc9384', '747979', 'ad4335', []),
    'ec1a0969': (2, 3.85, 0.54, 'e6e3d9', '534841', '716c66', [(260, 22, 45, 18, 2.1), (243, 45, 12, 28, 2)]),
    '63e810b8': (6, 3, 0.73, '98493d', '423331', 'b45847', []),
    '8ced158e': (5, 3.6, 0.64, 'b45446', 'e3ddd1', '933a35', []),
    'f3296d86': (7, 4.5, 0.48, 'd4d1c5', '5b4436', '783835', []),
    'b08ff1d5': (14, 3.5, 0.57, 'd1cec4', '47413d', '81796f', [(222, 53, 14, 13, 2)]),
    '5772976f': (0, 3.8, 0.63, 'dfd9bd', 'eeeae1', '979896', []),
    'dabf85dc': (3, 4.25, 0.75, 'd4d3c7', '657465', '939692', []),
}


def roof(x, z, w, d, r, h):
    if w < d:
        a, b = Vector((x + w / 2, -z - d / 2, 0)), Vector((x + w / 2, -z + d / 2, 0))
        w, d = d, w
    else:
        a, b = Vector((x - w / 2, -z - d / 2, 0)), Vector((x + w / 2, -z - d / 2, 0))
    frame(a, b)
    l = min(w * 0.35, d * 0.42)
    p, q = (l, d / 2, h + r), (w - l, d / 2, h + r)
    corners = [(0, 0, h), (w, 0, h), (w, d, h), (0, d, h)]
    for i, end in enumerate([(q, p), (q,), (p, q), (p,)]):
        face('Slate', corners[i], corners[(i + 1) % 4], *end)
    box('Slate', l - 0.2, w - l + 0.2, d / 2 - 0.11, d / 2 + 0.11, h + r - 0.05, h + r + 0.13)


def shell(ring, h, n, front):
    global entry
    lid = list(reversed(ring))
    faces['Slate'].append(([p + h * up for p in lid], [(p.x / 4, p.y / 4) for p in lid]))
    for j, a in enumerate(ring):
        length = frame(a, ring[j - 1])
        # clockwise map converted to Blender, reverse segment so normal points out
        edge = (j - 1) % len(ring)
        if variant != 'shed':
            box('Stone', 0, length, -0.06, 0.04, 0, 0.34 if edge != front else 0.085)
        box('Trim', 0, length, -0.22, 0.08, h - 0.14, h + 0.09)
        count = max(1, round(length / pitch))
        if edge == front and key in ('a02ffa7c', 'cd72efe9', '0fdf3092', 'e87c0488') and count % 2 == 0:
            count += 1
        span = length / count
        if variant == 'shed':
            for i in range(count):
                x = i * span
                box('Frame', x - 0.085, x + 0.085, -0.085, 0.085, 0, h)
            continue
        if variant == 'court' and edge == front:
            for k in (1, 2):
                box('Stone', 0, length, -1.78, 0, k * h / n - 0.19, k * h / n + 0.03)
            for k in range(count + 1):
                x = k * span
                box('Accent', x - 0.13, x + 0.13, -1.64, -1.37, 0, h)
            for k in range(int(length / 0.24)):
                x = k * 0.24
                box('Frame', x, x + 0.046, -1.55, -1.49, h / n, h / n + 0.92)
            box('Frame', 0, length, -1.59, -1.43, h / n + 0.92, h / n + 1.01)
        for floor in range(n):
            b, t = h * floor / n, h * (floor + 1) / n
            if floor:
                box('Accent', 0, length, -0.09, 0.02, b - 0.09, b + 0.035)
            for i in range(count):
                l = i * span
                r = l + span
                c = (l + r) / 2
                if span < 2.2:
                    panel('Wall', l, r, b, t)
                    continue
                # 055 对面是 054 突出的楼梯间，向西移一个开间。
                main_bay = count // 2 - int(key == 'f6540b56')
                landing = key == '8ced158e' and edge == 7 and floor == 1 and i == count - 1
                if key == 'dabf85dc' and edge == front and floor == 1 and i == main_bay - 1:
                    landing = True
                door = landing or (edge == front and not floor and i == main_bay)
                if variant == 'store' and not door and (i % 2 or span < 3.5):
                    panel('Wall', l, r, b, t)
                    continue
                if variant == 'shop' and not floor and edge == front:
                    door = True
                    box('Accent', l, r, -0.5, 0.02, t - 0.65, t - 0.05)
                if variant in ('residence', 'gallery', 'shop') and length < 14 and edge != front:
                    # Student blocks have largely blind gables and a rendered ground-floor plinth.
                    if row['name'].endswith('学生公寓') and (i != count // 2 or variant != 'residence'):
                        panel('Wall', l, r, b, t)
                        if not floor:
                            box('Stone', l, r, -0.078, 0, 0.32, 1.12)
                        continue
                balcony = variant == 'gallery' or (variant == 'enclosed' and i % 3 != 1)
                if balcony and floor and edge == front:
                    deep = 1.08
                    box('Stone', l, r, -deep, 0.02, b - 0.12, b + 0.08)
                    box('Wall', l, r, -deep, -deep + 0.14, b + 0.08, b + 0.96)
                    box('Frame', l, l + 0.13, -deep, 0, b + 0.96, t - 0.12)
                    if variant == 'enclosed':
                        box('Wall', r - 0.11, r, -deep, 0, b + 0.96, t - 0.12)
                        glazing(
                            'Glass',
                            l,
                            r,
                            b + 0.96,
                            t - 0.12,
                            -deep + 0.1,
                            [(l, b + 0.96), (r, b + 0.96), (r, t - 0.12), (l, t - 0.12)],
                        )
                        for k in range(1, 4):
                            x = l + k * span / 4
                            box('Frame', x - 0.027, x + 0.027, -deep, -deep + 0.11, b + 0.96, t - 0.12)
                width = span * (0.82 if door else fraction)
                if landing:
                    width = 1.88
                u, v = c - width / 2, c + width / 2
                s = b + 0.125 if door else b + (0.69 if key in ('63e810b8', '0fdf3092') else 0.88)
                if door and not floor and i == main_bay:
                    pos = parts.point(c, 0, 0)
                    entry = [round(value, 5) for value in (pos.x, -pos.y, -parts.inward.x, parts.inward.y)]
                top = t - 0.53
                panel('Wall', l, u, b, t)
                panel('Wall', v, r, b, t)
                panel('Wall', u, v, b, s)
                panel('Wall', u, v, top, t)
                for x in [u, v]:
                    box('Frame', x - 0.046, x + 0.046, -0.025, 0.205, s, top)
                for y in [s, top]:
                    box('Frame', u, v, -0.025, 0.205, y - 0.044, y + 0.044)
                glazing('Glass', u, v, s, top, 0.2, [(u, s), (v, s), (v, top), (u, top)])
                nosing('Stone', u - 0.08, v + 0.08, -0.145, 0.18, s - 0.106, s - 0.036)
                panes = 2 if door else 4 if key == '63e810b8' else 3 if width > 2.2 and not door else 2
                for k in range(1, panes):
                    x = u + width * k / panes
                    box('Frame', x - 0.032, x + 0.032, 0.113, 0.202, s, top)
                box('Frame', u, v, 0.105, 0.196, top - 0.58, top - 0.51)
                landmarks.bay_detail(key, edge, floor, i, count, l, r, b, t, u, v, s, top, door)
                residential.detail(
                    key, variant, edge, front, floor, i, count, l, r, b, t, u, v, s, top, door, balcony
                )
                if door:
                    if not floor:
                        # Granite threshold, three courses with staggered joints.
                        depth = 0.56 if variant in ('store', 'residence', 'enclosed') else 0.78
                        box('Metal', l, r, -3 * depth, 0, 0.04, 0.126)
                        for course in range(3):
                            start = l
                            while start < r - 0.02:
                                end = min(r, start + (0.54 if course == 1 and start == l else 1.08))
                                box(
                                    'Stone',
                                    start + 0.004,
                                    end - 0.004,
                                    -(course + 1) * depth + 0.004,
                                    -course * depth - 0.004,
                                    0.126,
                                    0.155,
                                )
                                start = end
                        if key == 'dabf85dc':
                            landmarks.dining_stair(c)
                    # Recessed twin leaves, bottom rails, vertical pull handles.
                    for x in (c - 0.15, c + 0.15):
                        box('Metal', x - 0.025, x + 0.025, 0.045, 0.09, b + 0.94, b + 1.46)
                        for y in (b + 0.96, b + 1.42):
                            box('Metal', x - 0.025, x + 0.025, 0.085, 0.2, y, y + 0.04)
                    box('Frame', u, v, 0.073, 0.105, b + 0.17, b + 0.335)
                    if key == 'e87c0488':
                        landmarks.rounded_canopy(l, r, top)
                    elif not landing and key not in (
                        'a02ffa7c',
                        '0fdf3092',
                        'ec1a0969',
                        '63e810b8',
                        '8ced158e',
                    ):
                        depth = 2.3 if key in ('cd72efe9', 'a504161d') else 1.32
                        box('Accent', l, r, -depth, 0, top + 0.1, top + 0.31)
                        nosing('Trim', l - 0.04, r + 0.04, -depth - 0.06, 0, top + 0.29, top + 0.38)
                        box('Frame', l, r, -depth - 0.015, -depth + 0.05, top + 0.11, top + 0.15)
                        for x in (l + 0.26, r - 0.26):
                            box('Metal', x - 0.05, x + 0.05, -depth + 0.1, 0, top + 0.01, top + 0.1)
                    if key in ('cd72efe9', 'a504161d', 'e8ed1f79'):
                        for x in (l + 0.07, r - 0.07):
                            box('Stone', x - 0.19, x + 0.19, -1.27, -0.89, 0, top + 0.1)
                    if key == 'f3296d86':
                        panel('Accent', u, v, s + 0.02, top - 0.62, 0.102)
                if key == 'a84f2f48' and floor == n - 1:
                    for k in range(12):
                        t0, t1 = k * math.pi / 12, (k + 1) * math.pi / 12

                        def arc(angle):
                            return c - width * 0.5 * math.cos(angle), top - 0.58 + 0.56 * math.sin(angle)

                        parts.strip('Frame', arc(t0), arc(t1), 0.072, 0.059)
                if key in ('cd72efe9', 'ea5aea36') and not door:
                    for z in (s + 0.43, top - 0.93):
                        panel('Frame', u, v, z, z + 0.037, 0.09)
                if key == 'e87c0488' and not floor and not door:
                    for k in range(1, 10):
                        x = u + width * k / 10
                        panel('Frame', x, x + 0.021, s, top, -0.043)
                if length > 12 and i == 0:
                    # Downpipe collars, clear of the window reveal.
                    x = min(0.2, u * 0.52)
                    box('Metal', x - 0.047, x + 0.047, -0.135, -0.04, max(b, 0.2), t)
                    box('Frame', x - 0.065, x + 0.065, -0.155, 0, b + 0.49, b + 0.55)
                if (
                    (
                        key == '5772976f'
                        or (variant in ('residence', 'shop') and length > 14)
                        or (variant == 'enclosed' and not balcony)
                    )
                    and i % 2 == 0
                    and not door
                ):
                    for x in (l + 0.08, l + 0.66):
                        box('Metal', x, x + 0.044, -0.48, 0, s - 0.065, s)
                    box('Stone', l, l + 0.74, -0.46, 0, s, s + 0.5)
                    for k in range(5):
                        panel('Frame', l + 0.08, l + 0.66, s + 0.06 + k * 0.08, s + 0.09 + k * 0.08, -0.47)
        if key in ('40825895', 'a504161d', 'da8063ad', 'ea5aea36') and length > 15:
            for k in range(1, n):
                y = h * k / n
                depth = 1.23 if edge == front else 0.46
                box('Trim', 0, length, -depth, 0.1, y - 0.16, y + 0.04)
                if edge == front:
                    box('Accent', 0, length, -depth, -depth + 0.09, y + 0.04, y + 0.66)
                    box('Frame', 0, length, -depth, -depth + 0.07, y + 0.91, y + 0.97)
                    for i in range(count + 1):
                        box(
                            'Frame',
                            i * span - 0.035,
                            i * span + 0.035,
                            -depth,
                            -depth + 0.07,
                            y + 0.65,
                            y + 0.96,
                        )
        if key in ('a84f2f48', 'cd72efe9') and length > 10:
            for i in range(count + 1):
                x = i * span
                box('Accent', x - 0.17, x + 0.17, -0.26, 0, 0.32, h - 0.13)
        if key == 'ffee8d27':
            for k in range(1, n):
                box('Accent', 0, length, -0.05, 0.02, h * k / n + 0.29, h * k / n + 0.4)
        if not blocks and key != '63e810b8':
            box('Stone', 0, length, -0.08, 0.18, h + 0.09, h + 0.48)
            box('Trim', 0, length, -0.13, 0.23, h + 0.48, h + 0.55)
        if key == '63e810b8':
            for i in range(count + 1):
                x = span * i
                box('Accent', x - 0.12, x + 0.12, -0.19, 0, 0.34, h - 0.14)
        if key == '8ced158e' and edge == 7:
            for k in range(18):
                box('Stone', 2.2 + 0.28 * k, 2.2 + 0.28 * (k + 1), -2.45, -0.02, 0, (k + 1) * 0.2)
                nosing(
                    'Trim',
                    2.2 + 0.28 * k,
                    2.2 + 0.28 * (k + 1),
                    -2.49,
                    0,
                    (k + 1) * 0.2 - 0.06,
                    (k + 1) * 0.2 + 0.02,
                )
            for y in [-2.61, -2.46]:
                face('Accent', (2.2, y, 0), (7.24, y, 0), (7.24, y, 4.35), (2.2, y, 0.75))
            face('Stone', (2.2, -2.61, 0.75), (7.24, -2.61, 4.35), (7.24, -2.46, 4.35), (2.2, -2.46, 0.75))
            box('Accent', 7.24, 9.6, -2.61, -2.46, 0, 4.35)
            box('Stone', 7.24, 9.6, -2.45, 0, 3.38, 3.6)


profiles = json.loads((here / 'shouxi.json').read_text())
scan()
manifest = here / 'build_manifest.json'
records = json.loads(manifest.read_text())
checks = here / 'checks'
checks.mkdir(exist_ok=True)
for row in json.loads((here / 'asset_registry.json').read_text()):
    uid = row['id']
    key = uid.split('/')[-1]
    if (
        (key not in specs and uid not in profiles)
        or uid in records
        and (row['status'] == 'accepted' or key not in os.getenv('REBUILD', '').split(','))
    ):
        continue
    profile = profiles.get(uid)
    variant = profile['type'] if profile else 'custom'
    if profile:
        front, pitch, fraction, wall = [profile[k] for k in ('edge', 'pitch', 'ratio', 'wall')]
        trim = '483c36' if variant == 'court' else 'deded8'
        accent = '81756b' if variant == 'court' else 'aba698'
        blocks = []
        xs, zs = zip(*row['footprint'])
        if variant == 'court':
            for i, j in [(0, 2), (3, 6), (8, 11)]:
                x, z = row['footprint'][i]
                X, Z = row['footprint'][j]
                blocks.append(((x + X) / 2, (z + Z) / 2, abs(x - X) + 0.8, abs(z - Z) + 1, 2))
        elif row['roofHint'] in ('gable', 'blue_shed', 'hip', 'dorm_solar', 'dorm_hip') and len(xs) <= 6:
            blocks = [
                (
                    (max(xs) + min(xs)) / 2,
                    (max(zs) + min(zs)) / 2,
                    (max(xs) - min(xs)) * 0.93,
                    (max(zs) - min(zs)) * 0.93,
                    1.15 if variant in ('store', 'shed') else 1.8,
                )
            ]
    else:
        front, pitch, fraction, wall, trim, accent, blocks = specs[key]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    faces.clear()
    scene = bpy.context.scene
    ring = [Vector((x, -z, 0)) for x, z in row['footprint']]
    entry = None
    h = 5.3 if key == '63e810b8' else row['height']
    source_edge = front
    if sum(a.x * b.y - a.y * b.x for a, b in zip(ring, ring[1:] + ring[:1])) > 0:
        ring.reverse()
        front = (len(ring) - 2 - front) % len(ring)
    if key == 'a02ffa7c':
        for ids, alt, num, edge_index in [
            ([0, 1, 10, 11], h, 3, 2),
            ([16, 17, 14, 15], 7.6, 2, -1),
            ([4, 5, 6, 7], 7.6, 2, -1),
        ]:
            shell([ring[i] for i in ids], alt, num, edge_index)
        for i, j in [(13, 12), (9, 8)]:
            length = frame(ring[i], ring[j])
            box('Wall', 0, length, 0, 9.5, 4.3, 7.35)
            box('Slate', 0, length, -0.18, 9.7, 7.35, 7.55)
            for k in range(16):
                a, b = k * math.pi / 16, (k + 1) * math.pi / 16
                x, y = [length * (1 - math.cos(t)) / 2 for t in (a, b)]
                u, v = [2.7 + 1.6 * math.sin(t) for t in (a, b)]
                for depth in (0, 9.5):
                    pts = [(x, depth, u), (y, depth, v), (y, depth, 4.31), (x, depth, 4.31)]
                    face('Stone', *(pts[::-1] if depth else pts))
                face('Stone', (x, 0, u), (x, 9.5, u), (y, 9.5, v), (y, 0, v))
        length = frame(ring[11], ring[10])
        c = length / 2
        for dx in [-7.5, -2.5, 2.5, 7.5]:
            x = c + dx
            box('Stone', x - 0.44, x + 0.44, -2.2, -1.3, 0, h)
            for z in [0, 3.4, h - 0.6]:
                box('Trim', x - 0.59, x + 0.59, -2.35, -1.15, z, z + 0.45)
        box('Trim', c - 9, c + 9, -2.65, 0.15, h - 0.35, h + 0.25)
        face('Stone', (c - 9, -2.6, h + 0.25), (c + 9, -2.6, h + 0.25), (c, -2.6, h + 3))
        for x in [c - 9, c + 9]:
            face('Slate', (x, -2.7, h + 0.25), (c, -2.7, h + 3), (c, 4, h + 3), (x, 4, h + 0.25))
    else:
        shell(ring, h, 1 if key == '63e810b8' else row['floors'], front)
    for x, z, w, d, r in blocks:
        roof(x, z, w, d, r, 7.65 if key == 'a02ffa7c' and x != 75 else h + 0.08)
    landmarks.decorate(key, ring, h)
    residential.roof_detail(key, variant, ring, h, blocks)
    if not isinstance(entry, list) and variant != 'shed':
        raise ValueError(f'{uid} has no opening on its entry edge')
    for axis in (0, 1):
        low = min(v[axis] for v in ring) - 3
        high = max(v[axis] for v in ring) + 3
        assert all(low <= v[axis] <= high for pts, _ in faces['Slate'] for v in pts), row['name']
    mats = {}
    for name, color in dict(
        Wall=wall,
        Frame=trim,
        Accent=accent,
        Glass='455c66',
        Slate='476e94' if row['roofHint'] == 'blue_shed' else '49494b',
        Metal='706b61',
        Stone='a09c93',
        Trim='d6d2c7',
    ).items():
        m = mats[name] = bpy.data.materials.new(name)
        m.diffuse_color = (*[(c / 255) ** 2.2 for c in bytes.fromhex(color)], 1)
        m.roughness = 0.18 if name == 'Glass' else 0.79
        shader = m.node_tree.nodes.get('Principled BSDF')
        if name == 'Metal':
            shader.inputs['Metallic'].default_value = 0.68
            m.roughness = 0.39
        shader.inputs['Base Color'].default_value = m.diffuse_color
        shader.inputs['Roughness'].default_value = m.roughness
    # Letter placement and typography are estimates. Use the listed building name.
    if key in ('63e810b8', 'cd72efe9', 'ec1a0969'):
        x, z, nx, nz = entry
        text, height, depth, size = {
            '63e810b8': ('藤 花 馆', h + 0.45, 0.255, 0.58),
            'cd72efe9': ('文 科 楼', 3.53, 2.39, 0.51),
            'ec1a0969': ('虹\n桥\n专\n家\n楼', 6.3, 0.195, 0.61),
        }[key]
        curve = bpy.data.curves.new('馆名', 'FONT')
        curve.font = bpy.data.fonts.load(os.getenv('YZU_FONT', '/usr/share/fonts/google-noto-sans-sc-fonts/NotoSansSC-Bold.otf'))
        curve.body = text
        curve.align_x = curve.align_y = 'CENTER'
        curve.size = size
        curve.extrude = 0.012
        curve.resolution_u = 2
        sign = bpy.data.objects.new(text, curve)
        scene.collection.objects.link(sign)
        sign.location = (x + nx * depth, -z - nz * depth, height)
        sign.rotation_euler = (math.pi / 2, 0, math.atan2(nx, nz))
        if key == 'ec1a0969':
            # Corner lettering visible on the pale end pier, not over the entrance.
            pier = ring[2] - Vector((nz, nx, 0)) * 0.42
            frame(pier, pier + Vector((nz, nx, 0)))
            box('Wall', -0.38, 0.38, -0.176, 0.02, 0.34, h - 0.34)
            sign.location = parts.point(0, -depth, height)
            curve.space_line = 1.16
            brass = mats['Metal'].copy()
            brass.name = 'Brass'
            brass.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value = (0.76, 0.43, 0.09, 1)
            curve.materials.append(brass)
        else:
            curve.materials.append(mats['Trim' if key == '63e810b8' else 'Frame'])
        # Match all other meshes: bake the label into campus coordinates.
        bpy.context.view_layer.objects.active = sign
        sign.select_set(True)
        bpy.ops.object.convert(target='MESH')
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        if key == 'cd72efe9':
            center = Vector((x, -z, 0))
            frame(center, center + Vector((nz, nx, 0)))
            box('Trim', -1.48, 1.48, -depth + 0.01, -depth + 0.16, height - 0.32, height + 0.32)
    assemble(scene, mats)
    path = f'campuses/{row["campus"]}/assets/models/{key}.glb'
    out = here.parents[1] / path
    out.parent.mkdir(exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=str(out), export_animations=False, export_yup=True)
    scene.world = bpy.data.worlds.new('Day')
    scene.world.color = (0.62, 0.69, 0.76)
    scene.world.node_tree.nodes.get('Background').inputs[0].default_value = (0.62, 0.69, 0.76, 1)
    bpy.ops.object.light_add(type='SUN', rotation=(0.7, 0.23, -0.44))
    bpy.context.object.data.energy = 2.6
    bpy.ops.object.camera_add()
    cam = scene.camera = bpy.context.object
    center = sum(ring, Vector()) / len(ring) + up * h * 0.5
    radius = max((p - center).length for p in ring)
    cam.location = center + Vector((0.94, -2.9, 1.02)) * radius
    cam.rotation_euler = (center - cam.location).to_track_quat('-Z', 'Y').to_euler()
    cam.data.lens = 42
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 4
    scene.render.resolution_x = 720
    scene.render.resolution_y = 480
    scene.render.resolution_percentage = 100
    scene.render.filepath = str(checks / (key + '.png'))
    bpy.ops.render.render(write_still=True)
    if row['grade'] == 'S':
        for label, direction in [('east', (2.85, -0.7, 0.66)), ('aerial', (-1.2, 1.7, 2.4))]:
            cam.location = center + Vector(direction) * radius
            cam.rotation_euler = (center - cam.location).to_track_quat('-Z', 'Y').to_euler()
            scene.render.filepath = str(checks / (key + '-' + label + '.png'))
            bpy.ops.render.render(write_still=True)
    records[uid] = dict(
        model=path,
        entry=entry,
        orientation='D 开放车棚'
        if variant == 'shed'
        else f'D 入口推定轮廓边 {10 if key == "a02ffa7c" else source_edge}',
        lod='90/115m',
        issues=['C 层高及开间推算，D 入口、屋面与遮挡区域待核，碰撞沿用底图'],
        textures=['campuses/shouxi/assets/finishes'],
        visual='pending',
    )
    tmp = manifest.with_suffix('.tmp')
    tmp.write_text(json.dumps(records, ensure_ascii=False, indent=2) + '\n')
    tmp.replace(manifest)
scan()
