# Architecture

## Scope

AULOS Shell v0.1 是视觉优先的个人 home screen。React UI 不依赖账户、服务端用户状态、模型 API、Windows 或 Electron。

```text
src/app                    共享页面、主题、ambient CSS
src/components/Clock       客户端本地日期与分钟时间
src/components/Weather     地点 dialog 与独立容错
src/components/Pet         纯渲染，订阅 PetController
src/host                   standalone / MCP adapter
src/pet                    事件驱动的状态和 settle timer
src/services               Open-Meteo、校验、容错存储
src/shared                 tool/result schema、基础样式
src/server/mcp.ts          MCP tool 与 UI resource 注册
api/mcp.ts                 Vercel Node HTTP handler
public/pet                 四个透明姿态
scripts                    构建、开发宿主、协议/浏览器验证
generated                  构建生成的 HTML/module（忽略）
docs                       调查、迁移、部署、验证记录
plugin.json / mcp.json      portable plugin 与 remote 配置模板
```

## Two build targets, one UI

Vite 构建 standalone，`__MCP_MODE__=false`。esbuild 使用同一 React entry 构建 MCP HTML，`__MCP_MODE__=true`，JS/CSS 和 pet PNG 全部内嵌。resource 返回 `text/html;profile=mcp-app`，没有嵌套 iframe、CDN 字体或外部脚本路径。背景来自 CSS 细线与轨道，不需要背景图片。

`generated/mcp-ui.ts` 被 API handler 静态 import，Vercel bundle 可追踪，没有运行时依赖 `dist`、本机绝对路径或文件系统读取。`pnpm build`、`pnpm dev` 和 `pnpm typecheck` 都会生成该 module，初次安装后无需额外手工生成。

服务端相对 import 明确使用 `.js`，由 TypeScript 对应解析 `.ts` 源码，并在部署编译后保留正确 Node ESM 路径。`verify:serverless` 用 NodeNext 编译并加载多文件输出，避免 bundler 掩盖线上模块解析错误。

模式由构建入口明确指定，而不是看到任意 iframe 就猜测 host，也不依赖 `window.openai`。HostAdapter 提供 snapshot/subscription、connect、checkStatus 与统一 PetController。

## Observable lifecycle

MCP adapter 使用官方 `App.connect`、`onhostcontextchanged`、`ontoolresult`、`callServerTool`。bridge 初始化 → connecting → idle；UI 主动 tool 请求 → working → success/error → 2.4 秒后 idle。standalone 保持 idle。

Host 推送 initial tool result 只验证 readiness，不伪造 working；没有订阅、探测或模拟 reasoning、token generation、conversation 全局状态。Bridge 超时 10 秒可降级，保留天气和时钟。

宠物 timer 在下一事件前取消，防止旧 success timer 把新 working 覆盖。adapter 和 React 清理时关闭 bridge 和 timer。动画支持 prefers-reduced-motion。

## Weather and privacy

location priority：校验后的已存地点；用户明确点击 geolocation；城市搜索 fallback。初次没有地点时不调用 API。保存的是坐标与地点名称；不请求反向地理编码、不发送到 MCP。城市检索名称与天气坐标直接发送到 Open-Meteo，dialog 明确说明。

天气请求有 12 秒 timeout 与取消信号；切换地点取消旧结果。选中地点后每 15 分钟刷新一次，可见页面才定时发起新请求；天气失败显示局部状态，已有预测保留为 last available。日期按浏览器 timezone，天气今日高低按地点 timezone。

localStorage 禁止或损坏时回退，standalone 与 MCP sandbox 不保证共享 origin 或保存状态。主题 Auto 优先 host，次选系统。MCP safe area 使用官方 bottom inset，加固定 112px composer 预留；真实 composer 布局留待手动验证。
