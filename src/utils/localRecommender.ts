import { getQuotaPercent } from '../data/products';
import {
  ExtensionSettings,
  ProductQuota,
  ProductUsageStat,
  TaskRecommendation,
  UserProfile,
} from '../types';

interface CandidateTask extends TaskRecommendation {
  score: number;
}

const OFF_PEAK_HOURS = new Set([0, 1, 2, 3, 4, 5, 6, 23]);

export function generateLocalRecommendations(
  profile: UserProfile,
  products: ProductQuota[],
  usageStats: Record<string, ProductUsageStat>,
  settings: ExtensionSettings
): { personaSummary: string; tasks: TaskRecommendation[]; generatedAt: string } {
  const hour = new Date().getHours();
  const isOffPeak = OFF_PEAK_HOURS.has(hour);
  const goals = new Set(profile.goals.length > 0 ? profile.goals : ['工作提效']);
  const focus = profile.currentFocus.trim();
  const shortFocus = focus ? `「${focus.slice(0, 14)}${focus.length > 14 ? '…' : ''}」` : '';

  const productMap = new Map(products.map((p) => [p.id, p]));
  const candidates: CandidateTask[] = [];

  const visits = (id: string) => usageStats[id]?.visitsToday ?? 0;

  // 1. High-priority safety reminders
  if (settings.colabSessionActive) {
    const elapsed = settings.colabOpenSince
      ? Math.max(0, Math.floor((Date.now() - new Date(settings.colabOpenSince).getTime()) / 60000))
      : 0;
    candidates.push({
      toolId: 'colab',
      title: '检查并断开空闲 Colab 显卡',
      reason:
        elapsed > 0
          ? `已标记连接 ${elapsed} 分钟，GPU 连着就会持续扣算力单位。`
          : 'Colab 显卡只要处于连接状态就会扣算力单位。',
      actionText: '打开 Colab 确认任务状态，不需要就立刻断开运行时',
      estimatedMinutes: 5,
      score: 120,
    });
  }

  if (!settings.aiStudioSpendCapSet) {
    candidates.push({
      toolId: 'ai-studio',
      title: '设置 AI Studio 每月支出上限',
      reason: '目前尚未标记设置月度上限，避免意外超额扣费。',
      actionText: '前往支出页设好月上限，顺手查看滚动赠金余额',
      estimatedMinutes: 5,
      score: 110,
    });
  }

  // 2. Learning / Knowledge loop (NotebookLM)
  const nb = productMap.get('notebooklm');
  if (nb) {
    const nbRemain = Math.max(0, Math.round(100 - getQuotaPercent(nb)));
    if (goals.has('学习进阶') || nbRemain >= settings.notebookLearningThreshold) {
      const target = settings.notebookLearningGoal || shortFocus || '一个想啃下来的新主题';
      candidates.push({
        toolId: 'notebooklm',
        title: `用 Notebook 啃透 ${target}`.slice(0, 20),
        reason: `本地参考剩余 ${nbRemain}%，适合集中做 1 小时深度学习。`,
        actionText: '导入 2–3 篇核心资料，生成思维导图并跑通闭环总结',
        estimatedMinutes: profile.weeklyTime === '<2h' ? 20 : 40,
        score: 75 + (goals.has('学习进阶') ? 25 : 0) + (visits('notebooklm') === 0 ? 12 : 0),
      });
    }
  }

  // 3. Gemini (off-peak / Neon vs Carbon / @Notebook flywheel)
  const gemini = productMap.get('gemini');
  if (gemini) {
    const useCarbon = goals.has('学习进阶') || goals.has('工作提效');
    candidates.push({
      toolId: 'gemini',
      title: isOffPeak ? '趁非高峰用任务模式或深度汇总' : '用 Neon 处理今天的高优任务',
      reason: isOffPeak
        ? `当前 ${String(hour).padStart(2, '0')}:00 处于非高峰期，适合多步任务或长文分析。`
        : useCarbon
          ? '日常开发/问答用 Neon High，遇到复杂汇总再切 Carbon。'
          : '把重复巡检交给任务模式，日常琐事走对话模式。',
      actionText: shortFocus
        ? `在 Gemini 中 @Notebook，围绕 ${shortFocus} 推进下一步`
        : '把一条长对话按时间线整理回 Notebook，形成上下文飞轮',
      estimatedMinutes: 20,
      score:
        70 +
        (isOffPeak ? 22 : 0) +
        (goals.has('工作提效') || goals.has('日常生活') ? 15 : 0) +
        (visits('gemini') === 0 ? 10 : 0),
    });
  }

  // 4. Dev & Builder tools
  if (goals.has('开发做产品') || goals.has('副业赚钱')) {
    candidates.push({
      toolId: 'antigravity',
      title: shortFocus ? `推进 ${shortFocus} 原型` : '用 Antigravity 搭一个可上线小原型',
      reason: '可视化全栈 IDE 自带 Firebase，适合快速验证想法。',
      actionText: '新建或打开当前项目，今天先打通 1 个核心交互页面',
      estimatedMinutes: profile.weeklyTime === '<2h' ? 25 : 45,
      score: 72 + (visits('antigravity') === 0 ? 16 : 0),
    });

    candidates.push({
      toolId: 'stitch',
      title: '用自然语言重画关键界面并导 Figma',
      reason: 'Stitch 适合快速拉出高质感 UI 初稿，省掉手绘线框时间。',
      actionText: '输入一句界面需求生成初稿，导出 Figma 或沉淀 DESIGN.md',
      estimatedMinutes: 20,
      score: 68 + (visits('stitch') === 0 ? 14 : 0),
    });

    candidates.push({
      toolId: 'ai-studio',
      title: '用每月赠金打磨高审美前端原型',
      reason: 'AI Studio 适合快速试做视觉稿和 API 能力验证。',
      actionText: '把一个产品核心页丢进 AI Studio 跑通交互与视觉稿',
      estimatedMinutes: 25,
      score: 66 + (settings.aiStudioSpendCapSet ? 12 : 0) + (visits('ai-studio') === 0 ? 8 : 0),
    });
  }

  // 5. Open-source reading
  if (goals.has('学习进阶') || goals.has('开发做产品')) {
    candidates.push({
      toolId: 'codewiki',
      title: '免费拆解一个优质开源仓库架构',
      reason: '无需耗费付费额度，快速理清大型项目的模块边界。',
      actionText: '挑一个你关注的 GitHub 仓库，看清入口与核心调用链',
      estimatedMinutes: 20,
      score: 62 + (visits('codewiki') === 0 ? 12 : 0),
    });
  }

  // 6. Content creation / Monetization
  if (goals.has('内容创作') || goals.has('副业赚钱')) {
    const flow = productMap.get('flow');
    candidates.push({
      toolId: 'flow',
      title: '用 Flow 串一条 15 秒分镜样片',
      reason:
        flow?.hasRealBalance
          ? `当前已记录用量 ${flow.used}/${flow.limit} ${flow.unit}，适合做高价值成片。`
          : '自然语言做视频改片高效，打开页面即可顺手读取 Credits 点数。',
      actionText: shortFocus
        ? `围绕 ${shortFocus} 写出 3 个镜头脚本并试生成首镜`
        : '用 Whisk/分镜思路先出 1 组统一风格的封面与动态镜头',
      estimatedMinutes: 25,
      score: 74 + (visits('flow') === 0 ? 14 : 0),
    });

    candidates.push({
      toolId: 'pomelli',
      title: '丢一个网址一键出宣发图与短视频',
      reason: '适合把做好的作品或副业落地页快速包装成推广素材。',
      actionText: '粘贴产品/作品链接生成一套社媒图，顺便试试 Stax',
      estimatedMinutes: 15,
      score: 70 + (visits('pomelli') === 0 ? 12 : 0),
    });

    candidates.push({
      toolId: 'flowmusic',
      title: '用 Lyria 4 配一段专属背景音乐',
      reason: '支持自然语言描述情绪与分轨修改，快速补齐视频配乐。',
      actionText: '生成一条 30–60 秒氛围 BGM 并微调鼓点或人声轨道',
      estimatedMinutes: 15,
      score: 60 + (visits('flowmusic') === 0 ? 10 : 0),
    });
  }

  // 7. Everyday life / fallback balance
  if (goals.has('日常生活')) {
    candidates.push({
      toolId: 'gemini',
      title: '整理本周待办与生活自动化清单',
      reason: '把重复查信息、比价或定时提醒交给 Gemini 任务模式。',
      actionText: '建 1 条周期性巡检任务，解放日常重复精力',
      estimatedMinutes: 15,
      score: 68,
    });
  }

  // Deduplicate by toolId (keep highest score per tool) and pick top 4
  const bestByTool = new Map<string, CandidateTask>();
  for (const task of candidates) {
    const prev = bestByTool.get(task.toolId);
    if (!prev || task.score > prev.score) {
      bestByTool.set(task.toolId, task);
    }
  }

  const picked = Array.from(bestByTool.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map(({ score: _score, ...rest }) => rest);

  const roleLabel = profile.role || '探索者';
  const topGoals = Array.from(goals).slice(0, 2).join(' · ');
  const personaSummary = `${roleLabel} · ${topGoals}`;

  return {
    personaSummary,
    tasks: picked,
    generatedAt: new Date().toISOString(),
  };
}
