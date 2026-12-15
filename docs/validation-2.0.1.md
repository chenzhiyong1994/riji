# 日跻 2.0.1 验证记录

2026-12-15 · Android versionCode 13 · iOS build 3

[构建源码](https://github.com/chenzhiyong1994/riji/commit/87bbfe83cf5fe03739813eb9541b1fb9ae1d4902) · [安装说明](../downloads/README.md) · [SHA-256](../downloads/SHA256SUMS.txt)

## 训练与计划

[共享功能与 Android 检查](https://github.com/chenzhiyong1994/riji/actions/runs/49550084055)通过，含 46 项 Node 测试和 49 项浏览器测试。新用例覆盖按列同步、数值首次输入、键盘弹出后按钮可见性、完成组保持展开、精简后的旧计划读写、关闭休息计时、训练收起与恢复、逐层返回和备份兼容。测试均使用隔离数据。

## Android

- APK 由上述公开源码构建，沿用包名 `local.jilian.app` 与原发行证书。最低 Android 8.0，目标 API 36，仅声明通知权限。签名验证通过，269 个离线文件与构建目录逐一核对一致。
- 在独立 Android 16 模拟器安装 2.0.0 正式包，开始训练并记录卧推 35 kg × 10 次。保存快照后用 2.0.1 正式包覆盖安装。重开后仍显示已完成 1 / 3 组、350 kg 和剩余休息时间。打开数字键盘未自动弹出文本编辑菜单，点一次将重量同步到另两组。右侧边缘左滑先关闭键盘，再收起训练，点首页「继续训练」后记录完整。
- Release 构建与 Lint 通过。本地 Lint 有 3 项警告，涉及 Android 13 起可用的系统返回属性、本地 WebView 启用 JavaScript 和图标目录的 v26 限定。Android 12 及更早版本仍使用返回键处理逻辑。实体设备、厂商输入法差异及较旧系统未实测。

## iOS 与 iPadOS

[macOS 构建与测试](https://github.com/chenzhiyong1994/riji/actions/runs/49550084146)通过。Xcode 16.4 在 iPhone 16 Pro（iOS 18.5）模拟器上执行 10 项测试，全部通过。原生用例在训练重开后额外检查收起与恢复，确认已完成组仍在。未签名 IPA 面向 ARM64 真机，最低系统为 iOS / iPadOS 16.0。已核对制品摘要、版本、包名、架构、隐私清单、签名材料，以及原始 Git 文件中的 269 项共享资源和原生桥。

安装前须[自行签名](ios.md)。本次没有在实体 iPhone 或 iPad 上验证个人签名和安装，也没有覆盖最低版本系统。动作演示的技术验证只涉及文件和播放，部分姿势仍待复核。
