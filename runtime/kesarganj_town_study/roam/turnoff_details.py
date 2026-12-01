"""Surface dressing: grounded meadow grass, wildflowers, mossy boulders, and flowering vines."""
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
            if mat.use_nodes and mat.node_tree:
                ps = mat.node_tree.nodes.get('Principled BSDF')
                if ps:
                    ps.inputs['Base Color'].default_value = (*color, 1)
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
    flowers = []
    boulders = []
    for a, b in zip(route, route[1:]):
        tangent = Vector((b[0] - a[0], b[1] - a[1], 0)).normalized()
        across = Vector((-tangent.y, tangent.x, 0))
        for side in (-1, 1):
            density = max(.22, .65 + .28 * math.sin(a[1] * .83 + side) + .18 * math.sin(a[1] * 2.77))
            for _ in range(round(rng.randint(6, 15) * density)):
                pos = Vector(a).lerp(Vector(b), rng.random()) + across * side * rng.uniform(2.75, 7.2)
                high = Vector((pos.x, pos.y, pos.z + 7))
                ground, *_ = terrain.ray_cast(high, (0, 0, -1), 12)
                if ground is None:
                    continue
                paved, *_ = pavement.ray_cast(high, (0, 0, -1), 12)
                wall, *_ = houses.ray_cast(high, (0, 0, -1), 12)
                if ((paved is not None and paved.z >= ground.z - .02)
                        or (wall is not None and wall.z > ground.z + .08)):
                    continue
                for _ in range(rng.randint(4, 7)):
                    theta = rng.uniform(0, math.tau)
                    lean = Vector((math.cos(theta), math.sin(theta), 0))
                    root = ground + lean * rng.uniform(.005, .09) - Vector((0, 0, .02))
                    height = rng.uniform(.07, .21)
                    edge = Vector((-lean.y, lean.x, 0)) * rng.uniform(.024, .042)
                    middle = root + lean * height * .34 + Vector((0, 0, height * .58))
                    tip = root + lean * height * .76 + Vector((0, 0, height))
                    color = rng.randrange(4)
                    grass.append(((root - edge, root + edge, middle + edge * .58, middle - edge * .58), color))
                    grass.append(((middle - edge * .58, middle + edge * .58, tip), color))
                # Scattered tiny meadow wildflowers (cream & golden)
                if rng.random() < .24:
                    fh = rng.uniform(.12, .22)
                    fc = ground + Vector((rng.uniform(-.12, .12), rng.uniform(-.12, .12), fh))
                    r = rng.uniform(.038, .068)
                    fmat = 0 if rng.random() < .72 else 1
                    flowers.append(((fc + Vector((-r, -r * .6, 0)), fc + Vector((r, -r * .6, 0)),
                                     fc + Vector((r, r * .6, .01)), fc + Vector((-r, r * .6, .01))), fmat))
            # Occasional mossy roadside boulder nestled into the verge
            if rng.random() < .16:
                pos = Vector(a).lerp(Vector(b), rng.random()) + across * side * rng.uniform(3.4, 6.2)
                high = Vector((pos.x, pos.y, pos.z + 7))
                ground, *_ = terrain.ray_cast(high, (0, 0, -1), 12)
                paved, *_ = pavement.ray_cast(high, (0, 0, -1), 12)
                wall, *_ = houses.ray_cast(high, (0, 0, -1), 12)
                if ground is not None and (paved is None or paved.z < ground.z - .04) and (wall is None or wall.z <= ground.z + .05):
                    rx, ry, rz = rng.uniform(.28, .55), rng.uniform(.24, .48), rng.uniform(.16, .34)
                    c = ground + Vector((0, 0, rz * .32))
                    pts = [
                        c + Vector((-rx, -ry * .7, -rz * .5)), c + Vector((rx, -ry * .7, -rz * .5)),
                        c + Vector((rx * .9, ry * .8, -rz * .5)), c + Vector((-rx * .9, ry * .8, -rz * .5)),
                        c + Vector((-rx * .55, -ry * .45, rz * .65)), c + Vector((rx * .5, -ry * .4, rz * .72)),
                        c + Vector((rx * .45, ry * .48, rz * .60)), c + Vector((-rx * .5, ry * .45, rz * .58)),
                    ]
                    bmat = rng.randrange(2)
                    for f in ((4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)):
                        boulders.append((tuple(pts[k] for k in f), bmat))

    mesh('Turnoff verge grass', ((.09, .18, .05), (.13, .25, .07), (.19, .33, .09), (.27, .40, .12)), grass)
    if flowers:
        mesh('Turnoff wildflowers', ((.96, .93, .82), (.96, .80, .34)), flowers)
    if boulders:
        mesh('Turnoff boulders', ((.36, .34, .29), (.28, .35, .24)), boulders)

    vines = []
    # Project leafy vines & pink/coral bougainvillea blossoms onto turnoff walls & terracotta wall
    for y in (154.3, 155.0, 156.2, 157.7, 158.3, 160.2, 161.4, 162.6, 164.2, 164.9, 165.6):
        upper, *_ = houses.ray_cast((47.5 if y < 160 else 47.9 if y < 163 else 46, y, 22), (0, 0, -1), 22)
        if upper is None:
            continue
        for strand in range(rng.randrange(3, 7)):
            z = upper.z - .10
            for i in range(rng.randrange(8, 26)):
                row = y + (strand - 2) * .17 + math.sin(i * .53 + y + strand) * .11
                hit, normal, *_ = houses.ray_cast((55, row, z), (-1, 0, 0), 14)
                if hit is not None and normal.x > .75:
                    leaf = hit + normal * .048
                    side = -1 if i % 2 else 1
                    tip = leaf + Vector((.038, side * rng.uniform(.10, .19), -.10))
                    edge = Vector((0, .048, side * .036))
                    mid = leaf.lerp(tip, .52) + normal * .036
                    mat_idx = 4 if (i < 5 and rng.random() < .35) else rng.randrange(4)
                    vines.append(((leaf, mid - edge, tip, mid + edge), mat_idx))
                z -= .084
    mesh('Turnoff wall vines', ((.06, .16, .05), (.11, .24, .07), (.17, .32, .09), (.26, .39, .13), (.88, .34, .32)), vines)
