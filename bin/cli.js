#!/usr/bin/env node
const fs = require('node:fs');
const path = require('node:path');
const { detectProjectConfig } = require('../lib/core/auto-detect');
const { loadI18nMaps, scanHtmlDialogs } = require('../lib/scanners/html-scanner');
const { scanReactComponents } = require('../lib/scanners/react-scanner');
const { scanJavaBackend } = require('../lib/scanners/java-scanner');
const { scanWorkflows } = require('../lib/scanners/workflow-scanner');
const { writeSpecsBundle } = require('../lib/core/specs-writer');

const CWD = process.cwd();
const KIT_ROOT = path.join(__dirname, '..');
const cmd = process.argv[2] || 'help';

function copyTemplateIfMissing(srcRel, destRel) {
  const dest = path.resolve(CWD, destRel);
  if (fs.existsSync(dest)) return false;
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(path.join(KIT_ROOT, 'templates', srcRel), dest);
  return true;
}

function runInit() {
  const detected = detectProjectConfig(CWD);
  const { detectedSummary, ...configToWrite } = detected;

  const configPath = path.join(CWD, 'qa-specs.config.json');
  fs.writeFileSync(configPath, JSON.stringify(configToWrite, null, 2) + '\n', 'utf-8');

  const addedInstr = copyTemplateIfMissing(
    'run-playwright-code.instructions.md',
    '.github/instructions/run-playwright-code.instructions.md'
  );
  const addedHelper = copyTemplateIfMissing(
    'specs-helper.js',
    'tests/helpers/specs-helper.js'
  );

  // Add convenient npm script if package.json exists
  let addedScript = false;
  const pkgPath = path.join(CWD, 'package.json');
  if (fs.existsSync(pkgPath)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
      pkg.scripts = pkg.scripts || {};
      if (!pkg.scripts['specs:generate']) {
        pkg.scripts['specs:generate'] = 'qa-specs generate';
        fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf-8');
        addedScript = true;
      }
    } catch (_) {}
  }

  console.log('================================================================');
  console.log(' qa-specs init · Tự động nhận diện cấu trúc dự án hoàn tất');
  console.log('================================================================');
  console.log('Phát hiện:', JSON.stringify(detectedSummary));
  console.log('Đã tạo:    qa-specs.config.json');
  if (addedInstr) console.log('Đã tạo:    .github/instructions/run-playwright-code.instructions.md');
  if (addedHelper) console.log('Đã tạo:    tests/helpers/specs-helper.js');
  if (addedScript) console.log('Đã thêm:   "specs:generate": "qa-specs generate" vào package.json');
  console.log('----------------------------------------------------------------');
  console.log('Bước tiếp theo: chạy `npx qa-specs generate` (hoặc `npm run specs:generate`)');
  console.log('================================================================');
}

async function runGenerate() {
  const t0 = Date.now();
  const configPath = path.join(CWD, 'qa-specs.config.json');
  const config = fs.existsSync(configPath)
    ? JSON.parse(fs.readFileSync(configPath, 'utf-8'))
    : detectProjectConfig(CWD);

  const uiDirs = config.uiDirs || ['src'];
  const backendDirs = config.backendDirs || [];
  const workflowDirs = config.workflowDirs || [];
  const i18nDirs = config.i18nDirs || uiDirs;

  const i18nMap = loadI18nMaps(CWD, i18nDirs);
  const htmlRes = scanHtmlDialogs(CWD, uiDirs, i18nMap);
  const reactRes = config.enableReactScanner
    ? scanReactComponents(CWD, uiDirs)
    : { dialogs: [], rawBytes: 0, fileCount: 0 };

  let dialogs = [...htmlRes.dialogs, ...reactRes.dialogs];
  let totalRawBytes = htmlRes.rawBytes + reactRes.rawBytes;

  const javaRes = scanJavaBackend(CWD, backendDirs);
  const wfRes = scanWorkflows(CWD, workflowDirs);
  totalRawBytes += javaRes.rawBytes + wfRes.rawBytes;

  // Optional 1-file custom parser hook for proprietary DSL/formats
  if (config.customParser) {
    const parserPath = path.resolve(CWD, config.customParser);
    if (fs.existsSync(parserPath)) {
      const customFn = require(parserPath);
      const customOut = await customFn(CWD, config);
      if (customOut) {
        if (Array.isArray(customOut.dialogs)) dialogs = dialogs.concat(customOut.dialogs);
        if (Array.isArray(customOut.processes)) {
          wfRes.spec.processes.push(...customOut.processes);
          wfRes.spec.processCount = wfRes.spec.processes.length;
          wfRes.spec.taskCount = wfRes.spec.processes.reduce((s, p) => s + (p.tasks || []).length, 0);
          wfRes.spec.transitionCount = wfRes.spec.processes.reduce((s, p) => s + (p.transitions || []).length, 0);
        }
        if (customOut.rawBytes) totalRawBytes += customOut.rawBytes;
      }
    }
  }

  const elapsedMs = Date.now() - t0;
  const outputDir = path.resolve(CWD, config.outputDir || 'docs/specs/codebase');
  const metrics = writeSpecsBundle({
    outputDir,
    dialogs,
    backendSpec: javaRes.spec,
    workflowSpec: wfRes.spec,
    totalRawBytes,
    elapsedMs
  });

  const dropRaw = (100 - (metrics.avgShardTokens / metrics.rawEstimatedTokens) * 100).toFixed(1);
  const dropFlat = (100 - (metrics.avgShardTokens / metrics.flatEstimatedTokens) * 100).toFixed(1);

  console.log('================================================================');
  console.log(' qa-specs generate (0 AI Tokens · Local CPU)');
  console.log('================================================================');
  console.log(`UI Dialogs: ${metrics.htmlDialogsCount} (${metrics.totalComponents} components)`);
  console.log(`Java Rules: ${metrics.modelCount} models, ${metrics.controllerCount} controllers, ${metrics.serviceCount} services`);
  console.log(`Workflows:  ${metrics.processCount} processes (${metrics.taskCount} tasks, ${metrics.transitionCount} transitions)`);
  console.log(`Keywords:   ${metrics.keywordCount} inverted keys`);
  console.log(`CPU Time:   ${elapsedMs} ms  |  AI Token Cost: 0`);
  console.log('----------------------------------------------------------------');
  console.log(`Raw Source: ${(metrics.rawSourceBytes / 1024).toFixed(2)} KB (~${metrics.rawEstimatedTokens.toLocaleString()} tok)`);
  console.log(`Flat YAML:  ${(metrics.flatYamlBytes / 1024).toFixed(2)} KB (~${metrics.flatEstimatedTokens.toLocaleString()} tok)`);
  console.log(`Avg Shard:  ${(metrics.avgShardBytes / 1024).toFixed(2)} KB (~${metrics.avgShardTokens.toLocaleString()} tok)`);
  console.log(`Savings:    -${dropRaw}% vs Raw | -${dropFlat}% vs Flat YAML`);
  console.log('================================================================');
}

if (cmd === 'init') {
  runInit();
} else if (cmd === 'generate') {
  runGenerate().catch(err => {
    console.error(err);
    process.exit(1);
  });
} else {
  console.log('Usage: qa-specs <init | generate>');
}
