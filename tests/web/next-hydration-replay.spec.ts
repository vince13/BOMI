/**
 * @jest-environment jsdom
 */
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const repoRoot = path.resolve(__dirname, "../..");
const webDir = path.join(repoRoot, "apps/web");
const nextDir = path.join(webDir, "node_modules/next");
const compiledReactDomCjs = path.join(nextDir, "dist/compiled/react-dom/cjs");

const patchedReactFiles = [
  "react-dom-client.development.js",
  "react-dom-client.production.js",
  "react-dom-profiling.development.js",
  "react-dom-profiling.profiling.js",
];

// Upstream React 19.3.1 hydration replay fix, backported onto Next 15.5.29's
// bundled React 19.2.0-canary for host components resumed after suspension.
const hydrationReplayFix =
  /case 5:\s+resetHooksOnUnwind\((unitOfWork|next)\);\s+var fiber = \1;\s+fiber === hydrationParentFiber &&\s+\(isHydrating\s+\? \(popToNextHostParent\(fiber\),\s+5 === fiber\.tag &&\s+null != fiber\.stateNode &&\s+\(nextHydratableInstance = fiber\.stateNode\)\)\s+: \(popToNextHostParent\(fiber\), \(isHydrating = !0\)\)\);/;

describe("Next 15.5.29 React hydration replay patch", () => {
  it("pins the patched Next version and registers the pnpm patch", () => {
    const rootPackage = JSON.parse(
      fs.readFileSync(path.join(repoRoot, "package.json"), "utf8"),
    ) as {
      pnpm?: { patchedDependencies?: Record<string, string> };
    };
    const webPackage = JSON.parse(fs.readFileSync(path.join(webDir, "package.json"), "utf8")) as {
      dependencies?: Record<string, string>;
    };
    const nextPackage = JSON.parse(fs.readFileSync(path.join(nextDir, "package.json"), "utf8")) as {
      version: string;
    };

    expect(webPackage.dependencies?.next).toBe("15.5.29");
    expect(nextPackage.version).toBe("15.5.29");
    expect(rootPackage.pnpm?.patchedDependencies).toEqual({
      "next@15.5.29": "patches/next@15.5.29.patch",
    });
    expect(fs.existsSync(path.join(repoRoot, "patches/next@15.5.29.patch"))).toBe(true);

    // A frozen pnpm install reads patchedDependencies before the full source copy.
    // The Docker build must copy the patch files first or hosted API deploys fail.
    const dockerfile = fs.readFileSync(path.join(repoRoot, "apps/server/Dockerfile"), "utf8");
    const patchesCopy = dockerfile.indexOf("COPY patches patches");
    const install = dockerfile.indexOf("pnpm install --frozen-lockfile");
    expect(patchesCopy).toBeGreaterThan(-1);
    expect(install).toBeGreaterThan(-1);
    expect(patchesCopy).toBeLessThan(install);
  });

  it("installs the upstream hydration replay fix in every bundled React DOM build", () => {
    for (const file of patchedReactFiles) {
      const source = fs.readFileSync(path.join(compiledReactDomCjs, file), "utf8");
      expect(source).toMatch(hydrationReplayFix);
    }
  });

  it("does not report a hydration mismatch when lazy content resolves in a microtask", async () => {
    const requireFromNext = createRequire(path.join(nextDir, "package.json"));
    const React = requireFromNext("next/dist/compiled/react") as {
      createElement: (
        type: unknown,
        props?: Record<string, unknown> | null,
        ...children: unknown[]
      ) => unknown;
      lazy: (load: () => Promise<{ default: unknown }>) => unknown;
      startTransition: (scope: () => void) => void;
    };
    const ReactDOMClient = requireFromNext("next/dist/compiled/react-dom/client") as {
      hydrateRoot: (
        container: Element,
        initialChildren: unknown,
        options?: { onRecoverableError?: (error: unknown) => void },
      ) => { unmount: () => void };
    };

    const container = document.createElement("div");
    container.innerHTML = "<label>value</label>";
    document.body.appendChild(container);

    const recoverableErrors: string[] = [];
    const consoleErrors: string[] = [];
    const originalConsoleError = console.error;
    console.error = (...args: unknown[]) => {
      consoleErrors.push(args.map(String).join(" "));
    };

    const lazyContent = React.lazy(
      () =>
        new Promise<{ default: string }>((resolve) =>
          queueMicrotask(() => resolve({ default: "value" })),
        ),
    );
    function App() {
      return React.createElement("label", null, lazyContent);
    }

    let root: ReturnType<typeof ReactDOMClient.hydrateRoot> | undefined;
    try {
      React.startTransition(() => {
        root = ReactDOMClient.hydrateRoot(container, React.createElement(App), {
          onRecoverableError(error: unknown) {
            recoverableErrors.push(String((error as Error | undefined)?.message ?? error));
          },
        });
      });

      await new Promise((resolve) => setTimeout(resolve, 100));

      expect(container.innerHTML).toBe("<label>value</label>");
      expect(recoverableErrors).toEqual([]);
      expect(consoleErrors.join("\n")).not.toMatch(/Hydration failed|Minified React error #418/);
    } finally {
      console.error = originalConsoleError;
      root?.unmount();
      container.remove();
    }
  });
});
