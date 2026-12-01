import { describe, expect, it } from "vitest";
import { diffFiles, lineKey, parseLineKey, parseUnifiedDiff } from "../review/diffLines";

describe("diff model", () => {
  it("diffs before/after files with after-side line numbers", () => {
    const rows = diffFiles("a\nb\nc\n", "a\nB\nc\nd\n");
    expect(rows.map((r) => `${r.kind}:${r.newNo ?? "-"}:${r.text}`)).toEqual([
      "context:1:a",
      "add:2:B",
      "del:-:b",
      "context:3:c",
      "add:4:d",
    ]);
  });

  it("parses a unified diff and keeps new-side numbers", () => {
    const [f] = parseUnifiedDiff("--- a/x.ts\n+++ b/x.ts\n@@ -3,2 +3,2 @@\n keep\n-old\n+new\n");
    expect(f?.path).toBe("x.ts");
    expect(f?.rows).toEqual([
      { kind: "context", oldNo: 3, newNo: 3, text: "keep" },
      { kind: "del", oldNo: 4, text: "old" },
      { kind: "add", newNo: 4, text: "new" },
    ]);
  });

  it("names a new file from the +++ line", () => {
    const [f] = parseUnifiedDiff("--- /dev/null\n+++ b/new.ts\n@@ -0,0 +1,1 @@\n+x\n");
    expect(f?.path).toBe("new.ts");
    expect(f?.rows[0]).toEqual({ kind: "add", newNo: 1, text: "x" });
  });

  it("round-trips line keys, including paths with #", () => {
    expect(parseLineKey(lineKey("src/a#b.ts", 12))).toEqual({ file: "src/a#b.ts", line: 12 });
    expect(parseLineKey("nope")).toBeNull();
  });
});
