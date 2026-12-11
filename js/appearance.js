// Mục đích file: Quản lý giao diện sáng/tối và chế độ ẩn/hiện số dư.

(function () {
  const root = document.documentElement;
  const themeStorageKey = "minibiz-theme";
  const balanceStorageKey = "minibiz-balance-hidden";
  const balanceMask = "••••••";
  const balanceValues = new WeakMap();
  const maskedBalanceFields = new WeakSet();

  // Hàm applyTheme: Áp dụng chủ đề sáng/tối và lưu lựa chọn của người dùng.

  function applyTheme(theme) {
    const activeTheme = theme === "dark" ? "dark" : "light";
    root.dataset.theme = activeTheme;
    const themeButton = document.getElementById("themeToggleButton");
    if (!themeButton) return;

    const isDark = activeTheme === "dark";
    themeButton.querySelector(".theme-moon").hidden = isDark;
    themeButton.querySelector(".theme-sun").hidden = !isDark;
    themeButton.setAttribute("aria-label", isDark ? "Bật giao diện sáng" : "Bật giao diện tối");
    themeButton.title = isDark ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối";
    const themeColor = document.querySelector('meta[name="theme-color"]');
    if (themeColor) themeColor.content = isDark ? "#101722" : "#f3f6fa";
  }

  // Hàm applyBalanceVisibility: Thay đổi trạng thái ẩn/hiện số dư trên giao diện.

  function applyBalanceVisibility(isHidden) {
    root.classList.toggle("balance-hidden", isHidden);
    document.querySelectorAll("#topbarBalance, #userBalance").forEach(function (field) {
      if (isHidden) {
        maskBalanceField(field);
      } else if (maskedBalanceFields.has(field)) {
        field.textContent = balanceValues.get(field);
        balanceValues.delete(field);
        maskedBalanceFields.delete(field);
        field.removeAttribute("aria-label");
      }
    });

    const balanceButton = document.getElementById("balanceVisibilityButton");
    if (!balanceButton) return;

    balanceButton.setAttribute("aria-pressed", String(isHidden));
    balanceButton.setAttribute("aria-label", isHidden ? "Hiện số dư" : "Ẩn số dư");
    balanceButton.title = isHidden ? "Hiện số dư" : "Ẩn số dư";
  }

  // Hàm maskBalanceField: Che hoặc bỏ che số dư trong một phần tử.

  function maskBalanceField(field) {
    if (maskedBalanceFields.has(field) && field.textContent === balanceMask) return;
    balanceValues.set(field, field.textContent);
    maskedBalanceFields.add(field);
    field.setAttribute("aria-label", "Số dư đang được ẩn");
    field.textContent = balanceMask;
  }

  // Hàm configureThemeButton: Gắn trạng thái và sự kiện cho nút chuyển chủ đề.

  function configureThemeButton(themeButton) {
    themeButton.addEventListener("click", function () {
      const nextTheme = root.dataset.theme === "dark" ? "light" : "dark";
      localStorage.setItem(themeStorageKey, nextTheme);
      applyTheme(nextTheme);
    });
    applyTheme(root.dataset.theme);
  }

  // Hàm createThemeButton: Tạo nút chuyển chủ đề nếu trang chưa có nút.

  function createThemeButton() {
    const themeButton = document.createElement("button");
    themeButton.id = "themeToggleButton";
    themeButton.className = "icon-button appearance-toggle";
    themeButton.type = "button";
    themeButton.innerHTML =
      '<span class="theme-icon theme-moon" aria-hidden="true">' +
      '<svg viewBox="0 0 24 24"><path d="M20.2 15.1A8 8 0 0 1 8.9 3.8 8.5 8.5 0 1 0 20.2 15.1Z"></path></svg></span>' +
      '<span class="theme-icon theme-sun" aria-hidden="true" hidden>' +
      '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"></circle>' +
      '<path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"></path></svg></span>';
    configureThemeButton(themeButton);
    return themeButton;
  }

  root.dataset.theme = localStorage.getItem(themeStorageKey) === "dark" ? "dark" : "light";
  applyBalanceVisibility(localStorage.getItem(balanceStorageKey) === "true");

  // Hàm addAppearanceControls: Khởi tạo các điều khiển giao diện sáng/tối và ẩn số dư.

  function addAppearanceControls() {
    const actions = document.querySelector(".topbar-actions");
    const balancePanel = document.querySelector(".topbar-balance");
    const existingThemeButton = document.getElementById("themeToggleButton");
    if (!actions || !balancePanel) {
      if (existingThemeButton) configureThemeButton(existingThemeButton);
      return;
    }

    actions.insertBefore(createThemeButton(), balancePanel);

    const balanceButton = document.createElement("button");
    balanceButton.id = "balanceVisibilityButton";
    balanceButton.className = "balance-visibility-button";
    balanceButton.type = "button";
    balanceButton.innerHTML =
      '<svg class="eye-icon eye-open" viewBox="0 0 24 24" aria-hidden="true">' +
      '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"></path>' +
      '<circle cx="12" cy="12" r="3"></circle></svg>' +
      '<svg class="eye-icon eye-closed" viewBox="0 0 24 24" aria-hidden="true">' +
      '<path d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.2A10.7 10.7 0 0 1 12 5c6.4 0 10 7 10 7a15.7 15.7 0 0 1-3.2 3.8M6.2 6.2C3.5 8 2 12 2 12s3.6 7 10 7c1.2 0 2.3-.2 3.3-.6"></path>' +
      '</svg>';
    balanceButton.addEventListener("click", function () {
      const isHidden = !root.classList.contains("balance-hidden");
      localStorage.setItem(balanceStorageKey, String(isHidden));
      applyBalanceVisibility(isHidden);
    });
    balancePanel.append(balanceButton);
    document.querySelectorAll("#topbarBalance, #userBalance").forEach(function (field) {
      const observer = new MutationObserver(function () {
        if (root.classList.contains("balance-hidden")) maskBalanceField(field);
      });
      observer.observe(field, { childList: true, characterData: true, subtree: true });
    });
    applyBalanceVisibility(root.classList.contains("balance-hidden"));
  }

  document.addEventListener("DOMContentLoaded", addAppearanceControls);

  window.addEventListener("storage", function (event) {
    if (event.key === themeStorageKey) {
      applyTheme(event.newValue);
    } else if (event.key === balanceStorageKey) {
      applyBalanceVisibility(event.newValue === "true");
    }
  });
})();
