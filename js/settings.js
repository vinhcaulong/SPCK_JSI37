// Mục đích file: Xử lý cập nhật cài đặt cửa hàng, tài khoản và đăng xuất.

      const profileForm = document.getElementById("profileForm");
      const emailForm = document.getElementById("emailForm");
      const passwordForm = document.getElementById("passwordForm");
      const profileStatus = document.getElementById("profileStatus");
      const emailStatus = document.getElementById("emailStatus");
      const passwordStatus = document.getElementById("passwordStatus");
      const signOutStatus = document.getElementById("signOutStatus");
      const topbarBalance = document.getElementById("topbarBalance");
      const currentEmail = document.getElementById("currentEmail");
      let currentUser = null;
      let unsubscribeBalance = null;

      firebase.auth().onAuthStateChanged(function (user) {
        if (!user) {
          window.location.replace("login.html");
          return;
        }

        currentUser = user;
        const displayName = user.displayName || "Vinh";
        const initial = displayName.trim().charAt(0).toUpperCase() || "V";
        document.getElementById("topName").textContent = displayName;
        document.getElementById("sidebarName").textContent = displayName;
        document.getElementById("topAvatar").textContent = initial;
        document.getElementById("sidebarAvatar").textContent = initial;
        document.getElementById("userEmail").textContent = user.email || "";
        document.getElementById("displayName").value = user.displayName || "";
        currentEmail.textContent = user.email || "Chưa có email";

        const hasPasswordProvider = usesPasswordProvider(user);
        const hasEmail = Boolean(user.email);
        document.getElementById("emailCurrentPassword").required = hasPasswordProvider;
        document.getElementById("emailPasswordLabel").hidden = !hasPasswordProvider;
        document.getElementById("emailCurrentPassword").hidden = !hasPasswordProvider;
        document.getElementById("emailReauthNote").hidden = hasPasswordProvider;
        document.getElementById("passwordForm").hidden = !hasEmail;
        document.getElementById("currentPassword").required = hasPasswordProvider;
        document.getElementById("currentPassword").hidden = !hasPasswordProvider;
        document.getElementById("currentPasswordLabel").hidden = !hasPasswordProvider;
        document.getElementById("passwordProviderNote").hidden = hasPasswordProvider && hasEmail;
        if (!hasEmail) {
          document.getElementById("passwordProviderNote").textContent =
            "Tài khoản này chưa có email, nên chưa thể tạo mật khẩu đăng nhập.";
        }
        document.getElementById("changePasswordButton").textContent = hasPasswordProvider
          ? "Cập nhật mật khẩu"
          : "Tạo mật khẩu đăng nhập";

        if (unsubscribeBalance) unsubscribeBalance();
        unsubscribeBalance = firebase.firestore().collection("users").doc(user.uid)
          .onSnapshot(function (snapshot) {
            const balance = snapshot.exists ? Number(snapshot.data().balance || 0) : 0;
            topbarBalance.textContent = Number.isFinite(balance)
              ? new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 }).format(balance) + " đ"
              : "Không hợp lệ";
          }, function (error) {
            console.error("Không tải được số dư tài khoản:", error);
            topbarBalance.textContent = "Không tải được";
          });
      });

      profileForm.addEventListener("submit", function (event) {
        event.preventDefault();
        if (!currentUser) return;

        const name = document.getElementById("displayName").value.trim();
        if (!name) {
          setStatus(profileStatus, "Vui lòng nhập tên hiển thị.", "error");
          return;
        }

        const saveButton = document.getElementById("saveProfileButton");
        saveButton.disabled = true;
        setStatus(profileStatus, "Đang cập nhật tên...");
        let authProfileUpdated = false;
        currentUser.updateProfile({ displayName: name })
          .then(function () {
            authProfileUpdated = true;
            const initial = name.trim().charAt(0).toUpperCase() || "V";
            document.getElementById("topName").textContent = name;
            document.getElementById("sidebarName").textContent = name;
            document.getElementById("topAvatar").textContent = initial;
            document.getElementById("sidebarAvatar").textContent = initial;
            return firebase.firestore().collection("users").doc(currentUser.uid)
              .set({ name: name, updatedAt: firebase.firestore.FieldValue.serverTimestamp() }, { merge: true });
          }).then(function () {
            setStatus(profileStatus, "Đã cập nhật tên hiển thị.", "success");
          }).catch(function (error) {
            console.error("Không thể cập nhật tên hiển thị:", error);
            setStatus(profileStatus, authProfileUpdated
              ? "Tên tài khoản đã đổi nhưng chưa đồng bộ được hồ sơ Firebase. Hãy tải lại và thử lại."
              : authErrorMessage(error), "error");
          }).then(function () {
            saveButton.disabled = false;
          });
      });

      emailForm.addEventListener("submit", function (event) {
        event.preventDefault();
        if (!currentUser) return;

        const newEmail = document.getElementById("newEmail").value.trim();
        const currentPassword = document.getElementById("emailCurrentPassword").value;
        if (newEmail.toLowerCase() === String(currentUser.email || "").toLowerCase()) {
          setStatus(emailStatus, "Email mới đang trùng với email hiện tại.", "error");
          return;
        }

        const changeButton = document.getElementById("changeEmailButton");
        changeButton.disabled = true;
        setStatus(emailStatus, "Đang xác nhận và cập nhật email...");
        let authEmailUpdated = false;
        let firestoreEmailUpdated = false;
        reauthenticate(currentUser, currentPassword).then(function () {
          return currentUser.updateEmail(newEmail);
        }).then(function () {
          authEmailUpdated = true;
          currentEmail.textContent = newEmail;
          document.getElementById("userEmail").textContent = newEmail;
          return firebase.firestore().collection("users").doc(currentUser.uid).set({
            email: newEmail,
            updatedAt: firebase.firestore.FieldValue.serverTimestamp()
          }, { merge: true });
        }).then(function () {
          firestoreEmailUpdated = true;
          return currentUser.sendEmailVerification();
        }).then(function () {
          emailForm.reset();
          setStatus(emailStatus, "Đã đổi email. Hãy mở email xác minh được gửi tới " + newEmail + ".", "success");
        }).catch(function (error) {
          console.error("Không thể cập nhật email:", error);
          if (authEmailUpdated && !firestoreEmailUpdated) {
            setStatus(emailStatus, "Email đăng nhập đã đổi nhưng chưa đồng bộ được hồ sơ Firebase. Hãy tải lại trang.", "error");
          } else if (authEmailUpdated) {
            setStatus(emailStatus, "Email đã đổi nhưng không gửi được thư xác minh. Bạn có thể đăng nhập bằng email mới; hãy thử gửi xác minh lại sau.", "error");
          } else {
            setStatus(emailStatus, authErrorMessage(error), "error");
          }
        }).then(function () {
          changeButton.disabled = false;
        });
      });

      passwordForm.addEventListener("submit", function (event) {
        event.preventDefault();
        if (!currentUser) return;

        const currentPassword = document.getElementById("currentPassword").value;
        const newPassword = document.getElementById("newPassword").value;
        const confirmPassword = document.getElementById("confirmPassword").value;
        if (!currentUser.email) {
          setStatus(passwordStatus, "Tài khoản cần có email trước khi tạo mật khẩu đăng nhập.", "error");
          return;
        }
        if (newPassword.length < 6) {
          setStatus(passwordStatus, "Mật khẩu mới cần có ít nhất 6 ký tự.", "error");
          return;
        }
        if (newPassword !== confirmPassword) {
          setStatus(passwordStatus, "Mật khẩu nhập lại chưa khớp.", "error");
          return;
        }

        const changeButton = document.getElementById("changePasswordButton");
        const hasPasswordProvider = usesPasswordProvider(currentUser);
        changeButton.disabled = true;
        setStatus(passwordStatus, hasPasswordProvider
          ? "Đang xác nhận và đổi mật khẩu..."
          : "Đang xác nhận và tạo mật khẩu đăng nhập...");
        reauthenticate(currentUser, currentPassword).then(function () {
          if (hasPasswordProvider) return currentUser.updatePassword(newPassword);
          const credential = firebase.auth.EmailAuthProvider.credential(currentUser.email, newPassword);
          return currentUser.linkWithCredential(credential).then(function (result) {
            currentUser = result.user;
            return currentUser.reload();
          });
        }).then(function () {
            if (!hasPasswordProvider) {
              document.getElementById("currentPassword").hidden = false;
              document.getElementById("currentPassword").required = true;
              document.getElementById("currentPasswordLabel").hidden = false;
              document.getElementById("passwordProviderNote").hidden = true;
              changeButton.textContent = "Cập nhật mật khẩu";
            }
            passwordForm.reset();
            setStatus(passwordStatus, hasPasswordProvider
              ? "Đã đổi mật khẩu thành công."
              : "Đã tạo mật khẩu. Bạn có thể đăng nhập bằng email và mật khẩu này.", "success");
          }).catch(function (error) {
            console.error("Không thể đổi mật khẩu:", error);
            setStatus(passwordStatus, authErrorMessage(error), "error");
          }).then(function () {
            changeButton.disabled = false;
          });
      });

      // Hàm reauthenticate: Xác thực lại người dùng trước khi đổi thông tin nhạy cảm.

      function reauthenticate(user, password) {
        const passwordProvider = usesPasswordProvider(user);
        if (passwordProvider) {
          if (!password) return Promise.reject({ code: "missing-current-password" });
          const credential = firebase.auth.EmailAuthProvider.credential(user.email, password);
          return user.reauthenticateWithCredential(credential);
        }

        const googleProvider = user.providerData.some(function (provider) {
          return provider.providerId === "google.com";
        });
        if (googleProvider) return user.reauthenticateWithPopup(new firebase.auth.GoogleAuthProvider());

        const facebookProvider = user.providerData.some(function (provider) {
          return provider.providerId === "facebook.com";
        });
        if (facebookProvider) return user.reauthenticateWithPopup(new firebase.auth.FacebookAuthProvider());
        return Promise.reject({ code: "unsupported-reauthentication" });
      }

      // Hàm usesPasswordProvider: Kiểm tra tài khoản có dùng đăng nhập bằng mật khẩu hay không.

      function usesPasswordProvider(user) {
        return user.providerData.some(function (provider) {
          return provider.providerId === "password";
        });
      }

      // Hàm authErrorMessage: Chuyển lỗi xác thực tài khoản thành nội dung dễ hiểu.

      function authErrorMessage(error) {
        const messages = {
          "missing-current-password": "Vui lòng nhập mật khẩu hiện tại.",
          "unsupported-reauthentication": "Không thể xác nhận tài khoản bằng phương thức đăng nhập hiện tại.",
          "auth/wrong-password": "Mật khẩu hiện tại không đúng.",
          "auth/invalid-credential": "Thông tin xác nhận không hợp lệ. Hãy kiểm tra lại mật khẩu.",
          "auth/invalid-login-credentials": "Mật khẩu hiện tại không đúng.",
          "auth/user-mismatch": "Tài khoản trong cửa sổ xác nhận không khớp với tài khoản hiện tại.",
          "auth/weak-password": "Mật khẩu mới cần có ít nhất 6 ký tự.",
          "auth/email-already-in-use": "Email này đã được một tài khoản khác sử dụng.",
          "auth/credential-already-in-use": "Email đăng nhập này đã được liên kết với một tài khoản khác.",
          "auth/provider-already-linked": "Tài khoản đã có phương thức đăng nhập này.",
          "auth/invalid-email": "Địa chỉ email mới chưa hợp lệ.",
          "auth/requires-recent-login": "Phiên đăng nhập đã cũ. Hãy đăng xuất, đăng nhập lại rồi thử tiếp.",
          "auth/too-many-requests": "Có quá nhiều lần thử. Vui lòng đợi rồi thử lại.",
          "auth/network-request-failed": "Không thể kết nối mạng. Hãy kiểm tra kết nối rồi thử lại.",
          "auth/popup-blocked": "Trình duyệt đã chặn cửa sổ xác nhận. Hãy cho phép popup rồi thử lại.",
          "auth/popup-closed-by-user": "Bạn đã đóng cửa sổ xác nhận."
        };
        return messages[error.code] || (error.code
          ? "Không thể cập nhật tài khoản (" + error.code + "). Vui lòng thử lại."
          : "Không thể cập nhật tài khoản. Vui lòng thử lại.");
      }

      // Hàm setStatus: Hiển thị nội dung trạng thái trong phần tử có id status.

      function setStatus(element, message, type) {
        element.textContent = message;
        element.classList.toggle("is-success", type === "success");
        element.classList.toggle("is-error", type === "error");
      }

      // Hàm signOut: Đăng xuất tài khoản và chuyển về trang đăng nhập.

      function signOut() {
        document.getElementById("settingsSignOutButton").disabled = true;
        document.getElementById("signOutButton").disabled = true;
        setStatus(signOutStatus, "Đang đăng xuất...");
        firebase.auth().signOut().then(function () {
          window.location.replace("login.html");
        }).catch(function (error) {
          console.error("Không thể đăng xuất:", error);
          setStatus(signOutStatus, "Không thể đăng xuất. Vui lòng thử lại.", "error");
          document.getElementById("settingsSignOutButton").disabled = false;
          document.getElementById("signOutButton").disabled = false;
        });
      }

      document.getElementById("signOutButton").addEventListener("click", signOut);
      document.getElementById("settingsSignOutButton").addEventListener("click", signOut);
