# 歌词人声对齐

歌曲成功归档后，每条非伴奏音轨可运行一个歌词对齐任务。旧歌通过独立播放页的「对齐歌词」加入同一个队列。处理结果随音频输出保存。只有上游 URL 的旧版本作品需要先归档音频资源。

后端使用 ffmpeg 将归档音频转换为 16 kHz 单声道 PCM，随后在服务器本地运行 whisper.cpp。为后端挂载 whisper.cpp v1.8.4 的 `whisper-cli` 和多语言 `ggml-small-q5_1.bin`，并设置：

```dotenv
CANVAS_MUSIC_WHISPER_BIN=/opt/music-lyrics/whisper-cli
CANVAS_MUSIC_WHISPER_MODEL=/opt/music-lyrics/model.bin
```

生产容器内的二进制须能在目标系统运行，且后端用户需要对两个文件具有读取权限、对二进制具有执行权限。使用只读挂载。引擎依赖本地模型文件，未配置路径时旧歌仍可使用原有歌词播放。

对齐任务使用已有数据库队列和租约，每个相同归档音轨只保留一个任务。识别限制为全局单并发、最多 12 分钟或 64 MiB 的归档音频。音频不发往外部模型服务。单次失败保留原有时间轴，不影响歌曲生成、音频、封面和扣费。使用原词时，结果需要达到整首和逐行匹配要求；没有原词时，歌词内容由语音模型识别，可能出现听写偏差。

播放页对歌曲所有者提供 `GET` 和 `POST /api/v1/supdance/music/tasks/:id/outputs/:index/lyric-alignment`。状态返回为 `unavailable`、`idle`、`queued`、`running`、`succeeded`、`failed` 或 `cancelled`，成功时附带毫秒区间 `cues`。已有曲目归档记录无需迁移。
