# Codex Conversation Flow Implementation Plan

> **For agentic workers:** 使用writing-plans制定本计划，当前会话按步骤执行；复用文档原检出目录，不新建工作树，不修改七份未跟踪探针文件。

**Goal:** 按已批准的Codex可见流程展示公开进展、真实工具与明确活动状态。

**Architecture:** desktop-theme.ts纯呈现层将每轮分为公开文本、相邻工具组和唯一尾部状态；控制器保留工具ID和稳定行key。DesktopView.tsx渲染各类行，活动标识只在当前任务存活。历史通过现有受限tasks.events分页查询，不重放执行。

**Tech Stack:** NSH TSX / AppKit、TypeScript、Node测试、PI SDK既有事件。

## 1. 过程投影

- [ ] 在desktop-message-rows.test.mjs添加顺序、长进展、start/end、并发同名工具、终态不重挂载、等待/停止/失败状态的反例，运行`node --test probes/nsh-validation/desktop-message-rows.test.mjs`先确认失败。
- [ ] desktop-session-controller.ts Row保留toolCallId，轮询加taskId/sequence稳定key；desktop-theme.ts presentTurns将进展直接输出、相邻工具分组、按ID更新工具结果，追加唯一状态。检查：`view.map(row => row.role)`为用户、公开文字、执行过程、公开文字、执行过程、公开文字、运行状态。
- [ ] 更新旧测试为新用户需求，重复专项至通过；不再断言进展默认隐藏。

## 2. 原生界面

- [ ] DesktopView.tsx工具组展示标题、当前命令和独立展开详情；运行状态在尾部显示。createMotion仅在活动时挂载，reduceMotion禁用动态，cleanup停止动画。
- [ ] desktop-host.mjs历史保留已验证任务ID；desktop-contract.ts声明可选taskId；DesktopView历史任务按钮打开既有DesktopGoalHistory只读分页窗口。
- [ ] 更新desktop-management-check.tsx及隔离夹具：初始状态、公开进展默认可见、工具配对、长命令和结果展开、失败摘要/原文、终态标识及历史入口。运行`TMPDIR=<独立0700临时目录> node probes/nsh-validation/verify-desktop-theme.mjs --management`，实际检查原生窗口和截图。

## 3. 交付

- [ ] 核心`node --test --test-concurrency=1 probes/m01/*.test.mjs probes/nsh-validation/*.test.mjs services/agent/*.test.mjs packages/pi-adapter/*.test.mjs packages/pi-runtime/*.test.mjs scripts/*.test.mjs`、`npm run test:electron`及`python3 -m unittest discover -s tests -v`全套通过；仅对变更相关失败调整，不删旧失败证据。
- [ ] `node probes/nsh-validation/verify-desktop-appkit-chat.mjs --check artifacts/nsh-validation/appkit-chat.JIAdtD`隔离包验签/首启/重开检查；候选保留原皮肤、三段开屏，正式应用不动。
- [ ] 同步PLAN.md/operatelog.md/后继摘要证据，`git diff --check`，提交`feat(N01-D4): show Codex-style conversation flow and active status`，推送origin当前分支并核对远程SHA。


## 当前检查点（2026-12-01，用户要求等其他任务结束复验）

实现已保存；首次流程反例已确认失败，专项17/17与历史综合14/14通过。原生run-CgAZi5整套26/26为当时版本；之后增加可读底板和正确终态图标，当前原皮肤流程场景1/1。最后整套运行断言26/26但摘要守卫因期间更改失败，因此不勾选最终原生验收。完整核心两轮分别一项旧管道失败、两项旧假helper计时失败，单项已复验；第三轮旧PI测试超时，系统load273后中断本次测试。未完成全量/最终包，不提交或推送。正式应用及数据未操作。解除条件：用户通知其他任务结束，再执行步骤3并核对当前源码。
