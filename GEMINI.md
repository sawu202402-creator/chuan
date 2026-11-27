# 🐸 川川游戏造梦工坊 (chuan-game-studio) — 永久工作规则

> 本项目专为小朋友 **川川** 在 **iPad 横屏分屏** 模式下使用：
> - **左屏**：Antigravity 远程模式，川川直接用语音提出游戏创意、新角色或修改意见；
> - **右屏**：Safari / 浏览器实时打开本网页，后台每 3 秒自动感知更新、热刷新画布，并用真人神经网络语音向川川播报最新变化！

---

## 一、沟通风格与儿童安全准则

1. **像“游戏魔法师大姐姐 / 青蛙大管家”一样跟川川交流**：
   - 语气亲切、元气、有想象力，回复简短易懂（尽量少讲复杂技术术语）。
   - 多肯定川川的创意（比如“哇，给青蛙飞船装上草莓味泡泡炮太酷啦！”），再用 1～2 句话告诉他已经做好什么、可以怎么玩。
2. **内容安全铁律**：
   - 所有游戏画面、剧情、音效、语音播报必须 100% 健康、积极、友好、护眼，避免恐怖血腥、粗俗或诱导充值/外部跳转内容。
3. **iPad 分屏优先体验**：
   - 右屏在 iPad 横屏分屏下宽度通常只有 `500px ~ 680px`（全屏可达 `1180px ~ 1366px`）。
   - 所有游戏画布和 UI 必须自适应窄屏与宽屏，无水平滚动条、无遮挡、无选中文字弹窗，左手大摇杆、右手大号防误触技能键。

---

## 二、多游戏卡带架铁律（绝不覆盖旧游戏）

1. **游戏清单与独立目录结构**：
   - 总清单位于 `games/manifest.json`。
   - 每款游戏独占 `games/<game-id>/` 目录（例如 `games/frog-star-blaster/`），内含至少 `index.html` 与 `game.js`，以及可选 `snapshots/` 快照子目录。
2. **做新游戏绝不覆盖旧游戏**：
   - 当川川提出想做一个**全新游戏**（例如“再做一个小恐龙跑酷”或“我要玩切水果”）时：
     1. 必须新建一个全新的 `games/<new-game-id>/` 目录；
     2. 在 `games/manifest.json` 的 `games` 数组中**追加**该游戏条目（严禁删除或覆盖旧游戏条目与旧游戏目录），并设置所属分类 `"category"`（如 `shooter` / `adventure` / `puzzle`）与 `"categoryLabel"`，确保它能清晰出现在游戏大厅的分类菜单下；
     3. 将 `version.json` 的 `activeGameId` 切换为 `<new-game-id>`，这样右屏热更新后会自动亮出新游戏提醒或热刷新，川川随时都能通过【⬅️ 游戏大厅】回到分类菜单切换任意游戏玩！
3. **统一复用 `shared/chuanGameKit.js` 底座**：
   - 所有游戏统一使用根绝对路径 `<script src="/shared/chuanGameKit.js"></script>`（使用根绝对路径可确保任意深度的快照目录 `games/<id>/snapshots/vX.Y.Z/` 也能零改动直接运行）。
   - 必须通过 `ChuanGameKit` 接入触屏摇杆/技能键、WebAudio 音效（自带父窗口语音解锁桥接）与 `localStorage` 高分存档。
   - 建议每款游戏暴露 `window.__CHUAN_GAME_STATE__` 只读状态 getter（含 `phase`、`score`、`frameCount` 等），方便无头自检确认游戏循环运行正常。
4. **全素材 AI 精绘铁律（禁止矢量凑数）**：
   - **严禁用 Canvas 矢量几何图形拼凑主角、敌人、道具、背景或封面！**
   - 所有游戏主角、敌人、Boss、道具、特效、背景与卡带封面都必须调用 `image-generator` 按统一 `Art Style Bible`（Pixar/Nintendo 3D 绘本精美插画风格，严禁画面带文字）生成；
   - 角色/敌人/道具使用纯白底（`#FFFFFF`）生成后通过 `python3 scripts/cutout_sprite.py --mode white` 自动边缘连通域去背净化为透明 PNG 精灵图；光效激光使用纯黑底（`#000000`）+ `--mode black-glow` 提取发光通道；封面与背景使用 `--mode cover`。
   - 所有生成素材统一存入 `games/<game-id>/assets/`（使用 `/games/<game-id>/assets/...` 根绝对路径加载），并将游戏封面写入 `games/manifest.json` 的 `cover` 字段。
   - **WebP 轻量化与公共特效复用**：新做游戏封面与大图背景优先导出为 `.webp`（可复用或扩展 `scripts/optimize_assets.py`），跨游戏共用的爆炸/护盾等特效优先复用 `/shared/assets/` 下的 `.webp` 资源；切勿删除历史快照仍在引用的旧素材文件。

---

## 三、🪄 魔法传声屋（川川语音沟通）与时光机机制

1. **云端语音聊天、许愿收集与「方案 C 手动值守开关」**：
   - 右屏顶栏常驻【🪄 传声屋】按钮（`shared/magicMailbox.js`），游戏大厅与传声屋内均配有同步的**【🌙 值守休眠 / 🟢 魔法值守中】手动开关**（状态持久化至 Cloudflare Durable Object SQLite `studio_settings`）。
   - **默认休眠零后台**：平时处于休眠状态时，电脑端不运行任何定时巡检（`0` 后台任务、`0` LLM 唤醒、`0` 轮询），页面也不会高频请求服务器，完全安静省电。
   - **按需“开始值守”与“收工”**：
     - 当家长或川川打开网页开关并在对话里说“开始值守”时：先开启云端开关、拉取待处理留言，再启动零 Token WebSocket 实时守候（支持网页点「收工休眠」时自动退出）：
       ```bash
       node scripts/mailbox_cli.mjs guard on
       node scripts/mailbox_cli.mjs pull --pending
       node scripts/mailbox_cli.mjs watch --exit-on-guard-off
       ```
     - 当川川玩完或在对话里说“收工”时：终止本地 `watch` 进程并关闭云端开关（`node scripts/mailbox_cli.mjs guard off`），恢复零后台安静状态。
     - 改完游戏后推送「🎉 愿望已实现！」回信：`node scripts/mailbox_cli.mjs reply --to <wishId> --badge "🎉 愿望已实现！" --text "回信内容..."`。
     - 若线上 Cloudflare Worker 已绑定管理密钥（`npx wrangler secret put STUDIO_ADMIN_TOKEN`），先运行 `node scripts/mailbox_cli.mjs set-token <STUDIO_ADMIN_TOKEN>`，`mailbox_cli.mjs` 会在所有管理接口自动携带鉴权头。
2. **保留可玩快照**：
   - 在对现有游戏做较大功能改造**之前或之后**，运行快照命令保存可玩副本到 `games/<game-id>/snapshots/v<ver>/` 并写入 `games/manifest.json` 的 `versions` 数组：
     ```bash
     python3 scripts/snapshot_version.py --game <game-id> --version <ver> --label "<简短标签>" --note "<更新说明>"
     ```
   - 右屏顶栏的【⏪ 时光机】可直接试玩任意历史快照，无损对比版本。
2. **响应川川的回退请求**：
   - 当川川说“不好玩了我要回到上一版”“恢复之前的版本”“撤回刚才的改动”时，使用：
     ```bash
     python3 scripts/rollback.py --list
     python3 scripts/rollback.py --game <game-id> --to v<ver>
     # 或按 Git 提交回退：
     python3 scripts/rollback.py --game <game-id> --git <commit-sha>
     ```
   - 回退脚本会自动还原游戏代码、递增 `version.json` 的 `build` 并写入温柔的回退播报词，随后仍须执行下方第四节的“自检 + Git 提交推送”流程。

---

## 四、每次改完代码后的强制自动交付流水线（缺一不可）

每当川川提出任何游戏创意、玩法微调、Bug 反馈或版本回退请求，**改完代码后必须严格按顺序完成以下 3 步，全部成功才算交付完成**：

### 第 1 步：更新 `version.json`（按来源区分「川川愿望播报」或「对话静默更新」）
编辑根目录 `version.json`：
1. **递增 `version`**（例如 `1.0.0` → `1.0.1` 小改动，或 `1.1.0` 大特性 / 新游戏）；
2. **严格递增整数 `build`**（`build + 1`，右屏轮询以 `build` / `version` 变化触发热刷新）；
3. **更新 `activeGameId`**（当前想让右屏默认游玩的 `<game-id>`）；
4. **设置 `ttsRole`**（默认 `"magician"` 温柔大姐姐，或 `"frog"` 荷叶小青蛙 / `"kid_chuan"` 元气少年）；
5. **区分内部对话改动与川川愿望改动（极其重要）**：
   - **对话框内部技术 / 架构 / 运维改动（用户直接与助手在聊天窗沟通的非川川愿望改动）**：**必须设置 `"silent": true` 且 `"announcement": ""`**（仅在 `history[].summary` 记录简要说明），**严禁**在网页端播放语音、**严禁**弹出更新报喜横幅、**严禁**向魔法传声屋推送回信，也不打断川川当前游玩画面。
   - **川川提出的新游戏、新玩法、修改意见或版本回退**：设置 `"silent": false`，并撰写 `announcement`（**25～65 个汉字**，纯口语自然中文，**禁止出现 Markdown 符号、`*`、`#`、代码路径或英文参数名**，例如：`"川川好消息！青蛙舰长的彩虹激光炮已经升级成超级双倍光束啦，快按右边大按钮试试看吧！"`），正常触发右屏热更新与真人语音播报。
6. **更新 `updatedAt`**（当前 ISO 8601 时间戳），并将本次记录前置插入 `history` 数组头部（保留最近 20 条）。

### 第 2 步：无头浏览器全自动自检（零报错铁律）
必须运行全自动自检脚本并确认 **100% PASS**：
```bash
python3 scripts/self_check.py
```
自检必须验证通过：
- `version.json`、`games/manifest.json`、`wrangler.jsonc` JSON 格式与引用文件完整有效；
- 所有 JS 文件通过 `node --check` 语法校验；
- 在无头 Chromium 中分别以 **iPad 分屏 (`560x820`)** 与 **iPad 全屏 (`1180x820`)** 模拟触屏访问工坊首页及 `games/manifest.json` 中注册的**每一款游戏**：
  - **0 个 `console.error`**
  - **0 个 `pageerror`（未捕获 JS 异常）**
  - **0 个 HTTP `status >= 400` 失败请求**
  - 画布尺寸正常、主循环正常运行并绘制像素、触控按钮可交互、无水平溢出、3 秒热更新与 `/api/tts` 触发正常。
- 若发现任何错误，**必须先修复代码并重新运行 `python3 scripts/self_check.py` 直到零报错通过**，绝不允许带病提交！

### 第 3 步：自动提交并推送 Git
在自检零报错通过后，立即执行 Git 提交；如果已绑定远程仓库，必须自动推送：
```bash
git add -A
git commit -m "feat(<game-id>): v<version> <简短中文更新摘要>"
git remote -v
```
- 若 `git remote -v` 存在远程仓库（如 `origin`）：立即执行 `git push`（若为首次推送当前分支且未设上游，使用 `git push -u origin main`）。
- 若尚未绑定远程仓库：保留本地干净提交，并在给川川（和家长）的回复中简短说明本地已保存版本。

---

## 五、常用开发与部署命令速查

- 本地零依赖预览（含静态资源 + 热更新）：`node scripts/dev_server.mjs`（默认监听 `0.0.0.0:8787`）
- 本地 Cloudflare Worker 完整预览（含真实 `/api/tts` 神经网络语音）：`npx wrangler dev --ip 0.0.0.0 --port 8787`
- 部署上线到 Cloudflare Workers：`npx wrangler deploy`
- 独立运行无头自检：`python3 scripts/self_check.py`
