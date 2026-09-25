const express = require('express');
const catalog = require('../../plugins/catalog');

/**
 * 插件管理：市场目录、安装、启用/停用、卸载、手动动作。
 *
 * 三条设计约束：
 *
 * 1. **安装的是状态，不是代码。** 插件实现随项目打包（前端在 src/plugins/，
 *    后端在 src/plugins/registry.js）。这里只允许安装 catalog 里存在的 id，
 *    请求体里的代码、URL、路径一律不参与执行。所以「安装第三方插件」在当前
 *    架构下是不可能的 —— 这是有意的，代价写在市场页的说明里，而不是假装支持。
 *
 * 2. **远端市场源只提供元数据。** 配了 pluginMarketSource 之后，服务端会去拉一份
 *    JSON 目录，用途只有两个：给内置插件提示「有更新版本」（程序本体需要升级），
 *    以及列出本程序还不认识的条目（标记为不可安装）。拉到的内容永远不会被执行。
 *
 * 3. **匿名只看到前台插件。** 前台页面需要知道「哪些插件开着」才能渲染它们贡献的
 *    界面，所以 /plugins 对匿名开放；但只返回 surfaces 含 'public' 且已启用的条目，
 *    后台专用插件与未安装插件都不出现。插件配置照常下发 —— 前台插件（如公告条文案）
 *    的配置本来就是要渲染给访客看的。
 */
module.exports = function createPluginsRoutes(deps) {
  const {
    getDb, saveDatabase, execQuery, getSingle,
    dbHelpers, ok, fail, requireAccess, pluginRegistry,
    ROLE_ADMIN_ONLY, ROLE_CONTENT,
  } = deps;
  const router = express.Router();

  const REMOTE_CACHE_TTL_MS = 5 * 60 * 1000;
  const REMOTE_TIMEOUT_MS = 5000;
  /** url → { at, status, message, plugins } */
  const remoteCache = new Map();

  // ------------------------------------------------------------ 读取与写入
  function installedRows() {
    const db = getDb();
    return execQuery(db, 'SELECT * FROM plugins ORDER BY installed_at DESC');
  }

  function findRow(id) {
    const db = getDb();
    return getSingle(db, 'SELECT * FROM plugins WHERE id = ?', [id]);
  }

  /** 把库里的行与目录元数据合起来；目录里没有的（历史遗留）只给库里的字段。 */
  function mergeRow(row) {
    const meta = catalog.CATALOG_BY_ID.get(row.id);
    return {
      ...(meta ? catalog.toCatalogItem(meta) : { id: row.id, name: row.name, settings: [], actions: [] }),
      version: meta ? meta.version : row.version,
      installedVersion: row.version,
      installed: true,
      enabled: row.enabled === 1,
      installedAt: row.installed_at,
      updatedAt: row.updated_at,
      // 配置按 schema 补默认值：插件没配过的键也要有值，否则前端读到 undefined
      config: pluginRegistry.readConfigWithDefaults(row.id),
      known: Boolean(meta),
    };
  }

  /**
   * 校验并收敛插件配置。
   *
   * 只接受 schema 里声明过的键，并且按声明的类型转换 ——
   * 不校验的话，前端一个手抖就能把字符串塞进 number 字段，
   * 插件读到之后算出来的东西全是 NaN，排查起来极难。
   */
  function sanitizeConfig(meta, input) {
    const fields = meta?.settings || [];
    const out = {};
    if (!input || typeof input !== 'object') return out;

    for (const field of fields) {
      if (input[field.key] === undefined) continue;
      const raw = input[field.key];

      if (field.type === 'number') {
        const num = Number(raw);
        if (Number.isNaN(num)) continue;
        const min = field.min ?? Number.NEGATIVE_INFINITY;
        const max = field.max ?? Number.POSITIVE_INFINITY;
        out[field.key] = Math.min(Math.max(num, min), max);
      } else if (field.type === 'toggle') {
        out[field.key] = raw === true || raw === 'true' || raw === 1;
      } else if (field.type === 'select') {
        const allowed = (field.options || []).map((option) => option.value);
        if (allowed.includes(String(raw))) out[field.key] = String(raw);
      } else {
        out[field.key] = String(raw).slice(0, 2000);
      }
    }
    return out;
  }

  // -------------------------------------------------------------- 远端市场
  /**
   * 拉取远端市场目录。
   *
   * 结果只当元数据用：不下载、不解析、更不执行任何代码。
   * 拉失败不是错误 —— 市场页照常显示内置目录，只是多一行「远端源不可用」。
   */
  async function loadRemoteCatalog(url) {
    if (!url) return { status: 'not-configured', message: '', plugins: [] };

    const cached = remoteCache.get(url);
    if (cached && Date.now() - cached.at < REMOTE_CACHE_TTL_MS) {
      return { status: cached.status, message: cached.message, plugins: cached.plugins };
    }

    let result = { status: 'failed', message: '', plugins: [] };

    if (typeof fetch !== 'function') {
      result.message = '当前 Node 版本不支持 fetch，无法访问远端市场源';
    } else {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), REMOTE_TIMEOUT_MS);
      try {
        const response = await fetch(url, {
          signal: controller.signal,
          headers: { Accept: 'application/json' },
        });
        if (!response.ok) {
          result.message = `远端市场源返回 HTTP ${response.status}`;
        } else {
          const payload = await response.json();
          const list = Array.isArray(payload) ? payload : payload?.plugins;
          if (!Array.isArray(list)) {
            result.message = '远端市场源格式不正确：需要数组或 { plugins: [...] }';
          } else {
            result = { status: 'ok', message: '', plugins: list.map(normalizeRemoteItem).filter(Boolean) };
          }
        }
      } catch (error) {
        result.message = error.name === 'AbortError' ? '远端市场源响应超时' : `远端市场源不可用：${error.message}`;
      } finally {
        clearTimeout(timer);
      }
    }

    remoteCache.set(url, { at: Date.now(), ...result });
    return result;
  }

  /** 远端条目只取这几个字段，且全部截断长度。其余字段一律丢弃。 */
  function normalizeRemoteItem(item) {
    if (!item || typeof item !== 'object') return null;
    if (typeof item.id !== 'string' || !item.id.trim()) return null;
    const text = (value, max) => (typeof value === 'string' ? value.slice(0, max) : '');
    const categoryIds = catalog.PLUGIN_CATEGORIES.map((group) => group.id);
    return {
      id: text(item.id, 80),
      name: text(item.name, 80) || text(item.id, 80),
      version: text(item.version, 32),
      description: text(item.description, 500),
      author: text(item.author, 80),
      category: categoryIds.includes(item.category) ? item.category : 'content',
      homepage: text(item.homepage, 300),
    };
  }

  /** 版本号比较：只认 1.2.3 这种数字段，比较不出大小就返回 false（不提示更新）。 */
  function isNewerVersion(candidate, current) {
    const parse = (value) => String(value || '').split('.').map((part) => Number.parseInt(part, 10));
    const next = parse(candidate);
    const now = parse(current);
    if (next.some(Number.isNaN) || now.some(Number.isNaN)) return false;
    for (let i = 0; i < Math.max(next.length, now.length); i += 1) {
      const a = next[i] || 0;
      const b = now[i] || 0;
      if (a !== b) return a > b;
    }
    return false;
  }

  // ------------------------------------------------------------ GET /plugins
  //
  // 同一端点按身份返回不同内容：
  //   管理员  → 全部已安装插件（含未启用），带完整元数据与配置
  //   匿名    → 只有「已启用且影响前台」的插件，前台据此渲染插槽
  router.get('/plugins', requireAccess('plugins:read', { roles: ROLE_CONTENT, anonymous: true }), (req, res) => {
    try {
      const isPublic = req.auth.level === 'public';
      let rows = installedRows();

      if (isPublic) {
        rows = rows.filter((row) => {
          if (row.enabled !== 1) return false;
          const meta = catalog.CATALOG_BY_ID.get(row.id);
          return Boolean(meta && meta.surfaces.includes('public'));
        });
      }

      const data = rows.map((row) => {
        const merged = mergeRow(row);
        if (!isPublic) return merged;
        // 匿名不需要知道安装时间、动作列表这些后台信息
        return { id: merged.id, name: merged.name, version: merged.version, enabled: true, config: merged.config };
      });

      const payload = { data, count: data.length };
      if (!isPublic) payload.categories = catalog.PLUGIN_CATEGORIES;
      ok(res, payload);
    } catch (error) {
      console.error(error);
      fail(res, 500, '服务器错误');
    }
  });

  // ------------------------------------------------------- GET /plugins/market
  //
  // 必须声明在 /plugins/:id 之前，否则 'market' 会被当成插件 id 匹配走。
  router.get('/plugins/market', requireAccess('plugins:read', { roles: ROLE_ADMIN_ONLY }), asyncHandlerWrapper(async (req, res) => {
    try {
      const settings = dbHelpers.getSettings();
      const sourceUrl = String(settings.pluginMarketSource || '').trim();
      const remote = await loadRemoteCatalog(sourceUrl);

      const rows = installedRows();
      const installedById = new Map(rows.map((row) => [row.id, row]));
      const remoteById = new Map(remote.plugins.map((item) => [item.id, item]));

      // 内置条目：安装状态 + 远端版本提示
      const builtin = catalog.PLUGINS.map((plugin) => {
        const item = catalog.toCatalogItem(plugin);
        const row = installedById.get(plugin.id);
        const remoteItem = remoteById.get(plugin.id);
        return {
          ...item,
          installable: true,
          installed: Boolean(row),
          enabled: row ? row.enabled === 1 : false,
          installedVersion: row?.version || null,
          // 远端报告有更新版本时只做提示：代码随程序打包，装不了新代码
          updateAvailable: Boolean(row && remoteItem && isNewerVersion(remoteItem.version, plugin.version)),
          latestVersion: remoteItem?.version || null,
        };
      });

      // 远端独有的条目：本程序不认识，只能展示
      const extra = remote.plugins
        .filter((item) => !catalog.CATALOG_BY_ID.has(item.id))
        .map((item) => ({ ...item, surfaces: [], server: false, tags: [], settings: [], actions: [], installable: false, installed: false, enabled: false }));

      ok(res, {
        data: {
          categories: catalog.PLUGIN_CATEGORIES,
          plugins: [...builtin, ...extra],
          source: {
            url: sourceUrl,
            status: remote.status,
            message: remote.message,
            count: remote.plugins.length,
          },
        },
      });
    } catch (error) {
      console.error(error);
      fail(res, 500, '服务器错误');
    }
  }));

  // ------------------------------------------------------- POST /plugins（安装）
  router.post('/plugins', requireAccess('plugins:write', { roles: ROLE_ADMIN_ONLY }), (req, res) => {
    try {
      const id = String(req.body?.id || '').trim();
      const meta = catalog.CATALOG_BY_ID.get(id);
      if (!meta) {
        // 只接受内置目录里的 id —— 不允许通过请求体引入任何外部代码
        return fail(res, 404, '插件不在内置目录中，本版本只能安装随程序发布的插件');
      }
      if (findRow(id)) {
        return fail(res, 409, '该插件已经安装');
      }

      const db = getDb();
      db.run(
        'INSERT INTO plugins (id, name, version, source, enabled, config) VALUES (?, ?, ?, ?, 1, ?)',
        [id, meta.name, meta.version, 'builtin', JSON.stringify({})]
      );
      saveDatabase();

      // 安装即启用：管理员点的是「安装」，装完还要再点一次开关才生效，
      // 只会让人以为插件没装上。要停用就在列表里关掉，那个开关就在旁边。
      ok(res, { message: `「${meta.name}」已安装并启用`, data: mergeRow(findRow(id)) }, 201);
    } catch (error) {
      console.error(error);
      fail(res, 500, '服务器错误');
    }
  });

  // ------------------------------------------------------ GET /plugins/:id
  router.get('/plugins/:id', requireAccess('plugins:read', { roles: ROLE_ADMIN_ONLY }), (req, res) => {
    try {
      const row = findRow(req.params.id);
      if (!row) return fail(res, 404, '插件未安装');
      ok(res, { data: mergeRow(row) });
    } catch (error) {
      console.error(error);
      fail(res, 500, '服务器错误');
    }
  });

  // ---------------------------------------------------- PUT /plugins/:id（启用/配置）
  router.put('/plugins/:id', requireAccess('plugins:write', { roles: ROLE_ADMIN_ONLY }), (req, res) => {
    try {
      const row = findRow(req.params.id);
      if (!row) return fail(res, 404, '插件未安装');

      const meta = catalog.CATALOG_BY_ID.get(req.params.id);
      const { enabled, config } = req.body || {};
      const db = getDb();

      if (enabled !== undefined) {
        db.run(
          "UPDATE plugins SET enabled = ?, updated_at = datetime('now') WHERE id = ?",
          [enabled ? 1 : 0, req.params.id]
        );
      }

      if (config !== undefined) {
        // 与已有配置合并，而不是整体替换：插件页只提交改动的字段时
        // 不该把其余设置一起清空
        const current = pluginRegistry.readConfigWithDefaults(req.params.id);
        const next = { ...current, ...sanitizeConfig(meta, config) };
        db.run(
          "UPDATE plugins SET config = ?, updated_at = datetime('now') WHERE id = ?",
          [JSON.stringify(next), req.params.id]
        );
      }

      saveDatabase();

      const updated = findRow(req.params.id);
      const message = enabled === undefined
        ? '插件配置已保存'
        : `「${updated.name}」已${enabled ? '启用' : '停用'}`;
      ok(res, { message, data: mergeRow(updated) });
    } catch (error) {
      console.error(error);
      fail(res, 500, '服务器错误');
    }
  });

  // ------------------------------------------------------ DELETE /plugins/:id
  router.delete('/plugins/:id', requireAccess('plugins:write', { roles: ROLE_ADMIN_ONLY }), (req, res) => {
    try {
      const row = findRow(req.params.id);
      if (!row) return fail(res, 404, '插件未安装');

      const db = getDb();
      db.run('DELETE FROM plugins WHERE id = ?', [req.params.id]);
      saveDatabase();

      ok(res, { message: `「${row.name}」已卸载，配置一并删除`, data: { id: req.params.id } });
    } catch (error) {
      console.error(error);
      fail(res, 500, '服务器错误');
    }
  });

  // ------------------------------------------- POST /plugins/:id/actions/:actionId
  router.post('/plugins/:id/actions/:actionId', requireAccess('plugins:write', { roles: ROLE_ADMIN_ONLY }), asyncHandlerWrapper(async (req, res) => {
    try {
      const row = findRow(req.params.id);
      if (!row) return fail(res, 404, '插件未安装');
      if (row.enabled !== 1) return fail(res, 400, '插件未启用，请先启用再执行');

      const impl = pluginRegistry.get(req.params.id);
      const action = impl?.actions?.[req.params.actionId];
      if (!action) return fail(res, 404, '该插件没有这个动作');

      const result = await action({ req, dbHelpers });
      ok(res, { message: '执行完成', data: result });
    } catch (error) {
      console.error(error);
      fail(res, 500, error.message || '执行失败');
    }
  }));

  // ------------------------------------------------ 插件自有端点 /plugins/<id>/*
  //
  // 插件可以声明 routes(router, ctx) 挂自己的端点。统一在启用检查之后挂载：
  // 停用的插件连端点都不存在，避免出现「界面不显示但接口还能调」的状态。
  for (const pluginId of pluginRegistry.ids) {
    const impl = pluginRegistry.get(pluginId);
    if (!impl?.routes) continue;

    const sub = express.Router();
    impl.routes(sub, deps);
    router.use(`/plugins/${pluginId}`, requireEnabled(pluginId), sub);
  }

  function requireEnabled(pluginId) {
    return (req, res, next) => {
      const row = findRow(pluginId);
      if (!row) return fail(res, 404, '插件未安装');
      if (row.enabled !== 1) return fail(res, 404, '插件未启用');
      return next();
    };
  }

  // express 4 不会自动捕获 async 处理器抛出的异常，需要显式兜住
  function asyncHandlerWrapper(handler) {
    return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
  }

  return router;
};
