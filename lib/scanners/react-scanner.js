const fs = require('node:fs');
const path = require('node:path');
const { walkFiles, parseAttributes } = require('../core/utils');

/**
 * Lightweight JSX/TSX scanner extracting interactive testids, ids, labels & required flags.
 */
function scanReactComponents(rootDir, uiDirs) {
  const dialogs = [];
  let rawBytes = 0;
  let fileCount = 0;

  for (const rel of uiDirs) {
    const absDir = path.resolve(rootDir, rel);
    const files = walkFiles(absDir, name => /\.(tsx|jsx)$/i.test(name) && !/\.test\.|\.spec\./i.test(name));
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf-8');
      if (!/data-testid=|aria-label=|<button\b|<input\b|<select\b/i.test(content)) continue;

      fileCount++;
      rawBytes += Buffer.byteLength(content, 'utf-8');
      const name = path.basename(file).replace(/\.(tsx|jsx)$/i, '');
      const relPath = path.relative(rootDir, file).split(path.sep).join('/');
      const moduleName = path.basename(path.dirname(file));

      const components = [];
      const tagRe = /<(input|select|textarea|button|Input|Select|Button|TextField|DatePicker)\b([\s\S]*?)>/g;
      let m;
      while ((m = tagRe.exec(content)) !== null) {
        const tag = m[1];
        const attrs = parseAttributes(m[2]);
        const id = attrs['data-testid'] || attrs.id || attrs.name || null;
        if (!id && !attrs['aria-label']) continue;
        components.push({
          id,
          type: attrs.type || tag,
          tag,
          i18nKey: null,
          label: attrs['aria-label'] || attrs.placeholder || attrs.label || id,
          binding: attrs.name || null,
          action: attrs.type === 'submit' ? 'submit' : null,
          required: /\brequired\b/.test(m[2]) || attrs.required === 'true'
        });
      }

      if (components.length > 0) {
        dialogs.push({
          name,
          module: moduleName,
          viewTitle: name,
          path: relPath,
          componentCount: components.length,
          components
        });
      }
    }
  }

  return { dialogs, rawBytes, fileCount };
}

module.exports = { scanReactComponents };
