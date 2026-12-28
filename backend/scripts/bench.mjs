/**
 * Rust 后端 HTTP 性能基准（只读场景，无写副作用）。
 *
 * 用法：
 *   node scripts/bench.mjs --base http://localhost:3002 --label rust
 *
 * 输出 JSON 到 stdout，便于汇总对比；也支持传 --base 对比不同端口/构建版本。
 *
 * 管理员口令来源（优先级从高到低，脚本内不写死明文口令）：
 *   --password 参数 > 环境变量 BENCH_ADMIN_PASSWORD / ADMIN_PASS > backend/.env 的 SMOKE_ADMIN_PASS
 */
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ENV_PATH = join(__dirname, '..', '.env');

const args = process.argv.slice(2);
const getArg = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : def;
};

function readEnvValue(key) {
  if (!existsSync(ENV_PATH)) return '';
  for (const line of readFileSync(ENV_PATH, 'utf8').split('\n')) {
    const m = line.match(new RegExp(`^\\s*${key}\\s*=\\s*(.*)$`));
    if (m) {
      const raw = m[1].trim();
      if ((raw.startsWith('"') && raw.endsWith('"')) || (raw.startsWith("'") && raw.endsWith("'"))) {
        return raw.slice(1, -1);
      }
      return raw;
    }
  }
  return '';
}

const BASE = getArg('base', 'http://localhost:3002').replace(/\/$/, '');
const LABEL = getArg('label', 'backend');
const USER = getArg('user', process.env.ADMIN_USER || readEnvValue('SMOKE_ADMIN_USER') || 'admin');
const PASSWORD =
  getArg('password', '') ||
  process.env.BENCH_ADMIN_PASSWORD ||
  process.env.ADMIN_PASS ||
  readEnvValue('SMOKE_ADMIN_PASS');
const CONCURRENCY = Number(getArg('concurrency', '16'));
const REQUESTS = Number(getArg('requests', '400'));
const WARMUP = Number(getArg('warmup', '40'));

async function req(path, token) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE}${path}`, { headers });
  await res.arrayBuffer();
  return res.status;
}

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[idx];
}

async function runScenario(name, pathFn, token) {
  // 预热（预热阶段的偶发异常不计入正式统计）
  await Promise.all(
    Array.from({ length: WARMUP }, async (_, i) => {
      try {
        await req(pathFn(i), token);
      } catch {
        // 忽略预热请求异常：正式压测阶段会统计 errors
      }
    })
  );

  const latencies = [];
  let ok = 0;
  let errors = 0;
  let next = 0;
  const t0 = performance.now();

  const worker = async () => {
    while (true) {
      const i = next++;
      if (i >= REQUESTS) break;
      const s = performance.now();
      try {
        const status = await req(pathFn(i), token);
        latencies.push(performance.now() - s);
        if (status >= 200 && status < 300) ok++;
        else errors++;
      } catch {
        errors++;
        latencies.push(performance.now() - s);
      }
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  const elapsed = performance.now() - t0;
  latencies.sort((a, b) => a - b);
  const sum = latencies.reduce((a, b) => a + b, 0);
  return {
    scenario: name,
    requests: REQUESTS,
    concurrency: CONCURRENCY,
    ok,
    errors,
    elapsed_ms: Math.round(elapsed),
    qps: +(REQUESTS / (elapsed / 1000)).toFixed(1),
    avg_ms: +(sum / (latencies.length || 1)).toFixed(2),
    p50_ms: +percentile(latencies, 50).toFixed(2),
    p90_ms: +percentile(latencies, 90).toFixed(2),
    p95_ms: +percentile(latencies, 95).toFixed(2),
    p99_ms: +percentile(latencies, 99).toFixed(2),
    max_ms: +percentile(latencies, 100).toFixed(2),
  };
}

async function main() {
  if (!PASSWORD) {
    console.error('缺少管理员口令：请传 --password，或设环境变量 ADMIN_PASS / BENCH_ADMIN_PASSWORD，或在 backend/.env 配 SMOKE_ADMIN_PASS');
    process.exit(1);
  }
  // 取管理员 token（供认证读场景使用）
  let token = '';
  try {
    const login = await fetch(`${BASE}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: USER, password: PASSWORD }),
    });
    const body = await login.json();
    token = body.token || '';
  } catch (err) {
    console.error('登录请求异常:', err?.message || err);
    process.exit(1);
  }
  if (!token) {
    console.error('登录失败，无法获取 admin token（请检查账号口令或登录限流设置）');
    process.exit(1);
  }

  const mixedPaths = [
    '/api/v1/posts?page=1&perPage=20',
    '/api/v1/categories',
    '/api/v1/tags',
    '/api/v1/pages',
    '/api/v1/settings',
    '/feed.xml',
  ];

  const scenarios = [
    await runScenario('health', () => '/api/health'),
    await runScenario('posts:list(anonymous)', () => '/api/v1/posts?page=1&perPage=20'),
    await runScenario('posts:list(authed)', () => '/api/v1/posts?page=1&perPage=20', token),
    await runScenario('mixed-read', (i) => mixedPaths[i % mixedPaths.length], token),
    await runScenario('feed.xml', () => '/feed.xml'),
  ];

  console.log(JSON.stringify({ label: LABEL, base: BASE, scenarios }, null, 2));
}

main().catch((e) => { console.error(e); process.exit(1); });
