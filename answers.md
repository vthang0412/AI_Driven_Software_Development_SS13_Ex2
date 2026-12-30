# Bài 02 - Một yêu cầu hỏng làm cả web tắt

## 1) Tái hiện lỗi (trước khi sửa)

### Dòng lỗi gốc (cửa sổ chạy server)

```text
<anonymous_script>:1
{bad
 ^

SyntaxError: Expected property name or '}' in JSON at position 1 (line 1 column 2)
    at JSON.parse (<anonymous>)
    at Server.<anonymous> (file:///C:/Users/Admin/Downloads/homework-session-13-bank/ex02/app/server/index.js:110:23)
    at process.processTicksAndRejections (node:internal/process/task_queues:104:5)

Node.js v24.18.0
```

### Bảng tái hiện (4+ dữ liệu sai gửi vào các đường đặt/hủy)

| STT | Đường gọi | Dữ liệu gửi | Máy chủ trả | Còn chạy? |
|---|---|---|---|---|
| 1 | `POST /api/bookings` (Đặt lịch) | `{bad` (JSON sai dạng) | Không trả lời (kết nối đóng/crash) | Không |
| 2 | `POST /api/bookings` (Đặt lịch) | *(body rỗng)* | Không trả lời (server đã tắt sau case 1) | Không |
| 3 | `POST /api/bookings` (Đặt lịch) | `null` | Không trả lời (server đã tắt sau case 1) | Không |
| 4 | `POST /api/bookings` (Đặt lịch) | `{"roomId":1}` (thiếu trường) | Không trả lời (server đã tắt sau case 1) | Không |

**Nguyên nhân gốc:** `JSON.parse(raw)` trong handler `POST /api/bookings` (và tương tự ở cancel/reschedule) không được bọc try/catch; body sai làm ném `SyntaxError` thoát ra khỏi async handler, làm process Node thoát.

## 2) Sửa lỗi (theo TDD)

- Đã viết test mới trong `tests/safety.api.test.js` (nhóm `Booking API malformed input does not crash server`) mô tả các case: malformed JSON, empty body, `null`, missing fields cho `POST /api/bookings` và `PATCH/POST /api/bookings/:id/cancel`, cùng malformed body cho `PATCH /api/bookings/:id/reschedule`. Test này **fail** trước khi sửa (server crash / ECONNRESET / ECONNREFUSED).
- Sửa trong `server/index.js`:
  - Thêm helper `readJsonBody(request)` parse JSON an toàn, trả `400` với `{"error":"Dữ liệu không hợp lệ"}` khi body rỗng/sai JSON/không phải object.
  - Dùng `readJsonBody` cho `POST /api/bookings`, `PATCH|POST /api/bookings/:id/cancel`, `PATCH /api/bookings/:id/reschedule`.
  - Yêu cầu `scope` hợp lệ (`single` hoặc `following`) khi hủy lịch, trả 400 nếu thiếu/sai.
  - Bọc toàn bộ request handler trong `try/catch` để mọi lỗi bất ngờ không làm sập process, trả `400` JSON an toàn.
- Sau sửa: test mới pass và toàn bộ test cũ vẫn pass (**38/38**).

## 3) Kết quả sau khi sửa (gửi lại đúng các dữ liệu trong bảng)

| STT | Đường gọi | Dữ liệu gửi | Máy chủ trả | Còn chạy? |
|---|---|---|---|---|
| 1 | `POST /api/bookings` | `{bad` | `400 {"error":"Dữ liệu không hợp lệ"}` | Có (health 200) |
| 2 | `POST /api/bookings` | *(body rỗng)* | `400 {"error":"Dữ liệu không hợp lệ"}` | Có (health 200) |
| 3 | `POST /api/bookings` | `null` | `400 {"error":"Dữ liệu không hợp lệ"}` | Có (health 200) |
| 4 | `POST /api/bookings` | `{"roomId":1}` | `400 {"error":"Thông tin chưa hợp lệ"}` | Có (health 200) |
| 5 | `PATCH /api/bookings/1/cancel` | `{bad` | `400 {"error":"Dữ liệu không hợp lệ"}` | Có (health 200) |
| 6 | `PATCH /api/bookings/1/cancel` | *(body rỗng)* | `400 {"error":"Dữ liệu không hợp lệ"}` | Có (health 200) |
| 7 | `POST /api/bookings/1/cancel` | `null` | `400 {"error":"Dữ liệu không hợp lệ"}` | Có (health 200) |
| 8 | `POST /api/bookings/1/cancel` | `{"foo":1}` (thiếu `scope` hợp lệ) | `400 {"error":"Dữ liệu không hợp lệ"}` | Có (health 200) |

## 4) Kiểm tra tự động

- `npm test` (Node test runner): **38/38 pass, 0 fail** (sau khi sửa).
- Test mới thêm: `tests/safety.api.test.js` - nhóm "Booking API malformed input does not crash server" (12 case: 4 đặt lịch + 4 hủy lịch PATCH/POST + 3 reschedule + 1 cancel thiếu scope).

## 5) Bằng chứng

- `evidence/01-crash-log.txt` - log crash gốc (SyntaxError).
- `evidence/02-before-repro.txt` - kết quả tái hiện trước sửa (server không trả lời / chết).
- `evidence/03-after-repro.json` - kết quả gửi lại sau sửa (400 + server còn chạy).
- `evidence/04-npm-test.txt` - kết quả `npm test` sau sửa.
