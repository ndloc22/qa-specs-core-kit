const fs = require('node:fs');
const path = require('node:path');

const IGNORE_DIRS = new Set([
  'node_modules', '.git', 'dist', 'build', 'target', 'out',
  'playwright-report', 'test-results', 'docs'
]);

/**
 * Recursively collects files matching predicate, skipping build/vendor folders.
 */
function walkFiles(dir, predicate, acc = []) {
  if (!dir || !fs.existsSync(dir)) return acc;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (IGNORE_DIRS.has(entry.name) || entry.name.startsWith('.')) continue;
      walkFiles(path.join(dir, entry.name), predicate, acc);
    } else if (entry.isFile() && predicate(entry.name, path.join(dir, entry.name))) {
      acc.push(path.join(dir, entry.name));
    }
  }
  return acc;
}

/**
 * Strips Vietnamese diacritics for deterministic ASCII keyword matching.
 */
function stripAccents(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

/**
 * Parses HTML/XML tag attributes cleanly.
 */
function parseAttributes(raw) {
  const attrs = {};
  const re = /([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let m;
  while ((m = re.exec(raw)) !== null) {
    attrs[m[1]] = m[2] !== undefined ? m[2] : m[3];
  }
  return attrs;
}

module.exports = {
  walkFiles,
  stripAccents,
  parseAttributes
};
