import { auth, db } from "./firebase-config.js";
import {
  onAuthStateChanged,
  signOut,
  updateProfile,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  doc,
  getDoc,
  setDoc,
  collection,
  query,
  where,
  getDocs,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const userEmailEl = document.querySelector("#userEmail");
const displayNameEl = document.querySelector("#displayName");
const userBioEl = document.querySelector("#userBio");
const savedCountEl = document.querySelector("#savedCount");
const submittedCountEl = document.querySelector("#submittedCount");
const statusEl = document.querySelector("#profileStatus");
const saveBtn = document.querySelector("#saveProfileBtn");
const logoutBtn = document.querySelector("#logoutBtn");

let currentUser = null;

function syncNavbarDisplayName(displayName) {
  const cleanName = (displayName || "").trim();
  if (!cleanName) return;

  const labelEl = document.querySelector("#navbar-auth-area .tp-user-label");
  const avatarEl = document.querySelector("#navbar-auth-area .tp-user-avatar");
  const chipEl = document.querySelector("#navbar-auth-area .tp-user-chip");

  if (labelEl) {
    labelEl.textContent = cleanName;
  }
  if (avatarEl) {
    avatarEl.textContent = cleanName.charAt(0).toUpperCase();
  }
  if (chipEl) {
    chipEl.title = cleanName;
  }
}

function setStatus(text, type = "") {
  statusEl.textContent = text;
  statusEl.className = `tv3-status-msg ${type}`.trim();
}

async function loadStats(uid) {
  try {
    const [bmSnap, artSnap] = await Promise.all([
      getDocs(query(collection(db, "bookmarks"), where("userId", "==", uid))),
      getDocs(query(collection(db, "articles"), where("userId", "==", uid))),
    ]);
    savedCountEl.textContent = String(bmSnap.size);
    submittedCountEl.textContent = String(artSnap.size);
  } catch (err) {
    console.error("Lỗi thống kê:", err);
  }
}

async function loadProfile(user) {
  userEmailEl.textContent = user.email || "(Không có email)";
  try {
    const userSnap = await getDoc(doc(db, "users", user.uid));
    if (userSnap.exists()) {
      const data = userSnap.data();
      displayNameEl.value = data.displayName || user.displayName || "";
      userBioEl.value = data.bio || "";
      const savedCategories = Array.isArray(data.favoriteCategories)
        ? data.favoriteCategories
        : [];
      document
        .querySelectorAll('#topicsContainer input[type="checkbox"]')
        .forEach((cb) => {
          cb.checked = savedCategories.includes(cb.value);
        });
    } else {
      displayNameEl.value = user.displayName || "";
    }
  } catch (err) {
    console.error("Lỗi tải hồ sơ:", err);
    setStatus("Không thể tải hồ sơ từ Firestore.", "error");
  }
}

onAuthStateChanged(auth, async (user) => {
  if (!user) {
    window.location.href = "login.html?redirect=profile.html";
    return;
  }
  currentUser = user;
  await Promise.all([loadProfile(user), loadStats(user.uid)]);
});

saveBtn.addEventListener("click", async () => {
  if (!currentUser) return;
  const displayName = displayNameEl.value.trim();
  const bio = userBioEl.value.trim();
  const favoriteCategories = Array.from(
    document.querySelectorAll(
      '#topicsContainer input[type="checkbox"]:checked',
    ),
  ).map((cb) => cb.value);

  if (!displayName) {
    setStatus("Vui lòng nhập họ và tên hiển thị.", "error");
    return;
  }

  setStatus("Đang lưu...");
  try {
    await Promise.all([
      updateProfile(currentUser, { displayName }),
      setDoc(
        doc(db, "users", currentUser.uid),
        {
          uid: currentUser.uid,
          displayName,
          email: currentUser.email || "",
          bio,
          favoriteCategories,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      ),
    ]);
    syncNavbarDisplayName(displayName);
    setStatus("Đã lưu hồ sơ và cập nhật tên hiển thị thành công!", "success");
  } catch (err) {
    console.error("Lỗi lưu hồ sơ:", err);
    setStatus("Lưu thất bại. Vui lòng kiểm tra Firestore Rules.", "error");
  }
});

logoutBtn.addEventListener("click", async () => {
  logoutBtn.disabled = true;
  try {
    await signOut(auth);
    window.location.href = "login.html";
  } catch (err) {
    console.error("Lỗi đăng xuất:", err);
    logoutBtn.disabled = false;
    setStatus("Không thể đăng xuất lúc này. Vui lòng thử lại.", "error");
  }
});
