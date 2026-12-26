import type { LocaleCode } from "../i18n/locales";
import type { ScenarioCategory, ScenarioKind, ScenarioProject } from "./scenariosBridge";

export interface ScenarioDefinition {
  kind: ScenarioKind;
  category: Exclude<ScenarioCategory, "all">;
  tier: 1 | 2 | 3;
  exportProfile: string;
  accent: string;
  targetVersion: string;
  titles: Record<LocaleCode, string>;
  subtitles: Record<LocaleCode, string>;
}

export const SCENARIO_CATALOG: ScenarioDefinition[] = [
  {
    kind: "short-video",
    category: "creation",
    tier: 1,
    exportProfile: "short-video-srt",
    accent: "#38bdf8",
    targetVersion: "v1.4.0",
    titles: {
      en: "Short Video Voiceover",
      "zh-CN": "短视频口播",
      ja: "ショート動画ナレーション",
      ko: "쇼츠 보이스오버",
      es: "Locución de Video Corto",
      fr: "Voix Off Vidéo Courte",
    },
    subtitles: {
      en: "9:16 subtitle preview · CapCut SRT",
      "zh-CN": "9:16 字幕预览 · 剪映 SRT",
      ja: "9:16字幕プレビュー · SRT書き出し",
      ko: "9:16 자막 미리보기 · 컷편집 SRT",
      es: "Vista 9:16 · SRT para CapCut",
      fr: "Aperçu 9:16 · SRT CapCut",
    },
  },
  {
    kind: "podcast",
    category: "creation",
    tier: 1,
    exportProfile: "podcast-multitrack",
    accent: "#34d399",
    targetVersion: "v1.3.0",
    titles: {
      en: "Dual-Host AI Podcast",
      "zh-CN": "双人 AI 播客",
      ja: "2人AIポッドキャスト",
      ko: "2인 AI 팟캐스트",
      es: "Podcast IA Dual",
      fr: "Podcast IA à Deux Voix",
    },
    subtitles: {
      en: "Multi-track dialogue · -16 LUFS",
      "zh-CN": "多轨对话 · -16 LUFS",
      ja: "マルチトラック会話 · -16 LUFS",
      ko: "멀티트랙 대화 · -16 LUFS",
      es: "Diálogo multipista · -16 LUFS",
      fr: "Dialogue multipiste · -16 LUFS",
    },
  },
  {
    kind: "wechat-dialogue",
    category: "creation",
    tier: 1,
    exportProfile: "dialogue-mp3",
    accent: "#22c55e",
    targetVersion: "v1.2.0",
    titles: {
      en: "Chat Dialogue Studio",
      "zh-CN": "微信式聊天对话",
      ja: "チャット対話スタジオ",
      ko: "채팅 대화 스튜디오",
      es: "Estudio de Diálogo Chat",
      fr: "Studio Dialogue Chat",
    },
    subtitles: {
      en: "Left/right bubbles · Instant audition",
      "zh-CN": "左右气泡对白 · 即时试听",
      ja: "左右吹き出し · 即時試聴",
      ko: "좌우 말풍선 · 즉시 미리듣기",
      es: "Burbujas alternas · Audición rápida",
      fr: "Bulles alternées · Écoute instantanée",
    },
  },
  {
    kind: "blog-audio",
    category: "creation",
    tier: 1,
    exportProfile: "blog-r2-embed",
    accent: "#60a5fa",
    targetVersion: "v1.4.5",
    titles: {
      en: "Blog & Newsletter Audio",
      "zh-CN": "博客有声化",
      ja: "ブログ音声化",
      ko: "블로그 오디오화",
      es: "Audio para Blogs",
      fr: "Audio pour Blog",
    },
    subtitles: {
      en: "Smart clean · 1-click R2 embed",
      "zh-CN": "自动清洗 · R2 一键嵌入",
      ja: "自動整形 · R2ワンクリック埋込",
      ko: "자동 정제 · R2 원클릭 임베드",
      es: "Limpieza inteligente · Embed R2",
      fr: "Nettoyage auto · Intégration R2",
    },
  },
  {
    kind: "shadowing",
    category: "learning",
    tier: 2,
    exportProfile: "shadowing-offline-html",
    accent: "#818cf8",
    targetVersion: "v1.5.0",
    titles: {
      en: "Language Shadowing",
      "zh-CN": "外语影子跟读",
      ja: "外国語シャドーイング",
      ko: "외국어 섀도잉",
      es: "Shadowing de Idiomas",
      fr: "Shadowing Linguistique",
    },
    subtitles: {
      en: "Repeat gaps · A-B sentence loop",
      "zh-CN": "跟读留白 · A-B 单句循环",
      ja: "復唱ポーズ · A-Bループ",
      ko: "따라읽기 여백 · A-B 반복",
      es: "Pausas de eco · Bucle A-B",
      fr: "Pauses d'écho · Boucle A-B",
    },
  },
  {
    kind: "audiobook",
    category: "learning",
    tier: 2,
    exportProfile: "audiobook-chapters",
    accent: "#f59e0b",
    targetVersion: "v1.6.0",
    titles: {
      en: "Novel to Audiobook",
      "zh-CN": "小说转有声书",
      ja: "小説オーディオブック",
      ko: "소설 오디오북",
      es: "Novela a Audiolibro",
      fr: "Roman en Livre Audio",
    },
    subtitles: {
      en: "Auto chapters · Quote voice split",
      "zh-CN": "自动分章 · 旁白对话分音色",
      ja: "自動章分割 · セリフ音声分離",
      ko: "자동 장 분할 · 대사 음성 분리",
      es: "Capítulos auto · Voces en citas",
      fr: "Chapitres auto · Voix dialogues",
    },
  },
  {
    kind: "quick-read-queue",
    category: "learning",
    tier: 2,
    exportProfile: "daily-commute-mp3",
    accent: "#14b8a6",
    targetVersion: "v1.6.5",
    titles: {
      en: "Quick Read Queue",
      "zh-CN": "划词队列与今日摘录",
      ja: "選択読み上げキュー",
      ko: "선택 읽기 대기열",
      es: "Cola de Lectura Rápida",
      fr: "File de Lecture Rapide",
    },
    subtitles: {
      en: "Auto-queue clips · Commute digest",
      "zh-CN": "连续划词排队 · 通勤音频合集",
      ja: "連続選択キュー · 通勤ダイジェスト",
      ko: "연속 선택 대기 · 출근 오디오 합본",
      es: "Cola continua · Resumen diario",
      fr: "File continue · Condensé trajet",
    },
  },
  {
    kind: "ppt-demo",
    category: "dev",
    tier: 2,
    exportProfile: "slides-per-page-mp3",
    accent: "#a78bfa",
    targetVersion: "v1.7.0",
    titles: {
      en: "Demo & PPT Voiceover",
      "zh-CN": "Demo & PPT 配音",
      ja: "デモ・PPTナレーション",
      ko: "데모 & PPT 더빙",
      es: "Voz para Demo y PPT",
      fr: "Voix Démo & PPT",
    },
    subtitles: {
      en: "Tech glossary · Per-slide export",
      "zh-CN": "术语词典 · 分页导出",
      ja: "専門用語辞書 · スライド別出力",
      ko: "용어 사전 · 슬라이드별 내보내기",
      es: "Glosario tech · Export por slide",
      fr: "Lexique tech · Export par slide",
    },
  },
  {
    kind: "game-npc",
    category: "dev",
    tier: 3,
    exportProfile: "npc-manifest-json",
    accent: "#fb7185",
    targetVersion: "v1.8.0",
    titles: {
      en: "Game NPC Cue Sheet",
      "zh-CN": "游戏 NPC 台词工厂",
      ja: "ゲームNPCセリフ工場",
      ko: "게임 NPC 대사 팩토리",
      es: "Fábrica de Voces NPC",
      fr: "Usine de Répliques NPC",
    },
    subtitles: {
      en: "Role asset table · manifest.json",
      "zh-CN": "角色资产表 · manifest.json",
      ja: "キャラ台詞表 · manifest.json",
      ko: "캐릭터 시트 · manifest.json",
      es: "Tabla de líneas · manifest.json",
      fr: "Feuille de répliques · manifest.json",
    },
  },
  {
    kind: "family-story",
    category: "family",
    tier: 3,
    exportProfile: "family-offline-html",
    accent: "#4ade80",
    targetVersion: "v1.8.5",
    titles: {
      en: "Bedtime Family Stories",
      "zh-CN": "家庭睡前故事",
      ja: "家族の寝かしつけ物語",
      ko: "가족 잠자리 동화",
      es: "Cuentos Familiares",
      fr: "Histoires du Soir",
    },
    subtitles: {
      en: "100% offline clone · Sleep timer",
      "zh-CN": "100% 本地离线克隆 · 定时停止",
      ja: "100%オフライン複製 · スリープタイマー",
      ko: "100% 오프라인 복제 · 취침 타이머",
      es: "Clon 100% offline · Temporizador",
      fr: "Clonage 100% local · Minuteur",
    },
  },
  {
    kind: "screenlife",
    category: "creation",
    tier: 3,
    exportProfile: "screenlife-html-mp4",
    accent: "#f472b6",
    targetVersion: "v1.8.8",
    titles: {
      en: "Screenlife Theater",
      "zh-CN": "桌面剧场工坊",
      ja: "デスクトップ劇場スタジオ",
      ko: "스크린라이프 시어터",
      es: "Teatro Screenlife",
      fr: "Théâtre Screenlife",
    },
    subtitles: {
      en: "Virtual desktop · Voice call drama",
      "zh-CN": "虚拟桌面演播 · 多人语音连麦",
      ja: "仮想デスクトップ · 通話ドラマ",
      ko: "가상 데스크톱 · 음성 통화극",
      es: "Escritorio virtual · Drama de voz",
      fr: "Bureau virtuel · Drame vocal",
    },
  },
  {
    kind: "mcp-recipes",
    category: "dev",
    tier: 3,
    exportProfile: "mcp-automation",
    accent: "#2dd4bf",
    targetVersion: "v1.9.0",
    titles: {
      en: "MCP Agent Pipelines",
      "zh-CN": "MCP Agent 流水线",
      ja: "MCPエージェント自動化",
      ko: "MCP 에이전트 파이프라인",
      es: "Recetas MCP Agent",
      fr: "Pipelines Agent MCP",
    },
    subtitles: {
      en: "Auto briefings · MCP review drawer",
      "zh-CN": "自动早报 · 验收抽屉联动",
      ja: "自動ニュース · MCP履歴連携",
      ko: "자동 브리핑 · MCP 검토 서랍",
      es: "Boletines auto · Cajón MCP",
      fr: "Briefings auto · Tiroir MCP",
    },
  },
];

export function getScenarioDefinition(kind: string): ScenarioDefinition | undefined {
  return SCENARIO_CATALOG.find((s) => s.kind === kind);
}

export function createStarterScenarioProject(
  kind: ScenarioKind,
  locale: LocaleCode,
): ScenarioProject {
  const isZh = locale === "zh-CN";
  const now = Date.now();
  const id = `${kind}-${now}`;
  const def = getScenarioDefinition(kind);
  const exportProfile = def?.exportProfile ?? "standard-mp3";

  switch (kind) {
    case "wechat-dialogue":
    case "podcast":
      return {
        id,
        kind,
        title: isZh
          ? kind === "podcast"
            ? "双人 AI 播客示例 · 开源语音工具"
            : "微信对话示例 · 周末约咖啡"
          : kind === "podcast"
            ? "Dual-Host Podcast Sample · Local AI Voice"
            : "Chat Dialogue Sample · Weekend Coffee",
        createdAtMs: now,
        updatedAtMs: now,
        voiceCast: [
          {
            id: "speaker-a",
            name: isZh ? "主播 Alex" : "Host Alex",
            voice: isZh ? "zh-CN-YunxiNeural" : "en-US-AndrewMultilingualNeural",
            rate: "+0%",
            color: "#3b82f6",
          },
          {
            id: "speaker-b",
            name: isZh ? "嘉宾 Maya" : "Guest Maya",
            voice: isZh ? "zh-CN-XiaoxiaoNeural" : "en-US-AvaMultilingualNeural",
            rate: "+0%",
            color: "#10b981",
          },
        ],
        items: [
          {
            id: "turn-1",
            roleId: "speaker-a",
            label: isZh ? "开场" : "Opening",
            text: isZh
              ? "欢迎来到 VoxFoundry 场景工坊，今天我们用 30 秒体验多角色自动切音色。"
              : "Welcome to VoxFoundry Scenario Studio. Today we are testing multi-speaker voice switching.",
            pauseBeforeMs: 0,
          },
          {
            id: "turn-2",
            roleId: "speaker-b",
            label: isZh ? "回应" : "Reply",
            text: isZh
              ? "太方便了！改其中一句台词时，其余段落会自动命中 SHA-256 缓存，完全不用整篇重跑。"
              : "Love it! Editing a single line only re-synthesizes that turn while everything else hits the SHA-256 cache.",
            pauseBeforeMs: 350,
          },
        ],
        rules: {
          targetLufs: kind === "podcast" ? -16 : null,
          autoDialogueVoices: true,
        },
        exportProfile,
      };

    case "short-video":
      return {
        id,
        kind,
        title: isZh ? "短视频口播示例 · 3 秒钩子" : "Short Video Sample · 3s Hook",
        createdAtMs: now,
        updatedAtMs: now,
        voiceCast: [
          {
            id: "narrator",
            name: isZh ? "口播主声" : "Creator Voice",
            voice: isZh ? "zh-CN-YunyangNeural" : "en-US-BrianMultilingualNeural",
            rate: "+12%",
            color: "#38bdf8",
          },
        ],
        items: [
          {
            id: "shot-1",
            roleId: "narrator",
            label: isZh ? "3 秒钩子" : "3s Hook",
            text: isZh
              ? "还在手动给短视频敲字幕？这个 5MB 开源小工具，3 秒自动生成口播音频和精准 SRT！"
              : "Still typing short-video captions by hand? This 5MB open-source app generates synced audio and SRT in seconds!",
            pauseBeforeMs: 0,
          },
          {
            id: "shot-2",
            roleId: "narrator",
            label: isZh ? "核心卖点" : "Core Value",
            text: isZh
              ? "内置 310 多种神经音色，还支持完全离线的本地声音克隆，零云端月费。"
              : "It packs 310+ neural voices plus 100% offline local voice cloning with zero monthly subscription.",
            pauseBeforeMs: 120,
          },
        ],
        rules: {
          silenceTrimMs: 150,
          autoDialogueVoices: false,
        },
        exportProfile,
      };

    case "shadowing":
      return {
        id,
        kind,
        title: isZh ? "外语影子跟读示例 · 日常表达" : "Shadowing Sample · Daily Expressions",
        createdAtMs: now,
        updatedAtMs: now,
        voiceCast: [
          {
            id: "tutor",
            name: isZh ? "外教音色" : "Native Tutor",
            voice: "en-US-AvaMultilingualNeural",
            rate: "-15%",
            color: "#818cf8",
          },
        ],
        items: [
          {
            id: "card-1",
            roleId: "tutor",
            label: "0.85x Slow",
            text: "Consistency beats intensity when building a daily speaking habit.",
            pauseBeforeMs: 0,
          },
          {
            id: "card-2",
            roleId: "tutor",
            label: "1.0x Normal",
            text: "Consistency beats intensity when building a daily speaking habit.",
            pauseBeforeMs: 1800,
            rate: "+0%",
          },
        ],
        rules: {
          shadowingGapMultiplier: 1.0,
          autoDialogueVoices: false,
        },
        exportProfile,
      };

    default:
      return {
        id,
        kind,
        title: def ? `${def.titles[locale]} · ${isZh ? "示例工程" : "Starter Project"}` : kind,
        createdAtMs: now,
        updatedAtMs: now,
        voiceCast: [
          {
            id: "main",
            name: isZh ? "主音色" : "Primary Voice",
            voice: isZh ? "zh-CN-XiaoxiaoNeural" : "en-US-AndrewMultilingualNeural",
            rate: "+0%",
            color: def?.accent ?? "#3b82f6",
          },
        ],
        items: [
          {
            id: "item-1",
            roleId: "main",
            label: isZh ? "第 1 段" : "Segment 1",
            text: isZh
              ? `这是「${def?.titles["zh-CN"] ?? kind}」独立场景工程，保存在 scenarios/${kind}/ 目录，不会占用你的「我的文档」列表。`
              : `This is an independent "${def?.titles.en ?? kind}" scenario project stored under scenarios/${kind}/ without cluttering My Documents.`,
            pauseBeforeMs: 0,
          },
          {
            id: "item-2",
            roleId: "main",
            label: isZh ? "第 2 段" : "Segment 2",
            text: isZh
              ? "你可以直接编辑条目并保存，或点击「另存为普通 Markdown 文档」立即送入主合成引擎试听与导出。"
              : "Edit items and save independently, or click Save as Markdown Document to synthesize and export right away.",
            pauseBeforeMs: 300,
          },
        ],
        rules: {
          autoDialogueVoices: false,
        },
        exportProfile,
      };
  }
}
