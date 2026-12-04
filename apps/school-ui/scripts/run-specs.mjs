// Runs pure-TypeScript *.spec.ts files (no TestBed) with a minimal Jasmine-style API.
// Usage: npm run test:unit
import { build } from 'esbuild';
import { readdirSync, statSync, mkdtempSync, rmSync } from 'node:fs';
import { join, relative } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const srcDir = join(root, 'src');

function findSpecs(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...findSpecs(full));
    else if (name.endsWith('.spec.ts')) out.push(full);
  }
  return out;
}

const tests = [];
const stack = [];
globalThis.describe = (name, fn) => {
  stack.push(name);
  fn();
  stack.pop();
};
globalThis.it = (name, fn) => tests.push({ name: [...stack, name].join(' › '), fn });

function matchers(actual, negate) {
  const check = (pass, message) => {
    if (pass === negate) throw new Error((negate ? 'Expected not: ' : 'Expected: ') + message);
  };
  const show = (v) => JSON.stringify(v);
  return {
    toBe: (expected) => check(Object.is(actual, expected), `${show(actual)} to be ${show(expected)}`),
    toEqual: (expected) => check(isDeepStrictEqual(actual, expected), `${show(actual)} to equal ${show(expected)}`),
    toBeTrue: () => check(actual === true, `${show(actual)} to be true`),
    toBeFalse: () => check(actual === false, `${show(actual)} to be false`),
    toBeTruthy: () => check(!!actual, `${show(actual)} to be truthy`),
    toBeFalsy: () => check(!actual, `${show(actual)} to be falsy`),
    toBeGreaterThan: (n) => check(actual > n, `${show(actual)} > ${n}`),
    toContain: (item) => check(actual?.includes?.(item) ?? false, `${show(actual)} to contain ${show(item)}`),
  };
}
globalThis.expect = (actual) => ({ ...matchers(actual, false), not: matchers(actual, true) });

const specs = findSpecs(srcDir);
const outDir = mkdtempSync(join(tmpdir(), 'school-ui-specs-'));
let failed = 0;
try {
  for (const spec of specs) {
    const outfile = join(outDir, relative(srcDir, spec).replace(/[\\/]/g, '__') + '.mjs');
    await build({ entryPoints: [spec], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'error' });
    tests.length = 0;
    await import(pathToFileURL(outfile).href);
    for (const t of tests) {
      try {
        await t.fn();
        console.log(`  ok   ${t.name}`);
      } catch (err) {
        failed++;
        console.log(`  FAIL ${t.name}\n       ${err.message}`);
      }
    }
  }
} finally {
  rmSync(outDir, { recursive: true, force: true });
}
console.log(failed ? `\n${failed} failing` : `\nall specs passed (${specs.length} files)`);
process.exit(failed ? 1 : 0);
