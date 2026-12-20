/**
 * ============================================================================
 *  CẤU HÌNH TRANG TẢI GAME & CỔNG BẢO VỆ CLOUDFLARE HMAC
 * ============================================================================
 *  MỌI LINK RÚT GỌN LINK4M ĐƯỢC LƯU MÃ HÓA TRÊN CLOUDFLARE WORKER (SECRET).
 *  Không chứa bất kỳ URL Link4m hay Google Drive nào trong mã nguồn công khai!
 */

window.SHINOBI_SITE_CONFIG = {
  // 1. Cổng xác thực HMAC phía server (Cloudflare Worker — miễn phí 100k req/ngày)
  security: {
    gateApiBase: "https://shinobi-unlock-gate.music-home-uypc1.workers.dev",
    adblockGuard: true,
    minAwaySeconds: 6,
  },

  // 2. Thông tin gói phát hành v1.1.0 (Dùng chung 1 bản APK cho Android & PC Giả lập)
  release: {
    title: "NARUTO OFFLINE — Android & PC (Hybrid v1.1.0)",
    shortTitle: "GET LINK NARUTO OFFLINE",
    subtitle: "1 File APK Duy Nhất cho Điện Thoại Android & PC Giả Lập · Mặc Định VPS Cộng Đồng + Dự Phòng Offline Trên Máy · Việt Hóa 4.441 Gói",
    version: "v1.1.0 · Android & PC",
    updatedAt: "20/12/2026",
    fileName: "Naruto_Offline_v1.1.0.apk (+ Data .zip)",
    fileSize: "1.65 GB APK + Data",
    fileCount: "466 Ninja · 4.441 gói VH",
    sha256: "f648c92523dde9fe070307ac9771aa448c1a570d023fd2a250064bfd5633b7c9",
    dataSha256: "876bc054570087d979fd66657a15e4ea7f485b1a908f98d92ab310126446b41a",
    minDiskFree: "~25 GB (Data) / ~45 GB (khi giải nén)",
    recommendedEmulator: "Android 8+ (Không cần Root) hoặc PC MuMu 12 / LDPlayer",
  },

  // 3. Nhiệm vụ mở khóa tuần tự (kiểm tra thời gian rời tab thực tế + HMAC phía server)
  unlockFlow: {
    enabled: true,
    taskWaitSeconds: 6,
    expiresAt: null,
    tasks: [
      {
        id: "task-tiktok",
        label: "Follow Kênh TikTok (@liwctuaz)",
        sublabel: "Mở TikTok bấm Follow @liwctuaz và ở lại tối thiểu 6 giây rồi quay lại đây",
        icon: "tiktok",
        enabled: true,
        requireTabAway: true,
        url: "https://www.tiktok.com/@liwctuaz?is_from_webapp=1&sender_device=pc",
      },
    ],
    helpVideos: [
      { label: "Hướng dẫn vượt Link Chính (Link4m)", url: "" },
    ],
    vipBypass: { label: "", url: "" },
  },

  // 4. Danh sách Mirror (URL thật chỉ được Cloudflare Worker trả về sau khi xác thực HMAC!)
  mirrors: [
    {
      id: "folder-link4m",
      mirrorKey: "folder",
      name: "Kho Google Drive Đầy Đủ — APK v1.1.0 (1.65 GB) + Data (.zip)",
      host: "Google Drive Folder (Tốc độ cao)",
      adProvider: "Link4m",
      adHint: "Mở thư mục Google Drive gồm Naruto_Offline_v1.1.0.apk, gói Data .zip và mã kiểm chứng SHA-256",
      badge: "Khuyên dùng",
      recommended: true,
      enabled: true,
      note: "Chứa đủ bộ Naruto_Offline_v1.1.0.apk (1.65 GB) + Data (.zip) dùng chung cho cả Android lẫn PC giả lập MuMu 12 / LDPlayer",
    },
    {
      id: "primary-link4m",
      mirrorKey: "primary",
      name: "Link Trực Tiếp Gói Data (.zip — 22.85 GB)",
      host: "Google Drive (File trực tiếp)",
      adProvider: "Link4m",
      adHint: "Link tải trực tiếp file Data .zip (dùng nút 'Nạp file Data (.zip)' trong app để giải nén tự động không cần Root)",
      badge: "Gói Data Full",
      recommended: false,
      enabled: true,
      note: "Dùng để tải trực tiếp gói dữ liệu 20 GB + 4.441 gói Việt hóa (tương thích hoàn toàn với nút Nạp Data trong APK v1.1.0)",
    },
    {
      id: "gofile-link4m",
      mirrorKey: "gofile",
      name: "Kho Dự Phòng Gofile.io Đầy Đủ — APK v1.1.0 + Data (.zip — 22.85 GB)",
      host: "Gofile.io (Dự phòng Full tốc độ cao)",
      adProvider: "Link4m",
      adHint: "Kho dự phòng đầy đủ gồm Naruto_Offline_v1.1.0.apk (1.65 GB), gói Data .zip (22.85 GB) và file .sha256 (dùng khi Google Drive hết lượt tải 24h)",
      badge: "Dự phòng Full",
      recommended: false,
      enabled: true,
      note: "Dùng khi Google Drive báo vượt giới hạn lượt tải 24h · Đầy đủ cả APK v1.1.0, gói Data .zip 22.85 GB & mã kiểm chứng SHA-256",
    },
  ],

  lazyAdScripts: [],

  interstitial: {
    enabled: true,
    countdownSeconds: 1,
    modalBannerHtml: "",
    sponsorButtonText: "",
    sponsorButtonUrl: "",
  },

  adSlots: {
    topBannerHtml: "",
    midBannerHtml: "",
  },

  community: {
    authorName: "NARUTO OFFLINE — Cộng Đồng Bảo Tồn Game",
    tiktokUrl: "https://www.tiktok.com/@liwctuaz?is_from_webapp=1&sender_device=pc",
    bugReportUrl: "https://docs.google.com/document/d/1tnlFg7bWrcvYKJbHSX9ANngmGmZwOigPem_1fjTVss4/edit?tab=t.0",
    discordUrl: "",
    facebookUrl: "",
    youtubeUrl: "",
    donateNote:
      "Bản v1.1.0 dùng chung 1 file APK duy nhất cho cả Điện thoại Android (không cần Root) và PC Windows (MuMu 12 / LDPlayer). Chỉ cần Follow TikTok @liwctuaz (tối thiểu 6 giây) để mở khóa kho tải Google Drive!",
  },
};
