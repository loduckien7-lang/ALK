import { auth, db } from "./firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  collection,
  addDoc,
  doc,
  getDoc,
  updateDoc,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const form = document.querySelector("#submitForm");
const headingEl = document.querySelector("#formHeading");
const submitBtn = document.querySelector("#submitBtn");
const statusEl = document.querySelector("#formStatus");

const titleInput = document.querySelector("#newsTitle");
const categorySelect = document.querySelector("#newsCategory");
const urlInput = document.querySelector("#newsUrl");
const imageInput = document.querySelector("#newsImage");
const summaryInput = document.querySelector("#newsSummary");

const params = new URLSearchParams(window.location.search);
const editId = params.get("id");

let currentUser = null;

function setStatus(text, type = "") {
  statusEl.textContent = text;
  statusEl.className = `tv3-status-msg ${type}`.trim();
}

function isValidUrl(value) {
  try {
    const u = new URL(value);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

async function loadEditData(user) {
  if (!editId) return;

  headingEl.textContent = "Chỉnh sửa tin đã đóng góp";
  submitBtn.textContent = "Cập nhật tin";

  try {
    const snap = await getDoc(doc(db, "articles", editId));
    if (!snap.exists()) {
      setStatus("Không tìm thấy bài viết để chỉnh sửa.", "error");
      submitBtn.disabled = true;
      return;
    }
    const data = snap.data();
    if (data.userId !== user.uid) {
      setStatus("Bạn không có quyền chỉnh sửa bài viết này.", "error");
      submitBtn.disabled = true;
      return;
    }
    titleInput.value = data.title || "";
    categorySelect.value = data.category || "";
    urlInput.value = data.url || "";
    imageInput.value = data.imageUrl || "";
    summaryInput.value = data.summary || "";
  } catch (err) {
    console.error("Lỗi tải bài viết:", err);
    setStatus("Không thể tải dữ liệu bài viết.", "error");
  }
}

onAuthStateChanged(auth, async (user) => {
  if (!user) {
    const target = editId
      ? `submit-news.html?id=${encodeURIComponent(editId)}`
      : "submit-news.html";
    window.location.href = `login.html?redirect=${encodeURIComponent(target)}`;
    return;
  }
  currentUser = user;
  await loadEditData(user);
});

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!currentUser) return;

  const title = titleInput.value.trim();
  const category = categorySelect.value.trim();
  const url = urlInput.value.trim();
  const imageUrl = imageInput.value.trim();
  const summary = summaryInput.value.trim();

  if (title.length < 5)
    return setStatus("Tiêu đề phải có ít nhất 5 ký tự.", "error");
  if (!category) return setStatus("Vui lòng chọn chuyên mục.", "error");
  if (!isValidUrl(url))
    return setStatus(
      "Link bài viết phải bắt đầu bằng http:// hoặc https://.",
      "error",
    );
  if (imageUrl && !isValidUrl(imageUrl))
    return setStatus("Link ảnh minh họa không hợp lệ.", "error");
  if (summary.length < 10)
    return setStatus("Tóm tắt phải có ít nhất 10 ký tự.", "error");

  submitBtn.disabled = true;
  setStatus("Đang lưu...");

  try {
    if (editId) {
      await updateDoc(doc(db, "articles", editId), {
        title,
        category,
        url,
        imageUrl,
        summary,
        updatedAt: serverTimestamp(),
      });
      setStatus("Cập nhật bài viết thành công!", "success");
    } else {
      await addDoc(collection(db, "articles"), {
        title,
        category,
        url,
        imageUrl,
        summary,
        userId: currentUser.uid,
        authorEmail: currentUser.email || "",
        createdAt: serverTimestamp(),
      });
      setStatus("Đăng tin mới thành công!", "success");
      form.reset();
    }
  } catch (err) {
    console.error("Lỗi lưu bài:", err);
    setStatus(
      "Không thể lưu bài viết. Vui lòng kiểm tra Firestore Rules.",
      "error",
    );
  } finally {
    submitBtn.disabled = false;
  }
});
