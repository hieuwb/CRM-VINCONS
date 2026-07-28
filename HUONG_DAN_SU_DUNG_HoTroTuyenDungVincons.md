# Hướng dẫn sử dụng HoTroTuyenDungVincons

Tài liệu này dành cho người dùng chỉ quen dùng Excel, không cần biết kỹ thuật.

## 1. Bộ phần mềm gồm những gì?

Trong thư mục `HoTroTuyenDungVincons` sẽ có 4 phần mềm:

1. `VINCONS Phong van`
   - Lấy số điện thoại từ Facebook/TikTok.
   - Lọc số trùng, số sai.
   - Theo dõi gọi điện, kết bạn, chuyển nhóm.

2. `VINCONS Nhap lieu`
   - Nhập hồ sơ công nhân.
   - Dán tin nhắn, ảnh CCCD, ảnh số tài khoản.
   - Xuất file Excel báo cáo tuyển dụng.

3. `VINCONS Cap ma`
   - Import file Excel từ nhập liệu.
   - Theo dõi công nhân đã đến, đã ký hợp đồng, đã có mã.
   - Chỉ xuất trình cấp mã cho người đã ký hợp đồng.

4. `VINCONS Tong hop`
   - Tổng hợp dữ liệu nhập liệu và cấp mã.
   - Theo dõi theo tuần/tháng.
   - Cập nhật tình trạng ứng viên, tình trạng giới thiệu, ghi chú.

## 2. Cách mở phần mềm

1. Giải nén file `HoTroTuyenDungVincons.zip`.
2. Mở thư mục `HoTroTuyenDungVincons`.
3. Mở thư mục phần mềm cần dùng:
   - `01-VINCONS-Phong-van`
   - `02-VINCONS-Nhap-lieu`
   - `03-VINCONS-Cap-ma`
   - `04-VINCONS-Tong-hop`
4. Bấm đúp vào file `.exe` trong thư mục đó.

Nếu Windows hiện cảnh báo bảo vệ:

1. Bấm `More info` hoặc `Thông tin thêm`.
2. Bấm `Run anyway` hoặc `Vẫn chạy`.

## 3. Về AI key, Facebook token, Zalo token

Bạn không cần tự hiểu kỹ thuật về key.

Hiểu đơn giản:

- `AI key`: giống như chìa khóa để phần mềm đọc ảnh CCCD, đọc tin nhắn lộn xộn, đổi địa chỉ.
- `Facebook token`: giống như chìa khóa để phần mềm lấy bình luận/tin nhắn từ Page Facebook.
- `Zalo token`: giống như chìa khóa để phần mềm lấy tin nhắn từ Zalo OA.

Khi mới nhận phần mềm, các key này để trống. Người quản lý hoặc người phụ trách kỹ thuật sẽ cung cấp nếu cần.

Nếu dùng cả 4 phần mềm trên cùng một máy, hãy nhập key trong phần mềm nào cần dùng chức năng đó. Ví dụ:

- Dùng Facebook thì nhập Facebook token trong `VINCONS Phong van`.
- Dùng AI đọc CCCD/tin nhắn thì nhập AI key trong `VINCONS Nhap lieu`.
- Nếu phần mềm khác báo thiếu key, mở `Cài đặt` của phần mềm đó và nhập lại key tương ứng.

Nếu chưa có key:

- Vẫn có thể nhập thủ công.
- Vẫn có thể import/xuất Excel.
- Một số chức năng tự đọc ảnh, tự lấy Facebook/Zalo sẽ báo thiếu key.

## 4. Nhập key vào phần mềm

Mỗi phần mềm đều có nút `Cài đặt`.

Các bước:

1. Mở phần mềm.
2. Bấm `Cài đặt`.
3. Dán key/token vào đúng mục:
   - Facebook: Page ID, Page Access Token.
   - AI: Gemini/OpenAI/Claude API key.
   - Zalo: OA token nếu dùng Zalo OA.
4. Bấm `Lưu cài đặt`.

Key được lưu riêng trên máy đang dùng. Không cần nhập lại mỗi lần mở.

## 5. Quy trình làm việc đề xuất

### Bước 1: Phỏng vấn

Mở `VINCONS Phong van`.

Việc cần làm:

1. Import hoặc lấy số điện thoại.
2. Lọc số hợp lệ.
3. Theo dõi đã gọi, không nghe, hẹn lại, đã chuyển nhóm.

### Bước 2: Nhập liệu

Mở `VINCONS Nhap lieu`.

Cách nhanh nhất:

1. Bấm `Nhập nhanh từ tin nhắn / ảnh`.
2. Dán tin nhắn công nhân gửi.
3. Dán hoặc chọn ảnh CCCD, ảnh tài khoản ngân hàng.
4. Bấm `Đọc & tạo hồ sơ`.
5. Kiểm tra lại thông tin.
6. Bấm `Sẵn sàng xuất Excel`.
7. Bấm `Xuất Excel trình tuyển dụng`.

Nếu một ngày có nhiều hồ sơ trong một lần dán, ngăn cách từng hồ sơ bằng:

```text
//
```

Ví dụ:

```text
CCCD, tên, SĐT
//
tên CCCD SĐT
```

### Bước 3: Cấp mã

Mở `VINCONS Cap ma`.

Việc cần làm:

1. Bấm `Import Excel`.
2. Chọn file Excel đã xuất từ phần mềm nhập liệu.
3. Cập nhật tình trạng: chưa gọi, không nghe, đang đi, đã tới, đã ký hợp đồng.
4. Nhập mã công nhân khi có.
5. Bấm `Xuất trình cấp mã`.

Lưu ý: phần mềm chỉ xuất những người đã ký hợp đồng.

### Bước 4: Tổng hợp

Mở `VINCONS Tong hop`.

Việc cần làm:

1. Bấm `Đồng bộ dữ liệu đang có` để lấy dữ liệu từ nhập liệu và cấp mã.
2. Hoặc bấm `Import Excel nhập liệu / cấp mã` để nạp file Excel.
3. Chọn xem theo tuần, tháng hoặc tất cả.
4. Click vào từng ứng viên để xem chi tiết.
5. Cập nhật tình trạng, tình trạng giới thiệu, ghi chú.
6. Xuất Excel tổng hợp khi cần.

## 6. Một số lưu ý quan trọng

- Tên người sẽ được chuẩn hóa theo mẫu, ví dụ `HOÀNG ANH` thành `Hoàng Anh`.
- Các số như SĐT, CCCD, số tài khoản khi xuất Excel sẽ giữ đúng dạng để copy sang file khác không bị lỗi.
- CCCD là nguồn chuẩn nhất cho họ tên, ngày sinh, CCCD, nơi cấp.
- Địa chỉ CCCD có thể cần kiểm tra lại nếu ảnh mờ hoặc xã/phường thay đổi.
- Tay nghề `Phụ trợ` không có bậc lương và lương net là `14.000.000`.
- Lương nhập `19` sẽ hiểu là `19.000.000`.

## 7. Khi gặp lỗi thì làm gì?

Nếu phần mềm báo thiếu key:

- Vào `Cài đặt` kiểm tra lại key/token.
- Nếu không biết key là gì, hỏi người quản lý.

Nếu Excel mở báo lỗi:

- Xuất lại file từ phần mềm.
- Không tự sửa cấu trúc file mẫu Excel.

Nếu đọc CCCD sai:

- Chụp lại ảnh rõ hơn, đủ sáng, không bị lóa.
- Kiểm tra thủ công lại họ tên, ngày sinh, CCCD, nơi cấp.

Nếu không thấy dữ liệu cũ trong Tổng hợp:

- Bấm `Đồng bộ dữ liệu đang có`.
- Hoặc import lại file Excel nhập liệu/cấp mã.

## 8. Không gửi kèm dữ liệu riêng

Khi gửi phần mềm cho người khác, chỉ gửi file `HoTroTuyenDungVincons.zip`.

Không gửi thư mục `data` nếu trong đó có:

- API key.
- Facebook/Zalo token.
- Hồ sơ ứng viên.
- Ảnh CCCD.
- File Excel đã xuất.
