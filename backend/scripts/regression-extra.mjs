/**
 * 扩展回归测试（补充 smoke.mjs 未覆盖的三块）：
 *
 *   1. 慢 SMTP 网络 I/O 期间，数据库读接口不被拖死（后端不能把全局 DB 锁带进网络等待）；
 *   2. 找回密码完整链路：send-code → verify-code → reset-password → 新密码可登录 /
 *      旧密码失效 / 同一验证码不可重放；
 *   3. 轻量索引参数 `?lite=1`：外层分页契约不变，data 行只省略 content 列、其余字段值完全一致，
 *      且默认（不传 lite）响应形状保持不变。
 *
 * 自带本地假 SMTP 服务器（仅监听 127.0.0.1 临时端口，支持 AUTH PLAIN / LOGIN，不发外部网络请求），
 * 测试结束后恢复原 SMTP 设置并删除临时创建的用户。
 *
 * 用法：
 *   node scripts/regression-extra.mjs --base http://localhost:3212/api/v1
 *   API_BASE=http://localhost:3002/api/v1 node scripts/regression-extra.mjs
 *
 * 口令来源与 smoke.mjs 一致：ADMIN_PASS 环境变量 > backend/.env 的 SMOKE_ADMIN_PASS。
 */
import net from 'node:net';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ENV_PATH = join(__dirname, '..', '.env');
const args = process.argv.slice(2);
const argValue = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};

function readEnvFile() {
  if (!existsSync(ENV_PATH)) return {};
  const out = {};
  for (const line of readFileSync(ENV_PATH, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/);
    if (m) out[m[1]] = m[2].trim().replace(/^(['"])(.*)\1$/, '$2');
  }
  return out;
}

const fileEnv = readEnvFile();
const BASE = (argValue('base') || process.env.API_BASE || 'http://localhost:3002/api/v1').replace(/\/$/, '');
const ADMIN_USER = process.env.ADMIN_USER || process.env.SMOKE_ADMIN_USER || fileEnv.SMOKE_ADMIN_USER || 'admin';
const ADMIN_PASS = process.env.ADMIN_PASS || process.env.SMOKE_ADMIN_PASS || fileEnv.SMOKE_ADMIN_PASS || '';
const SMTP_KEYS = ['smtpHost', 'smtpPort', 'smtpSecure', 'smtpUser', 'smtpPass', 'smtpFrom'];

async function call(method, path, { body, token, timeoutMs = 20000 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`${BASE}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
    const text = await res.text();
    let parsed = null;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      parsed = { message: text.slice(0, 200) };
    }
    return { status: res.status, body: parsed };
  } finally {
    clearTimeout(timer);
  }
}

/** 极简本地 SMTP 服务器：不广播 STARTTLS，支持明文 AUTH PLAIN 与 AUTH LOGIN。 */
function createFakeSmtpServer() {
  const messages = [];
  const sockets = new Set();
  let delayMs = 0;

  const server = net.createServer((socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    socket.on('error', () => {});

    let buffer = '';
    let inData = false;
    let dataBuffer = '';
    let authStep = 0;
    socket.setNoDelay(true);
    socket.write('220 fake-smtp ESMTP ready\r\n');

    const replyLater = (text, ms) => {
      if (ms > 0) {
        setTimeout(() => {
          if (!socket.destroyed) socket.write(text);
        }, ms);
      } else if (!socket.destroyed) {
        socket.write(text);
      }
    };

    socket.on('data', (chunk) => {
      const text = chunk.toString('utf8');
      if (inData) {
        dataBuffer += text;
        const endIdx = dataBuffer.indexOf('\r\n.\r\n');
        if (endIdx !== -1) {
          messages.push(dataBuffer.slice(0, endIdx));
          const remainder = dataBuffer.slice(endIdx + 5);
          inData = false;
          dataBuffer = '';
          const d = delayMs;
          replyLater('250 2.0.0 Ok: queued as FAKE1\r\n', d);
          if (remainder.length > 0) handleLines(remainder);
        }
      } else {
        buffer += text;
        handleBuffer();
      }
    });

    function handleBuffer() {
      let nl;
      while (!inData && (nl = buffer.indexOf('\r\n')) !== -1) {
        const line = buffer.slice(0, nl);
        buffer = buffer.slice(nl + 2);
        handleCommand(line);
      }
    }

    function handleLines(text) {
      // 极少见情况：客户端在 DATA 结束符后紧接 QUIT
      for (const line of text.split('\r\n')) {
        if (line === 'QUIT') socket.end('221 2.0.0 Bye\r\n');
      }
    }

    function handleCommand(line) {
      const upper = line.toUpperCase();
      if (authStep === 1) {
        authStep = 2;
        socket.write('334 UGFzc3dvcmQ6\r\n');
        return;
      }
      if (authStep === 2) {
        authStep = 0;
        socket.write('235 2.7.0 Authentication successful\r\n');
        return;
      }
      if (upper.startsWith('EHLO') || upper.startsWith('HELO')) {
        socket.write('250 fake-smtp\r\n');
      } else if (upper.startsWith('AUTH PLAIN')) {
        socket.write('235 2.7.0 Authentication successful\r\n');
      } else if (upper.startsWith('AUTH LOGIN')) {
        authStep = 1;
        socket.write('334 VXNlcm5hbWU6\r\n');
      } else if (upper.startsWith('MAIL FROM')) {
        socket.write('250 2.1.0 Ok\r\n');
      } else if (upper.startsWith('RCPT TO')) {
        socket.write('250 2.1.1 Ok\r\n');
      } else if (upper === 'DATA') {
        inData = true;
        dataBuffer = buffer;
        buffer = '';
        const endIdx = dataBuffer.indexOf('\r\n.\r\n');
        if (endIdx !== -1) {
          messages.push(dataBuffer.slice(0, endIdx));
          const remainder = dataBuffer.slice(endIdx + 5);
          inData = false;
          dataBuffer = '';
          const d = delayMs;
          replyLater('250 2.0.0 Ok: queued as FAKE1\r\n', d);
          if (remainder.length > 0) handleLines(remainder);
        } else {
          socket.write('354 End data with <CRLF>.<CRLF>\r\n');
        }
      } else if (upper === 'QUIT') {
        socket.end('221 2.0.0 Bye\r\n');
      } else {
        socket.write('250 OK\r\n');
      }
    }
  });

  return {
    server,
    messages,
    setDelay(ms) {
      delayMs = ms;
    },
    listen() {
      return new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(0, '127.0.0.1', () => resolve(server.address().port));
      });
    },
    close() {
      for (const s of sockets) s.destroy();
      return new Promise((resolve) => server.close(() => resolve()));
    },
  };
}

const results = [];
const metrics = {};
function check(name, ok, detail = '') {
  results.push({ name, pass: Boolean(ok), detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
}

async function main() {
  if (!ADMIN_PASS) throw new Error('缺少 ADMIN_PASS / backend/.env 的 SMOKE_ADMIN_PASS');

  const login = await call('POST', '/auth/login', { body: { username: ADMIN_USER, password: ADMIN_PASS } });
  if (login.status !== 200 || !login.body?.token) {
    throw new Error(`管理员登录失败：HTTP ${login.status} ${login.body?.message || ''}`);
  }
  const token = login.body.token;

  const smtpBefore = await call('GET', '/settings', { token });
  const savedSmtp = {};
  for (const k of SMTP_KEYS) savedSmtp[k] = smtpBefore.body?.data?.[k] ?? null;

  const fake = createFakeSmtpServer();
  const port = await fake.listen();
  const stamp = Date.now();
  const email = `regress-smtp-${stamp}@example.com`;
  const originalPassword = `OrigPass!${stamp}`;
  const newPassword = `NewPass!${stamp}Z`;
  let userId = null;

  try {
    const created = await call('POST', '/users', {
      token,
      body: { username: `regress_${stamp}`, email, password: originalPassword, role: 'author', status: 'active' },
    });
    userId = created.body?.data?.id || null;
    check('准备：创建临时测试用户', created.status === 201 && Boolean(userId), `HTTP ${created.status}`);

    await call('PUT', '/settings', {
      token,
      body: { smtpHost: '127.0.0.1', smtpPort: port, smtpSecure: false, smtpUser: 'fakeuser', smtpPass: 'fakepass', smtpFrom: 'noreply@fake.local' },
    });
    await call('POST', '/smtp/refresh', { token, body: {} });

    // 1) 慢 SMTP（1500ms）期间匿名读 posts 的延迟
    fake.setDelay(1500);
    fake.messages.length = 0;
    const sendStart = performance.now();
    const slowSendPromise = call('POST', '/auth/send-verification-code', { body: { email }, timeoutMs: 15000 });
    await new Promise((resolve) => setTimeout(resolve, 150));
    const probeStart = performance.now();
    const probeRes = await call('GET', '/posts?page=1&perPage=5');
    const probeMs = Math.round((performance.now() - probeStart) * 100) / 100;
    const slowSendRes = await slowSendPromise;
    const sendMs = Math.round(performance.now() - sendStart);
    fake.setDelay(0);
    metrics.slowSmtpSendMs = sendMs;
    metrics.dbProbeDuringSlowSmtpMs = probeMs;
    check('慢 SMTP 返回 200 且已投递到测试服务器', slowSendRes.status === 200 && fake.messages.length === 1, `HTTP ${slowSendRes.status}, 邮件数=${fake.messages.length}`);
    check('慢 SMTP 等待期间 DB 读不被阻塞（<500ms）', probeRes.status === 200 && probeMs < 500, `实测 ${probeMs}ms（SMTP 等待 ${sendMs}ms）`);

    // 2) 找回密码完整链路
    fake.messages.length = 0;
    const s1 = await call('POST', '/auth/send-verification-code', { body: { email } });
    const rawMsg = fake.messages[fake.messages.length - 1] || '';
    // 只取空行之后的邮件正文（避免匹配 To: 邮箱本地部分的时间戳数字），再剥掉 HTML 标签与样式
    const bodyPart = rawMsg.includes('\r\n\r\n') ? rawMsg.slice(rawMsg.indexOf('\r\n\r\n') + 4) : rawMsg;
    const plainBody = bodyPart.replace(/<[^>]*>/g, ' ');
    const code = (plainBody.match(/\d{6}/) || [])[0] || '';
    check('找回密码：收到并提取到 6 位验证码', s1.status === 200 && Boolean(code), `HTTP ${s1.status}, code=${code ? '已提取' : '未提取到'}`);

    const s2 = await call('POST', '/auth/verify-code', { body: { email, code } });
    check('找回密码：verify-code 返回 200', s2.status === 200, `HTTP ${s2.status} ${s2.body?.message || ''}`);

    const s3 = await call('POST', '/auth/reset-password', { body: { email, code, newPassword } });
    check('找回密码：verify-code 后 reset-password 返回 200', s3.status === 200, `HTTP ${s3.status} ${s3.body?.message || ''}`);

    const loginNew = await call('POST', '/auth/login', { body: { username: `regress_${stamp}`, password: newPassword } });
    check('找回密码：新密码可以登录', loginNew.status === 200 && Boolean(loginNew.body?.token), `HTTP ${loginNew.status}`);

    const loginOld = await call('POST', '/auth/login', { body: { username: `regress_${stamp}`, password: originalPassword } });
    check('找回密码：旧密码立即失效（401）', loginOld.status === 401, `HTTP ${loginOld.status}`);

    const replay = await call('POST', '/auth/reset-password', { body: { email, code, newPassword: `${newPassword}x` } });
    check('找回密码：已使用的验证码不可重放（400）', replay.status === 400, `HTTP ${replay.status}`);

    // 3) lite=1 轻量索引契约
    const full = await call('GET', '/posts?page=1&perPage=2');
    const lite = await call('GET', '/posts?page=1&perPage=2&lite=1');
    const fullRows = full.body?.data || [];
    const liteRows = lite.body?.data || [];
    const outerKeys = ['success', 'count', 'total', 'page', 'perPage', 'totalPages'];
    const outerSame = outerKeys.every((k) => full.body?.[k] === lite.body?.[k]);
    const defaultHasContent = fullRows.length === 0 || Object.prototype.hasOwnProperty.call(fullRows[0], 'content');
    const liteOmitsContent = liteRows.every((r) => !Object.prototype.hasOwnProperty.call(r, 'content'));
    const restFieldsSame = fullRows.length === liteRows.length && fullRows.every((fr, idx) => {
      const rest = { ...fr };
      delete rest.content;
      return JSON.stringify(rest) === JSON.stringify(liteRows[idx]);
    });
    check('lite=1：默认响应仍包含 content 且 lite 省略 content', defaultHasContent && liteOmitsContent, `defaultHasContent=${defaultHasContent}, liteOmitsContent=${liteOmitsContent}`);
    check('lite=1：其余字段与分页信封完全一致', outerSame && restFieldsSame, `outerSame=${outerSame}, restFieldsSame=${restFieldsSame}`);
  } finally {
    const restore = {};
    for (const k of SMTP_KEYS) restore[k] = savedSmtp[k] === null || savedSmtp[k] === undefined ? '' : savedSmtp[k];
    await call('PUT', '/settings', { token, body: restore });
    await call('POST', '/smtp/refresh', { token, body: {} });
    if (userId) await call('DELETE', `/users/${userId}`, { token });
    await fake.close();
  }

  const failed = results.filter((r) => !r.pass);
  console.log(`\n扩展回归合计 ${results.length} 项，通过 ${results.length - failed.length}，失败 ${failed.length}`);
  console.log(JSON.stringify({ metrics }, null, 2));
  if (failed.length) process.exit(1);
}

main().catch((e) => {
  console.error('扩展回归执行异常：', e);
  process.exit(1);
});
