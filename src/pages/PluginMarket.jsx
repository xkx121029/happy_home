import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ExternalLink, Puzzle, Search, Store } from 'lucide-react';
import { pluginsAPI } from '../services/api';
import { usePlugins } from '../state/PluginContext';
import { useResource } from '../hooks/useResource';
import { useModal, useToast } from '../hooks/useModal';
import Modal, { Toast } from '../components/Modal';
import PageHeader from '../components/ui/PageHeader';
import { Card } from '../components/ui/Card';
import Button from '../components/ui/Button';
import { Input } from '../components/ui/Form';
import StatusBadge from '../components/ui/StatusBadge';
import { LoadingState, ErrorState, EmptyState } from '../components/StateViews';
import { pluginIcon } from '../plugins/icons';
import { ADMIN_PATHS } from '../routes/paths';
import { cn } from '../lib/cn';

/**
 * 插件市场。
 *
 * 目录有两个来源，界面上必须区分清楚，否则用户会以为这里能装任何东西：
 *
 *   内置目录   随程序发布，可以安装。安装即启用。
 *   远端市场源 在「设置 → 插件」里配置一个 JSON 地址，服务端拉回来只为两件事：
 *              给内置插件提示有更新版本（要升级程序本体才能拿到），
 *              以及列出本程序还不认识的条目 —— 那些标为不可安装。
 *
 * 远端源的存在意义是「知道外面有什么」，而不是「把外面的代码拉进来跑」。
 * 页面上的措辞与徽标都按这个事实写，不制造可以安装第三方插件的错觉。
 */

const SURFACE_LABELS = { public: '前台', admin: '后台' };

const SOURCE_STATUS_TEXT = {
  'not-configured': '未配置远端市场源，当前只显示随程序发布的内置插件。',
  ok: '远端市场源已连接。',
  failed: '远端市场源不可用，仅显示内置插件。',
};

export default function PluginMarket() {
  const { refresh: refreshInstalled } = usePlugins();
  const { isOpen: isModalOpen, modalConfig, closeModal, confirm } = useModal();
  const { isOpen: isToastOpen, toastConfig, showToast, closeToast } = useToast();

  const { data, isLoading, error, refetch } = useResource(
    () => pluginsAPI.getMarket(),
    {
      initialData: { categories: [], plugins: [], source: {} },
      select: (res) => res?.data || { categories: [], plugins: [], source: {} },
    }
  );

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [installingId, setInstallingId] = useState(null);

  const { categories, plugins, source } = data;

  const categoryLabels = useMemo(() => {
    const map = new Map(categories.map((group) => [group.id, group.label]));
    return map;
  }, [categories]);

  const visible = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    const order = new Map(categories.map((group, index) => [group.id, index]));

    return plugins
      .filter((plugin) => (category === 'all' ? true : plugin.category === category))
      .filter((plugin) => {
        if (!keyword) return true;
        return [plugin.name, plugin.description, plugin.author, ...(plugin.tags || [])]
          .filter(Boolean)
          .some((text) => String(text).toLowerCase().includes(keyword));
      })
      .sort(
        (a, b) =>
          Number(Boolean(b.recommended)) - Number(Boolean(a.recommended)) ||
          (order.get(a.category) ?? 99) - (order.get(b.category) ?? 99) ||
          String(a.name).localeCompare(String(b.name), 'zh-CN')
      );
  }, [plugins, categories, category, query]);

  const handleInstall = async (plugin) => {
    const accepted = await confirm({
      title: `安装「${plugin.name}」`,
      message: `${plugin.description} 安装后立即启用，它贡献的界面与行为马上生效；随时可以在「插件」页停用或卸载。`,
      type: 'confirm',
      confirmText: '安装',
    });
    if (!accepted) return;

    setInstallingId(plugin.id);
    try {
      await pluginsAPI.install(plugin.id);
      await refetch();
      // 已启用集合变了，前台插槽与插件页都要跟着更新
      await refreshInstalled();
      showToast(`「${plugin.name}」已安装并启用`);
    } catch (err) {
      showToast(err.message || '安装失败', 'error');
    } finally {
      setInstallingId(null);
    }
  };

  const renderCard = (plugin) => {
    const Icon = pluginIcon(plugin.icon);
    const installable = plugin.installable !== false;
    const installing = installingId === plugin.id;

    return (
      <Card key={plugin.id} padding="md" className="flex flex-col">
        <div className="flex items-start gap-3">
          <Icon className="mt-0.5 h-5 w-5 shrink-0 text-muted" />

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-medium text-fg">{plugin.name}</h2>
              <StatusBadge tone="neutral">v{plugin.version}</StatusBadge>
              {plugin.recommended && <StatusBadge tone="accent">推荐</StatusBadge>}
              {plugin.installed && (
                <StatusBadge tone="success">
                  <Check className="mr-1 h-3 w-3" />
                  已安装
                </StatusBadge>
              )}
            </div>

            <p className="mt-1.5 text-sm text-muted">{plugin.description}</p>

            {plugin.detail && (
              <p className="mt-2 text-xs leading-relaxed text-muted">{plugin.detail}</p>
            )}

            <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
              <span>{categoryLabels.get(plugin.category) || plugin.category}</span>
              {plugin.author && <span>{plugin.author}</span>}
              {(plugin.surfaces || []).map((surface) => (
                <span key={surface}>{SURFACE_LABELS[surface] || surface}</span>
              ))}
              {plugin.server && <span>含后端实现</span>}
            </div>

            {(plugin.tags || []).length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {plugin.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded bg-surface-2 px-1.5 py-0.5 text-xs text-muted"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            )}

            {plugin.updateAvailable && (
              <p className="mt-2 text-xs text-warning">
                市场源报告有更新版本 v{plugin.latestVersion}，当前程序内置的是 v{plugin.version}。
                插件代码随程序发布，升级程序本体后才会生效。
              </p>
            )}

            {!installable && (
              <p className="mt-2 text-xs text-muted">
                这条来自远端市场源，本程序里没有对应的插件代码，因此不能安装。
                它出现在这里只是让你知道外面有这个东西。
              </p>
            )}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
          {plugin.installed ? (
            <Link to={ADMIN_PATHS.plugins}>
              <Button variant="outline" size="sm">
                前往管理
              </Button>
            </Link>
          ) : installable ? (
            <Button size="sm" loading={installing} onClick={() => handleInstall(plugin)}>
              安装
            </Button>
          ) : (
            <Button size="sm" variant="outline" disabled>
              不支持安装
            </Button>
          )}

          {plugin.homepage && (
            <a
              href={plugin.homepage}
              target="_blank"
              rel="noreferrer noopener"
              className="flex items-center gap-1 text-xs text-muted hover:text-accent transition-colors duration-100"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              主页
            </a>
          )}
        </div>
      </Card>
    );
  };

  return (
    <div className="p-6">
      <PageHeader
        title="插件市场"
        description="插件代码随程序发布，这里管的是安装与启用。远端市场源只提供版本信息与条目展示，不会把外部代码拉进来执行。"
        actions={
          <Link to={ADMIN_PATHS.plugins}>
            <Button variant="outline">已安装的插件</Button>
          </Link>
        }
      />

      {/* 市场源状态：远端不可用时必须说清楚，否则用户会以为目录就这么少 */}
      <Card padding="sm" className="mb-4">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
          <Store className="w-4 h-4 shrink-0 text-muted" />
          <span className={source.status === 'failed' ? 'text-warning' : 'text-muted'}>
            {SOURCE_STATUS_TEXT[source.status] || SOURCE_STATUS_TEXT['not-configured']}
          </span>
          {source.url && <code className="truncate font-mono text-muted">{source.url}</code>}
          {source.message && <span className="text-warning">{source.message}</span>}
          <Link
            to={ADMIN_PATHS.settings}
            className="ml-auto shrink-0 text-accent hover:opacity-80 transition-opacity duration-100"
          >
            配置市场源
          </Link>
        </div>
      </Card>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索插件名、简介或标签"
            className="pl-9"
            aria-label="搜索插件"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[{ id: 'all', label: '全部' }, ...categories].map((group) => (
            <button
              key={group.id}
              type="button"
              onClick={() => setCategory(group.id)}
              className={cn(
                'rounded-lg px-3 py-1.5 text-sm transition-colors duration-100',
                category === group.id
                  ? 'bg-accent-50 text-accent'
                  : 'text-muted hover:bg-surface-2 hover:text-fg'
              )}
            >
              {group.label}
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <LoadingState message="正在加载插件市场…" />
      ) : error ? (
        <ErrorState message={error.message || '插件市场加载失败'} onRetry={refetch} />
      ) : visible.length === 0 ? (
        <Card padding="none">
          <EmptyState
            icon={Puzzle}
            title="没有匹配的插件"
            message={
              query
                ? `没有找到与「${query}」相关的插件，换个关键词试试。`
                : '这个分类下暂时没有插件。'
            }
            action={query ? () => setQuery('') : undefined}
            actionLabel="清除搜索"
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">{visible.map(renderCard)}</div>
      )}

      <Modal
        isOpen={isModalOpen}
        onClose={closeModal}
        title={modalConfig.title}
        message={modalConfig.message}
        type={modalConfig.type}
        confirmText={modalConfig.confirmText}
        cancelText={modalConfig.cancelText}
        onConfirm={modalConfig.onConfirm}
      />

      <Toast
        isOpen={isToastOpen}
        message={toastConfig.message}
        type={toastConfig.type}
        duration={toastConfig.duration}
        onClose={closeToast}
      />
    </div>
  );
}
