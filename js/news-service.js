// Service gọi API tin tức và cơ chế dự phòng (fallback-news.json)
// Phụ trách: Thành viên 2 (Lò Đức Kiên)

const FALLBACK_NEWS_URL = "./data/fallback-news.json";

/**
 * Tải danh sách tin tức từ dữ liệu dự phòng cục bộ.
 * @returns {Promise<Array>}
 */
export async function loadFallbackNews() {
  const response = await fetch(FALLBACK_NEWS_URL);
  if (!response.ok) {
    throw new Error(`Không thể tải dữ liệu dự phòng (${response.status})`);
  }
  return await response.json();
}

/**
 * Lấy danh sách tin tức theo chuyên mục và từ khóa (khung mẫu cho Thành viên 2 hoàn thiện với News/GNews API).
 * @param {Object} options
 * @param {string} [options.category="all"]
 * @param {string} [options.keyword=""]
 * @returns {Promise<Array>}
 */
export async function getNews({ category = "all", keyword = "" } = {}) {
  try {
    // TODO (Thành viên 2): Tích hợp Public News API / GNews API tại đây
    const articles = await loadFallbackNews();
    return articles.filter((item) => {
      const matchCategory = category === "all" || item.category === category;
      const matchKeyword =
        !keyword ||
        item.title.toLowerCase().includes(keyword.toLowerCase()) ||
        item.summary.toLowerCase().includes(keyword.toLowerCase());
      return matchCategory && matchKeyword;
    });
  } catch (error) {
    console.warn("Lỗi tải tin từ API, chuyển sang dữ liệu dự phòng:", error);
    return await loadFallbackNews();
  }
}

/**
 * Lấy chi tiết một bài viết theo id.
 * @param {string} id
 * @returns {Promise<Object|null>}
 */
export async function getArticleById(id) {
  const articles = await getNews();
  return articles.find((article) => article.id === id) || null;
}
