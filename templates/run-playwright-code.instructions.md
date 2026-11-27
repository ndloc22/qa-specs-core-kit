---
description: "Playwright AI Testing Guardrails Template — Điền phần [PROJECT_SPECIFIC] theo ứng dụng của team."
---

# AI Playwright Operational Guardrails (Core + Project)

## Core Guardrails (Giữ nguyên cho mọi dự án)

1. **Tận dụng 1 phiên đăng nhập duy nhất:** Bắt đầu từ URL đã xác thực hoặc `.auth/user.json`. Không mở tab mới mất cookie giữa chừng.
2. **Không tự script qua SSO bên ngoài:** Nếu thấy chuyển về trang Login/SSO, dừng lại hoặc đăng nhập chuẩn trước khi tiếp tục.
3. **Cấm chụp full-page accessibility snapshot / base64 screenshot ở mọi bước:** Chỉ khẳng định bằng locator cụ thể (`expect(locator).toBeVisible()`).
4. **Dọn sạch dữ liệu sau khi test (`afterEach`/`beforeEach`)** để tránh làm bẩn môi trường dev/staging chung.
5. **Ground Selector bằng Sharded OpenSpecs (`qa-specs generate`):**
   - **Bước 1:** Tra từ khóa trong `docs/specs/codebase/ui_components.index.yaml` (`keywordMap`).
   - **Bước 2:** Chỉ mở duy nhất `docs/specs/codebase/ui/<DialogName>.yaml` (~1–2 KB). **Cấm đọc** `ui_components.yaml` tổng hoặc quét raw `src/`!
   - **Bước 3:** Kiểm tra `backend_api_rules.yaml` (`@PreAuthorize`, `@Min`, `@Pattern`) và `state_machine.yaml` (Role / Transitions) trước khi test Negative & Role Boundary.

## App-Specific Guardrails ([ĐIỀN THEO DỰ ÁN CỦA TEAM])

- **Login / Portal URL:** `[ĐIỀN URL, vd: http://localhost:3000 hoặc https://qa.company.local]`
- **Nested iFrame (nếu có):** `[ĐIỀN TÊN IFRAME, vd: iframe[name="SidebarMenuFrame"] hoặc "Không dùng iFrame"]`
- **Cơ chế chờ Async AJAX / Loading:** `[ĐIỀN SELECTOR SPINNER, vd: #ajaxLoadingOverlay hidden hoặc PrimeFaces.ajax.Queue.isEmpty()]`
- **Bẫy beforeunload / Popup rời trang:** `[CÓ / KHÔNG — nếu có, gọi window.onbeforeunload = null trước khi điều hướng]`
