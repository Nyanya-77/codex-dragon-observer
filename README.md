# Codex 龙娘视察窗（codex-dragon-observer）

一款可视化展示 Codex 剩余额度、上下文和 Token 用量的桌面插件。

解压后直接用浏览器打开 **[preview.html](preview.html)**，点底部的「同屏对比」。切换动作和瞳色时，五个版本会同步变化。点一张立绘回到视察窗。预览文件完全离线，使用示例数据，偏好和正式版各自保存。

![五种形象](docs/versions.png)

从左到右依次是白紫立领、黑色立领、龙翼半身、侧脸、初版正脸。第一行是经典紫瞳，第二行是粉金异瞳。默认的白紫立领版沿用了黑色立领版的头部，只有下巴附近和领口换成白紫配色及菱形胸饰。初版正脸的第二套同时保留了粉色发梢和玫瑰金首饰。

![五种动作](docs/frames.png)

动作依次为待机呼吸、思考吃米、等待确认、戳一戳和完成露齿笑。每版均有两套五帧 WebP，合计 50 张 360 × 360 透明图。

## 安装到本机 Codex

这是本地 Codex 插件和一个独立置顶的 Electron 挂件。它贴在桌面工作区边角，不会修改客户端文件或开启远程调试。切到其他应用时，挂件也会留在桌面。需要本机图形桌面、Node.js 22.12 或更高版本、npm 和支持 `codex plugin add` 的新版 [Codex CLI](https://developers.openai.com/codex/cli/)。只在远端运行 Codex 的设备无法读取另一台电脑的会话。

1. 将整个文件夹解压到固定位置，保留 `.agents`、`.codex-plugin` 两个隐藏目录。首次安装需要联网下载 Electron。Windows 可双击 `install.cmd`，macOS 可运行 `install.command`，或在该目录的终端中执行以下命令。
   ```sh
   node setup.cjs
   ```
2. 安装程序通过官方 CLI 添加本地市场 `dragon-glass` 和插件 `dragon-observer@dragon-glass`，随后打开窗口。重启本机 Codex 或新建会话。在交互式 Codex CLI 中输入 `/hooks`，审阅本插件的事件钩子并按需信任。没有信任时，插件仍可读取已落盘的会话统计，权限提醒和自动启动可能不可用。
3. 之后可通过 `start.cmd`、`start.command` 或下方命令启动。也可在支持本地插件的 Codex 中调用 `$dragon-observer 打开龙娘视察窗`。要随本机新会话启动，在挂件设置中勾选对应选项，需已信任 SessionStart。
   ```sh
   node plugins/dragon-observer/lib/launch.cjs --panel
   ```

Mac 上如无法双击脚本，在终端进入解压目录后运行 `node setup.cjs` 即可。Linux 需要系统支持 Electron 的正常沙箱及透明桌面窗口，部分 Wayland 窗口管理器可能限制置顶或定位。安装过程不会替你信任任何钩子。

## 使用

- **切换形象**　右键挂件，点右上角滑杆图标。任选一版和瞳色，点下方动作缩略图可预览 3 秒。右上角减号收起到实际大小。设置还可调整透明度、大小、气泡、音量、提醒、主题和四角停靠。
- **戳一戳**　左键看用量，再点气泡看台词，再点收起。1 秒内连戳三下触发露齿笑。拖动挂件后会自动吸附到最近的角，停靠在左侧时镜像。可在设置中开启挂件下方的紧凑统计条。
- **会话详情**　自动跟随时优先展示待确认会话，其次是工作中的会话，同一优先级内按最近更新时间排序。可手动选择列表中的会话，查看输入、缓存输入、输出、推理输出、工具调用等。选择「自动跟随」可取消固定。刷新按钮重新发现会话。
- **提醒**　挂件模式下等待确认时会显示 4 秒提示，回合完成时显示 10 秒播报。所有审批都要回到 Codex 处理。已展开的面板直接更新状态。
- **个性化**　自定义动作按形象和瞳色分别保存。自定义戳戳音效全局生效，点击内置声音可恢复。自定义台词支持 `{model}`、`{tokens}`、`{ctx_pct}`、`{ctx_used}`、`{ctx_max}`、`{quota_5h}`、`{quota_week}`。可从设置底部或托盘退出。

![示例界面](docs/overview.png)

## 数据范围与隐私

- 从 `$CODEX_HOME/sessions` 发现最近修改的 16 份 rollout JSONL，过滤已标记的子代理。每 5 秒扫描文件列表，每秒增量读取。默认主目录为 `~/.codex`。只使用本机可见的记录，不能据此判断当前屏幕上正在看的标签页。
- 模型、累计 Token、缓存命中比例和上下文跟随所选会话。短期和长期额度分别取自最近扫描到的主会话中各自最新的有效记录，切换会话时共享。额度记录时间显示两者中较新的时间。上下文按最近一次 `last_token_usage.total_tokens / model_context_window` 计算，可能与客户端的有效窗口算法不同。缓存和推理已经分别包含在输入和输出中。速度按本轮累计输出增量除以经过时间估算，额度变化也可能受并发会话影响。记录缺失或窗口过期时显示「—」。不读取登录凭据，不查询在线账单，不填入模拟值。
- 钩子只在本机保存会话 ID、项目末级目录名、模型、状态和时间。不会保存提示词或工具输入，也不会批准、拒绝或修改命令。日志格式和事件覆盖随 Codex 版本而异，缺少对应事件时可能无法及时显示等待、取消或结束。连续 30 分钟没有新记录时状态回到待机。
- 插件自身不上传会话。运行时、事件和界面偏好分别位于 `$CODEX_HOME/dragon-observer/{runtime,signals,desktop}`。对话内主动查询用量时，技能会将当前会话的统计摘要返回给 Codex。
- 相比上游，统计条随桌面挂件显示。Codex 未提供上游 Antigravity 的输入框插槽和服务端 System / Tools / Chat 分桶，本版展示本机会话统计与高频工具。没有对应的服务端数据时不推算这些分桶。

## 诊断与卸载

```sh
codex plugin list --json
node plugins/dragon-observer/lib/report.cjs
node setup.cjs --uninstall
```

若看不到数据，请确认启动挂件和运行 Codex 使用相同的系统账户与 CODEX_HOME，并在本机完成一个回合。先退出挂件再卸载，脚本只移除本插件与它的本地市场。个人设置和运行时会保留，确认不再需要时可以自行删除上述 dragon-observer 目录。移动解压目录前请先卸载，再从新位置安装。

## 开发与来源

- `npm test` 使用 Node 自带测试器。开发时运行 `npm ci` 和 `npm start`。用 `node scripts/preview.cjs` 重新生成独立预览。正式版不依赖预览文件。
- 适配自 [bericeone/antigravity-observer-liquid-glass](https://github.com/bericeone/antigravity-observer-liquid-glass) 的 `697912b` 版本。保留了 MIT 许可、玻璃折射算法、角色动画关键帧和部分离线音效。上游为 [yunjuanyunshu114-byte/antigravity-observer](https://github.com/yunjuanyunshu114-byte/antigravity-observer)。
- 形象以原项目的头身比例和表情为基础，参考 [GPT-Niang](https://github.com/T7moris/GPT-Niang)、[GPT Dragon Girl](https://github.com/ycwycw2020/GPT_Dragon_girl_transformation) 的白发紫瞳与龙角设定，以及用户提供的服装截图重新绘制。包中没有包含该截图。
- [Codex 插件文档](https://developers.openai.com/codex/plugins/build) · [Hooks 文档](https://developers.openai.com/codex/hooks) · [MIT 许可](LICENSE)
