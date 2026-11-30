const fs = require('node:fs');
const path = require('node:path');
const yaml = require('js-yaml');

const DEFAULT_SPECS_DIR = path.resolve(process.cwd(), 'docs/specs/codebase');

/**
 * Resolves the exact UI Shard YAML matching all provided keywords from ui_components.index.yaml.
 * Mirrors the Sharded Specs Guardrail without reading monolithic specs or raw source files.
 */
function resolveShardByKeywords(keywords, specsDir = DEFAULT_SPECS_DIR) {
  const indexPath = path.join(specsDir, 'ui_components.index.yaml');
  const idx = yaml.load(fs.readFileSync(indexPath, 'utf-8'));
  const listInput = Array.isArray(keywords) ? keywords : [keywords];

  let candidates = null;
  for (const rawKw of listInput) {
    const kw = String(rawKw).toLowerCase().replace(/\s+/g, '');
    const list = (idx.keywordMap && idx.keywordMap[kw]) || [];
    candidates = candidates === null ? list : candidates.filter(name => list.includes(name));
  }

  if (!candidates || candidates.length === 0) {
    throw new Error(`No shard matched keywords: ${listInput.join(', ')}`);
  }

  const entry = idx.dialogs.find(d => d.name === candidates[0]);
  return yaml.load(fs.readFileSync(path.join(specsDir, 'ui', entry.shardFile), 'utf-8'));
}

module.exports = { resolveShardByKeywords };
