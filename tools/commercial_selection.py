"""Select NGII commercial footprints that fill gaps in the existing map."""
from collections import Counter
from street_geometry import clean_ring, signed_area


def bounds(ring):
    x, z = zip(*ring)
    return min(x), min(z), max(x), max(z)


def intersects(a, b):
    return a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3]


def cross(a, b, p):
    return (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])


def convex_intersection(subject, clip):
    """Clip a triangle against another triangle in their shared metre plane."""
    if signed_area(clip) < 0:
        clip = clip[::-1]
    for a, b in zip(clip, clip[1:] + clip[:1]):
        out = []
        if not subject:
            return out
        prev = subject[-1]
        prev_side = cross(a, b, prev)
        for current in subject:
            side = cross(a, b, current)
            if (side >= 0) != (prev_side >= 0):
                ratio = prev_side / (prev_side - side)
                out.append(tuple(p + ratio * (q - p) for p, q in zip(prev, current)))
            if side >= 0:
                out.append(current)
            prev, prev_side = current, side
        subject = out
    return subject


def prepared(ring, tessellate):
    ring = clean_ring(ring)
    pieces = [(tri, bounds(tri)) for tri in tessellate(ring) if abs(signed_area(tri)) > 1e-7]
    return bounds(ring), pieces


def overlap(a, b):
    if not intersects(a[0], b[0]):
        return 0
    return sum(abs(signed_area(convex_intersection(x, y)))
               for x, xb in a[1] for y, yb in b[1] if intersects(xb, yb))


def select_commercial(candidates, features, landmark, boundary, to_world, tessellate, road_features=(), preserved_addresses=()):
    existing = [(prepared(f['rings'][0], tessellate), f['id']) for f in features
                if f['kind'] in {'building', 'apartment', 'commercial'}]
    existing.append((prepared(landmark, tessellate), 'south/shinyeong-footprint'))
    # Use uncut source polygons, including those inside the detailed pilot.
    roads = [(prepared(ring, tessellate), source_id) for ring, source_id in road_features]
    extent = prepared(boundary, tessellate)
    counts = Counter()
    report = {}
    accepted = []
    ordered = []
    for item in candidates:
        if item['address'] in preserved_addresses:
            counts['preserved_landmark_address'] += 1
            report[item['id']] = {'status': 'preserved_landmark_address'}
            continue
        if len(item['localRings']) != 1:
            counts['multipart_review'] += 1
            continue
        ring = [to_world(p) for p in item['localRings'][0]]
        try:
            area = abs(signed_area(clean_ring(ring)))
        except ValueError:
            counts['invalid_ring'] += 1
            continue
        if area < 16:
            counts['small_structure_review'] += 1
            report[item['id']] = {'status': 'small_structure_review', 'areaM2': round(area, 2)}
            continue
        ordered.append((area, item, ring))

    # Larger outlines take precedence where multiple surveyed shapes describe one structure.
    for area, item, ring in sorted(ordered, key=lambda row: (-row[0], row[1]['id'])):
        shape = prepared(ring, tessellate)
        in_boundary = overlap(shape, extent) / area
        if in_boundary < .55:
            counts['outside_boundary'] += 1
            continue
        building_match, building_overlap = None, 0
        for polygon, source_id in existing:
            ratio = overlap(shape, polygon) / area
            if ratio > building_overlap:
                building_match, building_overlap = source_id, ratio
        road_overlap = max((overlap(shape, surface) / area for surface, _ in roads), default=0)
        status = ('existing_overlap' if building_overlap >= .12 else
                  'building_overlap_review' if building_overlap * area > 1 else
                  'road_overlap_review' if road_overlap * area > 1 else 'added')
        counts[status] += 1
        report[item['id']] = {'status': status, 'areaM2': round(area, 2),
                              'buildingOverlap': round(building_overlap, 4), 'matches': building_match,
                              'roadOverlap': round(road_overlap, 4)}
        if status == 'added':
            existing.append((shape, item['id']))
            accepted.append((item, ring))
    return accepted, dict(counts), report
