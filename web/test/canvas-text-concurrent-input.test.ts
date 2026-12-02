import { expect, test } from "bun:test";
import { resolve } from "node:path";

const fixtureTimeoutMs = 15_000;

// React DOM caches browser feature detection on first import. Use a fresh
// runtime so this real-component test is independent of prior SSR suites.
test(
    "真实输入组件的中文组词并发合并、光标与无重试交互",
    async () => {
        const fixture = Bun.spawn([process.execPath, "test", "./test/fixtures/canvas-text-concurrent-input.harness.tsx"], {
            cwd: resolve(import.meta.dir, ".."),
            timeout: fixtureTimeoutMs,
            stdout: "pipe",
            stderr: "pipe",
        });
        const [exitCode, stdout, stderr] = await Promise.all([fixture.exited, new Response(fixture.stdout).text(), new Response(fixture.stderr).text()]);
        const output = stdout + stderr;
        expect(exitCode, output).toBe(0);
        expect(output).toContain("2 pass");
        expect(output).toContain("0 fail");
    },
    fixtureTimeoutMs + 5_000,
);
