"""What lives and moves in the valley: the ducks (each one smooth skin), the storybook, the mill's picture frames and
shutters, pinwheels. Everything faces -Y. The fox has its own file, fox.py; the koi are made in world/src/fish.js."""
import bmesh
import bpy
import math
from mathutils import Vector, Matrix, noise

INK = 0x3E2830
RED, GOLD, PAPER, PINK = 0xD2492F, 0xF2B632, 0xFFF4DF, 0xF08AA0


def rgb(h):
    return ((h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255)


def flesh(name, limbs, paint, voxel=0.018, soften=10, tris=12000):
    """One smooth skin over many swellings. limbs: lists of (x, y, z, r) swept with balls, with an optional
    (sx, sy, sz) squash as the last item. paint(point) gives the colour of the skin there."""
    bm = bmesh.new()
    for limb in limbs:
        squash = limb[-1] if len(limb[-1]) == 3 else (1, 1, 1)
        pts = [p for p in limb if len(p) == 4]
        balls = [pts[0]]
        for a, c in zip(pts, pts[1:]):
            n = max(1, int((Vector(c[:3]) - Vector(a[:3])).length / (0.22 * max(0.02, min(a[3], c[3])))))
            balls += [tuple(a[k] + (c[k] - a[k]) * i / n for k in range(4)) for i in range(1, n + 1)]
        for x, y, z, r in balls:
            bmesh.ops.create_icosphere(bm, subdivisions=3 if r > 0.1 else 2, radius=r,
                                       matrix=Matrix.Translation((x, y, z)) @ Matrix.Diagonal((*squash, 1)))
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    m = ob.modifiers.new("skin", "REMESH")
    m.mode, m.voxel_size = "VOXEL", voxel
    m = ob.modifiers.new("soft", "SMOOTH")
    m.factor, m.iterations = 0.5, soften
    m = ob.modifiers.new("fewer", "DECIMATE")
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    m.ratio = 1.0
    full = sum(len(p.vertices) - 2 for p in ob.evaluated_get(dg).data.polygons)
    m.ratio = min(1.0, tris / max(1, full))
    dg = bpy.context.evaluated_depsgraph_get()
    done = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    ob.modifiers.clear()
    ob.data = done
    for p in done.polygons:
        p.use_smooth = True
    col = done.color_attributes.new("Col", "FLOAT_COLOR", "CORNER")
    tint = []
    for v in done.vertices:
        c = rgb(paint(v.co))
        k = 1 + noise.noise(v.co * 5) * 0.07 + noise.noise(v.co * 19) * 0.05
        tint.append((min(1, c[0] * k), min(1, c[1] * k), min(1, c[2] * k), 1))
    for loop in done.loops:
        col.data[loop.index].color = tint[loop.vertex_index]
    done.color_attributes.active_color_index = 0
    done.name = name
    return ob


def build(Builder, rng):
    out = []

    # ---------------- ducks ----------------
    def duck(name, size, body, wing, beak, head):
        skin = [[(0, 0.18, 0.10, 0.10), (0, 0.0, 0.10, 0.17), (0, -0.14, 0.13, 0.13), (0, -0.21, 0.26, 0.065), (0, -0.23, 0.36, 0.09), (1, 1, 0.95)],
                [(0, 0.20, 0.14, 0.07), (0, 0.33, 0.24, 0.02)],
                [(0.13, 0.10, 0.17, 0.085), (0.15, 0.02, 0.17, 0.10), (0.1, 0.24, 0.2, 0.03), (0.6, 1, 0.8)],
                [(-0.13, 0.10, 0.17, 0.085), (-0.15, 0.02, 0.17, 0.10), (-0.1, 0.24, 0.2, 0.03), (0.6, 1, 0.8)]]
        skin[2] = [(0.125, -0.02, 0.17, 0.09), (0.125, 0.12, 0.18, 0.07), (0.1, 0.25, 0.22, 0.025)]
        skin[3] = [(-x, y, z, r) for x, y, z, r in skin[2]]
        ob = flesh(name, skin, lambda p: head if p.y < -0.13 and p.z > 0.26 else wing if abs(p.x) > 0.13 and p.z > 0.12 else body, voxel=0.014, soften=6, tris=2600)
        face = Builder()
        face.tube([(0, -0.29, 0.35), (0, -0.35, 0.34), (0, -0.40, 0.335)], 0.035, 0.026, beak, sides=8, seg=5, gnarl=0.0)
        for s in (-1, 1):
            ball(face, (0.014, 0.014, 0.018), (s * 0.072, -0.272, 0.385), INK)
        part = face.object(name + "_face")
        return join(name, [ob, part], size)

    out.append(duck("duck", 1.0, 0xFFFBF0, 0xF1E4D0, 0xF59A2E, 0xFFFBF0))
    out.append(duck("duckling", 0.5, 0xFBD65A, 0xEFBE45, 0xF08A2E, 0xFBD65A))

    # ---------------- the storybook ----------------
    # its covers and two fat blocks of pages, open flat, spine along Y, upper faces at z = 0
    b = Builder()
    for s in (-1, 1):
        b.box((1.5, 1.66, 0.05), (s * 0.76, 0, -0.19), RED, bevel=0.018, cuts=6)
        for k in range(5):
            b.box((1.4 - 0.012 * k, 1.54, 0.026), (s * (0.715 - 0.006 * k), 0, -0.15 + k * 0.03), 0xF0DDB6 if k % 2 else 0xFBEFD3, bevel=0.006)
        for y in (-0.74, 0.74):
            b.box((0.2, 0.2, 0.06), (s * 1.42, y, -0.19), GOLD, bevel=0.02)
    b.box((0.14, 1.66, 0.06), (0, 0, -0.21), 0x93382F, bevel=0.02, cuts=5)
    b.box((0.05, 0.5, 0.008), (0.5, -0.98, -0.13), GOLD, bevel=0.0, cuts=4)
    out.append(b.object("book"))

    # ---------------- small moving things ----------------
    b = Builder()   # a picture frame that hangs on the mill wheel; origin at the pin it swings from
    for x in (-0.3, 0.3):
        bar(b, (0, 0), (x, -0.17), 0.02, 0x3B2A2E, 0.0)
    ball(b, (0.045, 0.06, 0.045), (0, 0, 0), GOLD)
    for s in (-1, 1):
        b.box((1.02, 0.07, 0.06), (0, 0, -0.455 + s * 0.28), 0xE0B068, bevel=0.016, cuts=4)
        b.box((0.06, 0.07, 0.62), (s * 0.48, 0, -0.455), 0xE0B068, bevel=0.016, cuts=3)
    b.box((0.94, 0.02, 0.54), (0, 0.02, -0.455), 0x6E4535, bevel=0.0)
    out.append(b.object("frame"))

    b = Builder()   # a shutter leaf, hinged on its left edge
    for i in range(5):
        b.box((0.222, 0.06, 2.5), (0.118 + i * 0.235, 0, 0), rng.choice([0x3F8F88, 0x3A857E]), bevel=0.018, cuts=5, jitter=0.1, mottling=0.14)
    for z in (-0.95, 0.95):
        b.box((1.16, 0.04, 0.13), (0.59, -0.045, z), 0x2F6F69, bevel=0.012)
    plate(b, [(0.59, 0.2), (0.75, 0.0), (0.59, -0.2), (0.43, 0.0)], GOLD, -0.06)
    out.append(b.object("shutter"))

    b = Builder()   # a pinwheel: four folded sails, turning about Y
    for k in range(4):
        c = (RED, GOLD, 0x4E9BD0, PINK)[k]
        a = k / 4 * math.tau
        def turn(x, z):
            return (x * math.cos(a) - z * math.sin(a), x * math.sin(a) + z * math.cos(a))
        plate(b, [turn(0, 0), turn(0.26, 0.0), turn(0.25, 0.14), turn(0.11, 0.12)], c, -0.02, t=0.006)
        plate(b, [turn(0, 0), turn(0.11, 0.12), turn(0.25, 0.14)], PAPER, -0.03, t=0.006)
    ball(b, (0.025, 0.02, 0.025), (0, -0.045, 0), PAPER)
    out.append(b.object("pinwheel"))

    return out


# ---------------- shapes ----------------
layer = 0


def ball(b, r, loc, color, **kw):
    m = bmesh.new()
    bmesh.ops.create_icosphere(m, subdivisions=2 if max(r) < 0.06 else 3, radius=1)
    bmesh.ops.scale(m, vec=r, verts=m.verts)
    m.verts.index_update()
    b.take(m, color, Matrix.Translation(loc), smooth=True, **kw)


def plate(b, pts, color, y=0.0, t=0.016, side=False):
    """A flat shape in the XZ plane (or YZ for fins), cut from card."""
    global layer
    layer = (layer + 1) % 9
    y -= layer * 0.0011   # shapes cut at one depth would flicker where they overlap
    area = sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(pts, pts[1:] + pts[:1]))
    if area < 0:
        pts = pts[::-1]
    m = bmesh.new()
    front = [m.verts.new((0, x, z) if side else (x, y - t / 2, z)) for x, z in pts]
    back = [m.verts.new((t / 2, x, z) if side else (x, y + t / 2, z)) for x, z in pts]
    m.faces.new(front)
    m.faces.new(back[::-1])
    n = len(pts)
    for i in range(n):
        m.faces.new((front[i], back[i], back[(i + 1) % n], front[(i + 1) % n]))
    m.verts.index_update()
    b.take(m, color, jitter=0.02, mottling=0.05)


def bar(b, p, q, w, color, y=0.0):
    d = Vector((q[0] - p[0], q[1] - p[1]))
    n = Vector((-d.y, d.x)).normalized() * w / 2
    plate(b, [(p[0] - n.x, p[1] - n.y), (q[0] - n.x, q[1] - n.y), (q[0] + n.x, q[1] + n.y), (p[0] + n.x, p[1] + n.y)], color, y)


def join(name, obs, size):
    """Several painted objects made one, scaled about the origin."""
    bm = bmesh.new()
    for ob in obs:
        bm.from_mesh(ob.data)
    bmesh.ops.scale(bm, vec=(size,) * 3, verts=bm.verts)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for ob in obs:
        bpy.data.objects.remove(ob)
    me.color_attributes.active_color_index = 0
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob
