#!/usr/bin/env node
/**
 * Design-system guard (design-system-web.md). Scans src/react-app for legacy styling.
 *
 *   npm run check:ds                 fail (exit 1) if any violation is found
 *   npm run check:ds -- --report     print the summary, always exit 0 (baseline reporting)
 *   npm run check:ds -- --verbose    also list every offending line
 *   npm run check:ds -- --rule=hex   restrict to one rule id
 *
 * Exempt on purpose:
 *   - src/react-app/styles/tokens.css  (the one place raw hex values live)
 *   - TransactionCategories PRESET_COLORS (user-chosen category colors are stored data, not theme)
 *   - letter-spacing in styles/tokens.ts (Latin-only amount/code/card-number styles)
 *   - any line containing `ds-allow:` (must carry a reason)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const scanDir = path.join(root, 'src', 'react-app');

const args = process.argv.slice(2);
const reportOnly = args.includes('--report');
const verbose = args.includes('--verbose');
const onlyRule = (args.find((a) => a.startsWith('--rule=')) || '').slice(7) || null;

const EXCLUDED_FILES = new Set([path.join('src', 'react-app', 'styles', 'tokens.css')]);
const EXCLUDED_LINE_PATTERNS = [/\bPRESET_COLORS\b/, /ds-allow:/];
// Per-file, per-rule exemptions. tokens.ts mirrors the Latin-only amount/code/card-number styles
// from the design system (§3.3), the only styles allowed to carry letter-spacing.
const RULE_EXEMPT_FILES = {
  tracking: new Set([path.join('src', 'react-app', 'styles', 'tokens.ts')]),
};

// Class-name modifiers like `hover:` `md:` `rtl:` `dark:` before a utility.
const M = String.raw`(?:[a-z0-9-]+:)*`;
const B = String.raw`(?<![\w-])`; // not preceded by a word char or hyphen
const E = String.raw`(?![\w-])`; // not followed by a word char or hyphen
const COLOR_UTIL = String.raw`(?:bg|text|border|ring|ring-offset|from|to|via|fill|stroke|divide|placeholder|outline|decoration|accent|caret|shadow)`;
const LEGACY_HUES = String.raw`(?:gray|slate|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)`;

const rules = [
  {
    id: 'hex',
    label: 'raw hex color',
    re: /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![0-9a-zA-Z_-])/,
  },
  { id: 'rgb', label: 'rgb()/rgba()/hsl() color', re: /(?<![\w-])(?:rgba?|hsla?)\(/ },
  {
    id: 'legacy-palette',
    label: 'legacy palette class (gray/blue/accent/primary-NNN/...)',
    re: new RegExp(
      [
        `${B}${M}${COLOR_UTIL}-${LEGACY_HUES}-\\d{2,3}(?:/[\\d.\\[\\]%]+)?${E}`,
        `${B}${M}${COLOR_UTIL}-(?:accent|warning)(?:-\\d{2,3})?(?:/[\\d.\\[\\]%]+)?${E}`,
        `${B}${M}${COLOR_UTIL}-(?:primary|secondary)-\\d{2,3}(?:/[\\d.\\[\\]%]+)?${E}`,
        `${B}${M}(?:bg|text|border|ring|from|to|via|fill|stroke|divide)-surface-(?:alt|card)${E}`,
        `${B}${M}(?:bg|text|border|ring|from|to|via|fill|stroke|divide)-(?:white|black)(?:/[\\d.\\[\\]%]+)?${E}`,
      ].join('|'),
    ),
  },
  {
    id: 'shadow',
    label: 'drop shadow (only shadow-payment-card is allowed)',
    re: new RegExp(
      `${B}${M}(?:drop-)?shadow(?:-(?!payment-card${E})[a-z0-9]+)*${E}(?!\\s*:)|box-?[sS]hadow\\s*:(?!\\s*['"]?none)`,
    ),
  },
  {
    id: 'gradient-glass',
    label: 'gradient / glass / backdrop-blur',
    re: new RegExp(
      `${B}${M}(?:bg-gradient(?:-[a-z]+)*|gradient-(?:primary|accent|dark|surface)|glass(?:-card)?|backdrop-(?:blur|filter)[a-z0-9-]*)${E}|linear-gradient\\(|backdrop-filter`,
    ),
  },
  {
    id: 'physical-direction',
    label: 'physical left/right (use logical start/end)',
    re: new RegExp(
      [
        `${B}${M}-?(?:left|right)-(?:\\d|\\[|px${E}|full${E}|auto${E}|1/2${E})`,
        `${B}${M}(?:ml|mr|pl|pr)-(?:\\d|\\[|px${E}|auto${E})`,
        `${B}${M}-(?:ml|mr)-\\d`,
        `${B}${M}text-(?:left|right)${E}`,
        `${B}${M}border-(?:l|r)(?:-[\\w\\[\\]#.]+)?${E}`,
        `${B}${M}rounded-(?:l|r|tl|tr|bl|br)(?:-[\\w]+)?${E}`,
        `${B}${M}float-(?:left|right)${E}`,
        `${B}${M}(?:space-x|divide-x)(?:-[\\w]+)?${E}`,
        `\\b(?:margin|padding)(?:Left|Right)\\s*:|\\bborder(?:Left|Right)\\s*:|textAlign\\s*:\\s*['"](?:left|right)['"]`,
        `(?:margin|padding|border)-(?:left|right)\\s*:|text-align\\s*:\\s*(?:left|right)`,
      ].join('|'),
    ),
  },
  { id: 'tracking', label: 'letter-spacing / tracking-* (Arabic safe: none except Latin-only styles)', re: new RegExp(`${B}${M}tracking-[a-z]+${E}|letter-spacing\\s*:|letterSpacing\\s*:`) },
  {
    id: 'legacy-radius',
    label: 'legacy radius (use rounded-np-* or rounded-full)',
    re: new RegExp(`${B}${M}rounded(?:-(?:sm|md|lg|xl|2xl|3xl))?${E}`),
  },
  { id: 'lucide', label: 'lucide-react import (use <Icon>)', re: /from\s+['"]lucide-react['"]/ },
];

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.(tsx?|css)$/.test(entry.name) && !entry.name.endsWith('.d.ts')) out.push(full);
  }
  return out;
}

const isComment = (line) => /^\s*(?:\/\/|\/\*|\*)/.test(line);

const hits = new Map(rules.map((r) => [r.id, []]));
const files = walk(scanDir);

for (const file of files) {
  const rel = path.relative(root, file);
  if (EXCLUDED_FILES.has(rel)) continue;
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  lines.forEach((line, index) => {
    if (isComment(line)) return;
    if (EXCLUDED_LINE_PATTERNS.some((p) => p.test(line))) return;
    for (const rule of rules) {
      if (onlyRule && rule.id !== onlyRule) continue;
      if (RULE_EXEMPT_FILES[rule.id]?.has(rel)) continue;
      if (rule.re.test(line)) hits.get(rule.id).push({ rel, line: index + 1, text: line.trim() });
    }
  });
}

let total = 0;
console.log(`NavaPay design-system check: ${files.length} files scanned\n`);
console.log('rule'.padEnd(20) + 'lines'.padStart(7) + '  files  description');
for (const rule of rules) {
  if (onlyRule && rule.id !== onlyRule) continue;
  const list = hits.get(rule.id);
  total += list.length;
  const fileCount = new Set(list.map((h) => h.rel)).size;
  console.log(rule.id.padEnd(20) + String(list.length).padStart(7) + String(fileCount).padStart(7) + '  ' + rule.label);
  if (verbose) {
    for (const h of list) console.log(`    ${h.rel}:${h.line}  ${h.text.slice(0, 140)}`);
  }
}
console.log(`\nTotal violating lines (a line can match several rules): ${total}`);

if (total > 0 && !reportOnly) {
  console.log('FAILED. Run with --verbose to list lines, --report to only print the summary.');
  process.exit(1);
}
console.log(total === 0 ? 'OK: no design-system violations.' : 'Report mode: not failing.');
