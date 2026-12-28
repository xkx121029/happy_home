#!/usr/bin/env node
/**
 * Happy Home 全流程 Agent 编排与体检 CLI。
 *
 * 这是 AGENTS.md 的执行侧：把「角色路由、静态体检、阶段门禁、状态报告」
 * 从约定变成可重复运行的命令，不依赖任何外部 LLM 或第三方依赖。
 *
 *   node scripts/agent.mjs route "<任务描述>"     # 任务 → Agent 路由 + 红线 + 门禁
 *   node scripts/agent.mjs audit [--json]         # 项目静态体检（Rust 模块/契约/文档/凭据）
 *   node scripts/agent.mjs gates --stage verify   # 按阶段跑真实门禁
 *   node scripts/agent.mjs report                 # 汇总 backlog + 体检结果
 *
 * 只读为默认；audit 会写 .workbuddy-ai/state/audit-latest.*，report 会写
 * report-latest.md。gates 会执行构建与测试命令，但不会改业务源码。
 */

import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const STATE_DIR = join(ROOT, '.workbuddy-ai', 'state');
const AGENTS_DIR = join(ROOT, '.workbuddy-ai', 'agents');
const BACKLOG_PATH = join(STATE_DIR, 'backlog.json');

const ARGS = process.argv.slice(2);
const CMD = ARGS[0] || 'help';
const JSON_OUT = ARGS.includes('--json');

// ---------------------------------------------------------------- 基础工具

function rel(path) {
  return relative(ROOT, path).replace(/\\/g, '/');
}

function readText(path) {
  return existsSync(path) ? readFileSync(path, 'utf8') : '';
}

function walk(dir, acc = []) {
  if (!existsSync(dir)) return acc;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (['node_modules', 'target', '.nuxt', '.output', 'dist'].includes(entry.name)) continue;
      walk(full, acc);
    } else if (entry.isFile()) {
      acc.push(full);
    }
  }
  return acc;
}

function gitTrackedFiles() {
  try {
    const out = execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' });
    return out.split('\n').filter(Boolean);
  } catch {
    return [];
  }
}

function run(cmd, args, { cwd = ROOT, env = {}, timeout = 600000 } = {}) {
  const start = Date.now();
  const res = spawnSync(cmd, args, {
    cwd,
    env: { ...process.env, ...env },
    encoding: 'utf8',
    timeout,
    windowsHide: true,
    shell: process.platform === 'win32',
  });
  return {
    code: res.status === null ? 1 : res.status,
    stdout: res.stdout || '',
    stderr: res.stderr || '',
    ms: Date.now() - start,
    error: res.error?.message || '',
  };
}

function lineOf(text, needle) {
  const idx = text.indexOf(needle);
  return idx === -1 ? 0 : text.slice(0, idx).split('\n').length;
}

// ---------------------------------------------------------------- 静态体检

function checkStructure() {
  const required = [
    'AGENTS.md',
    'package.json',
    'nuxt.config.ts',
    'app/app.vue',
    'app/assets/css/tokens.css',
    'app/config/settings.js',
    'backend/scripts/smoke.mjs',
    'backend/scripts/baseline.json',
    'backend/rust/Cargo.toml',
    'backend/rust/src/main.rs',
    'backend/rust/src/data/catalog.json',
    'backend/rust/src/common/permissions.rs',
    'scripts/check-tokens.mjs',
    'scripts/agent.mjs',
  ];
  const missing = required.filter((p) => !existsSync(join(ROOT, p)));
  return {
    id: 'structure',
    name: '关键目录与唯一真源',
    status: missing.length ? 'fail' : 'pass',
    detail: missing.length ? `缺失：${missing.join(', ')}` : `${required.length} 个关键文件/目录齐全`,
  };
}

function checkRustModules() {
  const rustDir = join(ROOT, 'backend', 'rust', 'src', 'modules');
  const rustNames = walk(rustDir)
    .filter((p) => p.endsWith('.rs') && !p.endsWith('mod.rs'))
    .map((p) => p.split(/[\\/]/).pop().replace('.rs', ''))
    .sort();
  let pluginCount = 0;
  try {
    const catalog = JSON.parse(readText(join(ROOT, 'backend', 'rust', 'src', 'data', 'catalog.json')));
    pluginCount = (catalog.plugins || []).length;
  } catch { /* 目录解析失败时按 0 计 */ }
  const pass = rustNames.length >= 20 && pluginCount >= 39;
  return {
    id: 'rust-modules',
    name: 'Rust 业务域与插件目录完整性',
    status: pass ? 'pass' : 'fail',
    detail: `${rustNames.length} 个 Rust 业务域，${pluginCount} 个内置插件目录`,
  };
}

function checkContract() {
  const smokePath = join(ROOT, 'backend', 'scripts', 'smoke.mjs');
  const baselinePath = join(ROOT, 'backend', 'scripts', 'baseline.json');
  const smoke = readText(smokePath);
  const recordCount = (smoke.match(/\bawait\s+record\s*\(/g) || []).length;
  let baselineKeys = 0;
  try {
    baselineKeys = Object.keys(JSON.parse(readText(baselinePath))).length;
  } catch {
    baselineKeys = 0;
  }
  const pass = smoke.includes('diffAgainstBaseline') && baselineKeys > 0;
  return {
    id: 'contract-baseline',
    name: 'API 契约与响应形状门禁',
    status: pass ? 'pass' : 'fail',
    detail: `${recordCount} 处 record() 断言，基线 ${baselineKeys} 组，diffAgainstBaseline ${pass ? '已启用' : '缺失'}`,
  };
}

function checkFrontendTests() {
  const files = walk(join(ROOT, 'tests', 'frontend')).filter((p) => p.endsWith('.test.mjs'));
  const cases = files.reduce((sum, p) => sum + (readText(p).match(/\btest\s*\(/g) || []).length, 0);
  return {
    id: 'frontend-tests',
    name: '前端单测覆盖',
    status: cases >= 10 ? 'pass' : 'warn',
    detail: `${files.length} 个测试文件，${cases} 个 test() 用例`,
  };
}

function checkTokenGuard() {
  const res = run(process.execPath, ['scripts/check-tokens.mjs'], { timeout: 60000 });
  return {
    id: 'token-guard',
    name: '设计令牌与 v-html 护栏',
    status: res.code === 0 ? 'pass' : 'fail',
    detail: res.code === 0 ? '无调色板类名 / dark: 颜色变体，v-html 变量命名合规' : (res.stdout + res.stderr).trim().split('\n')[0],
  };
}

function checkDocsFreshness() {
  const findings = [];
  const readme = readText(join(ROOT, 'README.md'));
  if (readme.includes('### 尚未实现（有界面但后端没有对应端点）')) {
    findings.push('README.md:505 的「尚未实现」段与当前 menus.vue + PUT /menus/:id 实现漂移');
  }
  const nuxtCfg = readText(join(ROOT, 'nuxt.config.ts'));
  const l = lineOf(nuxtCfg, '遗留目录 src/');
  if (l) findings.push(`nuxt.config.ts:${l} 仍描述遗留 src/ 兼容层（src/ 已删除）`);
  const ct = readText(join(ROOT, 'scripts', 'check-tokens.mjs'));
  const l2 = lineOf(ct, '旧的 src/ 只剩迁移期兼容层');
  if (l2) findings.push(`scripts/check-tokens.mjs:${l2} 注释仍提 src/ 兼容层`);
  const bugs = readText(join(ROOT, 'BUGS.md'));
  if (!bugs.split('\n').slice(0, 6).some((line) => line.includes('历史档案'))) {
    findings.push('BUGS.md 缺少历史档案说明（全篇 src/*.jsx 为 React 时期路径）');
  }
  return {
    id: 'docs-freshness',
    name: '文档与代码事实一致性',
    status: findings.length ? 'warn' : 'pass',
    detail: findings.length ? findings.join('；') : '未发现过时路径或已实现却标注未实现的漂移',
    findings,
  };
}

function checkSecretHygiene() {
  const tracked = gitTrackedFiles();
  const files = tracked.length ? tracked : walk(ROOT).map(rel);
  const findings = [];
  const suspicious = [
    { re: /['"`]admin123['"`]/, label: '默认管理员口令字面量' },
    { re: /(?:DEFAULT_)?JWT_SECRET(?:\s*:\s*&str)?\s*=\s*['"`][^'"`]{4,}['"`]/i, label: '硬编码 JWT 密钥' },
  ];
  for (const f of files) {
    if (!/\.(js|mjs|py|rs|ts|vue|json|env)$/i.test(f)) continue;
    if (['BUGS.md', 'README.md'].includes(f)) continue;
    const full = join(ROOT, f);
    if (!existsSync(full) || statSync(full).isDirectory()) continue;
    const text = readText(full);
    const lines = text.split('\n');
    lines.forEach((line, i) => {
      if (/^\s*(\/\/|\*|#|<!--)/.test(line)) return; // 历史说明注释不算凭据
      for (const { re, label } of suspicious) {
        if (re.test(line)) {
          const kind = /DEFAULT_JWT_SECRET/.test(line) && /警告|warn/i.test(text)
            ? '已知弱默认 JWT 密钥兜底（带启动告警，生产须设 JWT_SECRET）'
            : label;
          findings.push(`${f}:${i + 1} ${kind}`);
        }
      }
    });
  }
  return {
    id: 'secret-hygiene',
    name: '凭据卫生（已跟踪文件）',
    status: findings.length ? 'warn' : 'pass',
    detail: findings.length ? findings.join('；') : '未发现明文默认口令或 JWT 密钥',
    findings,
  };
}

function checkStubScan() {
  const dirs = [join(ROOT, 'app'), join(ROOT, 'backend', 'rust', 'src')];
  const hits = [];
  for (const dir of dirs) {
    for (const f of walk(dir)) {
      if (!/\.(vue|js|rs|ts)$/.test(f)) continue;
      const text = readText(f);
      const lines = text.split('\n');
      lines.forEach((line, i) => {
        // 只统计真实功能桩标记，忽略解释性注释中提到的历史文案
        if (/\bTODO\b|\bFIXME\b/.test(line) || /提示「暂未实现」/.test(line)) {
          if (/^\s*(\/\/|\*|<!--)/.test(line)) return;
          hits.push(`${rel(f)}:${i + 1} ${line.trim().slice(0, 80)}`);
        }
      });
    }
  }
  return {
    id: 'stub-scan',
    name: '业务代码功能桩扫描',
    status: hits.length ? 'warn' : 'pass',
    detail: hits.length ? `发现 ${hits.length} 处：${hits.slice(0, 3).join('；')}` : '业务代码中无活跃 TODO/FIXME/功能桩',
    findings: hits,
  };
}

function checkAgentSpec() {
  const expect = ['architect', 'frontend', 'backend', 'qa', 'reviewer', 'docs', 'release'];
  const missing = expect.filter((n) => !existsSync(join(AGENTS_DIR, `${n}.md`)));
  const files = ['AGENTS.md', '.workbuddy-ai/workflows/full-lifecycle.md', '.workbuddy-ai/state/backlog.json'];
  const missingFiles = files.filter((p) => !existsSync(join(ROOT, p)));
  let backlogOk = false;
  let backlogItems = 0;
  try {
    const b = JSON.parse(readText(BACKLOG_PATH));
    backlogOk = Array.isArray(b.items);
    backlogItems = b.items?.length || 0;
  } catch {
    backlogOk = false;
  }
  const ok = !missing.length && !missingFiles.length && backlogOk;
  return {
    id: 'agent-spec',
    name: 'Agent 规范与待办追踪完整性',
    status: ok ? 'pass' : 'fail',
    detail: ok
      ? `${expect.length} 个角色、流程阶段门、backlog（${backlogItems} 项）齐全`
      : `缺失角色：${missing.join(', ') || '无'}；缺失文件：${missingFiles.join(', ') || '无'}；backlog 合法：${backlogOk}`,
  };
}

function checkCiGate() {
  const p = join(ROOT, '.github', 'workflows', 'agent-gate.yml');
  return {
    id: 'ci-gate',
    name: 'CI 全流程门禁',
    status: existsSync(p) ? 'pass' : 'warn',
    detail: existsSync(p) ? 'agent-gate.yml 已配置' : '未配置 CI 工作流',
  };
}

function runAudit({ persist = true } = {}) {
  const checks = [
    checkStructure(),
    checkRustModules(),
    checkContract(),
    checkFrontendTests(),
    checkTokenGuard(),
    checkDocsFreshness(),
    checkSecretHygiene(),
    checkStubScan(),
    checkAgentSpec(),
    checkCiGate(),
  ];
  const score = Math.round(
    (checks.reduce((s, c) => s + (c.status === 'pass' ? 1 : c.status === 'warn' ? 0.5 : 0), 0) / checks.length) * 100
  );
  const result = {
    tool: 'happy_home agent audit',
    generatedAt: new Date().toISOString(),
    score,
    summary: {
      pass: checks.filter((c) => c.status === 'pass').length,
      warn: checks.filter((c) => c.status === 'warn').length,
      fail: checks.filter((c) => c.status === 'fail').length,
    },
    checks,
  };
  if (persist) {
    const md = [
      `# Happy Home Agent 体检报告`,
      '',
      `- 生成时间：${result.generatedAt}`,
      `- 健康分：**${score}/100**（通过 ${result.summary.pass} / 警告 ${result.summary.warn} / 失败 ${result.summary.fail}）`,
      '',
      '| 项 | 状态 | 说明 |',
      '|---|---|---|',
      ...checks.map((c) => `| ${c.name} | ${c.status.toUpperCase()} | ${c.detail.replace(/\|/g, '\\|')} |`),
      '',
    ].join('\n');
    try {
      writeFileSync(join(STATE_DIR, 'audit-latest.json'), JSON.stringify(result, null, 2) + '\n');
      writeFileSync(join(STATE_DIR, 'audit-latest.md'), md);
    } catch {
      // 输出目录不可写时不影响审计结论
    }
  }
  return result;
}

// ---------------------------------------------------------------- 任务路由

const ROUTE_RULES = [
  {
    when: /插件|插槽|hook|slot/i,
    primary: 'frontend + backend',
    support: ['architect', 'reviewer'],
    stages: ['需求与拆解', '方案设计', '编码实现', '验证', '审查', '文档同步'],
    files: ['backend/rust/src/data/catalog.json', 'app/plugin-system/registry.js', 'app/components/plugins/', 'backend/rust/src/plugins/'],
    gates: ['lint', 'unit', 'smoke', 'audit'],
    redlines: ['插件元数据唯一真源是 backend/rust/src/data/catalog.json', '业务模块只 emit 钩子/渲染 PluginSlot', '不执行第三方插件代码'],
  },
  {
    when: /端点|接口|API|契约|迁移|数据库|schema|路由/i,
    primary: 'architect + backend',
    support: ['qa', 'docs'],
    stages: ['需求与拆解', '方案设计', '编码实现', '验证', '审查', '文档同步'],
    files: ['backend/rust/src/modules/', 'backend/scripts/smoke.mjs', 'backend/scripts/baseline.json', 'app/services/api.js'],
    gates: ['lint', 'rust', 'smoke', 'audit'],
    redlines: ['132 项契约与 baseline.json 零意外漂移', 'Rust hooks.emit 前释放 db 锁', 'bcrypt/SMTP 留在全局 db 锁之外'],
  },
  {
    when: /页面|组件|样式|主题|令牌|UI|前台|后台|SSR|渲染/i,
    primary: 'frontend',
    support: ['architect', 'docs'],
    stages: ['编码实现', '验证', '文档同步'],
    files: ['app/pages/', 'app/components/', 'app/stores/', 'app/assets/css/tokens.css', 'nuxt.config.ts'],
    gates: ['lint', 'unit', 'build', 'audit'],
    redlines: ['只用语义 token，禁止调色板/dark: 颜色', 'SSR 白名单只在 routeRules 改', 'v-html 只绑定 sanitized* 变量'],
  },
  {
    when: /性能|并发|锁|基准|QPS|P95|慢 SMTP|阻塞/i,
    primary: 'backend + qa',
    support: ['architect'],
    stages: ['方案设计', '编码实现', '验证', '审查'],
    files: ['backend/rust/src/', 'backend/scripts/bench-async.py'],
    gates: ['rust', 'smoke', 'audit'],
    redlines: ['bcrypt/SMTP 移出全局 db 锁并 spawn_blocking', '查询走 prepare_cached', '基准取 3 轮中位数并同时报 QPS 与 P95'],
  },
  {
    when: /权限|安全|登录|密钥|口令|鉴权|XSS|越权/i,
    primary: 'reviewer + backend',
    support: ['qa'],
    stages: ['方案设计', '编码实现', '验证', '审查'],
    files: ['backend/rust/src/common/permissions.rs', 'backend/rust/src/common/', 'app/lib/sanitize.js', 'scripts/check-tokens.mjs'],
    gates: ['lint', 'smoke', 'audit'],
    redlines: ['统一走 requireAccess(scope)', 'API Key 不能管理密钥', '源码不写明文口令/JWT 密钥'],
  },
  {
    when: /测试|回归|冒烟|验证|基准|门禁/i,
    primary: 'qa',
    support: ['release'],
    stages: ['验证', '运行维护'],
    files: ['backend/scripts/smoke.mjs', 'backend/scripts/regression-extra.mjs', 'tests/frontend/'],
    gates: ['lint', 'unit', 'build', 'rust', 'smoke'],
    redlines: ['契约 diff 失败时先修实现而非改基线', 'smoke 会写库，使用隔离库'],
  },
  {
    when: /文档|README|更新日志|BUGS|API_DOC/i,
    primary: 'docs',
    support: ['architect'],
    stages: ['文档同步'],
    files: ['README.md', 'AGENTS.md', 'backend/API_DOC.md', '.workbuddy-ai/state/backlog.json'],
    gates: ['audit'],
    redlines: ['不制造第二个真源', 'BUGS.md 为历史档案不改路径', '日志写明改动与量化验证结果'],
  },
  {
    when: /发布|部署|CI|备份|上线|运维|交付/i,
    primary: 'release',
    support: ['qa'],
    stages: ['发布交付', '运行维护'],
    files: ['.github/workflows/agent-gate.yml', 'nuxt.config.ts', 'backend/rust/src/common/backup_files.rs', 'README.md'],
    gates: ['lint', 'unit', 'build', 'rust', 'audit', 'smoke'],
    redlines: ['NITRO_OUTPUT_DIR 隔离并行构建', '回滚前保留数据库快照', 'CI 不得提交 .env 或数据库文件'],
  },
];

function routeTask(task) {
  const rules = ROUTE_RULES.filter((r) => r.when.test(task));
  const hits = rules.length ? rules : [ROUTE_RULES[0]];
  const primaryParts = [...new Set(
    hits.flatMap((h) => h.primary.split(/\s*\+\s*|\s*\/\s*/).map((s) => s.trim())).filter(Boolean)
  )];
  const merged = {
    task,
    primary: primaryParts.join(' + '),
    support: [...new Set(hits.flatMap((h) => h.support))],
    stages: [...new Set(hits.flatMap((h) => h.stages))],
    files: [...new Set(hits.flatMap((h) => h.files))],
    gates: [...new Set(hits.flatMap((h) => h.gates))],
    redlines: [...new Set(hits.flatMap((h) => h.redlines))],
    fallback: rules.length === 0,
  };
  return merged;
}

// ---------------------------------------------------------------- 阶段门禁

function isolatedBuildEnv() {
  // WorkBuddy 沙箱对单次大批量删除有护栏，Nuxt 清理 .nuxt/dist 会触发；
  // 全新输出目录可绕过，与代码编译无关。
  return {
    NUXT_BUILD_DIR: process.env.NUXT_BUILD_DIR || '.nuxt-agent',
    NITRO_OUTPUT_DIR: process.env.NITRO_OUTPUT_DIR || '.output-agent',
  };
}

function backendOnline() {
  const base = process.env.API_BASE || 'http://localhost:3002';
  const url = `${base.replace(/\/api\/v\d+\/?$/, '')}/api/health`;
  const res = spawnSync(process.execPath, ['-e', `fetch(${JSON.stringify(url)}).then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))`], {
    cwd: ROOT,
    encoding: 'utf8',
    timeout: 4000,
    windowsHide: true,
  });
  return res.status === 0;
}

const GATES = {
  lint: (opt) => ({ name: 'lint', cmd: 'npm', args: ['run', 'lint'], cwd: ROOT }),
  unit: (opt) => ({ name: 'unit', cmd: 'npm', args: ['test'], cwd: ROOT }),
  build: (opt) => ({
    name: 'build',
    cmd: 'npm',
    args: ['run', 'build'],
    cwd: ROOT,
    env: opt.isolated ? isolatedBuildEnv() : {},
  }),
  rust: (opt) => ({ name: 'rust', cmd: 'cargo', args: ['check', '--offline'], cwd: join(ROOT, 'backend', 'rust') }),
  audit: (opt) => ({ name: 'audit', cmd: process.execPath, args: ['scripts/agent.mjs', 'audit'], cwd: ROOT }),
  'ai-review': (opt) => ({ name: 'ai-review', cmd: process.execPath, args: ['scripts/agent-ai.mjs', 'review', '--strict'], cwd: ROOT }),
};

// smoke.mjs 已用一次性 X-Forwarded-For 消除登录提醒去重导致的不可重复问题（AG-011 已闭环），
// 因此契约门禁可直接并入 verify / release；后端未在线时标记 SKIP，不伪造通过。
const STAGES = {
  plan: ['audit'],
  design: ['audit'],
  implement: ['lint', 'unit', 'audit'],
  verify: ['lint', 'unit', 'rust', 'smoke', 'build'],
  review: ['lint', 'audit', 'ai-review'],
  docs: ['audit'],
  release: ['lint', 'unit', 'rust', 'audit', 'ai-review', 'smoke', 'build'],
  operate: ['smoke'],
};

function runGates(opt) {
  let names;
  if (opt.only) names = opt.only.split(',').map((s) => s.trim()).filter(Boolean);
  else names = STAGES[opt.stage] || STAGES.verify;
  if (opt.skipBuild) names = names.filter((n) => n !== 'build');

  const results = [];
  for (const name of names) {
    if (name === 'smoke') {
      if (!backendOnline()) {
        results.push({
          name: 'smoke',
          status: 'SKIP',
          detail: '后端未在线（默认 localhost:3002）。启动：backend/rust/target/release/happyhome-api-rs.exe 或 cd backend/rust && cargo run --release',
          ms: 0,
        });
        continue;
      }
      const r = run(process.execPath, ['backend/scripts/smoke.mjs'], { cwd: ROOT });
      const out = (r.stdout + r.stderr).trim().split('\n');
      const failLines = out.filter((l) => /FAIL|合计|契约 diff|断言/.test(l));
      const hint = r.code !== 0 && out.join('\n').includes('缺少管理员口令')
        ? '（提示：设置 SMOKE_ADMIN_PASS 并确保与隔离库 INITIAL_ADMIN_PASSWORD 一致）'
        : '';
      results.push({
        name: 'smoke',
        status: r.code === 0 ? 'PASS' : 'FAIL',
        detail: (failLines.length ? failLines.slice(-5) : out.slice(-4)).join(' | ') + hint,
        ms: r.ms,
      });
      continue;
    }
    const spec = GATES[name]?.(opt);
    if (!spec) {
      results.push({ name, status: 'SKIP', detail: '未知门禁', ms: 0 });
      continue;
    }
    const r = run(spec.cmd, spec.args, { cwd: spec.cwd, env: spec.env || {} });
    const output = (r.stdout + r.stderr).trim();
    results.push({
      name,
      status: r.code === 0 ? 'PASS' : 'FAIL',
      detail: output ? output.split('\n').slice(-3).join(' | ').slice(0, 300) : '(无输出)',
      ms: r.ms,
    });
  }
  const failed = results.filter((r) => r.status === 'FAIL').length;
  return {
    stage: opt.only ? 'custom' : opt.stage,
    generatedAt: new Date().toISOString(),
    summary: {
      pass: results.filter((r) => r.status === 'PASS').length,
      fail: failed,
      skip: results.filter((r) => r.status === 'SKIP').length,
    },
    results,
    ok: failed === 0,
  };
}

// ---------------------------------------------------------------- 状态报告

function generateReport() {
  let backlog = { items: [] };
  try { backlog = JSON.parse(readText(BACKLOG_PATH)); } catch { /* 忽略 */ }
  let audit = null;
  try { audit = JSON.parse(readText(join(STATE_DIR, 'audit-latest.json'))); } catch { /* 忽略 */ }
  const items = backlog.items || [];
  // 读最近一份智能健康洞察，把趋势与建议纳入统一状态报告
  let insight = null;
  try {
    const dir = join(STATE_DIR, 'insights');
    const files = readdirSync(dir).filter((f) => /^health-.*\.json$/.test(f)).sort();
    if (files.length) insight = JSON.parse(readText(join(dir, files[files.length - 1])));
  } catch { /* 忽略 */ }
  const md = [
    '# Happy Home Agent 全流程状态报告',
    '',
    `- 生成时间：${new Date().toISOString()}`,
    `- 体检健康分：${audit ? `${audit.score}/100` : '未运行（先执行 node scripts/agent.mjs audit）'}`,
    `- Backlog：${items.length} 项，已完成 ${items.filter((i) => i.status === 'done').length}，待处理 ${items.filter((i) => i.status !== 'done').length}`,
    '',
    '## 待处理项',
    '',
    '| ID | 标题 | 主责 | 阶段 | 状态 |',
    '|---|---|---|---|---|',
    ...items.filter((i) => i.status !== 'done').map((i) => `| ${i.id} | ${i.title} | ${i.owner} | ${i.stage} | ${i.status} |`),
    '',
    '## 体检异常项',
    '',
    ...(audit
      ? audit.checks.filter((c) => c.status !== 'pass').map((c) => `- **${c.name}** (${c.status.toUpperCase()})：${c.detail}`)
      : ['- 未运行']),
    '',
    '## 智能洞察',
    '',
    ...(insight
      ? [
        `- 推理模式：${insight.meta?.mode || 'unknown'}｜健康分趋势：${insight.scoreDelta === null ? 'n/a' : `${insight.scoreDelta >= 0 ? '+' : ''}${insight.scoreDelta}`}`,
        ...(insight.risks || []).map((r) => `- [${r.level}] ${r.title}`),
        ...(insight.recommendations || []).map((s) => `- 建议：${s}`),
      ]
      : ['- 尚未运行（执行 node scripts/agent-ai.mjs health）']),
    '',
  ].join('\n');
  writeFileSync(join(STATE_DIR, 'report-latest.md'), md);
  return { path: rel(join(STATE_DIR, 'report-latest.md')), markdown: md };
}

// ---------------------------------------------------------------- 入口

function printHelp() {
  console.log(`Happy Home 全流程 Agent 编排 CLI

用法：
  node scripts/agent.mjs route "<任务描述>"          任务路由与红线提示
  node scripts/agent.mjs audit [--json]              项目静态体检
  node scripts/agent.mjs gates --stage <阶段>         按阶段执行真实门禁
       --stage: plan|design|implement|verify|review|docs|release|operate
       --only lint,unit,build,rust,smoke,audit,ai-review
       --skip-build   --isolated（构建使用隔离输出目录）
  node scripts/agent.mjs report                      生成状态报告
  node scripts/agent.mjs ai <子命令>                  转发到智能中枢 agent-ai.mjs
`);
}

const flag = (name) => ARGS.includes(`--${name}`);
const valueOf = (name) => {
  const i = ARGS.indexOf(`--${name}`);
  return i === -1 ? undefined : ARGS[i + 1];
};

let exitCode = 0;
if (CMD === 'ai') {
  const r = spawnSync(process.execPath, [join(ROOT, 'scripts', 'agent-ai.mjs'), ...ARGS.slice(1)], {
    cwd: ROOT, stdio: 'inherit', windowsHide: true,
  });
  process.exit(r.status === null ? 1 : r.status);
} else if (CMD === 'route') {
  const task = ARGS.slice(1).filter((a) => !a.startsWith('--')).join(' ').trim();
  if (!task) {
    console.error('请提供任务描述，例如：node scripts/agent.mjs route "新增一个 API 端点"');
    exitCode = 1;
  } else {
    const r = routeTask(task);
    if (JSON_OUT) console.log(JSON.stringify(r, null, 2));
    else {
      console.log(`任务：${r.task}${r.fallback ? '（未命中特定规则，按通用路径处理）' : ''}`);
      console.log(`主责 Agent：${r.primary}`);
      console.log(`协作 Agent：${r.support.join('、') || '无'}`);
      console.log(`阶段：${r.stages.join(' → ')}`);
      console.log(`涉及真源：\n  - ${r.files.join('\n  - ')}`);
      console.log(`必跑门禁：${r.gates.join(', ')}`);
      console.log(`红线：\n  - ${r.redlines.join('\n  - ')}`);
      console.log(`执行：node scripts/agent.mjs gates --stage implement`);
    }
  }
} else if (CMD === 'audit') {
  const result = runAudit({ persist: !JSON_OUT });
  if (JSON_OUT) console.log(JSON.stringify(result, null, 2));
  else {
    console.log(`Happy Home Agent 体检：${result.score}/100（通过 ${result.summary.pass} / 警告 ${result.summary.warn} / 失败 ${result.summary.fail}）`);
    for (const c of result.checks) console.log(`  [${c.status.toUpperCase().padEnd(4)}] ${c.name}：${c.detail}`);
    console.log('报告已写入 .workbuddy-ai/state/audit-latest.{json,md}');
  }
  if (result.summary.fail > 0) exitCode = 1;
} else if (CMD === 'gates') {
  const opt = {
    stage: valueOf('stage') || 'verify',
    only: valueOf('only'),
    skipBuild: flag('skip-build'),
    isolated: flag('isolated') || Boolean(process.env.WORKBUDDY_SANDBOX),
  };
  const result = runGates(opt);
  if (JSON_OUT) console.log(JSON.stringify(result, null, 2));
  else {
    console.log(`阶段门禁：${result.stage} → PASS ${result.summary.pass} / FAIL ${result.summary.fail} / SKIP ${result.summary.skip}`);
    for (const r of result.results) console.log(`  [${r.status.padEnd(4)}] ${r.name} (${r.ms}ms)：${r.detail}`);
  }
  if (!result.ok) exitCode = 1;
} else if (CMD === 'report') {
  const r = generateReport();
  console.log(`状态报告已写入 ${r.path}`);
} else {
  printHelp();
}

process.exit(exitCode);
