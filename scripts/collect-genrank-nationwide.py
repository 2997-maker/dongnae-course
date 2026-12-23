#!/usr/bin/env python3
"""전국 GenRank 2026-51주 지역 질문(카페·음식점) 1회 수집 스크립트.

- 대상: scripts/source/genrank-2026-51/nationwide-regions.json
  (전국 67개 시군구 + 시군구가 없는 제주·세종·울산 3개 시도 = 70개 지역)
- 각 지역 × (places-cafes, places-dining) 질문 결과를 GenRank API v2에서 받아
  scripts/.cache/nationwide/q-{leaf}--{slug}.json 에 원본 응답(JSON)을 저장한다.
- 이미 캐시가 있으면 건너뛴다(재실행 시 이어 받기). --reuse-dir 로 기존 프로브가
  받아 둔 같은 주(2026-51) 응답 파일을 재사용할 수 있다(API 호출 절약).
- GENRANK_API_KEY 는 셸 환경변수로만 읽고 출력·저장하지 않는다.
- 하루 한도(X-Quota-Remaining)와 분당 레이트 리밋(X-Ratelimit-*)을 지키며 호출한다.
"""
import argparse
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
BASE = os.environ.get('GENRANK_API_BASE', 'https://www.genrank.com/api/v2')
KINDS = {'cafe': 'places-cafes', 'dining': 'places-dining'}
WEEK_START = '2026-12-20'


def load_regions():
    path = os.path.join(HERE, 'source', 'genrank-2026-51', 'nationwide-regions.json')
    return json.load(open(path, encoding='utf-8'))


def fetch_question(slug_leaf, slug_region, key, stats):
    """질문 결과 1건. 200이면 data 객체를 돌려준다."""
    path = f'questions/{slug_leaf}--{slug_region}/results'
    url = BASE + '/' + path + '?' + urllib.parse.urlencode({'language': 'ko'})
    req = urllib.request.Request(
        url,
        headers={
            'Authorization': 'Bearer ' + key,
            'Accept': 'application/json',
            'User-Agent': 'anboin-v51-nationwide/1.0',
        },
    )
    for attempt in range(5):
        try:
            with urllib.request.urlopen(req, timeout=40) as r:
                body = r.read()
                hdr = {k.lower(): v for k, v in r.headers.items()}
                stats['calls'] += 1
                return json.loads(body.decode('utf-8')), hdr
        except urllib.error.HTTPError as e:
            hdr = {k.lower(): v for k, v in e.headers.items()}
            if e.code == 429:
                reset = hdr.get('x-ratelimit-reset')
                wait = max(2.0, (float(reset) - time.time()) + 1.0) if reset else 20.0
                print(f'  429 rate limited — sleeping {wait:.1f}s', flush=True)
                time.sleep(min(wait, 75))
                continue
            if e.code in (500, 502, 503, 504):
                stats['errors'] += 1
                time.sleep(1.5 * (attempt + 1))
                continue
            body = e.read().decode('utf-8', 'replace')[:200]
            raise RuntimeError(f'genrank {e.code}: {body}')
        except Exception as e:  # network hiccup
            stats['errors'] += 1
            time.sleep(1.5 * (attempt + 1))
            if attempt == 4:
                raise RuntimeError(f'genrank network error: {e}')
    raise RuntimeError('genrank retries exhausted')


def pace(hdr, stats):
    """남은 레이트 리밋을 보고 다음 호출 전에 잠깐 쉰다."""
    remaining = hdr.get('x-ratelimit-remaining')
    reset = hdr.get('x-ratelimit-reset')
    try:
        remaining = int(remaining)
    except (TypeError, ValueError):
        remaining = None
    if remaining is not None and remaining <= 1 and reset:
        wait = max(1.0, (float(reset) - time.time()) + 1.0)
        time.sleep(min(wait, 70))
    else:
        time.sleep(0.4)
    stats['quota_remaining'] = hdr.get('x-quota-remaining', stats.get('quota_remaining'))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--cache-dir', default=os.path.join(HERE, '.cache', 'nationwide'))
    ap.add_argument('--reuse-dir', action='append', default=None,
                    help='기존 {status,headers,data} 래퍼 파일이 있는 디렉터리 (재사용)')
    ap.add_argument('--max-calls', type=int, default=200)
    ap.add_argument('--quota-floor', type=int, default=80,
                    help='X-Quota-Remaining 이 이 값 아래로 내려가면 중단')
    args = ap.parse_args()

    key = os.environ.get('GENRANK_API_KEY', '').strip()
    if not key:
        print('GENRANK_API_KEY missing', file=sys.stderr)
        sys.exit(1)

    os.makedirs(args.cache_dir, exist_ok=True)
    regions = load_regions()
    reuse_dirs = args.reuse_dir if args.reuse_dir is not None else [
        os.path.abspath(os.path.join(ROOT, '..', 'genrank-abc-probe', 'data')),
    ]

    stats = {'calls': 0, 'errors': 0, 'reused': 0, 'skipped': 0, 'todo': 0}
    quota_remaining = None

    tasks = [(r, kind, leaf) for r in regions for kind, leaf in KINDS.items()]
    for region, kind, leaf in tasks:
        slug = region['slug']
        out = os.path.join(args.cache_dir, f'q-{leaf}--{slug}.json')
        if os.path.exists(out):
            stats['skipped'] += 1
            continue
        # 재사용: 같은 주 응답이 있는 기존 프로브 캐시에서 가져온다
        reused = False
        for d in reuse_dirs:
            src = os.path.join(d, f'q-{leaf}--{slug}.json')
            if not os.path.exists(src):
                continue
            raw = json.load(open(src, encoding='utf-8'))
            data = raw.get('data', raw) if isinstance(raw, dict) else raw
            if raw.get('status', 200) != 200 or not isinstance(data, dict) or 'responses' not in data:
                continue
            if data.get('week_start') != WEEK_START:
                continue
            json.dump(data, open(out, 'w', encoding='utf-8'), ensure_ascii=False)
            stats['reused'] += 1
            reused = True
            print(f"reuse {leaf}--{slug} ({data['question']['text']})", flush=True)
            break
        if reused:
            continue
        if stats['calls'] >= args.max_calls:
            stats['todo'] += 1
            continue
        if quota_remaining is not None and quota_remaining <= args.quota_floor:
            stats['todo'] += 1
            continue
        data, hdr = fetch_question(leaf, slug, key, stats)
        if data.get('week_start') != WEEK_START:
            print(f"  ! {slug} {kind}: week_start={data.get('week_start')} (expected {WEEK_START})", flush=True)
        json.dump(data, open(out, 'w', encoding='utf-8'), ensure_ascii=False)
        pace(hdr, stats)
        qr = hdr.get('x-quota-remaining')
        quota_remaining = int(qr) if qr is not None else quota_remaining
        n_ent = len({e['id'] for r in data.get('responses', []) for e in r.get('entities', []) if e.get('role') == 'answer'})
        print(f"{leaf}--{slug}: {data['question']['text']} | entities={n_ent} | quota_remaining={quota_remaining}", flush=True)

    total = len(tasks)
    remain = sum(1 for r, k, l in tasks if not os.path.exists(os.path.join(args.cache_dir, f'q-{l}--{r["slug"]}.json')))
    print(f'done: total={total} cached={total - remain} skipped={stats["skipped"]} reused={stats["reused"]} calls={stats["calls"]} errors={stats["errors"]} quota_remaining={stats.get("quota_remaining")} todo={remain}')


if __name__ == '__main__':
    main()
