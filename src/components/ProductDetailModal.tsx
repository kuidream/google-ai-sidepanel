import { useEffect, useState } from 'react';
import { Clock, ExternalLink, RefreshCw, RotateCcw, X } from 'lucide-react';
import {
  formatMinutes,
  formatNumber,
  formatRelativeTime,
  getPacificMidnightResetCountdown,
  getProductQuotaStatus,
  getRealOfficialPercent,
  getRemainingCycleCountdown,
} from '../data/products';
import { currencySymbol } from '../extension/parsers';
import {
  ExtensionSettings,
  ProductCatalogItem,
  ProductRuntimeState,
  ProductUsageStat,
} from '../types';
import { ProductGuides } from './ProductGuides';
import { ProductIcon } from './ProductIcon';

interface ProductDetailModalProps {
  isDark: boolean;
  catalog: ProductCatalogItem;
  runtime: ProductRuntimeState;
  usageStat: ProductUsageStat;
  settings: ExtensionSettings;
  syncing: boolean;
  onSyncSingle: (productId: string) => void;
  onUpdateSettings: (patch: Partial<ExtensionSettings>) => void;
  onUpdateRuntime: (
    productId: string,
    updater: (prev: ProductRuntimeState) => ProductRuntimeState
  ) => void;
  onOpenUrl: (url: string, productId?: string) => void;
  onFocusColabTab: () => void;
  onClose: () => void;
}

export function ProductDetailModal({
  isDark,
  catalog,
  runtime,
  usageStat,
  settings,
  syncing,
  onSyncSingle,
  onUpdateSettings,
  onUpdateRuntime,
  onOpenUrl,
  onFocusColabTab,
  onClose,
}: ProductDetailModalProps) {
  const [countdown, setCountdown] = useState(() =>
    getRemainingCycleCountdown(runtime.localCycleStartedAt)
  );
  const [pacificCountdown, setPacificCountdown] = useState(() =>
    getPacificMidnightResetCountdown()
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  useEffect(() => {
    if (catalog.id !== 'gemini' && catalog.id !== 'notebooklm') return;
    setCountdown(getRemainingCycleCountdown(runtime.localCycleStartedAt));
    const timer = window.setInterval(() => {
      setCountdown(getRemainingCycleCountdown(runtime.localCycleStartedAt));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [catalog.id, runtime.localCycleStartedAt]);

  useEffect(() => {
    if (catalog.id !== 'ai-studio') return;
    setPacificCountdown(getPacificMidnightResetCountdown());
    const timer = window.setInterval(() => {
      setPacificCountdown(getPacificMidnightResetCountdown());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [catalog.id]);

  const officialPct = getRealOfficialPercent(runtime.official);
  const quotaStatus = getProductQuotaStatus(runtime);

  const surface = isDark
    ? 'bg-slate-900 border-slate-800 text-slate-100'
    : 'bg-white border-slate-200/90 text-slate-900';
  const cardBg = isDark
    ? 'bg-slate-800/50 border-slate-800'
    : 'bg-slate-50/90 border-slate-200/70';
  const subRowBg = isDark
    ? 'bg-slate-900/70 border-slate-800'
    : 'bg-white border-slate-200/60';
  const muted = isDark ? 'text-slate-400' : 'text-slate-500';
  const sym = currencySymbol(runtime.official.currency);

  const canAutoSync =
    catalog.balanceMode === 'official_balance' || catalog.id === 'notebooklm';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/35 p-2.5 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-modal-title"
      onClick={onClose}
    >
      <div
        className={`w-full max-w-[380px] max-h-[90vh] overflow-y-auto thin-scroll rounded-2xl border p-4 shadow-2xl ${surface}`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* 头部 */}
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <ProductIcon id={catalog.id} name={catalog.name} size={22} circle />
            <div className="min-w-0">
              <h2 id="product-modal-title" className="text-[14px] font-semibold truncate">
                {catalog.name}
              </h2>
              <p className={`mt-0.5 text-[11px] leading-snug ${muted}`}>{catalog.tagline}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full cursor-pointer ${
              isDark
                ? 'text-slate-400 hover:bg-slate-800 hover:text-slate-100'
                : 'text-slate-400 hover:bg-slate-100 hover:text-slate-800'
            }`}
          >
            <X size={15} />
          </button>
        </div>

        {/* 统一极简状态主卡片 */}
        <div className={`mt-4 rounded-xl border p-3 space-y-2.5 ${cardBg}`}>
          {/* 顶部：核心数字 + 一键操作 */}
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[14px] font-bold font-mono tabular-nums">
                {catalog.balanceMode === 'official_balance'
                  ? runtime.official.status === 'synced' && runtime.official.summaryText
                    ? runtime.official.summaryText
                    : runtime.official.status === 'login_required'
                      ? '需先登录谷歌账号'
                      : '暂未同步'
                  : catalog.id === 'notebooklm' &&
                      runtime.official.status === 'synced' &&
                      runtime.official.summaryText
                    ? runtime.official.summaryText
                    : catalog.balanceMode === 'local_counter'
                      ? `今日已用 ${runtime.localPromptsToday} 次`
                      : catalog.id === 'antigravity'
                        ? runtime.manualCycleExhausted
                          ? '本周期已满'
                          : '桌面端全栈 IDE'
                        : '免费工具'}
              </div>

              <div className={`mt-0.5 text-[10px] ${muted}`}>
                {catalog.balanceMode === 'official_balance' ||
                (catalog.id === 'notebooklm' && runtime.official.syncedAt)
                  ? runtime.official.syncedAt
                    ? `后台自动同步于 ${formatRelativeTime(runtime.official.syncedAt)}`
                    : '点击右侧刷新即可后台自动获取'
                  : catalog.balanceMode === 'local_counter'
                    ? '本机 Chrome 已发送次数（非剩余额度，不含手机 App）'
                    : `今日活跃 ${formatMinutes(usageStat.minutesToday)} · 本周已访 ${usageStat.visitsLast7Days} 次`}
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {canAutoSync && (
                <button
                  type="button"
                  disabled={syncing}
                  onClick={() => onSyncSingle(catalog.id)}
                  title="后台自动刷新该工具数据"
                  className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border cursor-pointer disabled:opacity-50 ${subRowBg} hover:text-[#2B82F6]`}
                >
                  <RefreshCw size={12} className={syncing ? 'animate-spin text-[#2B82F6]' : ''} />
                </button>
              )}

              {catalog.balanceMode === 'local_counter' && (
                <button
                  type="button"
                  title="清零本机今日已用计数"
                  onClick={() =>
                    onUpdateRuntime(catalog.id, (prev) => ({
                      ...prev,
                      localPromptsToday: 0,
                      localPromptsInCycle: 0,
                      localCycleStartedAt: null,
                      localCurrentConversationTurns: 0,
                    }))
                  }
                  className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border cursor-pointer ${subRowBg} hover:text-[#2B82F6]`}
                >
                  <RotateCcw size={12} />
                </button>
              )}

              <button
                type="button"
                onClick={() => onOpenUrl(catalog.consoleUrl, catalog.id)}
                className="inline-flex h-7 items-center gap-1 rounded-lg bg-[#2B82F6] px-2.5 text-[11px] font-medium text-white hover:bg-[#1d6ee0] cursor-pointer"
              >
                打开
                <ExternalLink size={10.5} />
              </button>
            </div>
          </div>

          {/* AI Studio 精简明细：只呈现有价值的真实结果与 RPD 每日倒计时，零术语负担 */}
          {catalog.id === 'ai-studio' && (
            <div className="space-y-2 text-[11px]">
              <div className={`rounded-lg border px-2.5 py-2 flex items-center justify-between gap-2 ${subRowBg}`}>
                <span className="inline-flex items-center gap-1 font-medium">
                  <Clock size={11} className="text-[#2B82F6]" />
                  每日调用配额刷新（每天 {pacificCountdown.localResetTimeLabel}）
                </span>
                <span className="font-mono font-semibold tabular-nums text-[#2B82F6]">
                  {pacificCountdown.countdownLabel}
                </span>
              </div>

              {(runtime.official.remaining !== null ||
                runtime.official.apiTier ||
                runtime.official.used !== null ||
                runtime.official.spendCap !== null) && (
                <div className={`rounded-lg border px-2.5 py-2 space-y-1.5 ${subRowBg}`}>
                  {runtime.official.remaining !== null && (
                    <div className="flex items-center justify-between gap-2">
                      <span className={muted}>可用赠金 / 预付余额</span>
                      <span className="font-mono font-semibold tabular-nums">
                        {sym}{runtime.official.remaining.toFixed(2)}
                      </span>
                    </div>
                  )}
                  {runtime.official.apiTier && (
                    <div className="flex items-center justify-between gap-2">
                      <span className={muted}>当前 API 档位</span>
                      <span className="font-mono font-semibold">{runtime.official.apiTier}</span>
                    </div>
                  )}
                  {(runtime.official.used !== null || runtime.official.spendCap !== null) && (
                    <div className="flex items-center justify-between gap-2">
                      <span className={muted}>本月已花 / 自设上限</span>
                      <span className="font-mono tabular-nums">
                        {runtime.official.used !== null ? `${sym}${runtime.official.used.toFixed(2)}` : '—'}
                        {' / '}
                        {runtime.official.spendCap !== null && runtime.official.spendCap !== undefined
                          ? `${sym}${runtime.official.spendCap.toFixed(2)}`
                          : '未设上限'}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {runtime.official.rateLimitItems && runtime.official.rateLimitItems.length > 0 && (
                <div className={`rounded-lg border px-2.5 py-2 space-y-1 ${subRowBg}`}>
                  {runtime.official.rateLimitItems.slice(0, 3).map((row, idx) => (
                    <div
                      key={`${row.model}-${idx}`}
                      className="flex items-center justify-between gap-2 font-mono text-[10px] tabular-nums"
                    >
                      <span className="truncate">{row.model}</span>
                      <span className="shrink-0">
                        {row.used} / {row.limit} ({row.metric})
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 进度条（Notebook 剩余计算配额或官方明确比率） */}
          {catalog.id === 'notebooklm' && runtime.official.remaining !== null ? (
            <div>
              <div
                className={`h-1.5 w-full rounded-full overflow-hidden ${
                  isDark ? 'bg-slate-700' : 'bg-slate-200'
                }`}
              >
                <div
                  className="h-full rounded-full bg-[#2B82F6]"
                  style={{ width: `${Math.min(100, Math.max(0, runtime.official.remaining))}%` }}
                />
              </div>
              <div className={`mt-1.5 flex items-center justify-between text-[10px] ${muted}`}>
                <span>{runtime.official.sourcesSummary || '共享计算配额'}</span>
                <span>{runtime.official.refreshHint || `5h 周期：${countdown.label}`}</span>
              </div>
            </div>
          ) : officialPct !== null ? (
            <div>
              <div className="flex justify-between font-mono text-[10px] tabular-nums">
                <span className={muted}>
                  {formatNumber(runtime.official.used ?? 0, catalog.precision)} /{' '}
                  {formatNumber(runtime.official.limit ?? 0, catalog.precision)}{' '}
                  {runtime.official.unit}
                </span>
                <span
                  className={
                    quotaStatus === 'critical'
                      ? 'text-red-500 font-semibold'
                      : quotaStatus === 'warning'
                        ? 'text-amber-500 font-semibold'
                        : muted
                  }
                >
                  {officialPct}%
                </span>
              </div>
              <div
                className={`mt-1 h-1.5 w-full rounded-full overflow-hidden ${
                  isDark ? 'bg-slate-700' : 'bg-slate-200'
                }`}
              >
                <div
                  className={`h-full rounded-full ${
                    quotaStatus === 'critical'
                      ? 'bg-red-500'
                      : quotaStatus === 'warning'
                        ? 'bg-amber-500'
                        : 'bg-[#2B82F6]'
                  }`}
                  style={{ width: `${Math.min(100, officialPct)}%` }}
                />
              </div>
            </div>
          ) : null}

          {/* Gemini 4 / Notebook 5小时滚动周期与今日统计 */}
          {catalog.balanceMode === 'local_counter' && (
            <div
              className={`pt-2 border-t flex items-center justify-between text-[10.5px] ${
                isDark ? 'border-slate-700/70' : 'border-slate-200/70'
              }`}
            >
              <span className={muted}>
                5 小时滚动周期（本轮已用 {runtime.localPromptsInCycle} 次）
              </span>
              <span className="font-mono font-semibold tabular-nums">
                {countdown.label}
              </span>
            </div>
          )}

          {/* Antigravity 桌面端周期标记 */}
          {catalog.id === 'antigravity' && (
            <div
              className={`pt-2 border-t flex items-center justify-between gap-2 text-[11px] ${
                isDark ? 'border-slate-700/70' : 'border-slate-200/70'
              }`}
            >
              <span className={muted}>可手动标记本周期是否已用满</span>
              <button
                type="button"
                onClick={() =>
                  onUpdateRuntime('antigravity', (prev) => ({
                    ...prev,
                    manualCycleExhausted: !prev.manualCycleExhausted,
                  }))
                }
                className={`shrink-0 rounded-lg px-2 py-1 text-[10.5px] font-medium cursor-pointer ${
                  runtime.manualCycleExhausted
                    ? 'bg-amber-500/15 text-amber-500 border border-amber-500/30'
                    : isDark
                      ? 'bg-slate-800 text-slate-300'
                      : 'bg-white text-slate-700 border border-slate-200'
                }`}
              >
                {runtime.manualCycleExhausted ? '已标记用满' : '标记已用满'}
              </button>
            </div>
          )}

          {/* 底部轻摘要 + 折叠查看识别依据（不打扰普通用户） */}
          <div className={`flex items-center justify-between text-[10px] ${muted}`}>
            <span>
              今日活跃 {formatMinutes(usageStat.minutesToday)} · 本周已访 {usageStat.visitsLast7Days} 次
            </span>
            {runtime.detectedModelLabel && (
              <span className="font-mono">{runtime.detectedModelLabel}</span>
            )}
          </div>

          {runtime.official.rawSnippet && (
            <details className={`text-[10px] ${muted}`}>
              <summary className="cursor-pointer select-none hover:text-[#2B82F6]">
                查看同步依据
              </summary>
              <div className="mt-1 font-mono text-[9.5px] leading-relaxed break-all opacity-85">
                {runtime.official.rawSnippet}
              </div>
            </details>
          )}
        </div>

        {/* 专属防坑控制与实战技巧 */}
        <ProductGuides
          isDark={isDark}
          catalog={catalog}
          runtime={runtime}
          settings={settings}
          onUpdateSettings={onUpdateSettings}
          onOpenUrl={onOpenUrl}
          onFocusColabTab={onFocusColabTab}
        />
      </div>
    </div>
  );
}
