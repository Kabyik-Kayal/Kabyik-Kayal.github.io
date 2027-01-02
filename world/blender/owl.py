"""The owl that fetches the letters: a body in flight, its feet hanging, and one open wing (right side; the page mirrors it).
It faces -Y. As in birds.py the vertex colours are a plan, not paint; world/src/owl.js paints it. It has a file of its own,
so the rest need not be baked again. Run: blender -b --factory-startup -P owl.py"""
import math
import os
import sys
import bpy
from mathutils import Vector

sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from birds import Plan, skin, open_wing, BEAK, LEG, EYE, GLINT, TAIL

for ob in list(bpy.data.objects):
    bpy.data.objects.remove(ob)

HEAD = Vector((0, -0.335, 0.115))
b = Plan()
limbs = [
    [(0, 0.34, 0.0, 0.07), (0, 0.18, 0.0, 0.150), (0, 0.0, 0.01, 0.200), (0, -0.16, 0.035, 0.198)],
    [(0, -0.16, 0.05, 0.185), (*HEAD, 0.205)],
]
for s in (-1, 1):
    limbs.append([(s * 0.085, -0.40, 0.105, 0.150), (s * 0.080, -0.33, 0.11, 0.165)])   # the two halves of its broad face
    limbs.append([(s * 0.120, -0.33, 0.255, 0.060), (s * 0.150, -0.30, 0.325, 0.034), (s * 0.172, -0.27, 0.390, 0.012)])   # ear tufts
    limbs.append([(s * 0.085, 0.07, -0.110, 0.088), (s * 0.085, 0.03, -0.215, 0.058), (s * 0.080, 0.01, -0.300, 0.034)])   # feathered legs
skin(b, limbs, 0.0115, 5200)
for dz, size in ((0.0, 1.0), (-0.018, 0.7)):   # a small hooked bill set deep between the eyes
    b.tube([(0, -0.520, 0.118 + dz), (0, -0.560, 0.105 + dz), (0, -0.578, 0.072 + dz), (0, -0.566, 0.040 + dz * 0.5)], [0.034 * size, 0.029 * size, 0.019 * size, 0.003], BEAK, sides=8)
for s in (-1, 1):
    out = Vector((s * 0.36, -0.91, 0.16)).normalized()
    at = Vector((s * 0.085, -0.40, 0.105)) + out * 0.118
    b.ball((0.056, 0.056, 0.059), at, EYE, 12, 18)
    b.ball((0.014, 0.014, 0.014), at + Vector((s * 0.004 - 0.018, -0.049, 0.026)), GLINT, 6, 9)
    foot = Vector((s * 0.080, 0.005, -0.325))
    b.tube([(s * 0.080, 0.01, -0.28), foot], [0.030, 0.026], LEG, sides=8)
    for a, l in ((-0.50, 0.105), (0, 0.115), (0.50, 0.105), (math.pi, 0.095)):   # four toes closed round what it carries
        d = Vector((math.sin(a), -math.cos(a), 0))
        b.tube([foot, foot + d * l * 0.62 + Vector((0, 0, -0.012)), foot + d * l * 0.92 + Vector((0, 0, -0.062)), foot + d * l * 0.70 + Vector((0, 0, -0.112))], [0.021, 0.018, 0.013, 0.003], LEG, sides=6)
for k in (-4, -3, -2, -1, 4, 3, 2, 1, 0):
    a = k * 0.125
    b.feather((k * 0.018, 0.27, 0.020 - abs(k) * 0.005), (math.sin(a), math.cos(a), -0.05), (1, 0, 0), 0.40 - abs(k) * 0.012, 0.118, TAIL, sag=0.015, blunt=0.80, steps=7)
body = b.mesh("owl")
wing = open_wing("owl_wing", [(0, 0, 0), (0.24, 0.06, 0), (0.52, -0.07, 0), (0.76, -0.02, 0)], 9, 9, 0.40, 0.50, 0.150, steps=7)

mat = bpy.data.materials.new("plan")
mat.use_nodes = True
nodes = mat.node_tree.nodes
paint = nodes.new("ShaderNodeVertexColor")   # the exporter only writes vertex colours a material actually reads
paint.layer_name = "Col"
mat.node_tree.links.new(paint.outputs["Color"], next(n for n in nodes if n.type == "BSDF_PRINCIPLED").inputs["Base Color"])
for ob in (body, wing):
    ob.data.materials.append(mat)
    print(ob.name, sum(len(p.vertices) - 2 for p in ob.data.polygons), "triangles")

bpy.ops.export_scene.gltf(filepath=os.path.join(HERE, "..", "assets", "owl.glb"), export_format="GLB", export_vertex_color="MATERIAL",
                          export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6,
                          export_draco_position_quantization=12, export_draco_normal_quantization=9, export_draco_color_quantization=10,
                          export_all_vertex_colors=False, export_materials="EXPORT", export_yup=True)
