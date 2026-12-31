# AULOS Shell

一个安静、响应式的个人 AI Home Screen。Time 显示时钟、天气和桌宠，Today 汇总 Signal Feed 新闻。独立网站与 MCP Apps 共用 React 界面。

没有账户、OAuth、数据库、analytics 或模型 API 调用。没有模拟 ChatGPT 输入框，也不观察或猜测 ChatGPT reasoning。

## 技术架构与数据隐私

独立站通过同源 API 读取新闻，MCP Apps 通过宿主工具获取数据。服务端只应连接适合公开读取的新闻源。手动地点及天气快照保存在当前浏览器，清除方法见「使用」。

## 新闻（Signal Feed）

使用页头按钮切换 Time 与 Today。点击 News 摘要卡查看详情，点击返回箭头回到 Today。Time 组件保持挂载，切页时保留天气与地点。

RSS **复用已有 Signal Feed 服务**的 `GET /api/feed?hours=24&source=...`，对应参考项目 `signal-feed/app/main.py` 和 `app/models.py`。没有复制抓取 backend。News 页面固定显示最近 24 小时，不提供窗口或来源筛选控件。每条仅显示来源／发布时间和单行标题，超宽标题使用省略号，移除第三行 topic／priority。后端 MCP 信息 tool 仍支持可选 hours/source 查询参数，topic／priority 仍用于排序及 MCP tool 数据。规则位于 [`src/server/news-rules.json`](src/server/news-rules.json)，可调整 topic/keywords/boost、ignore penalty、excludeKeywords、sourcePriority 和分数阈值。服务端执行时间窗口校验、URL/ID 去重、主题/ignore 粗筛和 score 排序，只返回 relevant 条目。详情按可用高度分页；部分来源失败保留可用结果。

### 环境变量

复制 `.env.example` 为本地 `.env.local`，填写：

```dotenv
SIGNAL_FEED_URL=<现有 Signal Feed 服务的真实 base URL 或 /api/feed URL>
```

本地 pnpm dev 在服务端读取 `.env.local`。在 Vercel 当前项目配置同名变量，变更后重新部署。不要加 `VITE_` 前缀。缺失配置显示 Not configured，请求或解析失败显示 Unavailable。

### UI → AI 状态

AULOS 只在用户点击顶部全局 **Ask about this page** 对话 icon 时调用 `App.updateModelContext`。三个页面均可使用，点击区域 44px；Standalone 不显示。初始化、切页、Refresh、分页、clock tick、pet、availability 与 timezone 的变化都只更新 UI 本地状态。完整 RSS/Weather 数据继续正常获取和显示；News 按既有布局保持 24h／空来源。

打开的 MCP UI 注册一个只读 **UI 内工具** `aulos.getCurrentView`（不是新的 server 数据 tool）。宿主在用户提问时可按需调用它，返回当前 view/title、timezone、已应用 RSS `newsHours`/`newsSource` 与已确定的 availability；尚未确定的 availability 省略。不包含完整数据、文章标题、URL、天气值、坐标或 HH:mm。轻量 fingerprint 只用于减少本地 snapshot 更新，不向模型发送。Standalone 不注册模型工具。

点击 icon 只添加一个可移除的轻量页面附件，不自动发送消息、不调用数据 tool。附件名通过 text block 的 `_meta["openai/title"]` 设置为 `AULOS · Time / Today / News`；只含 view、title、timezone、RSS selection 和 availability。成功后短暂显示勾选与 `Page context added`，失败显示重试提示。附件是点击时的快照：切页不自动更新，再次点击替换同一 UI 实例此前的 context，用户移除后也可重新点击附加相同页面。

新闻问题可按附件选择调用 `aulos.getInformation`，仅支持 `module="news"`。天气和地点使用 `aulos.getShellStatus`。没有附件时按明确问题处理，不猜测用户当前页面。

UI 内 `getCurrentView` 仍可供支持其 discovery 的 host 按需调用，但不作为 ChatGPT 的必要依赖。2026-10-07 实机 Web 初始化成功但未请求 UI `tools/list`；显式附件方案避开此依赖。附件标题的真实手机呈现仍需实测。UI Refresh 使用原有数据工具，其结果呈现仍由 host 控制。没有 ChatGPT DOM/CSS/composer hack。

### 手工验证

1. 设置新闻源后运行 `pnpm dev`，打开独立网站，检查 Today 摘要、News 详情及 Previous / Next 翻页。
2. 检查最近 24 小时的新闻和来源失败提示。未配置新闻源时 Time 仍应可用。
3. 检查浏览器和 MCP 返回内容不含上游配置。MCP 界面通过宿主工具获取数据。
4. 本地 `/__host?information=1&mobile=1` 是 synthetic fixture（18 relevant）。`await aulosCurrentView()` 会通过真实 AppBridge 调用 UI 内工具；`await aulosAppTools()` 验证工具 discovery；`aulosPageReads()` 为主动读取次数；`aulosContextUpdates()` 在点击分享前为 0。`aulosDebugState()` 独立查看完整 UI state，仅开发环境可用。
5. 真实手机步骤及支持／失败判断见 [手机测试指南](docs/mobile-context-test.md)。本地模拟不能证明 ChatGPT 向模型暴露 UI tools，或证明 composer／`asdk_app_*` 行为。

规则使用关键词粗筛，可能误判营销发布。

`pnpm.cmd verify:pagination` 覆盖 320px 手机、较短屏幕、横屏和桌面，验证完整分页遍历、尺寸／字体变化后的容量计算、无纵向滚动及翻页无请求／无自动 context 更新。

## 安装与运行

Node.js **24.x**（`package.json` 固定主版本，避免 Vercel 自动升级到新的主版本），pnpm **11.21.0**。Windows 使用 PowerShell 7，必要时使用 `.cmd`。

```powershell
pnpm install
pnpm dev
```

- Standalone: http://127.0.0.1:5173
- Remote MCP 本地端点: http://127.0.0.1:5173/api/mcp
- 开发验证宿主: http://127.0.0.1:5173/__host

`pnpm dev` 首先生成 MCP HTML，再启动 Vite 和同一个 HTTP handler。Standalone UI 支持 HMR；修改 UI 后要重启 dev，才能更新内嵌 MCP UI。验证宿主只存在于开发服务器，不进入部署。

## 使用

- 时间使用浏览器本地 timezone，24 小时制，每分钟更新。
- Standalone 首次不请求定位、不默认城市；Plugin 首次使用 tool-call `_meta["openai/userLocation"]` 的 coarse location。点击 **Set location** 搜索城市，或明确点击 **Use my location** 才调用浏览器定位。
- 浏览器定位在发出请求前将经纬度舍入到小数点后两位，宿主坐标在服务端也按同一精度处理。MCP 的模型可见结果包含天气读数和更新时间，地点与候选城市仅通过工具结果的 `_meta` 交给界面。手动搜索和选择城市仍会向相应服务发送查询所需的信息。
- 定位优先级：保存的手动地点 → host coarse location → 主动浏览器定位 → Set location。手动地点与其上次天气保存在当前 browser/origin 的 localStorage；host/browser 自动位置不持久化。**Forget location** 清除手动设置并回到本次 host 提示。存储被宿主禁止时仍可在当前页面使用。
- Plugin 天气与城市搜索通过现有 `aulos.getShellStatus` 在 server 访问 Open-Meteo；standalone 保留客户端访问，两者共享 WeatherProvider 实现。返回精简 snapshot（摄氏度、条件、今日最高／最低、降雨概率、当前降水和 updatedAt），失败不影响时间、桌宠或 bridge。
- Plugin mount 直接 hydrate initial tool result，不补发请求或 polling。服务器看不到 iframe 的 localStorage，因此已保存手动地点首次显示其上次 snapshot；没有 snapshot 的旧设置需点击天气 **Refresh** 获取。天气 Refresh 重新读取本次 host metadata；**Check connection** 仅检查连接。host hint 不写服务器日志、数据库、analytics 或永久缓存。
- Mobile 地点与刷新按钮位于桌宠左侧的单行操作区：长地点省略显示，完整名称保留在按钮的 title 与无障碍标签；刷新使用44px点击区域的图标。地点弹窗保留标题，移除说明段落。
- 外观自动跟随 MCP host theme 与公开颜色变量；standalone 跟随系统，在冰蓝和夜蓝两套配色之间切换。不再提供手动主题按钮，旧外观偏好不会覆盖宿主。
- 空闲桌宠每隔随机 15～35 秒切换打招呼／思考／开心姿态，持续约 2.4 秒，避免连续重复。真实连接事件优先；随机动作不改变 bridge 状态或状态文字。页面后台及系统减少动态效果时暂停。Mobile 脚下圆环缩为72%宽并略向左收拢，保持在屏幕内。
- Desktop MCP 中点击 **Check connection**，真实执行 `aulos.getShellStatus`，桌宠依次显示 working → success → idle；失败显示 error → idle。

## 构建与验证

```powershell
pnpm typecheck
pnpm lint
pnpm test
pnpm build
pnpm verify:serverless
# 以下四项默认连接本地 5173 端口，请在另一个终端保持 pnpm dev 运行
pnpm verify:mcp
pnpm verify:browser
pnpm verify:information
pnpm verify:pagination
```

MCP 的 Serverless 验证覆盖请求体延迟解析，格式错误的 JSON 应返回 HTTP 400 和 JSON-RPC 解析错误（-32700）。

浏览器 smoke 默认使用本机 Microsoft Edge headless；截图保存到忽略的 `test-results/`。天气测试为 synthetic fixture，不代表当时真实天气。`pnpm preview` 仅预览构建后的静态 UI，不提供 MCP API。

## 部署与 MCP 集成

图标沿用现有 A 标志：`public/icon.svg` 为浅色版，`public/icon-dark.svg` 为深色版。插件 manifest 配置 `logo` / `logoDark` 与 `composerIcon` / `composerIconDark`；网站 favicon 跟随系统主题。MCP 的 server、tool 和 resource discovery 使用 `public/icon-sidebar.svg` / `public/icon-sidebar-dark.svg`，提供带 `theme` 的内嵌透明 SVG 图标，无需宿主额外请求素材。侧边栏图标只保留 A 字形，避免单色遮罩把不透明背景显示为实心方块；实际采用哪个图标由宿主决定。

通过 URL 添加 custom remote MCP 时，本地 `plugin.json` 不会自动上传；插件列表的主图标需要在宿主提供的图标设置或插件发布流程中配置。部署后 Refresh Plugin 可重新获取 MCP 图标元数据，不能保证同时更新列表中的连接图标。

沿用现有 Vercel 项目，使用 Vite、Node 24.x、仓库中的 `vercel.json` 和 lockfile。构建输出包括 `dist` 和两个 Node functions `/api/mcp`、`/api/information`。仅新闻需要配置 Signal Feed。

实际发布地址：[aulos-shell.vercel.app](https://aulos-shell.vercel.app/)。MCP URL 为 `https://aulos-shell.vercel.app/api/mcp`，`mcp.json` 已配置该地址，`plugin.json` 已记录 homepage。

核对 Git 自动部署时，在 Vercel 的 Production 部署详情中确认来源为本仓库的 main 分支，提交编号与 GitHub 一致且状态为 Ready，再验证独立站与 MCP。

正式站更新后，可打开[新闻接口](https://aulos-shell.vercel.app/api/information?module=news)核对数据，再从 MCP 客户端读取新闻，确认两端都能访问 Signal Feed。

2026-10-06 用户实测确认：Vercel remote MCP Plugin、global entrypoint、Desktop/Web 和 iOS ChatGPT Mobile 已正常运行，原生 conversation/composer 与 AULOS 共存。

详细步骤见 [部署说明](docs/deployment.md)、[MCP 集成](docs/mcp-integration.md)、[架构](docs/architecture.md) 和 [桌宠迁移](docs/pet-migration.md)。

## 验证范围与限制

本地 typecheck、lint、单元测试、build、真实 SDK HTTP 协议、多文件 Node ESM serverless 模拟与浏览器 smoke 均有可重复脚本。实际验证记录见 [verification](docs/verification.md)。

**本轮验证边界**：新 Mobile 布局用开发专用 synthetic host 测试标题栏、聊天浮层与 composer；它不代表真实 iOS 的 context/overlay 尺寸。本轮部署后仍需在 ChatGPT Mobile 实机复查。

Time / Today 的 Mobile 布局将 `46dvh` 以上作为 stable information zone，下方是桌宠与 ambient graphics；桌宠向上偏移 146px、向右偏移 20vw（最大 80px），让装饰性的头部在聊天浮层上方露出，信息区保持在其上层；底部没有关键 UI。Mobile MCP 在 AULOS 标志旁用状态点表示 connected / working / error，连接检查按钮只保留 Desktop。时间字体为 `clamp(60px, 16vw, 72px)`，信息区底部保留 12px 留白与长内容滚动兜底。顶部使用公开 host context 与 safeAreaInsets，并集中设置 88px 最小 chrome fallback，完整 top inset 不重复叠加。Standalone Mobile 只使用自身 safe area。详见 [架构](docs/architecture.md)。

UI resource 已更新为 `ui://aulos-shell/v0.6.1/home.html`；app/tool 协议版本仍为 0.1.0。Git-based Vercel 部署完成后，在 ChatGPT Plugin 中 Refresh，再重新打开 AULOS，获取新资源。临时 bridge 诊断现仅在开发构建提供 `aulosBridgeDiagnostics()`；正式构建不包含该 helper。操作与判读见 [诊断指南](docs/bridge-diagnostics.md)。

天气受网络与 Open-Meteo 免费非商业 API 限额影响。Plugin CSP connectDomains 已清空，iframe 不直接请求天气 API。host metadata 可缺失；iframe geolocation 和持久存储由宿主决定。布局不查询 host DOM，也不控制 conversation overlay 或 native composer。

## 许可证与素材使用范围

作者有权授权的源代码、脚本、配置、测试及配套文档采用 [MIT](LICENSE)。第三方组件保留各自的许可证。AULOS 角色图和品牌标志按[素材使用说明](ASSETS.md)处理。

默认桌宠采用用户提供的 AULOS 九种姿态。独立站读取 `public/pet/`，MCP 在构建时内嵌同一组 PNG。统一画布 468 × 289，基线 y=273。待机、连接、处理、完成和异常分别使用 idle、greet、working、success、error。随机动作可显示 greet、think、focus、coffee、sleep，不改变真实连接状态。允许随 AULOS 项目复制、构建和展示九张角色图，不单独分发素材。

以下为历史版本 GPT White 的素材说明。现行构建不读取这些图片，旧版本的署名及使用限制继续保留。

早期版本仅迁移 HarnessPet `gpt-white` 的四张原样透明 PNG，保留已知画师署名：[ZipZipPipe](https://space.bilibili.com/4168597)、[这个刀子真甜](https://space.bilibili.com/23315338)。原项目没有记录角色与画师逐一对应关系，不推断归属。

这些第三方视觉资源没有被重新许可，本项目作为个人非商业实验使用；不单独分发原图或 sprite，不用于商业销售或营销。公开发布或扩大使用范围前需确认相应权利人的授权。详见 [pet-migration](docs/pet-migration.md)。
