// Dịch vụ quản lý bài viết đã lưu (đồng bộ Firestore theo UID + bộ nhớ trình duyệt khi chưa đăng nhập)
// Phụ trách: Thành viên 2 (Lò Đức Kiên)

import { auth, db } from "./firebase-config.js";
import {
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  collection,
  doc,
  getDocs,
  setDoc,
  deleteDoc,
  query,
  where,
  writeBatch
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { resolveArticleImage, resolveSourceUrl } from "./news-service.js";

const BOOKMARKS_COLLECTION = "bookmarks";
const LOCAL_STORAGE_KEY = "btl_saved_bookmarks_guest";

/**
 * Tạo mã tài liệu an toàn và duy nhất theo UID + articleId.
 */
function buildDocId(uid, articleId) {
  const safeArticleId = String(articleId).replace(/[^a-zA-Z0-9_-]/g, "_");
  return `${uid}_${safeArticleId}`;
}

/**
 * Chuẩn hóa đối tượng bài viết lưu trữ (đảm bảo ảnh thật và link nguồn thật).
 */
function serializeBookmark(article, uid = null) {
  const articleId = String(article.articleId || article.id);
  const category = article.category || "Công nghệ";
  return {
    uid,
    userId: uid,
    articleId,
    title: article.title || "Bài viết không có tiêu đề",
    summary: article.summary || "",
    category,
    author: article.author || "Ban biên tập",
    publishedAt: article.publishedAt || "",
    image: resolveArticleImage(articleId, article.image, category),
    sourceUrl: resolveSourceUrl(articleId, article.sourceUrl),
    savedAt: Number(article.savedAt) || Date.now()
  };
}

/**
 * Nâng cấp dữ liệu bài viết đã lưu cũ (nếu có) sang ảnh thật & liên kết nguồn thật.
 */
function hydrateBookmark(raw) {
  const articleId = String(raw.articleId || raw.id || "");
  const category = raw.category || "Công nghệ";
  return {
    ...raw,
    articleId,
    category,
    image: resolveArticleImage(articleId, raw.image, category),
    sourceUrl: resolveSourceUrl(articleId, raw.sourceUrl)
  };
}

/**
 * Đọc danh sách bài đã lưu từ bộ nhớ trình duyệt (dành cho khách chưa đăng nhập).
 */
function readLocalBookmarks() {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed
          .map(hydrateBookmark)
          .sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0))
      : [];
  } catch (error) {
    console.warn("Lỗi đọc danh sách bài đã lưu cục bộ:", error);
    return [];
  }
}

/**
 * Ghi danh sách bài đã lưu xuống bộ nhớ trình duyệt.
 */
function writeLocalBookmarks(list) {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(list));
  } catch (error) {
    console.warn("Lỗi ghi danh sách bài đã lưu cục bộ:", error);
  }
}

/**
 * Đồng bộ khu vực tài khoản trên thanh điều hướng TechPulse (#navbar-auth-area).
 */
function renderNavbarAuth(user) {
  const container = document.getElementById("navbar-auth-area");
  if (!container) return;

  container.replaceChildren();

  if (!user) {
    const loginLink = document.createElement("a");
    loginLink.href = "login.html";
    loginLink.className = "btn btn-tp-outline-light btn-sm";
    loginLink.textContent = "Đăng nhập";

    const registerLink = document.createElement("a");
    registerLink.href = "register.html";
    registerLink.className = "btn btn-tp-primary btn-sm";
    registerLink.textContent = "Đăng ký";

    container.append(loginLink, registerLink);
    return;
  }

  const displayLabel =
    (user.displayName && user.displayName.trim()) || user.email || "Thành viên";

  const userChip = document.createElement("a");
  userChip.href = "profile.html";
  userChip.className = "tp-user-chip";
  userChip.title = displayLabel;

  const avatar = document.createElement("span");
  avatar.className = "tp-user-avatar";
  avatar.setAttribute("aria-hidden", "true");
  avatar.textContent = displayLabel.charAt(0).toUpperCase();

  const labelSpan = document.createElement("span");
  labelSpan.className = "tp-user-label";
  labelSpan.textContent = displayLabel;

  userChip.append(avatar, labelSpan);

  const logoutBtn = document.createElement("button");
  logoutBtn.type = "button";
  logoutBtn.className = "btn btn-tp-outline-light btn-sm";
  logoutBtn.textContent = "Đăng xuất";

  logoutBtn.addEventListener("click", async () => {
    logoutBtn.disabled = true;
    logoutBtn.textContent = "Đang thoát...";
    try {
      await signOut(auth);
      window.location.reload();
    } catch {
      logoutBtn.disabled = false;
      logoutBtn.textContent = "Đăng xuất";
    }
  });

  container.append(userChip, logoutBtn);
}

/**
 * Lắng nghe trạng thái đăng nhập hiện tại của người dùng.
 */
export function watchAuthUser(callback) {
  return onAuthStateChanged(auth, (user) => {
    renderNavbarAuth(user);
    callback(user);
  });
}

/**
 * Lấy danh sách bài viết đã lưu (Firestore nếu đã đăng nhập, bộ nhớ trình duyệt nếu chưa).
 */
export async function getBookmarks(user = auth.currentUser) {
  if (!user) {
    return readLocalBookmarks();
  }

  try {
    const q = query(
      collection(db, BOOKMARKS_COLLECTION),
      where("uid", "==", user.uid)
    );
    const snapshot = await getDocs(q);
    const list = snapshot.docs.map((docSnap) =>
      hydrateBookmark({
        docId: docSnap.id,
        ...docSnap.data()
      })
    );
    // Sắp xếp phía trình duyệt để không cần tạo chỉ mục ghép trên máy chủ
    return list.sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
  } catch (error) {
    console.error("Lỗi tải danh sách bài đã lưu:", error);
    throw new Error("Không thể đồng bộ danh sách bài đã lưu từ máy chủ.");
  }
}

/**
 * Lưu một bài viết vào danh sách đọc sau.
 */
export async function saveBookmark(article, user = auth.currentUser) {
  const payload = serializeBookmark(article, user ? user.uid : null);

  if (!user) {
    const current = readLocalBookmarks();
    const filtered = current.filter((item) => item.articleId !== payload.articleId);
    const updated = [payload, ...filtered];
    writeLocalBookmarks(updated);
    return payload;
  }

  const docId = buildDocId(user.uid, payload.articleId);
  await setDoc(doc(db, BOOKMARKS_COLLECTION, docId), payload);
  return { docId, ...payload };
}

/**
 * Xóa một bài viết khỏi danh sách đã lưu theo mã bài (articleId).
 */
export async function removeBookmark(articleId, user = auth.currentUser) {
  const targetId = String(articleId);

  if (!user) {
    const current = readLocalBookmarks();
    const updated = current.filter((item) => item.articleId !== targetId);
    writeLocalBookmarks(updated);
    return;
  }

  const docId = buildDocId(user.uid, targetId);
  await deleteDoc(doc(db, BOOKMARKS_COLLECTION, docId));
}

/**
 * Chuyển đổi trạng thái Lưu / Bỏ lưu cho một bài viết.
 */
export async function toggleBookmark(article, savedIdSet, user = auth.currentUser) {
  const articleId = String(article.articleId || article.id);
  if (savedIdSet.has(articleId)) {
    await removeBookmark(articleId, user);
    savedIdSet.delete(articleId);
    return false;
  }

  await saveBookmark(article, user);
  savedIdSet.add(articleId);
  return true;
}

/**
 * Xóa toàn bộ bài viết đã lưu của người dùng hiện tại.
 */
export async function clearAllBookmarks(user = auth.currentUser) {
  if (!user) {
    localStorage.removeItem(LOCAL_STORAGE_KEY);
    return;
  }

  const q = query(
    collection(db, BOOKMARKS_COLLECTION),
    where("uid", "==", user.uid)
  );
  const snapshot = await getDocs(q);
  if (snapshot.empty) return;

  const batch = writeBatch(db);
  snapshot.docs.forEach((docSnap) => {
    batch.delete(docSnap.ref);
  });
  await batch.commit();
}
