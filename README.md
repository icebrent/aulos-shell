# AULOS Shell

一个安静、响应式的个人 AI Home Screen：本地日期与时间、可选天气、桌宠和 ambient 背景。同一套 React UI 同时支持独立网站与 MCP Apps host。

v0.1 没有账户、OAuth、数据库、analytics 或模型 API 调用。没有模拟 ChatGPT 输入框，也不观察或猜测 ChatGPT reasoning。

## 本地运行

Node.js **24.x 推荐**（最低 22.13），pnpm **11.21.0**。Windows 使用 PowerShell 7，必要时使用 `.cmd`。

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

## 检查

```powershell
pnpm typecheck
pnpm lint
pnpm test
pnpm build
pnpm verify:serverless
# 以下两项需要另一个终端保持 pnpm dev 运行
pnpm verify:mcp
pnpm verify:browser
```

浏览器 smoke 默认使用本机 Microsoft Edge headless；截图保存到忽略的 `test-results/`。天气测试为 synthetic fixture，不代表当时真实天气。`pnpm preview` 仅预览构建后的静态 UI，不提供 MCP API。

## 部署和 MCP

图标沿用现有 A 标志：`public/icon.svg` 为浅色版，`public/icon-dark.svg` 为深色版。插件 manifest 配置 `logo` / `logoDark` 与 `composerIcon` / `composerIconDark`；网站 favicon 跟随系统主题。MCP 的 server、tool 和 resource discovery 使用 `public/icon-sidebar.svg` / `public/icon-sidebar-dark.svg`，提供带 `theme` 的内嵌透明 SVG 图标，无需宿主额外请求素材。侧边栏图标只保留 A 字形，避免单色遮罩把不透明背景显示为实心方块；实际采用哪个图标由宿主决定。

通过 URL 添加 custom remote MCP 时，本地 `plugin.json` 不会自动上传；插件列表的主图标需要在宿主提供的图标设置或插件发布流程中配置。部署后 Refresh Plugin 可重新获取 MCP 图标元数据，不能保证同时更新列表中的连接图标。

在 Vercel 手动 import GitHub repo，Framework 选择 Vite，Node 24.x，使用仓库的 `vercel.json` 与 lockfile。构建输出 `dist` 和 Node function `/api/mcp`。无需 secrets 或其它服务。

实际发布地址：[aulos-shell.vercel.app](https://aulos-shell.vercel.app/)。MCP URL 为 `https://aulos-shell.vercel.app/api/mcp`，`mcp.json` 已配置该地址，`plugin.json` 已记录 homepage。

2026-10-06 用户实测确认：Vercel remote MCP Plugin、global entrypoint、Desktop/Web 和 iOS ChatGPT Mobile 已正常运行，原生 conversation/composer 与 AULOS 共存。

详细步骤见 [部署说明](docs/deployment.md)、[MCP 集成](docs/mcp-integration.md)、[架构](docs/architecture.md) 和 [桌宠迁移](docs/pet-migration.md)。

## 验证范围与限制

本地 typecheck、lint、单元测试、build、真实 SDK HTTP 协议、多文件 Node ESM serverless 模拟与浏览器 smoke 均有可重复脚本。实际验证记录见 [verification](docs/verification.md)。

**本轮验证边界**：新 Mobile 布局用开发专用 synthetic host 测试标题栏、聊天浮层与 composer；它不代表真实 iOS 的 context/overlay 尺寸。本轮部署后仍需在 ChatGPT Mobile 实机复查。

Mobile 将 `46dvh` 以上作为 stable information zone，下方是桌宠与 ambient graphics；桌宠向上偏移 132px、向右偏移 48px，让装饰性的头部在聊天浮层上方露出，信息区保持在其上层；底部没有关键 UI。Mobile MCP 在 AULOS 标志旁用状态点表示 connected / working / error，连接检查按钮只保留 Desktop。时间字体为 `clamp(60px, 16vw, 72px)`，信息区底部保留 12px 留白与长内容滚动兜底。顶部使用公开 host context 与 safeAreaInsets，并集中设置 88px 最小 chrome fallback，完整 top inset 不重复叠加。Standalone Mobile 只使用自身 safe area。详见 [架构](docs/architecture.md)。

UI resource 已更新为 `ui://aulos-shell/v0.1.7/home.html`；app/tool 协议版本仍为 0.1.0。Git-based Vercel 部署完成后，在 ChatGPT Plugin 中 Refresh，再重新打开 AULOS，获取新资源。

天气受网络与 Open-Meteo 免费非商业 API 限额影响。Plugin CSP connectDomains 已清空，iframe 不直接请求天气 API。host metadata 可缺失；iframe geolocation 和持久存储由宿主决定。布局不查询 host DOM，也不控制 conversation overlay 或 native composer。

## 素材与使用范围

仅迁移 HarnessPet `gpt-white` 的四张原样透明 PNG，保留已知画师署名：[ZipZipPipe](https://space.bilibili.com/4168597)、[这个刀子真甜](https://space.bilibili.com/23315338)。原项目没有记录角色与画师逐一对应关系，不推断归属。

这些第三方视觉资源没有被重新许可，本项目作为个人非商业实验使用；不单独分发原图或 sprite，不用于商业销售或营销。公开发布或扩大使用范围前需确认相应权利人的授权。详见 [pet-migration](docs/pet-migration.md)。
