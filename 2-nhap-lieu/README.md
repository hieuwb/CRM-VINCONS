# VINCONS — Nhập liệu

Đọc CCCD (OCR) + tin nhắn (AI) → điền form → **xuất Excel trình tuyển dụng** đúng mẫu VINCONS.

## Chạy

Bấm đúp **`start.bat`** (lần đầu tự cài Electron nếu thiếu).

## Tính năng

- **Lấy từ Zalo OA**: kéo tin nhắn + ảnh CCCD công nhân gửi vào OA → tự OCR + AI + đổi địa chỉ → tạo hồ sơ.
- **Nhập nhanh từ tin nhắn / ảnh**: dán tin nhắn + **dán nhiều ảnh cùng lúc** (Ctrl+V / kéo-thả / chọn nhiều — CCCD trước/sau + STK) → tự điền form (AI Vision + bộ quy tắc). Đọc được **dữ liệu lộn xộn, viết tắt, sai chính tả** (vd `agribank`→Agribank, `Thợ hàn bậc 3`, `Vũng áng`→dự án).
- **Đổi địa chỉ CCCD → mới**: chuyển địa chỉ cũ trên CCCD sang Tỉnh/Xã mới sau sáp nhập (AI hoặc diachi.io).
- Bố cục 3 cột: danh sách hồ sơ | form | cảnh báo thiếu/sai.
- Lương tự điền theo Tay nghề + Bậc. Địa chỉ chọn Tỉnh → Xã/Phường (2 cấp, theo cải cách 2025).
- Trạng thái CCCD: Thiếu / Đã có / Đã OCR / Lỗi OCR — **không hiển thị ảnh**.
- Trạng thái hồ sơ: Chờ nhập / Lưu tạm / Cần bổ sung / Sẵn sàng xuất.
- Xuất Excel trình tuyển dụng (chỉ hồ sơ "Sẵn sàng", hoặc toàn bộ).

## Cài đặt cần điền (nút ⚙️)

- **AI** (Gemini/OpenAI/Claude — key riêng mỗi nhà cung cấp, model mới nhất). Gemini có gói FREE. Dùng cho đọc ảnh CCCD + tin nhắn + đổi địa chỉ.
- **OCR**: mặc định **AI Vision** (vizone hay lỗi). Chưa có key vẫn nhập/đọc tin nhắn bằng bộ quy tắc được.
- **Zalo OA** (token + App ID/Secret/Refresh để tự làm mới) — để lấy hồ sơ công nhân gửi vào OA.
- **Đổi địa chỉ CCCD → mới**: mặc định AI; hoặc diachi.io (endpoint + key).

Chi tiết: xem `..\HUONG_DAN.md`.
