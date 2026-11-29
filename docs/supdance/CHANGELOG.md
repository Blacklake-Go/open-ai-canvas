# SupDance Canvas — 定制维护变更日志 (CHANGELOG.md)

## 歌词人声对齐

局部唱词与原稿有出入时，达到整曲置信度要求的已确认唱词仍能入库。播放器显示已对齐的句数，并使用人声时间轴处理高亮、滚动和点击跳转。

音乐工作台的歌词、风格、封面与高级工具弹窗，以及播放队列和歌曲详情侧栏，使用当前界面语言朗读关闭按钮。

## 音乐工作台歌词任务

续写读取后端保存的结果并追加到草稿末尾，收起歌词浮窗后依然会回填。取消以服务端结果为准。取消被拒绝时，编辑器显示任务仍会继续和可能扣除积分的提示，并继续等待结果。

## 音乐插件 1.5.0

创作岛结果和音乐工作台中的已完成音轨可以进入独立播放页。页面复用首页创作岛的音乐卡、波形控件和主题变量，支持切换同任务音轨、快退快进、倍速、循环、静音和下载原音频。歌词随播放进度估算高亮，纯音乐显示专用状态。历史音轨继续遵循站点登录和资源归属规则。

## 公开页面八语

补齐法务标题、退款正文、价目表单位与关于页图示、按钮和无障碍标签。独立页和主站共用同一语言偏好；旧法务入口转到现行正文。

## 手机与弱网首页

默认语言的访客可在工作台加载期间直接输入创作草稿。完整编辑器就绪后接管草稿，保持深色默认和用户保存的主题选择。

## 官网冷启动与深色偏好

官网入口改为原生预加载，避免预检和浏览器分别下载同一启动资源。没有有效主题偏好的设备首帧使用深色，用户切换后保留所选模式。登录页移除 YINGCE STUDIO 角标。

## X 画布广告落地页归因

画布广告活动的三个地区语言组共用 X Sales 像素。测量桥兼容仍在缓存中的旧应用资源，并继续按浏览器保存的广告衡量同意状态初始化。

## 静态界面词包按需加载

生产构建按模块与语言拆分静态界面词包。打开页面时读取当前语言和已载入模块的词条。翻译管理页保留八语完整词表，已发布译文继续覆盖对应词条，撤销覆盖时恢复内置译文。

## 创作首页入口与加载

移除游客创作区内重复显示的五个快捷入口。直接打开创作首页时，并行准备工作区和创作页资源。生产构建只传输一次八语界面词典共用的词条键，启动不再重复重建基础译文。

## 首次创作引导

新用户可选择分镜示例并编辑。游客提交纯文本后，登录回到创作页时恢复当前标签页的草稿，仍需用户手动发起创作。

## 创作结果卡恢复原版

移除后来添加的模型标识与规格标签、固定提示词建议和重复操作。沿用原有的生成同款、预览、添加到画布与下载入口。

## Seedream 5.0 Pro 文生图画幅

RunningHub Standard Model 1.1.7 将该端点的画幅与分辨率档位一起转换为像素宽高，避免上游的 `resolution` 字段覆盖显式尺寸。1:1 的 1K 请求发送 1024 × 1024，2K 请求发送 2048 × 2048。

## 定价表社交媒体页脚

定价表和法务页面共用 HTML 页面后台的社媒链接配置和品牌图标。后台新增 Threads、Discord、Reddit 编辑字段，保留已有社媒项及其顺序。

## 恢复统一创作流程

图片生成回到创作对话，图片和视频结果在同一会话中展示。旧图片会话地址自动进入原有创作页。

## 创作、Agent 历史和 RunningHub 回归修复

创作结果按原任务从素材库恢复。Agent 自动归档保留仍有撤销快照的最新变更，异步删除对话使用完成时的会话状态。RunningHub 1.1.8 修正 MiniMax H3 Max 文生视频的画幅字段，悠船 V8.1 与 FLUX.3 文生图使用对应现价的规格。Nano Banana 2 Edit 的系统报价与任务准入要求参考图。X 双语 Sales 活动接入已有同意及充值归因流程。

## 游客首页工具入口

未登录时，创作首页主区域显示短剧制作、电商 Agent、图片生成、视频生成和音乐生成五项入口。侧栏读取后台工具开关。受保护的工具沿用原有登录和回跳流程。工作区顶栏积分采用上游默认金币图标，并继续支持主题自定义图标。

## 站点维护者信息

移除欢迎页和项目 README 的上游团队名录及附带资料，使用 `supdance` 维护者信息并提供本地 MIT 许可证下载。

## 图片工作台与全站完整性补齐

创作页图片模式跳转到独立 `/workspace/image` 工作台。补齐结果幂等物化入素材库、云端恢复按 storageKey 重建展示、网络中断自动重连不重复扣费、同步状态与冲突副本处理、技能引用展开、参数面板接模型能力合同、报价接服务端询价；直达入口竞态修复经真实浏览器复验。创作历史 settings 前后端 16 键对齐并保持布尔类型；MiniMax Music 补分离轮询与风格并入 prompt（包 1.1.3）；清理死 API 与死词条。验证：前端 4387 项、后端全量、真实 Chrome 75 URL 逐页验收与推送门禁全绿。

## 世界引擎

自由画布新增世界引擎的场景环境、程序化布景、轨迹和多段运镜。保留字幕、时间线、充值弹窗和 OpenAI 插件业务桥接。主迁移账本保持 112，官方素材账本保持 4。

## 积分中心结算展示

充值栏显示支付品牌简称。套餐卡片将总积分与所含赠送积分分行展示，积分图标采用灰白宝石。

## 上游 v1.8.7.1 源码集成

合入团队空间、模型请求插件版本锁定和画布更新。保留 SupDance 插件源码与挂载，主迁移账本增量到 112。验证与未覆盖范围见[升级记录](UPSTREAM_20261120.md)。

## 网站默认英语与八语覆盖

首次访问使用英语，设备保存的语言选择继续有效。价格页和素材署名页也读取设备偏好。启动恢复提示、法务中心、画布快捷键、外观编辑器和后台字段说明已纳入八语覆盖范围。

## 灵感中心策展与公开清单

- 页面管理新增灵感中心，将案例分类、首页精选与完整公开清单通过草稿、发布、历史版本管理。
- 手动清单只发布管理员选中的案例，默认按编排顺序显示。公开开关和逐条审核继续生效。详见 [操作与回滚说明](./INSPIRATION_CURATION.md)。
- 灵感详情在桌面并排展示完整封面与提示词，手机端上下排列。共享搜索框支持输入法组合与 Escape 清空，并接入八语清空文案。

## TikTok Login Kit Web

- 复用社交登录的授权状态、浏览器校验和账号绑定流程。TikTok 仅申请 `user.info.basic`，读取头像和昵称，按 client key 隔离登录身份。

## 邮件八语言与页面管理候选 1.2.0

- 邮件继承正式站点 Logo，页面自动核对品牌变化并保留未保存草稿；WebP 转换为保留图形的 PNG。
- 新增用户持久语言，覆盖八种原生语言、11×8 个内置模板、认证通知与实际消费报告。营销活动固定八语版本，周报要求明确的各语言运营正文。
- 原模型选择器插件保留 ID，名称改为「页面管理」，统一模型展示、HTML 页面与邮件中心；旧地址保留参数跳转。
- Schema 107 增量增加偏好、收据语言与活动语言映射；不重置既有数据。实现和验证见 `EMAIL_CENTER_LANGUAGES.md`、`EMAIL_CENTER_LANGUAGES_VALIDATION.md`，尚未生产发布或真实外发。

## 邮件中心候选 1.1.0

- 保留原插件身份，统一八个后台分区、真实 Logo 母版、系统邮件、四类营销内容与原 SMTP/发送记录。
- 加入草稿/发布/历史回滚、变量/保护模块校验、HTML 清洗、图片快照、联系人同意/退订、活动草稿和定时/暂停/取消。
- 认证代码只出现在保护正文，有效期来自真实挑战；营销默认关闭，未知 SMTP 结果不自动重发，退订头由 DKIM 覆盖。
- Schema 106 增量候选，不重置原 SMTP、模板、日志和通知偏好。实施与验证证据见 `EMAIL_CENTER.md`、`EMAIL_CENTER_VALIDATION.md`；不代表已部署或实际收件。

## 支付订单名额与对账状态修复

- 付款名额排除已过期未决订单，保留订单记录、历史插件依赖、查单和晚到支付幂等发放。
- 支付宝已验签无账单响应恢复正确错误语义；无账单且没有本地证据时允许空账单核对。
- 未实现账单下载的插件返回明确 `unsupported` 结果，后台八语展示、筛选和 CSV 同步，不伪报对账完成。
- 专项回归覆盖名额恢复、晚到付款只入账一次、签名无账单响应，以及不支持／空账单／未决订单／网络失败分层。线上结果另存交付记录。

## HTML 页面管理后台规范覆盖与功能修复

- 已发布 `v1.8.5-supdance.4-html-admin`，本地门禁 13 项零失败、前端 3943 项通过，云端检查与双架构镜像成功。线上后台桌面／手机明暗主题、两个弹窗与六语法律页已核对，Schema 102 不变；备份、回退和剩余人工范围见 `HTML_PAGE_MANAGER_RELEASE.md`。

- 按 V2 设计规范统一后台令牌、明暗主题、弹窗、开关、响应式布局、焦点与控件标签，文案接入六语种词条。
- 修复页面保存覆盖页脚草稿、正则格式化破坏 HTML、预览脚本获得宿主同源权限、新建页面默认发布和初始加载失败仍可保存等问题。
- 增加未保存离开提醒、路径与内容校验、格式化竞态保护；公开链接仍只读取已保存的发布内容。验证及回退见 `HTML_PAGE_MANAGER.md`，生产部署单独验收。



## 法律文本与六语言页面

- 登录协议入口跳转已发布为 `login-terms-link-20261113`，新标签打开 `https://www.supdance.com/terms`。构建及五项协议相关测试通过；Chrome 通过生产前端转发核对真实链接及默认未勾选状态。

- 登录页脚分隔横线已移除并发布至 `login-footer-no-line-20261113`；构建通过，Chrome 通过生产前端转发确认页脚 borderTopWidth=0px，备案链接仍为零。

- 登录页脚横排修正版已部署至 `login-footer-horizontal-20261113`：短版权和四个法律/支持链接同一行，认证页备案移除。构建与八项检查通过；Chrome 通过生产前端本地转发实测英文链接同一横排、备案数为零、视频继续播放。

- 登录外壳修正已发布为 `login-layout-20261113`：移除播放徽章、静音自动循环播放，认证页脚版权、链接、备案分层排列。生产构建与八项设计系统检查通过。通过仅本机可访问的 SSH 转发读取相同生产前端，避开既有登录 Cookie；Chrome 实测中文、英文链接均44px高且不拆行，视频 muted=true、autoplay=true、paused=false 并有播放进度。旧版与环境备份保留。

- 标准 Logo 及明暗页脚已部署至 `footer-logo-20261113`，使用用户原始 PNG 并保留比例。深色反色为白色字标、浅色保留黑色字标，页脚背景和文字同步切换。生产构建及十四项相关检查通过；Chrome 确认定价页深色图片正常、浅色滤镜关闭，以及应用隐私页白底黑字标。旧发布与配置备份保留。

- 定价表静态页脚同步三列导航、黑底白色链接与简洁版权；移除旧 ONE 工具及订阅模块，六语专项测试六项通过。静态文件同步活动发布目录与站点目录，保留原文件备份，无需重启服务。生成脚本刷新价格时保留已维护页脚。

- 页脚订阅模块替换为“法律与支持”竖排列，七项入口含定价表、MCP 与客服；三列导航保持统一样式。构建及十二项相关检查通过，前端发布目录为 `footer-legal-column-20261113`，上一版及配置备份保留。

- 页脚精简版已部署至 `footer-refine-20261113`：移除法律正文重复页脚，版权底栏仅保留品牌年份与备案，导航扩展为十一项真实工具。生产构建、21 项专项检查通过；Chrome 已核对 AUP 页 `main footer` 数量为零、十一项中文链接与精简底栏，英文工具名称同步显示。上一版及发布配置备份保留。

- 后续已按用户授权部署前端至 `legal-six-language-20261113`；保留旧版 `music-ui-8a791236` 与发布环境备份。容器启动发布资源期间出现短暂 502，启动结束后入口恢复 200。
- Chrome 实测服务条款与隐私政策共十二个语言页面均显示十节正文；中文页面已无个人姓名。页脚计算样式为黑色背景与白色链接，核心工具链接为本站路径。生产构建及 21 项专项检查通过；移动端和亮色主题未在本轮完成实机验收。源码尚未提交或推送。

- 重写服务条款与隐私政策，各十节，覆盖本站文字、图片、视频、音乐及画布服务，适配当前中英法德日韩正文。
- 删除法律正文、元信息、页脚及新建 HTML 模板中的个人姓名和个人经营身份；保留 Supdance 品牌及支持邮箱。
- 统一公开路由与独立 HTML 内容来源，修复法德正文回退英文；HTML 模板使用无脚本、系统明暗及打印布局。
- 本地类型检查通过；法律内容、HTML 模板及设计系统专项共 21 项通过。未发布生产，未改写数据库中已保存的自定义 HTML，真实浏览器验收见待测试清单。



## 简洁模型选择器 1.1.0

- 桌面菜单从 560px 收到 480px，保留 144px 品牌栏；右侧列表由 392px 收到 312px，说明换行并在桌面独占一行，价格保留独立位置。
- 审校 92 个模型条目的说明，以输入类型与创作用途替代口号；移除当前仅开放至 4K 的编辑模型展示名称中的 8K 字样。
- 核对依据和回退方式见 `MODEL_PICKER_COPY.md`。已上线并通过桌面/手机明暗主题、平板布局与数据保全检查，结果和边界见 `MODEL_PICKER_ACCEPTANCE.md`。

## supdance/v2026.11.12.2 — 音乐插件 UI

- 音乐后台统一使用宿主管理页外壳、导航、设置卡、指标与浮层；前台复用站点颜色、圆角、选中态及交互令牌，完善手机触控和焦点样式。
- 线上 Web 已发布代码 `8a791236`；保留当前后端、数据库及计费协议。真实登录 Chrome 验证前后台各自桌面与手机的亮暗主题，共八种组合，并复验后台导航及三个辅助弹窗。
- 本地推送门禁 13 项零失败；远端质量检查和镜像发布成功。六语长文案、平板、真实设备软键盘及收费生成不计入本次已验收范围。

## 灵感大厅合规隔离

- 扩展原模型选择器灵感开关，统一保护页面、公开数据接口及本站缩略图；增加首页展示和默认开启的合规锁。
- 历史内容默认待审核，批准需要授权依据并绑定内容摘要，支持封面替换；变更内容失去公开资格。
- 原始目录保留在源码和私有归档，生产构建不再复制原始灵感 JSON 与缩略图。提供不会重新暴露历史内容的应急隔离及回滚保护。
- 本条为实现记录；实际测试、部署、外部源站限制及 Waffo 状态以独立执行报告为准。

## v1.8.4.1-supdance.1 候选

- 合并上游 v1.8.4.1，本站 Schema 目标为 99；保留既有插件与二次开发，新增迁移顺延并保持既有名称和 checksum。
- 保留画布多段媒体剪辑、选中视频合并和上游图片对比；短剧造型及参考图片字段补齐原生六语词条。
- 保留上游删除的时间线、字幕、剪辑插件，以及 Markdown、HTML、SVG、图表和对比节点。
- 尚未执行生产迁移或部署。详细冲突处理与验证范围见[源码合并记录](./UPSTREAM_V1_8_4_1_SOURCE_MERGE.md)。

## v1.8.3-supdance.1

- 合并上游 v1.8.3 和已发布生产定制。合并范围、迁移映射与语言覆盖见[源码合并记录](./UPSTREAM_V1_8_3_SOURCE_MERGE.md)。

## 模型选择器手机品牌与音乐版本

- 旧菜单的手机单列样式与简洁菜单隔离，图片、视频、音乐及文本保留品牌栏。
- 独立音乐工作台使用共享模型菜单，显示完整版本、简介和积分报价；不可用型号及忙碌状态受控，生成与支付流程保持原合同。

## Waffo 企业版沙盒插件

- 使用官方 Go SDK 与现有支付 RPC 接入整页一次性充值收银台，指定账号可用，正式收款关闭。
- 宿主支持签名通知应答、下单交易号提前绑定与未知结果原请求号查单，复用原有金额校验和幂等账本。
- SDK、仓储及相关宿主专项测试通过；真实收银台和设备钱包验收范围以 `.waffo/integration-manifest.json` 为准。

## Waffo 重审所需的生成前安全筛查

- 生产 Compose 显式透传既有 Waffo 筛查配置，沿用最终图片、视频提示词的强校验入口与失败退款路径。
- 隐私政策补充生成前向 Waffo 发送文本提示词的六语说明。申请须以生产开关、公开页面及真实扫描结果验收后提交。
## 视觉引擎页面规则与原生回退

- 页面规则与已发布配置选择同一预设时，沿用发布色值，再应用页面自定义令牌。页面深度与动效规则同步应用到 AntD 和启动加载入口。
- 模型选择器的精简总开关关闭时恢复宿主展示。开启后，渠道信息、采样状态和卡片布局分别受各自选项控制，菜单列宽由宿主的响应式规则管理。
- 原生预设、后台与正式非 Classic 皮肤沿用宿主加载入口。上游合并门禁覆盖视觉配置发布、页面规则、主题契约和启停回归。

## 视觉引擎宿主能力适配与热插拔

- 以宿主能力决定视觉运行时启用条件，修复版本升级后已发布配置未生效。停用、卸载或能力缺失时，主题、AntD、画布和浮层回退至宿主。已打开的浮层随发布和启停更新，保持显式样式参数的合并顺序。
- 发布修订和草稿基线独立跟踪。相同修订轮询复用现有运行配置，丢弃草稿后采用最新已发布修订。升级检查覆盖应用挂载、控制台路由、主题回调和浮层扩展。

## 视觉引擎 1.8.0 宿主适配

- 修复宿主升级到 1.8.0 后版本检查拦截主题运行时的问题。使用现有发布配置通过本地工作台、画布及登录弹窗的明暗主题验收。生产待发布后复核。

## v1.7.4-supdance.8

完整合并上游 v1.7.3.7 与 Schema 82；使用原生中英法德日韩语言、共用登录面板。移除旧全页 DOM 翻译与上游词条覆盖，扩展词条使用原生 i18next 独立 namespace。保留音乐、社交登录、品牌、法务与视觉引擎。验证及发布边界见 `NATIVE_I18N_UPSTREAM_SYNC.md`。

网站集成补充音乐1.3.0／RunningHub1.1.2、电商与小说改编六语、访客入口与页脚、原有模型与法律模板品牌行为。业务 Schema 83 增加文本上下文售价／成本分档与一小时缓存写入子集；公开价表补齐25条文本计费项目。Waffo生成前提示词筛查默认关闭，商户配置、外发授权和运行验收独立记录。具体证据与未完成项见 `SITE_CLOSURE.md`。


本文件专用于记录 SupDance 二次开发架构、扩展模块、自定义插件与上游版本同步记录。上游核心功能变更请查阅仓库根目录 [`CHANGELOG.md`](../../CHANGELOG.md)。

---

## 音乐工作台 1.2.1 — 平台渠道与真实账务

- 修复与上游通用素材恢复的重复写入冲突：音乐任务素材统一由后端创建稳定 ID，移除前端随机副本桥接，历史恢复和轮询不再新增素材。已有重复条目保留，避免未检查引用就删除用户数据。
- 独立音乐工作台使用后台配置的音乐目录、统一音频任务与实时报价；移除固定供应商目录、按秒假估价及未支持的转码下载入口。
- RunningHub Standard 1.1.1 支持 Suno、Mureka 和 MiniMax Music 的独立字段映射，过滤 Suno 封面及空 URL 文本。
- 创作页音乐模型按品牌归组去重，增加目标时长滑块；音乐结果使用正确文案和可收缩播放器标题。
- 保留旧音乐专用服务与历史表，不迁移历史账本；当前候选的运行态范围以待测试清单为准。
## 音乐工作台 1.3.0 候选 — 主站任务、归档与统一后台

- 独立音乐工作台使用后台配置的音乐目录、统一音频任务与实时报价；移除固定供应商目录、按秒假估价及未支持的转码下载入口。
- RunningHub Standard 1.1.2 对已接通的 Suno/Mureka 音乐操作使用分离轮询，保留真实歌词换行、独立风格与原生 instrumental，过滤封面和无 URL 文本。
- 工作岛按能力展示表单、实时费用与余额，提供作品分组、详情、单一播放器、窄屏切换和六语词条，不承诺未接通时长、人声或转码。
- 统一后台接入主站任务和实际账务；原测试器跳转显示报价的测试中心。旧日志回执只恢复查询及归档；生命周期事务与卸载保留配置、作品、用户偏好和流水。
- 本地真实 A/B 生成共结算 27.8 积分，生产未发布。执行范围、浏览器下载策略限制和未验项见 `music-studio/VERIFICATION.md`。

## v1.7.4-supdance.7 — 完整上游同步

- 修复画布快照节流把同步准备开销计入最短间隔的问题；真实请求间距仍遵守配置，不放宽测试断言。
- 修复取消意图已保存后清理阶段的并发 revision 冲突，使用有界重读重试，保留幂等事件、已提交媒体任务和原有账务策略。
- 合并正式版 v1.7.3.5 与 main@8de0a239，目标 Schema 81，保留 SupDance 插件、Codex 连接和前期 UI 适配。
- 新增独立多语言桥接：插件发布词条优先，保留繁体中文/西班牙语和停用中文回退；同步上游支付/TOS 新合同。
- PostgreSQL 备份恢复、迁移和运行态部署分别验收，结果见完整集成记录；真实计费与外部 OAuth 不属于本次自动验证范围。

## v1.7.4-supdance.6 — 国际化插件 1.2.0

- 新增源码 AST 增量扫描、源文/译文 hash 基线、静态引用检查、上游 Release 差异报告及无付费字段草稿；可选模型补译需要明确字符预算和独立受控配置。
- 后台翻译更新中心支持草稿编辑、六语种校验、审核发布、人工锁定和最近十次发布前快照恢复。所有词条写路径共享行锁，发布/回滚与审计原子提交。
- 前后端生成脚本直接加载模块，避免格式化后漏读；修复零预算扫描门禁、连续 DOM 批次丢失、部分语种更新覆盖人工翻译，增加 alt、显式 key、用户内容隔离及语言包错误反馈。
- 插件版本、公开 bundle、导出版本与应用版本同步更新；数据库不新增表或 schema 迁移，使用独立 SystemSetting 键。
- 验证与部署结果以本次交付记录为准；未执行真实付费模型补译。

## v1.7.4-supdance.2 — 上游 v1.7.3.4 集成

- 从已提交发布分支 v1.7.4-supdance.1 合并上游 dc035d51，保持三个自定义插件的业务逻辑、清单和已保存配置合同；原有检查问题仅做格式、字号 token 与测试时钟/超时修正。
- 保留多语言挂载点、社交登录和音乐工作台路由；后台采用上游分组导航并保留插件管理入口。
- 本机 Codex 连接器迁入 Agent 设置「工具与连接」，与新增云端消息队列分别派发。
- 上游数据库版本为 78。本记录为源码集成，生产备份、恢复、迁移、部署与真实业务验收另行执行。
- 并行插件任务的未提交代码和未发布修复分支不纳入本次集成。
- 详细边界、冲突处理和部署要求见 [源码同步记录](./UPSTREAM_SYNC_v1.7.3.4.md)。

## [supdance/v2026.11.01.1] — 2026-11-01

### 浏览器 UI 验收驱动的插件生效判定修复（P1）
- **现象**：登录后访问 `/toolbox/music` 被 `RequirePlugin` 整页拦截为"Supdance音乐音频生成已停用"，侧栏"音乐生成"入口与创作岛"音乐"药丸同时消失；而服务端 `/api/plugins/status` 中 `supdance-music-generation.effectiveEnabled=true`。
- **根因**：路由守卫与入口显隐读取了错误的插件身份——别名 `music-generation`（后端曾为其登记幽灵策略，服务端状态默认未激活）或本地安装记录（`ensurePlugin` 新建记录默认 `enabled=false`），未以服务端 `effectiveEnabled` 为权威结论。
- **修复**：
  - `web/src/stores/use-plugin-store.ts` 新增 `selectPluginEffectivelyEnabled(pluginId, unknownFallback)`，统一判定顺序：服务端 states → 运行时 statuses → 本地安装记录 → unknownFallback。
  - `web/src/components/auth/require-plugin.tsx` 改用统一选择器（服务端状态未就绪时放行，后端 `CheckMusicTaskAdmission` 仍是最终准入闸门），停用文案区分"用户可自行开启（前往插件中心）"与"管理员统一停用"。
  - `web/src/router.tsx`、`web/src/components/layout/workspace-sidebar-nav.tsx`、`web/src/pages/create/creation-workspace.tsx` 统一改用清单 id `SUPDANCE_MUSIC_PLUGIN_ID`。
  - 后端移除幽灵别名策略 `PluginSupDanceMusicAlias`（`backend/internal/app/supdance_music_plugin.go`、`backend/internal/service/aliases_supdance.go`），`/api/plugins/status` 不再暴露无清单、无入口、默认未激活的 `music-generation` 身份。
- **登记**：新增补丁 ID `supdance-music-plugin-gates`，同步 `SUPDANCE_UPSTREAM_PATCH_REGISTRY`、`supdance/config/baseline.json` 与 `docs/supdance/CUSTOMIZATIONS.md`。
- **验证**：真实 Chrome 验收 `/toolbox/music` 暗/亮两主题三栏工作台渲染、"停用 → 守卫页 → 再启用"回环、`/create` 音乐药丸与侧栏入口恢复；`web/test/supdance-*` 10 个文件 70 项通过；`bun run typecheck` 通过；`backend go build ./...` 与 `go test ./internal/app/... ./internal/service/... ./internal/supdance/...` 通过。

### 生产发布（先演练后切换）
- **发布内容**：`bc5ebcf7`（`supdance/main`）以服务器本地构建镜像 `supdance-canvas-backend:bc5ebcf7` / `supdance-canvas-web:bc5ebcf7` + 宿主发布产物 `yingce-backend-1.7.3-supdance-v4` / `releases/1.7.3-supdance-v6` 上线 `43.133.253.76` 主栈 `y-supdance-canvas`；`yingce-agent` 镜像与其余 `.env` 键未变更。
- **门禁**：隔离演练栈（`127.0.0.1:3270/3271`，独立数据库与卷）先完成 `migrate` 与真实浏览器验收；生产 `pg_dump` 恢复到演练库后执行新镜像 `migrate-schema up`，迁移台账与生产逐行一致 → 本次发布零 Schema 变更；切换前完成数据库 custom-format + plain 双备份。
- **验证**：生产 `/api/health/ready` 为 `v1.7.3` / `schema 77/77 ready`；`https://www.supdance.com/toolbox/music` 真实浏览器渲染工作台；`/api/plugins/status` 仅返回 `supdance-music-generation`（幻影别名消失）；旧入口 chunk 仍保留可访问。完整坐标、回滚方式与遗留风险见 [`DEPLOYMENT.md`](./DEPLOYMENT.md) 第 4 节。

## [supdance/v2026.10.31.1] — 2026-10-31

### 自研插件规范化审计与上游兼容性加固 V2.0
- **插件显示名称规范化（内部唯一 ID 保持不变，无数据迁移）**：
  - `supdance-social-auth`：`第三方社交统一登录 (Social Auth)` → `Supdance社交登录配置`。
  - `supdance-music-generation`：`AI 音乐生成 (Music Studio)` → `Supdance音乐音频生成`。
  - `supdance-i18n`：`站点多语言与实时词条中心` → `Supdance国际化`。
- **版本升级（SemVer MINOR：`1.0.0` → `1.1.0`）**：三个插件的前端 Manifest、`supdance/plugins/*/manifest.json` 包清单、后台词条导出回退版本与 `docs/content/docs/plugins/music-generation-lifecycle.mdx` 示例同步升级；`publishedAt` 保留原值，`updatedAt` 更新为 `2026-10-31`。
- **清单契约统一**：`supdance-social-auth` 前端 Manifest 由 `yingce.plugin/v1` 升级为 `yingce.plugin/v2`，补齐 `minHostVersion: 1.7.1`、`runtime: { backend: declarative, web: declarative }` 与后台配置命令声明（`supdance-social-auth.admin-settings`），三个插件自此遵循同一套标准插件结构；包清单权限声明与前端 Manifest 对齐为 `canvas.read`。
- **兼容性登记表补全**：`docs/supdance/PLUGIN_COMPATIBILITY.md` 补齐 `supdance-social-auth` 与 `supdance-music-generation` 登记行并更新 `supdance-i18n` 版本与测试证据。
- **文档体系**：新增 `docs/plugins/` 插件规范目录（README、PLUGIN_COMPATIBILITY、PLUGIN_LIFECYCLE、PLUGIN_VERSIONING、UPSTREAM_UPDATE、PLUGIN_AUDIT_REPORT、PLUGIN_TEST_REPORT），与 `docs/supdance/` 既有文档交叉引用、不重复不冲突。
- **验证**：`web/test/supdance-*` 10 个测试文件 70 项全部通过（含清单挑战者、生命周期升级/降级拒绝、扩展隔离与上游补丁注册表对齐校验）；`backend go test ./internal/supdance/...` 全部通过；`bun run typecheck` 通过；未改动任何上游核心源码文件。

## [supdance/v2026.10.29.1] — 2026-10-29

### 上游基线深度同步
- **Tag**: `v1.7.3`
- **Commit**: `0a6f7c4d345d75e9f5f596644c88410e63bb1bc6`（含正式 Release `v1.7.3` 与最新修复）
- **Database Schema**: `77`

### 深度升级与插件适配 (Upgrade & Plugins Adaptation)
- **上游核心功能深度集成**：
  - 合并上游 `v1.7.3` 官方 Release 及后续提交（22 个 Commit，419 个变更文件），包括：
    - Schema 75-77：用户分组体系、分组渠道权限、模型倍率与多币种计价（`models_user_group.go` 等）。
    - 短剧精修画布投送与采用、分集方式、制作台并行出片与提示词参考图引用约束。
    - 云端 Agent 个人记忆文件（`agent_memory_document`）、技能目录自动发现与推荐安装、回复选项卡与右侧停靠。
    - 全站统一墨色主按钮与实体次要按钮规范（`button-tokens.css`）。
    - 插件宿主素材上传、幂等交单与分离式回查。
    - xAI 视频协议嵌套 video.url 结果提取及 Pi 工具批次查看图片补送修复。
- **两大自研插件深度适配与兼容保障**：
  - **站点多语言与实时词条插件 (`supdance-i18n`)**：
    - 适配上游新增的用户分组体系（`<UserGroupAvatarRing>`、`<UserGroupBadge>`）、个人记忆文件面板、短剧精修画布及导航栏重构。
    - 词典新增 `admin.user_groups`、`admin.user_group_manage`、`admin.user_group_badge`、`settings.agent_memory_doc`、`projects.drama_refine_canvas`、`projects.drama_send_to_canvas`、`projects.drama_apply_canvas`、`projects.drama_parallel_produce`、`projects.drama_episode_split`、`skills.recommend_install` 等核心词条并覆盖全部 6 国语言（简中、英语、繁中、日文、韩文、西语）。
    - 保留全站动态 DOM 翻译观察器 (`dom-observer.ts`)，对上游所有新增页面与动态卡片提供零侵入自动翻译支持。
  - **统一第三方社交登录插件 (`supdance-social-auth`) 区域识别与热插拔重构**：
    - 彻底移除前台登录页用户区域切换按钮（「当前显示国内渠道 · 切换至国际登录」及空白态切换），前台严格依服务端高精度 IP 判定结果直接呈现，杜绝用户手动越界。
    - 根治 IP 误判技术根因：废除原粗暴 `/8` CIDR 段（修复日本、韩国、澳大利亚、新加坡等海外公网 IP 误判大陆问题），构建基于 APNIC 官方授权数据的高精度内存二分查找库（IPv4 匹配平均耗时 <20ns，零堆内存分配；IPv6 全面覆盖中国电信、中国移动、中国联通与教育科研网前缀）；支持 Cloudflare、AWS CloudFront、阿里云 CDN 等多边缘权威国家标头，港澳台（HK/MO/TW）及海外 IP 严格归入国际渠道。
    - 严格遵循插件热插拔规范：后端新增 `SocialAuthPluginAvailable()` 平台守卫，后台停用插件时前后台双向即时熔断；公开接口收敛为仅返回当前访客合规渠道，禁止泄露异区渠道配置。
    - 登录页表单联动：无可用渠道或插件停用时干净收起分割线，绝不悬挂多余视觉元素。
    - 8 大平台（微信、QQ、抖音、B站、Google、X、Instagram、TikTok）及 IP 分区检测机制运行稳定。
- **治理与基线对齐**：
  - 更新 `supdance/config/baseline.json` 与 `UPSTREAM_BASELINE.md` 至 `v1.7.3`（Schema 77）。
  - 更新 `web/src/supdance/adapters/compatibility.ts` 的 `SUPDANCE_HOST_VERSION` 至 `1.7.3`，并更新所有补丁基线。
  - 运行并通过全站 2910+ 前端测试与后端全量测试套件，Prettier 与 ESLint 检查全部通过。

## [supdance/v2026.10.27.1] — 2026-10-27

### 上游基线
- **Tag**: `v1.7.1`
- **Commit**: `89fcb53fd65969cb58ae1eba5d18381db51819d1`
- **Database Schema**: `71`

### 新增与初始化 (Added)
- **Git 维护体系**：
  - 配置 `origin` (`Blacklake-Go/open-ai-canvas`) 与 `upstream` (`ddcat-ai/open-ai-canvas`) 双远程并恢复完整提交历史。
  - 建立 `supdance/main` 长期产品主分支与 `supdance/v2026.10.27.1` 附注发布标签。
- **SupDance 独立扩展架构 (`Upstream Core + SupDance Extensions + Compatibility Adapters`)**：
  - 前端扩展命名空间 `web/src/supdance/`：包含 `supdance-studio` 三层令牌主题预设 (`theme/supdance-skin.ts`)、路由防冲突合并与插件 Manifest 兼容校验及上游补丁注册表 (`adapters/compatibility.ts`)、功能开关注册表 (`registry/index.ts`)。
  - 后端扩展命名空间 `backend/internal/supdance/`：包含表名前缀 (`supdance_`) 与插件 ID 前缀 (`supdance-`) 领域约束 (`domain/extension.go`) 及宿主 API 兼容性适配器 (`adapters/compatibility.go`)。
  - 自定义插件模板：`supdance/plugins/supdance-workflow-assistant/`（遵循 `yingce.plugin/v2` 清单契约）。
- **自动化上游同步与 CI 门禁**：
  - 新增 `supdance/config/baseline.json`、`tools/supdance/check_upstream.py`、`tools/supdance/prepare_integration.sh` 及单元测试 `tools/supdance/test_check_upstream.py`。
  - 新增 `.github/workflows/supdance-upstream-sync.yml`，支持每日定期检查上游正式 Release、生成 `UPSTREAM_UPDATE_REPORT.md` 报告及运行前后端扩展隔离测试。
- **本机 SupDance Canvas Agent (Codex) 连接器**（移植自 `6825bcd8`）：
  - 在 `v1.7.1` 云端 Agent 面板底部接入本机 Codex 连接器发现、配对、SSE 流与对话控制。
- **站点多语言与实时词条中心插件 (`supdance-i18n`)**：
  - 支持在后台「插件管理」(`/admin/plugins`) 一键开启或关闭，停用时卸载顶栏入口并无损回滚全站 DOM 为默认简体中文。
  - 在站点右上角（工作台顶栏、登录注册页、自由画布顶栏、管理后台顶栏）挂载语言切换图标，覆盖简体中文 (`zh-CN`)、英语 (`en-US`)、繁体中文 (`zh-TW`)、日文 (`ja-JP`)、韩国语 (`ko-KR`)、西班牙语 (`es-ES`) 六大语种。
  - 采用混合响应式 i18n 架构（Key-Value 词典 + ICU 参数插值 + Ant Design `ConfigProvider` Locale 联动 + `WeakMap` 零侵入响应式 DOM 观察器）。
  - 新增后台「语言管理设置」页面 (`/admin/i18n/settings`) 与「多语言词条与字段修改」页面 (`/admin/i18n/entries`)，支持随时在线编辑或新增六语词条并实时热生效，支持 JSON 词库导入导出。
- **维护文档体系 (`docs/supdance/`)**：
  - 建立 `INITIAL_AUDIT.md`、`WORKSPACE.md`、`ARCHITECTURE.md`、`UPSTREAM_BASELINE.md`、`UPSTREAM_SYNC.md`、`CUSTOMIZATIONS.md`、`PLUGIN_COMPATIBILITY.md`、`DEPLOYMENT.md`、`RECOVERY.md` 与 `CHANGELOG.md`。
# 全站过渡动效开关

- 补全视觉引擎现有 `motion.enabled` 总开关，新配置默认关闭；覆盖 CSS 与现有 Motion 库，停用插件时清理，页面规则不能重新开启。
- 关闭时复用上游 Logo、三点与「正在打开页面」加载组件，跳过插件额外恢复动画；未新增上游没有的路由动画。
- 保留已有发布配置，无数据库迁移；实际页面与服务器发布仍待验收，详见待测试清单。
## X 付款成功衡量接入

- 用户同意后的 X Pixel 与 Purchase 事件，独立文档隔离工作台 URL；金额和币种来自服务端确认的订单，去重摘要不暴露内部订单号。
- 沙盒、历史、未确认与无效金额订单不发送；广告衡量失败不改变支付结果。
- 新增六语言同意与撤回入口，更新隐私说明；测试、部署和真实购买验收分别记录在 `X_PURCHASE_MEASUREMENT.md`。
## 上游 main 集成候选

- 基于当前已上线八语言版合并 `3979305c`，保留 SupDance 定制。数据库目标为 Schema 105，历史 1–102 保持。
- 验证与部署状态见 [更新记录](UPSTREAM_20261114.md)，不以源码合并推断生产已切换。

个人中心使用局部中性色，创作首页在返回时退出历史对话。后台语言管理共用系统语言列表并可保存站点配置。插件安装、卸载和启停通知各标签页，页面管理的 HTML 和邮件模块跟随各自的插件状态。
