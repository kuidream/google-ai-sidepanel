import { useEffect, useState } from 'react';
import { Check, ChevronDown, Copy, ExternalLink, Sparkles } from 'lucide-react';
import { formatRelativeTime } from '../data/products';
import { PRODUCT_PLAYBOOKS } from '../data/productTips';
import {
  ExtensionSettings,
  ProductCatalogItem,
  ProductRuntimeState,
} from '../types';

interface ProductGuidesProps {
  isDark: boolean;
  catalog: ProductCatalogItem;
  runtime: ProductRuntimeState;
  settings: ExtensionSettings;
  onUpdateSettings: (patch: Partial<ExtensionSettings>) => void;
  onOpenUrl: (url: string, productId?: string) => void;
  onFocusColabTab: () => void;
}

export function ProductGuides({
  isDark,
  catalog,
  runtime,
  settings,
  onUpdateSettings,
  onOpenUrl,
  onFocusColabTab,
}: ProductGuidesProps) {
  const [openTipId, setOpenTipId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    setOpenTipId(null);
    setCopiedId(null);
  }, [catalog.id]);

  const divider = isDark ? 'border-slate-800' : 'border-slate-100';
  const muted = isDark ? 'text-slate-400' : 'text-slate-500';
  const strong = isDark ? 'text-slate-100' : 'text-slate-800';
  const bodyText = isDark ? 'text-slate-300' : 'text-slate-600';

  const playbook = PRODUCT_PLAYBOOKS[catalog.id];

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 1600);
    } catch {
      // 忽略受限环境剪贴板异常
    }
  };

  const renderControlBlock = () => {
    if (catalog.id === 'ai-studio') {
      const autoDetected = runtime.official.spendCapSet;
      const isConfirmed = autoDetected === true || settings.aiStudioSpendCapManualConfirmed;

      return (
        <div className="space-y-2.5 text-[11.5px]">
          {runtime.official.claimableCredits && (
            <div
              className={`rounded-xl border px-2.5 py-2 text-[11px] flex items-center justify-between gap-2 ${
                isDark
                  ? 'border-amber-500/30 bg-amber-500/10 text-amber-200'
                  : 'border-amber-200 bg-amber-50 text-amber-800'
              }`}
            >
              <span className="inline-flex items-center gap-1 font-medium">
                <Sparkles size={12} />
                页面检测到可领取每月赠金
              </span>
              <button
                type="button"
                onClick={() => onOpenUrl('https://aistudio.google.com/billing', 'ai-studio')}
                className="shrink-0 font-semibold text-[#2B82F6] hover:underline cursor-pointer"
              >
                去领取
              </button>
            </div>
          )}

          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className={`font-medium ${isConfirmed ? strong : 'text-amber-500'}`}>
                {autoDetected === true
                  ? '页面已检测到月度支出上限'
                  : settings.aiStudioSpendCapManualConfirmed
                    ? '已手动确认支出上限'
                    : autoDetected === false
                      ? '页面显示尚未设置支出上限'
                      : '请确认是否已设月度支出上限'}
              </div>
              <div className={`mt-0.5 text-[10px] ${muted}`}>
                上次核对：{formatRelativeTime(settings.aiStudioSpendCapCheckedAt)}
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                onUpdateSettings({
                  aiStudioSpendCapManualConfirmed: !settings.aiStudioSpendCapManualConfirmed,
                  aiStudioSpendCapCheckedAt: new Date().toISOString(),
                })
              }
              className={`rounded-lg px-2.5 py-1 text-[11px] cursor-pointer shrink-0 transition-colors ${
                isDark
                  ? 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {settings.aiStudioSpendCapManualConfirmed ? '取消确认' : '已设置'}
            </button>
          </div>

          <div className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] ${muted}`}>
            <span>支出上限两处入口：</span>
            <button
              type="button"
              onClick={() => {
                onUpdateSettings({ aiStudioSpendCapCheckedAt: new Date().toISOString() });
                onOpenUrl('https://aistudio.google.com/spend', 'ai-studio');
              }}
              className="inline-flex items-center gap-0.5 text-[#2B82F6] hover:underline cursor-pointer"
            >
              AI Studio Spend
              <ExternalLink size={9.5} />
            </button>
            <button
              type="button"
              onClick={() => {
                onUpdateSettings({ aiStudioSpendCapCheckedAt: new Date().toISOString() });
                onOpenUrl('https://console.cloud.google.com/billing/budgets', 'ai-studio');
              }}
              className="inline-flex items-center gap-0.5 text-[#2B82F6] hover:underline cursor-pointer"
            >
              Cloud Budgets 预算锁
              <ExternalLink size={9.5} />
            </button>
          </div>
        </div>
      );
    }

    if (catalog.id === 'colab') {
      const connected = Boolean(
        runtime.official.runtimeConnected || settings.colabConnectedSince
      );
      const elapsedMinutes =
        connected && settings.colabConnectedSince
          ? Math.max(
              0,
              Math.floor((Date.now() - new Date(settings.colabConnectedSince).getTime()) / 60000)
            )
          : 0;
      const overThreshold = connected && elapsedMinutes >= settings.colabIdleAlertMinutes;

      return (
        <div className="space-y-2.5 text-[11.5px]">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className={`font-medium ${connected ? 'text-red-500' : strong}`}>
                {connected
                  ? `${runtime.official.accelerator || '运行时'} 在线 · 已持续 ${elapsedMinutes} 分钟${overThreshold ? '（超时）' : ''}`
                  : '当前未检测到已连接的 Colab 运行时'}
              </div>
              {runtime.official.ramText && (
                <div className={`mt-0.5 font-mono text-[10px] ${muted}`}>
                  实测资源：{runtime.official.ramText}
                </div>
              )}
            </div>

            {connected && (
              <button
                type="button"
                onClick={onFocusColabTab}
                className="shrink-0 rounded-lg bg-red-500 px-2.5 py-1 text-[10.5px] font-medium text-white hover:bg-red-600 cursor-pointer"
              >
                切回断开
              </button>
            )}
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className={`text-[10.5px] ${muted}`}>GPU 挂机提醒阈值</span>
            <div className="flex items-center gap-1">
              {[15, 30, 60].map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => onUpdateSettings({ colabIdleAlertMinutes: mins })}
                  className={`rounded px-1.5 py-0.5 font-mono text-[10px] cursor-pointer transition-colors ${
                    settings.colabIdleAlertMinutes === mins
                      ? isDark
                        ? 'bg-slate-200 text-slate-900 font-semibold'
                        : 'bg-slate-900 text-white font-semibold'
                      : isDark
                        ? 'text-slate-400 hover:text-slate-200'
                        : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  {mins}分
                </button>
              ))}
            </div>
          </div>
        </div>
      );
    }

    if (catalog.id === 'gemini') {
      return (
        <div className="space-y-2 text-[11.5px]">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className={`font-medium ${strong}`}>长对话沉淀提醒</div>
              <div className={`text-[10px] ${muted}`}>
                当前对话已计 {runtime.localCurrentConversationTurns} 轮，达到阈值提醒存入 Notebook
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {[15, 20, 30].map((turns) => (
                <button
                  key={turns}
                  type="button"
                  onClick={() => onUpdateSettings({ geminiLongChatTurnsThreshold: turns })}
                  className={`rounded px-1.5 py-0.5 font-mono text-[10px] cursor-pointer transition-colors ${
                    settings.geminiLongChatTurnsThreshold === turns
                      ? isDark
                        ? 'bg-slate-200 text-slate-900 font-semibold'
                        : 'bg-slate-900 text-white font-semibold'
                      : isDark
                        ? 'text-slate-400 hover:text-slate-200'
                        : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  {turns}轮
                </button>
              ))}
            </div>
          </div>
        </div>
      );
    }

    if (catalog.id === 'notebooklm') {
      return (
        <div className="space-y-1.5 text-[11.5px]">
          <div className={`font-medium ${strong}`}>当前学习主题（将同步给 Gemini 任务生成）</div>
          <input
            type="text"
            value={settings.notebookLearningGoal}
            onChange={(e) => onUpdateSettings({ notebookLearningGoal: e.target.value })}
            placeholder="例如：系统架构设计 / 某开源论文精读…"
            aria-label="当前学习主题"
            className={`w-full rounded-lg border px-2.5 py-1.5 text-[11px] focus:outline-none focus:border-[#2B82F6] ${
              isDark
                ? 'bg-slate-800/60 border-slate-700 text-slate-100'
                : 'bg-slate-50 border-slate-200 text-slate-800'
            }`}
          />
        </div>
      );
    }

    return null;
  };

  const controlBlock = renderControlBlock();
  const quickLinks = playbook?.links ?? [];
  const tips = playbook?.tips ?? [];

  return (
    <div className={`mt-4 pt-4 border-t space-y-3.5 ${divider}`}>
      {controlBlock}

      {quickLinks.length > 0 && (
        <div
          className={`flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[10.5px] ${
            controlBlock ? `pt-3 border-t ${divider}` : ''
          }`}
        >
          {quickLinks.map((lnk) => (
            <button
              key={lnk.url}
              type="button"
              onClick={() => {
                if (lnk.stampAiStudioCheck) {
                  onUpdateSettings({ aiStudioSpendCapCheckedAt: new Date().toISOString() });
                }
                onOpenUrl(lnk.url, catalog.id);
              }}
              className={`inline-flex items-center gap-0.5 hover:text-[#2B82F6] hover:underline transition-colors cursor-pointer ${muted}`}
            >
              {lnk.label}
              <ExternalLink size={9.5} />
            </button>
          ))}
        </div>
      )}

      {tips.length > 0 && (
        <div className={controlBlock || quickLinks.length > 0 ? `pt-3 border-t ${divider}` : ''}>
          <div className="flex items-center justify-between mb-1.5">
            <span className={`text-[10.5px] font-medium ${muted}`}>实战技巧与避坑</span>
            <span className={`text-[10px] ${muted}`}>点击展开</span>
          </div>

          <div className={`divide-y ${divider}`}>
            {tips.map((tip) => {
              const isOpen = openTipId === tip.id;
              return (
                <div key={tip.id}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenTipId(isOpen ? null : tip.id)}
                    className="w-full py-2 flex items-center justify-between gap-2 text-left cursor-pointer group"
                  >
                    <span
                      className={`text-[11.5px] leading-snug transition-colors ${
                        isOpen ? 'font-semibold text-[#2B82F6]' : `${strong} group-hover:text-[#2B82F6]`
                      }`}
                    >
                      {tip.title}
                    </span>
                    <span className="inline-flex items-center gap-1.5 shrink-0">
                      {tip.tag && (
                        <span className={`text-[9.5px] font-mono ${muted}`}>{tip.tag}</span>
                      )}
                      <ChevronDown
                        size={12}
                        className={`${muted} transition-transform duration-150 ${
                          isOpen ? 'rotate-180 text-[#2B82F6]' : ''
                        }`}
                      />
                    </span>
                  </button>

                  {isOpen && (
                    <div className="pb-2.5 pr-1 space-y-2">
                      <p className={`text-[11px] leading-relaxed ${bodyText}`}>
                        {tip.detail}
                      </p>
                      {tip.copyText && (
                        <button
                          type="button"
                          onClick={() => handleCopy(tip.id, tip.copyText!)}
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[10px] cursor-pointer transition-colors ${
                            isDark
                              ? 'bg-slate-800 text-slate-300 hover:text-white'
                              : 'bg-slate-100 text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {copiedId === tip.id ? (
                            <>
                              <Check size={10} className="text-emerald-500" />
                              已复制
                            </>
                          ) : (
                            <>
                              <Copy size={10} />
                              {tip.copyLabel || `复制 ${tip.copyText}`}
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
