"""Custom sculpted Blender house archetypes modeled from Kesarganj art-direction references."""
from math import cos, sin, pi


def build_house(geom, box, rod, x, y, w, d, f, angle, body, face, profile, base_z, rng):
    """Build a custom-modeled Blender house centered at (x, y, base_z) within its lot footprint."""
    def off(u, v, h):
        ca, sa = cos(angle), sin(angle)
        return (x + u * ca - v * sa, y + u * sa + v * ca, base_z + h)

    def lbox(key, u, v, z, su, sv, sh, extra_ang=0.0):
        box(key, off(u, v, z), (su, sv, sh), angle + extra_ang)

    def lrod(key, p1, p2, r1, r2, n=7):
        rod(key, off(*p1), off(*p2), r1, r2, n)

    def lpoly(key, pts_local, faces):
        geom(key, [off(u, v, h) for (u, v, h) in pts_local], faces)

    def pitched_roof(u0, v0, z0, rw, rd, rise, roof_mat, trim_mat='wood', mode='gable'):
        hw, hd = rw * 0.5, rd * 0.5
        ridge_v = hd * (0.48 if mode == 'hipped' else 0.72 if mode == 'jerkinhead' else 1.0)
        peak_u = -hw * 0.12 if mode == 'jerkinhead' else 0.0
        pts = [
            (u0 - hw, v0 - hd, z0),
            (u0 + hw, v0 - hd, z0),
            (u0 + hw, v0 + hd, z0),
            (u0 - hw, v0 + hd, z0),
            (u0 + peak_u, v0 - ridge_v, z0 + rise),
            (u0 + peak_u, v0 + ridge_v, z0 + rise),
        ]
        if mode == 'jerkinhead':
            pts.extend([(u0 + peak_u, v0 - hd, z0 + rise * 0.62), (u0 + peak_u, v0 + hd, z0 + rise * 0.62)])
            lpoly(roof_mat, pts, [(0, 6, 4), (0, 4, 5), (0, 5, 3), (3, 5, 7), (1, 4, 6), (1, 5, 4), (1, 2, 5), (2, 7, 5)])
            lpoly(body, pts, [(0, 1, 6), (3, 7, 2)])
        elif mode == 'hipped':
            lpoly(roof_mat, pts, [(0, 4, 5), (0, 5, 3), (1, 2, 5), (1, 5, 4), (0, 1, 4), (3, 5, 2)])
        else:
            lpoly(roof_mat, pts, [(0, 4, 5), (0, 5, 3), (1, 2, 5), (1, 5, 4)])
            lpoly(body, pts, [(0, 1, 4), (3, 5, 2)])
        lbox(trim_mat, u0 + peak_u, v0, z0 + rise, 0.11, ridge_v * 2.0 + 0.08, 0.11)
        for su in (-1, 1):
            lbox(trim_mat, u0 + su * hw, v0, z0 - 0.02, 0.10, rd + 0.04, 0.12)

    def flare_roof(u0, v0, z0, rw, rd, rise, roof_mat):
        """Concave swooping storybook roof with slight ridge sag and upturned eaves."""
        hw, hd = rw * 0.5, rd * 0.5
        cols, rows = 6, 4
        vs = []
        for j in range(rows + 1):
            tv = -1.0 + 2.0 * j / rows
            v = v0 + tv * hd
            sag = -0.07 * (1.0 - tv * tv)
            for i in range(cols + 1):
                tu = -1.0 + 2.0 * i / cols  # -1..1 across ridge
                au = abs(tu)
                u = u0 + tu * hw
                flare = (1.0 - au) ** 1.45
                z = z0 + rise * flare + sag * (1.0 - au * 0.5)
                vs.append((u, v, z))
        fs = []
        stride = cols + 1
        for j in range(rows):
            for i in range(cols):
                a = j * stride + i
                fs.append((a, a + 1, a + 1 + stride, a + stride))
        lpoly(roof_mat, vs, fs)
        lbox('wood', u0, v0, z0 + rise, 0.11, rd + 0.04, 0.11)
        # Gable end fill
        for sv in (-1, 1):
            gpts = [(u0 - hw * 0.96, v0 + sv * (hd - 0.14), z0 - 0.04),
                    (u0 + hw * 0.96, v0 + sv * (hd - 0.14), z0 - 0.04),
                    (u0, v0 + sv * (hd - 0.14), z0 + rise * 0.95)]
            lpoly(body, gpts, [(0, 1, 2)] if sv < 0 else [(2, 1, 0)])

    def lean_roof(u0, v0, z0, rw, rd, rise, roof_mat):
        hw, hd = rw * 0.5, rd * 0.5
        pts = [
            (u0 - hw, v0 - hd, z0),
            (u0 + hw, v0 - hd, z0 + rise),
            (u0 + hw, v0 + hd, z0 + rise),
            (u0 - hw, v0 + hd, z0),
            (u0 + hw, v0 - hd, z0),
            (u0 + hw, v0 + hd, z0),
        ]
        lpoly(roof_mat, pts, [(0, 1, 2), (0, 2, 3)])
        lpoly(body, pts, [(0, 4, 1), (3, 2, 5), (4, 5, 2), (4, 2, 1)])
        lbox('wood', u0 + hw, v0, z0 + rise, 0.11, rd + 0.04, 0.13)
        lbox('wood', u0 - hw, v0, z0, 0.11, rd + 0.04, 0.13)

    def add_window(u, v_wall, zc, side_sign, shutter_mat, ww=0.78, wh=1.06):
        s = side_sign
        lbox('dark', u, v_wall + s * 0.05, zc, ww + 0.06, 0.08, wh + 0.06)
        lbox('lamp', u, v_wall + s * 0.085, zc, ww * 0.84, 0.05, wh * 0.84)
        lbox('wood', u, v_wall + s * 0.132, zc, 0.05, 0.04, wh * 0.88)
        lbox('wood', u, v_wall + s * 0.132, zc, ww * 0.88, 0.04, 0.05)
        lbox('stone', u, v_wall + s * 0.15, zc - wh * 0.52, ww + 0.34, 0.24, 0.10)
        lbox('wood', u, v_wall + s * 0.17, zc + wh * 0.54, ww + 0.38, 0.28, 0.09)
        for sx in (-1, 1):
            lbox(shutter_mat, u + sx * (ww * 0.5 + 0.13), v_wall + s * 0.105, zc, 0.22, 0.07, wh * 0.92)

    def add_window_u(u_wall, v, zc, side_sign, shutter_mat, ww=0.78, wh=1.06):
        s = side_sign
        lbox('dark', u_wall + s * 0.05, v, zc, 0.08, ww + 0.06, wh + 0.06)
        lbox('lamp', u_wall + s * 0.085, v, zc, 0.05, ww * 0.84, wh * 0.84)
        lbox('wood', u_wall + s * 0.132, v, zc, 0.04, 0.05, wh * 0.88)
        lbox('wood', u_wall + s * 0.132, v, zc, 0.04, ww * 0.88, 0.05)
        lbox('stone', u_wall + s * 0.15, v, zc - wh * 0.52, 0.24, ww + 0.34, 0.10)
        lbox('wood', u_wall + s * 0.17, v, zc + wh * 0.54, 0.28, ww + 0.38, 0.09)
        for sy in (-1, 1):
            lbox(shutter_mat, u_wall + s * 0.105, v + sy * (ww * 0.5 + 0.13), zc, 0.07, 0.22, wh * 0.92)

    def add_door(u, v_wall, side_sign, door_mat, dw=0.88, dh=1.82):
        s = side_sign
        lbox('stone', u, v_wall + s * 0.07, dh * 0.5 + 0.04, dw + 0.30, 0.14, dh + 0.16)
        lbox('dark', u, v_wall + s * 0.10, dh * 0.5, dw + 0.08, 0.12, dh)
        lbox(door_mat, u, v_wall + s * 0.12, dh * 0.5 - 0.02, dw * 0.88, 0.08, dh * 0.94)
        lbox('wood', u, v_wall + s * 0.18, dh + 0.10, dw + 0.42, 0.28, 0.11)

    def add_door_u(u_wall, v, side_sign, door_mat, dw=0.90, dh=1.86):
        s = side_sign
        lbox('stone', u_wall + s * 0.07, v, dh * 0.5 + 0.04, 0.14, dw + 0.30, dh + 0.16)
        lbox('dark', u_wall + s * 0.10, v, dh * 0.5, 0.12, dw + 0.08, dh)
        lbox(door_mat, u_wall + s * 0.12, v, dh * 0.5 - 0.02, 0.08, dw * 0.88, dh * 0.94)
        lbox('wood', u_wall + s * 0.18, v, dh + 0.10, 0.28, dw + 0.42, 0.11)

    def add_chimney(u, v, z_bot, z_top, size=0.44, mat_name='stone'):
        lbox(mat_name, u, v, (z_bot + z_top) * 0.5, size, size * 1.1, z_top - z_bot)
        lbox('cream', u, v, z_top + 0.06, size + 0.14, size * 1.1 + 0.14, 0.12)

    def add_planter(u, v, z=0.0):
        lrod('terracotta', (u, v, z), (u, v, z + 0.36), 0.16, 0.22, 8)
        lbox('leaf2', u, v, z + 0.48, 0.38, 0.38, 0.28)
        lbox('flower3', u + 0.08, v - 0.06, z + 0.58, 0.14, 0.14, 0.12)

    # 1. Hero Blue Stepped Townhouse (modeled from reference 10.03.57 AM.jpeg)
    if profile == 'blue-balcony':
        wall_m = 'turquoise'
        shutter_m = 'vermilion'
        # Stone plinth & lower main block
        lbox('stone', 0, 0, 0.16, w + 0.34, d + 0.34, 0.56)
        lbox(wall_m, 0, 0, 1.38, w, d, 2.76)
        # Weathered peeling plaster patches near foundation corners
        lbox('plaster_peel', w * 0.5 + 0.015, -d * 0.26, 0.68, 0.05, 0.95, 0.72)
        lbox('plaster_peel', w * 0.5 + 0.015, d * 0.30, 0.58, 0.05, 0.78, 0.52)
        # Mid-level stepped terrace parapet & warm upper block (offset right/north for asymmetry)
        lbox('stone', 0, 0, 2.76, w + 0.22, d + 0.22, 0.16)
        lbox(wall_m, -w * 0.06, d * 0.12, 4.18, w * 0.86, d * 0.74, 2.78)
        # Front parapet terrace wall on lower roof
        lbox(wall_m, 0.0, -d * 0.44, 3.12, w * 0.96, 0.22, 0.68)
        lbox('stone', 0.0, -d * 0.44, 3.48, w * 1.02, 0.28, 0.10)
        # Curved exterior stepped staircase on the lane-facing east side (u = +w*0.5)
        for st in range(6):
            sv = -d * 0.40 + st * 0.42
            sh = 0.28 + st * 0.27
            lbox(wall_m, w * 0.5 + 0.38, sv, sh * 0.5, 0.74, 0.46, sh)
            lbox('stone', w * 0.5 + 0.38, sv, sh + 0.03, 0.78, 0.48, 0.07)
        # Lane-facing arched vermilion doorway + upper mid-level door + cantilevered balcony
        add_door_u(w * 0.5, -0.35, 1, shutter_m, 1.05, 1.98)
        add_door_u(w * 0.5, d * 0.32, 1, 'ochre', 0.82, 1.72)  # mid stair landing door
        add_window_u(w * 0.5, -d * 0.28, 1.62, 1, shutter_m, 0.72, 0.98)
        # Upper cantilevered wooden balcony on lane-facing facade
        ub_u = -w * 0.06 + w * 0.43
        lbox('wood', ub_u + 0.36, d * 0.12, 3.06, 0.78, 2.15, 0.12)
        for bv in (-0.82, -0.25, 0.32, 0.88):
            lbox('wood', ub_u + 0.25, d * 0.12 + bv, 2.92, 0.52, 0.09, 0.20)
        lbox('wood', ub_u + 0.71, d * 0.12, 3.82, 0.07, 2.15, 0.07)
        for bv in range(9):
            lbox('wood', ub_u + 0.71, d * 0.12 - 0.96 + bv * 0.24, 3.46, 0.04, 0.04, 0.72)
        add_window_u(ub_u, d * 0.12, 4.18, 1, shutter_m, 0.92, 1.32)
        # North-facing entry street windows
        add_window(0, d * 0.5, 1.62, 1, shutter_m, 0.78, 1.02)
        add_window(-w * 0.06, d * 0.12 + d * 0.37, 4.15, 1, shutter_m, 0.84, 1.12)
        # Rustic timber roof pergola + soft pitched terracotta roof
        lbox('stone', -w * 0.06, d * 0.12, 5.60, w * 0.92, d * 0.80, 0.16)
        pitched_roof(-w * 0.06, d * 0.12, 5.68, w * 0.96, d * 0.84, 0.85, 'terracotta_roof', 'wood', 'hipped')
        lbox('wood', -w * 0.18, -d * 0.26, 5.95, 1.65, 1.35, 0.07)
        for pu in (-0.8, 0.0, 0.8):
            lrod('wood', (-w * 0.18 + pu, -d * 0.30, 5.58), (-w * 0.18 + pu, -d * 0.30, 6.22), 0.05, 0.05, 6)
        add_chimney(-w * 0.32, d * 0.32, 5.5, 6.85, 0.42)
        add_planter(w * 0.5 + 0.34, -1.12, 0.0)
        add_planter(w * 0.5 + 0.34, 0.55, 0.0)
        return

    # 2. Terracotta Haveli + Sunlit Roadside Compound Wall (modeled from 10.03.57 AM (1).jpeg)
    if profile == 'tile-cottage':
        wall_m = 'terracotta'
        shutter_m = 'teal'
        lbox('stone', 0, 0, 0.18, w + 0.36, d + 0.36, 0.62)
        lbox(wall_m, 0, 0, 1.48, w, d, 2.86)
        lbox('stone', 0, 0, 2.88, w + 0.34, d + 0.34, 0.18)
        lbox('plaster_peel', w * 0.5 + 0.015, -d * 0.15, 0.62, 0.05, 1.35, 0.64)
        pitched_roof(0, 0, 2.97, w + 0.68, d + 0.64, 1.38, 'terracotta_roof', 'wood', 'gable')
        add_chimney(-w * 0.26, -d * 0.16, 3.6, 5.05, 0.46)
        add_door_u(w * 0.5, 0.72, 1, shutter_m, 0.92, 1.85)
        add_window_u(w * 0.5, -0.88, 1.56, 1, shutter_m, 0.78, 1.02)
        add_window(0, d * 0.5, 1.56, 1, shutter_m, 0.74, 0.98)
        add_window(0, -d * 0.5, 1.56, -1, shutter_m, 0.74, 0.98)
        # Warm terracotta roadside garden wall extending southward toward the blue house
        wall_u = w * 0.5 - 0.15
        wall_len = 4.6
        wall_v = -d * 0.5 - wall_len * 0.5 - 0.05
        lbox('stone', wall_u, wall_v, 0.22, 0.58, wall_len, 0.56)
        lbox(wall_m, wall_u, wall_v, 1.08, 0.44, wall_len, 1.48)
        lbox('stone', wall_u, wall_v, 1.84, 0.58, wall_len + 0.12, 0.12)
        add_planter(w * 0.5 + 0.32, 0.05, 0.0)
        return

    # 3. Storybook Twin Cottage (modeled from 10.03.55 AM.jpeg)
    if profile == 'twin-cottage':
        lbox('stone', 0, 0, 0.04, w + 0.12, d + 0.12, 0.52)
        lbox('cream', -w * 0.18, 0, 1.35, w * 0.62, d * 0.92, 2.65)
        lbox('teal', w * 0.16, -d * 0.06, 1.28, w * 0.52, d * 0.74, 2.52)
        pitched_roof(-w * 0.18, 0, 2.68, w * 0.74, d * 1.04, 1.48, 'terracotta_roof', 'wood', 'gable')
        pitched_roof(w * 0.16, -d * 0.06, 2.56, w * 0.60, d * 0.84, 1.24, 'terracotta_roof', 'wood', 'gable')
        add_chimney(-w * 0.22, d * 0.14, 3.5, 4.85, 0.44)
        add_door(-w * 0.18, face * (d * 0.46), face, 'vermilion', 0.84, 1.72)
        add_window(w * 0.16, face * (d * 0.43), 1.36, face, 'cream', 0.64, 0.84)
        add_window(-w * 0.18, face * (d * 0.46), 2.15, face, 'teal', 0.52, 0.64)
        return

    # 4. Conical Spire House (modeled from 10.03.55 AM (2).jpeg)
    if profile == 'spire-cottage':
        h = 2.65 * f
        lbox('stone', 0, 0, 0.16, w + 0.36, d + 0.36, 0.60)
        lbox(body, 0, 0, h * 0.5, w * 0.88, d * 0.88, h + 0.15)
        # Bell-curved tall octagonal spire roof
        sides = 10
        rad = max(w, d) * 0.62
        spire_h = 3.25
        rings = [(1.0, 0.0), (0.64, 0.28), (0.33, 0.62), (0.11, 0.88)]
        vs = [(cos(i * 2 * pi / sides) * rad * r, sin(i * 2 * pi / sides) * rad * r, h + spire_h * zf)
              for (r, zf) in rings for i in range(sides)]
        apex = len(vs)
        vs.append((0.0, 0.0, h + spire_h))
        fs = [(k * sides + i, k * sides + (i + 1) % sides, (k + 1) * sides + (i + 1) % sides, (k + 1) * sides + i)
              for k in range(len(rings) - 1) for i in range(sides)]
        fs.extend([(len(rings) - 1) * sides + i, (len(rings) - 1) * sides + (i + 1) % sides, apex] for i in range(sides))
        lpoly('terracotta_roof', vs, fs)
        # Tall slender storybook stone chimney rising past the cone
        add_chimney(w * 0.34, d * 0.18, h * 0.7, h + spire_h + 0.55, 0.36, 'stone')
        add_door(0, face * (d * 0.44), face, 'indigo', 0.82, 1.76)
        add_window(-w * 0.24, face * (d * 0.44), 1.65, face, 'terracotta', 0.64, 0.88)
        if f > 1:
            add_window(w * 0.20, face * (d * 0.44), 4.05, face, 'teal', 0.64, 0.88)
        return

    # 5. Curved Moss Gable House (modeled from 10.03.56 AM.jpeg)
    if profile == 'moss-gable':
        lbox('stone', 0, 0, 0.16, w + 0.34, d + 0.34, 0.58)
        lbox('cream', 0, 0, 1.35, w, d, 2.65)
        flare_roof(0, 0, 2.62, w + 0.86, d + 0.68, 2.25, 'moss_roof')
        add_chimney(0.0, face * (d * 0.28), 2.5, 5.45, 0.50, 'stone')
        add_door(0, face * (d * 0.5), face, 'vermilion', 0.86, 1.82)
        for su in (-1, 1):
            add_window(su * w * 0.30, face * (d * 0.5), 1.48, face, 'moss_roof', 0.58, 0.78)
        return

    # 6. Indian Bazaar Shopfront (modeled from 10.03.56 AM (1).jpeg & 10.03.58 AM (2).jpeg)
    if profile == 'bazaar-shop':
        h = 2.65 * f
        lbox('stone', 0, 0, 0.16, w + 0.28, d + 0.28, 0.56)
        lbox(body, 0, 0, h * 0.5, w, d, h + 0.16)
        lbox('stone', 0, 0, 2.65, w + 0.20, d + 0.20, 0.14)
        # Shopfront recessed doorway & cantilevered tin/timber awning
        lbox('indigo', 0, face * (d * 0.5 + 0.38), 2.34, w * 0.92, 0.88, 0.10, 0.18 * face)
        add_door(0, face * (d * 0.5), face, 'teal', 1.25, 1.98)
        if f > 1:
            # Projecting upper bay window + stepped arched parapet
            lbox(body, 0, face * (d * 0.5 + 0.16), 4.05, w * 0.54, 0.36, 1.48)
            add_window(0, face * (d * 0.5 + 0.32), 4.08, face, 'vermilion', 0.88, 1.08)
        else:
            add_window(-w * 0.28, face * (d * 0.5), 1.56, face, 'vermilion', 0.58, 0.88)
        # Stepped parapet + rooftop water tank
        lbox('stone', 0, 0, h + 0.22, w + 0.28, d + 0.28, 0.28)
        lbox(body, 0, face * (d * 0.45), h + 0.52, w * 0.62, 0.24, 0.44)
        lrod('indigo', (-w * 0.26, -d * 0.22, h + 0.25), (-w * 0.26, -d * 0.22, h + 1.05), 0.46, 0.46, 10)
        return

    # 7. Timber Atelier with Slate Roof (modeled from 10.03.55 AM (1).jpeg & 10.03.56 AM (2).jpeg)
    if profile == 'timber-atelier':
        h = 2.65 * f
        lbox('stone', 0, 0, 0.45, w + 0.34, d + 0.34, 1.15)
        lbox(body, 0, 0, h * 0.5, w, d, h + 0.16)
        # Exposed half-timber framing
        for su in (-1, 0, 1):
            lbox('wood', su * w * 0.44, face * (d * 0.5 + 0.03), h * 0.55, 0.12, 0.08, h * 0.82)
        for j in range(1, f + 1):
            lbox('wood', 0, face * (d * 0.5 + 0.03), j * 2.60, w + 0.14, 0.10, 0.13)
        pitched_roof(0, 0, h + 0.08, w + 0.62, d + 0.58, min(1.35, w * 0.32), 'slate_roof', 'wood', 'hipped')
        # Small pitched roof dormer
        lbox(body, 0, face * (d * 0.28), h + 0.52, w * 0.34, d * 0.30, 0.72)
        pitched_roof(0, face * (d * 0.28), h + 0.88, w * 0.38, d * 0.34, 0.38, 'slate_roof', 'wood', 'gable')
        add_chimney(w * 0.28, -d * 0.22, h + 0.3, h + 1.65, 0.40)
        add_door(0, face * (d * 0.5), face, 'wood', 0.86, 1.82)
        for su in (-1, 1):
            add_window(su * w * 0.28, face * (d * 0.5), 1.62, face, 'teal', 0.66, 0.92)
            if f > 1:
                add_window(su * w * 0.26, face * (d * 0.5), 4.12, face, 'vermilion', 0.68, 0.94)
        return

    # 8. Remaining Town Houses (station, balcony-terrace, arched-parapet, split-roof, jerkinhead, lean-to, terrace, hipped, gable)
    h = 2.65 * f
    lbox('stone', 0, 0, 0.06, w + 0.32, d + 0.32, 0.58)
    lbox(body, 0, 0, h * 0.5, w, d, h + 0.18)
    shutter_m = 'teal' if body in ('brick', 'pink', 'terracotta') else 'vermilion' if body in ('cream', 'ivory') else 'indigo'
    roof_m = 'slate_roof' if body in ('brick', 'pink') else 'terracotta_roof' if body in ('cream', 'ivory', 'ochre') else 'moss_roof'
    for j in range(f):
        for su in (-w * 0.28, w * 0.26):
            add_window(su, face * (d * 0.5), 1.64 + 2.65 * j, face, shutter_m, 0.74, 1.02)
        # Populate side & rear walls so houses never read as blank cubes from chowk alleys
        add_window(0.0, -face * (d * 0.5), 1.64 + 2.65 * j, -face, shutter_m, 0.70, 0.96)
        for su in (-1, 1):
            add_window_u(su * w * 0.5, 0.0, 1.64 + 2.65 * j, su, shutter_m, 0.68, 0.96)
        if j:
            lbox('stone', 0, 0, 2.65 * j, w + 0.18, d + 0.18, 0.14)
    add_door(0.05, face * (d * 0.5), face, shutter_m, 0.86, 1.82)

    crest = min(1.24, w * 0.28)
    if profile == 'station':
        pitched_roof(0, 0, h + 0.08, w + 0.58, d + 0.56, 0.95, 'terracotta_roof', 'wood', 'hipped')
        lbox('cream', 0, 0, h + 0.74, w * 0.22, 1.42, 0.78)
        pitched_roof(0, 0, h + 1.13, w * 0.28, 1.66, 0.52, 'terracotta_roof', 'wood', 'gable')
    elif profile == 'balcony-terrace':
        # Vikram's balcony house + parapet + small barsati rooftop room
        lbox('stone', 0, 0, h + 0.12, w + 0.36, d + 0.36, 0.22)
        for sv in (-1, 1):
            lbox(body, 0, sv * (d * 0.5), h + 0.34, w + 0.14, 0.16, 0.44)
        lbox('cream', -w * 0.16, d * 0.14, h + 0.65, w * 0.44, d * 0.42, 1.10)
        pitched_roof(-w * 0.16, d * 0.14, h + 1.20, w * 0.52, d * 0.48, 0.55, 'terracotta_roof', 'wood', 'hipped')
    elif profile in ('terrace', 'arched-parapet'):
        lbox('stone', 0, 0, h + 0.12, w + 0.30, d + 0.30, 0.22)
        for su in (-1, 1):
            lbox(body, su * (w * 0.5 - 0.04), 0, h + 0.32, 0.16, d + 0.12, 0.42)
        for sv in (-1, 1):
            lbox(body, 0, sv * (d * 0.5 - 0.04), h + 0.32, w + 0.12, 0.16, 0.42)
            lbox('stone', 0, sv * (d * 0.5 - 0.04), h + 0.56, w + 0.22, 0.22, 0.10)
        if profile == 'terrace':
            lbox('cream', -w * 0.18, d * 0.16, h + 0.55, w * 0.40, d * 0.34, 0.92)
            pitched_roof(-w * 0.18, d * 0.16, h + 1.01, w * 0.46, d * 0.40, 0.46, roof_m, 'wood', 'hipped')
        else:
            # Stepped arch crest + full overhanging pitched roof so parapet silhouettes read vividly
            lbox(body, 0, face * (d * 0.5 - 0.04), h + 0.68, w * 0.52, 0.18, 0.34)
            lbox('stone', 0, face * (d * 0.5 - 0.04), h + 0.88, w * 0.30, 0.22, 0.18)
            pitched_roof(0, 0, h + 0.14, w + 0.44, d + 0.42, 0.96, roof_m, 'wood', 'hipped')
    elif profile == 'lean-to':
        lean_roof(0, 0, h + 0.08, w + 0.52, d + 0.48, 0.82, roof_m)
    elif profile == 'split-roof':
        pitched_roof(0, 0, h + 0.08, w + 0.48, d + 0.48, crest * 0.62, roof_m, 'wood', 'hipped')
        lbox('cream', -w * 0.15, 0, h + 0.56, w * 0.50, d * 0.55, 1.04)
        pitched_roof(-w * 0.15, 0, h + 1.08, w * 0.56, d * 0.62, crest * 0.60, roof_m, 'wood', 'gable')
    else:
        mode = 'jerkinhead' if profile == 'jerkinhead' else 'hipped' if profile == 'hipped' else 'gable'
        pitched_roof(0, 0, h + 0.08, w + 0.56, d + 0.54, crest, roof_m, 'wood', mode)
        if mode in ('gable', 'jerkinhead'):
            add_chimney(w * 0.22, d * 0.18, h + 0.3, h + crest + 0.65, 0.34)
