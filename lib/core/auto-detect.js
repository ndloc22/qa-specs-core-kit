const fs = require('node:fs');
const path = require('node:path');
const { walkFiles } = require('./utils');

function topFolderOf(rootDir, files, fallback) {
  if (!files || files.length === 0) return [];
  const dirs = new Set();
  for (const f of files) {
    const rel = path.relative(rootDir, f).split(path.sep);
    if (rel.length >= 2) {
      // Keep first 2 meaningful segments when under src/
      const prefix = rel[0] === 'src' && rel.length >= 3 ? `${rel[0]}/${rel[1]}` : rel[0];
      dirs.add(prefix);
    } else {
      dirs.add('.');
    }
  }
  return Array.from(dirs).sort();
}

/**
 * Inspects project files and produces a ready-to-use qa-specs.config.json automatically.
 */
function detectProjectConfig(rootDir) {
  const all = walkFiles(rootDir, name => /\.(html|xhtml|tsx|jsx|java|bpmn|dsl|json)$/i.test(name));

  const htmlFiles = all.filter(f => /\.(html|xhtml)$/i.test(f));
  const reactFiles = all.filter(f => /\.(tsx|jsx)$/i.test(f));
  const javaFiles = all.filter(f => f.endsWith('.java'));
  const workflowFiles = all.filter(f => {
    if (/\.(bpmn|dsl)$/i.test(f) || f.endsWith('.workflow.json')) return true;
    if (f.endsWith('.json') && !/messages|package|tsconfig/i.test(path.basename(f))) {
      try {
        return /"processes"\s*:/.test(fs.readFileSync(f, 'utf-8'));
      } catch (_) {
        return false;
      }
    }
    return false;
  });
  const i18nFiles = all.filter(f => /messages.*\.json$/i.test(path.basename(f)));

  return {
    outputDir: 'docs/specs/codebase',
    uiDirs: topFolderOf(rootDir, [...htmlFiles, ...reactFiles]),
    backendDirs: topFolderOf(rootDir, javaFiles),
    workflowDirs: topFolderOf(rootDir, workflowFiles),
    i18nDirs: topFolderOf(rootDir, i18nFiles),
    enableReactScanner: reactFiles.length > 0,
    customParser: null,
    detectedSummary: {
      htmlOrXhtmlFiles: htmlFiles.length,
      reactFiles: reactFiles.length,
      javaFiles: javaFiles.length,
      workflowOrBpmnFiles: workflowFiles.length,
      i18nFiles: i18nFiles.length
    }
  };
}

module.exports = { detectProjectConfig };
