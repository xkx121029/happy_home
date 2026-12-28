import test from 'node:test';
import assert from 'node:assert/strict';
import { createSlice } from '../../app/stores/utils/createSlice.js';
import { resetSessionCaches } from '../../app/stores/utils/sessionRegistry.js';

test('资源切片：并发请求合并、TTL 缓存与强制刷新', async () => {
  let calls = 0;
  const slice = createSlice({
    ttl: 60_000,
    fetchAll: async () => {
      calls += 1;
      await new Promise((r) => setTimeout(r, 20));
      return { data: [{ id: 1, title: 'a' }] };
    },
  });

  const results = await Promise.all([
    slice.ensureLoaded(),
    slice.ensureLoaded(),
    slice.ensureLoaded(),
    slice.ensureLoaded(),
  ]);
  assert.equal(calls, 1);
  assert.equal(results.every((r) => r[0].title === 'a'), true);

  await slice.ensureLoaded();
  assert.equal(calls, 1, 'TTL 内不重复请求');

  await slice.refresh();
  assert.equal(calls, 2);
});

test('资源切片：CRUD 返回实体并维护本地集合', async () => {
  const slice = createSlice({
    fetchAll: async () => ({ data: [{ id: 'a', title: 'A' }] }),
    fetchOne: async (id) => ({ data: { id, title: `详情 ${id}`, content: 'x' } }),
    create: async (data) => ({ data: { id: 'b', ...data } }),
    update: async (id, patch) => ({ data: { id, title: '旧包装', ...patch } }),
    remove: async () => ({ success: true }),
  });

  await slice.ensureLoaded();
  const created = await slice.createEntity({ title: 'B' });
  assert.equal(created.id, 'b', 'create 返回实体而非响应信封');
  assert.equal(slice.items.value[0].id, 'b');

  const updated = await slice.updateEntity('b', { title: 'B2', tags: ['t'] });
  assert.equal(updated.title, 'B2');
  assert.equal(slice.items.value.find((i) => i.id === 'b').tags[0], 't');

  await slice.removeEntity('b');
  assert.equal(slice.items.value.some((i) => i.id === 'b'), false);

  // 列表已清空且标记过加载：单条 fetchEntity 不触发全表下载
  const single = await slice.fetchEntity('a', { force: true });
  assert.equal(single.title, '详情 a');
});

test('会话重置后，旧会话在途请求不得污染新状态（generation 防串写）', async () => {
  let release;
  const gate = new Promise((r) => { release = r; });
  const slice = createSlice({
    fetchAll: async () => {
      await gate;
      return { data: [{ id: 'old', title: '旧账号数据' }] };
    },
  });

  const pending = slice.ensureLoaded();
  resetSessionCaches();
  release();
  await pending;

  assert.deepEqual(slice.items.value, []);
  assert.equal(slice.lastSyncedAt.value, 0);
  assert.equal(slice.error.value, null);
});

test('列表接口失败记录 error 但不抛出未处理 rejection，可再次重试恢复', async () => {
  let shouldFail = true;
  const slice = createSlice({
    fetchAll: async () => {
      if (shouldFail) throw new Error('boom');
      return { data: [{ id: 'ok' }] };
    },
  });
  const first = await slice.ensureLoaded();
  assert.deepEqual(first, []);
  assert.equal(slice.status.value, 'error');
  assert.equal(slice.error.value.message, 'boom');

  shouldFail = false;
  await slice.refresh();
  assert.equal(slice.items.value[0].id, 'ok');
  assert.equal(slice.error.value, null);
});
