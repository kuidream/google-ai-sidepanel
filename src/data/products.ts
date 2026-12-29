import {
  ExtensionSettings,
  GeminiApiConfig,
  GoogleAccountState,
  OfficialSnapshot,
  ProductCatalogItem,
  ProductRuntimeState,
  ProductUsageStat,
  QuotaStatus,
  UserProfile,
  WorkspaceState,
} from '../types';

export const WORKSPACE_STORAGE_KEY = 'zhan_qi_lai_deng_workspace_v2';
export const CURRENT_SCHEMA_VERSION = 2;

export const PROFILE_GOAL_OPTIONS = [
  '学习进阶',
  '工作提效',
  '开发做产品',
  '副业赚钱',
  '内容创作',
  '量化与数据分析',
  '日常生活',
];

export const PROFILE_ROLE_OPTIONS = [
  '学生 / 自学',
  '职场打工人',
  '独立开发者',
  '自由职业 / 创作者',
  '产品 / 管理者',
  '科研 / 量化从业者',
];

export const PROFILE_TIME_OPTIONS = [
  { value: '<2h', label: '碎片时间（<2h/周）' },
  { value: '2-5h', label: '稳步推进（2-5h/周）' },
  { value: '5-15h', label: '深度折腾（5-15h/周）' },
  { value: '15h+', label: '全力投入（15h+/周）' },
];

export interface GeminiModelPreset {
  id: string;
  label: string;
  badge: string;
  description: string;
}

export const GEMINI_4_PRESET_MODELS: GeminiModelPreset[] = [
  {
    id: 'gemini-4-neon',
    label: 'Gemini 4 Neon',
    badge: '默认主力',
    description: '接近 Carbon 级推理 + 极速响应，日常规划性价比最高',
  },
  {
    id: 'gemini-4-carbon',
    label: 'Gemini 4 Carbon',
    badge: '旗舰推理',
    description: '最强深度思考与复杂全局规划，适合重度项目拆解',
  },
  {
    id: 'gemini-helium',
    label: 'Gemini Helium',
    badge: '极速省额',
    description: '超轻量高速模型（替代 Hydrogen），高频刷新省额度',
  },
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen',
    badge: '高效均衡',
    description: '适合日常知识整理、效率自动化与常规编码规划',
  },
  {
    id: 'gemini-3.8-flash',
    label: 'Gemini 3.8 Flash',
    badge: '高速备选',
    description: 'Gemini 3 代高性价比稳定 Flash 备选模型',
  },
];

export const DEFAULT_GEMINI_MODEL = 'gemini-4-neon';

export const GEMINI_CYCLE_DURATION_MS = 5 * 60 * 60 * 1000;

export const PRODUCT_CATALOG: ProductCatalogItem[] = [
  {
    id: 'ai-studio',
    name: 'Google AI Studio',
    shortName: 'AI Studio',
    category: 'ai_dev',
    tagline: '高审美前端原型 + 每月滚动 API 赠金',
    balanceMode: 'official_balance',
    consoleUrl: 'https://aistudio.google.com',
    billingUrl: 'https://aistudio.google.com/billing',
    syncUrls: [
      'https://aistudio.google.com/billing',
      'https://aistudio.google.com/rate-limit',
      'https://aistudio.google.com/spend',
    ],
    domainPatterns: ['aistudio.google.com'],
    defaultUnit: 'USD',
    precision: 2,
    resetHint: 'RPD 太平洋午夜刷新 · 赠金按月滚动',
    notes: '同步读取 Billing 赠金、Rate Limit 档位/RPD 配额与 Spend 设定上限，并实时显示太平洋午夜（北京时间 15:00/16:00）RPD 刷新倒计时。',
  },
  {
    id: 'gemini',
    name: 'Gemini 4',
    shortName: 'Gemini 4',
    category: 'ai_dev',
    tagline: 'Gemini 4 元素周期表（Neon / Carbon / Helium）+ 自主任务模式',
    balanceMode: 'local_counter',
    consoleUrl: 'https://gemini.google.com',
    domainPatterns: ['gemini.google.com'],
    defaultUnit: '次',
    precision: 0,
    resetHint: '5 小时参考周期',
    notes: '内容脚本实时统计本机 Chrome 网页已发提问次数（非剩余额度）、5 小时参考周期倒计时与单对话轮数（不含手机 App）。',
  },
  {
    id: 'notebooklm',
    name: 'Gemini Notebook',
    shortName: 'Notebook',
    category: 'ai_dev',
    tagline: '速通陌生领域 + 5h 滚动计算配额 + @Notebook 双向同步',
    balanceMode: 'local_counter',
    consoleUrl: 'https://notebooklm.google.com',
    syncUrls: ['https://notebooklm.google.com'],
    domainPatterns: ['notebooklm.google.com', 'notebook.google.com'],
    defaultUnit: '次',
    precision: 0,
    resetHint: '约 5 小时滚动刷新',
    notes: '个人账号采用约 5 小时滚动计算配额：打开 Notebook「设置 → 用量」后点击读取当前页即可直读真实余量与重置时间，同时自动统计本机 Chrome 提问与来源数。',
  },
  {
    id: 'colab',
    name: 'Google Colab',
    shortName: 'Colab',
    category: 'ai_dev',
    tagline: '会员自带云端顶级显卡：T4 / L4 / A100 / H100',
    balanceMode: 'official_balance',
    consoleUrl: 'https://colab.research.google.com',
    syncUrls: [
      'https://colab.research.google.com/signup',
      'https://colab.research.google.com',
    ],
    domainPatterns: ['colab.research.google.com'],
    defaultUnit: '算力单位',
    precision: 1,
    resetHint: '90 天滚动有效',
    notes: '后台自动检测算力单位余额与显卡连接状态，避免空闲显卡白烧算力。',
  },
  {
    id: 'antigravity',
    name: 'Antigravity',
    shortName: 'Antigravity',
    category: 'ai_dev',
    tagline: '含 Firebase 的可视化全栈 AI IDE（桌面端）',
    balanceMode: 'activity_entry',
    consoleUrl: 'https://antigravity.google',
    domainPatterns: ['antigravity.google'],
    defaultUnit: '次',
    precision: 0,
    resetHint: '桌面端软件',
    notes: '本地桌面端 IDE 无法由浏览器直接读取内部额度；支持手动标记周期状态供 AI 参谋错峰排期。',
  },
  {
    id: 'codewiki',
    name: 'Google Code Wiki',
    shortName: 'Code Wiki',
    category: 'ai_dev',
    tagline: '免费拆解大型开源仓库架构',
    balanceMode: 'activity_entry',
    consoleUrl: 'https://codewiki.google',
    domainPatterns: ['codewiki.google'],
    defaultUnit: '次',
    precision: 0,
    resetHint: '免费按需索引',
    notes: '官方免费开源仓库解析工具，自动记录本机 Chrome 真实访问频次与最近使用时间。',
  },
  {
    id: 'stitch',
    name: 'Google Stitch',
    shortName: 'Stitch',
    category: 'ai_dev',
    tagline: '自然语言 UI 设计 + 导 Figma + MCP / DESIGN.md',
    balanceMode: 'activity_entry',
    consoleUrl: 'https://stitch.withgoogle.com',
    domainPatterns: ['stitch.withgoogle.com'],
    defaultUnit: '次',
    precision: 0,
    resetHint: '免费入口',
    notes: '支持自然语言出图、导出 Figma 及接入 Stitch MCP，自动追踪本机真实使用活跃度。',
  },
  {
    id: 'pomelli',
    name: 'Google Pomelli',
    shortName: 'Pomelli',
    category: 'cloud_api',
    tagline: '丢网址一键生成品牌宣发图与短视频（含彩蛋 Stax）',
    balanceMode: 'activity_entry',
    consoleUrl: 'https://labs.google.com/pomelli/about/',
    domainPatterns: ['labs.google.com/pomelli', 'labs.google/pomelli'],
    defaultUnit: '次',
    precision: 0,
    resetHint: '免费入口',
    notes: '自动统计本机真实访问记录与最近使用时间，辅助判断闲置工具。',
  },
  {
    id: 'flow',
    name: 'Google Flow',
    shortName: 'Flow',
    category: 'cloud_api',
    tagline: '自然语言做视频、改片与串分镜（含原 Whisk）',
    balanceMode: 'official_balance',
    consoleUrl: 'https://labs.google/fx/tools/flow',
    syncUrls: ['https://labs.google/fx/tools/flow', 'https://flow.google'],
    domainPatterns: ['labs.google/fx/tools/flow', 'flow.google'],
    defaultUnit: 'Credits',
    precision: 0,
    resetHint: '每日 / 每月刷新',
    notes: '登录后自动读取页面真实 AI Credits / Flow Credits 剩余点数与活动刷新信息。',
  },
  {
    id: 'flowmusic',
    name: 'Flow Music',
    shortName: 'Flow Music',
    category: 'cloud_api',
    tagline: '搭载 Lyria 4 的自然语言配乐与分轨精修',
    balanceMode: 'activity_entry',
    consoleUrl: 'https://www.flowmusic.app',
    domainPatterns: [
      'flowmusic.app',
      'labs.google/fx/tools/music-fx',
      'aitestkitchen.withgoogle.com',
    ],
    defaultUnit: '次',
    precision: 0,
    resetHint: '快捷入口',
    notes: '自动记录本机 Chrome 真实访问次数与最近使用时间。',
  },
];

export const PRODUCT_MAP: Record<string, ProductCatalogItem> = Object.fromEntries(
  PRODUCT_CATALOG.map((item) => [item.id, item])
);

export function createEmptyOfficialSnapshot(defaultUnit: string): OfficialSnapshot {
  return {
    status: 'never',
    summaryText: '',
    used: null,
    limit: null,
    remaining: null,
    unit: defaultUnit,
    currency: null,
    spendCap: null,
    spendCapSet: null,
    claimableCredits: false,
    apiTier: null,
    rateLimitSummary: null,
    rateLimitItems: [],
    usagePercent: null,
    sourcesSummary: null,
    notebooksCount: null,
    resetAt: null,
    accelerator: null,
    runtimeConnected: false,
    ramText: null,
    refreshHint: null,
    rawSnippet: null,
    sourceUrl: null,
    syncedAt: null,
    errorMessage: null,
  };
}

export function createDefaultProductStates(): Record<string, ProductRuntimeState> {
  const states: Record<string, ProductRuntimeState> = {};
  for (const item of PRODUCT_CATALOG) {
    states[item.id] = {
      id: item.id,
      enabled: true,
      official: createEmptyOfficialSnapshot(item.defaultUnit),
      localPromptsToday: 0,
      localPromptsInCycle: 0,
      localCycleStartedAt: null,
      localCurrentConversationTurns: 0,
      localCurrentConversationKey: null,
      detectedModelLabel: null,
      personalDailyTarget: null,
      manualCycleExhausted: false,
      warningThreshold: 80,
      criticalThreshold: 95,
      notifyDesktop: item.balanceMode !== 'activity_entry',
    };
  }
  return states;
}

export function createEmptyUsageStats(): Record<string, ProductUsageStat> {
  const stats: Record<string, ProductUsageStat> = {};
  for (const item of PRODUCT_CATALOG) {
    stats[item.id] = {
      minutesToday: 0,
      visitsToday: 0,
      visitsLast7Days: 0,
      lastVisitedAt: null,
    };
  }
  return stats;
}

export const DEFAULT_ACCOUNT_STATE: GoogleAccountState = {
  email: null,
  source: 'unknown',
  signedIn: false,
  checkedAt: null,
  googleOne: {
    status: 'never',
    planName: null,
    usedGb: null,
    limitGb: null,
    summaryText: null,
    rawSnippet: null,
    syncedAt: null,
    errorMessage: null,
  },
};

export const DEFAULT_SETTINGS: ExtensionSettings = {
  checkIntervalMinutes: 15,
  quietHoursEnabled: true,
  quietStart: '23:00',
  quietEnd: '08:00',
  badgeMode: 'alert_count',
  theme: 'light',
  aiStudioSpendCapCheckedAt: null,
  aiStudioSpendCapManualConfirmed: false,
  colabConnectedSince: null,
  colabActiveTabId: null,
  colabIdleAlertMinutes: 30,
  geminiLongChatTurnsThreshold: 20,
  notebookLearningGoal: '',
};

export const DEFAULT_PROFILE: UserProfile = {
  completed: false,
  goals: [],
  role: '',
  weeklyTime: '2-5h',
  currentFocus: '',
  recommendIntervalHours: 4,
  personaSummary: '',
  updatedAt: null,
};

export const DEFAULT_GEMINI_API: GeminiApiConfig = {
  apiKey: '',
  model: DEFAULT_GEMINI_MODEL,
  availableModels: [],
  verifiedAt: null,
  lastError: null,
};

export function getLocalDateString(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createDefaultWorkspaceState(): WorkspaceState {
  const now = new Date().toISOString();
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    account: {
      ...DEFAULT_ACCOUNT_STATE,
      googleOne: { ...DEFAULT_ACCOUNT_STATE.googleOne },
    },
    productStates: createDefaultProductStates(),
    usageStats: createEmptyUsageStats(),
    settings: { ...DEFAULT_SETTINGS },
    profile: { ...DEFAULT_PROFILE },
    geminiApi: { ...DEFAULT_GEMINI_API },
    recommendations: [],
    recommendationsUpdatedAt: null,
    recommendationsModelUsed: null,
    recommendationsError: null,
    alertLogs: [],
    syncProgress: {
      running: false,
      currentTarget: null,
      completedSteps: 0,
      totalSteps: 0,
      lastCompletedAt: null,
      summary: null,
    },
    lastResetDate: getLocalDateString(),
    lastUpdated: now,
  };
}

export function mergeWorkspaceState(raw: Partial<WorkspaceState> | null | undefined): WorkspaceState {
  const base = createDefaultWorkspaceState();
  if (!raw || typeof raw !== 'object') return base;

  const mergedProductStates = createDefaultProductStates();
  if (raw.productStates && typeof raw.productStates === 'object') {
    for (const item of PRODUCT_CATALOG) {
      const incoming = raw.productStates[item.id];
      if (incoming) {
        mergedProductStates[item.id] = {
          ...mergedProductStates[item.id],
          ...incoming,
          id: item.id,
          official: {
            ...mergedProductStates[item.id].official,
            ...(incoming.official ?? {}),
          },
        };
      }
    }
  }

  const mergedUsageStats = createEmptyUsageStats();
  if (raw.usageStats && typeof raw.usageStats === 'object') {
    for (const item of PRODUCT_CATALOG) {
      if (raw.usageStats[item.id]) {
        mergedUsageStats[item.id] = {
          ...mergedUsageStats[item.id],
          ...raw.usageStats[item.id],
        };
      }
    }
  }

  return {
    ...base,
    ...raw,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    account: {
      ...base.account,
      ...(raw.account ?? {}),
      googleOne: {
        ...base.account.googleOne,
        ...(raw.account?.googleOne ?? {}),
      },
    },
    productStates: mergedProductStates,
    usageStats: mergedUsageStats,
    settings: {
      ...base.settings,
      ...(raw.settings ?? {}),
    },
    profile: {
      ...base.profile,
      ...(raw.profile ?? {}),
    },
    geminiApi: {
      ...base.geminiApi,
      ...(raw.geminiApi ?? {}),
      // 若老版本存储中仍是已退役的默认 gemini-2.5-flash 且未通过 API 校验，自动升级到 Gemini 4 Neon
      model:
        raw.geminiApi?.model === 'gemini-2.5-flash' && !raw.geminiApi?.verifiedAt
          ? DEFAULT_GEMINI_MODEL
          : raw.geminiApi?.model || DEFAULT_GEMINI_MODEL,
      availableModels: Array.isArray(raw.geminiApi?.availableModels)
        ? raw.geminiApi.availableModels
        : [],
    },
    recommendations: Array.isArray(raw.recommendations) ? raw.recommendations : [],
    alertLogs: Array.isArray(raw.alertLogs) ? raw.alertLogs : [],
    syncProgress: {
      ...base.syncProgress,
      ...(raw.syncProgress ?? {}),
    },
  };
}

export function matchProductByUrl(url: string | undefined | null): string | null {
  if (!url || typeof url !== 'string') return null;
  const lower = url.toLowerCase();
  for (const item of PRODUCT_CATALOG) {
    if (item.domainPatterns.some((pattern) => lower.includes(pattern))) {
      return item.id;
    }
  }
  return null;
}

export function getRealOfficialPercent(snapshot: OfficialSnapshot): number | null {
  if (
    snapshot.status !== 'synced' ||
    snapshot.used === null ||
    snapshot.limit === null ||
    snapshot.limit <= 0
  ) {
    return null;
  }
  return Math.min(999, Math.round((snapshot.used / snapshot.limit) * 1000) / 10);
}

export function getProductQuotaStatus(state: ProductRuntimeState): QuotaStatus {
  const pct = getRealOfficialPercent(state.official);
  if (pct === null) return 'normal';
  if (pct >= state.criticalThreshold) return 'critical';
  if (pct >= state.warningThreshold) return 'warning';
  return 'normal';
}

export function formatNumber(value: number, precision = 0): string {
  return value.toLocaleString('zh-CN', {
    minimumFractionDigits: precision,
    maximumFractionDigits: precision,
  });
}

export function formatMinutes(minutes: number): string {
  if (!minutes || minutes <= 0) return '0 分钟';
  if (minutes < 60) return `${minutes} 分钟`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m > 0 ? `${h} 小时 ${m} 分` : `${h} 小时`;
}

export function formatRelativeTime(iso: string | null): string {
  if (!iso) return '尚未记录';
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return '尚未记录';
  const diffMin = Math.floor((Date.now() - ts) / 60000);
  if (diffMin < 1) return '刚刚';
  if (diffMin < 60) return `${diffMin} 分钟前`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours} 小时前`;
  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays} 天前`;
}

export function formatClockTimestamp(date = new Date()): string {
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${mm}-${dd} ${hh}:${min}`;
}

export function getRemainingCycleCountdown(cycleStartedAt: string | null): {
  active: boolean;
  remainingMs: number;
  label: string;
} {
  if (!cycleStartedAt) {
    return { active: false, remainingMs: 0, label: '未开始' };
  }
  const startMs = new Date(cycleStartedAt).getTime();
  if (Number.isNaN(startMs)) {
    return { active: false, remainingMs: 0, label: '未开始' };
  }
  const remainingMs = startMs + GEMINI_CYCLE_DURATION_MS - Date.now();
  if (remainingMs <= 0) {
    return { active: false, remainingMs: 0, label: '已重置' };
  }
  const totalSec = Math.floor(remainingMs / 1000);
  const h = String(Math.floor(totalSec / 3600)).padStart(2, '0');
  const m = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
  const s = String(totalSec % 60).padStart(2, '0');
  return { active: true, remainingMs, label: `${h}:${m}:${s}` };
}

export function getIdleDays(lastVisitedAt: string | null): number | null {
  if (!lastVisitedAt) return null;
  const ts = new Date(lastVisitedAt).getTime();
  if (Number.isNaN(ts)) return null;
  return Math.max(0, Math.floor((Date.now() - ts) / (24 * 3600 * 1000)));
}

/**
 * 精确计算 AI Studio API RPD（每日请求配额）距离下一个美国太平洋时间 00:00 的实时倒计时。
 * 自动处理夏令时（PDT，对应北京时间 15:00）与冬令时（PST，对应北京时间 16:00）。
 */
export function getPacificMidnightResetCountdown(now = new Date()): {
  countdownLabel: string;
  localResetTimeLabel: string;
  pacificZoneLabel: 'PDT' | 'PST';
} {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Los_Angeles',
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      timeZoneName: 'short',
    }).formatToParts(now);

    const getPart = (type: string) => parts.find((p) => p.type === type)?.value ?? '0';
    const hourRaw = Number(getPart('hour'));
    const hour = hourRaw === 24 ? 0 : hourRaw;
    const minute = Number(getPart('minute'));
    const second = Number(getPart('second'));
    const tzName = getPart('timeZoneName');
    const pacificZoneLabel: 'PDT' | 'PST' = /PDT/i.test(tzName) ? 'PDT' : 'PST';

    const elapsedSec = hour * 3600 + minute * 60 + second;
    const remainingSec = Math.max(1, 24 * 3600 - elapsedSec);
    const rh = String(Math.floor(remainingSec / 3600)).padStart(2, '0');
    const rm = String(Math.floor((remainingSec % 3600) / 60)).padStart(2, '0');
    const rs = String(remainingSec % 60).padStart(2, '0');

    // 将下次刷新时刻换算到用户本地时区 HH:mm
    const nextResetDate = new Date(now.getTime() + remainingSec * 1000);
    const localResetTimeLabel = `${String(nextResetDate.getHours()).padStart(2, '0')}:${String(
      nextResetDate.getMinutes()
    ).padStart(2, '0')}`;

    return {
      countdownLabel: `${rh}:${rm}:${rs}`,
      localResetTimeLabel,
      pacificZoneLabel,
    };
  } catch {
    return {
      countdownLabel: '--:--:--',
      localResetTimeLabel: '16:00',
      pacificZoneLabel: 'PST',
    };
  }
}
