#!/usr/bin/env python3
"""주간 GenRank 전국 캐시 갱신 — .github/workflows/weekly-genrank-refresh.yml 에서 실행.

하는 일
  1) 대상 주(기본: 가장 최근 일요일 = GenRank week_start)의 지역 질문 140개
     (70개 지역 × places-cafes / places-dining)를 GenRank API v2 에서 받아
     scripts/.cache/weekly/<주>/q-*.json 에 저장한다.
       GET {GENRANK_API_BASE}/questions/{leaf}--{regionSlug}/results?language=ko
       Authorization: Bearer $GENRANK_API_KEY
     · 아직 그 주 답변이 게시되지 않았으면(응답 week_start 가 다름) 아무것도 바꾸지 않고 안내만 출력하고 끝낸다.
  2) 지난주 lib/data/genrank-nationwide-ai.json 에서 (지역|업종|엔티티) → 카카오 좌표를 이어 받아
     새로 등장한 가게만 카카오 로컬 키워드 검색으로 좌표를 찾는다(KAKAO_REST_API_KEY 가 있을 때만).
  3) scripts/build-nationwide-ai.py 의 build() 로 lib/data/genrank-nationwide-ai.json 을 다시 만든다.
  4) 이번 주 지역 목록을 scripts/source/genrank-<주>/nationwide-regions.json 에 남긴다.

키 값은 환경변수로만 읽고 출력·저장하지 않는다.
"""
import argparse
import datetime
import importlib.util
import json
import os
import shutil
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
BASE = os.environ.get('GENRANK_API_BASE', 'https://www.genrank.com/api/v2').rstrip('/')
KINDS = {'cafe': 'places-cafes', 'dining': 'places-dining'}
KST = datetime.timezone(datetime.timedelta(hours=9))


def load_module(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def latest_sunday_kst(now=None):
    """GenRank 주간 측정의 week_start — 한국 시간 기준 가장 최근 일요일."""
    now = now or datetime.datetime.now(datetime.timezone.utc)
    day = now.astimezone(KST).date()
    back = (day.weekday() + 1) % 7  # 월=1 … 토=6, 일=0
    return day - datetime.timedelta(days=back)


def week_label(week_start):
    iso = week_start.isocalendar()
    return f'{iso[0]}-{iso[1]:02d}'


def default_regions_path():
    canonical = os.path.join(HERE, 'source', 'nationwide-regions.json')
    if os.path.exists(canonical):
        return canonical
    src = os.path.join(HERE, 'source')
    candidates = sorted(d for d in os.listdir(src) if d.startswith('genrank-'))
    for d in reversed(candidates):
        p = os.path.join(src, d, 'nationwide-regions.json')
        if os.path.exists(p):
            return p
    raise SystemExit('전국 지역 목록(scripts/source/nationwide-regions.json)을 찾지 못했습니다')


def fetch_question(leaf, slug, key, stats):
    url = f'{BASE}/questions/{leaf}--{slug}/results?' + urllib.parse.urlencode({'language': 'ko'})
    req = urllib.request.Request(
        url,
        headers={'Authorization': 'Bearer ' + key, 'Accept': 'application/json', 'User-Agent': 'anboin-weekly-refresh/1.0'},
    )
    for attempt in range(5):
        try:
            with urllib.request.urlopen(req, timeout=40) as r:
                stats['calls'] += 1
                return json.loads(r.read().decode('utf-8'))
        except urllib.error.HTTPError as e:
            if e.code == 429:
                reset = e.headers.get('X-Ratelimit-Reset')
                wait = max(2.0, (float(reset) - time.time()) + 1.0) if reset else 20.0
                time.sleep(min(wait, 75))
                continue
            if e.code in (500, 502, 503, 504):
                time.sleep(1.5 * (attempt + 1))
                continue
            raise RuntimeError(f'genrank {e.code} for {leaf}--{slug}')
        except Exception:
            time.sleep(1.5 * (attempt + 1))
            if attempt == 4:
                raise RuntimeError(f'genrank network error for {leaf}--{slug}')
    raise RuntimeError(f'genrank retries exhausted for {leaf}--{slug}')


def seed_coords_from_existing(existing_path, cache_dir):
    """지난주 전국 캐시의 (지역|업종|엔티티) → 좌표를 이번 주 캐시의 출발점으로 옮긴다."""
    coords = {}
    if os.path.exists(existing_path):
        data = json.load(open(existing_path, encoding='utf-8'))
        for region in data.get('regions', []):
            slug = region['slug']
            for kind, k in region.get('kinds', {}).items():
                for s in k.get('stores', []):
                    pid, _name, place_name, lat, lng, _models, _rank, eid, cat = s
                    coords[f'{slug}|{kind}|{eid}'] = {
                        'done': True,
                        'hit': {
                            'placeId': str(pid),
                            'placeName': place_name,
                            'cat': cat,
                            'address': '',
                            'road': '',
                            'lat': round(float(lat), 6),
                            'lng': round(float(lng), 6),
                            'match': 'carry-over',
                            'catOk': True,
                        },
                        'tried': [],
                    }
    json.dump(coords, open(os.path.join(cache_dir, 'coords.json'), 'w', encoding='utf-8'), ensure_ascii=False)
    kw_path = os.path.join(cache_dir, 'kw.json')
    if not os.path.exists(kw_path):
        json.dump({}, open(kw_path, 'w', encoding='utf-8'))
    return coords


def match_new_entities(cache_dir, regions, kakao_key, max_calls, cm):
    """이어받지 못한 새 엔티티만 카카오 로컬 키워드 검색으로 좌표를 찾는다."""
    coords_path = os.path.join(cache_dir, 'coords.json')
    kw_path = os.path.join(cache_dir, 'kw.json')
    coords = json.load(open(coords_path, encoding='utf-8'))
    kw = json.load(open(kw_path, encoding='utf-8'))
    mentions = cm.load_mentions(cache_dir)
    by_slug = {r['slug']: r for r in regions}
    stats = {'calls': 0, 'new_matched': 0, 'new_unmatched': 0, 'pending': 0}
    keys = sorted(mentions.keys(), key=lambda k: (-mentions[k]['models'], mentions[k]['rank'] if mentions[k]['rank'] is not None else 99))

    def save():
        tmp = coords_path + '.tmp'
        json.dump(coords, open(tmp, 'w', encoding='utf-8'), ensure_ascii=False)
        os.replace(tmp, coords_path)
        tmp = kw_path + '.tmp'
        json.dump(kw, open(tmp, 'w', encoding='utf-8'), ensure_ascii=False)
        os.replace(tmp, kw_path)

    for key in keys:
        if coords.get(key, {}).get('done'):
            continue
        ent = mentions[key]
        region = by_slug.get(ent['region'])
        if not region:
            coords[key] = {'done': True, 'hit': None, 'tried': [], 'why': 'no-region'}
            continue
        if stats['calls'] >= max_calls:
            stats['pending'] += 1
            continue
        variants = cm.build_variants(ent['name'])
        tried, hit = [], None
        for q in variants:
            if q not in kw:
                if stats['calls'] >= max_calls:
                    break
                try:
                    res = cm.kakao_kw(q, kakao_key)
                    kw[q] = cm.trim_docs(res.get('documents', []))
                except Exception:
                    kw[q] = []
                stats['calls'] += 1
                time.sleep(0.05)
            tried.append(q)
            hit = cm.pick_hit(ent['name'], kw[q], region, regions, ent['kind'])
            if hit:
                break
        done = bool(hit) or all(v in tried for v in variants)
        coords[key] = {'done': done, 'hit': hit, 'tried': tried}
        if hit:
            stats['new_matched'] += 1
        elif done:
            stats['new_unmatched'] += 1
        else:
            stats['pending'] += 1
        if stats['calls'] and stats['calls'] % 200 == 0:
            save()
    save()
    return stats


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--week-start', default=None, help='대상 주 시작일 YYYY-MM-DD (일요일). 비우면 가장 최근 일요일')
    ap.add_argument('--regions', default=None, help='지역 목록 JSON (기본 scripts/source/nationwide-regions.json)')
    ap.add_argument('--cache-dir', default=None, help='질문·좌표 캐시 디렉터리 (기본 scripts/.cache/weekly/<주>)')
    ap.add_argument('--out', default=os.path.join(ROOT, 'lib', 'data', 'genrank-nationwide-ai.json'))
    ap.add_argument('--existing', default=os.path.join(ROOT, 'lib', 'data', 'genrank-nationwide-ai.json'),
                    help='지난주 전국 캐시 — 좌표 이어받기용')
    ap.add_argument('--source-dir', default=None, help='이번 주 지역 목록을 남길 디렉터리 (기본 scripts/source/genrank-<주>)')
    ap.add_argument('--max-kakao-calls', type=int, default=1200)
    ap.add_argument('--skip-kakao', action='store_true')
    ap.add_argument('--dry-run', action='store_true', help='수집·조인까지만 하고 출력 파일은 쓰지 않음')
    args = ap.parse_args()

    week_start = datetime.date.fromisoformat(args.week_start) if args.week_start else latest_sunday_kst()
    week = week_label(week_start)
    ws = week_start.isoformat()
    regions_path = args.regions or default_regions_path()
    cache_dir = args.cache_dir or os.path.join(HERE, '.cache', 'weekly', week)
    os.makedirs(cache_dir, exist_ok=True)
    regions = json.load(open(regions_path, encoding='utf-8'))

    key = os.environ.get('GENRANK_API_KEY', '').strip()
    if not key:
        print('GENRANK_API_KEY 가 없어 주간 갱신을 건너뜁니다. GitHub Actions 에서는 secrets.GENRANK_API_KEY 를 설정하세요.')
        return 0

    # 1) 이번 주 질문 140개 수집 (이어 받기)
    stats = {'calls': 0}
    fetched_new = 0
    for region in regions:
        slug = region['slug']
        for _kind, leaf in KINDS.items():
            out = os.path.join(cache_dir, f'q-{leaf}--{slug}.json')
            if os.path.exists(out):
                continue
            data = fetch_question(leaf, slug, key, stats)
            got_ws = data.get('week_start')
            if got_ws != ws:
                print(f'GenRank 에 아직 {week}주({ws}) 답변이 게시되지 않았습니다 (응답 week_start={got_ws}). '
                      f'게시된 뒤에 다시 실행하세요. 변경 없음.')
                return 0
            json.dump(data, open(out, 'w', encoding='utf-8'), ensure_ascii=False)
            fetched_new += 1
            time.sleep(0.25)

    q_files = sorted(f for f in os.listdir(cache_dir) if f.startswith('q-') and f.endswith('.json'))
    expected = len(regions) * len(KINDS)
    if len(q_files) < expected:
        print(f'질문 파일이 부족합니다 ({len(q_files)}/{expected}). 변경 없음.')
        return 1
    first_q = json.load(open(os.path.join(cache_dir, q_files[0]), encoding='utf-8'))
    models = [m.get('name') for m in first_q.get('models', []) if m.get('name')]
    methodology = str(first_q.get('methodology_version') or '7.2')
    measured_at = (first_q.get('meta') or {}).get('measured_at') or ''

    # 2) 좌표 이어받기 + 새 엔티티만 카카오 매칭
    seeded = seed_coords_from_existing(args.existing, cache_dir)
    kakao_key = os.environ.get('KAKAO_REST_API_KEY', '').strip()
    kakao_stats = None
    if not args.skip_kakao and kakao_key:
        cm = load_module('coords_mod', os.path.join(HERE, 'collect-nationwide-coords.py'))
        kakao_stats = match_new_entities(cache_dir, regions, kakao_key, args.max_kakao_calls, cm)
        print(f"kakao: new matched={kakao_stats['new_matched']} unmatched={kakao_stats['new_unmatched']} "
              f"pending={kakao_stats['pending']} calls={kakao_stats['calls']}")
    elif not args.skip_kakao:
        print('KAKAO_REST_API_KEY 가 없어 새로 등장한 가게의 좌표는 찾지 못했습니다 (지난주 좌표만 이어 받음).')

    # 3) 이번 주 지역 목록 남기기
    source_dir = args.source_dir or os.path.join(HERE, 'source', f'genrank-{week}')
    os.makedirs(source_dir, exist_ok=True)
    shutil.copyfile(regions_path, os.path.join(source_dir, 'nationwide-regions.json'))

    if args.dry_run:
        print(f'dry-run: {week} ({ws}) 질문 {len(q_files)}개 · 이어받은 좌표 {len(seeded)}개 · 새 수집 {fetched_new}건. 출력 파일은 쓰지 않음.')
        return 0

    # 4) 전국 캐시 빌드
    ba = load_module('build_nationwide', os.path.join(HERE, 'build-nationwide-ai.py'))
    today_kst = datetime.datetime.now(KST).date().isoformat()
    meta = ba.build(
        cache_dir=cache_dir,
        regions_path=os.path.join(source_dir, 'nationwide-regions.json'),
        out_path=args.out,
        week=week,
        week_start=ws,
        measured_at=measured_at,
        generated_at=today_kst,
        models=models or None,
        methodology=methodology,
        note=f'GenRank {week}주 지역 질문(카페·음식점) 답변에서 6개 모델이 이름을 부른 가게를 카카오 로컬 키워드 검색 좌표와 매칭한 전국 캐시. weekly-genrank-refresh 워크플로가 자동 갱신하며, 병합 전 검토를 위해 PR 로 올립니다.',
    )
    print(f'주간 갱신 완료: week={meta["week"]} ({meta["weekStart"]}) regions={meta["regionCount"]} '
          f'mentions={meta["mentions"]} matched={meta["matched"]} (boundary={meta["boundaryMatched"]}) new_fetched={fetched_new}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
