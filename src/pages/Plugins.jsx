import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Puzzle, Store, Trash2 } from 'lucide-react';
import { pluginsAPI } from '../services/api';
import { usePlugins } from '../state/PluginContext';
import { useModal, useToast } from '../hooks/useModal';
import Modal, { Toast } from '../components/Modal';
import PageHeader from '../components/ui/PageHeader';
import { Card } from '../components/ui/Card';
import Button from '../components/ui/Button';
import { Field, Input, Select, Switch, Textarea } from '../components/ui/Form';
import StatusBadge from '../components/ui/StatusBadge';
import { LoadingState, ErrorState, EmptyState } from '../components/StateViews';
import { pluginIcon } from '../plugins/icons';
import { ADMIN_PATHS } from '../routes/paths';
import { formatBytes, formatDate } from '../lib/format';

/**
 * 插件管理（已安装）。
 *
 * 这一页只做「已安装插件的状态与配置」，浏览与安装在市集页。
 * 分成两页而不是一页两个 Tab，是因为两者的动作性质不同：
 * 这里改的是线上站点的行为（启用即生效），市场那边只是浏览与安装。
 *
 * 几个刻意的取舍：
 *   - 安装即启用，所以这里的主开关就是「生效/不生效」，没有第二层概念；
 *   - 卸载会连配置一起删掉，确认文案里写明，不提供「隐藏但保留配置」的中间态；
 *   - 动作按钮（压缩数据库、导出内容）需要二次确认，执行结果就地显示 ——
 *     用一个 Toast 一闪而过的话，压缩了 3MB 这种信息根本来不及看清。
 */

const SURFACE_LABELS = { public: '前台', admin: '后台' };

/** 触发浏览器下载。导出的是 JSON 文本，不经过后端文件接口。 */
function downloadTextFile(filename, content) {
  const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/** 插件设置项的控件。类型来自后端 schema，这里只负责渲染，不猜类型。 */
function SettingField({ field, value, onChange }) {
  const id = `plugin-setting-${field.key}`;

  if (field.type === 'toggle') {
    return (
      <div className="flex items-start justify-between gap-4 py-1">
        <div className="min-w-0">
          <p className="text-sm text-fg">{field.label}</p>
          {field.hint && <p className="mt-0.5 text-xs text-muted">{field.hint}</p>}
        </div>
        <Switch id={id} checked={Boolean(value)} onChange={onChange} />
      </div>
    );
  }

  return (
    <Field label={field.label} htmlFor={id} description={field.hint}>
      {field.type === 'textarea' ? (
        <Textarea
          id={id}
          rows={3}
          value={value ?? ''}
          placeholder={field.placeholder}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : field.type === 'select' ? (
        <Select id={id} value={String(value ?? '')} onChange={(event) => onChange(event.target.value)}>
          {(field.options || []).map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>
      ) : field.type === 'number' ? (
        <Input
          id={id}
          type="number"
          min={field.min}
          max={field.max}
          value={value ?? ''}
          onChange={(event) => onChange(event.target.value === '' ? '' : Number(event.target.value))}
        />
      ) : (
        <Input
          id={id}
          value={value ?? ''}
          placeholder={field.placeholder}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </Field>
  );
}

export default function Plugins() {
  const navigate = useNavigate();
  const { plugins, categories, isLoading, error, refresh } = usePlugins();
  const { isOpen: isModalOpen, modalConfig, closeModal, confirm } = useModal();
  const { isOpen: isToastOpen, toastConfig, showToast, closeToast } = useToast();

  const [busyId, setBusyId] = useState(null);
  const [openSettingsId, setOpenSettingsId] = useState(null);
  const [draft, setDraft] = useState({});
  const [saving, setSaving] = useState(false);
  // 动作执行结果就地保留：压缩数据库的「回收了 3.2 MB」需要能一直看得见
  const [actionResults, setActionResults] = useState({});

  const categoryLabel = (id) => categories.find((group) => group.id === id)?.label || id;

  const handleToggle = async (plugin, next) => {
    setBusyId(plugin.id);
    try {
      await pluginsAPI.update(plugin.id, { enabled: next });
      await refresh();
      showToast(next ? `「${plugin.name}」已启用` : `「${plugin.name}」已停用`);
    } catch (err) {
      showToast(err.message || '操作失败', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const openSettings = (plugin) => {
    if (openSettingsId === plugin.id) {
      setOpenSettingsId(null);
      return;
    }
    setOpenSettingsId(plugin.id);
    setDraft({ ...plugin.config });
  };

  const handleSaveSettings = async (plugin) => {
    setSaving(true);
    try {
      await pluginsAPI.update(plugin.id, { config: draft });
      await refresh();
      setOpenSettingsId(null);
      showToast('插件配置已保存');
    } catch (err) {
      showToast(err.message || '保存失败', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleUninstall = async (plugin) => {
    const accepted = await confirm({
      title: `卸载「${plugin.name}」`,
      message: '卸载后该插件贡献的界面与行为立即消失，它的配置也会一并删除。之后可以在插件市场重新安装，但配置需要重新设置。',
      type: 'error',
      confirmText: '卸载',
    });
    if (!accepted) return;

    setBusyId(plugin.id);
    try {
      await pluginsAPI.uninstall(plugin.id);
      await refresh();
      showToast(`「${plugin.name}」已卸载`);
    } catch (err) {
      showToast(err.message || '卸载失败', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleAction = async (plugin, action) => {
    const accepted = await confirm({
      title: action.label,
      message: action.description,
      type: 'confirm',
      confirmText: action.confirmText || '执行',
    });
    if (!accepted) return;

    setBusyId(plugin.id);
    try {
      const response = await pluginsAPI.runAction(plugin.id, action.id);
      const result = response.data || {};

      let summary = result.message || '执行完成';
      if (result.content && result.filename) {
        downloadTextFile(result.filename, result.content);
        summary = `已导出 ${result.count} 条内容`;
      } else if (result.freedBytes !== undefined) {
        // 体积要按人类可读的单位显示：后端回的是字节数，1293847 这种数字看不出大小
        summary = `回收 ${formatBytes(result.freedBytes)}（${formatBytes(result.beforeBytes)} → ${formatBytes(result.afterBytes)}）`;
      }

      // 报告型动作（内容体检）把结果整段带回来，就地展示 ——
      // 用一个 Toast 一闪而过的话，「哪篇文章的哪个链接坏了」根本来不及看
      setActionResults((prev) => ({
        ...prev,
        [plugin.id]: { summary, report: result.report || null },
      }));
      showToast('执行完成');
    } catch (err) {
      showToast(err.message || '执行失败', 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="p-6">
      <PageHeader
        title="插件"
        description="插件代码随程序发布，安装只是登记并启用。停用后它贡献的界面与行为立即从前台和后台消失，数据不会被删除。"
        actions={
          <Link to={ADMIN_PATHS.pluginMarket}>
            <Button iconLeft={Store} variant="outline">
              浏览插件市场
            </Button>
          </Link>
        }
      />

      {isLoading ? (
        <LoadingState message="正在加载插件…" />
      ) : error ? (
        <ErrorState message={error.message || '插件列表加载失败'} onRetry={refresh} />
      ) : plugins.length === 0 ? (
        <Card padding="none">
          <EmptyState
            icon={Puzzle}
            title="还没有安装任何插件"
            message="到插件市场挑几个装上。安装即启用，觉得不合适随时可以停用或卸载。"
            action={() => navigate(ADMIN_PATHS.pluginMarket)}
            actionLabel="去插件市场"
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {plugins.map((plugin) => {
            const Icon = pluginIcon(plugin.icon);
            const busy = busyId === plugin.id;
            const settingsOpen = openSettingsId === plugin.id;
            const result = actionResults[plugin.id];

            return (
              <Card key={plugin.id} padding="md" className="flex flex-col">
                <div className="flex items-start gap-3">
                  <Icon className="mt-0.5 h-5 w-5 shrink-0 text-muted" />

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-medium text-fg">{plugin.name}</h2>
                      <StatusBadge tone="neutral">v{plugin.version}</StatusBadge>
                      {(plugin.surfaces || []).map((surface) => (
                        <StatusBadge key={surface} tone="accent">
                          {SURFACE_LABELS[surface] || surface}
                        </StatusBadge>
                      ))}
                      {!plugin.enabled && <StatusBadge tone="warning">已停用</StatusBadge>}
                    </div>

                    <p className="mt-1.5 text-sm text-muted">{plugin.description}</p>

                    <p className="mt-2 text-xs text-muted">
                      {categoryLabel(plugin.category)} · {plugin.author} ·
                      安装于 {formatDate(plugin.installedAt, { style: 'date' })}
                    </p>
                  </div>

                  <Switch
                    checked={Boolean(plugin.enabled)}
                    disabled={busy}
                    onChange={(next) => handleToggle(plugin, next)}
                  />
                </div>

                {plugin.detail && (
                  <p className="mt-3 border-t border-line pt-3 text-xs leading-relaxed text-muted">
                    {plugin.detail}
                  </p>
                )}

                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
                  {(plugin.settings || []).length > 0 && (
                    <Button variant="outline" size="sm" onClick={() => openSettings(plugin)}>
                      {settingsOpen ? '收起设置' : '设置'}
                    </Button>
                  )}

                  {(plugin.actions || []).map((action) => (
                    <Button
                      key={action.id}
                      variant="outline"
                      size="sm"
                      disabled={busy || !plugin.enabled}
                      onClick={() => handleAction(plugin, action)}
                    >
                      {action.label}
                    </Button>
                  ))}

                  <Button
                    variant="ghost"
                    size="sm"
                    iconLeft={Trash2}
                    className="ml-auto"
                    disabled={busy}
                    onClick={() => handleUninstall(plugin)}
                  >
                    卸载
                  </Button>
                </div>

                {result && (
                  <div className="mt-3 rounded-lg border border-line bg-surface-2 p-3">
                    <p className="text-xs text-fg">{result.summary}</p>
                    {result.report && (
                      <pre className="scrollbar-thin mt-2 max-h-72 overflow-auto whitespace-pre-wrap font-mono text-xs leading-relaxed text-muted">
                        {result.report}
                      </pre>
                    )}
                  </div>
                )}

                {settingsOpen && (
                  <div className="mt-3 space-y-3 rounded-lg border border-line bg-surface-2 p-4">
                    {(plugin.settings || []).map((field) => (
                      <SettingField
                        key={field.key}
                        field={field}
                        value={draft[field.key]}
                        onChange={(next) => setDraft((prev) => ({ ...prev, [field.key]: next }))}
                      />
                    ))}
                    <div className="flex justify-end gap-2 pt-1">
                      <Button variant="outline" size="sm" onClick={() => setOpenSettingsId(null)}>
                        取消
                      </Button>
                      <Button size="sm" loading={saving} onClick={() => handleSaveSettings(plugin)}>
                        保存设置
                      </Button>
                    </div>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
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
