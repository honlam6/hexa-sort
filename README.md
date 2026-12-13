<div align="center">

<img src="./assets/og-cover.png" alt="Hexa Sort Banner" width="100%" />

# ⬡ Hexa Sort · 六边形消除（边玩边记词）

**零广告、零构建、原生 ES Modules + PWA 2.5D 六边形堆叠消除网页游戏**  
麻将清脆碰撞音效 · 满盘智能救场 · 每日挑战 · 可配置四六级 / 考研 / 自定义单词学习小测

`MIT License` · `Zero-Build ESM` · `PWA Offline` · `CET-4 / CET-6 / 雅思词汇真经 / 考研 / 自定义词库`

[🎮 GitHub Pages 在线试玩](https://honlam6.github.io/hexa-sort/) · [🌐 自建服务器 HTTPS 版](https://111.91.30.23/hexa/)

</div>

## 在线游玩

| 环境 | 地址 | 说明 |
| --- | --- | --- |
| GitHub Pages | <https://honlam6.github.io/hexa-sort/> | 推送到 `main` 后由 GitHub Actions 自动发布 |
| 自有服务器 | <https://111.91.30.23/hexa/> | Caddy 复用现有 443 端口按路径分发，Let's Encrypt 证书自动续期 |

两处均由同一条工作流 `.github/workflows/deploy.yml` 在 `main` 分支更新后自动同步：`sw.js` 的缓存版本号会被替换成提交短 SHA，因此 PWA 不会停留在旧版本。

## 核心特性

### 1. 丝滑 2.5D 堆叠消除体验
- **零广告纯享**：锁定格达到指定消除数自动爆裂解锁，无激励视频、无弹窗广告。
- **离屏缓存 60fps 渲染**：2.5D 立体六边形筹码采用离屏 Canvas 缓存与弧线飞叠动效，三连同色优先收拢、单色满 10 片自动整组爆裂连消。
- **多套 Web Audio 合成音效**：默认**麻将清脆碰撞风**，支持一键切换木质马林巴、清透水滴风与纯静音，无需加载外部音频文件。
- **定制视觉资源**：内置星云六边形氛围背景、4 套高光立体道具图标与胜利/救场/单词学习/重来专属弹窗插画。
- **波浪难度与移动端手感**：16 种棋盘造型 + 10 关一循环波浪难度曲线，棋盘上限严格控制在移动端舒适触控范围内，残局空位紧缺时托盘智能防纯运气死局。

### 2. 满盘救场与撤销系统
- **严格状态机与统一终局评估**：每次落子、连锁消除、道具操作或读档都会触发统一局面校验，杜绝满盘卡死。
- **满盘抢救弹窗**：所有空位占满但仍有**锤子、交换或撤销**可用时，主动弹出救场提示；无路可走时清晰进入结算并支持重玩或选关。

### 3. 边玩边记单词模式
- **默认友好配置**：默认开启，使用 **CET-4 大学英语四级（363 词）**，每 **15 分钟**轻松复习 **3 个词**。
- **轻松记忆不卡人**：默认关闭严格模式，答错会直接展示正确释义并收入**错题本**（后续优先抽测复习）；完成一轮还会赠送随机道具或撤销次数。
- **全项可自定义**：在左上角 ⚙️ 设置面板中可随时开关、调整触发间隔（1–180 分钟）、调整每次词数（1–10 词）、切换 **CET-4（5,999 词）/ CET-6（3,405 词）/ 雅思词汇真经（1,769 词）/ 考研核心（2,600 词）**（全部带词性标注 + 同词性智能干扰项），或直接导入自定义词库。

### 4. 更多实用功能
- **每日挑战**：基于当天日期确定性种子生成全服统一棋盘，每天一局新鲜挑战。
- **色弱图案辅助**：可在设置中为 8 种筹码颜色叠加高辨识度几何符号。
- **本地战绩与存档导入导出**：自动记录通关数、累计消除、最高连消与单词正确率，支持一键复制存档码跨设备恢复。
- **离线 PWA + 热更新**：支持手机端「添加到主屏幕」全屏游玩，发布新版后自动弹出「发现新版本 · 立即刷新」横幅。

## 快速启动与部署

本项目采用**纯原生 ES Modules**，不需要 Node.js、Webpack 或任何打包步骤，直接放入任意静态服务器即可运行。

### 方式一：本地预览
由于浏览器安全策略禁止在 `file://` 协议下加载 ES Modules，请通过本地 HTTP 服务打开：

```bash
python3 -m http.server 8080
```

打开浏览器访问：
- 游戏页面：`http://localhost:8080/`
- 核心逻辑自动化测试：`http://localhost:8080/tests/core.test.html`
- 开发者调试模式（无限道具 / 秒过关）：`http://localhost:8080/?debug=1`（仅在 `localhost` 或带 `?debug=1` 参数时生效）

### 方式二：GitHub Pages（已配置 · 自动部署）
仓库已启用 **GitHub Actions** 作为 Pages 发布源，无需手动操作：

1. 推送到 `main` 分支（或手动触发 **Actions → Deploy Hexa Sort → Run workflow**）。
2. 工作流构建 `dist/` 并发布，约 1 分钟后生效。
3. 线上地址：<https://honlam6.github.io/hexa-sort/>

若要在自己的 fork 上启用：**Settings → Pages → Build and deployment → Source 选择 GitHub Actions**。

### 方式三：自有服务器 / Nginx / Caddy（已配置 · 自动同步）
本项目已部署在自有服务器上，复用现有 Caddy 的 443 端口，按路径分发，**无需开放任何新端口**：

- 访问地址：<https://111.91.30.23/hexa/>
- 站点根目录：`/var/www/hexa`（属主 `hexa-deploy`，SSH 部署账号）
- Caddy 片段（`/etc/caddy/Caddyfile` 中 `https://111.91.30.23:443` 站点内）：
  ```caddyfile
  redir /hexa /hexa/ 301
  @hexa path /hexa/*
  handle @hexa {
      uri strip_prefix /hexa
      root * /var/www/hexa
      file_server
  }
  ```
- TLS：Caddy 通过 ACME `shortlived` profile 为公网 IP 自动申请并续期 Let's Encrypt 证书。
- 推送同步：工作流 `deploy-server` 任务用 `rsync` over SSH 把 `dist/` 同步到 `/var/www/hexa`，所需仓库 Secret 为 `SERVER_SSH_KEY`（服务器上 `hexa-deploy` 用户的私钥）。

手动部署到任意静态服务器的命令：

```bash
rsync -az --delete -e ssh ./ user@server:/var/www/hexa/
```

## 自定义词库格式

在游戏内点击 **⚙️ 设置 → 词库选择 → 自定义词库**，支持以下两种格式粘贴导入（至少 4 个词）：

1. **文本逐行格式**（支持 `|`、Tab、` - ` 或逗号分隔）：
```text
resilient|有弹性的，适应力强的
pragmatic|务实的，实用主义的
serendipity|意外发现珍奇事物的运气
ephemeral|短暂的，转瞬即逝的
```

2. **JSON 数组格式**：
```json
[
  ["resilient", "有弹性的，适应力强的"],
  ["pragmatic", "务实的，实用主义的"]
]
```

## 目录结构

```text
.
├── index.html                  # 统一入口（含 PWA & Open Graph 元信息）
├── hexa-sort.html              # 旧路径兼容自动跳转页
├── styles.css                  # 响应式界面、毛玻璃与动效样式
├── manifest.json               # PWA 应用清单
├── sw.js                       # Service Worker 离线缓存与热更新
├── assets/                     # 游戏内自定义矢量图标、星云背景、弹窗插画与宣传横幅
│   ├── bg-nebula.svg
│   ├── github-banner.svg
│   ├── icons/                  # 撤销 / 锤子 / 交换 / 刷新高清道具图标
│   └── art/                    # 胜利 / 救场 / 单词学习 / 重来弹窗插画
├── data/wordbanks/             # 独立按需加载词库（CET-4 / CET-6 / 雅思真经 / 考研）
│   ├── manifest.json
│   ├── cet4.json
│   ├── cet6.json
│   └── kaoyan.json
├── src/
│   ├── main.js                 # 状态机主控制器、手势拖拽与动画调度
│   ├── core/                   # 纯函数引擎（坐标、关卡导演、合并判负、撤销）
│   ├── render/renderer.js      # 2.5D Canvas 渲染与离屏精灵缓存
│   ├── audio/soundEngine.js    # Web Audio 麻将/马林巴/水滴合成音效
│   ├── quiz/                   # 词库懒加载器与防沉迷答题引擎
│   ├── storage/store.js        # 版本化本地存档、旧版迁移与导入导出
│   └── ui/settingsModal.js     # 设置、词库、错题本与备份界面绑定
└── tests/
    └── core.test.html          # 浏览器端核心模块自动化测试页
```

## 参与贡献

欢迎提交 Issue 或 Pull Request！无论是补充新词库、设计新的六边形棋盘造型，还是优化动画与手感，都可以参考 [CONTRIBUTING.md](./CONTRIBUTING.md)。

## 开源协议

本项目基于 [MIT License](./LICENSE) 开源，你可以自由使用、修改、自托管和二次创作。
