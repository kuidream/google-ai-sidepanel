export type ProductCategory = 'ai_dev' | 'storage_office' | 'cloud_api';

export type ResetCycle = 'daily' | 'monthly' | 'cumulative';

export type QuotaStatus = 'normal' | 'warning' | 'critical';

export type GoogleOnePlanId = 'free_15' | 'basic_100' | 'standard_200' | 'ai_pro_2000';

export type BalanceMode = 'official' | 'local_counter' | 'quick_link';

export type BalanceSource = 'official' | 'manual' | 'unfetched';

export interface ProductQuota {
  id: string;
  name: string;
  shortName: string;
  category: ProductCategory;
  quotaLabel: string;
  balanceMode: BalanceMode;
  hasRealBalance: boolean;
  balanceSource: BalanceSource;
  balanceUpdatedAt: string | null;
  used: number;
  limit: number;
  unit: string;
  step: number;
  precision: number;
  warningThreshold: number; // percent 1-99
  criticalThreshold: number; // percent 2-100
  resetCycle: ResetCycle;
  resetHint: string;
  consoleUrl: string;
  billingUrl?: string;
  enabled: boolean;
  notifyDesktop: boolean;
  notifyBadge: boolean;
  notifyBanner: boolean;
  weeklyUsage: number[]; // last 7 days percent or normalized consumption
  notes: string;
}

export interface AlertLogEntry {
  id: string;
  productId: string;
  productName: string;
  level: 'warning' | 'critical' | 'reset' | 'info';
  message: string;
  timestamp: string;
}

export interface ExtensionSettings {
  checkIntervalMinutes: number;
  quietHoursEnabled: boolean;
  quietStart: string;
  quietEnd: string;
  defaultWarningThreshold: number;
  defaultCriticalThreshold: number;
  badgeMode: 'alert_count' | 'max_percent' | 'off';
  popupTheme: 'light' | 'dark';
  autoResetEnabled: boolean;
  googleOnePlan: GoogleOnePlanId;
  aiStudioSpendCapSet: boolean;
  aiStudioLastSpendCheck: string | null;
  colabSessionActive: boolean;
  colabOpenSince: string | null;
  colabIdleAlertMinutes: number;
  notebookLearningThreshold: number; // remaining % threshold to trigger learning reminder
  notebookLearningGoal: string;
}

export interface ProductUsageStat {
  minutesToday: number;
  visitsToday: number;
  lastVisitedAt: string | null;
}

export interface UserProfile {
  completed: boolean;
  goals: string[]; // 学习进阶, 工作提效, 日常生活, 副业赚钱, 开发做产品, 内容创作
  role: string; // 学生/自学, 职场打工人, 独立开发者, 自由职业/创作者, 管理者/创业者
  weeklyTime: string; // <2h, 2-5h, 5-15h, 15h+
  currentFocus: string;
  recommendIntervalHours: number; // 0 = manual only, 2, 4, 24
  personaSummary: string;
  updatedAt: string | null;
}

export interface TaskRecommendation {
  toolId: string;
  title: string;
  reason: string;
  actionText: string;
  estimatedMinutes: number;
}

export interface WorkspaceState {
  products: ProductQuota[];
  settings: ExtensionSettings;
  usageStats: Record<string, ProductUsageStat>;
  profile: UserProfile;
  recommendations: TaskRecommendation[];
  recommendationsUpdatedAt: string | null;
  alertLogs: AlertLogEntry[];
  lastUpdated: string;
}

export type ActiveTab = 'overview' | 'preview' | 'alerts' | 'export';
