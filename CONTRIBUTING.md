# 参与贡献 · Contributing

感谢你对 **Hexa Sort · 六边形消除** 感兴趣！欢迎通过 Issue 或 Pull Request 一起完善这个项目。

## 你可以贡献什么？

1. **新增内置词库**
   - 在 `data/wordbanks/` 下新增 JSON 文件（格式：`{ "id": "...", "name": "...", "shortName": "...", "words": [["word", "中文释义"], ...] }`），确保无重复词条、释义简洁清晰。
   - 在 `data/wordbanks/manifest.json` 中注册词库元信息与精确词数。
2. **新增棋盘造型**
   - 在 `src/core/levelDirector.js` 的 `BOARD_SHAPES` 中添加新的轴坐标棋盘，建议单盘总格数不超过 39 格，以保证手机端触控体验。
3. **修复 Bug 或优化动效 / 音效**
   - 保持零外部依赖与零构建（纯原生 ES Modules），确保任意静态服务器开箱即用。

## 提交前自检

1. 本地启动静态服务（如 `python3 -m http.server 8080`）。
2. 访问 `http://localhost:8080/tests/core.test.html`，确认所有自动化测试用例均为 **PASS**。
3. 若新增了静态资源文件，请同步更新 `sw.js` 中的 `PRECACHE_ASSETS` 与 `CACHE_NAME` 版本号。
