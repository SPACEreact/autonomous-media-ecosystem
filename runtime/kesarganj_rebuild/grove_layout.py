"""Shared geometry and collision dimensions for the grove porch and low walls."""
import json
import math
from pathlib import Path
import sys

TREADS = [
    ((.12, y, .10 + (y - 10.60) * .22), (3.7, .47, .22 + (y - 10.60) * .44))
    for y in (10.65, 11.02, 11.36)
]
PLINTH = ((.12, 12.34, .30), (4.3, 2.45, .60))
WALL_WIDTH = .40
WALL_DEPTH = .46
SIDE_WALLS = [
    (side * (2.22 + math.cos(j * .55) * .13) + .10, 7.1 + j * .47)
    for side in (-1, 1) for j in range(7)
]

def fresh_contacts(spec):
    spec['supports'] = [
        {'x': x, 'z': -y, 'hx': w / 2, 'hz': d / 2, 'top': z + h / 2}
        for (x,y,z), (w,d,h) in (*TREADS, PLINTH)
    ]
    spec['colliders'] = [
        c for c in spec['colliders'] if c['name'] != 'Low garden wall'
    ] + [
        {'name': 'Low garden wall', 'x': x, 'z': -y,
         'hx': WALL_WIDTH / 2, 'hz': WALL_DEPTH / 2}
        for x,y in SIDE_WALLS
    ]
    return spec

if __name__ == '__main__':
    layout = Path(sys.argv[1])
    data = fresh_contacts(json.loads(layout.read_text()))
    layout.write_text(json.dumps(data, indent=2) + '\n')
