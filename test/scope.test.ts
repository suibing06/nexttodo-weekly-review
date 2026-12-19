import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  ALL_SCOPE,
  MAX_CHOOSE_OPTIONS,
  folderIdToScopeValue,
  scopeChoices,
  scopeValueToFolderId,
} from "../src/scope.ts";

/** The host's `options()` / `text()` rules for `nt.ui.choose` (host.tsx). */
function hostAccepts(v: { value: string; label: string }[]): boolean {
  const text = (s: unknown, max: number) =>
    typeof s === "string" && s.trim() !== "" && s.length <= 2 * max && [...s].length <= max;
  if (!Array.isArray(v) || v.length < 1 || v.length > 100) return false;
  if (!v.every((o) => text(o.value, 200) && text(o.label, 100))) return false;
  return new Set(v.map((o) => o.value)).size === v.length;
}

describe("scope select options", () => {
  const folders = [
    { id: "0190-uuid-a", name: "学习" },
    { id: "0190-uuid-b", name: "生活" },
  ];

  test("every option passes the host's nt.ui.choose validation (empty value was the crash)", () => {
    const choices = scopeChoices(folders, "所有事项", null);
    assert.equal(hostAccepts(choices), true);
    assert.deepEqual(choices[0], { value: ALL_SCOPE, label: "所有事项" });
    assert.ok(choices.every((c) => c.value.trim() !== ""));
    assert.equal(new Set(choices.map((c) => c.value)).size, choices.length);
  });

  test("all tasks and chosen folder map both ways; null/empty never become an option value", () => {
    assert.equal(scopeValueToFolderId(ALL_SCOPE), null);
    assert.equal(scopeValueToFolderId(""), null);
    assert.equal(scopeValueToFolderId("0190-uuid-b"), "0190-uuid-b");
    assert.equal(folderIdToScopeValue(null), ALL_SCOPE);
    assert.equal(folderIdToScopeValue("0190-uuid-b"), "0190-uuid-b");
  });

  test("folder names over 100 chars and awkward values are clipped or skipped", () => {
    const long = { id: "0190-uuid-l", name: "长".repeat(150) };
    const dirs = [...folders, long, { id: "", name: "无 id" }, { id: "0190-uuid-n", name: "   " }];
    const choices = scopeChoices(dirs, "所有事项", null);
    assert.equal(hostAccepts(choices), true);
    assert.equal([...(choices.find((c) => c.value === "0190-uuid-l")?.label ?? "")].length, 100);
    assert.ok(!choices.some((c) => c.label === "无 id"));
    assert.equal(choices.find((c) => c.value === "0190-uuid-n")?.label, "0190-uuid-n");
  });

  test("never exceeds the host's 100-option limit, but keeps the chosen folder", () => {
    const many = Array.from({ length: 130 }, (_, i) => ({ id: `id-${i}`, name: `文件夹 ${i}` }));
    const plain = scopeChoices(many, "所有事项", null);
    assert.equal(plain.length, MAX_CHOOSE_OPTIONS);
    assert.equal(hostAccepts(plain), true);

    const picked = scopeChoices(many, "所有事项", "id-129");
    assert.equal(picked.length, MAX_CHOOSE_OPTIONS);
    assert.equal(hostAccepts(picked), true);
    assert.ok(picked.some((c) => c.value === "id-129"));
  });
});
