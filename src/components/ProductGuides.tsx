import { useEffect, useState } from 'react';
import { Check, ChevronDown, Copy, ExternalLink } from 'lucide-react';
import { getQuotaPercent } from '../data/products';
import { PRODUCT_PLAYBOOKS } from '../data/productTips';
import { ExtensionSettings, ProductQuota } from '../types';

interface ProductGuidesProps {
  isDark: boolean;
  product: ProductQuota;
  settings: ExtensionSettings;
  onUpdateSettings: (patch: Partial<ExtensionSettings>) => void;
  onRecordVisit?: (productId: string) => void;
}

type LoadLevel = 'low' | 'mid' | 'high';

const HOURLY_LOAD: LoadLevel[] = [
  'low', 'low', 'low', 'low', 'low', 'low',
  'low', 'mid', 'mid', 'high', 'high', 'high',
  'mid', 'mid', 'high', 'high', 'high', 'mid',
  'mid', 'mid', 'high', 'high', 'mid', 'low',
];

const LOAD_LABEL: Record<LoadLevel, string> = {
  low: '非高峰',
  mid: '常规',
  high: '高峰',
};

function formatCheckTime(iso: string | null): string {
  if (!iso) return '尚未核对';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '尚未核对';
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  const now = new Date();
  const isToday =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  return isToday ? `今天 ${hh}:${min}` : `${mm}-${dd} ${hh}:${min}`;
}

export function ProductGuides({
  isDark,
  product,
  settings,
  onUpdateSettings,
  onRecordVisit,
}: ProductGuidesProps) {
  const currentHour = new Date().getHours();
  const [selectedHour, setSelectedHour] = useState<number>(currentHour);
  const [openTipId, setOpenTipId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    setOpenTipId(null);
    setCopiedId(null);
  }, [product.id]);

  const divider = isDark ? 'border-slate-800' : 'border-slate-100';
  const muted = isDark ? 'text-slate-400' : 'text-slate-500';
  const strong = isDark ? 'text-slate-100' : 'text-slate-800';
  const bodyText = isDark ? 'text-slate-300' : 'text-slate-600';

  const playbook = PRODUCT_PLAYBOOKS[product.id];

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 1600);
    } catch {
      // Ignore clipboard failures in restricted frames
    }
  };

  const renderControlBlock = () => {
    if (product.id === 'gemini') {
      const level = HOURLY_LOAD[selectedHour];
      return (
        <div>
          <div className="flex items-center justify-between text-[11px] mb-2">
            <span className={`font-medium ${strong}`}>非高峰期</span>
            <span className={`font-mono tabular-nums ${muted}`}>
              {String(selectedHour).padStart(2, '0')}:00 · {LOAD_LABEL[level]}
            </span>
          </div>
          <div className="grid grid-cols-12 gap-1">
            {HOURLY_LOAD.map((lv, hour) => {
              const active = hour === selectedHour;
              const isNow = hour === currentHour;
              const bg =
                lv === 'low'
                  ? isDark
                    ? 'bg-emerald-500/70'
                    : 'bg-emerald-500/75'
                  : lv === 'mid'
                    ? isDark
                      ? 'bg-slate-600'
                      : 'bg-slate-200'
                    : isDark
                      ? 'bg-amber-500/75'
                      : 'bg-amber-400/80';
              return (
                <button
                  key={hour}
                  type="button"
                  onClick={() => setSelectedHour(hour)}
                  title={`${String(hour).padStart(2, '0')}:00 ${LOAD_LABEL[lv]}`}
                  className={`h-3.5 rounded-xs cursor-pointer transition-opacity ${bg} ${
                    active
                      ? isDark
                        ? 'ring-1.5 ring-white'
                        : 'ring-1.5 ring-slate-900'
                      : isNow
                        ? 'opacity-100'
                        : 'opacity-80 hover:opacity-100'
                  }`}
                  aria-label={`${hour}点 ${LOAD_LABEL[lv]}`}
                />
              );
            })}
          </div>
          <div className={`mt-1 flex justify-between font-mono text-[9.5px] ${muted}`}>
            <span>00</span>
            <span>06</span>
            <span>12</span>
            <span>18</span>
            <span>23</span>
          </div>
        </div>
      );
    }

    if (product.id === 'notebooklm') {
      const remainPct = Math.max(0, Math.round((100 - getQuotaPercent(product)) * 10) / 10);
      const shouldLearn = remainPct >= settings.notebookLearningThreshold;

      return (
        <div className="space-y-2 text-[11.5px]">
          <div className="flex items-center justify-between gap-2">
            <span className={`font-medium ${strong}`}>
              {shouldLearn ? '额度充裕，适合学新知识' : '学习提醒档位'}
            </span>
            <div className="flex items-center gap-1">
              {[50, 60, 80].map((tier) => (
                <button
                  key={tier}
                  type="button"
                  onClick={() => onUpdateSettings({ notebookLearningThreshold: tier })}
                  className={`rounded px-1.5 py-0.5 font-mono text-[10px] cursor-pointer transition-colors ${
                    settings.notebookLearningThreshold === tier
                      ? isDark
                        ? 'bg-slate-200 text-slate-900 font-semibold'
                        : 'bg-slate-900 text-white font-semibold'
                      : isDark
                        ? 'text-slate-400 hover:text-slate-200'
                        : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  ≥{tier}%
                </button>
              ))}
            </div>
          </div>

          <input
            type="text"
            value={settings.notebookLearningGoal}
            onChange={(e) => onUpdateSettings({ notebookLearningGoal: e.target.value })}
            placeholder="学习目标主题…"
            aria-label="学习目标"
            className={`w-full rounded-lg border px-2.5 py-1.5 text-[11px] focus:outline-none focus:border-[#2B82F6] ${
              isDark
                ? 'bg-slate-800/60 border-slate-700 text-slate-100'
                : 'bg-slate-50 border-slate-200 text-slate-800'
            }`}
          />
        </div>
      );
    }

    if (product.id === 'ai-studio') {
      const isSet = settings.aiStudioSpendCapSet;
      return (
        <div className="flex items-center justify-between gap-3 text-[11.5px]">
          <div className="min-w-0">
            <div className={`font-medium ${isSet ? strong : 'text-amber-600'}`}>
              {isSet ? '已设置每月支出上限' : '未设置每月额度上限'}
            </div>
            <div className={`mt-0.5 font-mono text-[10px] ${muted}`}>
              上次核对：{formatCheckTime(settings.aiStudioLastSpendCheck)}
            </div>
          </div>
          <button
            type="button"
            onClick={() => onUpdateSettings({ aiStudioSpendCapSet: !isSet })}
            className={`rounded-lg px-2.5 py-1 text-[11px] cursor-pointer shrink-0 transition-colors ${
              isDark
                ? 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            {isSet ? '重设' : '已设置'}
          </button>
        </div>
      );
    }

    if (product.id === 'colab') {
      const active = settings.colabSessionActive;
      const elapsedMinutes =
        active && settings.colabOpenSince
          ? Math.max(
              0,
              Math.floor((Date.now() - new Date(settings.colabOpenSince).getTime()) / 60000)
            )
          : 0;
      const overThreshold = active && elapsedMinutes >= settings.colabIdleAlertMinutes;

      return (
        <div className="space-y-2.5 text-[11.5px]">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className={`font-medium ${active ? 'text-red-500' : strong}`}>
                {active
                  ? elapsedMinutes > 0
                    ? `已连接 ${elapsedMinutes} 分钟${overThreshold ? '，注意断开' : ''}`
                    : '显卡连着就会持续扣算力单位'
                  : '已标记断开连接'}
              </div>
              {active && (
                <a
                  href="https://colab.research.google.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => onRecordVisit?.('colab')}
                  className="mt-0.5 inline-flex items-center gap-1 text-[10.5px] text-[#2B82F6] hover:underline"
                >
                  去 Colab 断开连接
                  <ExternalLink size={10} />
                </a>
              )}
            </div>
            <button
              type="button"
              onClick={() =>
                onUpdateSettings(
                  active
                    ? { colabSessionActive: false, colabOpenSince: null }
                    : { colabSessionActive: true, colabOpenSince: new Date().toISOString() }
                )
              }
              className={`rounded-lg px-2.5 py-1 text-[11px] cursor-pointer shrink-0 transition-colors ${
                isDark
                  ? 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {active ? '已断开' : '恢复'}
            </button>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className={`text-[10.5px] ${muted}`}>超时提醒</span>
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

    return null;
  };

  const controlBlock = renderControlBlock();
  const quickLinks = playbook?.links ?? [];
  const tips = playbook?.tips ?? [];

  return (
    <div className={`mt-4 pt-4 border-t space-y-3.5 ${divider}`}>
      {/* Tool-specific interactive control (if any) */}
      {controlBlock}

      {/* Quiet sub-page links strip (only when multiple key entry points exist) */}
      {quickLinks.length > 1 && (
        <div
          className={`flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[10.5px] ${
            controlBlock ? `pt-3 border-t ${divider}` : ''
          }`}
        >
          {quickLinks.map((lnk) => (
            <a
              key={lnk.url}
              href={lnk.url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                onRecordVisit?.(product.id);
                if (lnk.stampAiStudioCheck) {
                  onUpdateSettings({ aiStudioLastSpendCheck: new Date().toISOString() });
                }
              }}
              className={`inline-flex items-center gap-0.5 hover:text-[#2B82F6] hover:underline transition-colors ${muted}`}
            >
              {lnk.label}
              <ExternalLink size={9.5} />
            </a>
          ))}
        </div>
      )}

      {/* Progressive-disclosure tips accordion (single-open, hairline rows, zero visual clutter) */}
      {tips.length > 0 && (
        <div className={controlBlock || quickLinks.length > 1 ? `pt-3 border-t ${divider}` : ''}>
          <div className="flex items-center justify-between mb-1.5">
            <span className={`text-[10.5px] font-medium ${muted}`}>实战技巧</span>
            <span className={`text-[10px] ${muted}`}>点击展开细节</span>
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
