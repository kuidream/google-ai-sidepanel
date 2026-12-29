import { ExternalLink, RefreshCw } from 'lucide-react';
import {
  formatRelativeTime,
  getPacificMidnightResetCountdown,
  getProductQuotaStatus,
  getRealOfficialPercent,
  getRemainingCycleCountdown,
  PRODUCT_CATALOG,
} from '../data/products';
import {
  ExtensionSettings,
  ProductRuntimeState,
  ProductUsageStat,
  SyncProgressState,
} from '../types';
import { ProductIcon } from './ProductIcon';

interface ProductGridProps {
  isDark: boolean;
  isExtension: boolean;
  productStates: Record<string, ProductRuntimeState>;
  usageStats: Record<string, ProductUsageStat>;
  settings: ExtensionSettings;
  syncProgress: SyncProgressState;
  activeProductId: string | null;
  onSelectProduct: (id: string) => void;
  onOpenProduct: (url: string, productId: string) => void;
  onSyncAll: () => void;
}

export function ProductGrid({
  isDark,
  isExtension,
  productStates,
  usageStats,
  settings,
  syncProgress,
  activeProductId,
  onSelectProduct,
  onOpenProduct,
  onSyncAll,
}: ProductGridProps) {
  const muted = isDark ? 'text-slate-400' : 'text-slate-500';
  const pacificReset = getPacificMidnightResetCountdown();

  return (
    <div className="space-y-2.5">
      {/* 首次尚未同步时，给出一个零门槛的一键自动同步引导条 */}
      {isExtension && !syncProgress.lastCompletedAt && (
        <button
          type="button"
          onClick={onSyncAll}
          className={`w-full flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-[11px] transition-colors cursor-pointer ${
            isDark
              ? 'border-[#2B82F6]/40 bg-[#2B82F6]/10 text-blue-200 hover:bg-[#2B82F6]/18'
              : 'border-blue-200 bg-blue-50/80 text-blue-700 hover:bg-blue-100/70'
          }`}
        >
          <span className="font-medium">点此后台自动获取所有谷歌产品真实余额</span>
          <RefreshCw size={12} className="shrink-0" />
        </button>
      )}

      <div className="grid grid-cols-2 gap-2">
        {PRODUCT_CATALOG.map((catalog) => {
          const rt = productStates[catalog.id];
          const usage = usageStats[catalog.id];
          if (!rt || !rt.enabled) return null;

          const officialPct = getRealOfficialPercent(rt.official);
          const quotaStatus = getProductQuotaStatus(rt);

          const isColabLive =
            catalog.id === 'colab' &&
            Boolean(rt.official.runtimeConnected || settings.colabConnectedSince);
          const aiStudioCapMissing =
            catalog.id === 'ai-studio' &&
            rt.official.spendCapSet === false &&
            !settings.aiStudioSpendCapManualConfirmed;
          const aiStudioClaimable =
            catalog.id === 'ai-studio' && Boolean(rt.official.claimableCredits);

          const hasRedDot = isColabLive || quotaStatus === 'critical';
          const hasAmberDot =
            !hasRedDot &&
            (quotaStatus === 'warning' ||
              aiStudioCapMissing ||
              aiStudioClaimable ||
              rt.official.status === 'login_required');

          let primaryMetric = '';
          let secondaryMeta = '';

          if (catalog.balanceMode === 'official_balance') {
            if (rt.official.status === 'synced' && rt.official.summaryText) {
              primaryMetric = rt.official.summaryText;
              secondaryMeta =
                catalog.id === 'ai-studio'
                  ? `每日 ${pacificReset.localResetTimeLabel} 刷新 RPD`
                  : rt.official.syncedAt
                    ? `同步于 ${formatRelativeTime(rt.official.syncedAt)}`
                    : '已同步';
            } else if (rt.official.status === 'login_required') {
              primaryMetric = '需登录谷歌';
              secondaryMeta = '登录后自动读取';
            } else if (isColabLive) {
              primaryMetric = rt.official.accelerator
                ? `${rt.official.accelerator} 运行中`
                : '显卡在线';
              secondaryMeta = '用完请及时断开';
            } else {
              primaryMetric = '待同步';
              secondaryMeta =
                catalog.id === 'ai-studio'
                  ? `每日 ${pacificReset.localResetTimeLabel} 刷新 RPD`
                  : usage?.lastVisitedAt
                    ? `${formatRelativeTime(usage.lastVisitedAt)}用过`
                    : '点上方一键同步';
            }
          } else if (catalog.balanceMode === 'local_counter') {
            const visitsToday = usage?.visitsToday ?? 0;
            const visits7d = usage?.visitsLast7Days ?? 0;
            const cycle = getRemainingCycleCountdown(rt.localCycleStartedAt);

            if (
              catalog.id === 'notebooklm' &&
              rt.official.status === 'synced' &&
              rt.official.summaryText
            ) {
              primaryMetric = rt.official.summaryText;
              secondaryMeta =
                rt.official.refreshHint ||
                (cycle.active ? `约 ${cycle.label.slice(0, 5)} 后刷新` : '5h 滚动配额');
            } else {
              if (rt.localPromptsToday > 0) {
                primaryMetric = `今日已用 ${rt.localPromptsToday} 次`;
              } else if (visitsToday > 0) {
                primaryMetric = `今日已访 ${visitsToday} 次`;
              } else if (visits7d > 0) {
                primaryMetric = `本周已访 ${visits7d} 次`;
              } else {
                primaryMetric = '今日暂未使用';
              }

              secondaryMeta = cycle.active
                ? `5h 周期余 ${cycle.label.slice(0, 5)}`
                : catalog.id === 'notebooklm'
                  ? '5h 滚动配额'
                  : '仅计本机已用';
            }
          } else {
            const visitsToday = usage?.visitsToday ?? 0;
            const visits7d = usage?.visitsLast7Days ?? 0;

            if (catalog.id === 'antigravity') {
              primaryMetric = rt.manualCycleExhausted ? '本周期已满' : '桌面端 IDE';
              secondaryMeta = usage?.lastVisitedAt
                ? `${formatRelativeTime(usage.lastVisitedAt)}访问`
                : '本地软件';
            } else if (visitsToday > 0) {
              primaryMetric = `今日已访 ${visitsToday} 次`;
              secondaryMeta = '免费工具';
            } else if (visits7d > 0) {
              primaryMetric = `本周已访 ${visits7d} 次`;
              secondaryMeta = `${formatRelativeTime(usage.lastVisitedAt)}用过`;
            } else {
              primaryMetric = '免费直达';
              secondaryMeta = '无配额限制';
            }
          }

          const isSelected = activeProductId === catalog.id;

          return (
            <div
              key={catalog.id}
              role="button"
              tabIndex={0}
              onClick={() => onSelectProduct(catalog.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectProduct(catalog.id);
                }
              }}
              className={`group relative flex flex-col justify-between rounded-2xl border p-2.5 text-left transition-all cursor-pointer ${
                isSelected
                  ? isDark
                    ? 'bg-slate-800 border-[#2B82F6] shadow-sm'
                    : 'bg-blue-50/70 border-[#2B82F6] shadow-sm'
                  : isDark
                    ? 'bg-slate-900/80 border-slate-800 hover:border-slate-700 hover:bg-slate-800/80'
                    : 'bg-white border-slate-200/80 hover:border-slate-300 hover:shadow-[0_3px_10px_rgba(15,23,42,0.05)]'
              }`}
            >
              {/* 顶部：图标 + 名称 + 快捷打开 */}
              <div className="flex items-start justify-between gap-1.5">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="relative">
                    <ProductIcon id={catalog.id} name={catalog.name} size={18} circle />
                    {(hasRedDot || hasAmberDot) && (
                      <span
                        className={`absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full ring-2 ${
                          isDark ? 'ring-slate-900' : 'ring-white'
                        } ${hasRedDot ? 'bg-red-500' : 'bg-amber-500'}`}
                      />
                    )}
                  </div>
                  <span className="text-[12px] font-semibold leading-tight truncate">
                    {catalog.shortName}
                  </span>
                </div>

                <button
                  type="button"
                  title={`打开 ${catalog.name}`}
                  aria-label={`打开 ${catalog.name}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenProduct(catalog.consoleUrl, catalog.id);
                  }}
                  className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md opacity-65 group-hover:opacity-100 transition-opacity cursor-pointer ${muted} hover:text-[#2B82F6]`}
                >
                  <ExternalLink size={10.5} />
                </button>
              </div>

              {/* 中部：清晰易懂的一行主指标 + 一行说明 */}
              <div className="mt-2.5">
                <div
                  className={`text-[11.5px] font-semibold font-mono tabular-nums truncate ${
                    isColabLive || quotaStatus === 'critical'
                      ? 'text-red-500'
                      : hasAmberDot
                        ? 'text-amber-500'
                        : ''
                  }`}
                >
                  {primaryMetric}
                </div>
                <div className={`mt-0.5 text-[10px] truncate ${muted}`}>
                  {secondaryMeta}
                </div>

                {officialPct !== null && (
                  <div
                    className={`mt-1.5 h-[3px] w-full rounded-full overflow-hidden ${
                      isDark ? 'bg-slate-800' : 'bg-slate-100'
                    }`}
                  >
                    <div
                      className={`h-full rounded-full transition-all ${
                        quotaStatus === 'critical'
                          ? 'bg-red-500'
                          : quotaStatus === 'warning'
                            ? 'bg-amber-500'
                            : 'bg-[#2B82F6]'
                      }`}
                      style={{ width: `${Math.min(100, officialPct)}%` }}
                    />
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
