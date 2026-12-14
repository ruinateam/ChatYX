import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Machine-checked architecture boundaries.
 *
 * The dependency direction is documented in documents/ARCHITECTURE.md:
 *
 *   routes -> features -> services/config/utils
 *            -> platform adapters
 *
 * This test turns that prose into an executable rule so a future change cannot
 * quietly reintroduce a layer inversion or an import cycle. It intentionally
 * checks imported module paths rather than symbol usage: the file graph is the
 * contract that makes modules independently understandable.
 */

const SRC_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../src");

/**
 * Layers and the layers each one may import. A layer may always import itself
 * unless it is listed without its own name.
 */
const ALLOWED_LAYER_EDGES: Record<string, ReadonlySet<string>> = {
  // Files at `src/` root are the application bootstrap; they only wire global
  // CSS and the base-path helper.
  root: new Set(["root", "routes", "styles", "utils"]),
  routes: new Set([
    "routes",
    "features",
    "components",
    "config",
    "services",
    "utils",
    "styles",
    "i18n",
    "types",
    "lib",
  ]),
  components: new Set([
    "components",
    "config",
    "services",
    "utils",
    "styles",
    "i18n",
    "types",
    "lib",
  ]),
  features: new Set([
    "features",
    "config",
    "services",
    "utils",
    "styles",
    "i18n",
    "types",
    "lib",
  ]),
  services: new Set(["services", "config", "utils", "styles", "types"]),
  config: new Set(["config", "utils", "types"]),
  utils: new Set(["utils", "types"]),
  styles: new Set(["styles", "config", "types"]),
  types: new Set(["types"]),
  i18n: new Set(["i18n"]),
  lib: new Set(["lib"]),
};

type ImportEdge = {
  from: string;
  to: string;
  specifier: string;
};

const SOURCE_EXTENSIONS = [".ts", ".tsx", ".css"];

function walk(directory: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(directory)) {
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) {
      files.push(...walk(path));
    } else if (/\.(ts|tsx)$/.test(entry)) {
      files.push(path);
    }
  }
  return files;
}

function resolveImport(fromFile: string, specifier: string): string | null {
  let base: string;
  if (specifier.startsWith("~/")) {
    base = resolve(SRC_ROOT, specifier.slice(2));
  } else if (specifier.startsWith(".")) {
    base = resolve(dirname(fromFile), specifier);
  } else {
    return null;
  }

  if (/\.(ts|tsx|css)$/.test(base) && exists(base)) return base;
  for (const extension of SOURCE_EXTENSIONS) {
    if (exists(base + extension)) return base + extension;
  }
  for (const extension of SOURCE_EXTENSIONS) {
    const indexFile = join(base, `index${extension}`);
    if (exists(indexFile)) return indexFile;
  }
  return null;
}

function exists(path: string): boolean {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
}

const IMPORT_PATTERN =
  /(?:import|export)[^'"]*from\s*['"]([^'"]+)['"]|import\s*['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)/g;

function collectEdges(): ImportEdge[] {
  const edges: ImportEdge[] = [];
  for (const file of walk(SRC_ROOT)) {
    const from = relative(SRC_ROOT, file).replaceAll("\\", "/");
    const source = readFileSync(file, "utf8");
    for (const match of source.matchAll(IMPORT_PATTERN)) {
      const specifier = match[1] || match[2] || match[3];
      if (!specifier) continue;
      const target = resolveImport(file, specifier);
      if (!target) continue;
      edges.push({
        from,
        to: relative(SRC_ROOT, target).replaceAll("\\", "/"),
        specifier,
      });
    }
  }
  return edges;
}

function layerOf(path: string): string {
  const parts = path.split("/");
  return parts.length === 1 ? "root" : parts[0];
}

const EDGES = collectEdges();

/** Recorded, responsibility-level exceptions. Keep this list short and exact. */
function isAllowedException(edge: ImportEdge): boolean {
  // A shared setup contract may live in the feature's model so the route, the
  // workspace layout and the search all import one definition. Components may
  // depend on that contract; they may not reach into feature behaviour.
  if (
    layerOf(edge.from) === "components" &&
    edge.to.startsWith("features/") &&
    edge.to.startsWith("features/setup/model/")
  ) {
    return true;
  }

  // `config` may depend on a dependency-free storage capability leaf. The
  // reverse direction stays forbidden.
  if (
    layerOf(edge.from) === "config" &&
    edge.to === "services/storage/setupStorage.ts"
  ) {
    return true;
  }

  return false;
}

function findLayerViolations(edges: ImportEdge[]): string[] {
  const violations: string[] = [];
  for (const edge of edges) {
    const fromLayer = layerOf(edge.from);
    const toLayer = layerOf(edge.to);
    if (fromLayer === toLayer) continue;
    if (isAllowedException(edge)) continue;

    const allowed = ALLOWED_LAYER_EDGES[fromLayer];
    if (!allowed) {
      violations.push(`unknown layer "${fromLayer}" in ${edge.from}`);
      continue;
    }
    if (!allowed.has(toLayer)) {
      violations.push(
        `${edge.from} -> ${edge.to} (${edge.specifier}) violates ${fromLayer} -> ${toLayer}`,
      );
    }
  }
  return violations;
}

/** Tarjan's strongly connected components; any component above one node is a cycle. */
function findCycles(edges: ImportEdge[]): string[][] {
  const adjacency = new Map<string, string[]>();
  for (const edge of edges) {
    const targets = adjacency.get(edge.from) ?? [];
    targets.push(edge.to);
    adjacency.set(edge.from, targets);
  }

  let index = 0;
  const indices = new Map<string, number>();
  const lowLinks = new Map<string, number>();
  const stack: string[] = [];
  const onStack = new Set<string>();
  const cycles: string[][] = [];

  const connect = (node: string): void => {
    indices.set(node, index);
    lowLinks.set(node, index);
    index += 1;
    stack.push(node);
    onStack.add(node);

    for (const target of adjacency.get(node) ?? []) {
      if (!indices.has(target)) {
        connect(target);
        lowLinks.set(
          node,
          Math.min(lowLinks.get(node)!, lowLinks.get(target)!),
        );
      } else if (onStack.has(target)) {
        lowLinks.set(node, Math.min(lowLinks.get(node)!, indices.get(target)!));
      }
    }

    if (lowLinks.get(node) !== indices.get(node)) return;
    const component: string[] = [];
    let current: string;
    do {
      current = stack.pop()!;
      onStack.delete(current);
      component.push(current);
    } while (current !== node);
    if (component.length > 1) cycles.push(component.sort());
  };

  for (const node of adjacency.keys()) {
    if (!indices.has(node)) connect(node);
  }
  return cycles;
}

describe("architecture boundaries", () => {
  test("no module imports a layer above its own", () => {
    expect(findLayerViolations(EDGES)).toEqual([]);
  });

  test("the import graph has no cycles", () => {
    expect(findCycles(EDGES)).toEqual([]);
  });

  test("the rule set is actively checking a connected graph", () => {
    // A guard against a silently broken resolver: the graph is expected to be
    // large, and every layer must appear at least as a source.
    expect(EDGES.length).toBeGreaterThan(300);
    const layers = new Set(
      EDGES.flatMap((edge) => [layerOf(edge.from), layerOf(edge.to)]),
    );
    for (const layer of Object.keys(ALLOWED_LAYER_EDGES)) {
      expect(layers.has(layer)).toBe(true);
    }
  });
});
