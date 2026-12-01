"""Convert a four-quadrant generated sheet into reproducible RGB8 game tiles."""
import argparse
from pathlib import Path

from PIL import Image
import numpy as np


def make_repeatable(data, width=24):
    """Crossfade opposing borders. The middle of each scanned swatch stays intact."""
    for axis in (0, 1):
        pixels = data.swapaxes(0, axis)
        for offset in range(width):
            weight = .5 * (1 - offset / width) ** 2
            lo, hi = pixels[offset].copy(), pixels[-offset-1].copy()
            pixels[offset] = lo * (1 - weight) + hi * weight
            pixels[-offset-1] = hi * (1 - weight) + lo * weight
    return data


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('image', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--set', choices=('roadside', 'trees-and-masonry'), default='roadside')
    args = parser.parse_args()
    image = Image.open(args.image).convert('RGB')
    w, h = image.size
    args.output.mkdir(parents=True, exist_ok=True)
    names = (('lime-plaster', 'meadow', 'packed-earth', 'vine-leaves')
             if args.set == 'roadside' else ('bark', 'canopy', 'sandstone', 'roof'))
    for index, name in enumerate(names):
        x, y = index % 2, index // 2
        # Trim the quadrant joins and any edge rounding from the generated sheet.
        tile = image.crop((x * w//2+12, y * h//2+12, (x+1)*w//2-12, (y+1)*h//2-12))
        data = np.array(tile.resize((256, 256), Image.Resampling.LANCZOS), dtype=np.float32)
        pixels = make_repeatable(data).round().astype(np.uint8)
        (args.output / f'{name}.rgb').write_bytes(pixels.tobytes())


if __name__ == '__main__':
    main()
