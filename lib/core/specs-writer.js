const fs = require('node:fs');
const path = require('node:path');
const yaml = require('js-yaml');
const { stripAccents } = require('./utils');

function cleanShardDir(shardDir) {
  if (!fs.existsSync(shardDir)) return 0;
  let removed = 0;
  for (const entry of fs.readdirSync(shardDir, { withFileTypes: true })) {
    if (entry.isFile() && entry.name.endsWith('.yaml')) {
      fs.unlinkSync(path.join(shardDir, entry.name));
      removed++;
    }
  }
  return removed;
}

function buildShardFileName(name, used) {
  const base = String(name).replace(/[^a-zA-Z0-9._-]/g, '_') || 'Dialog';
  let candidate = `${base}.yaml`;
  let n = 2;
  while (used.has(candidate.toLowerCase())) {
    candidate = `${base}_${n}.yaml`;
    n++;
  }
  used.add(candidate.toLowerCase());
  return candidate;
}

function addKeywordsFromText(keywordMap, text, dialogName) {
  if (!text) return;
  const normalized = stripAccents(String(text)).toLowerCase().trim();
  if (!normalized || /[{}#]/.test(normalized)) return;

  const compact = normalized.replace(/[^a-z0-9]/g, '');
  if (compact.length >= 3 && compact.length <= 60) {
    if (!keywordMap[compact]) keywordMap[compact] = new Set();
    keywordMap[compact].add(dialogName);
  }

  const parts = normalized.split(/[^a-z0-9]+/).filter(p => p.length >= 2 && p.length <= 40);
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (p.length >= 3) {
      if (!keywordMap[p]) keywordMap[p] = new Set();
      keywordMap[p].add(dialogName);
    }
    if (i + 1 < parts.length) {
      const bigram = p + parts[i + 1];
      if (bigram.length >= 4 && bigram.length <= 50) {
        if (!keywordMap[bigram]) keywordMap[bigram] = new Set();
        keywordMap[bigram].add(dialogName);
      }
    }
  }
}

function buildUiIndex(dialogs, shardFileByDialog) {
  const indexDialogs = [];
  const keywordMap = {};

  for (const d of dialogs) {
    const ids = [];
    const labels = [];
    const buttons = [];
    for (const c of d.components) {
      if (c.id) ids.push(c.id);
      if (c.label) labels.push(c.label);
      if (/button|submit/i.test(String(c.type || '')) && (c.label || c.id)) {
        buttons.push(c.label || c.id);
      }
      addKeywordsFromText(keywordMap, c.id, d.name);
      addKeywordsFromText(keywordMap, c.label, d.name);
      addKeywordsFromText(keywordMap, c.action, d.name);
      if (c.i18nKey) addKeywordsFromText(keywordMap, c.i18nKey.split('/').pop(), d.name);
    }
    addKeywordsFromText(keywordMap, d.name, d.name);
    addKeywordsFromText(keywordMap, d.module, d.name);
    if (d.viewTitle) addKeywordsFromText(keywordMap, d.viewTitle, d.name);

    indexDialogs.push({
      name: d.name,
      module: d.module,
      shardFile: shardFileByDialog.get(d),
      componentCount: d.componentCount,
      ids: Array.from(new Set(ids)),
      labels: Array.from(new Set(labels)),
      buttons: Array.from(new Set(buttons))
    });
  }

  const keywordMapOut = {};
  Object.keys(keywordMap).sort().forEach(k => {
    keywordMapOut[k] = Array.from(keywordMap[k]).sort();
  });

  return {
    schema: 'ui-index/v1',
    generatedAt: new Date().toISOString(),
    shardDir: 'ui/',
    dialogCount: indexDialogs.length,
    dialogs: indexDialogs,
    keywordMap: keywordMapOut
  };
}

/**
 * Writes sharded OpenSpecs YAML artifacts and returns extraction metrics.
 */
function writeSpecsBundle({ outputDir, dialogs, backendSpec, workflowSpec, totalRawBytes, elapsedMs }) {
  fs.mkdirSync(outputDir, { recursive: true });
  dialogs.sort((a, b) => a.name.localeCompare(b.name));

  const generatedAt = new Date().toISOString();
  const totalComponents = dialogs.reduce((s, d) => s + d.componentCount, 0);

  // 1. Flat archive (legacy reference; agent reads shards instead)
  const flatSpec = {
    schema: 'ui-components-flat/v1',
    generatedAt,
    dialogCount: dialogs.length,
    totalComponents,
    dialogs
  };
  const flatYaml = yaml.dump(flatSpec, { lineWidth: 120, noRefs: true });
  fs.writeFileSync(path.join(outputDir, 'ui_components.yaml'), flatYaml, 'utf-8');

  // 2. Clean & write UI shards (ui/<Dialog>.yaml)
  const shardDir = path.join(outputDir, 'ui');
  fs.mkdirSync(shardDir, { recursive: true });
  const removedStaleShards = cleanShardDir(shardDir);
  const usedNames = new Set();
  const shardFileByDialog = new Map();
  let totalShardBytes = 0;

  for (const d of dialogs) {
    const fileName = buildShardFileName(d.name, usedNames);
    shardFileByDialog.set(d, fileName);
    const shardYaml = yaml.dump({
      schema: 'ui-dialog/v1',
      generatedAt,
      name: d.name,
      module: d.module,
      path: d.path,
      componentCount: d.componentCount,
      components: d.components
    }, { lineWidth: 120, noRefs: true });
    totalShardBytes += Buffer.byteLength(shardYaml, 'utf-8');
    fs.writeFileSync(path.join(shardDir, fileName), shardYaml, 'utf-8');
  }

  // 3. Inverted Index
  const indexSpec = buildUiIndex(dialogs, shardFileByDialog);
  const indexYaml = yaml.dump(indexSpec, { lineWidth: 120, noRefs: true });
  fs.writeFileSync(path.join(outputDir, 'ui_components.index.yaml'), indexYaml, 'utf-8');

  // 4. Backend & State Machine specs
  const javaYaml = yaml.dump(backendSpec, { lineWidth: 120, noRefs: true });
  fs.writeFileSync(path.join(outputDir, 'backend_api_rules.yaml'), javaYaml, 'utf-8');

  const smYaml = yaml.dump(workflowSpec, { lineWidth: 120, noRefs: true });
  fs.writeFileSync(path.join(outputDir, 'state_machine.yaml'), smYaml, 'utf-8');

  // 5. Reverse-grounding file (created once)
  const livePath = path.join(outputDir, 'live_grounded_components.yaml');
  if (!fs.existsSync(livePath)) {
    fs.writeFileSync(livePath, yaml.dump({
      generatedAt,
      origin: 'reverse-grounding',
      recordings: []
    }), 'utf-8');
  }

  const flatBytes = Buffer.byteLength(flatYaml, 'utf-8');
  const avgShardBytes = dialogs.length > 0 ? Math.round(totalShardBytes / dialogs.length) : 0;
  const rawEstimatedTokens = Math.max(1, Math.round(totalRawBytes / 4));
  const flatEstimatedTokens = Math.max(1, Math.round(flatBytes / 4));
  const avgShardTokens = Math.round(avgShardBytes / 4);

  const metrics = {
    elapsedMs,
    aiTokensCost: 0,
    htmlDialogsCount: dialogs.length,
    totalComponents,
    keywordCount: Object.keys(indexSpec.keywordMap).length,
    processCount: workflowSpec.processCount || 0,
    taskCount: workflowSpec.taskCount || 0,
    transitionCount: workflowSpec.transitionCount || 0,
    modelCount: backendSpec.modelCount || 0,
    controllerCount: backendSpec.controllerCount || 0,
    serviceCount: backendSpec.serviceCount || 0,
    rawSourceBytes: totalRawBytes,
    rawEstimatedTokens,
    flatYamlBytes: flatBytes,
    flatEstimatedTokens,
    avgShardBytes,
    avgShardTokens,
    removedStaleShards
  };

  fs.writeFileSync(path.join(outputDir, 'extraction_metrics.json'), JSON.stringify(metrics, null, 2), 'utf-8');
  return metrics;
}

module.exports = { writeSpecsBundle };
