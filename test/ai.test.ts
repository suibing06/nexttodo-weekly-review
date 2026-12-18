import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { extractJson, parseAiReview } from "../src/ai.ts";

describe("AI review parsing", () => {
  test("parses the exact required JSON shape", () => {
    const review = parseAiReview({
      summary: "本周完成了重点项目",
      highlights: ["交付初稿", "清理了积压"],
      risks: ["考试复习延后"],
      next_focus: ["交终稿", "安排复习"],
    });
    assert.deepEqual(review, {
      summary: "本周完成了重点项目",
      highlights: ["交付初稿", "清理了积压"],
      risks: ["考试复习延后"],
      next_focus: ["交终稿", "安排复习"],
    });
  });

  test("caps arrays at three short non-empty strings", () => {
    const review = parseAiReview({ summary: " ok ", highlights: ["a", "", 3, "b", "c", "d"], risks: [], next_focus: null });
    assert.deepEqual(review, { summary: "ok", highlights: ["a", "b", "c"], risks: [], next_focus: [] });
  });

  test("rejects malformed answers", () => {
    assert.equal(parseAiReview(null), null);
    assert.equal(parseAiReview([]), null);
    assert.equal(parseAiReview({ highlights: ["x"] }), null);
    assert.equal(parseAiReview({ summary: 42 }), null);
  });

  test("extractJson prefers the json field and survives code fences", () => {
    const obj = { summary: "x" };
    assert.deepEqual(extractJson({ json: obj, text: "{}" }), obj);
    assert.deepEqual(extractJson({ text: "```json\n" + JSON.stringify(obj) + "\n```" }), obj);
    assert.equal(extractJson({ text: "no json here" }), null);
  });
});
