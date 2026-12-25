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
  dayCount: (n: number) => string;
  nextTodoHeading: string;
  noNextTodo: string;
  activeHeading: string;
  noActive: string;
  metricDone: string;
  metricActive: string;
  metricOverdue: string;
  scopeNote: string;
  trimmedNote: (done: number, active: number) => string;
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
  followNextTodo: string;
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
  reminderDay: string;
  reminderTime: string;
  reminderBody: string;
  weekdays: string[];
  showActive: string;
  showActiveSub: string;
  showUncategorized: string;
  showUncategorizedSub: string;
  showFeedback: string;
  showFeedbackSub: string;
  keep: string;
  keepSub: string;
  save: string;
  feedbackHeading: string;
  feedbackSub: string;
  feedbackCount: (n: number) => string;
  noLog: string;
  copyLog: string;
  openFeedback: string;
  clearLog: string;
  logCopied: string;
  logCopyFailed: string;
  logCleared: string;
  confirmClear: string;
  issueTitle: string;
  issueBody: string;
  openFeedbackFailed: string;
  diagIncluded: string;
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
  dayCount: (n: number) => `${n} 条`,
  nextTodoHeading: "下周待办",
  noNextTodo: "暂无下周待办",
  activeHeading: "未完成 / 逾期",
  noActive: "暂无未完成事项",
  metricDone: "本周完成",
  metricActive: "进行中",
  metricOverdue: "逾期",
  scopeNote: "当前仅统计所选文件夹，数据可能不完整",
  trimmedNote: (done: number, active: number) => `历史存档只保留了部分条目（完成 ${done} 条、进行中 ${active} 条）；点「重新生成」可得到完整内容。`,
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
  weekStartSub: "默认跟随 NextTodo 的「一周的第一天」，也可以固定为周一或周日",
  followNextTodo: "跟随 NextTodo",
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
  reminder: "每周提醒",
  reminderSub: "到设定的周几和几点生成周报并通知；默认周五 18:00，网页端不可用",
  reminderUnsupported: "当前设备不支持通知，已禁用",
  reminderDay: "提醒日",
  reminderTime: "提醒时间",
  reminderBody: "本周周报可以生成了",
  weekdays: ["周一", "周二", "周三", "周四", "周五", "周六", "周日"],
  showActive: "显示「进行中 / 逾期」",
  showActiveSub: "未完成/逾期事项卡片，以及复制文本里的进行中一节；顶部三个数字始终显示。默认关闭",
  showUncategorized: "显示「未分类」前缀",
  showUncategorizedSub: "复制周报文本时，未分类事项保留【未分类】前缀，默认关闭",
  showFeedback: "显示「错误日志与反馈」",
  showFeedbackSub: "仅在周报主页面显示错误日志与反馈区；默认关闭",
  keep: "历史保留周数",
  keepSub: "超出后按周次淘汰",
  save: "保存",
  feedbackHeading: "错误日志与反馈",
  feedbackSub: "遇到问题时，把错误日志复制下来贴到 GitHub 反馈里；日志只含时间、页面、错误信息和插件环境，不记录事项标题，也不会自动联网发送。",
  feedbackCount: (n: number) => `最近 ${n} 条记录`,
  noLog: "暂无错误记录",
  copyLog: "复制错误日志",
  openFeedback: "打开反馈页",
  clearLog: "清空日志",
  logCopied: "错误日志已复制，请粘贴到反馈里",
  logCopyFailed: "复制失败，请手动选择下方的日志文本",
  logCleared: "已清空错误日志",
  confirmClear: "清空所有错误日志？",
  issueTitle: "复盘周报错误反馈",
  issueBody: "请描述遇到的问题；错误日志已复制到剪贴板，请粘贴到下面：\n\n",
  openFeedbackFailed: "无法打开浏览器，请手动访问 GitHub 仓库的 Issues",
  diagIncluded: "含最近一次统计诊断",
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
  dayCount: (n: number) => `${n} items`,
  nextTodoHeading: "To do next week",
  noNextTodo: "Nothing planned for next week",
  activeHeading: "Unfinished / overdue",
  noActive: "Nothing open",
  metricDone: "Done",
  metricActive: "In progress",
  metricOverdue: "Overdue",
  scopeNote: "Only the selected folders are included; data may be incomplete",
  trimmedNote: (done: number, active: number) => `This saved report kept only part of its rows (${done} done, ${active} open); press Regenerate for the full content.`,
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
  weekStartSub: "Follows NextTodo's first day of the week by default; Monday or Sunday can be fixed",
  followNextTodo: "Follow NextTodo",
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
  reminder: "Weekly reminder",
  reminderSub: "Generate and notify on the chosen weekday and time (Friday 18:00 by default); unavailable on the web",
  reminderUnsupported: "Notifications are unavailable here; disabled",
  reminderDay: "Reminder day",
  reminderTime: "Reminder time",
  reminderBody: "This week's report is ready",
  weekdays: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
  showActive: "Show \"In progress / overdue\"",
  showActiveSub: "The unfinished/overdue card and the copied in-progress section; the three top numbers always stay. Off by default",
  showUncategorized: "Show \"Uncategorized\" prefix",
  showUncategorizedSub: "Keep the 【未分类】 tag on uncategorized tasks in copied text; off by default",
  showFeedback: "Show \"Error log & feedback\"",
  showFeedbackSub: "Show the error log & feedback block on the report page only; off by default",
  keep: "Weeks to keep",
  keepSub: "Older weeks are dropped",
  save: "Save",
  feedbackHeading: "Error log & feedback",
  feedbackSub: "When something goes wrong, copy the error log into the GitHub issue; it holds time, page, error text and plugin environment only — no task titles, and nothing is sent automatically.",
  feedbackCount: (n: number) => `${n} recent ${n === 1 ? "entry" : "entries"}`,
  noLog: "No errors logged",
  copyLog: "Copy error log",
  openFeedback: "Open feedback page",
  clearLog: "Clear log",
  logCopied: "Error log copied — paste it into the feedback",
  logCopyFailed: "Copy failed; select the log text below manually",
  logCleared: "Error log cleared",
  confirmClear: "Clear all error log entries?",
  issueTitle: "Weekly Review error report",
  issueBody: "Describe what went wrong; the error log is on your clipboard — paste it below:\n\n",
  openFeedbackFailed: "Could not open the browser; please visit the GitHub Issues page manually",
  diagIncluded: "includes the latest stats diagnostic",
};

export const langOf = (): Lang => (nt.context.language === "en" ? "en" : "zh");
export const say = (lang: Lang = langOf()): Text => (lang === "en" ? EN : ZH);
