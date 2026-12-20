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

  // 2. Thông tin gói phát hành
  release: {
    title: "Shinobi Offline — Bản Hoàn Thiện Cộng Đồng",
    shortTitle: "GET LINK SHINOBI OFFLINE",
    subtitle: "Naruto Mobile SEA v1.80.80.8 · Server Rust 100% Offline · Việt Hóa Đầy Đủ 4.441 Gói",
    version: "v1.0.0 All-in-One",
    updatedAt: "20/12/2026",
    fileName: "Shinobi_Offline_Full_v1.0.0.zip",
    fileSize: "22.85 GB",
    fileCount: "70.184 tệp",
    sha256: "876bc054570087d979fd66657a15e4ea7f485b1a908f98d92ab310126446b41a",
    minDiskFree: "~50 GB trống",
    recommendedEmulator: "MuMu Player 12 (64-bit, bật Root)",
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
      id: "primary-link4m",
      mirrorKey: "primary",
      name: "Link Chính — Tải Trực Tiếp File ZIP (22.85 GB)",
      host: "Google Drive (Tốc độ cao)",
      adProvider: "Link4m",
      adHint: "Link tải được cấp qua cổng bảo vệ HMAC — vượt 1 bước Link4m (~15 giây) để tải file 22.85 GB",
      badge: "Khuyên dùng",
      recommended: true,
      enabled: true,
      note: "Link trực tiếp file Shinobi_Offline_Full_v1.0.0.zip (22.85 GB) trên Google Drive",
    },
    {
      id: "folder-link4m",
      mirrorKey: "folder",
      name: "Link Thư Mục Google Drive (Gồm ZIP + SHA-256)",
      host: "Google Drive Folder",
      adProvider: "Link4m",
      adHint: "Mở thư mục Google Drive gồm file game + file kiểm chứng SHA-256",
      badge: "Kèm SHA-256",
      recommended: false,
      enabled: true,
      note: "Dùng khi muốn tải thêm file .sha256 hoặc dự phòng nếu link file chính quá lượt tải",
    },
  ],

  lazyAdScripts: [],

  interstitial: {
    enabled: true,
    countdownSeconds: 2,
    modalBannerHtml: "",
    sponsorButtonText: "",
    sponsorButtonUrl: "",
  },

  adSlots: {
    topBannerHtml: "",
    midBannerHtml: "",
  },

  community: {
    authorName: "Shinobi Offline Community",
    tiktokUrl: "https://www.tiktok.com/@liwctuaz?is_from_webapp=1&sender_device=pc",
    discordUrl: "",
    facebookUrl: "",
    youtubeUrl: "",
    donateNote:
      "Chỉ cần tắt AdBlock (nếu đang bật) và Follow TikTok @liwctuaz (tối thiểu 6 giây) để hệ thống HMAC tự cấp link tải Google Drive 22.85 GB!",
  },
};
