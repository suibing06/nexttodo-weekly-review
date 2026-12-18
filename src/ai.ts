// Optional AI review. One call, structured JSON, defensive parsing, graceful fallback.
import type { AiReview } from "./week.ts";

export const SYSTEM_PROMPT = [
  "你是 NextTodo 的周报复盘助手。只根据用户给出的本周真实任务数据输出一个 JSON 对象，不要 markdown 代码块，不要解释。",
  "格式：{\"summary\":\"一句话总结\",\"highlights\":[\"亮点\"],\"risks\":[\"延期或阻塞\"],\"next_focus\":[\"下周建议优先的1-3件事\"]}",
  "所有字段都要给；数组里是短句，最多 3 条；不要编造数据里没有的事情。",
].join("\n");

const str = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const list = (v: unknown): string[] =>
  Array.isArray(v) ? v.map((x) => str(x)).filter(Boolean).slice(0, 3) : [];

/** Accepts the `json` field, or a JSON object cut out of a text answer. */
export function parseAiReview(raw: unknown): AiReview | null {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return null;
  const v = raw as Record<string, unknown>;
  const summary = str(v.summary);
  if (!summary) return null;
  return { summary, highlights: list(v.highlights), risks: list(v.risks), next_focus: list(v.next_focus) };
}

export function extractJson(answer: { json?: unknown; text?: string }): unknown {
  if (answer.json !== undefined && answer.json !== null) return answer.json;
  const text = typeof answer.text === "string" ? answer.text : "";
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end <= start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    return null;
  }
}

const MESSAGES = {
  zh: {
    noModel: "未配置 AI 模型，已保留模板周报",
    tooFast: "AI 请求过于频繁或今日次数已用完，已保留模板周报",
    forbidden: "本机未开启 AI 整理，已保留模板周报",
    unsupported: "当前模型不支持该用法，已保留模板周报",
    failed: "AI 暂时不可用，已保留模板周报",
    invalid: "AI 返回内容不符合格式，已保留模板周报",
  },
  en: {
    noModel: "No AI model configured; kept the plain template",
    tooFast: "AI is rate-limited; kept the plain template",
    forbidden: "AI is turned off on this device; kept the plain template",
    unsupported: "The model does not support this; kept the plain template",
    failed: "AI is unavailable; kept the plain template",
    invalid: "AI returned an invalid format; kept the plain template",
  },
};

export async function requestAiReview(
  input: string,
  lang: "zh" | "en" = "zh",
): Promise<{ ok: true; review: AiReview } | { ok: false; message: string }> {
  const m = MESSAGES[lang] ?? MESSAGES.zh;
  try {
    const available = await nt.ai.available();
    if (!available) return { ok: false, message: m.noModel };
    const answer = await nt.ai.complete({
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: input }],
      json: true,
      thinking: "low",
    });
    const review = parseAiReview(extractJson(answer));
    if (!review) return { ok: false, message: m.invalid };
    return { ok: true, review };
  } catch (error) {
    const code = error !== null && typeof error === "object" ? String((error as { code?: unknown }).code ?? "") : "";
    const message = (m as Record<string, string>)[code] ?? m.failed;
    return { ok: false, message };
  }
}
