import {
  extractGeminiModelLabel,
  extractGoogleEmailFromText,
  MeterInfo,
  parseAiStudioPage,
  parseColabPage,
  parseFlowPage,
  parseGoogleOneStoragePage,
  parseNotebookLmPage,
} from './parsers';
import type { GoogleOneSnapshot, OfficialSnapshot } from '../types';

/**
 * 注入到各 Google AI 产品页的内容脚本。
 * 职责：
 * 1. 穿透 Shadow DOM 采集已登录页面的真实余额、RPD/RPM 配额、Notebook 计算余量、Colab GPU 运行态与谷歌邮箱。
 * 2. 通过防抖 MutationObserver 实时捕获用户弹开的弹窗（如 Notebook 设置→用量、Flow 头像积分、Colab 资源面板）。
 * 3. 监听 Gemini 4 / Notebook 网页端真实的提问发送动作，用于本地准确计数与长对话提醒。
 * 4. 响应后台 Service Worker 的 SCAN_PAGE_NOW 指令，支持一键主动抓取当前页。
 */
(function initContentReader() {
  if ((window as unknown as Record<string, boolean>).__zqldContentReaderMounted) {
    return;
  }
  (window as unknown as Record<string, boolean>).__zqldContentReaderMounted = true;

  const MAX_TEXT_CHARS = 70000;

  function collectDeepText(root: Node | null, budget = { remaining: MAX_TEXT_CHARS }): string {
    if (!root || budget.remaining <= 0) return '';
    const chunks: string[] = [];

    const walk = (node: Node) => {
      if (budget.remaining <= 0) return;

      if (node.nodeType === Node.TEXT_NODE) {
        const text = node.textContent?.trim();
        if (text) {
          const slice = text.slice(0, budget.remaining);
          chunks.push(slice);
          budget.remaining -= slice.length;
        }
        return;
      }

      if (node.nodeType !== Node.ELEMENT_NODE && node.nodeType !== Node.DOCUMENT_FRAGMENT_NODE) {
        return;
      }

      if (node.nodeType === Node.ELEMENT_NODE) {
        const el = node as HTMLElement;
        const tag = el.tagName;
        if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT' || tag === 'SVG') {
          return;
        }

        const ariaLabel = el.getAttribute('aria-label');
        if (ariaLabel && ariaLabel.trim()) {
          const slice = ariaLabel.trim().slice(0, Math.min(200, budget.remaining));
          chunks.push(slice);
          budget.remaining -= slice.length;
        }

        const ariaValueText = el.getAttribute('aria-valuetext');
        if (ariaValueText && ariaValueText.trim()) {
          const slice = ariaValueText.trim().slice(0, Math.min(120, budget.remaining));
          chunks.push(slice);
          budget.remaining -= slice.length;
        }

        if (el.shadowRoot) {
          walk(el.shadowRoot);
        }
      }

      const children = node.childNodes;
      for (let i = 0; i < children.length; i += 1) {
        if (budget.remaining <= 0) break;
        walk(children[i]);
      }
    };

    walk(root);
    return chunks.join(' ');
  }

  function collectMeters(): MeterInfo[] {
    const meters: MeterInfo[] = [];
    const nodes = document.querySelectorAll(
      '[role="progressbar"], [role="meter"], mat-progress-bar, progress'
    );
    nodes.forEach((el) => {
      const rawNow = el.getAttribute('aria-valuenow') ?? el.getAttribute('value');
      const rawMax = el.getAttribute('aria-valuemax') ?? el.getAttribute('max');
      const valueNow = rawNow !== null && rawNow !== '' ? Number(rawNow) : null;
      const valueMax = rawMax !== null && rawMax !== '' ? Number(rawMax) : null;
      meters.push({
        valueNow: valueNow !== null && Number.isFinite(valueNow) ? valueNow : null,
        valueMax: valueMax !== null && Number.isFinite(valueMax) ? valueMax : null,
        valueText: el.getAttribute('aria-valuetext') || '',
        ariaLabel:
          el.getAttribute('aria-label') ||
          el.closest('[role="dialog"], section, div')?.textContent?.slice(0, 80) ||
          '',
      });
    });
    return meters;
  }

  function collectAccountAriaLabels(): string[] {
    const labels: string[] = [];
    const nodes = document.querySelectorAll(
      'a[aria-label*="@"], button[aria-label*="@"], [aria-label*="Google"], [data-email]'
    );
    nodes.forEach((el) => {
      const aria = el.getAttribute('aria-label');
      const dataEmail = el.getAttribute('data-email');
      if (aria) labels.push(aria);
      if (dataEmail) labels.push(dataEmail);
    });
    return labels;
  }

  function extractFlowCreditsFromInlineScripts(): string {
    const scripts = document.querySelectorAll('script:not([src])');
    const snippets: string[] = [];
    scripts.forEach((s) => {
      const content = s.textContent || '';
      if (content.length > 0 && content.length < 300000 && /credit/i.test(content)) {
        const matches = content.match(
          /"(?:aiCredits|flowCredits|creditsRemaining|remainingCredits|creditBalance|availableCredits)"\s*:\s*(\d+)/gi
        );
        if (matches) {
          for (const m of matches.slice(0, 3)) {
            const num = m.match(/(\d+)/);
            if (num) snippets.push(`AI credits: ${num[1]}`);
          }
        }
      }
    });
    return snippets.join(' ');
  }

  function scanCurrentPage(): {
    pageKind: 'ai-studio' | 'colab' | 'flow' | 'google-one' | 'gemini' | 'notebooklm' | 'other';
    email: string | null;
    official: Partial<OfficialSnapshot> | null;
    googleOne: GoogleOneSnapshot | null;
    modelLabel: string | null;
  } {
    const host = location.hostname.toLowerCase();
    const href = location.href;
    const email = extractGoogleEmailFromText(collectAccountAriaLabels());

    if (host.includes('aistudio.google.com')) {
      const deepText = collectDeepText(document.body);
      return {
        pageKind: 'ai-studio',
        email,
        official: parseAiStudioPage(deepText, href),
        googleOne: null,
        modelLabel: null,
      };
    }

    if (host.includes('colab.research.google.com')) {
      const connectEl = document.querySelector('colab-connect-button');
      const usageEl = document.querySelector('colab-usage-display');
      const connectText = connectEl
        ? collectDeepText(connectEl, { remaining: 2000 })
        : '';
      const usageText = usageEl
        ? collectDeepText(usageEl, { remaining: 2000 })
        : '';
      const deepText = collectDeepText(document.body);
      return {
        pageKind: 'colab',
        email,
        official: parseColabPage(deepText, connectText, usageText, href),
        googleOne: null,
        modelLabel: null,
      };
    }

    if (
      href.toLowerCase().includes('labs.google/fx/tools/flow') ||
      host.includes('flow.google')
    ) {
      const deepText = `${collectDeepText(document.body)} ${extractFlowCreditsFromInlineScripts()}`;
      return {
        pageKind: 'flow',
        email,
        official: parseFlowPage(deepText, href),
        googleOne: null,
        modelLabel: null,
      };
    }

    if (host.includes('one.google.com')) {
      const deepText = collectDeepText(document.body);
      return {
        pageKind: 'google-one',
        email,
        official: null,
        googleOne: parseGoogleOneStoragePage(deepText, href),
        modelLabel: null,
      };
    }

    if (host.includes('notebooklm.google.com') || host.includes('notebook.google.com')) {
      const deepText = collectDeepText(document.body);
      const meters = collectMeters();
      return {
        pageKind: 'notebooklm',
        email,
        official: parseNotebookLmPage(deepText, meters, href),
        googleOne: null,
        modelLabel: null,
      };
    }

    if (host.includes('gemini.google.com')) {
      const deepText = collectDeepText(document.body, { remaining: 4000 });
      return {
        pageKind: 'gemini',
        email,
        official: null,
        googleOne: null,
        modelLabel: extractGeminiModelLabel(deepText),
      };
    }

    return {
      pageKind: 'other',
      email,
      official: null,
      googleOne: null,
      modelLabel: null,
    };
  }

  let lastSentPayloadKey = '';
  let lastEmailSent = '';

  function pushScanToBackground(force = false) {
    const result = scanCurrentPage();

    if (result.email && result.email !== lastEmailSent) {
      lastEmailSent = result.email;
      chrome.runtime
        .sendMessage({ type: 'GOOGLE_ACCOUNT_DETECTED', email: result.email })
        .catch(() => {});
    }

    if (result.pageKind === 'google-one' && result.googleOne) {
      const key = JSON.stringify(result.googleOne);
      if (force || key !== lastSentPayloadKey) {
        lastSentPayloadKey = key;
        chrome.runtime
          .sendMessage({ type: 'GOOGLE_ONE_SYNC', snapshot: result.googleOne })
          .catch(() => {});
      }
      return result;
    }

    if (
      (result.pageKind === 'ai-studio' ||
        result.pageKind === 'colab' ||
        result.pageKind === 'flow' ||
        result.pageKind === 'notebooklm') &&
      result.official
    ) {
      const key = JSON.stringify({
        k: result.pageKind,
        s: result.official.summaryText,
        st: result.official.status,
        rc: result.official.runtimeConnected,
        rem: result.official.remaining,
        u: result.official.used,
        l: result.official.limit,
        sc: result.official.spendCap,
        cap: result.official.spendCapSet,
        tier: result.official.apiTier,
        rl: result.official.rateLimitSummary,
        src: result.official.sourcesSummary,
        ref: result.official.refreshHint,
      });
      if (force || key !== lastSentPayloadKey || result.pageKind === 'colab') {
        lastSentPayloadKey = key;
        chrome.runtime
          .sendMessage({
            type: 'OFFICIAL_SNAPSHOT_REPORT',
            productId: result.pageKind,
            snapshot: result.official,
          })
          .catch(() => {});
      }
    }

    return result;
  }

  function setupLocalPromptListeners() {
    const host = location.hostname.toLowerCase();
    const productId = host.includes('gemini.google.com')
      ? 'gemini'
      : host.includes('notebooklm.google.com') || host.includes('notebook.google.com')
        ? 'notebooklm'
        : null;

    if (!productId) return;

    let lastSentAt = 0;

    function getActivePromptInputText(): string {
      const active = document.activeElement as HTMLElement | null;
      if (active) {
        if (active.tagName === 'TEXTAREA' || active.tagName === 'INPUT') {
          return (active as HTMLTextAreaElement).value?.trim() || '';
        }
        if (active.isContentEditable) {
          return active.innerText?.trim() || '';
        }
      }
      const fallback = document.querySelector(
        'rich-textarea [contenteditable="true"], textarea, [contenteditable="true"][role="textbox"]'
      ) as HTMLElement | null;
      if (!fallback) return '';
      if (fallback.tagName === 'TEXTAREA') {
        return (fallback as HTMLTextAreaElement).value?.trim() || '';
      }
      return fallback.innerText?.trim() || '';
    }

    function reportPromptSent() {
      const now = Date.now();
      if (now - lastSentAt < 1200) return;
      lastSentAt = now;

      const modelLabel =
        productId === 'gemini'
          ? extractGeminiModelLabel(collectDeepText(document.body, { remaining: 3500 }))
          : null;

      chrome.runtime
        .sendMessage({
          type: 'LOCAL_PROMPT_SENT',
          productId,
          conversationKey: `${location.hostname}${location.pathname}`,
          modelLabel,
        })
        .catch(() => {});
    }

    document.addEventListener(
      'keydown',
      (e: KeyboardEvent) => {
        if (e.key !== 'Enter' || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) {
          return;
        }
        const target = e.target as HTMLElement | null;
        if (!target) return;
        const isEditable =
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable ||
          Boolean(target.closest('[contenteditable="true"], rich-textarea'));
        if (!isEditable) return;

        if (getActivePromptInputText().length > 0) {
          reportPromptSent();
        }
      },
      true
    );

    document.addEventListener(
      'click',
      (e: MouseEvent) => {
        const target = e.target as HTMLElement | null;
        const btn = target?.closest('button, [role="button"]') as HTMLElement | null;
        if (!btn) return;
        if (
          (btn as HTMLButtonElement).disabled ||
          btn.getAttribute('aria-disabled') === 'true'
        ) {
          return;
        }
        const label = `${btn.getAttribute('aria-label') || ''} ${btn.getAttribute('data-test-id') || ''} ${btn.className || ''}`;
        if (/(?:send|submit|发送|傳送|提交)/i.test(label)) {
          reportPromptSent();
        }
      },
      true
    );
  }

  // 防抖 DOM 变更观察：用户点开 Notebook 设置→用量、Flow 头像下拉、Colab 资源抽屉、AI Studio 切路由时立刻捕捉
  let mutationTimer: number | null = null;
  function scheduleDebouncedScan() {
    if (mutationTimer !== null) {
      window.clearTimeout(mutationTimer);
    }
    mutationTimer = window.setTimeout(() => {
      mutationTimer = null;
      pushScanToBackground(false);
    }, 650);
  }

  if (document.body) {
    const observer = new MutationObserver(() => {
      scheduleDebouncedScan();
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: false,
    });
  }

  function sleep(ms: number): Promise<void> {
    return new Promise((resolve) => window.setTimeout(resolve, ms));
  }

  function findClickableByPattern(
    pattern: RegExp,
    selector = 'button, [role="button"], [role="menuitem"], [role="tab"], a'
  ): HTMLElement | null {
    const candidates = Array.from(document.querySelectorAll<HTMLElement>(selector));
    for (const el of candidates) {
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) continue;
      const meta = `${el.getAttribute('aria-label') || ''} ${el.textContent || ''} ${el.getAttribute('title') || ''}`.trim();
      if (pattern.test(meta)) {
        return el;
      }
    }
    return null;
  }

  /**
   * 仅在后台静默同步临时标签页（autoExpand === true）中自动点开需要展开才能看到余额的弹窗：
   * - NotebookLM：自动点开「设置 → 用量」抓取计算配额与重置时间
   * - Google Flow：自动点开右上角头像菜单抓取 AI Credits
   * - Google Colab：自动点开资源面板读取算力单位
   * 绝不会在用户正在操作的前台标签页自动触发点击。
   */
  async function autoExpandAndScan() {
    const initial = pushScanToBackground(true);
    const hasNumericBalance =
      initial.official?.status === 'synced' &&
      (initial.official.remaining !== null ||
        initial.official.used !== null ||
        (initial.official.rateLimitItems?.length ?? 0) > 0);
    if (hasNumericBalance) {
      return initial;
    }

    if (initial.pageKind === 'notebooklm') {
      const settingsBtn = findClickableByPattern(/(?:settings|设置|設定)/i);
      if (settingsBtn) {
        settingsBtn.click();
        await sleep(550);
        const usageItem = findClickableByPattern(/(?:usage|plan\s*&\s*usage|用量|使用量|配额|額度)/i);
        if (usageItem) {
          usageItem.click();
          await sleep(750);
        }
        return pushScanToBackground(true);
      }
    }

    if (initial.pageKind === 'flow') {
      let trigger = findClickableByPattern(/(?:account|profile|credits?|账号|帳號|积分|点数)/i);
      if (!trigger) {
        // 兜底查找页面右上角头像按钮
        const buttons = Array.from(document.querySelectorAll<HTMLElement>('button, [role="button"]'));
        trigger =
          buttons.find((btn) => {
            const rect = btn.getBoundingClientRect();
            const hasAvatar = Boolean(btn.querySelector('img'));
            return (
              hasAvatar &&
              rect.width > 16 &&
              rect.width < 72 &&
              rect.top < 120 &&
              rect.right > window.innerWidth * 0.65
            );
          }) || null;
      }
      if (trigger) {
        trigger.click();
        await sleep(700);
        return pushScanToBackground(true);
      }
    }

    if (initial.pageKind === 'colab') {
      const usageEl = document.querySelector('colab-usage-display');
      const innerBtn = usageEl?.shadowRoot?.querySelector<HTMLElement>('button, paper-button, md-text-button');
      if (innerBtn) {
        innerBtn.click();
        await sleep(700);
        return pushScanToBackground(true);
      }
    }

    return initial;
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === 'SCAN_PAGE_NOW') {
      if (message.autoExpand) {
        autoExpandAndScan()
          .then((result) => sendResponse({ ok: true, result }))
          .catch(() => sendResponse({ ok: false }));
        return true;
      }
      const result = pushScanToBackground(true);
      sendResponse({ ok: true, result });
      return true;
    }
    return false;
  });

  setupLocalPromptListeners();

  window.setTimeout(() => pushScanToBackground(false), 1800);
  window.setTimeout(() => pushScanToBackground(false), 5000);
  window.setInterval(() => pushScanToBackground(false), 20000);
})();
