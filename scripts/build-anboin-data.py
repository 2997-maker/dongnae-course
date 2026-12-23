#!/usr/bin/env python3
""""안개 너머 가게" 정적 데이터 빌더.

입력
  1) scripts/source/genrank-2026-51/a-<probeArea>-<kind>.json
     — GenRank API v2 주간(2026-51주, week_start 2026-12-20) 질문 결과에서 뽑은
       "이번 주 6개 모델이 이름을 부른 가게" 목록(실측 원자료).
  2) scripts/.cache/pins/v5-raw-<probeArea>-<kind>.json
     — scripts/collect-kakao-pins.py 로 카카오 로컬 카테고리 검색(CE7/FD6)을
       앵커 반경 800m 격자 분할 수집한 장소 좌표.
  3) (선택) --kw-cache work/genrank-abc-probe/data/kw_cache*.json
     — AI 언급 가게 중 카테고리(CE7/FD6) 밖(예: 베이커리 FD6인 카페 후보) 좌표 보충.

출력
  lib/data/anboin-v5.json — 앱이 읽는 단일 정적 데이터(서버 번들에 포함).

정직성 규칙
  - N(총곳)은 카카오 반경 800m 검색의 meta.total_count 실측값.
  - K(AI가 본 곳)는 이름 완전일치·포함관계 + 카테고리 일치만 인정한 보수적 수.
  - 화면 핀은 좌표가 확인된 곳만 그리며, 라벨 숫자(AI K / 안개 너머)와 핀 수를 일치시킨다.
"""
import argparse
import json
import math
import os

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)

AREAS = [
    # id, name, station, district, probeArea, genrankRegionSlug
    ('seongsu', '성수', '성수역', '성동구', 'seongdong_seongsu', 'seoul-seongdong'),
    ('cheonho', '천호', '천호역', '강동구', 'gangdong_cheonho', 'seoul-gangdong'),
    ('gunja', '군자', '군자역', '광진구', 'gwangjin_gunja', 'seoul-gwangjin'),
    ('hongdae', '홍대', '홍대입구역', '마포구', 'mapo_hongdae', 'seoul-mapo'),
]
KINDS = ['cafe', 'dining']
KIND_LABEL = {'cafe': '카페', 'dining': '음식점'}
KIND_CODE = {'cafe': 'CE7', 'dining': 'FD6'}


def haversine(lat1, lng1, lat2, lng2):
    R = 6371000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * R * math.asin(math.sqrt(a))


def short_category(category_name, kind):
    parts = [p.strip() for p in (category_name or '').split('>') if p.strip()]
    if kind == 'cafe':
        # 음식점 > 카페 > 커피전문점 > 스타벅스 → 커피전문점
        if len(parts) >= 3:
            return parts[2]
        return '카페'
    # 음식점 > 한식 > 국밥 → 한식
    if len(parts) >= 2:
        return parts[1]
    return '음식점'


def load_kw_coords(paths):
    coords = {}
    for path in paths:
        if not path or not os.path.exists(path):
            continue
        cache = json.load(open(path, encoding='utf-8'))
        for value in cache.values():
            for doc in (value.get('documents') or []):
                coords[doc['id']] = doc
    return coords


def build_kind(area_id, station, probe_area, slug, kind, ai_dir, pins_dir, kw, four_week=None):
    ai_path = os.path.join(ai_dir, f'a-{probe_area}-{kind}.json')
    pin_path = os.path.join(pins_dir, f'v5-raw-{probe_area}-{kind}.json')
    a = json.load(open(ai_path, encoding='utf-8'))
    raw = json.load(open(pin_path, encoding='utf-8'))
    anchor = raw['anchor']
    lat0, lng0 = anchor['lat'], anchor['lng']
    total_n = int(a['kakao_total_800m'])

    # 1) 카카오 핀 후보(반경 800m, 가까운 순) — 공식 N을 넘으면 먼 쪽부터 덜어 N에 맞춘다.
    pins = sorted(raw['places'], key=lambda p: p['dist_m'])[:total_n]
    pin_by_id = {p['id']: p for p in pins}

    # 2) 이번 주(2026-51주) 6개 모델이 이름을 부른 가게 — 보수적 매칭(완전일치·포함관계 + 카테고리 일치).
    entities = a['entities']
    strict_in, strict_out = [], []
    for e in entities:
        h = e.get('hit')
        if not h or not h.get('category_ok'):
            continue
        if h.get('match_kind') not in ('exact', 'contained'):
            continue
        dist = h.get('distance')
        if dist is None:
            continue
        pid = h['id']
        if pid in pin_by_id:
            plat, plng = float(pin_by_id[pid]['y']), float(pin_by_id[pid]['x'])
        elif pid in kw:
            plat, plng = float(kw[pid]['y']), float(kw[pid]['x'])
        else:
            # 좌표를 확인할 수 없으면 보수적으로 K에서 제외한다.
            continue
        item = {
            'id': pid,
            'name': e['name'],
            'placeName': h.get('place_name') or e['name'],
            'cat': short_category(h.get('category'), kind),
            'models': int(e.get('surfaces') or 0),
            'rank': e.get('bestRank'),
            'entityId': e.get('id'),
            'lat': float(plat),
            'lng': float(plng),
            'dist': int(round(haversine(lat0, lng0, float(plat), float(plng)))),
        }
        if int(round(dist)) <= 800:
            strict_in.append(item)
        else:
            strict_out.append(item)

    strict_in.sort(key=lambda x: (-x['models'], x['rank'] or 999, x['dist']))
    strict_out.sort(key=lambda x: x['dist'])
    k = len(strict_in)
    ai_ids = {x['id'] for x in strict_in}

    # 3) 안개 너머(이번 주 AI가 부르지 않은 반경 800m 가게). 라벨 수 = N - K 를 넘지 않게 가까운 순으로 자른다.
    inv_pool = [p for p in pins if p['id'] not in ai_ids]
    inv_limit = max(total_n - k, 0)
    invisible = inv_pool[:inv_limit]

    # 4) 각 안개 너머 가게에서 가장 가까운 "AI가 부른 가게"(반경 밖 포함 — 군자처럼 K=0인 동네에서도 보여 주기 위해).
    near = [dict(x, inRadius=True) for x in strict_in] + [dict(x, inRadius=False) for x in strict_out]
    near_compact = [
        {'name': x['name'], 'lat': round(x['lat'], 6), 'lng': round(x['lng'], 6), 'models': x['models'],
         'dist': x['dist'], 'inRadius': x['inRadius']}
        for x in near
    ]
    places = []
    for p in invisible:
        best_i, best_d = 0, 10 ** 9
        for i, x in enumerate(near):
            d = haversine(float(p['y']), float(p['x']), x['lat'], x['lng'])
            if d < best_d:
                best_i, best_d = i, d
        places.append([
            p['id'], p['place_name'], round(float(p['y']), 6), round(float(p['x']), 6),
            short_category(p.get('category_name'), kind), int(round(p['dist_m'])),
            best_i, int(round(best_d)),
        ])

    ai_out = [
        {
            'id': x['id'], 'name': x['name'], 'placeName': x['placeName'], 'cat': x['cat'],
            'models': x['models'], 'rank': x['rank'],
            'lat': round(x['lat'], 6), 'lng': round(x['lng'], 6), 'dist': x['dist'],
            'entityId': x['entityId'],
        }
        for x in strict_in
    ]

    pct = round((1 - k / total_n) * 1000) / 10 if total_n else 0.0
    nearest_out = strict_out[0] if strict_out else None
    leaf = a['leaf']
    return {
        'label': KIND_LABEL[kind],
        'code': KIND_CODE[kind],
        'question': a['question'],
        'leaf': leaf,
        'regionSlug': slug,
        'genrankUrl': f'https://www.genrank.com/ko-kr/c/{leaf}/r/{slug}',
        'total': total_n,
        'aiCount': k,
        'invisible': len(places),
        'pinsShown': len(pins),
        'pct': pct,
        'mentioned': len(entities),
        'aiOutside': len(strict_out),
        'nearestOutside': (
            {'name': nearest_out['name'], 'dist': nearest_out['dist']} if nearest_out else None
        ),
        'fourWeek': four_week,
        'near': near_compact,
        'ai': ai_out,
        'places': places,
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--ai-dir', default=os.path.join(HERE, 'source', 'genrank-2026-51'))
    ap.add_argument('--pins-dir', default=os.path.join(HERE, '.cache', 'pins'))
    ap.add_argument('--kw-cache', action='append', default=None)
    ap.add_argument('--out', default=os.path.join(ROOT, 'lib', 'data', 'anboin-v5.json'))
    args = ap.parse_args()

    kw_paths = args.kw_cache if args.kw_cache is not None else [
        os.path.join(ROOT, '..', 'genrank-abc-probe', 'data', 'kw_cache2.json'),
        os.path.join(ROOT, '..', 'genrank-abc-probe', 'data', 'kw_cache.json'),
    ]
    kw = load_kw_coords(kw_paths)

    four_week = {}
    fw_path = os.path.join(args.ai_dir, 'four-week-table.json')
    if os.path.exists(fw_path):
        for row in json.load(open(fw_path, encoding='utf-8')):
            if row.get('defn') == '4주 누적':
                four_week[(row['area'], row['kind'])] = {'k': row['K'], 'n': row['N'], 'pct': row['inv']}

    areas = []
    for area_id, name, station, district, probe_area, slug in AREAS:
        kinds = {}
        for kind in KINDS:
            fw = None
            if four_week.get((probe_area, kind)):
                fw = four_week[(probe_area, kind)]
            kinds[kind] = build_kind(area_id, station, probe_area, slug, kind, args.ai_dir, args.pins_dir, kw, fw)
        raw = json.load(open(os.path.join(args.pins_dir, f'v5-raw-{probe_area}-cafe.json'), encoding='utf-8'))
        areas.append({
            'id': area_id, 'name': name, 'station': station, 'district': district,
            'lat': raw['anchor']['lat'], 'lng': raw['anchor']['lng'],
            'kinds': kinds,
        })

    out = {
        'meta': {
            'service': '안개 너머 가게',
            'subtitle': '안개를 밀어 AI가 미처 못 봤던 우리 동네를 확인하세요',
            'week': '2026-51',
            'weekStart': '2026-12-20',
            'measuredAt': '2026-12-19T19:42:44.3+00:00',
            'nModels': 6,
            'models': ['Claude Haiku 5.5', 'Gemini 3.5 Flash-Lite', 'GPT-6 Luna', 'Google AI Overviews', 'Naver AI Tab', 'Naver AI Briefing'],
            'methodology': '7.2',
            'radiusM': 800,
            'kakaoFetchedAt': '2026-12-23',
            'generatedAt': '2026-12-23',
            'source': 'GenRank.com',
        },
        'areas': areas,
    }
    os.makedirs(os.path.dirname(args.out), exist_ok=True)
    with open(args.out, 'w', encoding='utf-8') as f:
        json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
    print('wrote', args.out, os.path.getsize(args.out), 'bytes')
    for area in areas:
        for kind in KINDS:
            k = area['kinds'][kind]
            print(f"{area['id']:8s} {kind:6s} N={k['total']:4d} K={k['aiCount']:2d} fog={k['invisible']:4d} pct={k['pct']:5.1f} pins={k['pinsShown']:4d} near={len(k['near'])}")


if __name__ == '__main__':
    main()
