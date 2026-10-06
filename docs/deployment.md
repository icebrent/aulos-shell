# Deployment

## Manual Vercel import

1. 在 Vercel Dashboard 导入 private GitHub repo **aulos-shell**，项目名可用 **aulos-shell**，Root Directory 为仓库根目录。
2. Framework 使用 **Vite**，Node.js **24.x**。仓库已配置 install `pnpm install --frozen-lockfile`、build `pnpm build`、output `dist`。不需要环境变量或 secret。
3. 手动执行部署，确认静态首页、`/pet/idle.png` 和 `/api/mcp` 都可访问。若想使用 `aulos-shell.vercel.app`，以 Dashboard 实际分配／可用域名为准。
4. MCP client 必须能访问 HTTPS endpoint。若启用了 Deployment Protection，需自行确保 MCP 能访问选定 deployment，而不是看到 Vercel 登录页。
5. 更新 portable plugin 的 `mcp.json` URL 占位符。此文件不会决定网站域名。

这次没有创建、关联或部署 Vercel project，也没有修改 Production。GitHub push 仅建立仓库；未来你手动启用 integration 后，Vercel 才按所选 Git 设置部署。

## Verify the real deployment

```powershell
$env:MCP_URL = 'https://<实际域名>/api/mcp'
pnpm verify:mcp
Remove-Item Env:MCP_URL
```

浏览器直接 GET `/api/mcp` 返回 **405** 是预期；它不是 HTML 页面或 health route。SDK verifier 发起正确 POST 协议。

可使用官方 MCP Inspector 连接该 URL。成功后按照 [mcp-integration.md](mcp-integration.md) 手动添加 remote MCP。Standalone 地址是首页；MCP 地址必须包含 `/api/mcp`。

## Local emulation

`pnpm dev` 使用 Vite + Node HTTP，直接执行与 Vercel 相同的 API handler。

`pnpm verify:serverless` 将 API 打包为 ESM，模拟 Vercel 的预解析 `req.body`，再用官方 Client 验证无状态多请求。它也验证 UI 通过静态 module 包含，不依赖部署后文件系统。

当前未有 `.vercel/project.json`。`vercel dev` 需要账户／project 关联；为遵守由用户手动配置 Vercel 的边界，本轮没有 link/login 或创建项目。未来你关联后可自行运行 `vercel.cmd dev`，然后用 `MCP_URL=http://127.0.0.1:<port>/api/mcp` 重跑 verifier。该 CLI 的本地行为仍需实际检查，模拟结果不等于 Vercel cloud verified。

## Known constraints

- Stateless endpoint 没有 sessions、resumption 或 server event stream；只有短只读工具。
- Vercel Function 输出请求体／响应有大小与时间限制；本版 resource 约 1.75 MiB，低于当前 4.5 MB response 限制，maxDuration 30s。
- Open-Meteo 免费 endpoint 适合个人非商业使用，存在限额，不是无 SLA 的无限天气来源。参见 [Terms](https://open-meteo.com/en/terms)。
- 城市选择／主题仅存在对应 origin；host 可以禁用 localStorage 或 geolocation。
- 天气在 MCP UI 内直接请求公开 API，CSP 已列出两个精确 origin。
- 手机 composer 空间与 iframe Permissions Policy 必须在真实 host 实测。
- 迁移素材的个人非商业范围见 [pet-migration.md](pet-migration.md)，公开使用范围需要用户确认原权利许可。
