# Hướng Dẫn Gắn Link Quảng Cáo & Đưa Trang Tải Game Lên Web (Miễn Phí 100%)

Thư mục này là một **trang web tĩnh 100%** (`index.html`, `styles.css`, `app.js`, `config.js`) — không cần server backend, không cần cài Node/Build, mở trực tiếp trên trình duyệt là chạy ngay và có thể host **miễn phí trọn đời** trên Cloudflare Pages / GitHub Pages / Vercel.

---

## Bước 1: Upload File Game (`Shinobi_Offline_Full_v1.0.0.zip` — 22.85 GB)

Chọn 1–2 dịch vụ lưu trữ để có link chính + link dự phòng:
- **Google Drive** *(gói Google One >= 100 GB)*: Tốc độ tải nhanh nhất cho mạng Việt Nam. Nên có thêm 1 mirror dự phòng tránh giới hạn băng thông 24h.
- **TeraBox** *(miễn phí 1 TB)* hoặc **Gofile.io** *(không giới hạn kích thước mỗi tệp)*: Rất dễ up file lớn 22.85 GB.
- **Fshare / Mega**: Phù hợp làm link dự phòng hoặc link tải nhanh cho người chơi có tài khoản VIP.

Sau khi upload xong, bật quyền chia sẻ **"Bất kỳ ai có liên kết đều có thể xem/tải"** và copy link tải gốc.

---

## Bước 2: Tạo Link Rút Gọn Quảng Cáo (Kiếm Tiền Theo Lượt Tải)

Đăng ký tài khoản tại 1 hoặc nhiều nền tảng phổ biến (hỗ trợ rút về Ngân hàng VN / Momo / PayPal):
1. **Link4m.com** hoặc **Yeumoney.com**: Rất quen thuộc với cộng đồng game thủ Việt Nam, rút tiền về ngân hàng VN / Momo nhanh.
2. **LootLabs.gg** hoặc **Linkvertise.com**: Tỷ lệ trả thưởng (CPM) cao cho người chơi quốc tế.

Dán link tải gốc ở Bước 1 vào trang rút gọn → nhận lại **link vượt quảng cáo** (dạng `https://link4m.com/...`, `https://yeumoney.com/...`, `https://loot-link.com/...`).

---

## Bước 3: Dán Link Vào Duy Nhất File `config.js`

Mở file [`config.js`](config.js) bằng Notepad hoặc VS Code và sửa mục `mirrors`:

```js
mirrors: [
  {
    id: "primary-link4m",
    name: "Link Chính — Tốc Độ Cao",
    host: "Google Drive",
    adProvider: "Link4m",
    adHint: "Vượt 1 bước Link4m (~15 giây) để nhận link tải trực tiếp",
    badge: "Khuyên dùng",
    recommended: true,
    enabled: true,
    url: "https://link4m.com/THAY_MA_CUA_BAN", // <--- DÁN LINK THẬT VÀO ĐÂY
    note: "Tải ổn định nhất cho mạng Việt Nam · Bản All-in-One 22.85 GB",
  },
  ...
]
```

### Tùy chỉnh thêm trong `config.js` (nếu muốn tăng doanh thu kép)
- **Tắt/bật trang chờ trung gian (`interstitial`):**
  - `enabled: true, countdownSeconds: 5`: Hiện hộp hướng dẫn vượt link an toàn + đếm ngược 5 giây rồi mở nút sang Link4m/Yeumoney (giúp người chơi biết cách tránh quảng cáo giả và không bỏ cuộc giữa chừng).
  - `enabled: false`: Bấm vào nút Mirror sẽ chuyển thẳng sang Link4m/Yeumoney ngay lập tức.
- **Gắn thêm Banner Quảng Cáo (Adsterra / Monetag / Google AdSense):**
  - Dán đoạn mã HTML banner vào `adSlots.topBannerHtml`, `adSlots.midBannerHtml`, hoặc `interstitial.modalBannerHtml`.
  - Nếu để trống `""`, toàn bộ khung banner tự ẩn sạch không để khoảng trống xấu.
- **Link Cộng Đồng / Kênh YouTube / Discord / Facebook:**
  - Điền vào mục `community` (`discordUrl`, `facebookUrl`, `youtubeUrl`) — các nút sẽ tự hiện ở chân trang.

---

## Bước 4: Đưa Trang Web Lên Mạng Miễn Phí Trong 2 Phút

### Cách nhanh nhất (Kéo-thả 30 giây): Cloudflare Pages
1. Vào [dash.cloudflare.com](https://dash.cloudflare.com) → **Workers & Pages** → **Create** → **Pages** → **Upload assets**.
2. Đặt tên dự án (ví dụ `shinobi-offline-vn`) → kéo thả toàn bộ thư mục `download-landing-page` vào.
3. Bấm **Deploy site** → Bạn có ngay đường link `https://shinobi-offline-vn.pages.dev` miễn phí trọn đời, băng thông không giới hạn!

### Cách 2: GitHub Pages
1. Tạo 1 repo mới trên GitHub → tải 4 file (`index.html`, `styles.css`, `app.js`, `config.js`) lên nhánh `main`.
2. Vào **Settings → Pages → Source: Deploy from a branch (`main` / `/root`)** → Save.
3. Sau ~1 phút trang sẽ chạy tại `https://<ten-github>.github.io/<ten-repo>/`.

> **Mẹo cực quan trọng:** Khi chia sẻ lên YouTube, TikTok, Facebook, hãy chia sẻ **link trang Landing Page này** (thay vì link Link4m trực tiếp). Sau này nếu Google Drive bị chết link hoặc bạn đổi sang Yeumoney/LootLabs, bạn chỉ cần sửa mỗi file `config.js` và up lại — toàn bộ bài đăng cũ vẫn sống 100%!
