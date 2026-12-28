/**
 * 项目语义图：把仓库结构、端点、契约、插件、测试与治理状态抽成结构化事实。
 *
 * 这是「本地确定性智能引擎」的证据底座：没有 LLM 时，所有结论都必须能回溯到
 * 图上的具体节点；有 LLM 时，这张图作为 context 一并送进模型，避免凭空臆测。
 */

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const rel = (p) => relative(ROOT, p).replace(/\\/g, '/');

export function readText(p) {
  return existsSync(p) ? readFileSync(p, 'utf8') : '';
}

export function walk(dir, acc = []) {
  if (!existsSync(dir)) return acc;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, e.name);
    if (e.isDirectory()) {
      if (['node_modules', 'target', '.nuxt', '.nuxt-agent', '.output', '.output-agent', 'dist', '.git'].includes(e.name)) continue;
      walk(full, acc);
    } else if (e.isFile()) acc.push(full);
  }
  return acc;
}

export function readJson(path, fallback = null) {
  try { return JSON.parse(readText(path)); } catch { return fallback; }
}

/** 提取 Rust axum 路由：`.route(&format!("{}/posts", P), get(...).post(...))` 或 `.route("/x", ...)` */
function extractRustRoutes(src) {
  const out = [];
  const re = /\.route\s*\(\s*(?:&format!\(\s*"\{\}([^"]+)"|"([^"]+)")/g;
  for (const m of src.matchAll(re)) {
    const path = (m[1] || m[2] || '').replace(/\{([a-zA-Z0-9_]+)\}/g, ':$1');
    const next = src.indexOf('.route(', m.index + 7);
    const tail = src.slice(m.index, next === -1 ? m.index + 220 : next);
    const methods = ['get', 'post', 'put', 'patch', 'delete'].filter((x) => new RegExp(`\\b${x}\\s*\\(`).test(tail));
    if (!methods.length) out.push(`ANY ${path}`);
    else for (const x of methods) out.push(`${x.toUpperCase()} ${path}`);
  }
  return out;
}

/** 把 Nuxt 文件路径翻成路由，动态段 [id] → :id */
function fileToRoute(file) {
  let r = rel(file).replace(/^app\/pages\//, '').replace(/\.vue$/, '');
  if (r === 'index') return '/';
  r = r.replace(/\/index$/, '');
  return '/' + r.split('/').map((seg) => (seg.startsWith('[') ? ':' + seg.slice(1, -1) : seg)).join('/');
}

export function buildGraph() {
  const rustModulesDir = join(ROOT, 'backend', 'rust', 'src', 'modules');
  const domains = [];

  for (const f of walk(rustModulesDir)) {
    if (!f.endsWith('.rs') || f.endsWith('mod.rs')) continue;
    const name = f.split(/[\\/]/).pop().replace('.rs', '');
    domains.push({
      name,
      rustFile: rel(f),
      rustRoutes: extractRustRoutes(readText(f)),
    });
  }
  domains.sort((a, b) => a.name.localeCompare(b.name));

  const pages = walk(join(ROOT, 'app', 'pages')).filter((f) => f.endsWith('.vue')).map(fileToRoute).sort();
  const stores = walk(join(ROOT, 'app', 'stores')).filter((f) => f.endsWith('.js')).map(rel).sort();

  // 插件目录唯一真源是 Rust 内嵌的 catalog.json（39 个）
  const catalog = readJson(join(ROOT, 'backend', 'rust', 'src', 'data', 'catalog.json'), { plugins: [] });
  const plugins = (catalog.plugins || []).map((p) => p.id).sort();

  const settingsSrc = readText(join(ROOT, 'app', 'config', 'settings.js'));
  const settingKeys = [...new Set([...settingsSrc.matchAll(/\bkey\s*:\s*'([a-zA-Z0-9_]+)'/g)].map((m) => m[1]))].sort();

  const smokeSrc = readText(join(ROOT, 'backend', 'scripts', 'smoke.mjs'));
  const smokeCases = [...smokeSrc.matchAll(/\bawait\s+record\s*\([^'"`]*['"`]([^'"`]+)['"`]/g)].map((m) => m[1]);

  const testFiles = walk(join(ROOT, 'tests', 'frontend')).filter((f) => f.endsWith('.test.mjs'));
  const tests = testFiles.flatMap((f) => {
    const src = readText(f);
    return [...src.matchAll(/test\(\s*['"`]([^'"`]+)['"`]/g)].map((m) => ({ file: rel(f), title: m[1] }));
  });

  const baseline = readJson(join(ROOT, 'backend', 'scripts', 'baseline.json'), {});
  const backlog = readJson(join(ROOT, '.workbuddy-ai', 'state', 'backlog.json'), { items: [] });
  const audit = readJson(join(ROOT, '.workbuddy-ai', 'state', 'audit-latest.json'), null);
  const insights = walk(join(ROOT, '.workbuddy-ai', 'state', 'insights')).filter((f) => f.endsWith('.json')).sort();

  return {
    root: ROOT,
    tech: { frontend: 'Nuxt 3 + Vue 3 + TailwindCSS', backend: 'Rust axum + rusqlite', db: 'SQLite' },
    domains,
    pages,
    stores,
    plugins,
    settingKeys,
    smokeCases,
    tests,
    baselineKeys: Object.keys(baseline),
    backlog: backlog.items || [],
    audit,
    insights,
    counts: {
      domains: domains.length,
      pages: pages.length,
      stores: stores.length,
      plugins: plugins.length,
      settingKeys: settingKeys.length,
      smokeCases: smokeCases.length,
      tests: tests.length,
      rustRoutes: domains.reduce((s, d) => s + d.rustRoutes.length, 0),
    },
  };
}

/** 把语义图压成LLM可读的精简上下文（避免把整仓库塞进 prompt） */
export function graphContext(graph) {
  return {
    counts: graph.counts,
    domains: graph.domains.map((d) => ({
      name: d.name,
      rust: d.rustFile,
      rustRoutes: d.rustRoutes.length,
    })),
    pages: graph.pages,
    plugins: graph.plugins,
    settingKeys: graph.settingKeys,
    smokeCasesSample: graph.smokeCases.slice(0, 12),
    tests: graph.tests.map((t) => t.title),
    backlogOpen: graph.backlog.filter((i) => i.status !== 'done').map((i) => `${i.id}: ${i.title}`),
    auditScore: graph.audit?.score ?? null,
  };
}
