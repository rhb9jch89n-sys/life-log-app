# 生活记录（Life Log PWA）

手机浏览器网页应用：打开后点输入框，用你习惯的第三方输入法（如豆包输入法）的语音输入，把文字自动发送到 GitHub 私有仓库的 `生活记录/`。

- 不需要任何 AI API Key
- 不包含、不要提交任何 Token 或笔记内容
- Token 由用户在手机页面上填写，只保存在该手机浏览器的 `localStorage`
- 发送方式：调用 GitHub `repository_dispatch`（事件类型 `life-log`）
- 云端由 `rhb9jch89n-sys/obsidian-vault` 仓库里的 GitHub Actions 追加到 `生活记录/<昵称>/YYYY-MM-DD-生活记录.md`
- 支持从手机选择照片、PDF、录音等文件上传到仓库的 `附件/`（受 GitHub 限制，网页上限 75MB；使用 Git Data API 创建 blob/tree/commit 并更新 `main`），上传成功后自动把 Obsidian 链接插入输入框
- 账号系统：首次打开在粘贴家庭共用 Token 后注册，需填写昵称、与孙哲皓的关系、密码（至少 8 位）和确认密码；登录使用昵称和密码，支持恢复码重置密码
- 账号资料统一保存在 `账号/<昵称>.json`：昵称、关系、密码哈希与盐、恢复码哈希与盐、创建/更新时间；不保存明文密码、不保存确认密码、不收集性别
- 每日记录会写入 `记录人：昵称（关系）`；文字停止输入 30 秒后自动上传
- 网页提供「AI 整理今天」按钮：触发 `ai-summary` 事件的 `repository_dispatch`，由 GitHub Actions 调用 DeepSeek API 生成 `整理/` 下的个人/家庭日报；每晚自动生成日报，周日生成周报、月末生成月报
- 网页提供「开始录音」按钮：直接用手机麦克风录音，停止后自动把音频保存到 `附件/` 并插入音频链接；GitHub 版单文件上限 75MB

## 手机使用

1. 用 Safari 打开 GitHub Pages 地址
2. 首次打开粘贴孙哲皓提供的家庭共用 GitHub 细粒度 Token（仅授权 `obsidian-vault` 的 Contents: Read and write）并验证保存
3. 注册账号：填写昵称、与孙哲皓的关系、密码、确认密码；保存只显示一次的恢复码
4. 分享 → 添加到主屏幕，得到“生活记录”图标
5. 点图标 → 登录（之后保持登录直到退出）→ 点输入框 → 打开你习惯的输入法语音按钮 → 说话 → 停 30 秒自动上传

## 本地文件

- `index.html` / `styles.css` / `app.js`：应用本体
- `manifest.webmanifest` / `sw.js` / 图标：PWA 支持
- `.nojekyll`：GitHub Pages 关闭 Jekyll
