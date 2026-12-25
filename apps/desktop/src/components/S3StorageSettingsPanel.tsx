import { useEffect, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  HardDriveUpload,
  Loader2,
  PlugZap,
  Save,
} from "lucide-react";
import type { LocaleCode } from "../i18n/locales";
import {
  defaultS3StorageConfig,
  getS3StorageConfigBridge,
  saveS3StorageConfigBridge,
  testS3StorageConnectionBridge,
} from "../lib/s3StorageBridge";
import type {
  S3ProviderPreset,
  S3StorageConfig,
  S3TestResult,
} from "../lib/types";

interface S3StorageSettingsPanelProps {
  inTauri: boolean;
  locale: LocaleCode;
  isDark: boolean;
  onConfigChanged?: () => void;
}

interface StorageCopy {
  intro: string;
  desktopOnly: string;
  enableToggle: string;
  enableDesc: string;
  presetLabel: string;
  presetR2: string;
  presetS3: string;
  presetMinio: string;
  presetCustom: string;
  endpointLabel: string;
  endpointPlaceholderR2: string;
  endpointPlaceholderS3: string;
  endpointPlaceholderMinio: string;
  regionLabel: string;
  bucketLabel: string;
  bucketPlaceholder: string;
  accessKeyLabel: string;
  secretKeyLabel: string;
  prefixLabel: string;
  prefixPlaceholder: string;
  publicUrlLabel: string;
  publicUrlPlaceholder: string;
  publicUrlHint: string;
  forcePathStyleLabel: string;
  uploadPlayerJsLabel: string;
  testBtn: string;
  testing: string;
  saveBtn: string;
  saved: string;
  testOk: (ms: number, status: number) => string;
  corsHint: string;
}

const STORAGE_COPY: Record<LocaleCode, StorageCopy> = {
  en: {
    intro:
      "Configure Cloudflare R2 or any S3-compatible bucket to upload MP3 + cues.json + voxfoundry-player.js in one click and auto-copy a ready-to-embed player snippet. Credentials stay locally on your device.",
    desktopOnly: "Cloudflare R2 / S3 upload configuration is available in the desktop app.",
    enableToggle: "Enable One-Click R2 / S3 Upload",
    enableDesc: "Show the one-click cloud publish button in the Export tab.",
    presetLabel: "Provider Preset",
    presetR2: "Cloudflare R2",
    presetS3: "AWS S3",
    presetMinio: "MinIO / Self-Hosted",
    presetCustom: "Custom S3",
    endpointLabel: "S3 Endpoint URL",
    endpointPlaceholderR2: "https://<account-id>.r2.cloudflarestorage.com",
    endpointPlaceholderS3: "https://s3.us-east-1.amazonaws.com",
    endpointPlaceholderMinio: "http://127.0.0.1:9000",
    regionLabel: "Region",
    bucketLabel: "Bucket Name",
    bucketPlaceholder: "my-audio-bucket",
    accessKeyLabel: "Access Key ID",
    secretKeyLabel: "Secret Access Key",
    prefixLabel: "Folder Prefix (Optional)",
    prefixPlaceholder: "audio",
    publicUrlLabel: "Public Base URL (CDN / Custom Domain)",
    publicUrlPlaceholder: "https://audio.yoursite.com",
    publicUrlHint:
      "Used to build public URLs in the copied <voxfoundry-player> embed snippet (e.g. R2 Custom Domain or pub-xxx.r2.dev).",
    forcePathStyleLabel: "Use path-style URLs (recommended for Cloudflare R2 & MinIO)",
    uploadPlayerJsLabel: "Also upload voxfoundry-player.js (~4 KB) alongside MP3 & cues.json",
    testBtn: "Test Connection",
    testing: "Testing...",
    saveBtn: "Save Storage Settings",
    saved: "Saved",
    testOk: (ms, status) => `Bucket reachable (${ms} ms · HTTP ${status})`,
    corsHint:
      "Tip: Make sure your bucket has public read access and CORS allows GET from your blog/website domain so <voxfoundry-player> can fetch cues.json.",
  },
  "zh-CN": {
    intro:
      "配置 Cloudflare R2 或任意 S3 兼容对象存储，在导出页一键上传 MP3 + cues.json + voxfoundry-player.js，并自动复制可直接嵌入博客的播放器代码。密钥仅保存在本机。",
    desktopOnly: "Cloudflare R2 / S3 上传配置仅在桌面客户端中可用。",
    enableToggle: "启用 R2 / S3 一键上传发布",
    enableDesc: "在「导出」页面展示一键上传至云端并复制嵌入代码按钮。",
    presetLabel: "服务商预设",
    presetR2: "Cloudflare R2",
    presetS3: "AWS S3",
    presetMinio: "MinIO / 自建",
    presetCustom: "其他 S3 兼容",
    endpointLabel: "S3 API 端点（Endpoint URL）",
    endpointPlaceholderR2: "https://<account-id>.r2.cloudflarestorage.com",
    endpointPlaceholderS3: "https://s3.us-east-1.amazonaws.com",
    endpointPlaceholderMinio: "http://127.0.0.1:9000",
    regionLabel: "区域（Region）",
    bucketLabel: "存储桶名称（Bucket）",
    bucketPlaceholder: "my-audio-bucket",
    accessKeyLabel: "Access Key ID",
    secretKeyLabel: "Secret Access Key",
    prefixLabel: "目录前缀（可选）",
    prefixPlaceholder: "audio",
    publicUrlLabel: "公开访问域名（Public Base URL）",
    publicUrlPlaceholder: "https://audio.yoursite.com",
    publicUrlHint:
      "用于生成复制后的 <voxfoundry-player> 嵌入代码地址（例如 R2 自定义域名或 pub-xxx.r2.dev）。",
    forcePathStyleLabel: "使用 Path-Style 路径风格（Cloudflare R2 / MinIO 推荐开启）",
    uploadPlayerJsLabel: "同时上传 voxfoundry-player.js（约 4 KB）与 MP3、cues.json",
    testBtn: "测试连接",
    testing: "测试中...",
    saveBtn: "保存存储配置",
    saved: "已保存",
    testOk: (ms, status) => `存储桶连接成功（${ms} ms · HTTP ${status}）`,
    corsHint:
      "提示：请确保你的 R2 / S3 存储桶已开启公开读取，并配置 CORS 允许博客域名 GET 请求，以便播放器加载 cues.json。",
  },
  ja: {
    intro:
      "Cloudflare R2 または S3 互換バケットを設定すると、MP3・cues.json・voxfoundry-player.js をワンクリックでアップロードし、埋め込みスニペットを自動コピーできます。認証情報はローカルに保存されます。",
    desktopOnly: "Cloudflare R2 / S3 設定はデスクトップアプリで利用できます。",
    enableToggle: "R2 / S3 ワンクリックアップロードを有効化",
    enableDesc: "エクスポート画面にクラウド公開ボタンを表示します。",
    presetLabel: "プロバイダープリセット",
    presetR2: "Cloudflare R2",
    presetS3: "AWS S3",
    presetMinio: "MinIO / セルフホスト",
    presetCustom: "カスタム S3",
    endpointLabel: "S3 エンドポイント URL",
    endpointPlaceholderR2: "https://<account-id>.r2.cloudflarestorage.com",
    endpointPlaceholderS3: "https://s3.us-east-1.amazonaws.com",
    endpointPlaceholderMinio: "http://127.0.0.1:9000",
    regionLabel: "リージョン",
    bucketLabel: "バケット名",
    bucketPlaceholder: "my-audio-bucket",
    accessKeyLabel: "Access Key ID",
    secretKeyLabel: "Secret Access Key",
    prefixLabel: "フォルダプレフィックス（任意）",
    prefixPlaceholder: "audio",
    publicUrlLabel: "公開ベース URL（CDN / カスタムドメイン）",
    publicUrlPlaceholder: "https://audio.yoursite.com",
    publicUrlHint:
      "コピーされる <voxfoundry-player> 埋め込みコードの公開 URL 生成に使用します。",
    forcePathStyleLabel: "パス形式 URL を使用（Cloudflare R2 / MinIO 推奨）",
    uploadPlayerJsLabel: "MP3・cues.json と一緒に voxfoundry-player.js もアップロード",
    testBtn: "接続テスト",
    testing: "テスト中...",
    saveBtn: "ストレージ設定を保存",
    saved: "保存しました",
    testOk: (ms, status) => `接続成功（${ms} ms · HTTP ${status}）`,
    corsHint:
      "ヒント：外部サイトから cues.json を読み込めるよう、バケットの公開読み取りと CORS（GET 許可）を設定してください。",
  },
  ko: {
    intro:
      "Cloudflare R2 또는 S3 호환 버킷을 설정하면 MP3, cues.json, voxfoundry-player.js를 원클릭으로 업로드하고 임베드 스니펫을 자동 복사할 수 있습니다. 자격 증명은 로컬에만 저장됩니다.",
    desktopOnly: "Cloudflare R2 / S3 설정은 데스크톱 앱에서 사용할 수 있습니다.",
    enableToggle: "R2 / S3 원클릭 업로드 활성화",
    enableDesc: "내보내기 탭에 클라우드 업로드 버튼을 표시합니다.",
    presetLabel: "제공자 프리셋",
    presetR2: "Cloudflare R2",
    presetS3: "AWS S3",
    presetMinio: "MinIO / 자체 호스팅",
    presetCustom: "사용자 지정 S3",
    endpointLabel: "S3 엔드포인트 URL",
    endpointPlaceholderR2: "https://<account-id>.r2.cloudflarestorage.com",
    endpointPlaceholderS3: "https://s3.us-east-1.amazonaws.com",
    endpointPlaceholderMinio: "http://127.0.0.1:9000",
    regionLabel: "리전",
    bucketLabel: "버킷 이름",
    bucketPlaceholder: "my-audio-bucket",
    accessKeyLabel: "Access Key ID",
    secretKeyLabel: "Secret Access Key",
    prefixLabel: "폴더 접두사 (선택)",
    prefixPlaceholder: "audio",
    publicUrlLabel: "공개 기본 URL (CDN / 커스텀 도메인)",
    publicUrlPlaceholder: "https://audio.yoursite.com",
    publicUrlHint:
      "복사되는 <voxfoundry-player> 임베드 코드의 공개 URL 생성에 사용됩니다.",
    forcePathStyleLabel: "Path-Style URL 사용 (Cloudflare R2 / MinIO 권장)",
    uploadPlayerJsLabel: "MP3 및 cues.json과 함께 voxfoundry-player.js도 업로드",
    testBtn: "연결 테스트",
    testing: "테스트 중...",
    saveBtn: "스토리지 설정 저장",
    saved: "저장됨",
    testOk: (ms, status) => `버킷 연결 성공 (${ms} ms · HTTP ${status})`,
    corsHint:
      "팁: 블로그에서 cues.json을 불러올 수 있도록 버킷의 공개 읽기 및 CORS(GET 허용)를 설정하세요.",
  },
  es: {
    intro:
      "Configura Cloudflare R2 o cualquier bucket compatible con S3 para subir MP3 + cues.json + voxfoundry-player.js en un clic y copiar automáticamente el fragmento incrustable. Las credenciales se guardan localmente.",
    desktopOnly: "La configuración de Cloudflare R2 / S3 está disponible en la app de escritorio.",
    enableToggle: "Activar subida en un clic a R2 / S3",
    enableDesc: "Muestra el botón de publicación en la nube en la pestaña Exportar.",
    presetLabel: "Proveedor",
    presetR2: "Cloudflare R2",
    presetS3: "AWS S3",
    presetMinio: "MinIO / Autoalojado",
    presetCustom: "S3 personalizado",
    endpointLabel: "URL del endpoint S3",
    endpointPlaceholderR2: "https://<account-id>.r2.cloudflarestorage.com",
    endpointPlaceholderS3: "https://s3.us-east-1.amazonaws.com",
    endpointPlaceholderMinio: "http://127.0.0.1:9000",
    regionLabel: "Región",
    bucketLabel: "Nombre del bucket",
    bucketPlaceholder: "my-audio-bucket",
    accessKeyLabel: "Access Key ID",
    secretKeyLabel: "Secret Access Key",
    prefixLabel: "Prefijo de carpeta (opcional)",
    prefixPlaceholder: "audio",
    publicUrlLabel: "URL pública base (CDN / Dominio propio)",
    publicUrlPlaceholder: "https://audio.yoursite.com",
    publicUrlHint:
      "Se usa para generar las URLs públicas del código <voxfoundry-player> copiado.",
    forcePathStyleLabel: "Usar URLs path-style (recomendado para Cloudflare R2 y MinIO)",
    uploadPlayerJsLabel: "Subir también voxfoundry-player.js junto con MP3 y cues.json",
    testBtn: "Probar conexión",
    testing: "Probando...",
    saveBtn: "Guardar configuración",
    saved: "Guardado",
    testOk: (ms, status) => `Bucket accesible (${ms} ms · HTTP ${status})`,
    corsHint:
      "Consejo: habilita lectura pública y CORS (GET) en tu bucket para que el reproductor pueda cargar cues.json desde tu sitio.",
  },
  fr: {
    intro:
      "Configurez Cloudflare R2 ou un bucket compatible S3 pour téléverser MP3 + cues.json + voxfoundry-player.js en un clic et copier automatiquement le code d'intégration. Les clés restent sur votre appareil.",
    desktopOnly: "La configuration Cloudflare R2 / S3 est disponible dans l'application de bureau.",
    enableToggle: "Activer l'envoi R2 / S3 en un clic",
    enableDesc: "Affiche le bouton de publication cloud dans l'onglet Exporter.",
    presetLabel: "Fournisseur",
    presetR2: "Cloudflare R2",
    presetS3: "AWS S3",
    presetMinio: "MinIO / Auto-hébergé",
    presetCustom: "S3 personnalisé",
    endpointLabel: "URL du point de terminaison S3",
    endpointPlaceholderR2: "https://<account-id>.r2.cloudflarestorage.com",
    endpointPlaceholderS3: "https://s3.us-east-1.amazonaws.com",
    endpointPlaceholderMinio: "http://127.0.0.1:9000",
    regionLabel: "Région",
    bucketLabel: "Nom du bucket",
    bucketPlaceholder: "my-audio-bucket",
    accessKeyLabel: "Access Key ID",
    secretKeyLabel: "Secret Access Key",
    prefixLabel: "Préfixe de dossier (optionnel)",
    prefixPlaceholder: "audio",
    publicUrlLabel: "URL publique de base (CDN / Domaine personnalisé)",
    publicUrlPlaceholder: "https://audio.yoursite.com",
    publicUrlHint:
      "Utilisée pour construire les liens publics du snippet <voxfoundry-player> copié.",
    forcePathStyleLabel: "Utiliser les URLs path-style (recommandé pour Cloudflare R2 et MinIO)",
    uploadPlayerJsLabel: "Téléverser aussi voxfoundry-player.js avec MP3 et cues.json",
    testBtn: "Tester la connexion",
    testing: "Test en cours...",
    saveBtn: "Enregistrer le stockage",
    saved: "Enregistré",
    testOk: (ms, status) => `Bucket accessible (${ms} ms · HTTP ${status})`,
    corsHint:
      "Astuce : activez l'accès public en lecture et CORS (GET) sur le bucket afin que le lecteur puisse charger cues.json.",
  },
};

export function S3StorageSettingsPanel({
  inTauri,
  locale,
  isDark,
  onConfigChanged,
}: S3StorageSettingsPanelProps) {
  const c = STORAGE_COPY[locale] ?? STORAGE_COPY.en;
  const [config, setConfig] = useState<S3StorageConfig>(defaultS3StorageConfig);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [showSecret, setShowSecret] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<S3TestResult | null>(null);

  useEffect(() => {
    if (!inTauri) {
      setLoading(false);
      return;
    }
    let mounted = true;
    void getS3StorageConfigBridge()
      .then((loaded) => {
        if (mounted) setConfig(loaded);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [inTauri]);

  if (!inTauri) {
    return (
      <div
        className={`rounded-xl border p-4 text-xs ${
          isDark
            ? "border-slate-800 bg-[#0F1824]/75 text-slate-400"
            : "border-slate-200 bg-slate-50 text-slate-600"
        }`}
      >
        {c.desktopOnly}
      </div>
    );
  }

  function applyPreset(preset: S3ProviderPreset) {
    setTestResult(null);
    setConfig((prev) => {
      if (preset === "r2") {
        return {
          ...prev,
          providerPreset: "r2",
          region: "auto",
          forcePathStyle: true,
        };
      }
      if (preset === "s3") {
        return {
          ...prev,
          providerPreset: "s3",
          region: prev.region === "auto" || !prev.region ? "us-east-1" : prev.region,
          endpoint:
            prev.endpoint.trim() && !prev.endpoint.includes("r2.cloudflarestorage.com")
              ? prev.endpoint
              : "https://s3.us-east-1.amazonaws.com",
          forcePathStyle: false,
        };
      }
      if (preset === "minio") {
        return {
          ...prev,
          providerPreset: "minio",
          region: prev.region === "auto" || !prev.region ? "us-east-1" : prev.region,
          forcePathStyle: true,
        };
      }
      return { ...prev, providerPreset: "custom" };
    });
  }

  async function handleTest() {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await testS3StorageConnectionBridge(config);
      setTestResult(res);
    } catch (err) {
      setTestResult({
        ok: false,
        statusCode: 0,
        latencyMs: 0,
        error: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setTesting(false);
    }
  }

  async function handleSave() {
    setSaving(true);
    setSaveError(null);
    try {
      const saved = await saveS3StorageConfigBridge(config);
      setConfig(saved);
      setSavedToast(true);
      onConfigChanged?.();
      window.setTimeout(() => setSavedToast(false), 1800);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }

  const cardCls = `rounded-xl border p-4 space-y-3.5 ${
    isDark
      ? "border-slate-800/90 bg-[#0F1824]/75"
      : "border-slate-200/90 bg-slate-50/75"
  }`;

  const inputCls = `w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none transition ${
    isDark
      ? "border-slate-700/80 bg-[#080F18] text-slate-100 placeholder:text-slate-600 focus:border-teal-400"
      : "border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:border-teal-600"
  }`;

  const labelCls = `mb-1 block text-[11px] font-medium ${
    isDark ? "text-slate-400" : "text-slate-600"
  }`;

  const endpointPlaceholder =
    config.providerPreset === "s3"
      ? c.endpointPlaceholderS3
      : config.providerPreset === "minio"
        ? c.endpointPlaceholderMinio
        : c.endpointPlaceholderR2;

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12 text-xs text-slate-400">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        Loading...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <p
        className={`text-xs leading-relaxed ${
          isDark ? "text-slate-400" : "text-slate-600"
        }`}
      >
        {c.intro}
      </p>

      {/* Enable Toggle */}
      <div className={cardCls}>
        <label className="flex cursor-pointer items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                isDark
                  ? "bg-teal-500/15 text-teal-300"
                  : "bg-teal-50 text-teal-700"
              }`}
            >
              <HardDriveUpload className="h-4 w-4" />
            </div>
            <div>
              <div className="text-xs font-semibold">{c.enableToggle}</div>
              <div
                className={`text-[11px] ${
                  isDark ? "text-slate-400" : "text-slate-500"
                }`}
              >
                {c.enableDesc}
              </div>
            </div>
          </div>
          <input
            type="checkbox"
            checked={config.enabled}
            onChange={(e) =>
              setConfig((prev) => ({ ...prev, enabled: e.target.checked }))
            }
            className="h-4 w-4 rounded accent-teal-500"
          />
        </label>
      </div>

      {/* Main Config Card */}
      <div className={cardCls}>
        {/* Provider Presets */}
        <div>
          <span className={labelCls}>{c.presetLabel}</span>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: "r2", label: c.presetR2 },
                { id: "s3", label: c.presetS3 },
                { id: "minio", label: c.presetMinio },
                { id: "custom", label: c.presetCustom },
              ] as const
            ).map((preset) => {
              const active = config.providerPreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset.id)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                    active
                      ? isDark
                        ? "border-teal-400 bg-teal-500/20 text-teal-200"
                        : "border-teal-600 bg-teal-50 text-teal-800"
                      : isDark
                        ? "border-slate-700 bg-slate-900/70 text-slate-300 hover:border-slate-600"
                        : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Endpoint + Region */}
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label className={labelCls}>{c.endpointLabel}</label>
            <input
              type="text"
              value={config.endpoint}
              onChange={(e) =>
                setConfig((prev) => ({ ...prev, endpoint: e.target.value }))
              }
              placeholder={endpointPlaceholder}
              className={`font-mono ${inputCls}`}
            />
          </div>
          <div>
            <label className={labelCls}>{c.regionLabel}</label>
            <input
              type="text"
              value={config.region}
              onChange={(e) =>
                setConfig((prev) => ({ ...prev, region: e.target.value }))
              }
              placeholder="auto"
              className={`font-mono ${inputCls}`}
            />
          </div>
        </div>

        {/* Bucket + Prefix */}
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className={labelCls}>{c.bucketLabel}</label>
            <input
              type="text"
              value={config.bucket}
              onChange={(e) =>
                setConfig((prev) => ({ ...prev, bucket: e.target.value }))
              }
              placeholder={c.bucketPlaceholder}
              className={`font-mono ${inputCls}`}
            />
          </div>
          <div>
            <label className={labelCls}>{c.prefixLabel}</label>
            <input
              type="text"
              value={config.keyPrefix}
              onChange={(e) =>
                setConfig((prev) => ({ ...prev, keyPrefix: e.target.value }))
              }
              placeholder={c.prefixPlaceholder}
              className={`font-mono ${inputCls}`}
            />
          </div>
        </div>

        {/* Access Key ID + Secret Access Key */}
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className={labelCls}>{c.accessKeyLabel}</label>
            <input
              type="text"
              value={config.accessKeyId}
              onChange={(e) =>
                setConfig((prev) => ({ ...prev, accessKeyId: e.target.value }))
              }
              placeholder="AKIA... / R2 Access Key ID"
              className={`font-mono ${inputCls}`}
            />
          </div>
          <div>
            <label className={labelCls}>{c.secretKeyLabel}</label>
            <div className="relative">
              <input
                type={showSecret ? "text" : "password"}
                value={config.secretAccessKey}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    secretAccessKey: e.target.value,
                  }))
                }
                placeholder="••••••••••••••••"
                className={`pr-8 font-mono ${inputCls}`}
              />
              <button
                type="button"
                onClick={() => setShowSecret((v) => !v)}
                aria-label="Toggle secret visibility"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
              >
                {showSecret ? (
                  <EyeOff className="h-3.5 w-3.5" />
                ) : (
                  <Eye className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Public Base URL */}
        <div>
          <label className={labelCls}>{c.publicUrlLabel}</label>
          <input
            type="text"
            value={config.publicBaseUrl}
            onChange={(e) =>
              setConfig((prev) => ({ ...prev, publicBaseUrl: e.target.value }))
            }
            placeholder={c.publicUrlPlaceholder}
            className={`font-mono ${inputCls}`}
          />
          <p
            className={`mt-1 text-[11px] ${
              isDark ? "text-slate-500" : "text-slate-500"
            }`}
          >
            {c.publicUrlHint}
          </p>
        </div>

        {/* Options */}
        <div className="space-y-2 pt-1">
          <label className="flex cursor-pointer items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={config.forcePathStyle}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  forcePathStyle: e.target.checked,
                }))
              }
              className="h-3.5 w-3.5 rounded accent-teal-500"
            />
            <span className={isDark ? "text-slate-300" : "text-slate-700"}>
              {c.forcePathStyleLabel}
            </span>
          </label>
          <label className="flex cursor-pointer items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={config.uploadPlayerJs}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  uploadPlayerJs: e.target.checked,
                }))
              }
              className="h-3.5 w-3.5 rounded accent-teal-500"
            />
            <span className={isDark ? "text-slate-300" : "text-slate-700"}>
              {c.uploadPlayerJsLabel}
            </span>
          </label>
        </div>

        {/* Test Result */}
        {testResult && (
          <div
            className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-xs ${
              testResult.ok
                ? isDark
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                  : "border-emerald-200 bg-emerald-50 text-emerald-800"
                : isDark
                  ? "border-rose-500/30 bg-rose-500/10 text-rose-300"
                  : "border-rose-200 bg-rose-50 text-rose-800"
            }`}
          >
            {testResult.ok ? (
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            ) : (
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            )}
            <span className="break-all">
              {testResult.ok
                ? c.testOk(testResult.latencyMs, testResult.statusCode)
                : testResult.error || `HTTP ${testResult.statusCode}`}
            </span>
          </div>
        )}

        {saveError && (
          <div
            className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-xs ${
              isDark
                ? "border-rose-500/30 bg-rose-500/10 text-rose-300"
                : "border-rose-200 bg-rose-50 text-rose-800"
            }`}
          >
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span className="break-all">{saveError}</span>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={() => void handleTest()}
            disabled={testing}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition disabled:opacity-50 ${
              isDark
                ? "border-slate-700 bg-slate-900 text-slate-200 hover:border-teal-400"
                : "border-slate-300 bg-white text-slate-700 hover:border-teal-600"
            }`}
          >
            {testing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <PlugZap className="h-3.5 w-3.5" />
            )}
            <span>{testing ? c.testing : c.testBtn}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition disabled:opacity-50 ${
              isDark
                ? "bg-teal-500 text-slate-950 hover:bg-teal-400"
                : "bg-teal-700 text-white hover:bg-teal-800"
            }`}
          >
            {saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : savedToast ? (
              <Check className="h-3.5 w-3.5" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            <span>{savedToast ? c.saved : c.saveBtn}</span>
          </button>
        </div>
      </div>

      {/* CORS Hint */}
      <div
        className={`rounded-xl border border-dashed px-3.5 py-2.5 text-[11px] leading-relaxed ${
          isDark
            ? "border-slate-800 bg-slate-900/40 text-slate-400"
            : "border-slate-300 bg-slate-50 text-slate-600"
        }`}
      >
        {c.corsHint}
      </div>
    </div>
  );
}
