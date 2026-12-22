# 轻记 · 离线点单记账（iPhone & 安卓通用 PWA）

专为出摊/轻食烘焙柜台设计的极简离线记录应用。主页仅保留商品卡片，轻点即记 `+1`，零多余按键，支持后期补填单价与一键导出 Excel/CSV 表格。

## 内置商品列表
- 牛肉烤肉卷饼（单价待定，可随时在「价格」页设置）
- 鸡肉烤肉卷饼（单价待定）
- 冰淇淋 · ¥36
- 冰淇淋 · ¥39
- 黄油海盐面包（单价待定）
- 玫瑰酸奶乳酪（单价待定）
- 贝果面包（单价待定）

## 核心特性
- **极简主页**：7 个商品一屏展示，轻点卡片立即 `+1` 记一笔；长按卡片可快捷选 `+2 / +3 / +5 / -1`。
- **防误触撤销**：底部仅在记录后浮现极简撤销条，一键撤回上一笔。
- **后期加价 & 补填**：随时在「价格」页输入单价（自动保存），并支持一键将新单价补填到此前未设价的记录中。
- **离线存储 + 表格导出**：全部数据保存在本机（`localStorage` + `IndexedDB` 双重保存）；支持导出带 UTF-8 BOM 的 `.csv`（Excel / WPS / Numbers 打开无乱码），以及一键复制微信文本汇总和 JSON 数据备份。
- **支持 iPhone & 安卓离线使用**：通过 Service Worker 完整离线缓存，添加到主屏幕后可全屏运行，断网/飞行模式照常使用。

## 方式一：最快在 iPhone & 安卓上安装使用（推荐 PWA）

由于 iOS Safari 与 Android Chrome 要求 **HTTPS** 才会启用离线缓存与“添加到主屏幕”完整功能，只需将 `www/` 目录免费部署到任意静态托管即可（例如 Netlify Drop、Cloudflare Pages、GitHub Pages、Vercel）：

1. 部署 `www/` 文件夹获得一个 `https://...` 链接（整个目录仅约 40 KB，无需构建步骤）。
2. **iPhone**：用 **Safari** 打开链接 -> 点底部「分享」->「添加到主屏幕」。
3. **安卓**：用 **Chrome / Edge / 系统浏览器**打开链接 -> 点右上角菜单 ->「添加到主屏幕」或「安装应用」。
4. 首次打开后所有资源自动缓存到本地，之后**完全离线**即可使用。

## 方式二：电脑本地预览

```bash
npm run dev
```

打开终端显示的 `http://localhost:4173`（或同 Wi-Fi 下的局域网地址）即可立即体验。

## 方式三：后续打包为原生安卓 APK / iOS App（已预留 Capacitor 结构）

项目根目录已配置好 `capacitor.config.json`（指向 `www` 目录）。若未来需要打包原生安装包：

```bash
npm install @capacitor/core @capacitor/cli @capacitor/android @capacitor/ios
npx cap add android
npx cap add ios
npx cap sync
npx cap open android   # 使用 Android Studio 打包 APK
npx cap open ios       # 使用 Xcode 打包 IPA
```

## 运行测试

```bash
npm test
```
