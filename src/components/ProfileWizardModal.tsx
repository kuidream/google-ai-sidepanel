import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Sparkles,
  X,
} from 'lucide-react';
import {
  DEFAULT_GEMINI_MODEL,
  GEMINI_4_PRESET_MODELS,
  PROFILE_GOAL_OPTIONS,
  PROFILE_ROLE_OPTIONS,
  PROFILE_TIME_OPTIONS,
} from '../data/products';
import { verifyGeminiApiKey, VerifyKeyResult } from '../services/geminiTaskService';
import { isChromeExtensionContext, sendExtensionMessage } from '../services/storageBridge';
import { GeminiApiConfig, UserProfile } from '../types';

interface ProfileWizardModalProps {
  isDark: boolean;
  profile: UserProfile;
  geminiApi: GeminiApiConfig;
  initialStep?: number;
  onSaveDraft: (nextProfile: UserProfile, nextGeminiApi: GeminiApiConfig) => Promise<void> | void;
  onSave: (
    nextProfile: UserProfile,
    nextGeminiApi: GeminiApiConfig,
    generateNow: boolean
  ) => Promise<void> | void;
  onOpenUrl: (url: string) => void;
  onClose: () => void;
}

const INTERVAL_OPTIONS = [
  { value: 2, label: '每 2 小时' },
  { value: 4, label: '每 4 小时' },
  { value: 24, label: '每天一次' },
  { value: 0, label: '仅手动' },
];

export function ProfileWizardModal({
  isDark,
  profile,
  geminiApi,
  initialStep = 0,
  onSaveDraft,
  onSave,
  onOpenUrl,
  onClose,
}: ProfileWizardModalProps) {
  const [step, setStep] = useState(initialStep);
  const [goals, setGoals] = useState<string[]>(profile.goals);
  const [role, setRole] = useState<string>(profile.role || PROFILE_ROLE_OPTIONS[2]);
  const [weeklyTime, setWeeklyTime] = useState<string>(profile.weeklyTime || '2-5h');
  const [currentFocus, setCurrentFocus] = useState<string>(profile.currentFocus);
  const [intervalHours, setIntervalHours] = useState<number>(
    profile.recommendIntervalHours ?? 4
  );

  // Step 4: Gemini API Key 与 Gemini 4 全系模型选择
  const [apiKey, setApiKey] = useState<string>(geminiApi.apiKey);
  const [showKey, setShowKey] = useState(false);
  const [model, setModel] = useState<string>(geminiApi.model || DEFAULT_GEMINI_MODEL);
  const [customModelMode, setCustomModelMode] = useState(false);
  const [availableModels, setAvailableModels] = useState<string[]>(
    geminiApi.availableModels
  );
  const [verifiedAt, setVerifiedAt] = useState<string | null>(geminiApi.verifiedAt);
  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(geminiApi.lastError);
  const [saving, setSaving] = useState(false);

  const buildDraftPayload = (markCompleted: boolean): {
    nextProfile: UserProfile;
    nextGeminiApi: GeminiApiConfig;
  } => {
    const nextGoals = goals.length > 0 ? goals : profile.goals;
    const summaryGoals = nextGoals.length > 0 ? nextGoals : ['工作提效'];
    const summary = `${role} · ${summaryGoals.slice(0, 2).join(' / ')}`;
    return {
      nextProfile: {
        completed: markCompleted || profile.completed || (nextGoals.length > 0 && Boolean(role)),
        goals: nextGoals,
        role,
        weeklyTime,
        currentFocus: currentFocus.trim(),
        recommendIntervalHours: intervalHours,
        personaSummary: profile.personaSummary || summary,
        updatedAt: new Date().toISOString(),
      },
      nextGeminiApi: {
        apiKey: apiKey.trim(),
        model: model.trim() || DEFAULT_GEMINI_MODEL,
        availableModels,
        verifiedAt,
        lastError: verifyError,
      },
    };
  };

  // 每切一步、验证 Key 或关闭弹窗时都自动落盘保存个人设定档草稿，绝不因 API 报错丢失已填内容
  const persistCurrentDraft = (markCompleted = false) => {
    const { nextProfile, nextGeminiApi } = buildDraftPayload(markCompleted);
    void onSaveDraft(nextProfile, nextGeminiApi);
  };

  const handleCloseWithDraft = () => {
    persistCurrentDraft(step >= 2);
    onClose();
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleCloseWithDraft();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const toggleGoal = (goal: string) => {
    setGoals((prev) =>
      prev.includes(goal) ? prev.filter((g) => g !== goal) : [...prev, goal]
    );
  };

  const presetMap = useMemo(
    () => new Map(GEMINI_4_PRESET_MODELS.map((p) => [p.id, p])),
    []
  );

  // 合并「API 实测可用模型」与「Gemini 4 预设模型」，无论是否先点验证都可直接下拉选取
  const dropdownModelIds = useMemo(() => {
    const presetIds = GEMINI_4_PRESET_MODELS.map((p) => p.id);
    const ordered =
      availableModels.length > 0
        ? [...availableModels, ...presetIds]
        : [...presetIds];
    if (model.trim()) {
      ordered.unshift(model.trim());
    }
    return Array.from(new Set(ordered));
  }, [availableModels, model]);

  const runVerifyViaBestChannel = async (rawKey: string): Promise<VerifyKeyResult> => {
    if (isChromeExtensionContext()) {
      const viaBg = await sendExtensionMessage<VerifyKeyResult>({
        type: 'VERIFY_GEMINI_KEY',
        apiKey: rawKey,
      });
      if (viaBg) return viaBg;
    }
    return verifyGeminiApiKey(rawKey);
  };

  const handleVerifyKey = async () => {
    // 验证前先把前面填好的个人设定档落盘保存，避免验证报错后丢失
    persistCurrentDraft(true);
    setVerifying(true);
    setVerifyError(null);
    const res = await runVerifyViaBestChannel(apiKey);
    setVerifying(false);

    if (!res.ok) {
      setVerifyError(res.error || '验证失败');
      setVerifiedAt(null);
      return;
    }

    const nextModel = res.models.includes(model) ? model : res.recommendedModel;
    const nextVerifiedAt = new Date().toISOString();
    setAvailableModels(res.models);
    setVerifiedAt(nextVerifiedAt);
    setVerifyError(null);
    setModel(nextModel);

    const { nextProfile } = buildDraftPayload(true);
    void onSaveDraft(nextProfile, {
      apiKey: apiKey.trim(),
      model: nextModel,
      availableModels: res.models,
      verifiedAt: nextVerifiedAt,
      lastError: null,
    });
  };

  const handleFinish = async (generateNow: boolean) => {
    const trimmedKey = apiKey.trim();
    if (generateNow && !trimmedKey) {
      setVerifyError('请先填写你的 Gemini API Key，才能调用 Gemini 生成真实专属任务。');
      return;
    }

    setSaving(true);
    try {
      // 不再用 models.list 硬卡死「保存并生成任务」：直接保存并交由后台 generateContent 执行（自带模型 403/404 自动降级与原始报错透出）
      const finalModel = model.trim() || DEFAULT_GEMINI_MODEL;
      const nextGoals = goals.length > 0 ? goals : ['工作提效'];
      const summary = `${role} · ${nextGoals.slice(0, 2).join(' / ')}`;

      await onSave(
        {
          completed: true,
          goals: nextGoals,
          role,
          weeklyTime,
          currentFocus: currentFocus.trim(),
          recommendIntervalHours: intervalHours,
          personaSummary: profile.personaSummary || summary,
          updatedAt: new Date().toISOString(),
        },
        {
          apiKey: trimmedKey,
          model: finalModel,
          availableModels,
          verifiedAt,
          lastError: null,
        },
        generateNow
      );
    } finally {
      setSaving(false);
    }
  };

  const surface = isDark
    ? 'bg-slate-900 border-slate-800 text-slate-100'
    : 'bg-white border-slate-200/90 text-slate-900';
  const muted = isDark ? 'text-slate-400' : 'text-slate-500';
  const divider = isDark ? 'border-slate-800' : 'border-slate-100';
  const chipIdle = isDark
    ? 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80';
  const chipActive = isDark
    ? 'bg-slate-100 text-slate-900 font-semibold'
    : 'bg-slate-900 text-white font-semibold';
  const inputCls = isDark
    ? 'bg-slate-800/70 border-slate-700 text-slate-100'
    : 'bg-slate-50 border-slate-200 text-slate-800';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/35 p-2.5 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-wizard-title"
      onClick={handleCloseWithDraft}
    >
      <div
        className={`w-full max-w-[380px] max-h-[90vh] overflow-y-auto thin-scroll rounded-2xl border p-4 shadow-2xl ${surface}`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* 顶部 */}
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 id="profile-wizard-title" className="text-[14px] font-semibold">
              个人设定档 & Gemini 4 API
            </h2>
            <p className={`text-[10.5px] font-mono tabular-nums ${muted}`}>
              步骤 {step + 1} / 4 · {step === 3 ? '填写 API Key 与模型' : '定制个人画像（自动保存）'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleCloseWithDraft}
            aria-label="关闭"
            className={`inline-flex h-7 w-7 items-center justify-center rounded-full cursor-pointer ${
              isDark
                ? 'text-slate-400 hover:bg-slate-800 hover:text-slate-100'
                : 'text-slate-400 hover:bg-slate-100 hover:text-slate-800'
            }`}
          >
            <X size={15} />
          </button>
        </div>

        {/* 4 步进度条 */}
        <div className="mt-3 flex gap-1">
          {[0, 1, 2, 3].map((i) => (
            <button
              key={i}
              type="button"
              onClick={() => {
                persistCurrentDraft(step >= 2);
                setStep(i);
              }}
              aria-label={`跳至第 ${i + 1} 步`}
              className={`h-1.5 flex-1 rounded-full transition-colors cursor-pointer ${
                i <= step
                  ? 'bg-[#2B82F6]'
                  : isDark
                    ? 'bg-slate-800'
                    : 'bg-slate-100'
              }`}
            />
          ))}
        </div>

        {/* 步骤主体 */}
        <div className="mt-4 min-h-[220px]">
          {step === 0 && (
            <div className="space-y-3">
              <div className="text-[12.5px] font-medium">
                你平时主要用谷歌 AI 做什么？（可多选）
              </div>
              <div className="grid grid-cols-2 gap-2">
                {PROFILE_GOAL_OPTIONS.map((item) => {
                  const active = goals.includes(item);
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => toggleGoal(item)}
                      className={`rounded-xl px-3 py-2 text-[11.5px] text-left cursor-pointer transition-colors ${
                        active ? chipActive : chipIdle
                      }`}
                    >
                      {item}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <div className="space-y-2">
                <div className="text-[12.5px] font-medium">你当前的身份</div>
                <div className="flex flex-wrap gap-1.5">
                  {PROFILE_ROLE_OPTIONS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setRole(opt)}
                      className={`rounded-lg px-2.5 py-1.5 text-[11px] cursor-pointer transition-colors ${
                        role === opt ? chipActive : chipIdle
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-[12.5px] font-medium">每周可投入时间</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {PROFILE_TIME_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setWeeklyTime(opt.value)}
                      className={`rounded-lg px-2 py-1.5 text-[10.5px] cursor-pointer transition-colors ${
                        weeklyTime === opt.value ? chipActive : chipIdle
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <label className="block space-y-1.5">
                <span className="text-[12.5px] font-medium">
                  最近最想做成的一件事 / 在做的项目
                </span>
                <textarea
                  rows={3}
                  maxLength={220}
                  value={currentFocus}
                  onChange={(e) => setCurrentFocus(e.target.value)}
                  placeholder="例如：用 Antigravity 上线一个独立工具、用 Colab 跑完量化回测、或者用 Notebook 吃透系统设计…"
                  className={`w-full rounded-xl border px-3 py-2 text-[11.5px] leading-relaxed resize-none focus:outline-none focus:border-[#2B82F6] ${inputCls}`}
                />
              </label>

              <div className="space-y-1.5">
                <div className="text-[12px] font-medium">后台自动生成任务周期</div>
                <div className="grid grid-cols-4 gap-1.5">
                  {INTERVAL_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setIntervalHours(opt.value)}
                      className={`rounded-lg py-1.5 text-[10px] cursor-pointer transition-colors ${
                        intervalHours === opt.value ? chipActive : chipIdle
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <p className={`text-[10px] leading-relaxed ${muted}`}>
                  开启后 Chrome 后台将按周期自动调用你选定的 Gemini 4 模型，结合真实余额与活跃度刷新任务。
                </p>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium">
                  <KeyRound size={13} className="text-[#2B82F6]" />
                  填写你的 Gemini API Key
                </span>
                <button
                  type="button"
                  onClick={() => onOpenUrl('https://aistudio.google.com/apikey')}
                  className="inline-flex items-center gap-0.5 text-[10.5px] font-medium text-[#2B82F6] hover:underline cursor-pointer"
                >
                  去 AI Studio 获取
                  <ExternalLink size={10} />
                </button>
              </div>

              <div className="relative">
                <input
                  type={showKey ? 'text' : 'password'}
                  value={apiKey}
                  onChange={(e) => {
                    setApiKey(e.target.value);
                    setVerifiedAt(null);
                    setVerifyError(null);
                  }}
                  placeholder="粘贴 AIza... 开头的 Gemini API Key"
                  autoComplete="off"
                  spellCheck={false}
                  className={`w-full rounded-xl border pl-3 pr-9 py-2 font-mono text-[11.5px] focus:outline-none focus:border-[#2B82F6] ${inputCls}`}
                />
                <button
                  type="button"
                  onClick={() => setShowKey((v) => !v)}
                  aria-label={showKey ? '隐藏 API Key' : '显示 API Key'}
                  className={`absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer ${muted} hover:text-[#2B82F6]`}
                >
                  {showKey ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={verifying || !apiKey.trim()}
                  onClick={handleVerifyKey}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium cursor-pointer disabled:opacity-45 transition-colors ${
                    isDark
                      ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {verifying ? (
                    <Loader2 size={12} className="animate-spin" />
                  ) : (
                    <CheckCircle2 size={12} className={verifiedAt ? 'text-emerald-500' : ''} />
                  )}
                  {verifying ? '验证并拉取可用模型…' : '验证 Key 并同步官方模型列表'}
                </button>

                {verifiedAt && (
                  <span className="text-[10px] font-medium text-emerald-500 shrink-0">
                    ✓ {availableModels.length} 个可用
                  </span>
                )}
              </div>

              {verifyError && (
                <div
                  className={`rounded-xl border px-3 py-2 text-[11px] leading-relaxed whitespace-pre-line break-words ${
                    isDark
                      ? 'border-red-500/30 bg-red-500/10 text-red-200'
                      : 'border-red-200 bg-red-50 text-red-700'
                  }`}
                >
                  <div>{verifyError}</div>
                  {/spend\s*cap|支出上限|spend\s*limit/i.test(verifyError) && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                      <button
                        type="button"
                        onClick={() => onOpenUrl('https://aistudio.google.com/spend')}
                        className="inline-flex items-center gap-0.5 text-[10.5px] font-semibold underline cursor-pointer"
                      >
                        ① AI Studio Spend
                        <ExternalLink size={9.5} />
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenUrl('https://console.cloud.google.com/billing/budgets')}
                        className="inline-flex items-center gap-0.5 text-[10.5px] font-semibold underline cursor-pointer"
                      >
                        ② Cloud Budgets
                        <ExternalLink size={9.5} />
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Gemini 4 预设快捷选卡 + 全量下拉选取 + 自定义模型 ID */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11.5px] font-medium">选择生成模型</span>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => onOpenUrl('https://ai.google.dev/gemini-api/docs/models')}
                      className="inline-flex items-center gap-0.5 text-[10px] text-[#2B82F6] hover:underline cursor-pointer"
                    >
                      官方模型页
                      <ExternalLink size={9.5} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setCustomModelMode((v) => !v)}
                      className="text-[10px] text-[#2B82F6] hover:underline cursor-pointer"
                    >
                      {customModelMode ? '下拉列表' : '自定义 ID'}
                    </button>
                  </div>
                </div>

                {/* 快捷点选 Gemini 4 三大核心元素模型 */}
                <div className="grid grid-cols-3 gap-1.5">
                  {GEMINI_4_PRESET_MODELS.slice(0, 3).map((preset) => {
                    const active = model === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          setModel(preset.id);
                          setCustomModelMode(false);
                        }}
                        title={preset.description}
                        className={`rounded-xl border px-2 py-1.5 text-left transition-colors cursor-pointer ${
                          active
                            ? 'border-[#2B82F6] bg-[#2B82F6]/10 text-[#2B82F6]'
                            : isDark
                              ? 'border-slate-800 bg-slate-800/60 text-slate-300 hover:border-slate-700'
                              : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300'
                        }`}
                      >
                        <div className="text-[10.5px] font-semibold truncate">
                          {preset.label.replace(/^Gemini\s+/i, '')}
                        </div>
                        <div className={`text-[9px] truncate ${active ? 'text-[#2B82F6]/85' : muted}`}>
                          {preset.badge}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {customModelMode ? (
                  <input
                    type="text"
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    placeholder="输入模型 ID，例如 gemini-4-neon / gemini-4-carbon"
                    className={`w-full rounded-xl border px-3 py-2 font-mono text-[11px] focus:outline-none focus:border-[#2B82F6] ${inputCls}`}
                  />
                ) : (
                  <select
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    aria-label="选择 Gemini 模型"
                    className={`w-full rounded-xl border px-2.5 py-2 font-mono text-[11px] focus:outline-none focus:border-[#2B82F6] ${inputCls}`}
                  >
                    {dropdownModelIds.map((id) => {
                      const preset = presetMap.get(id);
                      const isApiVerified = availableModels.includes(id);
                      const tag = isApiVerified
                        ? ' [已验证可用]'
                        : preset
                          ? ` (${preset.badge})`
                          : '';
                      return (
                        <option key={id} value={id}>
                          {preset ? `${preset.label} · ${id}` : id}
                          {tag}
                        </option>
                      );
                    })}
                  </select>
                )}

                {presetMap.get(model) && (
                  <p className={`text-[10px] leading-snug ${muted}`}>
                    {presetMap.get(model)?.description}
                  </p>
                )}
              </div>

              <p className={`text-[10px] leading-relaxed ${muted}`}>
                隐私说明：设定档与 API Key 仅隔离保存在本机 Chrome 存储中，仅直连 Google 官方 Gemini API。
              </p>
            </div>
          )}
        </div>

        {/* 底部操作栏 */}
        <div className={`mt-4 pt-3 border-t flex items-center justify-between gap-2 ${divider}`}>
          <button
            type="button"
            disabled={step === 0 || saving}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className={`inline-flex items-center gap-0.5 rounded-lg px-2 py-1 text-[11px] cursor-pointer disabled:opacity-30 ${muted} hover:text-[#2B82F6]`}
          >
            <ChevronLeft size={13} />
            上一步
          </button>

          {step < 3 ? (
            <button
              type="button"
              onClick={() => {
                persistCurrentDraft(step >= 1);
                setStep((s) => Math.min(3, s + 1));
              }}
              className="inline-flex items-center gap-0.5 rounded-lg bg-[#2B82F6] px-3.5 py-1.5 text-[11px] font-medium text-white hover:bg-[#1d6ee0] cursor-pointer"
            >
              下一步
              <ChevronRight size={13} />
            </button>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={saving}
                onClick={() => handleFinish(false)}
                className={`rounded-lg px-2.5 py-1.5 text-[11px] cursor-pointer ${muted} hover:text-[#2B82F6]`}
              >
                仅保存
              </button>
              <button
                type="button"
                disabled={saving || verifying}
                onClick={() => handleFinish(true)}
                className="inline-flex items-center gap-1 rounded-lg bg-[#2B82F6] px-3 py-1.5 text-[11px] font-medium text-white hover:bg-[#1d6ee0] disabled:opacity-55 cursor-pointer"
              >
                {saving ? (
                  <Loader2 size={12} className="animate-spin" />
                ) : (
                  <Sparkles size={12} />
                )}
                {saving ? '生成中…' : '保存并生成任务'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
