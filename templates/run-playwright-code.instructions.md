---
description: "Playwright AI Testing Guardrails Template — Fill in the [PROJECT_SPECIFIC] section for your team's application."
---

# AI Playwright Operational Guardrails (Core + Project)

## Core Guardrails (Keep for all projects)

1. **Reuse a single authenticated session:** Start from the authenticated URL or `.auth/user.json`. Do not open new tabs that drop session cookies mid-flow.
2. **Do not script past external SSO redirects:** If redirected to a Login/SSO page, pause or perform standard authentication before continuing.
3. **Never take full-page accessibility snapshots or base64 screenshots on every step:** Assert with specific locators (e.g., `expect(locator).toBeVisible()`).
4. **Clean up test data (`afterEach`/`beforeEach`)** to avoid polluting shared dev/staging environments.
5. **Ground selectors with Sharded Specs (`qa-specs generate`):**
   - **Step 1:** Look up keywords in `docs/specs/codebase/ui_components.index.yaml` (`keywordMap`).
   - **Step 2:** Open only `docs/specs/codebase/ui/<DialogName>.yaml` (~1–2 KB). **Never read** the monolithic `ui_components.yaml` or scan raw `src/`!
   - **Step 3:** Check `backend_api_rules.yaml` (`@PreAuthorize`, `@Min`, `@Pattern`) and `state_machine.yaml` (Roles / Transitions) before writing Negative & Role Boundary tests.

## App-Specific Guardrails ([FILL IN FOR YOUR TEAM'S PROJECT])

- **Login / Portal URL:** `[FILL IN URL, e.g. http://localhost:3000 or https://qa.company.local]`
- **Nested iFrame (if any):** `[FILL IN IFRAME SELECTOR, e.g. iframe[name="SidebarMenuFrame"] or "No iFrame used"]`
- **Async AJAX / Loading Wait Strategy:** `[FILL IN SPINNER SELECTOR, e.g. #ajaxLoadingOverlay hidden or PrimeFaces.ajax.Queue.isEmpty()]`
- **beforeunload / Leave-Page Dialog Trap:** `[YES / NO — if yes, set window.onbeforeunload = null before navigating]`
