# 剪辑工作台 · Edit Studio

和 AI 一起剪口播视频的本地工作台：**你审稿、看片、提意见，AI 动手剪。**

*A local video editor for talking-head videos. You review the script and leave notes on the timeline; AI does the cutting, subtitles and motion graphics.*

![工作台界面](docs/studio.jpg)

## 能做什么

- **从文稿剪视频**：自动转写，整理成一行一句的剪辑方案表；改文稿，时间线跟着变
- **去掉废话**：重录、口误、口头禅、长停顿自动标出来，留哪一遍由你定
- **动效和字幕**：标题卡、名言条、图表、录屏放大等几十种动效，参数可在界面上直接调
- **声音**：相机声和外录音频自动对齐，统一响度
- **抠像与打码**：让文字出现在人身后；给录屏里的隐私信息打马赛克
- **导出**：直接导出 MP4，或分层导出，再到剪映里加音效

界面和快捷键对齐剪映 / Final Cut Pro。所有素材都留在自己电脑上。

## 安装

把下面这段话拷贝给你的 AI 助手，它会自己装好并打开工作台。用哪个 AI 都行，只要能在你电脑上读写文件、运行命令。

```text
请帮我安装「剪辑工作台」：https://github.com/winguo66/edit-studio

1. 把仓库下载到 ~/Desktop/edit-studio，先读里面的 AGENTS.md。
2. 运行 zsh setup.sh。缺 Node.js、ffmpeg 或 Python 时，先告诉我要装什么，我同意后再装。
3. 运行 npm --prefix studio run dev，确认 http://localhost:5173 能打开，看到「新建项目」就算装好。
4. 装好后，问我要剪的视频在哪里，再按 AGENTS.md 的步骤开始。每一步先给我看，我确认了再往下做。
```

<details>
<summary>English prompt</summary>

```text
Please install Edit Studio for me: https://github.com/winguo66/edit-studio

1. Download the repository to ~/Desktop/edit-studio and read AGENTS.md first.
2. Run zsh setup.sh. If Node.js, ffmpeg or Python is missing, tell me what you need to install and wait for my OK.
3. Run npm --prefix studio run dev and check that http://localhost:5173 opens. It is ready when you see the "新建项目" (new project) button.
4. Then ask me where my video is and follow the steps in AGENTS.md. Show me each step before you go on.
```

</details>

需要 macOS。第一次转写会下载约 1.6 GB 的语音模型。

## 声明

这是个人项目。这里的观点、代码和意见仅代表我自己，不代表我现在或以前的雇主。

*This is a personal project. The views, code, and opinions expressed here are my own and do not represent those of my current or past employers.*
