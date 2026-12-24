# 日跻 2.2.0 验证记录

2026-12-24 · Android versionCode 15 · iOS build 5

[构建源码](https://github.com/chenzhiyong1994/riji/commit/66c439d0f22a8f9f943f75780a0d66da1ed3f6b7) · [安装与备份](https://github.com/chenzhiyong1994/riji/blob/main/downloads/README.md) · [安装包校验值](https://github.com/chenzhiyong1994/riji/blob/main/downloads/SHA256SUMS.txt)

## 共享界面与数据

本地通过 64 项 Node 测试、81 项浏览器测试。[Linux、Chromium 与 Android 构建检查](https://github.com/chenzhiyong1994/riji/actions/runs/51538101062)通过。覆盖替补分组与计划完成度、换回原动作、首击收起输入、历史复练、重量模式、旧数据导入和恢复。浏览器逐个打开 503 个动作，检查演示、要点与对应素材。动作动画共 6,517 帧。动画能正常显示不代表姿势无误，已知局限见[素材记录](media-sources.md)。

## Android

- 原签名 APK 通过 v2 和 v3 签名验证。构建与 Lint 完成，0 个错误、3 个警告，涉及旧版系统属性、WebView 的 JavaScript 设置和资源目录。包名仍为 local.jilian.app。
- 在单独的 Android 16 模拟器中安装 2.1.0 正式包，使用测试数据开始 5 个动作、10 组的训练，完成腿举 60 kg × 10 并启动休息计时。先备份再用 2.2.0 正式包覆盖。覆盖前、安装后和冷启动后存档逐字节一致，已完成 1 组、容量 600 kg，训练与休息计时延续。
- 录入时先点第二组的勾选键只收起键盘，再点才计入进度。把器械推胸替换成哑铃卧推，仍是 5 个动作、10 组。完成 20 kg × 10 后进度为 3/10，容量 1,400 kg。强制停止并重新打开后，原计划和实际动作都能恢复。
- 动作库显示 503 项，输入 fzfstz 可找到最后一项「负重俯身提踵」。在正式包中查看了该项的播放画面、中文要点与常见误区。APK 中 1,540 份共享文件与构建源码逐字节相同。

## iOS 与 iPadOS

[macOS 构建](https://github.com/chenzhiyong1994/riji/actions/runs/51538101186)使用 Xcode 16.4，10 项 XCTest 均通过。覆盖训练恢复、JSON 导入与失败保护、历史复练、离线动画和文件选择器。构建的是未签名 ARM64 真机包，最低系统版本 16.0。检查了包标识、版本和签名材料，并按构建提交核对了 1,540 份离线资源与桥接脚本。

以上采用隔离测试数据和模拟器。尚未在实体手机上验证，未测试个人签名、到期续签、真实文件提供商或全部兼容系统。升级前请先导出 JSON 备份，保留原应用和签名身份。
