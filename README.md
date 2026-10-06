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
- 首次不请求定位、不默认某个城市。点击 **Set location** 搜索城市，或明确点击 **Use my location**。
- 地点与外观偏好保存在当前 browser/origin 的 localStorage，可 **Forget location**。存储被宿主禁止时仍可在当前页面使用。
- 天气直接访问 Open-Meteo；摄氏度、条件、今日最高／最低、降雨概率和有降水时的 mm。天气不可用不影响时间、桌宠或 bridge。
- **Auto** 外观跟随 MCP host theme，standalone 跟随系统；也可选择 Light / Dark。
- MCP 中点击 **Check connection**，真实执行 `aulos.getShellStatus`，桌宠依次显示 working → success → idle；失败显示 error → idle。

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

在 Vercel 手动 import GitHub repo，Framework 选择 Vite，Node 24.x，使用仓库的 `vercel.json` 与 lockfile。构建输出 `dist` 和 Node function `/api/mcp`。无需 secrets 或其它服务。

实际发布地址：[aulos-shell.vercel.app](https://aulos-shell.vercel.app/)。MCP URL 为 `https://aulos-shell.vercel.app/api/mcp`，`mcp.json` 已配置该地址，`plugin.json` 已记录 homepage。

2026-10-06 远程检查：首页与桌宠资源 HTTP 200，桌面／手机浏览器 smoke 通过。MCP 初始化返回 HTTP 500；Vercel 日志确认服务端 ESM import 缺少扩展名。本地已修正为明确的 `.js` 路径并增加多文件 Node ESM 验证，**修复尚待重新发布后远程复验**。

详细步骤见 [部署说明](docs/deployment.md)、[MCP 集成](docs/mcp-integration.md)、[架构](docs/architecture.md) 和 [桌宠迁移](docs/pet-migration.md)。

## 验证范围与限制

本地 typecheck、lint、单元测试、build、真实 SDK HTTP 协议、多文件 Node ESM serverless 模拟与浏览器 smoke 均有可重复脚本。实际验证记录见 [verification](docs/verification.md)。

**尚未验证**：修复后远程 MCP、ChatGPT Web / Mobile、真实 Plugin 安装、global sidebar 呈现及原生 composer 的实际遮挡。Vercel 已由用户手动发布；本地未关联 Vercel project，未运行 `vercel dev`。serverless 模拟不能替代远程复验。

天气受网络、宿主 CSP 与 Open-Meteo 免费非商业 API 限额影响。iframe geolocation 和持久存储由宿主决定。MCP 的底部空间是保守预留并使用官方 safeAreaInsets，不知道宿主未公开的 composer 高度。

## 素材与使用范围

仅迁移 HarnessPet `gpt-white` 的四张原样透明 PNG，保留已知画师署名：[ZipZipPipe](https://space.bilibili.com/4168597)、[这个刀子真甜](https://space.bilibili.com/23315338)。原项目没有记录角色与画师逐一对应关系，不推断归属。

这些第三方视觉资源没有被重新许可，本项目作为个人非商业实验使用；不单独分发原图或 sprite，不用于商业销售或营销。公开发布或扩大使用范围前需确认相应权利人的授权。详见 [pet-migration](docs/pet-migration.md)。
