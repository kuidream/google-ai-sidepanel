export type ProductCategory = 'ai_dev' | 'storage_office' | 'cloud_api';

// 数据采集层级：
// - official_balance: 登录谷歌账号后由内容脚本/后台标签页直读官方真实余额（AI Studio / Colab / Flow）
// - local_counter: 内容脚本监听本机 Chrome 网页真实发送事件累加计数（Gemini / Notebook）
// - activity_entry: 免费或桌面端工具，基于 Chrome 真实历史记录与标签页活跃时长统计
export type BalanceMode = 'official_balance' | 'local_counter' | 'activity_entry';

export type SyncStatus =
  | 'never'
  | 'syncing'
  | 'synced'
  | 'login_required'
  | 'not_found'
  | 'error';

export type QuotaStatus = 'normal' | 'warning' | 'critical';

export interface RateLimitRow {
  model: string;
  metric: string;
  used: string;
  limit: string;
}

export interface OfficialSnapshot {
  status: SyncStatus;
  summaryText: string;
  used: number | null;
  limit: number | null;
  remaining: number | null;
  unit: string;
  currency: string | null;
  // AI Studio 专属：严格区分「用户设定的支出上限」与「官方赠金/API 配额」
  spendCap?: number | null;
  spendCapSet?: boolean | null;
  claimableCredits?: boolean;
  apiTier?: string | null;
  rateLimitSummary?: string | null;
  rateLimitItems?: RateLimitRow[];
  // NotebookLM 专属：Settings > Usage 计算配额与来源上限
  usagePercent?: number | null;
  sourcesSummary?: string | null;
  notebooksCount?: number | null;
  resetAt?: string | null;
  // Colab 专属
  accelerator?: string | null;
  runtimeConnected?: boolean;
  ramText?: string | null;
  refreshHint?: string | null;
  rawSnippet: string | null;
  sourceUrl: string | null;
  syncedAt: string | null;
  errorMessage?: string | null;
}

export interface ProductCatalogItem {
  id: string;
  name: string;
  shortName: string;
  category: ProductCategory;
  tagline: string;
  balanceMode: BalanceMode;
  consoleUrl: string;
  billingUrl?: string;
  syncUrls?: string[];
  domainPatterns: string[];
  defaultUnit: string;
  precision: number;
  resetHint: string;
  notes: string;
}

export interface ProductRuntimeState {
  id: string;
  enabled: boolean;
  official: OfficialSnapshot;
  localPromptsToday: number;
  localPromptsInCycle: number;
  localCycleStartedAt: string | null;
  localCurrentConversationTurns: number;
  localCurrentConversationKey: string | null;
  detectedModelLabel: string | null;
  personalDailyTarget: number | null;
  manualCycleExhausted: boolean;
  warningThreshold: number;
  criticalThreshold: number;
  notifyDesktop: boolean;
}

export interface ProductUsageStat {
  minutesToday: number;
  visitsToday: number;
  visitsLast7Days: number;
  lastVisitedAt: string | null;
}

export interface GoogleOneSnapshot {
  status: SyncStatus;
  planName: string | null;
  usedGb: number | null;
  limitGb: number | null;
  summaryText: string | null;
  rawSnippet: string | null;
  syncedAt: string | null;
  errorMessage?: string | null;
}

export interface GoogleAccountState {
  email: string | null;
  source: 'chrome_identity' | 'google_page' | 'unknown';
  signedIn: boolean;
  checkedAt: string | null;
  googleOne: GoogleOneSnapshot;
}

export interface AlertLogEntry {
  id: string;
  productId: string;
  productName: string;
  level: 'warning' | 'critical' | 'info';
  message: string;
  timestamp: string;
  createdAt: string;
}

export interface ExtensionSettings {
  checkIntervalMinutes: number;
  quietHoursEnabled: boolean;
  quietStart: string;
  quietEnd: string;
  badgeMode: 'alert_count' | 'colab_gpu' | 'off';
  theme: 'light' | 'dark';
  aiStudioSpendCapCheckedAt: string | null;
  aiStudioSpendCapManualConfirmed: boolean;
  colabConnectedSince: string | null;
  colabActiveTabId: number | null;
  colabIdleAlertMinutes: number;
  geminiLongChatTurnsThreshold: number;
  notebookLearningGoal: string;
}

export interface GeminiApiConfig {
  apiKey: string;
  model: string;
  availableModels: string[];
  verifiedAt: string | null;
  lastError: string | null;
}

export interface UserProfile {
  completed: boolean;
  goals: string[];
  role: string;
  weeklyTime: string;
  currentFocus: string;
  recommendIntervalHours: number; // 0 = 仅手动, 2, 4, 24
  personaSummary: string;
  updatedAt: string | null;
}

export interface TaskRecommendation {
  id: string;
  toolId: string;
  title: string;
  reason: string;
  actionSteps: string[];
  readyPrompt: string;
  estimatedMinutes: number;
  priority: 'high' | 'medium' | 'low';
  completed?: boolean;
}

export interface SyncProgressState {
  running: boolean;
  currentTarget: string | null;
  completedSteps: number;
  totalSteps: number;
  lastCompletedAt: string | null;
  summary: string | null;
}

export interface WorkspaceState {
  schemaVersion: number;
  account: GoogleAccountState;
  productStates: Record<string, ProductRuntimeState>;
  usageStats: Record<string, ProductUsageStat>;
  settings: ExtensionSettings;
  profile: UserProfile;
  geminiApi: GeminiApiConfig;
  recommendations: TaskRecommendation[];
  recommendationsUpdatedAt: string | null;
  recommendationsModelUsed: string | null;
  recommendationsError: string | null;
  alertLogs: AlertLogEntry[];
  syncProgress: SyncProgressState;
  lastResetDate: string;
  lastUpdated: string;
}

export type SidePanelTab = 'tools' | 'tasks' | 'alerts';
