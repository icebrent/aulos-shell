# AULOS Shell

一个安静、响应式的个人 AI Home Screen：保留现有 Time 页面，新增 Today 的 Calendar 事件雷达、Signal Feed 新闻与 Shopping 清单。同一套 React UI 同时支持独立网站与 MCP Apps host。

没有账户、OAuth、数据库、analytics 或模型 API 调用。没有模拟 ChatGPT 输入框，也不观察或猜测 ChatGPT reasoning。

## 技术架构与数据隐私

独立站通过同源 API 读取信息，MCP Apps 界面通过宿主工具获取数据。两种模式复用展示组件，服务端负责访问上游。私人日历和购物清单地址只在服务端配置。手动地点及其天气快照保存在当前浏览器，清除方法见下文「使用」。

## 日历与新闻（Calendar / Signal Feed）

页头 Calendar / Clock icon 切换 Time ↔ Today；点击摘要卡进入 Calendar、News 或 Shopping detail，箭头返回 Today。Time 组件保持挂载，已有天气与地点不会因切页重新初始化。

Calendar 为未来 **90 天**内的有效事件集合（包括进行中的事件）。Today 卡片仅两行：Calendar 与本周剩余事件数（周一至周日），以浏览器 timezone 计算。详情按可用高度限制每页行数，通过 Previous / Next 翻页。日期、标题、时间与倒计时在同一行显示，窄屏标题使用省略号，完整标题保留在 UI 数据与无障碍文本。`ical.js` 处理重复、EXDATE、改期、取消、VTIMEZONE 和全天事件；全天 DTEND 为排他结束日期。浮动时间使用 ICS 的 `X-WR-TIMEZONE`，缺失时采用浏览器 timezone。倒计时按本地日历天计算，timed event 不足 24 小时也标记 urgent；<=3 / <=7 天为 soon / upcoming，其余 normal，颜色由 CSS 决定。

RSS **复用已有 Signal Feed 服务**的 `GET /api/feed?hours=24&source=...`，对应参考项目 `signal-feed/app/main.py` 和 `app/models.py`。没有复制抓取 backend。News 页面固定显示最近 24 小时，不提供窗口或来源筛选控件。每条仅显示来源／发布时间和单行标题，超宽标题使用省略号，移除第三行 topic／priority。后端 MCP 信息 tool 仍支持可选 hours/source 查询参数，topic／priority 仍用于排序及 MCP tool 数据。规则位于 [`src/server/news-rules.json`](src/server/news-rules.json)，可调整 topic/keywords/boost、ignore penalty、excludeKeywords、sourcePriority 和分数阈值。服务端执行时间窗口校验、URL/ID 去重、主题/ignore 粗筛和 score 排序，只返回 relevant 条目。详情按可用高度分页；部分来源失败保留可用结果。

### 环境变量

复制 `.env.example` 为本地 `.env.local`，填写：

```dotenv
GOOGLE_CALENDAR_ICS_URL=<Google Calendar private ICS URL>
SIGNAL_FEED_URL=<现有 Signal Feed 服务的真实 base URL 或 /api/feed URL>
SHOPPING_SHEET_URL=<已部署 Google Apps Script GET Web App URL>
```

本地 `pnpm dev` 在服务器读取 `.env.local`；Vercel 在当前项目 **Settings → Environment Variables** 配置同名值，按需选择 Preview / Production，变更后重新部署对应环境。`.vercelignore` 排除本地 `.env*`，CLI 部署不会上传这些文件；远程需要在 Vercel 单独配置。不要加 `VITE_` 前缀，不要提交 private ICS URL。ICS 地址仅在 server 读取，浏览器、MCP response 和 model context 均不会收到它，也不写 localStorage。缺失配置显示 Not configured；fetch/parse 失败显示 Unavailable；单个来源失败不影响 Shell。

数据访问仍沿用本项目现有的无认证部署：**隐藏 ICS URL 不等于保护返回的日程内容**。配置 Calendar 后，`/api/information` 和 MCP 信息 tool 的调用方可以读取 normalized events；只应在访问边界符合自己用途的部署中配置私人日历。本版未增加账号或认证。

### UI → AI 状态

AULOS 只在用户点击顶部全局 **Ask about this page** 对话 icon 时调用 `App.updateModelContext`。五个页面均可使用，点击区域 44px；Standalone 不显示。初始化、切页、Refresh、分页、clock tick、pet、availability 与 timezone 的变化都只更新 UI 本地状态。完整 Calendar/RSS/Weather 数据继续正常获取和显示；News 按既有布局保持 24h／空来源。

打开的 MCP UI 注册一个只读 **UI 内工具** `aulos.getCurrentView`（不是新的 server 数据 tool）。宿主在用户提问时可按需调用它，返回当前 view/title、timezone、已应用 RSS `newsHours`/`newsSource` 与已确定的 availability；Shopping detail 则携带 shoppingCategory；尚未确定的 availability 省略。不包含完整数据、事件／文章标题、URL、天气值、坐标或 HH:mm。轻量 fingerprint 只用于减少本地 snapshot 更新，不向模型发送。Standalone 不注册模型工具。

点击 icon 只添加一个可移除的轻量页面附件，不自动发送消息、不调用数据 tool。附件名通过 text block 的 `_meta["openai/title"]` 设置为 `AULOS · Time / Today / Calendar / News / Shopping`；只含 view、title、timezone、RSS／Shopping selection 和 availability。成功后短暂显示勾选与 `Page context added`，失败显示重试提示。附件是点击时的快照：切页不自动更新，再次点击替换同一 UI 实例此前的 context，用户移除后也可重新点击附加相同页面。

**UI context = navigation / selection；MCP tool = authoritative data retrieval。** 用户随后输入并发送问题，模型按附件中的 timezone／selection 按需调用 `aulos.getInformation` 读取完整有效 90 天日程或完整 relevant RSS；天气／地点使用 `aulos.getShellStatus`。没有附件时，根据明确问题或询问用户，不能猜当前页面。原有两个 server tools 的名称与参数不变；Shopping 使用独立只读 `aulos.getShopping`，不含写入操作。

UI 内 `getCurrentView` 仍可供支持其 discovery 的 host 按需调用，但不作为 ChatGPT 的必要依赖。2026-10-07 实机 Web 初始化成功但未请求 UI `tools/list`；显式附件方案避开此依赖。附件标题的真实手机呈现仍需实测。UI Refresh 使用原有数据工具，其结果呈现仍由 host 控制。没有 ChatGPT DOM/CSS/composer hack。

### 手工验证

1. 配置三个环境变量后运行 `pnpm dev`，打开 standalone。用 icon 切页，检查本周/月数量、下一事件、全天／timed 日期与倒计时、三个详情页的 Previous / Next。
2. 检查 News 使用最近 24 小时、没有筛选框或第三行 priority；编辑 `news-rules.json` 后重启 dev，验证排序及 relevant 数变化。移除 Calendar 配置或让 RSS 地址不可达，确认另一个卡片和 Time 仍工作。
3. 检查浏览器 Network response、localStorage、`dist` 和 `generated/app.html` 不包含私人 ICS 地址；MCP iframe 通过 host tool 调用，不直接访问外部服务。
4. 本地 `/__host?information=1&mobile=1` 是 synthetic fixture（20 events / 18 relevant）。`await aulosCurrentView()` 会通过真实 AppBridge 调用 UI 内工具；`await aulosAppTools()` 验证工具 discovery；`aulosPageReads()` 为主动读取次数；`aulosContextUpdates()` 始终为 0。`aulosDebugState()` 独立查看完整 UI state，仅开发环境可用。
5. 真实手机步骤及支持／失败判断见 [手机测试指南](docs/mobile-context-test.md)。本地模拟不能证明 ChatGPT 向模型暴露 UI tools，或证明 composer／`asdk_app_*` 行为。

限制：规则是关键词粗筛，无法判断所有无技术变化的营销发布。Calendar 只查询 90 天；未知 TZID 缺少 VTIMEZONE 或超过 100,000 次 recurrence 扫描会返回 unavailable，不伪造结果。upstream 响应上限 5 MiB；没有后台 polling、持久缓存或跨用户配置。真实 ICS 和 Signal Feed 联调需要用户环境变量；没有把示例 Vercel hostname 当作已确认服务。

## 购物清单（Shopping）

数据链路：Google Sheet → 已部署的 Apps Script GET Web App → AULOS server → UI。服务器读取 `SHOPPING_SHEET_URL`，处理 ContentService 的内容跳转，复用 20 秒 timeout、5 MiB 响应上限与 `no-store`；没有持久缓存或后台 polling。独立网站调用 `GET /api/shopping`，MCP UI 通过 host 调用只读 `aulos.getShopping`；浏览器不直接请求 Apps Script。真实 endpoint 只放在服务器环境变量，不使用 `VITE_` 前缀。Web App 必须允许 AULOS server 无 OAuth 获取 JSON。

服务端要求顶层 `ok=true`；非法 JSON、HTTP/fetch 失败或 `ok=false` 显示 Unavailable，未配置显示 Not configured。非数组 items 归为空列表；非对象、缺少有效商品名称的 row 丢弃；其他非法字段归为空字符串。count 使用有效 items.length；分类保留 API 中有效顺序、去重并补齐有效商品中的分类，移除没有商品的分类。

Today 卡片仅两行：Shopping 与数量（空列表显示 No items），不显示分类或商品。详情每个商品仅一行：分类、名称、价格；长名称及过长分类／价格省略显示，完整值保留在 UI 数据、title 和无障碍文本中，空价格显示 `—`。界面使用英文 Category / All / Refresh，Sheet 数据保留原文。分类选项来自 normalized API categories，默认 All；筛选只对已获取 items 做精确匹配，不发请求。Refresh 重新读取数据；所选分类消失时回到全部。空列表显示 No items。Shopping 失败不影响 Calendar、News 或 Time。三个详情页使用可用 viewport 高度，按实际列表空间和 CSS 行高计算页容量，通过 Previous / Next 翻页，不纵向滚动；分类改变后回到第一页。Time / Today 保留原有分区布局。详情隐藏桌宠和重复的 context 提示，MCP 手机模式沿用现有 112px + 底部 safe inset 的留白，Standalone 只使用系统安全区。宿主聊天浮层仍可能覆盖内容，真实手机尺寸需实测。

现有 Ask about this page 按钮也支持 Shopping，附件包含 `view: shopping_detail`、`title: Shopping`、`shoppingCategory` 与已确定的 availability；继续保持轻量导航 context，不附加商品列表或价格。切页、筛选和 Refresh 不自动调用 updateModelContext。模型可按需通过 `aulos.getShopping` 读取完整清单。与日程一样，隐藏 endpoint 不等于保护返回内容：现有无认证 API/MCP 访问边界适用于 Shopping 数据。

本地在忽略的 `.env.local` 添加 `SHOPPING_SHEET_URL` 后运行 `pnpm.cmd dev`，打开 http://127.0.0.1:5173 → Today → Shopping。环境变量修改后重启 dev；Sheet 数据更新后点击详情 Refresh 即可。Vercel 在当前项目 Settings → Environment Variables 添加同名变量，按需选择 Preview / Production；改值后重新部署对应环境。不要将真实 URL 写入源码、文档或提交。

`pnpm.cmd verify:shopping` 使用开发宿主的 synthetic fixture，检查 320/390/1440px、筛选无请求、空价格、loading/empty/error、明确点击 Share 与模块隔离；不代表真实 Google Sheet 或 ChatGPT 手机 host 联调。真实数据可在本地检查 `/api/shopping` 的 normalized response，再在 UI 验证分类与 Refresh。

本次 Shopping 文件清单：

- 新增：`api/shopping.ts`、`src/server/shopping.ts`、`src/shared/shopping.ts`、`src/components/Shopping/Shopping.tsx`、`tests/shopping.test.ts`、`scripts/verify-shopping-browser.ts`。
- UI 与 context：`src/app/main.tsx`、`src/app/style.css`、`src/components/Information/Information.tsx`、`src/shared/information.ts`、`src/shared/modelContext.ts`。
- Host 与 server：`src/host/types.ts`、`src/host/standaloneHost.ts`、`src/host/mcpHost.ts`、`src/host/viewTool.ts`、`src/server/mcp.ts`、`src/server/information.ts`（仅给现有读取 helper 添加默认行为不变的 redirect 参数）。
- 开发与回归：`scripts/dev.ts`、`scripts/test-host.ts`、`scripts/verify-mcp.ts`、`scripts/verify-serverless.ts`、`scripts/verify-information-browser.ts`、`tests/information-mcp.test.ts`、`tests/weather.test.ts`（后两者仅更新 tool 数量断言）。
- 配置／文档：`.env.example`、`vercel.json`、`package.json`、`README.md`。

`pnpm.cmd verify:pagination` 覆盖 320px 手机、较短屏幕、横屏和桌面，验证完整分页遍历、尺寸／字体变化后的容量计算、无纵向滚动及翻页无请求／无自动 context 更新。

## 安装与运行

本次 Calendar / RSS 修改清单：

- UI：`src/app/main.tsx`、`src/app/style.css`、`src/components/Information/Information.tsx`（新增）、`src/components/Weather/Weather.tsx`（仅上报当前显示状态）。
- 协议与 host：`src/shared/information.ts`（新增）、`src/shared/protocol.ts`、`src/host/types.ts`、`src/host/mcpHost.ts`、`src/host/standaloneHost.ts`。
- 后端：`api/information.ts`、`src/server/calendar.ts`、`src/server/information.ts`、`src/server/news.ts`、`src/server/news-rules.json`（以上新增）、`src/server/mcp.ts`。
- 开发／验证：`scripts/dev.ts`、`scripts/test-host.ts`、`scripts/verify-mcp.ts`、`scripts/verify-serverless.ts`、`scripts/verify-information-browser.ts`（新增）、`tests/information.test.ts`（新增）、`tests/weather.test.ts`（更新 tool 数量断言）。
- 配置／文档：`.env.example`、`.vercelignore`（新增）、`package.json`、`pnpm-lock.yaml`、`vercel.json`、`README.md`、`docs/architecture.md`、`docs/mcp-integration.md`。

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
- 定位优先级：保存的手动地点 → host coarse location → 主动浏览器定位 → Set location。手动地点与其上次天气保存在当前 browser/origin 的 localStorage；host/browser 自动位置不持久化。**Forget location** 清除手动设置并回到本次 host 提示。存储被宿主禁止时仍可在当前页面使用。
- Plugin 天气与城市搜索通过现有 `aulos.getShellStatus` 在 server 访问 Open-Meteo；standalone 保留客户端访问，两者共享 WeatherProvider 实现。返回精简 snapshot（摄氏度、条件、今日最高／最低、降雨概率、当前降水和 updatedAt），失败不影响时间、桌宠或 bridge。
- Plugin mount 直接 hydrate initial tool result，不补发请求或 polling。服务器看不到 iframe 的 localStorage，因此已保存手动地点首次显示其上次 snapshot；没有 snapshot 的旧设置需点击天气 **Refresh** 获取。天气 Refresh 重新读取本次 host metadata；**Check connection** 仅检查连接。host hint 不写服务器日志、数据库、analytics 或永久缓存。
- Mobile 地点与刷新按钮位于桌宠左侧的单行操作区：长地点省略显示，完整名称保留在按钮的 title 与无障碍标签；刷新使用44px点击区域的图标。地点弹窗保留标题，移除说明段落。
- 外观自动跟随 MCP host theme 与公开颜色变量；standalone 跟随系统。不再提供手动主题按钮，旧外观偏好不会覆盖宿主。
- 空闲桌宠每隔随机 15～35 秒切换打招呼／思考／开心姿态，持续约 2.4 秒，避免连续重复。真实连接事件优先；随机动作不改变 bridge 状态或状态文字。页面后台及系统减少动态效果时暂停。Mobile 脚下圆环缩为72%宽并略向左收拢，保持在屏幕内。
- Desktop MCP 中点击 **Check connection**，真实执行 `aulos.getShellStatus`，桌宠依次显示 working → success → idle；失败显示 error → idle。

## 构建与验证

```powershell
pnpm typecheck
pnpm lint
pnpm test
pnpm build
pnpm verify:serverless
# 以下五项默认连接本地 5173 端口，请在另一个终端保持 pnpm dev 运行
pnpm verify:mcp
pnpm verify:browser
pnpm verify:information
pnpm verify:shopping
pnpm verify:pagination
```

浏览器 smoke 默认使用本机 Microsoft Edge headless；截图保存到忽略的 `test-results/`。天气测试为 synthetic fixture，不代表当时真实天气。`pnpm preview` 仅预览构建后的静态 UI，不提供 MCP API。

## 部署与 MCP 集成

图标沿用现有 A 标志：`public/icon.svg` 为浅色版，`public/icon-dark.svg` 为深色版。插件 manifest 配置 `logo` / `logoDark` 与 `composerIcon` / `composerIconDark`；网站 favicon 跟随系统主题。MCP 的 server、tool 和 resource discovery 使用 `public/icon-sidebar.svg` / `public/icon-sidebar-dark.svg`，提供带 `theme` 的内嵌透明 SVG 图标，无需宿主额外请求素材。侧边栏图标只保留 A 字形，避免单色遮罩把不透明背景显示为实心方块；实际采用哪个图标由宿主决定。

通过 URL 添加 custom remote MCP 时，本地 `plugin.json` 不会自动上传；插件列表的主图标需要在宿主提供的图标设置或插件发布流程中配置。部署后 Refresh Plugin 可重新获取 MCP 图标元数据，不能保证同时更新列表中的连接图标。

在 Vercel 手动 import GitHub repo，Framework 选择 Vite，Node 24.x，使用仓库的 `vercel.json` 与 lockfile。构建输出 `dist` 和 Node functions `/api/mcp`、`/api/information`、`/api/shopping`。Time 无需 secrets；Calendar/News/Shopping 配置见上文。

实际发布地址：[aulos-shell.vercel.app](https://aulos-shell.vercel.app/)。MCP URL 为 `https://aulos-shell.vercel.app/api/mcp`，`mcp.json` 已配置该地址，`plugin.json` 已记录 homepage。

2026-10-06 用户实测确认：Vercel remote MCP Plugin、global entrypoint、Desktop/Web 和 iOS ChatGPT Mobile 已正常运行，原生 conversation/composer 与 AULOS 共存。

详细步骤见 [部署说明](docs/deployment.md)、[MCP 集成](docs/mcp-integration.md)、[架构](docs/architecture.md) 和 [桌宠迁移](docs/pet-migration.md)。

## 验证范围与限制

本地 typecheck、lint、单元测试、build、真实 SDK HTTP 协议、多文件 Node ESM serverless 模拟与浏览器 smoke 均有可重复脚本。实际验证记录见 [verification](docs/verification.md)。

**本轮验证边界**：新 Mobile 布局用开发专用 synthetic host 测试标题栏、聊天浮层与 composer；它不代表真实 iOS 的 context/overlay 尺寸。本轮部署后仍需在 ChatGPT Mobile 实机复查。

Time / Today 的 Mobile 布局将 `46dvh` 以上作为 stable information zone，下方是桌宠与 ambient graphics；桌宠向上偏移 132px、向右偏移 48px，让装饰性的头部在聊天浮层上方露出，信息区保持在其上层；底部没有关键 UI。Mobile MCP 在 AULOS 标志旁用状态点表示 connected / working / error，连接检查按钮只保留 Desktop。时间字体为 `clamp(60px, 16vw, 72px)`，信息区底部保留 12px 留白与长内容滚动兜底。顶部使用公开 host context 与 safeAreaInsets，并集中设置 88px 最小 chrome fallback，完整 top inset 不重复叠加。Standalone Mobile 只使用自身 safe area。详见 [架构](docs/architecture.md)。

UI resource 已更新为 `ui://aulos-shell/v0.4.0/home.html`；app/tool 协议版本仍为 0.1.0。Git-based Vercel 部署完成后，在 ChatGPT Plugin 中 Refresh，再重新打开 AULOS，获取新资源。临时 bridge 诊断现仅在开发构建提供 `aulosBridgeDiagnostics()`；正式构建不包含该 helper。操作与判读见 [诊断指南](docs/bridge-diagnostics.md)。

天气受网络与 Open-Meteo 免费非商业 API 限额影响。Plugin CSP connectDomains 已清空，iframe 不直接请求天气 API。host metadata 可缺失；iframe geolocation 和持久存储由宿主决定。布局不查询 host DOM，也不控制 conversation overlay 或 native composer。

## 素材与使用范围

仅迁移 HarnessPet `gpt-white` 的四张原样透明 PNG，保留已知画师署名：[ZipZipPipe](https://space.bilibili.com/4168597)、[这个刀子真甜](https://space.bilibili.com/23315338)。原项目没有记录角色与画师逐一对应关系，不推断归属。

这些第三方视觉资源没有被重新许可，本项目作为个人非商业实验使用；不单独分发原图或 sprite，不用于商业销售或营销。公开发布或扩大使用范围前需确认相应权利人的授权。详见 [pet-migration](docs/pet-migration.md)。
