"""v5 「안 보인 가게」 — 카카오 로컬 카테고리 격자(rect) 분할 수집 1회 배치.

- 각 앵커(성수·천호·군자·홍대입구역) 반경 800m 바운딩박스를 사분면 격자로 나눠
  카카오 카테고리 검색(CE7 카페 / FD6 음식점)을 rect 쿼리로 수집한다.
- 카카오 로컬은 쿼리당 최대 45곳(pageable_count=45)만 돌려주므로, 셀의 total_count가
  수집 결과보다 크면 셀을 4등분해 다시 조회한다.
- 결과는 work/genrank-abc-probe/data/v5-raw-{area}-{kind}.json 에 저장(작업 원자료).
- 키는 셸 환경변수 KAKAO_REST_API_KEY 로만 주입된다(출력·저장 금지).
"""
import json, os, sys, time, math, urllib.parse, urllib.request, urllib.error

KEY = os.environ.get('KAKAO_REST_API_KEY', '').strip()
BASE = 'https://dapi.kakao.com/v2/local/search/category.json'
OUT_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), '.cache', 'pins')

ANCHORS = {
    'seongdong_seongsu': {'label': '성수역', 'lat': 37.5446, 'lng': 127.0561},
    'gangdong_cheonho': {'label': '천호역', 'lat': 37.5385, 'lng': 127.1239},
    'gwangjin_gunja': {'label': '군자역', 'lat': 37.5572, 'lng': 127.0796},
    'mapo_hongdae': {'label': '홍대입구역', 'lat': 37.5569, 'lng': 126.9238},
}
KINDS = {'cafe': 'CE7', 'dining': 'FD6'}
RADIUS_M = 800

stats = {'calls': 0, 'errors': 0}


def call(params):
    url = BASE + '?' + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers={'Authorization': 'KakaoAK ' + KEY})
    for attempt in range(5):
        try:
            with urllib.request.urlopen(req, timeout=25) as r:
                stats['calls'] += 1
                return json.loads(r.read().decode('utf-8'))
        except urllib.error.HTTPError as e:
            body = e.read().decode('utf-8', 'replace')[:300]
            if e.code in (429, 500, 502, 503, 504):
                stats['errors'] += 1
                time.sleep(1.5 * (attempt + 1))
                continue
            raise RuntimeError(f'kakao {e.code}: {body}')
        except Exception as e:  # network
            stats['errors'] += 1
            time.sleep(1.0 * (attempt + 1))
            if attempt == 4:
                raise
    raise RuntimeError('kakao retries exhausted')


def bbox(anchor, radius=RADIUS_M):
    dlat = radius / 110_540.0
    dlng = radius / (111_320.0 * math.cos(math.radians(anchor['lat'])))
    return anchor['lng'] - dlng, anchor['lat'] - dlat, anchor['lng'] + dlng, anchor['lat'] + dlat


def query_cell(code, rect, depth, found, cache):
    """rect 안의 장소를 page 1..3 까지 수집. 45곳 상한에 걸리면 4등분 재귀."""
    key = (code,) + tuple(round(v, 7) for v in rect)
    if key in cache:
        return cache[key]
    x1, y1, x2, y2 = rect  # minLng, minLat, maxLng, maxLat
    rect_str = f'{x1:.7f},{y2:.7f},{x2:.7f},{y1:.7f}'  # 좌상, 우하
    collected = []
    total = None
    page = 1
    while page <= 3:
        b = call({'category_group_code': code, 'rect': rect_str, 'size': 15, 'page': page})
        meta = b.get('meta', {})
        total = meta.get('total_count', 0)
        docs = b.get('documents', [])
        collected.extend(docs)
        time.sleep(0.04)
        if meta.get('is_end') or not docs:
            break
        page += 1
    for d in collected:
        found[d['id']] = d
    result = {'total': total, 'got': len(collected)}
    cache[key] = result
    # 45곳 상한에 걸려 전부를 못 가져왔으면 셀을 4등분
    if total is not None and len(collected) < total and depth < 7 and (x2 - x1) > 0.0004:
        mx, my = (x1 + x2) / 2, (y1 + y2) / 2
        for sub in ((x1, y1, mx, my), (mx, y1, x2, my), (x1, my, mx, y2), (mx, my, x2, y2)):
            query_cell(code, sub, depth + 1, found, cache)
    return result


def haversine(lat1, lng1, lat2, lng2):
    R = 6371000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * R * math.asin(math.sqrt(a))


def main():
    if not KEY:
        print('KAKAO_REST_API_KEY missing', file=sys.stderr)
        sys.exit(1)
    os.makedirs(OUT_DIR, exist_ok=True)
    areas = sys.argv[1:] or list(ANCHORS)
    for area in areas:
        anchor = ANCHORS[area]
        for kind, code in KINDS.items():
            out_path = os.path.join(OUT_DIR, f'v5-raw-{area}-{kind}.json')
            found = {}
            cache = {}
            t0 = time.time()
            b = bbox(anchor)
            query_cell(code, b, 0, found, cache)
            in_radius = []
            for d in found.values():
                dist = round(haversine(anchor['lat'], anchor['lng'], float(d['y']), float(d['x'])), 1)
                d2 = dict(d)
                d2['dist_m'] = dist
                if dist <= RADIUS_M:
                    in_radius.append(d2)
            in_radius.sort(key=lambda x: x['dist_m'])
            json.dump(
                {
                    'area': area,
                    'kind': kind,
                    'code': code,
                    'anchor': anchor,
                    'radius_m': RADIUS_M,
                    'collected_raw': len(found),
                    'in_radius': len(in_radius),
                    'places': in_radius,
                },
                open(out_path, 'w', encoding='utf-8'),
                ensure_ascii=False,
            )
            print(f'{area}/{kind}: cells={len(cache)} raw={len(found)} in_radius={len(in_radius)} calls={stats["calls"]} ({time.time()-t0:.1f}s)')
    print('total calls', stats['calls'], 'errors', stats['errors'])


if __name__ == '__main__':
    main()
