/**
 * Xử lý tải tin tức, lọc chuyên mục và tìm kiếm trực tiếp cho Trang chủ (index.html).
 * Phụ trách: Thành viên 1 (Đỗ Tấn Lộc)
 */

const FALLBACK_NEWS_URL = "./data/fallback-news.json";
const DEFAULT_CATEGORY = "Tất cả";
const FALLBACK_IMAGE = "https://placehold.co/800x450/0f172a/f8fafc?text=TechPulse+News";

const state = {
  articles: [],
  activeCategory: DEFAULT_CATEGORY,
  keyword: "",
  isLoading: false,
  hasError: false
};

const dom = {
  newsGrid: document.getElementById("news-grid"),
  newsStatus: document.getElementById("news-status"),
  newsCount: document.getElementById("news-count"),
  searchForm: document.getElementById("hero-search-form"),
  searchInput: document.getElementById("search-input"),
  clearSearchBtn: document.getElementById("clear-search-btn"),
  filterButtons: document.querySelectorAll("[data-category]")
};

/**
 * Định dạng chuỗi ngày ISO sang ngày tiếng Việt (dd/mm/yyyy).
 * @param {string} isoDate
 * @returns {string}
 */
function formatPublishedDate(isoDate) {
  if (!isoDate) {
    return "Chưa rõ ngày";
  }
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return "Chưa rõ ngày";
  }
  return date.toLocaleDateString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  });
}

/**
 * Trả về class màu sắc nhãn chuyên mục tương ứng.
 * @param {string} category
 * @returns {string}
 */
function getCategoryBadgeClass(category) {
  if (category === "Công nghệ") {
    return "news-badge news-badge--tech";
  }
  if (category === "Khoa học") {
    return "news-badge news-badge--science";
  }
  if (category === "Kinh doanh") {
    return "news-badge news-badge--business";
  }
  return "news-badge";
}

/**
 * Kiểm tra URL ảnh hợp lệ trước khi gán vào thẻ img.
 * @param {string} url
 * @returns {string}
 */
function getSafeImageUrl(url) {
  if (typeof url === "string" && /^https?:\/\//i.test(url.trim())) {
    return url.trim();
  }
  return FALLBACK_IMAGE;
}

/**
 * Hiển thị các trạng thái giao diện: Loading, Empty hoặc Error.
 * @param {{ type: "loading" | "empty" | "error", title: string, message: string, actionLabel?: string, onAction?: () => void }} config
 */
function renderStatusState({ type, title, message, actionLabel, onAction }) {
  if (!dom.newsStatus || !dom.newsGrid) {
    return;
  }

  dom.newsGrid.replaceChildren();
  dom.newsStatus.replaceChildren();
  dom.newsStatus.hidden = false;

  const box = document.createElement("div");
  box.className = type === "error" ? "tp-state-box tp-state-box--error" : "tp-state-box";
  box.setAttribute("role", type === "error" ? "alert" : "status");

  if (type === "loading") {
    const spinner = document.createElement("div");
    spinner.className = "spinner-border text-primary mb-3";
    spinner.setAttribute("role", "status");
    spinner.setAttribute("aria-hidden", "true");
    box.appendChild(spinner);
  }

  const heading = document.createElement("h3");
  heading.className = "tp-state-title";
  heading.textContent = title;
  box.appendChild(heading);

  const desc = document.createElement("p");
  desc.className = "tp-state-text";
  desc.textContent = message;
  box.appendChild(desc);

  if (actionLabel && typeof onAction === "function") {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "btn btn-tp-primary";
    button.textContent = actionLabel;
    button.addEventListener("click", onAction);
    box.appendChild(button);
  }

  dom.newsStatus.appendChild(box);
}

/**
 * Ẩn khung thông báo trạng thái khi đã có danh sách bài viết để hiển thị.
 */
function clearStatusState() {
  if (!dom.newsStatus) {
    return;
  }
  dom.newsStatus.replaceChildren();
  dom.newsStatus.hidden = true;
}

/**
 * Tạo một phần tử cột chứa thẻ bài báo (<article>) an toàn bằng textContent.
 * @param {Object} article
 * @returns {HTMLDivElement}
 */
function createArticleCard(article) {
  const col = document.createElement("div");
  col.className = "col-12 col-md-6 col-lg-4";

  const detailUrl = `article-detail.html?id=${encodeURIComponent(article.id || "")}`;

  const card = document.createElement("article");
  card.className = "news-card";

  // Ảnh đại diện bài viết
  const mediaLink = document.createElement("a");
  mediaLink.href = detailUrl;
  mediaLink.className = "news-card-media";
  mediaLink.setAttribute("aria-label", article.title || "Xem chi tiết bài viết");

  const img = document.createElement("img");
  img.className = "news-card-img";
  img.src = getSafeImageUrl(article.image);
  img.alt = article.title || "Ảnh minh họa bản tin công nghệ";
  img.loading = "lazy";
  img.addEventListener("error", () => {
    if (img.src !== FALLBACK_IMAGE) {
      img.src = FALLBACK_IMAGE;
    }
  });
  mediaLink.appendChild(img);

  // Phần nội dung thẻ bài viết
  const body = document.createElement("div");
  body.className = "news-card-body";

  const metaTop = document.createElement("div");
  metaTop.className = "news-card-meta-top";

  const badge = document.createElement("span");
  badge.className = getCategoryBadgeClass(article.category);
  badge.textContent = article.category || "Tin tổng hợp";

  const timeEl = document.createElement("time");
  timeEl.className = "news-card-date";
  if (article.publishedAt) {
    timeEl.dateTime = article.publishedAt;
  }
  timeEl.textContent = formatPublishedDate(article.publishedAt);

  metaTop.append(badge, timeEl);

  const titleEl = document.createElement("h3");
  titleEl.className = "news-card-title";

  const titleLink = document.createElement("a");
  titleLink.href = detailUrl;
  titleLink.textContent = article.title || "Bài viết chưa có tiêu đề";
  titleEl.appendChild(titleLink);

  const summaryEl = document.createElement("p");
  summaryEl.className = "news-card-summary";
  summaryEl.textContent = article.summary || "Nhấn để xem nội dung chi tiết bài viết.";

  const footer = document.createElement("div");
  footer.className = "news-card-footer";

  const authorEl = document.createElement("span");
  authorEl.className = "news-card-author";
  authorEl.textContent = `Tác giả: ${article.author || "Ban biên tập"}`;

  const readMoreLink = document.createElement("a");
  readMoreLink.href = detailUrl;
  readMoreLink.className = "news-card-link";
  readMoreLink.textContent = "Đọc chi tiết →";

  footer.append(authorEl, readMoreLink);
  body.append(metaTop, titleEl, summaryEl, footer);
  card.append(mediaLink, body);
  col.appendChild(card);

  return col;
}

/**
 * Đặt lại bộ lọc chuyên mục và từ khóa tìm kiếm về mặc định.
 */
function resetFilters() {
  state.activeCategory = DEFAULT_CATEGORY;
  state.keyword = "";

  if (dom.searchInput) {
    dom.searchInput.value = "";
  }
  updateClearButtonVisibility();
  updateActiveFilterButton();
  applyFiltersAndRender();
}

/**
 * Cập nhật trạng thái nút chuyên mục đang được chọn.
 */
function updateActiveFilterButton() {
  dom.filterButtons.forEach((btn) => {
    const isSelected = btn.dataset.category === state.activeCategory;
    btn.classList.toggle("active", isSelected);
    btn.setAttribute("aria-pressed", String(isSelected));
  });
}

/**
 * Ẩn hoặc hiện nút xóa nhanh trong ô tìm kiếm.
 */
function updateClearButtonVisibility() {
  if (!dom.clearSearchBtn || !dom.searchInput) {
    return;
  }
  dom.clearSearchBtn.hidden = dom.searchInput.value.trim().length === 0;
}

/**
 * Lọc danh sách tin theo chuyên mục + từ khóa và hiển thị ra lưới bài viết.
 */
function applyFiltersAndRender() {
  if (!dom.newsGrid || state.isLoading || state.hasError) {
    return;
  }

  const normalizedKeyword = state.keyword.trim().toLowerCase();

  const filtered = state.articles.filter((article) => {
    const matchCategory =
      state.activeCategory === DEFAULT_CATEGORY || article.category === state.activeCategory;

    if (!matchCategory) {
      return false;
    }

    if (!normalizedKeyword) {
      return true;
    }

    const searchableText = [
      article.title,
      article.summary,
      article.category,
      article.author
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    return searchableText.includes(normalizedKeyword);
  });

  if (dom.newsCount) {
    dom.newsCount.textContent = `${filtered.length} bài viết`;
  }

  if (filtered.length === 0) {
    const detailMsg = state.keyword.trim()
      ? `Không tìm thấy bài viết nào khớp với từ khóa "${state.keyword.trim()}" trong mục ${state.activeCategory}.`
      : `Hiện chưa có bài viết nào trong chuyên mục "${state.activeCategory}".`;

    renderStatusState({
      type: "empty",
      title: "Không tìm thấy bài viết phù hợp",
      message: detailMsg,
      actionLabel: "Xem tất cả tin tức",
      onAction: resetFilters
    });
    return;
  }

  clearStatusState();
  const fragment = document.createDocumentFragment();
  filtered.forEach((article) => {
    fragment.appendChild(createArticleCard(article));
  });
  dom.newsGrid.replaceChildren(fragment);
}

/**
 * Tải danh sách tin tức từ data/fallback-news.json bằng fetch + async/await + try/catch.
 */
async function loadNews() {
  state.isLoading = true;
  state.hasError = false;

  renderStatusState({
    type: "loading",
    title: "Đang tải bản tin mới nhất...",
    message: "Vui lòng chờ trong giây lát khi TechPulse cập nhật danh sách bài viết."
  });

  try {
    const response = await fetch(FALLBACK_NEWS_URL, { cache: "no-store" });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data = await response.json();
    if (!Array.isArray(data)) {
      throw new Error("Định dạng dữ liệu tin tức không hợp lệ.");
    }

    // Sắp xếp tin mới nhất lên đầu
    state.articles = [...data].sort(
      (a, b) => new Date(b.publishedAt || 0).getTime() - new Date(a.publishedAt || 0).getTime()
    );
    state.isLoading = false;

    applyFiltersAndRender();
  } catch {
    state.isLoading = false;
    state.hasError = true;
    if (dom.newsCount) {
      dom.newsCount.textContent = "0 bài viết";
    }
    renderStatusState({
      type: "error",
      title: "Không thể tải danh sách tin tức",
      message: "Đã xảy ra lỗi khi đọc nguồn dữ liệu tin tức. Vui lòng kiểm tra kết nối hoặc thử tải lại.",
      actionLabel: "Thử lại",
      onAction: loadNews
    });
  }
}

/**
 * Đăng ký các sự kiện lọc chuyên mục và tìm kiếm nhanh trên Trang chủ.
 */
function bindHomeEvents() {
  dom.filterButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      state.activeCategory = btn.dataset.category || DEFAULT_CATEGORY;
      updateActiveFilterButton();
      applyFiltersAndRender();
    });
  });

  if (dom.searchInput) {
    dom.searchInput.addEventListener("input", () => {
      state.keyword = dom.searchInput.value;
      updateClearButtonVisibility();
      applyFiltersAndRender();
    });
  }

  if (dom.clearSearchBtn) {
    dom.clearSearchBtn.addEventListener("click", () => {
      if (dom.searchInput) {
        dom.searchInput.value = "";
        dom.searchInput.focus();
      }
      state.keyword = "";
      updateClearButtonVisibility();
      applyFiltersAndRender();
    });
  }

  if (dom.searchForm) {
    dom.searchForm.addEventListener("submit", (event) => {
      event.preventDefault();
      state.keyword = dom.searchInput ? dom.searchInput.value : "";
      updateClearButtonVisibility();
      applyFiltersAndRender();

      const newsSection = document.getElementById("news-section");
      if (newsSection) {
        newsSection.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    });
  }
}

// Khởi chạy Trang chủ
bindHomeEvents();
updateClearButtonVisibility();
updateActiveFilterButton();
loadNews();
