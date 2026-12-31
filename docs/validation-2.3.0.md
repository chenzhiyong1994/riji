# 日跻 2.3.0 验证记录

2026-12-31 · Android versionCode 16 · iOS build 6

[构建源码](https://github.com/chenzhiyong1994/riji/commit/09ac1c0b81708beadfae5f70394cfbdaef91bfd9) · [安装与备份](https://github.com/chenzhiyong1994/riji/blob/main/downloads/README.md) · [安装包校验值](https://github.com/chenzhiyong1994/riji/blob/main/downloads/SHA256SUMS.txt)

## 训练记录与备份

- 公开版源码在本地通过 71 项 Node 测试、85 项 Edge 测试。[Linux、Chromium 与 Android 检查](https://github.com/chenzhiyong1994/riji/actions/runs/52870377143)通过。
- 杠铃卧推、哑铃卧推和器械推胸可以来回切换，按实际动作保存重量、次数和单边方式。用 2.2.0 生成的训练中备份导入新版，切换并重开后，原来的输入仍可恢复。两种动作各做一组，结算后旧版能读回同一场 1,020 kg 的记录。
- 通过结算页、今日记录、足迹详情继续训练，覆盖重启、取消、跨天、照片和同一记录写回。新版保留原休息时长，未设置时默认不计时。

## Android

- APK 沿用原包名和签名，v2、v3 签名均通过校验。Lint 为 0 个错误和 3 条警告，涉及系统属性兼容、WebView 的 JavaScript 设置和资源目录。包内 1,539 份共享文件与本地构建源文件一致。与 Git 原始字节相比，首页插画仅换行符不同。
- 在独立的 Android 16 模拟器上安装 2.2.0 正式包，以哑铃卧推替代杠铃卧推，完成 40 kg × 10 次并开始休息。备份后用 2.3.0 正式包覆盖安装。安装前、安装后和冷启动后存档逐字节一致。进度为 1 / 3 组，容量 400 kg，90 秒休息计时继续运行，可直接切回杠铃卧推。
- 另在 Android 16 调试安装中分段检查原生保存、海报分享、返回与恢复副本回滚。加练后容量从 480 kg 增到 960 kg，仍是同一场记录。系统文件选择器和首页重载超出自动等待时间，在同一环境继续复核通过。

## iOS 与 iPadOS

[macOS 构建与模拟器测试](https://github.com/chenzhiyong1994/riji/actions/runs/52870377132)使用 Xcode 16.4，10 项 XCTest 通过。核对了 Actions 制品摘要、IPA 校验值、包名、版本、ARM64 架构、最低系统版本和无签名材料。1,539 份共享文件及原生桥接脚本与构建提交逐字节一致。

以上验证使用隔离数据和模拟器。实体手机、个人签名安装与续签、实际文件提供商及所有兼容系统尚未验证。更新前请先导出 JSON 备份并保留原应用。跨端迁移进行中的加练或替补草稿前，建议两端都升级到 2.3.0。
