# 真实 ChatGPT 手机测试

此版本 UI resource：`ui://aulos-shell/v0.3.1/home.html`。目的有两个：验证 AULOS 不再主动发送页面 context；验证 ChatGPT 是否允许模型按需调用挂载 UI 的工具。后者仍是宿主兼容性实验。工具不可用时，应结合 [bridge 诊断](bridge-diagnostics.md) 定位声明、发现和模型暴露环节。

## 准备

1. 等待 Git push 触发的 Vercel deployment 显示 Ready。使用现有 AULOS MCP connection，不添加 synthetic `/__host`。
2. 在 ChatGPT 的插件管理中对 AULOS 执行 Refresh Plugin；若手机没有刷新入口，可在同账号的网页端完成。
3. 关闭旧 AULOS 界面，开启新对话，再从现有入口打开 AULOS。不要沿用旧对话里的日程或页面答案。
4. Today/详情底部应显示 `AI reads this view on request`，不再出现 `View shared with AI`。看到旧文字说明旧 UI 仍被缓存，应先重新打开／刷新插件。

## 先测试没有提问时

1. 留在 Time，等待超过一分钟，确认 clock、pet、weather 正常显示。
2. 切换 Today → Calendar → Back → News → Time，不发送任何消息。
3. 在 Calendar／News 点击 More，再分别 Refresh；天气页也 Refresh 一次。
4. 观察 composer 的附件／`asdk_app_*`：记录是否出现、是否仅切页就出现、是否仅数据 Refresh 后出现、是否打开应用时就一直存在。可先手动移除已有附件再观察是否重新添加。

预期：AULOS 发出的 `ui/update-model-context` 为零。此事实已由本地协议测试验证；实机 composer 是否仍生成附件，由宿主决定。Refresh 仍使用 server data tools，其结果可能影响宿主会话展示；不能把所有附件都归因于页面 context。

## 再测试按需读取当前页

1. 打开 Calendar，发送：

   > 请调用当前打开的 AULOS UI 提供的 aulos.getCurrentView，告诉我现在的 view 和 timezone。若该工具不可用，请明确说明，不要从历史对话猜测，也不要先读取日程数据。

   成功时应有页面工具调用，返回 `calendar_detail`、`Calendar` 和手机实际 timezone；结果不包含事件标题或 events。

2. 切到 News，使用同样的问题，要求返回 view 和 selection。应重新调用页面工具，返回 `rss_detail`、`newsHours: 24`、`newsSource: ""`，不能沿用 Calendar 的旧结果。工具在宿主中可能显示带前缀的名称，关注末尾 `getCurrentView`。
3. 在 News 发送：

   > 请读取 AULOS 当前页面选择，再按这个选择获取新闻，给我三条值得看的内容。

   宿主支持时，预期先调用 UI 页面工具，再调用 `aulos.getInformation(module="news", hours=24, source="")` 获取数据。

4. 在 Calendar 发送：

   > 请按 AULOS 当前页的 timezone 查询我本周的安排。

   预期先读取当前页，再调用 `aulos.getInformation(module="calendar", timeZone=...)`；日期范围由模型在完整有效 90 天集合中判断。

5. 在 Time 问天气。真实天气应来自 `aulos.getShellStatus`，页面工具本身不返回温度或坐标。

## 判定与记录

- **UI tool 可用**：能看到实际调用，切页后的返回值正确且新鲜。仅回答正确但没有工具调用证据，不足以证明成功。
- **UI tool 不可用**：模型明确说无法发现／调用 `getCurrentView`。这只说明本次对话没有可用入口；需结合 bridge 证据检查 UI 初始化、工具发现、模型暴露和生命周期，不能直接判定整个手机 host 不支持。不要改为主动 context 推送或 DOM hack。仍可明确说“查询 Calendar／News”来使用原有数据 tools。
- **没有 App 打开时**：模型不能声称已读取当前页。若旧工具残留，实际调用应失败，不返回旧页面。
- **附件仍出现**：记录手机系统、ChatGPT 版本、测试页面、具体操作、是否已经提问以及工具调用截图。区分打开应用、切页、Refresh、模型调用四种情况，按 host-side behavior 记录。

此测试不要求关闭任何正常的数据功能，也不要求在手机打开本机 `127.0.0.1` 地址。
