"""
Draws images/mesh.svg, the faint triangle mesh behind the text of the home and
publications pages (body.mesh-bg in css/style.css).

The mesh is a Delaunay triangulation of points scattered at random but kept
apart from one another (Poisson-disc sampling). The spacing drifts across the
tile, so some triangles are small and some large, and so does the strength of
the lines, so the mesh fades in and out instead of sitting on the page as an
even grid. Only the edges are drawn.

The SVG is a tile the page repeats, and it repeats without a seam. The points
are scattered on a torus - a point near the right edge keeps its distance from
points near the left edge - and the triangulation is taken of the points
together with copies of them shifted one tile in each direction, so near the
tile it is the triangulation of the endlessly repeated pattern. Every edge
that crosses the tile is drawn, including the parts that hang over its border,
which the SVG crops; the matching parts come in from the opposite border of
the next tile. The script checks that before it writes the file.

    python tools/make-mesh.py                  # rewrite images/mesh.svg
    python tools/make-mesh.py --seed 7         # a different scatter
    python tools/make-mesh.py --opacity 0.04 0.08 --stroke "#ffffff"

The constants below set the look; the options override them for a trial run.
"""

import argparse
import math
import random
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'images' / 'mesh.svg'

TILE = 960              # px; the pattern repeats every TILE pixels, both ways
SPACING = (48, 120)     # px; how close two points may be in the densest and
                        # the sparsest parts of the tile
STROKE = '#9fd2f7'      # a pale --blue-light
OPACITY = (0.03, 0.08)  # the lines' opacity where the mesh is faintest, strongest
STEPS = 4               # opacity steps between the two (one <path> each)
SEED = 2026


def wave_field(rng):
    """A smooth random field over the tile, valued 0..1, that repeats with it.

    A sum of sine waves whose frequencies are whole numbers of cycles per tile,
    so the field matches up across the tile's borders the way the mesh must."""
    waves = [(1, 0), (0, 1), (1, -2), (2, 1)]
    phases = [rng.uniform(0, 2 * math.pi) for _ in waves]

    def field(x, y):
        s = sum(math.sin(2 * math.pi * (a * x + b * y) / TILE + p) for (a, b), p in zip(waves, phases))
        return (s / len(waves) + 1) / 2

    return field


def scatter(rng, spacing):
    """Bridson's Poisson-disc sampling on the torus, with a spacing that varies."""
    lo, hi = SPACING
    radius = lambda p: lo + (hi - lo) * spacing(*p)

    def far_enough(c, rc, pts, rads):
        for q, rq in zip(pts, rads):
            dx = abs(c[0] - q[0])
            dy = abs(c[1] - q[1])
            dx, dy = min(dx, TILE - dx), min(dy, TILE - dy)
            need = (rc + rq) / 2
            if dx * dx + dy * dy < need * need:
                return False
        return True

    first = (rng.uniform(0, TILE), rng.uniform(0, TILE))
    pts, rads, active = [first], [radius(first)], [0]
    while active:
        i = rng.choice(active)
        (px, py), rp = pts[i], rads[i]
        for _ in range(30):
            angle = rng.uniform(0, 2 * math.pi)
            dist = rng.uniform(rp, 2 * rp)
            c = ((px + dist * math.cos(angle)) % TILE, (py + dist * math.sin(angle)) % TILE)
            rc = radius(c)
            if far_enough(c, rc, pts, rads):
                pts.append(c)
                rads.append(rc)
                active.append(len(pts) - 1)
                break
        else:
            active.remove(i)

    # Whole pixels keep the file small, and keep a point and its copy one tile
    # over exactly TILE apart.
    return sorted({(round(x) % TILE, round(y) % TILE) for x, y in pts})


def delaunay(points):
    """Bowyer-Watson. Returns the triangles as triples of indices into points."""
    xs = [p[0] for p in points]
    ys = [p[1] for p in points]
    cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
    span = 10 * max(max(xs) - min(xs), max(ys) - min(ys))
    n = len(points)
    pts = list(points) + [(cx - span, cy - span), (cx + span, cy - span), (cx, cy + span)]

    def circle(a, b, c):
        (ax, ay), (bx, by), (qx, qy) = pts[a], pts[b], pts[c]
        d = 2 * (ax * (by - qy) + bx * (qy - ay) + qx * (ay - by))
        a2, b2, q2 = ax * ax + ay * ay, bx * bx + by * by, qx * qx + qy * qy
        ux = (a2 * (by - qy) + b2 * (qy - ay) + q2 * (ay - by)) / d
        uy = (a2 * (qx - bx) + b2 * (ax - qx) + q2 * (bx - ax)) / d
        return ux, uy, (ax - ux) ** 2 + (ay - uy) ** 2

    tris = {(n, n + 1, n + 2): circle(n, n + 1, n + 2)}
    for i in range(n):
        px, py = pts[i]
        bad = [t for t, (ux, uy, r2) in tris.items() if (px - ux) ** 2 + (py - uy) ** 2 < r2]
        rim = {}
        for t in bad:
            for e in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])):
                key = (min(e), max(e))
                rim[key] = rim.get(key, 0) + 1
            del tris[t]
        for (a, b), count in rim.items():
            if count == 1:
                tris[(a, b, i)] = circle(a, b, i)
    return [t for t in tris if max(t) < n]


def crosses_tile(p, q):
    """Whether the segment pq touches the tile [0, TILE]^2 (Liang-Barsky)."""
    t0, t1 = 0.0, 1.0
    dx, dy = q[0] - p[0], q[1] - p[1]
    for room, step in ((p[0], -dx), (TILE - p[0], dx), (p[1], -dy), (TILE - p[1], dy)):
        if step == 0:
            if room < 0:
                return False
        elif step < 0:
            t0 = max(t0, room / step)
        else:
            t1 = min(t1, room / step)
    return t0 <= t1


def tile_edges(points):
    """The edges of the repeated pattern's triangulation that cross the tile."""
    margin = 5 * SPACING[1]
    copies = [(x + sx, y + sy)
              for sx in (-TILE, 0, TILE) for sy in (-TILE, 0, TILE) for x, y in points
              if -margin <= x + sx <= TILE + margin and -margin <= y + sy <= TILE + margin]
    edges = set()
    for t in delaunay(copies):
        for a, b in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])):
            p, q = sorted((copies[a], copies[b]))
            if crosses_tile(p, q):
                edges.add((p, q))

    # Seamless means every edge's copy one tile over, where it crosses the tile,
    # was found as well.
    for p, q in edges:
        for sx in (-TILE, 0, TILE):
            for sy in (-TILE, 0, TILE):
                p2, q2 = (p[0] + sx, p[1] + sy), (q[0] + sx, q[1] + sy)
                if crosses_tile(p2, q2) and (p2, q2) not in edges:
                    raise SystemExit('the tile would show a seam; widen the margin in tile_edges')
    return sorted(edges)


def main():
    parser = argparse.ArgumentParser(description=__doc__.split('\n\n')[0])
    parser.add_argument('--seed', type=int, default=SEED)
    parser.add_argument('--stroke', default=STROKE)
    parser.add_argument('--opacity', type=float, nargs=2, default=OPACITY, metavar=('FAINTEST', 'STRONGEST'))
    parser.add_argument('--out', type=Path, default=OUT)
    args = parser.parse_args()

    rng = random.Random(args.seed)
    points = scatter(rng, wave_field(rng))
    edges = tile_edges(points)

    # The line strength follows a field of its own, read at each edge's middle.
    # An edge and its copy one tile over are TILE apart, so they land on the same step.
    strength = wave_field(rng)
    paths = [[] for _ in range(STEPS)]
    for p, q in edges:
        mx, my = ((p[0] + q[0]) / 2) % TILE, ((p[1] + q[1]) / 2) % TILE
        step = min(STEPS - 1, int(strength(mx, my) * STEPS))
        paths[step].append(f'M{p[0]} {p[1]}L{q[0]} {q[1]}')

    lo, hi = args.opacity
    layers = ''.join(
        f'<path stroke-opacity="{lo + (hi - lo) * k / (STEPS - 1):.3f}" d="{"".join(d)}"/>'
        for k, d in enumerate(paths) if d)
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{TILE}" height="{TILE}" viewBox="0 0 {TILE} {TILE}">'
           f'<!-- Drawn by tools/make-mesh.py: change that and re-run it rather than editing this. -->'
           f'<g fill="none" stroke="{args.stroke}">{layers}</g></svg>\n')
    args.out.write_text(svg, encoding='utf-8', newline='\n')
    print(f'{args.out}: {len(points)} points, {len(edges)} edges, {len(svg.encode()) / 1024:.1f} KB')


if __name__ == '__main__':
    main()
