# Verification

## 2026-10-07 explicit page attachment

v0.4.0 新增全局 MCP chat icon；四个页面只在点击时发送一个带 `openai/title` 的轻量 text attachment，不发送消息。32 项测试覆盖四种附件名称、严格数据边界、显式重新附加、host 拒绝以及原有 Calendar/News/Weather。浏览器验证 320/390/1440px 下点击四页、快照保留、零自动更新、失败重试、Standalone 无按钮。手机真实附件名称仍需刷新插件后实测。临时 bridge diagnostics 已限制为开发构建。

## 2026-10-07 bridge diagnostics

临时 v0.3.1 UI 在 AULOS 自己的 transport 内记录初始化、页面工具发现和调用；`getCurrentView` 显式声明 `visibility: ["model", "app"]`。新增真实 SDK 测试覆盖协议链路、数据过滤、日志容量和日志异常隔离；browser information 验证实际 iframe 中的诊断快照。自动测试为 30 项。诊断 helper 不发送 model context，不记录业务数据。

本地链路通过不等于真实 ChatGPT 模型能获得工具。实机需部署该资源后重新打开 UI，按 [bridge 诊断指南](bridge-diagnostics.md) 获取握手和发现证据。此前实机模型报告没有入口，仅靠该回答不能区分 UI 初始化、工具发现与模型暴露问题。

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

## Mobile layout refinement (2026-10-06)

用户报告上一轮部署后 remote MCP Plugin、global entrypoint、Desktop/Web 与 iOS Mobile 已成功；上面的500记录是较早部署的历史检查，不代表当前宿主状态。

本轮仅更新Mobile布局、公开host layout字段读取、UI资源缓存键和开发测试/文档。关键内容位于46dvh安全线以上，桌宠与ambient背景在下方，底部footer与pet caption在Mobile隐藏。资源URI为v0.1.1，app/status协议版本仍为0.1.0。

- `pnpm typecheck`、`pnpm lint`、`pnpm test`（6项）、`pnpm build`、`pnpm verify:serverless`、`pnpm verify:browser`通过。
- Edge smoke包含390×844、393×852、430×932；standalone与synthetic MCP host的light/dark，host完整96px、部分47px和缺失top inset，以及有限聊天浮层展开/收起。检查Auto最小44px、天气与location dialog位于stable zone、桌宠位于ambient zone、底部无关键UI、无横向溢出及无pageerror。
- 正常测试天气在最小390×844也无需stable zone内部滚动；异常/长文本保留内部滚动容错。测试数据为Test City/18°C，不是真实天气。
- Desktop1440×900的standalone/MCP、light/dark截图与修改前CSS逐像素相等；原有1440×1000 smoke也通过。对比脚本和截图仅保存在忽略的test-results中。
- `pnpm build`重新生成embedded HTML/module；synthetic chrome/composer/overlay仅存在开发宿主，不进入生产bundle。

真实iOS host context未从本地读取到，88px fallback不是经实机测量的标题栏高度。46dvh是设计边界，不是overlay API；最大synthetic overlay可以覆盖桌宠大部分，关键天气和操作仍露出。Git integration部署完成后需Refresh Plugin并重新打开AULOS，在真实iOS复查新布局；本地测试不声称已验证新版本的实机呈现。

## Pet headroom adjustment (2026-10-07)

依据用户iOS截图，最大聊天浮层约从47%屏幕高度开始。Mobile桌宠上移96px，允许装饰性头部进入安全线上方；信息区在更高图层，ambient不拦截点击。safe line仍为46dvh，Desktop不变。synthetic overlay起点调整至47dvh，三种指定Mobile尺寸的light/dark、完整/部分/缺失inset及浮层开关smoke通过；截图可见眼睛与上半张脸。真实iOS呈现仍需部署后复查。

build、typecheck、lint、6项单元测试、serverless验证通过；Desktop1440×900的standalone/MCP light/dark截图仍与原始CSS逐像素相同。内嵌MCP HTML已重新生成。UI资源版本更新为v0.1.2，app/tool版本不变。

## Pet motion clearance adjustment (2026-10-07)

在上一版基础上再上移36px并右移48px；集中定义的Mobile偏移为lift=132px、shift=48px，Desktop不变。UI resource更新至v0.1.3。按用户最大浮层位置继续使用47dvh synthetic overlay。

三个指定尺寸的browser smoke通过。额外逐一检查idle/greet/think/happy图像及idle/connecting/working/success/error动画的0%、25%、50%、75%、100%阶段；基于原始637×393图像中面部x=260..430、下巴y<=216的保守测试边界，面部距离47dvh浮层至少10px，位于画面右半边，与天气图标保持至少12px水平间距。测试边界仅用于synthetic fixture，不读取宿主overlay API。build、typecheck、lint、6项单元测试、serverless验证通过；Desktop1440×900的standalone/MCP light/dark截图仍与原始CSS逐像素相同。实机效果需部署后复核。

## Plugin host-location weather (2026-10-07)

本轮仅修改天气/位置链路。`aulos.getShellStatus` 从 tool-call `_meta["openai/userLocation"]` 读取可选 coarse hint，server 查询 Open-Meteo；Plugin 天气与城市搜索不再使用 iframe fetch。manual → host → 主动 browser → Set location。host/browser 不持久化；manual 只缓存用户选择与其上次 snapshot，重开时显示 Last forecast，主动 Refresh 更新。

最终 `pnpm typecheck`、`pnpm lint`、`pnpm test`（11 项）、`pnpm build`、`pnpm verify:serverless`、`pnpm verify:mcp`、`pnpm verify:browser` 均通过。离线 provider/fetch fixtures 覆盖真实 MCP SDK metadata 传递、坐标查询、城市/region/country 解析、缺失/错误 hint、manual 优先、browser fallback、503/网络错误/超时/abort 与 ready 降级。协议验证确认唯一 tool、global entrypoint、v0.1.4 UI URI 和空 CSP connectDomains。

Edge AppBridge smoke 验证 initial result 直接显示 18°C，mount tool calls=0；Refresh 后19°C且只增加一次请求；Check connection 不增加天气请求；manual 选择、重新打开使用其上次 snapshot、Forget 回到 host。Plugin iframe 对 Open-Meteo 请求数=0。原有 standalone、受限存储、Desktop、三种 Mobile 尺寸、light/dark、inset/overlay、stable-zone 与 pageerror 检查通过。使用独立本地 HTTP/HMR 端口避开用户已有 dev server，未修改项目端口配置。

测试天气全部为 synthetic fixtures；未声称已实测本次真实 ChatGPT iOS host metadata。Git-based Vercel 部署完成后需在 Plugin 中 Refresh 并重开 AULOS，再复查 Mobile 自动天气。host 没有位置 hint 时仍需 Set location。

## Ambient moods and mobile orbit (2026-10-07)

增加独立AmbientPet视觉层：idle时15～35秒随机播放greet/think/happy约2400ms，避免连续重复；真实连接事件优先，随机动作不修改bridge状态或caption。后台与减少动态效果暂停，恢复重新计时，卸载清理timer/订阅。Mobile圆环width=72%、left=12%，桌宠位置/大小与Desktop圆环不变。UI URI更新为v0.1.5。

13项单元测试、typecheck、lint、build、serverless验证通过。browser smoke覆盖三个指定Mobile尺寸的明暗主题、host insets与最大浮层、旋转后圆环距屏幕两侧至少12px；新增可控时钟检查随机动作/不重复/回idle、减少动态效果暂停，以及visibilitychange暂停与恢复。Desktop1440×900在暂停随机动作的减少动态效果模式下与原始CSS截图逐像素相同。浏览器无pageerror，embedded HTML已重新生成。测试用独立dev/HMR端口避免与已有服务冲突，不改变生产配置。

## 自动主题与 Mobile 信息区调整

移除手动主题切换和偏好读取，MCP 使用公开 host 颜色变量，缺失时按 host theme 回退；standalone 跟随系统。Mobile 时间调整为 `clamp(60px, 16vw, 72px)`，信息区保留12px底部留白与滚动兜底。浏览器验证旧主题偏好不覆盖自动模式、host token更新及三个手机尺寸下天气credit的底部空间。UI resource 更新为v0.1.6，仍需真实iOS复查滚动回弹和宿主颜色。

本轮 typecheck、lint、13项测试、build、serverless、MCP协议及browser smoke全部通过。Mobile覆盖390×844、393×852、430×932与light/dark；正常天气无需信息区内部滚动，credit底部留白至少12px。Desktop1440×1000保留原有布局，移除主题按钮。测试服务使用独立dev/HMR端口，浏览器无pageerror；embedded HTML已重新生成。

## Mobile weather controls (v0.1.7)

Mobile 地点与刷新按钮使用限宽单行区域，长地点ellipsis，刷新图标保留44×44px点击范围；Desktop继续完整地点与Refresh文字。地点弹窗保留Your weather, somewhere.标题，删除Choose a city说明段落。13项测试、typecheck、lint、build、serverless、MCP协议与browser smoke通过；三个手机尺寸的长地点操作区未进入右侧桌宠区域，初始弹窗无内部纵向滚动。搜索结果/错误及键盘状态仍允许滚动兜底，真实iOS需实机复查。embedded HTML已重新生成。

## UI → AI on-demand page state 验证（2026-10-07）

最终实现不再发送 `ui/update-model-context`，也不使用 `setWidgetState`、`ui/message` 作为替代推送。`aulos.getCurrentView` 是挂载 UI 提供的只读 tool；两个 server 数据 tools 保持不变。页面状态仅在宿主请求时返回，完整数据由现有 tools 按需读取。UI context = on-demand navigation / selection；MCP tool = authoritative data retrieval。

`tests/model-context.test.ts` 覆盖四种轻量状态、禁止业务数据、48h/source selection 与 availability 尚未确定时的页面读取。`tests/view-tool.test.ts` 使用真实 App/AppBridge 和 InMemoryTransport 验证 discovery、按需读取、切页后读取最新 state、无主动推送、非法参数和失效状态。`tests/information-mcp.test.ts` 验证 server MCP tools 返回完整 20 events／18 relevant News fixture 与原 ShellStatus；原解析、安全与天气测试保留。

`verify:information` 验证 320/390/1440px UI tools discovery、四页按需读取、零自动 context 更新、初始零页面读取、More、Refresh、分钟推进、天气数值变化、连接检查 pet 动画、独立来源失败、拒绝 model-context 的 host 仍正常，以及 Standalone。production 不含 debug helper。实机工具暴露及 composer/asdk 行为仍需 [手机测试](mobile-context-test.md)，不能以 synthetic host 代替。

默认 5173 被占用时使用 5174，开发 ws.port 随 HTTP port 变化，避免 HMR 冲突。提交和 push 由用户本轮明确授权，Git-based Vercel integration 负责发布；不执行 CLI deployment。

本轮结果：28 项自动测试通过；typecheck、lint、build、verify:serverless、verify:mcp、verify:browser、verify:information 全部通过。synthetic host 实际 discovery/call UI 工具，页面操作期间 model context 更新为 0；Phone host 的模型工具暴露与 composer 附件行为待实机验证。
