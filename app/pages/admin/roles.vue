<script setup>
import { Shield, Check, X, Users, ArrowRight, Lock, Info } from 'lucide-vue-next';
import PageHeader from '~/components/ui/PageHeader.vue';
import Card from '~/components/ui/Card.vue';
import Button from '~/components/ui/Button.vue';
import StatusBadge from '~/components/ui/StatusBadge.vue';

definePageMeta({ layout: 'admin' });

/**
 * 与后端 src/lib/permissions.js 和路由守卫严格对齐的角色矩阵。
 *
 * 后端按三组角色常量控制接口：
 * - ROLE_ADMIN_ONLY = ['administrator']
 * - ROLE_CONTENT    = ['administrator', 'editor', 'author']
 * - ROLE_ANY        = 全部登录用户（contributor / subscriber 也在内，但只开放明确声明的接口）
 *
 * 因此前端不再提供「本地创建自定义角色、刷新即丢且不改变服务端权限」的假编辑。
 */
const systemRoles = [
  {
    id: 'administrator',
    name: '管理员',
    group: 'ROLE_ADMIN_ONLY + 全部内容权限',
    tone: 'danger',
    summary: '拥有系统最高控制权，可以管理用户、设置、备份、密钥与插件。',
    allowed: ['文章 / 页面 / 媒体完整管理', '评论审核与修订回滚', '分类、标签、菜单、小工具', '用户与角色分配（仅管理员）', '系统设置与 SMTP 配置（仅管理员）', '数据库备份 / 恢复 / API 密钥（仅管理员）', '插件安装、启停与配置（仅管理员）'],
    denied: [],
  },
  {
    id: 'editor',
    name: '编辑',
    group: 'ROLE_CONTENT',
    tone: 'accent',
    summary: '负责日常内容生产与互动审核，不包含系统级配置权限。',
    allowed: ['创建 / 修改 / 删除文章与页面', '媒体上传与删除', '分类、标签、菜单、小工具管理', '修订历史查看、对比与回滚', '评论读取、审核与删除', '读取统计数据与设置（脱敏）'],
    denied: ['用户创建 / 编辑 / 删除', '修改系统设置与 SMTP', '备份创建 / 下载 / 恢复', 'API 密钥与插件管理'],
  },
  {
    id: 'author',
    name: '作者',
    group: 'ROLE_CONTENT',
    tone: 'success',
    summary: '后端当前将作者归入内容角色组（ROLE_CONTENT），与编辑共享内容域接口权限。',
    allowed: ['文章与页面创建 / 修改 / 删除', '媒体库读写', '分类、标签、菜单与小工具管理', '评论审核与修订回滚', '通知与本人资料'],
    denied: ['用户与角色管理', '系统设置写入与备份恢复', 'API 密钥与插件安装管理'],
    note: '注意：后端目前未在路由层限制「作者只能改本人文章」。若需严格归属隔离，需要后端补充 author_id 归属校验。',
  },
  {
    id: 'contributor',
    name: '贡献者',
    group: 'ROLE_ANY（不含 ROLE_CONTENT）',
    tone: 'warning',
    summary: '属于已登录用户，但不在后端 ROLE_CONTENT 内容写权限组中。',
    allowed: ['登录与查看个人通知', '提交评论（走评论开关与审核规则）', '读取公开文章 / 页面 / 分类 / 标签'],
    denied: ['通过接口创建或修改文章 / 页面（POST/PUT /posts 要求 ROLE_CONTENT）', '媒体上传与评论审核', '系统设置 / 用户 / 备份 / 密钥管理'],
  },
  {
    id: 'subscriber',
    name: '订阅者',
    group: 'ROLE_ANY（不含 ROLE_CONTENT）',
    tone: 'neutral',
    summary: '普通登录账号，主要用于评论互动与个人通知。',
    allowed: ['登录与查看个人通知', '发表评论与回复', '浏览公开内容'],
    denied: ['后台内容写入与审核', '媒体、菜单、小工具管理', '全部系统级管理接口'],
  },
];

const selectedId = ref('administrator');
const selectedRole = computed(() => systemRoles.find((role) => role.id === selectedId.value) || systemRoles[0]);
</script>

<template>
  <div class="admin-container">
    <PageHeader
      eyebrow="ACCESS CONTROL"
      title="角色与权限边界"
      description="展示后端当前实际执行的角色授权模型。角色本身由服务端固定定义，分配给用户后实时生效。"
    >
      <template #actions>
        <Button to="/admin/users" :icon-left="Users">前往用户管理分配角色</Button>
      </template>
    </PageHeader>

    <div class="mb-6 flex items-start gap-3 rounded-2xl border border-info/25 bg-info/10 p-4 text-sm leading-relaxed text-fg">
      <Info class="mt-0.5 h-4 w-4 shrink-0 text-info" aria-hidden="true" />
      <div>
        <p class="font-medium">权限以服务端路由守卫为最终边界</p>
        <p class="mt-1 text-xs text-muted">用户角色字段保存在数据库 users.role 中。API 密钥则使用独立的 scope 机制（如 <code class="font-mono text-fg">posts:read</code>），与用户角色互不混用，可在「API 密钥」页单独管理。</p>
      </div>
    </div>

    <div class="grid items-start gap-6 lg:grid-cols-[20rem_minmax(0,1fr)]">
      <Card padding="sm" class="lg:sticky lg:top-20">
        <ul class="space-y-1" aria-label="选择角色">
          <li v-for="role in systemRoles" :key="role.id">
            <button
              type="button"
              class="flex w-full items-center justify-between gap-3 rounded-xl px-3.5 py-3 text-left transition-colors"
              :class="selectedId === role.id ? 'bg-accent/10 text-accent' : 'text-fg hover:bg-surface-2'"
              :aria-pressed="selectedId === role.id"
              @click="selectedId = role.id"
            >
              <span class="min-w-0">
                <span class="block text-sm font-semibold">{{ role.name }}</span>
                <span class="mt-0.5 block truncate font-mono text-[11px] text-muted">{{ role.id }}</span>
              </span>
              <StatusBadge :tone="role.tone">系统角色</StatusBadge>
            </button>
          </li>
        </ul>
      </Card>

      <div class="min-w-0 space-y-5">
        <Card>
          <div class="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-5">
            <div>
              <div class="flex flex-wrap items-center gap-2.5">
                <Shield class="h-5 w-5 text-accent" aria-hidden="true" />
                <h2 class="text-lg font-semibold text-fg">{{ selectedRole.name }}</h2>
                <code class="rounded-md bg-surface-2 px-2 py-0.5 font-mono text-xs text-muted">{{ selectedRole.id }}</code>
              </div>
              <p class="mt-2 max-w-2xl text-sm leading-relaxed text-muted">{{ selectedRole.summary }}</p>
            </div>
            <StatusBadge :tone="selectedRole.tone">{{ selectedRole.group }}</StatusBadge>
          </div>

          <div class="mt-6 grid gap-6 md:grid-cols-2">
            <section aria-label="允许的操作">
              <h3 class="mb-3 flex items-center gap-2 text-xs font-semibold tracking-wide text-success">
                <Check class="h-4 w-4" />已授权能力
              </h3>
              <ul class="space-y-2.5">
                <li v-for="item in selectedRole.allowed" :key="item" class="flex items-start gap-2.5 text-xs leading-relaxed text-fg">
                  <Check class="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" aria-hidden="true" /><span>{{ item }}</span>
                </li>
              </ul>
            </section>

            <section aria-label="受限操作">
              <h3 class="mb-3 flex items-center gap-2 text-xs font-semibold tracking-wide text-muted">
                <Lock class="h-3.5 w-3.5" />未授权操作（服务端返回 403）
              </h3>
              <ul v-if="selectedRole.denied.length" class="space-y-2.5">
                <li v-for="item in selectedRole.denied" :key="item" class="flex items-start gap-2.5 text-xs leading-relaxed text-muted">
                  <X class="mt-0.5 h-3.5 w-3.5 shrink-0 text-danger" aria-hidden="true" /><span>{{ item }}</span>
                </li>
              </ul>
              <p v-else class="rounded-xl bg-success/8 p-3 text-xs text-success">拥有所有系统与内容接口权限。</p>
            </section>
          </div>

          <p v-if="selectedRole.note" class="mt-6 rounded-xl border border-warning/25 bg-warning/10 px-4 py-3 text-xs leading-relaxed text-warning">
            {{ selectedRole.note }}
          </p>

          <template #footer>
            <div class="flex flex-wrap items-center justify-between gap-3">
              <span class="text-xs text-muted">修改用户角色后立即写入数据库，无需刷新权限缓存</span>
              <Button to="/admin/users" variant="outline" size="sm" :icon-right="ArrowRight">管理用户角色</Button>
            </div>
          </template>
        </Card>
      </div>
    </div>
  </div>
</template>
