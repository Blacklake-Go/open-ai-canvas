import type { Plugin } from "vite";

const homeModulePaths = ["/src/application.tsx", "/src/layouts/user-layout.tsx", "/src/pages/create/index.tsx", "/src/lib/user-session.ts"];
const workspaceModulePaths = new Map([
    ["/src/lib/user-session.ts", "workspace-session"],
    ["/src/layouts/user-layout.tsx", "workspace-layout"],
    ["/src/pages/create/index.tsx", "workspace-create"],
]);

/** Keep the startup dependency graph together without pulling in lazy routes. */
export function startupChunks(): Plugin {
    const startupModules = new Set<string>();
    const entryModules = new Set<string>();
    const workspaceModules = new Map([...workspaceModulePaths.values()].map((name) => [name, new Set<string>()]));
    return {
        name: "canvas-startup-chunks",
        apply: "build",
        buildEnd(error) {
            if (error) return;
            const visit = (id: string, target: Set<string>) => {
                if (target.has(id)) return;
                target.add(id);
                const info = this.getModuleInfo(id);
                for (const dependency of info?.importedIds || []) visit(dependency, target);
            };
            for (const id of this.getModuleIds()) {
                if (/[\\/]src[\\/]main\.tsx$/.test(id)) visit(id, entryModules);
                if (/[\\/]src[\\/]application\.tsx$/.test(id)) visit(id, startupModules);
                for (const [path, name] of workspaceModulePaths) {
                    if (id.replaceAll("\\", "/").endsWith(path)) visit(id, workspaceModules.get(name)!);
                }
            }
        },
        outputOptions(options) {
            const splitting = typeof options.codeSplitting === "object" ? options.codeSplitting : {};
            return {
                ...options,
                codeSplitting: {
                    ...splitting,
                    groups: [
                        ...(splitting.groups || []),
                        {
                            name: "app-bootstrap",
                            test: (id) => startupModules.has(id) && !entryModules.has(id),
                            // Dedicated framework groups remain authoritative.
                            priority: 5,
                            minSize: 0,
                            includeDependenciesRecursively: false,
                        },
                        // Keep first-interaction dependencies out of unrelated routes and avoid
                        // dozens of separate requests after the entry and locale finish loading.
                        ...[...workspaceModules].map(([name, modules], index) => ({
                            name,
                            test: (id: string) => modules.has(id) && !entryModules.has(id) && !startupModules.has(id),
                            priority: 4 - index,
                            minSize: 0,
                            includeDependenciesRecursively: false,
                        })),
                    ],
                },
            };
        },
        transformIndexHtml: {
            order: "post",
            handler(_html, { bundle }) {
                if (!bundle) return;
                const entryChunks = Object.values(bundle).filter(
                    (chunk) => chunk.type === "chunk" && (chunk.name === "app-bootstrap" || chunk.name === "vendor-react" || workspaceModules.has(chunk.name) || homeModulePaths.some((path) => chunk.facadeModuleId?.replaceAll("\\", "/").endsWith(path))),
                );
                const hints = new Set<string>();
                const styles = new Set<string>();
                for (const chunk of entryChunks) {
                    if (chunk.type !== "chunk") continue;
                    hints.add(chunk.fileName);
                    for (const css of chunk.viteMetadata?.importedCss ?? []) styles.add(css);
                    for (const dependency of chunk.imports) {
                        if (!/^assets\/(app-bootstrap|vendor-antd|workspace-(session|layout|create))\b/.test(dependency)) continue;
                        hints.add(dependency);
                        const dependencyChunk = bundle[dependency];
                        if (dependencyChunk?.type === "chunk") {
                            for (const css of dependencyChunk.viteMetadata?.importedCss ?? []) styles.add(css);
                        }
                    }
                }
                if (!hints.size) return;
                return [
                    {
                        tag: "script",
                        // A preceding stylesheet would delay execution of this inline script.
                        injectTo: "head-prepend",
                        children: `if (location.pathname === "/" || location.pathname === "/create") {
                            for (const path of ${JSON.stringify([...hints])}) {
                                const link = document.createElement("link");
                                link.rel = "modulepreload";
                                link.crossOrigin = "";
                                link.href = "/" + path;
                                document.head.append(link);
                            }
                            for (const path of ${JSON.stringify([...styles])}) {
                                const link = document.createElement("link");
                                link.rel = "preload";
                                link.as = "style";
                                link.crossOrigin = "";
                                link.href = "/" + path;
                                document.head.append(link);
                            }
                        }`,
                    },
                ];
            },
        },
    };
}
