import { expect, test } from "bun:test";
import { resolve } from "node:path";

test("dedicated tool dialogs preserve drafts, accept handoffs, and isolate accounts", () => {
    const result = Bun.spawnSync([process.execPath, "test", "./test/fixtures/music-tool-dialog-lifecycle.harness.tsx"], { cwd: resolve(import.meta.dir, ".."), stdout: "pipe", stderr: "pipe" });
    if (result.exitCode) console.error(result.stdout.toString(), result.stderr.toString());
    expect(result.exitCode).toBe(0);
}, 30_000);
