# 真实 ChatGPT 手机测试

当前 UI resource：`ui://aulos-shell/v0.4.0/home.html`。全局对话 icon 在四种 MCP view 中可用，只有点击才附加页面 context。Standalone 不显示此 icon。

## 准备

1. 等待 Git-based Vercel deployment Ready，对 AULOS 执行 Refresh Plugin，关闭旧 UI，再重新打开；无需访问本机 localhost。
2. 顶部应出现对话气泡加箭头 icon，Today/详情提示为 `Use the chat icon to ask about this page`。旧提示表示仍加载旧版本。
3. 手机用正常竖屏检查 icon 可点击且不遮挡导航；需要桌面辅助时使用同账号 Web。

## 不点击 icon 时

打开 Time，等待超过一分钟，再依次切 Today、Calendar、Back、News、Time；点击 Previous / Next 和 Refresh。AULOS 不主动调用 `ui/update-model-context`。如果出现附件，区分打开应用、server data tool 刷新和页面分享；不要直接认为所有附件都由 context 引起。

## 点击后

1. 在 Calendar 点击对话 icon。预期短暂显示勾选和 `Page context added`；聊天框中出现一个可移除附件，标题应为 `AULOS · Calendar`。按钮不自动发送问题，也不获取日程。
2. 手动发送：“请根据刚附加的 AULOS 页面背景，告诉我 view 和 timezone；不要读取日程。”应识别 `calendar_detail` 与点击时的浏览器 timezone。
3. 切到 News，不点击 icon。此前附件不会自动变成 News。点击 icon 后，同一 UI 实例的 context 替换为 `AULOS · News`，包含 `rss_detail`、`newsHours: 24`、`newsSource: ""`，不含文章。
4. 手动发送：“按刚附加的页面筛选条件获取新闻。”预期按需调用 `aulos.getInformation(module="news", hours=24, source="")`。Calendar 问题按附件 timezone 调用 calendar；天气按需调用 `aulos.getShellStatus`。
5. Today 和 Time 分别验证 `AULOS · Today`、`AULOS · Time`。附件是点击时的快照，Time 不包含 HH:mm、温度或坐标。
6. 移除附件，再点击相同页面 icon，确认能重新附加。分页、时钟、pet、天气数值、后台数据变化均不重新附加。
7. 分享失败时应显示 `Could not add · retry` 并可重试，不显示成功；其他 UI 数据功能保持可用。

## 记录范围

官方支持 content block 的 `_meta["openai/title"]`，但实际手机标签截断或附件外观由 host 控制。记录手机系统、ChatGPT 版本、是否出现附件、实际标签及是否由明确点击触发。桌面/synthetic 测试不能替代手机实测，不添加 DOM/CSS/composer hack。

UI 内 `aulos.getCurrentView` 保留用于支持 discovery 的 host，但本方案不依赖它；2026-10-07 Web 诊断未观察到 host 请求 UI tools/list。临时诊断 helper 现仅在开发构建提供，详见 [历史诊断记录](bridge-diagnostics.md)。
