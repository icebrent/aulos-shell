# Deployment

## Current deployment

- Standalone：[https://aulos-shell.vercel.app/](https://aulos-shell.vercel.app/)
- Remote MCP：`https://aulos-shell.vercel.app/api/mcp`
- `mcp.json` 使用实际 endpoint；`plugin.json.homepage` 使用实际首页。

## Git 部署与配置

- 现有 Vercel 项目连接 `aulos-shell` 的 `main`。推送后，核对 Production 部署的 Git 提交、Ready 状态和域名，再测试网站与 MCP。
- 根目录使用 Vite、Node.js 24.x 和 pnpm 11.21.0。`vercel.json` 指定 `pnpm install --frozen-lockfile`、`pnpm build` 与 `dist`，并部署 `/api/mcp` 和 `/api/information`。
- 新闻读取依赖服务端变量 `SIGNAL_FEED_URL`。不要添加 `VITE_` 前缀。变更后需要新部署才能生效。未配置时新闻显示 Not configured。
- 验证首页及九张角色图可访问，检查新闻读取和 MCP 初始化。若有访问保护，确保客户端能访问目标地址。更换域名时同步更新 `mcp.json` 与 `plugin.json`。

## Verify the real deployment

```powershell
$env:MCP_URL = 'https://aulos-shell.vercel.app/api/mcp'
pnpm verify:mcp
Remove-Item Env:MCP_URL
```

浏览器直接 GET `/api/mcp` 返回 **405** 是预期；它不是 HTML 页面或 health route。SDK verifier 发起正确 POST 协议。

可使用官方 MCP Inspector 连接该 URL。成功后按照 [mcp-integration.md](mcp-integration.md) 手动添加 remote MCP。Standalone 地址是首页；MCP 地址必须包含 `/api/mcp`。

## Local emulation

`pnpm dev` 使用 Vite + Node HTTP，直接执行与 Vercel 相同的 API handler。

`pnpm verify:serverless` 使用 TypeScript NodeNext 编译 API 的多文件 ESM，直接由 Node 加载输出，不经过消除 import 路径的 bundler。它模拟 Vercel 的预解析 `req.body`，再用官方 Client 验证无状态多请求，同时验证生成的 UI module 能被导入。最初的 bundled-only 检查没有发现无扩展名 import；该线上故障已纳入此检查。

本地验证不会更新正式服务。部署后仍需对目标 URL 执行远程验证。

## Known constraints

- MCP 服务无状态，仅提供只读工具。函数执行时间上限按仓库配置为 30 秒。
- Open-Meteo 免费服务适用于个人非商业场景并有限额，参见 [Terms](https://open-meteo.com/en/terms)。
- 独立站和 MCP 的浏览器存储相互独立。宿主可限制存储、定位和可用空间，手机布局需在实际宿主复核。
- MCP 内的天气与城市搜索由服务端请求。独立站与工具的接口约定见 [README](../README.md)。
- 角色和图标的使用范围见[素材使用说明](../ASSETS.md)。
