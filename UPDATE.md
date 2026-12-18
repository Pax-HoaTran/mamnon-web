# Mầm Non Open — Bản cập nhật V1.1

## Cập nhật trên IDE (từ V1.0)

Sao lưu dữ liệu giải bằng chức năng Tải JSON trước khi cập nhật. Giải nén ZIP và chép đè index.html, app.js, engine.js, style.css vào thư mục gốc website; thêm rules.js và dieu-le.docx cùng thư mục. test.js là kiểm thử, không bắt buộc deploy. **Giữ nguyên config.js đang chứa URL và publishable key Supabase của bạn; không chạy lại schema.sql, không xóa database.** Commit/push để Vercel deploy. Trang điều lệ: /#rules.

## Nội dung

- Đăng ký đến 24h ngày 15/12/2026 hoặc đủ 32 VĐV. Công bố trình 16/12; khiếu nại 24 giờ kể từ khi công bố; bốc thăm 17/12 sau khi hết đủ 24 giờ và xử lý khiếu nại. Thi đấu 19/12, 19h–22h. Web nhắc BTC xác nhận, không tự khóa theo giờ vì điều lệ không ghi giờ công bố.
- Điều lệ đầy đủ và nút tải Word/in. File Word chỉ sửa hai nội dung trên và căn lại khoảng cách.
- 16 đội (32 VĐV) mặc định, 24 trận bảng + 8 trận loại trực tiếp = 32 trận. Nếu vượt 32 VĐV cần BTC xác nhận; engine vẫn hỗ trợ 14–32 đội.
- Thêm trận B1 tranh hạng Ba–Tư, tự lấy hai đội thua bán kết. Thêm xử thua, bỏ giải và khôi phục đội ở vòng bảng. Đội bỏ giải bị loại khỏi bảng xếp hạng, mọi trận bảng của đội đó không tính; có thể khôi phục trước khi chốt vòng bảng.
- Dữ liệu JSONB hiện có tương thích; dữ liệu cũ được bổ sung thuộc tính withdrawn và trận B1 nếu đã có sơ đồ loại trực tiếp, lưu khi BTC thực hiện lần ghi tiếp theo.

## Các quy ước còn cần BTC xác nhận

Điều lệ không nêu tiêu chí phụ xếp hạng, điểm trần set 15 hay cách tính hiệu số khi xử thua. Giữ tiêu chí cũ (số trận thắng, đối đầu/hiệu số đối đầu, hiệu số toàn bảng, tổng điểm ghi, bốc thăm), mặc định trần 17 (có thể chọn 21 hoặc 30 trước khi bốc thăm); xử thua tính thắng/thua trận nhưng không cộng điểm cầu. Bảng A–D lần lượt thi đấu trên sân 1–4. Với 14 cặp có 18 trận bảng và 8 trận loại trực tiếp. Không tự điều chỉnh tiền thưởng.

## Kiểm thử

Chạy `node test.js`. Đã kiểm tra logic 14–32 đội, tỷ số, nhánh đấu, bỏ giải, khôi phục và nâng cấp dữ liệu. Chưa kiểm tra kết nối Supabase thật và website Vercel. Trình duyệt kiểm thử bị môi trường chặn điều hướng nên cần kiểm tra UI tại IDE.
