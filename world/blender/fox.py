"""The fox's skin, in its standing pose, facing -Y. Only its shape is made here: coat, fur, eyes, claws and scarf are in
world/src/fox.js, whose BONES must match the numbers below. Writes assets/fox.bin: two counts, corners as 16-bit
steps of 1/20000 m (x, y up, z forward), then triangles. Run: blender -b --factory-startup -P fox.py"""
import bmesh
import bpy
import math
import os
import numpy as np
from mathutils import Matrix, Vector

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "fox.bin")
bpy.ops.wm.read_factory_settings(use_empty=True)
bm = bmesh.new()


def sweep(*pts, squash=(1, 1, 1), step=0.16):
    balls = [pts[0]]
    for a, c in zip(pts, pts[1:]):
        n = max(1, int((Vector(c[:3]) - Vector(a[:3])).length / (step * max(0.012, min(a[3], c[3])))))
        balls += [tuple(a[k] + (c[k] - a[k]) * i / n for k in range(4)) for i in range(1, n + 1)]
    for x, y, z, r in balls:
        bmesh.ops.create_icosphere(bm, subdivisions=3 if r > 0.06 else 2, radius=r, matrix=Matrix.Translation((x, y, z)) @ Matrix.Diagonal((*squash, 1)))


def ear(s):
    """a tall cupped leaf, open to the front and a little outward"""
    N, M = 18, 14
    base, tip = Vector((s * 0.142, -0.375, 1.045)), Vector((s * 0.232, -0.335, 1.455))
    up = (tip - base).normalized()
    front = Vector((s * 0.34, -1, 0.05)).normalized()
    side = up.cross(front).normalized()
    front = side.cross(up).normalized()
    grid = []
    for back in (0, 1):
        sheet = []
        for i in range(N + 1):
            v = i / N
            wide = 0.118 * (1 - v ** 2.1) ** 0.72 * (1 - 0.10 * (1 - v)) + 0.004
            row = []
            for j in range(M + 1):
                u = j / M * 2 - 1
                cup = (1 - u * u) * (0.062 * (1 - v) ** 0.55) + 0.016 * v * v
                thick = 0.011 * (1 - abs(u) ** 4) + 0.002
                p = base + up * ((tip - base).length * v) + side * (u * wide) - front * (cup + (thick if back else -thick)) + side * (-s * 0.02 * math.sin(v * math.pi))
                row.append(bm.verts.new(p))
            sheet.append(row)
        grid.append(sheet)
    a, b = grid
    for i in range(N):
        for j in range(M):
            bm.faces.new((a[i][j], a[i][j + 1], a[i + 1][j + 1], a[i + 1][j]))
            bm.faces.new((b[i][j], b[i + 1][j], b[i + 1][j + 1], b[i][j + 1]))
        for j, flip in ((0, 1), (M, 0)):
            q = (a[i][j], a[i + 1][j], b[i + 1][j], b[i][j])
            bm.faces.new(q[::-1] if flip else q)
    for i in (0, N):
        for j in range(M):
            bm.faces.new((a[i][j], b[i][j], b[i][j + 1], a[i][j + 1]))


# trunk: deep chest, soft waist, round haunches; the neck rises into the ruff
sweep((0, 0.31, 0.515, 0.150), (0, 0.14, 0.520, 0.160), (0, -0.04, 0.500, 0.166), (0, -0.17, 0.49, 0.176), (0, -0.25, 0.56, 0.145), (0, -0.33, 0.68, 0.118), (0, -0.39, 0.80, 0.120))
for s in (-1, 1):   # shoulder blades
    sweep((s * 0.075, -0.08, 0.545, 0.105), (s * 0.095, -0.17, 0.52, 0.112))
# skull: broad between the ears, flat on top, full in the cheeks
sweep((0, -0.385, 0.955, 0.205), (0, -0.455, 0.935, 0.190), squash=(1.10, 1.0, 0.90))
for s in (-1, 1):
    sweep((s * 0.115, -0.43, 0.885, 0.135), (s * 0.085, -0.525, 0.865, 0.105))
    sweep((s * 0.205, -0.385, 0.865, 0.070), (s * 0.255, -0.345, 0.845, 0.030))       # where the ruff stands out
    sweep((s * 0.070, -0.562, 1.012, 0.052), (s * 0.120, -0.505, 1.028, 0.058))       # brow
# muzzle: drops from the brow at a clear stop, then runs narrow and straight to the nose; the jaw lies under it
sweep((0, -0.540, 0.900, 0.110), (0, -0.622, 0.876, 0.080), (0, -0.703, 0.864, 0.061), (0, -0.764, 0.860, 0.044))
sweep((0, -0.530, 0.818, 0.086), (0, -0.630, 0.817, 0.054), (0, -0.712, 0.822, 0.034))
for s in (-1, 1):
    sweep((s * 0.033, -0.695, 0.850, 0.039), (s * 0.028, -0.740, 0.850, 0.034))       # whisker pads
    ear(s)
    # foreleg: shoulder, elbow, straight to the wrist, a small neat paw with four toes
    sweep((s * 0.100, -0.185, 0.47, 0.100), (s * 0.112, -0.178, 0.345, 0.075), (s * 0.113, -0.215, 0.215, 0.058), (s * 0.113, -0.232, 0.10, 0.053), (s * 0.113, -0.258, 0.056, 0.054))
    for k, (tx, ty) in enumerate(((-0.036, -0.292), (-0.013, -0.315), (0.013, -0.315), (0.036, -0.292))):
        sweep((s * 0.113 + tx * 0.8, ty + 0.05, 0.040, 0.030), (s * 0.113 + tx * 1.1, ty, 0.030, 0.026))
    # hind leg: full thigh, knee forward, hock back, long foot
    sweep((s * 0.108, 0.270, 0.470, 0.152), (s * 0.140, 0.200, 0.350, 0.112), (s * 0.135, 0.255, 0.245, 0.072), (s * 0.135, 0.302, 0.180, 0.052), (s * 0.135, 0.282, 0.090, 0.050), (s * 0.135, 0.235, 0.052, 0.052))
    for tx, ty in ((-0.034, 0.185), (-0.012, 0.164), (0.012, 0.164), (0.034, 0.185)):
        sweep((s * 0.135 + tx * 0.8, ty + 0.05, 0.040, 0.030), (s * 0.135 + tx * 1.1, ty, 0.029, 0.025))
# the brush under its fur
sweep((0, 0.40, 0.555, 0.055), (0, 0.55, 0.575, 0.068), (0, 0.70, 0.615, 0.098), (0, 0.85, 0.685, 0.118), (0, 1.00, 0.785, 0.112), (0, 1.13, 0.905, 0.074), (0, 1.22, 1.03, 0.018))

me = bpy.data.meshes.new("fox")
bm.to_mesh(me)
ob = bpy.data.objects.new("fox", me)
bpy.context.scene.collection.objects.link(ob)
m = ob.modifiers.new("skin", "REMESH")
m.mode, m.voxel_size = "VOXEL", 0.0095
m = ob.modifiers.new("soft", "SMOOTH")
m.factor, m.iterations = 0.5, 7
m = ob.modifiers.new("fewer", "DECIMATE")
m.ratio = 1.0
bpy.context.view_layer.update()
dg = bpy.context.evaluated_depsgraph_get()
full = sum(len(p.vertices) - 2 for p in ob.evaluated_get(dg).data.polygons)
m.ratio = min(1.0, 18000 / full)
done = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
done.calc_loop_triangles()
v = np.empty(len(done.vertices) * 3, np.float32)
done.vertices.foreach_get("co", v)
v = v.reshape(-1, 3)
t = np.empty(len(done.loop_triangles) * 3, np.int32)
done.loop_triangles.foreach_get("vertices", t)
p = np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1)
assert len(p) < 65536 and abs(p).max() < 1.6
with open(OUT, "wb") as f:
    f.write(np.array([len(p), len(t)], np.uint32).tobytes() + np.round(p * 20000).astype(np.int16).tobytes() + t.astype(np.uint16).tobytes())
print("fox", len(p), "corners", len(t) // 3, "triangles of", full, "box", p.min(0), p.max(0), os.path.getsize(OUT), "bytes")
