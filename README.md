# 创作本 · Android APK 打包

本项目是「创作本」PWA 的 **Capacitor 安卓封装工程**，用于把网页版打包成可安装的 Android APK。

## 应用功能

创作本是一个安卓手机端**图文编辑器**，内置三个板块：

| 板块     | 架构                     | 说明            |
| ------ | ---------------------- | ------------- |
| **小说** | 一级：书目 → 二级（可选）：章节 → 编辑 | 支持分章节管理或单篇直编  |
| **随笔** | 一级：标题列表 → 点击进入编辑       | 扁平单篇，每篇独立图文编辑 |
| **灵感** | 一级：标题列表 → 点击进入编辑       | 同随笔，快速记录灵感    |

每个板块均支持：

- 增删改查条目（书目 / 随笔 / 灵感）
- 图文混排编辑（不限字数）
- 复制 / 剪切 / 粘贴 / 删除
- 图片插入与删除
- **自动保存**：编辑时 700ms 防抖写入本地 IndexedDB，顶栏显示「编辑中… / 已保存」，页面切到后台或关闭时兜底保存
- **导出 DOC**：在编辑页顶栏点 ⬇ 按钮，将当前条目的标题 + 图文正文导出为 Word 兼容的 `.doc` 文件（图片以 base64 内嵌，离线可用）

```
apk-build/
├── www/                      # 网页源码（三板块 PWA）
│   ├── index.html  css/  js/  icons/  manifest.json
├── android/                  # Capacitor 生成的原生安卓工程
├── capacitor.config.json     # 包名 com.noveleditor.app，应用名“创作本”
├── .github/workflows/build-apk.yml   # ★ 一键云端打包
└── README.md                 # 本文件
```

> 若修改了网页内容，请重新把 `/workspace` 下的 `index.html / css / js / icons / manifest.json`  
> 复制到本目录的 `www/`，再执行 `npx cap sync android`。

---

## 方法一：GitHub Actions 云端打包（推荐，零本地环境）

最简单、最稳妥的方式——把代码推到 GitHub，由云端 Runner 完成编译并产出 APK。

1. 在 GitHub 新建一个仓库（例如 `novel-editor-android`）。
2. 把本目录（`apk-build/`）作为仓库根目录推上去：
   ```bash
   cd apk-build
   git init
   git add -A
   git commit -m "init novel editor android"
   git branch -M main
   git remote add origin https://github.com/<你的用户名>/novel-editor-android.git
   git push -u origin main
   ```
3. 进入仓库的 **Actions** 标签页 → 找到 `Build Android APK` → **Run workflow**。
4. 运行结束后，在 **Artifacts** 中下载 `novel-editor-apk`，解压得到已签名的 `app-release.apk`。
5. 把 APK 传到手机，允许"未知来源"安装即可使用。

> 该工作流会在 GitHub 云端自动安装 JDK 17、Android SDK（platform android-36、build-tools 36.0.0），  
> 用 `keytool` 生成签名密钥，然后 `cap sync` + `assembleRelease` 生成 APK。整个过程不需要你本机有任何安卓环境。

---

## 方法二：本地用 Android Studio 打包（标准方式）

适合想在本机出包的开发者。

1. 安装 [Android Studio](https://developer.android.com/studio)（自带 SDK Manager 与 JDK）。
2. 打开本目录下的 `android/` 文件夹（File → Open）。
3. 等待 Gradle 同步完成（首次会联网下载 AGP / AndroidX 依赖）。
4. 菜单 **Build → Build Bundle(s) / APK(s) → Build APK(s)**。
5. 编译完成后，APK 位于：  
   `android/app/build/outputs/apk/debug/app-debug.apk`

如需正式发布版本（release、可上架），还需用自己的签名密钥：  
**Build → Generate Signed Bundle / APK**，按提示创建/使用 keystore。

---

## 方法三：TWA / PWA Builder（把已托管的 PWA 包成 APK）

如果你把网页版部署到了公网（任意 HTTPS 地址），可以用 Trusted Web Activity 方式打包，  
无需本地安卓环境：

- 打开 [PWABuilder](https://www.pwabuilder.com)，填入你的 PWA 网址，  
  选择 **Android → Generate Package**，下载得到就是 TWA 封装的 APK/AAB。
- 优点：零本地依赖；缺点：App 运行依赖该网址在线（数据仍由本应用 IndexedDB 本地存储）。

> 注意：本应用的数据保存在设备本地的 IndexedDB，无论哪种打包方式都不会上传到任何服务器。

---

## 常见问题

- **包名 / 应用名怎么改？** 编辑 `capacitor.config.json` 的 `appId` / `appName`，再 `npx cap sync android`。
- **最低 / 目标安卓版本？** `android/variables.gradle`：minSdk 24、compileSdk/targetSdk 36。
- **为什么本工程里没有 node_modules？** 依赖在 CI 或你本机通过 `npm install` 安装，已写入 `.gitignore`。
