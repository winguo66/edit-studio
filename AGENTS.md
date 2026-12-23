# 剪辑工作台：给 AI 助手的说明书

人和 AI 一起剪口播视频。人审稿、看片、写反馈；你负责转写、整理文稿、粗剪、加字幕和动效、导出。
所有东西都在本地。素材只记路径，不移动、不改动原文件。

## 安装和启动

```bash
zsh setup.sh                      # 检查环境，装依赖，补字体
npm --prefix studio run dev       # http://localhost:5173
```

首页能看到「新建项目」就是装好了。项目地址是 `http://localhost:5173/?p=<项目名>`（项目名要做 URL 编码）。

## 目录

```
studio/src/ui/                 界面
studio/src/remotion/effects/   动效组件，在 index.js 登记
studio/scripts/                剪辑、混音、导出（Node）
studio/tools/                  转写、对齐、抠像、打码（Python / macOS Vision）
styles/                        动效预设，索引在 styles/index.md
effects/sound-effects/         动效和音效的配对，只有名字
projects/<项目名>/             每条视频一个文件夹，不进仓库
```

一个项目里：

- `sources.json`：原视频、外录音频的绝对路径
- `transcripts/<素材id>.json`：转写，精确到每个字的时间
- `script.json`：文稿，**剪辑的源头**；`文稿.html` 是给人看的版本
- `project.json`：时间线，由文稿生成，工作台实时读写
- `feedback.json`：人写的反馈
- `media/`、`exports/`、`stills/`：自动生成

## 剪一条视频

每一步做完先给人看，确认了再往下。

1. **新建**：写 `projects/<项目名>/sources.json`：
   `{"videos": ["/绝对路径/原视频.mov"], "audios": ["/绝对路径/录音.wav"], "references": [], "style": "tech"}`
   也可以让人在首页点「新建项目」。`style` 是 `styles/` 里的文件夹名。
2. **初始化**：`node studio/scripts/prepare.mjs <项目> --transcribe`。对齐外录音频，生成预览、缩略图、波形和转写。对齐置信度低于 0.3 说明可能拿错了文件，先问人。
3. **整理文稿**：通读转写，标出重录（默认留最后一遍完整的）、口误、口头禅和长停顿，写成 `script.json`。只删不改写，每个字都必须是人说过的。拿不准的跑题内容留给人决定。
   - `make-script.mjs <项目>` 能出一个粗初稿
   - 更可靠的做法是自己挑好每句用哪一遍，再调用 `studio/tools/script_from_picks.py` 的 `build()`
4. **审稿**：`node studio/scripts/storyboard.mjs <项目>` 渲染分镜，让人在 `文稿.html` 里看文稿、画面和动效。
5. **粗剪**：`node studio/scripts/build-edit.mjs <项目> --note "这次改了什么"`，从文稿生成片段、字幕和动效。
6. **看片反馈**：人按 `F` 写反馈。逐条处理 `feedback.json`，改完把 `status` 设为 `"done"`，在 `reply` 里写做了什么。
7. **导出**：`node studio/scripts/render.mjs <项目>`，或让人点「导出 MP4」。要去别的软件收尾，用 `export-layers.mjs`。

## 改 project.json 的规矩

- 人可能正开着工作台。每次都现读现改，只动要改的字段，不要整份重写，也不要用备份覆盖。
- 保持合法 JSON，2 空格缩进。写完浏览器会自动刷新；人正在播放时会等到暂停再应用。
- 开工和完工各发一条动态：`node studio/scripts/say.mjs <项目> "在做什么" --busy`，完成时用 `--done`。
- 改了片段的 `in` / `out`，后面的字幕和动效不会自动移动。能改文稿就改文稿，再跑 `build-edit.mjs`。

## project.json

- `meta`：`{name, width, height, fps}`
- `assets.<id>`：`{name, kind, source, proxy, preview, thumbs, wave, duration}`
- `clips[]`：主视频，按顺序首尾相接。`{id, asset, in, out, volume, scale, zoomTo, x, y}`，`in` / `out` 是素材里的秒数
- `overlays[]`：动效。`{id, type, start, duration, track, params}`，时间是成片秒数，`params` 覆盖组件的 `defaults`
- `subtitles`：`{enabled, style, items: [{id, start, end, text}]}`
- `audioClips[]`、`musicCues[]`：独立音频和音乐
- `grade`：`{brightness, contrast, saturate, temperature, vignette}`

## 加新动效

1. 在 `studio/src/remotion/effects/` 写组件 `({params, durationInFrames}) => JSX`，动画用 `anim.js` 里的工具。
2. 导出 `{label, desc, component, duration, defaults, schema}`，在 `effects/index.js` 登记。参数面板按 `schema` 自动生成。
3. 想存成预设，就在 `styles/<风格>/<名字>/preset.json` 写 `type`、`duration`、`params`。

## 其他工具

| 要做什么 | 命令 |
|---|---|
| 渲染几张截图检查画面 | `node studio/scripts/still.mjs <项目> 12.5 30` |
| 成片重新转写，和文稿比对 | `python3 studio/tools/qa_check.py <项目目录> <成片>` |
| 人声处理 | `node studio/scripts/voice-proc.mjs`，用法见文件开头 |
| 把人抠出来 | `python3 studio/tools/cutout.py <视频> <开始秒> <时长> <输出目录>` |
| 找录屏里的隐私文字 | `studio/tools/find_private.js`，再加 `mosaic` 动效盖住 |
| 导出音效标记 | `node studio/scripts/sfx-cues.mjs <项目>` |

## 默认做法

人有不同要求时，以人的为准。

- 切点放在停顿里，不切掉字头和字尾；句号后留约 0.2 秒
- 文字动效每 2~3 句一个，不要每句都放
- 推近、拉远用缓入缓出，不用匀速
- 盖在口播上的画面要和对应的字幕同时出现、同时消失
- 9:16 视频左右各留约 13%，顶部留约 7%，避免被平台界面挡住

## 交付前检查

- [ ] 成片重新转写过，和文稿一致
- [ ] 每个切点前后听过，没有爆音和半个字
- [ ] 切换处没有一闪而过的画面
- [ ] 字幕没有错字，没有压到人脸
- [ ] 录屏里的邮箱、用户名、联系人和文件路径都盖住了
