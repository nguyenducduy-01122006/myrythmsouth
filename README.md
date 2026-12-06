# MY RHYTHM STUDIO

Website rhythm game chạy local, cho phép tải file nhạc cá nhân, phân tích âm thanh trong trình duyệt, tự tạo beatmap 5 lane và lưu bài hát/kết quả vào MongoDB.

## Tính năng

- Upload file MP3, WAV, OGG, M4A, FLAC (tùy trình duyệt có hỗ trợ giải mã).
- Lưu file nhạc thật trong `uploads/songs/`.
- Lưu metadata, beatmap và lịch sử chơi trong MongoDB.
- Phân tích onset/energy và ước tính BPM bằng Web Audio API.
- Tạo chart 5 lane với EASY / NORMAL / HARD / EXPERT.
- Gameplay bằng D/F/J/K/L hoặc chạm màn hình.
- Chấm PERFECT / GREAT / GOOD / BAD / MISS, score, combo, accuracy, rank.
- Trang thư viện, lịch sử và thống kê.

## Yêu cầu

- Node.js 18 trở lên.
- MongoDB Community Server đang chạy local hoặc MongoDB Atlas URI.
- Trình duyệt Chrome, Edge hoặc Firefox phiên bản mới.

## Cài đặt trên Windows

1. Giải nén ZIP.
2. Cài Node.js LTS và MongoDB Community Server.
3. Mở thư mục `my-rhythm-studio` bằng VS Code.
4. Mở Terminal tại thư mục dự án.
5. Cài dependencies:

   ```bash
   npm install
   ```

6. Tạo file `.env` từ `.env.example`. Có thể giữ cấu hình mặc định:

   ```env
   PORT=5000
   MONGODB_URI=mongodb://127.0.0.1:27017/my_rhythm_studio
   MAX_UPLOAD_MB=50
   ```

7. Đảm bảo MongoDB đang chạy. Trên Windows, có thể mở Services và kiểm tra dịch vụ MongoDB Server.
8. Chạy:

   ```bash
   npm start
   ```

9. Mở trình duyệt tại:

   **http://localhost:5000**

## Cách chơi

1. Chọn **Thêm bài hát** và tải file âm thanh của bạn.
2. Sau khi upload, chọn bài hát.
3. Chọn EASY / NORMAL / HARD / EXPERT.
4. Nhấn **Tạo Beatmap & Chơi**.
5. Dùng phím D, F, J, K, L hoặc chạm 5 vùng ở dưới màn hình khi note tới vạch sáng.
6. Kết quả tự lưu vào MongoDB.

## Dữ liệu nằm ở đâu?

- File âm thanh: `uploads/songs/`
- Database: MongoDB database `my_rhythm_studio`
- Collections: `songs`, `beatmaps`, `playresults`

Không xóa thư mục `uploads/songs` nếu muốn giữ nhạc đã tải lên. Không xóa database nếu muốn giữ beatmap và lịch sử.

## API cơ bản

- `GET /api/health`
- `POST /api/songs/upload`
- `GET /api/songs`
- `GET /api/songs/:id/audio`
- `DELETE /api/songs/:id`
- `PATCH /api/songs/:id/analysis`
- `POST /api/beatmaps/generate/:songId`
- `GET /api/beatmaps/:songId/:difficulty`
- `POST /api/results`
- `GET /api/results`
- `GET /api/results/statistics`

## Lưu ý kỹ thuật

- Đây là bản MVP chạy local, chưa phải bộ engine thương mại hoàn chỉnh.
- Bộ phân tích dùng onset/energy và lưới beat để tạo chart tự động. Nó tạo chart có thể chơi được nhưng không đảm bảo khớp giai điệu hoàn hảo với mọi thể loại nhạc.
- Độ chính xác BPM có thể cần chỉnh sửa với bài có nhịp phức tạp; bản tiếp theo nên có Beatmap Editor và thanh chỉnh offset.
- Hold/Flick đang được sinh và hiển thị ở mức cơ bản; phán định chính hiện dựa trên thời điểm nhấn note.
- File nhạc không được gửi lên dịch vụ bên ngoài; xử lý phân tích diễn ra trong trình duyệt của bạn.
- Chỉ tải lên và sử dụng các file âm thanh mà bạn có quyền sử dụng.

## Xử lý lỗi thường gặp

**MongoDB chưa kết nối**
- Kiểm tra MongoDB Server đang chạy.
- Kiểm tra `MONGODB_URI` trong `.env`.
- Sau khi sửa `.env`, khởi động lại `npm start`.

**Không giải mã được file**
- Thử MP3 hoặc WAV.
- Một số trình duyệt không giải mã được mọi biến thể FLAC/OGG.

**Không nghe thấy nhạc**
- Kiểm tra âm lượng trình duyệt và thiết bị.
- Nhấn nút bắt đầu sau khi trang đã tải xong.

**Cổng 5000 đang được sử dụng**
- Đổi `PORT=5001` trong `.env`, sau đó truy cập `http://localhost:5001`.
