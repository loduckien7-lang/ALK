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

    articlesStatus.textContent = "";
    snap.forEach((docSnap) => {
      const data = docSnap.data();
      const tr = document.createElement("tr");

      const tdTitle = document.createElement("td");
      tdTitle.textContent = data.title || "(Không có tiêu đề)";

      const tdCat = document.createElement("td");
      const badge = document.createElement("span");
      badge.className = "badge";
      badge.textContent = data.category || "Khác";
      tdCat.append(badge);

      const tdDate = document.createElement("td");
      tdDate.textContent = formatDate(data.createdAt);

      const tdActions = document.createElement("td");
      const group = document.createElement("div");
      group.className = "btn-group";

      const editLink = document.createElement("a");
      editLink.className = "btn btn-outline btn-sm";
      editLink.href = `submit-news.html?id=${encodeURIComponent(docSnap.id)}`;
      editLink.textContent = "Sửa";

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "btn btn-danger btn-sm";
      delBtn.textContent = "Xóa";
      delBtn.addEventListener("click", async () => {
        if (
          !confirm(`Bạn chắc chắn muốn xóa "${data.title || "bài viết này"}"?`)
        )
          return;
        try {
          await deleteDoc(doc(db, "articles", docSnap.id));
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

    historyStatus.textContent = "";
    snap.forEach((docSnap) => {
      const data = docSnap.data();
      const li = document.createElement("li");
      li.className = "history-item";

      const info = document.createElement("div");
      const link = document.createElement("a");
      link.textContent = data.title || "(Bài viết)";
      link.href = data.articleId
        ? `article-detail.html?id=${encodeURIComponent(data.articleId)}`
        : data.url || "#";

      const meta = document.createElement("div");
      meta.className = "history-meta";
      meta.textContent = `${data.category || "Tin tức"} · Xem ngày ${formatDate(data.viewedAt)}`;

      info.append(link, meta);

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "btn btn-outline btn-sm";
      delBtn.textContent = "Xóa";
      delBtn.addEventListener("click", async () => {
        if (!confirm("Xóa mục này khỏi lịch sử xem?")) return;
        try {
          await deleteDoc(doc(db, "readingHistory", docSnap.id));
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

// Route Guard
onAuthStateChanged(auth, async (user) => {
  if (!user) {
    window.location.href = "login.html";
    return;
  }
  currentUser = user;
  await Promise.all([loadMyArticles(), loadReadingHistory()]);
});
