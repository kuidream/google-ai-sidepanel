import { useMemo, useState } from 'react';
import {
  Check,
  CheckSquare,
  Copy,
  ExternalLink,
  KeyRound,
  Loader2,
  RefreshCw,
  Settings2,
  Sparkles,
  Square,
} from 'lucide-react';
import {
  DEFAULT_GEMINI_MODEL,
  formatRelativeTime,
  GEMINI_4_PRESET_MODELS,
  PRODUCT_MAP,
} from '../data/products';
import {
  GeminiApiConfig,
  TaskRecommendation,
  UserProfile,
} from '../types';
import { ProductIcon } from './ProductIcon';

interface RecommendationsPanelProps {
  isDark: boolean;
  profile: UserProfile;
  geminiApi: GeminiApiConfig;
  recommendations: TaskRecommendation[];
  updatedAt: string | null;
  modelUsed: string | null;
  error: string | null;
  loading: boolean;
  onGenerate: (extraFocus?: string) => void;
  onChangeModel: (model: string) => void;
  onToggleCompleted: (taskId: string) => void;
  onEditProfile: (initialStep?: number) => void;
  onOpenProduct: (url: string, productId?: string) => void;
}

const PRIORITY_STYLE: Record<
  TaskRecommendation['priority'],
  { label: string; cls: string }
> = {
  high: {
    label: '高优',
    cls: 'bg-red-500/12 text-red-500 border-red-500/25',
  },
  medium: {
    label: '建议',
    cls: 'bg-blue-500/12 text-[#2B82F6] border-blue-500/25',
  },
  low: {
    label: '可选',
    cls: 'bg-slate-500/12 text-slate-500 border-slate-500/25',
  },
};

export function RecommendationsPanel({
  isDark,
  profile,
  geminiApi,
  recommendations,
  updatedAt,
  modelUsed,
  error,
  loading,
  onGenerate,
  onChangeModel,
  onToggleCompleted,
  onEditProfile,
  onOpenProduct,
}: RecommendationsPanelProps) {
  const [extraFocus, setExtraFocus] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const presetMap = useMemo(
    () => new Map(GEMINI_4_PRESET_MODELS.map((p) => [p.id, p])),
    []
  );

  const selectableModels = useMemo(() => {
    const presetIds = GEMINI_4_PRESET_MODELS.map((p) => p.id);
    const list =
      geminiApi.availableModels.length > 0
        ? [geminiApi.model, ...geminiApi.availableModels, ...presetIds]
        : [geminiApi.model, ...presetIds];
    return Array.from(new Set(list.filter((m) => m && m.trim().length > 0)));
  }, [geminiApi.availableModels, geminiApi.model]);

  const cardBg = isDark
    ? 'bg-slate-900/90 border-slate-800'
    : 'bg-white border-slate-200/80';
  const muted = isDark ? 'text-slate-400' : 'text-slate-500';
  const inputCls = isDark
    ? 'bg-slate-800/70 border-slate-700 text-slate-100'
    : 'bg-slate-50 border-slate-200 text-slate-800';

  const hasKey = Boolean(geminiApi.apiKey.trim());
  const readyToGenerate = profile.completed && hasKey;

  const scheduleText =
    profile.recommendIntervalHours > 0
      ? `每 ${profile.recommendIntervalHours} 小时自动刷新`
      : '仅手动生成';

  const handleCopyPrompt = async (taskId: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(taskId);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === taskId ? null : prev));
      }, 1600);
    } catch {
      // 忽略剪贴板异常
    }
  };

  return (
    <div className="space-y-3">
      {/* 顶部设定档与 Gemini API 状态卡 */}
      <div className={`rounded-2xl border p-3 ${cardBg}`}>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <Sparkles size={13} className="text-[#2B82F6] shrink-0" />
              <span className="text-[12.5px] font-semibold truncate">
                Gemini 智能任务参谋
              </span>
            </div>
            <p className={`mt-1 text-[10.5px] leading-snug ${muted}`}>
              {profile.completed
                ? profile.personaSummary || `${profile.role} · ${profile.goals.join(' / ')}`
                : '尚未完成个人设定档，点击下方按钮开始 4 步引导'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => onEditProfile(0)}
            className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2 py-1 text-[10.5px] cursor-pointer ${
              isDark
                ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                : 'border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Settings2 size={11} />
            设定档
          </button>
        </div>

        <div className="mt-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            <span className={`text-[10px] shrink-0 ${muted}`}>模型</span>
            <select
              value={geminiApi.model || DEFAULT_GEMINI_MODEL}
              onChange={(e) => onChangeModel(e.target.value)}
              aria-label="切换 Gemini 生成模型"
              className={`min-w-0 flex-1 rounded-lg border px-2 py-1 font-mono text-[10.5px] focus:outline-none focus:border-[#2B82F6] ${inputCls}`}
            >
              {selectableModels.map((id) => {
                const preset = presetMap.get(id);
                return (
                  <option key={id} value={id}>
                    {preset ? `${preset.label} (${preset.badge})` : id}
                  </option>
                );
              })}
            </select>
          </div>
          <button
            type="button"
            onClick={() => onOpenProduct('https://aistudio.google.com/apikey', 'ai-studio')}
            title="前往 Google AI Studio 管理或获取 API Key"
            className="inline-flex shrink-0 items-center gap-0.5 text-[10px] font-medium text-[#2B82F6] hover:underline cursor-pointer"
          >
            API 页
            <ExternalLink size={9.5} />
          </button>
        </div>

        <div className={`mt-1.5 flex items-center justify-between gap-2 text-[10px] ${muted}`}>
          <div className="flex items-center gap-2 min-w-0">
            <span className="truncate">
              {hasKey
                ? modelUsed
                  ? `上次：${modelUsed}`
                  : 'Key 已就绪'
                : '未配置 Key'}
            </span>
            <button
              type="button"
              onClick={() => onOpenProduct('https://ai.google.dev/gemini-api/docs/models')}
              className="inline-flex shrink-0 items-center gap-0.5 text-[#2B82F6] hover:underline cursor-pointer"
            >
              模型文档
              <ExternalLink size={9} />
            </button>
          </div>
          <span className="shrink-0">
            {scheduleText} · {updatedAt ? formatRelativeTime(updatedAt) : '未生成'}
          </span>
        </div>

        {/* 若已配置设定档和 Key，支持输入临时背景并一键调用 Gemini 生成 */}
        {readyToGenerate ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onGenerate(extraFocus);
            }}
            className="mt-2.5 flex items-center gap-1.5"
          >
            <input
              type="text"
              value={extraFocus}
              onChange={(e) => setExtraFocus(e.target.value)}
              placeholder="可选：补充此刻想法（如：只有20分钟想做封面）"
              className={`min-w-0 flex-1 rounded-xl border px-2.5 py-1.5 text-[11px] focus:outline-none focus:border-[#2B82F6] ${inputCls}`}
            />
            <button
              type="submit"
              disabled={loading}
              className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[#2B82F6] px-3 py-1.5 text-[11px] font-medium text-white hover:bg-[#1d6ee0] disabled:opacity-55 cursor-pointer"
            >
              {loading ? (
                <Loader2 size={12} className="animate-spin" />
              ) : (
                <RefreshCw size={11} />
              )}
              {loading ? '生成中' : '生成'}
            </button>
          </form>
        ) : (
          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              onClick={() => onEditProfile(profile.completed ? 3 : 0)}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#2B82F6] px-3 py-2 text-[11.5px] font-medium text-white hover:bg-[#1d6ee0] cursor-pointer"
            >
              <KeyRound size={13} />
              {profile.completed ? '填写 Gemini API Key 开启生成' : '填写个人设定档 + API Key'}
            </button>
          </div>
        )}
      </div>

      {/* 真实 API 错误反馈（绝不静默伪造） */}
      {error && (
        <div
          className={`rounded-2xl border px-3 py-2.5 text-[11px] leading-relaxed ${
            isDark
              ? 'border-red-500/30 bg-red-500/10 text-red-200'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          <div className="font-semibold">Gemini 生成失败</div>
          <p className="mt-0.5 whitespace-pre-line break-words">{error}</p>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
            {/spend\s*cap|支出上限|spend\s*limit/i.test(error) && (
              <>
                <button
                  type="button"
                  onClick={() => onOpenProduct('https://aistudio.google.com/spend', 'ai-studio')}
                  className="inline-flex items-center gap-0.5 text-[10.5px] font-semibold underline cursor-pointer"
                >
                  ① AI Studio Spend 调上限
                  <ExternalLink size={9.5} />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onOpenProduct('https://console.cloud.google.com/billing/budgets', 'ai-studio')
                  }
                  className="inline-flex items-center gap-0.5 text-[10.5px] font-semibold underline cursor-pointer"
                >
                  ② Cloud Budgets 查强制锁
                  <ExternalLink size={9.5} />
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => onEditProfile(3)}
              className="text-[10.5px] font-medium underline cursor-pointer"
            >
              检查 Key 与模型 →
            </button>
          </div>
        </div>
      )}

      {/* 任务列表 */}
      {loading && recommendations.length === 0 ? (
        <div className={`rounded-2xl border p-6 text-center text-[11.5px] ${cardBg} ${muted}`}>
          <Loader2 size={18} className="mx-auto mb-2 animate-spin text-[#2B82F6]" />
          正在结合个人设定档与 10 款工具真实状态调用 Gemini 生成任务…
        </div>
      ) : recommendations.length === 0 ? (
        <div className={`rounded-2xl border p-5 text-center text-[11.5px] leading-relaxed ${cardBg} ${muted}`}>
          {readyToGenerate
            ? '点击上方「生成」，由你的 Gemini API Key 基于真实 Chrome 活跃度与余额快照定制可执行任务。'
            : '这里不会展示假模板任务；完成个人设定档并填入你的 Gemini API Key 后，将由真实 Gemini 模型为你生成。'}
        </div>
      ) : (
        <div className="space-y-2.5">
          {recommendations.map((task) => {
            const catalog = PRODUCT_MAP[task.toolId];
            const pri = PRIORITY_STYLE[task.priority] ?? PRIORITY_STYLE.medium;

            return (
              <article
                key={task.id}
                className={`rounded-2xl border p-3 transition-opacity ${cardBg} ${
                  task.completed ? 'opacity-60' : ''
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <button
                    type="button"
                    onClick={() => onToggleCompleted(task.id)}
                    aria-label={task.completed ? '标记为未完成' : '标记为已完成'}
                    className={`mt-0.5 shrink-0 cursor-pointer ${
                      task.completed ? 'text-emerald-500' : muted
                    }`}
                  >
                    {task.completed ? <CheckSquare size={15} /> : <Square size={15} />}
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {catalog && (
                          <ProductIcon id={catalog.id} name={catalog.name} size={16} circle />
                        )}
                        <span
                          className={`rounded-md border px-1.5 py-0.5 text-[9.5px] font-medium shrink-0 ${pri.cls}`}
                        >
                          {pri.label}
                        </span>
                        <span className={`text-[10px] truncate ${muted}`}>
                          {catalog?.shortName ?? task.toolId}
                        </span>
                      </div>
                      <span className={`font-mono text-[10px] tabular-nums shrink-0 ${muted}`}>
                        约 {task.estimatedMinutes} 分钟
                      </span>
                    </div>

                    <h3
                      className={`mt-1.5 text-[12.5px] font-semibold leading-snug ${
                        task.completed ? 'line-through' : ''
                      }`}
                    >
                      {task.title}
                    </h3>

                    <p className={`mt-1 text-[11px] leading-relaxed ${muted}`}>
                      {task.reason}
                    </p>

                    {task.actionSteps.length > 0 && (
                      <ol className="mt-2 space-y-1">
                        {task.actionSteps.map((stepText, idx) => (
                          <li
                            key={`${task.id}-step-${idx}`}
                            className={`text-[10.5px] leading-snug flex gap-1.5 ${
                              isDark ? 'text-slate-300' : 'text-slate-700'
                            }`}
                          >
                            <span className="font-mono text-[#2B82F6] shrink-0">{idx + 1}.</span>
                            <span>{stepText}</span>
                          </li>
                        ))}
                      </ol>
                    )}

                    {/* 起手 Prompt 卡片 */}
                    {task.readyPrompt && (
                      <div
                        className={`mt-2.5 rounded-xl border p-2 ${
                          isDark
                            ? 'bg-slate-950/60 border-slate-800'
                            : 'bg-slate-50 border-slate-200/70'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className={`text-[9.5px] font-medium ${muted}`}>
                            可直接粘贴的起手指令
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopyPrompt(task.id, task.readyPrompt)}
                            className="inline-flex items-center gap-1 text-[10px] font-medium text-[#2B82F6] hover:underline cursor-pointer"
                          >
                            {copiedId === task.id ? (
                              <>
                                <Check size={10} className="text-emerald-500" />
                                已复制
                              </>
                            ) : (
                              <>
                                <Copy size={10} />
                                复制 Prompt
                              </>
                            )}
                          </button>
                        </div>
                        <p
                          className={`text-[10.5px] leading-relaxed break-words ${
                            isDark ? 'text-slate-300' : 'text-slate-700'
                          }`}
                        >
                          {task.readyPrompt}
                        </p>
                      </div>
                    )}

                    {catalog && (
                      <div className="mt-2.5 flex justify-end">
                        <button
                          type="button"
                          onClick={() => onOpenProduct(catalog.consoleUrl, catalog.id)}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-[#2B82F6] hover:underline cursor-pointer"
                        >
                          打开 {catalog.shortName} 开始执行
                          <ExternalLink size={10.5} />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
