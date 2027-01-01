import { auth, db } from "./firebase-config.js";
import {
  onAuthStateChanged,
  signOut,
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
const savedCountEl = document.querySelector("#savedCount");
const submittedCountEl = document.querySelector("#submittedCount");
const statusEl = document.querySelector("#profileStatus");
const saveBtn = document.querySelector("#saveProfileBtn");
const logoutBtn = document.querySelector("#logoutBtn");

let currentUser = null;

function setStatus(text, type = "") {
  statusEl.textContent = text;
  statusEl.className = `status-msg ${type}`.trim();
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
      displayNameEl.value =
        data.name || data.displayName || user.displayName || "";
      const savedTopics = Array.isArray(data.topics) ? data.topics : [];
      document
        .querySelectorAll('#topicsContainer input[type="checkbox"]')
        .forEach((cb) => {
          cb.checked = savedTopics.includes(cb.value);
        });
    } else {
      displayNameEl.value = user.displayName || "";
    }
  } catch (err) {
    console.error("Lỗi tải hồ sơ:", err);
    setStatus("Không thể tải hồ sơ từ Firestore.", "error");
  }
}

// Route Guard
onAuthStateChanged(auth, async (user) => {
  if (!user) {
    window.location.href = "login.html";
    return;
  }
  currentUser = user;
  await Promise.all([loadProfile(user), loadStats(user.uid)]);
});

saveBtn.addEventListener("click", async () => {
  if (!currentUser) return;
  const name = displayNameEl.value.trim();
  const topics = Array.from(
    document.querySelectorAll(
      '#topicsContainer input[type="checkbox"]:checked',
    ),
  ).map((cb) => cb.value);

  setStatus("Đang lưu...");
  try {
    await setDoc(
      doc(db, "users", currentUser.uid),
      {
        name,
        email: currentUser.email || "",
        topics,
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
    setStatus("Đã lưu thông tin và chủ đề quan tâm!", "success");
  } catch (err) {
    console.error("Lỗi lưu hồ sơ:", err);
    setStatus("Lưu thất bại. Vui lòng kiểm tra Firestore Rules.", "error");
  }
});

logoutBtn.addEventListener("click", async () => {
  await signOut(auth);
  window.location.href = "login.html";
});
