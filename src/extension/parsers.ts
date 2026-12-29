import type { GoogleOneSnapshot, OfficialSnapshot, RateLimitRow } from '../types';

/**
 * 纯文本/DOM 解析工具集。
 * 统一抽离为纯函数，便于在内容脚本运行的同时直接做单元测试验证各种真实页面文案。
 */

const CURRENCY_TOKEN = '(?:US\\$|HK\\$|NT\\$|CN¥|JP¥|CA\\$|AU\\$|\\$|€|£|¥)';

export interface MeterInfo {
  valueNow: number | null;
  valueMax: number | null;
  valueText: string;
  ariaLabel: string;
}

function normalizeCurrency(raw: string): string {
  const token = raw.trim().toUpperCase();
  if (token === '$' || token === 'US$') return 'USD';
  if (token === 'HK$') return 'HKD';
  if (token === 'NT$') return 'TWD';
  if (token === 'CN¥' || token === '¥') return 'CNY';
  if (token === 'JP¥') return 'JPY';
  if (token === '€') return 'EUR';
  if (token === '£') return 'GBP';
  return token;
}

export function currencySymbol(code: string | null | undefined): string {
  switch (code) {
    case 'USD':
      return '$';
    case 'HKD':
      return 'HK$';
    case 'TWD':
      return 'NT$';
    case 'CNY':
      return '¥';
    case 'JPY':
      return 'JP¥';
    case 'EUR':
      return '€';
    case 'GBP':
      return '£';
    default:
      return code ? `${code} ` : '$';
  }
}

function parseLocalizedNumber(text: string): number | null {
  const cleaned = text.replace(/,/g, '').trim();
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

export function detectLoginRequired(url: string, deepText: string): boolean {
  const lowerUrl = url.toLowerCase();
  if (
    lowerUrl.includes('accounts.google.com/v3/signin') ||
    lowerUrl.includes('accounts.google.com/servicelogin') ||
    lowerUrl.includes('accounts.google.com/signin')
  ) {
    return true;
  }
  const head = deepText.slice(0, 1200);
  if (
    /\bSign in with Google\b/i.test(head) &&
    !/\b(Billing|Spend|Credits|Compute units|Storage|Rate limits|Notebooks)\b/i.test(head)
  ) {
    return true;
  }
  return false;
}

export function extractGoogleEmailFromText(ariaTexts: string[]): string | null {
  const emailRegex = /([a-zA-Z0-9._%+-]+@(?:gmail\.com|googlemail\.com|[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}))/i;
  for (const label of ariaTexts) {
    if (!label) continue;
    if (/google\s*(account|账号|帳戶|帳號)/i.test(label) || label.includes('@')) {
      const m = label.match(emailRegex);
      if (m) return m[1].toLowerCase();
    }
  }
  return null;
}

/**
 * 解析 AI Studio 全量页面：
 * - /billing：官方赠金余额、预付余额、可领取赠金提醒
 * - /rate-limit & /usage：项目档位（Free / Tier 1 / Tier 2 / Tier 3）与每模型 RPD/RPM/TPM 用量
 * - /spend：本月已支出与用户设定的月度支出上限（严格与官方赠金余额区分）
 */
export function parseAiStudioPage(
  deepText: string,
  url: string
): Partial<OfficialSnapshot> | null {
  const now = new Date().toISOString();
  if (detectLoginRequired(url, deepText)) {
    return {
      status: 'login_required',
      summaryText: '请先登录谷歌账号',
      sourceUrl: url,
      syncedAt: now,
    };
  }

  const lowerUrl = url.toLowerCase();
  const isRateLimitOrUsagePage =
    lowerUrl.includes('/rate-limit') || lowerUrl.includes('/usage');
  const isSpendPage = lowerUrl.includes('/spend');

  const compact = deepText.replace(/\s+/g, ' ');
  const claimableCredits = /(?:claim\s+(?:monthly\s+)?credits?|领取(?:每月)?赠金|領取抵用金|领取抵用金)/i.test(compact);

  // 1. 识别 API 项目档位（Free / Tier 1 / Tier 2 / Tier 3）
  let apiTier: string | null = null;
  const tierMatch = compact.match(/\b((?:Paid\s+)?Tier\s*[123]|Free\s+tier|免费档|免费版|付费\s*Tier\s*[123])\b/i);
  if (tierMatch) {
    const rawTier = tierMatch[1].trim();
    if (/free|免费/i.test(rawTier)) apiTier = 'Free Tier';
    else {
      const num = rawTier.match(/[123]/);
      apiTier = num ? `Tier ${num[0]}` : rawTier;
    }
  }

  // 2. 在 /rate-limit 或 /usage 页提取模型 RPD/RPM 配额行（如 "gemini-4-neon 2 / 300 12K / 1M 45 / 1,000"）
  const rateLimitItems: RateLimitRow[] = [];
  if (isRateLimitOrUsagePage || /\b(?:RPD|RPM|TPM|Requests\s+per\s+day)\b/i.test(compact)) {
    const modelRowRegex =
      /\b(gemini-[a-z0-9.-]+)\b[^a-zA-Z0-9]{1,24}(?:[^\n]{0,120}?)(\d[\d,.]*[KMB]?)\s*\/\s*(\d[\d,.]*[KMB]?|Unlimited|∞)(?:\s+(\d[\d,.]*[KMB]?)\s*\/\s*(\d[\d,.]*[KMB]?|Unlimited|∞))?(?:\s+(\d[\d,.]*[KMB]?)\s*\/\s*(\d[\d,.]*[KMB]?|Unlimited|∞))?/gi;
    const seenModels = new Set<string>();
    let rowMatch: RegExpExecArray | null;
    while ((rowMatch = modelRowRegex.exec(compact)) !== null && rateLimitItems.length < 5) {
      const modelName = rowMatch[1].toLowerCase();
      if (seenModels.has(modelName)) continue;
      seenModels.add(modelName);
      // 表格列顺序通常为 RPM、TPM、RPD；若有 3 组 ratio，第 3 组为 RPD，否则取最后一组
      if (rowMatch[6] && rowMatch[7]) {
        rateLimitItems.push({
          model: modelName,
          metric: 'RPD',
          used: rowMatch[6],
          limit: rowMatch[7],
        });
      } else if (rowMatch[4] && rowMatch[5]) {
        rateLimitItems.push({
          model: modelName,
          metric: '配额',
          used: rowMatch[4],
          limit: rowMatch[5],
        });
      } else if (rowMatch[2] && rowMatch[3]) {
        rateLimitItems.push({
          model: modelName,
          metric: 'RPM/RPD',
          used: rowMatch[2],
          limit: rowMatch[3],
        });
      }
    }
  }

  // 3. 匹配官方赠金 / 预付余额（/billing 页面核心指标）
  const creditRegexes = [
    new RegExp(
      `(?:promotional\\s+credits?|developer\\s+credits?|monthly\\s+credits?|credits?\\s+remaining|remaining\\s+credits?|available\\s+credits?|total\\s+credits?|credit\\s+balance|prepaid\\s+balance|prepay\\s+balance|available\\s+balance|赠金余额|剩余赠金|可用赠金|抵用金余额|预付余额|账户余额)[^\\d$€£¥]{0,36}(${CURRENCY_TOKEN})\\s*(\\d[\\d,]*(?:\\.\\d{1,2})?)`,
      'i'
    ),
    new RegExp(
      `(${CURRENCY_TOKEN})\\s*(\\d[\\d,]*(?:\\.\\d{1,2})?)\\s*(?:in\\s+)?(?:credits?\\s+remaining|promotional\\s+credits?|available\\s+credits?|prepaid\\s+balance|剩余赠金|赠金可用|可用余额)`,
      'i'
    ),
  ];

  let creditAmount: number | null = null;
  let creditCurrency: string | null = null;
  let creditSnippet: string | null = null;

  for (const re of creditRegexes) {
    const m = compact.match(re);
    if (m) {
      const val = parseLocalizedNumber(m[2]);
      if (val !== null) {
        creditCurrency = normalizeCurrency(m[1]);
        creditAmount = val;
        creditSnippet = m[0].trim().slice(0, 120);
        break;
      }
    }
  }

  // 4. 匹配「本月已支出 / 用户设定的支出上限」（/spend 页面核心指标，绝不混同为官方免费余额）
  const pairRegex = new RegExp(
    `(${CURRENCY_TOKEN})\\s*(\\d[\\d,]*(?:\\.\\d{1,2})?)\\s*(?:\\/|of|共)\\s*(${CURRENCY_TOKEN})?\\s*(\\d[\\d,]*(?:\\.\\d{1,2})?)`,
    'i'
  );
  const pairMatch = compact.match(pairRegex);

  const capValueRegex = new RegExp(
    `(?:monthly\\s+spend\\s+(?:limit|cap)|spend\\s+cap|budget\\s+limit|月度支出上限|每月支出上限|支出上限)[^\\d$€£¥]{0,32}(${CURRENCY_TOKEN})\\s*(\\d[\\d,]*(?:\\.\\d{1,2})?)`,
    'i'
  );
  const capMatch = compact.match(capValueRegex);
  const noCapDetected =
    /(?:no\s+spend\s+cap|set\s+(?:a\s+)?spend\s+cap|未设置.*上限|尚未设置.*上限)/i.test(compact);

  const spendRegex = new RegExp(
    `(?:current\\s+spend|month-to-date\\s+spend|this\\s+month(?:'s)?\\s+spend|total\\s+spend|本月支出|当月支出|当前支出|已支出)[^\\d$€£¥]{0,28}(${CURRENCY_TOKEN})\\s*(\\d[\\d,]*(?:\\.\\d{1,2})?)`,
    'i'
  );
  const spendMatch = compact.match(spendRegex);

  let used: number | null = null;
  let spendCap: number | null = null;
  let currency: string | null = creditCurrency;
  const snippetParts: string[] = [];

  if (pairMatch) {
    used = parseLocalizedNumber(pairMatch[2]);
    spendCap = parseLocalizedNumber(pairMatch[4]);
    currency = currency ?? normalizeCurrency(pairMatch[1]);
    snippetParts.push(pairMatch[0].trim());
  } else {
    if (spendMatch) {
      used = parseLocalizedNumber(spendMatch[2]);
      currency = currency ?? normalizeCurrency(spendMatch[1]);
      snippetParts.push(spendMatch[0].trim());
    }
    if (capMatch) {
      spendCap = parseLocalizedNumber(capMatch[2]);
      currency = currency ?? normalizeCurrency(capMatch[1]);
      snippetParts.push(capMatch[0].trim());
    }
  }

  if (creditSnippet) snippetParts.unshift(creditSnippet);

  const spendCapSet: boolean | null =
    capMatch || (isSpendPage && spendCap !== null)
      ? true
      : noCapDetected
        ? false
        : null;

  let rateLimitSummary: string | null = null;
  if (apiTier || rateLimitItems.length > 0) {
    const firstRow = rateLimitItems[0];
    if (apiTier && firstRow) {
      rateLimitSummary = `${apiTier} · ${firstRow.model} ${firstRow.metric} ${firstRow.used}/${firstRow.limit}`;
    } else if (firstRow) {
      rateLimitSummary = `${firstRow.model} ${firstRow.metric} ${firstRow.used}/${firstRow.limit}`;
    } else if (apiTier) {
      rateLimitSummary = `${apiTier}（已同步）`;
    }
    if (rateLimitSummary) snippetParts.push(rateLimitSummary);
  }

  if (
    creditAmount === null &&
    used === null &&
    spendCap === null &&
    spendCapSet === null &&
    !claimableCredits &&
    !apiTier &&
    rateLimitItems.length === 0
  ) {
    return null;
  }

  const sym = currencySymbol(currency);
  let summaryText = '';
  if (creditAmount !== null && apiTier) {
    summaryText = `赠金 ${sym}${creditAmount.toFixed(2)} · ${apiTier}`;
  } else if (creditAmount !== null && used !== null) {
    summaryText = `赠金 ${sym}${creditAmount.toFixed(2)} · 已花 ${sym}${used.toFixed(2)}`;
  } else if (creditAmount !== null) {
    summaryText = `赠金余额 ${sym}${creditAmount.toFixed(2)}`;
  } else if (rateLimitItems.length > 0) {
    const first = rateLimitItems[0];
    summaryText = apiTier
      ? `${apiTier} · ${first.metric} ${first.used}/${first.limit}`
      : `${first.metric} ${first.used}/${first.limit}`;
  } else if (used !== null && spendCap !== null) {
    summaryText = `已花 ${sym}${used.toFixed(2)} / 上限 ${sym}${spendCap.toFixed(2)}`;
  } else if (apiTier) {
    summaryText = `${apiTier} · RPD 每日刷新`;
  } else if (used !== null) {
    summaryText = `本月已花 ${sym}${used.toFixed(2)}`;
  } else if (claimableCredits) {
    summaryText = '有可领取每月赠金';
  } else if (spendCapSet === true) {
    summaryText = '已设月度支出上限';
  } else {
    summaryText = '未设月度支出上限';
  }

  return {
    status: 'synced',
    summaryText,
    used,
    limit: spendCap,
    spendCap,
    remaining: creditAmount,
    unit: currency || 'USD',
    currency,
    spendCapSet,
    claimableCredits,
    apiTier,
    rateLimitSummary,
    rateLimitItems,
    rawSnippet:
      snippetParts.join(' | ').slice(0, 220) ||
      (claimableCredits ? '检测到 Claim monthly credits 入口' : null),
    sourceUrl: url,
    syncedAt: now,
    errorMessage: null,
  };
}

/**
 * 解析相对重置时间文案（如 "Resets in 3 hours 20 minutes"、"3 小时 20 分钟后重置"）为精确 ISO 时间戳。
 */
function computeResetIsoFromText(text: string, nowMs = Date.now()): string | null {
  const hmEn = text.match(/(?:resets?|refresh(?:es)?)\s+in\s+(?:(\d+)\s*(?:hours?|hrs?|h))?\s*(?:(\d+)\s*(?:minutes?|mins?|m))?/i);
  if (hmEn && (hmEn[1] || hmEn[2])) {
    const h = Number(hmEn[1] || 0);
    const m = Number(hmEn[2] || 0);
    if (h > 0 || m > 0) {
      return new Date(nowMs + (h * 60 + m) * 60 * 1000).toISOString();
    }
  }
  const hmZh = text.match(/(?:(\d+)\s*(?:小时|小時))?\s*(?:(\d+)\s*(?:分钟|分鐘|分))?后?(?:重置|刷新|恢复)/);
  if (hmZh && (hmZh[1] || hmZh[2])) {
    const h = Number(hmZh[1] || 0);
    const m = Number(hmZh[2] || 0);
    if (h > 0 || m > 0) {
      return new Date(nowMs + (h * 60 + m) * 60 * 1000).toISOString();
    }
  }
  return null;
}

/**
 * 解析 NotebookLM / Gemini Notebook 页面真实计算配额（Settings > Usage 滚动额度、重置时间、来源数、档位）。
 */
export function parseNotebookLmPage(
  deepText: string,
  meters: MeterInfo[],
  url: string
): Partial<OfficialSnapshot> | null {
  const now = new Date().toISOString();
  if (detectLoginRequired(url, deepText)) {
    return {
      status: 'login_required',
      summaryText: '请先登录谷歌账号',
      sourceUrl: url,
      syncedAt: now,
    };
  }

  const compact = deepText.replace(/\s+/g, ' ');
  const snippets: string[] = [];

  // 1. 订阅档位识别（Ultra / Pro / Plus）
  const planMatch = compact.match(/\bNotebookLM\s+(Ultra|Pro|Plus)\b|\bGoogle\s+AI\s+(Ultra|Pro|Plus)\b/i);
  const apiTier = planMatch ? `Notebook ${planMatch[1] || planMatch[2]}` : null;

  // 2. 真实计算配额百分比（优先匹配 Settings > Usage 的明确文案与进度条）
  let usedPct: number | null = null;
  let remainingPct: number | null = null;

  const remainPctMatch = compact.match(
    /(?:(\d{1,3}(?:\.\d+)?)\s*%\s*(?:remaining|left|available|剩余|可用)|(?:remaining\s+usage|usage\s+remaining|剩余配额|剩余额度|可用额度)[^\d%]{0,20}(\d{1,3}(?:\.\d+)?)\s*%)/i
  );
  if (remainPctMatch) {
    const v = parseLocalizedNumber(remainPctMatch[1] || remainPctMatch[2]);
    if (v !== null && v >= 0 && v <= 100) {
      remainingPct = Math.round(v * 10) / 10;
      usedPct = Math.round((100 - remainingPct) * 10) / 10;
      snippets.push(remainPctMatch[0].trim());
    }
  }

  if (usedPct === null) {
    const usedPctMatch = compact.match(
      /(?:(\d{1,3}(?:\.\d+)?)\s*%\s*(?:used|of\s+(?:your\s+)?(?:limit|allowance|quota)|已使用|已用)|(?:usage|quota\s+used|已用配额|已使用额度)[^\d%]{0,20}(\d{1,3}(?:\.\d+)?)\s*%)/i
    );
    if (usedPctMatch) {
      const v = parseLocalizedNumber(usedPctMatch[1] || usedPctMatch[2]);
      if (v !== null && v >= 0 && v <= 100) {
        usedPct = Math.round(v * 10) / 10;
        remainingPct = Math.round((100 - usedPct) * 10) / 10;
        snippets.push(usedPctMatch[0].trim());
      }
    }
  }

  // 检查 ARIA progressbar / meter（如 Settings > Usage 中的配额进度条）
  if (usedPct === null) {
    for (const meter of meters) {
      const meta = `${meter.ariaLabel} ${meter.valueText}`;
      if (/(?:usage|quota|allowance|limit|配额|用量|额度)/i.test(meta)) {
        if (meter.valueNow !== null) {
          const max = meter.valueMax && meter.valueMax > 0 ? meter.valueMax : 100;
          const pct = Math.min(100, Math.max(0, Math.round((meter.valueNow / max) * 1000) / 10));
          if (/remain|剩余|可用/i.test(meta)) {
            remainingPct = pct;
            usedPct = Math.round((100 - pct) * 10) / 10;
          } else {
            usedPct = pct;
            remainingPct = Math.round((100 - pct) * 10) / 10;
          }
          snippets.push(meta.trim().slice(0, 80));
          break;
        }
      }
    }
  }

  // 3. 重置时间文案（如 "Resets in 3 hours 20 minutes" / "Resets at 4:30 PM" / "将于 16:30 重置"）
  const resetMatch = compact.match(
    /(?:resets?\s+(?:in|at|on)\s+[^.。,\n]{2,36}|refresh(?:es)?\s+(?:in|at)\s+[^.。,\n]{2,36}|(?:\d+\s*(?:小时|小時|分钟|分鐘)后?(?:重置|刷新|恢复))|(?:将于|將於)\s*[^.。,\n]{2,20}(?:重置|刷新|恢复))/i
  );
  const refreshHint = resetMatch ? resetMatch[0].trim() : null;
  const resetAt = refreshHint ? computeResetIsoFromText(refreshHint) : null;
  if (refreshHint) snippets.push(refreshHint);

  // 4. 当前笔记本来源数（如 "24 / 300 sources" / "12 / 50 个来源"）
  const sourcesMatch = compact.match(
    /(\d{1,3})\s*\/\s*(50|100|300|500|600)\s*(?:sources?|个?来源|個來源)?/i
  );
  let sourcesSummary: string | null = null;
  if (sourcesMatch) {
    sourcesSummary = `${sourcesMatch[1]} / ${sourcesMatch[2]} 来源`;
    snippets.push(sourcesMatch[0].trim());
  }

  // 5. 笔记本总数（如 "14 notebooks" / "14 个笔记本"）
  const nbCountMatch = compact.match(/(\d{1,3})\s*(?:notebooks?|个?笔记本|個筆記本)/i);
  const notebooksCount = nbCountMatch ? parseLocalizedNumber(nbCountMatch[1]) : null;

  if (
    remainingPct === null &&
    !refreshHint &&
    !sourcesSummary &&
    !apiTier &&
    notebooksCount === null
  ) {
    return null;
  }

  let summaryText = '';
  if (remainingPct !== null) {
    summaryText = `计算余量 ${remainingPct}%`;
  } else if (sourcesSummary) {
    summaryText = `当前 ${sourcesSummary}`;
  } else if (apiTier) {
    summaryText = apiTier;
  } else if (notebooksCount !== null) {
    summaryText = `共 ${notebooksCount} 个笔记本`;
  } else {
    summaryText = '已同步状态';
  }

  return {
    status: 'synced',
    summaryText,
    used: usedPct,
    limit: usedPct !== null ? 100 : null,
    remaining: remainingPct,
    usagePercent: usedPct,
    unit: '%',
    currency: null,
    apiTier,
    sourcesSummary,
    notebooksCount,
    refreshHint,
    resetAt,
    rawSnippet: snippets.join(' | ').slice(0, 200) || null,
    sourceUrl: url,
    syncedAt: now,
    errorMessage: null,
  };
}

export function parseColabPage(
  deepText: string,
  connectButtonText: string,
  usageDisplayText: string,
  url: string
): Partial<OfficialSnapshot> | null {
  const now = new Date().toISOString();
  if (detectLoginRequired(url, deepText)) {
    return {
      status: 'login_required',
      summaryText: '请先登录谷歌账号',
      runtimeConnected: false,
      sourceUrl: url,
      syncedAt: now,
    };
  }

  const combinedHeader = `${connectButtonText} ${usageDisplayText}`.replace(/\s+/g, ' ').trim();
  const compact = deepText.replace(/\s+/g, ' ');

  const hasResourceMeters =
    /(?:RAM|内存|記憶體)/i.test(combinedHeader) && /(?:Disk|磁盘|磁碟)/i.test(combinedHeader);
  const explicitDisconnected =
    /^(?:Connect|Reconnect|连接|重新连接|連線|重新連線)$/i.test(connectButtonText.trim());
  const runtimeConnected = !explicitDisconnected && (
    hasResourceMeters ||
    /\b(?:Connected|Busy|Running)\b/i.test(combinedHeader) ||
    /(?:已连接|运行中|忙碌)/.test(combinedHeader)
  );

  const hwPool = `${combinedHeader} ${compact.slice(0, 2500)}`;
  const hwMatch = hwPool.match(/\b(H100|A100|L4|T4|V100|TPU(?:\s*v\d[\w-]*)?)\b/i);
  const accelerator = hwMatch
    ? hwMatch[1].toUpperCase()
    : runtimeConnected
      ? (/\bGPU\b/i.test(combinedHeader) ? 'GPU' : 'CPU')
      : null;

  const ramMatch = combinedHeader.match(/(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)\s*(GB|MB)/i);
  const ramText = ramMatch ? `${ramMatch[1]} / ${ramMatch[2]} ${ramMatch[3].toUpperCase()}` : null;

  const unitRegexes = [
    /(?:available\s+compute\s+units?|compute\s+units?\s+remaining|remaining\s+compute\s+units?|可用计算单元|剩余计算单元|剩余算力单位|算力单位余额)[^\d]{0,24}(\d[\d,]*(?:\.\d{1,2})?)/i,
    /(\d[\d,]*(?:\.\d{1,2})?)\s*(?:compute\s+units?|个?计算单元|算力单位)/i,
  ];

  let remainingUnits: number | null = null;
  let unitsSnippet: string | null = null;
  for (const re of unitRegexes) {
    const m = compact.match(re);
    if (m) {
      const val = parseLocalizedNumber(m[1]);
      if (val !== null && val >= 0 && val <= 100000) {
        remainingUnits = val;
        unitsSnippet = m[0].trim().slice(0, 120);
        break;
      }
    }
  }

  if (remainingUnits === null && !runtimeConnected && !combinedHeader) {
    return null;
  }

  const summaryParts: string[] = [];
  if (remainingUnits !== null) {
    summaryParts.push(`剩 ${remainingUnits} 单位`);
  }
  if (runtimeConnected) {
    summaryParts.push(accelerator ? `${accelerator} 运行中` : '运行时在线');
  } else if (remainingUnits === null) {
    summaryParts.push('未连接运行时');
  }

  const snippetParts: string[] = [];
  if (unitsSnippet) snippetParts.push(unitsSnippet);
  if (combinedHeader) snippetParts.push(combinedHeader.slice(0, 100));

  return {
    status: remainingUnits !== null || runtimeConnected ? 'synced' : 'not_found',
    summaryText: summaryParts.join(' · '),
    used: null,
    limit: null,
    remaining: remainingUnits,
    unit: '算力单位',
    currency: null,
    accelerator,
    runtimeConnected,
    ramText,
    rawSnippet: snippetParts.join(' | ').slice(0, 180) || null,
    sourceUrl: url,
    syncedAt: now,
    errorMessage: null,
  };
}

export function parseFlowPage(
  deepText: string,
  url: string
): Partial<OfficialSnapshot> | null {
  const now = new Date().toISOString();
  if (detectLoginRequired(url, deepText)) {
    return {
      status: 'login_required',
      summaryText: '请先登录谷歌账号',
      sourceUrl: url,
      syncedAt: now,
    };
  }

  const compact = deepText.replace(/\s+/g, ' ');

  const pairMatch = compact.match(
    /(\d[\d,]*)\s*(?:\/|of)\s*(\d[\d,]*)\s*(?:AI\s*|Flow\s*)?(?:credits?|积分|点数|點數)/i
  );

  const singleRegexes = [
    /(?:remaining\s+(?:AI\s+|Flow\s+)?credits?|(?:AI\s+|Flow\s+)credits?(?:\s+remaining|\s+balance)?|可用积分|剩余积分|剩余点数)[^\d]{0,20}(\d[\d,]*)/i,
    /(\d[\d,]*)\s*(?:AI\s+|Flow\s+)?credits?(?:\s+remaining|\s+left)?/i,
    /(\d[\d,]*)\s*(?:AI\s*)?(?:积分|点数|點數)/i,
  ];

  const refreshMatch = compact.match(
    /(?:refreshes?\s+on|renews?\s+on|resets?\s+on|下次刷新|刷新日期)[^.。,\n]{1,32}/i
  );

  let remaining: number | null = null;
  let limit: number | null = null;
  let used: number | null = null;
  let rawSnippet: string | null = null;

  if (pairMatch) {
    const first = parseLocalizedNumber(pairMatch[1]);
    const total = parseLocalizedNumber(pairMatch[2]);
    if (first !== null && total !== null && total > 0 && first <= total) {
      remaining = first;
      limit = total;
      used = Math.max(0, total - first);
      rawSnippet = pairMatch[0].trim();
    }
  } else {
    for (const re of singleRegexes) {
      const m = compact.match(re);
      if (m) {
        const val = parseLocalizedNumber(m[1]);
        if (val !== null && val >= 0 && val <= 500000) {
          remaining = val;
          rawSnippet = m[0].trim();
          break;
        }
      }
    }
  }

  if (remaining === null) return null;

  const summaryText =
    limit !== null
      ? `剩 ${remaining.toLocaleString('zh-CN')} / ${limit.toLocaleString('zh-CN')}`
      : `剩 ${remaining.toLocaleString('zh-CN')} Credits`;

  return {
    status: 'synced',
    summaryText,
    used,
    limit,
    remaining,
    unit: 'Credits',
    currency: null,
    refreshHint: refreshMatch ? refreshMatch[0].trim() : null,
    rawSnippet: rawSnippet?.slice(0, 160) ?? null,
    sourceUrl: url,
    syncedAt: now,
    errorMessage: null,
  };
}

function toGb(value: number, unit: string): number {
  const u = unit.toUpperCase();
  if (u === 'TB') return Math.round(value * 1024 * 100) / 100;
  if (u === 'MB') return Math.round((value / 1024) * 100) / 100;
  return Math.round(value * 100) / 100;
}

export function parseGoogleOneStoragePage(
  deepText: string,
  url: string
): GoogleOneSnapshot | null {
  const now = new Date().toISOString();
  if (detectLoginRequired(url, deepText)) {
    return {
      status: 'login_required',
      planName: null,
      usedGb: null,
      limitGb: null,
      summaryText: '需登录谷歌账号',
      rawSnippet: null,
      syncedAt: now,
      errorMessage: '访问 one.google.com/storage 时需要登录谷歌账号',
    };
  }

  const compact = deepText.replace(/\s+/g, ' ');

  const planMatch = compact.match(
    /(Google\s+AI\s+Ultra|Google\s+AI\s+Pro|Google\s+AI\s+Premium|Google\s+One(?:\s+(?:Basic|Standard|Premium|Lite))?)/i
  );
  const planName = planMatch ? planMatch[1].trim() : null;

  const storageRegexes = [
    /(\d+(?:\.\d+)?)\s*(MB|GB|TB)\s*(?:of|\/|out\s+of)\s*(\d+(?:\.\d+)?)\s*(GB|TB)/i,
    /(?:已使用|已用|使用了)\s*(\d+(?:\.\d+)?)\s*(MB|GB|TB)[^0-9]{0,12}(?:共|总计|\/|總計)\s*(\d+(?:\.\d+)?)\s*(GB|TB)/i,
  ];

  let usedGb: number | null = null;
  let limitGb: number | null = null;
  let rawSnippet: string | null = null;

  for (const re of storageRegexes) {
    const m = compact.match(re);
    if (m) {
      const uVal = parseLocalizedNumber(m[1]);
      const lVal = parseLocalizedNumber(m[3]);
      if (uVal !== null && lVal !== null && lVal > 0) {
        usedGb = toGb(uVal, m[2]);
        limitGb = toGb(lVal, m[4]);
        rawSnippet = m[0].trim();
        break;
      }
    }
  }

  if (usedGb === null && !planName) return null;

  let summaryText = planName ?? 'Google 存储';
  if (usedGb !== null && limitGb !== null) {
    const limitLabel = limitGb >= 1024 ? `${Math.round((limitGb / 1024) * 10) / 10} TB` : `${limitGb} GB`;
    const usedLabel = usedGb >= 1024 ? `${Math.round((usedGb / 1024) * 100) / 100} TB` : `${usedGb} GB`;
    summaryText = planName ? `${planName} · ${usedLabel}/${limitLabel}` : `${usedLabel} / ${limitLabel}`;
  }

  return {
    status: 'synced',
    planName,
    usedGb,
    limitGb,
    summaryText,
    rawSnippet,
    syncedAt: now,
    errorMessage: null,
  };
}

export function extractGeminiModelLabel(deepText: string): string | null {
  const head = deepText.slice(0, 1500);
  const match = head.match(
    /\b(Gemini\s*4\s*(?:Carbon|Neon|Hydrogen|Helium)|Gemini\s*Helium|Gemini\s*(?:3(?:\.\d)?|2\.5)\s*(?:Pro|Flash|Thinking|Ultra)?|Neon(?:\s*(?:Extra\s*High|High|Medium|Low))?|Carbon(?:\s*(?:High|Medium|Low))?|Helium(?:\s*(?:High|Medium|Low))?|Hydrogen(?:\s*(?:High|Medium|Low))?|Thinking|Fast|Pro)\b/i
  );
  return match ? match[1].trim() : null;
}
