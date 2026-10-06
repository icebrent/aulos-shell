# Verification

本地验证日期：2026-10-06。Windows，PowerShell 7.6.5，Node 24.14.0，pnpm 11.21.0。未部署 Vercel、未操作 ChatGPT Plugin 设置。

| Check                     | Scope                                                                                                       |
| ------------------------- | ----------------------------------------------------------------------------------------------------------- |
| install / frozen lockfile | 依赖安装、esbuild allowBuilds、lockfile 可重复性                                                            |
| peers check               | OpenAI Extensions / MCP Apps / ESLint 兼容范围                                                              |
| typecheck                 | UI、adapter、API、scripts、tests 严格 TypeScript                                                            |
| lint                      | ESLint，生成输出除外                                                                                        |
| unit tests                | 状态 settle/取消旧 timer、standalone 非模拟、天气数据与错误校验                                             |
| build                     | Vite standalone + 同源代码自包含 MCP UI                                                                     |
| HTTP SDK verification     | initialize、tools/list/call、resources/list/read、global metadata、unknown tool、GET/OPTIONS/malformed JSON |
| serverless emulation      | API ESM bundle、Vercel 风格预解析 body、每请求新 transport、无运行时资源文件读取                            |
| browser smoke             | Edge headless，1440px desktop，320/390/768px responsive，无横向溢出，PNG 实际解码                           |
| weather UI                | synthetic city/forecast、保存后 reload、拒绝 geolocation 后搜索、503 局部 fallback、忘记地点                |
| MCP Apps UI               | 官方 AppBridge + 真实 HTTP SDK，工具成功／错误、2.4 秒回 idle、host theme/insets                            |
| accessibility/resilience  | reduced motion、存储禁止 fallback、MCP resource 无 host 时仍可使用时间                                      |

额外验证了实际 `dist` 静态 bundle：Asia/Tokyo 客户端时间、系统深色切换、390px 手机宽度、PNG 解码，无 pageerror。截图为 `test-results/production-dark.png`。

天气浏览器测试使用 synthetic fixture（Test City，18°C），不是用户实际位置。另用公开测试城市 London 调用真实 geocoding/forecast，响应 schema 检查通过；不保存该地点，不将测试天气作为默认值。天气网络接口可用性与限额会变化。

截图保存在被忽略的 `test-results/`：desktop-light、desktop-dark、mobile-320/390/768、mcp-host-dark。已查看 desktop light/dark 与 mobile/tablet 实际截图，未发现布局遮挡或横向溢出。自动 smoke 捕获 pageerror，要求无未处理错误。

## Not verified

- Vercel cloud build、Preview/Production、实际域名与路由 tracing。
- `vercel dev`：没有关联 project；本轮不替用户 link/configure。
- ChatGPT Web、ChatGPT Mobile、Codex host 的真实安装与 global sidebar。
- 原生 composer 实际高度、移动键盘遮挡及 Permissions Policy。
- 真实宿主对 data PNG、天气 CSP、geolocation 和 localStorage 的许可。
- Apple Safari / iOS 实机浏览器；自动浏览器使用 Chromium Edge。

这些本地通过项不能表述为部署或真实宿主验证。部署后按 deployment/mcp-integration 文档逐项手动核对。
