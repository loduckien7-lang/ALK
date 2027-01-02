// Logic trang Bài viết đã lưu đọc sau (bookmarks.html)
// Phụ trách: Thành viên 2 (Lò Đức Kiên)

import {
  formatDateVi,
  escapeHtml,
  isValidSourceUrl,
  getCategoryFallbackImage,
  attachImageFallback
} from "./news-service.js";
import {
  watchAuthUser,
  getBookmarks,
  removeBookmark,
  clearAllBookmarks
} from "./bookmark-service.js";

// Phần tử giao diện
const totalBookmarksEl = document.getElementById("totalBookmarks");
const syncModeText = document.getElementById("syncModeText");
const clearAllBtn = document.getElementById("clearAllBtn");
const bookmarksLoading = document.getElementById("bookmarksLoading");
const bookmarksError = document.getElementById("bookmarksError");
const bookmarksErrorMsg = document.getElementById("bookmarksErrorMsg");
const retryBookmarksBtn = document.getElementById("retryBookmarksBtn");
const bookmarksEmpty = document.getElementById("bookmarksEmpty");
const bookmarksGrid = document.getElementById("bookmarksGrid");
const toastEl = document.getElementById("toast");

const state = {
  currentUser: null,
  bookmarks: []
};

let toastTimer = null;

function showToast(message) {
  toastEl.textContent = message;
  toastEl.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.remove("show");
  }, 2400);
}

function setViewState(view) {
  bookmarksLoading.classList.toggle("hidden", view !== "loading");
  bookmarksError.classList.toggle("hidden", view !== "error");
  bookmarksEmpty.classList.toggle("hidden", view !== "empty");
  bookmarksGrid.classList.toggle("hidden", view !== "list");
}

function updateSummaryBar() {
  const total = state.bookmarks.length;
  totalBookmarksEl.textContent = String(total);
  clearAllBtn.classList.toggle("hidden", total === 0);
}

function updateSyncModeText(user) {
  if (user) {
    const label = user.displayName || user.email || "Tài khoản của bạn";
    syncModeText.textContent = `Đang đồng bộ theo tài khoản (${label})`;
  } else {
    syncModeText.innerHTML =
      'Đang lưu tạm trên trình duyệt. <a href="login.html?redirect=bookmarks.html">Đăng nhập</a> để đồng bộ theo tài khoản.';
  }
}

function createBookmarkCard(item) {
  const detailUrl = `article-detail.html?id=${encodeURIComponent(item.articleId)}`;
  const category = item.category || "Công nghệ";
  const imageUrl = item.image || getCategoryFallbackImage(category);
  const hasValidSource = isValidSourceUrl(item.sourceUrl);
  const sourceBtnHtml = hasValidSource
    ? `<a href="${escapeHtml(item.sourceUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-tp-outline">Đọc bài gốc &nearr;</a>`
    : "";

  const card = document.createElement("article");
  card.className = "news-card";
  card.dataset.articleId = item.articleId;

  card.innerHTML = `
    <div class="news-card-media">
      <a href="${detailUrl}" aria-label="${escapeHtml(item.title)}">
        <img
          src="${escapeHtml(imageUrl)}"
          alt="${escapeHtml(item.title)}"
          loading="lazy"
        >
      </a>
    </div>
    <div class="news-card-body">
      <div class="news-meta">
        <span class="category-badge">${escapeHtml(category)}</span>
        <time datetime="${escapeHtml(item.publishedAt || "")}">
          ${escapeHtml(item.publishedAt ? formatDateVi(item.publishedAt) : formatDateVi(item.savedAt))}
        </time>
      </div>
      <h3 class="news-card-title">
        <a href="${detailUrl}">${escapeHtml(item.title)}</a>
      </h3>
      <p class="news-card-summary">${escapeHtml(item.summary || "")}</p>
      <p class="news-card-author">Tác giả: ${escapeHtml(item.author || "Ban biên tập")}</p>
    </div>
    <div class="news-card-actions news-card-actions--wrap">
      <a href="${detailUrl}" class="btn btn-tp-primary">Xem chi tiết</a>
      ${sourceBtnHtml}
      <button
        type="button"
        class="btn btn-danger-outline"
        data-action="remove-bookmark"
        data-id="${escapeHtml(item.articleId)}"
      >
        Xóa
      </button>
    </div>
  `;

  attachImageFallback(card.querySelector("img"), category);
  return card;
}

function renderBookmarks() {
  updateSummaryBar();

  if (state.bookmarks.length === 0) {
    bookmarksGrid.innerHTML = "";
    setViewState("empty");
    return;
  }

  bookmarksGrid.innerHTML = "";
  const fragment = document.createDocumentFragment();
  state.bookmarks.forEach((item) => {
    fragment.appendChild(createBookmarkCard(item));
  });
  bookmarksGrid.appendChild(fragment);
  setViewState("list");
}

async function loadBookmarks() {
  setViewState("loading");
  try {
    state.bookmarks = await getBookmarks(state.currentUser);
    renderBookmarks();
  } catch (error) {
    bookmarksErrorMsg.textContent =
      error.message || "Không thể tải danh sách bài đã lưu.";
    setViewState("error");
  }
}

// Xóa từng bài viết và cập nhật DOM tức thì
bookmarksGrid.addEventListener("click", async (event) => {
  const btn = event.target.closest('[data-action="remove-bookmark"]');
  if (!btn) return;

  const articleId = btn.dataset.id;
  btn.disabled = true;

  try {
    await removeBookmark(articleId, state.currentUser);

    state.bookmarks = state.bookmarks.filter(
      (item) => item.articleId !== articleId
    );
    const card = btn.closest(".news-card");
    if (card) {
      card.remove();
    }
    updateSummaryBar();
    if (state.bookmarks.length === 0) {
      setViewState("empty");
    }

    showToast("Đã xóa bài viết khỏi danh sách đã lưu.");
  } catch (error) {
    console.error("Lỗi xóa bài đã lưu:", error);
    btn.disabled = false;
    showToast("Không thể xóa bài viết. Vui lòng thử lại.");
  }
});

// Xóa tất cả bài đã lưu và cập nhật DOM tức thì
clearAllBtn.addEventListener("click", async () => {
  if (state.bookmarks.length === 0) return;

  const confirmed = window.confirm(
    `Bạn có chắc chắn muốn xóa toàn bộ ${state.bookmarks.length} bài viết đã lưu không?`
  );
  if (!confirmed) return;

  clearAllBtn.disabled = true;
  try {
    await clearAllBookmarks(state.currentUser);
    state.bookmarks = [];
    renderBookmarks();
    showToast("Đã xóa tất cả bài viết đã lưu.");
  } catch (error) {
    console.error("Lỗi xóa tất cả bài đã lưu:", error);
    showToast("Không thể xóa toàn bộ danh sách. Vui lòng thử lại.");
  } finally {
    clearAllBtn.disabled = false;
  }
});

retryBookmarksBtn.addEventListener("click", loadBookmarks);

// Lắng nghe trạng thái đăng nhập và đồng bộ danh sách
watchAuthUser((user) => {
  state.currentUser = user;
  updateSyncModeText(user);
  loadBookmarks();
});
