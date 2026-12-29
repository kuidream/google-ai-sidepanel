import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createDefaultWorkspaceState,
  PRODUCT_MAP,
} from '../data/products';
import { generateTasksWithGemini } from '../services/geminiTaskService';
import {
  isChromeExtensionContext,
  openProductUrl,
  readWorkspaceState,
  sendExtensionMessage,
  subscribeWorkspaceState,
  writeWorkspaceState,
} from '../services/storageBridge';
import {
  ExtensionSettings,
  GeminiApiConfig,
  ProductRuntimeState,
  UserProfile,
  WorkspaceState,
} from '../types';

export interface ToastNotice {
  title: string;
  detail?: string;
  tone?: 'info' | 'warning' | 'critical';
}

export function useWorkspace() {
  const [state, setState] = useState<WorkspaceState>(() => createDefaultWorkspaceState());
  const [hydrated, setHydrated] = useState(false);
  const [generatingTasks, setGeneratingTasks] = useState(false);
  const [syncingTargetId, setSyncingTargetId] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastNotice | null>(null);

  const stateRef = useRef(state);
  stateRef.current = state;

  const isExtension = isChromeExtensionContext();

  const showToast = useCallback(
    (title: string, detail?: string, tone: ToastNotice['tone'] = 'info') => {
      setToast({ title, detail, tone });
    },
    []
  );

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // 首次挂载从 chrome.storage.local（或预览模式 localStorage）加载并订阅后台实时变化
  useEffect(() => {
    let active = true;

    readWorkspaceState().then((loaded) => {
      if (!active) return;
      setState(loaded);
      setHydrated(true);
      if (isExtension) {
        sendExtensionMessage({ type: 'REFRESH_HISTORY_AND_ACCOUNT' }).catch(() => {});
      }
    });

    const unsubscribe = subscribeWorkspaceState((next) => {
      if (!active) return;
      setState(next);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [isExtension]);

  const commitState = useCallback(
    async (updater: (prev: WorkspaceState) => WorkspaceState): Promise<WorkspaceState> => {
      const next = updater(stateRef.current);
      stateRef.current = next;
      setState(next);
      await writeWorkspaceState(next);
      return next;
    },
    []
  );

  const updateSettings = useCallback(
    async (patch: Partial<ExtensionSettings>) => {
      await commitState((prev) => ({
        ...prev,
        settings: { ...prev.settings, ...patch },
      }));
      if (isExtension) {
        sendExtensionMessage({ type: 'UPDATE_SCHEDULES' }).catch(() => {});
        sendExtensionMessage({ type: 'REFRESH_BADGE' }).catch(() => {});
      }
    },
    [commitState, isExtension]
  );

  const updateProductState = useCallback(
    async (
      productId: string,
      updater: (prev: ProductRuntimeState) => ProductRuntimeState
    ) => {
      await commitState((prev) => {
        const current = prev.productStates[productId];
        if (!current) return prev;
        return {
          ...prev,
          productStates: {
            ...prev.productStates,
            [productId]: updater(current),
          },
        };
      });
      if (isExtension) {
        sendExtensionMessage({ type: 'REFRESH_BADGE' }).catch(() => {});
      }
    },
    [commitState, isExtension]
  );

  const syncAllRealData = useCallback(async () => {
    if (!isExtension) {
      showToast(
        '当前为网页预览模式',
        '请将 dist 目录加载为 Chrome 扩展后，即可自动同步已登录谷歌账号的真实数据。',
        'warning'
      );
      return;
    }

    const res = await sendExtensionMessage<{ ok: boolean; summary?: string }>({
      type: 'SYNC_ALL_REAL_DATA',
    });
    if (res?.summary) {
      showToast('同步完成', res.summary, res.ok ? 'info' : 'warning');
    }
  }, [isExtension, showToast]);

  const cancelSync = useCallback(async () => {
    if (!isExtension) return;
    await sendExtensionMessage({ type: 'CANCEL_SYNC' });
    showToast('已取消同步');
  }, [isExtension, showToast]);

  const syncSingleTarget = useCallback(
    async (targetId: string) => {
      if (!isExtension) {
        showToast(
          '需在 Chrome 扩展中同步',
          '加载 dist 到 Chrome 侧边栏后可直读已登录的谷歌页面。',
          'warning'
        );
        return;
      }
      setSyncingTargetId(targetId);
      try {
        const res = await sendExtensionMessage<{ ok: boolean; status?: string }>({
          type: 'SYNC_SINGLE_TARGET',
          targetId,
        });
        const label =
          targetId === 'google-one'
            ? 'Google One'
            : PRODUCT_MAP[targetId]?.shortName ?? targetId;
        if (res?.status === 'synced') {
          showToast(`已同步 ${label}`, '已更新最新实时数据');
        } else if (res?.status === 'login_required') {
          showToast(`${label} 需登录谷歌账号`, '请先在 Chrome 登录谷歌账号后重试', 'warning');
        } else {
          showToast(`${label} 暂未检测到余额`, '可能未开通对应余额或页面加载超时', 'warning');
        }
      } finally {
        setSyncingTargetId(null);
      }
    },
    [isExtension, showToast]
  );

  const generateTasks = useCallback(
    async (extraFocus?: string, overrideState?: WorkspaceState) => {
      const current = overrideState ?? stateRef.current;
      if (!current.profile.completed) {
        showToast('请先完成个人设定档', '填写目标、身份与 Gemini API Key 后即可生成', 'warning');
        return false;
      }
      if (!current.geminiApi.apiKey.trim()) {
        showToast('缺少 Gemini API Key', '请在个人设定档最后一步填入有效 Key', 'warning');
        return false;
      }

      setGeneratingTasks(true);
      try {
        if (isExtension) {
          // 统一由后台 Service Worker 发起 Gemini API 请求，规避侧边栏文档的 Referer/CORS 限制
          const res = await sendExtensionMessage<{
            ok: boolean;
            modelUsed?: string;
            taskCount?: number;
            fallbackNotice?: string;
            error?: string;
          }>({
            type: 'GENERATE_AI_TASKS',
            extraFocus,
          });

          if (!res) {
            const msg = '扩展后台服务未响应，请在 chrome://extensions 刷新扩展后重试。';
            await commitState((prev) => ({ ...prev, recommendationsError: msg }));
            showToast('任务生成失败', msg, 'critical');
            return false;
          }

          if (!res.ok) {
            const msg = res.error || '调用 Gemini API 失败';
            showToast('任务生成失败', msg, 'critical');
            return false;
          }

          showToast(
            '任务已由 Gemini 生成',
            res.fallbackNotice ||
              `模型 ${res.modelUsed || current.geminiApi.model} · 共 ${res.taskCount ?? 0} 条可执行任务`,
            res.fallbackNotice ? 'warning' : 'info'
          );
          return true;
        }

        // 仅网页预览模式走直接请求
        const latest = overrideState ? overrideState : await readWorkspaceState();
        const result = await generateTasksWithGemini({
          apiKey: latest.geminiApi.apiKey,
          model: latest.geminiApi.model,
          profile: latest.profile,
          workspace: latest,
          extraFocus,
        });

        await commitState((prev) => ({
          ...prev,
          profile: {
            ...prev.profile,
            personaSummary: result.personaSummary,
          },
          geminiApi: result.fallbackNotice
            ? { ...prev.geminiApi, model: result.modelUsed }
            : prev.geminiApi,
          recommendations: result.tasks,
          recommendationsUpdatedAt: result.generatedAt,
          recommendationsModelUsed: result.modelUsed,
          recommendationsError: null,
        }));

        showToast(
          '任务已由 Gemini 生成',
          result.fallbackNotice ||
            `模型 ${result.modelUsed} · 共 ${result.tasks.length} 条可执行任务`,
          result.fallbackNotice ? 'warning' : 'info'
        );
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : '调用 Gemini API 失败';
        await commitState((prev) => ({
          ...prev,
          recommendationsError: msg,
        }));
        showToast('任务生成失败', msg, 'critical');
        return false;
      } finally {
        setGeneratingTasks(false);
      }
    },
    [commitState, isExtension, showToast]
  );

  const saveProfileDraft = useCallback(
    async (nextProfile: UserProfile, nextGeminiApi: GeminiApiConfig): Promise<void> => {
      await commitState((prev) => ({
        ...prev,
        profile: nextProfile,
        geminiApi: nextGeminiApi,
      }));
    },
    [commitState]
  );

  const saveProfileAndApi = useCallback(
    async (
      nextProfile: UserProfile,
      nextGeminiApi: GeminiApiConfig,
      generateNow: boolean
    ): Promise<boolean> => {
      const saved = await commitState((prev) => ({
        ...prev,
        profile: nextProfile,
        geminiApi: nextGeminiApi,
        recommendationsError: null,
      }));

      if (isExtension) {
        sendExtensionMessage({ type: 'UPDATE_SCHEDULES' }).catch(() => {});
      }

      if (generateNow && nextGeminiApi.apiKey.trim()) {
        return generateTasks(undefined, saved);
      }

      showToast('已保存个人设定档', nextGeminiApi.apiKey.trim() ? '定时自动生成已生效' : '填入 Gemini API Key 后即可自动生成任务');
      return true;
    },
    [commitState, generateTasks, isExtension, showToast]
  );

  const updateGeminiModel = useCallback(
    async (model: string) => {
      const cleaned = model.trim();
      if (!cleaned) return;
      await commitState((prev) => ({
        ...prev,
        geminiApi: {
          ...prev.geminiApi,
          model: cleaned,
        },
      }));
      showToast('已切换生成模型', cleaned);
    },
    [commitState, showToast]
  );

  const toggleTaskCompleted = useCallback(
    async (taskId: string) => {
      await commitState((prev) => ({
        ...prev,
        recommendations: prev.recommendations.map((task) =>
          task.id === taskId ? { ...task, completed: !task.completed } : task
        ),
      }));
    },
    [commitState]
  );

  const clearAlertLogs = useCallback(async () => {
    await commitState((prev) => ({
      ...prev,
      alertLogs: [],
    }));
    showToast('已清空提醒记录');
  }, [commitState, showToast]);

  const handleOpenProduct = useCallback((url: string, productId?: string) => {
    openProductUrl(url, productId);
  }, []);

  const handleFocusColabTab = useCallback(() => {
    if (isExtension) {
      sendExtensionMessage({ type: 'FOCUS_COLAB_TAB' }).catch(() => {
        openProductUrl('https://colab.research.google.com', 'colab');
      });
      return;
    }
    openProductUrl('https://colab.research.google.com', 'colab');
  }, [isExtension]);

  return {
    state,
    hydrated,
    isExtension,
    generatingTasks,
    syncingTargetId,
    toast,
    setToast,
    showToast,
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
    openProduct: handleOpenProduct,
    focusColabTab: handleFocusColabTab,
  };
}
