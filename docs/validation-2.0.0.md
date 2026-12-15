# 日跻 2.0.0 验证记录

2026-12-15 · Android versionCode 12 · iOS build 2

[构建源码](https://github.com/chenzhiyong1994/riji/commit/cbb63a92f555101cd99ab683fbff134a5d3b7dc4) · [下载说明](../downloads/README.md) · [SHA-256](../downloads/SHA256SUMS.txt)

## 共享功能与 Android

[自动化检查](https://github.com/chenzhiyong1994/riji/actions/runs/49483791140)通过。46 项 Node 测试、38 项浏览器测试覆盖旧备份、计划与训练、动画、日历和年鉴、海报推荐和手选、隐私开关与 PNG 导出。测试数据与展示用训练记录均为虚构。

- Android Release 构建与 Lint 通过。本地 Lint 保留两项警告，分别与本地页面启用 JavaScript、图标目录使用 v26 限定有关。
- APK 沿用 `local.jilian.app` 和原发行证书。最低 Android 8.0，目标 API 36。核对了 APK 签名、权限与 269 个离线资源。应用仅声明通知权限。
- 发布前在隔离的 Android 16 模拟器上用测试包验证了海报保存与调用系统分享面板。没有发送训练内容。Android 实体设备、较旧系统和各厂商的后台提醒仍需实测。

## iOS 与 iPadOS

[macOS 构建与测试](https://github.com/chenzhiyong1994/riji/actions/runs/49483791341)通过。使用 Xcode 16.4，在 iPhone 16 Pro（iOS 18.5）模拟器上运行了 10 项原生测试。测试覆盖训练重开、导入与失败恢复、容量限制、动画读取、文件选择器、海报与备份的保存回调和外部导航限制。

未签名 IPA 为 ARM64 真机包，最低 iOS / iPadOS 16.0。复核了版本、包名、隐私清单和签名材料。包内 269 个离线资源及 JavaScript 桥接文件均与构建提交逐字节一致。

实体 iPhone / iPad、个人签名侧载、系统文件提供商和最低 iOS 16 系统仍待验证。请按 [iOS 安装说明](ios.md)操作。

动作演示的技术验证只涵盖文件与播放行为。部分姿势、关节与器械接触仍在复核。
