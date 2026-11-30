const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const yaml = require('js-yaml');
const { stripAccents } = require('../lib/core/utils');

const KIT_ROOT = path.join(__dirname, '..');
const CLI_PATH = path.join(KIT_ROOT, 'bin', 'cli.js');
const TMP_APP = path.join(KIT_ROOT, '.tmp', 'sample-mixed-app');

function setupSampleApp() {
  fs.rmSync(TMP_APP, { recursive: true, force: true });
  fs.mkdirSync(path.join(TMP_APP, 'src', 'views', 'courts'), { recursive: true });
  fs.mkdirSync(path.join(TMP_APP, 'src', 'components'), { recursive: true });
  fs.mkdirSync(path.join(TMP_APP, 'src', 'main', 'java', 'com', 'demo'), { recursive: true });
  fs.mkdirSync(path.join(TMP_APP, 'processes'), { recursive: true });

  fs.writeFileSync(
    path.join(TMP_APP, 'package.json'),
    JSON.stringify({ name: 'sample-mixed-app', version: '1.0.0' }, null, 2)
  );

  // 1. HTML dialog
  fs.writeFileSync(path.join(TMP_APP, 'src', 'views', 'courts', 'CourtReserve.html'), `
<section data-ui-dialog="CourtReserve" data-ui-module="courts">
  <h1 class="view-title">Pickleball Court Reservation</h1>
  <form>
    <input id="courtFeeInput" data-ui-type="inputNumber" placeholder="Court rental fee" data-validate-required="true" />
    <button id="submitReserveBtn" data-ui-type="commandButton" data-action="submitReserve">Confirm Court Booking</button>
  </form>
</section>`);

  // 2. React TSX component
  fs.writeFileSync(path.join(TMP_APP, 'src', 'components', 'AdminLoginPanel.tsx'), `
export function AdminLoginPanel() {
  return (
    <div>
      <input data-testid="adminUserInput" aria-label="Admin username" required />
      <button data-testid="adminLoginBtn" type="submit">Admin Login</button>
    </div>
  );
}`);

  // 3. Java Controller
  fs.writeFileSync(path.join(TMP_APP, 'src', 'main', 'java', 'com', 'demo', 'BookingController.java'), `
@RestController
@RequestMapping("/api/bookings")
public class BookingController {
  @PostMapping("/approve")
  @PreAuthorize("hasRole('ADMIN')")
  public String approveBooking() { return "OK"; }
}`);

  // 4. BPMN 2.0 XML process (copied from examples/)
  fs.copyFileSync(
    path.join(KIT_ROOT, 'examples', 'sample-bpmn', 'court_booking.bpmn'),
    path.join(TMP_APP, 'processes', 'court_booking.bpmn')
  );

  // 5. Optional custom parser extension
  fs.writeFileSync(path.join(TMP_APP, 'custom-extra.js'), `
module.exports = async function() {
  return {
    processes: [{
      name: 'CustomLegacyFlow',
      format: 'custom-dsl',
      path: 'legacy/custom.flow',
      tasks: [{ id: 'T_CUST', type: 'UserTask', name: 'Custom verification', dialog: 'CourtReserve', responsibleRole: 'STAFF' }],
      transitions: [],
      roles: ['STAFF']
    }]
  };
};`);
}

function run() {
  setupSampleApp();

  try {
    // Step 1: Run `qa-specs init`
    execFileSync(process.execPath, [CLI_PATH, 'init'], { cwd: TMP_APP, stdio: 'inherit' });

    const cfgPath = path.join(TMP_APP, 'qa-specs.config.json');
    assert(fs.existsSync(cfgPath), 'qa-specs.config.json should be auto-generated');
    const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf-8'));
    assert(cfg.enableReactScanner === true, 'React scanner should be auto-enabled');
    assert(fs.existsSync(path.join(TMP_APP, '.github', 'instructions', 'run-playwright-code.instructions.md')));
    assert(fs.existsSync(path.join(TMP_APP, 'tests', 'helpers', 'specs-helper.js')));

    // Attach custom parser to prove extensibility
    cfg.customParser = './custom-extra.js';
    fs.writeFileSync(cfgPath, JSON.stringify(cfg, null, 2));

    // Step 2: Run `qa-specs generate`
    execFileSync(process.execPath, [CLI_PATH, 'generate'], { cwd: TMP_APP, stdio: 'inherit' });

    const specsDir = path.join(TMP_APP, 'docs', 'specs', 'codebase');
    const idx = yaml.load(fs.readFileSync(path.join(specsDir, 'ui_components.index.yaml'), 'utf-8'));
    const backend = yaml.load(fs.readFileSync(path.join(specsDir, 'backend_api_rules.yaml'), 'utf-8'));
    const sm = yaml.load(fs.readFileSync(path.join(specsDir, 'state_machine.yaml'), 'utf-8'));

    assert.strictEqual(idx.dialogCount, 2, 'Expected HTML + TSX dialogs');
    assert(fs.existsSync(path.join(specsDir, 'ui', 'CourtReserve.yaml')));
    assert(fs.existsSync(path.join(specsDir, 'ui', 'AdminLoginPanel.yaml')));
    assert.strictEqual(backend.controllerCount, 1, 'Expected Java controller');
    assert.strictEqual(sm.processCount, 2, 'Expected BPMN XML process + customParser process');

    // Verify BPMN XML extracted task & transition condition
    const bpmnProc = sm.processes.find(p => p.name === 'CourtBookingApprovalProcess');
    assert(bpmnProc, 'BPMN process missing');
    assert(bpmnProc.tasks.some(t => t.dialog === 'CourtBookingCalendar'));
    assert(bpmnProc.transitions.some(tr => tr.conditions && tr.conditions.includes('17')));

    // Verify helper resolves shard via keywordMap (array & single-string) and formats missing-keyword error cleanly
    const { resolveShardByKeywords } = require(path.join(TMP_APP, 'tests', 'helpers', 'specs-helper.js'));
    const resolved = resolveShardByKeywords(['courtrentalfee'], specsDir);
    assert.strictEqual(resolved.name, 'CourtReserve');

    const resolvedSingle = resolveShardByKeywords('adminusername', specsDir);
    assert.strictEqual(resolvedSingle.name, 'AdminLoginPanel');

    assert.throws(
      () => resolveShardByKeywords('nonexistentkeyword', specsDir),
      /No shard matched keywords: nonexistentkeyword/
    );

    // Verify diacritic & stroke normalization regression (NFD + d/D)
    assert.strictEqual(stripAccents('Caf\u00e9 \u0110\u1eb7c \u0111\u00f3n'), 'Cafe Dac don');

    console.log('\nSMOKE TEST PASSED: Auto-detect + HTML + React TSX + Java + BPMN XML + Custom Parser + Helper + Diacritics');
  } finally {
    fs.rmSync(path.join(KIT_ROOT, '.tmp'), { recursive: true, force: true });
  }
}

run();
