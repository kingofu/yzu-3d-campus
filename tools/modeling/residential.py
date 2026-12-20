"""Shouxi exterior details. Dimensions and obscured elevations are estimates."""

from mathutils import Vector

from parts import box, faces, panel


def detail(key, variant, edge, front, floor, i, count, l, r, b, t, u, v, s, top, door, balcony):
    if variant == 'custom':
        return
    width = r - l
    if variant == 'court':
        # 038/040/044/045: deep traditional eaves, dark window lattice,
        # continuous stone bases and projecting heads above the gallery columns.
        if floor == 1:
            box('Slate', l, r, -0.5, 0.015, t - 0.24, t - 0.14)
            for j in range(4):
                x = l + width * (j + 0.5) / 4
                box('Frame', x - 0.055, x + 0.055, -0.44, 0.01, t - 0.32, t - 0.24)
        if not door:
            for z in (s + 0.33, top - 0.89):
                panel('Frame', u, v, z, z + 0.044, 0.097)
            box('Stone', u - 0.12, v + 0.12, -0.12, 0.02, top + 0.08, top + 0.21)
        if edge == front:
            box('Stone', l - 0.21, l + 0.21, -1.73, -1.3, b, b + 0.38)
            box('Frame', l - 0.26, l + 0.26, -1.76, -1.26, t - 0.4, t - 0.19)
            if i == count - 1:
                box('Stone', r - 0.21, r + 0.21, -1.73, -1.3, b, b + 0.38)
                box('Frame', r - 0.26, r + 0.26, -1.76, -1.26, t - 0.4, t - 0.19)
        return

    if variant in ('store', 'service'):
        # Preserve a clear passage below the canopy. 043 shows a sheltered
        # dining frontage. 058/059 have contrasting red-brown lintels.
        if key == '4c53b2b0' and edge == front and not floor:
            box('Slate', l, r, -1.86, 0.01, t - 0.211, t - 0.1)
            box('Frame', l, l + 0.11, -1.8, -1.64, 0, t - 0.211)
        elif key in ('b6ec86e0', '6b68ac1f'):
            box('Accent', u - 0.11, v + 0.11, -0.12, 0.02, top + 0.08, top + 0.22)
            panel('Frame', u, v, s + 0.46, s + 0.51, 0.092)
        elif variant == 'store' and door:
            # Ribbed roller shutter, estimated from the warehouse function.
            box('Slate', u, v, -0.05, 0.04, s + 0.05, top - 0.05)
            for j in range(1, 14):
                z = s + (top - s) * j / 14
                panel('Stone', u, v, z, z + 0.024, -0.056)
        elif key == 'ffce1f15' and edge == front and door:
            box('Trim', l - 1, r + 1, -1.84, 0.01, top + 0.31, top + 0.46)
        return

    if edge != front:
        return
    if variant in ('residence', 'enclosed', 'gallery', 'shop') and door:
        # Stone entrance reveals and jamb-mounted access panel.
        for x in (u - 0.12, v + 0.12):
            box('Stone', x - 0.085, x + 0.085, -0.19, 0.01, s, top + 0.1)
        box('Metal', v + 0.046, v + 0.198, -0.25, -0.19, 1.16, 1.45)
        panel('Frame', v + 0.072, v + 0.172, 1.32, 1.42, -0.253)
        box('Metal', u, v, 0.04, 0.095, 0.88, 0.94)
    if balcony and floor:
        # Close the open ends of the projecting balcony and shade its parapet.
        box('Trim', l, r, -1.14, -0.91, b + 0.96, b + 1.025)
        box('Stone', l, r, -1.19, 0.01, t - 0.155, t - 0.106)
        if variant == 'gallery' and i == count - 1:
            box('Wall', r - 0.13, r, -1.077, 0.01, b + 1.025, t - 0.155)
        if variant == 'enclosed':
            box('Frame', l, r, -1.06, -0.95, t - 0.73, t - 0.67)
            if key in ('df9b7587', '754f999f', 'c6b1ee20') and i % 3 == 1:
                panel('Accent', l + 0.14, r - 0.08, b + 0.18, b + 0.87, -1.088)
        else:
            box('Frame', l, r, -1.095, -1.04, b + 1.18, b + 1.23)
            for j in range(5):
                x = l + (j + 0.5) * width / 5
                box('Frame', x - 0.017, x + 0.017, -1.08, -1.05, b + 1.025, b + 1.18)
    elif variant == 'shop' and not floor:
        # 078/079 have separate storefront fasciae. No speculative brand names.
        box('Slate' if i % 3 else 'Stone', l + 0.04, r - 0.04, -1.27, -0.47, t - 0.62, t - 0.08)
        box('Trim', l, r, -1.31, -0.44, t - 0.08, t - 0.02)
    elif variant == 'residence' and not floor and not door:
        # Ground-floor grilles visible on the student residence row.
        for j in range(1, 10):
            x = u + (v - u) * j / 10
            panel('Stone', x - 0.014, x + 0.014, s, top, -0.048)
        box('Stone', u, v, -0.068, -0.032, s + 0.86, s + 0.9)

    # Vertical drainage pipes on uninterrupted piers, offset from AC brackets.
    if count > 3 and i % 5 == 0 and variant == 'residence':
        x = r - 0.13
        box('Accent', x - 0.052, x + 0.052, -0.21, -0.1, b + 0.16 if not floor else b, t)
        box('Stone', x - 0.07, x + 0.07, -0.225, 0.01, b + 0.54, b + 0.6)


def roof_detail(key, variant, ring, h, blocks):
    # Ridge caps follow batch.py's estimated roof blocks. World coordinates
    # keep the current wall frame intact. No roof furniture inferred from IDs.
    if variant != 'court':
        return
    for x, z, w, d, rise in blocks:
        length = w - 2 * min(w * 0.35, d * 0.42)
        for sign in (-1, 1):
            end = x + sign * (length / 2 + 0.18)
            for i in range(4):
                a = end + sign * i * 0.17
                b = a + sign * 0.17
                y = h + rise + 0.13 + 0.02 * i * i
                t = h + rise + 0.13 + 0.02 * (i + 1) ** 2
                for offset in (-0.1, 0.1):
                    pts = [
                        Vector((X, -z + offset, Z)) for X, Z in ((a, y), (b, t), (b, t + 0.14), (a, y + 0.14))
                    ]
                    if sign * offset > 0:
                        pts.reverse()
                    faces['Slate'].append((pts, [(0, 0), (0.17, 0), (0.17, 0.14), (0, 0.14)]))
                pts = [
                    Vector((X, -z + off, Z + 0.14))
                    for X, off, Z in ((a, -0.1, y), (b, -0.1, t), (b, 0.1, t), (a, 0.1, y))
                ]
                if sign < 0:
                    pts.reverse()
                faces['Slate'].append((pts, [(0, 0), (0.17, 0), (0.17, 0.2), (0, 0.2)]))
