/**
 * Xử lý đăng nhập và đặt lại mật khẩu bằng Firebase Authentication.
 * Phụ trách: Thành viên 1 (Đỗ Tấn Lộc)
 */

import { auth } from "./firebase-config.js";
import {
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ALLOWED_REDIRECT_PAGES = new Set([
  "index.html",
  "category.html",
  "article-detail.html",
  "bookmarks.html",
  "reading-history.html",
  "submit-news.html",
  "profile.html"
]);

const dom = {
  form: document.getElementById("login-form"),
  alertBox: document.getElementById("login-alert"),
  emailInput: document.getElementById("email"),
  emailError: document.getElementById("email-error"),
  passwordInput: document.getElementById("password"),
  passwordError: document.getElementById("password-error"),
  togglePasswordBtn: document.getElementById("toggle-password-btn"),
  forgotPasswordBtn: document.getElementById("forgot-password-btn"),
  submitBtn: document.getElementById("login-submit-btn"),
  submitSpinner: document.getElementById("login-spinner"),
  submitText: document.getElementById("login-btn-text")
};

// Cờ tránh chuyển trang lập tức trước khi hiển thị thông báo đăng nhập thành công
let isLoggingIn = false;

/**
 * Lấy đường dẫn chuyển hướng nội bộ an toàn từ tham số ?redirect=... (mặc định index.html).
 * @returns {string}
 */
function getSafeRedirectUrl() {
  const params = new URLSearchParams(window.location.search);
  const rawRedirect = (params.get("redirect") || "").trim();
  if (!rawRedirect) {
    return "index.html";
  }

  // Chặn tuyệt đối URL tuyệt đối, protocol-relative hoặc ký tự điều hướng ngoài thư mục gốc
  if (/^(https?:|javascript:|data:|\/\/)/i.test(rawRedirect) || rawRedirect.includes("..")) {
    return "index.html";
  }

  const normalized = rawRedirect.replace(/^\.?\//, "");
  const [pagePart, queryPart] = normalized.split("?");

  if (!ALLOWED_REDIRECT_PAGES.has(pagePart)) {
    return "index.html";
  }

  return queryPart ? `${pagePart}?${queryPart}` : pagePart;
}

/**
 * Hiển thị thông báo lỗi hoặc thành công ở đầu biểu mẫu bằng textContent.
 * @param {"error" | "success"} type
 * @param {string} message
 */
function showFormAlert(type, message) {
  if (!dom.alertBox) {
    return;
  }
  dom.alertBox.className =
    type === "success" ? "auth-alert auth-alert--success" : "auth-alert auth-alert--error";
  dom.alertBox.setAttribute("role", type === "error" ? "alert" : "status");
  dom.alertBox.textContent = message;
  dom.alertBox.hidden = false;
}

/**
 * Ẩn hộp thông báo chung của biểu mẫu.
 */
function clearFormAlert() {
  if (!dom.alertBox) {
    return;
  }
  dom.alertBox.textContent = "";
  dom.alertBox.hidden = true;
}

/**
 * Hiển thị hoặc xóa thông báo lỗi inline ngay dưới ô nhập liệu.
 * @param {HTMLInputElement | null} inputEl
 * @param {HTMLElement | null} errorEl
 * @param {string} message
 */
function setFieldError(inputEl, errorEl, message) {
  if (!inputEl || !errorEl) {
    return;
  }
  const hasError = Boolean(message);
  inputEl.classList.toggle("is-invalid", hasError);
  inputEl.setAttribute("aria-invalid", String(hasError));
  errorEl.textContent = message;
  errorEl.hidden = !hasError;
}

/**
 * Cập nhật trạng thái đang xử lý (loading / disabled) cho nút Đăng nhập.
 * @param {boolean} loading
 */
function setSubmittingState(loading) {
  if (dom.submitBtn) {
    dom.submitBtn.disabled = loading;
  }
  if (dom.submitSpinner) {
    dom.submitSpinner.hidden = !loading;
  }
  if (dom.submitText) {
    dom.submitText.textContent = loading ? "Đang đăng nhập..." : "Đăng nhập";
  }
}

/**
 * Dịch mã lỗi Firebase Auth sang thông báo tiếng Việt dễ hiểu.
 * @param {string} code
 * @returns {string}
 */
function translateFirebaseError(code) {
  switch (code) {
    case "auth/invalid-credential":
    case "auth/user-not-found":
    case "auth/wrong-password":
      return "Email hoặc mật khẩu không chính xác.";
    case "auth/invalid-email":
      return "Địa chỉ email không hợp lệ. Vui lòng kiểm tra lại.";
    case "auth/too-many-requests":
      return "Bạn đã thử quá nhiều lần. Vui lòng đợi một lát rồi thử lại.";
    case "auth/user-disabled":
      return "Tài khoản này đã bị vô hiệu hóa.";
    case "auth/network-request-failed":
      return "Không thể kết nối đến máy chủ. Vui lòng kiểm tra kết nối mạng và thử lại.";
    default:
      return "Đăng nhập thất bại. Vui lòng kiểm tra lại thông tin và thử lại.";
  }
}

/**
 * Kiểm tra hợp lệ dữ liệu Email và Mật khẩu phía client.
 * @returns {{ valid: boolean, email: string, password: string }}
 */
function validateLoginForm() {
  const email = dom.emailInput ? dom.emailInput.value.trim() : "";
  const password = dom.passwordInput ? dom.passwordInput.value : "";

  let isValid = true;
  let firstInvalidInput = null;

  if (!email) {
    setFieldError(dom.emailInput, dom.emailError, "Vui lòng nhập địa chỉ email.");
    isValid = false;
    firstInvalidInput = firstInvalidInput || dom.emailInput;
  } else if (!EMAIL_REGEX.test(email)) {
    setFieldError(dom.emailInput, dom.emailError, "Email không đúng định dạng (ví dụ: ten@email.com).");
    isValid = false;
    firstInvalidInput = firstInvalidInput || dom.emailInput;
  } else {
    setFieldError(dom.emailInput, dom.emailError, "");
  }

  if (!password) {
    setFieldError(dom.passwordInput, dom.passwordError, "Vui lòng nhập mật khẩu.");
    isValid = false;
    firstInvalidInput = firstInvalidInput || dom.passwordInput;
  } else {
    setFieldError(dom.passwordInput, dom.passwordError, "");
  }

  if (firstInvalidInput) {
    firstInvalidInput.focus();
  }

  return { valid: isValid, email, password };
}

/**
 * Gắn nút ẩn/hiện mật khẩu cho ô mật khẩu.
 */
function bindPasswordToggle() {
  if (!dom.togglePasswordBtn || !dom.passwordInput) {
    return;
  }

  dom.togglePasswordBtn.addEventListener("click", () => {
    const isHidden = dom.passwordInput.type === "password";
    dom.passwordInput.type = isHidden ? "text" : "password";
    dom.togglePasswordBtn.textContent = isHidden ? "Ẩn" : "Hiện";
    dom.togglePasswordBtn.setAttribute("aria-pressed", String(isHidden));
    dom.togglePasswordBtn.setAttribute("aria-label", isHidden ? "Ẩn mật khẩu" : "Hiện mật khẩu");
  });
}

/**
 * Xử lý sự kiện đăng nhập bằng signInWithEmailAndPassword.
 * @param {SubmitEvent} event
 */
async function handleLoginSubmit(event) {
  event.preventDefault();
  clearFormAlert();

  const { valid, email, password } = validateLoginForm();
  if (!valid) {
    return;
  }

  isLoggingIn = true;
  setSubmittingState(true);

  try {
    await signInWithEmailAndPassword(auth, email, password);

    const targetUrl = getSafeRedirectUrl();
    const destinationLabel = targetUrl === "index.html" ? "Trang chủ" : "trang trước đó";
    showFormAlert("success", `Đăng nhập thành công! Đang chuyển về ${destinationLabel}...`);

    window.setTimeout(() => {
      window.location.href = targetUrl;
    }, 900);
  } catch (error) {
    isLoggingIn = false;
    setSubmittingState(false);

    const errorCode = error && typeof error.code === "string" ? error.code : "";
    const message = translateFirebaseError(errorCode);
    showFormAlert("error", message);

    if (errorCode === "auth/invalid-email") {
      setFieldError(dom.emailInput, dom.emailError, message);
      if (dom.emailInput) {
        dom.emailInput.focus();
      }
    } else if (
      errorCode === "auth/invalid-credential" ||
      errorCode === "auth/user-not-found" ||
      errorCode === "auth/wrong-password"
    ) {
      setFieldError(dom.passwordInput, dom.passwordError, message);
      if (dom.passwordInput) {
        dom.passwordInput.focus();
      }
    }
  }
}

/**
 * Xử lý gửi email đặt lại mật khẩu qua Firebase Auth.
 */
async function handleForgotPassword() {
  clearFormAlert();
  const email = dom.emailInput ? dom.emailInput.value.trim() : "";

  if (!email || !EMAIL_REGEX.test(email)) {
    const msg = "Vui lòng nhập địa chỉ email hợp lệ để nhận liên kết đặt lại mật khẩu.";
    setFieldError(dom.emailInput, dom.emailError, msg);
    showFormAlert("error", msg);
    if (dom.emailInput) {
      dom.emailInput.focus();
    }
    return;
  }

  setFieldError(dom.emailInput, dom.emailError, "");

  if (dom.forgotPasswordBtn) {
    dom.forgotPasswordBtn.disabled = true;
    dom.forgotPasswordBtn.textContent = "Đang gửi...";
  }

  try {
    await sendPasswordResetEmail(auth, email);
    showFormAlert(
      "success",
      `Đã gửi liên kết đặt lại mật khẩu tới ${email}. Vui lòng kiểm tra hộp thư đến hoặc thư rác (Spam).`
    );
  } catch (error) {
    const errorCode = error && typeof error.code === "string" ? error.code : "";
    const message =
      errorCode === "auth/user-not-found"
        ? "Không tìm thấy tài khoản nào ứng với địa chỉ email này."
        : translateFirebaseError(errorCode);
    showFormAlert("error", message);
  } finally {
    if (dom.forgotPasswordBtn) {
      dom.forgotPasswordBtn.disabled = false;
      dom.forgotPasswordBtn.textContent = "Quên mật khẩu?";
    }
  }
}

/**
 * Khởi tạo trang Đăng nhập và theo dõi trạng thái xác thực sẵn có.
 */
function initLoginPage() {
  // Nếu người dùng đã đăng nhập sẵn, tự động chuyển hướng về Trang chủ (hoặc ?redirect= hợp lệ)
  onAuthStateChanged(
    auth,
    (user) => {
      if (user && !isLoggingIn) {
        window.location.replace(getSafeRedirectUrl());
      }
    },
    () => {
      // Bỏ qua lỗi đọc trạng thái auth ban đầu để không sinh lỗi đỏ Console
    }
  );

  bindPasswordToggle();

  const fieldPairs = [
    [dom.emailInput, dom.emailError],
    [dom.passwordInput, dom.passwordError]
  ];

  fieldPairs.forEach(([inputEl, errorEl]) => {
    if (!inputEl) {
      return;
    }
    inputEl.addEventListener("input", () => {
      setFieldError(inputEl, errorEl, "");
      clearFormAlert();
    });
  });

  if (dom.forgotPasswordBtn) {
    dom.forgotPasswordBtn.addEventListener("click", handleForgotPassword);
  }

  if (dom.form) {
    dom.form.addEventListener("submit", handleLoginSubmit);
  }
}

initLoginPage();
