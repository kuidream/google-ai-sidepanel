import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Sparkles, User, X } from 'lucide-react';
import { ProductIcon } from './components/ProductIcon';
import { ProfileWizardModal } from './components/ProfileWizardModal';
import { RecommendationsModal } from './components/RecommendationsModal';
import { ProductDetailModal } from './components/SidePanelDrawers';
import {
  formatNumber,
  formatTimestamp,
  getQuotaPercent,
  getQuotaStatus,
  loadWorkspaceState,
  saveWorkspaceState,
} from './data/products';
import {
  AlertLogEntry,
  ExtensionSettings,
  ProductQuota,
  UserProfile,
  WorkspaceState,
} from './types';
import { downloadExtensionZip } from './utils/extensionGenerator';
import { generateLocalRecommendations } from './utils/localRecommender';

export default function App() {
  const [state, setState] = useState<WorkspaceState>(() => loadWorkspaceState());
  const [collapsed, setCollapsed] = useState(false);
  const [activeProductId, setActiveProductId] = useState<string | null>(null);
  const [showProfileWizard, setShowProfileWizard] = useState(false);
  const [showRecModal, setShowRecModal] = useState(false);
  const [recLoading, setRecLoading] = useState(false);
  const [recError, setRecError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [toast, setToast] = useState<{
    title: string;
    detail?: string;
    tone?: 'info' | 'warning' | 'critical';
  } | null>(null);

  const colabNotifiedRef = useRef<string | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  const isDark = state.settings.popupTheme === 'dark';

  useEffect(() => {
    saveWorkspaceState(state);
  }, [state]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Monitor Colab active session duration against user threshold
  useEffect(() => {
    if (!state.settings.colabSessionActive || !state.settings.colabOpenSince) {
      colabNotifiedRef.current = null;
      return;
    }
    const check = () => {
      const start = state.settings.colabOpenSince;
      if (!start) return;
      const elapsed = Math.floor((Date.now() - new Date(start).getTime()) / 60000);
      const notifyKey = `${start}_${state.settings.colabIdleAlertMinutes}`;
      if (elapsed >= state.settings.colabIdleAlertMinutes && colabNotifiedRef.current !== notifyKey) {
        colabNotifiedRef.current = notifyKey;
        setToast({
          title: 'Colab 提醒：请断开显卡',
          detail: `当前已持续标记连接 ${elapsed} 分钟，空闲也会扣算力单位。`,
          tone: 'warning',
        });
      }
    };
    const timer = window.setInterval(check, 60000);
    return () => window.clearInterval(timer);
  }, [
    state.settings.colabSessionActive,
    state.settings.colabOpenSince,
    state.settings.colabIdleAlertMinutes,
  ]);

  const showToast = (
    title: string,
    detail?: string,
    tone: 'info' | 'warning' | 'critical' = 'info'
  ) => {
    setToast({ title, detail, tone });
  };

  const fetchRecommendations = useCallback((overrideProfile?: UserProfile) => {
    const current = stateRef.current;
    const profileToUse = overrideProfile ?? current.profile;
    if (!profileToUse.completed) {
      setShowProfileWizard(true);
      return;
    }

    setRecLoading(true);
    setRecError(null);
    const result = generateLocalRecommendations(
      profileToUse,
      current.products,
      current.usageStats,
      current.settings
    );

    setState((prev) => ({
      ...prev,
      profile: {
        ...prev.profile,
        personaSummary: result.personaSummary,
      },
      recommendations: result.tasks,
      recommendationsUpdatedAt: result.generatedAt,
      lastUpdated: new Date().toISOString(),
    }));
    setRecLoading(false);
  }, []);

  // Periodic auto-refresh according to profile interval
  useEffect(() => {
    const hours = state.profile.recommendIntervalHours;
    if (!state.profile.completed || !hours || hours <= 0) return;
    const intervalMs = hours * 3600 * 1000;

    const checkSchedule = () => {
      const last = stateRef.current.recommendationsUpdatedAt;
      if (!last || Date.now() - new Date(last).getTime() >= intervalMs) {
        fetchRecommendations();
      }
    };

    const timer = window.setInterval(checkSchedule, 5 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [state.profile.completed, state.profile.recommendIntervalHours, fetchRecommendations]);

  const enabledProducts = useMemo(
    () => state.products.filter((p) => p.enabled),
    [state.products]
  );

  const activeProduct = useMemo(
    () =>
      activeProductId
        ? state.products.find((p) => p.id === activeProductId) ?? null
        : null,
    [state.products, activeProductId]
  );

  const appendLog = (entry: Omit<AlertLogEntry, 'id' | 'timestamp'>): AlertLogEntry => ({
    ...entry,
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: formatTimestamp(),
  });

  const handleStepUsage = (productId: string, delta: number) => {
    let crossedAlert: AlertLogEntry | null = null;

    setState((prev) => {
      const nextProducts = prev.products.map((p) => {
        if (p.id !== productId) return p;
        const prevStatus = getQuotaStatus(p);
        const nextUsed = Math.max(0, Number((p.used + delta).toFixed(p.precision)));
        const nextWeekly = [...p.weeklyUsage];
        nextWeekly[nextWeekly.length - 1] = nextUsed;
        const updated = { ...p, used: nextUsed, weeklyUsage: nextWeekly };
        const nextStatus = getQuotaStatus(updated);
        const pct = getQuotaPercent(updated);

        if (delta > 0 && nextStatus !== 'normal' && nextStatus !== prevStatus) {
          crossedAlert = appendLog({
            productId: updated.id,
            productName: updated.name,
            level: nextStatus,
            message: `${updated.quotaLabel}已达 ${pct}%（${formatNumber(updated.used, updated.precision)} / ${formatNumber(updated.limit, updated.precision)} ${updated.unit}）`,
          });
        }
        return updated;
      });

      return {
        ...prev,
        products: nextProducts,
        alertLogs: crossedAlert ? [crossedAlert, ...prev.alertLogs].slice(0, 40) : prev.alertLogs,
        lastUpdated: new Date().toISOString(),
      };
    });

    if (crossedAlert) {
      const alert = crossedAlert as AlertLogEntry;
      showToast(
        alert.level === 'critical' ? `超限预警：${alert.productName}` : `接近上限：${alert.productName}`,
        alert.message,
        alert.level === 'critical' ? 'critical' : 'warning'
      );
    }
  };

  const handleResetProduct = (productId: string) => {
    const target = state.products.find((p) => p.id === productId);
    if (!target) return;
    setState((prev) => ({
      ...prev,
      products: prev.products.map((p) => {
        if (p.id !== productId) return p;
        const nextWeekly = [...p.weeklyUsage];
        nextWeekly[nextWeekly.length - 1] = 0;
        return { ...p, used: 0, weeklyUsage: nextWeekly };
      }),
      alertLogs: [
        appendLog({
          productId: target.id,
          productName: target.name,
          level: 'reset',
          message: '已归零当前用量',
        }),
        ...prev.alertLogs,
      ].slice(0, 40),
      lastUpdated: new Date().toISOString(),
    }));
    showToast(`已归零 ${target.name}`);
  };

  const handleSaveProduct = (updated: ProductQuota) => {
    setState((prev) => ({
      ...prev,
      products: prev.products.map((p) => (p.id === updated.id ? updated : p)),
      lastUpdated: new Date().toISOString(),
    }));
    showToast(`已保存 ${updated.name}`);
  };

  const handleUpdateSettings = (patch: Partial<ExtensionSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
      lastUpdated: new Date().toISOString(),
    }));
  };

  const handleRecordVisit = (productId: string) => {
    setState((prev) => {
      const current = prev.usageStats[productId] ?? {
        minutesToday: 0,
        visitsToday: 0,
        lastVisitedAt: null,
      };
      const isColab = productId === 'colab';
      return {
        ...prev,
        usageStats: {
          ...prev.usageStats,
          [productId]: {
            ...current,
            visitsToday: current.visitsToday + 1,
            lastVisitedAt: new Date().toISOString(),
          },
        },
        settings:
          isColab && !prev.settings.colabSessionActive
            ? {
                ...prev.settings,
                colabSessionActive: true,
                colabOpenSince: new Date().toISOString(),
              }
            : prev.settings,
        lastUpdated: new Date().toISOString(),
      };
    });
  };

  const handleSaveProfile = (nextProfile: UserProfile, generateNow: boolean) => {
    setState((prev) => ({
      ...prev,
      profile: nextProfile,
      lastUpdated: new Date().toISOString(),
    }));
    setShowProfileWizard(false);
    if (generateNow) {
      setShowRecModal(true);
      fetchRecommendations(nextProfile);
    }
  };

  const handleDownloadExtension = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      await downloadExtensionZip(state.products, state.settings);
      showToast('已下载插件包', '含官方余额直读、本地监测与账单核对');
    } catch {
      showToast('打包失败', '请稍后重试', 'critical');
    } finally {
      setDownloading(false);
    }
  };

  const subCardClass = isDark ? 'glass-subcard-dark' : 'glass-subcard';
  const mutedText = isDark ? 'text-slate-400' : 'text-slate-500';

  return (
    <div
      className={`relative min-h-screen w-full overflow-hidden flex items-start justify-center sm:justify-end p-4 sm:py-6 sm:px-8 transition-colors duration-300 ${
        isDark ? 'silk-canvas-dark text-slate-100' : 'silk-canvas text-slate-800'
      }`}
    >
      {/* Soft abstract wavy backdrop */}
      <svg
        className="pointer-events-none absolute inset-0 h-full w-full opacity-55"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="waveA" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={isDark ? '#1e3a5f' : '#ffffff'} stopOpacity="0.6" />
            <stop offset="100%" stopColor={isDark ? '#0f172a' : '#7ba1c7'} stopOpacity="0.18" />
          </linearGradient>
          <linearGradient id="waveB" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={isDark ? '#0b1628' : '#254c73'} stopOpacity="0.32" />
            <stop offset="100%" stopColor={isDark ? '#3b82f6' : '#eff6ff'} stopOpacity="0.22" />
          </linearGradient>
        </defs>
        <path
          d="M-80 220 C240 60, 440 420, 820 260 C1120 130, 1280 340, 1520 180 L1520 960 L-80 960 Z"
          fill="url(#waveA)"
        />
        <path
          d="M-120 580 C220 420, 520 760, 920 540 C1200 390, 1340 520, 1560 400 L1560 980 L-120 980 Z"
          fill="url(#waveB)"
        />
      </svg>

      {/* Narrow Right-Side Floating Chrome Extension UI: 站起来蹬 */}
      <aside
        aria-label="站起来蹬右侧插件"
        className={`relative z-10 flex flex-col rounded-[26px] transition-[width] duration-200 ease-out max-h-[calc(100vh-3rem)] ${
          isDark ? 'glass-panel-dark' : 'glass-panel'
        } ${collapsed ? 'w-[70px]' : 'w-[276px]'}`}
      >
        {/* Edge Collapse / Expand Toggle */}
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          title={collapsed ? '展开九宫格' : '收起为图标栏'}
          aria-label={collapsed ? '展开九宫格' : '收起为图标栏'}
          className={`absolute top-12 -left-3 z-20 inline-flex h-6 w-6 items-center justify-center rounded-full border shadow-sm transition-colors cursor-pointer ${
            isDark
              ? 'bg-slate-800 border-slate-600 text-slate-200 hover:bg-slate-700'
              : 'bg-white border-white text-slate-600 hover:text-slate-900'
          }`}
        >
          {collapsed ? <ChevronLeft size={13} /> : <ChevronRight size={13} />}
        </button>

        <div
          className={`flex flex-col flex-1 min-h-0 overflow-y-auto thin-scroll ${
            collapsed ? 'px-2 py-4 items-center' : 'px-3.5 py-4'
          }`}
        >
          {/* Minimal Brand Header */}
          <div
            className={`flex items-center shrink-0 ${
              collapsed ? 'justify-center mb-4' : 'gap-2.5 mb-4 px-0.5'
            }`}
          >
            <div className="h-9 w-9 shrink-0 rounded-full bg-gradient-to-br from-[#2B82F6] to-[#1D4ED8] flex items-center justify-center text-white font-bold text-sm ring-2 ring-white shadow-sm select-none">
              蹬
            </div>

            {!collapsed && (
              <div className="flex flex-1 items-center justify-between min-w-0">
                <div className="text-[15px] font-bold tracking-tight truncate">
                  站起来蹬
                </div>
                <button
                  type="button"
                  onClick={handleDownloadExtension}
                  disabled={downloading}
                  title="下载 Chrome 插件包（含官方直读与后台监测）"
                  aria-label="下载 Chrome 插件包"
                  className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition-colors cursor-pointer disabled:opacity-40 ${
                    isDark
                      ? 'text-slate-400 hover:bg-slate-800 hover:text-slate-100'
                      : 'text-slate-400 hover:bg-white/80 hover:text-slate-700'
                  }`}
                >
                  <Download size={14} />
                </button>
              </div>
            )}
          </div>

          {/* 3-Column Grid (honest state per product mode) */}
          <div
            className={`w-full rounded-2xl ${subCardClass} ${
              collapsed
                ? 'py-2.5 px-1.5 flex flex-col items-center gap-2'
                : 'p-2.5 grid grid-cols-3 gap-2'
            }`}
          >
            {enabledProducts.map((product) => {
              const showBar =
                product.balanceMode === 'local_counter' ||
                (product.balanceMode === 'official' && product.hasRealBalance);
              const pct = showBar ? getQuotaPercent(product) : 0;
              const status = showBar ? getQuotaStatus(product) : 'normal';
              const needsSpendCap =
                product.id === 'ai-studio' && !state.settings.aiStudioSpendCapSet;
              const colabActive =
                product.id === 'colab' && state.settings.colabSessionActive;
              const hasAlertDot =
                status !== 'normal' || needsSpendCap || colabActive;
              const dotColor =
                status === 'critical' || colabActive
                  ? 'bg-red-500'
                  : 'bg-amber-500';

              const subLabel =
                product.balanceMode === 'official'
                  ? product.hasRealBalance
                    ? `${pct}%`
                    : '待读取'
                  : product.balanceMode === 'local_counter'
                    ? `今日 ${formatNumber(product.used, 0)}`
                    : '直达';

              if (collapsed) {
                return (
                  <button
                    key={product.id}
                    type="button"
                    title={`${product.name} · ${subLabel}`}
                    aria-label={`${product.name} ${subLabel}`}
                    onClick={() => setActiveProductId(product.id)}
                    className="relative rounded-full hover:scale-110 transition-transform cursor-pointer"
                  >
                    <ProductIcon id={product.id} name={product.name} size={22} circle />
                    {hasAlertDot && (
                      <span
                        className={`absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full ring-2 ${
                          isDark ? 'ring-slate-800' : 'ring-white'
                        } ${dotColor}`}
                      />
                    )}
                  </button>
                );
              }

              return (
                <button
                  key={product.id}
                  type="button"
                  title={
                    product.balanceMode === 'local_counter'
                      ? `${product.name}：本地参考 ${product.used}/${product.limit} ${product.unit}（不含手机 App）`
                      : product.balanceMode === 'official' && !product.hasRealBalance
                        ? `${product.name}：暂未读取到官方余额`
                        : `${product.name}`
                  }
                  onClick={() => setActiveProductId(product.id)}
                  className={`group relative flex flex-col items-center rounded-xl px-1.5 py-2.5 text-center transition-all duration-150 cursor-pointer ${
                    activeProductId === product.id
                      ? isDark
                        ? 'bg-slate-700 ring-1 ring-[#2B82F6]/70'
                        : 'bg-blue-50/85 ring-1 ring-[#2B82F6]/45'
                      : isDark
                        ? 'bg-slate-800/55 hover:bg-slate-700/70'
                        : 'bg-slate-50/75 hover:bg-white hover:shadow-[0_3px_10px_rgba(15,23,42,0.06)]'
                  }`}
                >
                  <div className="relative">
                    <ProductIcon id={product.id} name={product.name} size={24} circle />
                    {hasAlertDot && (
                      <span
                        className={`absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full ring-2 ${
                          isDark ? 'ring-slate-800' : 'ring-white'
                        } ${dotColor}`}
                      />
                    )}
                  </div>

                  <span className="mt-1.5 w-full truncate text-[10.5px] font-medium leading-tight">
                    {product.shortName}
                  </span>

                  <span
                    className={`mt-0.5 font-mono text-[9.5px] tabular-nums leading-none ${
                      status === 'critical'
                        ? 'text-red-500 font-semibold'
                        : status === 'warning'
                          ? 'text-amber-500 font-semibold'
                          : mutedText
                    }`}
                  >
                    {subLabel}
                  </span>

                  {showBar ? (
                    <div
                      className={`mt-1.5 h-[3px] w-full rounded-full overflow-hidden ${
                        isDark ? 'bg-slate-700' : 'bg-slate-200/80'
                      }`}
                    >
                      <div
                        className={`h-full rounded-full transition-all duration-200 ${
                          status === 'critical'
                            ? 'bg-red-500'
                            : status === 'warning'
                              ? 'bg-amber-500'
                              : 'bg-[#2B82F6]/85'
                        }`}
                        style={{ width: `${Math.min(100, pct)}%` }}
                      />
                    </div>
                  ) : (
                    <div className="mt-1.5 h-[3px] w-full" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Bottom Personal Profile & AI Task Recommendation Dock */}
          {collapsed ? (
            <button
              type="button"
              onClick={() =>
                state.profile.completed ? setShowRecModal(true) : setShowProfileWizard(true)
              }
              title={state.profile.completed ? '查看当前推荐任务' : '填写个人设定档'}
              aria-label={state.profile.completed ? '查看当前推荐任务' : '填写个人设定档'}
              className={`mt-3 flex h-9 w-9 items-center justify-center rounded-full cursor-pointer transition-colors ${subCardClass} hover:text-[#2B82F6]`}
            >
              {state.profile.completed ? <Sparkles size={15} /> : <User size={15} />}
            </button>
          ) : (
            <div className={`mt-3 w-full rounded-2xl p-2.5 ${subCardClass}`}>
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setShowProfileWizard(true)}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer group"
                >
                  <span
                    className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                      isDark
                        ? 'bg-slate-700 text-slate-200'
                        : 'bg-slate-100 text-slate-600 group-hover:text-[#2B82F6]'
                    }`}
                  >
                    <User size={13} />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[11.5px] font-semibold truncate">
                      个人设定档
                    </div>
                    <div className={`text-[10px] truncate ${mutedText}`}>
                      {state.profile.completed
                        ? state.profile.personaSummary || state.profile.goals.join(' / ')
                        : '回答 3 步生成专属任务'}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (!state.profile.completed) {
                      setShowProfileWizard(true);
                    } else {
                      setShowRecModal(true);
                    }
                  }}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#2B82F6] px-2.5 py-1.5 text-[10.5px] font-medium text-white hover:bg-[#1d6ee0] cursor-pointer"
                >
                  <Sparkles size={11} />
                  {state.profile.completed ? '任务' : '去设置'}
                </button>
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* Product Detail Modal */}
      {activeProduct && (
        <ProductDetailModal
          isDark={isDark}
          product={activeProduct}
          settings={state.settings}
          usageStat={state.usageStats[activeProduct.id]}
          onUpdateSettings={handleUpdateSettings}
          onRecordVisit={handleRecordVisit}
          onClose={() => setActiveProductId(null)}
          onStepUsage={handleStepUsage}
          onResetProduct={handleResetProduct}
          onSaveProduct={handleSaveProduct}
        />
      )}

      {/* Personal Profile Guided Wizard Modal */}
      {showProfileWizard && (
        <ProfileWizardModal
          isDark={isDark}
          profile={state.profile}
          onSave={handleSaveProfile}
          onClose={() => setShowProfileWizard(false)}
        />
      )}

      {/* AI Task Recommendations Modal */}
      {showRecModal && (
        <RecommendationsModal
          isDark={isDark}
          profile={state.profile}
          products={state.products}
          recommendations={state.recommendations}
          updatedAt={state.recommendationsUpdatedAt}
          loading={recLoading}
          error={recError}
          onGenerate={() => fetchRecommendations()}
          onEditProfile={() => {
            setShowRecModal(false);
            setShowProfileWizard(true);
          }}
          onRecordVisit={handleRecordVisit}
          onClose={() => setShowRecModal(false)}
        />
      )}

      {/* Lightweight toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 right-5 sm:right-[328px] z-40 w-[264px] rounded-2xl p-3.5 shadow-xl border backdrop-blur-xl transition-all ${
            isDark
              ? 'bg-slate-900/90 border-slate-700 text-slate-100'
              : 'bg-white/92 border-white text-slate-900'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div
                className={`text-xs font-semibold ${
                  toast.tone === 'critical'
                    ? 'text-red-500'
                    : toast.tone === 'warning'
                      ? 'text-amber-500'
                      : ''
                }`}
              >
                {toast.title}
              </div>
              {toast.detail && (
                <div className={`mt-0.5 text-[11px] leading-snug ${mutedText}`}>
                  {toast.detail}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="关闭提醒"
              className="rounded p-0.5 text-slate-400 hover:text-slate-600 cursor-pointer shrink-0"
            >
              <X size={13} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
