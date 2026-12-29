import {
  AlertLogEntry,
  ExtensionSettings,
  GoogleOnePlanId,
  ProductCategory,
  ProductQuota,
  ProductUsageStat,
  QuotaStatus,
  ResetCycle,
  UserProfile,
  WorkspaceState,
} from '../types';

export const STORAGE_KEY = 'google_quota_watch_state_v4';

export const CATEGORY_LABELS: Record<ProductCategory, string> = {
  ai_dev: 'AI 与开发',
  storage_office: '存储与办公',
  cloud_api: '云端与接口',
};

export const RESET_CYCLE_LABELS: Record<ResetCycle, string> = {
  daily: '每日重置',
  monthly: '每月重置',
  cumulative: '长期累计',
};

export const GOOGLE_ONE_PLANS: Record<
  GoogleOnePlanId,
  { label: string; gb: number; description: string }
> = {
  free_15: { label: '免费版 15 GB', gb: 15, description: 'Google 账号默认共享空间' },
  basic_100: { label: 'Basic 100 GB', gb: 100, description: '适合个人日常照片与备份' },
  standard_200: { label: 'Standard 200 GB', gb: 200, description: '家庭共享与高画质视频备份' },
  ai_pro_2000: { label: 'AI Pro 2 TB', gb: 2000, description: '大容量云盘与 AI 增强权益' },
};

export const DEFAULT_SETTINGS: ExtensionSettings = {
  checkIntervalMinutes: 15,
  quietHoursEnabled: true,
  quietStart: '23:00',
  quietEnd: '08:00',
  defaultWarningThreshold: 80,
  defaultCriticalThreshold: 95,
  badgeMode: 'alert_count',
  popupTheme: 'light',
  autoResetEnabled: true,
  googleOnePlan: 'free_15',
  aiStudioSpendCapSet: false,
  aiStudioLastSpendCheck: null,
  colabSessionActive: true,
  colabOpenSince: new Date(Date.now() - 42 * 60 * 1000).toISOString(),
  colabIdleAlertMinutes: 30,
  notebookLearningThreshold: 60,
  notebookLearningGoal: '精读一篇架构文档并整理笔记',
};

export const DEFAULT_USAGE_STATS: Record<string, ProductUsageStat> = {
  'ai-studio': { minutesToday: 0, visitsToday: 0, lastVisitedAt: null },
  gemini: { minutesToday: 0, visitsToday: 0, lastVisitedAt: null },
  notebooklm: { minutesToday: 0, visitsToday: 0, lastVisitedAt: null },
  colab: { minutesToday: 0, visitsToday: 0, lastVisitedAt: null },
  antigravity: { minutesToday: 0, visitsToday: 0, lastVisitedAt: null },
  codewiki: { minutesToday: 0, visitsToday: 0, lastVisitedAt: null },
  stitch: { minutesToday: 0, visitsToday: 0, lastVisitedAt: null },
  pomelli: { minutesToday: 0, visitsToday: 0, lastVisitedAt: null },
  flow: { minutesToday: 0, visitsToday: 0, lastVisitedAt: null },
  flowmusic: { minutesToday: 0, visitsToday: 0, lastVisitedAt: null },
};

export const PRODUCT_DOMAINS: Record<string, string[]> = {
  'ai-studio': ['aistudio.google.com'],
  gemini: ['gemini.google.com'],
  notebooklm: ['notebooklm.google.com'],
  colab: ['colab.research.google.com'],
  antigravity: ['antigravity.google'],
  codewiki: ['codewiki.google'],
  stitch: ['stitch.withgoogle.com'],
  pomelli: ['labs.google.com/pomelli', 'labs.google/pomelli'],
  flow: ['labs.google/fx/tools/flow', 'flow.google'],
  flowmusic: ['flowmusic.app', 'labs.google/fx/tools/music-fx', 'aitestkitchen.withgoogle.com'],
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

export const PROFILE_GOAL_OPTIONS = [
  '学习进阶',
  '工作提效',
  '日常生活',
  '副业赚钱',
  '开发做产品',
  '内容创作',
];

export const PROFILE_ROLE_OPTIONS = [
  '学生 / 自学',
  '职场打工人',
  '独立开发者',
  '自由职业 / 创作者',
  '管理者 / 创业者',
];

export const PROFILE_TIME_OPTIONS = [
  { value: '<2h', label: '碎片时间（<2h/周）' },
  { value: '2-5h', label: '稳步推进（2-5h/周）' },
  { value: '5-15h', label: '深度折腾（5-15h/周）' },
  { value: '15h+', label: '全力投入（15h+/周）' },
];

export function formatMinutes(minutes: number): string {
  if (minutes < 60) return `${minutes} 分钟`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m > 0 ? `${h} 小时 ${m} 分` : `${h} 小时`;
}

export function getDailyResetCountdown(): string {
  const now = new Date();
  const next = new Date(now);
  next.setHours(24, 0, 0, 0);
  const diffSec = Math.max(0, Math.floor((next.getTime() - now.getTime()) / 1000));
  const h = String(Math.floor(diffSec / 3600)).padStart(2, '0');
  const m = String(Math.floor((diffSec % 3600) / 60)).padStart(2, '0');
  const s = String(diffSec % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

export const DEFAULT_PRODUCTS: ProductQuota[] = [
  {
    id: 'ai-studio',
    name: 'Google AI Studio',
    shortName: 'AI Studio',
    category: 'ai_dev',
    quotaLabel: '高审美前端原型 + 每月滚动 API 赠金',
    balanceMode: 'official',
    hasRealBalance: false,
    balanceSource: 'unfetched',
    balanceUpdatedAt: null,
    used: 0,
    limit: 50,
    unit: '美元',
    step: 2.5,
    precision: 2,
    warningThreshold: 80,
    criticalThreshold: 95,
    resetCycle: 'monthly',
    resetHint: '每月滚动',
    consoleUrl: 'https://aistudio.google.com',
    billingUrl: 'https://aistudio.google.com/spend',
    enabled: true,
    notifyDesktop: true,
    notifyBadge: true,
    notifyBanner: true,
    weeklyUsage: [0, 0, 0, 0, 0, 0, 0],
    notes: '打开 AI Studio 支出页后，插件会尝试读取真实美元赠金余额；未读到时不画进度条。',
  },
  {
    id: 'gemini',
    name: 'Gemini',
    shortName: 'Gemini',
    category: 'ai_dev',
    quotaLabel: '元素周期表新模型矩阵 + 自主多步任务模式',
    balanceMode: 'local_counter',
    hasRealBalance: true,
    balanceSource: 'manual',
    balanceUpdatedAt: null,
    used: 0,
    limit: 100,
    unit: '次',
    step: 1,
    precision: 0,
    warningThreshold: 80,
    criticalThreshold: 95,
    resetCycle: 'daily',
    resetHint: '每日 00:00',
    consoleUrl: 'https://gemini.google.com',
    enabled: true,
    notifyDesktop: true,
    notifyBadge: true,
    notifyBanner: true,
    weeklyUsage: [0, 0, 0, 0, 0, 0, 0],
    notes: '本地浏览器参考计数，不含手机 App。日常用 Neon High / Extra High，深度 Bug 与复杂汇总切 Carbon。',
  },
  {
    id: 'notebooklm',
    name: 'Gemini Notebook',
    shortName: 'Notebook',
    category: 'ai_dev',
    quotaLabel: '1 小时学会任何新知识 + 双向同步 + 云端跑 Python',
    balanceMode: 'local_counter',
    hasRealBalance: true,
    balanceSource: 'manual',
    balanceUpdatedAt: null,
    used: 0,
    limit: 50,
    unit: '次',
    step: 1,
    precision: 0,
    warningThreshold: 80,
    criticalThreshold: 95,
    resetCycle: 'daily',
    resetHint: '每日 00:00',
    consoleUrl: 'https://notebooklm.google.com',
    enabled: true,
    notifyDesktop: true,
    notifyBadge: true,
    notifyBanner: false,
    weeklyUsage: [0, 0, 0, 0, 0, 0, 0],
    notes: '本地浏览器参考计数，不含手机 App。可在 Gemini 中 @Notebook 双向复用上下文。',
  },
  {
    id: 'colab',
    name: 'Google Colab',
    shortName: 'Colab',
    category: 'ai_dev',
    quotaLabel: '会员自带云端顶级显卡：L4 / A100 / H100',
    balanceMode: 'official',
    hasRealBalance: false,
    balanceSource: 'unfetched',
    balanceUpdatedAt: null,
    used: 0,
    limit: 100,
    unit: '单元',
    step: 2.5,
    precision: 1,
    warningThreshold: 80,
    criticalThreshold: 95,
    resetCycle: 'monthly',
    resetHint: '每月 1 日',
    consoleUrl: 'https://colab.research.google.com',
    enabled: true,
    notifyDesktop: true,
    notifyBadge: true,
    notifyBanner: true,
    weeklyUsage: [0, 0, 0, 0, 0, 0, 0],
    notes: '打开 Colab 页面后自动读取算力单位；只要显卡连着就会扣算力单位。',
  },
  {
    id: 'antigravity',
    name: 'Antigravity',
    shortName: 'Antigravity',
    category: 'ai_dev',
    quotaLabel: '含 Firebase 的可视化全栈 IDE',
    balanceMode: 'quick_link',
    hasRealBalance: false,
    balanceSource: 'unfetched',
    balanceUpdatedAt: null,
    used: 0,
    limit: 100,
    unit: '次',
    step: 1,
    precision: 0,
    warningThreshold: 80,
    criticalThreshold: 95,
    resetCycle: 'daily',
    resetHint: '一键直达',
    consoleUrl: 'https://antigravity.google',
    enabled: true,
    notifyDesktop: false,
    notifyBadge: false,
    notifyBanner: false,
    weeklyUsage: [0, 0, 0, 0, 0, 0, 0],
    notes: '含 Firebase 的可视化全栈 IDE，一键打开工作台。',
  },
  {
    id: 'codewiki',
    name: 'Google Code Wiki',
    shortName: 'Code Wiki',
    category: 'ai_dev',
    quotaLabel: '免费拆解大型开源仓库架构',
    balanceMode: 'quick_link',
    hasRealBalance: false,
    balanceSource: 'unfetched',
    balanceUpdatedAt: null,
    used: 0,
    limit: 20,
    unit: '仓库',
    step: 1,
    precision: 0,
    warningThreshold: 80,
    criticalThreshold: 95,
    resetCycle: 'monthly',
    resetHint: '按需免费索引',
    consoleUrl: 'https://codewiki.google',
    enabled: true,
    notifyDesktop: false,
    notifyBadge: false,
    notifyBanner: false,
    weeklyUsage: [0, 0, 0, 0, 0, 0, 0],
    notes: '免费拆解大型开源仓库架构，快速理清模块边界与调用链。',
  },
  {
    id: 'stitch',
    name: 'Google Stitch',
    shortName: 'Stitch',
    category: 'ai_dev',
    quotaLabel: '自然语言 UI + 导 Figma + MCP / DESIGN.md',
    balanceMode: 'quick_link',
    hasRealBalance: false,
    balanceSource: 'unfetched',
    balanceUpdatedAt: null,
    used: 0,
    limit: 350,
    unit: '次',
    step: 10,
    precision: 0,
    warningThreshold: 80,
    criticalThreshold: 95,
    resetCycle: 'monthly',
    resetHint: '一键直达',
    consoleUrl: 'https://stitch.withgoogle.com',
    enabled: true,
    notifyDesktop: false,
    notifyBadge: false,
    notifyBanner: false,
    weeklyUsage: [0, 0, 0, 0, 0, 0, 0],
    notes: '纯粹自然语言 UI 设计 + 一键导 Figma + MCP / DESIGN.md / Stitch Skills。',
  },
  {
    id: 'pomelli',
    name: 'Google Pomelli',
    shortName: 'Pomelli',
    category: 'cloud_api',
    quotaLabel: '丢网址出品牌宣发图与短视频（含彩蛋 Stax）',
    balanceMode: 'quick_link',
    hasRealBalance: false,
    balanceSource: 'unfetched',
    balanceUpdatedAt: null,
    used: 0,
    limit: 40,
    unit: '组',
    step: 1,
    precision: 0,
    warningThreshold: 80,
    criticalThreshold: 95,
    resetCycle: 'monthly',
    resetHint: '一键直达',
    consoleUrl: 'https://labs.google.com/pomelli/about/',
    enabled: true,
    notifyDesktop: false,
    notifyBadge: false,
    notifyBanner: false,
    weeklyUsage: [0, 0, 0, 0, 0, 0, 0],
    notes: '丢网址一键生成品牌宣发图与短视频，附彩蛋 Stax。',
  },
  {
    id: 'flow',
    name: 'Google Flow',
    shortName: 'Flow',
    category: 'cloud_api',
    quotaLabel: '自然语言做视频、改片与串分镜（含原 Whisk）',
    balanceMode: 'official',
    hasRealBalance: false,
    balanceSource: 'unfetched',
    balanceUpdatedAt: null,
    used: 0,
    limit: 1000,
    unit: '积分',
    step: 50,
    precision: 0,
    warningThreshold: 75,
    criticalThreshold: 90,
    resetCycle: 'monthly',
    resetHint: '每月 1 日',
    consoleUrl: 'https://labs.google/fx/tools/flow',
    enabled: true,
    notifyDesktop: true,
    notifyBadge: true,
    notifyBanner: true,
    weeklyUsage: [0, 0, 0, 0, 0, 0, 0],
    notes: '打开 Flow 页面后读取 AI Credits 剩余点数；未读取到时不画进度条。',
  },
  {
    id: 'flowmusic',
    name: 'Flow Music',
    shortName: 'Flow Music',
    category: 'cloud_api',
    quotaLabel: '搭载 Lyria 4 的自然语言配乐与分轨修改',
    balanceMode: 'quick_link',
    hasRealBalance: false,
    balanceSource: 'unfetched',
    balanceUpdatedAt: null,
    used: 0,
    limit: 60,
    unit: '首',
    step: 1,
    precision: 0,
    warningThreshold: 80,
    criticalThreshold: 95,
    resetCycle: 'monthly',
    resetHint: '一键直达',
    consoleUrl: 'https://www.flowmusic.app',
    enabled: true,
    notifyDesktop: false,
    notifyBadge: false,
    notifyBanner: false,
    weeklyUsage: [0, 0, 0, 0, 0, 0, 0],
    notes: '搭载 Lyria 4 的自然语言配乐生成与分轨精修工具。',
  },
];

export const DEFAULT_ALERT_LOGS: AlertLogEntry[] = [
  {
    id: 'log-1',
    productId: 'colab',
    productName: 'Google Colab',
    level: 'warning',
    message: 'GPU 算力单元已用 85.5%，请记得检查并断开空闲显卡连接',
    timestamp: '今天 21:40',
  },
  {
    id: 'log-2',
    productId: 'ai-studio',
    productName: 'Google AI Studio',
    level: 'info',
    message: '请确认是否已在支出设置中配置每月额度上限',
    timestamp: '今天 19:20',
  },
];

export function getQuotaPercent(product: ProductQuota): number {
  if (product.limit <= 0) return 0;
  return Math.min(999, Math.round((product.used / product.limit) * 1000) / 10);
}

export function getQuotaStatus(product: ProductQuota): QuotaStatus {
  const pct = getQuotaPercent(product);
  if (pct >= product.criticalThreshold) return 'critical';
  if (pct >= product.warningThreshold) return 'warning';
  return 'normal';
}

export function getStatusLabel(status: QuotaStatus): string {
  if (status === 'critical') return '超限预警';
  if (status === 'warning') return '接近上限';
  return '正常';
}

export function formatNumber(value: number, precision = 0): string {
  return value.toLocaleString('zh-CN', {
    minimumFractionDigits: precision,
    maximumFractionDigits: precision,
  });
}

export function formatTimestamp(date = new Date()): string {
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `今天 ${hours}:${minutes}`;
}

export function getDefaultState(): WorkspaceState {
  return {
    products: DEFAULT_PRODUCTS,
    settings: DEFAULT_SETTINGS,
    usageStats: DEFAULT_USAGE_STATS,
    profile: DEFAULT_PROFILE,
    recommendations: [],
    recommendationsUpdatedAt: null,
    alertLogs: DEFAULT_ALERT_LOGS,
    lastUpdated: new Date().toISOString(),
  };
}

export function loadWorkspaceState(): WorkspaceState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return getDefaultState();
    const parsed = JSON.parse(raw) as Partial<WorkspaceState>;
    if (!Array.isArray(parsed.products) || parsed.products.length === 0) {
      return getDefaultState();
    }
    const defaultsById = new Map(DEFAULT_PRODUCTS.map((p) => [p.id, p]));
    return {
      products: parsed.products.map((p) => {
        const def = defaultsById.get(p.id);
        return def ? { ...def, ...p } : p;
      }),
      settings: { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) },
      usageStats: { ...DEFAULT_USAGE_STATS, ...(parsed.usageStats ?? {}) },
      profile: { ...DEFAULT_PROFILE, ...(parsed.profile ?? {}) },
      recommendations: Array.isArray(parsed.recommendations) ? parsed.recommendations : [],
      recommendationsUpdatedAt: parsed.recommendationsUpdatedAt ?? null,
      alertLogs: Array.isArray(parsed.alertLogs) ? parsed.alertLogs : DEFAULT_ALERT_LOGS,
      lastUpdated: parsed.lastUpdated ?? new Date().toISOString(),
    };
  } catch {
    return getDefaultState();
  }
}

export function saveWorkspaceState(state: WorkspaceState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}
