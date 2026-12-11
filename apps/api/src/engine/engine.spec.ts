import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * The figures engine is the web app's own code (apps/web/src/domain), copied
 * here because the API image is built without the web app. Only the import
 * paths differ. After changing a web file, refresh the copies with
 *   pnpm --filter @aerosys/api sync:engine
 * and this test checks nobody forgot.
 */
const FILES: Array<[web: string, api: string]> = [
  ['types/models.ts', 'models.ts'],
  ['lib/dates.ts', 'dates.ts'],
  ['domain/assumptions.ts', 'assumptions.ts'],
  ['domain/allowance.ts', 'allowance.ts'],
  ['domain/performance.ts', 'performance.ts'],
  ['domain/health.ts', 'health.ts'],
  ['domain/figures.ts', 'figures.ts'],
];

const webFile = (f: string) => fileURLToPath(new URL(`../../../web/src/${f}`, import.meta.url));
const apiFile = (f: string) => fileURLToPath(new URL(`./${f}`, import.meta.url));

export function toApi(web: string, source: string): string {
  const body = source
    .replace(/from "@\/types\/models"/g, 'from "./models.js"')
    .replace(/from "@\/lib\/dates"/g, 'from "./dates.js"')
    .replace(/from "\.\/places"/g, 'from "../projects/places.js"')
    .replace(/from "\.\/(\w+)"/g, 'from "./$1.js"');
  return `// Copied from apps/web/src/${web} by \`pnpm --filter @aerosys/api sync:engine\`. Edit the web file, not this one.\n${body}`;
}

describe('figures engine', () => {
  it.each(FILES)('apps/web/src/%s is copied unchanged', (web, api) => {
    const expected = toApi(web, readFileSync(webFile(web), 'utf8'));
    if (process.env.SYNC_ENGINE) writeFileSync(apiFile(api), expected);
    expect(readFileSync(apiFile(api), 'utf8')).toBe(expected);
  });
});
