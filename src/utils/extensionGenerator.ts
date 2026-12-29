import JSZip from 'jszip';
import { ExtensionSettings, ProductQuota } from '../types';

export interface GeneratedExtensionFile {
  path: string;
  language: 'json' | 'javascript' | 'html' | 'css' | 'markdown';
  description: string;
  content: string;
}

function generateManifest(): string {
  const manifest = {
    manifest_version: 3,
    name: '站起来蹬',
    version: '1.4.0',
    description: '常驻浏览器右侧的谷歌十款产品中控台：官方余额直读、本地参考计数与全生态一键入口。',
    permissions: ['sidePanel', 'storage', 'alarms', 'notifications', 'tabs', 'idle'],
    content_scripts: [
      {
        matches: [
          'https://aistudio.google.com/*',
          'https://labs.google/fx/tools/flow*',
          'https://flow.google/*',
          'https://colab.research.google.com/*',
        ],
        js: ['content_reader.js'],
        run_at: 'document_idle',
      },
    ],
    side_panel: {
      default_path: 'sidepanel.html',
    },
    action: {
      default_title: '站起来蹬',
      default_icon: {
        '16': 'icons/icon16.png',
        '48': 'icons/icon48.png',
        '128': 'icons/icon128.png',
      },
    },
    background: {
      service_worker: 'background.js',
    },
    options_page: 'options.html',
    icons: {
      '16': 'icons/icon16.png',
      '48': 'icons/icon48.png',
      '128': 'icons/icon128.png',
    },
    homepage_url: 'https://one.google.com/storage',
    minimum_chrome_version: '116',
    content_security_policy: {
      extension_pages: "script-src 'self'; object-src 'self';",
    },
  };
  return JSON.stringify(manifest, null, 2);
}

function generateBackgroundJs(products: ProductQuota[], settings: ExtensionSettings): string {
  const seedProducts = JSON.stringify(products, null, 2);
  const seedSettings = JSON.stringify(settings, null, 2);

  return `const DEFAULT_PRODUCTS = ${seedProducts};

const DEFAULT_SETTINGS = ${seedSettings};

const ALARM_NAME = 'zhan_qi_lai_deng_check';
const MONITOR_ALARM = 'zhan_qi_lai_deng_monitor';
const STORAGE_KEY = 'quota_watch_data';

const PRODUCT_DOMAINS = {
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

let activeSession = { productId: null, startedAt: 0 };
let isUserIdle = false;

function matchProductByUrl(url) {
  if (!url || typeof url !== 'string') return null;
  const lower = url.toLowerCase();
  for (const [id, patterns] of Object.entries(PRODUCT_DOMAINS)) {
    if (patterns.some((p) => lower.includes(p))) return id;
  }
  return null;
}

function emptyUsageMap() {
  const map = {};
  for (const id of Object.keys(PRODUCT_DOMAINS)) {
    map[id] = { minutesToday: 0, visitsToday: 0, lastVisitedAt: null };
  }
  return map;
}

function configureSidePanelBehavior() {
  if (chrome.sidePanel && chrome.sidePanel.setPanelBehavior) {
    chrome.sidePanel
      .setPanelBehavior({ openPanelOnActionClick: true })
      .catch(() => {});
  }
}

configureSidePanelBehavior();

function getPercent(product) {
  if (!product.limit || product.limit <= 0) return 0;
  return Math.round((product.used / product.limit) * 1000) / 10;
}

function getStatus(product) {
  const pct = getPercent(product);
  if (pct >= product.criticalThreshold) return 'critical';
  if (pct >= product.warningThreshold) return 'warning';
  return 'normal';
}

function isQuietHours(settings) {
  if (!settings.quietHoursEnabled) return false;
  const now = new Date();
  const minutes = now.getHours() * 60 + now.getMinutes();
  const [sh, sm] = (settings.quietStart || '23:00').split(':').map(Number);
  const [eh, em] = (settings.quietEnd || '08:00').split(':').map(Number);
  const start = sh * 60 + sm;
  const end = eh * 60 + em;
  if (start <= end) return minutes >= start && minutes < end;
  return minutes >= start || minutes < end;
}

async function getState() {
  const res = await chrome.storage.local.get(STORAGE_KEY);
  if (!res[STORAGE_KEY]) {
    const initial = {
      products: DEFAULT_PRODUCTS,
      settings: DEFAULT_SETTINGS,
      usageStats: emptyUsageMap(),
      lastResetDate: new Date().toISOString().slice(0, 10),
      lastResetMonth: new Date().toISOString().slice(0, 7),
      notifiedMap: {},
      colabNotifiedKey: null,
    };
    await chrome.storage.local.set({ [STORAGE_KEY]: initial });
    return initial;
  }
  const current = res[STORAGE_KEY];
  if (!current.usageStats) current.usageStats = emptyUsageMap();
  return current;
}

async function saveState(state) {
  await chrome.storage.local.set({ [STORAGE_KEY]: state });
}

async function updateBadge(state) {
  const { products, settings } = state;
  if (settings.badgeMode === 'off') {
    await chrome.action.setBadgeText({ text: '' });
    return;
  }

  const enabled = products.filter((p) => p.enabled && p.notifyBadge);
  if (settings.badgeMode === 'max_percent') {
    const maxPct = enabled.reduce((acc, p) => Math.max(acc, getPercent(p)), 0);
    const label = maxPct > 0 ? Math.min(999, Math.round(maxPct)) + '%' : '';
    const color = maxPct >= 95 ? '#EF4444' : maxPct >= 80 ? '#F59E0B' : '#2B82F6';
    await chrome.action.setBadgeText({ text: label });
    await chrome.action.setBadgeBackgroundColor({ color });
    return;
  }

  const warnings = enabled.filter((p) => getStatus(p) !== 'normal');
  const hasCritical = warnings.some((p) => getStatus(p) === 'critical');
  await chrome.action.setBadgeText({ text: warnings.length > 0 ? String(warnings.length) : '' });
  await chrome.action.setBadgeBackgroundColor({
    color: hasCritical ? '#EF4444' : '#F59E0B',
  });
}

async function checkCyclesAndAlerts() {
  const state = await getState();
  const today = new Date().toISOString().slice(0, 10);
  const month = today.slice(0, 7);
  let changed = false;

  if (state.settings.autoResetEnabled) {
    if (state.lastResetDate !== today) {
      state.products = state.products.map((p) =>
        p.resetCycle === 'daily' ? { ...p, used: 0 } : p
      );
      state.usageStats = emptyUsageMap();
      state.lastResetDate = today;
      state.notifiedMap = {};
      changed = true;
    }
    if (state.lastResetMonth !== month) {
      state.products = state.products.map((p) =>
        p.resetCycle === 'monthly' ? { ...p, used: 0 } : p
      );
      state.lastResetMonth = month;
      changed = true;
    }
  }

  const quiet = isQuietHours(state.settings);
  for (const product of state.products) {
    if (!product.enabled || !product.notifyDesktop) continue;
    const status = getStatus(product);
    const pct = getPercent(product);
    const prevLevel = state.notifiedMap[product.id];

    if (status === 'normal' && prevLevel) {
      delete state.notifiedMap[product.id];
      changed = true;
      continue;
    }

    if ((status === 'warning' || status === 'critical') && prevLevel !== status && !quiet) {
      const title =
        status === 'critical'
          ? '站起来蹬 · 超限：' + product.name
          : '站起来蹬 · 预警：' + product.name;
      const message =
        product.quotaLabel + '已使用 ' + pct + '%（' + product.used + ' / ' + product.limit + ' ' + product.unit + '）。';

      chrome.notifications.create(product.id + '_' + status, {
        type: 'basic',
        iconUrl: 'icons/icon128.png',
        title,
        message,
        priority: status === 'critical' ? 2 : 1,
      });

      state.notifiedMap[product.id] = status;
      changed = true;
    }
  }

  if (changed) {
    await saveState(state);
  }
  await updateBadge(state);
}

async function flushActiveSession(nextProductId) {
  const now = Date.now();
  const prev = activeSession;
  activeSession = { productId: nextProductId || null, startedAt: nextProductId ? now : 0 };

  if (!prev.productId || !prev.startedAt) return;
  const elapsedMin = Math.round((now - prev.startedAt) / 60000);
  if (elapsedMin <= 0 && nextProductId === prev.productId) return;

  const state = await getState();
  const stat = state.usageStats[prev.productId] || { minutesToday: 0, visitsToday: 0, lastVisitedAt: null };
  if (elapsedMin > 0) {
    stat.minutesToday += Math.min(elapsedMin, 15);
  }
  stat.lastVisitedAt = new Date(now).toISOString();
  state.usageStats[prev.productId] = stat;
  await saveState(state);
}

async function syncCurrentActiveTab() {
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
        const stat = state.usageStats[matched] || { minutesToday: 0, visitsToday: 0, lastVisitedAt: null };
        stat.visitsToday += 1;
        stat.lastVisitedAt = new Date().toISOString();
        state.usageStats[matched] = stat;
        await saveState(state);
      }
    } else if (matched) {
      await flushActiveSession(matched);
    }
  } catch {
    // Ignore transient tab query errors
  }
}

async function monitorColabTabs() {
  try {
    const tabs = await chrome.tabs.query({});
    const hasColab = tabs.some((t) => matchProductByUrl(t.url) === 'colab');
    const state = await getState();
    let changed = false;

    if (hasColab && !state.settings.colabSessionActive) {
      state.settings.colabSessionActive = true;
      state.settings.colabOpenSince = new Date().toISOString();
      state.colabNotifiedKey = null;
      changed = true;
    } else if (!hasColab && state.settings.colabSessionActive) {
      state.settings.colabSessionActive = false;
      state.settings.colabOpenSince = null;
      state.colabNotifiedKey = null;
      changed = true;
    }

    if (hasColab && state.settings.colabOpenSince) {
      const elapsed = Math.floor((Date.now() - new Date(state.settings.colabOpenSince).getTime()) / 60000);
      const limit = Number(state.settings.colabIdleAlertMinutes) || 30;
      const key = state.settings.colabOpenSince + '_' + limit;
      if (elapsed >= limit && state.colabNotifiedKey !== key && !isQuietHours(state.settings)) {
        chrome.notifications.create('colab_idle_' + Date.now(), {
          type: 'basic',
          iconUrl: 'icons/icon128.png',
          title: '站起来蹬 · Colab 断开提醒',
          message: '检测到 Colab 页面已保持打开 ' + elapsed + ' 分钟，若已跑完请记得断开显卡以免持续扣算力单位。',
          priority: 2,
        });
        state.colabNotifiedKey = key;
        changed = true;
      }
    }

    if (changed) {
      await saveState(state);
    }
  } catch {
    // Ignore tab query errors
  }
}

function ensureAlarms(intervalMinutes) {
  chrome.alarms.create(ALARM_NAME, {
    periodInMinutes: Math.max(1, intervalMinutes || 15),
  });
  chrome.alarms.create(MONITOR_ALARM, { periodInMinutes: 1 });
}

chrome.runtime.onInstalled.addListener(async () => {
  configureSidePanelBehavior();
  const state = await getState();
  ensureAlarms(state.settings.checkIntervalMinutes);
  await monitorColabTabs();
  await updateBadge(state);
});

chrome.runtime.onStartup.addListener(async () => {
  configureSidePanelBehavior();
  const state = await getState();
  ensureAlarms(state.settings.checkIntervalMinutes);
  await monitorColabTabs();
});

chrome.tabs.onActivated.addListener(() => {
  syncCurrentActiveTab();
});

chrome.tabs.onUpdated.addListener((_tabId, changeInfo) => {
  if (changeInfo.url || changeInfo.status === 'complete') {
    syncCurrentActiveTab();
    monitorColabTabs();
  }
});

chrome.tabs.onRemoved.addListener(() => {
  monitorColabTabs();
});

chrome.windows.onFocusChanged.addListener((windowId) => {
  if (windowId === chrome.windows.WINDOW_ID_NONE) {
    flushActiveSession(null);
  } else {
    syncCurrentActiveTab();
  }
});

if (chrome.idle && chrome.idle.onStateChanged) {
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

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM_NAME) {
    checkCyclesAndAlerts();
  } else if (alarm.name === MONITOR_ALARM) {
    syncCurrentActiveTab();
    monitorColabTabs();
  }
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === 'REFRESH_BADGE') {
    checkCyclesAndAlerts().then(() => sendResponse({ ok: true }));
    return true;
  }
  if (message?.type === 'UPDATE_ALARM') {
    ensureAlarms(message.periodInMinutes);
    sendResponse({ ok: true });
    return true;
  }
  if (message?.type === 'OFFICIAL_BALANCE_SYNC' && message.productId) {
    getState().then(async (state) => {
      const target = state.products.find((p) => p.id === message.productId);
      if (!target) {
        sendResponse({ ok: false });
        return;
      }
      if (typeof message.used === 'number' && Number.isFinite(message.used)) {
        target.used = Math.max(0, message.used);
      }
      if (typeof message.limit === 'number' && Number.isFinite(message.limit) && message.limit > 0) {
        target.limit = message.limit;
      }
      target.hasRealBalance = true;
      target.balanceSource = 'official';
      target.balanceUpdatedAt = new Date().toISOString();
      await saveState(state);
      await updateBadge(state);
      sendResponse({ ok: true });
    });
    return true;
  }
});
`;
}

function generateContentReaderJs(): string {
  return `// Passively inspects visible official balance text on AI Studio, Flow, and Colab.
// Sends parsed numbers to background.js only when a plausible value is found.
(function () {
  const host = location.hostname;
  const href = location.href;

  function parseFirstNumber(text) {
    if (!text) return null;
    const match = text.replace(/,/g, '').match(/(\\d+(?:\\.\\d+)?)/);
    return match ? Number(match[1]) : null;
  }

  function tryReadAiStudio() {
    const bodyText = document.body?.innerText || '';
    // Look for explicit spend/credit pattern like "$12.34 / $50" or "Credits remaining $32.10"
    const pairMatch = bodyText.match(/\\$\\s*(\\d+(?:\\.\\d{1,2})?)\\s*(?:\\/|of)\\s*\\$\\s*(\\d+(?:\\.\\d{1,2})?)/i);
    if (pairMatch) {
      return { productId: 'ai-studio', used: Number(pairMatch[1]), limit: Number(pairMatch[2]) };
    }
    const spendMatch = bodyText.match(/(?:spend|spent|本月支出|已用)[\\s:：]*\\$\\s*(\\d+(?:\\.\\d{1,2})?)/i);
    if (spendMatch) {
      return { productId: 'ai-studio', used: Number(spendMatch[1]) };
    }
    return null;
  }

  function tryReadFlow() {
    const bodyText = document.body?.innerText || '';
    const match = bodyText.match(/(\\d[\\d,]*)\\s*(?:AI\\s*)?credits?/i) ||
      bodyText.match(/(?:credits?|积分|点数)[\\s:：]*(\\d[\\d,]*)/i);
    if (match) {
      const remaining = parseFirstNumber(match[1]);
      if (remaining !== null && remaining >= 0 && remaining <= 100000) {
        return { productId: 'flow', used: Math.max(0, 1000 - remaining), limit: 1000 };
      }
    }
    return null;
  }

  function tryReadColab() {
    const bodyText = document.body?.innerText || '';
    const match = bodyText.match(/(\\d+(?:\\.\\d+)?)\\s*compute\\s*units?/i) ||
      bodyText.match(/(?:计算单元|算力单位)[\\s:：]*(\\d+(?:\\.\\d+)?)/i);
    if (match) {
      const remaining = parseFirstNumber(match[1]);
      if (remaining !== null && remaining >= 0 && remaining <= 10000) {
        return { productId: 'colab', used: Math.max(0, 100 - remaining), limit: 100 };
      }
    }
    return null;
  }

  let sentKey = '';
  function scan() {
    let payload = null;
    if (host.includes('aistudio.google.com')) payload = tryReadAiStudio();
    else if (href.includes('labs.google/fx/tools/flow') || host.includes('flow.google')) payload = tryReadFlow();
    else if (host.includes('colab.research.google.com')) payload = tryReadColab();
    if (!payload) return;

    const key = JSON.stringify(payload);
    if (key === sentKey) return;
    sentKey = key;
    chrome.runtime.sendMessage({ type: 'OFFICIAL_BALANCE_SYNC', ...payload }).catch(() => {});
  }

  setTimeout(scan, 2500);
  setInterval(scan, 15000);
})();
`;
}

function generateSidePanelHtml(): string {
  return `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>站起来蹬</title>
    <link rel="stylesheet" href="sidepanel.css" />
  </head>
  <body>
    <header class="header">
      <div class="brand">
        <div class="avatar">蹬</div>
        <h1>站起来蹬</h1>
      </div>
    </header>

    <main id="list" class="list"></main>

    <script src="sidepanel.js"></script>
  </body>
</html>
`;
}

function generateSidePanelCss(): string {
  return `:root {
  --bg: #e7f0f8;
  --surface: rgba(255, 255, 255, 0.95);
  --border: rgba(255, 255, 255, 0.85);
  --text: #1e293b;
  --muted: #64748b;
  --accent: #2b82f6;
  --ok: #16a34a;
  --warn: #d97706;
  --crit: #ef4444;
}

body.dark {
  --bg: #0f172a;
  --surface: rgba(30, 41, 59, 0.92);
  --border: rgba(148, 163, 184, 0.16);
  --text: #f8fafc;
  --muted: #94a3b8;
  --accent: #3b82f6;
}

* { box-sizing: border-box; }

html, body {
  width: 100%;
  height: 100vh;
  margin: 0;
  padding: 0;
  overflow: hidden;
  background: linear-gradient(180deg, #eff5fb 0%, var(--bg) 100%);
  color: var(--text);
  font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif;
}

body.dark {
  background: linear-gradient(180deg, #162234 0%, #0f172a 100%);
}

body {
  display: flex;
  flex-direction: column;
}

.header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 14px 14px 10px;
  flex-shrink: 0;
}

.brand {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.avatar {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  background: linear-gradient(135deg, #2b82f6, #1d4ed8);
  color: #fff;
  font-weight: 700;
  font-size: 13px;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 0 0 2px #fff, 0 3px 10px rgba(37, 99, 235, 0.25);
  flex-shrink: 0;
}

.header h1 {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
}

.summary {
  margin: 0 0 2px;
  font-size: 11px;
  color: var(--muted);
}

.header-actions {
  display: flex;
  gap: 6px;
  flex-shrink: 0;
}

.icon-btn {
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text);
  border-radius: 10px;
  padding: 5px 8px;
  font-size: 11px;
  cursor: pointer;
  box-shadow: 0 2px 6px rgba(15, 23, 42, 0.05);
}

.icon-btn.primary-text {
  color: var(--accent);
}

.list {
  flex: 1;
  overflow-y: auto;
  padding: 4px 12px 12px;
}

.card-shell {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 18px;
  padding: 10px;
  box-shadow: 0 4px 16px rgba(15, 23, 42, 0.05);
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
}

.item {
  border-radius: 12px;
  padding: 10px 6px 8px;
  background: rgba(148, 163, 184, 0.08);
  transition: background 0.15s ease, transform 0.15s ease;
  text-align: center;
}

.item:hover {
  background: rgba(148, 163, 184, 0.16);
}

.modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 100;
  background: rgba(15, 23, 42, 0.3);
  backdrop-filter: blur(4px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 14px;
}

.modal-card {
  width: 100%;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 20px;
  padding: 14px;
  box-shadow: 0 20px 44px rgba(15, 23, 42, 0.24);
}

.modal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.modal-brand {
  display: flex;
  align-items: center;
  gap: 9px;
  min-width: 0;
}

.modal-title {
  font-size: 13px;
  font-weight: 700;
}

.modal-sub {
  font-size: 10px;
  color: var(--muted);
}

.modal-close {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  border: none;
  background: rgba(148, 163, 184, 0.16);
  color: var(--text);
  font-size: 14px;
  line-height: 1;
  cursor: pointer;
}

.modal-metrics {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  margin-top: 12px;
  font-variant-numeric: tabular-nums;
}

.modal-used {
  font-size: 16px;
  font-weight: 700;
}

.modal-limit {
  font-size: 11px;
  color: var(--muted);
}

.item-top {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}

.item.expanded .item-top {
  flex-direction: row;
  justify-content: space-between;
}

.item-left {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  min-width: 0;
  width: 100%;
}

.item.expanded .item-left {
  flex-direction: row;
  width: auto;
}

.prod-icon {
  position: relative;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.08);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  overflow: hidden;
}

.prod-icon img {
  width: 23px;
  height: 23px;
  object-fit: contain;
}

.prod-icon.fullbleed img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.alert-dot {
  position: absolute;
  top: 6px;
  right: 6px;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--warn);
  box-shadow: 0 0 0 2px var(--surface);
}

.alert-dot.critical {
  background: var(--crit);
}

.usage-meta {
  display: flex;
  justify-content: space-between;
  margin-top: 8px;
  font-size: 10px;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}

.guide-section {
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid rgba(148, 163, 184, 0.16);
  font-size: 11px;
  line-height: 1.5;
}

.guide-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.guide-sub {
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px solid rgba(148, 163, 184, 0.12);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.guide-label {
  font-weight: 600;
}

.guide-label.warn { color: var(--warn); }
.guide-label.crit { color: var(--crit); }

.guide-muted {
  color: var(--muted);
  font-size: 10px;
}

.chip-group {
  display: flex;
  gap: 4px;
}

.chip-btn {
  border: none;
  background: transparent;
  color: var(--muted);
  font-size: 10px;
  padding: 2px 6px;
  border-radius: 5px;
  cursor: pointer;
}

.chip-btn.active {
  background: var(--text);
  color: var(--surface);
  font-weight: 600;
}

.name {
  font-size: 11px;
  font-weight: 500;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 100%;
}

.pct {
  font-size: 10px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--muted);
}

.pct.warning { color: var(--warn); }
.pct.critical { color: var(--crit); }

.bar {
  height: 3px;
  margin: 5px 0 0;
  background: rgba(148, 163, 184, 0.24);
  border-radius: 999px;
  overflow: hidden;
}

.bar-fill {
  height: 100%;
  border-radius: 999px;
  background: var(--accent);
}

.bar-fill.warning { background: var(--warn); }
.bar-fill.critical { background: var(--crit); }

.item-controls {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 8px 0 0;
  font-size: 11px;
  color: var(--muted);
}

.step-group {
  display: flex;
  gap: 4px;
}

.mini-btn {
  border: 1px solid rgba(148, 163, 184, 0.3);
  background: transparent;
  color: var(--text);
  border-radius: 6px;
  padding: 2px 6px;
  font-size: 10px;
  cursor: pointer;
}

.open-link {
  color: var(--accent);
  text-decoration: none;
}

.footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  padding: 10px 14px 12px;
  flex-shrink: 0;
}

.foot-btn {
  flex: 1;
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text);
  border-radius: 12px;
  padding: 8px 10px;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  box-shadow: 0 2px 8px rgba(15, 23, 42, 0.04);
}

.foot-btn.primary {
  background: var(--accent);
  border-color: var(--accent);
  color: #fff;
  box-shadow: 0 5px 14px rgba(43, 130, 246, 0.32);
}
`;
}

function generateSidePanelJs(): string {
  return `const STORAGE_KEY = 'quota_watch_data';
const FULL_BLEED_IDS = ['flow', 'flowmusic', 'stitch', 'pomelli'];
let state = null;
let modalId = null;

function getPercent(p) {
  if (!p.limit || p.limit <= 0) return 0;
  return Math.min(999, Math.round((p.used / p.limit) * 1000) / 10);
}

function getStatus(p) {
  const pct = getPercent(p);
  if (pct >= p.criticalThreshold) return 'critical';
  if (pct >= p.warningThreshold) return 'warning';
  return 'normal';
}

function formatNum(value, precision) {
  return Number(value).toLocaleString('zh-CN', {
    minimumFractionDigits: precision || 0,
    maximumFractionDigits: precision || 0,
  });
}

function formatMinutes(minutes) {
  if (!minutes || minutes <= 0) return '0 分钟';
  if (minutes < 60) return minutes + ' 分钟';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m > 0 ? h + ' 小时 ' + m + ' 分' : h + ' 小时';
}

function formatCheckTime(iso) {
  if (!iso) return '尚未核对';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '尚未核对';
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return (d.getMonth() + 1) + '-' + d.getDate() + ' ' + hh + ':' + min;
}

async function loadState() {
  const res = await chrome.storage.local.get(STORAGE_KEY);
  state = res[STORAGE_KEY];
  document.body.classList.toggle('dark', state?.settings?.popupTheme === 'dark');
  render();
}

async function saveAndRefresh() {
  await chrome.storage.local.set({ [STORAGE_KEY]: state });
  chrome.runtime.sendMessage({ type: 'REFRESH_BADGE' });
  render();
}

function closeModal() {
  modalId = null;
  const existing = document.getElementById('modalRoot');
  if (existing) existing.remove();
}

function makeIconBox(product) {
  const iconBox = document.createElement('span');
  iconBox.className = 'prod-icon' + (FULL_BLEED_IDS.includes(product.id) ? ' fullbleed' : '');
  const img = document.createElement('img');
  img.src = 'icons/products/' + product.id + '.png';
  img.alt = product.name;
  iconBox.appendChild(img);
  return iconBox;
}

function buildGuideSection(product) {
  const sec = document.createElement('div');
  sec.className = 'guide-section';

  if (product.id === 'ai-studio') {
    const isSet = Boolean(state.settings.aiStudioSpendCapSet);
    const row = document.createElement('div');
    row.className = 'guide-row';
    const left = document.createElement('div');
    const lbl = document.createElement('div');
    lbl.className = 'guide-label' + (isSet ? '' : ' warn');
    lbl.textContent = isSet ? '已设置每月支出上限' : '未设置每月额度上限';
    const meta = document.createElement('div');
    meta.className = 'guide-muted';
    meta.textContent = '上次核对：' + formatCheckTime(state.settings.aiStudioLastSpendCheck);
    left.append(lbl, meta);

    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = 'mini-btn';
    toggleBtn.textContent = isSet ? '重设' : '已设置';
    toggleBtn.addEventListener('click', () => {
      state.settings.aiStudioSpendCapSet = !isSet;
      saveAndRefresh();
    });
    row.append(left, toggleBtn);

    const links = document.createElement('div');
    links.className = 'guide-sub';
    const stampCheck = () => {
      state.settings.aiStudioLastSpendCheck = new Date().toISOString();
      saveAndRefresh();
    };
    const spendLink = document.createElement('a');
    spendLink.className = 'open-link';
    spendLink.href = 'https://aistudio.google.com/spend';
    spendLink.target = '_blank';
    spendLink.rel = 'noopener noreferrer';
    spendLink.textContent = 'AI Studio 支出页';
    spendLink.addEventListener('click', stampCheck);

    const billingLink = document.createElement('a');
    billingLink.className = 'guide-muted';
    billingLink.style.textDecoration = 'none';
    billingLink.href = 'https://console.cloud.google.com/billing';
    billingLink.target = '_blank';
    billingLink.rel = 'noopener noreferrer';
    billingLink.textContent = 'Cloud 账单核对';
    billingLink.addEventListener('click', stampCheck);

    links.append(spendLink, billingLink);
    sec.append(row, links);
    return sec;
  }

  if (product.id === 'colab') {
    const active = Boolean(state.settings.colabSessionActive);
    const elapsed = active && state.settings.colabOpenSince
      ? Math.max(0, Math.floor((Date.now() - new Date(state.settings.colabOpenSince).getTime()) / 60000))
      : 0;
    const threshold = Number(state.settings.colabIdleAlertMinutes) || 30;

    const row = document.createElement('div');
    row.className = 'guide-row';
    const left = document.createElement('div');
    const lbl = document.createElement('div');
    lbl.className = 'guide-label' + (active ? ' crit' : '');
    lbl.textContent = active
      ? (elapsed > 0 ? '已连接 ' + elapsed + ' 分钟' + (elapsed >= threshold ? '，注意断开' : '') : '检测到 Colab 保持打开')
      : '未检测到 Colab 连接';
    left.appendChild(lbl);
    if (active) {
      const lnk = document.createElement('a');
      lnk.className = 'open-link';
      lnk.style.fontSize = '10px';
      lnk.href = 'https://colab.research.google.com';
      lnk.target = '_blank';
      lnk.rel = 'noopener noreferrer';
      lnk.textContent = '去 Colab 断开连接';
      left.appendChild(lnk);
    }

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mini-btn';
    btn.textContent = active ? '已断开' : '恢复';
    btn.addEventListener('click', () => {
      state.settings.colabSessionActive = !active;
      state.settings.colabOpenSince = active ? null : new Date().toISOString();
      saveAndRefresh();
    });
    row.append(left, btn);

    const sub = document.createElement('div');
    sub.className = 'guide-sub';
    const subLbl = document.createElement('span');
    subLbl.className = 'guide-muted';
    subLbl.textContent = '超时提醒';
    const group = document.createElement('div');
    group.className = 'chip-group';
    [15, 30, 60].forEach((mins) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'chip-btn' + (threshold === mins ? ' active' : '');
      chip.textContent = mins + '分';
      chip.addEventListener('click', () => {
        state.settings.colabIdleAlertMinutes = mins;
        saveAndRefresh();
      });
      group.appendChild(chip);
    });
    sub.append(subLbl, group);

    sec.append(row, sub);
    return sec;
  }

  const txt = document.createElement('div');
  txt.className = 'guide-muted';
  txt.textContent = product.notes || '';
  sec.appendChild(txt);
  return sec;
}

function renderModal() {
  const existing = document.getElementById('modalRoot');
  if (existing) existing.remove();
  if (!state || !modalId) return;

  const product = state.products.find((p) => p.id === modalId);
  if (!product) return;
  const status = getStatus(product);
  const pct = getPercent(product);
  const stat = (state.usageStats && state.usageStats[product.id]) || { minutesToday: 0, visitsToday: 0 };

  const backdrop = document.createElement('div');
  backdrop.id = 'modalRoot';
  backdrop.className = 'modal-backdrop';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.addEventListener('click', closeModal);

  const card = document.createElement('div');
  card.className = 'modal-card';
  card.addEventListener('click', (e) => e.stopPropagation());

  const head = document.createElement('div');
  head.className = 'modal-head';
  const brand = document.createElement('div');
  brand.className = 'modal-brand';
  const info = document.createElement('div');
  const title = document.createElement('div');
  title.className = 'modal-title';
  title.textContent = product.name;
  const sub = document.createElement('div');
  sub.className = 'modal-sub';
  sub.textContent = product.quotaLabel;
  info.append(title, sub);
  brand.append(makeIconBox(product), info);

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'modal-close';
  closeBtn.textContent = '×';
  closeBtn.addEventListener('click', closeModal);
  head.append(brand, closeBtn);

  const metrics = document.createElement('div');
  metrics.className = 'modal-metrics';
  const usedEl = document.createElement('span');
  usedEl.className = 'modal-used';
  usedEl.textContent = formatNum(product.used, product.precision);
  const limitEl = document.createElement('span');
  limitEl.className = 'modal-limit';
  limitEl.textContent = ' / ' + formatNum(product.limit, product.precision) + ' ' + product.unit;
  const leftMeta = document.createElement('div');
  leftMeta.append(usedEl, limitEl);
  const pctEl = document.createElement('span');
  pctEl.className = 'pct ' + status;
  pctEl.textContent = pct + '%';
  metrics.append(leftMeta, pctEl);

  const bar = document.createElement('div');
  bar.className = 'bar';
  const fill = document.createElement('div');
  fill.className = 'bar-fill ' + status;
  fill.style.width = Math.min(100, pct) + '%';
  bar.appendChild(fill);

  const controls = document.createElement('div');
  controls.className = 'item-controls';
  const stepGroup = document.createElement('div');
  stepGroup.className = 'step-group';

  const minusBtn = document.createElement('button');
  minusBtn.type = 'button';
  minusBtn.className = 'mini-btn';
  minusBtn.textContent = '-' + product.step;
  minusBtn.addEventListener('click', () => {
    product.used = Math.max(0, Number((product.used - product.step).toFixed(product.precision || 0)));
    saveAndRefresh();
  });

  const plusBtn = document.createElement('button');
  plusBtn.type = 'button';
  plusBtn.className = 'mini-btn';
  plusBtn.textContent = '+' + product.step;
  plusBtn.addEventListener('click', () => {
    product.used = Number((product.used + product.step).toFixed(product.precision || 0));
    saveAndRefresh();
  });

  const resetBtn = document.createElement('button');
  resetBtn.type = 'button';
  resetBtn.className = 'mini-btn';
  resetBtn.textContent = '归零';
  resetBtn.addEventListener('click', () => {
    product.used = 0;
    saveAndRefresh();
  });

  stepGroup.append(minusBtn, plusBtn, resetBtn);

  const openLink = document.createElement('a');
  openLink.className = 'open-link';
  openLink.href = product.consoleUrl;
  openLink.target = '_blank';
  openLink.rel = 'noopener noreferrer';
  openLink.textContent = '打开官网';
  controls.append(stepGroup, openLink);

  const usageMeta = document.createElement('div');
  usageMeta.className = 'usage-meta';
  const uLeft = document.createElement('span');
  uLeft.textContent = (stat.minutesToday > 0 || stat.visitsToday > 0)
    ? '今日 ' + formatMinutes(stat.minutesToday) + ' · 打开 ' + stat.visitsToday + ' 次'
    : '今日暂无访问记录';
  const uRight = document.createElement('span');
  uRight.textContent = '自动监测';
  usageMeta.append(uLeft, uRight);

  card.append(head, metrics, bar, controls, usageMeta, buildGuideSection(product));
  backdrop.appendChild(card);
  document.body.appendChild(backdrop);
}

function render() {
  if (!state) return;
  const listEl = document.getElementById('list');
  const enabled = state.products.filter((p) => p.enabled);

  listEl.replaceChildren();
  const shell = document.createElement('div');
  shell.className = 'card-shell';

  enabled.forEach((product) => {
    const showBar = product.balanceMode === 'local_counter' || (product.balanceMode === 'official' && product.hasRealBalance);
    const status = showBar ? getStatus(product) : 'normal';
    const pct = showBar ? getPercent(product) : 0;
    const needsSpendCap = product.id === 'ai-studio' && !state.settings.aiStudioSpendCapSet;
    const colabActive = product.id === 'colab' && state.settings.colabSessionActive;

    const item = document.createElement('div');
    item.className = 'item';
    item.style.position = 'relative';
    item.style.cursor = 'pointer';
    item.addEventListener('click', () => {
      modalId = product.id;
      renderModal();
    });

    if (status !== 'normal' || needsSpendCap || colabActive) {
      const dot = document.createElement('span');
      dot.className = 'alert-dot' + ((status === 'critical' || colabActive) ? ' critical' : '');
      item.appendChild(dot);
    }

    const top = document.createElement('div');
    top.className = 'item-top';

    const left = document.createElement('div');
    left.className = 'item-left';

    const name = document.createElement('span');
    name.className = 'name';
    name.textContent = product.shortName || product.name;
    left.append(makeIconBox(product), name);

    const pctEl = document.createElement('span');
    pctEl.className = 'pct ' + status;
    pctEl.textContent = product.balanceMode === 'official'
      ? (product.hasRealBalance ? pct + '%' : '待读取')
      : product.balanceMode === 'local_counter'
        ? '今日 ' + formatNum(product.used, 0)
        : '直达';

    top.append(left, pctEl);
    item.appendChild(top);

    if (showBar) {
      const bar = document.createElement('div');
      bar.className = 'bar';
      const fill = document.createElement('div');
      fill.className = 'bar-fill ' + status;
      fill.style.width = Math.min(100, pct) + '%';
      bar.appendChild(fill);
      item.appendChild(bar);
    }

    shell.appendChild(item);
  });

  listEl.appendChild(shell);
  renderModal();
}

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeModal();
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes[STORAGE_KEY]) {
    loadState();
  }
});

loadState();
`;
}

function generateOptionsHtml(): string {
  return `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>站起来蹬 — 设置</title>
    <link rel="stylesheet" href="options.css" />
  </head>
  <body>
    <div class="container">
      <header>
        <h1>站起来蹬 · 设置</h1>
        <p>编辑十款谷歌产品的配额上限、当前用量、提醒阈值与检查周期。</p>
      </header>

      <section class="panel">
        <h2>提醒规则</h2>
        <div class="grid">
          <label>检查间隔（分钟）<input id="intervalInput" type="number" min="1" max="1440" /></label>
          <label>角标模式
            <select id="badgeModeSelect">
              <option value="alert_count">显示预警产品数量</option>
              <option value="max_percent">显示最高使用百分比</option>
              <option value="off">关闭角标</option>
            </select>
          </label>
          <label>免打扰开始<input id="quietStartInput" type="time" /></label>
          <label>免打扰结束<input id="quietEndInput" type="time" /></label>
        </div>
        <div class="toggles">
          <label><input id="quietEnabledInput" type="checkbox" /> 启用夜间免打扰</label>
          <label><input id="autoResetInput" type="checkbox" /> 自动按日/月重置配额</label>
        </div>
      </section>

      <section class="panel">
        <h2>十款谷歌产品配额</h2>
        <div id="productRows" class="rows"></div>
      </section>

      <div class="save-bar">
        <span id="saveMsg"></span>
        <button id="saveBtn" type="button" class="primary-btn">保存全部配置</button>
      </div>
    </div>
    <script src="options.js"></script>
  </body>
</html>
`;
}

function generateOptionsCss(): string {
  return `body { margin: 0; background: #eff5fb; color: #1e293b; font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif; }
.container { max-width: 920px; margin: 0 auto; padding: 32px 24px 64px; }
header h1 { margin: 0 0 6px; font-size: 22px; }
header p { margin: 0 0 24px; color: #64748b; font-size: 14px; }
.panel { background: #fff; border-radius: 16px; padding: 20px; margin-bottom: 18px; box-shadow: 0 2px 10px rgba(15,23,42,0.04); }
.panel h2 { margin: 0 0 16px; font-size: 15px; }
.grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 14px; }
label { display: flex; flex-direction: column; gap: 6px; font-size: 12px; color: #475569; }
input[type="number"], input[type="time"], select { padding: 7px 10px; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 13px; color: #0f172a; }
.toggles { display: flex; flex-wrap: wrap; gap: 20px; margin-top: 16px; }
.toggles label { flex-direction: row; align-items: center; gap: 8px; font-size: 13px; color: #334155; }
.rows { display: flex; flex-direction: column; gap: 12px; }
.row { display: grid; grid-template-columns: 160px repeat(4, 1fr) auto; gap: 10px; align-items: end; padding-bottom: 12px; border-bottom: 1px solid #f1f5f9; }
.row:last-child { border-bottom: none; padding-bottom: 0; }
.row-title strong { display: block; font-size: 13px; }
.row-title span { font-size: 11px; color: #64748b; }
.save-bar { display: flex; justify-content: flex-end; align-items: center; gap: 16px; }
#saveMsg { font-size: 13px; color: #16a34a; }
.primary-btn { background: #2b82f6; color: #fff; border: none; border-radius: 10px; padding: 10px 20px; font-size: 14px; font-weight: 600; cursor: pointer; }
`;
}

function generateOptionsJs(): string {
  return `const STORAGE_KEY = 'quota_watch_data';
let state = null;

async function init() {
  const res = await chrome.storage.local.get(STORAGE_KEY);
  state = res[STORAGE_KEY];
  if (!state) return;

  document.getElementById('intervalInput').value = state.settings.checkIntervalMinutes;
  document.getElementById('badgeModeSelect').value = state.settings.badgeMode;
  document.getElementById('quietStartInput').value = state.settings.quietStart;
  document.getElementById('quietEndInput').value = state.settings.quietEnd;
  document.getElementById('quietEnabledInput').checked = state.settings.quietHoursEnabled;
  document.getElementById('autoResetInput').checked = state.settings.autoResetEnabled;

  const container = document.getElementById('productRows');
  container.replaceChildren();

  state.products.forEach((product, idx) => {
    const row = document.createElement('div');
    row.className = 'row';

    const title = document.createElement('div');
    title.className = 'row-title';
    const strong = document.createElement('strong');
    strong.textContent = product.name;
    const desc = document.createElement('span');
    desc.textContent = product.quotaLabel + '（' + product.unit + '）';
    title.append(strong, desc);

    const makeInput = (labelText, field, value, step, min, max) => {
      const lbl = document.createElement('label');
      lbl.textContent = labelText;
      const inp = document.createElement('input');
      inp.type = 'number';
      if (step !== undefined) inp.step = String(step);
      if (min !== undefined) inp.min = String(min);
      if (max !== undefined) inp.max = String(max);
      inp.value = value;
      inp.dataset.idx = idx;
      inp.dataset.field = field;
      lbl.appendChild(inp);
      return lbl;
    };

    const notifyLabel = document.createElement('label');
    notifyLabel.textContent = '通知';
    const notifyInput = document.createElement('input');
    notifyInput.type = 'checkbox';
    notifyInput.checked = product.notifyDesktop;
    notifyInput.dataset.idx = idx;
    notifyInput.dataset.field = 'notifyDesktop';
    notifyLabel.appendChild(notifyInput);

    row.append(
      title,
      makeInput('当前已用', 'used', product.used, product.step, 0),
      makeInput('总额度上限', 'limit', product.limit, product.step, 0.1),
      makeInput('预警 (%)', 'warningThreshold', product.warningThreshold, 1, 1, 99),
      makeInput('超限 (%)', 'criticalThreshold', product.criticalThreshold, 1, 2, 100),
      notifyLabel
    );
    container.appendChild(row);
  });
}

document.getElementById('saveBtn').addEventListener('click', async () => {
  if (!state) return;
  state.settings.checkIntervalMinutes = Number(document.getElementById('intervalInput').value) || 15;
  state.settings.badgeMode = document.getElementById('badgeModeSelect').value;
  state.settings.quietStart = document.getElementById('quietStartInput').value;
  state.settings.quietEnd = document.getElementById('quietEndInput').value;
  state.settings.quietHoursEnabled = document.getElementById('quietEnabledInput').checked;
  state.settings.autoResetEnabled = document.getElementById('autoResetInput').checked;

  document.querySelectorAll('[data-idx][data-field]').forEach((el) => {
    const idx = Number(el.dataset.idx);
    const field = el.dataset.field;
    if (el.type === 'checkbox') {
      state.products[idx][field] = el.checked;
    } else {
      state.products[idx][field] = Number(el.value) || 0;
    }
  });

  await chrome.storage.local.set({ [STORAGE_KEY]: state });
  chrome.runtime.sendMessage({ type: 'UPDATE_ALARM', periodInMinutes: state.settings.checkIntervalMinutes });
  chrome.runtime.sendMessage({ type: 'REFRESH_BADGE' });

  const msg = document.getElementById('saveMsg');
  msg.textContent = '已保存并实时同步到右侧侧边栏';
  setTimeout(() => { msg.textContent = ''; }, 2500);
});

init();
`;
}

function generateReadme(products: ProductQuota[]): string {
  const lines = products.map(
    (p, idx) => `${idx + 1}. **${p.name}** — ${p.quotaLabel}（${p.used} / ${p.limit} ${p.unit}）`
  );
  return `# 站起来蹬（Chrome 右侧侧边栏插件）

使用 Chrome 官方 **Side Panel API（Manifest V3）** 构建（需 Chrome 116+），内置十款谷歌产品的真实官方图标、配额监控与预警提醒。

## 安装方式

1. 解压本 ZIP 压缩包到固定目录。
2. Chrome 地址栏打开 \`chrome://extensions\`，开启右上角 **开发者模式**。
3. 点击 **加载已解压的扩展程序**，选择解压后的文件夹。
4. 将「站起来蹬」固定到工具栏，点击图标即可在**浏览器右侧**展开侧边栏。

## 自动监测与账单核对

- **标签页活跃时长监测（tabs / idle 权限）**：自动统计 10 款谷歌产品今日活跃分钟数与打开次数，并按日自动归零。
- **Colab 断开显卡提醒**：后台自动检测打开的 Colab 标签页，持续超过设定时长（默认 30 分钟，可切换 15 / 30 / 60 分钟）推送桌面提醒。
- **AI Studio 账单核对**：提供直达 AI Studio 支出页与 Google Cloud 账单核对页的快捷入口，点击自动记录上次核对时间。

## 内置监控产品

${lines.join('\n')}
`;
}

export function buildExtensionFiles(
  products: ProductQuota[],
  settings: ExtensionSettings
): GeneratedExtensionFile[] {
  return [
    { path: 'manifest.json', language: 'json', description: '清单文件', content: generateManifest() },
    { path: 'background.js', language: 'javascript', description: '后台脚本', content: generateBackgroundJs(products, settings) },
    { path: 'content_reader.js', language: 'javascript', description: '官方余额直读脚本', content: generateContentReaderJs() },
    { path: 'sidepanel.html', language: 'html', description: '侧边栏页面', content: generateSidePanelHtml() },
    { path: 'sidepanel.css', language: 'css', description: '侧边栏样式', content: generateSidePanelCss() },
    { path: 'sidepanel.js', language: 'javascript', description: '侧边栏逻辑', content: generateSidePanelJs() },
    { path: 'options.html', language: 'html', description: '设置页', content: generateOptionsHtml() },
    { path: 'options.css', language: 'css', description: '设置页样式', content: generateOptionsCss() },
    { path: 'options.js', language: 'javascript', description: '设置页逻辑', content: generateOptionsJs() },
    { path: 'README.md', language: 'markdown', description: '安装说明', content: generateReadme(products) },
  ];
}

function renderExtensionIconBlob(size: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      resolve(null);
      return;
    }

    ctx.fillStyle = '#2B82F6';
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `bold ${Math.round(size * 0.56)}px "PingFang SC", "Microsoft YaHei", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('蹬', size / 2, size / 2 + size * 0.04);

    canvas.toBlob((blob) => resolve(blob), 'image/png');
  });
}

export async function downloadExtensionZip(
  products: ProductQuota[],
  settings: ExtensionSettings
): Promise<void> {
  const zip = new JSZip();
  const files = buildExtensionFiles(products, settings);
  files.forEach((file) => zip.file(file.path, file.content));

  // Generate extension toolbar icons (站起来蹬)
  for (const size of [16, 48, 128]) {
    const blob = await renderExtensionIconBlob(size);
    if (blob) {
      zip.file(`icons/icon${size}.png`, blob);
    }
  }

  // Bundle all 10 real official Google product PNG icons into the ZIP
  await Promise.all(
    products.map(async (product) => {
      try {
        const res = await fetch(`/icons/products/${product.id}.png`);
        if (res.ok) {
          const blob = await res.blob();
          zip.file(`icons/products/${product.id}.png`, blob);
        }
      } catch {
        // Ignore single icon fetch failure gracefully
      }
    })
  );

  const content = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(content);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'zhan-qi-lai-deng-sidepanel-mv3.zip';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
