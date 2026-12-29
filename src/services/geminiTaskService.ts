import {
  DEFAULT_GEMINI_MODEL,
  formatMinutes,
  getIdleDays,
  getRealOfficialPercent,
  getRemainingCycleCountdown,
  PRODUCT_CATALOG,
  PRODUCT_MAP,
} from '../data/products';
import {
  TaskRecommendation,
  UserProfile,
  WorkspaceState,
} from '../types';

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta';

const VALID_TOOL_IDS = new Set(PRODUCT_CATALOG.map((p) => p.id));

export interface VerifyKeyResult {
  ok: boolean;
  models: string[];
  recommendedModel: string;
  error?: string;
}

export interface GeneratedTasksResult {
  personaSummary: string;
  tasks: TaskRecommendation[];
  modelUsed: string;
  fallbackNotice?: string;
  generatedAt: string;
}

interface RawGeminiModel {
  name?: string;
  supportedGenerationMethods?: string[];
}

interface RawGeminiModelList {
  models?: RawGeminiModel[];
  error?: { message?: string; status?: string; code?: number };
}

interface RawGeminiGenerateResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
    finishReason?: string;
  }>;
  error?: { message?: string; status?: string; code?: number };
}

class GeminiApiError extends Error {
  status: number;
  apiStatus: string;
  rawMessage: string;

  constructor(status: number, apiStatus: string, rawMessage: string, friendlyMessage: string) {
    super(friendlyMessage);
    this.name = 'GeminiApiError';
    this.status = status;
    this.apiStatus = apiStatus;
    this.rawMessage = rawMessage;
  }
}

function rankGeminiModel(modelId: string): number {
  const lower = modelId.toLowerCase();
  // 排除生图、音频、实时语音 Live、embedding 等非通用文本规划模型
  if (
    lower.includes('embedding') ||
    lower.includes('imagen') ||
    lower.includes('veo') ||
    lower.includes('aqa') ||
    lower.includes('tts') ||
    lower.includes('audio') ||
    lower.includes('live') ||
    lower.includes('transcribe') ||
    lower.includes('robotics') ||
    lower.includes('computer-use') ||
    lower.includes('argon')
  ) {
    return -1000;
  }

  // Gemini 4 元素周期表模型最高优先级（2026 年底主力世代）
  if (lower === 'gemini-4-neon') return 1000;
  if (lower.includes('gemini-4-neon')) return 960;
  if (lower === 'gemini-4-carbon') return 940;
  if (lower.includes('gemini-4-carbon')) return 910;
  if (lower === 'gemini-helium' || lower === 'gemini-4-helium') return 890;
  if (lower.includes('helium')) return 860;
  if (lower === 'gemini-4-hydrogen') return 840;
  if (lower.includes('hydrogen')) return 810;

  let score = 0;
  const verMatch = lower.match(/gemini-(\d+)(?:\.(\d+))?/);
  if (verMatch) {
    const major = Number(verMatch[1]) || 0;
    const minor = Number(verMatch[2]) || 0;
    score += major * 120 + minor * 12;
  }

  if (lower.includes('neon')) score += 90;
  if (lower.includes('carbon')) score += 85;
  if (lower.includes('flash')) score += 70;
  if (lower.includes('pro')) score += 55;
  if (lower.includes('lite')) score -= 15;
  if (lower.includes('exp') || lower.includes('preview')) score -= 10;

  return score;
}

function formatGeminiError(
  status: number,
  rawMessage?: string,
  model?: string
): string {
  const detail = rawMessage?.trim() || '';
  const suffix = detail ? `\n[Google 返回 ${status}] ${detail}` : `（HTTP ${status}）`;

  if (/spend\s*cap\s*breached|spend\s*limit/i.test(detail)) {
    return `该项目的「月度支出上限（Spend Cap）」已触顶被拦截（即使有免费赠金也会拦截）。请同时核对两处：① AI Studio Spend 调高对应项目上限；② Google Cloud Budgets 检查是否有状态为 Enforced 的预算锁并解除（修改后可能需等待几分钟生效），或换用其他项目的 Key。${suffix}`;
  }
  if (/referer|referrer|origin|chrome-extension/i.test(detail)) {
    return `你的 API Key 在 Google Cloud 中设置了「网站/Referer 限制」，拦截了 Chrome 扩展请求；请在凭据设置中将应用限制改为「无」或新建 AI Studio 专用 Key。${suffix}`;
  }
  if (/location\s+is\s+not\s+supported|region|country/i.test(detail)) {
    return `当前网络代理所在地区不支持 Gemini API，请切换至美国/日本/新加坡等支持地区节点。${suffix}`;
  }
  if (/api\s*key\s*not\s*valid|invalid\s+api\s*key/i.test(detail)) {
    return `Gemini API Key 无效，请检查是否多复制了空格或字符。${suffix}`;
  }
  if (/has\s+not\s+been\s+used|disabled|not\s+enabled/i.test(detail)) {
    return `该 Key 所属项目尚未启用 Generative Language API，请在 AI Studio 重新创建一个 Key 或到 Cloud 控制台启用。${suffix}`;
  }
  if (status === 401 || status === 403) {
    return `${model ? `模型「${model}」` : '接口'}返回 403 权限不足（常见原因：当前 Key 为免费档无法调用付费专属模型，或 Key 设了应用/IP 限制）。${suffix}`;
  }
  if (status === 404) {
    return `模型「${model || '当前模型'}」在当前 API 版本或账号下不可用（404），请切换其他可用模型。${suffix}`;
  }
  if (status === 429) {
    return `当前模型触发频率或配额限制（429），请稍后重试或换用轻量模型。${suffix}`;
  }
  return `Gemini API 请求失败${suffix}`;
}

function isGlobalKeyOrNetworkBlock(err: GeminiApiError): boolean {
  return /spend\s*cap\s*breached|spend\s*limit|api\s*key\s*not\s*valid|invalid\s+api\s*key|referer|referrer|origin|location\s+is\s+not\s+supported|has\s+not\s+been\s+used|api_key_invalid/i.test(
    `${err.apiStatus} ${err.rawMessage}`
  );
}

/**
 * 真实请求 Google Gemini API 的 models 列表接口验证 Key 有效性并拉取当前真实可用模型。
 * 通过 credentials: 'omit' 与 referrerPolicy: 'no-referrer' 避免 Chrome 携带无关 Cookie 或 Referer。
 */
export async function verifyGeminiApiKey(apiKey: string): Promise<VerifyKeyResult> {
  const trimmed = apiKey.trim();
  if (!trimmed) {
    return {
      ok: false,
      models: [],
      recommendedModel: '',
      error: '请先输入 Gemini API Key。',
    };
  }

  try {
    const response = await fetch(`${GEMINI_API_BASE}/models?pageSize=100`, {
      method: 'GET',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      headers: {
        'x-goog-api-key': trimmed,
      },
    });

    const data = (await response.json().catch(() => ({}))) as RawGeminiModelList;
    if (!response.ok) {
      return {
        ok: false,
        models: [],
        recommendedModel: '',
        error: formatGeminiError(response.status, data.error?.message),
      };
    }

    const models = (data.models ?? [])
      .filter((m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
      .map((m) => (m.name ?? '').replace(/^models\//, '').trim())
      .filter((id) => id.startsWith('gemini-') && rankGeminiModel(id) > -500)
      .sort((a, b) => rankGeminiModel(b) - rankGeminiModel(a));

    const uniqueModels = Array.from(new Set(models));
    if (uniqueModels.length === 0) {
      return {
        ok: false,
        models: [],
        recommendedModel: '',
        error: 'Key 验证通过，但未返回支持 generateContent 的 Gemini 文本模型。',
      };
    }

    return {
      ok: true,
      models: uniqueModels,
      recommendedModel: uniqueModels[0],
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      models: [],
      recommendedModel: '',
      error: `无法连接 Gemini API（${msg}），请检查网络或代理连通性。`,
    };
  }
}

function buildRealContextPayload(
  profile: UserProfile,
  workspace: WorkspaceState,
  extraFocus?: string
) {
  const now = new Date();
  const weekDays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

  const toolSnapshots = PRODUCT_CATALOG.map((catalog) => {
    const rt = workspace.productStates[catalog.id];
    const usage = workspace.usageStats[catalog.id];
    const idleDays = getIdleDays(usage?.lastVisitedAt ?? null);

    const base: Record<string, unknown> = {
      toolId: catalog.id,
      name: catalog.name,
      capability: catalog.tagline,
      dataLayer: catalog.balanceMode,
      visitsToday: usage?.visitsToday ?? 0,
      visitsLast7Days: usage?.visitsLast7Days ?? 0,
      activeMinutesToday: usage?.minutesToday ?? 0,
      idleDays: idleDays === null ? '近30天无Chrome访问记录' : `${idleDays}天`,
    };

    if (catalog.balanceMode === 'official_balance' && rt) {
      const pct = getRealOfficialPercent(rt.official);
      base.officialSyncStatus = rt.official.status;
      base.officialSummary = rt.official.summaryText || '尚未同步官方余额';
      if (rt.official.remaining !== null) {
        base.officialRemaining = `${rt.official.remaining} ${rt.official.unit}`;
      }
      if (pct !== null) {
        base.officialUsedPercent = `${pct}%`;
      }
      if (catalog.id === 'ai-studio') {
        const capConfirmed =
          rt.official.spendCapSet === true || workspace.settings.aiStudioSpendCapManualConfirmed;
        base.spendCapConfigured = capConfirmed;
        if (rt.official.apiTier) base.apiTier = rt.official.apiTier;
        if (rt.official.rateLimitSummary) base.rateLimitSummary = rt.official.rateLimitSummary;
        if (rt.official.spendCap !== null && rt.official.spendCap !== undefined) {
          base.userConfiguredSpendCap = `${rt.official.spendCap} ${rt.official.unit}`;
        }
        if (rt.official.claimableCredits) {
          base.hasClaimableMonthlyCredits = true;
        }
      }
      if (catalog.id === 'colab') {
        base.runtimeConnected = Boolean(rt.official.runtimeConnected || workspace.settings.colabConnectedSince);
        base.accelerator = rt.official.accelerator ?? '未知';
        if (workspace.settings.colabConnectedSince) {
          const mins = Math.max(
            0,
            Math.floor((Date.now() - new Date(workspace.settings.colabConnectedSince).getTime()) / 60000)
          );
          base.connectedDuration = formatMinutes(mins);
        }
      }
    } else if (catalog.balanceMode === 'local_counter' && rt) {
      base.chromeBrowserPromptsToday = rt.localPromptsToday;
      if (catalog.id === 'gemini') {
        const cycle = getRemainingCycleCountdown(rt.localCycleStartedAt);
        base.fiveHourCycleStatus = cycle.active
          ? `进行中，剩余 ${cycle.label}，本周期已发 ${rt.localPromptsInCycle} 次`
          : '当前无活跃5小时倒计时';
        if (rt.localCurrentConversationTurns > 0) {
          base.currentChatTurns = rt.localCurrentConversationTurns;
        }
        if (rt.detectedModelLabel) {
          base.detectedModel = rt.detectedModelLabel;
        }
      }
      if (catalog.id === 'notebooklm') {
        if (workspace.settings.notebookLearningGoal.trim()) {
          base.userLearningGoal = workspace.settings.notebookLearningGoal.trim();
        }
        if (rt.official.status === 'synced') {
          base.notebookOfficialUsage = rt.official.summaryText;
          if (rt.official.refreshHint) base.notebookResetHint = rt.official.refreshHint;
          if (rt.official.sourcesSummary) base.notebookSources = rt.official.sourcesSummary;
        }
      }
    } else if (catalog.id === 'antigravity' && rt?.manualCycleExhausted) {
      base.manualStatus = '用户标记当前周期额度已用满，建议错峰优先推荐其他工具';
    }

    return base;
  });

  return {
    localTime: {
      date: now.toLocaleDateString('zh-CN'),
      dayOfWeek: weekDays[now.getDay()],
      hour: now.getHours(),
      timeText: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`,
    },
    googleAccount: {
      signedIn: workspace.account.signedIn,
      plan: workspace.account.googleOne.planName ?? '未同步',
      storageSummary: workspace.account.googleOne.summaryText ?? '未同步',
    },
    userProfile: {
      role: profile.role || '未指定',
      goals: profile.goals,
      weeklyTimeBudget: profile.weeklyTime,
      currentFocus: profile.currentFocus || '未填写具体项目',
      extraPromptNow: extraFocus?.trim() || '',
    },
    liveGoogleTools: toolSnapshots,
  };
}

const TASK_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    personaSummary: {
      type: 'STRING',
      description: '一句话精准概括用户画像与当前阶段重点，简体中文，不超过24个字',
    },
    tasks: {
      type: 'ARRAY',
      description: '生成3到4条高可执行度的当下行动任务，按优先级从高到低排列',
      items: {
        type: 'OBJECT',
        properties: {
          toolId: {
            type: 'STRING',
            enum: PRODUCT_CATALOG.map((p) => p.id),
            description: '必须严格从10款谷歌存活工具ID中选择',
          },
          title: {
            type: 'STRING',
            description: '具体、吸睛、立刻能做的任务标题，简体中文，不超过22个字',
          },
          reason: {
            type: 'STRING',
            description: '结合个人设定档与该工具真实采集到的状态/余量/闲置情况，说明为什么现在做，不超过60字',
          },
          actionSteps: {
            type: 'ARRAY',
            items: { type: 'STRING' },
            description: '2到3条极简操作步骤，每条不超过26字',
          },
          readyPrompt: {
            type: 'STRING',
            description: '一条用户可以直接复制粘贴进该工具立刻开干的起手指令/Prompt（简体中文）',
          },
          estimatedMinutes: {
            type: 'INTEGER',
            description: '预计耗时分钟数，5到60之间的整数',
          },
          priority: {
            type: 'STRING',
            enum: ['high', 'medium', 'low'],
          },
        },
        required: [
          'toolId',
          'title',
          'reason',
          'actionSteps',
          'readyPrompt',
          'estimatedMinutes',
          'priority',
        ],
      },
    },
  },
  required: ['personaSummary', 'tasks'],
};

async function invokeGenerateContentOnce(params: {
  apiKey: string;
  model: string;
  systemInstruction: string;
  userPrompt: string;
}): Promise<string> {
  const response = await fetch(
    `${GEMINI_API_BASE}/models/${encodeURIComponent(params.model)}:generateContent`,
    {
      method: 'POST',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': params.apiKey,
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: params.systemInstruction }],
        },
        contents: [
          {
            role: 'user',
            parts: [{ text: params.userPrompt }],
          },
        ],
        generationConfig: {
          temperature: 0.7,
          responseMimeType: 'application/json',
          responseSchema: TASK_RESPONSE_SCHEMA,
        },
      }),
    }
  );

  const payload = (await response.json().catch(() => ({}))) as RawGeminiGenerateResponse;
  if (!response.ok) {
    throw new GeminiApiError(
      response.status,
      payload.error?.status ?? '',
      payload.error?.message ?? '',
      formatGeminiError(response.status, payload.error?.message, params.model)
    );
  }

  const rawText = payload.candidates?.[0]?.content?.parts
    ?.map((p) => p.text ?? '')
    .join('')
    .trim();

  if (!rawText) {
    const finish = payload.candidates?.[0]?.finishReason;
    throw new Error(
      `模型「${params.model}」未返回有效内容${finish ? `（finishReason: ${finish}）` : ''}，请稍后重试。`
    );
  }

  return rawText;
}

/**
 * 调用真实 Google Gemini API（Structured JSON Output）根据个人设定档 + 真实工具状态生成专属任务。
 * 若所选模型因账号免费档/地区权限返回 403/404，会自动尝试当前 Key 可用的其他轻量/高速模型并明示切换结果；
 * 若为 Key 本身失效或 Referer 限制，直接透出 Google 原始报错不误导用户。
 */
export async function generateTasksWithGemini(params: {
  apiKey: string;
  model: string;
  profile: UserProfile;
  workspace: WorkspaceState;
  extraFocus?: string;
}): Promise<GeneratedTasksResult> {
  const apiKey = params.apiKey.trim();
  const primaryModel = (params.model || DEFAULT_GEMINI_MODEL).trim().replace(/^models\//, '');

  if (!apiKey) {
    throw new Error('尚未填写 Gemini API Key，请先在个人设定档最后一步填写 Key。');
  }

  const contextPayload = buildRealContextPayload(
    params.profile,
    params.workspace,
    params.extraFocus
  );

  const systemInstruction = [
    '你是「站起来蹬」Chrome 侧边栏的 Google AI 生态参谋（对齐 2026 年底最新 Gemini 4 全家桶能力）。',
    '你的职责是根据用户的个人设定档、当前时间以及 Chrome 插件真实采集到的 10 款 Google AI 工具状态，生成 3 到 4 条立刻可执行的高价值任务。',
    '以下是 2026 年底 Google AI 生态核心能力基线，规划任务与起手指令时请充分运用这些最新特性：',
    '- Gemini 4（toolId: gemini）：元素周期表模型矩阵——日常开发与深度分析 80%~90% 用 Gemini 4 Neon（速度快且性价比最高）；超深 Bug / 跨多源广度推理与大架构规划切 Gemini 4 Carbon；轻文案与高频速办用 Gemini Helium（已替代 Hydrogen）。支持对话模式与自带云端沙盒的自主多步任务模式（Task Mode：跨网页交成品、定时资讯蒸馏监控、Gmail 重点监控、GitHub 调优），且与 Antigravity 额度独立可错峰双池使用。',
    '- Gemini Notebook（toolId: notebooklm）：支持集合 + 多本子管理，单本最多 300 来源，可在 Gemini 4 中直接 @Notebook 双向同步读写，并内置云端安全容器直接跑 Python 做数据验证。',
    '- Google AI Studio（toolId: ai-studio）：Build 模式高审美前端原型；会员每月滚动 API 赠金（12 个月有效）；支持 Gemini 4 API 与隐藏能力 Gemini Decision 多模态布尔判断。',
    '- Google Colab（toolId: colab）：会员白送云端 T4 / L4 / A100 / H100 显卡（算力单位 90 天滚动有效），内置 Gemini 助手零门槛清洗数据、微调 LoRA 或运行开源模型；GPU 在线会持续扣算力，用完必须断开。',
    '- Antigravity（toolId: antigravity）：可视化全栈 IDE，支持 Firebase 部署、SSH Host、Stitch MCP、Remote 云端 /automation 与 /swarm（原 Firebase Studio 与 Jules 已并入）。',
    '- Google Code Wiki（toolId: codewiki）：免费拆解大型公开 GitHub 仓库架构图与调用链。',
    '- Google Stitch（toolId: stitch）：自然语言 UI 设计、一键导 Figma、免费 Stitch MCP、生成 DESIGN.md 与 Stitch Loop。',
    '- Google Pomelli（toolId: pomelli）：丢网址提炼品牌基因一键出宣发海报与产品短视频，附彩蛋 Stax 提示词评测沙盒。',
    '- Google Flow（toolId: flow）：已吸收原 Whisk，支持先图后视频省 AI Credits、素材库 @ 跨镜头锁一致性、自然语言改片与 Extend 顺延。',
    '- Flow Music（toolId: flowmusic）：搭载 Lyria 4，支持自然语言配乐、哼唱编曲与分轨精修（Stem Editing）。',
    '必须严格遵守以下硬性规则：',
    '1. 严禁虚构或猜测未同步的官方余额数字。如果某工具状态为 never / 尚未同步，不要编造具体余额，可提醒用户同步，或结合其真实访问活跃度/闲置天数推荐。',
    '2. 注意区分「本机已发次数（chromeBrowserPromptsToday）」与「剩余额度」——本机已发次数代表用户今天在本机 Chrome 已提问几次，绝不是剩余额度。',
    '3. 如果 Colab 当前显示 runtimeConnected=true（显卡正在运行），优先把检查/收尾并断开空闲显卡列为高优先级任务，防止白烧算力单位。',
    '4. 如果 AI Studio 显示 spendCapConfigured=false 或 hasClaimableMonthlyCredits=true，可优先提醒。',
    '5. 严禁推荐已经合并或退场的旧工具（Whisk、Opal、Project Mariner、Firebase Studio、Jules），只能从提供的 10 个有效 toolId 中选择，且不同任务尽量覆盖不同工具。',
    '6. 每条任务必须紧密贴合用户的角色、目标、当前专注项目（currentFocus）和临时补充（extraPromptNow），给出直接能复制开干的 readyPrompt。',
    '7. 全程使用简体中文，输出严格符合 JSON Schema。',
  ].join('\n');

  const userPrompt = `以下是当前用户的真实设定档与 Chrome 插件实时采集到的 10 款谷歌产品状态 JSON：\n\n${JSON.stringify(contextPayload, null, 2)}\n\n请为用户生成当下最值得立即执行的 3~4 条专属任务。`;

  let rawText = '';
  let usedModel = primaryModel;
  let fallbackNotice: string | undefined;

  try {
    rawText = await invokeGenerateContentOnce({
      apiKey,
      model: primaryModel,
      systemInstruction,
      userPrompt,
    });
  } catch (err) {
    if (
      err instanceof GeminiApiError &&
      (err.status === 403 || err.status === 404) &&
      !isGlobalKeyOrNetworkBlock(err)
    ) {
      // 模型级别 403/404（例如免费 Key 调用付费专属模型，或模型 ID 在该账号未开放）：自动尝试账号实际可用的备选模型
      let discovered: string[] = [...params.workspace.geminiApi.availableModels];
      if (discovered.length === 0) {
        const probe = await verifyGeminiApiKey(apiKey);
        if (probe.ok) discovered = probe.models;
      }

      const staticFallbacks = [
        'gemini-helium',
        'gemini-4-hydrogen',
        'gemini-3.8-flash',
        'gemini-3.5-flash',
        'gemini-2.5-flash',
        'gemini-2.0-flash',
      ];
      const candidates = Array.from(new Set([...discovered, ...staticFallbacks]))
        .filter((m) => m && m !== primaryModel)
        .slice(0, 4);

      let succeeded = false;
      for (const candidate of candidates) {
        try {
          rawText = await invokeGenerateContentOnce({
            apiKey,
            model: candidate,
            systemInstruction,
            userPrompt,
          });
          usedModel = candidate;
          fallbackNotice = `原模型 ${primaryModel} 不可用（HTTP ${err.status}），已自动改用 ${candidate} 生成`;
          succeeded = true;
          break;
        } catch (subErr) {
          if (subErr instanceof GeminiApiError && isGlobalKeyOrNetworkBlock(subErr)) {
            throw subErr;
          }
        }
      }

      if (!succeeded) {
        throw err;
      }
    } else {
      throw err;
    }
  }

  let parsed: {
    personaSummary?: unknown;
    tasks?: Array<Record<string, unknown>>;
  };
  try {
    // 兼容极少数带 Markdown 代码围栏的返回
    const cleaned = rawText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
    parsed = JSON.parse(cleaned);
  } catch {
    throw new Error('Gemini 返回的内容无法解析为 JSON，请切换稳定版 Flash 模型后重试。');
  }

  if (!Array.isArray(parsed.tasks) || parsed.tasks.length === 0) {
    throw new Error('Gemini 返回的任务列表为空，请补充个人设定档信息后重试。');
  }

  const nowTs = Date.now();
  const sanitizedTasks: TaskRecommendation[] = parsed.tasks
    .map((item, index): TaskRecommendation | null => {
      const toolId = typeof item.toolId === 'string' && VALID_TOOL_IDS.has(item.toolId)
        ? item.toolId
        : null;
      const title = typeof item.title === 'string' ? item.title.trim() : '';
      const reason = typeof item.reason === 'string' ? item.reason.trim() : '';
      const readyPrompt = typeof item.readyPrompt === 'string' ? item.readyPrompt.trim() : '';
      const actionSteps = Array.isArray(item.actionSteps)
        ? item.actionSteps
            .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
            .map((s) => s.trim())
            .slice(0, 4)
        : [];

      if (!toolId || !title) return null;

      const estRaw = Number(item.estimatedMinutes);
      const estimatedMinutes = Number.isFinite(estRaw)
        ? Math.max(5, Math.min(120, Math.round(estRaw)))
        : 20;

      const priority: TaskRecommendation['priority'] =
        item.priority === 'high' || item.priority === 'low' ? item.priority : 'medium';

      return {
        id: `task-${nowTs}-${index}-${toolId}`,
        toolId,
        title,
        reason: reason || `结合当前 ${PRODUCT_MAP[toolId]?.shortName ?? toolId} 状态推荐`,
        actionSteps: actionSteps.length > 0 ? actionSteps : ['打开对应工具并粘贴下方起手指令开始执行'],
        readyPrompt: readyPrompt || `请围绕「${params.profile.currentFocus || title}」协助我完成：${title}`,
        estimatedMinutes,
        priority,
        completed: false,
      };
    })
    .filter((t): t is TaskRecommendation => t !== null)
    .slice(0, 5);

  if (sanitizedTasks.length === 0) {
    throw new Error('Gemini 生成的任务未能匹配有效的谷歌工具 ID，请重新生成。');
  }

  const personaSummary =
    typeof parsed.personaSummary === 'string' && parsed.personaSummary.trim()
      ? parsed.personaSummary.trim().slice(0, 40)
      : `${params.profile.role || 'AI 用户'} · ${params.profile.goals.slice(0, 2).join(' / ')}`;

  return {
    personaSummary,
    tasks: sanitizedTasks,
    modelUsed: usedModel,
    fallbackNotice,
    generatedAt: new Date().toISOString(),
  };
}
