export interface RawValueViolation {
  line: number;
  rule: string;
  text: string;
}

const RAW_VALUE_RULES = [
  { rule: 'raw hex color', pattern: /#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b/g },
  { rule: 'raw pixel value', pattern: /\b\d+(?:\.\d+)?px\b/g },
  { rule: 'raw millisecond value', pattern: /\b\d+(?:\.\d+)?ms\b/g },
];

export function findRawValues(source: string): RawValueViolation[] {
  const violations: RawValueViolation[] = [];
  source.split('\n').forEach((lineText, index) => {
    for (const { rule, pattern } of RAW_VALUE_RULES) {
      for (const match of lineText.matchAll(pattern)) {
        violations.push({ line: index + 1, rule, text: match[0] });
      }
    }
  });
  return violations;
}
