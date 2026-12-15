import type { LocaleCode } from "../i18n/locales";
import type { VoiceInfo } from "./types";

export type VoiceAliasMap = Record<string, string>;

const STORAGE_KEY = "ets-voice-aliases-v1";

interface BuiltinVoiceProfile {
  zhName: string;
  enName: string;
  zhTag: string;
  enTag: string;
}

/**
 * Curated memorable names & style tags for popular Edge Neural voices.
 * Users can override any of the 300+ voices with their own custom alias.
 */
const BUILTIN_VOICE_PROFILES: Record<string, BuiltinVoiceProfile> = {
  // Chinese (Mainland)
  "zh-CN-XiaoxiaoNeural": {
    zhName: "晓晓",
    enName: "Xiaoxiao",
    zhTag: "温柔女声",
    enTag: "Warm Female",
  },
  "zh-CN-XiaoyiNeural": {
    zhName: "晓伊",
    enName: "Xiaoyi",
    zhTag: "甜美活泼",
    enTag: "Lively Female",
  },
  "zh-CN-YunjianNeural": {
    zhName: "云健",
    enName: "Yunjian",
    zhTag: "沉稳解说",
    enTag: "Steady Narrator",
  },
  "zh-CN-YunxiNeural": {
    zhName: "云希",
    enName: "Yunxi",
    zhTag: "阳光男声",
    enTag: "Bright Male",
  },
  "zh-CN-YunxiaNeural": {
    zhName: "云夏",
    enName: "Yunxia",
    zhTag: "可爱少年",
    enTag: "Youthful",
  },
  "zh-CN-YunyangNeural": {
    zhName: "云扬",
    enName: "Yunyang",
    zhTag: "新闻主播",
    enTag: "News Anchor",
  },
  "zh-CN-liaoning-XiaobeiNeural": {
    zhName: "晓北",
    enName: "Xiaobei",
    zhTag: "东北方言",
    enTag: "Northeastern",
  },
  "zh-CN-shaanxi-XiaoniNeural": {
    zhName: "晓妮",
    enName: "Xiaoni",
    zhTag: "陕西方言",
    enTag: "Shaanxi",
  },
  // Chinese (Taiwan)
  "zh-TW-HsiaoChenNeural": {
    zhName: "晓臻",
    enName: "HsiaoChen",
    zhTag: "台湾女声",
    enTag: "Taiwan Female",
  },
  "zh-TW-HsiaoYuNeural": {
    zhName: "晓雨",
    enName: "HsiaoYu",
    zhTag: "温婉台腔",
    enTag: "Soft Taiwan",
  },
  "zh-TW-YunJheNeural": {
    zhName: "云哲",
    enName: "YunJhe",
    zhTag: "台湾男声",
    enTag: "Taiwan Male",
  },
  // Chinese (Hong Kong / Cantonese)
  "zh-HK-HiuGaaiNeural": {
    zhName: "晓佳",
    enName: "HiuGaai",
    zhTag: "粤语女声",
    enTag: "Cantonese Female",
  },
  "zh-HK-HiuMaanNeural": {
    zhName: "晓曼",
    enName: "HiuMaan",
    zhTag: "温柔粤语",
    enTag: "Gentle Cantonese",
  },
  "zh-HK-WanLungNeural": {
    zhName: "云龙",
    enName: "WanLung",
    zhTag: "粤语男声",
    enTag: "Cantonese Male",
  },
  // English (US / UK / AU)
  "en-US-AndrewMultilingualNeural": {
    zhName: "Andrew",
    enName: "Andrew",
    zhTag: "多语沉稳男声",
    enTag: "Warm Multilingual",
  },
  "en-US-AvaMultilingualNeural": {
    zhName: "Ava",
    enName: "Ava",
    zhTag: "多语自然女声",
    enTag: "Expressive Multilingual",
  },
  "en-US-BrianMultilingualNeural": {
    zhName: "Brian",
    enName: "Brian",
    zhTag: "多语播客男声",
    enTag: "Podcast Multilingual",
  },
  "en-US-EmmaMultilingualNeural": {
    zhName: "Emma",
    enName: "Emma",
    zhTag: "多语清亮女声",
    enTag: "Clear Multilingual",
  },
  "en-US-AriaNeural": {
    zhName: "Aria",
    enName: "Aria",
    zhTag: "新闻解说女声",
    enTag: "News & Narration",
  },
  "en-US-GuyNeural": {
    zhName: "Guy",
    enName: "Guy",
    zhTag: "美式播音男声",
    enTag: "US Broadcast",
  },
  "en-US-JennyNeural": {
    zhName: "Jenny",
    enName: "Jenny",
    zhTag: "亲切女声",
    enTag: "Friendly Assistant",
  },
  "en-US-ChristopherNeural": {
    zhName: "Christopher",
    enName: "Christopher",
    zhTag: "纪录片男声",
    enTag: "Documentary",
  },
  "en-US-EricNeural": {
    zhName: "Eric",
    enName: "Eric",
    zhTag: "理性男声",
    enTag: "Rational",
  },
  "en-US-MichelleNeural": {
    zhName: "Michelle",
    enName: "Michelle",
    zhTag: "知性女声",
    enTag: "Pleasant",
  },
  "en-US-RogerNeural": {
    zhName: "Roger",
    enName: "Roger",
    zhTag: "活力男声",
    enTag: "Lively",
  },
  "en-US-SteffanNeural": {
    zhName: "Steffan",
    enName: "Steffan",
    zhTag: "成熟男声",
    enTag: "Mature",
  },
  "en-GB-SoniaNeural": {
    zhName: "Sonia",
    enName: "Sonia",
    zhTag: "英伦女声",
    enTag: "British Female",
  },
  "en-GB-RyanNeural": {
    zhName: "Ryan",
    enName: "Ryan",
    zhTag: "英伦男声",
    enTag: "British Male",
  },
  "en-GB-LibbyNeural": {
    zhName: "Libby",
    enName: "Libby",
    zhTag: "英式清甜女声",
    enTag: "British Bright",
  },
  "en-AU-NatashaNeural": {
    zhName: "Natasha",
    enName: "Natasha",
    zhTag: "澳式女声",
    enTag: "Australian Female",
  },
  "en-AU-WilliamNeural": {
    zhName: "William",
    enName: "William",
    zhTag: "澳式男声",
    enTag: "Australian Male",
  },
  // Japanese
  "ja-JP-NanamiNeural": {
    zhName: "七海 Nanami",
    enName: "Nanami",
    zhTag: "温柔日女",
    enTag: "Gentle Japanese",
  },
  "ja-JP-KeitaNeural": {
    zhName: "圭太 Keita",
    enName: "Keita",
    zhTag: "清爽日男",
    enTag: "Clear Japanese",
  },
  // Korean
  "ko-KR-SunHiNeural": {
    zhName: "善熙 SunHi",
    enName: "SunHi",
    zhTag: "韩语女声",
    enTag: "Korean Female",
  },
  "ko-KR-InJoonNeural": {
    zhName: "仁俊 InJoon",
    enName: "InJoon",
    zhTag: "韩语男声",
    enTag: "Korean Male",
  },
  // Spanish
  "es-ES-AlvaroNeural": {
    zhName: "Alvaro",
    enName: "Alvaro",
    zhTag: "西语男声",
    enTag: "Spanish Male",
  },
  "es-ES-ElviraNeural": {
    zhName: "Elvira",
    enName: "Elvira",
    zhTag: "西语女声",
    enTag: "Spanish Female",
  },
  "es-MX-DaliaNeural": {
    zhName: "Dalia",
    enName: "Dalia",
    zhTag: "墨式西语女声",
    enTag: "Mexican Female",
  },
  // French
  "fr-FR-DeniseNeural": {
    zhName: "Denise",
    enName: "Denise",
    zhTag: "法语女声",
    enTag: "French Female",
  },
  "fr-FR-HenriNeural": {
    zhName: "Henri",
    enName: "Henri",
    zhTag: "法语男声",
    enTag: "French Male",
  },
};

export function loadVoiceAliases(): VoiceAliasMap {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    const cleaned: VoiceAliasMap = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof value === "string" && value.trim().length > 0) {
        cleaned[key] = value.trim();
      }
    }
    return cleaned;
  } catch {
    return {};
  }
}

export function saveVoiceAliases(aliases: VoiceAliasMap): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(aliases));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Strip repetitive "Microsoft <Name> Online (Natural) - <Region>" boilerplate
 * so every voice is immediately readable without truncation.
 */
function parseFriendlyVoiceName(voice: VoiceInfo): {
  baseName: string;
  region: string;
} {
  const raw = voice.friendlyName.trim();
  const msMatch = raw.match(
    /^Microsoft\s+(.+?)\s+Online\s+\(Natural\)\s*-\s*(.+)$/i
  );
  if (msMatch) {
    return {
      baseName: msMatch[1].trim(),
      region: msMatch[2].trim(),
    };
  }
  const parenMatch = raw.match(/^(.+?)\s*\((.+)\)$/);
  if (parenMatch) {
    return {
      baseName: parenMatch[1].trim(),
      region: parenMatch[2].trim(),
    };
  }
  return {
    baseName: raw || voice.shortName,
    region: voice.locale,
  };
}

export interface VoiceDisplayMeta {
  /** Primary title to display (custom alias > built-in name > cleaned base name) */
  displayName: string;
  /** Default name without custom alias (useful as subtitle or input placeholder) */
  defaultName: string;
  /** Short memorable persona tag (built-in style tag or region) */
  personaTag: string;
  /** User-defined custom alias, if any */
  customAlias: string | null;
  hasCustomAlias: boolean;
  /** Compact label for dropdown triggers and chips */
  compactLabel: string;
  /** Pre-lowercased string for fast multi-field search */
  searchText: string;
}

export function getVoiceDisplayMeta(
  voice: VoiceInfo,
  customAliases: VoiceAliasMap,
  locale: LocaleCode
): VoiceDisplayMeta {
  const isZh = locale === "zh-CN";
  const profile = BUILTIN_VOICE_PROFILES[voice.shortName];
  const { baseName, region } = parseFriendlyVoiceName(voice);

  const defaultName = profile
    ? isZh
      ? profile.zhName
      : profile.enName
    : baseName;

  const personaTag = profile
    ? isZh
      ? profile.zhTag
      : profile.enTag
    : region;

  const rawAlias = customAliases[voice.shortName]?.trim() || "";
  const customAlias = rawAlias.length > 0 ? rawAlias : null;
  const hasCustomAlias = customAlias !== null;

  const displayName = customAlias ?? defaultName;
  const compactLabel = hasCustomAlias
    ? customAlias
    : profile
      ? `${defaultName} · ${personaTag}`
      : `${defaultName} (${voice.locale})`;

  const searchText = [
    customAlias ?? "",
    defaultName,
    profile?.zhName ?? "",
    profile?.enName ?? "",
    profile?.zhTag ?? "",
    profile?.enTag ?? "",
    baseName,
    region,
    voice.friendlyName,
    voice.shortName,
    voice.locale,
    voice.gender,
  ]
    .join(" ")
    .toLowerCase();

  return {
    displayName,
    defaultName,
    personaTag,
    customAlias,
    hasCustomAlias,
    compactLabel,
    searchText,
  };
}
