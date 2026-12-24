# Ghi chú SEO và GEO khi ghép CMS

Các trang HTML mẫu đã có đủ thẻ. CMS chỉ cần thay giá trị theo từng bài. URL trong mẫu là URL thật của vovgiaothong.vn.

## Việc phải làm trên máy chủ
1. **Tạo trang `/nghe-dai/`.** Đây là URL mới duy nhất, lấy giao diện từ `radio.html`. Nếu chọn tên khác thì đổi ở canonical, JSON-LD, sitemap và `llms.txt`.
2. **Trả đúng mã 404.** Hiện nay đường dẫn sai như `/rss/`, `/nghe-dai/` trả về trang chủ với mã 200. Google coi đây là lỗi soft 404.
3. **Mỗi tập podcast chỉ một URL.** Cùng một tập đang có ở `/podcast/…` và `/newsaudio/…`. Mẫu chọn `/podcast/…` vì sitemap hiện tại dùng URL này. Chuyển hướng 301 từ URL còn lại, hoặc đặt canonical về `/podcast/…`.
4. **Thêm canonical cho mọi bài viết.** Site cũ chưa có.
5. **Giữ nguyên URL bài cũ** (`/newsaudio/ten-bai-d58014.html`). Đổi URL nào thì chuyển hướng 301 URL đó.
6. **Đặt các tệp ở gốc tên miền:** `robots.txt`, `llms.txt`, `sitemap.xml`, `sitemap-news.xml`, `rss/`. Đường dẫn ảnh `/images/…` trong thẻ chia sẻ cũng tính từ gốc.

## Trường CMS cần xuất cho mỗi loại trang

| Trang mẫu | Dữ liệu có cấu trúc | Trường cần thay |
|---|---|---|
| `index.html` | NewsMediaOrganization, WebSite, ItemList | Danh sách URL tin mới |
| `cate.html` | CollectionPage, BreadcrumbList | Tên, mô tả, URL chuyên mục, danh sách tin |
| `detail.html` | NewsArticle, AudioObject, BreadcrumbList | Tiêu đề, sapo, tóm tắt, tác giả, ngày đăng, ngày sửa, ảnh, từ khóa, audio |
| `podcast.html` | ItemList các PodcastSeries | Danh sách chương trình |
| `podcast_show.html` | PodcastSeries, PodcastEpisode | Thông tin chương trình, các tập, link RSS |
| `podcast_detail.html` | PodcastEpisode, AudioObject | Tiêu đề, mô tả, tác giả, ngày, MP3, thời lượng |
| `radio.html` | RadioBroadcastService, FAQPage | Lịch phát, câu hỏi thường gặp |
| `multimedia.html` | VideoObject | Tiêu đề, ngày, ID YouTube, ảnh đại diện |
| `search.html` | Không có, đặt `noindex` | Không chặn trong robots.txt, nếu chặn thì Google không đọc được `noindex` |

## Quy tắc nhập liệu
- **Mô tả:** 120–160 ký tự, viết trọn câu.
- **Tóm tắt trên trang bài viết:** 3–4 ý, mỗi ý tự đứng được một mình, có tên riêng, con số và mốc thời gian. Chỉ lấy thông tin có trong bài.
- **Ngày sửa (`dateModified`, `article:modified_time`):** chỉ đổi khi nội dung bài thực sự thay đổi.
- **Ảnh chia sẻ:** 1200×630, dạng JPG. Ảnh trong bài có `alt` mô tả đúng nội dung ảnh.
- **Ảnh trong trang:** xuất WebP hai cỡ 400 và 800, giữ JPG làm bản dự phòng, luôn khai báo `width` và `height`.
- **Câu hỏi thường gặp ở trang nghe đài:** sửa lịch phát thì sửa cả câu trả lời và khối JSON-LD cho khớp.

## Sitemap và RSS
- `sitemap-news.xml` chỉ chứa bài đăng trong 48 giờ gần nhất. CMS phải tự sinh lại khi có bài mới.
- `sitemap.xml` trong thư mục này là mẫu cấu trúc, chưa đủ toàn bộ bài.
- Mỗi chương trình podcast cần một RSS theo mẫu `rss/bo-hanh-qua-pho.xml`. Có RSS thì đăng ký được lên Apple Podcasts và Spotify.

## Quyền truy cập của bot AI
`robots.txt` mẫu đang cho phép cả hai nhóm:
- **Bot tìm kiếm AI:** nên giữ, đây là điều kiện để được ChatGPT, Claude, Perplexity trích dẫn.
- **Bot huấn luyện AI:** tòa soạn tự quyết định, có hướng dẫn chặn ngay trong tệp.

## Sau khi lên sóng
- Gửi hai sitemap trong Google Search Console và Bing Webmaster Tools.
- Kiểm tra bài mẫu bằng Rich Results Test của Google.
