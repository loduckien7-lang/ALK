// Dịch vụ gọi Public REST API tin tức tiếng Việt (VnExpress RSS qua rss2json)
// Kết hợp dự phòng mượt về data/fallback-news.json, cố định đúng 12 bài viết
// Phụ trách: Thành viên 2 (Lò Đức Kiên)

import { auth, db } from "./firebase-config.js";
import {
  doc,
  getDoc
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const FALLBACK_NEWS_URL = "./data/fallback-news.json";
const RSS2JSON_BASE = "https://api.rss2json.com/v1/api.json?rss_url=";
const CACHE_KEY = "btl_tv2_news_cache_vi_v4";
const API_TIMEOUT_MS = 6000;

const VIETNAMESE_FEEDS = [
  {
    category: "Công nghệ",
    rssUrl: "https://vnexpress.net/rss/so-hoa.rss",
    sourceName: "VnExpress Số hóa"
  },
  {
    category: "Khoa học",
    rssUrl: "https://vnexpress.net/rss/khoa-hoc.rss",
    sourceName: "VnExpress Khoa học"
  },
  {
    category: "Kinh doanh",
    rssUrl: "https://vnexpress.net/rss/kinh-doanh.rss",
    sourceName: "VnExpress Kinh doanh"
  }
];

// Ánh xạ liên kết bài viết VnExpress thật cho 9 bài trong data/fallback-news.json
export const REAL_SOURCE_URLS = {
  "tech-001": "https://vnexpress.net/gioi-lap-trinh-viet-xao-tron-vi-ai-nam-2026-5156280.html",
  "tech-002": "https://vnexpress.net/wi-fi-7-khac-biet-the-nao-so-voi-wi-fi-6-va-6e-4665942.html",
  "tech-003": "https://vnexpress.net/chip-2-nm-dat-do-the-nao-4692780.html",
  "sci-001": "https://vnexpress.net/phat-hien-nuoc-o-hanh-tinh-cach-trai-dat-40-nam-anh-sang-4584963.html",
  "sci-002": "https://vnexpress.net/xuat-hien-pin-xe-dien-the-ran-nhe-hon-75-so-voi-hien-nay-5048972.html",
  "sci-003": "https://vnexpress.net/lo-phan-ung-nhiet-hach-phap-lap-ky-luc-plasma-4851686.html",
  "biz-001": "https://vnexpress.net/viet-nam-co-the-la-cu-diem-trung-tam-du-lieu-khu-vuc-4972062.html",
  "biz-002": "https://vnexpress.net/du-khach-singapore-co-the-thanh-toan-qr-tai-viet-nam-5092575.html",
  "biz-003": "https://vnexpress.net/nganh-logistics-tren-duong-dua-cong-nghe-4922238.html"
};

// Ánh xạ ảnh minh họa thật chất lượng cao từ Unsplash khớp đúng chủ đề từng bài
export const REAL_IMAGES = {
  "tech-001": "https://images.unsplash.com/photo-1555066931-4365d14bab8c?w=800&auto=format&fit=crop&q=80",
  "tech-002": "https://images.unsplash.com/photo-1544197150-b99a580bb7a8?w=800&auto=format&fit=crop&q=80",
  "tech-003": "https://images.unsplash.com/photo-1518770660439-4636190af475?w=800&auto=format&fit=crop&q=80",
  "tech-004": "https://images.unsplash.com/photo-1550751827-4bd374c3f58b?w=800&auto=format&fit=crop&q=80",
  "tech-005": "https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?w=800&auto=format&fit=crop&q=80",
  "tech-006": "https://images.unsplash.com/photo-1485827404703-89b55fcc595e?w=800&auto=format&fit=crop&q=80",
  "sci-001": "https://images.unsplash.com/photo-1462331940025-496dfbfc7564?w=800&auto=format&fit=crop&q=80",
  "sci-002": "https://images.unsplash.com/photo-1593941707882-a5bba14938c7?w=800&auto=format&fit=crop&q=80",
  "sci-003": "https://images.unsplash.com/photo-1532094349884-543bc11b234d?w=800&auto=format&fit=crop&q=80",
  "biz-001": "https://images.unsplash.com/photo-1558494949-ef010cbdcc31?w=800&auto=format&fit=crop&q=80",
  "biz-002": "https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?w=800&auto=format&fit=crop&q=80",
  "biz-003": "https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?w=800&auto=format&fit=crop&q=80"
};

// Ảnh dự phòng từ Unsplash theo chuyên mục nếu bài viết API thiếu ảnh
export const CATEGORY_FALLBACK_IMAGES = {
  "Công nghệ": "https://images.unsplash.com/photo-1518770660439-4636190af475?w=800&auto=format&fit=crop&q=80",
  "Khoa học": "https://images.unsplash.com/photo-1451187580459-43490279c0fa?w=800&auto=format&fit=crop&q=80",
  "Kinh doanh": "https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=800&auto=format&fit=crop&q=80"
};

// Ảnh SVG nội tuyến dự phòng cuối cùng khi mất mạng hoàn toàn để không bao giờ vỡ ảnh
const INLINE_SVG_FALLBACK =
  "data:image/svg+xml;charset=UTF-8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450" viewBox="0 0 800 450">' +
      '<rect width="800" height="450" fill="#0f172a"/>' +
      '<text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="#e2e8f0" font-family="sans-serif" font-size="28">Bản tin công nghệ</text>' +
      "</svg>"
  );

// 3 bài Công nghệ dự phòng bổ sung nếu nguồn API VnExpress Số hóa gặp sự cố
const EXTRA_TECH_FALLBACK = [
  {
    id: "tech-004",
    title: "Xu hướng bảo mật không tin cậy trong hạ tầng điện toán đám mây doanh nghiệp",
    summary:
      "Kiến trúc bảo mật xác thực liên tục giúp các tổ chức công nghệ ngăn chặn rò rỉ dữ liệu và đối phó hiệu quả hơn trước các chiến dịch tấn công tự động bằng trí tuệ nhân tạo.",
    content:
      "Khi mô hình làm việc kết hợp và hạ tầng đa đám mây trở thành tiêu chuẩn vận hành, ranh giới mạng nội bộ truyền thống không còn đủ khả năng bảo vệ dữ liệu doanh nghiệp. Kiến trúc Zero Trust (bảo mật không tin cậy) đang được ưu tiên triển khai rộng rãi nhờ nguyên tắc xác thực mọi yêu cầu truy cập bất kể xuất phát từ bên trong hay bên ngoài hệ thống.\n\nThay vì cấp quyền một lần rồi duy trì kéo dài, nền tảng Zero Trust liên tục đánh giá ngữ cảnh thiết bị, vị trí địa lý, hành vi người dùng và mức độ nhạy cảm của tài nguyên theo thời gian thực. Cách tiếp cận phân đoạn vi mô (micro-segmentation) cũng giúp cô lập nhanh sự cố, ngăn mã độc lan rộng sang toàn bộ hệ thống máy chủ.\n\nNhiều doanh nghiệp công nghệ tại Việt Nam đã bắt đầu kết hợp xác thực đa yếu tố không mật khẩu (passkey) với hệ thống giám sát bất thường bằng AI để tăng tốc độ phản ứng sự cố, hướng tới tiêu chuẩn an toàn thông tin khắt khe hơn trong năm 2027.",
    category: "Công nghệ",
    author: "VnExpress Số hóa",
    publishedAt: "2026-12-29T09:15:00Z",
    image: REAL_IMAGES["tech-004"],
    sourceUrl: "https://vnexpress.net/so-hoa",
    sourceName: "VnExpress Số hóa"
  },
  {
    id: "tech-005",
    title: "Điện thoại tích hợp trợ lý AI chạy trực tiếp trên thiết bị ngày càng phổ biến",
    summary:
      "Nhờ tối ưu hóa bộ xử lý thần kinh chuyên dụng, nhiều mẫu smartphone thế hệ mới có thể dịch thuật, tóm tắt văn bản và xử lý hình ảnh tức thì mà không cần gửi dữ liệu lên máy chủ.",
    content:
      "Xu hướng AI cục bộ (on-device AI) đang lan rộng từ phân khúc điện thoại cao cấp xuống các dòng máy tầm trung nhờ những bước tiến về lượng tử hóa mô hình và bộ xử lý thần kinh (NPU) tiết kiệm điện. Người dùng giờ đây có thể sử dụng tính năng phiên dịch cuộc gọi, tóm tắt ghi chú và lọc nhiễu hình ảnh ngay cả khi không có kết nối Internet.\n\nƯu điểm lớn nhất của việc xử lý trực tiếp trên thiết bị nằm ở độ trễ cực thấp và quyền riêng tư cao hơn. Thông tin cá nhân như tin nhắn, lịch làm việc hay ảnh gia đình không cần tải lên máy chủ từ xa để phân tích, giảm đáng kể nguy cơ lộ lọt dữ liệu.\n\nCác hãng sản xuất smartphone dự báo phần lớn thiết bị ra mắt trong năm 2027 sẽ được tối ưu bộ nhớ RAM và NPU riêng cho các mô hình ngôn ngữ gọn nhẹ, biến điện thoại thành trợ lý cá nhân thực thụ hiểu rõ ngữ cảnh sử dụng hằng ngày.",
    category: "Công nghệ",
    author: "VnExpress Số hóa",
    publishedAt: "2026-12-28T16:40:00Z",
    image: REAL_IMAGES["tech-005"],
    sourceUrl: "https://vnexpress.net/so-hoa",
    sourceName: "VnExpress Số hóa"
  },
  {
    id: "tech-006",
    title: "Robot hình người ứng dụng thị giác máy tính bước vào dây chuyền sản xuất thông minh",
    summary:
      "Sự kết hợp giữa mô hình ngôn ngữ đa phương thức và cảm biến chính xác cao đang giúp robot tự thích nghi với nhiều thao tác lắp ráp phức tạp trong nhà máy hiện đại.",
    content:
      "Không còn chỉ xuất hiện trong phòng thí nghiệm, nhiều nguyên mẫu robot hình người thế hệ mới đã bắt đầu được đưa vào thử nghiệm thực tế tại các nhà máy sản xuất ô tô và linh kiện điện tử. Nhờ tích hợp thị giác máy tính độ phân giải cao kết hợp cảm biến lực ở đầu ngón tay, robot có thể phân loại, cầm nắm và lắp ghép nhiều chi tiết có kích thước khác nhau.\n\nKhác với cánh tay robot công nghiệp truyền thống vốn chỉ lặp lại một chuỗi thao tác cố định, thế hệ robot tích hợp mô hình AI đa phương thức có khả năng hiểu mệnh lệnh tự nhiên và tự điều chỉnh quỹ đạo khi vị trí vật thể thay đổi. Điều này giúp dây chuyền linh hoạt hơn khi chuyển đổi giữa các dòng sản phẩm.\n\nCác chuyên gia tự động hóa đánh giá chi phí linh kiện truyền động và pin hiệu suất cao đang giảm nhanh, mở đường cho việc ứng dụng rộng rãi robot hỗ trợ con người ở các công đoạn nặng nhọc và đòi hỏi độ chính xác lặp lại cao.",
    category: "Công nghệ",
    author: "VnExpress Số hóa",
    publishedAt: "2026-12-27T11:20:00Z",
    image: REAL_IMAGES["tech-006"],
    sourceUrl: "https://vnexpress.net/so-hoa",
    sourceName: "VnExpress Số hóa"
  }
];

let memoryCache = null;
let lastMeta = {
  source: "hybrid",
  usedFallbackOnly: false,
  apiError: null
};

/**
 * Kiểm tra đường dẫn bài gốc hợp lệ (HTTP/HTTPS thật, không phải example.com).
 */
export function isValidSourceUrl(url) {
  if (!url || typeof url !== "string") return false;
  const trimmed = url.trim();
  if (!/^https?:\/\//i.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.hostname !== "example.com" && parsed.hostname !== "www.example.com";
  } catch {
    return false;
  }
}

/**
 * Trả về ảnh dự phòng Unsplash theo chuyên mục.
 */
export function getCategoryFallbackImage(category = "Công nghệ") {
  return CATEGORY_FALLBACK_IMAGES[category] || CATEGORY_FALLBACK_IMAGES["Công nghệ"];
}

/**
 * Xác định liên kết nguồn thật cho bài viết (thay thế link ảo bằng REAL_SOURCE_URLS).
 */
export function resolveSourceUrl(id, rawUrl) {
  if (id && REAL_SOURCE_URLS[id]) {
    return REAL_SOURCE_URLS[id];
  }
  return isValidSourceUrl(rawUrl) ? rawUrl.trim() : "";
}

/**
 * Xác định ảnh thật cho bài viết (không dùng placehold.co).
 */
export function resolveArticleImage(id, rawImage, category = "Công nghệ") {
  if (id && REAL_IMAGES[id]) {
    return REAL_IMAGES[id];
  }
  if (
    rawImage &&
    typeof rawImage === "string" &&
    /^https?:\/\//i.test(rawImage.trim()) &&
    !rawImage.includes("placehold.co")
  ) {
    return rawImage.trim();
  }
  return getCategoryFallbackImage(category);
}

/**
 * Gắn xử lý chống vỡ ảnh an toàn cho mọi thẻ <img>.
 */
export function attachImageFallback(imgEl, category = "Công nghệ") {
  if (!imgEl) return;
  const categoryImg = getCategoryFallbackImage(category);
  imgEl.addEventListener("error", () => {
    const step = Number(imgEl.dataset.fallbackStep || "0");
    if (step === 0 && imgEl.src !== categoryImg) {
      imgEl.dataset.fallbackStep = "1";
      imgEl.src = categoryImg;
    } else if (step < 2) {
      imgEl.dataset.fallbackStep = "2";
      imgEl.src = INLINE_SVG_FALLBACK;
    }
  });
}

/**
 * Tạo mã định danh ngắn, ổn định từ chuỗi URL hoặc tiêu đề.
 */
function createStableId(prefix, seed) {
  let hash = 0;
  const text = String(seed || "");
  for (let i = 0; i < text.length; i += 1) {
    hash = (hash << 5) - hash + text.charCodeAt(i);
    hash |= 0;
  }
  return `${prefix}-${Math.abs(hash).toString(36)}`;
}

/**
 * Lọc sạch thẻ HTML trong mô tả RSS để lấy văn bản tiếng Việt thuần.
 */
function stripHtml(html = "") {
  const doc = new DOMParser().parseFromString(String(html), "text/html");
  return (doc.body.textContent || "").replace(/\s+/g, " ").trim();
}

/**
 * Trích xuất ảnh đầu tiên từ chuỗi HTML mô tả nếu thiếu thumbnail/enclosure.
 */
function extractImageFromHtml(html = "") {
  const match = String(html).match(/<img[^>]+src=["']([^"']+)["']/i);
  return match ? match[1] : "";
}

/**
 * Chuẩn hóa chuỗi thời gian sang định dạng ISO.
 */
function normalizeDate(dateStr) {
  if (!dateStr) return new Date().toISOString();
  const normalized = String(dateStr).includes("T")
    ? String(dateStr)
    : `${String(dateStr).replace(" ", "T")}Z`;
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime())
    ? new Date().toISOString()
    : parsed.toISOString();
}

/**
 * Chuẩn hóa bài viết lấy từ API VnExpress RSS.
 */
function normalizeRssArticle(item, feedConfig) {
  const id = createStableId("vnx", item.guid || item.link || item.title);
  const title = stripHtml(item.title) || "Tin tức mới nhất";
  const summary =
    stripHtml(item.description || item.content) ||
    "Xem chi tiết nội dung bài viết tiếng Việt tại trang chi tiết hoặc bài gốc.";
  const rawImage =
    item.thumbnail ||
    item.enclosure?.link ||
    extractImageFromHtml(item.description);

  return {
    id,
    title,
    summary,
    content: stripHtml(item.content || item.description),
    category: feedConfig.category,
    author: item.author?.trim() || feedConfig.sourceName,
    publishedAt: normalizeDate(item.pubDate),
    image: resolveArticleImage(id, rawImage, feedConfig.category),
    sourceUrl: resolveSourceUrl(id, item.link),
    sourceName: feedConfig.sourceName
  };
}

/**
 * Chuẩn hóa bài viết từ data/fallback-news.json với ảnh thật và link VnExpress thật.
 */
function normalizeFallbackArticle(item) {
  const id = String(item.id);
  const category = item.category || "Công nghệ";
  return {
    id,
    title: item.title || "Tin tức công nghệ",
    summary: item.summary || "",
    content: item.content || "",
    category,
    author: item.author || "Ban biên tập",
    publishedAt: item.publishedAt || new Date().toISOString(),
    image: resolveArticleImage(id, item.image, category),
    sourceUrl: resolveSourceUrl(id, item.sourceUrl),
    sourceName: "VnExpress"
  };
}

/**
 * Tải danh sách tin tức từ dữ liệu dự phòng cục bộ (data/fallback-news.json).
 * @returns {Promise<Array>}
 */
export async function loadFallbackNews() {
  const response = await fetch(FALLBACK_NEWS_URL);
  if (!response.ok) {
    throw new Error(`Không thể tải dữ liệu dự phòng (mã lỗi ${response.status})`);
  }
  const data = await response.json();
  if (!Array.isArray(data)) {
    throw new Error("Dữ liệu dự phòng không đúng định dạng mảng.");
  }
  return data.map(normalizeFallbackArticle);
}

/**
 * Gọi một nguồn RSS tiếng Việt qua Public REST API rss2json.com.
 */
async function fetchSingleFeed(feedConfig) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), API_TIMEOUT_MS);

  try {
    const endpoint = `${RSS2JSON_BASE}${encodeURIComponent(feedConfig.rssUrl)}`;
    const response = await fetch(endpoint, {
      signal: controller.signal,
      headers: { Accept: "application/json" }
    });
    if (!response.ok) {
      throw new Error(`Nguồn tin trả về mã lỗi ${response.status}`);
    }
    const data = await response.json();
    if (data.status !== "ok" || !Array.isArray(data.items)) {
      throw new Error("Dữ liệu nguồn tin trực tuyến không hợp lệ.");
    }
    return data.items.slice(0, 6).map((item) => normalizeRssArticle(item, feedConfig));
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Gọi đồng thời 3 chuyên mục RSS VnExpress (Công nghệ, Khoa học, Kinh doanh).
 */
async function fetchVietnameseApiByCategory() {
  const results = await Promise.allSettled(
    VIETNAMESE_FEEDS.map((feed) => fetchSingleFeed(feed))
  );

  const byCategory = {
    "Công nghệ": [],
    "Khoa học": [],
    "Kinh doanh": []
  };
  let totalSuccess = 0;
  const errors = [];

  results.forEach((result, index) => {
    const cat = VIETNAMESE_FEEDS[index].category;
    if (result.status === "fulfilled") {
      byCategory[cat] = result.value;
      totalSuccess += result.value.length;
    } else {
      errors.push(result.reason?.message || `Lỗi tải chuyên mục ${cat}`);
    }
  });

  if (totalSuccess === 0) {
    throw new Error(errors[0] || "Không thể kết nối nguồn tin trực tuyến.");
  }

  return byCategory;
}

/**
 * Lưu và đọc bộ nhớ đệm tạm trong phiên làm việc.
 */
function saveSessionCache(articles) {
  try {
    sessionStorage.setItem(CACHE_KEY, JSON.stringify(articles));
  } catch {
    // Bỏ qua nếu trình duyệt chặn lưu trữ phiên
  }
}

function readSessionCache() {
  try {
    const raw = sessionStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * Ghép danh sách bài viết không trùng mã cho đủ đúng số lượng yêu cầu.
 */
function takeUniqueArticles(candidates, limit) {
  const seen = new Set();
  const result = [];
  for (const item of candidates) {
    if (!item || seen.has(item.id)) continue;
    seen.add(item.id);
    result.push(item);
    if (result.length >= limit) break;
  }
  return result;
}

/**
 * Tải toàn bộ danh sách tin tức tiếng Việt kết hợp nguồn RSS VnExpress và dữ liệu dự phòng:
 * - Mỗi chuyên mục (Công nghệ, Khoa học, Kinh doanh) gồm 3 bài mẫu đầy đủ nội dung
 *   + tối đa 3 bài mới nhất tải trực tiếp từ RSS VnExpress tương ứng (tự bù dự phòng khi lỗi mạng).
 * @param {boolean} [forceRefresh=false]
 * @returns {Promise<Array>}
 */
export async function fetchAllNews(forceRefresh = false) {
  if (!forceRefresh && memoryCache) {
    return memoryCache;
  }

  let apiByCategory = {
    "Công nghệ": [],
    "Khoa học": [],
    "Kinh doanh": []
  };
  let fallbackArticles = [];
  let apiError = null;

  try {
    apiByCategory = await fetchVietnameseApiByCategory();
  } catch (error) {
    apiError = error;
    console.warn("Không thể tải tin trực tuyến, chuyển sang dữ liệu dự phòng:", error);
  }

  const totalApi =
    apiByCategory["Công nghệ"].length +
    apiByCategory["Khoa học"].length +
    apiByCategory["Kinh doanh"].length;

  try {
    fallbackArticles = await loadFallbackNews();
  } catch (fallbackError) {
    if (totalApi === 0) {
      throw new Error(
        "Không thể tải tin tức từ cả nguồn trực tuyến lẫn dữ liệu dự phòng. Vui lòng thử lại."
      );
    }
    console.warn("Không thể tải dữ liệu dự phòng:", fallbackError);
  }

  const fallbackTech = fallbackArticles.filter((a) => a.category === "Công nghệ");
  const fallbackSci = fallbackArticles.filter((a) => a.category === "Khoa học");
  const fallbackBiz = fallbackArticles.filter((a) => a.category === "Kinh doanh");

  // Công nghệ: 3 bài mẫu + tối đa 3 bài RSS (bù EXTRA_TECH_FALLBACK nếu RSS lỗi)
  const techRss = takeUniqueArticles(
    [...apiByCategory["Công nghệ"], ...EXTRA_TECH_FALLBACK],
    3
  );
  const techArticles = takeUniqueArticles(
    [...fallbackTech.slice(0, 3), ...techRss, ...EXTRA_TECH_FALLBACK],
    6
  );

  // Khoa học: 3 bài mẫu + tối đa 3 bài mới từ RSS VnExpress Khoa học
  const sciRss = takeUniqueArticles(apiByCategory["Khoa học"], 3);
  const sciArticles = takeUniqueArticles(
    [...fallbackSci.slice(0, 3), ...sciRss],
    6
  );

  // Kinh doanh: 3 bài mẫu + tối đa 3 bài mới từ RSS VnExpress Kinh doanh
  const bizRss = takeUniqueArticles(apiByCategory["Kinh doanh"], 3);
  const bizArticles = takeUniqueArticles(
    [...fallbackBiz.slice(0, 3), ...bizRss],
    6
  );

  const merged = [...techArticles, ...sciArticles, ...bizArticles];

  lastMeta = {
    source: totalApi > 0 ? "hybrid" : "fallback",
    usedFallbackOnly: totalApi === 0,
    apiError: apiError ? apiError.message : null
  };

  memoryCache = merged;
  saveSessionCache(merged);
  return merged;
}

/**
 * Trả về thông tin trạng thái nguồn dữ liệu của lần tải gần nhất.
 */
export function getLastFetchMeta() {
  return { ...lastMeta };
}

/**
 * Lấy danh sách tin tức theo chuyên mục, từ khóa và thứ tự sắp xếp.
 */
export async function getNews({
  category = "all",
  keyword = "",
  sort = "newest",
  forceRefresh = false
} = {}) {
  const articles = await fetchAllNews(forceRefresh);
  const normalizedKeyword = keyword.trim().toLowerCase();

  const filtered = articles.filter((item) => {
    const matchCategory =
      category === "all" ||
      category === "Tất cả" ||
      item.category === category;

    const matchKeyword =
      !normalizedKeyword ||
      item.title.toLowerCase().includes(normalizedKeyword) ||
      item.summary.toLowerCase().includes(normalizedKeyword) ||
      item.author.toLowerCase().includes(normalizedKeyword) ||
      item.category.toLowerCase().includes(normalizedKeyword);

    return matchCategory && matchKeyword;
  });

  return sortArticles(filtered, sort);
}

/**
 * Sắp xếp mảng bài viết theo tiêu chí.
 */
export function sortArticles(articles, sort = "newest") {
  const list = [...articles];
  if (sort === "oldest") {
    return list.sort((a, b) => new Date(a.publishedAt) - new Date(b.publishedAt));
  }
  if (sort === "title-asc") {
    return list.sort((a, b) => a.title.localeCompare(b.title, "vi"));
  }
  return list.sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt));
}

/**
 * Lấy chi tiết một bài viết theo mã bài (id).
 * Khi không tìm thấy trong cache/RSS hiện tại, tự động tra cứu thêm trong Firestore
 * (`bookmarks` và `readingHistory`) theo `user` đang đăng nhập và bộ nhớ tạm khách.
 * @param {string} id
 * @param {Object|null} [user=auth.currentUser]
 * @returns {Promise<Object|null>}
 */
export async function getArticleById(id, user = auth.currentUser) {
  if (!id) return null;

  const cached = memoryCache || readSessionCache();
  if (cached) {
    const foundInCache = cached.find((article) => article.id === id);
    if (foundInCache) {
      return foundInCache;
    }
  }

  const articles = await fetchAllNews();
  const found = articles.find((article) => article.id === id);
  if (found) {
    return found;
  }

  // Tra cứu dự phòng từ Firestore (bookmarks rồi readingHistory) cho người dùng đã đăng nhập
  const activeUser = user || auth.currentUser;
  if (activeUser && activeUser.uid) {
    const safeId = String(id).replace(/[^a-zA-Z0-9_-]/g, "_");
    const docId = `${activeUser.uid}_${safeId}`;

    try {
      const bmSnap = await getDoc(doc(db, "bookmarks", docId));
      if (bmSnap.exists()) {
        const bm = bmSnap.data();
        const category = bm.category || "Công nghệ";
        return {
          id: bm.articleId || String(id),
          title: bm.title || "Bài viết đã lưu",
          summary: bm.summary || "",
          content: "",
          category,
          author: bm.author || "Ban biên tập",
          publishedAt: bm.publishedAt || "",
          image: resolveArticleImage(bm.articleId || id, bm.image, category),
          sourceUrl: resolveSourceUrl(bm.articleId || id, bm.sourceUrl),
          sourceName: "Bài viết đã lưu"
        };
      }
    } catch {
      // Bỏ qua nếu không thể đọc Firestore bookmarks
    }

    try {
      const historySnap = await getDoc(doc(db, "readingHistory", docId));
      if (historySnap.exists()) {
        const rh = historySnap.data();
        const category = rh.category || "Công nghệ";
        const viewedIso =
          rh.viewedAt && typeof rh.viewedAt.toDate === "function"
            ? rh.viewedAt.toDate().toISOString()
            : "";
        return {
          id: rh.articleId || String(id),
          title: rh.title || "Bài viết đã đọc",
          summary:
            rh.summary ||
            "Bài viết được khôi phục từ lịch sử đọc của bạn. Nhấn Đọc bài gốc để xem toàn văn tại trang nguồn.",
          content: "",
          category,
          author: rh.author || "Ban biên tập",
          publishedAt: rh.publishedAt || viewedIso,
          image: resolveArticleImage(rh.articleId || id, rh.image, category),
          sourceUrl: resolveSourceUrl(rh.articleId || id, rh.url || rh.sourceUrl),
          sourceName: "Lịch sử đọc"
        };
      }
    } catch {
      // Bỏ qua nếu không thể đọc Firestore readingHistory
    }
  }

  // Kiểm tra trong danh sách bài đã lưu cục bộ nếu người dùng mở lại bài đã lưu trước đó
  try {
    const rawSaved = localStorage.getItem("btl_saved_bookmarks_guest");
    if (rawSaved) {
      const savedList = JSON.parse(rawSaved);
      const savedMatch = Array.isArray(savedList)
        ? savedList.find((item) => item.articleId === id)
        : null;
      if (savedMatch) {
        const category = savedMatch.category || "Công nghệ";
        return {
          id: savedMatch.articleId,
          title: savedMatch.title,
          summary: savedMatch.summary,
          content: "",
          category,
          author: savedMatch.author || "Ban biên tập",
          publishedAt: savedMatch.publishedAt,
          image: resolveArticleImage(savedMatch.articleId, savedMatch.image, category),
          sourceUrl: resolveSourceUrl(savedMatch.articleId, savedMatch.sourceUrl),
          sourceName: "Bài viết đã lưu"
        };
      }
    }
  } catch {
    // Bỏ qua nếu không đọc được bộ nhớ cục bộ
  }

  return null;
}

/**
 * Định dạng ngày tháng theo chuẩn Việt Nam (dd/mm/yyyy).
 */
export function formatDateVi(value) {
  if (!value) return "Không rõ ngày";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Không rõ ngày";
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  }).format(date);
}

/**
 * Định dạng ngày giờ cho bình luận (dd/mm/yyyy HH:mm).
 */
export function formatDateTimeVi(value) {
  if (!value) return "Vừa xong";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Vừa xong";
  const datePart = formatDateVi(date);
  const timePart = new Intl.DateTimeFormat("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).format(date);
  return `${datePart} ${timePart}`;
}

/**
 * Chống mã độc XSS khi chèn văn bản vào mẫu HTML.
 */
export function escapeHtml(str = "") {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
