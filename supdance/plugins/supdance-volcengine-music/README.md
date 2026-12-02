# 火山引擎豆包音乐

此包为 SupDance 系统渠道接入豆包音乐 v5.0 的人声歌曲能力。后台首次上传后，宿主会启用上传的协议。若需提前导入，可在插件管理页立即关闭协议，配置完成后再开启。在 `https://open.volcengineapi.com` 渠道的密钥表单配置有 `imagination` 权限的 AK/SK。添加音频模型并选择 `supdance-volcengine-music` 协议，上游模型填写 `v5.0`。火山侧需已有可用的预付费歌曲资源包。站内沿用现有音频报价，按实际采购和站内定价设置单次价格与可见用户组，先对测试组验证。

描述模式传 `Prompt`，自定义模式传用户有权使用的 `Lyrics`，每次输出一首 MP3。每次请求沿用火山原有版权检测。创建使用 `GenSongV4`，按 `QuerySong` 异步回查并将结果归档到 SupDance 素材库。渠道密钥和可见模型由后台单独配置。现有任务需继续查询时保留原协议发行包与凭据，直到任务终态。

部署后以已授权测试用户从音乐工作台报价、确认、生成、播放并下载，核对火山任务、站内音频和积分账单。WorkBuddy 使用同一站点的账号、报价和素材。 [人声歌曲 API](https://docs.volcengine.com/docs/audio-video-understanding-and-processing/generate-vocal-songs?lang=zh) · [任务查询](https://docs.volcengine.com/docs/audio-video-understanding-and-processing/query-task?lang=zh) · [公共鉴权字段](https://docs.volcengine.com/docs/Audiovideounderstandingandprocessing/Publicfields?lang=zh)
