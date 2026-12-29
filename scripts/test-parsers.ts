import assert from 'node:assert/strict';
import {
  detectLoginRequired,
  extractGeminiModelLabel,
  extractGoogleEmailFromText,
  parseAiStudioPage,
  parseColabPage,
  parseFlowPage,
  parseGoogleOneStoragePage,
  parseNotebookLmPage,
} from '../src/extension/parsers.ts';

// 1. 谷歌账号邮箱解析
assert.equal(
  extractGoogleEmailFromText(['Google 账号：Kuidr (kuidr.dev@gmail.com)']),
  'kuidr.dev@gmail.com'
);
assert.equal(
  extractGoogleEmailFromText(['Google Account: Alex (alex@example.com)']),
  'alex@example.com'
);

// 2. 登录重定向识别
assert.equal(
  detectLoginRequired('https://accounts.google.com/v3/signin/identifier', 'Sign in'),
  true
);
assert.equal(
  detectLoginRequired('https://aistudio.google.com/billing', 'Billing Credits remaining $40.00'),
  false
);

// 3. AI Studio 多币种与赠金/上限解析
const aiBilling = parseAiStudioPage(
  'Billing Promotional credits remaining $40.00 Claim credits Prepaid balance $5.00',
  'https://aistudio.google.com/billing'
);
assert.ok(aiBilling);
assert.equal(aiBilling.status, 'synced');
assert.equal(aiBilling.remaining, 40);
assert.equal(aiBilling.currency, 'USD');
assert.equal(aiBilling.claimableCredits, true);

const aiSpend = parseAiStudioPage(
  'Spend HK$12.50 / HK$80.00 Monthly spend cap HK$80.00',
  'https://aistudio.google.com/spend'
);
assert.ok(aiSpend);
assert.equal(aiSpend.used, 12.5);
assert.equal(aiSpend.spendCap, 80);
assert.equal(aiSpend.currency, 'HKD');
assert.equal(aiSpend.spendCapSet, true);

const aiRateLimit = parseAiStudioPage(
  'Rate limits Paid Tier 1 Model RPM TPM RPD gemini-4-neon 3 / 300 18K / 1M 42 / 1,000 gemini-4-carbon 1 / 150 5K / 1M 8 / 250',
  'https://aistudio.google.com/rate-limit'
);
assert.ok(aiRateLimit);
assert.equal(aiRateLimit.status, 'synced');
assert.equal(aiRateLimit.apiTier, 'Tier 1');
assert.ok(aiRateLimit.rateLimitItems && aiRateLimit.rateLimitItems.length >= 2);
assert.equal(aiRateLimit.rateLimitItems[0].model, 'gemini-4-neon');
assert.equal(aiRateLimit.rateLimitItems[0].used, '42');
assert.equal(aiRateLimit.rateLimitItems[0].limit, '1,000');

// 3b. NotebookLM Settings > Usage 计算配额 + 重置时间 + 来源数解析
const nbUsage = parseNotebookLmPage(
  'NotebookLM Pro Settings Usage 78% remaining Resets in 3 hours 20 minutes 24 / 300 sources',
  [],
  'https://notebooklm.google.com/notebook/abc'
);
assert.ok(nbUsage);
assert.equal(nbUsage.status, 'synced');
assert.equal(nbUsage.remaining, 78);
assert.equal(nbUsage.used, 22);
assert.equal(nbUsage.apiTier, 'Notebook Pro');
assert.equal(nbUsage.sourcesSummary, '24 / 300 来源');
assert.ok(nbUsage.refreshHint?.includes('3 hours 20 minutes'));
assert.ok(nbUsage.resetAt);

const nbMeter = parseNotebookLmPage(
  'Settings Usage 3 小时 10 分钟后重置',
  [{ valueNow: 35, valueMax: 100, valueText: '35%', ariaLabel: 'Usage quota' }],
  'https://notebooklm.google.com/'
);
assert.ok(nbMeter);
assert.equal(nbMeter.used, 35);
assert.equal(nbMeter.remaining, 65);
assert.ok(nbMeter.resetAt);

// 4. Colab Shadow DOM 运行态与算力单位解析
const colabLive = parseColabPage(
  'Resources Available compute units: 195.42 Python 3 Google Compute Engine backend (L4)',
  'RAM 2.1 / 53.0 GB Disk 28.4 / 112.6 GB',
  'L4 GPU Connected',
  'https://colab.research.google.com/drive/123'
);
assert.ok(colabLive);
assert.equal(colabLive.status, 'synced');
assert.equal(colabLive.runtimeConnected, true);
assert.equal(colabLive.accelerator, 'L4');
assert.equal(colabLive.remaining, 195.42);
assert.equal(colabLive.ramText, '2.1 / 53.0 GB');

const colabIdle = parseColabPage(
  'Welcome to Colab 剩余算力单位 180.5',
  'Connect',
  '',
  'https://colab.research.google.com/'
);
assert.ok(colabIdle);
assert.equal(colabIdle.runtimeConnected, false);
assert.equal(colabIdle.remaining, 180.5);

// 5. Google Flow Credits 解析
const flowSingle = parseFlowPage(
  'Profile AI credits: 1,250 Refreshes on Jan 15',
  'https://labs.google/fx/tools/flow'
);
assert.ok(flowSingle);
assert.equal(flowSingle.status, 'synced');
assert.equal(flowSingle.remaining, 1250);
assert.ok(flowSingle.refreshHint?.includes('Jan 15'));

const flowRatio = parseFlowPage(
  '850 / 1,000 AI credits',
  'https://flow.google/'
);
assert.ok(flowRatio);
assert.equal(flowRatio.remaining, 850);
assert.equal(flowRatio.limit, 1000);
assert.equal(flowRatio.used, 150);

// 6. Google One 云盘与订阅档位解析
const gOne = parseGoogleOneStoragePage(
  'Google AI Pro 已使用 18.5 GB，共 2 TB',
  'https://one.google.com/storage'
);
assert.ok(gOne);
assert.equal(gOne.status, 'synced');
assert.equal(gOne.planName, 'Google AI Pro');
assert.equal(gOne.usedGb, 18.5);
assert.equal(gOne.limitGb, 2048);

// 7. Gemini 4 模型识别
assert.equal(extractGeminiModelLabel('Gemini 4 Neon Ask Gemini'), 'Gemini 4 Neon');
assert.equal(extractGeminiModelLabel('Gemini 4 Carbon Deep Reasoning'), 'Gemini 4 Carbon');
assert.equal(extractGeminiModelLabel('Gemini Helium Fast'), 'Gemini Helium');
assert.equal(extractGeminiModelLabel('Gemini 2.5 Pro Ask Gemini'), 'Gemini 2.5 Pro');

console.log('ALL PARSER TESTS PASSED');
