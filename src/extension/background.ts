import {
  createEmptyUsageStats,
  formatClockTimestamp,
  GEMINI_CYCLE_DURATION_MS,
  getLocalDateString,
  getProductQuotaStatus,
  getRealOfficialPercent,
  matchProductByUrl,
  mergeWorkspaceState,
  PRODUCT_CATALOG,
  PRODUCT_MAP,
  WORKSPACE_STORAGE_KEY,
} from '../data/products';
import {
  generateTasksWithGemini,
  verifyGeminiApiKey,
} from '../services/geminiTaskService';
import { currencySymbol } from './parsers';
import {
  AlertLogEntry,
  GoogleOneSnapshot,
  OfficialSnapshot,
  WorkspaceState,
} from '../types';

const ALARM_HEALTH_CHECK = 'zqld_health_check';
const ALARM_MONITOR = 'zqld_active_monitor';
const ALARM_AI_TASKS = 'zqld_ai_tasks';
const ALARM_GEMINI_CYCLE = 'zqld_gemini_cycle_reset';
const ALARM_NOTEBOOK_CYCLE = 'zqld_notebook_cycle_reset';

let activeSession: { productId: string | null; startedAt: number } = {
  productId: null,
  startedAt: 0,
};
let isUserIdle = false;
let syncInFlight = false;
let syncCancelled = false;
const activeTempTabIds = new Set<number>();
let lastColabAlertKey: string | null = null;
const notifiedQuotaLevels: Record<string, string> = {};

function configureSidePanelBehavior(): void {
  if (chrome.sidePanel?.setPanelBehavior) {
    chrome.sidePanel
      .setPanelBehavior({ openPanelOnActionClick: true })
      .catch(() => {});
  }
}

configureSidePanelBehavior();

async function getState(): Promise<WorkspaceState> {
  const res = await chrome.storage.local.get(WORKSPACE_STORAGE_KEY);
  const merged = mergeWorkspaceState(
    res[WORKSPACE_STORAGE_KEY] as Partial<WorkspaceState> | undefined
  );
  if (!res[WORKSPACE_STORAGE_KEY]) {
    await chrome.storage.local.set({ [WORKSPACE_STORAGE_KEY]: merged });
  }
  return merged;
}

async function saveState(state: WorkspaceState): Promise<void> {
  const stamped: WorkspaceState = {
    ...state,
    lastUpdated: new Date().toISOString(),
  };
  await chrome.storage.local.set({ [WORKSPACE_STORAGE_KEY]: stamped });
}

function appendAlert(
  state: WorkspaceState,
  entry: Omit<AlertLogEntry, 'id' | 'timestamp' | 'createdAt'>
): AlertLogEntry {
  const now = new Date();
  const full: AlertLogEntry = {
    ...entry,
    id: `alert-${now.getTime()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: formatClockTimestamp(now),
    createdAt: now.toISOString(),
  };
  state.alertLogs = [full, ...state.alertLogs].slice(0, 50);
  return full;
}

function isQuietHours(state: WorkspaceState): boolean {
  if (!state.settings.quietHoursEnabled) return false;
  const now = new Date();
  const cur = now.getHours() * 60 + now.getMinutes();
  const [sh, sm] = (state.settings.quietStart || '23:00').split(':').map(Number);
  const [eh, em] = (state.settings.quietEnd || '08:00').split(':').map(Number);
  const start = sh * 60 + sm;
  const end = eh * 60 + em;
  if (start <= end) return cur >= start && cur < end;
  return cur >= start || cur < end;
}

async function updateBadge(state: WorkspaceState): Promise<void> {
  const mode = state.settings.badgeMode;
  if (mode === 'off') {
    await chrome.action.setBadgeText({ text: '' });
    return;
  }

  const colabConnected = Boolean(state.settings.colabConnectedSince);
  if (colabConnected) {
    await chrome.action.setBadgeText({ text: 'GPU' });
    await chrome.action.setBadgeBackgroundColor({ color: '#EF4444' });
    return;
  }

  if (mode === 'colab_gpu') {
    await chrome.action.setBadgeText({ text: '' });
    return;
  }

  let alertCount = 0;
  let hasCritical = false;

  for (const item of PRODUCT_CATALOG) {
    const rt = state.productStates[item.id];
    if (!rt?.enabled) continue;
    const status = getProductQuotaStatus(rt);
    if (status === 'critical') {
      alertCount += 1;
      hasCritical = true;
    } else if (status === 'warning') {
      alertCount += 1;
    }
  }

  const aiStudioState = state.productStates['ai-studio'];
  if (
    aiStudioState?.official.spendCapSet === false &&
    !state.settings.aiStudioSpendCapManualConfirmed
  ) {
    alertCount += 1;
  }

  await chrome.action.setBadgeText({ text: alertCount > 0 ? String(alertCount) : '' });
  await chrome.action.setBadgeBackgroundColor({
    color: hasCritical ? '#EF4444' : '#F59E0B',
  });
}

/**
 * 读取已登录 Chrome 账号邮箱与最近 30 天真实浏览历史，为 10 款谷歌产品填充真实访问统计。
 */
async function refreshIdentityAndHistory(): Promise<void> {
  const state = await getState();
  let changed = false;

  // 1. 读取 Chrome 已登录 Google 账号信息（无需 OAuth 弹窗，Chrome 106+ 原生支持 Promise）
  if (chrome.identity?.getProfileUserInfo) {
    try {
      const info = await chrome.identity.getProfileUserInfo({ accountStatus: 'ANY' });
      if (info?.email) {
        state.account.email = info.email.toLowerCase();
        state.account.source = 'chrome_identity';
        state.account.signedIn = true;
        state.account.checkedAt = new Date().toISOString();
        changed = true;
      } else if (!state.account.email) {
        state.account.checkedAt = new Date().toISOString();
        changed = true;
      }
    } catch {
      // 某些无 Google 账号环境的浏览器允许降级为网页头像检测
    }
  }

  // 2. 按每个产品域名分别检索 Chrome 30 天真实历史（避免全局 maxResults 截断漏掉谷歌 AI 工具访问）
  if (chrome.history?.search && chrome.history?.getVisits) {
    try {
      const now = Date.now();
      const startOfToday = new Date();
      startOfToday.setHours(0, 0, 0, 0);
      const todayMs = startOfToday.getTime();
      const sevenDaysAgoMs = now - 7 * 24 * 3600 * 1000;
      const thirtyDaysAgoMs = now - 30 * 24 * 3600 * 1000;

      for (const catalog of PRODUCT_CATALOG) {
        const dedupedByUrl = new Map<string, chrome.history.HistoryItem>();

        for (const pattern of catalog.domainPatterns) {
          try {
            const domainItems = await chrome.history.search({
              text: pattern,
              startTime: thirtyDaysAgoMs,
              maxResults: 300,
            });
            for (const hItem of domainItems) {
              if (!hItem.url) continue;
              if (matchProductByUrl(hItem.url) !== catalog.id) continue;
              const prevItem = dedupedByUrl.get(hItem.url);
              if (!prevItem || (hItem.lastVisitTime ?? 0) > (prevItem.lastVisitTime ?? 0)) {
                dedupedByUrl.set(hItem.url, hItem);
              }
            }
          } catch {
            // 单域名检索异常时继续下一个域名
          }
        }

        const matchedItems = Array.from(dedupedByUrl.values());
        if (matchedItems.length === 0) continue;

        let visitsToday = 0;
        let visitsLast7Days = 0;
        let latestMs = 0;

        // 限制单产品最多查询最近 80 条不同 URL 的访问记录，确保瞬间完成且覆盖充分
        const topItems = matchedItems
          .sort((a, b) => (b.lastVisitTime ?? 0) - (a.lastVisitTime ?? 0))
          .slice(0, 80);

        for (const hItem of topItems) {
          if (hItem.lastVisitTime && hItem.lastVisitTime > latestMs) {
            latestMs = hItem.lastVisitTime;
          }
          if (!hItem.url) continue;
          try {
            const visits = await chrome.history.getVisits({ url: hItem.url });
            for (const v of visits) {
              const vt = v.visitTime ?? 0;
              if (vt > latestMs) latestMs = vt;
              if (vt >= todayMs) visitsToday += 1;
              if (vt >= sevenDaysAgoMs) visitsLast7Days += 1;
            }
          } catch {
            if ((hItem.lastVisitTime ?? 0) >= todayMs) {
              visitsToday += 1;
            }
            if ((hItem.lastVisitTime ?? 0) >= sevenDaysAgoMs) {
              visitsLast7Days += Math.max(1, hItem.visitCount ?? 1);
            }
          }
        }

        const prev = state.usageStats[catalog.id] ?? {
          minutesToday: 0,
          visitsToday: 0,
          visitsLast7Days: 0,
          lastVisitedAt: null,
        };
        const nextLastVisited = latestMs > 0 ? new Date(latestMs).toISOString() : prev.lastVisitedAt;

        state.usageStats[catalog.id] = {
          minutesToday: prev.minutesToday,
          visitsToday: Math.max(prev.visitsToday, visitsToday),
          visitsLast7Days: Math.max(visitsLast7Days, visitsToday),
          lastVisitedAt:
            nextLastVisited &&
            (!prev.lastVisitedAt ||
              new Date(nextLastVisited).getTime() > new Date(prev.lastVisitedAt).getTime())
              ? nextLastVisited
              : prev.lastVisitedAt,
        };
        changed = true;
      }
    } catch {
      // 忽略历史读取异常
    }
  }

  if (changed) {
    await saveState(state);
  }
}

function mergeOfficialSnapshot(
  prev: OfficialSnapshot,
  incoming: Partial<OfficialSnapshot>,
  productId: string
): OfficialSnapshot {
  // AI Studio：/billing（赠金）、/rate-limit（档位与 RPD/RPM）、/spend（本月支出与用户设定上限）三页互补合并
  if (productId === 'ai-studio' && incoming.status === 'synced') {
    const prevSynced = prev.status === 'synced';
    const merged: OfficialSnapshot = {
      ...prev,
      ...incoming,
      used: incoming.used ?? (prevSynced ? prev.used : null),
      spendCap: incoming.spendCap ?? (prevSynced ? prev.spendCap ?? prev.limit : null),
      limit: incoming.spendCap ?? incoming.limit ?? (prevSynced ? prev.limit : null),
      remaining: incoming.remaining ?? (prevSynced ? prev.remaining : null),
      currency: incoming.currency ?? (prevSynced ? prev.currency : null),
      unit: incoming.currency ?? (prevSynced ? prev.currency : null) ?? incoming.unit ?? prev.unit,
      spendCapSet:
        incoming.spendCapSet !== null && incoming.spendCapSet !== undefined
          ? incoming.spendCapSet
          : prevSynced
            ? prev.spendCapSet
            : null,
      claimableCredits: Boolean(
        incoming.claimableCredits || (prevSynced && prev.claimableCredits)
      ),
      apiTier: incoming.apiTier ?? (prevSynced ? prev.apiTier : null),
      rateLimitSummary:
        incoming.rateLimitSummary ?? (prevSynced ? prev.rateLimitSummary : null),
      rateLimitItems:
        incoming.rateLimitItems && incoming.rateLimitItems.length > 0
          ? incoming.rateLimitItems
          : prevSynced
            ? prev.rateLimitItems ?? []
            : [],
      rawSnippet: incoming.rawSnippet || prev.rawSnippet,
      syncedAt: incoming.syncedAt || new Date().toISOString(),
    };

    const sym = currencySymbol(merged.currency);
    if (merged.remaining !== null && merged.apiTier) {
      merged.summaryText = `赠金 ${sym}${merged.remaining.toFixed(2)} · ${merged.apiTier}`;
    } else if (merged.remaining !== null) {
      merged.summaryText = `赠金余额 ${sym}${merged.remaining.toFixed(2)}`;
    } else if (merged.rateLimitItems && merged.rateLimitItems.length > 0) {
      const first = merged.rateLimitItems[0];
      merged.summaryText = merged.apiTier
        ? `${merged.apiTier} · ${first.metric} ${first.used}/${first.limit}`
        : `${first.metric} ${first.used}/${first.limit}`;
    } else if (merged.apiTier && merged.used !== null) {
      merged.summaryText = `${merged.apiTier} · 已花 ${sym}${merged.used.toFixed(2)}`;
    } else if (merged.apiTier) {
      merged.summaryText = `${merged.apiTier} · RPD 每日刷新`;
    } else if (merged.used !== null && merged.spendCap !== null && merged.spendCap !== undefined) {
      merged.summaryText = `已花 ${sym}${merged.used.toFixed(2)} / 上限 ${sym}${merged.spendCap.toFixed(2)}`;
    } else if (incoming.summaryText) {
      merged.summaryText = incoming.summaryText;
    }

    return merged;
  }

  // NotebookLM：保留 Settings > Usage 的计算配额与页面来源数/重置时间
  if (productId === 'notebooklm' && incoming.status === 'synced') {
    const prevSynced = prev.status === 'synced';
    const merged: OfficialSnapshot = {
      ...prev,
      ...incoming,
      remaining: incoming.remaining ?? (prevSynced ? prev.remaining : null),
      used: incoming.used ?? (prevSynced ? prev.used : null),
      limit: incoming.limit ?? (prevSynced ? prev.limit : null),
      usagePercent: incoming.usagePercent ?? (prevSynced ? prev.usagePercent : null),
      apiTier: incoming.apiTier ?? (prevSynced ? prev.apiTier : null),
      sourcesSummary: incoming.sourcesSummary ?? (prevSynced ? prev.sourcesSummary : null),
      notebooksCount: incoming.notebooksCount ?? (prevSynced ? prev.notebooksCount : null),
      refreshHint: incoming.refreshHint ?? (prevSynced ? prev.refreshHint : null),
      resetAt: incoming.resetAt ?? (prevSynced ? prev.resetAt : null),
      rawSnippet: incoming.rawSnippet || prev.rawSnippet,
      syncedAt: incoming.syncedAt || new Date().toISOString(),
    };

    if (merged.remaining !== null) {
      merged.summaryText = `计算余量 ${merged.remaining}%`;
    } else if (merged.sourcesSummary) {
      merged.summaryText = `当前 ${merged.sourcesSummary}`;
    } else if (merged.apiTier) {
      merged.summaryText = merged.apiTier;
    } else if (incoming.summaryText) {
      merged.summaryText = incoming.summaryText;
    }
    return merged;
  }

  return {
    ...prev,
    ...incoming,
    syncedAt: incoming.syncedAt || new Date().toISOString(),
  };
}

async function applyOfficialReport(
  productId: string,
  incoming: Partial<OfficialSnapshot>,
  tabId?: number
): Promise<void> {
  const state = await getState();
  const rt = state.productStates[productId];
  if (!rt) return;

  rt.official = mergeOfficialSnapshot(rt.official, incoming, productId);

  if (productId === 'ai-studio' && incoming.spendCapSet === true) {
    state.settings.aiStudioSpendCapCheckedAt = new Date().toISOString();
  }

  if (productId === 'notebooklm' && incoming.resetAt) {
    const resetMs = new Date(incoming.resetAt).getTime();
    if (!Number.isNaN(resetMs) && resetMs > Date.now()) {
      rt.localCycleStartedAt = new Date(resetMs - GEMINI_CYCLE_DURATION_MS).toISOString();
      chrome.alarms.create(ALARM_NOTEBOOK_CYCLE, { when: resetMs });
    }
  }

  if (productId === 'colab') {
    if (incoming.runtimeConnected) {
      if (!state.settings.colabConnectedSince) {
        state.settings.colabConnectedSince = new Date().toISOString();
        lastColabAlertKey = null;
      }
      if (typeof tabId === 'number') {
        state.settings.colabActiveTabId = tabId;
      }
    } else if (incoming.runtimeConnected === false && state.settings.colabActiveTabId === tabId) {
      state.settings.colabConnectedSince = null;
      state.settings.colabActiveTabId = null;
      lastColabAlertKey = null;
    }
  }

  // 触发真实额度阈值告警（仅当官方同时返回了 used 与 limit 时）
  const pct = getRealOfficialPercent(rt.official);
  if (pct !== null && rt.notifyDesktop) {
    const level = getProductQuotaStatus(rt);
    const prevLevel = notifiedQuotaLevels[productId];
    if (level === 'normal') {
      delete notifiedQuotaLevels[productId];
    } else if (level !== prevLevel) {
      notifiedQuotaLevels[productId] = level;
      const catalog = PRODUCT_MAP[productId];
      const msg = `${catalog?.name ?? productId} 真实官方用量已达 ${pct}%（${rt.official.summaryText}）`;
      appendAlert(state, {
        productId,
        productName: catalog?.name ?? productId,
        level,
        message: msg,
      });
      if (!isQuietHours(state)) {
        chrome.notifications.create(`quota_${productId}_${Date.now()}`, {
          type: 'basic',
          iconUrl: 'icons/icon128.png',
          title: level === 'critical' ? `站起来蹬 · 超限：${catalog?.shortName}` : `站起来蹬 · 预警：${catalog?.shortName}`,
          message: msg,
          priority: level === 'critical' ? 2 : 1,
        });
      }
    }
  }

  await saveState(state);
  await updateBadge(state);
}

async function applyGoogleOneReport(snapshot: GoogleOneSnapshot): Promise<void> {
  const state = await getState();
  state.account.googleOne = snapshot;
  if (snapshot.status === 'synced') {
    state.account.signedIn = true;
    state.account.checkedAt = new Date().toISOString();
  }
  await saveState(state);
}

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForTabComplete(tabId: number, timeoutMs = 12000): Promise<chrome.tabs.Tab | null> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const tab = await chrome.tabs.get(tabId);
      if (tab.url?.toLowerCase().includes('accounts.google.com')) {
        return tab;
      }
      if (tab.status === 'complete') {
        return tab;
      }
    } catch {
      return null;
    }
    await waitMs(400);
  }
  try {
    return await chrome.tabs.get(tabId);
  } catch {
    return null;
  }
}

interface ScanPageResponse {
  ok?: boolean;
  result?: {
    pageKind: string;
    email: string | null;
    official: Partial<OfficialSnapshot> | null;
    googleOne: GoogleOneSnapshot | null;
    modelLabel: string | null;
  };
}

/**
 * 向目标标签页发送 SCAN_PAGE_NOW；若该标签页在扩展安装/重载前就已打开，则通过 chrome.scripting 动态注入 content_reader.js 后立刻扫描。
 * autoExpand 仅允许在后台创建的临时同步标签页中设为 true，用于自动点开「设置→用量 / 头像积分 / 资源面板」抓取真实余额。
 */
async function ensureContentScriptAndScan(
  tabId: number,
  autoExpand = false
): Promise<ScanPageResponse | undefined> {
  try {
    return (await chrome.tabs.sendMessage(tabId, {
      type: 'SCAN_PAGE_NOW',
      autoExpand,
    })) as ScanPageResponse | undefined;
  } catch {
    if (!chrome.scripting?.executeScript) return undefined;
    try {
      await chrome.scripting.executeScript({
        target: { tabId },
        files: ['content_reader.js'],
      });
      await waitMs(250);
      return (await chrome.tabs.sendMessage(tabId, {
        type: 'SCAN_PAGE_NOW',
        autoExpand,
      })) as ScanPageResponse | undefined;
    } catch {
      return undefined;
    }
  }
}

async function cancelOngoingSync(): Promise<void> {
  syncCancelled = true;
  const tabIds = Array.from(activeTempTabIds);
  activeTempTabIds.clear();
  await Promise.all(tabIds.map((id) => chrome.tabs.remove(id).catch(() => {})));
  const state = await getState();
  state.syncProgress = {
    running: false,
    currentTarget: null,
    completedSteps: 0,
    totalSteps: 0,
    lastCompletedAt: state.syncProgress.lastCompletedAt,
    summary: '已取消同步',
  };
  await saveState(state);
}

/**
 * 后台静默同步单个官方 URL：
 * - 若未打开则创建后台不抢焦点的临时标签页，允许 autoExpand 自动点开弹窗（如 Notebook 用量、Flow 头像）读取真实数字，读完立刻关闭；
 * - 若用户前台已开着该页，仅被动只读扫描，绝不干扰用户操作。
 */
async function syncSingleUrl(
  targetId: 'google-one' | 'ai-studio' | 'colab' | 'flow' | 'notebooklm',
  url: string
): Promise<{ status: 'synced' | 'login_required' | 'not_found' | 'error'; detail?: string }> {
  if (syncCancelled) return { status: 'error', detail: '已取消' };

  let tempTabId: number | null = null;
  let targetTabId: number | null = null;
  let allowAutoExpand = false;

  try {
    const allTabs = await chrome.tabs.query({});
    const normalizedPrefix = url.toLowerCase().replace(/\/$/, '');
    const existing = allTabs.find((t) =>
      (t.url || '').toLowerCase().startsWith(normalizedPrefix)
    );

    if (existing?.id) {
      targetTabId = existing.id;
      allowAutoExpand = false;
    } else {
      const created = await chrome.tabs.create({ url, active: false });
      if (!created.id) return { status: 'error', detail: '无法创建后台同步标签页' };
      tempTabId = created.id;
      targetTabId = created.id;
      allowAutoExpand = true;
      activeTempTabIds.add(created.id);

      const loaded = await waitForTabComplete(created.id, 10000);
      if (syncCancelled) return { status: 'error', detail: '已取消' };
      if (!loaded) return { status: 'error', detail: '同步标签页加载超时' };
      if ((loaded.url || '').toLowerCase().includes('accounts.google.com')) {
        return { status: 'login_required', detail: '需先在 Chrome 登录谷歌账号' };
      }
    }

    // 快速轮询 SPA 水合（最多约 7 秒），第 2 次起在临时后台页自动展开需要点击的配额弹窗
    const maxAttempts = tempTabId ? 6 : 2;
    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      if (syncCancelled) return { status: 'error', detail: '已取消' };

      try {
        const tabNow = await chrome.tabs.get(targetTabId);
        if ((tabNow.url || '').toLowerCase().includes('accounts.google.com')) {
          return { status: 'login_required', detail: '跳转至谷歌登录页，请先登录' };
        }
      } catch {
        return { status: 'error', detail: '标签页已关闭' };
      }

      const shouldExpandThisTry = allowAutoExpand && attempt >= 1;
      const resp = await ensureContentScriptAndScan(targetTabId, shouldExpandThisTry);
      if (resp?.ok && resp.result) {
        if (resp.result.email) {
          const st = await getState();
          if (!st.account.email) {
            st.account.email = resp.result.email;
            st.account.source = 'google_page';
            st.account.signedIn = true;
            st.account.checkedAt = new Date().toISOString();
            await saveState(st);
          }
        }

        if (targetId === 'google-one' && resp.result.googleOne) {
          await applyGoogleOneReport(resp.result.googleOne);
          if (resp.result.googleOne.status === 'login_required') {
            return { status: 'login_required', detail: '需登录谷歌账号' };
          }
          if (resp.result.googleOne.status === 'synced') {
            return { status: 'synced' };
          }
        }

        if (targetId !== 'google-one' && resp.result.official) {
          await applyOfficialReport(targetId, resp.result.official, targetTabId);
          if (resp.result.official.status === 'login_required') {
            return { status: 'login_required', detail: '需登录谷歌账号' };
          }
          if (resp.result.official.status === 'synced') {
            // 对 NotebookLM / Flow：若还没读到核心数值且允许展开，继续下一轮触发自动展开弹窗
            const gotCoreMetric =
              resp.result.official.remaining !== null ||
              resp.result.official.used !== null ||
              (resp.result.official.rateLimitItems?.length ?? 0) > 0;
            if (gotCoreMetric || !allowAutoExpand || attempt >= 2) {
              return { status: 'synced' };
            }
          }
        }
      }

      await waitMs(950);
    }

    return {
      status: 'not_found',
      detail: '暂未在页面中检测到额度数字',
    };
  } catch (err) {
    return {
      status: 'error',
      detail: err instanceof Error ? err.message : '同步发生未知错误',
    };
  } finally {
    if (tempTabId !== null) {
      activeTempTabIds.delete(tempTabId);
      chrome.tabs.remove(tempTabId).catch(() => {});
    }
  }
}

/**
 * 持续静默监控所有已经打开的谷歌产品标签页（绝不新开标签打扰用户）。
 */
async function monitorOpenGoogleTabs(): Promise<void> {
  try {
    const tabs = await chrome.tabs.query({});
    for (const tab of tabs) {
      if (!tab.id || !tab.url) continue;
      const lower = tab.url.toLowerCase();
      const isGoogleOne = lower.includes('one.google.com/storage');
      const pid = matchProductByUrl(tab.url);
      if (
        !isGoogleOne &&
        pid !== 'ai-studio' &&
        pid !== 'notebooklm' &&
        pid !== 'colab' &&
        pid !== 'flow'
      ) {
        continue;
      }

      const resp = await ensureContentScriptAndScan(tab.id);
      if (!resp?.ok || !resp.result) continue;

      if (isGoogleOne && resp.result.googleOne?.status === 'synced') {
        await applyGoogleOneReport(resp.result.googleOne);
      } else if (pid && resp.result.official?.status === 'synced') {
        await applyOfficialReport(pid, resp.result.official, tab.id);
      }
    }
  } catch {
    // 忽略后台监控单次异常
  }
}

async function syncTarget(targetId: string): Promise<{ ok: boolean; status: string }> {
  if (targetId === 'google-one') {
    const res = await syncSingleUrl('google-one', 'https://one.google.com/storage');
    if (res.status !== 'synced') {
      const state = await getState();
      state.account.googleOne = {
        ...state.account.googleOne,
        status: res.status,
        summaryText:
          res.status === 'login_required'
            ? '请先登录谷歌账号'
            : state.account.googleOne.summaryText,
        errorMessage: res.detail ?? null,
        syncedAt: new Date().toISOString(),
      };
      await saveState(state);
    }
    return { ok: res.status === 'synced', status: res.status };
  }

  if (
    targetId === 'ai-studio' ||
    targetId === 'colab' ||
    targetId === 'flow' ||
    targetId === 'notebooklm'
  ) {
    const catalog = PRODUCT_MAP[targetId];
    const urls = catalog?.syncUrls ?? [catalog.consoleUrl];
    let anySynced = false;
    let sawLoginRequired = false;
    let lastDetail = '';

    if (targetId === 'ai-studio') {
      // AI Studio 三页（赠金、RPD 档位、支出上限）后台并发读取，一次完成且不需用户自己点任何页面
      const results = await Promise.all(
        urls.map((url) => syncSingleUrl('ai-studio', url))
      );
      for (const res of results) {
        if (res.status === 'synced') anySynced = true;
        else if (res.status === 'login_required') {
          sawLoginRequired = true;
          lastDetail = res.detail || '请先登录谷歌账号';
        } else if (res.detail) {
          lastDetail = res.detail;
        }
      }
    } else {
      for (const url of urls) {
        if (syncCancelled) break;
        const res = await syncSingleUrl(targetId, url);
        if (res.status === 'synced') {
          anySynced = true;
          break;
        } else if (res.status === 'login_required') {
          sawLoginRequired = true;
          lastDetail = res.detail || '请先登录谷歌账号';
          break;
        } else {
          lastDetail = res.detail || '';
        }
      }
    }

    if (!anySynced && !syncCancelled) {
      const state = await getState();
      const rt = state.productStates[targetId];
      if (rt) {
        rt.official = {
          ...rt.official,
          status: sawLoginRequired ? 'login_required' : 'not_found',
          summaryText: sawLoginRequired
            ? '请先登录谷歌账号'
            : rt.official.summaryText || '暂未读到余额',
          errorMessage: lastDetail || null,
          syncedAt: new Date().toISOString(),
        };
        await saveState(state);
      }
    }
    return { ok: anySynced, status: anySynced ? 'synced' : sawLoginRequired ? 'login_required' : 'not_found' };
  }

  await refreshIdentityAndHistory();
  return { ok: true, status: 'synced' };
}

async function syncAllRealData(): Promise<{ ok: boolean; summary: string }> {
  if (syncInFlight) {
    return { ok: false, summary: '同步正在进行中，请稍候…' };
  }
  syncInFlight = true;
  syncCancelled = false;

  try {
    const targets: Array<{ id: string; label: string }> = [
      { id: 'google-one', label: 'Google One 会员与云盘' },
      { id: 'ai-studio', label: 'AI Studio 赠金与配额' },
      { id: 'notebooklm', label: 'Notebook 剩余配额' },
      { id: 'colab', label: 'Colab 显卡与算力' },
      { id: 'flow', label: 'Flow 视频积分' },
    ];
    const totalSteps = targets.length + 1;

    let state = await getState();
    state.syncProgress = {
      running: true,
      currentTarget: '谷歌账号与近期使用记录',
      completedSteps: 0,
      totalSteps,
      lastCompletedAt: state.syncProgress.lastCompletedAt,
      summary: null,
    };
    await saveState(state);

    await refreshIdentityAndHistory();
    if (syncCancelled) return { ok: false, summary: '已取消同步' };

    let completedSteps = 1;
    let syncedCount = 0;
    let loginBlocked = false;

    const updateProgress = async (label: string) => {
      if (syncCancelled) return;
      const st = await getState();
      st.syncProgress = {
        ...st.syncProgress,
        running: true,
        currentTarget: label,
        completedSteps,
        totalSteps,
      };
      await saveState(st);
    };

    // 分两批并发同步（第 1 批：Google One + AI Studio + Notebook；第 2 批：Colab + Flow），兼顾速度与浏览器流畅度
    const batches = [targets.slice(0, 3), targets.slice(3)];
    for (const batch of batches) {
      if (syncCancelled) break;
      await updateProgress(batch.map((t) => t.label).join('、'));
      await Promise.all(
        batch.map(async (target) => {
          if (syncCancelled) return;
          const res = await syncTarget(target.id);
          if (res.ok) syncedCount += 1;
          if (res.status === 'login_required') loginBlocked = true;
          completedSteps += 1;
          await updateProgress(target.label);
        })
      );
    }

    if (syncCancelled) {
      return { ok: false, summary: '已取消同步' };
    }

    const summary = loginBlocked
      ? `已完成同步（${syncedCount}/${targets.length} 项成功，部分需登录谷歌账号）`
      : `已自动同步 ${syncedCount}/${targets.length} 项真实数据`;

    state = await getState();
    state.syncProgress = {
      running: false,
      currentTarget: null,
      completedSteps: totalSteps,
      totalSteps,
      lastCompletedAt: new Date().toISOString(),
      summary,
    };
    await saveState(state);
    await updateBadge(state);

    return { ok: true, summary };
  } finally {
    syncInFlight = false;
    syncCancelled = false;
  }
}

async function runGeminiTaskGeneration(
  extraFocus?: string,
  fromSchedule = false
): Promise<{
  ok: boolean;
  modelUsed?: string;
  taskCount?: number;
  fallbackNotice?: string;
  error?: string;
}> {
  const state = await getState();
  if (!state.profile.completed) {
    return { ok: false, error: '请先完成个人设定档。' };
  }
  if (!state.geminiApi.apiKey.trim()) {
    return { ok: false, error: '尚未填写 Gemini API Key。' };
  }

  try {
    await refreshIdentityAndHistory();
    const latestState = await getState();

    const result = await generateTasksWithGemini({
      apiKey: latestState.geminiApi.apiKey,
      model: latestState.geminiApi.model,
      profile: latestState.profile,
      workspace: latestState,
      extraFocus,
    });

    latestState.profile.personaSummary = result.personaSummary;
    latestState.recommendations = result.tasks;
    latestState.recommendationsUpdatedAt = result.generatedAt;
    latestState.recommendationsModelUsed = result.modelUsed;
    latestState.recommendationsError = null;
    // 若因原模型权限受限触发了自动降级，则记住这个当前 Key 真正可用的模型，方便后续直接成功
    if (result.fallbackNotice) {
      latestState.geminiApi.model = result.modelUsed;
    }
    await saveState(latestState);

    if (fromSchedule && !isQuietHours(latestState)) {
      chrome.notifications.create(`ai_tasks_${Date.now()}`, {
        type: 'basic',
        iconUrl: 'icons/icon128.png',
        title: '站起来蹬 · AI 任务已更新',
        message: `已用 ${result.modelUsed} 为你生成 ${result.tasks.length} 条新任务，打开侧边栏查看。`,
        priority: 0,
      });
    }

    return {
      ok: true,
      modelUsed: result.modelUsed,
      taskCount: result.tasks.length,
      fallbackNotice: result.fallbackNotice,
    };
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : '生成任务失败';
    const latestState = await getState();
    latestState.recommendationsError = errorMsg;
    await saveState(latestState);
    return { ok: false, error: errorMsg };
  }
}

async function handleLocalPromptSent(
  productId: string,
  conversationKey: string,
  modelLabel: string | null
): Promise<void> {
  const state = await getState();
  const rt = state.productStates[productId];
  if (!rt) return;

  const now = new Date();
  const nowIso = now.toISOString();

  rt.localPromptsToday += 1;
  if (modelLabel) {
    rt.detectedModelLabel = modelLabel;
  }

  // 更新今日访问记录
  const stat = state.usageStats[productId] ?? {
    minutesToday: 0,
    visitsToday: 0,
    visitsLast7Days: 0,
    lastVisitedAt: null,
  };
  stat.lastVisitedAt = nowIso;
  state.usageStats[productId] = stat;

  if (productId === 'notebooklm') {
    const cycleStartMs = rt.localCycleStartedAt ? new Date(rt.localCycleStartedAt).getTime() : 0;
    if (!cycleStartMs || now.getTime() - cycleStartMs >= GEMINI_CYCLE_DURATION_MS) {
      rt.localCycleStartedAt = nowIso;
      rt.localPromptsInCycle = 1;
      chrome.alarms.create(ALARM_NOTEBOOK_CYCLE, {
        when: now.getTime() + GEMINI_CYCLE_DURATION_MS,
      });
    } else {
      rt.localPromptsInCycle += 1;
    }
  }

  if (productId === 'gemini') {
    const cycleStartMs = rt.localCycleStartedAt ? new Date(rt.localCycleStartedAt).getTime() : 0;
    if (!cycleStartMs || now.getTime() - cycleStartMs >= GEMINI_CYCLE_DURATION_MS) {
      rt.localCycleStartedAt = nowIso;
      rt.localPromptsInCycle = 1;
      chrome.alarms.create(ALARM_GEMINI_CYCLE, {
        when: now.getTime() + GEMINI_CYCLE_DURATION_MS,
      });
    } else {
      rt.localPromptsInCycle += 1;
    }

    if (rt.localCurrentConversationKey === conversationKey) {
      rt.localCurrentConversationTurns += 1;
    } else {
      rt.localCurrentConversationKey = conversationKey;
      rt.localCurrentConversationTurns = 1;
    }

    const threshold = Math.max(5, state.settings.geminiLongChatTurnsThreshold || 20);
    if (rt.localCurrentConversationTurns === threshold) {
      const msg = `当前 Gemini 对话已达 ${threshold} 轮，建议带时间戳把重点沉淀进 Notebook 再开新对话。`;
      appendAlert(state, {
        productId: 'notebooklm',
        productName: 'Gemini Notebook',
        level: 'info',
        message: msg,
      });
      if (!isQuietHours(state)) {
        chrome.notifications.create(`gemini_long_chat_${Date.now()}`, {
          type: 'basic',
          iconUrl: 'icons/icon128.png',
          title: '站起来蹬 · 长对话沉淀提示',
          message: msg,
          priority: 0,
        });
      }
    }
  }

  await saveState(state);
}

async function flushActiveSession(nextProductId: string | null): Promise<void> {
  const now = Date.now();
  const prev = activeSession;
  activeSession = {
    productId: nextProductId,
    startedAt: nextProductId ? now : 0,
  };

  if (!prev.productId || !prev.startedAt) return;
  const elapsedMin = Math.round((now - prev.startedAt) / 60000);
  if (elapsedMin <= 0 && nextProductId === prev.productId) return;

  const state = await getState();
  const stat = state.usageStats[prev.productId] ?? {
    minutesToday: 0,
    visitsToday: 0,
    visitsLast7Days: 0,
    lastVisitedAt: null,
  };
  if (elapsedMin > 0) {
    stat.minutesToday += Math.min(elapsedMin, 15);
  }
  stat.lastVisitedAt = new Date(now).toISOString();
  state.usageStats[prev.productId] = stat;
  await saveState(state);
}

async function syncCurrentActiveTab(): Promise<void> {
  if (isUserIdle) {
    await flushActiveSession(null);
    return;
  }
  try {
    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    const matched = tab ? matchProductByUrl(tab.url) : null;
    if (matched !== activeSession.productId) {
      await flushActiveSession(matched);
      if (matched) {
        const state = await getState();
        const stat = state.usageStats[matched] ?? {
          minutesToday: 0,
          visitsToday: 0,
          visitsLast7Days: 0,
          lastVisitedAt: null,
        };
        stat.visitsToday += 1;
        stat.visitsLast7Days += 1;
        stat.lastVisitedAt = new Date().toISOString();
        state.usageStats[matched] = stat;
        await saveState(state);
      }
    } else if (matched) {
      await flushActiveSession(matched);
    }
  } catch {
    // 忽略临时窗口查询异常
  }
}

async function checkColabGpuIdle(): Promise<void> {
  const state = await getState();
  const tabs = await chrome.tabs.query({});
  const colabTabs = tabs.filter((t) => matchProductByUrl(t.url) === 'colab');

  // 所有 Colab 标签页都已关闭时，清空真实运行态标记
  if (colabTabs.length === 0) {
    if (state.settings.colabConnectedSince || state.productStates.colab?.official.runtimeConnected) {
      state.settings.colabConnectedSince = null;
      state.settings.colabActiveTabId = null;
      if (state.productStates.colab) {
        state.productStates.colab.official.runtimeConnected = false;
      }
      lastColabAlertKey = null;
      await saveState(state);
      await updateBadge(state);
    }
    return;
  }

  // 仅当内容脚本真实上报了 runtimeConnected=true（有 colabConnectedSince）时才计时告警
  if (!state.settings.colabConnectedSince) return;

  const elapsed = Math.floor(
    (Date.now() - new Date(state.settings.colabConnectedSince).getTime()) / 60000
  );
  const limit = Math.max(5, state.settings.colabIdleAlertMinutes || 30);
  const key = `${state.settings.colabConnectedSince}_${limit}`;

  if (elapsed >= limit && lastColabAlertKey !== key) {
    lastColabAlertKey = key;
    const hw = state.productStates.colab?.official.accelerator || 'GPU';
    const msg = `检测到 Colab ${hw} 运行时已持续连接 ${elapsed} 分钟，若任务已跑完请点击跳转并断开连接，避免白烧算力单位。`;
    appendAlert(state, {
      productId: 'colab',
      productName: 'Google Colab',
      level: 'critical',
      message: msg,
    });
    await saveState(state);
    await updateBadge(state);

    if (!isQuietHours(state)) {
      chrome.notifications.create('zqld_colab_gpu_idle', {
        type: 'basic',
        iconUrl: 'icons/icon128.png',
        title: `站起来蹬 · Colab ${hw} 断开提醒`,
        message: msg,
        priority: 2,
      });
    }
  }
}

async function checkDailyRollover(): Promise<void> {
  const state = await getState();
  const today = getLocalDateString();
  let changed = false;

  if (state.lastResetDate !== today) {
    const emptyUsage = createEmptyUsageStats();
    for (const item of PRODUCT_CATALOG) {
      const prev = state.usageStats[item.id];
      emptyUsage[item.id].visitsLast7Days = prev?.visitsLast7Days ?? 0;
      emptyUsage[item.id].lastVisitedAt = prev?.lastVisitedAt ?? null;
      const rt = state.productStates[item.id];
      if (rt) {
        rt.localPromptsToday = 0;
      }
    }
    state.usageStats = emptyUsage;
    state.lastResetDate = today;
    changed = true;
  }

  // 校验 Gemini / Notebook 5 小时滚动周期是否自然到期
  for (const pid of ['gemini', 'notebooklm']) {
    const item = state.productStates[pid];
    if (item?.localCycleStartedAt) {
      const startMs = new Date(item.localCycleStartedAt).getTime();
      if (!Number.isNaN(startMs) && Date.now() - startMs >= GEMINI_CYCLE_DURATION_MS) {
        item.localCycleStartedAt = null;
        item.localPromptsInCycle = 0;
        changed = true;
      }
    }
  }

  if (changed) {
    await saveState(state);
  }
  await updateBadge(state);
}

async function setupAlarms(): Promise<void> {
  const state = await getState();
  chrome.alarms.create(ALARM_HEALTH_CHECK, {
    periodInMinutes: Math.max(5, state.settings.checkIntervalMinutes || 15),
  });
  chrome.alarms.create(ALARM_MONITOR, { periodInMinutes: 1 });

  const hours = state.profile.recommendIntervalHours;
  if (state.profile.completed && state.geminiApi.apiKey.trim() && hours > 0) {
    chrome.alarms.create(ALARM_AI_TASKS, {
      periodInMinutes: hours * 60,
    });
  } else {
    chrome.alarms.clear(ALARM_AI_TASKS).catch(() => {});
  }
}

chrome.runtime.onInstalled.addListener(async () => {
  configureSidePanelBehavior();
  await setupAlarms();
  await refreshIdentityAndHistory();
  await checkDailyRollover();
});

chrome.runtime.onStartup.addListener(async () => {
  configureSidePanelBehavior();
  await setupAlarms();
  await refreshIdentityAndHistory();
  await checkDailyRollover();
});

chrome.tabs.onActivated.addListener(() => {
  syncCurrentActiveTab();
});

chrome.tabs.onUpdated.addListener((_tabId, changeInfo) => {
  if (changeInfo.url || changeInfo.status === 'complete') {
    syncCurrentActiveTab();
  }
});

chrome.tabs.onRemoved.addListener(() => {
  checkColabGpuIdle();
});

chrome.windows.onFocusChanged.addListener((windowId) => {
  if (windowId === chrome.windows.WINDOW_ID_NONE) {
    flushActiveSession(null);
  } else {
    syncCurrentActiveTab();
  }
});

if (chrome.idle?.onStateChanged) {
  chrome.idle.setDetectionInterval(120);
  chrome.idle.onStateChanged.addListener((newState) => {
    isUserIdle = newState !== 'active';
    if (isUserIdle) {
      flushActiveSession(null);
    } else {
      syncCurrentActiveTab();
    }
  });
}

chrome.notifications.onClicked.addListener(async (notificationId) => {
  if (notificationId === 'zqld_colab_gpu_idle') {
    const state = await getState();
    const tabId = state.settings.colabActiveTabId;
    if (typeof tabId === 'number') {
      try {
        const tab = await chrome.tabs.get(tabId);
        await chrome.tabs.update(tabId, { active: true });
        if (tab.windowId) {
          await chrome.windows.update(tab.windowId, { focused: true });
        }
        return;
      } catch {
        // 标签页已不存在时直接打开 Colab 首页
      }
    }
    chrome.tabs.create({ url: 'https://colab.research.google.com' }).catch(() => {});
  }
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM_MONITOR) {
    syncCurrentActiveTab();
    checkColabGpuIdle();
  } else if (alarm.name === ALARM_HEALTH_CHECK) {
    checkDailyRollover();
    refreshIdentityAndHistory();
    monitorOpenGoogleTabs();
  } else if (alarm.name === ALARM_NOTEBOOK_CYCLE) {
    getState().then(async (state) => {
      const nb = state.productStates.notebooklm;
      if (nb) {
        nb.localCycleStartedAt = null;
        nb.localPromptsInCycle = 0;
        const msg = 'Notebook 约 5 小时滚动计算配额周期已刷新，可继续深度学习或生成音视频概览。';
        appendAlert(state, {
          productId: 'notebooklm',
          productName: 'Gemini Notebook',
          level: 'info',
          message: msg,
        });
        await saveState(state);
        if (!isQuietHours(state)) {
          chrome.notifications.create(`notebook_reset_${Date.now()}`, {
            type: 'basic',
            iconUrl: 'icons/icon128.png',
            title: '站起来蹬 · Notebook 配额周期刷新',
            message: msg,
            priority: 0,
          });
        }
      }
    });
  } else if (alarm.name === ALARM_GEMINI_CYCLE) {
    getState().then(async (state) => {
      const gem = state.productStates.gemini;
      if (gem) {
        gem.localCycleStartedAt = null;
        gem.localPromptsInCycle = 0;
        const msg = '本机记录的 Gemini 5 小时参考周期已重置，可继续切回网页使用。';
        appendAlert(state, {
          productId: 'gemini',
          productName: 'Gemini',
          level: 'info',
          message: msg,
        });
        await saveState(state);
        if (!isQuietHours(state)) {
          chrome.notifications.create(`gemini_reset_${Date.now()}`, {
            type: 'basic',
            iconUrl: 'icons/icon128.png',
            title: '站起来蹬 · Gemini 参考周期刷新',
            message: msg,
            priority: 0,
          });
        }
      }
    });
  } else if (alarm.name === ALARM_AI_TASKS) {
    runGeminiTaskGeneration(undefined, true);
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message.type !== 'string') return false;

  if (message.type === 'GOOGLE_ACCOUNT_DETECTED' && typeof message.email === 'string') {
    getState().then(async (state) => {
      state.account.email = message.email.toLowerCase();
      if (state.account.source === 'unknown') {
        state.account.source = 'google_page';
      }
      state.account.signedIn = true;
      state.account.checkedAt = new Date().toISOString();
      await saveState(state);
      sendResponse({ ok: true });
    });
    return true;
  }

  if (message.type === 'GOOGLE_ONE_SYNC' && message.snapshot) {
    applyGoogleOneReport(message.snapshot as GoogleOneSnapshot).then(() =>
      sendResponse({ ok: true })
    );
    return true;
  }

  if (message.type === 'OFFICIAL_SNAPSHOT_REPORT' && message.productId && message.snapshot) {
    applyOfficialReport(
      String(message.productId),
      message.snapshot as Partial<OfficialSnapshot>,
      sender.tab?.id
    ).then(() => sendResponse({ ok: true }));
    return true;
  }

  if (message.type === 'LOCAL_PROMPT_SENT' && message.productId) {
    handleLocalPromptSent(
      String(message.productId),
      String(message.conversationKey || ''),
      typeof message.modelLabel === 'string' ? message.modelLabel : null
    ).then(() => sendResponse({ ok: true }));
    return true;
  }

  if (message.type === 'REFRESH_HISTORY_AND_ACCOUNT') {
    refreshIdentityAndHistory()
      .then(() => getState())
      .then((state) => updateBadge(state))
      .then(() => sendResponse({ ok: true }));
    return true;
  }

  if (message.type === 'SYNC_SINGLE_TARGET' && message.targetId) {
    syncTarget(String(message.targetId)).then((res) => sendResponse(res));
    return true;
  }

  if (message.type === 'SYNC_ALL_REAL_DATA') {
    syncAllRealData().then((res) => sendResponse(res));
    return true;
  }

  if (message.type === 'CANCEL_SYNC') {
    cancelOngoingSync().then(() => sendResponse({ ok: true }));
    return true;
  }

  if (message.type === 'VERIFY_GEMINI_KEY' && typeof message.apiKey === 'string') {
    verifyGeminiApiKey(message.apiKey).then((res) => sendResponse(res));
    return true;
  }

  if (message.type === 'GENERATE_AI_TASKS') {
    runGeminiTaskGeneration(
      typeof message.extraFocus === 'string' ? message.extraFocus : undefined,
      false
    ).then((res) => sendResponse(res));
    return true;
  }

  if (message.type === 'UPDATE_SCHEDULES') {
    setupAlarms().then(() => sendResponse({ ok: true }));
    return true;
  }

  if (message.type === 'REFRESH_BADGE') {
    getState()
      .then((state) => updateBadge(state))
      .then(() => sendResponse({ ok: true }));
    return true;
  }

  if (message.type === 'FOCUS_COLAB_TAB') {
    getState().then(async (state) => {
      const tabId = state.settings.colabActiveTabId;
      if (typeof tabId === 'number') {
        try {
          const tab = await chrome.tabs.get(tabId);
          await chrome.tabs.update(tabId, { active: true });
          if (tab.windowId) {
            await chrome.windows.update(tab.windowId, { focused: true });
          }
          sendResponse({ ok: true });
          return;
        } catch {
          // 忽略已关闭标签
        }
      }
      await chrome.tabs.create({ url: 'https://colab.research.google.com' });
      sendResponse({ ok: true });
    });
    return true;
  }

  if (message.type === 'OPEN_OR_FOCUS_TAB' && typeof message.url === 'string') {
    chrome.tabs.create({ url: message.url }).then(() => sendResponse({ ok: true }));
    return true;
  }

  return false;
});
