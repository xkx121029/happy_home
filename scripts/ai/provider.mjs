/**
 * 可插拔 LLM 推理 Provider。
 *
 * 设计原则：诚实优先。
 * - 配置了 LLM_API_KEY（或 OPENAI_API_KEY）时调用 OpenAI 兼容 /chat/completions，
 *   支持 LLM_BASE_URL 指向本地模型、OpenAI、DeepSeek、通义等任意兼容端点。
 * - 未配置或调用失败时返回 null，由调用方切换「项目语义图确定性引擎」，
 *   并在输出里显式标注 mode: local-heuristic / fallbackReason，绝不假装做了模型推理。
 *
 * 环境变量：
 *   LLM_BASE_URL  默认 https://api.openai.com/v1
 *   LLM_API_KEY   优先；回退 OPENAI_API_KEY
 *   LLM_MODEL     默认 gpt-4o-mini
 *   LLM_TIMEOUT   默认 20000（毫秒）
 */

const DEFAULT_BASE = 'https://api.openai.com/v1';
const DEFAULT_MODEL = 'gpt-4o-mini';

export function providerStatus() {
  const apiKey = process.env.LLM_API_KEY || process.env.OPENAI_API_KEY || '';
  const baseUrl = process.env.LLM_BASE_URL || DEFAULT_BASE;
  const model = process.env.LLM_MODEL || DEFAULT_MODEL;
  return {
    configured: Boolean(apiKey),
    mode: apiKey ? 'llm' : 'local-heuristic',
    baseUrl,
    model,
    source: process.env.LLM_API_KEY ? 'LLM_API_KEY' : process.env.OPENAI_API_KEY ? 'OPENAI_API_KEY' : 'none',
  };
}

/**
 * 请求一次 JSON 结构化推理。
 * 返回 { ok, data, status } 或 { ok: false, error, status }，由调用方决定降级策略。
 */
export async function completeJson({ system, user, maxTokens = 1500, timeout = Number(process.env.LLM_TIMEOUT) || 20000 }) {
  const status = providerStatus();
  if (!status.configured) {
    return { ok: false, error: '未配置 LLM_API_KEY / OPENAI_API_KEY', status: 'unconfigured' };
  }
  const url = `${status.baseUrl.replace(/\/$/, '')}/chat/completions`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const res = await fetch(url, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.LLM_API_KEY || process.env.OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        model: status.model,
        temperature: 0.1,
        max_tokens: maxTokens,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
      }),
    });
    if (!res.ok) {
      return { ok: false, error: `HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`, status: 'http_error' };
    }
    const payload = await res.json();
    const text = payload?.choices?.[0]?.message?.content || '';
    const data = JSON.parse(text);
    return { ok: true, data, status: 'ok', model: status.model };
  } catch (err) {
    return { ok: false, error: err.message || String(err), status: 'transport_error' };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 统一封装：LLM 不可用时执行本地推理，并附带透明的元信息。
 */
export async function infer({ system, user, localFn, capability }) {
  const base = providerStatus();
  const meta = {
    capability,
    mode: base.mode,
    model: base.configured ? base.model : null,
    generatedAt: new Date().toISOString(),
  };
  if (base.configured) {
    const r = await completeJson({ system, user });
    if (r.ok) return { ...r.data, meta: { ...meta, mode: 'llm' } };
    meta.fallbackReason = r.error;
    meta.mode = 'local-heuristic';
  }
  const local = await localFn();
  return { ...local, meta };
}
