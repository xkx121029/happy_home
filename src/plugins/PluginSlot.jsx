import { Component } from 'react';
import { getSlotContributions } from './registry';
import { usePlugins } from '../state/PluginContext';

/**
 * 插槽渲染器：把「已启用插件」贡献到某个位置的内容渲染出来。
 *
 * 用法：
 *   <PluginSlot name={SLOTS.postAfter} post={post} />
 *   <PluginSlot name={SLOTS.commentForm} formId="comment" />
 *
 * 除 name 之外的 props 会原样传给插件组件（如 post / title / formId），
 * 这样插件不必自己去 useParams 或从 Context 里猜上下文。
 *
 * 没有任何已启用插件贡献这个插槽时返回 null，不产生多余的 DOM 包裹 ——
 * 所以插槽可以放心地撒在布局里，不会给默认站点留下一堆空 div。
 */

/**
 * 单个插件的错误边界。
 *
 * 插件是「后来插进别人页面里的代码」，它出错时不该让整页白屏 ——
 * 那是把插件的 bug 升级成站点不可用。这里兜住异常：出错的插件渲染为空，
 * 控制台留下一条带插件 id 的错误，其余页面照常。
 *
 * 用 class 组件是因为 React 至今只有 class 能实现 componentDidCatch，
 * 这不是风格选择。
 */
class PluginBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error, info) {
    console.error(
      `插件「${this.props.pluginId}」渲染失败，已跳过它（页面其余部分不受影响）:`,
      error,
      info?.componentStack
    );
  }

  render() {
    if (this.state.failed) return null;
    return this.props.children;
  }
}

export default function PluginSlot({ name, ...context }) {
  const { isEnabled } = usePlugins();

  const active = getSlotContributions(name).filter((item) => isEnabled(item.pluginId));
  if (active.length === 0) return null;

  return (
    <>
      {active.map(({ pluginId, Component: Contribution }) => (
        <PluginBoundary key={pluginId} pluginId={pluginId}>
          <Contribution pluginId={pluginId} {...context} />
        </PluginBoundary>
      ))}
    </>
  );
}
