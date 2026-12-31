# 生活记录（Life Log PWA）

手机浏览器网页应用：打开后点输入框，用你习惯的第三方输入法（如豆包输入法）的语音输入，把文字自动发送到 GitHub 私有仓库的 `生活记录/`。

- 不需要任何 AI API Key
- 不包含、不要提交任何 Token 或笔记内容
- Token 由用户在手机页面上填写，只保存在该手机浏览器的 `localStorage`
- 发送方式：调用 GitHub `repository_dispatch`（事件类型 `life-log`）
- 云端由 `rhb9jch89n-sys/obsidian-vault` 仓库里的 GitHub Actions 追加到 `生活记录/YYYY-MM-DD-生活记录.md`
- 支持从手机选择照片、PDF、录音等文件上传到仓库的 `附件/`（受 GitHub 限制，网页上限 75MB；使用 Git Data API 创建 blob/tree/commit 并更新 `main`），上传成功后自动把 Obsidian 链接插入输入框

## 手机使用

1. 用 Safari 打开 GitHub Pages 地址
2. 首次打开粘贴 GitHub 细粒度 Token（仅授权 `obsidian-vault` 的 Contents: Read and write）并验证保存
3. 分享 → 添加到主屏幕，得到“生活记录”图标
4. 点图标 → 点输入框 → 打开你习惯的输入法语音按钮 → 说话 → 停 5 秒自动上传

## 本地文件

- `index.html` / `styles.css` / `app.js`：应用本体
- `manifest.webmanifest` / `sw.js` / 图标：PWA 支持
- `.nojekyll`：GitHub Pages 关闭 Jekyll
