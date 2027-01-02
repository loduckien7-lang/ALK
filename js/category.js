// Logic trang Chuyên mục & Tìm kiếm (category.html)
// Phụ trách: Thành viên 2 (Lò Đức Kiên)

import {
  getNews,
  getLastFetchMeta,
  formatDateVi,
  escapeHtml,
  attachImageFallback,
  getCategoryFallbackImage
} from "./news-service.js";
import {
  watchAuthUser,
  getBookmarks,
  toggleBookmark
} from "./bookmark-service.js";

// Phần tử giao diện
const searchForm = document.getElementById("searchForm");
const searchInput = document.getElementById("searchInput");
const sortSelect = document.getElementById("sortSelect");
const categoryFilters = document.getElementById("categoryFilters");
const fallbackBanner = document.getElementById("fallbackBanner");
const resultsBar = document.getElementById("resultsBar");
const resultsCount = document.getElementById("resultsCount");
const syncHint = document.getElementById("syncHint");
const savedCountBadge = document.getElementById("savedCountBadge");

const loadingState = document.getElementById("loadingState");
const errorState = document.getElementById("errorState");
const errorMessage = document.getElementById("errorMessage");
const retryBtn = document.getElementById("retryBtn");
const emptyState = document.getElementById("emptyState");
const resetFiltersBtn = document.getElementById("resetFiltersBtn");
const newsGrid = document.getElementById("newsGrid");
const toastEl = document.getElementById("toast");

// Trạng thái trang
const state = {
  category: "all",
  keyword: "",
  sort: "newest",
  articles: [],
  currentUser: null,
  savedIds: new Set()
};

let toastTimer = null;
let searchTimer = null;

function showToast(message) {
  toastEl.textContent = message;
  toastEl.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.remove("show");
  }, 2400);
}

function setViewState(view) {
  loadingState.classList.toggle("hidden", view !== "loading");
  errorState.classList.toggle("hidden", view !== "error");
  emptyState.classList.toggle("hidden", view !== "empty");
  newsGrid.classList.toggle("hidden", view !== "list");
  resultsBar.classList.toggle("hidden", view !== "list");
}

function updateActiveCategoryButton() {
  const buttons = categoryFilters.querySelectorAll(".filter-pill");
  buttons.forEach((btn) => {
    const isActive = btn.dataset.category === state.category;
    btn.classList.toggle("active", isActive);
    btn.setAttribute("aria-pressed", String(isActive));
  });
}

function updateSavedCount() {
  savedCountBadge.textContent = String(state.savedIds.size);
}

function createArticleCard(article) {
  const isSaved = state.savedIds.has(article.id);
  const detailUrl = `article-detail.html?id=${encodeURIComponent(article.id)}`;
  const imageUrl = article.image || getCategoryFallbackImage(article.category);

  const card = document.createElement("article");
  card.className = "news-card";
  card.dataset.articleId = article.id;

  card.innerHTML = `
    <div class="news-card-media">
      <a href="${detailUrl}" aria-label="${escapeHtml(article.title)}">
        <img
          src="${escapeHtml(imageUrl)}"
          alt="${escapeHtml(article.title)}"
          loading="lazy"
        >
      </a>
    </div>
    <div class="news-card-body">
      <div class="news-meta">
        <span class="category-badge">${escapeHtml(article.category)}</span>
        <time datetime="${escapeHtml(article.publishedAt)}">${escapeHtml(formatDateVi(article.publishedAt))}</time>
      </div>
      <h3 class="news-card-title">
        <a href="${detailUrl}">${escapeHtml(article.title)}</a>
      </h3>
      <p class="news-card-summary">${escapeHtml(article.summary)}</p>
      <p class="news-card-author">Tác giả: ${escapeHtml(article.author)}</p>
    </div>
    <div class="news-card-actions">
      <a href="${detailUrl}" class="btn btn-tp-primary">Xem chi tiết</a>
      <button
        type="button"
        class="btn btn-tp-outline ${isSaved ? "btn-saved" : ""}"
        data-action="toggle-bookmark"
        data-id="${escapeHtml(article.id)}"
        aria-pressed="${String(isSaved)}"
      >
        ${isSaved ? "Đã lưu" : "Lưu bài"}
      </button>
    </div>
  `;

  attachImageFallback(card.querySelector("img"), article.category);
  return card;
}

function renderArticles() {
  if (state.articles.length === 0) {
    setViewState("empty");
    return;
  }

  newsGrid.innerHTML = "";
  const fragment = document.createDocumentFragment();
  state.articles.forEach((article) => {
    fragment.appendChild(createArticleCard(article));
  });
  newsGrid.appendChild(fragment);

  const labelCategory =
    state.category === "all" ? "Tất cả chuyên mục" : state.category;
  resultsCount.textContent = `Hiển thị ${state.articles.length} bài viết (${labelCategory})`;
  setViewState("list");
}

function syncBookmarkButtonsInDom() {
  const buttons = newsGrid.querySelectorAll('[data-action="toggle-bookmark"]');
  buttons.forEach((btn) => {
    const isSaved = state.savedIds.has(btn.dataset.id);
    btn.classList.toggle("btn-saved", isSaved);
    btn.setAttribute("aria-pressed", String(isSaved));
    btn.textContent = isSaved ? "Đã lưu" : "Lưu bài";
  });
  updateSavedCount();
}

async function loadNewsList(forceRefresh = false) {
  setViewState("loading");
  try {
    state.articles = await getNews({
      category: state.category,
      keyword: state.keyword,
      sort: state.sort,
      forceRefresh
    });

    const meta = getLastFetchMeta();
    fallbackBanner.classList.toggle("hidden", !meta.usedFallbackOnly);

    renderArticles();
  } catch (error) {
    errorMessage.textContent =
      error.message || "Không thể tải danh sách tin tức. Vui lòng thử lại.";
    setViewState("error");
  }
}

async function loadSavedState(user) {
  try {
    const bookmarks = await getBookmarks(user);
    state.savedIds = new Set(bookmarks.map((item) => item.articleId));
  } catch (error) {
    console.warn("Không thể tải trạng thái bài đã lưu:", error);
    state.savedIds = new Set();
  }

  syncHint.textContent = user
    ? `Đồng bộ tài khoản: ${user.displayName || user.email}`
    : "Chưa đăng nhập (lưu tạm trên trình duyệt)";
  syncBookmarkButtonsInDom();
}

// Đọc tham số bộ lọc ban đầu từ đường dẫn (?category=...&q=...)
function initFromUrlParams() {
  const params = new URLSearchParams(window.location.search);
  const urlCategory = params.get("category");
  const urlKeyword = params.get("q");

  const validCategories = ["all", "Công nghệ", "Khoa học", "Kinh doanh"];
  if (urlCategory && validCategories.includes(urlCategory)) {
    state.category = urlCategory;
  }
  if (urlKeyword) {
    state.keyword = urlKeyword;
    searchInput.value = urlKeyword;
  }
  updateActiveCategoryButton();
}

// Sự kiện tìm kiếm
searchForm.addEventListener("submit", (event) => {
  event.preventDefault();
  clearTimeout(searchTimer);
  state.keyword = searchInput.value;
  loadNewsList();
});

searchInput.addEventListener("input", () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    state.keyword = searchInput.value;
    loadNewsList();
  }, 250);
});

// Sự kiện sắp xếp
sortSelect.addEventListener("change", () => {
  state.sort = sortSelect.value;
  loadNewsList();
});

// Sự kiện lọc chuyên mục
categoryFilters.addEventListener("click", (event) => {
  const btn = event.target.closest(".filter-pill");
  if (!btn) return;
  const nextCategory = btn.dataset.category;
  if (nextCategory === state.category) return;

  state.category = nextCategory;
  updateActiveCategoryButton();
  loadNewsList();
});

// Nút thử lại khi lỗi và nút xóa bộ lọc khi trống
retryBtn.addEventListener("click", () => loadNewsList(true));

resetFiltersBtn.addEventListener("click", () => {
  state.category = "all";
  state.keyword = "";
  state.sort = "newest";
  searchInput.value = "";
  sortSelect.value = "newest";
  updateActiveCategoryButton();
  loadNewsList();
});

// Sự kiện Lưu / Bỏ lưu trực tiếp trên thẻ bài báo
newsGrid.addEventListener("click", async (event) => {
  const btn = event.target.closest('[data-action="toggle-bookmark"]');
  if (!btn) return;

  const articleId = btn.dataset.id;
  const article = state.articles.find((item) => item.id === articleId);
  if (!article) return;

  btn.disabled = true;
  try {
    const saved = await toggleBookmark(article, state.savedIds, state.currentUser);
    syncBookmarkButtonsInDom();
    showToast(saved ? "Đã lưu bài viết vào danh sách đọc sau." : "Đã bỏ lưu bài viết.");
  } catch (error) {
    console.error("Lỗi thao tác lưu bài:", error);
    showToast("Không thể cập nhật trạng thái lưu. Vui lòng thử lại.");
  } finally {
    btn.disabled = false;
  }
});

// Khởi chạy trang
initFromUrlParams();
loadNewsList();

watchAuthUser((user) => {
  state.currentUser = user;
  loadSavedState(user);
});
