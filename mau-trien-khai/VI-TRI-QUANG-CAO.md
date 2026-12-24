# Vị trí quảng cáo khi ghép CMS

Bản mới giữ nguyên số vùng và mã vùng đang bật trên vovgiaothong.vn (đối chiếu ngày 24/12/2026).
Mã vùng: `zone-{trang}-{vị trí}`. PC là màn hình từ 993px, Mobile gồm cả máy tính bảng.

| Trang | Tệp mẫu | Mã trang | PC | Mobile | Tổng |
|---|---|---|---|---|---|
| Trang chủ | `index.html` | 0 | 1, 16, 26, 17 | 22, 23, 24, 25 | 8 |
| Mục tin | `cate.html` | 1 (Thời sự) | 1, 16, 26, 18, 17, 20, 19 | 22, 23, 24, 25, 13 | 12 |
| Chi tiết bài | `detail.html` | 17 (Sự việc) | 1, 5, 7, 8, 19 | 22, 14, 13 | 8 |
| Podcast | `podcast.html` | 15 | 1, 18, 16, 26, 17, 20, 19 | 22, 23, 24, 25, 13 | 12 |
| Chương trình | `podcast_show.html` | 31 (Bộ hành qua phố) | 1, 16, 26, 17, 20, 18, 19 | 22, 23, 24, 25, 13 | 12 |
| Tập podcast | `podcast_detail.html` | 31 | 1, 19 | 22, 14, 13 | 5 |
| Multimedia | `multimedia.html` | 9 | 1, 16, 26, 18, 17, 20, 19 | 22, 23, 24, 25, 13 | 12 |

Mã trang đổi theo từng chuyên mục, như site cũ.

## Kích thước

| Vị trí | Nằm ở | Kích thước |
|---|---|---|
| 1 | PC, trên header | 970×90 (*) |
| 5 | PC, dưới header trang chi tiết | 970×90 (*) |
| 7 | PC, cuối bài | 728×90 (*) |
| 8 | PC, dưới ô ý kiến | 300×250 |
| 16 | PC, cột phải | 300×450 |
| 26 | PC, cột phải | 300×300 |
| 17, 20 | PC, cột phải | 300×250 |
| 18 | PC, giữa trang | 970×250 |
| 19 | PC, trên chân trang | 970×250 |
| 22 | Mobile, trên header | 320×100 (*) |
| 23 | Mobile, sau khối đầu trang | 320×100 (*) |
| 14 | Mobile, cuối bài | 320×100 (*) |
| 24, 25 | Mobile, giữa trang | 300×250 |
| 13 | Mobile, trên chân trang | 300×250 |

(*) Site cũ để trống các vùng này nên không có kích thước để đối chiếu. Số trong bảng là đề xuất.

## Ghép vào CMS

- Thay toàn bộ nội dung bên trong `<div id="zone-…" class="ad__body">` bằng mã quảng cáo. Ảnh trong `images/qc/` chỉ là mẫu.
- Vùng rỗng tự ẩn cả nhãn "Quảng cáo", không để lại khoảng trống.
- Tệp `/zones/zone-….js` của site cũ gọi `$('#zone-…').html(…)` nên cần jQuery. Bản mới không dùng jQuery: hãy nạp jQuery trước các tệp này, hoặc để CMS in thẳng HTML quảng cáo vào trang.
- In thẳng HTML là cách nên dùng: trang không bị giật khi quảng cáo hiện ra. Ảnh cần có `width` và `height`.
- Link quảng cáo để `rel="nofollow sponsored noopener"`.
- Site cũ còn nạp Google AdSense. Bản mẫu không gắn mã này, CMS tự thêm nếu còn dùng.

## Trang liên hệ và demo quảng cáo

- Tệp mẫu `lien-he-quang-cao.html`, thay cho `/lien-he-quang-cao-p3.html` của site cũ.
- Khung xem trước là iframe mở chính các trang của site kèm `?demo=quang-cao`. Máy chủ phải cho nhúng cùng tên miền: `X-Frame-Options: SAMEORIGIN`, không dùng `DENY`.
- Ở chế độ demo, vùng rỗng vẫn hiện khung "Còn trống" theo `data-size` trên `.ad__body`. Giữ thuộc tính này khi ghép.
- Danh sách vị trí trong trang là HTML tĩnh. Thêm hay bớt vùng trên trang thật thì sửa cả ở đây.
- Khi ghép, đổi `data-page` và đường dẫn iframe trong `handleAdDemo` (`js/main.js`) sang địa chỉ thật của từng loại trang.
- Vị trí 1 và 22 đang treo banner nhà `images/qc/nha-970x90.jpg` và `nha-320x100.jpg`, bấm vào sẽ sang trang này. Có quảng cáo thật thì thay thế.
- Vị trí 5, 7, 14, 23 treo banner mời đặt chỗ `images/qc/dat-cho-….jpg`, cũng dẫn sang trang này.
