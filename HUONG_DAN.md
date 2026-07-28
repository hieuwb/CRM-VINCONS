# HỆ THỐNG TUYỂN DỤNG VINCONS

3 phần mềm desktop (Windows) hỗ trợ quy trình tuyển dụng công nhân:

```
Facebook/TikTok → SĐT → Zalo → Chuyên viên gọi → Công nhân gửi hồ sơ
   → Nhập liệu (đọc ảnh/text) → Excel trình tuyển dụng → Cấp mã → Hoàn tất
```

| #   | Phần mềm      | Thư mục       | Mục tiêu                                                                         |
| --- | ------------- | ------------- | -------------------------------------------------------------------------------- |
| 1   | **Phỏng vấn** | `1-phong-van` | Lấy SĐT (FB/TikTok), lọc số, theo dõi Zalo/gọi/chuyển nhóm                       |
| 2   | **Nhập liệu** | `2-nhap-lieu` | Đọc CCCD (OCR) + tin nhắn (AI) → form → **xuất Excel trình tuyển dụng**          |
| 3   | **Cấp mã**    | `3-cap-ma`    | Import trình tuyển dụng → theo dõi ký HĐ + đếm 24h → **xuất Excel trình cấp mã** |

Cả 3 dùng chung thư viện `shared/` (danh mục tỉnh/xã, ngân hàng, lương, mẫu Excel, cài đặt).

---

## 1. Chạy phần mềm

Mỗi phần mềm có file **`start.bat`** — bấm đúp để mở. Lần đầu nếu chưa có Electron, file sẽ tự cài (cần mạng internet).

> Dữ liệu lưu tại `D:\WIBU\data\`. Ảnh CCCD lưu **mã hóa** tại `data\_secure\` — **không bao giờ hiển thị**, chỉ dùng để OCR.

---

## 2. Cài đặt (bấm nút ⚙️ Cài đặt trong mỗi app)

Trước khi dùng, vào **Cài đặt** điền các thông tin (mỗi mục có nút **Kiểm tra kết nối**):

- **Facebook** — Page Access Token + Page ID. Lấy SĐT từ **comment** bài viết **và tin nhắn Messenger** của Page. _Lưu ý: Page Access Token hết hạn (logout là mất) → nếu báo "token hết hạn", lấy token MỚI (long-lived) từ Graph API Explorer / System User rồi dán lại._
- **TikTok** — API token (hoặc dán comment thủ công nếu chưa có).
- **Zalo OA** — OA Access Token + OA ID + (App ID, App Secret, Refresh Token để **tự làm mới token** vì token OA hết hạn 1h). Công nhân **quan tâm OA** rồi nhắn tin/gửi ảnh CCCD vào OA → app Nhập liệu kéo về. _Zalo không có API kết bạn cá nhân — phần kết bạn theo dõi thủ công ở app Phỏng vấn._
- **AI — đăng nhập ChatGPT / Gemini / Claude** — chọn nhà cung cấp + dán **API key** (lấy từ trang API của chính tài khoản đó) + chọn **model mới nhất** (Gemini 3.5/3.1, GPT-5.5/5.4, Claude Opus 4.8/4.7...). **Gemini có gói FREE** (khuyến nghị). AI dùng cho **cả đọc ảnh CCCD lẫn đọc tin nhắn**.
- **OCR** — mặc định **AI Vision** (ổn định hơn vizone hay lỗi). Có thể chọn `Auto` (AI → vizone dự phòng), `vizone`, hoặc `Google Vision`.
- **Đổi địa chỉ CCCD → mới** — CCCD ghi địa chỉ **cũ** (trước sáp nhập 2025), form cần Tỉnh + Xã **mới**. Mặc định **AI** (dùng key AI, ràng buộc theo danh mục); hoặc chọn **diachi.io** (điền endpoint + key khi bạn có tài khoản/nâng cấp).
- **Danh sách** — Dự án (đã nạp sẵn 25 dự án đang hoạt động), Cơ sở, Tay nghề, Bậc, Tổ trưởng, Người giới thiệu.
- **Mẫu Excel** — đường dẫn mẫu trình tuyển dụng / trình cấp mã (mặc định dùng mẫu VINCONS kèm sẵn).

API key được **mã hóa** khi lưu.

---

## 3. Quy trình sử dụng

### Bước 1 — Phỏng vấn (`1-phong-van`)

1. **➕ Lấy số điện thoại**: từ Facebook (**comment** bài viết + **tin nhắn Messenger** của Page), TikTok (dán comment), hoặc nhập danh sách/CSV.
   - Phần mềm tự **lọc trùng / sai / rác**, chỉ giữ số hợp lệ.
2. Cập nhật **Zalo** (Có/Không), **Kết bạn**, **Kết quả gọi** cho từng số.
3. Lọc **Ưu tiên gọi** (có Zalo + chưa gọi lên đầu).
4. Đánh dấu **Đã nhận CCCD** → **Đã chuyển nhóm nhập liệu**.

### Bước 2 — Nhập liệu (`2-nhap-lieu`)

Có **2 cách** nạp hồ sơ:

- **📲 Lấy từ Zalo OA**: bấm → **Tải lại danh sách** người vừa nhắn vào OA → bấm **Tạo hồ sơ** ở từng người. Phần mềm tự tải ảnh + OCR + đọc tin nhắn + đổi địa chỉ → tạo hồ sơ.
- **📥 Nhập nhanh từ tin nhắn / ảnh**: dán tin nhắn + **dán nhiều ảnh cùng lúc** (Ctrl+V / kéo-thả / chọn nhiều — CCCD trước/sau + ảnh STK). Phần mềm đọc bằng **AI Vision + bộ quy tắc** → tự điền form. Ảnh CCCD không hiển thị.
  - **Đọc được dữ liệu lộn xộn**: viết tắt, sai chính tả, nhiều dòng. VD `agribank` → tự nhận Agribank; `Thợ hàn bậc 3` → tay nghề + bậc; `Vũng áng Hà Tĩnh` → khớp đúng dự án; tự tách SĐT / số tài khoản.

Sau đó:

1. Kiểm tra lại form (3 cột: danh sách | form | cảnh báo thiếu/sai).
2. **🔄 Đổi địa chỉ CCCD → mới**: nút ở mục "Địa chỉ thường trú" — chuyển địa chỉ cũ trên CCCD sang **Tỉnh/Xã mới** (sau sáp nhập). Tự chạy khi nhập nhanh; bấm lại nếu cần.
3. Lương **tự điền** theo Tay nghề + Bậc. Địa chỉ chọn theo danh mục Tỉnh → Xã/Phường.
4. Khi đủ thông tin → **✅ Sẵn sàng xuất Excel**.
5. **📊 Xuất Excel trình tuyển dụng** → file `.xlsx` đúng mẫu VINCONS.

### Bước 3 — Cấp mã (`3-cap-ma`)

1. **📥 Import trình tuyển dụng**: nạp file Excel vừa xuất ở bước 2.
2. **Báo đến hôm nay** tự lên đầu. Gọi xác nhận → cập nhật **Trạng thái** (Chưa gọi / Không nghe / Đang trên đường / Đã tới / Dời ngày / Từ chối / Đã ký HĐ).
3. Khi **Đã ký HĐ** → **bộ đếm 24h** chạy. Tích **Đã có mã** + nhập **Mã công nhân**.
4. **📊 Xuất Excel trình cấp mã**.

---

## 4. Nguyên tắc bảo mật

- **Không hiển thị ảnh CCCD** trên phần mềm (chỉ trạng thái: Thiếu / Đã có / Đã OCR / Lỗi OCR).
- Ảnh CCCD + dữ liệu nhạy cảm **mã hóa AES-256** khi lưu.
- API key mã hóa, không lưu plaintext.
- Không commit `data/`, file Excel chứa thông tin cá nhân.

---

## 5. Cấu trúc kỹ thuật

```
D:\WIBU\
├── shared\              # thư viện chung + danh mục + mẫu Excel + Electron runtime
│   ├── directories.json # 34 tỉnh, 3321 xã/phường, 52 ngân hàng, ma trận lương
│   ├── templates\mau_vincons.xlsx
│   ├── providers\       # ocr, ai, facebook, tiktok, zalo
│   └── selftest.js      # node shared/selftest.js  (21 test thư viện)
├── 1-phong-van\  2-nhap-lieu\  3-cap-ma\
└── data\                # dữ liệu local (tạo tự động)
```

Kiểm thử: `node shared\selftest.js` (thư viện) — đã đạt 21/21.
