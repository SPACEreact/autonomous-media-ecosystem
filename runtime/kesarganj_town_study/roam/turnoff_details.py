"""Surface dressing attached to the existing turnoff road, grade and walls."""
import math
import random

import bpy
from mathutils import Vector


def dress(scene, terrain, pavement, houses, route, seed):
    rng = random.Random(seed)

    def mesh(name, palette, faces):
        data = bpy.data.meshes.new(name)
        for index, color in enumerate(palette):
            mat = bpy.data.materials.new(f'{name} {index}')
            mat.diffuse_color = (*color, 1)
            data.materials.append(mat)
        vertices, polys = [], []
        for points, material in faces:
            polys.append(tuple(range(len(vertices), len(vertices) + len(points))))
            vertices.extend(points)
        data.from_pydata(vertices, [], polys)
        for poly, (_, material) in zip(data.polygons, faces):
            poly.material_index = material
        scene.collection.objects.link(bpy.data.objects.new(name, data))

    grass = []
    for a, b in zip(route, route[1:]):
        tangent = Vector((b[0] - a[0], b[1] - a[1], 0)).normalized()
        across = Vector((-tangent.y, tangent.x, 0))
        for side in (-1, 1):
            density = max(.14, .57 + .32*math.sin(a[1]*.83+side) + .18*math.sin(a[1]*2.77))
            for _ in range(round(rng.randint(5, 15)*density)):
                pos = Vector(a).lerp(Vector(b), rng.random()) + across * side * rng.uniform(3.05, 6.45)
                high = Vector((pos.x, pos.y, pos.z + 7))
                ground, *_ = terrain.ray_cast(high, (0, 0, -1), 12)
                if ground is None:
                    continue
                paved, *_ = pavement.ray_cast(high, (0, 0, -1), 12)
                wall, *_ = houses.ray_cast(high, (0, 0, -1), 12)
                if ((paved is not None and paved.z >= ground.z - .03)
                        or (wall is not None and wall.z > ground.z + .08)):
                    continue
                for _ in range(rng.randint(3, 6)):
                    theta = rng.uniform(0, math.tau)
                    lean = Vector((math.cos(theta), math.sin(theta), 0))
                    root = ground + lean * rng.uniform(.005, .075)
                    height = rng.uniform(.065, .26)
                    edge = Vector((-lean.y, lean.x, 0)) * rng.uniform(.015, .028)
                    middle = root + lean * height * .26 + Vector((0, 0, height * .55))
                    tip = root + lean * height * .64 + Vector((0, 0, height))
                    color = rng.randrange(4)
                    grass.append(((root-edge, root+edge, middle+edge*.48, middle-edge*.48), color))
                    grass.append(((middle-edge*.48, middle+edge*.48, tip), color))
    mesh('Turnoff verge grass', ((.04,.10,.031),(.07,.16,.036),(.13,.22,.055),(.21,.29,.09)), grass)

    vines = []
    # Project each leaf back onto a real wall from the road side.
    for y in (154.3, 155.0, 156.2, 157.7, 158.3, 164.2, 164.9, 165.6):
        upper, *_ = houses.ray_cast((47.5 if y < 160 else 46, y, 22), (0, 0, -1), 22)
        if upper is None:
            continue
        for strand in range(rng.randrange(3, 7)):
            z = upper.z - .12
            for i in range(rng.randrange(7, 25)):
                row = y + (strand - 2) * .17 + math.sin(i*.53 + y+strand)*.11
                hit, normal, *_ = houses.ray_cast((55, row, z), (-1, 0, 0), 14)
                if hit is not None and normal.x > .75:
                    leaf = hit + normal * .045
                    side = -1 if i % 2 else 1
                    tip = leaf + Vector((.035, side*rng.uniform(.10,.19), -.10))
                    edge = Vector((0, .046, side*.035))
                    mid = leaf.lerp(tip, .52) + normal * .034
                    vines.append(((leaf, mid-edge, tip, mid+edge), rng.randrange(4)))
                z -= .084
    mesh('Turnoff wall vines', ((.04,.095,.028),(.07,.16,.038),(.12,.23,.057),(.23,.32,.11)), vines)
