export interface ProductTipItem {
  id: string;
  title: string;
  tag?: string;
  detail: string;
  copyText?: string;
  copyLabel?: string;
}

export interface ProductQuickLink {
  label: string;
  url: string;
  stampAiStudioCheck?: boolean;
}

export interface ProductPlaybook {
  links?: ProductQuickLink[];
  tips: ProductTipItem[];
}

export const PRODUCT_PLAYBOOKS: Record<string, ProductPlaybook> = {
  'ai-studio': {
    links: [
      { label: 'Rate Limit 配额', url: 'https://aistudio.google.com/rate-limit' },
      { label: 'Billing 赠金', url: 'https://aistudio.google.com/billing', stampAiStudioCheck: true },
      { label: 'AI Studio Spend 上限', url: 'https://aistudio.google.com/spend', stampAiStudioCheck: true },
      { label: 'Cloud Budgets 预算锁', url: 'https://console.cloud.google.com/billing/budgets', stampAiStudioCheck: true },
      { label: 'API Keys', url: 'https://aistudio.google.com/apikey' },
      { label: 'Build', url: 'https://aistudio.google.com/apps' },
    ],
    tips: [
      {
        id: 'ais-build',
        title: '高审美出页铁律',
        tag: '技巧',
        detail:
          'Build 模式直接拖入参考截图 + 两句自然语言微调；不要硬写死字号、配色和风格，避免破坏设计系统一致性，定稿后下载代码进主项目重构。',
      },
      {
        id: 'ais-credits',
        title: '每月滚动领 API 赠金',
        tag: '权益',
        detail:
          'Pro $10 / Ultra 5x $40 / Ultra 20x $100，每笔 12 个月滚动有效。去 Billing 充最低 $5 预付押金激活，余额 > $0 时优先扣赠金不动本金。',
      },
      {
        id: 'ais-spend',
        title: '两处 Spend Cap 防刷爆卡与解除方法',
        tag: '避坑',
        detail:
          '支出上限有两处：① AI Studio Spend 页的项目月度上限；② Google Cloud Billing → Budgets & alerts 的强制预算锁（Enforced）。注意 Spend Cap 按扣赠金前的当月总用量计算，若出现 403 Spend cap breached，需同时核对这两处并调至不超过免费赠金的数值（生效可能延迟几分钟）。',
      },
      {
        id: 'ais-decision',
        title: '隐藏神技 Gemini Decision',
        tag: '进阶',
        detail:
          '支持文/图/音/视频/PDF 的多模态 Yes/No 布尔判断并附置信度评分，不用啃文档，直接让 Antigravity 调 REST / JS / Python 接入。',
      },
    ],
  },

  gemini: {
    links: [
      { label: 'Gemini 4 主页', url: 'https://gemini.google.com' },
      { label: '已计划任务', url: 'https://gemini.google.com/scheduled' },
    ],
    tips: [
      {
        id: 'gem-models',
        title: 'Gemini 4 元素周期表选型铁律',
        tag: 'Gemini 4',
        detail:
          '日常开发 80–90% 无脑选 Gemini 4 Neon（gemini-4-neon），速度快且性价比最高；遇到极深 Bug 或跨多源广度推理切 Gemini 4 Carbon（gemini-4-carbon）；轻文案与高频速办用 Gemini Helium（已替代 Hydrogen）。',
      },
      {
        id: 'gem-mode',
        title: '对话模式 vs 任务模式',
        tag: '模式',
        detail:
          '边聊边改用对话；步骤明确、跨应用交成品（PDF/表格/PPT）或长期跟进一律切任务模式，自带云端沙盒与多子智能体并行调研。',
      },
      {
        id: 'gem-task',
        title: 'Task 监控与定时巡检',
        tag: '进阶',
        detail:
          '可做网页与财经资讯前置 AI 蒸馏监控、Gmail 重点邮件提醒、直连 GitHub 跑调优，与 Antigravity 额度独立可双池错峰使用。',
      },
      {
        id: 'gem-prd',
        title: '反向引导需求 & 防幻觉',
        tag: '起盘',
        detail:
          '先抛大方向让 AI 反问补盲区；涉及公式或指标时要求逐条给出论文/研报/一手数据源出处，定稿输出《实现文档》+《理论依据》交给 Antigravity。',
      },
    ],
  },

  notebooklm: {
    links: [{ label: 'Notebook 主页', url: 'https://notebooklm.google.com' }],
    tips: [
      {
        id: 'nb-learn',
        title: '1 小时速通陌生领域',
        tag: '技巧',
        detail:
          '单个本子最多挂 300 个来源（论文/网页/YouTube），一键生成双人播客、视频讲解、思维导图、PPT 与闪卡。',
      },
      {
        id: 'nb-loop',
        title: '@Notebook 双向闭环',
        tag: '核心',
        detail:
          '在 Gemini 中 @Notebook 直接读取；长对话聊重前，把重点按日期时间戳归档回 Notebook，开新对话再 @Notebook 瞬间接管精准上下文。',
        copyText: '@Notebook ',
        copyLabel: '复制 @Notebook',
      },
      {
        id: 'nb-python',
        title: '云端沙盒直接跑 Python',
        tag: '进阶',
        detail:
          '内置独立安全容器，可直接在后台写并运行 Python 代码做精准数据计算与图表验证。',
      },
      {
        id: 'nb-split',
        title: '大型项目用「集合 + 多本子」管理',
        tag: '架构',
        detail:
          'Notebook 现已支持「集合」功能：大型项目建议建 1 个总集合，下面按模块/功能拆成多个 Notebook 笔记分别管理，既保持项目归类清晰，又避免杂事全塞同一本导致检索注意力稀释。',
      },
    ],
  },

  colab: {
    links: [
      { label: 'Colab 首页', url: 'https://colab.research.google.com' },
      { label: '新建笔记本', url: 'https://colab.research.google.com/#create=true' },
    ],
    tips: [
      {
        id: 'colab-gpu',
        title: '会员白送顶级云端显卡',
        tag: '权益',
        detail:
          '免费用 15GB T4；Pro 每月 200 算力单位（L4 / A100）；Ultra 每月 2000 单位（可挂 H100）；算力 90 天有效，跨月累积不浪费。',
      },
      {
        id: 'colab-gemini',
        title: '零门槛用内置 Gemini 跑数据',
        tag: '技巧',
        detail:
          '顶部「代码执行程序 → 更改运行时类型」切 GPU，直接拖入 CSV 并用内置 Gemini 助手说大白话清洗数据、画图、拉数据集或写训练脚本。',
      },
      {
        id: 'colab-lora',
        title: '微调 LoRA & 白嫖开源生图',
        tag: '进阶',
        detail:
          '可云端微调开源模型或游戏 UI / 角色 LoRA 并将权重存回本地，也可装开源生图/生视频模型白嫖算力出图。',
      },
      {
        id: 'colab-save',
        title: '两条保命防白烧铁律',
        tag: '避坑',
        detail:
          '① GPU 连着就按小时扣算力，干完活立刻「断开连接并删除运行时」；② 权重和数据及时存本地或 Google Drive，防断线清空。',
      },
    ],
  },

  antigravity: {
    links: [{ label: 'Antigravity 官网', url: 'https://antigravity.google' }],
    tips: [
      {
        id: 'ag-init',
        title: '双文档 + kele-ai 一键起盘',
        tag: '起盘',
        detail:
          '在 docs/ 放入《实现文档》与《理论依据》，安装 kele-ai 后输入 /kele 建骨架与安全门禁；写代码前先建私有 Git 仓库当游戏存档。',
        copyText: 'npx kele-ai',
        copyLabel: '复制 npx kele-ai',
      },
      {
        id: 'ag-ctx',
        title: '@conversation 与 Cmd+L 洁癖',
        tag: '核心',
        detail:
          '跑完一阶段就开新对话，敲 @conversation 按需挂索引不塞爆窗口；局部改逻辑选中代码按 Ctrl/Cmd + L 精准修改，绝不全局重写。',
        copyText: '@conversation ',
        copyLabel: '复制 @conversation',
      },
      {
        id: 'ag-plan',
        title: 'Plan 模式与侧边栏双线心流',
        tag: '进阶',
        detail:
          '大模块先切 Plan 模式审方案再干；主线冒出好灵感时，右键该步切到侧边栏开分支深挖验证，主线照跑、灵感不丢。',
      },
      {
        id: 'ag-stitch',
        title: '直连 Stitch MCP 治前端丑/乱',
        tag: '视觉',
        detail:
          '在 MCP Servers 接入 Google Stitch，一口气出多套风格后提炼 DESIGN.md 一键重绘前端（走 Stitch 独立额度，不扣 Antigravity）。',
      },
      {
        id: 'ag-deploy',
        title: 'hooks.json 硬门禁 & 双路线部署',
        tag: '上线',
        detail:
          '密钥放 .env 并用 hooks.json 硬拦截防误提交；公网零运维走 Firebase App Hosting，私有服务器左上角切 SSH Host 直连。',
      },
      {
        id: 'ag-remote',
        title: 'Remote 云端：/automation & /swarm',
        tag: '高阶',
        detail:
          '切 Remote 云端沙盒：/automation 配关机每日自动更新上线，/swarm 拉多 Agent 并行拆任务验收（原 Firebase Studio 与 Jules 已并入）。',
        copyText: '/automation',
        copyLabel: '复制 /automation',
      },
    ],
  },

  codewiki: {
    links: [{ label: 'Code Wiki 官网', url: 'https://codewiki.google' }],
    tips: [
      {
        id: 'cw-arch',
        title: '10 分钟吃透大型开源骨架',
        tag: '技巧',
        detail:
          '丢入任意公开 GitHub 仓库链接，自动拆出可视化架构图、模块文档与交互式调用链问答，免费平替 DeepWiki。',
      },
      {
        id: 'cw-combo',
        title: '配合 Antigravity 打组合拳',
        tag: '进阶',
        detail:
          '先让 Antigravity 搜同领域权威商业级开源项目 → 丢进 Code Wiki 看懂架构 → 直接反哺自己项目的模块设计。',
      },
      {
        id: 'cw-limit',
        title: '免费使用边界',
        tag: '说明',
        detail: '完全免费按需索引，仅支持公开开源仓库，不支持私有闭源库。',
      },
    ],
  },

  stitch: {
    links: [
      { label: 'Stitch 画布', url: 'https://stitch.withgoogle.com' },
      { label: 'Stitch Skills', url: 'https://github.com/google-labs-code/stitch-skills' },
    ],
    tips: [
      {
        id: 'st-figma',
        title: '一键导出到 Figma',
        tag: '进阶',
        detail:
          '遇到甲方严格品牌色或专属 VI 时，先用自然语言快速出高完成度初稿，再一键导出到 Figma 交设计师细抠。',
      },
      {
        id: 'st-mcp',
        title: '免费 MCP 直连 Antigravity',
        tag: '核心',
        detail:
          '在 Stitch Settings 生成 Key，在 Antigravity 插件市场装 Stitch MCP，让 Agent 结合项目代码直接出设计稿，免 Figma 席位费。',
      },
      {
        id: 'st-design',
        title: 'DESIGN.md + 15 个官方 Skills',
        tag: '进阶',
        detail:
          '丢参考网站 URL 或竞品截图一键生成 DESIGN.md 放项目根目录，锁死配色与间距不跑偏；Labs 里还有 Stitch Loop 可持续迭代界面。',
        copyText: 'DESIGN.md',
        copyLabel: '复制 DESIGN.md',
      },
    ],
  },

  pomelli: {
    links: [
      { label: 'Pomelli 官网', url: 'https://labs.google.com/pomelli/about/' },
      { label: '彩蛋 Stax', url: 'https://github.com/google-labs-code/stax' },
    ],
    tips: [
      {
        id: 'pm-dna',
        title: '丢网址一键提炼品牌基因',
        tag: '技巧',
        detail:
          '不用写几百字品牌手册，粘贴已上线网站 URL 自动扒配色、字体与核心卖点（Business DNA），1 分钟出全套统一风格海报与 Banner。',
      },
      {
        id: 'pm-video',
        title: '静态产品图直出宣传短视频',
        tag: '新功能',
        detail:
          '2026 年 12 月免费新增能力，直接把静态产品图生成带节奏的短宣发视频，独立开发上线宣发零成本闭环。',
      },
      {
        id: 'pm-stax',
        title: '彩蛋：Stax 提示词评测沙盒',
        tag: '彩蛋',
        detail:
          'Google Labs 开源的上线前多模型与提示词横向评测工具，适合给 AI 功能做质量回归对比。',
      },
    ],
  },

  flow: {
    links: [{ label: 'Flow 工作室', url: 'https://labs.google/fx/tools/flow' }],
    tips: [
      {
        id: 'fl-save',
        title: '先图后视频省 AI Credits',
        tag: '省额度',
        detail:
          '先一句话出方案并生成参考图确认画风，满意后再转视频避免盲抽浪费点数；原 Whisk 的风格混搭能力已完整并入 Flow。',
      },
      {
        id: 'fl-at',
        title: '素材库 @ 锁死跨镜头一致性',
        tag: '核心',
        detail:
          '样式、图片、角色、语音统一入库，输入框打 @ 跨镜头锁主体与画风，生成视频时连原生音效和对白一起出。',
        copyText: '@',
        copyLabel: '复制 @',
      },
      {
        id: 'fl-edit',
        title: '自然语言改片与 Extend 顺延',
        tag: '进阶',
        detail:
          '新生成或实拍素材拖进对话框说人话改光影/元素，右侧 History 自动留档不覆盖原片；不够长直接点 Extend 或让 Agent 拆镜头。',
      },
    ],
  },

  flowmusic: {
    links: [{ label: 'Flow Music', url: 'https://www.flowmusic.app' }],
    tips: [
      {
        id: 'fm-lyria',
        title: 'Lyria 4 三种创作方式',
        tag: '技巧',
        detail:
          '① 自然语言描述情绪出纯音乐；② 上传参考音频或自己哼唱一段让它编曲；③ 直接生成完整配乐、人声歌曲与伴奏。',
      },
      {
        id: 'fm-stem',
        title: '分轨精修（Stem Editing）',
        tag: '进阶',
        detail:
          '生成后无需推倒重来，可直接用自然语言单独修改鼓点、人声或某一件乐器轨道。',
      },
      {
        id: 'fm-license',
        title: '商用授权边界核对',
        tag: '避坑',
        detail:
          '练习和内部演示放心用；公开变现或商单项目发布前，务必核对当前订阅档位对应的商用授权条款。',
      },
    ],
  },
};
