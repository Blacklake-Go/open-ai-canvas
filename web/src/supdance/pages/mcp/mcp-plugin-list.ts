export interface McpToolItem {
    name: string;
    displayName: string;
    category: string;
    description: string;
    parameters: { name: string; type: string; required: boolean; desc: string }[];
    examplePrompt: string;
}

export interface McpPluginItem {
    id: string;
    title: string;
    name: string;
    category: "mcp" | "comfyui" | "cli" | "multimodal" | "ecosystem";
    categoryLabel: string;
    description: string;
    version: string;
    isOfficial?: boolean;
    isFeatured?: boolean;
    stars?: number;
    downloads?: string;
    tags: string[];
    quickInstall: string;
    githubUrl: string;
    docsUrl?: string;
    icon: string;
    coverImage: string;
    detailDocs?: {
        overview: string;
        features: string[];
        requirements: string[];
        changelog: string;
    };
}

export const MCP_CATEGORIES = [
    { key: "all", label: "全部生态", labelEn: "All Ecosystem" },
    { key: "mcp", label: "MCP 协议与 Agent", labelEn: "MCP & Agents" },
    { key: "comfyui", label: "ComfyUI 节点", labelEn: "ComfyUI Nodes" },
    { key: "cli", label: "命令行工具", labelEn: "CLI & Developer" },
    { key: "multimodal", label: "影视生成模型", labelEn: "Video & Image AI" },
    { key: "ecosystem", label: "资产与第三方集成", labelEn: "Integrations & Assets" },
] as const;

export const OFFICIAL_REPO_URL = "https://github.com/Blacklake-Go/open-ai-canvas";

export const OFFICIAL_MCP_TOOLS: McpToolItem[] = [
    {
        name: "create_storyboard",
        displayName: "智能分镜拆解",
        category: "编剧与导演",
        description: "输入剧情梗概或剧本段落，自动拆解为工业级分镜镜头序列，输出景别、运镜机位、光影氛围与镜头时长。",
        parameters: [
            { name: "script_text", type: "string", required: true, desc: "剧本文本或故事情节描述" },
            { name: "shot_count", type: "number", required: false, desc: "期望拆分的镜头数量（默认 4–8 镜）" },
            { name: "visual_style", type: "string", required: false, desc: "画面风格基调，如 Neo-Noir / 胶片质感" },
        ],
        examplePrompt: "请将以下剧情拆解为 6 个电影感分镜：雨夜天台对峙，镜头从远景霓虹慢推至主角眼部特写，保留情绪留白。",
    },
    {
        name: "generate_character_portrait",
        displayName: "角色一致性设定卡",
        category: "美术资产",
        description: "生成高精度多视角角色造型参考卡并绑定角色档案，保障跨镜头面部轮廓、发饰与服装的连贯性。",
        parameters: [
            { name: "character_name", type: "string", required: true, desc: "角色名称或剧组编号" },
            { name: "prompt", type: "string", required: true, desc: "外貌特征、年代服饰与光影描述" },
            { name: "angle", type: "string", required: false, desc: "主参考视角（正视图 / 侧面 / 45度）" },
        ],
        examplePrompt: "创建一名 26 岁东亚女侦探的三视图角色设定卡，深灰风衣与短发微卷，作为后续分镜一致性的主参考档案。",
    },
    {
        name: "render_video_shot",
        displayName: "动力学视频镜头生成",
        category: "视效生成",
        description: "按模型协议调度视频引擎，支持首尾帧参考、镜头运动描述词注入与高清出片队列跟踪。",
        parameters: [
            { name: "reference_image", type: "string", required: true, desc: "首帧或角色参考资产 URI / ID" },
            { name: "motion_prompt", type: "string", required: true, desc: "运镜轨迹与主体动作指令" },
            { name: "duration_seconds", type: "number", required: false, desc: "生成时长（支持 5 秒 / 10 秒）" },
        ],
        examplePrompt: "使用已锁定的侦探角色图生成 5 秒镜头：镜头缓缓推近面部，雨滴沿伞檐滑落，背景城市霓虹柔焦流动。",
    },
    {
        name: "compose_soundtrack",
        displayName: "多轨配乐与声音设计",
        category: "声音工程",
        description: "依据画面节奏与情绪曲线创作影视原声带，支持音乐风格锁定、分段长度匹配与分轨 WAV 导出。",
        parameters: [
            { name: "mood_tags", type: "string[]", required: true, desc: "情绪与配器标签，如 ['悬疑', '钢琴', '低音脉冲']" },
            { name: "target_duration", type: "number", required: true, desc: "音频目标时长（秒），用于对齐镜头" },
        ],
        examplePrompt: "生成 15 秒紧凑悬疑电影配乐，前段极简钢琴铺底，8 秒后接入脉冲节奏，适配深夜追踪画面。",
    },
    {
        name: "inspect_task_queue",
        displayName: "异步任务查询与资产入库",
        category: "管线控制",
        description: "安全轮询长耗时视频与多图生成任务状态，完成后自动拉取产物地址并归档到当前工作台画布。",
        parameters: [{ name: "task_id", type: "string", required: true, desc: "生成任务提交后返回的全局任务 ID" }],
        examplePrompt: "查询渲染任务 task_01hzx 的实时队列进度，完成后自动归档到当前项目素材库。",
    },
];

export const MCP_FAQS = [
    {
        id: "progress",
        question: "SupDance 官方 MCP Server 目前处于什么阶段？",
        answer: "当前核心协议 Schema、异步视频任务回调与 OAuth 鉴权边界正在紧锣密鼓构建中。本页展示的工具清单与配置片段为即将上线的标准协议预览；外部 MCP 连接器已优先在工作台 Agent 内投入使用。",
    },
    {
        id: "existing-mcp",
        question: "现在在 SupDance 工作台里已经可以使用哪些 MCP 能力？",
        answer: "在画布助手（Canvas Agent）中，平台已内置完整的 MCP 客户端与多租户安全连接管理：管理员与创作者可安全挂载第三方兼容 MCP 服务，并与画布节点、短剧分镜工具配合协作。",
    },
    {
        id: "clients",
        question: "正式上线后将支持哪些 AI 编辑器与客户端？",
        answer: "所有严格遵循 Anthropic Model Context Protocol（Streamable HTTP 与 stdio 传输）的客户端均可开箱即用，重点适配 Cursor、Claude Desktop、Windsurf、Cline 以及自研 Agent 运行时。",
    },
    {
        id: "auth",
        question: "对外暴露创作工作台能力时，积分与账号安全如何保障？",
        answer: "与主站采用同一套隔离沙盒、作用域令牌（Scoped Token）及积分预留核算管线。创作者可随时细粒度撤销单个客户端密钥，并设定单日额度上限与审计日志留存。",
    },
];

export const MCP_PLUGINS: McpPluginItem[] = [];
