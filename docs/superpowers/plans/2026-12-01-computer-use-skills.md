# Computer Use and Skills Implementation Plan

> 当前会话执行已批准范围；用户要求先改源码，CPU下降后再测试。不创建工作树，不操作正式应用，不修改七份未跟踪探针文件。

**Goal:** 在普通聊天与目标模式接通后台Computer Use插件和可管理Skills。
**Architecture:** Skills目录/索引与运行租约独立；SDK加载器仅绑定已启用目录。Computer Use使用独立原生AX进程和任务内持久引用，Node工具沿用全局桌面事务。Host受限管理接口供设置/插件页使用，随包清单包含全部新模块和辅助应用。
**Tech Stack:** PI SDK 1.5、Node ESM、NSH TSX、AppKit/AX/ScreenCaptureKit。

- [ ] D6.1 packages/pi-runtime/skill-store.mjs：安装、限制、索引原子更新、规范化项目作用域、项目优先、启停卸载与运行租约；managed-process.mjs仅管理自身Git子进程组。
- [ ] D6.2 sdk-runtime.mjs真实getSkills与只读目录接入tool-policy.mjs；资源加载和租约在finally中收尾。新增skill-store/SDK测试，暂不运行。
- [ ] D5.1 apps/electron/computer-use-helper.swift：独立AX进程JSON行协议、实际AX引用、窗口观察/press/setValue、后台打开、权限被动读取、无全局输入和显式激活、观察和动作后验证、EOF退出。
- [ ] D5.2 computer-client.mjs/computer-tools.mjs：按需进程、严格有界协议、取消等待退出、共享队列事务及单次观察、模型工具与截图，SDK只选后台工具。
- [ ] D5/D6.3 Host管理接口和类型、DesktopPlugins.tsx/DesktopSkills.tsx、设置和侧栏接入；打包独立辅助应用与新模块，新增界面和包装测试，暂不运行。
- [ ] D5/D6.4 用户通知空闲后：核心npm test、Electron、Python全部测试，原生后台焦点/鼠标/引用失效/停止、Skills真实PI调用和窗口管理、与D4一起验收；记录失败与实际证据。
- [ ] D5/D6.5 更新PLAN/operatelog/后继证据，全验收通过后提交、推送并核对远程；未验收不安装正式应用、不提前勾选。
