/**
 * Cấu hình Firebase dùng chung cho cả 9 trang (Authentication & Cloud Firestore).
 *
 * Hướng dẫn import dành cho Thành viên 2 & Thành viên 3:
 * - Trong các file JS nằm trong thư mục `js/` (ví dụ `js/category.js`, `js/profile.js`):
 *     import { auth, db } from "./firebase-config.js";
 * - Nếu import trực tiếp trong thẻ `<script type="module">` của file `.html` ở thư mục gốc:
 *     import { auth, db } from "./js/firebase-config.js";
 */

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyCaW2lcaG-uyvsNczn1muok9ZF951LL34A",
  authDomain: "btl-ban-tin-cong-nghe.firebaseapp.com",
  projectId: "btl-ban-tin-cong-nghe",
  storageBucket: "btl-ban-tin-cong-nghe.firebasestorage.app",
  messagingSenderId: "232072607689",
  appId: "1:232072607689:web:38900499f27941af5b9a18",
  measurementId: "G-J39TK7G6PF"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

export { app, auth, db };
