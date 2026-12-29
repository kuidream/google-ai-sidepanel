import { useMemo, useState } from 'react';
import { Bell, Grid2X2, KeyRound, Sparkles, User, X } from 'lucide-react';
import { AlertsDrawer } from './components/AlertsDrawer';
import { ProductDetailModal } from './components/ProductDetailModal';
import { ProductGrid } from './components/ProductGrid';
import { ProfileWizardModal } from './components/ProfileWizardModal';
import { RecommendationsPanel } from './components/RecommendationsPanel';
import { SidebarHeader } from './components/SidebarHeader';
import { SyncLoadingModal } from './components/SyncLoadingModal';
import { PRODUCT_MAP } from './data/products';
import { useWorkspace } from './hooks/useWorkspace';
import { SidePanelTab } from './types';

export default function App() {
  const {
    state,
    isExtension,
    generatingTasks,
    syncingTargetId,
    toast,
    setToast,
    updateSettings,
    updateProductState,
    syncAllRealData,
    syncSingleTarget,
    cancelSync,
    generateTasks,
    saveProfileDraft,
    saveProfileAndApi,
    updateGeminiModel,
    toggleTaskCompleted,
    clearAlertLogs,
    openProduct,
    focusColabTab,
  } = useWorkspace();

  const [activeTab, setActiveTab] = useState<SidePanelTab>('tools');
  const [activeProductId, setActiveProductId] = useState<string | null>(null);
  const [wizardState, setWizardState] = useState<{ open: boolean; step: number }>({
    open: false,
    step: 0,
  });

  const isDark = state.settings.theme === 'dark';

  const activeCatalog = useMemo(
    () => (activeProductId ? PRODUCT_MAP[activeProductId] ?? null : null),
    [activeProductId]
  );

  const activeRuntime = useMemo(
    () => (activeProductId ? state.productStates[activeProductId] ?? null : null),
    [activeProductId, state.productStates]
  );

  const pendingTasksCount = useMemo(
    () => state.recommendations.filter((t) => !t.completed).length,
    [state.recommendations]
  );

  const bgClass = isDark
    ? 'bg-[#0B1220] text-slate-100'
    : 'bg-[#F3F6FA] text-slate-900';
  const muted = isDark ? 'text-slate-400' : 'text-slate-500';
  const navBg = isDark
    ? 'bg-slate-900/90 border-slate-800'
    : 'bg-white border-slate-200/80';

  const openWizard = (step = 0) => {
    setWizardState({ open: true, step });
  };

  return (
    <div
      className={`h-screen w-full flex flex-col overflow-hidden transition-colors duration-200 ${bgClass}`}
    >
      {/* 顶部栏：品牌 + 谷歌账号 + 唯一的一键同步按钮 */}
      <SidebarHeader
        isDark={isDark}
        isExtension={isExtension}
        account={state.account}
        syncProgress={state.syncProgress}
        onSyncAll={syncAllRealData}
        onToggleTheme={() =>
          updateSettings({ theme: isDark ? 'light' : 'dark' })
        }
        onOpenUrl={(url) => openProduct(url)}
      />

      {/* 侧边栏三标签切换：工具 / AI 任务 / 记录 */}
      <nav
        aria-label="侧边栏主导航"
        className={`shrink-0 px-3.5 py-2 border-b ${
          isDark ? 'border-slate-800/80' : 'border-slate-200/70'
        }`}
      >
        <div className={`grid grid-cols-3 gap-1 rounded-xl border p-1 ${navBg}`}>
          <button
            type="button"
            onClick={() => setActiveTab('tools')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11.5px] font-medium transition-colors cursor-pointer ${
              activeTab === 'tools'
                ? 'bg-[#2B82F6] text-white shadow-xs'
                : `${muted} hover:text-[#2B82F6]`
            }`}
          >
            <Grid2X2 size={12.5} />
            工具箱
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('tasks')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11.5px] font-medium transition-colors cursor-pointer ${
              activeTab === 'tasks'
                ? 'bg-[#2B82F6] text-white shadow-xs'
                : `${muted} hover:text-[#2B82F6]`
            }`}
          >
            <Sparkles size={12.5} />
            AI 任务
            {pendingTasksCount > 0 && (
              <span
                className={`rounded-full px-1.5 py-0.2 font-mono text-[9.5px] ${
                  activeTab === 'tasks'
                    ? 'bg-white/20 text-white'
                    : isDark
                      ? 'bg-slate-800 text-slate-300'
                      : 'bg-blue-50 text-[#2B82F6]'
                }`}
              >
                {pendingTasksCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('alerts')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11.5px] font-medium transition-colors cursor-pointer ${
              activeTab === 'alerts'
                ? 'bg-[#2B82F6] text-white shadow-xs'
                : `${muted} hover:text-[#2B82F6]`
            }`}
          >
            <Bell size={12.5} />
            护栏
            {state.alertLogs.length > 0 && (
              <span
                className={`rounded-full px-1.5 py-0.2 font-mono text-[9.5px] ${
                  activeTab === 'alerts'
                    ? 'bg-white/20 text-white'
                    : 'bg-amber-500/15 text-amber-500'
                }`}
              >
                {state.alertLogs.length}
              </span>
            )}
          </button>
        </div>
      </nav>

      {/* 主滚动区 */}
      <main className="flex-1 min-h-0 overflow-y-auto thin-scroll px-3.5 py-3">
        {activeTab === 'tools' && (
          <div className="space-y-3">
            {/* Colab 真实 GPU 运行中醒目横幅 */}
            {state.settings.colabConnectedSince && (
              <div
                className={`rounded-2xl border px-3 py-2.5 flex items-center justify-between gap-2 text-[11px] ${
                  isDark
                    ? 'border-red-500/35 bg-red-500/10 text-red-200'
                    : 'border-red-200 bg-red-50 text-red-700'
                }`}
              >
                <div className="min-w-0">
                  <div className="font-semibold">
                    Colab {state.productStates.colab?.official.accelerator || '运行时'} 在线中
                  </div>
                  <div className="text-[10px] opacity-85">
                    持续连接会消耗算力单位，用完记得断开
                  </div>
                </div>
                <button
                  type="button"
                  onClick={focusColabTab}
                  className="shrink-0 rounded-lg bg-red-500 px-2.5 py-1 text-[10.5px] font-medium text-white hover:bg-red-600 cursor-pointer"
                >
                  切回断开
                </button>
              </div>
            )}

            <ProductGrid
              isDark={isDark}
              isExtension={isExtension}
              productStates={state.productStates}
              usageStats={state.usageStats}
              settings={state.settings}
              syncProgress={state.syncProgress}
              activeProductId={activeProductId}
              onSelectProduct={(id) => setActiveProductId(id)}
              onOpenProduct={(url, id) => openProduct(url, id)}
              onSyncAll={syncAllRealData}
            />

            {/* 底部快捷设定档与 Gemini API Key 入口卡片 */}
            <div
              className={`rounded-2xl border p-3 ${
                isDark
                  ? 'bg-slate-900/90 border-slate-800'
                  : 'bg-white border-slate-200/80'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => openWizard(0)}
                  className="flex min-w-0 flex-1 items-center gap-2.5 text-left cursor-pointer group"
                >
                  <span
                    className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                      isDark
                        ? 'bg-slate-800 text-slate-200'
                        : 'bg-slate-100 text-slate-600 group-hover:text-[#2B82F6]'
                    }`}
                  >
                    {state.geminiApi.apiKey ? <User size={14} /> : <KeyRound size={14} />}
                  </span>
                  <div className="min-w-0">
                    <div className="text-[12px] font-semibold truncate">
                      个人设定档 & Gemini Key
                    </div>
                    <div className={`text-[10px] truncate ${muted}`}>
                      {state.profile.completed && state.geminiApi.apiKey
                        ? state.profile.personaSummary || state.profile.goals.join(' / ')
                        : state.profile.completed
                          ? '还差最后一步：填写 Gemini API Key'
                          : '4 步配置画像 + Key，自动生成每日任务'}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (!state.profile.completed) {
                      openWizard(0);
                    } else if (!state.geminiApi.apiKey.trim()) {
                      openWizard(3);
                    } else {
                      setActiveTab('tasks');
                    }
                  }}
                  className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[#2B82F6] px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-[#1d6ee0] cursor-pointer"
                >
                  <Sparkles size={11} />
                  {state.profile.completed && state.geminiApi.apiKey
                    ? '看任务'
                    : '去配置'}
                </button>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'tasks' && (
          <RecommendationsPanel
            isDark={isDark}
            profile={state.profile}
            geminiApi={state.geminiApi}
            recommendations={state.recommendations}
            updatedAt={state.recommendationsUpdatedAt}
            modelUsed={state.recommendationsModelUsed}
            error={state.recommendationsError}
            loading={generatingTasks}
            onGenerate={(focus) => generateTasks(focus)}
            onChangeModel={updateGeminiModel}
            onToggleCompleted={toggleTaskCompleted}
            onEditProfile={(step) => openWizard(step ?? 0)}
            onOpenProduct={(url, id) => openProduct(url, id)}
          />
        )}

        {activeTab === 'alerts' && (
          <AlertsDrawer
            isDark={isDark}
            alertLogs={state.alertLogs}
            settings={state.settings}
            onUpdateSettings={updateSettings}
            onClearLogs={clearAlertLogs}
          />
        )}
      </main>

      {/* 工具详情弹窗 */}
      {activeCatalog && activeRuntime && (
        <ProductDetailModal
          isDark={isDark}
          catalog={activeCatalog}
          runtime={activeRuntime}
          usageStat={
            state.usageStats[activeCatalog.id] ?? {
              minutesToday: 0,
              visitsToday: 0,
              visitsLast7Days: 0,
              lastVisitedAt: null,
            }
          }
          settings={state.settings}
          syncing={syncingTargetId === activeCatalog.id}
          onSyncSingle={(id) => syncSingleTarget(id)}
          onUpdateSettings={updateSettings}
          onUpdateRuntime={updateProductState}
          onOpenUrl={(url, id) => openProduct(url, id)}
          onFocusColabTab={focusColabTab}
          onClose={() => setActiveProductId(null)}
        />
      )}

      {/* 4 步个人设定档 + Gemini API Key 向导 */}
      {wizardState.open && (
        <ProfileWizardModal
          isDark={isDark}
          profile={state.profile}
          geminiApi={state.geminiApi}
          initialStep={wizardState.step}
          onSaveDraft={saveProfileDraft}
          onSave={async (nextProfile, nextApi, generateNow) => {
            setWizardState({ open: false, step: 0 });
            if (generateNow) {
              setActiveTab('tasks');
            }
            await saveProfileAndApi(nextProfile, nextApi, generateNow);
          }}
          onOpenUrl={(url) => openProduct(url)}
          onClose={() => setWizardState({ open: false, step: 0 })}
        />
      )}

      {/* 后台自动同步时的全屏 Loading 遮罩（防止误点，支持一键取消） */}
      <SyncLoadingModal
        isDark={isDark}
        progress={state.syncProgress}
        onCancel={cancelSync}
      />

      {/* 轻量底部 Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-3 left-3 right-3 z-50 rounded-2xl border p-3 shadow-xl backdrop-blur-md ${
            isDark
              ? 'bg-slate-900/95 border-slate-700 text-slate-100'
              : 'bg-white/95 border-slate-200 text-slate-900'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div
                className={`text-[11.5px] font-semibold ${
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
                <div className={`mt-0.5 text-[10.5px] leading-snug ${muted}`}>
                  {toast.detail}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="关闭通知"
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
