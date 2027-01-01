"""Builds the hand-shaped assets (bridge, cottage, rocks, trees, lantern, fence), bakes soft occlusion into their
vertex colours with Cycles on the CPU, and exports world.glb + anchors.json. Run: blender -b --factory-startup -P build.py
then node pack.mjs, which halves the size of world.glb."""
import bpy, bmesh, json, math, os, random, sys
from mathutils import Vector, Matrix, noise

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets")
os.makedirs(OUT, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
rng = random.Random(7)


def rgb(h, j=0.0):
    k = 1.0 + rng.uniform(-j, j)
    return (min(1, (h >> 16 & 255) / 255 * k), min(1, (h >> 8 & 255) / 255 * k), min(1, (h & 255) / 255 * k), 1.0)


# what each paint colour is put on: the page's shader gives every kind its own texture (KINDS in src/props.js)
PLAIN, TIMBER, STONEWORK, PLASTER, SHINGLE, BARK, LACQUER, RINGS, STAVES = range(9)
MADE_OF = {
    TIMBER: (0x9C7454, 0xBD8E62, 0x75503F, 0xA5744E, 0x7C5140, 0x8A5A3E, 0x8E5F42, 0x9C6B4A, 0xA97F57, 0x8E664A, 0xA57C58, 0x3F8F88, 0x3A857E, 0x2F6F69, 0x4E8A84, 0x3F6B66),
    STONEWORK: (0xAEA19C, 0x99909A, 0xBFB1A2, 0xA89C96, 0x8A808C, 0xB3A59C, 0xA2979A, 0xC0B2A4, 0xB3A69C, 0xAFA49E, 0x9E979E, 0xBBAE9F, 0xA59A9C),
    PLASTER: (0xF6E7C8,), SHINGLE: (0xC65A3E, 0xB24C3A, 0xD26C48, 0x44726C, 0x55857C),
    BARK: (0x6B4A45, 0x735049, 0x77543F, 0x7A5644), LACQUER: (0xC4513C, 0x93382F, 0x8E3F35, 0xD2432F, 0xB8362A),
}
KIND = {c: k for k, cs in MADE_OF.items() for c in cs}


class Builder:
    """Collects many painted parts into one mesh (one draw call). Each point also carries where it lies along and
    across its own piece (UVMap) and what the piece is made of (Kind), so grain runs the way it would in the wood."""

    def __init__(self):
        self.bm = bmesh.new()
        self.col = self.bm.loops.layers.float_color.new("Col")
        self.uv = self.bm.loops.layers.uv.new("UVMap")
        self.kind = self.bm.loops.layers.uv.new("Kind")

    def take(self, part, color, matrix=Matrix(), jitter=0.06, mottling=0.10, smooth=False, kind=None, tint=None):
        laid, sort, own = part.loops.layers.uv.get("UVMap"), part.loops.layers.uv.get("Kind"), part.loops.layers.float_color.get("Col")
        kind = KIND.get(color, PLAIN) if kind is None else kind
        each = rng.random()
        part.transform(matrix)
        base = rgb(color, jitter)
        remap = {}
        for v in part.verts:
            remap[v.index] = self.bm.verts.new(v.co)
        for f in part.faces:
            try:
                nf = self.bm.faces.new([remap[v.index] for v in f.verts])
            except ValueError:
                continue
            nf.smooth = smooth or f.smooth
            for loop, old in zip(nf.loops, f.loops):
                n = noise.noise(loop.vert.co * 2.3) * mottling + noise.noise(loop.vert.co * 7.0) * mottling * 0.5
                c = [base[k] * old[own][k] for k in range(3)] if own else base
                loop[self.col] = (min(1, c[0] * (1 + n)), min(1, c[1] * (1 + n)), min(1, c[2] * (1 + n * 0.8)), 1)
                loop[self.uv].uv = old[laid].uv if laid else (0, 0)
                loop[self.kind].uv = ((RINGS if sort and old[sort].uv.x > 0.5 and kind == TIMBER else kind) / 16, each)
        part.free()

    def box(self, size, loc, color, rot=(0, 0, 0), bevel=0.03, wobble=0.0, cuts=0, **kw):
        b = bmesh.new()
        bmesh.ops.create_cube(b, size=1)
        bmesh.ops.scale(b, vec=size, verts=b.verts)
        if cuts:
            bmesh.ops.subdivide_edges(b, edges=b.edges, cuts=cuts, use_grid_fill=True)
        if bevel:
            sharp = [e for e in b.edges if e.calc_face_angle(0) > 0.5]  # corners only, not the subdivision lines
            bmesh.ops.bevel(b, geom=sharp, offset=min(bevel, min(size) * 0.3), segments=1, affect="EDGES", clamp_overlap=True)
        if wobble:
            for v in b.verts:
                v.co += Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1))) * wobble
        b.verts.index_update()
        b.normal_update()
        laid, sort = b.loops.layers.uv.new("UVMap"), b.loops.layers.uv.new("Kind")
        long = max(range(3), key=lambda k: size[k])
        for f in b.faces:
            face = max(range(3), key=lambda k: abs(f.normal[k]))
            others = [k for k in range(3) if k != face]
            end = face == long
            along = others[1] if end else long
            across = others[0] if end else next(k for k in others if k != long)
            for loop in f.loops:
                loop[laid].uv = (loop.vert.co[across] + (0 if end else face * 0.37), loop.vert.co[along])
                loop[sort].uv = (1 if end else 0, 0)
        m = Matrix.Translation(loc) @ Matrix.Rotation(rot[2], 4, "Z") @ Matrix.Rotation(rot[1], 4, "Y") @ Matrix.Rotation(rot[0], 4, "X")
        self.take(b, color, m, **kw)

    def lathe(self, loc, profile, color, sides=28, tint=None, squeeze=1.0, **kw):
        """A turned shape: profile is a list of (radius, height) from the foot up. Corners sharper than 35 degrees stay crisp."""
        b = bmesh.new()
        laid, own = b.loops.layers.uv.new("UVMap"), b.loops.layers.float_color.new("Col")
        P = [Vector(p) for p in profile]
        rings, run = [], 0.0

        def ring(p):
            return [b.verts.new((p.x * math.cos(s / sides * math.tau), p.x * math.sin(s / sides * math.tau) * squeeze, p.y)) for s in range(sides)]
        lower = ring(P[0])
        for i in range(len(P) - 1):
            p, q = P[i], P[i + 1]
            upper = ring(q)
            wide = max(p.x, q.x)
            step = (q - p).length
            for s in range(sides):
                n = (s + 1) % sides
                try:
                    f = b.faces.new((lower[s], lower[n], upper[n], upper[s]))
                except ValueError:
                    continue
                f.smooth = True
                for loop, (k, v, h) in zip(f.loops, ((s, run, p), (s + 1, run, p), (s + 1, run + step, q), (s, run + step, q))):
                    loop[laid].uv = (k / sides * math.tau * wide, v)
                    c = tint(h.x, h.y) if tint else 1
                    loop[own] = (*(c if isinstance(c, tuple) else (c, c, c)), 1)
            run += step
            if i + 2 < len(P) and (q - p).length > 1e-6 and (P[i + 2] - q).length > 1e-6 and (q - p).angle(P[i + 2] - q) > 0.6:
                upper = ring(q)
            lower = upper
        bmesh.ops.dissolve_degenerate(b, edges=b.edges, dist=1e-5)
        b.verts.index_update()
        self.take(b, color, Matrix.Translation(loc), **kw)

    def rock(self, rad, loc, color, squash=0.7, detail=3, rough=0.35, facets=0, **kw):
        b = bmesh.new()
        bmesh.ops.create_icosphere(b, subdivisions=detail, radius=rad)
        off = Vector((rng.uniform(0, 90), rng.uniform(0, 90), rng.uniform(0, 90)))
        for v in b.verts:
            n = noise.noise(v.co / rad * 1.1 + off) * rough + noise.noise(v.co / rad * 3.1 + off) * rough * 0.35
            v.co *= 1 + n
            v.co.z *= squash
        for k in range(facets):  # shear flat faces off the lump, so light breaks into planes
            cut = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-0.3, 1))).normalized()
            limit = rad * rng.uniform(0.55, 0.82) * (squash if abs(cut.z) > 0.7 else 1)
            for v in b.verts:
                over = v.co.dot(cut) - limit
                if over > 0:
                    v.co -= cut * over
        b.verts.index_update()
        self.take(b, color, Matrix.Translation(loc) @ Matrix.Rotation(rng.uniform(0, 6.3), 4, "Z"), smooth=not facets, **kw)

    def tube(self, pts, r0, r1, color, sides=9, seg=18, gnarl=0.12, flare=False, **kw):
        """Catmull-Rom limb with a swelling, irregular ring at each step."""
        P = [Vector(p) for p in pts]
        P = [P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]
        b = bmesh.new()
        rings, lengths, last = [], [0.0], None
        n = len(P) - 3
        for i in range(seg + 1):
            t = i / seg * n
            k = min(int(t), n - 1)
            u = t - k
            a, c, d, e = P[k], P[k + 1], P[k + 2], P[k + 3]
            p = 0.5 * ((2 * c) + (-a + d) * u + (2 * a - 5 * c + 4 * d - e) * u * u + (-a + 3 * c - 3 * d + e) * u ** 3)
            tan = (0.5 * ((-a + d) + 2 * (2 * a - 5 * c + 4 * d - e) * u + 3 * (-a + 3 * c - 3 * d + e) * u * u)).normalized()
            side = tan.orthogonal().normalized() if i == 0 else (side - tan * side.dot(tan)).normalized()
            up = tan.cross(side)
            f = i / seg
            r = r0 + (r1 - r0) * f ** 0.8
            r *= 1 + (0.5 * max(0, 1 - f * 7) if flare else 0)
            ring = []
            for s in range(sides):
                ang = s / sides * math.tau
                q = side * math.cos(ang) + up * math.sin(ang)
                rr = r * (1 + noise.noise(p * 1.7 + q * 2.0) * gnarl * 2)
                ring.append(b.verts.new(p + q * rr))
            rings.append(ring)
            lengths.append(lengths[-1] + (p - last).length) if last else None
            last = p
        laid = b.loops.layers.uv.new("UVMap")
        for i in range(seg):
            for s in range(sides):
                f = b.faces.new((rings[i][s], rings[i][(s + 1) % sides], rings[i + 1][(s + 1) % sides], rings[i + 1][s]))
                for loop, (k, j) in zip(f.loops, ((s, i), (s + 1, i), (s + 1, i + 1), (s, i + 1))):
                    loop[laid].uv = (k / sides * math.tau * (r0 + r1) / 2, lengths[j])
        b.faces.new(rings[-1])
        b.verts.index_update()
        self.take(b, color, smooth=True, **kw)

    def object(self, name):
        me = bpy.data.meshes.new(name)
        self.bm.normal_update()
        self.bm.to_mesh(me)
        self.bm.free()
        ob = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(ob)
        me.color_attributes.active_color_index = 0
        return ob


def arch(u):
    return 0.45 + 1.55 * math.sin(u * math.pi)


def bridge():
    b = Builder()
    L, W = 12.4, 2.7
    wood, wood2, red, dark, stone = 0xA5744E, 0xBD8E62, 0xC4513C, 0x7C5140, 0xB3A59C
    n = 46
    for i in range(n):
        u = (i + 0.5) / n
        x = -L / 2 + L * u
        slope = math.atan2(arch(min(1, u + 0.02)) - arch(max(0, u - 0.02)), L * 0.04)
        b.box((L / n * 0.9, W + rng.uniform(-0.08, 0.08), 0.13), (x, rng.uniform(-0.03, 0.03), arch(u)), rng.choice([wood, wood2, wood]),
              rot=(rng.uniform(-0.012, 0.012), -slope, rng.uniform(-0.012, 0.012)), bevel=0.028, wobble=0.006, jitter=0.12, mottling=0.16)
    for side in (-1, 1):
        y = side * (W / 2 - 0.08)
        for height, r, colr in ((1.02, 0.085, red), (0.58, 0.055, red)):
            b.tube([(-L / 2 + L * i / 10, y, arch(i / 10) + height) for i in range(11)], r, r, colr, sides=8, seg=60, gnarl=0.015)
        b.tube([(-L / 2 + L * i / 10, side * (W / 2 - 0.02), arch(i / 10) - 0.2) for i in range(11)], 0.15, 0.15, dark, sides=6, seg=40, gnarl=0.02)
        for i in range(7):
            u = i / 6
            x = -L / 2 + L * u
            end = i in (0, 6)
            h = 1.45 if end else 1.2
            b.box((0.24 if end else 0.17, 0.24 if end else 0.17, h + 0.25), (x, y, arch(u) + h / 2 - 0.12), red, bevel=0.035, cuts=3)
            b.box((0.36 if end else 0.26, 0.36 if end else 0.26, 0.09), (x, y, arch(u) + h + 0.05), dark, bevel=0.03)
            b.rock(0.13 if end else 0.09, (x, y, arch(u) + h + 0.19), 0xD9A441, squash=1.1, detail=2, rough=0.02)
            if i < 6:
                for k in (1, 2, 3):
                    uu = u + k / 24
                    b.box((0.05, 0.05, 0.46), (-L / 2 + L * uu, y, arch(uu) + 0.79), red, bevel=0.012)
    # stone abutments, stacked and irregular
    for sx in (-1, 1):
        for row in range(5):
            z = -0.95 + row * 0.33
            count = 7
            for c in range(count):
                yy = -W / 2 - 0.15 + (c + (row % 2) * 0.5) * (W + 0.3) / count
                for depth in (0.0, 0.62):
                    b.box((rng.uniform(0.55, 0.72), (W + 0.3) / count * rng.uniform(0.86, 1.0), rng.uniform(0.27, 0.34)),
                          (sx * (L / 2 - 0.25 + depth + rng.uniform(-0.05, 0.05)), yy, z), rng.choice([stone, 0xA2979A, 0xC0B2A4]),
                          rot=(rng.uniform(-0.05, 0.05), rng.uniform(-0.04, 0.04), rng.uniform(-0.09, 0.09)), bevel=0.07, wobble=0.022, cuts=1, mottling=0.2)
    return b.object("bridge")


def cottage():
    b, glass = Builder(), Builder()
    W, D, H = 7.0, 5.0, 3.1
    plaster, timber, stone, tile = 0xF6E7C8, 0x7C5140, 0xAEA19C, 0xC65A3E
    b.box((W, D, H), (0, 0, H / 2 + 0.5), plaster, bevel=0.05, cuts=14, jitter=0.0, mottling=0.07)
    for i in range(120):  # stone footing
        t = i / 120
        per = 2 * (W + D)
        s = t * per
        if s < W:
            p, rz = (-W / 2 + s, -D / 2), 0
        elif s < W + D:
            p, rz = (W / 2, -D / 2 + s - W), math.pi / 2
        elif s < 2 * W + D:
            p, rz = (W / 2 - (s - W - D), D / 2), 0
        else:
            p, rz = (-W / 2, D / 2 - (s - 2 * W - D)), math.pi / 2
        for row in range(2):
            b.box((rng.uniform(0.3, 0.46), 0.3, rng.uniform(0.24, 0.32)), (p[0] + rng.uniform(-0.05, 0.05), p[1], 0.14 + row * 0.3),
                  rng.choice([stone, 0x99909A, 0xBFB1A2]), rot=(0, 0, rz), bevel=0.08, wobble=0.015, mottling=0.2)
    for y in (-D / 2 - 0.03, D / 2 + 0.03):
        for x in (-W / 2, -W / 6, W / 6, W / 2):
            b.box((0.19, 0.12, H), (x, y, H / 2 + 0.55), timber, bevel=0.025, cuts=6)
        for z in (0.66, 2.15, H + 0.48):
            b.box((W + 0.2, 0.14, 0.17), (0, y, z), timber, bevel=0.025, cuts=18)
    for x in (-W / 2 - 0.03, W / 2 + 0.03):
        for y in (-D / 2, 0, D / 2):
            b.box((0.12, 0.19, H), (x, y, H / 2 + 0.55), timber, bevel=0.025, cuts=6)
        for z in (0.66, 2.15, H + 0.48):
            b.box((0.14, D + 0.2, 0.17), (x, 0, z), timber, bevel=0.025, cuts=12)

    def window(x, y, z, w=0.95, h=1.0, flowers=True):
        s = -1 if y < 0 else 1
        glass.box((w, 0.05, h), (x, y + s * 0.07, z), 0xFFCB6B, bevel=0.0, jitter=0.0)
        for dx, sx, sz in ((0, w + 0.22, 0.12), ):
            b.box((sx, 0.18, sz), (x, y + s * 0.1, z + h / 2 + 0.04), timber)
            b.box((sx + 0.1, 0.26, sz), (x, y + s * 0.12, z - h / 2 - 0.04), timber)
        for dx in (-w / 2 - 0.04, 0, w / 2 + 0.04):
            b.box((0.09 if dx else 0.05, 0.12, h + 0.1), (x + dx, y + s * 0.11, z), timber, bevel=0.012)
        b.box((w, 0.12, 0.05), (x, y + s * 0.11, z), timber, bevel=0.012)
        for dx in (-1, 1):
            b.box((0.34, 0.07, h + 0.05), (x + dx * (w / 2 + 0.25), y + s * 0.1, z), 0x4E8A84, rot=(0, 0, -dx * s * 0.25), bevel=0.015, cuts=3)
        if flowers:
            b.box((w + 0.2, 0.3, 0.22), (x, y + s * 0.25, z - h / 2 - 0.22), 0x8A5A3E)

    front = -D / 2
    window(-2.25, front, 1.45)
    window(2.25, front, 1.45)
    window(-2.25, front, 2.85, 0.8, 0.7, False)
    window(0, front, 2.85, 0.8, 0.7, False)
    window(2.25, front, 2.85, 0.8, 0.7, False)
    for i in range(6):  # plank door
        b.box((0.18, 0.1, 1.75), (-0.46 + i * 0.185, front - 0.06, 1.38), rng.choice([0x8E5F42, 0x9C6B4A]), bevel=0.02, cuts=5, jitter=0.12)
    b.box((1.45, 0.2, 0.16), (0, front - 0.08, 2.34), timber)
    b.rock(0.06, (0.35, front - 0.14, 1.35), 0xE0B04A, squash=1, detail=2, rough=0.0)
    b.box((1.5, 0.65, 0.18), (0, front - 0.45, 0.36), stone, bevel=0.06, wobble=0.02, cuts=2)
    # steep shingled roof with a soft sag and flared eaves
    rise, over = 2.6, 0.55
    half = D / 2 + over
    base = H + 0.5
    for s in (-1, 1):
        rows = 17
        for row in range(rows):
            t = (row + 0.5) / rows
            y = s * half * (1 - t)
            z = base - 0.12 + rise * (0.72 * t + 0.28 * t * t)
            slope = math.atan2(rise * (0.72 + 0.56 * t), half)
            x = -W / 2 - over + (row % 2) * 0.17
            while x < W / 2 + over:
                w = rng.uniform(0.28, 0.42)
                sag = -0.14 * math.sin(math.pi * (x + W / 2 + over) / (W + 2 * over))
                b.box((w * 0.94, half / rows * 1.75, 0.07), (x + w / 2, y, z + sag + rng.uniform(-0.012, 0.012)),
                      rng.choice([tile, tile, 0xB24C3A, 0xD26C48]), rot=(-s * slope * 0.93, 0, rng.uniform(-0.03, 0.03)), bevel=0.022, jitter=0.1, mottling=0.12)
                x += w
    b.tube([(-W / 2 - over + (W + 2 * over) * i / 8, 0, base + rise - 0.04 - 0.14 * math.sin(math.pi * i / 8)) for i in range(9)], 0.13, 0.13, 0x8E3F35, sides=8, seg=28)
    for sx in (-1, 1):  # gables
        for k in range(11):  # kept inside the flared roof line
            t = k / 12.6
            z = base + t * rise * 0.82
            wide = D * (1 - t) * 0.84
            b.box((0.2, wide, rise * 0.82 / 12.6 + 0.02), (sx * (W / 2 - 0.08), 0, z + 0.06), plaster, bevel=0.0, cuts=3, jitter=0.0)
        for s in (-1, 1):
            b.tube([(sx * (W / 2 + over - 0.06), s * half, base - 0.22), (sx * (W / 2 + over - 0.06), s * half * 0.52, base + rise * 0.36), (sx * (W / 2 + over - 0.06), 0, base + rise)],
                   0.09, 0.09, timber, sides=6, seg=14)
    for row in range(13):  # chimney
        for dx, dy, rz in ((-0.34, 0, math.pi / 2), (0.34, 0, math.pi / 2), (0, -0.34, 0), (0, 0.34, 0)):
            b.box((0.72, 0.2, 0.25), (1.9 + dx, 0.6 + dy, base + 0.3 + row * 0.24), rng.choice([stone, 0x99909A, 0xBFB1A2]), rot=(0, 0, rz), bevel=0.05, wobble=0.012, mottling=0.2)
    b.box((1.05, 1.05, 0.14), (1.9, 0.6, base + 3.44), 0x8A808C, bevel=0.05)
    return b.object("cottage"), glass.object("cottage_glass")


def rocks():
    out = []
    for i in range(4):
        b = Builder()
        b.rock(1.0, (0, 0, 0), [0xAFA49E, 0x9E979E, 0xBBAE9F, 0xA59A9C][i], squash=0.62 + i * 0.06, detail=4, rough=0.42, facets=9, mottling=0.22)
        out.append(b.object(f"rock_{i}"))
    return out


def tree(name, seed, height, spread, trunk, color, limbs, clump):
    """Returns the trunk object and the canopy clumps [x, y, z, radius] in Blender space."""
    r = random.Random(seed)
    b = Builder()
    lean = r.choice((-1, 1)) * r.uniform(0.05, 0.13) * height
    knee = Vector((-lean * 0.25, r.uniform(-0.15, 0.15), height * 0.2))
    fork = Vector((lean * 0.45, r.uniform(-0.2, 0.2), height * 0.43))
    # S-bent trunk with a spreading foot
    b.tube([(0, 0, -0.3), knee, fork], trunk, trunk * 0.6, color, sides=22, seg=40, gnarl=0.13, mottling=0.3, flare=True)
    for i in range(5):
        a = i / 5 * math.tau + r.uniform(-0.4, 0.4)
        out = Vector((math.cos(a), math.sin(a), 0)) * trunk * r.uniform(1.8, 2.6)
        b.tube([Vector((0, 0, trunk * 1.3)), out * 0.55 + Vector((0, 0, 0.1)), out - Vector((0, 0, 0.18))], trunk * 0.5, trunk * 0.07, color, sides=10, seg=12, mottling=0.3)

    clumps = []   # leaf pads: x, y, z, radius, then the mass they belong to: x, y, z, radius
    airy = name.startswith("tree_blossom")
    squash = 0.55 if airy else 0.72

    def limb(start, end, r0, lift):
        mid = start.lerp(end, 0.5) + Vector((r.uniform(-0.35, 0.35), r.uniform(-0.35, 0.35), lift))
        b.tube([start, mid, end], r0, r0 * 0.22, color, sides=9, seg=14, gnarl=0.1, mottling=0.3)
        return mid

    def mass(centre, size, hub, pads):
        """A billow of leaf pads, domed above and flat below, each on its own twig."""
        clumps.append([centre.x, centre.y, centre.z, size * 0.6, centre.x, centre.y, centre.z, size])
        turn = r.uniform(0, 6.3)
        for i in range(pads):
            z = 0.88 - 1.12 * (i + 0.5) / pads                       # mostly over the upper half
            a = turn + i * 2.39996
            flat = math.sqrt(max(0.0, 1 - z * z))
            reach = size * (r.uniform(0.85, 1.12) if airy else r.uniform(0.74, 0.98))
            at = centre + Vector((math.cos(a) * flat * reach, math.sin(a) * flat * reach, z * reach * squash))
            limb(hub.lerp(centre, r.uniform(0.2, 0.7)), at, trunk * 0.075, 0.08)
            clumps.append([at.x, at.y, at.z, size * r.uniform(0.38, 0.54), centre.x, centre.y, centre.z, size])

    # scaffold limbs, each carrying one billow of leaves
    for i in range(limbs):
        a = i / limbs * math.tau + r.uniform(-0.25, 0.25) + 0.4
        reach = spread * r.uniform(0.82, 1.08)
        end = Vector((fork.x + math.cos(a) * reach, math.sin(a) * reach * 0.85, height * r.uniform(0.60, 0.80)))
        mid = limb(fork - Vector((0, 0, trunk * 0.5)), end, trunk * 0.45, height * 0.1)
        mass(end + Vector((0, 0, clump * 0.35)), clump * r.uniform(1.12, 1.35), mid, 8)
    crown = Vector((fork.x + lean * 0.25, 0, height * 0.93))
    mid = limb(fork - Vector((0, 0, trunk * 0.5)), crown, trunk * 0.5, 0.1)
    mass(crown + Vector((0, 0, clump * 0.2)), clump * 1.6, mid, 12)
    return b.object(name), clumps


def paper_lantern(b, g, x, y, z, r, h, color=0xFFC46B, ribs=9):
    """A ribbed paper lantern about (x, y, z): paper on g (it glows), lacquered caps and a tassel on b."""
    mouth, steps = 0.5, ribs * 4
    profile = []
    for i in range(steps + 1):
        u = i / steps * 2 - 1
        fat = mouth + (1 - mouth) * (1 - abs(u) ** 2.6)
        pinch = abs(math.cos(i / 4 * math.pi)) ** 6   # drawn in at every hoop
        profile.append((r * fat * (1 - 0.045 * pinch), u * h / 2))

    def tint(rad, zz):
        u = abs(zz / (h / 2))
        k = (zz / h + 0.5) * ribs
        hoop = abs(math.cos(k * math.pi)) ** 10
        d = 1 - 0.30 * u ** 2.2 - 0.20 * hoop
        return (min(1.0, d * 1.06), d * (1 - 0.14 * u - 0.10 * hoop), d * (1 - 0.30 * u - 0.16 * hoop))
    g.lathe((x, y, z), profile, color, sides=30, tint=tint, jitter=0.0, mottling=0.03)
    m = r * mouth
    for s in (-1, 1):
        zz = z + s * h / 2
        b.lathe((x, y, zz), [(0.0, -0.10 * r), (m * 1.10, -0.10 * r), (m * 1.16, 0.0), (m * 1.10, 0.14 * r), (0.0, 0.14 * r)], 0x3A2A2E, sides=24)
        b.lathe((x, y, zz + (0.02 if s > 0 else 0.02) * r), [(m * 1.165, -0.03 * r), (m * 1.19, 0.0), (m * 1.165, 0.03 * r)], 0xD9A441, sides=24)
    b.tube([(x, y, z + h / 2), (x, y, z + h / 2 + 0.1 * h), (x, y, z + h / 2 + 0.2 * h)], r * 0.05, r * 0.05, 0x3A2A2E, sides=6, seg=3, gnarl=0.0)
    b.lathe((x, y, z - h / 2 - r * 0.9), [(0.0, 0.0), (r * 0.17, 0.02 * r), (r * 0.10, r * 0.5), (r * 0.05, r * 0.62), (r * 0.09, r * 0.7), (r * 0.02, r * 0.82)], 0xC4513C, sides=12, kind=PLAIN)


def lantern():
    b, glow = Builder(), Builder()
    b.tube([(0, 0, -0.2), (0.02, 0, 0.9), (0, 0, 1.78)], 0.085, 0.06, 0x7C5140, sides=12, seg=10, gnarl=0.03)
    b.lathe((0, 0, 1.78), [(0.0, -0.02), (0.085, -0.02), (0.085, 0.03), (0.0, 0.07)], 0x7C5140, sides=14)
    b.tube([(-0.06, 0, 1.5), (0.16, 0, 1.68), (0.5, 0, 1.72)], 0.034, 0.03, 0x7C5140, sides=8, seg=10, gnarl=0.02)
    paper_lantern(b, glow, 0.46, 0, 1.4, 0.17, 0.44)
    return b.object("lantern"), glow.object("lantern_glow")


def fence():
    b = Builder()
    for i in range(4):
        x = i * 0.95 - 1.43
        b.box((0.13, 0.13, 0.95), (x, 0, 0.4), rng.choice([0x8E664A, 0x9C7454]), rot=(rng.uniform(-0.06, 0.06), rng.uniform(-0.06, 0.06), rng.uniform(-0.2, 0.2)), bevel=0.03, wobble=0.012, cuts=3, mottling=0.2)
    for z in (0.34, 0.68):
        b.tube([(-1.55, 0.06, z), (-0.45, 0.08, z + 0.03), (0.5, 0.06, z - 0.02), (1.55, 0.07, z)], 0.04, 0.04, 0xA57C58, sides=6, seg=14)
    return b.object("fence")


objects = [bridge(), *cottage(), *rocks()]
anchors = {}
for name, args in {
    "tree_blossom_a": (3, 6.2, 2.8, 0.34, 0x6B4A45, 4, 1.05),
    "tree_blossom_b": (11, 5.0, 2.3, 0.26, 0x735049, 4, 0.85),
    "tree_broad": (5, 11.0, 4.7, 0.95, 0x77543F, 5, 1.8),
}.items():
    ob, clumps = tree(name, *args)
    objects.append(ob)
    anchors[name] = [[round(v, 3) for v in (x, z, -y, r, mx, mz, -my, mr)] for x, y, z, r, mx, my, mz, mr in clumps]  # glTF is Y-up
objects += [*lantern(), fence()]
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import places, creatures, birds
objects += places.build(Builder, rng, paper_lantern)
objects += creatures.build(Builder, rng)
feathered = birds.build()
objects += feathered
objects += places.race(Builder, rng)

# occlusion bake: assets spread far apart so they do not shade each other; glow parts hide from rays
scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = 48
scene.world = bpy.data.worlds.new("w")
scene.world.light_settings.distance = 1.4
mat = bpy.data.materials.new("paint")
groups = {"cottage_glass": "cottage", **{f"{n}_glow": n for n in ("lantern", "mill", "stall", "jetty", "skylantern", "toro")}, "chime_glass": "chime", **{ob.name: ob.name for ob in feathered}}
slots = {}
for ob in objects:
    base = groups.get(ob.name, ob.name)
    slots.setdefault(base, len(slots))
    ob.location = (slots[base] * 40, 0, 0)
    ob.data.materials.append(mat)
for ob in objects:
    if ob.name in groups:
        continue
    me = ob.data
    ao = me.color_attributes.new("AO", "FLOAT_COLOR", "CORNER")
    me.color_attributes.active_color = ao
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.bake(type="AO", target="VERTEX_COLORS")
    a = [0.0] * (len(me.loops) * 4)
    c = [0.0] * (len(me.loops) * 4)
    me.color_attributes["AO"].data.foreach_get("color", a)
    me.color_attributes["Col"].data.foreach_get("color", c)
    for i in range(0, len(c), 4):
        k = a[i]
        c[i] *= 0.50 + 0.50 * k
        c[i + 1] *= 0.48 + 0.52 * k
        c[i + 2] *= 0.60 + 0.40 * k  # occlusion turns cool, not black
    me.color_attributes["Col"].data.foreach_set("color", c)
    me.color_attributes.remove(me.color_attributes["AO"])
    me.color_attributes.active_color = me.color_attributes["Col"]
    print("baked", ob.name, len(me.polygons))
for ob in objects:
    ob.location = (0, 0, 0)

# the exporter only writes vertex colours a material actually reads
nodes = mat.node_tree.nodes
paint = nodes.new("ShaderNodeVertexColor")
paint.layer_name = "Col"
bsdf = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
mat.node_tree.links.new(paint.outputs["Color"], bsdf.inputs["Base Color"])

bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, "world.glb"), export_format="GLB", export_vertex_color="MATERIAL",
                          export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6,
                          export_draco_position_quantization=14, export_draco_normal_quantization=10, export_draco_color_quantization=10,
                          export_all_vertex_colors=False, export_materials="EXPORT", export_texcoords=True, export_draco_texcoord_quantization=14, export_yup=True)
json.dump(anchors, open(os.path.join(OUT, "anchors.json"), "w"))
print("tris", sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in objects))
