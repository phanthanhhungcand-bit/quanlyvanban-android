# Quản lý văn bản & công việc — APK cho máy tính bảng Android

Ứng dụng là vỏ WebView bọc giao diện web (thư mục `app/src/main/assets/app`).
Chạy hoàn toàn offline, không có quyền Internet. Dữ liệu lưu trên máy.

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
