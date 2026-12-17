import { readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { Ajv2020 } from 'ajv/dist/2020.js';
import type { ErrorObject } from 'ajv';
import { evaluateFindings, type Finding, type GateResult } from './gate.ts';

const repoRoot = resolve(import.meta.dirname, '../../..');
const schemaPath = join(repoRoot, 'docs', 'schemas', 'findings.schema.json');
const findingsPath = join(repoRoot, 'docs', 'redteam', 'findings.json');

interface FindingsDocument {
  findings: Finding[];
}

function loadAndValidate(): { document: FindingsDocument | null; errors: string[] } {
  const schema = JSON.parse(readFileSync(schemaPath, 'utf8'));
  const document = JSON.parse(readFileSync(findingsPath, 'utf8')) as FindingsDocument;
  const validate = new Ajv2020({ allErrors: true }).compile(schema);
  if (validate(document)) return { document, errors: [] };
  const errors = (validate.errors ?? []).map((error: ErrorObject) => `schema ${error.instancePath || '/'} ${error.message}`);
  return { document: null, errors };
}

function report(result: GateResult, errors: string[]): number {
  for (const error of errors) console.error(error);
  for (const problem of result.invalid) console.error(`invalid ${problem.id}: ${problem.message}`);
  for (const problem of result.blocking) console.error(`blocking ${problem.id}: ${problem.message}`);
  const failures = errors.length + result.invalid.length + result.blocking.length;
  if (failures > 0) {
    console.error(`Red Team gate failed: ${failures} problem(s). Source: ${relative(repoRoot, findingsPath)}`);
    return 1;
  }
  console.log('Red Team gate passed: no open critical or high findings.');
  return 0;
}

const { document, errors } = loadAndValidate();
const result = document ? evaluateFindings(document.findings) : { blocking: [], invalid: [] };
process.exitCode = report(result, errors);
