# Deployment

## Current deployment

- Standalone：[https://aulos-shell.vercel.app/](https://aulos-shell.vercel.app/)
- Remote MCP：`https://aulos-shell.vercel.app/api/mcp`
- `mcp.json` 使用实际 endpoint；`plugin.json.homepage` 使用实际首页。

2026-10-06 只读检查：用户发布的 Production deployment 在 Vercel 显示 Ready，首页和 pet PNG 返回 200，真实域名桌面／390px 浏览器 smoke 通过。MCP initialize 返回 500，日志为 `ERR_MODULE_NOT_FOUND`，缺少 `src/server/mcp` 的 ESM 扩展名。

本地服务端 import 已改为 `.js`（TypeScript 编译后的真实文件名），并通过不打包的 Node ESM 检查。**远程接口需在 Git integration 发布这些修复后复验**。发布检查只读取 inspect/logs；未执行 Vercel CLI link/deploy 或操作 Dashboard。

## Manual Vercel import

1. 在 Vercel Dashboard 导入 private GitHub repo **aulos-shell**，项目名可用 **aulos-shell**，Root Directory 为仓库根目录。
2. Framework 使用 **Vite**，Node.js **24.x**。仓库已配置 install `pnpm install --frozen-lockfile`、build `pnpm build`、output `dist`。不需要环境变量或 secret。
3. 本项目已由用户发布到 `aulos-shell.vercel.app`。后续重新发布时确认静态首页、`/pet/idle.png` 和 `/api/mcp`；浏览器 GET MCP 应为 405，协议 POST 应成功。
4. MCP client 必须能访问 HTTPS endpoint。若启用了 Deployment Protection，需自行确保 MCP 能访问选定 deployment，而不是看到 Vercel 登录页。
5. `mcp.json` 已填写实际 URL；将来更换域名时同步更新该文件和 `plugin.json.homepage`。这些文件不会决定网站域名。

Vercel 配置与发布由用户手动完成；本地修复不会自动更新远程站点。若通过 Git integration 更新，需要先由用户授权 commit/push，或由用户自行发布。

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

本地未有 `.vercel/project.json`。`vercel dev` 需要账户／project 关联；为遵守由用户手动配置 Vercel 的边界，本轮没有 link/login 或创建项目。未来你关联后可自行运行 `vercel.cmd dev`，然后用 `MCP_URL=http://127.0.0.1:<port>/api/mcp` 重跑 verifier。本地模拟通过仍需远程复验；本次只读 inspect/logs 使用明确项目名，不需要 link。

## Known constraints

- Stateless endpoint 没有 sessions、resumption 或 server event stream；只有短只读工具。
- Vercel Function 输出请求体／响应有大小与时间限制；本版 resource 约 1.75 MiB，低于当前 4.5 MB response 限制，maxDuration 30s。
- Open-Meteo 免费 endpoint 适合个人非商业使用，存在限额，不是无 SLA 的无限天气来源。参见 [Terms](https://open-meteo.com/en/terms)。
- 城市选择／主题仅存在对应 origin；host 可以禁用 localStorage 或 geolocation。
- 天气在 MCP UI 内直接请求公开 API，CSP 已列出两个精确 origin。
- 手机 composer 空间与 iframe Permissions Policy 必须在真实 host 实测。
- 迁移素材的个人非商业范围见 [pet-migration.md](pet-migration.md)，公开使用范围需要用户确认原权利许可。
