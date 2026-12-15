<p align="center">
  <a href="https://chenzhiyong1994.github.io/riji/"><img src="docs/assets/cover.png" alt="日跻 2.0.1 · 离线训练记录。年鉴上的时间之环记录了 168 个训练日，身后是一轮朝阳和拾级而上的台阶。" width="100%"></a>
</p>

<p align="center">
  <a href="https://chenzhiyong1994.github.io/riji/">项目主页</a>　·　
  <a href="https://chenzhiyong1994.github.io/riji/downloads/Riji-2.0.1.apk">下载 Android APK</a>　·　
  <a href="https://chenzhiyong1994.github.io/riji/downloads/Riji-2.0.1-ios-unsigned.ipa">下载 iOS IPA（需签名）</a>　·　
  <a href="CHANGELOG.md">更新记录</a>
</p>

# 日跻 · 记下每一组，看见每一步

日跻（rì jī）是一款开源的离线训练记录应用。五组卧推都用同样的重量？在第一组输入重量，点「同步重量至未完成组」，其余四组就会用上同一个数值。练完后，看看今天有没有刷新纪录。到了月底，练过的每一天都会在月报里变成一级台阶。

**无需账号、没有广告。** 训练记录、计划、照片和身体数据都保存在本机。App 运行时无需联网，Android 与 iOS 可以通过 JSON 备份互相迁移。

## 下载 2.0.1

| 平台 | 安装包 | 安装方式 |
| --- | --- | --- |
| Android 8.0 及以上 | [下载 APK](https://chenzhiyong1994.github.io/riji/downloads/Riji-2.0.1.apk) | 沿用原签名，旧版日跻或迹练可覆盖更新 |
| iOS / iPadOS 16.0 及以上 | [下载未签名 IPA](https://chenzhiyong1994.github.io/riji/downloads/Riji-2.0.1-ios-unsigned.ipa) | **需要个人签名**，不能在 Safari 中直接安装。[查看步骤](docs/ios.md) |

**更新前请先导出 JSON 备份，不要卸载旧版本。** iOS 更新时沿用原签名身份和 Bundle Identifier。卸载会删除本机记录，应用没有云端副本。

[安装与备份说明](downloads/README.md) · [SHA-256 校验](downloads/SHA256SUMS.txt) · [隐私说明](docs/privacy.md)

## 从今天这一组，到这一年的足迹

| 训练 | 动作 | 足迹 | 年鉴 |
| :---: | :---: | :---: | :---: |
| [![查看训练计划与本周进度](docs/assets/training.png)](docs/assets/training.png) | [![按部位浏览动作](docs/assets/movements.png)](docs/assets/movements.png) | [![按日回看训练](docs/assets/history.png)](docs/assets/history.png) | [![时间之环与年度训练天数](docs/assets/year.png)](docs/assets/year.png) |

- **安排训练**　从 [8 个训练模板、16 份计划](docs/training-templates.md)中选择，也可以自由训练或重复上次训练。新建计划只需取名、选动作，点开动作再调整目标。
- **记录每组**　重量、次数和秒数都能单独同步到同一动作的其余未完成组。勾完最后一组，仍能看到每组的记录。组间可以开倒计时，也可以选「不计时」。
- **接着练**　点左上角的向下箭头，收起训练去看计划或历史记录。训练时长照常累计，回到首页点「继续训练」即可回到刚才的位置。
- **回看动作**　80 个常用动作带离线动画与[动作要点](docs/exercise-guidance.md)，支持[半速、定格与逐帧查看](docs/motion-v2.md)。还可以添加自定义动作。
- **追踪进步**　在[足迹](docs/footprint.md)里比较同一动作的成绩，转动时间之环回到训练当天，或展开[训练长卷](docs/training-journey.md)翻看每次训练。
- **记录身体变化**　在[我的](docs/assets/profile.png)里单独记录身高、体重、体脂率或腰围。趋势只使用实际测量值。

## 把值得记住的一刻分享出去

| 力量日签 | 拾级月报 | 训练日历 | 年度纪念章 |
| :---: | :---: | :---: | :---: |
| [![卧推从 75 kg 到 80 kg](docs/assets/day.webp)](docs/assets/day.webp) | [![11 月练了 18 天，比上月多 4 天](docs/assets/month.webp)](docs/assets/month.webp) | [![当月训练日期一览](docs/assets/calendar.webp)](docs/assets/calendar.webp) | [![全年训练 168 天](docs/assets/medal.webp)](docs/assets/medal.webp) |

日签优先展示个人突破。月报默认用「拾级」，也可以选训练日历。年鉴把这一年练过的天数刻在纪念章上。

[海报编辑器](docs/posters.md)根据本机记录推荐分享重点。可以手动换成绩、改文案、选画幅，再保存 PNG 或调起系统分享。动作名称默认隐藏，训练备注、身体数据和精确时间不会自动写入海报。以上界面和海报使用虚构训练记录，示例日签手动开启了动作名称。

## 本地开发

使用 Node.js 22 或更新版本，在仓库根目录运行以下命令。

```sh
npm ci
npm run dev
```

访问 `http://127.0.0.1:8766`。训练界面与逻辑使用 HTML、CSS 和 JavaScript，Android Java 与 iOS Swift 宿主提供本地存储、文件选择、提醒与分享。测试和双端构建步骤见[开发与贡献](CONTRIBUTING.md)及[宿主说明](docs/native-v2.md)。

[验证记录](docs/validation-2.0.1.md)区分模拟器与实机范围。动作演示仍在复核，部分关节、握持和器械接触可能有偏差，仅供参考。欢迎在 [Issues](https://github.com/chenzhiyong1994/riji/issues) 反馈具体问题，请勿上传个人训练备份。

## 名称与许可

「日跻」取自《诗经·商颂·长发》「圣敬日跻」。愿每一次练习，都如月之恒，如日之升。

原创代码采用 [MIT 许可](LICENSE)。[素材来源与许可](THIRD_PARTY_NOTICES.md) · [封面设计](docs/cover-design.md)
