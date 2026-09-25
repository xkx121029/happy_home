/**
 * 插件钩子总线。
 *
 * 内置插件的后端部分通过它挂进既有流程，而不必让每个业务模块都 import 插件模块 ——
 * 那样会形成「评论模块依赖验证码插件」这种反向依赖，插件一卸载业务代码就跟着报错。
 *
 * 工作方式：
 *   启动时  registry.install(hooks)  把所有内置插件的处理器登记进来（一次）
 *   请求时  hooks.emit('comment.beforeCreate', payload)
 *          总线自己按 plugins 表判断该插件是否已启用，未启用的处理器直接跳过。
 *
 * 两个刻意的设计：
 *   1. 是否启用的判断在**发射时**做，不是在登记时做。否则启用/停用插件必须重启进程。
 *   2. 处理器抛出的 PluginError 会被业务模块捕获并转成对应的 HTTP 错误
 *      （如验证码错误返回 400）。它带 status，是为了让「校验失败」与
 *      「服务器错误」在响应上能区分开 —— 都返回 500 的话，用户看不出是题答错了。
 */

/** 插件处理器主动抛出的、可以安全展示给调用方的错误。 */
class PluginError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.name = 'PluginError';
    this.status = status;
  }
}

module.exports = createPluginHooks;
// 插件实现需要 import 这个错误类来抛「可展示给调用方」的失败，
// 挂在工厂函数上导出，避免再单开一个模块。
module.exports.PluginError = PluginError;

function createPluginHooks({ getDb, execQuery }) {
  /** hookName → [{ pluginId, handler }] */
  const handlers = new Map();

  /**
   * 登记某个插件的处理器。
   * @param {string} pluginId
   * @param {Record<string, Function>} hooks hookName → handler
   */
  function register(pluginId, hooks = {}) {
    for (const [hookName, handler] of Object.entries(hooks)) {
      if (typeof handler !== 'function') continue;
      if (!handlers.has(hookName)) handlers.set(hookName, []);
      handlers.get(hookName).push({ pluginId, handler });
    }
  }

  /** 当前已启用的插件 id 集合。 */
  function enabledPluginIds() {
    try {
      const db = getDb();
      if (!db) return new Set();
      const rows = execQuery(db, 'SELECT id FROM plugins WHERE enabled = 1');
      return new Set(rows.map((row) => row.id));
    } catch (error) {
      // 插件表还没建好（例如迁移中途）时不该让业务请求整体失败
      console.error('读取已启用插件失败:', error);
      return new Set();
    }
  }

  /**
   * 发射一个钩子。处理器按登记顺序同步执行，抛出的 PluginError 原样向上抛，
   * 由调用方决定怎么响应。
   *
   * 刻意不做「处理器失败就吞掉」：验证码这类钩子的全部价值就在于能拦住请求，
   * 吞掉异常等于装了插件却不起作用 —— 那是比不装更糟的状态。
   */
  function emit(hookName, payload = {}, context = {}) {
    const list = handlers.get(hookName);
    if (!list || list.length === 0) return;

    const enabled = enabledPluginIds();
    for (const { pluginId, handler } of list) {
      if (!enabled.has(pluginId)) continue;
      handler(payload, context);
    }
  }

  /** 某个钩子上有没有已启用的处理器（给「可选能力」这类分支判断用）。 */
  function hasEnabled(hookName) {
    const list = handlers.get(hookName);
    if (!list || list.length === 0) return false;
    const enabled = enabledPluginIds();
    return list.some(({ pluginId }) => enabled.has(pluginId));
  }

  return { register, emit, hasEnabled, enabledPluginIds, PluginError };
};
