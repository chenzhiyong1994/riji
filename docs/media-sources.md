# 动作素材来源记录

## 2.2.0 · 完整动作库

503 个默认动作对应 1,509 个离线 WebP，共 63,968,404 字节。每个动作有循环动画、首帧封面和列表缩略图。[清单](../app/src/main/assets/animation-manifest.json)记录源文件和成品的 SHA-256、动作 ID、许可文件及其校验值。

- [OwnGym exercise library](https://assets.owngym.app/) © 2026 OwnGym，按 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 使用全部 499 个男版 GIF 及对应目录信息。原始许可与改动说明随包保留在 [owngym.txt](../app/src/main/assets/licenses/owngym.txt)。[上游说明](https://assets.owngym.app/README.md)注明由 AI 图像工具生成。按原分辨率、帧与时间顺序转码，取首帧作封面、动作中间的代表帧作缩略图。不引入女版文件和在线请求。
- 2.2.0 使用的 [exercises.json](https://assets.owngym.app/exercises.json) 原始 SHA-256 为 `8c9cfe95a097ac6b157db97c9fdee04c85cde6451b518b3acf74245262fb75d6`。测试以目录中的 ID、英文名、男版版本号组成三元组，按 JavaScript 默认顺序排序，核对 JSON 序列化后的哈希。更新目录时先对照变动项，核准动作、说明与来源，再更新测试基线。
- 关键帧复核发现杠铃哈克深蹲（`5VCj6iH`）示范中杠铃与双腿错位。映射的 `warning` 字段随导入器写入动画目录，并将该项标为 `flagged`，详情默认暂停。
- 器械下拉、双手哑铃过头臂屈伸、站姿哑铃提踵和坐姿器械提踵保留原自制素材。人体资产 CC0 许可及来源见下。原始 80 项的 Blender 成品、检查页与人工标记仍在 art/exercise-library。
- 75 个原动作的名称与搜索别名使用 [MoveKit 开放数据](../app/src/main/assets/licenses/movekit-data.txt)。其预览视频和封面均不打包。仅开发对照页联网，见[动作库](exercise-library.md)。

### 重新导入

已提交可直接打包的成品。仅更新媒体时需要 Python 3.13、Pillow 11.1.0（当前编码环境为 libwebp 1.5.0）和 Node。使用独立环境时可用 PYTHON 环境变量指定解释器路径。

1. [映射](../scripts/owngym.json)固定本地动作 ID、上游男版文件 ID、版本、原 GIF 的 SHA-256 和从零开始的缩略图帧号。调整映射时先检查握法、站坐姿、器械和动作阶段。不要仅靠名称匹配。
2. 首次执行 `node scripts/import-animations.cjs --fetch` 下载选中且缺少的原 GIF 到忽略目录 `qa/owngym/male/`。已有完整缓存时执行 `node scripts/import-animations.cjs` 可离线重建。上游文件缺失或哈希改变时停止，待核实内容后再更新映射。不同编码库可能产生不同的 WebP 字节。
3. 导入器校验来源和帧时长，将 WebP 暂存到 `qa/owngym/encoded/`，然后生成媒体映射与清单。运行 `npm test`、`npx playwright test` 和模拟器检查。导入过程不修改动作元数据与训练记录。

## 历史版本 1.0.6

App 保留 80 份离线 3D 动画、封面和缩略图，共 240 个 WebP。人体基础网格、体型目标、骨架与蒙皮权重来自 MakeHuman CC0 图形资产，动画、器械与肌群材质由本项目制作；未集成 MakeHuman 程序。

- [人体逐文件来源及哈希](../art/muscle-preview/refined-curl/source/manifest.json)
- [完整 CC0 许可](../app/src/main/assets/licenses/makehuman-cc0.txt)
- [动画逐文件清单](../app/src/main/assets/animation-manifest.json)

App、README 与项目主页不展示上游署名；来源记录用于维护与追溯。动画姿势仍待检查。

[「山海」日签](posters.md)使用由 OpenAI ImageGen 生成的山景。原图和[哈希清单](../app/src/main/assets/poster-art/manifest.json)与动作媒体清单分开维护。用 `node scripts/build-poster-art.cjs` 可重新生成本地加载的 `poster-art/art.js`。

## 移除的素材

1.0.6 移除 RepDB 的 61 张静态图、32 个动作条目的图片引用、媒体清单、打包许可与导入脚本。保留指纹测试，防止旧素材经改名后重新打包。旧平板支撑 ID `plan-king` 复用 `plank_recorder` 动画，但继续使用原来的重量记录模式，不修改历史、模版、收藏或备份。

旧版 1.0.5 APK 当时依据 [RepDB Free Tier License v1.0](https://github.com/RepDB/exercise-dataset/blob/b25c9bc82cab09082b34dce3285bb32f9d45402a/LICENSE-DATA.md) 使用这些应用内静态图，旧包保留其许可与署名。历史记录不改写。

原 APK 提取媒体早已移除，原有 SHA-256 禁入测试继续保留。1191 个动作 ID 与非图片元数据保持一致。
