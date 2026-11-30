# qa-specs-core-kit — Hướng Dẫn Tích Hợp AI Testing Grounding Cho Mọi Dự Án

> 🌐 **Ngôn ngữ:** [English (Default)](README.md) | **Tiếng Việt**

> **Mục tiêu:** Giải quyết triệt để lỗi AI Agent viết & chạy Playwright hay bị đoán mò selector, vướng bẫy iFrame/AJAX/Auth, và đốt hàng chục nghìn token vì đọc source code thô.  
> **Nguyên lý:** Chạy local (`0` AI tokens, `~100 ms` CPU) để bóc mã nguồn thành **YAML Shards siêu nhỏ (~1–2 KB/màn hình)** + **Inverted Keyword Index** + **Bộ Core + App-Specific Guardrails** hướng dẫn AI chạy trúng đích ngay lần đầu.

---

## 1. Hệ thống hỗ trợ sẵn những công nghệ nào?

Bạn **không cần cài thêm plugin hay viết parser** nếu dự án dùng các định dạng phổ biến sau (tool tự quét theo đuôi file):

| Tầng ứng dụng | Định dạng hỗ trợ sẵn | Dữ liệu được trích xuất tự động |
| :--- | :--- | :--- |
| **Giao diện (UI)** | `.html`, `.xhtml` (HTML thuần, PrimeFaces, JSF, Thymeleaf) | `id`, `data-testid`, `widgetVar`, `data-ui-type`, `data-binding`, `action`, `required` (lookahead `350` ký tự phát hiện `field-error` / `<p:message>`) |
| **React / SPA** | `.tsx`, `.jsx` | `data-testid`, `id`, `name`, `aria-label`, `placeholder`, `required`, button/submit actions |
| **Backend Rules** | `.java` (Spring / Jakarta Validation) | API endpoints (`@RequestMapping`, `@Get/@Post/@Put/@Delete`), phân quyền (`@PreAuthorize`), validate field (`@NotBlank`, `@Min`, `@Max`, `@Pattern`, `@Size`), và `enum` |
| **Workflow / Process** | `.bpmn` (BPMN 2.0 XML cho Axon Ivy / Camunda), `.workflow.json`, `.flow.dsl` | Tên process, danh sách `UserTask`/`ServiceTask`, dialog liên kết (`formKey`/`dialog`), vai trò (`lane`/`assignee`), điều kiện rẽ nhánh (`sequenceFlow`) |
| **Đa ngôn ngữ (i18n)** | `messages_*.json` | Tự giải mã khóa i18n thành nhãn tiếng Việt/Anh dễ tra trong từ khóa |

---

## 2. Hướng Dẫn Tích Hợp Cho Team Mới (5 Bước · ~5 Phút)

### Yêu cầu chuẩn bị
- Máy cài sẵn **Node.js `>= 18`** (kiểm tra bằng `node -v`).
- Có **Git URL** trỏ tới repo `qa-specs-core-kit` này.

---

### Bước 1: Cài đặt vào dự án của Team bạn

Tùy cấu trúc dự án, chọn **1 trong 3 cách** dưới đây tại thư mục gốc dự án của team:

- **Cách A — Dự án đã có `package.json` (Playwright, React, Angular, Node...):**
  ```bash
  npm install -D git+https://github.com/ndloc22/qa-specs-core-kit.git
  npx qa-specs init
  ```
- **Cách B — Dự án thuần Java / Spring Boot / Axon Ivy (chưa có `package.json`):**
  Chạy trực tiếp qua `npx` mà không cần tạo dự án Node mới:
  ```bash
  npx --yes git+https://github.com/ndloc22/qa-specs-core-kit.git init
  ```
  *(Hoặc tạo 1 thư mục con riêng ví dụ `qa-e2e/`, vào đó `npm init -y` rồi cài theo Cách A.)*
- **Cách C — Cài từ thư mục clone sẵn trên máy (nếu mạng nội bộ chặn Git trực tiếp):**
  ```bash
  git clone https://github.com/ndloc22/qa-specs-core-kit.git ../qa-specs-core-kit
  npm install -D ../qa-specs-core-kit
  npx qa-specs init
  ```

> **Kết quả sau lệnh `qa-specs init`:**  
> Tool tự động dò tìm code UI, Java, BPMN/Workflow trong repo bạn và tạo sẵn:
> 1. `qa-specs.config.json` — file cấu hình thư mục cần quét.
> 2. `.github/instructions/run-playwright-code.instructions.md` — bộ luật hướng dẫn AI Agent.
> 3. `tests/helpers/specs-helper.js` — hàm `resolveShardByKeywords()` để dùng trong test Playwright.
> 4. Tự thêm `"specs:generate": "qa-specs generate"` vào `package.json` (nếu có).

---

### Bước 2: Kiểm tra lại `qa-specs.config.json` (Mất 30 giây)

Mở file `qa-specs.config.json` vừa sinh ra. Nếu dự án có thư mục đặc thù chưa được liệt kê đúng, sửa đường dẫn tương đối trong các mảng sau:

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

**Tham khảo cấu hình nhanh cho các stack phổ biến:**
- **Dự án Axon Ivy / PrimeFaces:** đặt `"uiDirs": ["src_hd"]`, `"backendDirs": ["src"]`, `"workflowDirs": ["processes"]`.
- **Dự án Monorepo (React Frontend + Spring Backend):** đặt `"uiDirs": ["frontend/src"]`, `"backendDirs": ["backend/src/main"]`, `"enableReactScanner": true`.
- **Nếu dự án không dùng React:** giữ `"enableReactScanner": false` để tránh quét thừa file JS/TS phụ.

---

### Bước 3: Điền 4 thông tin "bẫy thực tế" của App vào Guardrails

Mở file `.github/instructions/run-playwright-code.instructions.md`, kéo xuống mục **`App-Specific Guardrails`** và thay 4 chỗ `[FILL IN ...]` cho khớp với web của team bạn:

1. **Login / Portal URL:** Ví dụ `http://localhost:8080/portal` hoặc URL QA environment.
2. **Nested iFrame (nếu app dùng iFrame):** Ghi tên iFrame menu/workspace (vd `iframe[name="MenuFrame"]`), hoặc ghi `"No iFrame used"`.
3. **Cơ chế chờ Async AJAX / Loading:** Ghi selector spinner hoặc JS hook (vd `#ajaxLoadingOverlay` trạng thái `hidden`, hoặc `PrimeFaces.ajax.Queue.isEmpty()`, hoặc `waitForResponse`).
4. **Bẫy `beforeunload` / Confirm dialog:** Ghi rõ có cần gán `window.onbeforeunload = null` trước khi chuyển màn hình hay không.

---

### Bước 4: Sinh bộ Specs YAML (`0` Token)

Chạy lệnh sau tại gốc dự án:

```bash
npm run specs:generate
# Hoặc nếu không dùng package.json:
npx --yes git+https://github.com/ndloc22/qa-specs-core-kit.git generate
```

Tool chạy trên CPU (`~100 ms`) và sinh toàn bộ tri thức vào **`docs/specs/codebase/`**:

| File sinh ra | AI Agent có được mở? | Vai trò |
| :--- | :--- | :--- |
| `ui_components.index.yaml` | **Được đọc / grep** | Tra từ khóa tiếng Việt/Anh không dấu (vd `datsan`, `bookcourt`) để lấy đúng tên Dialog |
| `ui/<DialogName>.yaml` | **Chỉ mở file cần thiết** | Shard siêu nhẹ (~1–2 KB) chứa ID, label, type, required của riêng màn hình đó |
| `backend_api_rules.yaml` | **Được đọc** | Biết trước API nào yêu cầu role nào (`@PreAuthorize`) và validate gì (`@Min`, `@Pattern`) |
| `state_machine.yaml` | **Được đọc** | Biết luồng chuyển bước, role được duyệt, điều kiện nhánh từ `.bpmn` / `.json` / `.dsl` |
| `extraction_metrics.json` | **Thống kê** | Ghi số lượng dialogs, Java files, workflows và tỷ lệ % token tiết kiệm được |
| `ui_components.yaml` | **CẤM AI ĐỌC** | File gộp tổng rất nặng (chỉ giữ để tham chiếu/debug), Rule cấm AI mở file này |

> **Khuyến nghị Git cho Team:**
> - **Nên commit** thư mục `docs/specs/codebase/` và `.github/instructions/` lên Git của dự án (nhưng có thể chạy lại `npm run specs:generate` sau mỗi lần dev sửa UI/API).
> - Khi `npm run specs:generate` chạy lại, tool tự động xóa các Shard cũ không còn dùng (`cleanShardDir`) để AI không đọc nhầm màn hình đã xóa.

---

### Bước 5: Sử dụng khi viết & chạy Test Case với AI Agent

#### 5A. Prompt mẫu chuẩn để QA dùng hàng ngày (Copilot / Cursor / Antigravity)
Khi có một Jira Ticket / Test Case viết bằng văn xuôi, hãy dán prompt sau cho AI Agent:

```text
Hãy tuân thủ `.github/instructions/run-playwright-code.instructions.md`.
Thực hiện viết/chạy Playwright test cho kịch bản: "[DÁN MÔ TẢ TICKET HOẶC FILE TESTCASE.MD VÀO ĐÂY]".

Quy tắc tra cứu bắt buộc:
1. Chỉ tra từ khóa trong `docs/specs/codebase/ui_components.index.yaml` (`keywordMap`).
2. Chỉ mở đúng file `docs/specs/codebase/ui/<DialogName>.yaml` khớp với từ khóa đó.
3. Đọc thêm `docs/specs/codebase/backend_api_rules.yaml` và `docs/specs/codebase/state_machine.yaml` để kiểm tra đủ Negative cases và phân quyền Role.
4. TUYỆT ĐỐI KHÔNG đọc `docs/specs/codebase/ui_components.yaml` tổng hay đi quét toàn bộ source code thô trong `src/`.
```

#### 5B. Cách dùng helper trong file test `.spec.ts` / `.spec.js`
File `tests/helpers/specs-helper.js` (tự tạo lúc `init`) giúp code Playwright tự kiểm tra lại sự tồn tại của Shard ngay trong runtime:

```javascript
const { test, expect } = require('@playwright/test');
const { resolveShardByKeywords } = require('../helpers/specs-helper');

test('TC-01: Đặt sân giờ cao điểm', async ({ page }) => {
  // Tra đúng 1 Shard qua giao điểm nhiều từ khóa thay vì đoán selector
  const shard = resolveShardByKeywords(['bookcourt', 'pickleball']);
  expect(shard.name).toBe('CourtReserve');

  // Thực thi Playwright theo ID đã được xác thực trong shard...
});
```

---

## 3. Mở Rộng Cho Dự Án Có Định Dạng File Đặc Thù (`custom-parser.js`)

Nếu dự án của team có loại file mà 4 scanner mặc định chưa hỗ trợ (ví dụ: file UI `.vue`, file cấu hình workflow dạng DSL riêng, backend C# `.cs` `[Authorize]`, hoặc custom XML riêng):

1. Khai báo `"customParser": "./custom-parser.js"` trong `qa-specs.config.json`.
2. Tạo file `custom-parser.js` ngay ở gốc dự án theo khung sau:

```javascript
/**
 * Chỉ cần đọc các file đặc thù của dự án bạn và trả về đúng 2 mảng dialogs / processes dưới đây.
 * Core sẽ tự lo việc đánh chỉ mục keywordMap, chia Shard YAML và tính metrics.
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

> **Mẹo 30 giây (Nhờ AI viết hộ `custom-parser.js`):**  
> Copy prompt này dán vào AI Agent trong repo dự án của team bạn:  
> *"Hãy đọc mục 3 (`custom-parser.js`) trong `qa-specs-core-kit/README.vi.md` và đọc 2 file mẫu thực tế của dự án [dán đường dẫn 1 file UI + 1 file Workflow/Backend đặc thù]. Viết giúp tôi file `custom-parser.js` bằng Node.js thuần trả về đúng schema `dialogs` và `processes`."*

---

## 4. Cách đo & chứng minh hiệu quả sau khi tích hợp

Sau khi chạy `npm run specs:generate`, mở file **`docs/specs/codebase/extraction_metrics.json`** để lấy số liệu báo cáo cho Tech Lead / PM:
- **`rawEstimatedTokens` vs `avgShardTokens`**: Thấy ngay mức giảm context mỗi màn hình (thường giảm **95% – 99.5%** ở các app lớn).
- **So sánh thực chiến trên `2–3` ticket phức tạp:** Đo số lần AI Agent phải chạy lại (rework) trước khi áp dụng Guardrails vs sau khi áp dụng `run-playwright-code.instructions.md` + Shards.

---

## 5. Xử lý lỗi nhanh khi tích hợp (Troubleshooting)

| Vấn đề gặp phải | Nguyên nhân & Cách xử lý |
| :--- | :--- |
| **Chạy `generate` ra `0 UI Dialogs`** | Mở `qa-specs.config.json` kiểm tra lại đường dẫn trong `uiDirs`; đảm bảo file HTML/XHTML có thẻ `<form>`, `data-ui-dialog`, hoặc `<p:` (với React cần bật `"enableReactScanner": true` và component có `data-testid` / `aria-label` / `<button>`). |
| **Tra 1 từ khóa bị ra nhiều màn hình giống nhau** | Truyền nhiều từ khóa hơn để lấy **giao điểm** trong `resolveShardByKeywords(['keyword1', 'keyword2'])`. |
| **File `.bpmn` không lên trong `state_machine.yaml`** | Kiểm tra file nằm trong thư mục khai báo ở `workflowDirs` và có thẻ `<bpmn:process>` hoặc `<process>`. |
| **AI Agent vẫn tìm cách đọc cả thư mục `src/`** | Nhắc lại trong Prompt đoạn *"Tuân thủ `.github/instructions/run-playwright-code.instructions.md`, cấm đọc `ui_components.yaml` hoặc raw `src/`"*. |

---

## 6. Kiểm tra chất lượng bộ Core Kit (Dành cho người bảo trì repo này)

```bash
npm install
npm test
```
Chạy kiểm thử tích hợp tại `test/smoke.test.js` (kiểm chứng `init` + `generate` trên cả HTML, React `.tsx`, Java Spring, BPMN `.bpmn` XML, `customParser` và `specs-helper.js`).
