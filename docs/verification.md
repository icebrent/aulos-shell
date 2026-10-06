# Verification

本地及远程检查日期：2026-10-06。Windows，PowerShell 7.6.5，Node 24.14.0，pnpm 11.21.0。用户已手动发布 Vercel；agent 只读检查该站点，未部署或操作 ChatGPT Plugin 设置。

| Check                     | Scope                                                                                                       |
| ------------------------- | ----------------------------------------------------------------------------------------------------------- |
| install / frozen lockfile | 依赖安装、esbuild allowBuilds、lockfile 可重复性                                                            |
| peers check               | OpenAI Extensions / MCP Apps / ESLint 兼容范围                                                              |
| typecheck                 | UI、adapter、API、scripts、tests 严格 TypeScript                                                            |
| lint                      | ESLint，生成输出除外                                                                                        |
| unit tests                | 状态 settle/取消旧 timer、standalone 非模拟、天气数据与错误校验                                             |
| build                     | Vite standalone + 同源代码自包含 MCP UI                                                                     |
| HTTP SDK verification     | initialize、tools/list/call、resources/list/read、global metadata、unknown tool、GET/OPTIONS/malformed JSON |
| serverless emulation      | NodeNext 多文件 ESM 实际加载、明确 .js import、Vercel 风格预解析 body、每请求新 transport                   |
| browser smoke             | Edge headless，1440px desktop，320/390/768px responsive，无横向溢出，PNG 实际解码                           |
| weather UI                | synthetic city/forecast、保存后 reload、拒绝 geolocation 后搜索、503 局部 fallback、忘记地点                |
| MCP Apps UI               | 官方 AppBridge + 真实 HTTP SDK，工具成功／错误、2.4 秒回 idle、host theme/insets                            |
| accessibility/resilience  | reduced motion、存储禁止 fallback、MCP resource 无 host 时仍可使用时间                                      |

额外验证了实际 `dist` 静态 bundle：Asia/Tokyo 客户端时间、系统深色切换、390px 手机宽度、PNG 解码，无 pageerror。截图为 `test-results/production-dark.png`。

天气浏览器测试使用 synthetic fixture（Test City，18°C），不是用户实际位置。另用公开测试城市 London 调用真实 geocoding/forecast，响应 schema 检查通过；不保存该地点，不将测试天气作为默认值。天气网络接口可用性与限额会变化。

截图保存在被忽略的 `test-results/`：desktop-light、desktop-dark、mobile-320/390/768、mcp-host-dark。已查看 desktop light/dark 与 mobile/tablet 实际截图，未发现布局遮挡或横向溢出。自动 smoke 捕获 pageerror，要求无未处理错误。

## Published endpoint check

发布地址：[https://aulos-shell.vercel.app/](https://aulos-shell.vercel.app/)。Vercel inspect 显示 Production / Ready，发布时间为 2026-10-06 21:59:30（Asia/Tokyo）。

- 首页 HTTP 200，title 为 AULOS Shell。
- `/pet/idle.png` HTTP 200，216820 bytes，浏览器实际解码宽度 637。
- 真实站点 1440px 与 390px smoke 通过：时钟、桌宠、系统深色主题、无横向溢出、地点 dialog，无 pageerror。截图 `test-results/deployed-desktop.png`、`deployed-mobile.png`。
- `/api/mcp` POST initialize 和 GET 均返回 HTTP 500。Vercel runtime 日志确认 `ERR_MODULE_NOT_FOUND: /var/task/src/server/mcp`，由 `api/mcp.js` 的无扩展名 ESM import 引起。
- 本地已修复 API → server → shared/generated 的三个相对 import，使用 `.js`。
- 原先只测试打包 API，bundler 解析了这些路径，漏掉真实部署问题；现改为 TypeScript NodeNext 多文件输出直接由 Node 加载，官方 SDK 协议检查通过。

该次检查的远程 MCP **未成功**。检查时线上尚未包含本地修复；Git integration 发布修复后需重新验证，不能将本地通过表述为线上已恢复。

## Not verified

- 修复后的 Vercel remote MCP initialize、工具／资源发现与调用，需重新发布后复验。
- `vercel dev`：没有关联 project；本轮不替用户 link/configure。
- ChatGPT Web、ChatGPT Mobile、Codex host 的真实安装与 global sidebar。
- 原生 composer 实际高度、移动键盘遮挡及 Permissions Policy。
- 真实宿主对 data PNG、天气 CSP、geolocation 和 localStorage 的许可。
- Apple Safari / iOS 实机浏览器；自动浏览器使用 Chromium Edge。

Web 远程已验证项仅限上述范围；本地 MCP 通过不代表远程 MCP 或真实宿主可用。重新发布后按 deployment/mcp-integration 文档逐项复验。
