// Delay detection from the change log. Uses the structured `field: "due"` marker when the
// host exposes batch details, so it works in both Chinese and English interfaces.
// Pure of DOM/nt globals: the caller injects the history reader, so it is unit-testable.

export type HistoryBatch = {
  batch: number;
  head: { kind: string; detail: string; task: string | null };
  items?: Array<{ fields: Array<{ field: string }> }>;
};

export type HistoryReader = {
  (opts: { limit: number }): Promise<HistoryBatch[]>;
  (opts: { batch: number }): Promise<HistoryBatch[]>;
};

/** Only these documented kinds can carry a due-date edit; everything else is skipped. */
const EDIT_KINDS = new Set(["task_edited", "task_moved"]);
/** Bound the number of detail reads so a huge history cannot stall report generation. */
const MAX_DETAIL_READS = 60;
/** Legacy fallback for hosts that hide batch details: locale-neutral English token + Chinese word. */
const TEXT_DUE = /due|截止/i;

function changedDue(batch: HistoryBatch): boolean {
  return (batch.items ?? []).some((item) => (item.fields ?? []).some((f) => f.field === "due"));
}

/**
 * Returns task ids whose due date was edited, newest batches first.
 * Falls back to the head text only when a detail read fails or returns no items.
 */
export async function findDelayedTaskIds(history: HistoryReader): Promise<Set<string>> {
  const ids = new Set<string>();
  const logs = await history({ limit: 200 });
  const candidates = logs.filter((b) => b.head.task && EDIT_KINDS.has(b.head.kind)).slice(0, MAX_DETAIL_READS);
  for (const batch of candidates) {
    const id = batch.head.task!;
    if (ids.has(id)) continue;
    try {
      const details = await history({ batch: batch.batch });
      if (!details.length || !details[0].items) {
        if (TEXT_DUE.test(batch.head.detail)) ids.add(id);
        continue;
      }
      if (details.some(changedDue)) ids.add(id);
    } catch {
      if (TEXT_DUE.test(batch.head.detail)) ids.add(id);
    }
  }
  return ids;
}
