# Quản lý văn bản & công việc — APK cho máy tính bảng Android

Ứng dụng là vỏ WebView bọc giao diện web (thư mục `app/src/main/assets/app`).
Chạy hoàn toàn offline, không có quyền Internet. Dữ liệu lưu trên máy.

## Phiên bản 2.2
- Tên ứng dụng: **Quản lý văn bản 2.2**, mã ứng dụng `vn.qlvb.app22`, file `QuanLyVanBan-2.2.apk`, thẻ phát hành `apk-v2.2`.
- Nội dung giống bản 2.1, với nút **📷 Chụp văn bản đến** nằm ngay trên thanh công cụ Văn bản đến và trên trang Tổng quan.
- Có nút **Cài đặt sổ** ở thanh trên cùng: đặt mật khẩu sổ văn bản đi (cấp số) và mật khẩu sổ văn bản mật. Sổ văn bản đến không có mật khẩu.
- Cài đè được lên bản 2.2 đã cài trước đó (mã phiên bản 6), dữ liệu được giữ nguyên.
- Bản 2.1 (`vn.qlvb.app21`, thẻ `apk-v2.1`) vẫn giữ nguyên và cài song song được. Dữ liệu không tự chuyển giữa các bản: xuất sao lưu JSON rồi khôi phục.

## Phiên bản 2.1
- Tên ứng dụng: **Quản lý văn bản 2.1**, mã ứng dụng `vn.qlvb.app21`, file `QuanLyVanBan-2.1.apk`.
- Cài **song song** với bản 2.0 và 1.x (khác mã ứng dụng). Mỗi bản có dữ liệu riêng.
- Dữ liệu không tự chuyển. Ở bản cũ, bấm **Dữ liệu → Xuất sao lưu đầy đủ (.json)** hoặc **Xuất ra Excel**; ở bản 2.1, bấm **Dữ liệu → Khôi phục từ file sao lưu (.json)** hoặc **Nhập từ file Excel (.xlsx)**.
- Nội dung chính:
  - **Văn bản đến**: số đến tự cấp theo năm; độ mật (văn bản có dấu Mật, Tối mật, Tuyệt mật không vào sổ không mật); thời hạn báo cáo nhắc việc. Chụp ảnh hoặc chọn PDF/DOCX để tự điền số, cơ quan ban hành, ngày, trích yếu, độ mật.
  - **Văn bản đi**: mỗi loại văn bản là một sổ đánh số riêng theo năm; ký hiệu tự ghép (ví dụ `15A/CV-CAX`); có thể nhập "số đã cấp trước" cho từng sổ; sửa số đã cấp phải nhập mật khẩu cấp số.
  - **Sổ văn bản mật**: mã hóa AES-GCM, khóa bằng mật khẩu sổ mật (ít nhất 10 ký tự, có ít nhất 3 loại: chữ thường, chữ hoa, số, ký tự đặc biệt). Sổ tự khóa sau 10 phút không thao tác. Sổ mật không xuất ra file dạng rõ.
  - **Công việc**: lặp lại theo tuần, tháng, quý, 6 tháng, năm (hoàn thành kỳ này thì tự tạo kỳ sau); **Lịch họp**; nhắc việc quá hạn, sắp đến hạn và lịch họp khi mở ứng dụng.
  - **In sổ theo tuần** và **Xuất Excel** theo khoảng ngày.

> **Quan trọng:** ứng dụng không lưu mật khẩu sổ mật. Nếu quên mật khẩu, sổ mật không thể đọc lại. Hãy ghi mật khẩu ở nơi an toàn.

### Gỡ bản cũ (nếu muốn)
Mở **Cài đặt → Ứng dụng**, chọn bản cũ (Văn bản 2.0 hoặc Văn bản & Công việc 1.x), bấm **Gỡ cài đặt** sau khi đã xuất sao lưu.

## Phiên bản 2.0
- Tên ứng dụng: **Quản lý văn bản 2.0**, mã ứng dụng `vn.qlvb.app2`, file `QuanLyVanBan-2.0.apk`.
- Cài **song song** với bản 1.x (khác mã ứng dụng), nên không ghi đè bản cũ.
- Dữ liệu không tự chuyển từ bản cũ. Hãy xuất sao lưu JSON ở bản cũ, rồi khôi phục ở bản 2.0.
- Tính năng mới: **Trích xuất** ở Văn bản đến/đi. Chụp ảnh văn bản bằng camera hoặc chọn PDF, DOCX, ảnh; ứng dụng tự điền số/ký hiệu, cơ quan ban hành, ngày ban hành, trích yếu để bạn kiểm tra trước khi lưu. Nhận dạng chữ chạy offline bằng Tesseract (dữ liệu tiếng Việt đi kèm trong `vendor/tesseract/lang`).

### Gỡ bản cũ trên máy tính bảng
1. Mở **Cài đặt → Ứng dụng → Văn bản & Công việc** (bản 1.x).
2. Bấm **Gỡ cài đặt**. Dữ liệu của bản cũ sẽ mất, nên chỉ gỡ sau khi đã xuất sao lưu JSON và khôi phục trong bản 2.0.
3. Xóa file `app-debug.apk` hoặc `QuanLyVanBan.apk` cũ trong thư mục Tải xuống nếu còn.

## Cách tạo file APK (làm một lần, khoảng 10–15 phút)

1. Cài **Android Studio** (bản mới, có sẵn JDK 17 và Android SDK).
2. Mở Android Studio → **Open** → chọn thư mục `QuanLyVanBan`.
   Lần đầu, Android Studio tự tải Gradle và SDK (cần mạng); nó cũng tạo Gradle wrapper.
3. Menu **Build → Build App Bundle(s) / APK(s) → Build APK(s)**.
4. Khi xong, bấm **locate** hoặc mở file: `app/build/outputs/apk/debug/app-debug.apk`.
5. Chép `app-debug.apk` sang máy tính bảng (USB, Zalo, Drive…).
   Trên máy tính bảng: mở file → cho phép **cài ứng dụng từ nguồn không xác định** → Cài đặt.

Đây là bản debug (đã được ký tự động bằng khóa debug, cài được trực tiếp).
Muốn phát hành chính thức, dùng **Build → Generate Signed App Bundle / APK** với khóa riêng.

## Yêu cầu máy tính bảng
- Android 8.0 (API 26) trở lên.

## Sao lưu dữ liệu
- Trong ứng dụng: **Dữ liệu → Xuất sao lưu đầy đủ (.json)**. File được lưu vào thư mục Tải xuống.
- Nên sao lưu trước khi gỡ cài đặt ứng dụng hoặc xóa bộ nhớ đệm, vì dữ liệu nằm trong ứng dụng.
- Có thể nhập lại dữ liệu bằng **Dữ liệu → Khôi phục từ file sao lưu**.

## Nhập file Excel
- **Dữ liệu → Nhập từ file Excel (.xlsx)**: đọc các sheet DANH MỤC, VĂN BẢN ĐẾN, VĂN BẢN ĐI, CÔNG VIỆC
  theo tên cột (không phụ thuộc vị trí cột). Dòng trùng (số/ký hiệu + ngày + cơ quan; hoặc tên việc + hạn + chủ trì) được bỏ qua.
- Ô công thức có lỗi (#NAME?) trong file gốc được bỏ qua; các cột công thức (KPI, cảnh báo) được ứng dụng tự tính lại.
