#!/usr/bin/env python3
"""전국 GenRank 2026-51주 AI 언급 가게 정적 캐시 빌더.

입력
  - scripts/.cache/nationwide/q-*.json      (GenRank 질문 원본 응답 140건)
  - scripts/.cache/nationwide/coords.json   (엔티티 → 카카오 좌표 매칭 결과)
  - scripts/.cache/nationwide/kw.json       (키워드 검색 캐시 — 경계 완화 매칭에만 사용)
  - scripts/source/genrank-2026-51/nationwide-regions.json (70개 지역)
출력
  - lib/data/genrank-nationwide-ai.json     (서버 번들용 정적 JSON)

매칭 규칙
  - 이번 주(2026-51) 6개 모델 답변 role=answer 합집합만 센다.
  - 좌표는 카카오 키워드 검색 결과 중 주소가 해당 시군구인 후보를 우선 채택(strict).
  - 시군구 경계 상권(사당역=동작/서초/관악, 신촌=서대문/마포 등)은 strict 결과의
    중심점에서 1.5km 이내·같은 시도·이름 완전/포함 일치일 때만 경계 매칭으로 보충한다.
"""
import argparse
import collections
import importlib.util
import json
import math
import os

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
CACHE = os.path.join(HERE, '.cache', 'nationwide')
REGIONS_PATH = os.path.join(HERE, 'source', 'genrank-2026-51', 'nationwide-regions.json')
OUT_PATH = os.path.join(ROOT, 'lib', 'data', 'genrank-nationwide-ai.json')

spec = importlib.util.spec_from_file_location('coords_mod', os.path.join(HERE, 'collect-nationwide-coords.py'))
cm = importlib.util.module_from_spec(spec)
spec.loader.exec_module(cm)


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
        if len(parts) >= 3:
            return parts[2]
        return '카페'
    if len(parts) >= 2:
        return parts[1]
    return '음식점'


def build(cache_dir=None, regions_path=None, out_path=None, week=None, week_start=None,
          measured_at=None, generated_at=None, models=None, methodology=None, note=None):
    """전국 캐시 JSON 을 만든다. 기본값은 2026-51주 원자료 경로·메타(기존 CLI 동작과 동일)."""
    cache_dir = cache_dir or CACHE
    regions_path = regions_path or REGIONS_PATH
    out_path = out_path or OUT_PATH
    week = week or '2026-51'
    week_start = week_start or '2026-12-20'
    regions = json.load(open(regions_path, encoding='utf-8'))
    by_slug = {r['slug']: r for r in regions}
    coords_path = os.path.join(cache_dir, 'coords.json')
    kw_path = os.path.join(cache_dir, 'kw.json')
    coords = json.load(open(coords_path, encoding='utf-8')) if os.path.exists(coords_path) else {}
    kw = json.load(open(kw_path, encoding='utf-8')) if os.path.exists(kw_path) else {}

    # 1) 질문 파일에서 이번 주 언급 엔티티 목록을 만든다
    region_data = {}
    entity_names = {}
    for fn in sorted(os.listdir(cache_dir)):
        if not fn.startswith('q-') or not fn.endswith('.json'):
            continue
        leaf, slug = fn[2:-5].split('--', 1)
        kind = 'cafe' if leaf == 'places-cafes' else 'dining'
        d = json.load(open(os.path.join(cache_dir, fn), encoding='utf-8'))
        if d.get('week_start') != week_start:
            raise SystemExit(f"{fn}: week_start={d.get('week_start')} (expected {week_start})")
        names = {e['id']: e.get('name') for e in d.get('entities', [])}
        mentions = {}
        for r in d.get('responses', []):
            for e in r.get('entities', []):
                if e.get('role') != 'answer':
                    continue
                i = e['id']
                mm = mentions.setdefault(i, {'id': i, 'name': names.get(i) or e.get('name'), 'models': 0, 'rank': None})
                mm['models'] += 1
                if e.get('rank') is not None:
                    mm['rank'] = e['rank'] if mm['rank'] is None else min(mm['rank'], e['rank'])
        region_data.setdefault(slug, {})[kind] = {
            'leaf': leaf,
            'question': d['question']['text'],
            'mentions': mentions,
        }
        for i, mm in mentions.items():
            entity_names[f'{slug}|{kind}|{i}'] = mm['name']

    # 2) strict 매칭 결과로 지역 중심점(경계 완화용)을 계산
    pts = collections.defaultdict(list)
    for k, v in coords.items():
        if v.get('hit'):
            pts[k.split('|')[0]].append((v['hit']['lat'], v['hit']['lng']))
    centroid = {s: (sum(p[0] for p in arr) / len(arr), sum(p[1] for p in arr) / len(arr)) for s, arr in pts.items()}

    def boundary_hit(key, ent_name, region):
        """strict 매칭이 없을 때 경계 상권(1.5km·같은 시도·완전/포함 일치)만 보충."""
        ctr = centroid.get(region['slug'])
        if not ctr:
            return None
        st = coords.get(key) or {}
        best = None
        for q in st.get('tried', []):
            for doc in kw.get(q, []):
                mk = cm.match_detail(ent_name, doc.get('place_name', ''))
                if mk not in ('exact', 'contained'):
                    continue
                rr = cm.resolve_region(doc.get('address_name', ''), regions)
                if not rr or rr['sido'] != region['sido'] or rr['slug'] == region['slug']:
                    continue
                try:
                    lat, lng = float(doc['y']), float(doc['x'])
                except (KeyError, TypeError, ValueError):
                    continue
                dist = haversine(ctr[0], ctr[1], lat, lng)
                if dist > 1500:
                    continue
                score = (0 if mk == 'exact' else 1, dist)
                if best is None or score < best[0]:
                    best = (score, doc, mk, dist, rr)
        if not best:
            return None
        _, doc, mk, dist, rr = best
        return {
            'placeId': str(doc['id']), 'placeName': doc.get('place_name'), 'cat': doc.get('category_name'),
            'address': doc.get('address_name'), 'road': doc.get('road_address_name'),
            'lat': round(float(doc['y']), 6), 'lng': round(float(doc['x']), 6),
            'match': 'boundary-' + mk, 'catOk': cm.cat_ok(doc.get('category_name', ''), 'cafe' if '카페' in (doc.get('category_name') or '') else 'dining'),
            'nearRegion': rr['slug'], 'nearDist': round(dist),
        }

    # 3) 지역×업종 스토어 목록
    out_regions = []
    seen_place = collections.defaultdict(set)  # (kind, placeId) → region slugs
    total_mentions = 0
    total_matched = 0
    total_boundary = 0
    kind_mentions = collections.Counter()
    kind_matched = collections.Counter()
    for region in regions:
        slug = region['slug']
        kinds_out = {}
        for kind in ('cafe', 'dining'):
            rd = region_data.get(slug, {}).get(kind)
            if not rd:
                continue
            stores = []
            matched = 0
            boundary = 0
            for eid, mm in sorted(rd['mentions'].items(), key=lambda kv: (-kv[1]['models'], kv[1]['rank'] if kv[1]['rank'] is not None else 99, kv[1]['name'])):
                key = f'{slug}|{kind}|{eid}'
                st = coords.get(key) or {}
                hit = st.get('hit')
                if not hit:
                    hit = boundary_hit(key, mm['name'], region)
                    if hit:
                        boundary += 1
                if not hit:
                    continue
                pid = str(hit['placeId'])
                if pid in seen_place[kind]:
                    continue
                seen_place[kind].add(pid)
                matched += 1
                stores.append([
                    pid, mm['name'], hit.get('placeName') or mm['name'],
                    round(float(hit['lat']), 6), round(float(hit['lng']), 6),
                    int(mm['models']), mm['rank'], eid,
                    short_category(hit.get('cat'), kind),
                ])
            total_mentions += len(rd['mentions'])
            total_matched += matched
            total_boundary += boundary
            kind_mentions[kind] += len(rd['mentions'])
            kind_matched[kind] += matched
            kinds_out[kind] = {
                'question': rd['question'],
                'leaf': rd['leaf'],
                'mentioned': len(rd['mentions']),
                'matched': matched,
                'stores': stores,
            }
        out_regions.append({
            'slug': slug, 'name': region['name'], 'sido': region['sido'], 'level': region['level'],
            'kinds': kinds_out,
        })

    meta = {
        'week': week,
        'weekStart': week_start,
        'measuredAt': measured_at or '2026-12-19T19:42:44.3+00:00',
        'nModels': 6,
        'models': models or ['Claude Haiku 5.5', 'Gemini 3.5 Flash-Lite', 'GPT-6 Luna', 'Google AI Overviews', 'Naver AI Tab', 'Naver AI Briefing'],
        'methodology': methodology or '7.2',
        'source': 'GenRank.com',
        'regionCount': len(out_regions),
        'sigunguCount': sum(1 for r in out_regions if r['level'] == 'sigungu'),
        'regionKindPairs': sum(len(r['kinds']) for r in out_regions),
        'mentions': total_mentions,
        'matched': total_matched,
        'boundaryMatched': total_boundary,
        'generatedAt': generated_at or '2026-12-23',
        'note': note or f'GenRank {week}주 지역 질문(카페·음식점) 답변에서 6개 모델이 이름을 부른 가게를 카카오 로컬 키워드 검색 좌표와 매칭한 전국 캐시. 지역별 strict 매칭 후 사당·신촌 같은 경계 상권만 1.5km 이내 완전/포함 일치로 보충.',
    }
    out = {'meta': meta, 'regions': out_regions}
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    with open(out_path, 'w', encoding='utf-8') as f:
        json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
    print(f"wrote {out_path} ({os.path.getsize(out_path):,} bytes)")
    print(f"week={week} week_start={week_start} regions={len(out_regions)} pairs={meta['regionKindPairs']} mentions={total_mentions} matched={total_matched} (boundary={total_boundary})")
    print(f"by kind: mentions={dict(kind_mentions)} matched={dict(kind_matched)}")
    return meta


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--cache-dir', default=None)
    ap.add_argument('--regions', default=None)
    ap.add_argument('--out', default=None)
    ap.add_argument('--week', default=None)
    ap.add_argument('--week-start', default=None)
    ap.add_argument('--measured-at', default=None)
    ap.add_argument('--generated-at', default=None)
    ap.add_argument('--models-json', default=None, help='모델 이름 JSON 배열')
    ap.add_argument('--methodology', default=None)
    ap.add_argument('--note', default=None)
    args = ap.parse_args()
    build(
        cache_dir=args.cache_dir, regions_path=args.regions, out_path=args.out,
        week=args.week, week_start=args.week_start, measured_at=args.measured_at,
        generated_at=args.generated_at,
        models=json.loads(args.models_json) if args.models_json else None,
        methodology=args.methodology, note=args.note,
    )


if __name__ == '__main__':
    main()
