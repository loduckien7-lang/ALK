import { auth, db } from "./firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  collection,
  query,
  where,
  getDocs,
  deleteDoc,
  doc,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const articlesBody = document.querySelector("#myArticlesBody");
const articlesStatus = document.querySelector("#articlesStatus");
const historyList = document.querySelector("#historyList");
const historyStatus = document.querySelector("#historyStatus");

let currentUser = null;

function toMillis(ts) {
  if (!ts) return 0;
  if (typeof ts.toMillis === "function") return ts.toMillis();
  const ms = new Date(ts).getTime();
  return Number.isFinite(ms) ? ms : 0;
}

function isValidHttpUrl(value) {
  if (!value || typeof value !== "string") return false;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function formatDate(ts) {
  if (!ts) return "—";
  const d = typeof ts.toDate === "function" ? ts.toDate() : new Date(ts);
  return isNaN(d.getTime()) ? "—" : d.toLocaleDateString("vi-VN");
}

async function loadMyArticles() {
  articlesBody.replaceChildren();
  articlesStatus.textContent = "Đang tải dữ liệu...";

  try {
    const q = query(
      collection(db, "articles"),
      where("userId", "==", currentUser.uid),
    );
    const snap = await getDocs(q);

    if (snap.empty) {
      articlesStatus.textContent = "Bạn chưa đóng góp bài viết nào.";
      return;
    }

    // Sắp xếp theo createdAt giảm dần (mới nhất lên đầu)
    const rows = snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));

    articlesStatus.textContent = "";
    rows.forEach((data) => {
      const tr = document.createElement("tr");

      const tdTitle = document.createElement("td");
      const titleText = data.title || "(Không có tiêu đề)";
      if (isValidHttpUrl(data.url)) {
        const titleLink = document.createElement("a");
        titleLink.href = data.url.trim();
        titleLink.target = "_blank";
        titleLink.rel = "noopener noreferrer";
        titleLink.textContent = titleText;
        tdTitle.append(titleLink);
      } else {
        tdTitle.textContent = titleText;
      }

      const tdCat = document.createElement("td");
      const badge = document.createElement("span");
      badge.className = "tv3-badge";
      badge.textContent = data.category || "Khác";
      tdCat.append(badge);

      const tdDate = document.createElement("td");
      tdDate.textContent = formatDate(data.createdAt);

      const tdActions = document.createElement("td");
      const group = document.createElement("div");
      group.className = "tv3-btn-group";

      const editLink = document.createElement("a");
      editLink.className = "tv3-btn tv3-btn-outline tv3-btn-sm";
      editLink.href = `submit-news.html?id=${encodeURIComponent(data.id)}`;
      editLink.textContent = "Sửa";

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "tv3-btn tv3-btn-danger tv3-btn-sm";
      delBtn.textContent = "Xóa";
      delBtn.addEventListener("click", async () => {
        if (
          !confirm(`Bạn chắc chắn muốn xóa "${data.title || "bài viết này"}"?`)
        )
          return;
        try {
          await deleteDoc(doc(db, "articles", data.id));
          await loadMyArticles();
        } catch (err) {
          console.error("Lỗi xóa bài:", err);
          alert("Không thể xóa bài viết. Vui lòng thử lại.");
        }
      });

      group.append(editLink, delBtn);
      tdActions.append(group);
      tr.append(tdTitle, tdCat, tdDate, tdActions);
      articlesBody.append(tr);
    });
  } catch (err) {
    console.error("Lỗi tải bài đóng góp:", err);
    articlesStatus.textContent = "Không thể tải danh sách bài đóng góp.";
  }
}

async function loadReadingHistory() {
  historyList.replaceChildren();
  historyStatus.textContent = "Đang tải lịch sử...";

  try {
    const q = query(
      collection(db, "readingHistory"),
      where("userId", "==", currentUser.uid),
    );
    const snap = await getDocs(q);

    if (snap.empty) {
      historyStatus.textContent = "Chưa có lịch sử bài đã đọc.";
      return;
    }

    // Sắp xếp theo viewedAt giảm dần (mới nhất lên đầu)
    const rows = snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => toMillis(b.viewedAt) - toMillis(a.viewedAt));

    historyStatus.textContent = "";
    rows.forEach((data) => {
      const li = document.createElement("li");
      li.className = "tv3-history-item";

      const info = document.createElement("div");
      const link = document.createElement("a");
      link.textContent = data.title || "(Bài viết)";
      link.href = data.articleId
        ? `article-detail.html?id=${encodeURIComponent(data.articleId)}`
        : data.url || "#";

      const meta = document.createElement("div");
      meta.className = "tv3-history-meta";
      meta.textContent = `${data.category || "Tin tức"} · Xem ngày ${formatDate(data.viewedAt)}`;

      info.append(link, meta);

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "tv3-btn tv3-btn-outline tv3-btn-sm";
      delBtn.textContent = "Xóa";
      delBtn.addEventListener("click", async () => {
        if (!confirm("Xóa mục này khỏi lịch sử xem?")) return;
        try {
          await deleteDoc(doc(db, "readingHistory", data.id));
          await loadReadingHistory();
        } catch (err) {
          console.error("Lỗi xóa lịch sử:", err);
        }
      });

      li.append(info, delBtn);
      historyList.append(li);
    });
  } catch (err) {
    console.error("Lỗi tải lịch sử:", err);
    historyStatus.textContent = "Không thể tải lịch sử xem.";
  }
}

onAuthStateChanged(auth, async (user) => {
  if (!user) {
    window.location.href = "login.html?redirect=reading-history.html";
    return;
  }
  currentUser = user;
  await Promise.all([loadMyArticles(), loadReadingHistory()]);
});
