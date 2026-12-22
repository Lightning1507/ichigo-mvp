# Ichigo · Ăn trưa Bách khoa

Ichigo giúp sinh viên Bách khoa chọn bữa trưa theo giờ cần về lớp, tính lại khi quán đông và đọc đánh giá từ người có nhu cầu ăn uống tương tự. Ba mục chính là **Kế hoạch**, **Quán ăn** và **Đánh giá**. **Hành trình của tôi** xuất hiện khi người dùng chọn quán.

## Chạy trên máy

Dùng Node.js từ 22.13. Chạy lệnh trong thư mục dự án.

```powershell
npm start
```

Mở [Ichigo](http://127.0.0.1:4173). Đây là chế độ giờ thực, theo múi giờ Việt Nam. Mở [tình huống mẫu](http://127.0.0.1:4173/?mode=demo) để dùng đồng hồ mô phỏng. [DEMO.md](DEMO.md) có các thao tác trình diễn.

Ở chế độ giờ thực, bản đồ nằm ngay cạnh form **Lên lịch ăn trưa**. Bấm ghim để chọn điểm xuất phát, điểm quay lại hoặc xem quán. Sau khi bấm **Tìm quán về kịp**, các quán đủ dự phòng trong kết quả được đánh dấu trên bản đồ. Mở **Xem tuyến** từ ghim hoặc thẻ quán để xem chặng đi, quãng đường và số phút. Khi đổi quán, chặng đi bắt đầu từ quán vừa xác nhận đã đến.

### Dẫn đường trong Kế hoạch

Chọn quán rồi bấm **Bắt đầu đi**, hoặc mở **Xem tuyến** và chọn **Chọn quán và bắt đầu đi**. Kế hoạch hiển thị bản đồ của chặng đang đi, bước kế tiếp, quãng đường và giờ dự kiến về lớp. **Đã đến quán** chuyển sang bước dùng bữa. Sau khi ăn xong, Kế hoạch hiển thị chặng về lớp.

**Bật GPS** để theo dõi tiến độ và cập nhật tuyến trong tab Kế hoạch. Trình duyệt cần quyền vị trí trên HTTPS hoặc localhost. Khi sai số lớn, Ichigo giữ tuyến đang có. Khi nhiều lần đo cho thấy người dùng đã đi lệch, Ichigo tìm tuyến mới từ lối đi gần vị trí nhận được. Nếu vị trí nằm ngoài mạng đường đã đóng gói, giao diện giữ tuyến cũ để tham khảo. **Xem các bước đi bộ** vẫn dùng được khi GPS tắt. **Mở Google Maps** nằm trong **Tùy chọn**. [Geolocation API](https://developer.mozilla.org/en-US/docs/Web/API/Geolocation/watchPosition).

Vị trí GPS được xử lý trong trình duyệt cho màn dẫn đường. Ichigo dừng theo dõi khi người dùng rời màn hoặc tắt GPS. Tuyến dựa trên dữ liệu bản đồ, nên lối vào và giờ cổng vẫn cần đối chiếu tại chỗ.

SQLite lưu khẩu vị và đánh giá công khai trong `data/ichigo.sqlite`. Bản local dùng chung dữ liệu với những người truy cập cùng máy chủ. Khẩu vị thực gắn với cookie của trình duyệt. Giờ về thường dùng lưu trong `localStorage`.

## Thời gian và hành trình

`public/model.js` tính mọi chặng theo phút. **Giờ về dự kiến** cộng thời gian đi, chờ, ăn và quay về. **Mốc có dự phòng** cộng thêm thời gian dự phòng. **Phút dư** là phần còn lại sau mốc đó. Vì vậy, phương án có thể về đúng hạn và vẫn thiếu dự phòng.

Hai chế độ dùng cùng phép tính. Giờ thực đọc đồng hồ theo `Asia/Ho_Chi_Minh`. Giờ mô phỏng tiến khi tua hoặc xác nhận chặng trong bản trình chiếu. Giờ báo còn phải chờ tạo một mốc dự báo nhận món. Chỉnh mốc này giữ nguyên đồng hồ nếu người dùng không xác nhận thêm phút đã trôi qua.

`public/journey.js` giữ nhật ký các lần đến quán, mốc bắt đầu, điểm quay lại, hạn về và lựa chọn ban đầu. `public/lunch.js` lưu bản nháp và hành trình của mỗi chế độ trong khóa riêng của `sessionStorage`. Người dùng có thể đổi trang hoặc tải lại trong cùng tab để tiếp tục. Khi đã đến quán, phép tính đổi quán bắt đầu từ vị trí vừa xác nhận và cập nhật quán đích sau khi người dùng chọn **Đổi quán**.

Hồ sơ và đánh giá thử dùng khóa riêng trong `sessionStorage`. Bài thử có nhãn **Bài thử · Riêng bạn** và không tham gia điểm sao. Ở chế độ thực, Node/SQLite và Worker/D1 dùng chung bộ kiểm tra dữ liệu đầu vào. Bản này dùng cấu trúc dữ liệu có sẵn.

## Chạy kiểm thử

```powershell
npm test
```

Bộ test kiểm tra công thức, dữ liệu cũ, các mốc chờ, đổi quán, kết thúc hành trình và hợp đồng API trên SQLite lẫn Worker. Kiểm tra giao diện gồm các mốc ở [DEMO.md](DEMO.md), chuyển chế độ, khôi phục sau lỗi mạng, xem thực đơn và đăng đánh giá trên máy.

## Dữ liệu quán và đường đi

Ichigo có bốn điểm trong trường gồm **C1, D3, D9 và B1**, cùng 23 quán thật. Tọa độ đối chiếu từ OpenStreetMap, sơ đồ của trường và hồ sơ từng địa chỉ. Các quán dưới đây là ví dụ. Trang chi tiết có liên kết đến nguồn thông tin và ảnh. [Sơ đồ HUST](https://users.soict.hust.edu.vn/linhdt/drl/STSV.pdf#page=129).

| Quán | Địa chỉ |
| --- | --- |
| Căng tin D2A · Hải Yến | Tầng 3, nhà D2A, Đại học Bách khoa Hà Nội |
| Nhà ăn sinh viên A1-5 | Nhà A15, 15 Tạ Quang Bửu |
| Cơm niêu KOMBO | 46 Trần Đại Nghĩa |
| Lotteria Lê Thanh Nghị | 138 Lê Thanh Nghị |
| Popeyes Lê Thanh Nghị | 104 Lê Thanh Nghị |
| Xôi Yến Bách Khoa | 106 ngõ 48 Tạ Quang Bửu |
| Bánh Tráng Phú Cường | 340 Bà Triệu |
| Bánh mì giò chả Dũng Hạnh | 20 Lê Đại Hành |
| Bún ốc Chúc Thúy | 169 Mai Hắc Đế |
| Zin Chicken | 60 Lê Thanh Nghị |
| Cơm Gà Zòn | 28 ngõ 183 Trần Đại Nghĩa |
| Bún cá chấm giòn | 11 Tạ Quang Bửu |

Bản đồ dùng Leaflet với dữ liệu đường, lối đi và tòa nhà đóng gói sẵn quanh Bách Khoa. Bộ sinh dữ liệu tìm tuyến trên mạng đường cho phép đi bộ, tính khoảng cách theo từng đoạn và làm tròn phút lên cho từng chặng. Phép tính hạn về dùng cùng thời gian đang hiển thị trên bản đồ. Nút **Mở Google Maps** đưa người dùng sang chỉ đường đi bộ theo hai đầu tuyến.

Thời gian đi bộ là ước tính trên trích đoạn bản đồ, chưa tính tình trạng cổng và thời gian đi lại bên trong tòa nhà. Thời gian chờ là ước tính riêng của từng quán. Nếu thiếu dữ liệu, Ichigo tạm tính 8 phút. Khi người dùng nhập số phút còn chờ tại quán, số đó thay thế ước tính cũ. Ảnh lấy từ hồ sơ quán hoặc thương hiệu. Mức giá công khai là mức tham khảo. Tình huống mẫu dùng cùng danh sách quán và tuyến đi bộ với đồng hồ mô phỏng.

Dữ liệu địa lý dẫn xuất trong `public/campus-walk.js`, `public/campus-paths.js`, `public/campus-basemap.js` và `public/campus-network.js` dùng giấy phép ODbL 1.0 và ghi nhận OpenStreetMap. Để cập nhật tuyến, tải [trích đoạn OpenStreetMap quanh Bách Khoa](https://api.openstreetmap.org/api/0.6/map.json?bbox=105.8348,20.9965,105.854,21.013) về một tệp JSON, rồi chạy `python scripts/build-campus-map.py <đường-dẫn-tệp-json>`. [Bản quyền OpenStreetMap](https://www.openstreetmap.org/copyright).

## Cloudflare Workers và D1

Cấu hình hiện có phục vụ thư mục `public/` và gắn D1 với tên `DB`. Cài Wrangler từ lockfile, áp dụng migration vào D1 local, rồi chạy Worker ở local.

```powershell
npm ci
npx wrangler d1 migrations apply DB --local
npm run dev:cloudflare -- --local
```

Mở [Worker local](http://127.0.0.1:8787). Có thể kiểm tra bundle và binding bằng `npm run deploy -- --dry-run`. [Wrangler Workers](https://developers.cloudflare.com/workers/wrangler/commands/workers/) và [Wrangler D1](https://developers.cloudflare.com/workers/wrangler/commands/d1/).

Khi nhóm duyệt phát hành, người phụ trách đăng nhập bằng `npx wrangler login` và xác nhận Worker cùng binding `DB` đang trỏ vào đúng dự án. Với D1 mới, khởi tạo các bảng bằng `npx wrangler d1 migrations apply DB --remote`. Với D1 đã dùng, xem migration còn chờ bằng `npx wrangler d1 migrations list DB --remote` trước khi phát hành. Dùng `npm run deploy` sau khi đã kiểm tra bản local. Các site dùng cùng một Worker sẽ đọc dữ liệu từ D1 được cấu hình cho Worker đó. [Cấu hình Wrangler](https://developers.cloudflare.com/workers/wrangler/configuration/).
