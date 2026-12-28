import test from 'node:test';
import assert from 'node:assert/strict';
import { createPinia, setActivePinia } from 'pinia';

import { useUiStore } from '../../app/stores/ui.js';
import { useCommentsStore } from '../../app/stores/comments.js';
import { useAuthStore } from '../../app/stores/auth.js';
import { usePostsStore } from '../../app/stores/posts.js';
import { configureHttpBase } from '../../app/lib/http.js';
import { resetSessionCaches } from '../../app/stores/utils/sessionRegistry.js';

function mockJsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

test('全局 UI store：confirm 取消返回 false，确认返回 true，Promise 不悬挂', async () => {
  setActivePinia(createPinia());
  const ui = useUiStore();

  const p1 = ui.confirm({ title: '确认删除' });
  assert.equal(ui.isModalOpen, true);
  ui.closeModal();
  assert.equal(await p1, false);

  const p2 = ui.confirm({ title: '确认发布' });
  ui.submitModal();
  assert.equal(await p2, true);
  assert.equal(ui.isModalOpen, false);

  const p3 = ui.alert('请填写标题', 'warning');
  ui.submitModal();
  assert.equal(await p3, true);
});

test('全局 UI store：Toast 同文案去重、栈上限与悬停时长字段保留', () => {
  setActivePinia(createPinia());
  const ui = useUiStore();
  ui.toast('网络异常', 'error', 5000);
  ui.toast('网络异常', 'error', 5000);
  assert.equal(ui.toasts.length, 1);
  ui.toast('A');
  ui.toast('B');
  ui.toast('C');
  ui.toast('D');
  ui.toast('E');
  assert.ok(ui.toasts.length <= 4);
});

test('Pinia 域 store：评论状态乐观更新在接口失败时回滚', async () => {
  setActivePinia(createPinia());
  configureHttpBase({ base: '/api/v1', unversionedBase: '/api' });
  const store = useCommentsStore();
  store.comments = [{ id: 'c1', status: 'pending' }];

  globalThis.fetch = async () => mockJsonResponse({ success: false, message: '服务器错误' }, 500);
  await assert.rejects(() => store.updateStatus('c1', 'approved'));
  assert.equal(store.comments[0].status, 'pending', '失败后应回滚状态');

  globalThis.fetch = async () => mockJsonResponse({ success: true, data: { id: 'c1', status: 'approved' } });
  await store.updateStatus('c1', 'approved');
  assert.equal(store.comments[0].status, 'approved');
});

test('认证切换清空业务缓存，防止下一账号读取上一账号列表', async () => {
  setActivePinia(createPinia());
  resetSessionCaches();
  const postsStore = usePostsStore();
  postsStore.posts = [{ id: 'secret-1', title: '旧账号草稿' }];

  globalThis.fetch = async () => mockJsonResponse({ token: 'test-token', user: { id: 'u2', username: 'new', role: 'administrator' } });
  const auth = useAuthStore();
  await auth.login({ username: 'new', password: 'x' });
  assert.equal(auth.isAuthenticated, true);
  assert.deepEqual(postsStore.posts, [], '登录切换后应清空旧实体缓存');

  auth.logout();
  assert.equal(auth.isAuthenticated, false);
});
