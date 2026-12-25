import json
import math
import os
import re
import subprocess
import sys
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor

# Verified archive.org roll identifiers for each (year, state, county)
ROLL_MAP = {
    ('1790', 'North Carolina', 'Rockingham'): ('M637', '7', 'populationsc17900007unit'),
    ('1800', 'North Carolina', 'Randolph'): ('M32', '32', 'populationsc18000032unit'),
    ('1800', 'North Carolina', 'Rockingham'): ('M32', '32', 'populationsc18000032unit'),
    ('1820', 'Tennessee', 'Wayne'): ('M33', '122', 'populationsc18200122unit'),
    ('1820', 'Tennessee', 'Wilson'): ('M33', '122', 'populationsc18200122unit'),
    ('1820', 'Virginia', 'Bedford'): ('M33', '133', 'populationsc18200133unit'),
    ('1830', 'Tennessee', 'Henderson'): ('M19', '177', 'populationsc18300177unit'),
    ('1830', 'Tennessee', 'McNairy'): ('M19', '179', 'populationsc18300179unit'),
    ('1830', 'Tennessee', 'Perry'): ('M19', '179', 'populationsc18300179unit'),
    ('1840', 'Tennessee', 'Henderson'): ('M704', '522', 'populationsch1840522unit'),
    ('1840', 'Tennessee', 'McNairy'): ('M704', '529', 'populationsch1840529unit'),
    ('1840', 'Tennessee', 'Perry'): ('M704', '530', 'populationsch1840530unit'),
    ('1850', 'Tennessee', 'Decatur'): ('M432', '876', 'populationschedu0876unix'),
    ('1850', 'Tennessee', 'Henderson'): ('M432', '883', 'populationschedu0883unix'),
    ('1850', 'Tennessee', 'McNairy'): ('M432', '888', 'populationschedu0888unix'),
    ('1860', 'Tennessee', 'Decatur'): ('M653', '1247', 'populationschedu1247unix'),
    ('1860', 'Tennessee', 'Henderson'): ('M653', '1256', 'populationschedu1256unix'),
    ('1860', 'Tennessee', 'McNairy'): ('M653', '1262', 'populationschedu1262unix'),
    ('1870', 'Tennessee', 'Decatur'): ('M593', '1524', 'populationschedu1524unit'),
    ('1870', 'Tennessee', 'Henderson'): ('M593', '1537', 'populationschedu1537unit'),
    ('1870', 'Tennessee', 'McNairy'): ('M593', '1549', 'populationschedu1549unit'),
    ('1880', 'Tennessee', 'Decatur'): ('T9', '1252', 'populationsc18801252unit'),
    ('1880', 'Tennessee', 'Henderson'): ('T9', '1262', 'populationsc18801262unit'),
    ('1880', 'Tennessee', 'Mc Nairy'): ('T9', '1268', '10thcensus1268unit'),
    ('1880', 'Tennessee', 'McNairy'): ('T9', '1268', '10thcensus1268unit'),
    ('1900', 'Tennessee', 'Benton'): ('T623', '1557', '12thcensusofpopu1557unit'),
    ('1900', 'Tennessee', 'Chester'): ('T623', '1561', '12thcensusofpopu1561unit'),
    ('1900', 'Tennessee', 'Decatur'): ('T623', '1566', '12thcensusofpopu1566unit'),
    ('1900', 'Tennessee', 'Henderson'): ('T623', '1578', '12thcensusofpopu1578unit'),
    ('1910', 'Tennessee', 'Chester'): ('T624', '1493', '13thcensus1910po1493unit'),
    ('1910', 'Tennessee', 'Decatur'): ('T624', '1494', '13thcensus1910po1494unit'),
    ('1910', 'Tennessee', 'Henderson'): ('T624', '1505', '13thcensus1910po1505unit'),
    ('1910', 'Tennessee', 'McNairy'): ('T624', '1511', '13thcensus1910po1511unit'),
    ('1920', 'Tennessee', 'Chester'): ('T625', '1731', '14thcensusofpopu1731unit'),
    ('1920', 'Tennessee', 'Decatur'): ('T625', '1737', '14thcensusofpopu1737unit'),
    ('1920', 'Tennessee', 'Henderson'): ('T625', '1747', '14thcensusofpopu1747unit'),
    ('1920', 'Tennessee', 'McNairy'): ('T625', '1753', '14thcensusofpopu1753unit'),
    ('1930', 'Tennessee', 'Chester'): ('T626', '2237', '15thcensus2237unit'),
    # Note: 15thcensus2245unit on archive.org actually contains Idaho (Bannock County), NOT Tennessee Decatur County.
    ('1930', 'Tennessee', 'McNairy'): ('T626', '2263', '15thcensus2263unit'),
}

CENSUS_YEAR_BY_SOURCE = {
    'S54': '1790', 'S39': '1800', 'S46': '1820', 'S30': '1830',
    'S29': '1840', 'S19': '1850', 'S17': '1860', 'S16': '1870',
    'S10': '1880', 'S9': '1900', 'S7': '1910', 'S6': '1920',
    'S1': '1930', 'S4': '1940',
}


def edge_vec(img_bytes):
    # Locate the paper rectangle using 85th-percentile row/column brightness so dark shadows and microfilm dust do not shift the crop.
    p = subprocess.run(
        ['magick', '-', '-colorspace', 'Gray', '-resize', '160x120!', 'gray:-'],
        input=img_bytes,
        capture_output=True,
        check=True,
    )
    raw = p.stdout
    w, h = 160, 120
    row_p85 = [sorted(raw[y * w:(y + 1) * w])[int(w * 0.85)] for y in range(h)]
    col_p85 = [sorted(raw[y * w + x] for y in range(h))[int(h * 0.85)] for x in range(w)]
    rmax, cmax = max(row_p85), max(col_p85)
    ys = [y for y, v in enumerate(row_p85) if v > rmax * 0.35]
    xs = [x for x, v in enumerate(col_p85) if v > cmax * 0.35]
    y0, y1 = (ys[0], ys[-1]) if len(ys) > 10 else (0, h - 1)
    x0, x1 = (xs[0], xs[-1]) if len(xs) > 10 else (0, w - 1)
    pw, ph = max(10, x1 - x0), max(10, y1 - y0)
    cx = f'{pw / w * 100:.2f}%x{ph / h * 100:.2f}%+{x0 / w * 100:.2f}%+{y0 / h * 100:.2f}%'

    p2 = subprocess.run(
        [
            'magick', '-', '-colorspace', 'Gray', '-crop', cx, '+repage',
            '-crop', '86%x78%+7%+16%', '+repage',
            '-resize', '240x240!', '-morphology', 'Edge', 'Octagon:1',
            '-resize', '32x48!', 'gray:-',
        ],
        input=img_bytes,
        capture_output=True,
        check=True,
    )
    return list(p2.stdout)


def max_corr(g1, g2, w=32, h=48, max_dy=4, max_dx=3):
    best = -1.0
    for dy in range(-max_dy, max_dy + 1):
        for dx in range(-max_dx, max_dx + 1):
            s1 = s2 = s11 = s22 = s12 = 0.0
            cnt = 0
            for y in range(max_dy, h - max_dy):
                r1 = y * w
                r2 = (y + dy) * w
                for x in range(max_dx, w - max_dx):
                    a = g1[r1 + x]
                    b = g2[r2 + x + dx]
                    s1 += a
                    s2 += b
                    s11 += a * a
                    s22 += b * b
                    s12 += a * b
                    cnt += 1
            denom = math.sqrt(max(1e-9, (cnt * s11 - s1 * s1) * (cnt * s22 - s2 * s2)))
            c = (cnt * s12 - s1 * s2) / denom
            if c > best:
                best = c
    return best


_remote_vec_cache = {}


def fetch_ia_vec(ia_id, leaf):
    key = (ia_id, leaf)
    if key in _remote_vec_cache:
        return _remote_vec_cache[key]
    if leaf < 0:
        return None
    url = f'https://iiif.archive.org/iiif/{ia_id}${leaf}/full/400,/0/default.jpg'
    try:
        req = urllib.request.Request(url, headers={'User-Agent': 'JohnsonFamilyTree/1.0'})
        with urllib.request.urlopen(req, timeout=12) as r:
            v = edge_vec(r.read())
        _remote_vec_cache[key] = v
        return v
    except urllib.error.HTTPError as e:
        if e.code == 404:
            _remote_vec_cache[key] = None
        else:
            print(f'[WARN] HTTP {e.code} fetching {ia_id} leaf {leaf}', file=sys.stderr)
        return None
    except (urllib.error.URLError, TimeoutError, OSError, subprocess.CalledProcessError) as e:
        print(f'[WARN] Failed fetching/processing {ia_id} leaf {leaf}: {e}', file=sys.stderr)
        return None


def score_candidates(ia_id, lv, candidates):
    uniq = sorted({lf for lf in candidates if lf >= 0})
    with ThreadPoolExecutor(max_workers=12) as ex:
        scored = list(
            ex.map(
                lambda lf: (lf, max_corr(lv, v) if (v := fetch_ia_vec(ia_id, lf)) else -1.0),
                uniq,
            )
        )
    scored.sort(key=lambda x: -x[1])
    return scored


def main():
    people = json.load(open('data/people.json'))
    families = json.load(open('data/families.json'))
    media = json.load(open('data/media.json'))

    direct_ids = set()
    media_cits = {}

    def scan(cits):
        for c in cits or []:
            for mr in c.get('mediaRefs') or []:
                mid = mr['mediaId']
                media_cits.setdefault(mid, []).append((c['sourceId'], c.get('page', '')))

    for p in people.values():
        for m in p.get('media', []):
            direct_ids.add(m['mediaId'])
        scan(p.get('nameCitations'))
        scan(p.get('citations'))
        if p.get('birth'):
            scan(p['birth'].get('citations'))
        if p.get('death'):
            scan(p['death'].get('citations'))
        if p.get('burial'):
            scan(p['burial'].get('citations'))
        for r in p.get('residences', []):
            scan(r.get('citations'))
        for e in p.get('events', []):
            scan(e.get('citations'))
    for f in families.values():
        if f.get('marriage'):
            scan(f['marriage'].get('citations'))

    by_roll = {}
    non_ia = []
    for mid, m in media.items():
        if mid in direct_ids or mid not in media_cits:
            continue
        sids = {s for s, _ in media_cits[mid]}
        if not all(s in CENSUS_YEAR_BY_SOURCE for s in sids):
            continue
        sid, pg = media_cits[mid][0]
        yr = CENSUS_YEAR_BY_SOURCE[sid]
        place_m = re.search(r'Census Place:\s*([^;]+)', pg, re.I)
        place = place_m.group(1).strip() if place_m else ''
        parts = [x.strip() for x in place.split(',') if x.strip()]
        state = parts[-1] if len(parts) >= 1 else ''
        county = parts[-2] if len(parts) >= 2 else ''
        im_m = re.search(r'Image:\s*(\d+)', pg, re.I)
        fn_m = re.search(r'[_-](\d+)\.jpg$', m['filename'], re.I)
        im_num = int(im_m.group(1)) if im_m else None
        fn_num = int(fn_m.group(1)) if fn_m else None
        frame = im_num if im_num is not None else fn_num

        info = ROLL_MAP.get((yr, state, county))
        if not info or frame is None:
            non_ia.append({
                'mediaId': mid, 'filename': m['filename'], 'year': yr,
                'state': state, 'county': county, 'page': pg,
            })
            continue
        pub, roll, ia_id = info
        by_roll.setdefault(ia_id, []).append({
            'mediaId': mid, 'filename': m['filename'], 'year': yr, 'pub': pub, 'roll': roll,
            'state': state, 'county': county, 'frame': frame, 'fnNum': fn_num, 'page': pg,
        })

    results = {}
    unmatched = list(non_ia)

    for ia_id, items in sorted(by_roll.items()):
        # Discover roll offset using the first item (and wider window for pre-1880 rolls)
        first = items[0]
        local_path = os.path.join('media', first['filename'])
        if not os.path.exists(local_path):
            continue
        lv0 = edge_vec(open(local_path, 'rb').read())

        search_span = 12 if int(first['year']) < 1880 else 8
        cands = [first['frame'] + d for d in range(-search_span, search_span + 1)]
        if first['fnNum'] is not None and abs(first['fnNum'] - first['frame']) > 2:
            cands += [first['fnNum'] + d for d in range(-6, 7)]

        scored = score_candidates(ia_id, lv0, cands)
        best_leaf, best_c = scored[0]
        second_c = scored[1][1] if len(scored) > 1 else 0.0
        margin = best_c - second_c

        is_confident = (
            (best_c >= 0.55 and margin >= 0.04)
            or (best_c >= 0.72 and margin >= 0.025)
        )
        if not is_confident:
            print(
                f"[NO] {ia_id:26} ({first['year']} {first['county']:10}) "
                f"best n{best_leaf} corr={best_c:.3f} margin=+{margin:.3f}",
                flush=True,
            )
            for item in items:
                unmatched.append({**item, 'iaId': ia_id, 'reason': f'roll offset not confident (best {best_c:.3f}, margin +{margin:.3f})'})
            continue

        offset = best_leaf - first['frame']
        print(
            f"[OK] {ia_id:26} ({first['year']} {first['county']:10}) "
            f"offset={offset:+3d} (corr={best_c:.3f}, margin=+{margin:.3f}) {len(items)} pages",
            flush=True,
        )
        results[first['mediaId']] = {
            **first,
            'iaId': ia_id,
            'leaf': best_leaf,
            'corr': round(best_c, 4),
            'margin': round(margin, 4),
            'sourceUrl': f'https://archive.org/details/{ia_id}/page/n{best_leaf}/mode/1up',
            'remoteUrl': f'https://iiif.archive.org/iiif/{ia_id}${best_leaf}/full/2400,/0/default.jpg',
        }

        for item in items[1:]:
            lp = os.path.join('media', item['filename'])
            if not os.path.exists(lp):
                continue
            lv = edge_vec(open(lp, 'rb').read())
            expected = item['frame'] + offset
            sub_cands = [expected + d for d in range(-3, 4)]
            if item['fnNum'] is not None and item['fnNum'] != item['frame']:
                sub_cands += [item['fnNum'] + offset + d for d in range(-2, 3)]
            sc = score_candidates(ia_id, lv, sub_cands)
            bl, bc = sc[0]
            b2 = sc[1][1] if len(sc) > 1 else 0.0
            bm = bc - b2
            if (bc >= 0.52 and bm >= 0.03) or (bc >= 0.70 and bm >= 0.015):
                results[item['mediaId']] = {
                    **item,
                    'iaId': ia_id,
                    'leaf': bl,
                    'corr': round(bc, 4),
                    'margin': round(bm, 4),
                    'sourceUrl': f'https://archive.org/details/{ia_id}/page/n{bl}/mode/1up',
                    'remoteUrl': f'https://iiif.archive.org/iiif/{ia_id}${bl}/full/2400,/0/default.jpg',
                }
            else:
                print(
                    f"   [MISS] {item['filename']} expected n{expected} best n{bl} corr={bc:.3f} margin=+{bm:.3f}",
                    flush=True,
                )
                unmatched.append({**item, 'iaId': ia_id, 'reason': f'low corr {bc:.3f} (margin +{bm:.3f})'})

    out = {'matched': results, 'unmatched': unmatched}
    with open('/tmp/ia_page_matches.json', 'w') as f:
        json.dump(out, f, indent=2)
    print(f"\nSUMMARY: Matched {len(results)} census pages, Unmatched {len(unmatched)}", flush=True)


if __name__ == '__main__':
    main()
