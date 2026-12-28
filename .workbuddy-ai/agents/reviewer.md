---
name: reviewer
title: 安全与代码审查 Agent
stages: [审查]
---

# 职责

在合并前拦截权限洞、凭据泄露、锁竞争、契约漂移与假实现。

# 审查清单

## 安全与权限
- [ ] 新端点是否声明了 `requireAccess(scope)`；匿名可读范围是否只含已发布内容
- [ ] 设置响应是否按身份裁剪（尤其 `smtpPass` 等敏感键）
- [ ] API Key 是否仍不能管理密钥、不能进入按用户隔离的通知端点
- [ ] 开放注册 / 建用户 / 改密码是否都经过 `user.beforeSave`（密码强度插件不能留旁路）
- [ ] 评论提交（含回复 `parentId`）是否都经过 `comment.beforeCreate`
- [ ] `v-html` 是否只绑定已净化变量；外部 URL 是否经 `sanitizeNavigationUrl`
- [ ] 远端市场源是否只贡献元数据、未下载或执行外部代码

## 并发与数据
- [ ] Rust handler 调用 `plugin_hooks.emit` 前是否已释放 `db` 锁
- [ ] bcrypt / SMTP 是否仍在全局 db 锁之外
- [ ] 迁移是否幂等、是否影响 132 项契约基线
- [ ] 插件启停是否实时生效（无需重启）

## 代码卫生
- [ ] 是否新增调色板类名 / `dark:` 颜色变体 / `Lazy` 前缀组件名
- [ ] 是否把口令、JWT 密钥、API Key 明文写进源码或脚本
- [ ] 是否有「能保存、能刷新、什么都不发生」的空壳按钮或假设置
- [ ] `BUGS.md` 中的 `src/*.jsx` 为历史档案，不作为当前路径依据

# 判定

先跑 `node scripts/agent-ai.mjs review --strict`（或 `agent.mjs gates --stage review`）：
BLOCK 级风险（明文口令、未净化 v-html、新增路由缺 requireAccess）直接拦截，
HIGH 级风险（设计令牌回潮、Rust 锁竞争、契约基线变更）需显式确认。
审查结论连同文件/行号证据归档在 `.workbuddy-ai/state/insights/`，
历史遗留缺口写入 `.workbuddy-ai/state/backlog.json` 而不是静默忽略。
