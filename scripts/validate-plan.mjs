import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv2020 from 'ajv/dist/2020.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const plan = JSON.parse(readFileSync(join(root, 'plan.json'), 'utf8'));
const schema = JSON.parse(readFileSync(join(root, 'docs', 'schemas', 'plan.schema.json'), 'utf8'));

const ajv = new Ajv2020({ allErrors: true });
const validate = ajv.compile(schema);
const errors = validate(plan) ? [] : (validate.errors ?? []).map((e) => `${e.instancePath} ${e.message}`);

const seen = new Set();
for (const task of plan.tasks ?? []) {
  if (seen.has(task.id)) errors.push(`duplicate task id ${task.id}`);
  seen.add(task.id);
}
if (plan.active_task && !seen.has(plan.active_task)) {
  errors.push(`active_task ${plan.active_task} is not a task id`);
}

if (errors.length > 0) {
  for (const error of errors) console.error(`plan.json: ${error}`);
  process.exitCode = 1;
} else {
  console.log(`plan.json valid: ${plan.tasks.length} tasks, ${Object.keys(plan.gate).length} gates`);
}
