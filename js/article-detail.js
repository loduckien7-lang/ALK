// Logic trang Chi tiết bài báo & Bình luận (article-detail.html)
// Phụ trách: Thành viên 2 (Lò Đức Kiên)

import { db } from "./firebase-config.js";
import {
  collection,
  doc,
  addDoc,
  setDoc,
  getDocs,
  query,
  where,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import {
  getArticleById,
  formatDateVi,
  formatDateTimeVi,
  escapeHtml,
  isValidSourceUrl,
  getCategoryFallbackImage,
  attachImageFallback
} from "./news-service.js";
import {
  watchAuthUser,
  getBookmarks,
  toggleBookmark
} from "./bookmark-service.js";

const COMMENTS_COLLECTION = "comments";
const READING_HISTORY_COLLECTION = "readingHistory";

// Phần tử giao diện - Bài viết
const articleLoading = document.getElementById("articleLoading");
const articleError = document.getElementById("articleError");
const articleErrorMessage = document.getElementById("articleErrorMessage");
const articleContent = document.getElementById("articleContent");

const articleCategory = document.getElementById("articleCategory");
const articleAuthor = document.getElementById("articleAuthor");
const articleDate = document.getElementById("articleDate");
const articleSource = document.getElementById("articleSource");
const articleTitle = document.getElementById("articleTitle");
const articleImage = document.getElementById("articleImage");
const articleSummary = document.getElementById("articleSummary");
const articleBody = document.getElementById("articleBody");
const sourceLinkTop = document.getElementById("sourceLinkTop");
const sourceLinkBottom = document.getElementById("sourceLinkBottom");
const articleSourceBox = document.getElementById("articleSourceBox");
const bookmarkToggleBtn = document.getElementById("bookmarkToggleBtn");

// Phần tử giao diện - Bình luận
const commentsSection = document.getElementById("commentsSection");
const commentsCount = document.getElementById("commentsCount");
const commentLoginPrompt = document.getElementById("commentLoginPrompt");
const commentForm = document.getElementById("commentForm");
const commentUserInfo = document.getElementById("commentUserInfo");
const commentInput = document.getElementById("commentInput");
const commentSubmitBtn = document.getElementById("commentSubmitBtn");
const commentFeedback = document.getElementById("commentFeedback");
const commentsLoading = document.getElementById("commentsLoading");
const commentsError = document.getElementById("commentsError");
const commentsEmpty = document.getElementById("commentsEmpty");
const commentsList = document.getElementById("commentsList");
const toastEl = document.getElementById("toast");

// Trạng thái trang
const state = {
  articleId: new URLSearchParams(window.location.search).get("id"),
  article: null,
  currentUser: null,
  savedIds: new Set(),
  comments: [],
  historyRecorded: false,
  authResolved: false,
  initialNotFound: false,
  retriedAfterAuth: false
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

function updateBookmarkButton() {
  if (!state.article) return;
  const isSaved = state.savedIds.has(state.article.id);
  bookmarkToggleBtn.classList.toggle("btn-saved", isSaved);
  bookmarkToggleBtn.setAttribute("aria-pressed", String(isSaved));
  bookmarkToggleBtn.textContent = isSaved ? "Đã lưu — Bỏ lưu" : "Lưu bài viết";
}

function renderArticleBody(article) {
  articleBody.innerHTML = "";
  if (
    article.content &&
    article.content.trim() &&
    article.content.trim() !== article.summary.trim()
  ) {
    const paragraphs = article.content
      .split(/\n{2,}/)
      .map((line) => line.trim())
      .filter(Boolean)
      .slice(0, 8);

    paragraphs.forEach((text) => {
      const p = document.createElement("p");
      p.textContent = text;
      articleBody.appendChild(p);
    });
    return;
  }

  const note = document.createElement("p");
  note.textContent =
    "Bản tin này được tổng hợp trong hệ thống Bản tin công nghệ & Tin tức tổng hợp. Bạn có thể lưu lại để đọc sau hoặc nhấn nút Đọc bài gốc để xem toàn văn trên trang nguồn.";
  articleBody.appendChild(note);
}

function renderArticle(article) {
  document.title = `${article.title} - TechPulse`;

  articleCategory.textContent = article.category;
  articleAuthor.textContent = `Tác giả: ${article.author}`;
  articleDate.textContent = formatDateVi(article.publishedAt);
  articleDate.dateTime = article.publishedAt || "";
  articleSource.textContent = article.sourceName
    ? `Nguồn: ${article.sourceName}`
    : "";

  articleTitle.textContent = article.title;
  articleSummary.textContent = article.summary;

  articleImage.dataset.fallbackStep = "0";
  articleImage.src = article.image || getCategoryFallbackImage(article.category);
  articleImage.alt = article.title;
  attachImageFallback(articleImage, article.category);

  // Gắn liên kết bài gốc thật; ẩn nút nếu không có đường dẫn hợp lệ
  const hasValidSource = isValidSourceUrl(article.sourceUrl);
  sourceLinkTop.classList.toggle("hidden", !hasValidSource);
  articleSourceBox.classList.toggle("hidden", !hasValidSource);
  if (hasValidSource) {
    sourceLinkTop.href = article.sourceUrl;
    sourceLinkBottom.href = article.sourceUrl;
  }

  renderArticleBody(article);
  updateBookmarkButton();

  articleLoading.classList.add("hidden");
  articleError.classList.add("hidden");
  articleContent.classList.remove("hidden");
  commentsSection.classList.remove("hidden");
}

function showArticleError(message) {
  articleErrorMessage.textContent = message;
  articleLoading.classList.add("hidden");
  articleContent.classList.add("hidden");
  commentsSection.classList.add("hidden");
  articleError.classList.remove("hidden");
}

function showArticleLoading() {
  articleError.classList.add("hidden");
  articleContent.classList.add("hidden");
  commentsSection.classList.add("hidden");
  articleLoading.classList.remove("hidden");
}

async function loadArticle(authUser = state.currentUser) {
  if (!state.articleId) {
    showArticleError(
      "Thiếu mã bài viết trên đường dẫn. Vui lòng chọn một bài báo từ trang Chuyên mục."
    );
    return;
  }

  try {
    let article = await getArticleById(state.articleId, authUser);

    // Nếu không thấy bài ở lượt đầu nhưng user đã kịp xác thực xong, thử lại một lần với user
    if (!article && state.currentUser && !state.retriedAfterAuth) {
      state.retriedAfterAuth = true;
      article = await getArticleById(state.articleId, state.currentUser);
    }

    if (!article) {
      // Nếu Firebase Auth chưa trả trạng thái đăng nhập, giữ loading đợi watchAuthUser thử lại
      if (!state.authResolved) {
        state.initialNotFound = true;
        return;
      }
      showArticleError(
        `Không tìm thấy bài viết có mã "${state.articleId}". Bài viết có thể đã bị gỡ hoặc thay đổi.`
      );
      return;
    }

    state.initialNotFound = false;
    state.article = article;
    renderArticle(article);
    recordReadingHistory();
    await loadComments(article.id);
  } catch (error) {
    console.error("Lỗi tải chi tiết bài báo:", error);
    showArticleError(
      error.message || "Đã xảy ra lỗi khi tải thông tin bài báo."
    );
  }
}

/* ======================== BÌNH LUẬN (FIRESTORE) ======================== */

function getCommentTimestamp(comment) {
  if (typeof comment.createdAtMs === "number") {
    return comment.createdAtMs;
  }
  if (comment.createdAt && typeof comment.createdAt.toMillis === "function") {
    return comment.createdAt.toMillis();
  }
  if (comment.createdAt) {
    const parsed = new Date(comment.createdAt).getTime();
    if (!Number.isNaN(parsed)) return parsed;
  }
  return 0;
}

function getInitials(name = "N") {
  const clean = name.trim();
  return clean ? clean.charAt(0).toUpperCase() : "N";
}

function renderComments() {
  commentsLoading.classList.add("hidden");
  commentsError.classList.add("hidden");
  commentsCount.textContent = String(state.comments.length);

  if (state.comments.length === 0) {
    commentsList.classList.add("hidden");
    commentsEmpty.classList.remove("hidden");
    return;
  }

  commentsEmpty.classList.add("hidden");
  commentsList.classList.remove("hidden");
  commentsList.innerHTML = "";

  const fragment = document.createDocumentFragment();
  state.comments.forEach((comment) => {
    const li = document.createElement("li");
    li.className = "comment-item";
    const author = comment.authorName || "Người dùng";
    const timeMs = getCommentTimestamp(comment);

    li.innerHTML = `
      <div class="comment-item-head">
        <span class="comment-avatar" aria-hidden="true">${escapeHtml(getInitials(author))}</span>
        <div>
          <div class="comment-author">${escapeHtml(author)}</div>
          <div class="comment-time">${escapeHtml(timeMs ? formatDateTimeVi(timeMs) : "Vừa xong")}</div>
        </div>
      </div>
      <p class="comment-content">${escapeHtml(comment.content || "")}</p>
    `;
    fragment.appendChild(li);
  });

  commentsList.appendChild(fragment);
}

async function loadComments(articleId) {
  commentsLoading.classList.remove("hidden");
  commentsError.classList.add("hidden");
  commentsEmpty.classList.add("hidden");
  commentsList.classList.add("hidden");

  try {
    const q = query(
      collection(db, COMMENTS_COLLECTION),
      where("articleId", "==", String(articleId))
    );
    const snapshot = await getDocs(q);
    state.comments = snapshot.docs
      .map((docSnap) => ({
        id: docSnap.id,
        ...docSnap.data()
      }))
      .sort((a, b) => getCommentTimestamp(b) - getCommentTimestamp(a));

    renderComments();
  } catch (error) {
    console.error("Lỗi tải bình luận:", error);
    commentsLoading.classList.add("hidden");
    commentsError.classList.remove("hidden");
  }
}

function updateCommentAuthUI(user) {
  if (user) {
    const displayName = user.displayName || user.email || "Thành viên";
    commentUserInfo.textContent = `Bình luận với tư cách: ${displayName}`;
    commentLoginPrompt.classList.add("hidden");
    commentForm.classList.remove("hidden");
  } else {
    const loginLink = commentLoginPrompt.querySelector('a[href^="login.html"]');
    if (loginLink && state.articleId) {
      const target = `article-detail.html?id=${encodeURIComponent(state.articleId)}`;
      loginLink.href = `login.html?redirect=${encodeURIComponent(target)}`;
    }
    commentForm.classList.add("hidden");
    commentLoginPrompt.classList.remove("hidden");
  }
}

commentForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!state.currentUser || !state.article) return;

  const content = commentInput.value.trim();
  if (!content) {
    commentFeedback.textContent = "Vui lòng nhập nội dung bình luận.";
    return;
  }

  commentSubmitBtn.disabled = true;
  commentFeedback.textContent = "Đang gửi bình luận...";

  const nowMs = Date.now();
  const newCommentData = {
    articleId: String(state.article.id),
    uid: state.currentUser.uid,
    authorName:
      state.currentUser.displayName || state.currentUser.email || "Thành viên",
    content,
    createdAt: serverTimestamp(),
    createdAtMs: nowMs
  };

  try {
    const docRef = await addDoc(
      collection(db, COMMENTS_COLLECTION),
      newCommentData
    );

    // Cập nhật ngay danh sách bình luận lên giao diện
    state.comments.unshift({
      id: docRef.id,
      ...newCommentData
    });
    renderComments();

    commentInput.value = "";
    commentFeedback.textContent = "Đã gửi bình luận thành công!";
    showToast("Bình luận của bạn đã được đăng.");
  } catch (error) {
    console.error("Lỗi gửi bình luận:", error);
    commentFeedback.textContent =
      "Không thể gửi bình luận. Vui lòng kiểm tra kết nối hoặc quyền truy cập.";
  } finally {
    commentSubmitBtn.disabled = false;
  }
});

/* ======================== LƯU / BỎ LƯU BÀI VIẾT ======================== */

bookmarkToggleBtn.addEventListener("click", async () => {
  if (!state.article) return;
  bookmarkToggleBtn.disabled = true;

  try {
    const saved = await toggleBookmark(
      state.article,
      state.savedIds,
      state.currentUser
    );
    updateBookmarkButton();
    showToast(saved ? "Đã lưu bài viết vào danh sách đọc sau." : "Đã bỏ lưu bài viết.");
  } catch (error) {
    console.error("Lỗi cập nhật trạng thái lưu:", error);
    showToast("Không thể cập nhật trạng thái lưu.");
  } finally {
    bookmarkToggleBtn.disabled = false;
  }
});

async function syncUserBookmarks(user) {
  try {
    const bookmarks = await getBookmarks(user);
    state.savedIds = new Set(bookmarks.map((item) => item.articleId));
  } catch (error) {
    console.warn("Không thể đồng bộ bài đã lưu:", error);
    state.savedIds = new Set();
  }
  updateBookmarkButton();
}

/**
 * Ghi nhận lịch sử xem bài viết vào Firestore (collection readingHistory)
 * đồng bộ cấu trúc trường với trang reading-history.html của Thành viên 3.
 */
async function recordReadingHistory() {
  if (state.historyRecorded || !state.currentUser || !state.article) {
    return;
  }
  state.historyRecorded = true;

  const uid = state.currentUser.uid;
  const articleId = String(state.article.id);
  const safeArticleId = articleId.replace(/[^a-zA-Z0-9_-]/g, "_");
  const docId = `${uid}_${safeArticleId}`;

  try {
    await setDoc(doc(db, READING_HISTORY_COLLECTION, docId), {
      userId: uid,
      articleId,
      title: state.article.title || "Bài viết",
      category: state.article.category || "Công nghệ",
      url: state.article.sourceUrl || "",
      viewedAt: serverTimestamp()
    });
  } catch (error) {
    state.historyRecorded = false;
    console.warn("Không thể ghi lịch sử xem bài viết:", error);
  }
}

// Khởi chạy trang
loadArticle();

watchAuthUser((user) => {
  state.currentUser = user;
  state.authResolved = true;
  updateCommentAuthUI(user);
  syncUserBookmarks(user);

  // Thử tải lại bài một lần nữa sau khi Auth xác thực xong (hỗ trợ mở lại bài RSS cũ từ bookmarks/readingHistory)
  if (!state.article && state.initialNotFound && !state.retriedAfterAuth) {
    state.retriedAfterAuth = true;
    if (user) {
      showArticleLoading();
      loadArticle(user);
    } else {
      showArticleError(
        `Không tìm thấy bài viết có mã "${state.articleId}". Bài viết có thể đã bị gỡ hoặc thay đổi.`
      );
    }
    return;
  }

  recordReadingHistory();
});
