<p align="center">
  <a href="https://chenzhiyong1994.github.io/riji/"><img src="docs/assets/cover.png" alt="日跻 2.3.0 · 离线训练记录。年鉴上的时间之环记录了 168 个训练日，身后是一轮朝阳和拾级而上的台阶。" width="100%"></a>
</p>

<p align="center">
  <a href="https://chenzhiyong1994.github.io/riji/">项目主页</a>　·　
  <a href="https://chenzhiyong1994.github.io/riji/downloads/Riji-2.3.0.apk">下载 Android APK</a>　·　
  <a href="https://chenzhiyong1994.github.io/riji/downloads/Riji-2.3.0-ios-unsigned.ipa">下载 iOS IPA（需签名）</a>　·　
  <a href="CHANGELOG.md">更新记录</a>
</p>

# 日跻 · 记下每一组，看见每一步

日跻（rì jī）是一款开源的离线训练记录应用。卧推架有人用？点[训练卡](docs/assets/workout.png)上的「哑铃卧推」，上次用的重量和次数就填好了。等架子空出来，点「杠铃卧推」接着练。每一组都记在实际做的动作下。

**无需账号、没有广告。** 训练记录、计划、照片和身体数据都保存在本机。App 运行时无需联网，Android 与 iOS 可以通过 JSON 备份互相迁移。

## 下载 2.3.0

| 平台 | 安装包 | 安装方式 |
| --- | --- | --- |
| Android 8.0 及以上 | [下载 APK](https://chenzhiyong1994.github.io/riji/downloads/Riji-2.3.0.apk) | 沿用原签名，旧版日跻或迹练可覆盖更新 |
| iOS / iPadOS 16.0 及以上 | [下载未签名 IPA](https://chenzhiyong1994.github.io/riji/downloads/Riji-2.3.0-ios-unsigned.ipa) | **需要个人签名**，不能在 Safari 中直接安装。[查看步骤](docs/ios.md) |

**更新前请先导出 JSON 备份，不要卸载旧版本。** iOS 更新时沿用原签名身份和 Bundle Identifier。卸载会删除本机记录，应用没有云端副本。

[安装与备份说明](downloads/README.md) · [SHA-256 校验](downloads/SHA256SUMS.txt) · [双端验证记录](docs/validation-2.3.0.md) · [隐私说明](docs/privacy.md)

## 从今天这一组，到这一年的足迹

| 训练 | 动作 | 足迹 | 年鉴 |
| :---: | :---: | :---: | :---: |
| [![对照上次记录，切换替补动作](docs/assets/workout.png)](docs/assets/workout.png) | [![按部位浏览动作](docs/assets/movements.png)](docs/assets/movements.png) | [![按日回看训练](docs/assets/history.png)](docs/assets/history.png) | [![时间之环与年度训练天数](docs/assets/year.png)](docs/assets/year.png) |

- **[从历史开练](docs/assets/repeat.png)**　按日期、动作或部位找到记录，复制单场或一整天的训练。今天已经开始时，先确认再追加。[查看复练说明](docs/ui-refinement.md)
- **安排训练**　从 [8 个训练模板、16 份计划](docs/training-templates.md)中选择，也可以自己选动作自由训练。新建计划只需取名、选动作，点开动作再调整目标。
- **[随时换动作](docs/ui-refinement.md#替补与完成度)**　把杠铃卧推、哑铃卧推和器械推胸设为互相替补。计划做 4 组，先用哑铃做了 1 组，切回杠铃就剩 3 组。计划完成度只算一个动作。
- **记录每组**　点重量表头在总重和单边之间切换，容量始终按总重计算。重量和次数可同步到同一动作的所有组，包括已勾选的组。秒数只同步到未完成组。
- **收起训练**　点左上角的向下箭头，去看计划或历史。训练时长照常累计，回到[首页](docs/assets/training.png)点「继续训练」即可回到刚才的位置。
- **[再练几组](docs/ui-refinement.md#继续已完成的训练)**　已结算的训练也能继续。加练后保存到原记录，中间离开的时间不计入训练时长。
- **组间休息**　新安装默认不计时。需要倒计时可在「我的 → 组间休息」选择时长。升级保留已有设置。
- **回看动作**　[503 个内置动作](docs/exercise-library.md)都带离线动画与[动作要点](docs/exercise-guidance.md)，支持[半速、定格与逐帧查看](docs/motion-v2.md)。按器械筛选，输入中文、英文或拼音首字母都能找。还可以添加自定义动作。
- **追踪进步**　在[足迹](docs/footprint.md)里直接选月份，点趋势图上的训练日查看详情，或转动时间之环回顾这一年。
- **记录身体变化**　在[我的](docs/assets/profile.png)里单独记录身高、体重、体脂率或腰围。趋势只使用实际测量值。

## 把值得记住的一刻分享出去

| 力量日签 | 拾级月报 | 训练日历 | 年度纪念章 |
| :---: | :---: | :---: | :---: |
| [![卧推从 75 kg 到 80 kg](docs/assets/day.webp)](docs/assets/day.webp) | [![11 月练了 18 天，比上月多 4 天](docs/assets/month.webp)](docs/assets/month.webp) | [![当月训练日期一览](docs/assets/calendar.webp)](docs/assets/calendar.webp) | [![全年训练 168 天](docs/assets/medal.webp)](docs/assets/medal.webp) |

日签优先展示个人突破。月报默认用「拾级」，也可以选训练日历。年鉴把这一年练过的天数刻在纪念章上。

[海报编辑器](docs/posters.md)根据本机记录推荐分享重点。可以手动换成绩、改文案、选画幅，再保存 PNG 或调起系统分享。动作名称默认隐藏，旧版训练备注、身体数据和精确时间不会自动写入海报。以上界面和海报使用虚构训练记录，示例日签手动开启了动作名称。

## 本地开发

使用 Node.js 22 或更新版本，在仓库根目录运行以下命令。

```sh
npm ci
npm run dev
```

访问 `http://127.0.0.1:8766`。训练界面与逻辑使用 HTML、CSS 和 JavaScript，Android Java 与 iOS Swift 宿主提供本地存储、文件选择、提醒与分享。测试和双端构建步骤见[开发与贡献](CONTRIBUTING.md)及[宿主说明](docs/native-v2.md)。

动作演示仍在复核，部分关节、握持和器械接触可能有偏差，仅供参考。欢迎在 [Issues](https://github.com/chenzhiyong1994/riji/issues) 反馈具体问题，请勿上传个人训练备份。

## 名称与许可

「日跻」取自《诗经·商颂·长发》「圣敬日跻」。愿每一次练习，都如月之恒，如日之升。

原创代码采用 [MIT 许可](LICENSE)。[素材来源与许可](THIRD_PARTY_NOTICES.md) · [封面设计](docs/cover-design.md)
