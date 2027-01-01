"""The places of the valley, one for each section of the page (creatures.py has what lives and moves there). Each stands on its own origin at
ground level with its front towards -Y; the page's words are laid into the opening it leaves (see STATIONS in
src/shared.js; src/play.js moves the loose parts)."""
import bmesh
import math
from mathutils import Vector, Matrix

RED, RED_D, TILE, WOOD, WOOD_L, DARK, STONE, PAPER = 0xC4513C, 0x93382F, 0xC65A3E, 0x9C7454, 0xBD8E62, 0x75503F, 0xAEA19C, 0xF3E6C6
STONES = (0xAEA19C, 0x99909A, 0xBFB1A2, 0xA89C96)
PLAIN, TIMBER, RINGS, STAVES = 0, 1, 7, 8   # what things are made of (MADE_OF in build.py)


def build(Builder, rng, paper_lantern):
    def paving(b, cx, cy, w, d, h=0.16):
        """A low stone platform: fitted flags on top, rough stones round the edge."""
        nx, ny = max(2, int(w / 0.75)), max(2, int(d / 0.6))
        for i in range(nx):
            for j in range(ny):
                sx, sy = w / nx, d / ny
                b.box((sx * rng.uniform(0.9, 0.97), sy * rng.uniform(0.88, 0.95), h),
                      (cx - w / 2 + (i + 0.5) * sx + (j % 2) * 0.08, cy - d / 2 + (j + 0.5) * sy, h / 2 - 0.02 + rng.uniform(-0.01, 0.01)),
                      rng.choice(STONES), rot=(0, 0, rng.uniform(-0.04, 0.04)), bevel=0.05, wobble=0.012, cuts=1, mottling=0.22)
        for i in range(int((w + d) * 2 / 0.4)):
            t = i * 0.4
            per = 2 * (w + d)
            t %= per
            if t < w:
                p = (-w / 2 + t, -d / 2)
            elif t < w + d:
                p = (w / 2, -d / 2 + t - w)
            elif t < 2 * w + d:
                p = (w / 2 - (t - w - d), d / 2)
            else:
                p = (-w / 2, d / 2 - (t - 2 * w - d))
            b.rock(rng.uniform(0.13, 0.22), (cx + p[0], cy + p[1], 0.04), rng.choice(STONES), squash=0.6, detail=2, rough=0.25, facets=4, mottling=0.2)

    def roof(b, cx, cy, w, d, base, rise, tile=TILE, over=0.28, odd=(0xB24C3A, 0xD26C48)):
        """A steep shingled gable with a soft sag, flared eaves, a ridge beam and barge boards."""
        half = d / 2 + over
        rows = 8
        for s in (-1, 1):
            for row in range(rows):
                t = (row + 0.5) / rows
                y = cy + s * half * (1 - t)
                z = base + rise * (0.7 * t + 0.3 * t * t)
                slope = math.atan2(rise * (0.7 + 0.6 * t), half)
                x = -w / 2 - over + (row % 2) * 0.12
                while x < w / 2 + over - 0.08:
                    tw = rng.uniform(0.22, 0.32)
                    sag = -0.07 * math.sin(math.pi * (x + w / 2 + over) / (w + 2 * over))
                    b.box((tw * 0.93, half / rows * 1.8, 0.055), (cx + x + tw / 2, y, z + sag + rng.uniform(-0.01, 0.01)),
                          rng.choice([tile, tile, *odd]), rot=(-s * slope * 0.92, 0, rng.uniform(-0.03, 0.03)),
                          bevel=0.018, jitter=0.1, mottling=0.12)
                    x += tw
        b.tube([(cx - w / 2 - over + (w + 2 * over) * i / 6, cy, base + rise - 0.01 - 0.07 * math.sin(math.pi * i / 6)) for i in range(7)],
               0.09, 0.09, RED_D, sides=8, seg=18)
        for sx in (-1, 1):
            x = cx + sx * (w / 2 + over - 0.04)
            for s in (-1, 1):
                b.tube([(x, cy + s * half, base - 0.08), (x, cy + s * half * 0.5, base + rise * 0.38), (x, cy, base + rise)], 0.065, 0.065, DARK, sides=6, seg=10)
        b.box((w, 0.14, 0.16), (cx, cy - d / 2 + 0.05, base - 0.02), DARK, bevel=0.025, cuts=10)

    def planks(b, x0, x1, y, z0, z1, color, wide=0.24, depth=0.07):
        n = max(1, int(round((x1 - x0) / wide)))
        step = (x1 - x0) / n
        for i in range(n):
            b.box((step * 0.93, depth, (z1 - z0) * rng.uniform(0.985, 1.0)), (x0 + (i + 0.5) * step, y + rng.uniform(-0.008, 0.008), (z0 + z1) / 2),
                  rng.choice([color, color, WOOD_L if color == WOOD else color]), bevel=0.018, cuts=5, jitter=0.12, mottling=0.16)

    def barrel(b, x, y, r=0.3, h=0.7, color=WOOD):
        """A half barrel of staves, full of earth (src/props.js plants it)."""
        b.lathe((x, y, 0), [(0.0, 0.0), (r * 0.82, 0.0), (r * 0.94, h * 0.3), (r, h * 0.62), (r * 0.97, h), (r * 0.86, h), (r * 0.86, h * 0.9)], color, sides=30, kind=STAVES, mottling=0.2)
        b.lathe((x, y, 0), [(r * 0.87, h * 0.9), (r * 0.5, h * 0.94), (0.0, h * 0.95)], 0x5A4032, sides=20, mottling=0.5)
        for z, k in ((0.16, 0.895), (0.78, 1.0)):
            b.lathe((x, y, h * z), [(r * k * 0.99, -0.035), (r * k * 1.035, -0.03), (r * k * 1.05, 0.03), (r * k * 1.01, 0.035)], 0x55505C, sides=30)

    def bench(b, x, y, w=1.3, cushion=RED):
        b.box((w, 0.44, 0.09), (x, y, 0.5), WOOD_L, bevel=0.025, cuts=5)
        for sx in (-1, 1):
            b.box((0.1, 0.36, 0.48), (x + sx * (w / 2 - 0.14), y, 0.24), DARK, bevel=0.02, cuts=2)
        b.box((w * 0.42, 0.36, 0.09), (x - w * 0.18, y, 0.59), cushion, bevel=0.04, cuts=3, wobble=0.006)

    def blob(b, r, loc, color, rot=(0, 0, 0), detail=3, **kw):
        """A smooth ellipsoid: the soft parts of the fox, sacks, lantern paper."""
        m = bmesh.new()
        bmesh.ops.create_icosphere(m, subdivisions=detail, radius=1)
        bmesh.ops.scale(m, vec=r, verts=m.verts)
        m.verts.index_update()
        b.take(m, color, Matrix.Translation(loc) @ Matrix.Rotation(rot[2], 4, "Z") @ Matrix.Rotation(rot[1], 4, "Y") @ Matrix.Rotation(rot[0], 4, "X"), smooth=True, **kw)

    def sheet(b, points, faces, color, **kw):
        """Flat faces from a point list (little flags)."""
        m = bmesh.new()
        vs = [m.verts.new(p) for p in points]
        for f in faces:
            m.faces.new([vs[i] for i in f])
        m.verts.index_update()
        b.take(m, color, **kw)

    def petal(b, at, turn, reach, rise, wide, pale, tip):
        """One cupped, pointed petal, leaning out from a flower's heart."""
        m = bmesh.new()
        own = m.loops.layers.float_color.new("Col")
        a, c = [((pale >> k & 255) / 255) for k in (16, 8, 0)], [((tip >> k & 255) / 255) for k in (16, 8, 0)]
        rows = []
        for u, w in ((0, 0.3), (0.3, 0.9), (0.62, 1.0), (0.86, 0.6), (1.0, 0.02)):
            lift = rise * 2.2 * u ** 1.5
            rows.append([(m.verts.new((reach * u, s * wide * w, lift + abs(s) * wide * 0.45 * w)), u) for s in (-1, 0, 1)])
        for p, q in zip(rows, rows[1:]):
            for k in range(2):
                f = m.faces.new([v for v, _ in (p[k], q[k], q[k + 1], p[k + 1])])
                f.smooth = True
                for loop, (_, u) in zip(f.loops, (p[k], q[k], q[k + 1], p[k + 1])):
                    g = u ** 1.6
                    loop[own] = (*(a[j] * (1 - g) + c[j] * g for j in range(3)), 1)
        m.verts.index_update()
        b.take(m, 0xFFFFFF, Matrix.Translation(at) @ Matrix.Rotation(turn, 4, "Z"), jitter=0.02, mottling=0.03)

    def stones(b, x0, x1, y0, y1, z0, z1, step=0.3):
        """A footing of stacked stones round a rectangle."""
        rows = int((z1 - z0) / step) + 1
        for row in range(rows):
            z = z0 + row * step
            for x in [x0 + i * 0.4 + (row % 2) * 0.18 for i in range(int((x1 - x0) / 0.4) + 1)]:
                for y in (y0, y1):
                    b.box((rng.uniform(0.34, 0.46), 0.3, rng.uniform(0.26, 0.33)), (min(x, x1), y, z), rng.choice(STONES), bevel=0.08, wobble=0.016, mottling=0.22)
            for y in [y0 + i * 0.4 + (row % 2) * 0.18 for i in range(1, int((y1 - y0) / 0.4))]:
                for x in (x0, x1):
                    b.box((0.3, rng.uniform(0.34, 0.46), rng.uniform(0.26, 0.33)), (x, y, z), rng.choice(STONES), bevel=0.08, wobble=0.016, mottling=0.22)

    out = []

    # ---- About: an old stump for the storybook, and a flat stone beside it for the fox ----
    b = Builder()
    b.rock(0.62, (-1.42, 0.0, 0.0), 0xAEA19C, squash=0.3, detail=4, rough=0.25, facets=7, mottling=0.24)
    b.tube([(0.35, 0.1, -0.1), (0.35, 0.1, 0.2), (0.35, 0.1, 0.52)], 0.64, 0.58, 0x7A5644, sides=40, seg=14, gnarl=0.05, mottling=0.3)
    b.lathe((0.35, 0.1, 0), [(0.575, 0.47), (0.585, 0.5), (0.565, 0.525)], 0x7A5644, sides=40, mottling=0.3)
    m = bmesh.new()   # its rings
    laid = m.loops.layers.uv.new("UVMap")
    bmesh.ops.create_circle(m, cap_ends=True, segments=40, radius=0.567)
    for f in m.faces:
        for loop in f.loops:
            loop[laid].uv = loop.vert.co.xy
    m.verts.index_update()
    b.take(m, 0xE0B98A, Matrix.Translation((0.35, 0.1, 0.526)), kind=RINGS, mottling=0.05)
    for a in range(6):
        t = a / 6 * math.tau + 0.3
        b.tube([(0.35 + 0.45 * math.cos(t), 0.1 + 0.45 * math.sin(t), 0.26), (0.35 + 0.75 * math.cos(t), 0.1 + 0.75 * math.sin(t), 0.08), (0.35 + 1.05 * math.cos(t), 0.1 + 1.05 * math.sin(t), -0.06)], 0.19, 0.04, 0x7A5644, sides=14, seg=12, mottling=0.3)
    for x, y, s in ((1.28, -0.35, 1.0), (1.42, -0.2, 0.65), (-0.5, -0.62, 0.7), (1.0, -0.72, 0.5)):  # mushrooms
        b.lathe((x, y, 0), [(0.045 * s, 0), (0.036 * s, 0.08 * s), (0.032 * s, 0.17 * s), (0.05 * s, 0.2 * s), (0.118 * s, 0.205 * s)], PAPER, sides=18)
        b.lathe((x, y, 0.2 * s), [(0.118 * s, 0.0), (0.128 * s, 0.018 * s), (0.112 * s, 0.058 * s), (0.07 * s, 0.088 * s), (0.0, 0.1 * s)], 0xD2432F, sides=22, kind=PLAIN)
        for k in range(8):
            t, d = k * 2.4, (0.045 + 0.05 * (k % 3) / 2) * s
            blob(b, (0.017 * s, 0.017 * s, 0.008 * s), (x + d * math.cos(t), y + d * math.sin(t), 0.2 * s + 0.1 * s * (1 - (d / (0.128 * s)) ** 2.4)), PAPER, detail=2)
    out.append(b.object("guide_seat"))

    # ---- Projects: a water mill; the wheel turns the pages, the window shows them ----
    b, g = Builder(), Builder()
    stones(b, -0.35, 2.95, -1.0, 1.0, -0.95, 0.3)
    b.box((3.35, 2.05, 0.18), (1.3, 0, 0.36), WOOD, bevel=0.03, cuts=12)
    b.box((3.2, 1.95, 3.0), (1.3, 0.04, 1.95), 0xF6E7C8, bevel=0.05, cuts=12, jitter=0.0, mottling=0.07)
    for x in (-0.3, 2.9):
        for y in (-0.94, 1.02):
            b.box((0.2, 0.18, 3.05), (x, y, 1.95), DARK, bevel=0.028, cuts=8)
    for z in (0.5, 3.45):
        for y in (-0.96, 1.04):
            b.box((3.45, 0.16, 0.17), (1.3, y, z), DARK, bevel=0.028, cuts=20)
    for x in (0.03, 2.57):  # the window's jambs, its head and sill
        b.box((0.15, 0.2, 2.72), (x, -1.06, 2.0), WOOD, bevel=0.03, cuts=8)
    b.box((2.85, 0.3, 0.17), (1.3, -1.08, 3.35), WOOD_L, bevel=0.035, cuts=16)
    b.box((2.9, 0.42, 0.15), (1.3, -1.14, 0.66), WOOD_L, bevel=0.035, cuts=16)
    b.box((2.3, 0.26, 0.2), (1.3, -1.24, 0.44), 0x8A5A3E, bevel=0.02, cuts=6)
    roof(b, 1.3, 0.04, 3.25, 2.05, 3.55, 1.15, tile=TILE, over=0.34)
    for row in range(6):
        for dx, dy, rz in ((-0.19, 0, math.pi / 2), (0.19, 0, math.pi / 2), (0, -0.19, 0), (0, 0.19, 0)):
            b.box((0.42, 0.13, 0.18), (2.25 + dx, 0.35 + dy, 3.95 + row * 0.18), rng.choice(STONES), rot=(0, 0, rz), bevel=0.035, wobble=0.01)
    # the wheel's trestle, the axle and the wooden flume that feeds it
    for dx in (-0.55, 0.55):
        b.tube([(-2.0 + dx, -1.05, -0.9), (-2.0 + dx * 0.15, -1.05, 1.9)], 0.1, 0.085, DARK, sides=8, seg=8)
    b.tube([(-2.0, -1.9, 1.85), (-2.0, -1.0, 1.85), (-2.0, -0.4, 1.85)], 0.09, 0.09, 0x6A6672, sides=10, seg=6, gnarl=0.0)
    b.box((1.75, 0.16, 0.16), (-1.15, -0.62, 1.85), DARK, bevel=0.03, cuts=10)
    a, e = Vector((-3.35, 0.9, 4.1)), Vector((-2.5, -1.45, 3.78))
    d = e - a
    yaw, pitch = math.atan2(d.y, d.x), -math.atan2(d.z, math.hypot(d.x, d.y))
    mid = (a + e) / 2
    side = Vector((-d.y, d.x, 0)).normalized() * 0.24
    b.box((d.length, 0.44, 0.06), mid, WOOD, rot=(0, pitch, yaw), bevel=0.015, cuts=8)
    for s in (-1, 1):
        b.box((d.length, 0.07, 0.24), mid + side * s + Vector((0, 0, 0.09)), WOOD_L, rot=(0, pitch, yaw), bevel=0.018, cuts=8)
    for t in (0.04, 0.55):
        q = a.lerp(e, t)
        for s in (-1, 1):
            b.tube([(q.x + side.x * s * 1.5, q.y + side.y * s * 1.5, -0.9), (q.x + side.x * s * 0.8, q.y + side.y * s * 0.8, q.z)], 0.075, 0.06, DARK, sides=7, seg=8)
        b.box((0.62, 0.1, 0.1), (q.x, q.y, q.z - 0.08), DARK, rot=(0, 0, math.atan2(side.y, side.x)), bevel=0.02)
    barrel(b, 3.5, 0.45, 0.3, 0.75)
    b.tube([(-0.3, -1.05, 2.9), (-0.55, -1.15, 3.05), (-0.62, -1.18, 2.85)], 0.02, 0.018, DARK, sides=6, seg=8)
    paper_lantern(b, g, -0.62, -1.18, 2.58, 0.15, 0.4)
    out += [b.object("mill"), g.object("mill_glow")]

    b = Builder()  # the wheel itself, turning about its own middle (the axle runs front to back)
    for y in (-0.27, 0.27):
        for r, thick in ((1.48, 0.075), (1.08, 0.055)):
            b.tube([(r * math.cos(k / 24 * math.tau), y, r * math.sin(k / 24 * math.tau)) for k in range(25)], thick, thick, DARK, sides=8, seg=72, gnarl=0.012)
        for k in range(8):
            a = k / 8 * math.tau
            b.box((1.4, 0.09, 0.11), (math.cos(a) * 0.72, y, math.sin(a) * 0.72), WOOD, rot=(0, -a, 0), bevel=0.018, cuts=5)
    for k in range(16):   # its buckets: a floor, and a lip that leans up on the side going down, so that they hold water
        a = k / 16 * math.tau
        b.box((0.40, 0.62, 0.05), (math.cos(a) * 1.40, 0, math.sin(a) * 1.40), WOOD_L, rot=(0, -a, 0), bevel=0.014, cuts=3, jitter=0.14)
        j, t = Vector((math.cos(a) * 1.57, 0, math.sin(a) * 1.57)), Vector((math.cos(a - 0.13) * 1.75, 0, math.sin(a - 0.13) * 1.75))
        d = t - j
        b.box((d.length, 0.62, 0.05), (j + t) / 2, WOOD, rot=(0, -math.atan2(d.z, d.x), 0), bevel=0.012, cuts=2, jitter=0.14)
    b.tube([(0, -0.4, 0), (0, 0, 0), (0, 0.4, 0)], 0.2, 0.2, DARK, sides=14, seg=4, gnarl=0.0)
    for y in (-0.45, -0.52):
        blob(b, (0.13, 0.06, 0.13), (0, y, 0), 0xD9A441)
    out.append(b.object("wheel"))

    # ---- Games: a travelling picture theatre on wheels; the picture, its curtains and the bulbs are src/play.js's ----
    b, g = Builder(), Builder()
    GOLD, TEAL, CREAM = 0xE3AE4A, 0x3A7F7A, 0xF6EAD0
    b.box((5.6, 2.3, 0.05), (0, -0.35, 0.03), 0xA8463C, bevel=0.02, cuts=16, wobble=0.012, mottling=0.14)
    b.box((5.3, 2.06, 0.052), (0, -0.35, 0.032), 0xC98A58, bevel=0.02, cuts=16, wobble=0.012, mottling=0.14)
    b.box((5.16, 1.94, 0.054), (0, -0.35, 0.034), 0xA8463C, bevel=0.02, cuts=16, wobble=0.012, mottling=0.14)
    planks(b, -1.98, 1.98, 0.34, 0.62, 3.2, 0x8E3B33, wide=0.24)
    for sx in (-1, 1):   # the sides
        for k in range(3):
            b.box((0.07, 0.26, 2.5), (sx * 2.0, 0.24 - k * 0.27, 1.95), (TEAL, 0x347570, TEAL)[k], bevel=0.018, cuts=6, jitter=0.1)
    b.box((4.06, 0.8, 0.16), (0, 0.0, 0.56), DARK, bevel=0.03, cuts=12)   # the bed it stands on
    planks(b, -1.96, 1.96, -0.4, 0.6, 1.0, RED, wide=0.28)
    b.box((4.02, 0.06, 0.05), (0, -0.44, 0.64), GOLD, bevel=0.015, cuts=10)
    b.box((4.12, 0.42, 0.17), (0, -0.4, 1.02), CREAM, bevel=0.035, cuts=12)   # the lip of the stage
    b.box((4.16, 0.05, 0.05), (0, -0.62, 1.085), GOLD, bevel=0.015, cuts=10)
    for sx in (-1, 1):   # the arch: two turned pillars and a beam
        x = sx * 1.9
        b.box((0.3, 0.3, 0.2), (x, -0.36, 1.2), GOLD, bevel=0.03, cuts=3)
        b.lathe((x, -0.36, 1.3), [(0.13, 0.0), (0.145, 0.03), (0.115, 0.08), (0.12, 0.5), (0.13, 0.72), (0.12, 1.0), (0.115, 1.36), (0.145, 1.41), (0.13, 1.45)], RED, sides=24, mottling=0.08)
        for z in (1.52, 2.0, 2.5):
            b.lathe((x, -0.36, z), [(0.115, -0.03), (0.15, 0.0), (0.115, 0.03)], GOLD, sides=24)
        for k in range(13):   # a gold ribbon wound about it
            a = k * 0.72
            b.rock(0.024, (x + 0.128 * math.sin(a), -0.36 - 0.128 * abs(math.cos(a)), 1.58 + k * 0.072), GOLD, squash=0.9, detail=2, rough=0.0)
        b.box((0.32, 0.32, 0.14), (x, -0.36, 2.81), GOLD, bevel=0.03, cuts=3)
    b.box((4.16, 0.34, 0.26), (0, -0.36, 3.0), RED, bevel=0.04, cuts=14)
    for z in (2.885, 3.125):
        b.box((4.2, 0.37, 0.035), (0, -0.36, z), GOLD, bevel=0.012, cuts=10)
    n = 20
    for i in range(n):   # a scalloped cloth under the beam
        x = -1.72 + (i + 0.5) * 3.44 / n
        c = (RED, CREAM)[i % 2]
        b.box((3.44 / n * 0.98, 0.03, 0.12), (x, -0.27, 2.84), c, bevel=0.008, cuts=2)
        blob(b, (3.44 / n * 0.49, 0.016, 0.075), (x, -0.27, 2.785), c, detail=3)
    roof(b, 0, -0.02, 3.9, 0.92, 3.2, 0.62, tile=0x44807A, over=0.2, odd=(0x3A716C, 0x55958C))
    for sx in (-1, 1):   # what holds the sign up
        b.box((0.07, 0.07, 0.62), (sx * 0.55, -0.55, 3.36), DARK, bevel=0.015, cuts=3)
    for sx in (-1, 1):
        for cx, cy in ((sx * 1.5, -0.5), (sx * 1.5, 0.42)):   # wheels
            b.tube([(cx + math.cos(a / 12 * math.tau) * 0.33, cy, 0.38 + math.sin(a / 12 * math.tau) * 0.33) for a in range(13)], 0.045, 0.045, GOLD, sides=8, seg=40, gnarl=0.0)
            b.tube([(cx + math.cos(a / 12 * math.tau) * 0.37, cy, 0.38 + math.sin(a / 12 * math.tau) * 0.37) for a in range(13)], 0.03, 0.03, DARK, sides=7, seg=40, gnarl=0.0)
            for k in range(5):
                a = k / 5 * math.pi + 0.2
                b.tube([(cx - math.cos(a) * 0.31, cy, 0.38 - math.sin(a) * 0.31), (cx + math.cos(a) * 0.31, cy, 0.38 + math.sin(a) * 0.31)], 0.026, 0.026, RED, sides=6, seg=4, gnarl=0.0)
            b.rock(0.075, (cx, cy - 0.03, 0.38), GOLD, squash=1, detail=3, rough=0.0)
        px = sx * 2.72   # a lantern on a pole at each side, and little flags strung to the roof
        b.tube([(px, -0.2, 0), (px, -0.2, 1.4), (px, -0.2, 2.75)], 0.055, 0.04, DARK, sides=8, seg=8, gnarl=0.02)
        b.tube([(px, -0.2, 2.7), (px - sx * 0.2, -0.28, 2.84), (px - sx * 0.3, -0.32, 2.66)], 0.022, 0.02, DARK, sides=6, seg=8)
        paper_lantern(b, g, px - sx * 0.3, -0.32, 2.24, 0.2, 0.56, 0xFF9C5C if sx < 0 else 0xFFC46B, ribs=11)
        a0, a1 = Vector((px, -0.2, 2.78)), Vector((sx * 0.2, -0.04, 3.9))
        line = [a0.lerp(a1, u / 8) - Vector((0, 0, 0.22 * 4 * (u / 8) * (1 - u / 8))) for u in range(9)]
        b.tube([tuple(p) for p in line], 0.008, 0.008, DARK, sides=5, seg=24, gnarl=0.0)
        for u in range(1, 8):
            p, c = line[u], (RED, GOLD, TEAL, CREAM)[u % 4]
            sheet(b, [(p.x - 0.075, p.y - 0.01, p.z), (p.x + 0.075, p.y - 0.01, p.z), (p.x, p.y - 0.03, p.z - 0.2)] * 2, [(0, 1, 2), (5, 4, 3)], c)
    barrel(b, 2.5, -0.85, 0.26, 0.55, RED_D)
    out += [b.object("stall"), g.object("stall_glow")]

    for name, s in (("curtain_l", 1), ("curtain_r", -1)):  # hung from their outer edge, so narrowing them draws them aside
        b = Builder()
        for i in range(17):
            x = s * (0.055 + i * 0.104)
            col = RED if i % 2 else RED_D
            b.tube([(x, 0.02 * (i % 2), 2.9), (x + s * 0.012, -0.025 * (i % 2), 2.0), (x, 0.03 * (i % 2), 1.12)], 0.07, 0.074, col, sides=10, seg=14, gnarl=0.03, mottling=0.14)
            b.box((0.104, 0.17, 0.06), (x, 0, 1.16), 0xD9A441, bevel=0.015)
        out.append(b.object(name))

    # ---- Blogs: a writing jetty; the posts drift past it on the stream ----
    b, g = Builder(), Builder()
    for i in range(12):  # the deck runs from the bank out over the water (towards +Y)
        y = -1.25 + i * 0.22
        b.box((1.65 + rng.uniform(-0.08, 0.08), 0.2, 0.09), (0, y, 0.3), rng.choice([WOOD, WOOD_L, 0xA97F57]), rot=(0, 0, rng.uniform(-0.025, 0.025)), bevel=0.02, cuts=5, jitter=0.12, mottling=0.18)
    for x in (-0.74, 0.74):
        b.box((0.13, 2.6, 0.12), (x, -0.03, 0.2), DARK, bevel=0.025, cuts=12)
        for y in (-0.2, 1.2):
            b.tube([(x, y, -0.9), (x, y, 0.1), (x, y, 0.62)], 0.095, 0.085, DARK, sides=9, seg=8, gnarl=0.05)
            blob(b, (0.11, 0.11, 0.05), (x, y, 0.64), WOOD_L)
    b.box((0.8, 0.5, 0.07), (-0.25, -0.1, 0.68), 0x8E5F42, bevel=0.02, cuts=5)
    for x in (-0.6, 0.1):
        b.box((0.07, 0.4, 0.3), (x, -0.1, 0.5), DARK, bevel=0.015)
    for i in range(4):
        b.box((0.34, 0.26, 0.012), (-0.32 + i * 0.012, -0.12, 0.72 + i * 0.012), PAPER, rot=(0, 0, 0.16 - i * 0.1), bevel=0.003)
    b.tube([(0.02, 0.02, 0.72), (0.02, 0.02, 0.8), (0.02, 0.02, 0.86)], 0.06, 0.07, 0x4E8A84, sides=10, seg=4, gnarl=0.0)
    b.tube([(0.02, 0.02, 0.84), (-0.08, 0.03, 1.1)], 0.011, 0.007, WOOD_L, sides=5, seg=3)
    b.box((0.5, 0.5, 0.12), (-0.25, -0.65, 0.41), 0xA8463C, rot=(0, 0, 0.2), bevel=0.05, cuts=4, wobble=0.01)
    b.tube([(0.74, 1.2, 0.6), (0.74, 1.2, 1.4), (0.74, 1.2, 2.0)], 0.05, 0.04, DARK, sides=8, seg=8)
    b.tube([(0.74, 1.2, 1.97), (0.55, 1.2, 2.12), (0.38, 1.2, 1.97)], 0.02, 0.018, DARK, sides=6, seg=8)
    paper_lantern(b, g, 0.38, 1.2, 1.68, 0.17, 0.46)
    for x, y, r in ((1.3, -0.35, 0.3), (-1.3, -0.3, 0.34), (1.72, -0.12, 0.17), (-1.75, -0.1, 0.2), (2.4, 3.9, 0.3), (2.95, 3.6, 0.2), (-2.3, 4.2, 0.28), (-2.8, 3.8, 0.17)):  # lily pads
        turn, m = rng.uniform(0, 6.3), bmesh.new()
        own = m.loops.layers.float_color.new("Col")
        mid, n = m.verts.new((0, 0, 0)), 30
        rims = [[m.verts.new((math.cos(0.16 + k / n * 5.96) * r * f * (1 + 0.03 * math.sin(k * 2.1)), math.sin(0.16 + k / n * 5.96) * r * f, z)) for k in range(n + 1)] for f, z in ((0.55, 0.004), (0.94, 0.006), (1.0, 0.026))]
        for k in range(n):
            vein = 1.14 if k % 3 == 0 else 0.97
            for tri, c in (((mid, rims[0][k], rims[0][k + 1]), (1.2, 1.15, 1.0)), ((rims[0][k], rims[1][k], rims[1][k + 1], rims[0][k + 1]), (1, 1, 1)), ((rims[1][k], rims[2][k], rims[2][k + 1], rims[1][k + 1]), (1.3, 0.92, 0.9))):
                f = m.faces.new(tri)
                f.smooth = True
                for loop in f.loops:
                    loop[own] = (c[0] * vein, c[1] * vein, c[2] * vein, 1)
        m.verts.index_update()
        b.take(m, rng.choice([0x5E9A48, 0x6FA850, 0x559044]), Matrix.Translation((x, y, -0.172)) @ Matrix.Rotation(turn, 4, "Z"))
        if r > 0.25:   # a water lily: rings of cupped petals, rosy at the tips
            for ringed, (count, reach, rise, size) in enumerate(((9, 0.12, 0.022, 1.0), (8, 0.092, 0.06, 0.9), (6, 0.055, 0.085, 0.72))):
                for k in range(count):
                    petal(b, (x, y, -0.15), k / count * math.tau + ringed * 0.35, reach, rise, 0.036 * size, 0xFFE3EC, 0xF47FA8)
            for k in range(11):
                blob(b, (0.006, 0.006, 0.016), (x + 0.017 * math.cos(k * 2.4) * (k % 3) / 2, y + 0.017 * math.sin(k * 2.4) * (k % 3) / 2, -0.118), 0xF6C244, detail=1)
    out += [b.object("jetty"), g.object("jetty_glow")]

    # ---- Skills: an arbor of wind chimes under wisteria ----
    b = Builder()
    paving(b, 0, 0.1, 7.8, 1.9, 0.16)
    for sx in (-1, 1):
        x = sx * 3.45
        for y in (0.0, 0.55):
            b.tube([(x, y, 0), (x - sx * 0.02, y, 2.2), (x, y, 4.15)], 0.12, 0.095, RED, sides=12, seg=12, gnarl=0.012)
            b.tube([(x, y, 0.1), (x, y, 0.24), (x, y, 0.38)], 0.155, 0.155, 0x33282C, sides=12, seg=3, gnarl=0.0)
        b.box((0.16, 0.9, 0.14), (x, 0.28, 2.6), RED_D, bevel=0.025, cuts=6)
        b.tube([(x, 0.0, 3.45), (x - sx * 0.65, 0.0, 4.12)], 0.06, 0.055, DARK, sides=6, seg=6)
    for y in (0.0, 0.55):
        b.tube([(-3.95, y, 4.24), (-2, y, 4.18), (0, y, 4.17), (2, y, 4.18), (3.95, y, 4.24)], 0.095, 0.095, RED_D, sides=9, seg=40, gnarl=0.008)
    for i in range(17):
        x = -3.6 + i * 0.45
        b.box((0.11, 1.15, 0.1), (x, 0.27, 4.34), WOOD, rot=(0, 0, rng.uniform(-0.04, 0.04)), bevel=0.02, cuts=5)
    out.append(b.object("arbor"))

    b = Builder()  # one glass wind bell, one unit from hook to clapper: cord, beads and clapper, then the glass by itself
    b.tube([(0, 0, 0), (0, 0, -0.08), (0, 0, -0.17)], 0.014, 0.014, RED, sides=6, seg=3, gnarl=0.0)
    b.lathe((0, 0, -0.16), [(0.0, -0.045), (0.06, -0.03), (0.072, 0.0), (0.05, 0.03), (0.0, 0.045)], 0xD9A441, sides=16)
    b.tube([(0, 0, -0.18), (0, 0, -0.6), (0, 0, -1.0)], 0.01, 0.01, RED, sides=5, seg=4, gnarl=0.0)
    b.lathe((0, 0, -0.66), [(0.0, -0.07), (0.05, -0.05), (0.062, 0.0), (0.05, 0.05), (0.0, 0.07)], 0xE7A93C, sides=14)
    out.append(b.object("chime"))
    g = Builder()
    g.lathe((0, 0, -0.50), [(0.262, -0.292), (0.30, -0.255), (0.348, -0.15), (0.362, -0.03), (0.338, 0.10), (0.27, 0.215), (0.16, 0.292), (0.05, 0.322)], 0xFFFFFF, sides=34, jitter=0.0, mottling=0.0)
    out.append(g.object("chime_glass"))

    # the metal of a pierced lantern, one unit from hook to foot; its wall, which the fire shines through, is src/faces.js's
    b = Builder()
    IRON, TRIM = 0x4A3330, 0xD9A441
    b.tube([(0.045 * math.cos(a / 10 * math.tau), 0, -0.05 + 0.05 * math.sin(a / 10 * math.tau)) for a in range(11)], 0.012, 0.012, TRIM, sides=7, seg=24, gnarl=0.0)
    b.lathe((0, 0, 0), [(0.0, -0.095), (0.05, -0.10), (0.06, -0.125), (0.10, -0.15), (0.19, -0.18), (0.315, -0.215), (0.335, -0.235), (0.325, -0.25), (0.28, -0.25)], IRON, sides=48, mottling=0.16)
    for z, r in ((-0.243, 0.316), (-0.847, 0.316)):
        b.lathe((0, 0, z), [(r - 0.03, -0.013), (r + 0.01, -0.012), (r + 0.02, 0.0), (r + 0.01, 0.012), (r - 0.03, 0.013)], TRIM, sides=48)
    b.lathe((0, 0, 0), [(0.30, -0.855), (0.27, -0.89), (0.16, -0.92), (0.05, -0.935), (0.0, -0.935)], IRON, sides=48, mottling=0.16)
    b.lathe((0, 0, -0.965), [(0.0, -0.035), (0.03, -0.02), (0.036, 0.0), (0.026, 0.03), (0.0, 0.035)], TRIM, sides=16)
    out.append(b.object("tinlantern"))

    # ---- Contact: the post corner: letter stand, lantern line, red post box ----
    b, g = Builder(), Builder()
    paving(b, 0.1, 0.05, 6.0, 1.8)
    px, py = 2.65, -0.15
    b.lathe((px, py, 0), [(0.0, 0.14), (0.34, 0.14), (0.34, 0.34), (0.315, 0.38), (0.285, 0.4)], 0x4A3A40, sides=36)
    b.lathe((px, py, 0), [(0.285, 0.4), (0.275, 0.44), (0.27, 0.8), (0.27, 1.16), (0.27, 1.4)], 0xD2432F, sides=40, kind=PLAIN, mottling=0.05)
    b.lathe((px, py, 0), [(0.27, 1.02), (0.285, 1.03), (0.285, 1.06), (0.27, 1.07)], 0xB8362A, sides=40, kind=PLAIN)
    b.lathe((px, py, 0), [(0.27, 1.38), (0.335, 1.4), (0.345, 1.43), (0.335, 1.46), (0.29, 1.5), (0.27, 1.54), (0.24, 1.6), (0.17, 1.66), (0.08, 1.69), (0.0, 1.695)], 0xD2432F, sides=40, kind=PLAIN, mottling=0.05)
    b.lathe((px, py, 1.69), [(0.05, 0.0), (0.03, 0.02), (0.045, 0.045), (0.03, 0.08), (0.0, 0.09)], 0xD9A441, sides=18)
    b.box((0.27, 0.05, 0.085), (px, py - 0.262, 1.24), 0xB8362A, bevel=0.012, kind=PLAIN)   # the slot under its lip
    b.box((0.2, 0.05, 0.03), (px, py - 0.272, 1.235), 0x231A1E, bevel=0.005)
    b.box((0.19, 0.03, 0.22), (px, py - 0.268, 0.82), PAPER, bevel=0.01)
    b.box((0.13, 0.03, 0.012), (px, py - 0.276, 0.87), 0xC4513C, bevel=0.0, kind=PLAIN)
    b.box((0.13, 0.03, 0.012), (px, py - 0.276, 0.82), 0x8A6A60, bevel=0.0)
    b.box((0.13, 0.03, 0.012), (px, py - 0.276, 0.78), 0x8A6A60, bevel=0.0)
    for x in (-0.15, 1.9):  # the letter stand's legs
        b.tube([(x, 0.3, 0), (x, 0.2, 2.9)], 0.085, 0.06, DARK, sides=8, seg=8)
        b.tube([(x, 0.85, 0), (x, 0.24, 1.6)], 0.055, 0.045, DARK, sides=7, seg=6)
    b.box((2.5, 0.28, 0.12), (0.88, 0.02, 0.45), WOOD_L, bevel=0.03, cuts=14)
    b.box((0.34, 0.24, 0.015), (2.2, -0.55, 0.19), PAPER, rot=(0, 0, 0.4), bevel=0.003)
    barrel(b, -2.75, -0.1, 0.28, 0.55)
    out.append(b.object("postdesk"))

    b, g = Builder(), Builder()  # the sky lantern that carries a letter away
    g.tube([(0, 0, -0.34), (0, 0, -0.05), (0, 0, 0.26)], 0.2, 0.32, 0xFFB060, sides=20, seg=10, gnarl=0.012)
    blob(g, (0.32, 0.32, 0.13), (0, 0, 0.26), 0xFFC878, jitter=0.0, mottling=0.03)
    b.tube([(0.2 * math.cos(k / 16 * math.tau), 0.2 * math.sin(k / 16 * math.tau), -0.34) for k in range(17)], 0.018, 0.018, DARK, sides=6, seg=32, gnarl=0.0)
    blob(b, (0.07, 0.07, 0.06), (0, 0, -0.36), 0xFFE08A)
    out += [b.object("skylantern"), g.object("skylantern_glow")]

    # ---- a stone lantern for the path ----
    b, g = Builder(), Builder()
    b.rock(0.34, (0, 0, 0.08), STONE, squash=0.5, detail=3, rough=0.18, facets=6)
    b.tube([(0, 0, 0.1), (0, 0, 0.55), (0, 0, 0.95)], 0.13, 0.11, STONE, sides=8, seg=6, gnarl=0.03, mottling=0.25)
    b.box((0.5, 0.5, 0.1), (0, 0, 1.0), 0x99909A, bevel=0.04, wobble=0.01, cuts=2, mottling=0.25)
    g.box((0.26, 0.26, 0.24), (0, 0, 1.17), 0xFFD27A, bevel=0.02, jitter=0.0)
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.box((0.075, 0.075, 0.28), (sx * 0.145, sy * 0.145, 1.18), 0x99909A, bevel=0.015)
    for k, (w, z) in enumerate(((0.66, 1.36), (0.46, 1.45), (0.26, 1.54))):
        b.box((w, w, 0.1), (0, 0, z), 0x8A808C, bevel=0.05, wobble=0.012, cuts=2, mottling=0.25)
    b.rock(0.08, (0, 0, 1.66), 0x8A808C, squash=1.2, detail=2, rough=0.05)
    out += [b.object("toro"), g.object("toro_glow")]

    # ---- a flat stepping stone ----
    b = Builder()
    b.rock(0.5, (0, 0, 0), 0xB3A69C, squash=0.16, detail=3, rough=0.22, facets=7, mottling=0.24)
    out.append(b.object("flag"))
    return out


def race(Builder, rng):
    """The long flume that brings the mill its water from a spring in the hillside, and the drum behind the wheel's
    buckets. Built after everything else, so that the chance looks of what came before stay as they were."""
    out, b = [], Builder()
    for k in range(32):
        a = (k + 0.5) / 32 * math.tau
        b.box((0.04, 0.6, 0.245), (math.cos(a) * 1.215, 0, math.sin(a) * 1.215), WOOD, rot=(0, -a, 0), bevel=0.01, cuts=1, jitter=0.12)
    out.append(b.object("wheel_drum"))

    b = Builder()
    hill = (0.25, 0.45, 0.45, 0.35, 0.55, 1.35, 2.25, 3.05, 4.15, 4.75)   # the ground under it, every 4 m (height() in src/shared.js)
    turn, long, n = math.radians(10), 35.0, 12
    def along(k, drop=0.0):
        return Vector((-3.35 - math.sin(turn) * k, 0.9 + math.cos(turn) * k, 4.1 + 0.012 * k - drop))
    side = Vector((math.cos(turn), math.sin(turn), 0))
    for i in range(n):
        a, e = along(i * long / n - 0.06), along((i + 1) * long / n + 0.06)
        mid, yaw = (a + e) / 2 + Vector((0, 0, 0.012 * (i % 2))), math.atan2(e.y - a.y, e.x - a.x) + rng.uniform(-0.006, 0.006)
        pitch = -math.atan2(e.z - a.z, math.hypot(e.x - a.x, e.y - a.y))
        b.box(((e - a).length, 0.46, 0.06), mid, WOOD, rot=(0, pitch, yaw), bevel=0.015, cuts=2)
        for s in (-1, 1):
            b.box(((e - a).length, 0.07, 0.25), mid + side * s * 0.25 + Vector((0, 0, 0.09)), WOOD_L, rot=(0, pitch, yaw), bevel=0.018, cuts=2)
        if not i:
            continue
        k = i * long / n   # a trestle under every joint
        q, j = along(k), min(int(k / 4), len(hill) - 2)
        foot = hill[j] + (hill[j + 1] - hill[j]) * (k / 4 - j) - 0.5
        if q.z - foot < 0.9:
            continue
        b.box((0.72, 0.11, 0.11), (q.x, q.y, q.z - 0.09), DARK, rot=(0, 0, turn), bevel=0.02)
        spread = 0.3 + 0.07 * (q.z - foot)
        for s in (-1, 1):
            top, low = q + side * s * 0.3, q + side * s * spread
            b.tube([(low.x, low.y, foot), (top.x, top.y, q.z - 0.02)], 0.085, 0.065, DARK, sides=6, seg=3)
        if q.z - foot > 2.2:   # braced crosswise
            for s in (-1, 1):
                p0, p1 = q + side * s * spread * 0.92, q - side * s * 0.32
                b.tube([(p0.x, p0.y, foot + 0.9), (p1.x, p1.y, q.z - 0.35)], 0.04, 0.04, WOOD, sides=5, seg=2)
    end = along(long)
    for dx, dy, dz, r in ((-0.75, 0.1, -0.35, 0.75), (0.8, 0.3, -0.35, 0.8), (0.05, 1.0, 0.0, 0.95), (-1.3, 0.9, -0.3, 0.7), (1.35, 1.1, -0.2, 0.75), (-0.5, -0.7, -0.75, 0.45), (0.65, -0.8, -0.8, 0.5)):
        b.rock(r, (end.x + dx, end.y + dy, end.z + dz), rng.choice(STONES), squash=0.75, detail=3, rough=0.3, facets=6, mottling=0.22)
    out.append(b.object("flume"))
    return out
