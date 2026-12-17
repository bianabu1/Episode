import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { findRawValues } from './check.ts';
import {
  buildCss,
  buildTs,
  type ColorTokens,
  type ScaleTokens,
  type TypographyTokens,
} from './generate.ts';

const repoRoot = resolve(import.meta.dirname, '../../..');
const tokenDir = join(repoRoot, 'design', 'tokens');
const webRoot = join(repoRoot, 'apps', 'web');
const generatedDir = join(webRoot, 'src', 'design');
const featureDirs = [join(webRoot, 'app'), join(webRoot, 'src')];
const checkedExtensions = ['.ts', '.tsx', '.css'];

function readJson<T>(name: string): T {
  return JSON.parse(readFileSync(join(tokenDir, name), 'utf8')) as T;
}

function build(): void {
  const color = readJson<ColorTokens>('color.json');
  const typography = readJson<TypographyTokens>('typography.json');
  const scale = readJson<ScaleTokens>('scale.json');
  writeFileSync(join(generatedDir, 'tokens.css'), buildCss(color, typography, scale));
  writeFileSync(join(generatedDir, 'tokens.ts'), buildTs(color, typography, scale));
  console.log('Generated tokens.css and tokens.ts');
}

function listSourceFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && checkedExtensions.some((ext) => entry.name.endsWith(ext)))
    .map((entry) => join(entry.parentPath, entry.name))
    .filter((file) => !file.startsWith(generatedDir));
}

function check(): number {
  const violations = featureDirs.flatMap((dir) =>
    listSourceFiles(dir).flatMap((file) =>
      findRawValues(readFileSync(file, 'utf8')).map((violation) => ({
        ...violation,
        file: relative(repoRoot, file),
      })),
    ),
  );
  for (const violation of violations) {
    console.error(`${violation.file}:${violation.line} ${violation.rule} "${violation.text}"`);
  }
  if (violations.length > 0) {
    console.error(`${violations.length} raw value(s) found. Use semantic or component tokens instead.`);
    return 1;
  }
  console.log('No raw design values in feature code.');
  return 0;
}

const command = process.argv[2];
if (command === 'build') {
  build();
} else if (command === 'check') {
  process.exitCode = check();
} else {
  console.error('Usage: cli.ts <build|check>');
  process.exitCode = 2;
}
