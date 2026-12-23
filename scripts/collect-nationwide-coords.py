#!/usr/bin/env python3
"""전국 GenRank AI 언급 가게 → 카카오 로컬 좌표 매칭 수집기.

입력
  - scripts/.cache/nationwide/q-*.json  (collect-genrank-nationwide.py 원본 응답)
  - scripts/source/genrank-2026-51/nationwide-regions.json (70개 지역)
출력(캐시, gitignored)
  - scripts/.cache/nationwide/kw.json      : 검색어 → 카카오 키워드 검색 문서(요약)
  - scripts/.cache/nationwide/coords.json  : "{regionSlug}|{kind}|{entityId}" → {tried, hit}
매칭 규칙
  - 이번 주(2026-51) 6개 모델 답변의 role=answer 엔티티만 대상.
  - 카카오 키워드 검색 결과 중 주소(address_name)가 해당 시군구와 일치하고,
    이름이 완전일치·포함·토큰·퍼지(보수적) 중 하나로 맞는 첫 후보를 좌표로 채택.
  - 한 번에 호출 한도를 --max-calls 로 제한(이어 받기). KAKAO_REST_API_KEY 는 환경변수만.
"""
import argparse
import concurrent.futures
import json
import math
import os
import re
import sys
import threading
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
CACHE = os.path.join(HERE, '.cache', 'nationwide')
BASE_URL = 'https://dapi.kakao.com/v2/local/search/keyword.json'

GEN_WORDS = {'카페', '커피', '식당', '베이커리', 'cafe', 'coffee', 'bar', '베이글', '제과', '디저트',
             '플래그십', 'in', 'and', 'the', '스튜디오', '하우스', '커피하우스', '커피숍', '베이커리카페',
             '카페거리', '커피전문점', '음식점', '본점', '지점', '호점', '직영점', '직영', '별관', '본관', '점'}
BRANCH = ('본점', '지점', '호점', '직영점', '직영', '별관', '본관', '점', '플래그십')
SIDO_TOKENS = {'서울', '부산', '대구', '인천', '광주', '대전', '울산', '세종', '경기', '강원', '충북',
               '충남', '전북', '전남', '경북', '경남', '제주'}
# 카카오 주소의 시도 접두 토큰(짧은 이름 + 정식 이름 + 통합특별시 같은 별칭)
SIDO_ALIASES = {
    '서울': ['서울', '서울특별시'], '부산': ['부산', '부산광역시'], '대구': ['대구', '대구광역시'],
    '인천': ['인천', '인천광역시'], '광주': ['광주', '광주광역시', '전남광주통합특별시'],
    '대전': ['대전', '대전광역시'], '울산': ['울산', '울산광역시'], '세종': ['세종', '세종특별자치시'],
    '경기': ['경기', '경기도'], '강원': ['강원', '강원특별자치도', '강원도'],
    '충북': ['충북', '충청북도'], '충남': ['충남', '충청남도'],
    '전북': ['전북', '전북특별자치도', '전라북도'], '전남': ['전남', '전라남도', '전남광주통합특별시'],
    '경북': ['경북', '경상북도'], '경남': ['경남', '경상남도'],
    '제주': ['제주', '제주특별자치도'],
}


def tokens(name):
    s = unicodedata.normalize('NFKC', name).lower()
    return re.findall(r'[0-9a-z가-힣]+', s)


def norm(name):
    return ''.join(tokens(name))


def similarity(a, b):
    l, r = list(a), list(b)
    w = max(len(l), len(r))
    if not w:
        return 1.0
    prev = list(range(len(r) + 1))
    for i, ch in enumerate(l):
        cur = [i + 1]
        for j, t in enumerate(r):
            cur.append(min(cur[j] + 1, prev[j + 1] + 1, prev[j] + (ch != t)))
        prev = cur
    return 1 - prev[len(r)] / w


def match_detail(cand, place):
    """후보 이름과 카카오 장소명의 보수적 매칭. 반환: exact/contained/token/fuzzy/fuzzy_core/None"""
    a, b = norm(cand), norm(place)
    if not a or not b:
        return None
    if a == b:
        return 'exact'
    if len(a) >= 2 and a in b:
        extra = b.replace(a, '', 1)
        if extra == '' or all(t in GEN_WORDS or t in SIDO_TOKENS or t.endswith(BRANCH) or t.isdigit() or len(t) == 1 for t in tokens(extra)):
            return 'contained'
    if len(b) >= 2 and b in a:
        extra = a.replace(b, '', 1)
        if extra == '' or all(t in GEN_WORDS or t in SIDO_TOKENS or t.endswith(BRANCH) or t.isdigit() or len(t) == 1 for t in tokens(extra)):
            return 'contained'
    for t in tokens(cand):
        if len(t) >= 4 and t not in GEN_WORDS and t not in SIDO_TOKENS and not t.endswith(BRANCH) and t in b:
            return 'token'
    for t in tokens(place):
        if len(t) >= 4 and t not in GEN_WORDS and t not in SIDO_TOKENS and not t.endswith(BRANCH) and t in a:
            return 'token'
    if abs(len(a) - len(b)) <= 2 and similarity(a, b) >= 0.8:
        return 'fuzzy'
    return None


def cat_ok(category, kind):
    if kind == 'cafe':
        return '카페' in category or '제과' in category or '베이커리' in category or '디저트' in category
    return '음식점' in category and '카페' not in category


def resolve_region(address, regions):
    toks = set((address or '').split())
    hits = []
    for r in regions:
        aliases = SIDO_ALIASES.get(r['sido'], [r['sido']])
        if not any(a in toks for a in aliases):
            continue
        # 시도 단위 지역(제주·세종·울산)은 시도 토큰만으로 판정, 시군구는 이름 토큰까지 확인
        if r.get('level') == 'sido' or all(t in toks for t in r['name'].split()):
            hits.append(r)
    if not hits:
        return None
    # 구체적인 이름(예: '성남시 분당구')을 먼저
    hits.sort(key=lambda r: -(len(r['name']) if r.get('level') != 'sido' else 0))
    return hits[0]


def build_variants(name):
    """검색어 후보 순서: 괄호 제거 이름 → 원래 이름 → 괄호 안 이름 → 특징 토큰"""
    n = unicodedata.normalize('NFKC', name).strip()
    out = []

    def add(v):
        v = re.sub(r'\s+', ' ', (v or '')).strip(' -·,')
        if len(v) >= 2 and v not in out:
            out.append(v)

    inners = re.findall(r'[\(（]([^\)）]*)[\)）]', n)
    cleaned = re.sub(r'\s*[\(（][^\)）]*[\)）]\s*', ' ', n).strip()
    add(cleaned)
    add(n)
    for inner in inners:
        # 설명이 섞인 괄호(예: '롯데백화점 안산점 신관 5층')는 검색어로 쓰지 않는다
        if len(inner) <= 16 and inner.count(' ') <= 2:
            add(inner)
    for t in tokens(cleaned):
        if len(t) >= 3 and t not in GEN_WORDS and t not in SIDO_TOKENS and not t.endswith(BRANCH):
            add(t)
            break
    return out[:4]


def kakao_kw(query, key):
    url = BASE_URL + '?' + urllib.parse.urlencode({'query': query, 'size': 15})
    req = urllib.request.Request(url, headers={'Authorization': 'KakaoAK ' + key})
    with urllib.request.urlopen(req, timeout=25) as r:
        return json.loads(r.read().decode('utf-8'))


def trim_docs(docs):
    out = []
    for d in docs:
        out.append({
            'id': d.get('id'), 'place_name': d.get('place_name'), 'category_name': d.get('category_name'),
            'category_group_code': d.get('category_group_code'), 'address_name': d.get('address_name'),
            'road_address_name': d.get('road_address_name'), 'x': d.get('x'), 'y': d.get('y'),
            'place_url': d.get('place_url'), 'phone': d.get('phone'),
        })
    return out


def pick_hit(name, docs, region, regions, kind):
    cands = []
    for idx, d in enumerate(docs):
        mk = match_detail(name, d.get('place_name', ''))
        if not mk:
            continue
        rr = resolve_region(d.get('address_name', ''), regions)
        if not rr or rr['slug'] != region['slug']:
            continue
        ok = cat_ok(d.get('category_name', ''), kind)
        rank = {'exact': 0, 'contained': 1, 'token': 2, 'fuzzy': 3}[mk]
        cands.append((0 if ok else 1, rank, idx, mk, ok, d))
    if not cands:
        return None
    cands.sort(key=lambda c: (c[0], c[1], c[2]))
    _, rank, _, mk, ok, d = cands[0]
    try:
        lat, lng = float(d['y']), float(d['x'])
    except (TypeError, ValueError, KeyError):
        return None
    return {
        'placeId': str(d['id']), 'placeName': d.get('place_name'), 'cat': d.get('category_name'),
        'address': d.get('address_name'), 'road': d.get('road_address_name'),
        'lat': round(lat, 6), 'lng': round(lng, 6), 'match': mk, 'catOk': ok,
        'placeUrl': d.get('place_url'), 'phone': d.get('phone'),
    }


def load_mentions(qdir):
    """(regionSlug, kind, entityId) → {name, slug, models, rank}"""
    out = {}
    for fn in sorted(os.listdir(qdir)):
        if not fn.startswith('q-') or not fn.endswith('.json'):
            continue
        m = re.match(r'q-(places-cafes|places-dining)--(.+)\.json', fn)
        if not m:
            continue
        leaf, slug = m.group(1), m.group(2)
        kind = 'cafe' if leaf == 'places-cafes' else 'dining'
        d = json.load(open(os.path.join(qdir, fn), encoding='utf-8'))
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
        for i, mm in mentions.items():
            out[f'{slug}|{kind}|{i}'] = {'region': slug, 'kind': kind, **mm}
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--max-calls', type=int, default=2500)
    ap.add_argument('--max-seconds', type=float, default=250)
    ap.add_argument('--workers', type=int, default=6)
    ap.add_argument('--batch', type=int, default=300)
    ap.add_argument('--quiet', action='store_true')
    args = ap.parse_args()

    key = os.environ.get('KAKAO_REST_API_KEY', '').strip()
    if not key:
        print('KAKAO_REST_API_KEY missing', file=sys.stderr)
        sys.exit(1)

    regions = json.load(open(os.path.join(HERE, 'source', 'genrank-2026-51', 'nationwide-regions.json'), encoding='utf-8'))
    regions_by_slug = {r['slug']: r for r in regions}
    mentions = load_mentions(CACHE)
    kw_path = os.path.join(CACHE, 'kw.json')
    coords_path = os.path.join(CACHE, 'coords.json')
    kw_cache = json.load(open(kw_path, encoding='utf-8')) if os.path.exists(kw_path) else {}
    coords = json.load(open(coords_path, encoding='utf-8')) if os.path.exists(coords_path) else {}

    t0 = time.time()
    calls = 0

    def save():
        json.dump(kw_cache, open(kw_path + '.tmp', 'w', encoding='utf-8'), ensure_ascii=False)
        os.replace(kw_path + '.tmp', kw_path)
        json.dump(coords, open(coords_path + '.tmp', 'w', encoding='utf-8'), ensure_ascii=False)
        os.replace(coords_path + '.tmp', coords_path)

    keys = sorted(mentions.keys(), key=lambda k: (-mentions[k]['models'], mentions[k]['rank'] if mentions[k]['rank'] is not None else 99))
    for k in keys:
        ent = mentions[k]
        if not regions_by_slug.get(ent['region']):
            coords[k] = {'done': True, 'hit': None, 'tried': [], 'why': 'no-region'}

    def evaluate_cached():
        """캐시에 답이 있는 검색어를 순서대로 평가해 hit/완료를 갱신한다."""
        changed = False
        for k in keys:
            st = coords.get(k)
            if st and st.get('done'):
                continue
            ent = mentions[k]
            region = regions_by_slug[ent['region']]
            variants = build_variants(ent['name'])
            tried = list(st.get('tried', [])) if st else []
            hit = st.get('hit') if st else None
            for q in variants:
                if q in tried:
                    continue
                if q not in kw_cache:
                    break  # 다음 검색어는 아직 API로 받지 않음
                tried.append(q)
                h = pick_hit(ent['name'], kw_cache[q], region, regions, ent['kind'])
                changed = True
                if h:
                    hit = h
                    break
            coords[k] = {'done': bool(hit) or all(v in tried for v in variants), 'hit': hit, 'tried': tried}
        return changed

    def fetch_one(q, lock):
        nonlocal calls
        try:
            res = kakao_kw(q, key)
            docs = trim_docs(res.get('documents', []))
        except urllib.error.HTTPError as e:
            if e.code == 429:
                return ('429', q, None)
            return (f'http{e.code}', q, None)
        except Exception as e:  # network
            return ('net', q, str(e))
        with lock:
            calls += 1
            kw_cache[q] = docs
            if calls % 200 == 0:
                save()
                print(f'  calls={calls} kw_cache={len(kw_cache)} elapsed={time.time()-t0:.0f}s', flush=True)
        return ('ok', q, docs)

    lock = threading.Lock()
    rate_limited = False
    while True:
        evaluate_cached()
        # 아직 완료되지 않은 엔티티의 '다음 검색어' 하나씩 모은다
        needed = []
        for k in keys:
            st = coords.get(k)
            if st and st.get('done'):
                continue
            ent = mentions[k]
            variants = build_variants(ent['name'])
            tried = st.get('tried', []) if st else []
            nxt = next((q for q in variants if q not in tried), None)
            if nxt and nxt not in kw_cache and nxt not in needed:
                needed.append(nxt)
        if not needed or rate_limited:
            break
        remaining_calls = args.max_calls - calls
        remaining_time = args.max_seconds - (time.time() - t0)
        if remaining_calls <= 0 or remaining_time <= 2:
            break
        batch = needed[:min(remaining_calls, args.batch)]
        with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as ex:
            futs = [ex.submit(fetch_one, q, lock) for q in batch]
            for fut in concurrent.futures.as_completed(futs):
                status, q, info = fut.result()
                if status == '429':
                    print('  429 rate limited — stopping (resume later)', flush=True)
                    rate_limited = True
                elif status == 'ok':
                    pass
                elif status.startswith('http'):
                    kw_cache[q] = []  # 재시도 대상에서 제외(다음 실행 때 다시 평가되도록 done 아님)
                    print(f'  !! kakao {status} for {q!r}', flush=True)
                else:
                    print(f'  !! network {status} for {q!r}', flush=True)
        evaluate_cached()
        save()
        time.sleep(0.1)
        if time.time() - t0 > args.max_seconds:
            break
    evaluate_cached()
    save()
    done = sum(1 for k in mentions if coords.get(k, {}).get('done'))
    got = sum(1 for k in mentions if coords.get(k, {}).get('hit'))
    print(f'coords: done={done}/{len(mentions)} hit={got} calls_this_run={calls} elapsed={time.time()-t0:.0f}s')
    print(f'kw_cache={len(kw_cache)} queries')


if __name__ == '__main__':
    main()
