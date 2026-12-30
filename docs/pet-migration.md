# Pet migration

以下记录适用于早期 GPT White 版本。AULOS 九姿态版本的公开资源目录和 MCP 构建均不再包含私人角色。原角色保留于仓库外的私人素材库。

2026-10-06，只读调查 `harness-pet`；未修改参考项目。

## Investigated

`src/renderer/character-registry.ts`、`main.ts`、`styles.css`、`src/shared/characters.ts` 和 README。Chibi registry 包含 deepseek-blue、claude-orange、gpt-white；Kanban 固定 qwen-purple。Chibi 使用透明姿态 PNG，不是连续帧动画 atlas；walk 用整数 frame 的 `% 2` 在 walk-1 / walk-2 之间切换。canvas 在状态变化时 clear + draw，并使用共享画布／脚底 anchor 避免跳动。Kanban 使用静态表情差分。

Windows 专用部分包括 Electron main/preload、IPC、透明置顶窗口、鼠标穿透、拖窗、Tray、global shortcut、屏幕 workArea、Harness worker/session 和本机 provider。全部排除；原 canvas 的像素 alpha 命中检测是桌面穿透所需，Web 不需要。

## Reused

从 `assets/characters/gpt-white/sprites/` 原样复制以下资源到 `public/pet/`；尺寸均为 **637 × 393**，共享 foot anchor **335, 378**。没有裁切、修改或重新生成资源。复用的是姿态映射和共享画布对齐理念，Web renderer 是新写的 `<img>` + CSS。

| AULOS state | Original pose | Visual behavior             |
| ----------- | ------------- | --------------------------- |
| idle        | idle.png      | 6 秒轻微呼吸                |
| connecting  | greet.png     | 一次轻微摆动                |
| working     | think.png     | 克制呼吸，表示本 App 请求   |
| success     | happy.png     | 两次轻跳，2.4 秒后 idle     |
| error       | think.png     | 轻微疑惑摆动，2.4 秒后 idle |

原 Chibi 本来就将 error 映射到 think；没有独立 error 姿态，因此没有声称这里是原生 error 动画。状态机没有帧率循环，没有导入 walk/sleep/back 或 Codex pet atlas 输出。

| File      | SHA-256                                                          |
| --------- | ---------------------------------------------------------------- |
| idle.png  | 1674F269D63E09B45303F1794969067BEFAFD406D697A5AC15EBDDE667A59B2A |
| greet.png | 87C401CE4CE53634E079B1A85B602B411197FC13DB1F54DBA9D894F95B371E5B |
| think.png | B5AFCABA8AC53491CB73FDEB099B461B7B12997F5F7C24E41128C3F693FE03E2 |
| happy.png | 203D8C5043D255A024E119AFE9C8714AB3286D60096AA42663BDB0A0262B945B |

未复制 `.git`、node_modules、secret、persona、Harness 配置、原始九宫格或整个 manifest。只保留上面的必要画布／anchor 元数据。

## Attribution and scope

原 README 列明画师 [ZipZipPipe](https://space.bilibili.com/4168597)、[这个刀子真甜](https://space.bilibili.com/23315338)，没有记录各角色与画师的逐一关系。角色形象与美术权利属于对应权利人；本项目不推断、转让或重新许可。

迁移用于用户明确要求的个人非商业实验，private repo。保留原项目个人学习、研究、非商业使用范围；不将角色资源用于商业销售、营销、模型训练或独立资源分发。更广的再发布／公开使用需另行确认授权，private GitHub 不代表未来公开站点的素材许可已经确定。
