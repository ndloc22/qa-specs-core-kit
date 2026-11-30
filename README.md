# qa-specs-core-kit — AI Testing Grounding Integration Guide for Any Project

> 🌐 **Language:** **English (Default)** | [Tiếng Việt](README.vi.md)

> **Objective:** Eliminate the common failure modes where AI agents writing or running Playwright tests guess selectors, fall into iFrame/AJAX/Auth traps, and burn tens of thousands of tokens reading raw source code.  
> **Core Principle:** Run locally (`0` AI tokens, `~100 ms` CPU) to extract source code into **tiny YAML Shards (~1–2 KB/screen)** + an **Inverted Keyword Index** + **Core & App-Specific Guardrails** so AI agents hit the right selectors on the first run.

---

## 1. Built-in Technology & Format Support

You **do not need extra plugins or custom parsers** if your project uses any of the standard formats below (the tool auto-detects files by extension):

| Application Layer | Built-in Formats | Automatically Extracted Metadata |
| :--- | :--- | :--- |
| **UI Templates** | `.html`, `.xhtml` (Plain HTML, PrimeFaces, JSF, Thymeleaf) | `id`, `data-testid`, `widgetVar`, `data-ui-type`, `data-binding`, `action`, `required` (`350`-char lookahead for `field-error` / `<p:message>`) |
| **React / SPA** | `.tsx`, `.jsx` | `data-testid`, `id`, `name`, `aria-label`, `placeholder`, `required`, button/submit actions |
| **Backend Rules** | `.java` (Spring / Jakarta Validation) | API endpoints (`@RequestMapping`, `@Get/@Post/@Put/@Delete`), authorization (`@PreAuthorize`), field validation (`@NotBlank`, `@Min`, `@Max`, `@Pattern`, `@Size`), and `enum` definitions |
| **Workflow / Process** | `.bpmn` (BPMN 2.0 XML for Axon Ivy / Camunda), `.workflow.json`, `.flow.dsl` | Process name, `UserTask`/`ServiceTask` lists, linked dialogs (`formKey`/`dialog`), roles (`lane`/`assignee`), branching conditions (`sequenceFlow`) |
| **Localization (i18n)** | `messages_*.json` | Automatically resolves i18n keys into human-readable labels for ASCII keyword indexing (supports accented multilingual text) |

---

## 2. Team Integration Guide (5 Steps · ~5 Minutes)

### Prerequisites
- **Node.js `>= 18`** installed (verify with `node -v`).
- Access to the **Git URL** of this `qa-specs-core-kit` repository.

---

### Step 1: Install into Your Team's Project

Depending on your project setup, run **one of the 3 options** below from your project root:

- **Option A — Project already has `package.json` (Playwright, React, Angular, Node...):**
  ```bash
  npm install -D git+https://github.com/ndloc22/qa-specs-core-kit.git
  npx qa-specs init
  ```
- **Option B — Standalone Java / Spring Boot / Axon Ivy project (no `package.json`):**
  Run directly via `npx` without creating a Node project:
  ```bash
  npx --yes git+https://github.com/ndloc22/qa-specs-core-kit.git init
  ```
  *(Or create a dedicated subfolder like `qa-e2e/`, run `npm init -y` inside it, and follow Option A.)*
- **Option C — Install from a local clone (if your corporate network restricts direct Git installs):**
  ```bash
  git clone https://github.com/ndloc22/qa-specs-core-kit.git ../qa-specs-core-kit
  npm install -D ../qa-specs-core-kit
  npx qa-specs init
  ```

> **What `qa-specs init` creates automatically:**  
> The CLI scans your repo for UI, Java, and BPMN/Workflow files and generates:
> 1. `qa-specs.config.json` — directory configuration for scanners.
> 2. `.github/instructions/run-playwright-code.instructions.md` — operational guardrails for AI agents.
> 3. `tests/helpers/specs-helper.js` — `resolveShardByKeywords()` runtime helper for Playwright tests.
> 4. Adds `"specs:generate": "qa-specs generate"` to `package.json` (when present).

---

### Step 2: Review `qa-specs.config.json` (30 Seconds)

Open the generated `qa-specs.config.json`. If your project uses non-standard directories that were not auto-detected, update the relative paths in these arrays:

```json
{
  "outputDir": "docs/specs/codebase",
  "uiDirs": ["src/views"],
  "backendDirs": ["src/main"],
  "workflowDirs": ["src/workflow"],
  "i18nDirs": ["src/i18n"],
  "enableReactScanner": false,
  "customParser": null
}
```

**Quick presets for common stacks:**
- **Axon Ivy / PrimeFaces:** set `"uiDirs": ["src_hd"]`, `"backendDirs": ["src"]`, `"workflowDirs": ["processes"]`.
- **Monorepo (React Frontend + Spring Backend):** set `"uiDirs": ["frontend/src"]`, `"backendDirs": ["backend/src/main"]`, `"enableReactScanner": true`.
- **Non-React projects:** keep `"enableReactScanner": false` to avoid scanning unrelated JS/TS files.

---

### Step 3: Fill In the 4 App-Specific Trap Guardrails

Open `.github/instructions/run-playwright-code.instructions.md`, scroll to **`App-Specific Guardrails`**, and replace the 4 `[FILL IN ...]` placeholders to match your application:

1. **Login / Portal URL:** e.g., `http://localhost:8080/portal` or your QA environment URL.
2. **Nested iFrame (if your app uses iFrames):** Specify the menu/workspace iFrame selector (e.g., `iframe[name="MenuFrame"]`), or write `"No iFrame used"`.
3. **Async AJAX / Loading Wait Strategy:** Specify the spinner selector or JS hook (e.g., `#ajaxLoadingOverlay` state `hidden`, `PrimeFaces.ajax.Queue.isEmpty()`, or `waitForResponse`).
4. **`beforeunload` / Leave-Page Confirm Dialog:** State whether `window.onbeforeunload = null` is needed before navigating away.

---

### Step 4: Generate Sharded Specs YAML (`0` Tokens)

Run the following command at the project root:

```bash
npm run specs:generate
# Or without package.json:
npx --yes git+https://github.com/ndloc22/qa-specs-core-kit.git generate
```

The tool runs on local CPU (`~100 ms`) and writes all extracted specs into **`docs/specs/codebase/`**:

| Generated File | Can AI Agent Open? | Purpose |
| :--- | :--- | :--- |
| `ui_components.index.yaml` | **Read / grep allowed** | Look up normalized ASCII keywords (e.g., `courtrentalfee`, `approve`) to locate the exact Dialog name |
| `ui/<DialogName>.yaml` | **Open target shard only** | Lightweight shard (~1–2 KB) containing IDs, labels, types, and required flags for that screen only |
| `backend_api_rules.yaml` | **Read allowed** | Lists API endpoints, role permissions (`@PreAuthorize`), and validation constraints (`@Min`, `@Pattern`) |
| `state_machine.yaml` | **Read allowed** | Lists workflow steps, responsible roles, and transition conditions from `.bpmn` / `.json` / `.dsl` |
| `extraction_metrics.json` | **Metrics only** | Records dialog, Java, and workflow counts plus estimated token savings percentage |
| `ui_components.yaml` | **DO NOT READ (AI)** | Heavy monolithic archive kept for debugging/reference only; guardrails forbid AI from opening it |

> **Git Best Practices for Teams:**
> - **Commit** `docs/specs/codebase/` and `.github/instructions/` to your project repository (and re-run `npm run specs:generate` whenever developers modify UI or APIs).
> - Each `npm run specs:generate` run automatically removes obsolete shards (`cleanShardDir`) so AI agents never read deleted screens.

---

### Step 5: Using Specs When Writing & Running Tests with AI Agents

#### 5A. Standard Daily Prompt for QA (Copilot / Cursor / Antigravity)
When working from a Jira Ticket or plain-text Test Case, paste this prompt to your AI Agent:

```text
Follow `.github/instructions/run-playwright-code.instructions.md`.
Write and run Playwright tests for this scenario: "[PASTE TICKET DESCRIPTION OR TESTCASE.MD HERE]".

Mandatory lookup rules:
1. Search keywords only in `docs/specs/codebase/ui_components.index.yaml` (`keywordMap`).
2. Open only the exact `docs/specs/codebase/ui/<DialogName>.yaml` file matching those keywords.
3. Also read `docs/specs/codebase/backend_api_rules.yaml` and `docs/specs/codebase/state_machine.yaml` to cover Negative cases and Role Boundaries.
4. NEVER read the monolithic `docs/specs/codebase/ui_components.yaml` or scan raw source code in `src/`.
```

#### 5B. Using the Runtime Helper in `.spec.ts` / `.spec.js` Files
`tests/helpers/specs-helper.js` (generated during `init`) lets Playwright tests verify shard metadata at runtime:

```javascript
const { test, expect } = require('@playwright/test');
const { resolveShardByKeywords } = require('../helpers/specs-helper');

test('TC-01: Peak-hour court booking', async ({ page }) => {
  // Resolve exact shard via multi-keyword intersection instead of guessing selectors
  const shard = resolveShardByKeywords(['courtrentalfee', 'pickleball']);
  expect(shard.name).toBe('CourtReserve');

  // Execute Playwright steps using verified IDs from the shard...
});
```

---

## 3. Extending for Proprietary File Formats (`custom-parser.js`)

If your team's project uses file formats not covered by the 4 built-in scanners (e.g., `.vue` UI files, proprietary DSL workflows, C# `.cs` `[Authorize]` controllers, or custom XML):

1. Set `"customParser": "./custom-parser.js"` in `qa-specs.config.json`.
2. Create `custom-parser.js` at the project root using this contract:

```javascript
/**
 * Parse only your project-specific files and return dialogs / processes arrays below.
 * The core kit automatically builds the keywordMap index, YAML shards, and metrics.
 */
module.exports = async function parseCustomFiles(projectRoot, config) {
  return {
    dialogs: [
      // {
      //   name: "ScreenName",
      //   module: "moduleName",
      //   path: "src/views/ScreenName.custom",
      //   componentCount: 1,
      //   components: [
      //     { id: "saveBtn", type: "commandButton", tag: "button", label: "Save", required: false }
      //   ]
      // }
    ],
    processes: [
      // {
      //   name: "ApprovalProcess",
      //   format: "custom-dsl",
      //   path: "processes/ApprovalProcess.xml",
      //   tasks: [{ id: "T1", type: "UserTask", name: "Approve request", dialog: "ScreenName", responsibleRole: "ADMIN" }],
      //   transitions: [],
      //   roles: ["ADMIN"]
      // }
    ],
    rawBytes: 0
  };
};
```

> **30-Second Tip (Ask AI to Generate `custom-parser.js`):**  
> Paste this prompt into the AI Agent inside your team's repository:  
> *"Read Section 3 (`custom-parser.js`) in `qa-specs-core-kit/README.md` and inspect 2 sample files from our repo [paste path to 1 UI file + 1 Workflow/Backend file]. Write a pure Node.js `custom-parser.js` returning the exact `dialogs` and `processes` schema."*

---

## 4. Measuring & Proving Impact After Integration

After running `npm run specs:generate`, open **`docs/specs/codebase/extraction_metrics.json`** to pull metrics for your Tech Lead / PM:
- **`rawEstimatedTokens` vs `avgShardTokens`**: Shows immediate per-screen context reduction (typically **95% – 99.5%** on large applications).
- **Benchmark across `2–3` complex tickets:** Compare AI Agent rework/retry cycles before vs after enabling `run-playwright-code.instructions.md` + Shards.

---

## 5. Troubleshooting

| Issue | Cause & Resolution |
| :--- | :--- |
| **`generate` reports `0 UI Dialogs`** | Check paths in `uiDirs` inside `qa-specs.config.json`; verify HTML/XHTML files contain `<form>`, `data-ui-dialog`, or `<p:` (for React, set `"enableReactScanner": true` and ensure components include `data-testid`, `aria-label`, or `<button>`). |
| **Single keyword returns multiple screens** | Pass multiple keywords to compute their **intersection**: `resolveShardByKeywords(['keyword1', 'keyword2'])`. |
| **`.bpmn` file missing from `state_machine.yaml`** | Verify the file resides under `workflowDirs` and contains a `<bpmn:process>` or `<process>` tag. |
| **AI Agent still tries to scan `src/`** | Reinforce in your prompt: *"Follow `.github/instructions/run-playwright-code.instructions.md`; never read `ui_components.yaml` or raw `src/`"*. |

---

## 6. Core Kit Quality Verification (For Maintainers)

```bash
npm install
npm test
```
Runs the integration smoke test at `test/smoke.test.js` (verifying `init` + `generate` across HTML, React `.tsx`, Java Spring, BPMN `.bpmn` XML, `customParser`, and `specs-helper.js`).
