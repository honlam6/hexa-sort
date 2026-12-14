# 参与贡献 · Contributing

感谢你对 **Hexa Sort · 六边形消除** 感兴趣！欢迎通过 Issue 或 Pull Request 一起完善这个项目。

## 你可以贡献什么？

1. **新增内置词库**
   - 在 `data/wordbanks/` 下新增 JSON 文件（格式：`{ "id": "...", "name": "...", "shortName": "...", "words": [["word", "中文释义"], ...] }`），确保无重复词条、释义简洁清晰。
   - 释义统一写成 `词性. 中文释义`（如 `v. 放弃，遗弃` / `adj. 丰富的`），游戏会渲染词性徽标，并优先抽取同词性干扰项；没有词性也能运行，但出题质量会下降。
   - 在 `data/wordbanks/manifest.json` 中注册词库元信息与**精确词数**（设置面板直接展示该数字）。
   - 词库按需懒加载：只有默认词库需要进 `sw.js` 的 `PRECACHE_ASSETS`，其余保持按需请求即可。
2. **新增棋盘造型**
   - 在 `src/core/levelDirector.js` 的 `BOARD_SHAPES` 中添加新的轴坐标棋盘，建议单盘总格数不超过 39 格，以保证手机端触控体验。
   - 难度参数需与棋盘容量自洽：颜色上限、锁定格（≤22%）、开局空位（≥7）都会被小棋盘进一步收紧，避免无解死局。
3. **修复 Bug 或优化动效 / 音效**
   - 保持零外部依赖与零构建（纯原生 ES Modules），确保任意静态服务器开箱即用。
   - 涉及弹窗 / 下拉 / 音频的改动请在 iOS Safari 真机或手机视口回归：隐藏控件必须 `visibility: hidden`（否则会接管触摸）、音频需在用户手势内解锁媒体通道、`navigator.vibrate` 在 iPhone 上不存在。

## 提交前自检

1. 本地启动静态服务（如 `python3 -m http.server 8080`）。
2. 访问 `http://localhost:8080/tests/core.test.html`，确认所有自动化测试用例均为 **PASS**。
3. 手动回归：锤子 / 交换进入与「取消」、满盘救场、单词小测、设置面板开关、每日挑战、离线二次打开。
4. 若新增了静态资源文件，请同步更新 `sw.js` 中的 `PRECACHE_ASSETS` 与 `CACHE_NAME` 版本号。
5. 推送到 `main` 后 Actions 会自动发布 GitHub Pages 并同步自建服务器，可在 **Actions → Deploy Hexa Sort** 查看结果。
