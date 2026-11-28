import type { AppLocale } from "@/i18n/locales";

export type GuidePlatform = "doubao" | "workbuddy" | "grok" | "deepseek" | "qoder" | "antigravity" | "trae" | "traework" | "chatgpt";
type WorkBuddyRoute = "connector" | "buddy" | "expert" | "skill";

type GuideCopy = {
    all: string;
    official: string;
    availability: string;
    account: string;
    agentAccount: string;
    confirm: string;
    workbuddyChoices: string;
    workbuddyToken: { title: string; prepare: string; run: string; paste: string };
    install: Record<GuidePlatform, string>;
    workbuddy: Record<WorkBuddyRoute, [title: string, description: string]>;
};

export const guideCopy = {
    "en-US": {
        all: "All integrations",
        official: "Platform documentation",
        availability: "Candidate setup. Use an endpoint or package provided for your test environment.",
        account: "Sign in to SupDance when prompted and approve access. Start by asking for your project list.",
        agentAccount: "Give the agent an account-scoped SupDance credential through its secure configuration, then test a project-list call.",
        confirm: "Before submitting a generation, review the credit quote and confirm the request.",
        workbuddyChoices: "Choose your WorkBuddy entry point",
        workbuddyToken: {
            title: "Get a WorkBuddy access token",
            prepare: "Get the SupDance token ZIP, HTTPS MCP address and public client ID from your administrator. Extract the ZIP and open its folder in a terminal with Bun installed.",
            run: "Run this command with the supplied address and ID. Confirm the SupDance account in your browser to copy the token.",
            paste: "Paste the token into the WorkBuddy password field. It expires in about 30 minutes. Run the command again to get a new token.",
        },
        install: {
            doubao: "For preview, create or open a plugin project in the Doubao Open Platform and upload the SupDance candidate package. After publication, install it from the Doubao Plugin Store.",
            workbuddy: "For creation in a regular chat, open WorkBuddy’s Connectors area and add the SupDance OAuth connector when it is available to you.",
            grok: "In Grok Connectors, choose New Connector, then Custom. Enter the publicly reachable HTTPS MCP URL supplied for SupDance.",
            deepseek: "Use the SupDance agent adapter in an app that calls the DeepSeek API. Give the model the adapter’s function definitions and have the app dispatch tool calls to the adapter.",
            qoder: "In Qoder, open Extensions and Plugins, then upload the SupDance Plugin ZIP. Open its connector settings to link your account.",
            antigravity: "Extract the SupDance plugin package and install the directory with agy plugin install. Open its MCP server from Installed plugins to connect.",
            trae: "In TRAE IDE, go to Settings, MCP, then Add manually. Merge the TRAE IDE entry from the SupDance MCP configuration.",
            traework: "In TraeWork’s MCP settings, choose the runtime used by the task, then add the SupDance TraeWork configuration manually. Cloud tasks require a publicly reachable HTTPS endpoint.",
            chatgpt: "Open SupDance Studio in ChatGPT once the app is available to your account.",
        },
        workbuddy: {
            connector: ["OAuth connector", "Create from a regular chat. Connect your existing account to quote, submit and track generation tasks."],
            buddy: ["Buddy app", "Use a dedicated workspace with product-image, advertising and storyboard workflows. Open the app and bind the built-in SupDance connector."],
            expert: ["Expert", "Call the SupDance Creative Director from the expert marketplace for guided creative work. Connect SupDance when the expert asks."],
            skill: ["Skill", "Install the SupDance skill in the skill marketplace to draft prompts and shot plans. Connect SupDance when you need a quote or want to generate."],
        },
    },
    "zh-CN": {
        all: "全部集成",
        official: "平台文档",
        availability: "这是候选接入。请使用为你的测试环境提供的地址或安装包。",
        account: "按提示登录 SupDance 并授权。可以先查询自己的项目列表，确认连接成功。",
        agentAccount: "在 Agent 的安全配置中填入限定账号的 SupDance 凭据，再测试查询项目列表。",
        confirm: "提交生成前，请核对积分报价并确认请求。",
        workbuddyChoices: "选择你的 WorkBuddy 入口",
        workbuddyToken: {
            title: "获取 WorkBuddy 访问令牌",
            prepare: "向管理员取得 SupDance 令牌版 ZIP、HTTPS MCP 地址和公开客户端 ID。解压 ZIP 后，在已安装 Bun 的终端中进入该目录。",
            run: "将下列命令中的地址和客户端 ID 替换为管理员提供的值。运行后在浏览器确认 SupDance 账号，令牌会复制到剪贴板。",
            paste: "将令牌粘贴到 WorkBuddy 的密码字段。令牌约 30 分钟后到期，届时重新运行命令即可获取新令牌。",
        },
        install: {
            doubao: "预览时，在豆包开放平台创建或打开插件项目，上传 SupDance 候选包。发布后可从豆包插件市场安装。",
            workbuddy: "想在普通对话里直接创作，可在有权限时，从 WorkBuddy 的连接器区添加 SupDance OAuth 连接器。",
            grok: "在 Grok 连接器中选择 New Connector，再选 Custom，填入提供给你的 SupDance 公网 HTTPS MCP 地址。",
            deepseek: "在调用 DeepSeek API 的应用中使用 SupDance Agent 适配器。把适配器的函数定义交给模型，由应用将工具调用转发给适配器。",
            qoder: "在 Qoder 的「扩展 → 插件」上传 SupDance 插件 ZIP，然后打开连接器设置。",
            antigravity: "解压 SupDance 插件包，用 agy plugin install 安装目录。进入已安装插件，打开它的 MCP 服务完成连接。",
            trae: "在 TRAE IDE 的「设置 → MCP」选择手动添加，合入 SupDance 配置中专用于 TRAE IDE 的条目。",
            traework: "在 TraeWork 的 MCP 设置中选定任务使用的运行环境，再手动添加 SupDance 的 TraeWork 配置。云端任务需要可公开访问的 HTTPS 地址。",
            chatgpt: "当你的 ChatGPT 账号可使用 SupDance Studio 时，从应用入口打开它。",
        },
        workbuddy: {
            connector: ["OAuth 连接器", "在普通对话里创作。连接已有账号后，可查报价、提交生成并追踪任务。"],
            buddy: ["Buddy 应用", "使用预设商品图、广告视频和短剧分镜的专用工作台。打开应用后绑定内置的 SupDance 连接器。"],
            expert: ["专家", "从专家市场召唤「SupDance 创作导演」，让它协助整理创作需求，并按提示连接 SupDance。"],
            skill: ["技能", "从技能市场安装 SupDance 技能，用于整理提示词和分镜。需要报价或生成时再连接 SupDance。"],
        },
    },
    "zh-TW": {
        all: "所有整合",
        official: "平台文件",
        availability: "這是候選整合。請使用為你的測試環境提供的網址或安裝套件。",
        account: "依提示登入 SupDance 並授權。可先查詢自己的專案清單，確認連線成功。",
        agentAccount: "在 Agent 的安全設定中放入限定帳號的 SupDance 憑證，再測試查詢專案清單。",
        confirm: "送出生成前，請核對點數報價並確認請求。",
        workbuddyChoices: "選擇 WorkBuddy 入口",
        workbuddyToken: {
            title: "取得 WorkBuddy 存取權杖",
            prepare: "向管理員取得 SupDance 權杖版 ZIP、HTTPS MCP 網址和公開用戶端 ID。解壓縮 ZIP 後，在已安裝 Bun 的終端機進入該目錄。",
            run: "將命令中的網址和用戶端 ID 替換成管理員提供的值。執行後在瀏覽器確認 SupDance 帳號，權杖會複製到剪貼簿。",
            paste: "將權杖貼到 WorkBuddy 的密碼欄位。權杖約 30 分鐘後到期，屆時重新執行命令即可取得新權杖。",
        },
        install: {
            doubao: "預覽時，在豆包開放平台建立或開啟外掛專案，上傳 SupDance 候選套件。發布後可從豆包外掛市集安裝。",
            workbuddy: "想在一般對話直接創作，可在取得權限後，從 WorkBuddy 的連接器區加入 SupDance OAuth 連接器。",
            grok: "在 Grok 連接器選擇 New Connector，再選 Custom，填入提供給你的 SupDance 公開 HTTPS MCP 網址。",
            deepseek: "在呼叫 DeepSeek API 的應用程式使用 SupDance Agent 轉接器。將轉接器的函式定義交給模型，再由應用程式轉發工具呼叫。",
            qoder: "在 Qoder 的「擴充功能 → 外掛」上傳 SupDance 外掛 ZIP，再開啟連接器設定。",
            antigravity: "解壓縮 SupDance 外掛套件，使用 agy plugin install 安裝目錄。前往已安裝外掛，開啟它的 MCP 服務完成連線。",
            trae: "在 TRAE IDE 的「設定 → MCP」選擇手動新增，合併 SupDance 設定中專用於 TRAE IDE 的項目。",
            traework: "在 TraeWork 的 MCP 設定選擇任務所用的執行環境，再手動加入 SupDance 的 TraeWork 設定。雲端任務需要可公開存取的 HTTPS 網址。",
            chatgpt: "當你的 ChatGPT 帳號可以使用 SupDance Studio 時，從應用程式入口開啟它。",
        },
        workbuddy: {
            connector: ["OAuth 連接器", "在一般對話中創作。連結現有帳號後，可查詢報價、送出生成並追蹤任務。"],
            buddy: ["Buddy 應用", "使用預設商品圖、廣告影片及短劇分鏡的專用工作台。開啟應用程式後綁定內建 SupDance 連接器。"],
            expert: ["專家", "從專家市集召喚「SupDance 創作導演」，協助整理需求，並依提示連結 SupDance。"],
            skill: ["技能", "從技能市集安裝 SupDance 技能，整理提示詞和分鏡。需要報價或生成時再連結 SupDance。"],
        },
    },
    "ja-JP": {
        all: "連携一覧",
        official: "プラットフォームのドキュメント",
        availability: "候補版の設定手順です。テスト環境用に提供された URL またはパッケージを使用してください。",
        account: "案内に従って SupDance にログインし、アクセスを許可します。最初にプロジェクト一覧を確認してください。",
        agentAccount: "アカウントに限定された SupDance 認証情報をエージェントの安全な設定に登録し、プロジェクト一覧の取得を試します。",
        confirm: "生成を送信する前に、必要なクレジットを確認してリクエストを承認してください。",
        workbuddyChoices: "WorkBuddy の利用方法を選ぶ",
        workbuddyToken: {
            title: "WorkBuddy 用のアクセストークンを取得",
            prepare: "管理者から SupDance のトークン用 ZIP、HTTPS MCP URL、公開クライアント ID を取得します。ZIP を展開し、Bun をインストール済みのターミナルでフォルダを開きます。",
            run: "指定された URL と ID を使ってコマンドを実行します。ブラウザで SupDance アカウントを確認すると、トークンがコピーされます。",
            paste: "トークンを WorkBuddy のパスワード欄に貼り付けます。約 30 分で期限が切れたら、コマンドを再実行して新しいトークンを取得します。",
        },
        install: {
            doubao: "プレビューするには、豆包オープンプラットフォームのプラグインプロジェクトに SupDance の候補パッケージをアップロードします。公開後はプラグインストアからインストールできます。",
            workbuddy: "通常のチャットで制作するには、利用権限を取得した後に WorkBuddy のコネクター画面で SupDance OAuth コネクターを追加します。",
            grok: "Grok のコネクター画面で New Connector、Custom の順に選び、提供された SupDance の公開 HTTPS MCP URL を入力します。",
            deepseek: "DeepSeek API を呼び出すアプリに SupDance エージェントアダプターを組み込みます。関数定義をモデルに渡し、ツール呼び出しをアプリからアダプターに転送します。",
            qoder: "Qoder の拡張機能にあるプラグイン画面で SupDance の ZIP をアップロードし、コネクターの設定を開きます。",
            antigravity: "SupDance プラグインを解凍し、agy plugin install でディレクトリをインストールします。インストール済みのプラグインから MCP サーバーを開いて接続します。",
            trae: "TRAE IDE の設定から MCP の手動追加を選び、SupDance 設定の TRAE IDE 用の項目を追加します。",
            traework: "TraeWork の MCP 設定でタスクの実行環境を選択し、TraeWork 用の SupDance 設定を手動で追加します。クラウドタスクには公開 HTTPS URL が必要です。",
            chatgpt: "お使いの ChatGPT アカウントで利用可能になったら、アプリメニューから SupDance Studio を開きます。",
        },
        workbuddy: {
            connector: ["OAuth コネクター", "通常のチャットで制作できます。アカウントを接続して、見積もり、生成の送信、タスクの確認を行います。"],
            buddy: ["Buddy アプリ", "商品画像、広告、絵コンテ向けの専用ワークスペースです。アプリ内の SupDance コネクターを接続します。"],
            expert: ["エキスパート", "マーケットから SupDance Creative Director を呼び出し、制作の相談をしながら案内に従って接続します。"],
            skill: ["スキル", "マーケットからスキルを追加して、プロンプトや絵コンテ案を作ります。見積もりや生成が必要になったら SupDance を接続します。"],
        },
    },
    "ko-KR": {
        all: "모든 연동",
        official: "플랫폼 문서",
        availability: "후보 버전 설정입니다. 테스트 환경에 제공된 주소 또는 패키지를 사용하세요.",
        account: "안내에 따라 SupDance에 로그인하고 권한을 승인하세요. 먼저 프로젝트 목록을 조회해 보세요.",
        agentAccount: "에이전트의 보안 설정에 계정 범위의 SupDance 자격 증명을 등록한 뒤 프로젝트 목록을 조회해 보세요.",
        confirm: "생성을 제출하기 전에 필요한 크레딧을 검토하고 요청을 확인하세요.",
        workbuddyChoices: "WorkBuddy 연결 방식 선택",
        workbuddyToken: {
            title: "WorkBuddy 액세스 토큰 받기",
            prepare: "관리자에게 SupDance 토큰용 ZIP, HTTPS MCP 주소, 공개 클라이언트 ID를 받으세요. ZIP을 풀고 Bun이 설치된 터미널에서 해당 폴더를 여세요.",
            run: "제공받은 주소와 ID를 넣어 명령을 실행하세요. 브라우저에서 SupDance 계정을 확인하면 토큰이 복사됩니다.",
            paste: "토큰을 WorkBuddy 비밀번호 입력란에 붙여넣으세요. 약 30분 후 만료되면 명령을 다시 실행해 새 토큰을 받으세요.",
        },
        install: {
            doubao: "미리 보려면 Doubao 오픈 플랫폼에서 플러그인 프로젝트에 SupDance 후보 패키지를 업로드하세요. 출시 후 플러그인 스토어에서 설치할 수 있습니다.",
            workbuddy: "일반 채팅에서 작업하려면 액세스 권한을 받은 뒤 WorkBuddy의 커넥터 영역에서 SupDance OAuth 커넥터를 추가하세요.",
            grok: "Grok 커넥터에서 New Connector와 Custom을 차례로 선택하고 제공받은 SupDance 공개 HTTPS MCP 주소를 입력하세요.",
            deepseek: "DeepSeek API를 호출하는 앱에 SupDance 에이전트 어댑터를 사용하세요. 함수 정의를 모델에 전달하고 앱에서 도구 호출을 어댑터에 넘기세요.",
            qoder: "Qoder의 확장 기능에서 플러그인 화면을 열어 SupDance ZIP을 업로드한 뒤 커넥터 설정을 여세요.",
            antigravity: "SupDance 플러그인 압축을 풀고 agy plugin install로 디렉터리를 설치하세요. 설치된 플러그인에서 MCP 서버를 열어 연결하세요.",
            trae: "TRAE IDE의 설정에서 MCP 수동 추가를 선택하고 SupDance 구성의 TRAE IDE용 항목을 추가하세요.",
            traework: "TraeWork의 MCP 설정에서 작업 실행 환경을 선택한 후 TraeWork용 SupDance 구성을 수동으로 추가하세요. 클라우드 작업에는 공개 HTTPS 주소가 필요합니다.",
            chatgpt: "계정에서 SupDance Studio를 사용할 수 있게 되면 ChatGPT 앱 메뉴에서 여세요.",
        },
        workbuddy: {
            connector: ["OAuth 커넥터", "일반 채팅에서 작업하세요. 기존 계정을 연결하면 견적을 받고 생성을 요청하며 작업을 추적할 수 있습니다."],
            buddy: ["Buddy 앱", "상품 이미지, 광고, 스토리보드 전용 작업 공간을 사용하세요. 앱을 열고 내장 SupDance 커넥터를 연결하세요."],
            expert: ["전문가", "전문가 마켓에서 SupDance Creative Director를 호출해 작업을 준비하고 안내에 따라 SupDance를 연결하세요."],
            skill: ["스킬", "스킬 마켓에서 SupDance 스킬을 설치해 프롬프트와 스토리보드를 준비하세요. 견적이나 생성이 필요할 때 SupDance를 연결하세요."],
        },
    },
    "es-ES": {
        all: "Todas las integraciones",
        official: "Documentación de la plataforma",
        availability: "Versión candidata. Usa la URL o el paquete que recibiste para tu entorno de pruebas.",
        account: "Inicia sesión en SupDance cuando se te pida y autoriza el acceso. Empieza consultando tu lista de proyectos.",
        agentAccount: "Configura de forma segura una credencial de SupDance limitada a tu cuenta y prueba la consulta de proyectos.",
        confirm: "Revisa el coste en créditos y confirma la solicitud antes de iniciar una generación.",
        workbuddyChoices: "Elige cómo entrar desde WorkBuddy",
        workbuddyToken: {
            title: "Obtener un token de acceso para WorkBuddy",
            prepare: "Pide al administrador el ZIP de SupDance para tokens, la dirección HTTPS de MCP y el ID de cliente público. Extrae el ZIP y abre su carpeta en un terminal con Bun.",
            run: "Ejecuta este comando con la dirección y el ID recibidos. Confirma tu cuenta de SupDance en el navegador para copiar el token.",
            paste: "Pega el token en el campo de contraseña de WorkBuddy. Caduca en unos 30 minutos. Vuelve a ejecutar el comando para obtener otro.",
        },
        install: {
            doubao: "Para probarlo, sube el paquete candidato de SupDance a un proyecto en la plataforma abierta de Doubao. Una vez publicado, podrás instalarlo desde la tienda de complementos.",
            workbuddy: "Para crear desde un chat normal, añade el conector OAuth de SupDance en la sección de conectores de WorkBuddy cuando tengas acceso.",
            grok: "En los conectores de Grok, elige New Connector y después Custom. Introduce la URL pública HTTPS de MCP que recibiste para SupDance.",
            deepseek: "Integra el adaptador de SupDance en una aplicación que use la API de DeepSeek. Envía al modelo las definiciones de funciones y dirige las llamadas al adaptador.",
            qoder: "En la sección de complementos de Qoder, carga el ZIP de SupDance y abre la configuración de su conector.",
            antigravity: "Extrae el paquete de SupDance e instala el directorio con agy plugin install. Abre su servidor MCP desde los complementos instalados.",
            trae: "En los ajustes de TRAE IDE, abre MCP y elige añadirlo manualmente. Añade la entrada de SupDance para TRAE IDE.",
            traework: "En los ajustes de MCP de TraeWork, elige el entorno de ejecución de la tarea y añade la configuración de SupDance para TraeWork. Las tareas en la nube requieren una URL HTTPS pública.",
            chatgpt: "Abre SupDance Studio en ChatGPT cuando la aplicación esté disponible en tu cuenta.",
        },
        workbuddy: {
            connector: ["Conector OAuth", "Crea desde un chat normal. Conecta tu cuenta para consultar precios, enviar solicitudes y seguir las tareas."],
            buddy: ["Aplicación Buddy", "Usa un espacio dedicado a imágenes de producto, anuncios y guiones gráficos. Vincula el conector integrado de SupDance al abrir la aplicación."],
            expert: ["Experto", "Invoca al director creativo de SupDance desde el catálogo de expertos. Sigue sus indicaciones para vincular SupDance."],
            skill: ["Habilidad", "Instala la habilidad de SupDance para preparar prompts y guiones gráficos. Conecta SupDance cuando necesites un precio o quieras generar."],
        },
    },
    "fr-FR": {
        all: "Toutes les intégrations",
        official: "Documentation de la plateforme",
        availability: "Configuration de la version candidate. Utilisez l’adresse ou le paquet de votre environnement de test.",
        account: "Connectez-vous à SupDance à l’invite et autorisez l’accès. Commencez par demander la liste de vos projets.",
        agentAccount: "Ajoutez un identifiant SupDance limité à votre compte dans la configuration sécurisée de l’agent, puis testez la liste des projets.",
        confirm: "Vérifiez le prix en crédits et confirmez la demande avant de lancer une génération.",
        workbuddyChoices: "Choisir un accès depuis WorkBuddy",
        workbuddyToken: {
            title: "Obtenir un jeton d’accès pour WorkBuddy",
            prepare: "Demandez à votre administrateur le ZIP SupDance pour les jetons, l’adresse MCP HTTPS et l’identifiant client public. Décompressez le ZIP et ouvrez son dossier dans un terminal équipé de Bun.",
            run: "Exécutez cette commande avec l’adresse et l’identifiant fournis. Confirmez votre compte SupDance dans le navigateur pour copier le jeton.",
            paste: "Collez le jeton dans le champ de mot de passe WorkBuddy. Il expire après environ 30 minutes. Relancez la commande pour en obtenir un autre.",
        },
        install: {
            doubao: "Pour une prévisualisation, envoyez le paquet candidat SupDance dans un projet de la plateforme ouverte de Doubao. Une fois publié, installez-le depuis le catalogue des extensions.",
            workbuddy: "Pour créer dans une conversation classique, ajoutez le connecteur OAuth SupDance dans la section Connecteurs de WorkBuddy dès que vous y avez accès.",
            grok: "Dans les connecteurs Grok, choisissez New Connector puis Custom. Saisissez l’URL MCP HTTPS publique fournie pour SupDance.",
            deepseek: "Intégrez l’adaptateur SupDance dans une application qui utilise l’API DeepSeek. Transmettez les définitions de fonctions au modèle, puis routez les appels vers l’adaptateur.",
            qoder: "Dans les extensions de Qoder, ouvrez les plugins, chargez le ZIP SupDance et ouvrez les paramètres de son connecteur.",
            antigravity: "Décompressez le plugin SupDance et installez le dossier avec agy plugin install. Ouvrez son serveur MCP depuis les plugins installés.",
            trae: "Dans les réglages de TRAE IDE, ouvrez MCP, choisissez l’ajout manuel et ajoutez l’entrée SupDance prévue pour TRAE IDE.",
            traework: "Dans les réglages MCP de TraeWork, choisissez l’environnement de la tâche et ajoutez la configuration SupDance pour TraeWork. Les tâches cloud exigent une URL HTTPS publique.",
            chatgpt: "Ouvrez SupDance Studio dans ChatGPT dès que l’application est disponible pour votre compte.",
        },
        workbuddy: {
            connector: ["Connecteur OAuth", "Créez dans une conversation classique. Reliez votre compte pour demander un prix, lancer une génération et suivre les tâches."],
            buddy: ["Application Buddy", "Ouvrez un espace dédié aux visuels produits, publicités et storyboards. Reliez le connecteur SupDance intégré à l’application."],
            expert: ["Expert", "Appelez le directeur créatif SupDance depuis le catalogue d’experts. Suivez ses indications pour connecter SupDance."],
            skill: ["Compétence", "Installez la compétence SupDance pour préparer des prompts et des storyboards. Connectez SupDance pour obtenir un prix ou lancer une génération."],
        },
    },
    "de-DE": {
        all: "Alle Integrationen",
        official: "Plattformdokumentation",
        availability: "Einrichtung der Kandidatenversion. Verwende die Adresse oder das Paket deiner Testumgebung.",
        account: "Melde dich bei SupDance an und erteile den Zugriff. Frage zuerst deine Projektliste ab.",
        agentAccount: "Hinterlege die kontogebundenen SupDance-Zugangsdaten in der sicheren Agent-Konfiguration und teste die Projektliste.",
        confirm: "Prüfe die Kosten in Credits und bestätige die Anfrage vor dem Start der Generierung.",
        workbuddyChoices: "Zugang über WorkBuddy wählen",
        workbuddyToken: {
            title: "Zugriffstoken für WorkBuddy abrufen",
            prepare: "Hole dir vom Administrator die SupDance-ZIP für Token, die HTTPS-MCP-Adresse und die öffentliche Client-ID. Entpacke die ZIP und öffne den Ordner in einem Terminal mit Bun.",
            run: "Führe den Befehl mit der erhaltenen Adresse und ID aus. Bestätige dein SupDance-Konto im Browser, um den Token zu kopieren.",
            paste: "Füge den Token in das Passwortfeld von WorkBuddy ein. Er läuft nach etwa 30 Minuten ab. Führe den Befehl erneut aus, um einen neuen Token abzurufen.",
        },
        install: {
            doubao: "Lade das SupDance-Kandidatenpaket zur Vorschau in ein Plugin-Projekt der offenen Doubao-Plattform. Nach Veröffentlichung ist es im Plugin-Store verfügbar.",
            workbuddy: "Füge im Connector-Bereich von WorkBuddy den SupDance-OAuth-Connector hinzu, sobald du Zugriff darauf hast. Dann kannst du ihn im normalen Chat verwenden.",
            grok: "Wähle in Grok unter Connectors zuerst New Connector und dann Custom. Gib die öffentliche HTTPS-MCP-Adresse für SupDance ein.",
            deepseek: "Binde den SupDance-Agent-Adapter in deine Anwendung mit DeepSeek API ein. Übergib dem Modell die Funktionsdefinitionen und leite Tool-Aufrufe an den Adapter weiter.",
            qoder: "Öffne die Plugins in den Qoder-Erweiterungen und lade die SupDance-ZIP hoch. Öffne anschließend die Einstellungen des Connectors.",
            antigravity: "Entpacke das SupDance-Plugin und installiere den Ordner mit agy plugin install. Öffne den MCP-Server in der Liste der installierten Plugins.",
            trae: "Öffne in TRAE IDE die MCP-Einstellungen, wähle die manuelle Einrichtung und füge den SupDance-Eintrag für TRAE IDE hinzu.",
            traework: "Wähle in den MCP-Einstellungen von TraeWork die Laufzeitumgebung der Aufgabe. Füge die SupDance-Konfiguration für TraeWork manuell hinzu. Cloud-Aufgaben erfordern eine öffentliche HTTPS-Adresse.",
            chatgpt: "Öffne SupDance Studio in ChatGPT, sobald die App für dein Konto verfügbar ist.",
        },
        workbuddy: {
            connector: ["OAuth-Connector", "Erstelle Inhalte direkt im Chat. Verbinde dein bestehendes Konto, um Kosten abzufragen, Aufträge zu starten und sie zu verfolgen."],
            buddy: ["Buddy-App", "Nutze einen eigenen Arbeitsbereich für Produktbilder, Werbung und Storyboards. Verbinde den integrierten SupDance-Connector in der App."],
            expert: ["Experte", "Rufe den SupDance Creative Director im Expertenkatalog auf und folge der Anleitung zur Verbindung mit SupDance."],
            skill: ["Skill", "Installiere den SupDance-Skill zum Entwerfen von Prompts und Storyboards. Verbinde SupDance für Angebote und Generierung."],
        },
    },
} satisfies Record<AppLocale, GuideCopy>;

export function isGuidePlatform(id: string): id is GuidePlatform {
    return Object.hasOwn(guideCopy["en-US"].install, id);
}
