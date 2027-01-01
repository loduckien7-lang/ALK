/**
 * Xử lý đăng ký tài khoản mới bằng Firebase Auth và lưu hồ sơ vào Cloud Firestore.
 * Phụ trách: Thành viên 1 (Đỗ Tấn Lộc)
 */

import { auth, db } from "./firebase-config.js";
import {
  createUserWithEmailAndPassword,
  updateProfile,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  doc,
  setDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 6;

const dom = {
  form: document.getElementById("register-form"),
  alertBox: document.getElementById("register-alert"),
  displayNameInput: document.getElementById("displayName"),
  displayNameError: document.getElementById("displayName-error"),
  emailInput: document.getElementById("email"),
  emailError: document.getElementById("email-error"),
  passwordInput: document.getElementById("password"),
  passwordError: document.getElementById("password-error"),
  togglePasswordBtn: document.getElementById("toggle-password-btn"),
  confirmPasswordInput: document.getElementById("confirmPassword"),
  confirmPasswordError: document.getElementById("confirmPassword-error"),
  toggleConfirmPasswordBtn: document.getElementById("toggle-confirm-password-btn"),
  submitBtn: document.getElementById("register-submit-btn"),
  submitSpinner: document.getElementById("register-spinner"),
  submitText: document.getElementById("register-btn-text")
};

// Cờ tránh chuyển hướng sớm khi quá trình đăng ký và lưu hồ sơ Firestore đang chạy
let isRegistering = false;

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
 * Hiển thị hoặc xóa thông báo lỗi inline ngay dưới từng ô nhập liệu.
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
 * Cập nhật trạng thái đang gửi (loading / disabled) cho nút Đăng ký.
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
    dom.submitText.textContent = loading ? "Đang tạo tài khoản..." : "Đăng ký tài khoản";
  }
}

/**
 * Dịch mã lỗi Firebase Auth sang thông báo tiếng Việt dễ hiểu.
 * @param {string} code
 * @returns {string}
 */
function translateFirebaseError(code) {
  switch (code) {
    case "auth/email-already-in-use":
      return "Email này đã được đăng ký. Vui lòng dùng email khác hoặc chuyển sang Đăng nhập.";
    case "auth/invalid-email":
      return "Địa chỉ email không đúng định dạng. Vui lòng kiểm tra lại.";
    case "auth/weak-password":
      return "Mật khẩu quá yếu. Vui lòng nhập mật khẩu tối thiểu 6 ký tự.";
    case "auth/operation-not-allowed":
      return "Chức năng đăng ký bằng Email/Mật khẩu hiện chưa được kích hoạt.";
    case "auth/network-request-failed":
      return "Không thể kết nối đến máy chủ. Vui lòng kiểm tra kết nối mạng và thử lại.";
    case "auth/too-many-requests":
      return "Bạn thao tác quá nhiều lần. Vui lòng đợi một lát rồi thử lại.";
    case "permission-denied":
      return "Tài khoản đã được tạo nhưng chưa có quyền lưu hồ sơ vào Firestore.";
    default:
      return "Không thể hoàn tất đăng ký lúc này. Vui lòng kiểm tra lại thông tin và thử lại.";
  }
}

/**
 * Kiểm tra hợp lệ toàn bộ dữ liệu biểu mẫu phía client trước khi gọi Firebase.
 * @returns {{ valid: boolean, displayName: string, email: string, password: string }}
 */
function validateForm() {
  const displayName = dom.displayNameInput ? dom.displayNameInput.value.trim() : "";
  const email = dom.emailInput ? dom.emailInput.value.trim() : "";
  const password = dom.passwordInput ? dom.passwordInput.value : "";
  const confirmPassword = dom.confirmPasswordInput ? dom.confirmPasswordInput.value : "";

  let isValid = true;
  let firstInvalidInput = null;

  if (!displayName) {
    setFieldError(dom.displayNameInput, dom.displayNameError, "Vui lòng nhập họ và tên hiển thị.");
    isValid = false;
    firstInvalidInput = firstInvalidInput || dom.displayNameInput;
  } else {
    setFieldError(dom.displayNameInput, dom.displayNameError, "");
  }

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
  } else if (password.length < MIN_PASSWORD_LENGTH) {
    setFieldError(
      dom.passwordInput,
      dom.passwordError,
      `Mật khẩu phải có tối thiểu ${MIN_PASSWORD_LENGTH} ký tự.`
    );
    isValid = false;
    firstInvalidInput = firstInvalidInput || dom.passwordInput;
  } else {
    setFieldError(dom.passwordInput, dom.passwordError, "");
  }

  if (!confirmPassword) {
    setFieldError(dom.confirmPasswordInput, dom.confirmPasswordError, "Vui lòng xác nhận lại mật khẩu.");
    isValid = false;
    firstInvalidInput = firstInvalidInput || dom.confirmPasswordInput;
  } else if (confirmPassword !== password) {
    setFieldError(dom.confirmPasswordInput, dom.confirmPasswordError, "Mật khẩu xác nhận không khớp.");
    isValid = false;
    firstInvalidInput = firstInvalidInput || dom.confirmPasswordInput;
  } else {
    setFieldError(dom.confirmPasswordInput, dom.confirmPasswordError, "");
  }

  if (firstInvalidInput) {
    firstInvalidInput.focus();
  }

  return { valid: isValid, displayName, email, password };
}

/**
 * Gắn chức năng ẩn/hiện mật khẩu cho nút bấm bên trong ô nhập mật khẩu.
 * @param {HTMLButtonElement | null} buttonEl
 * @param {HTMLInputElement | null} inputEl
 */
function bindPasswordToggle(buttonEl, inputEl) {
  if (!buttonEl || !inputEl) {
    return;
  }

  buttonEl.addEventListener("click", () => {
    const isHidden = inputEl.type === "password";
    inputEl.type = isHidden ? "text" : "password";
    buttonEl.textContent = isHidden ? "Ẩn" : "Hiện";
    buttonEl.setAttribute("aria-pressed", String(isHidden));
    buttonEl.setAttribute("aria-label", isHidden ? "Ẩn mật khẩu" : "Hiện mật khẩu");
  });
}

/**
 * Xử lý sự kiện submit biểu mẫu đăng ký: tạo Auth user, cập nhật tên hiển thị và lưu hồ sơ Firestore.
 * @param {SubmitEvent} event
 */
async function handleRegisterSubmit(event) {
  event.preventDefault();
  clearFormAlert();

  const { valid, displayName, email, password } = validateForm();
  if (!valid) {
    return;
  }

  isRegistering = true;
  setSubmittingState(true);

  try {
    const credential = await createUserWithEmailAndPassword(auth, email, password);
    const { user } = credential;

    await updateProfile(user, { displayName });

    // Lưu hồ sơ ban đầu vào collection users để trang profile.html (TV3) sử dụng
    await setDoc(doc(db, "users", user.uid), {
      uid: user.uid,
      displayName,
      email: user.email || email,
      bio: "",
      favoriteCategories: [],
      createdAt: serverTimestamp()
    });

    showFormAlert("success", "Đăng ký tài khoản thành công! Đang chuyển về Trang chủ...");
    window.setTimeout(() => {
      window.location.href = "index.html";
    }, 1200);
  } catch (error) {
    isRegistering = false;
    setSubmittingState(false);

    const errorCode = error && typeof error.code === "string" ? error.code : "";
    const message = translateFirebaseError(errorCode);
    showFormAlert("error", message);

    if (errorCode === "auth/email-already-in-use" || errorCode === "auth/invalid-email") {
      setFieldError(dom.emailInput, dom.emailError, message);
      if (dom.emailInput) {
        dom.emailInput.focus();
      }
    } else if (errorCode === "auth/weak-password") {
      setFieldError(dom.passwordInput, dom.passwordError, message);
      if (dom.passwordInput) {
        dom.passwordInput.focus();
      }
    }
  }
}

/**
 * Khởi tạo các sự kiện biểu mẫu và kiểm tra trạng thái đăng nhập sẵn có.
 */
function initRegisterPage() {
  // Chuyển về Trang chủ nếu người dùng đã đăng nhập từ trước
  onAuthStateChanged(
    auth,
    (user) => {
      if (user && !isRegistering) {
        window.location.replace("index.html");
      }
    },
    () => {
      // Bỏ qua lỗi đọc trạng thái auth ban đầu để tránh lỗi đỏ Console
    }
  );

  bindPasswordToggle(dom.togglePasswordBtn, dom.passwordInput);
  bindPasswordToggle(dom.toggleConfirmPasswordBtn, dom.confirmPasswordInput);

  // Tự động xóa báo lỗi inline khi người dùng chỉnh sửa lại ô nhập
  const fieldPairs = [
    [dom.displayNameInput, dom.displayNameError],
    [dom.emailInput, dom.emailError],
    [dom.passwordInput, dom.passwordError],
    [dom.confirmPasswordInput, dom.confirmPasswordError]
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

  if (dom.form) {
    dom.form.addEventListener("submit", handleRegisterSubmit);
  }
}

initRegisterPage();
