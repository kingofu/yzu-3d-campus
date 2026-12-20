"""瘦西湖实景可辨构件。投影深度、节点尺度和不可见面的延续关系均为估算。"""

from math import cos, pi, sin

import parts
from parts import box, face, frame, nosing, panel, strip


def bay_detail(key, edge, floor, i, count, l, r, b, t, u, v, s, top, door):
    """Continue in the caller's wall frame. Positive depth points indoors."""
    if key == 'a02ffa7c':
        # 老化学馆石窗楣、深色窗格与底层窗栅。
        nosing('Stone', u - 0.12, v + 0.12, -0.12, 0.04, top + 0.06, top + 0.22)
        if not floor and not door:
            for j in range(1, 10):
                x = u + (v - u) * j / 10
                panel('Frame', x - 0.012, x + 0.012, s, top - 0.56, 0.056)
        if floor and count > 6:
            box('Stone', l - 0.12, l + 0.12, -0.145, 0.03, b, t - 0.15)
    elif key == '0fdf3092':
        # 运动馆连排高窗、混凝土立梃与红砖色挑檐。
        if floor:
            box('Trim', l - 0.17, l + 0.17, -0.29, 0.04, b, t - 0.12)
            box('Trim', l, r, -0.105, 0.02, b + 0.06, s - 0.1)
            panel('Frame', u, v, s + 0.65, s + 0.70, 0.086)
        elif door:
            box('Stone', l - 0.65, r + 0.65, -2.62, 0.04, top - 0.04, top + 0.18)
            box('Accent', l - 0.68, r + 0.68, -2.67, -2.51, top + 0.12, t + 0.39)
            nosing('Trim', l - 0.70, r + 0.70, -2.71, -2.43, t + 0.39, t + 0.47)
            for x in (l + 0.36, r - 0.36):
                box('Trim', x - 0.32, x + 0.32, -1.58, -1.15, top - 0.105, top - 0.04)
        else:
            # Awning windows propped open.
            face('Frame', (u, -0.34, top - 0.65), (v, -0.34, top - 0.65), (v, 0.04, top), (u, 0.04, top))
            box('Trim', u, v, -0.36, -0.31, top - 0.69, top - 0.63)
    elif key == 'ec1a0969':
        # 虹桥专家楼素墙上的灰色窗套，顶层短檐。
        for x in (u - 0.1, v + 0.1):
            box('Stone', x - 0.065, x + 0.065, -0.1, 0.02, s, top + 0.13)
        box('Stone', u - 0.19, v + 0.19, -0.15, 0.02, top + 0.05, top + 0.18)
        if floor == 2:
            nosing('Slate', u - 0.29, v + 0.29, -0.37, 0.05, top + 0.18, top + 0.29)
        if door:
            box('Frame', l - 0.33, r + 0.33, -1.59, 0.04, top + 0.01, top + 0.20)
            nosing('Slate', l - 0.51, r + 0.51, -1.81, 0.12, top + 0.20, top + 0.36)
    elif key == '63e810b8':
        # 藤花馆深色木格、下部石裙和楣下圆气孔。
        if door:
            box('Stone', l, r, -1.25, 0.02, top - 0.06, top + 0.10)
            box('Accent', l, r, -1.28, -1.19, top + 0.09, top + 0.28)
            return
        box('Stone', l, r, -0.09, 0.01, 0.32, s - 0.09)
        for j in range(1, 7):
            z = s + (top - s) * j / 7
            box('Frame', u, v, 0.078, 0.123, z - 0.028, z + 0.028)
        for j in (1, 3, 5, 7):
            x = u + (v - u) * j / 8
            panel('Frame', x - 0.018, x + 0.018, s, top, 0.076)
        for x in (u + (v - u) * 0.29, u + (v - u) * 0.71):
            z = top + 0.228
            for j in range(16):
                a, d = j * pi / 8, (j + 1) * pi / 8
                p, q = (x + 0.117 * cos(a), z + 0.117 * sin(a)), (x + 0.117 * cos(d), z + 0.117 * sin(d))
                face('Frame', (x, -0.036, z), (p[0], -0.036, p[1]), (q[0], -0.036, q[1]))
                strip('Stone', q, p, -0.048, 0.034)
    elif key == '8ced158e':
        # 林芳馆白色细窗棂及抹灰线脚。
        if floor and not door:
            for k in (1, 3):
                x = u + (v - u) * k / 4
                box('Frame', x - 0.017, x + 0.017, 0.072, 0.125, s, top)
            panel('Frame', u, v, s + 0.37, s + 0.41, 0.067)
        if door:
            box('Frame', u - 0.12, v + 0.12, -0.24, 0.04, top + 0.035, top + 0.145)
            for x in (u - 0.09, v + 0.09):
                box('Frame', x - 0.045, x + 0.045, -0.125, 0.02, b, top + 0.07)


def _arcade(h):
    # Three segmental portals between the existing four columns.
    for x in (-5, 0, 5):
        for i in range(20):
            a, d = pi * i / 20, pi * (i + 1) / 20
            u, v = x - 2.06 * cos(a), x - 2.06 * cos(d)
            z, w = 1.8 + 1.37 * sin(a), 1.8 + 1.37 * sin(d)
            for y in (-2.18, -1.32):
                pts = [(u, y, z), (v, y, w), (v, y, 3.52), (u, y, 3.52)]
                face('Stone', *(pts if y < -2 else pts[::-1]))
            face('Stone', (u, -2.18, z), (u, -1.32, z), (v, -1.32, w), (v, -2.18, w))
            strip('Accent', (u, z), (v, w), -2.205, 0.13)
        box('Trim', x - 0.15, x + 0.15, -2.24, -2.16, 3.08, 3.41)
    nosing('Accent', -8.36, 8.36, -2.44, -1.15, 3.46, 3.66)
    for x in (-7.5, -2.5, 2.5, 7.5):
        for k in range(-2, 3):
            l = x + k * 0.14
            box('Accent', l - 0.035, l + 0.035, -2.233, -2.188, 4.03, h - 0.76)
    for i in range(-18, 19):
        x = i * 0.47
        box('Accent', x - 0.116, x + 0.116, -2.67, -2.11, h - 0.54, h - 0.32)
    for x in (-9, 9):
        strip('Trim', (x, h + 0.25), (0, h + 3), -2.645, 0.23)


def decorate(key, ring, h):
    if key not in ('a02ffa7c', '0fdf3092', 'ec1a0969', '63e810b8', '8ced158e'):
        return
    saved = parts.origin, parts.along, parts.inward
    try:
        if key == 'a02ffa7c':
            frame((ring[11] + ring[10]) / 2, ring[10])
            _arcade(h)
            return
        for j, a in enumerate(ring):
            length = frame(a, ring[j - 1])
            if key == '0fdf3092':
                box('Trim', 0, length, -0.31, 0.04, h - 0.74, h - 0.2)
                box('Accent', 0, length, -0.26, 0.03, 3.32, 3.78)
                if length > 8:
                    n = round(length / 0.28)
                    for i in range(n):
                        x = i * length / n
                        panel('Stone', x, x + 0.012, 3.32, 3.78, -0.264)
            elif key == 'ec1a0969':
                box('Slate', 0, length, -0.52, 0.15, h - 0.18, h + 0.05)
                box('Frame', 0, length, -0.27, 0.02, h - 0.34, h - 0.17)
                for i in range(round(length / 0.43)):
                    x = (i + 0.5) * 0.43
                    box('Frame', x - 0.042, x + 0.042, -0.46, 0.01, h - 0.27, h - 0.15)
            elif key == '63e810b8':
                box('Wall', 0, length, -0.23, 0.3, h + 0.09, h + 0.84)
                nosing('Stone', 0, length, -0.32, 0.35, h + 0.84, h + 0.94)
                box('Frame', 0, length, -0.24, 0.05, h - 0.20, h - 0.14)
            elif key == '8ced158e':
                box('Stone', 0, length, -0.28, 0.06, h - 0.22, h - 0.14)
                box('Trim', 0, length, -0.36, 0.05, h - 0.14, h - 0.035)
        if key == '8ced158e':
            frame(ring[8], ring[7])
            # Cap the stair parapet and articulate its landing.
            face('Trim', (2.2, -2.65, 0.77), (7.24, -2.65, 4.37), (7.24, -2.42, 4.37), (2.2, -2.42, 0.77))
            strip('Stone', (2.2, 0.75), (7.24, 4.35), -2.62, 0.08)
            box('Trim', 7.24, 9.6, -2.65, -2.42, 4.35, 4.43)
    finally:
        parts.origin, parts.along, parts.inward = saved


def dining_stair(c):
    """025 外梯沿入口左侧墙面，踏面及平台相对正门定位。"""
    for i in range(20):
        x = c - 11 + 0.3 * i
        top = 0.12 + 0.18 * (i + 1)
        box('Stone', x, x + 0.3, -2.28, -0.02, 0, top - 0.055)
        nosing('Accent', x, x + 0.3, -2.31, -0.01, top - 0.055, top)
        if i % 2 == 0:
            box('Metal', x, x + 0.045, -2.31, -2.25, top, top + 0.96)
    box('Stone', c - 5, c - 2.25, -2.29, 0, 0, 3.72)
    for height in (0.46, 0.96):
        strip('Metal', (c - 11, height + 0.3), (c - 5, height + 3.9), -2.32, 0.065)
        box('Metal', c - 5, c - 2.25, -2.32, -2.25, height + 3.9, height + 3.965)
    for x in (c - 5, c - 3.68, c - 2.3):
        box('Metal', x, x + 0.05, -2.31, -2.25, 3.72, 4.87)


def rounded_canopy(l, r, top):
    """028 浅色弧形挑檐，弧度据单张斜视图估计。"""
    for i in range(24):
        a, b = i * pi / 24, (i + 1) * pi / 24
        x, y = l + (r - l) * (1 - cos(a)) / 2, -1.1 - 1.32 * sin(a)
        u, v = l + (r - l) * (1 - cos(b)) / 2, -1.1 - 1.32 * sin(b)
        for z, h, mat in ((top, top + 0.14, 'Stone'), (top + 0.14, top + 0.57, 'Trim')):
            face(mat, (x, y, z), (u, v, z), (u, v, h), (x, y, h))
        face('Stone', (x, y, top), (x, 0, top), (u, 0, top), (u, v, top))
        h = top + 0.57
        face('Trim', (x, y, h), (u, v, h), (u, 0, h), (x, 0, h))
    for x in (l, r):
        box('Trim', x - 0.04, x + 0.04, -1.1, 0, top, h)
