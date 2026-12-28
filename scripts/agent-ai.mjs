#!/usr/bin/env node
/**
 * Happy Home 全流程智能化中枢 CLI。
 *
 * 与 scripts/agent.mjs（规则化编排与门禁）配合：
 *   agent.mjs   = 确定性执行层（路由、体检、门禁）
 *   agent-ai.mjs = 智能分析层（解析、审查、归因、归纳、测试建议、健康洞察）
 *
 * 用法：
 *   node scripts/agent-ai.mjs status
 *   node scripts/agent-ai.mjs intake "新增一个 API 端点"
 *   node scripts/agent-ai.mjs review [git-ref]
 *   node scripts/agent-ai.mjs diagnose [--log <file>] [--stage <gate>]
 *   node scripts/agent-ai.mjs changelog [git-ref]
 *   node scripts/agent-ai.mjs test-advisor
 *   node scripts/agent-ai.mjs health
 *   node scripts/agent-ai.mjs pipeline "任务描述"
 *
 * 所有子命令支持 --json。未配置 LLM 时明确标注 mode: local-heuristic，
 * 结论均可回溯到项目语义图与行号证据。
 */

import { writeFileSync, existsSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { providerStatus } from './ai/provider.mjs';
import { ROOT, buildGraph } from './ai/graph.mjs';
import { intake, review, diagnose, changelog, testAdvisor, health } from './ai/engines.mjs';

const ARGS = process.argv.slice(2);
const CMD = ARGS[0] || 'help';
const JSON_OUT = ARGS.includes('--json');
const INSIGHTS = join(ROOT, '.workbuddy-ai', 'state', 'insights');

function flag(name) { return ARGS.includes(`--${name}`); }
function valueOf(name) {
  const i = ARGS.indexOf(`--${name}`);
  return i === -1 ? undefined : ARGS[i + 1];
}
function positional() {
  return ARGS.slice(1).filter((a) => !a.startsWith('--') && a !== valueOf('log') && a !== valueOf('stage'));
}

function writeInsight(name, data) {
  const ts = new Date().toISOString().replace(/[:.]/g, '-');
  try {
    writeFileSync(join(INSIGHTS, `${name}-${ts}.json`), JSON.stringify(data, null, 2) + '\n');
  } catch { /* 只读场景不影响输出 */ }
}

function emit(data, { name, text }) {
  if (JSON_OUT) {
    console.log(JSON.stringify(data, null, 2));
  } else if (text) {
    console.log(typeof text === 'function' ? text(data) : text);
  } else {
    console.log(JSON.stringify(data, null, 2));
  }
  if (name) writeInsight(name, data);
}

function runGateCapture(stage) {
  const r = spawnSync(process.execPath, ['scripts/agent.mjs', 'gates', '--stage', stage, '--only', stage], {
    cwd: ROOT, encoding: 'utf8', timeout: 600000, windowsHide: true, shell: process.platform === 'win32',
  });
  return { code: r.status, output: (r.stdout || '') + (r.stderr || '') };
}

function renderReview(r) {
  const lines = [
    `变更智能审查：${r.verdict}（风险分 ${r.riskScore}/100，${r.filesChanged} 文件，+${r.linesAdded}/-${r.linesRemoved}）`,
    `推理模式：${r.meta?.mode || 'unknown'}${r.meta?.fallbackReason ? `（降级：${r.meta.fallbackReason}）` : ''}`,
  ];
  if (!r.findings?.length) lines.push('  未发现风险项。');
  for (const f of r.findings || []) {
    lines.push(`  [${f.level}] ${f.id} ${f.file}${f.line ? ':' + f.line : ''} — ${f.title}`);
    lines.push(`    建议：${f.suggestion}`);
  }
  return lines.join('\n');
}

function renderIntake(r) {
  return [
    `需求智能解析：${r.goal}`,
    `推理模式：${r.meta?.mode || 'unknown'}｜意图：${(r.intents || []).join(', ')}｜置信度：${r.confidence ?? '-'}`,
    `影响业务域：${(r.affectedDomains || []).join(', ') || '（通用）'}｜后端契约同步：${r.backendRequired ? '需要' : '不需要'}`,
    `关键文件：\n  - ${(r.affectedFiles || []).join('\n  - ') || '无'}`,
    `红线：\n  - ${(r.risks || []).map((x) => x.title).join('\n  - ') || '无'}`,
    `门禁：${(r.gates || []).join(', ')}`,
    `执行步骤：\n  ${(r.steps || []).map((s, i) => `${i + 1}. ${s}`).join('\n  ')}`,
  ].join('\n');
}

function renderDiagnose(r) {
  const lines = [`故障诊断：${r.verdict}`, `推理模式：${r.meta?.mode || 'unknown'}`];
  for (const h of r.hypotheses || []) {
    lines.push(`  [${h.level}/${Math.round((h.confidence || 0) * 100)}%] ${h.id}：${h.rootCause}`);
    lines.push(`    证据：${h.evidence}`);
    for (const s of h.suggestions || []) lines.push(`    建议：${s}`);
  }
  return lines.join('\n');
}

function renderHealth(r) {
  return [
    `运行期健康洞察：${r.score ?? '-'}/100${r.scoreDelta === null ? '' : `（较上次 ${r.scoreDelta >= 0 ? '+' : ''}${r.scoreDelta}）`}`,
    `推理模式：${r.meta?.mode || 'unknown'}｜待闭环 ${r.openItems?.length || 0} 项`,
    `风险：\n${(r.risks || []).map((x) => `  - [${x.level}] ${x.title}`).join('\n') || '  - 无'}`,
    `建议：\n${(r.recommendations || []).map((x) => `  - ${x}`).join('\n')}`,
  ].join('\n');
}

async function main() {
  const graph = buildGraph();
  if (CMD === 'status') {
    emit({ provider: providerStatus(), graph: graph.counts, backlogOpen: graph.backlog.filter((i) => i.status !== 'done').length, auditScore: graph.audit?.score ?? null, insightFiles: graph.insights.length }, { text: [
      `推理模式：${providerStatus().mode}${providerStatus().configured ? `（${providerStatus().model}）` : '（未配置 LLM_API_KEY / OPENAI_API_KEY，使用项目语义图确定性引擎）'}`,
      `语义图：${graph.counts.domains} 业务域 / ${graph.counts.rustRoutes} Rust 路由 / ${graph.counts.pages} 页面 / ${graph.counts.plugins} 插件 / ${graph.counts.smokeCases} 冒烟用例 / ${graph.counts.tests} 前端单测`,
      `治理状态：体检 ${graph.audit?.score ?? '-'}/100，待闭环 ${graph.backlog.filter((i) => i.status !== 'done').length} 项，洞察快照 ${graph.insights.length} 份`,
    ].join('\n') });
    return;
  }
  if (CMD === 'intake') {
    const task = positional().join(' ').trim();
    if (!task) throw new Error('用法：node scripts/agent-ai.mjs intake "<任务描述>"');
    emit(await intake(task, { graph }), { name: 'intake', text: renderIntake });
    return;
  }
  if (CMD === 'review') {
    const result = await review(positional()[0] || '', { graph });
    emit(result, { name: 'review', text: renderReview });
    if (flag('strict') && result.verdict === 'BLOCK') process.exit(1);
    return;
  }
  if (CMD === 'diagnose') {
    const logFile = valueOf('log');
    const gate = valueOf('stage');
    const logs = logFile && existsSync(logFile)
      ? readFileSync(logFile, 'utf8')
      : gate
        ? runGateCapture(gate).output
        : (positional().join(' ') || '');
    emit(await diagnose(logs, { graph }), { name: 'diagnose', text: renderDiagnose });
    return;
  }
  if (CMD === 'changelog') {
    emit(await changelog(positional()[0] || '', { graph }), { name: 'changelog' });
    return;
  }
  if (CMD === 'test-advisor') {
    emit(await testAdvisor({ graph }), { name: 'test-advisor' });
    return;
  }
  if (CMD === 'health') {
    emit(await health({ graph }), { name: 'health', text: renderHealth });
    return;
  }
  if (CMD === 'pipeline') {
    const task = positional().join(' ').trim() || '全流程智能巡检';
    const plan = await intake(task, { graph });
    const rev = await review('', { graph });
    const gates = runGateCapture('implement');
    const diag = gates.code === 0 ? { verdict: 'NOT_NEEDED', hypotheses: [], meta: { mode: 'skipped' } } : await diagnose(gates.output, { graph });
    const tests = await testAdvisor({ graph });
    const log = await changelog('', { graph });
    const hl = await health({ graph });
    const report = {
      task,
      generatedAt: new Date().toISOString(),
      provider: providerStatus(),
      plan, review: rev,
      gates: { code: gates.code, tail: gates.output.trim().split('\n').slice(-6).join('\n') },
      diagnose: diag,
      testAdvisor: tests,
      changelog: log,
      health: hl,
    };
    const md = [
      '# 全流程智能流水线报告',
      '',
      `- 任务：${task}`,
      `- 生成时间：${report.generatedAt}`,
      `- 推理模式：${report.provider.mode}${report.provider.configured ? `（${report.provider.model}）` : '（项目语义图确定性引擎）'}`,
      '',
      '## ① 需求解析',
      `- 意图：${(plan.intents || []).join(', ')}｜影响域：${(plan.affectedDomains || []).join(', ') || '通用'}｜后端契约同步：${plan.backendRequired ? '需要' : '不需要'}`,
      `- 红线：${(plan.risks || []).map((r) => r.title).join('；') || '无'}`,
      '',
      '## ② 变更智能审查',
      `- 结论：${rev.verdict}｜风险分 ${rev.riskScore}/100｜发现 ${rev.findings?.length || 0} 项`,
      ...(rev.findings || []).map((f) => `  - [${f.level}] ${f.file}:${f.line} ${f.title}`),
      '',
      '## ③ 阶段门禁与归因',
      `- implement 门禁：${gates.code === 0 ? 'PASS' : 'FAIL'}`,
      `- 归因：${diag.verdict}${diag.hypotheses?.length ? ' — ' + diag.hypotheses.map((h) => `${h.id}(${Math.round((h.confidence || 0) * 100)}%)`).join(', ') : ''}`,
      '',
      '## ④ 测试缺口',
      `- 端点覆盖估算：${tests.summary?.estimatedEndpointCoverage ?? '-'}%｜未覆盖 ${tests.uncoveredEndpoints?.length || 0} 个路径`,
      ...(tests.recommendations || []).map((x) => `  - ${x}`),
      '',
      '## ⑤ 健康洞察',
      `- 健康分：${hl.score ?? '-'}/100（delta ${hl.scoreDelta ?? 'n/a'}）｜待闭环 ${hl.openItems?.length || 0} 项`,
      ...(hl.recommendations || []).map((x) => `  - ${x}`),
      '',
      '## ⑥ 变更日志草稿',
      log.markdown || '',
      '',
    ].join('\n');
    writeInsight('pipeline', report);
    try { writeFileSync(join(INSIGHTS, 'pipeline-latest.md'), md); } catch { /* 忽略 */ }
    emit(report, { text: md });
    return;
  }
  console.log(`Happy Home 全流程智能中枢

用法：
  node scripts/agent-ai.mjs status
  node scripts/agent-ai.mjs intake "<任务描述>"
  node scripts/agent-ai.mjs review [git-ref]
  node scripts/agent-ai.mjs diagnose [--log <file>] [--stage <gate>]
  node scripts/agent-ai.mjs changelog [git-ref]
  node scripts/agent-ai.mjs test-advisor
  node scripts/agent-ai.mjs health
  node scripts/agent-ai.mjs pipeline "<任务描述>"

所有子命令支持 --json；可配置 LLM_API_KEY / LLM_BASE_URL / LLM_MODEL 启用真实模型推理。
`);
}

main().catch((err) => {
  console.error('智能中枢异常:', err.message || err);
  process.exit(1);
});
