"""原生 asyncio keep-alive 基准（比 Node fetch 版更少的客户端调度噪声）。

口令来源（不在脚本里硬编码明文）：
  --password 参数 > 环境变量 BENCH_ADMIN_PASSWORD / ADMIN_PASS > backend/.env 的 SMOKE_ADMIN_PASS
"""
import asyncio
import json
import os
import statistics
import sys
import time
import urllib.request
from pathlib import Path

args = sys.argv[1:]


def get(name, default):
    return args[args.index('--' + name) + 1] if '--' + name in args else default


def read_env_value(key):
    env_path = Path(__file__).resolve().parent.parent / '.env'
    if not env_path.is_file():
        return ''
    for line in env_path.read_text(encoding='utf-8').splitlines():
        line = line.strip()
        if not line or line.startswith('#') or '=' not in line:
            continue
        k, _, v = line.partition('=')
        if k.strip() == key:
            v = v.strip()
            if len(v) >= 2 and v[0] == v[-1] and v[0] in ('"', "'"):
                return v[1:-1]
            return v
    return ''


BASE = get('base', 'http://localhost:3002')
LABEL = get('label', 'backend')
CONCURRENCY = int(get('concurrency', '32'))
REQUESTS = int(get('requests', '1600'))
WARMUP = int(get('warmup', '10'))
USER = get('user', os.environ.get('ADMIN_USER') or read_env_value('SMOKE_ADMIN_USER') or 'admin')
PASSWORD = (
    get('password', '')
    or os.environ.get('BENCH_ADMIN_PASSWORD')
    or os.environ.get('ADMIN_PASS')
    or read_env_value('SMOKE_ADMIN_PASS')
)
HOST, PORT = BASE.replace('http://', '').split('/')[0].split(':')
PORT = int(PORT)


def login_token():
    if not PASSWORD:
        raise SystemExit('缺少管理员口令：传 --password、设 ADMIN_PASS/BENCH_ADMIN_PASSWORD，或在 backend/.env 配 SMOKE_ADMIN_PASS')
    req = urllib.request.Request(
        BASE + '/api/v1/auth/login',
        data=json.dumps({'username': USER, 'password': PASSWORD}).encode(),
        headers={'Content-Type': 'application/json'})
    with urllib.request.urlopen(req, timeout=10) as r:
        return json.loads(r.read().decode())['token']


async def send(reader, writer, path, token):
    hdr = f'GET {path} HTTP/1.1\r\nHost: {HOST}:{PORT}\r\nConnection: keep-alive\r\n'
    if token:
        hdr += f'Authorization: Bearer {token}\r\n'
    writer.write((hdr + '\r\n').encode())
    await writer.drain()
    status = int((await reader.readline()).split()[1])
    cl = 0
    while True:
        line = await reader.readline()
        if line in (b'\r\n', b''):
            break
        k, _, v = line.decode('latin1').partition(':')
        if k.strip().lower() == 'content-length':
            cl = int(v.strip())
    if cl:
        await reader.readexactly(cl)
    return status


async def worker(idx, paths, token, count):
    reader, writer = await asyncio.open_connection(HOST, PORT)
    for _ in range(WARMUP):
        await send(reader, writer, paths[0], token)
    results = []
    for i in range(count):
        path = paths[(idx + i) % len(paths)]
        s = time.perf_counter()
        try:
            status = await send(reader, writer, path, token)
            ms = (time.perf_counter() - s) * 1000
            results.append(ms if 200 <= status < 300 else -1)
        except Exception:
            results.append(-1)
    writer.close()
    try:
        await writer.wait_closed()
    except Exception:
        pass
    return results


async def scenario(name, paths, token, concurrency, requests):
    per = requests // concurrency
    t0 = time.perf_counter()
    chunks = await asyncio.gather(*[worker(i, paths, token, per) for i in range(concurrency)])
    elapsed = time.perf_counter() - t0
    latencies = [x for chunk in chunks for x in chunk]
    good = sorted(x for x in latencies if x >= 0)
    errors = len(latencies) - len(good)

    def pct(p):
        return round(good[min(len(good) - 1, max(0, int((p / 100) * len(good)) - 1))], 2) if good else 0

    return {
        'scenario': name, 'requests': requests, 'concurrency': concurrency,
        'ok': len(good), 'errors': errors,
        'elapsed_ms': round(elapsed * 1000),
        'qps': round(requests / elapsed, 1),
        'avg_ms': round(statistics.mean(good), 2) if good else 0,
        'p50_ms': pct(50), 'p90_ms': pct(90), 'p95_ms': pct(95),
        'p99_ms': pct(99), 'max_ms': pct(100),
    }


async def main():
    token = login_token()
    scenarios = [
        await scenario('health', ['/api/health'], None, CONCURRENCY, REQUESTS),
        await scenario('posts:list(anonymous)', ['/api/v1/posts?page=1&perPage=20'], None, CONCURRENCY, REQUESTS),
        await scenario('posts:list(authed)', ['/api/v1/posts?page=1&perPage=20'], token, CONCURRENCY, REQUESTS),
        await scenario('mixed-read', [
            '/api/v1/posts?page=1&perPage=20', '/api/v1/categories', '/api/v1/tags',
            '/api/v1/pages', '/api/v1/settings', '/feed.xml'], token, CONCURRENCY, REQUESTS),
        await scenario('feed.xml', ['/feed.xml'], None, CONCURRENCY, REQUESTS),
    ]
    print(json.dumps({'label': LABEL, 'base': BASE, 'scenarios': scenarios}, indent=2))


asyncio.run(main())
