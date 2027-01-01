"""Small garden birds and the cranes that cross the sky. Each is a body, one open wing and one folded wing (right side; the
page mirrors them). Everything faces -Y. Vertex colours are not paint but a plan: red is the part (in tenths), green how
far across a feather, blue how far along it; world/src/birds.js paints each kind of bird from that and from where a spot lies."""
import math
import bmesh
import bpy
from mathutils import Vector, Matrix
from creatures import flesh

BODY, BEAK, LEG, EYE, GLINT, COVERT, FLIGHT, TAIL = range(8)


class Plan:
    def __init__(self):
        self.verts, self.faces, self.plan = [], [], []

    def add(self, verts, faces, part, plan=None):
        k = len(self.verts)
        self.verts += [tuple(v) for v in verts]
        self.faces += [tuple(k + i for i in f) for f in faces]
        self.plan += [(part / 10, *(plan[i] if plan else (0, 0)), 1) for i in range(len(verts))]

    def ball(self, r, at, part, rings=8, sides=12, turn=None):
        v, f = [], []
        m = turn or Matrix()
        for j in range(rings + 1):
            a = math.pi * j / rings
            for i in range(sides):
                t = math.tau * i / sides
                v.append(Vector(at) + m @ Vector((r[0] * math.sin(a) * math.cos(t), r[1] * math.cos(a), r[2] * math.sin(a) * math.sin(t))))
        for j in range(rings):
            for i in range(sides):
                n = (i + 1) % sides
                f.append((j * sides + i, j * sides + n, (j + 1) * sides + n, (j + 1) * sides + i))
        self.add(v, f, part, [(0, j / rings) for j in range(rings + 1) for _ in range(sides)])

    def tube(self, pts, rs, part, sides=6):
        v, f = [], []
        pts = [Vector(p) for p in pts]
        for i, p in enumerate(pts):
            d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
            s = d.cross(Vector((0.31, 0.17, 0.93))).normalized()
            u = s.cross(d)
            v += [p + (s * math.cos(k / sides * math.tau) + u * math.sin(k / sides * math.tau)) * rs[i] for k in range(sides)]
        for i in range(len(pts) - 1):
            for k in range(sides):
                n = (k + 1) % sides
                f.append((i * sides + k, i * sides + n, (i + 1) * sides + n, (i + 1) * sides + k))
        v.append(pts[-1])
        f += [((len(pts) - 1) * sides + k, (len(pts) - 1) * sides + (k + 1) % sides, len(v) - 1) for k in range(sides)]
        self.add(v, f, part, [(0, min(1, i // sides / max(1, len(pts) - 1))) for i in range(len(v))])

    def feather(self, root, along, across, length, width, part, sag=0.0, blunt=0.75, steps=6):
        """A vane: narrow at the quill, widest past the middle, rounded at its tip, roofed along the shaft."""
        root, along, across = Vector(root), Vector(along).normalized(), Vector(across)
        across = (across - along * across.dot(along)).normalized()
        up = across.cross(along)
        v, f, plan = [], [], []
        for i in range(steps + 1):
            u = i / steps
            w = width * (0.42 + 0.58 * min(1, u / 0.5)) * (math.sqrt(max(0, 1 - ((u - blunt) / (1 - blunt)) ** 2)) if u > blunt else 1)
            c = root + along * length * u - up * sag * u * u
            for s in (-1, 0, 1):
                v.append(c + across * s * w * 0.5 + up * (0.0 if s else width * 0.07))
                plan.append((abs(s), u))
        for i in range(steps):
            for k in (0, 1):
                a = i * 3 + k
                f.append((a, a + 1, a + 4, a + 3))
        self.add(v, f, part, plan)

    def mesh(self, name):
        me = bpy.data.meshes.new(name)
        me.from_pydata(self.verts, [], self.faces)
        col = me.color_attributes.new("Col", "FLOAT_COLOR", "CORNER")
        for loop in me.loops:
            col.data[loop.index].color = self.plan[loop.vertex_index]
        for p in me.polygons:
            p.use_smooth = True
        me.color_attributes.active_color_index = 0
        ob = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(ob)
        return ob


def skin(plan, limbs, voxel, tris):
    ob = flesh("tmp", limbs, lambda p: 0, voxel=voxel, soften=7, tris=tris)
    me = ob.data
    plan.add([v.co for v in me.vertices], [tuple(p.vertices) for p in me.polygons], BODY)
    bpy.data.objects.remove(ob)


def lerp(a, b, t):
    return Vector(a).lerp(Vector(b), t)


def open_wing(name, arm, secondaries, primaries, long_in, long_out, wide, steps=6):
    """arm: shoulder, elbow, wrist, fingertip, on the level (x out, y back). Flight feathers lie under two rows of coverts."""
    w = Plan()
    shoulder, elbow, wrist, tip = (Vector(p) for p in arm)
    n = secondaries + primaries
    def quill(k):   # where the k-th flight feather starts, which way it points and how long it is
        if k < secondaries:
            t = k / secondaries
            at = lerp(shoulder, elbow, t * 2) if t < 0.5 else lerp(elbow, wrist, t * 2 - 1)
            return at, Vector((0.10 + 0.14 * t, 1, 0)), long_in * (0.86 + 0.14 * t)
        t = (k - secondaries) / max(1, primaries - 1)
        a = math.radians(80 - 72 * t ** 1.05)
        return lerp(wrist, tip, t), Vector((math.cos(a), math.sin(a), 0)), long_in + (long_out - long_in) * min(1, t * 1.9) - long_out * 0.16 * max(0, t - 0.75) * 4 * 0.5
    for k in range(n):
        at, d, l = quill(k)
        w.feather(at + Vector((0, 0, -0.0035 * k * wide * 8)), d, (1, 0, 0) if k < secondaries else (d.y, -d.x, 0), l, wide * (1.25 if k < secondaries else 1.0), FLIGHT, sag=l * 0.06, steps=steps)
    for row, (part, size, lift) in enumerate(((0.56, 1.2, 0.012), (0.34, 1.1, 0.022))):
        m = n - 1
        for k in range(m):
            at, d, l = quill(k * (n - 1) / (m - 1))
            size_ = part * (long_in + 0.25 * (l - long_in))
            w.feather(at + Vector((0, -0.01, lift - 0.0008 * k)), d, (1, 0, 0) if k < secondaries else (d.y, -d.x, 0), size_, wide * size, COVERT, sag=size_ * 0.05, steps=3)
    thick = wide * 0.34
    w.tube([shoulder + Vector((-0.03, 0.02, 0)), shoulder, elbow, wrist, lerp(wrist, tip, 0.7), tip], [thick * 1.5, thick * 1.35, thick, thick * 0.8, thick * 0.45, thick * 0.2], COVERT, sides=7)
    return w.mesh(name)


def songbird():
    b = Plan()
    limbs = [
        [(0, 0.24, 0.345, 0.095), (0, 0.10, 0.385, 0.190), (0, -0.06, 0.455, 0.232), (0, -0.16, 0.56, 0.205)],   # a full egg, held up at the front
        [(0, -0.15, 0.56, 0.212), (0, -0.20, 0.66, 0.196), (0, -0.232, 0.755, 0.186)],                       # no neck to speak of
        [(0, 0.24, 0.345, 0.095), (0, 0.37, 0.33, 0.045)],
    ]
    for s in (-1, 1):
        limbs.append([(s * 0.060, -0.285, 0.735, 0.130), (s * 0.055, -0.23, 0.72, 0.145)])     # cheeks
        limbs.append([(s * 0.095, 0.02, 0.30, 0.085), (s * 0.098, 0.015, 0.19, 0.030)])       # feathered thighs
    skin(b, limbs, 0.0125, 2600)
    # a short straight bill, deeper than wide, both halves
    for dz, size in ((0.006, 1.0), (-0.016, 0.8)):
        b.tube([(0, -0.385, 0.734 + dz), (0, -0.43, 0.730 + dz), (0, -0.475, 0.723 + dz * 0.6), (0, -0.512, 0.714)], [0.034 * size, 0.026 * size, 0.014 * size, 0.003], BEAK, sides=8)
    for s in (-1, 1):
        out = Vector((s * 0.80, -0.56, 0.20)).normalized()
        at = Vector((0, -0.240, 0.748)) + out * 0.183
        b.ball((0.033, 0.033, 0.036), at, EYE, 8, 12)
        b.ball((0.0115, 0.0115, 0.0115), at + Vector((s * 0.016, -0.020, 0.020)), GLINT, 5, 8)
        # the shin, and three toes forward and one back
        foot = Vector((s * 0.098, -0.045, 0.012))
        b.tube([(s * 0.098, 0.015, 0.20), (s * 0.098, 0.030, 0.115), foot], [0.017, 0.012, 0.012], LEG)
        for a, l in ((-0.42, 0.085), (0, 0.098), (0.42, 0.085), (math.pi, 0.07)):
            d = Vector((math.sin(a), -math.cos(a), 0))
            b.tube([foot, foot + d * l * 0.55 + Vector((0, 0, 0.006)), foot + d * l - Vector((0, 0, 0.010))], [0.011, 0.009, 0.003], LEG, sides=5)
    for k in (-3, -2, -1, 3, 2, 1, 0):   # the tail: the middle feathers lie on top
        a = k * 0.055
        b.feather((k * 0.012, 0.30, 0.352 - abs(k) * 0.006), (math.sin(a), math.cos(a), -0.10), (1, 0, 0), 0.43 - abs(k) * 0.010, 0.072, TAIL, sag=0.012, blunt=0.84)
    body = b.mesh("bird")

    w = Plan()   # folded: shoulder feathers, two rows of coverts, then the long feathers stacked and running to the tail
    def side(u, v):   # a place on the flank: u 0 shoulder to 1 rump, v 0 upper edge to 1 lower
        y, z = -0.135 + u * 0.475, 0.612 - u * 0.250 - v * (0.245 - 0.14 * u)
        half = 0.236 - 0.155 * max(0, u - 0.18) ** 1.25 - 0.55 * max(0, 0.10 - u) ** 1.0 * 0.4
        return Vector((half * (1 - 0.75 * max(0, 0.55 - v) ** 2 - 0.25 * max(0, v - 0.6) ** 2) + 0.004, y, z))
    def lay(u, v, length, width, part, turn, lift, steps=5):
        p = side(u, v)
        q = side(min(1.0, u + 0.25), min(1, v + turn))
        along = (q - p).normalized()
        nrm = (side(u, min(1, v + 0.15)) - side(u, max(0, v - 0.15))).cross(side(u + 0.05, v) - side(u - 0.05, v)).normalized()
        if nrm.x < 0:
            nrm = -nrm
        w.feather(p + nrm * lift, along, nrm.cross(along), length, width, part, sag=-length * 0.02, steps=steps, blunt=0.8)
    for k in range(6):
        lay(0.38 + 0.02 * k, 0.86 - k * 0.135, 0.44 - k * 0.030, 0.078, FLIGHT, -0.10 - 0.02 * k, 0.010 + 0.0045 * k, 7)
    for k in range(6):
        lay(0.20, 0.92 - k * 0.15, 0.21, 0.088, COVERT, -0.04, 0.030 + 0.002 * k)
    for k in range(5):
        lay(0.03, 0.84 - k * 0.17, 0.18, 0.112, COVERT, 0.0, 0.042 + 0.002 * k)
    shut = w.mesh("bird_shut")
    wing = open_wing("bird_wing", [(0, 0, 0), (0.12, 0.045, 0), (0.25, -0.035, 0), (0.36, -0.01, 0)], 6, 8, 0.235, 0.33, 0.062)
    return [body, shut, wing]


def crane():
    b = Plan()
    skin(b, [[(0, 0.52, 0.01, 0.05), (0, 0.34, 0.0, 0.115), (0, 0.10, -0.02, 0.15), (0, -0.14, -0.01, 0.115), (0, -0.30, 0.02, 0.055), (0, -0.52, 0.05, 0.034), (0, -0.74, 0.055, 0.032), (0, -0.84, 0.06, 0.05)]], 0.013, 1500)
    b.tube([(0, -0.87, 0.06), (0, -0.96, 0.053), (0, -1.07, 0.042)], [0.026, 0.017, 0.003], BEAK)
    for s in (-1, 1):
        b.ball((0.009, 0.009, 0.010), (s * 0.040, -0.87, 0.072), EYE, 5, 8)
        b.tube([(s * 0.035, 0.48, -0.03), (s * 0.03, 0.78, -0.03), (s * 0.028, 1.06, -0.05), (s * 0.03, 1.16, -0.065)], [0.02, 0.011, 0.011, 0.004], LEG)
    for k in (-2, -1, 2, 1, 0):
        b.feather((k * 0.02, 0.42, 0.03), (k * 0.10, 1, -0.05), (1, 0, 0), 0.27, 0.10, TAIL)
    return [b.mesh("crane"), open_wing("crane_wing", [(0, 0, 0), (0.33, 0.07, 0), (0.70, -0.07, 0), (0.93, -0.01, 0)], 8, 8, 0.36, 0.48, 0.115, steps=4)]


def build():
    return songbird() + crane()
