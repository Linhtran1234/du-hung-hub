# Du Hưng Hub

Cổng phần mềm nội bộ dùng chung cho cả team — server lưu danh sách app, ai mở hub cũng thấy cùng một dữ liệu.

## Cài đặt trên server (VD: 103.160.5.115)

```bash
cd du-hung-hub
npm install
npm start
```

Mặc định chạy ở cổng `4000`. Muốn đổi cổng:

```bash
PORT=8080 npm start
```

Sau đó mọi người trong công ty truy cập: `http://103.160.5.115:4000/` (hoặc cổng bạn chọn).

## Chạy nền lâu dài (khuyên dùng pm2)

```bash
npm install -g pm2
pm2 start server.js --name du-hung-hub
pm2 save
pm2 startup
```

## Cấu trúc

- `server.js` — Express server, phục vụ giao diện + API `/api/apps`
- `data/apps.json` — nơi lưu danh sách phần mềm dùng chung (chỉnh sửa qua giao diện, không cần sửa tay)
- `public/index.html` — giao diện hub
- `public/assets/logo.png` — logo công ty

## Chỉnh sửa trên giao diện

- **Thêm phần mềm**: bấm thẻ có dấu "+" ở cuối danh sách.
- **Sửa phần mềm**: hover vào thẻ → bấm icon bút chì. Áp dụng được cho cả 2 app mặc định.
- **Xóa phần mềm**: hover vào thẻ → bấm icon dấu "×". 2 app mặc định không có nút xóa (được khóa).
- **Đổi logo / tên hub**: bấm icon bút chì nhỏ cạnh tên "Du Hưng Hub" ở góc trên bên trái → chọn ảnh logo mới và/hoặc đổi tên, dòng mô tả nhỏ.

Mọi thay đổi đều lưu trên server (`data/apps.json`, `data/settings.json`, `public/assets/logo.png`) nên ai mở hub cũng thấy bản mới nhất.

## API

- `GET /api/apps` — lấy danh sách phần mềm
- `POST /api/apps` — thêm phần mềm `{ name, desc, url }`
- `PUT /api/apps/:id` — sửa phần mềm `{ name, desc, url }` (sửa được cả app khóa)
- `DELETE /api/apps/:id` — xóa phần mềm (2 app mặc định có `locked:true` nên không xóa được qua API)
- `GET /api/settings` — lấy tên/tagline hub + phiên bản logo hiện tại
- `PUT /api/settings` — sửa tên/tagline hub `{ name, tagline }`
- `POST /api/logo` — tải logo mới lên (multipart form field tên `logo`, tối đa 3MB, chỉ nhận PNG/JPG/WEBP/SVG)
# du-hung-hub
