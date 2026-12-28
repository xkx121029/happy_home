# Happy Home Agent 体检报告

- 生成时间：2026-12-28T13:04:14.459Z
- 健康分：**95/100**（通过 9 / 警告 1 / 失败 0）

| 项 | 状态 | 说明 |
|---|---|---|
| 关键目录与唯一真源 | PASS | 14 个关键文件/目录齐全 |
| Rust 业务域与插件目录完整性 | PASS | 20 个 Rust 业务域，39 个内置插件目录 |
| API 契约与响应形状门禁 | PASS | 108 处 record() 断言，基线 4 组，diffAgainstBaseline 已启用 |
| 前端单测覆盖 | PASS | 4 个测试文件，21 个 test() 用例 |
| 设计令牌与 v-html 护栏 | PASS | 无调色板类名 / dark: 颜色变体，v-html 变量命名合规 |
| 文档与代码事实一致性 | PASS | 未发现过时路径或已实现却标注未实现的漂移 |
| 凭据卫生（已跟踪文件） | WARN | .workbuddy-ai/state/backlog.json:66 默认管理员口令字面量；.workbuddy-ai/state/insights/review-2026-12-26T07-47-18-986Z.json:14 默认管理员口令字面量；.workbuddy-ai/state/insights/review-2026-12-26T07-47-32-427Z.json:14 默认管理员口令字面量；backend/rust/src/config.rs:17 已知弱默认 JWT 密钥兜底（带启动告警，生产须设 JWT_SECRET） |
| 业务代码功能桩扫描 | PASS | 业务代码中无活跃 TODO/FIXME/功能桩 |
| Agent 规范与待办追踪完整性 | PASS | 7 个角色、流程阶段门、backlog（12 项）齐全 |
| CI 全流程门禁 | PASS | agent-gate.yml 已配置 |
