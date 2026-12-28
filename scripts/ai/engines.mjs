/**
 * 六大智能引擎：本地「项目语义图 + 证据规则」推理，LLM 可用时做二次增强。
 *
 * 所有本地结论都带证据（文件、行号、命中模式）；LLM 只在此证据基座上补充判断，
 * 不独立生成未经核实的事实。输出统一带 meta.mode，便于审计「到底是模型还是规则」。
 */

import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { infer } from './provider.mjs';
import { ROOT, buildGraph, graphContext, readText, readJson } from './graph.mjs';

const PALETTE_RE = /\b(?:bg|text|border|divide|ring|from|via|to|fill|stroke|decoration|placeholder|outline|caret|shadow|accent)-(?:gray|slate|zinc|neutral|stone|blue|sky|cyan|teal|emerald|green|lime|yellow|amber|orange|red|rose|pink|purple|violet|indigo|fuchsia|primary)-\d{2,3}\b/;
const DARK_RE = /\bdark:(?:bg|text|border|ring)-(?:gray|slate|zinc|neutral|white|black|blue|red|green|yellow|amber|orange|purple|indigo)(?:-\d{2,3})?\b/;

// ---------------------------------------------------------------- 公共：diff 解析

function gitDiff(ref = '') {
  try {
    const args = ['diff', '--unified=0'];
    if (ref) args.push(ref);
    return execFileSync('git', args, {
      cwd: ROOT, encoding: 'utf8', maxBuffer: 20 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'ignore'], // 屏蔽 Windows CRLF 的 warning 噪声
    });
  } catch {
    return '';
  }
}

function parseDiff(diff) {
  const files = [];
  let current = null;
  let lineNo = 0;
  for (const line of diff.split('\n')) {
    if (line.startsWith('+++ b/')) {
      current = { path: line.slice(6).trim(), added: [], removed: [] };
      files.push(current);
      lineNo = 0;
    } else if (line.startsWith('@@')) {
      const m = line.match(/\+(\d+)/);
      lineNo = m ? Number(m[1]) : 0;
    } else if (current && line.startsWith('+') && !line.startsWith('+++')) {
      current.added.push({ line: lineNo++, text: line.slice(1) });
    } else if (current && line.startsWith('-') && !line.startsWith('---')) {
      current.removed.push(line.slice(1));
    }
  }
  return files;
}

// ---------------------------------------------------------------- 1. 需求智能解析

const INTENT_RULES = [
  { id: 'feature', re: /新增|添加|实现|支持|开发|add|implement|feature/i },
  { id: 'bugfix', re: /修复|缺陷|报错|失败|bug|fix|崩溃|不正确|断路/i },
  { id: 'performance', re: /性能|并发|优化|加速|锁|QPS|P95|内存|基准/i },
  { id: 'security', re: /安全|权限|越权|鉴权|口令|密钥|XSS|注入|漏洞/i },
  { id: 'refactor', re: /重构|迁移|整理|拆分|收敛|退役/i },
  { id: 'docs', re: /文档|README|更新日志|注释|说明/i },
  { id: 'tests', re: /测试|冒烟|回归|覆盖|用例/i },
  { id: 'ops', re: /部署|发布|CI|备份|运维|巡检/i },
];

const REDLINES = [
  { id: 'rust-backend', re: /后端|接口|API|端点|路由|数据库|迁移|鉴权|权限|插件.*服务端/i, title: 'Rust 后端实现与契约同步', why: '所有端点由 Rust 后端提供，与 smoke.mjs / baseline.json 的 /api/v1 契约保持一致' },
  { id: 'contract', re: /端点|接口|API|字段|响应|契约/i, title: '132 项契约与 baseline.json 零意外漂移', why: '契约漂移会导致前后端不一致，需显式更新基线并记入日志' },
  { id: 'tokens', re: /页面|组件|样式|主题|UI|前台|后台/i, title: '只用语义 token，禁止调色板/dark: 颜色', why: 'npm run lint 的 check-tokens.mjs 会直接拦截' },
  { id: 'ssr', re: /SSR|渲染|首页|文章列表|公开页/i, title: 'SSR 白名单只在 nuxt.config.ts 的 routeRules 改', why: '后台页不得进入 SSR HTML' },
  { id: 'plugin', re: /插件|插槽|钩子/i, title: '插件元数据唯一真源是 backend/rust/src/data/catalog.json，不执行第三方代码', why: '当前安全模型不支持外部代码' },
  { id: 'lock', re: /Rust|锁|并发|钩子|登录|注册|评论/i, title: 'Rust hooks.emit 前必须释放 db 锁，bcrypt/SMTP 出锁', why: 'Arc<Mutex<Connection>> 不可重入，自死锁会挂起服务' },
  { id: 'secret', re: /口令|密钥|登录|凭据|SMTP/i, title: '源码不得出现明文口令或 JWT 密钥', why: '凭据来自 backend/.env 或环境变量' },
];

function localIntake({ task, graph }) {
  const t = task || '';
  const intents = INTENT_RULES.filter((r) => r.re.test(t)).map((r) => r.id);
  const affectedDomains = graph.domains.filter((d) =>
    t.toLowerCase().includes(d.name.toLowerCase()) ||
    (d.name === 'posts' && /文章|博客|发布|定时/i.test(t)) ||
    (d.name === 'comments' && /评论|回复/i.test(t)) ||
    (d.name === 'plugins' && /插件|钩子/i.test(t)) ||
    (d.name === 'settings' && /设置|主题|站点/i.test(t)) ||
    (d.name === 'backups' && /备份|恢复/i.test(t)) ||
    (d.name === 'auth' && /登录|注册|密码|找回/i.test(t)) ||
    (d.name === 'apiKeys' && /API.?密钥|密钥/i.test(t))
  ).map((d) => d.name);

  const mentionsBackend = /后端|接口|API|端点|路由|数据库|迁移/i.test(t);
  const mentionsFrontend = /页面|组件|前台|后台|样式|主题|UI|编辑器/i.test(t);
  const backendRequired = mentionsBackend || /插件|权限|设置|登录|备份/.test(t);
  const risks = REDLINES.filter((r) => r.re.test(t)).map((r) => ({ id: r.id, title: r.title, why: r.why }));

  const affectedFiles = [];
  for (const d of graph.domains.filter((x) => affectedDomains.includes(x.name))) {
    if (d.rustFile) affectedFiles.push(d.rustFile);
  }
  if (mentionsFrontend || /插件|主题|页面/.test(t)) {
    affectedFiles.push('app/pages/', 'app/components/', 'app/assets/css/tokens.css');
  }
  if (/插件/.test(t)) affectedFiles.push('backend/rust/src/data/catalog.json', 'app/plugin-system/registry.js');
  if (backendRequired) affectedFiles.push('backend/scripts/smoke.mjs', 'backend/scripts/baseline.json');

  const gates = ['lint', 'unit', 'audit'];
  if (mentionsFrontend) gates.push('build');
  if (backendRequired) gates.push('rust', 'smoke');

  const steps = [
    '以 AGENTS.md 的唯一真源地图定位所有受影响模块，禁止抄第二份元数据',
    backendRequired ? '先写 Rust 契约与 smoke 用例，再实现 Rust 业务域并保持响应形状一致' : '先确认页面/组件与设计令牌契约',
    '按阶段门跑 lint / unit / rust / build / smoke，失败时用 diagnose 归因',
    '用 review 审查变更风险，用 changelog 归纳更新日志并同步 backlog',
  ];

  return {
    goal: t,
    intents: intents.length ? intents : ['feature'],
    affectedDomains,
    backendRequired,
    affectedFiles: [...new Set(affectedFiles)],
    requiredSync: graph.domains.filter((d) => affectedDomains.includes(d.name)).map((d) => ({ rust: d.rustFile })),
    risks,
    gates,
    steps,
    confidence: affectedDomains.length || intents.length ? 0.86 : 0.55,
    reasoning: '基于项目语义图（Rust 业务域、契约与红线规则）推理',
  };
}

export async function intake(task, { graph = buildGraph() } = {}) {
  const local = () => localIntake({ task, graph });
  return infer({
    capability: 'intake',
    system: '你是 HappyHome 项目的架构 Agent。只依据给定的项目语义图和 AGENTS.md 红线，输出 JSON：intents, affectedDomains, affectedFiles, backendRequired, requiredSync, risks, gates, steps, confidence。不要编造不存在的路径。',
    user: JSON.stringify({ task, graph: graphContext(graph) }),
    localFn: local,
  });
}

// ---------------------------------------------------------------- 2. 变更智能审查

function localReview({ diff, graph }) {
  const files = parseDiff(diff);
  const findings = [];
  const add = (level, id, file, line, title, evidence, suggestion) =>
    findings.push({ level, id, file, line, title, evidence: evidence.slice(0, 160), suggestion });

  const changedPaths = new Set(files.map((f) => f.path));
  for (const f of files) {
    for (let idx = 0; idx < f.added.length; idx++) {
      const { line, text } = f.added[idx];
      const isDocOrComment = /^(README|BUGS|API_DOC|\.workbuddy-ai\/)/.test(f.path) || /^\s*(\/\/|\*|#|<!--)/.test(text);
      // 排除 Vue 模板绑定 :password="password" 与历史文档说明
      const literalSecret = /['"`]admin123['"`]|(?<![\w$:])password\s*[:=]\s*['"`][^'"`]{4,}['"`]/i.test(text)
        && !/:password\s*=/.test(text);
      if (literalSecret && !isDocOrComment) {
        add('CRITICAL', 'R1-credential', f.path, line, '疑似明文口令', text, '改用环境变量或 backend/.env，禁止入库');
      }
      if (/DEFAULT_JWT_SECRET\s*[:=].*['"`][^'"`]{4,}['"`]/.test(text)) {
        add('HIGH', 'R1-jwt-default', f.path, line, '新增 JWT 弱默认密钥', text, '生产应要求显式配置 JWT_SECRET');
      }
      if (f.path.startsWith('app/') && !f.path.startsWith('app/theme/') && (PALETTE_RE.test(text) || DARK_RE.test(text))) {
        add('HIGH', 'R2-token', f.path, line, '设计令牌回潮', text, '改用 app/assets/css/tokens.css 的语义 token');
      }
      if (f.path.startsWith('app/') && /v-html\s*=/.test(text)) {
        const m = text.match(/v-html\s*=\s*["']([^"']+)["']/);
        if (m && !/^(sanitized|safe|clean|trusted)/i.test(m[1].trim())) {
          add('CRITICAL', 'R3-vhtml', f.path, line, 'v-html 未绑定已净化变量', text, '经 app/lib/sanitize.js 净化并命名为 sanitized* / safe* / trusted*');
        }
      }
      if (/router\.(get|post|put|patch|delete)\s*\(/.test(text) && !/requireAccess\s*\(/.test(text)) {
        add('CRITICAL', 'R7-access', f.path, line, '新增路由未见 requireAccess', text, '按 backend/rust/src/common/permissions.rs 的 scope 声明授权');
      }
      if (/plugin_hooks\.emit\s*\(/.test(text)) {
        const nearby = f.added.slice(Math.max(0, idx - 12), idx + 2).map((x) => x.text).join('\n');
        if (!/drop\s*\(\s*db\s*\)/.test(nearby) && !/drop\s*\(\s*state\.db/.test(nearby)) {
          add('HIGH', 'R6-rust-lock', f.path, line, 'Rust 钩子调用前未见释放 db 锁', text, 'emit 前 drop(db) 或缩短锁作用域，避免 Arc<Mutex> 自死锁');
        }
      }
      if (/\bTODO\b|\bFIXME\b|暂未实现/.test(text) && !/^\s*(\/\/|\*|#|<!--)/.test(text)) {
        add('LOW', 'R10-stub', f.path, line, '新增功能桩标记', text, '补齐实现或在 backlog.json 登记边界');
      }
    }
  }

  // 契约同步提示：Rust 业务域变更但契约用例未同步时提示复核
  const rustDomainChanged = files.some((f) =>
    /^backend\/rust\/src\/modules\/[^/]+\.rs$/.test(f.path) && !f.path.endsWith('mod.rs')
  );
  const contractChanged = changedPaths.has('backend/scripts/smoke.mjs') || changedPaths.has('backend/scripts/baseline.json');
  if (rustDomainChanged && !contractChanged) {
    add('INFO', 'R4-contract', 'backend/scripts/smoke.mjs', 0, 'Rust 业务域变更但契约用例未同步', 'modules/*.rs 变更', '复核是否需要补 record() 用例；若响应形状有意变更须更新 baseline.json 并记入日志');
  }
  if (changedPaths.has('backend/scripts/baseline.json')) {
    add('HIGH', 'R5-baseline', 'backend/scripts/baseline.json', 0, '契约基线被修改', 'baseline.json 变更', '确认是有意契约变更，并在 README 更新日志逐条说明');
  }
  const codeChanged = files.some((f) => /^(app|backend)\//.test(f.path));
  if (codeChanged && !changedPaths.has('README.md')) {
    add('MEDIUM', 'R8-docs', 'README.md', 0, '代码变更未同步 README 更新日志', `${files.length} 个文件变更`, '在 README 更新日志补充改动与验证结果');
  }

  const score = findings.reduce((s, f) => s + ({ CRITICAL: 100, HIGH: 40, MEDIUM: 10, LOW: 2 }[f.level] || 0), 0);
  return {
    verdict: findings.some((f) => f.level === 'CRITICAL') ? 'BLOCK' : findings.some((f) => f.level === 'HIGH') ? 'WARN' : 'PASS',
    riskScore: Math.min(100, score),
    filesChanged: files.length,
    linesAdded: files.reduce((s, f) => s + f.added.length, 0),
    linesRemoved: files.reduce((s, f) => s + f.removed.length, 0),
    findings,
    reasoning: '基于 git diff 逐行证据 + Rust 语义图与契约交叉核对',
  };
}

export async function review(ref = '', { graph = buildGraph() } = {}) {
  const diff = ref === '--stdin' ? readText('/dev/stdin') : gitDiff(ref);
  const local = () => localReview({ diff, graph });
  return infer({
    capability: 'review',
    system: '你是 HappyHome 的安全与代码审查 Agent。只依据 diff 与项目语义图输出 JSON：verdict (BLOCK/WARN/PASS), riskScore, findings[{level,id,file,line,title,evidence,suggestion}]。不要臆造 diff 中不存在的代码。',
    user: JSON.stringify({ diff: diff.slice(0, 24000), graph: graphContext(graph) }),
    localFn: local,
  });
}

// ---------------------------------------------------------------- 3. 失败智能归因

const DIAGNOSES = [
  {
    id: 'AG-011-login-alert',
    re: /登录成功没有写进通知中心|应出现登录提醒|新的登录来源/,
    level: 'resolved-pattern',
    confidence: 0.95,
    rootCause: '登录提醒插件按进程内 seen_login_ips 对 (user scope, IP) 去重；若两次登录来源 IP 相同，第二次不再写通知（AG-011 已通过一次性 X-Forwarded-For 修复）',
    evidence: 'backend/rust/src/plugins/mod.rs:run_login_alert；backend/scripts/smoke.mjs 登录提醒用例',
    suggestions: [
      '确认 smoke.mjs 的登录提醒用例携带了唯一 X-Forwarded-For（RFC 5737 测试段 198.51.100.x）',
      '确认 Rust 侧 emit 使用 forwarded || ip，而限流仍用 req.ip',
      '仍失败时用全新后端 + 全新 DB_PATH 重跑：node scripts/agent.mjs gates --only smoke',
    ],
  },
  {
    id: 'sandbox-bulk-delete',
    re: /SAFE_DELETE_BULK_CONFIRM_REQUIRED|genie-trash|ETIMEDOUT.*\.nuxt|bulk-delete/i,
    level: 'environment',
    confidence: 0.95,
    rootCause: 'WorkBuddy 沙箱对单次大批量删除有护栏，Nuxt 构建清理 .nuxt/dist 时中断',
    evidence: '构建清理阶段报错，与代码编译无关',
    suggestions: ['使用 NUXT_BUILD_DIR / NITRO_OUTPUT_DIR 指向全新隔离目录', 'node scripts/agent.mjs gates --stage release --isolated 已自动处理'],
  },
  {
    id: 'token-guard',
    re: /调色板类名|dark: 颜色变体|v-html/,
    level: 'code',
    confidence: 0.98,
    rootCause: 'app/ 内新增硬编码颜色或未净化的 v-html，被 check-tokens.mjs 拦截',
    evidence: 'npm run lint / check-tokens.mjs 输出含文件名与行号',
    suggestions: ['改用 app/assets/css/tokens.css 的语义 token', 'v-html 绑定 sanitized* / safe* / trusted* 变量'],
  },
  {
    id: 'contract-drift',
    re: /契约 diff|响应形状漂移|基线:/,
    level: 'contract',
    confidence: 0.9,
    rootCause: 'API 响应形状与 baseline.json 不一致；可能是新库缺设置键或字段变更',
    evidence: 'diffAgainstBaseline 输出基线形状与当前形状',
    suggestions: ['核对 Rust 实现与前端调用契约', '检查是否为全新库初始化种子缺键（见 AG-010 修复）', '仅有意变更契约时才用 smoke.mjs --save 更新基线'],
  },
  {
    id: 'rust-lock',
    re: /自死锁|deadlock|请求超时.*bcrypt|plugin_hooks\.emit/,
    level: 'code',
    confidence: 0.85,
    rootCause: 'Rust 全局 Arc<Mutex<Connection>> 不可重入，或 bcrypt/SMTP 长耗时 I/O 仍在锁内',
    evidence: 'handler 在持有 db 锁时调用 hooks.emit 或外部网络 I/O',
    suggestions: ['emit 前 drop(db)', 'bcrypt/SMTP 移出锁并放 spawn_blocking'],
  },
  {
    id: 'missing-admin-pass',
    re: /缺少管理员口令|用户名或密码错误/,
    level: 'configuration',
    confidence: 0.95,
    rootCause: '未向 smoke.mjs 提供管理员口令，或口令与隔离库 INITIAL_ADMIN_PASSWORD 不一致',
    evidence: 'ADMIN_PASS / SMOKE_ADMIN_PASS 未设置或与库不匹配',
    suggestions: ['同时设置 INITIAL_ADMIN_PASSWORD 与 SMOKE_ADMIN_PASS 为同一测试口令', '或在 backend/.env 配 SMOKE_ADMIN_PASS'],
  },
  {
    id: 'rust-compile',
    re: /error\[E\d+\]|could not compile|expected one of/i,
    level: 'code',
    confidence: 0.9,
    rootCause: 'Rust 编译错误',
    evidence: 'cargo check/build 输出 error[E...]',
    suggestions: ['按编译器提示修复；注意 Rust 原始字符串 r#"..."# 内含 "# 时需升级为 r##"..."##'],
  },
];

function localDiagnose({ logs }) {
  const text = logs || '';
  const hypotheses = DIAGNOSES
    .filter((d) => d.re.test(text))
    .map((d) => ({ id: d.id, level: d.level, confidence: d.confidence, rootCause: d.rootCause, evidence: d.evidence, suggestions: d.suggestions }));
  if (!hypotheses.length) {
    const firstError = text.split('\n').find((l) => /FAIL|ERROR|error|失败|Exception/i.test(l)) || '(未提取到明确错误行)';
    hypotheses.push({
      id: 'generic',
      level: 'unknown',
      confidence: 0.35,
      rootCause: '未命中已知归因模式，需按首个错误行人工定位',
      evidence: firstError.trim().slice(0, 200),
      suggestions: [
        '先单独重跑失败门禁以排除并副作用：node scripts/agent.mjs gates --only <gate>',
        '核对 AGENTS.md 的 7 条红线与 .workbuddy-ai/state/backlog.json 的已知问题',
      ],
    });
  }
  return {
    verdict: hypotheses[0].level === 'unknown' ? 'NEEDS_CONTEXT' : 'DIAGNOSED',
    hypotheses,
    reasoning: '基于失败日志与项目已知问题知识库（含 AG-010 / AG-011 与沙箱护栏）的模式归因',
  };
}

export async function diagnose(logs = '', { graph = buildGraph() } = {}) {
  const local = () => localDiagnose({ logs });
  return infer({
    capability: 'diagnose',
    system: '你是 HappyHome 的故障诊断 Agent。依据门禁日志与已知问题清单，输出 JSON：verdict, hypotheses[{id,level,confidence,rootCause,evidence,suggestions}]。必须给出可执行的下一步命令，不要编造日志外的现象。',
    user: JSON.stringify({ logs: logs.slice(0, 18000), knownIssues: graph.backlog.filter((i) => i.status !== 'done') }),
    localFn: local,
  });
}

// ---------------------------------------------------------------- 4. 变更日志智能归纳

function localChangelog({ diff, date }) {
  const files = parseDiff(diff);
  const groups = {
    frontend: [], backendRust: [], backendContracts: [], tooling: [], docs: [], other: [],
  };
  for (const f of files) {
    const bucket = f.path.startsWith('app/') ? 'frontend'
      : f.path.startsWith('backend/rust/') ? 'backendRust'
      : f.path.startsWith('backend/') ? 'backendContracts'
      : f.path.startsWith('scripts/') || f.path.startsWith('.github/') ? 'tooling'
      : /README|BUGS|API_DOC|AGENTS|\.md$/.test(f.path) ? 'docs'
      : 'other';
    groups[bucket].push(f.path);
  }
  const labels = {
    frontend: '前端', backendRust: 'Rust 后端', backendContracts: '契约与验收资产', tooling: '工程与门禁', docs: '文档', other: '其他',
  };
  const bullets = Object.entries(groups)
    .filter(([, list]) => list.length)
    .map(([k, list]) => `- **${labels[k]}**：${list.length} 个文件（${list.slice(0, 4).join('、')}${list.length > 4 ? ' 等' : ''}）`);
  const added = files.reduce((s, f) => s + f.added.length, 0);
  const removed = files.reduce((s, f) => s + f.removed.length, 0);
  return {
    date,
    markdown: [`### ${date}（智能归纳草稿）`, '', ...bullets, '', `> 变更统计：${files.length} 个文件，+${added} / -${removed} 行；请补充用户可见效果与量化验证结果后再合入 README。`].join('\n'),
    stats: { files: files.length, added, removed, groups: Object.fromEntries(Object.entries(groups).map(([k, v]) => [k, v.length])) },
    reasoning: '按目录归属与 diff 行数归纳，生成遵循 README 更新日志格式的草稿',
  };
}

export async function changelog(ref = '', { graph = buildGraph() } = {}) {
  const diff = gitDiff(ref);
  const date = new Date().toISOString().slice(0, 10);
  const local = () => localChangelog({ diff, date });
  return infer({
    capability: 'changelog',
    system: '你是 HappyHome 的文档 Agent。依据 diff 统计输出 JSON：markdown（遵循 README 更新日志风格，中文，按模块分组），stats。不编造未出现的改动。',
    user: JSON.stringify({ diff: diff.slice(0, 20000), date }),
    localFn: local,
  });
}

// ---------------------------------------------------------------- 5. 测试缺口分析

function localTestAdvisor({ graph }) {
  const smokeText = readText(join(ROOT, 'backend', 'scripts', 'smoke.mjs'));
  const covered = new Set(
    [...smokeText.matchAll(/\b(?:GET|POST|PUT|DELETE|PATCH)\s+(\/[a-zA-Z0-9_/:?=&{}.-]*)/g)].map((m) => m[1].replace(/\/$/, ''))
  );
  const allEndpoints = [...new Set(graph.domains.flatMap((d) => d.rustRoutes.map((r) => r.replace(/^[A-Z]+\s+/, ''))))];
  const intentionallyExcluded = new Set(['/api/health', '/auth/dev-login']);
  const uncovered = allEndpoints.filter((p) =>
    !intentionallyExcluded.has(p) && !covered.has(p) && !covered.has(p.replace(/:id$/, '/:id'))
  );
  const storeCoverage = graph.stores.map((s) => ({
    store: s,
    hasTest: graph.tests.some((t) => /store|slice|缓存|回滚|认证/i.test(t.title)),
  }));
  return {
    summary: {
      rustEndpoints: allEndpoints.length,
      smokeCases: graph.smokeCases.length,
      frontendTests: graph.tests.length,
      estimatedEndpointCoverage: Math.round(((allEndpoints.length - uncovered.length) / Math.max(1, allEndpoints.length)) * 100),
    },
    uncoveredEndpoints: uncovered,
    storeCoverage,
    note: '未覆盖=未在 smoke.mjs 用例文本中直接匹配到路径，可能已被间接覆盖或有意不测（已排除 /api/health 与默认关闭的 /auth/dev-login）',
    recommendations: uncovered.length
      ? [`复核 ${uncovered.slice(0, 6).join('、')} 是否需要补 record() 用例（注意保持 baseline.json 形状一致）`]
      : ['当前端点均已出现在冒烟用例文本中；建议定期增加权限边界与异常路径用例'],
    reasoning: '交叉比对 Rust 路由表与 smoke.mjs 用例路径，并统计前端 store 测试覆盖',
  };
}

export async function testAdvisor({ graph = buildGraph() } = {}) {
  const local = () => localTestAdvisor({ graph });
  return infer({
    capability: 'test-advisor',
    system: '你是 HappyHome 的 QA Agent。依据端点清单与现有冒烟用例输出 JSON：summary, uncoveredEndpoints, recommendations。不要建议修改基线来掩盖失败。',
    user: JSON.stringify({ endpoints: graph.domains.map((d) => ({ domain: d.name, routes: d.rustRoutes })), smokeCaseCount: graph.smokeCases.length, frontendTests: graph.tests.map((t) => t.title) }),
    localFn: local,
  });
}

// ---------------------------------------------------------------- 6. 运行期健康洞察

function localHealth({ graph }) {
  const audit = graph.audit;
  const insights = graph.insights
    .map((f) => ({ file: f, data: readJson(f, null) }))
    .filter((x) => x.data && typeof x.data.score === 'number');
  const prev = insights.length > 1 ? insights[insights.length - 2].data : null;
  const score = audit?.score ?? null;
  const delta = score !== null && prev ? score - prev.score : null;
  const warns = (audit?.checks || []).filter((c) => c.status !== 'pass');
  const open = graph.backlog.filter((i) => i.status !== 'done');
  const risks = [];
  if (delta !== null && delta < 0) risks.push({ level: 'HIGH', title: `健康分较上次下降 ${Math.abs(delta)}`, evidence: 'audit-latest.json 与历史快照比对' });
  if (warns.some((w) => w.id === 'secret-hygiene')) risks.push({ level: 'MEDIUM', title: '凭据卫生存在已知警告', evidence: warns.find((w) => w.id === 'secret-hygiene').detail });
  if (open.length) risks.push({ level: 'LOW', title: `${open.length} 项治理缺口待闭环`, evidence: open.map((i) => `${i.id} ${i.title}`).join('；') });
  return {
    score,
    scoreDelta: delta,
    warns,
    openItems: open,
    risks,
    recommendations: [
      '每次发布前跑 node scripts/agent.mjs gates --stage release --isolated',
      '契约验收使用全新后端 + 全新 DB_PATH：node scripts/agent.mjs gates --only smoke',
      open.length ? `优先闭环：${open[0].id} ${open[0].title}` : '无待闭环缺口，保持常规巡检',
    ],
    reasoning: '融合静态体检、backlog 与历史洞察快照，输出趋势与回潮告警',
  };
}

export async function health({ graph = buildGraph() } = {}) {
  const local = () => localHealth({ graph });
  return infer({
    capability: 'health',
    system: '你是 HappyHome 的运维 Agent。依据体检、backlog 与趋势输出 JSON：score, scoreDelta, warns, risks, recommendations。只基于给定事实判断回潮。',
    user: JSON.stringify({ audit: graph.audit, backlog: graph.backlog, insightCount: graph.insights.length }),
    localFn: local,
  });
}
