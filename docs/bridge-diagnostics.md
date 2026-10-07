# AULOS UI 工具发现诊断

历史记录：2026-10-07 v0.3.1 的真实 ChatGPT Web 成功初始化且声明 tools，但打开及明确提问后均未观察到 UI `tools/list`/`tools/call`。这限定于该次 Web 测试。v0.4.0 使用用户点击附件方案，临时 transport 诊断与 helper 已限制在开发构建，正式线上 UI 不再提供 `aulosBridgeDiagnostics()`。

临时诊断资源：`ui://aulos-shell/v0.3.1/home.html`。只观察 AULOS 自己的 SDK transport，不查询 ChatGPT 内部状态、不修改 composer，也不调用 `ui/update-model-context`。

## 获取证据

1. 将这个版本发布到待测试的 MCP endpoint，Refresh Plugin，关闭旧 AULOS，再重新打开。仅运行本地测试不会替换线上 ChatGPT 的 UI。
2. 桌面 Chrome DevTools Console 选择 **AULOS 内层 iframe**（标题 AULOS Shell），不要选择 ChatGPT 顶层或 sandbox proxy。
3. 执行 `JSON.stringify(aulosBridgeDiagnostics(), null, 2)`。此 helper 只读，不发协议请求。也可筛选 Console 的 `[AULOS bridge]` 日志。
4. 在应用保持打开时，手动发送问题：“请调用 aulos.getCurrentView 告诉我当前 view 和 timezone；不可用则明确说明，不要猜测或读取日程。”
5. 再获取一次诊断结果，比较是否出现 `tools/call`。切换 Calendar / News 后重复；本次诊断不自动发送聊天消息。

记录按 sequence 排序，包含方向、method、phase，以及 tools capability、host capability 名称、页面工具名和 visibility。`tools/call` response 的 `failed` 区分协议错误或 tool `isError`。输出不包含参数、返回业务数据、view 值、地点、坐标、日程、文章、原始错误文本或请求 ID。每个实例最多保留 100 条，关闭页面即失效；不要把此 helper 与开发专用完整数据的 `aulosDebugState()` 混淆。

## 判读

| 证据                                                                                | 结论与下一步                                                                                                               |
| ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `ui/initialize` request 的 `providesTools: true`                                    | UI 声明工具能力。response 及 `ui/notifications/initialized` 表示握手推进；不能据此确认模型已获得工具。                     |
| 没有 host-to-app `tools/list`                                                       | 在当前捕获窗口内未观察到 host 的页面工具发现请求；检查是否新开了正确资源、等待初始化完成，不能仅据此断言所有 host 不支持。 |
| `tools/list` response 包含 `aulos.getCurrentView` 和 `visibility: ["model", "app"]` | AULOS 已向 host 返回可供模型使用的 descriptor；仍不能证明 host 已把它加入模型列表。                                        |
| descriptor 正确返回，模型仍报告无入口                                               | 重点排查 host 的模型暴露、会话生命周期或权限；模型口头回答不能替代协议证据。                                               |
| host-to-app `tools/call` 包含页面工具名                                             | 调用到达当前 UI；是否由模型发起还要结合对话中的工具调用记录，synthetic host 的人工调用不算模型调用。                       |
| 对应 response 的 `failed: true`                                                     | 调用已到达但失败，应检查 UI 是否有当前状态；诊断不保留错误正文。                                                           |

host capability 名称不等于模型工具暴露承诺。服务端 `tools/list` 仍只有两个原有数据工具，页面工具通过 UI→host 连接发现。

## 手机

iOS/Android 可继续做 [手机测试](mobile-context-test.md)，但手机截图本身无法提供 bridge 握手证据。先在同账号桌面 Web 捕获上述日志；手机若可使用浏览器远程调试，也需选择实际 AULOS frame。桌面结果不能冒充手机 host 的结果。

临时诊断完成后移除 transport wrapper 和 helper。它没有增加 UI 控件或改变页面布局。线上旧版本没有 helper 时，不表示工具能力缺失，只表示尚未加载诊断版本。
