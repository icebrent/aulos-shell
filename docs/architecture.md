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

## Detail pagination

Today 三张卡片仅显示标题和一个核心数量。Calendar / News / Shopping 详情通过 `PagedList` 共享按可用高度计算的分页，Previous / Next 不增加列表高度、不请求 server，也不发送 context。ResizeObserver 同时观察列表容器和 CSS 行高 probe，以应对 viewport 与 rem 大小变化。完整数据仍保留在 UI state 和数据 tools 中。Shopping 每条为分类／名称／价格单行，长文本省略显示，Category / All 等界面文案为英文，Sheet 数据保留原文。

`detail-page` 解除 Time / Today 使用的 46dvh 分界，隐藏装饰桌宠和重复 context 提示，详情使用 header 与底部留白之间的空间，不纵向滚动。MCP 手机详情沿用现有 MCP 的 112px + bottom safe inset 留白；Standalone 使用自身 safe area。此留白不代表真实 native composer 高度，也不能保证宿主聊天浮层不覆盖列表。极短 viewport 无法容纳一条时提示 More space needed，不截断数据或请求新数据。

## Two build targets, one UI

Vite 构建 standalone，`__MCP_MODE__=false`。esbuild 使用同一 React entry 构建 MCP HTML，`__MCP_MODE__=true`，JS/CSS 和 pet PNG 全部内嵌。resource 返回 `text/html;profile=mcp-app`，没有嵌套 iframe、CDN 字体或外部脚本路径。背景来自 CSS 细线与轨道，不需要背景图片。

`generated/mcp-ui.ts` 被 API handler 静态 import，Vercel bundle 可追踪，没有运行时依赖 `dist`、本机绝对路径或文件系统读取。`pnpm build`、`pnpm dev` 和 `pnpm typecheck` 都会生成该 module，初次安装后无需额外手工生成。

服务端相对 import 明确使用 `.js`，由 TypeScript 对应解析 `.ts` 源码，并在部署编译后保留正确 Node ESM 路径。`verify:serverless` 用 NodeNext 编译并加载多文件输出，避免 bundler 掩盖线上模块解析错误。

模式由构建入口明确指定，而不是看到任意 iframe 就猜测 host，也不依赖 `window.openai`。HostAdapter 提供 snapshot/subscription、connect、checkStatus 与统一 PetController。

## Observable lifecycle

MCP adapter 使用官方 `App.connect`、`onhostcontextchanged`、`ontoolresult`、`callServerTool`。bridge 初始化 → connecting → idle；UI 主动 tool 请求 → working → success/error → 2.4 秒后 idle。standalone 保持 idle。

Host 推送 initial tool result 验证 readiness 并 hydrate weather，不在 mount 重复 callServerTool；没有订阅、探测或模拟 reasoning、token generation、conversation 全局状态。Bridge 超时 10 秒可降级，保留时钟与已保存的手动天气。

宠物 timer 在下一事件前取消，防止旧 success timer 把新 working 覆盖。adapter 和 React 清理时关闭 bridge 和 timer。动画支持 prefers-reduced-motion。

## Weather and privacy

location priority：校验后的手动地点 → host coarse hint → 用户明确点击 geolocation → 无地点。Plugin 将手动城市查询/所选坐标通过 MCP 传给 server，由 server 调 Open-Meteo；standalone 直接调用。不请求反向地理编码。只有 manual 地点与其天气可持久化；host/browser 提示仅运行时使用。

共享 Open-Meteo client 有 12 秒 timeout 与取消信号，server 整次查询预算 8 秒；切换地点忽略旧结果。天气只在初次 standalone 获取、主动更改地点或 Refresh 时请求，无 polling；天气失败显示局部状态。手动缓存显示 Last forecast，Refresh 获取当前天气。日期按浏览器 timezone，天气今日高低按地点 timezone。

localStorage 禁止或损坏时回退，standalone 与 MCP sandbox 不保证共享 origin 或保存状态。主题自动跟随 host，次选系统；MCP surface 使用公开 host 颜色变量，缺失时回退自身主题配色。旧手动主题偏好不再读取。Desktop 保留原有布局。Mobile 分区与 safe area 见下文。

## Mobile host-safe layout

`src/host/mobileLayout.ts` 集中定义响应式判定与顶部预留。使用公开 `platform`、`displayMode`、固定 `containerDimensions.width` 与四边 `safeAreaInsets`；context partial updates 由 SDK 合并。实际 iframe width 与 host 固定 width 取较小值，<=600px 使用 compact；明确 mobile platform 的 <=1024px 也使用 compact。独立模式和明确 web/desktop host 不推断原生 mobile chrome。未知 platform 的窄 MCP fullscreen 使用保守 fallback；inline 不添加 header fallback。

SDK 没有说明 top inset 是否包含全部宿主 chrome，也没有暴露 composer 或 conversation overlay 高度；本轮没有真实 iOS context payload。因此 mobile fullscreen 顶部预留取 `max(hostTop, MOBILE_HOST_HEADER_FALLBACK=88px)`，再与 CSS `env(safe-area-inset-top)` 取 max，最后加 `MOBILE_APP_SPACING=12px`。这是最低预留而不是在 hostTop 上加另一份标题栏；例如 hostTop=96px 时最终为108px，而非196px。未知/47px top 为100px。Standalone 使用 env/host top 加12px。fallback 集中定义，真实设备仍须复核。

`.shell.mobile` 使用100dvh，`--conversation-safe-line: 46dvh` 是应用内部设计约束，不是宿主 API。header 在 top inset 后占44px；scene grid 第一行精确到 safe line，`.mobile-information-zone` 放日期、72–88px时钟、紧凑天气与地点入口。异常天气或长地点允许该区内部滚动，内容不侵入 ambient zone。地点 dialog 也限制在 top inset 与 safe line 之间并内部滚动。

第二行 `.mobile-ambient-zone` 从 safe line 开始，桌宠保留最大380px宽，并使用集中定义的 `--mobile-pet-lift: 132px` 向上偏移，并通过 `--mobile-pet-shift: 48px` 向右偏移，为最低动画姿态留出面部余量，允许装饰性头部露入安全线上方。信息区位于更高绘制层，ambient 区不接收点击，避免挡住重要交互。pet caption 与 scene label 在 mobile 隐藏，所有 bridge 状态移至顶部状态点（connected/working/error），Check connection 只保留 Desktop。ambient 背景从 safe line 开始。底部仅按 `max(24px, env(bottom), hostBottom)` 留白，桌宠靠上定位，不猜 composer 高度。

Desktop 的分区 wrapper 使用 `display: contents`，保持原有 clock/weather/pet 的 containing block、尺寸和位置。开发用 `/__host?mobile=1` 在 iframe 外模拟88px chrome、100px composer 与从47dvh开始的有限聊天浮层（按用户截图调整）；这些模拟值仅用于测试，不进入 production bundle。smoke 覆盖390×844、393×852、430×932的light/dark、完整/部分/缺失inset与浮层开关。

UI URI 最小升级至 `ui://aulos-shell/v0.4.0/home.html`，用于新的宿主缓存键；tool、plugin identity、global entrypoint 和app/status协议版本未改。依据：[官方 UI resource 缓存说明](https://developers.openai.com/plugins/build/chatgpt-ui)。

## Weather location flow (2026-10-07)

`aulos.getShellStatus` handler 从第二个参数 `_meta["openai/userLocation"]` 读取可缺失 coarse hint。当前 Extensions 0.1.0 未提供该位置类型；MCP SDK metadata 为 unknown-valued map，使用独立 Zod schema 校验 city/region/country/timezone（可选字符串）和 latitude/longitude（可选有限数值）。无坐标时搜索城市并匹配 region/country，使用舍入到两位小数的城市中心天气坐标，未添加推测的用户地址或更精确用户位置。

`WeatherProvider` 共享 Open-Meteo 请求与响应校验，server 支持注入 mock fetch/provider。Plugin 的天气和城市搜索均使用原 tool 的可选 location/cityQuery 参数；connectionOnly 只做连接检查。定位为 manual → host → 用户主动 browser → null。服务端总查询预算 8 秒，缺失位置返回 weather:null，网络/解析/超时失败仍 status:ready。返回精简 WeatherSnapshot，无服务器缓存、日志、存储或 analytics。

`ontoolresult` 在 connect 前注册，初次直接 hydrate。iframe localStorage 无法在初次 server call 读取：保存的 manual 地点使用其上次 manual snapshot，显式 Refresh 请求新天气；没有旧 snapshot 时显示地点但需 Refresh。host/browser 位置只保留运行时；Forget 清除 manual 地点/snapshot，回到本次 host result。天气 Refresh 不影响连接检查/桌宠职责，无自动 polling。Standalone 继续客户端天气、搜索与显式 GPS。MCP CSP connectDomains 为空，standalone 使用不同构建目标且不受该 resource CSP 约束。

## Ambient pet moods

`src/pet/ambient.ts`提供独立的视觉mood，不修改PetController的真实连接状态。仅真实状态idle且页面可见、系统未启用减少动态效果时，每隔15～35秒随机播放greet/think/happy姿态2400ms，避免连续重复。真实连接事件立即取消随机动作及旧timer，回到idle后重新计时。暂停期间不累计补播，恢复后等待新间隔；卸载时清理订阅/timer。随机动作复用原有图片和CSS动画，caption与bridge status始终来自真实状态，避免伪造working/success语义。

Mobile圆环宽度从90%收为72%，left=12%，圆心从容器50%略左移至48%。桌宠本身的132px上移、48px右移与大小不变。circle的旋转后bounding box在指定Mobile尺寸中距离左右屏幕边界至少12px；Desktop圆环不变。

## Today information (2026-10-07)

共享 UI 保留 `time_home / today_home / calendar_detail / rss_detail`。`src/shared/information.ts` 定义完整 UI 数据；`src/shared/modelContext.ts` 定义严格的轻量页面状态。UI 只在用户点击顶部全局对话 icon 时调用 `updateModelContext`；添加带 `openai/title` 的轻量页面快照附件，不自动发送问题。`HostAdapter.setViewContext` 仅替换本地 snapshot，fingerprint 仅用于去除重复本地写入；切页、刷新、内容、天气值、clock、pet 和分页 均不推送到模型。

`src/host/viewTool.ts` 使用 MCP Apps `App.registerTool` 注册 UI 内的 `aulos.getCurrentView`，初始化声明 `tools` capability。宿主按需通过 `tools/list` 与 `tools/call` discovery/read。工具每次读最新本地状态，不访问 Calendar/RSS/weather 数据、不触发刷新；未初始化或卸载后不返回旧 snapshot。页面已知而 availability 未确定时，仍返回页面身份，省略未确定 status。UI 状态不会复制到 stateless server，也不引入共享跨用户 snapshot。

UI context = on-demand navigation / selection；MCP tool = authoritative data retrieval。现有 server tools 仍只有 `aulos.getShellStatus` 与 `aulos.getInformation`；用户提问后按需返回真实天气、完整有效 90 天 Calendar 或完整 relevant News。工具描述优先采用用户显式附加的页面快照中的 timezone／selection；没有附件时根据明确问题或询问用户，不能猜当前页面。UI tool 仅供支持 discovery 的 host 使用，不是 ChatGPT 附件方案的必要依赖。

Standalone 仍通过 `/api/information` 获取完整 UI 数据。Calendar 解析、安全边界、Signal Feed backend/rules/scoring、weather provider、布局与 pet 不变。当前 News 固定 24h／空来源，无 Apply 控件。刷新仍会调用原 server data tools；其模型可见结果与 composer 展示属于另一条链路，本次不声称消除 host 生成的全部附件。

开发 `/__host?information=1&mobile=1` 的 `await aulosCurrentView()` 实际调用 UI tool；未点击分享时 `aulosContextUpdates()` 应为 0，`aulosPageReads()` 仅在显式读取后增长。`aulosDebugState()` 与这些 synthetic helper 不进入正式部署。UI resource 为 v0.4.0，需要 Refresh Plugin 并重新打开。实机测试见 [手机测试指南](mobile-context-test.md)。真实 ChatGPT UI-tool discovery 与 composer/asdk 行为未由 synthetic host 证明，不添加 host DOM/CSS/composer hack。
