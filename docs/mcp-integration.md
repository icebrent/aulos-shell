# MCP integration

## Protocol decisions (2026-10-06)

使用当前官方 TypeScript MCP SDK **1.32.1**、OpenAI MCP Extensions **0.1.0**。查询时 MCP Apps 最新为 2.0.3，但 Extensions 的 peer 明确要求 `^1.7.5`，因此固定 **1.7.5**，没有忽略 peer 错误。TypeScript 5.9.3 满足当前 typescript-eslint peer。`pnpm peers check` 无冲突。

只读参考已成功 PoC `sidebar proof of concept`：复用 App/AppBridge 用法、handler 在 connect 前注册、OpenAIExtensions、tool/resource metadata 结构与自包含 HTML 思路。PoC 的 stdio、mock usage 数据和 UI 不迁移。

remote 使用 **Streamable HTTP**；不是 legacy SSE。Vercel Node function 每次创建 McpServer 与 transport，`sessionIdGenerator: undefined`、`enableJsonResponse: true`。POST 支持 initialize、notifications、tools/resources 请求；GET/DELETE 返回 405，OPTIONS 返回 204。无需 session 持久化或永久连接。

Vercel Functions 支持 streaming，但执行时间有上限。v0.1 没有 server notifications、长任务或 resumable session，因此短 JSON response 更合适；不是声称 Vercel 完全不支持 SSE。maxDuration 保守设为 30 秒，无 Docker、Redis、SQLite 或常驻进程。

## Tool and resource

原有 tool：`aulos.getShellStatus`，只读；可选参数 `location`（manual/browser）、`cityQuery`（城市搜索）、`connectionOnly`（仅检查连接）。默认读取 tool-call host metadata 并请求 Open-Meteo。结果示例（位置缺失）：

```json
{
  "name": "AULOS Shell",
  "version": "0.1.0",
  "status": "ready",
  "weather": null,
  "location": null,
  "weatherStatus": "no-location"
}
```

结果表示 AULOS server 能回应，不表示模型推理状态。工具有简短 ready text 和经过 output schema 校验的 structuredContent；天气包含精简 location/current/updatedAt，城市搜索返回 cities。

```json
{
  "ui": {
    "resourceUri": "ui://aulos-shell/v0.4.0/home.html",
    "visibility": ["app", "model"]
  },
  "openai/ui": { "entrypoints": [{ "type": "global" }] }
}
```

resource MIME 是官方 `RESOURCE_MIME_TYPE`。`openai/ui` 的 preferredDisplayMode 为 fullscreen，availableDisplayModes 为 inline/fullscreen。升级不兼容 UI 时更换 resource URI，避免 host cache 使用旧版本。

MCP HTML 内嵌脚本、样式和 data PNG；约 1.75 MiB，无远程 UI URL redirect、嵌套 iframe 或相对 asset path。CSP connectDomains 为空（Plugin 天气和城市搜索已移到 server），resourceDomains 为空，frameDomains 无需开放。standalone 使用独立构建、不受 MCP resource CSP 约束；仍需实机验证 host metadata 是否提供位置。

## Bridge and pet

adapter 层使用标准 MCP Apps bridge；OpenAIExtensions 添加 OpenAI 特定 metadata 支持。UI 不直接访问 `window.openai`。

- connect 开始：connecting；握手完成：idle。
- UI 发起 `callServerTool`：working；成功 validated result：success；异常或 isError：error。
- success/error 2.4 秒后 idle；新调用取消旧 settle timer。
- host initial result 验证状态并 hydrate weather，不重复请求；manual 设置优先使用其上次 snapshot，显式 Refresh 更新。
- host theme/style variables/safeAreaInsets 来自公开 `getHostContext` 与 context change。
- 顶层单独打开 MCP resource 或握手超时：bridge unavailable，仍显示时间、天气与宠物。

## Portable plugin

根 `plugin.json` 使用 `https://agent-plugins.org/schemas/1.0.0/plugin.schema.json`，OpenAI presentation 放 `extensions.com.openai.interface`。`mcp.json` 使用 portable MCP schema 和 `type: streamable-http`。只填写真实部署 URL；没有 `.app.json`、虚构 registered App ID 或 legacy 双 manifest。

连接 custom remote MCP 时，host 从 endpoint 发现 UI/global metadata；根 plugin manifest 用于未来 portable package 安装，两者并不是同一个安装动作。manifest 存在不代表已安装 Plugin 或每个 host 都支持 sidebar。

## Manual ChatGPT setup

按 [当前官方连接说明](https://developers.openai.com/plugins/deploy/connect-chatgpt)：

1. 先手动部署并通过 MCP Inspector 或 `MCP_URL` verifier 检查公开 HTTPS endpoint。
2. 在 ChatGPT Plugins 点击 plus → **Add custom MCP server**。
3. 名称填 **AULOS Shell**，Connection 填完整 `https://aulos-shell.vercel.app/api/mcp`。本版无用户账户，选择无需认证的方式。用户已确认 remote MCP Plugin 与 global entrypoint 正常。UI 资源 URI 更新后，请 Refresh Plugin 并重新打开 AULOS。
4. 阅读宿主提示，创建为 plugin；查看发现的 tool/resource metadata。
5. 安装／启用后检查 sidebar 的 AULOS Shell；若当前 host 不展示 global entrypoint，可在新对话选择 plugin 并请求打开 AULOS Shell。
6. 点击 **Check connection**，验证 working → success → idle；检查主题、城市搜索、手机布局、底部 composer 与定位拒绝 fallback。
7. metadata 修改后部署，打开 connection 点 Refresh，再在新对话重测。

入口和可用能力受账户／workspace policy、平台与版本影响。这里只提供步骤，不操作用户设置，也没有实测 ChatGPT Web/Mobile。

## Primary sources

- [OpenAI Plugins](https://developers.openai.com/plugins/)
- [MCP server](https://developers.openai.com/plugins/concepts/mcp-server)
- [MCP App UI](https://developers.openai.com/plugins/build/chatgpt-ui)
- [Plugin Extensions](https://developers.openai.com/plugins/build/extensions)
- [OpenAI MCP Extensions repository](https://github.com/openai/mcp-extensions)
- [Plugin packaging](https://developers.openai.com/plugins/build/plugins)
- [Official TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk)
- [Official stateless example](https://github.com/modelcontextprotocol/typescript-sdk/blob/v1.x/src/examples/server/simpleStatelessStreamableHttp.ts)
- [Vercel Node runtime](https://vercel.com/docs/functions/runtimes/node-js)
- [Vercel streaming](https://vercel.com/docs/functions/streaming-functions)
- [Vercel limits](https://vercel.com/docs/functions/limitations)

天气 metadata 与类型依据：[OpenAI reference](https://developers.openai.com/plugins/reference)、[Extensions](https://developers.openai.com/plugins/build/extensions)、[MCP Apps](https://modelcontextprotocol.io/extensions/apps/overview)。截至 2026-10-07，安装的 Extensions 0.1.0 未导出 UserLocation 类型；接收 path 为 handler 第二参数 `_meta["openai/userLocation"]`，各字段均允许缺失，不用于授权。

## Today information (2026-10-07)

共享 UI 保留 `time_home / today_home / calendar_detail / rss_detail`。`src/shared/information.ts` 定义完整 UI 数据；`src/shared/modelContext.ts` 定义严格的轻量页面状态。UI 只在用户点击顶部全局对话 icon 时调用 `updateModelContext`；添加带 `openai/title` 的轻量页面快照附件，不自动发送问题。`HostAdapter.setViewContext` 仅替换本地 snapshot，fingerprint 仅用于去除重复本地写入；切页、刷新、内容、天气值、clock、pet 和 More 均不推送到模型。

`src/host/viewTool.ts` 使用 MCP Apps `App.registerTool` 注册 UI 内的 `aulos.getCurrentView`，初始化声明 `tools` capability。宿主按需通过 `tools/list` 与 `tools/call` discovery/read。工具每次读最新本地状态，不访问 Calendar/RSS/weather 数据、不触发刷新；未初始化或卸载后不返回旧 snapshot。页面已知而 availability 未确定时，仍返回页面身份，省略未确定 status。UI 状态不会复制到 stateless server，也不引入共享跨用户 snapshot。

UI context = on-demand navigation / selection；MCP tool = authoritative data retrieval。现有 server tools 仍只有 `aulos.getShellStatus` 与 `aulos.getInformation`；用户提问后按需返回真实天气、完整有效 90 天 Calendar 或完整 relevant News。工具描述优先采用用户显式附加的页面快照中的 timezone／selection；没有附件时根据明确问题或询问用户，不能猜当前页面。UI tool 仅供支持 discovery 的 host 使用，不是 ChatGPT 附件方案的必要依赖。

Standalone 仍通过 `/api/information` 获取完整 UI 数据。Calendar 解析、安全边界、Signal Feed backend/rules/scoring、weather provider、布局与 pet 不变。当前 News 固定 24h／空来源，无 Apply 控件。刷新仍会调用原 server data tools；其模型可见结果与 composer 展示属于另一条链路，本次不声称消除 host 生成的全部附件。

开发 `/__host?information=1&mobile=1` 的 `await aulosCurrentView()` 实际调用 UI tool；未点击分享时 `aulosContextUpdates()` 应为 0，`aulosPageReads()` 仅在显式读取后增长。`aulosDebugState()` 与这些 synthetic helper 不进入正式部署。UI resource 为 v0.4.0，需要 Refresh Plugin 并重新打开。实机测试见 [手机测试指南](mobile-context-test.md)。真实 ChatGPT UI-tool discovery 与 composer/asdk 行为未由 synthetic host 证明，不添加 host DOM/CSS/composer hack。
