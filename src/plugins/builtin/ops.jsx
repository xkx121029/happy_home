import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw, ShieldCheck, Wrench } from 'lucide-react';
import { pluginsAPI } from '../../services/api';
import { useAuth } from '../../state/AuthContext';
import { usePluginConfig } from '../../state/PluginContext';
import { Input } from '../../components/ui/Form';

/**
 * 安全与运维类插件的组件实现。
 *
 * 这一组里只有评论验证码需要界面 —— 数据库维护与内容导出是纯后端动作，
 * 由插件页按后端下发的 actions 渲染按钮，不需要这里写组件。
 */

/**
 * 评论验证码。
 *
 * 题目由后端签发，答案只存在服务端内存里，前端拿不到 —— 所以这里能做的
 * 只有「取题、收集答案、原样提交」。它不是一个前端校验，前端也校验不了。
 *
 * 两个 input 用 name 而不是受控 state：它们要跟着外层评论表单一起提交，
 * 由表单的 FormData 收集，这样插槽不必和宿主表单约定回调。
 *
 * `attempt` 由宿主表单传入，每次提交结束后自增 —— 令牌是一次性的，
 * 提交过一次（无论成功还是答错）都必须换新题，否则第二次提交必然失败。
 */
export function CommentCaptcha({ attempt = 0 }) {
  const [challenge, setChallenge] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await pluginsAPI.getCaptchaChallenge();
      setChallenge(response.data);
    } catch (err) {
      setChallenge(null);
      setError(err.message || '验证码加载失败，请点「换一题」重试');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load, attempt]);

  return (
    <div className="mb-4">
      <label className="mb-2 flex items-center gap-1.5 text-sm font-medium text-fg">
        <ShieldCheck className="w-4 h-4 text-muted" />
        验证码
        <span className="text-danger">*</span>
      </label>

      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-lg border border-line bg-surface-2 px-3 py-1.5 text-sm tabular-nums text-fg">
          {loading ? '加载中…' : challenge ? challenge.question : '—'}
        </span>

        {/* key 绑定 token：换题时输入框会重新挂载，上一题填的答案自动清空 */}
        <Input
          key={challenge?.token || 'pending'}
          name="captchaAnswer"
          inputMode="numeric"
          autoComplete="off"
          placeholder="答案"
          aria-label="验证码答案"
          aria-invalid={Boolean(error)}
          className="w-24"
        />

        <button
          type="button"
          onClick={load}
          disabled={loading}
          className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs text-muted hover:text-fg transition-colors duration-100 disabled:opacity-50"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          换一题
        </button>
      </div>

      {challenge && <input type="hidden" name="captchaToken" value={challenge.token} />}
      {error && <p className="mt-1.5 text-xs text-danger">{error}</p>}
    </div>
  );
}

// ---------------------------------------------------------------- 维护模式

export function MaintenanceMode({ pluginId }) {
  const { title, message, allowAdmins } = usePluginConfig(pluginId);
  const { user, isAuthenticated } = useAuth();

  // 管理员可以直接看到站点，不必为了改一句话先把自己关在门外
  const bypass =
    allowAdmins !== false && isAuthenticated && user?.role === 'administrator';
  if (bypass) return null;

  return (
    // 盖住整个前台。这是给访客看的公告，**不是访问控制** ——
    // 页面资源仍然会下发到浏览器，真要拦住访问得在反向代理或服务端做，
    // 插件说明里也是这么写的。
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-bg p-6">
      <div className="w-full max-w-md text-center">
        <Wrench className="mx-auto mb-5 h-8 w-8 text-muted" />
        <h1 className="text-xl font-semibold text-fg">{title || '站点维护中'}</h1>
        <p className="mt-3 text-sm leading-relaxed text-muted">
          {message || '我们正在对站点做一些调整，稍后回来。'}
        </p>
        <Link
          to="/login"
          className="mt-6 inline-block text-sm text-accent hover:opacity-80 transition-opacity duration-100"
        >
          管理员登录
        </Link>
      </div>
    </div>
  );
}
