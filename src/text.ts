// Interface copy in Chinese and English. Generated report content follows the report language.
export type Lang = "zh" | "en";
export type Text = {
  title: string;
  subtitle: string;
  generate: string;
  generating: string;
  copy: string;
  copied: string;
  copyHint: string;
  goodHeading: string;
  nextHeading: string;
  completedHeading: string;
  noCompleted: string;
  nextTodoHeading: string;
  noNextTodo: string;
  nowHeading: string;
  noNow: string;
  doNowMark: string;
  activeHeading: string;
  showAll: (n: number) => string;
  moreActive: (n: number) => string;
  metricDone: string;
  metricActive: string;
  metricOverdue: string;
  scopeNote: string;
  history: string;
  noHistory: string;
  regenerate: string;
  aiNote: string;
  saved: string;
  saveFailed: string;
  panelLabel: string;
  panelCount: (count: string) => string;
  panelOpen: string;
  settingsTitle: string;
  weekStart: string;
  weekStartSub: string;
  monday: string;
  sunday: string;
  scope: string;
  scopeSub: string;
  allTasks: string;
  tone: string;
  toneSub: string;
  formal: string;
  concise: string;
  casual: string;
  aiSwitch: string;
  aiSwitchSub: string;
  reminder: string;
  reminderSub: string;
  reminderUnsupported: string;
  showNow: string;
  showNowSub: string;
  showActive: string;
  showActiveSub: string;
  showUncategorized: string;
  showUncategorizedSub: string;
  keep: string;
  keepSub: string;
  save: string;
};

const ZH: Text = {
  title: "复盘周报",
  subtitle: "把一周的任务记录整理成可复制的 Markdown 周报",
  generate: "生成本周周报",
  generating: "正在生成…",
  copy: "复制周报文本",
  copied: "已复制",
  copyHint: "",
  goodHeading: "做得怎么样",
  nextHeading: "下周该注意什么",
  completedHeading: "本周完成",
  noCompleted: "暂无完成记录",
  nextTodoHeading: "下周待办",
  noNextTodo: "暂无下周待办",
  nowHeading: "现在能做",
  noNow: "暂无现在能做的事",
  doNowMark: "现在可做",
  activeHeading: "未完成事项",
  showAll: (n: number) => `查看全部 ${n} 项`,
  moreActive: (n: number) => `另有 ${n} 项进行中`,
  metricDone: "本周完成",
  metricActive: "进行中",
  metricOverdue: "逾期",
  scopeNote: "当前仅统计所选文件夹，数据可能不完整",
  history: "历史周报",
  noHistory: "还没有历史周报",
  regenerate: "重新生成",
  aiNote: "开启后，事项标题和日期会发送给 AI 服务商",
  saved: "已保存",
  saveFailed: "已生成但未能保存历史",
  panelLabel: "本周已完成",
  panelCount: (count: string) => `本周已完成 ${count} 项`,
  panelOpen: "打开复盘周报",
  settingsTitle: "复盘周报设置",
  weekStart: "周起始日",
  weekStartSub: "周报统计区间的第一天",
  monday: "周一",
  sunday: "周日",
  scope: "统计范围",
  scopeSub: "指定文件夹时不含根目录事项",
  allTasks: "所有事项",
  tone: "输出语气",
  toneSub: "只影响标题措辞，不影响数据",
  formal: "正式",
  concise: "简洁",
  casual: "口语",
  aiSwitch: "AI 复盘（可选）",
  aiSwitchSub: "开启后，事项标题和日期会发送给 AI 服务商；默认关闭",
  reminder: "每周五提醒",
  reminderSub: "周五 18:00 生成并通知；网页端不可用",
  reminderUnsupported: "当前设备不支持通知，已禁用",
  showNow: "显示「现在能做」",
  showNowSub: "显示开始时间已到、且未逾期的事项，默认关闭",
  showActive: "显示「未完成事项」",
  showActiveSub: "在周报里显示本周未完成事项，默认关闭",
  showUncategorized: "显示「未分类」前缀",
  showUncategorizedSub: "复制周报文本时，未分类事项保留【未分类】前缀，默认关闭",
  keep: "历史保留周数",
  keepSub: "超出后按周次淘汰",
  save: "保存",
};

const EN: Text = {
  title: "Weekly Review",
  subtitle: "Turn a week of task history into a copy-ready Markdown report",
  generate: "Generate this week's report",
  generating: "Generating…",
  copy: "Copy report text",
  copied: "Copied",
  copyHint: "",
  goodHeading: "How it went",
  nextHeading: "What to watch next week",
  completedHeading: "Done this week",
  noCompleted: "Nothing completed yet",
  nextTodoHeading: "To do next week",
  noNextTodo: "Nothing planned for next week",
  nowHeading: "Do now",
  noNow: "Nothing to do right now",
  doNowMark: "Do now",
  activeHeading: "Unfinished tasks",
  showAll: (n: number) => `View all ${n} items`,
  moreActive: (n: number) => `${n} more in progress`,
  metricDone: "Done",
  metricActive: "In progress",
  metricOverdue: "Overdue",
  scopeNote: "Only the selected folders are included; data may be incomplete",
  history: "Past reports",
  noHistory: "No past reports yet",
  regenerate: "Regenerate",
  aiNote: "When on, task titles and dates are sent to your AI provider",
  saved: "Saved",
  saveFailed: "Report generated but history could not be saved",
  panelLabel: "Done this week",
  panelCount: (count: string) => `Done this week ${count} items`,
  panelOpen: "Open Weekly Review",
  settingsTitle: "Weekly Review settings",
  weekStart: "Week starts on",
  weekStartSub: "First day of the report range",
  monday: "Monday",
  sunday: "Sunday",
  scope: "Scope",
  scopeSub: "A chosen folder excludes tasks at the root",
  allTasks: "All tasks",
  tone: "Tone",
  toneSub: "Changes headings only, never the data",
  formal: "Formal",
  concise: "Concise",
  casual: "Casual",
  aiSwitch: "AI review (optional)",
  aiSwitchSub: "When on, task titles and dates are sent to your AI provider; off by default",
  reminder: "Friday reminder",
  reminderSub: "Generate and notify at 18:00 on Friday; unavailable on the web",
  reminderUnsupported: "Notifications are unavailable here; disabled",
  showNow: "Show \"Do now\"",
  showNowSub: "Show tasks already started and not overdue; off by default",
  showActive: "Show \"Unfinished tasks\"",
  showActiveSub: "Show unfinished tasks from this week in the report; off by default",
  showUncategorized: "Show \"Uncategorized\" prefix",
  showUncategorizedSub: "Keep the 【未分类】 tag on uncategorized tasks in copied text; off by default",
  keep: "Weeks to keep",
  keepSub: "Older weeks are dropped",
  save: "Save",
};

export const langOf = (): Lang => (nt.context.language === "en" ? "en" : "zh");
export const say = (lang: Lang = langOf()): Text => (lang === "en" ? EN : ZH);
