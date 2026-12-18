# 🎄 圣诞帽头像工坊（纯静态 · GitHub Pages 零服务器部署）

一个完全运行在浏览器本地的 **AI 自动识别头像人物并佩戴圣诞帽** 静态网站。无需任何后端服务器或构建步骤，直接推送到 GitHub 仓库开启 GitHub Pages 即可上线使用。

## ✨ 核心特性

- **100% 本地 AI 人脸识别**：内置开源 MediaPipe Face Landmarker（478 个面部关键点 + WASM + `.task` 模型全部托管在 `vendor/mediapipe/` 内），**零外部谷歌 CDN 依赖**，照片全程不上传任何服务器。
- **多人脸精准自动贴合 + 兜底模式**：
  - 自动识别单人或多人合影中每位人物的额头位置、头宽比例与头部倾斜角度（Roll）并自动佩戴圣诞帽。
  - 对于动漫、宠物、侧脸等未检出真人人脸的图片，自动居中放置默认圣诞帽，拖拽即刻微调。
- **完整画布交互编辑器**：支持桌面鼠标与手机触控（单指拖拽、双指捏合缩放旋转）、控制点缩放旋转、水平翻转、删除单个帽子、手动新增帽子与快捷键微调（方向键、`F` 翻转、`Delete` 删除）。
- **多款头饰与节日装饰**：内置 7 款圣诞帽/麋鹿角/针织帽/精灵帽/像素帽，搭配 6 款高清程序化节日相框与 4 种冬日氛围光效。
- **微信圆形预览与多端保存**：支持「原图比例 / 1:1 头像」切换、微信圆形头像实时预览与参考线遮罩；桌面端一键下载高清无水印 PNG，手机/微信内置浏览器支持弹出结果卡片长按保存至相册。

## 📁 项目结构

```text
.
├── index.html                 # 主页面入口
├── .nojekyll                  # 关闭 GitHub Pages 的 Jekyll 处理，确保静态资源原样托管
├── css/
│   └── style.css              # 温暖暗夜圣诞风响应式样式
├── js/
│   ├── app.js                 # 页面交互、上传/粘贴/示例与导出主控
│   ├── detector.js            # 本地 MediaPipe Face Landmarker 人脸几何解析
│   ├── editor.js              # 多帽子交互画布编辑器与高清导出引擎
│   ├── assets.js              # 圣诞帽锚点标定、相框、氛围与示例配置
│   ├── decorations.js         # 高清程序化节日相框与冬日氛围特效
│   └── snow.js                # 轻盈飘雪背景动画
├── assets/
│   ├── hats/                  # 7 款透明 PNG / SVG 圣诞头饰素材
│   └── samples/               # 3 张内置试玩示例头像（单人、双人合影、萌宠）
└── vendor/
    └── mediapipe/             # 本地化 MediaPipe JS / WASM / face_landmarker.task 模型
```

## 🚀 本地预览

由于项目使用了 ES Module (`<script type="module">`) 与 WebAssembly，请通过任意本地静态 HTTP 服务器打开（不要直接双击 `file://` 打开）：

```bash
# 方式一：使用 Python 3
python -m http.server 8080

# 方式二：使用 Node.js
npx serve -l 8080
```

随后在浏览器访问 `http://localhost:8080` 即可体验。

## 🌐 一键部署到 GitHub Pages

1. 在 GitHub 创建一个新仓库（例如 `christmas-hat-avatar`）。
2. 将本项目全部文件推送到仓库的 `main` 分支：
   ```bash
   git init
   git add .
   git commit -m "feat: Christmas hat avatar studio"
   git branch -M main
   git remote add origin https://github.com/<你的用户名>/<仓库名>.git
   git push -u origin main
   ```
3. 打开仓库的 **Settings → Pages**：
   - **Source** 选择 `Deploy from a branch`
   - **Branch** 选择 `main` 与 `/ (root)`，点击 **Save**
4. 等待 1~2 分钟，页面顶部会出现你的专属 HTTPS 访问地址：`https://<你的用户名>.github.io/<仓库名>/`。

## 🛠️ 自定义添加圣诞帽素材

只需将透明背景的 PNG 或 SVG 放入 `assets/hats/` 目录，并在 `js/assets.js` 的 `HATS` 数组中追加一条配置（标明帽檐中心锚点 `anchorX` / `anchorY` 与宽度倍率 `widthFactor`）即可自动生效。
