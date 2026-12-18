// Mục đích file: Xử lý đăng ký, đăng nhập, đăng xuất và lưu hồ sơ người dùng bằng Firebase.

document.addEventListener("DOMContentLoaded", function () {
  const form = document.getElementById("loginForm");
  if (!form) return;

  const pageMode = document.body.dataset.authPage;
  const isRegisterPage = pageMode === "register";
  const status = document.getElementById("authStatus");
  const nameField = document.getElementById("authNameField");
  const nameInput = document.getElementById("authName");
  const emailInput = document.getElementById("authEmail");
  const passwordInput = document.getElementById("authPassword");
  const submitButton = document.getElementById("authSubmit");
  let redirectingToHome = false;

  // Hàm showStatus: Hiển thị thông báo trạng thái hoặc thay đổi thời gian chờ gửi tin nhắn.

  function showStatus(message) {
    if (status) status.textContent = message;
  }

  // Hàm getErrorMessage: Chuyển mã lỗi Firebase hoặc lỗi API thành thông báo thân thiện.

  function getErrorMessage(error) {
    const errorMessages = {
      "auth/email-already-in-use": "Email này đã được đăng ký.",
      "auth/invalid-email": "Địa chỉ email chưa hợp lệ.",
      "auth/invalid-credential": "Email hoặc mật khẩu không đúng.",
      "auth/user-not-found": "Không tìm thấy tài khoản với email này.",
      "auth/wrong-password": "Mật khẩu không đúng.",
      "auth/weak-password": "Mật khẩu cần có ít nhất 6 ký tự.",
      "auth/popup-closed-by-user": "Bạn đã đóng cửa sổ đăng nhập.",
      "auth/popup-blocked": "Trình duyệt đã chặn cửa sổ đăng nhập. Hãy cho phép popup rồi thử lại.",
      "auth/account-exists-with-different-credential": "Email này đã được dùng với phương thức đăng nhập khác.",
      "auth/network-request-failed": "Không thể kết nối. Hãy kiểm tra mạng rồi thử lại.",
      "auth/unauthorized-domain": "Tên miền hiện tại chưa được cho phép trong Firebase Authentication."
    };
    return errorMessages[error.code] || "Đã xảy ra lỗi. Vui lòng thử lại.";
  }

  // Hàm saveUser: Lưu hoặc cập nhật hồ sơ người dùng trong bộ sưu tập users trên Firestore.

  function saveUser(user) {
    const userRef = firebase.firestore().collection("users").doc(user.uid);
    return userRef.get().then(function (snapshot) {
      const userData = { email: user.email || "" };
      if (user.displayName) userData.name = user.displayName;
      if (!snapshot.exists) userData.balance = 0;
      return userRef.set(userData, { merge: true });
    });
  }

  // Hàm completeAuthentication: Hoàn tất đăng nhập, lưu hồ sơ và chuyển người dùng đến trang chủ.

  function completeAuthentication(user) {
    if (redirectingToHome) return Promise.resolve();
    redirectingToHome = true;
    saveUser(user).catch(function (error) {
      console.error("Không lưu được hồ sơ Firestore:", error);
    });
    showStatus("Thành công. Đang chuyển đến MiniBiz...");
    window.location.replace(new URL("dashboard.html", window.location.href).href);
    return Promise.resolve();
  }

  // Hàm handleError: Hiển thị lỗi xác thực và bật lại nút gửi.

  function handleError(error) {
    showStatus(getErrorMessage(error));
    if (submitButton) submitButton.disabled = false;
  }

  if (nameField && nameInput) {
    nameField.hidden = !isRegisterPage;
    nameInput.required = isRegisterPage;
  }

  if (typeof firebase === "undefined" || !firebase.auth || !firebase.firestore) {
    showStatus("Chưa kết nối được Firebase. Vui lòng tải lại trang.");
    return;
  }

  // Firebase auth state is the fallback for email/password and popup sign-in.
  firebase.auth().onAuthStateChanged(function (user) {
    if (user) completeAuthentication(user).catch(handleError);
  });

  // Complete any pending OAuth redirect from an earlier sign-in attempt.
  firebase.auth().getRedirectResult()
    .then(function (result) {
      if (result && result.user) return completeAuthentication(result.user);
    })
    .catch(function (error) {
      showStatus(getErrorMessage(error));
    });

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    if (submitButton) submitButton.disabled = true;

    const email = emailInput.value.trim();
    const password = passwordInput.value;
    showStatus(isRegisterPage ? "Đang tạo tài khoản..." : "Đang đăng nhập...");

    let request;
    if (isRegisterPage) {
      const displayName = nameInput.value.trim();
      request = firebase.auth().createUserWithEmailAndPassword(email, password)
        .then(function (result) {
          return result.user.updateProfile({ displayName: displayName }).then(function () {
            return result.user;
          });
        });
    } else {
      request = firebase.auth().signInWithEmailAndPassword(email, password)
        .then(function (result) { return result.user; });
    }

    request.then(completeAuthentication).catch(handleError);
  });

  [
    { id: "googleLogin", provider: function () { return new firebase.auth.GoogleAuthProvider(); } },
    { id: "facebookLogin", provider: function () { return new firebase.auth.FacebookAuthProvider(); } }
  ].forEach(function (item) {
    const button = document.getElementById(item.id);
    if (!button) return;

    button.addEventListener("click", function () {
      button.disabled = true;
      showStatus("Đang đăng nhập...");
      firebase.auth().signInWithPopup(item.provider())
        .then(function (result) {
          return completeAuthentication(result.user);
        })
        .catch(function (error) {
          showStatus(getErrorMessage(error));
          button.disabled = false;
        });
    });
  });
});
