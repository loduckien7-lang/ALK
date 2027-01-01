/**
 * Điều khiển trạng thái Đăng nhập / Đăng xuất trên thanh điều hướng dùng chung.
 * Phụ trách: Thành viên 1 (Đỗ Tấn Lộc)
 */

import { auth } from "./firebase-config.js";
import {
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

/**
 * Hiển thị nút Đăng nhập và Đăng ký khi người dùng chưa đăng nhập.
 * @param {HTMLElement} container
 */
function renderGuestActions(container) {
  container.replaceChildren();

  const loginLink = document.createElement("a");
  loginLink.href = "login.html";
  loginLink.className = "btn btn-tp-outline-light btn-sm";
  loginLink.textContent = "Đăng nhập";

  const registerLink = document.createElement("a");
  registerLink.href = "register.html";
  registerLink.className = "btn btn-tp-primary btn-sm";
  registerLink.textContent = "Đăng ký";

  container.append(loginLink, registerLink);
}

/**
 * Hiển thị tên hoặc email người dùng cùng nút Đăng xuất khi đã đăng nhập.
 * @param {HTMLElement} container
 * @param {import("https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js").User} user
 */
function renderUserActions(container, user) {
  container.replaceChildren();

  const displayLabel = (user.displayName && user.displayName.trim()) || user.email || "Thành viên";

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

  // Xử lý sự kiện đăng xuất khỏi Firebase Auth và tải lại trang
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
 * Khởi tạo lắng nghe trạng thái xác thực Firebase cho Navbar.
 */
function initNavbarAuth() {
  const authContainer = document.getElementById("navbar-auth-area");
  if (!authContainer) {
    return;
  }

  onAuthStateChanged(
    auth,
    (user) => {
      if (user) {
        renderUserActions(authContainer, user);
      } else {
        renderGuestActions(authContainer);
      }
    },
    () => {
      renderGuestActions(authContainer);
    }
  );
}

initNavbarAuth();
