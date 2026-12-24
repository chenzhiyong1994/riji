# 下载日跻 2.2.0

[版本说明](../CHANGELOG.md) · [SHA-256 校验文件](SHA256SUMS.txt) · [双端验证记录](../docs/validation-2.2.0.md) · [隐私说明](../docs/privacy.md)

**更新前请在「我的」里导出 JSON 备份，不要先卸载旧版本。** 训练记录只保存在本机。Android 与 iOS 可以通过这份备份迁移数据，文件可能包含个人照片，请妥善保管。

## Android

[下载 APK](https://chenzhiyong1994.github.io/riji/downloads/Riji-2.2.0.apk) · [GitHub 备用下载](https://github.com/chenzhiyong1994/riji/raw/refs/heads/main/downloads/Riji-2.2.0.apk)

支持 Android 8.0 及以上。版本 `2.2.0`，versionCode `15`，包名 `local.jilian.app`。安装包 69,179,545 字节（66.0 MiB）。

下载后打开 APK，按系统提示允许安装。沿用原签名，旧版日跻或迹练可覆盖更新。建议保持 Android System WebView 更新。

## iOS 与 iPadOS

[下载未签名 IPA](https://chenzhiyong1994.github.io/riji/downloads/Riji-2.2.0-ios-unsigned.ipa) · [GitHub 备用下载](https://github.com/chenzhiyong1994/riji/raw/refs/heads/main/downloads/Riji-2.2.0-ios-unsigned.ipa) · [安装说明](../docs/ios.md)

支持 iOS / iPadOS 16.0 及以上。版本 `2.2.0`，build `5`，ARM64 真机包，68,698,753 字节（65.5 MiB）。

**需要个人签名后安装，不能从 Safari 直接安装。** 更新时请沿用签名身份与 Bundle Identifier。个人签名后校验值会发生变化，请在签名前核对。

## 核对下载文件

从主页和 GitHub 下载的同名文件内容相同。将下方命令中的文件名替换为实际下载的文件名，与 [SHA256SUMS.txt](SHA256SUMS.txt) 中对应行比较。

- Windows PowerShell 使用 `Get-FileHash ./Riji-2.2.0.apk -Algorithm SHA256`。
- macOS 使用 `shasum -a 256 Riji-2.2.0.apk`。
- Linux 使用 `sha256sum Riji-2.2.0.apk`。

两个平台的安装包都包含 [503 个动作的离线演示](../docs/exercise-library.md)。若要跨端迁移替补关系，请先将两端都升级到 2.2.0。[素材来源与许可](../THIRD_PARTY_NOTICES.md)
