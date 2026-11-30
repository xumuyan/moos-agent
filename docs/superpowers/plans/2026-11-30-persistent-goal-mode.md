# 持久目标模式 Implementation Plan

> **For agentic workers:** 按本计划逐项实现和复核。使用 writing-plans / executing-plans 工作流；当前会话执行，不新建工作树，不接管未跟踪探针文件。

**Goal:** 用可持续、可观察、可停止删除且按完整目标验收的 PI 目标模式替换桌面团队模式。

**Architecture:** 独立目标执行器负责工作、验收、恢复及取消；桌面 Host 负责会话级持久状态和分页。界面使用增量过程，原任务隔离和目录锁继续生效。

**Tech Stack:** Node ESM、PI SDK 1.5.0、SQLite、NSH TSX、AppKit。

## 1. 目标执行器

- [ ] 新增 `packages/pi-runtime/goal-runtime.mjs` 与 `goal-runtime.test.mjs`，导出 `runPiGoal(options, goal, update, dependencies)`，允许测试注入 PI runner 和可取消延迟。
- [ ] 先写测试：多轮验收补齐、重复差距继续、真实工具证据、过程输出、失败恢复、停止无迟到输出以及合成大用量。
- [ ] 运行 `node --test packages/pi-runtime/goal-runtime.test.mjs`，确认缺失模块失败，再实现。
- [ ] 执行会话沿用原会话；验收会话独立。`goal_verdict` 工具记录完整条件与本轮成功工具 ID，缺少工具证据不能通过；公开流带阶段和轮次。
- [ ] 复测专项并更新日志；本步骤不宣称完成 Host、界面或安装。

## 2. 持久化、时限及停止删除

- [ ] 修改 `desktop-team-goal.mjs` 接入目标执行器；兼容旧设置键，使用同一目标 ID 与运行代次防止旧回调覆盖。
- [ ] 在 `task-policy.mjs`、`store.mjs`、`scheduler.mjs` 为显式目标任务登记无总时限语义；普通任务保持现有限制，SDK 单次失联与工具期限保留。
- [ ] `desktop-host.mjs` 增加作用域校验后的清除目标操作；必须任务终态且工具收尾完成，清除不改聊天和项目文件。恢复前读现状，不能重新播放成功副作用。
- [ ] 更新 `desktop-team-goal.test.mjs`、scheduler/store 测试，执行对应 `node --test` 命令，覆盖取消/删除竞态及其他项目不受影响。

## 3. 完整过程与长跑协议

- [ ] Store 新增按任务 ID 和事件 ID 的有界分页查询，不能全量读事件后切片。
- [ ] Host 公开文字、命令和工具结果按持久事件生成稳定游标，删除 2800 事件截断行为；单页仍限 100 项与 64KiB。
- [ ] 不改七份未跟踪文件；新增由当前工作台直接使用的控制模块，替代目标路径对探针控制器 4096 序号及 2400 轮询预算的依赖。
- [ ] 增加跨缓存淘汰、超过旧事件边界、断线重开和慢消费者专项；避免无界数组和全历史刷新。

## 4. 目标界面及兼容能力

- [ ] `DesktopView.tsx`、`desktop-contract.ts` 将用户入口统一为目标模式；显示阶段、真实文字/命令/结果、验收差距、等待原因和累计用量。
- [ ] 加入停止、恢复、停止后删除；停止收尾未完成时禁用删除。目标模式保留普通会话图片、图片生成、桌面工具和选择模型能力。
- [ ] 原生隔离管理验收增加目标动作，更新 `desktop-management-check.tsx` 及管理测试。
- [ ] 验证每个运行阶段可停止、删除不影响历史，后台其他会话不被取消。

## 5. 全量回归与交付

- [ ] 运行 `npm test`、`npm run test:electron`、`python3 -m unittest discover -s tests -v` 及相关原生验收；保存完整结果，诊断失败，不把专项绿灯当作全量通过。
- [ ] 隔离构建并验签，实际窗口验证目标过程、停止、删除、长历史分页；不操作正式数据。
- [ ] 每项逻辑改动更新 PLAN.md、operatelog.md 和后继证据；检查差异、提交、推送并核对远程。历史摘要不覆盖。
- [ ] 用户明确要求安装后才执行正式更新；逐项核对聊天、模型和配置，成功后按规则清理本次备份。
