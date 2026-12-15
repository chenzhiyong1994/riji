# 日跻 2.0.0 动作分解

在动作详情中轻触右下角暂停，即可保留当前画面。通过起始、中段、末帧跳到第 1、37、72 帧。拖动进度条或使用左右按钮可逐帧查看，首尾可以循环。轻触 0.5× 切换半速，再次轻触恢复原速。开启系统减少动效时，进入详情先显示封面，手动播放或选帧才读取动画数据。

## 数据和显示

沿用 `app/src/main/assets/animation-manifest.json` 的 80 个动画、封面和缩略图及原 SHA-256。没有新图片或重编码副本。每个动画都是 768 × 896、72 帧、3 秒循环 WebP。播放速度依据每帧存储的 41 或 42 毫秒时长，设备繁忙时可能降低实际帧率。

Android 与 iOS 的 `NativeStore.motionData(path)` 只读取打包目录内形如 `animations/01-press-flat-barbell/animation.webp` 的路径，限制为 2 MiB。浏览器使用 `node scripts/serve.cjs` 的同源预览接口按需封装同一文件，默认监听 127.0.0.1 的 8766 端口，可用环境变量 `RIJI_PORT` 单独指定端口。保持 `connect-src 'none'` 及本机访问边界。普通静态文件服务器缺少此预览接口时会回退到原动画。

`motion.js` 按原始 ANMF 数据块分离完整帧和带透明度的局部帧，再交给系统 WebP 解码器。每次定位从最近完整帧合成，最多补画 5 个局部帧。仅在合成完成后更新画面，播放时底层图片改选静态封面，避免重复解码。支持 ImageBitmap，旧 WebKit 可走本机 data URL 解码。离屏停止刷新，关闭详情释放画布和数据。读取或解码不受支持时，保留原来的动画播放与封面暂停。

## 验证

- `node --test tests/animations.test.cjs tests/ios-bridge.test.cjs` 核对原媒体清单、哈希、循环时长与原生桥接调用。
- `npx playwright test tests/browser/motion.spec.cjs tests/browser/animations.spec.cjs` 检查原动画播放、定格、逐帧、三处定位、慢放、窄屏键盘操作、减少动效和退出释放。
- 本地 Edge 隔离检查已遍历 80 个动作的起始、中段和末帧。抽查杠铃卧推的 16 帧，与浏览器 WebCodecs 原生解码结果逐像素相同。此项检查只说明帧合成和显示符合现有素材。关节、器械接触与肌群位置仍待逐项验收。
- 原生设备仍需检查解码速度、系统后台恢复和真实触控。iOS 的 Swift 集成用例同时检查原生桥的媒体路径白名单，需在 Mac 运行。
