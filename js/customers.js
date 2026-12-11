// Mục đích file: Tổng hợp khách hàng từ đơn hàng và quản lý hồ sơ khách hàng.

(function () {
  // Lấy các phần tử giao diện sẽ được cập nhật trong quá trình tải và thao tác dữ liệu.
  const customerStore = document.getElementById("customerStore");
  const customerRows = document.getElementById("customerRows");
  const customerStatus = document.getElementById("customerStatus");
  const customerForm = document.getElementById("customerForm");
  const customerFormStatus = document.getElementById("customerFormStatus");
  const customerSubmit = document.getElementById("customerSubmit");
  const customerDetailFields = document.getElementById("customerDetailFields");
  const customerSearch = document.getElementById("customerSearch");
  const customerCount = document.getElementById("customerCount");
  const topbarBalance = document.getElementById("topbarBalance");

  // Dữ liệu cửa hàng, khách mua hàng và hồ sơ khách đang được hiển thị.
  let ownedStores = [];
  let buyers = [];
  // Các cờ này phân biệt trạng thái "đang tải", "tải xong" và "tải lỗi".
  let ordersLoaded = false;
  let ordersLoadError = false;
  let customerProfilesLoaded = false;
  let customerProfilesLoadError = false;
  let customerProfilesById = new Map();
  let currentUser = null;
  let selectedStoreId = "";
  let selectedCustomerId = "";
  let savingCustomer = false;
  let unsubscribeStores = null;
  let unsubscribeOrders = null;
  let unsubscribeCustomerProfiles = null;
  let unsubscribeBalance = null;

  // Chỉ cho phép vào trang khi đã đăng nhập; sau đó bắt đầu nghe dữ liệu Firebase.
  firebase.auth().onAuthStateChanged(function (user) {
    if (!user) {
      window.location.replace("login.html");
      return;
    }

    currentUser = user;
    const displayName = user.displayName || "Vinh";
    const initial = displayName.trim().charAt(0).toUpperCase() || "V";
    document.getElementById("greetingName").textContent = displayName;
    document.getElementById("topName").textContent = displayName;
    document.getElementById("sidebarName").textContent = displayName;
    document.getElementById("topAvatar").textContent = initial;
    document.getElementById("sidebarAvatar").textContent = initial;
    document.getElementById("userEmail").textContent = user.email || "";

    // Dọn các listener và dữ liệu cũ trước khi gắn listener cho tài khoản hiện tại.
    if (unsubscribeStores) unsubscribeStores();
    if (unsubscribeOrders) unsubscribeOrders();
    if (unsubscribeCustomerProfiles) unsubscribeCustomerProfiles();
    if (unsubscribeBalance) unsubscribeBalance();
    selectedStoreId = "";
    selectedCustomerId = "";
    ownedStores = [];
    buyers = [];
    customerProfilesById = new Map();
    clearCustomerForm();

    // Theo dõi số dư theo thời gian thực để cập nhật phần đầu trang.
    unsubscribeBalance = firebase.firestore().collection("users").doc(user.uid)
      .onSnapshot(function (snapshot) {
        const balance = snapshot.exists ? Number(snapshot.data().balance || 0) : 0;
        topbarBalance.textContent = Number.isFinite(balance)
          ? new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 }).format(balance) + " đ"
          : "Không hợp lệ";
      }, function (error) {
        console.error("Không tải được số dư:", error);
        topbarBalance.textContent = "Không tải được";
      });

    // Chỉ tải cửa hàng do người đang đăng nhập sở hữu.
    unsubscribeStores = firebase.firestore().collection("stores")
      .where("ownerId", "==", user.uid)
      .onSnapshot(function (snapshot) {
        const previousStoreId = customerStore.value || selectedStoreId;
        ownedStores = [];
        snapshot.forEach(function (storeSnapshot) {
          ownedStores.push({ id: storeSnapshot.id, data: storeSnapshot.data() });
        });
        // Giữ lại cửa hàng đang chọn nếu cửa hàng đó vẫn còn trong danh sách.
        updateStoreOptions(previousStoreId);
        if (customerStore.value !== selectedStoreId) listenStoreData();
        if (ownedStores.length === 0) {
          customerStatus.textContent = "Bạn chưa có cửa hàng. Hãy tạo cửa hàng ở mục Nhập kho.";
        }
      }, function (error) {
        console.error("Không tải được cửa hàng:", error);
        customerStatus.textContent = "Không tải được cửa hàng. Hãy kiểm tra quyền truy cập Firestore.";
        customerStore.disabled = true;
        customerSubmit.disabled = true;
        renderBuyers("Không thể tải cửa hàng.");
      });
  });

  customerStore.addEventListener("change", listenStoreData);
  customerSearch.addEventListener("input", renderBuyers);
  customerForm.addEventListener("submit", saveCustomerProfile);

  // Đăng xuất Firebase rồi chuyển người dùng về trang đăng nhập.
  document.getElementById("signOutButton").addEventListener("click", function () {
    firebase.auth().signOut().then(function () {
      window.location.replace("login.html");
    }).catch(function (error) {
      console.error("Không thể đăng xuất:", error);
      customerStatus.textContent = "Không thể đăng xuất. Vui lòng thử lại.";
    });
  });

  // Vẽ lại danh sách cửa hàng trong hộp chọn và khôi phục lựa chọn trước đó.
  // Hàm updateStoreOptions: Cập nhật danh sách cửa hàng trong các ô chọn.

  function updateStoreOptions(previousStoreId) {
    customerStore.replaceChildren();
    ownedStores.forEach(function (store) {
      const option = document.createElement("option");
      option.value = store.id;
      option.textContent = store.data.name || store.data.storeName || "Cửa hàng " + store.id;
      customerStore.append(option);
    });
    if (ownedStores.some(function (store) { return store.id === previousStoreId; })) {
      customerStore.value = previousStoreId;
    }
    customerStore.disabled = ownedStores.length === 0 || savingCustomer;
    if (ownedStores.length > 0) customerStatus.textContent = "";
  }

  // Mỗi cửa hàng có đơn hàng và hồ sơ khách riêng; gọi hàm này khi đổi cửa hàng.
  // Hàm listenStoreData: Thực hiện tác vụ listenStoreData trong luồng xử lý của trang.

  function listenStoreData() {
    // Ngừng nghe dữ liệu cửa hàng trước để không trộn dữ liệu giữa hai cửa hàng.
    if (unsubscribeOrders) unsubscribeOrders();
    if (unsubscribeCustomerProfiles) unsubscribeCustomerProfiles();
    selectedStoreId = customerStore.value;
    selectedCustomerId = "";
    buyers = [];
    customerProfilesById = new Map();
    ordersLoaded = false;
    ordersLoadError = false;
    customerProfilesLoaded = false;
    customerProfilesLoadError = false;
    clearCustomerForm();
    renderBuyers();

    if (!selectedStoreId) {
      customerStatus.textContent = "Chọn hoặc tạo cửa hàng để xem khách đã mua.";
      return;
    }

    customerStatus.textContent = "Đang tải đơn hàng và hồ sơ khách hàng...";
    const listeningStoreId = selectedStoreId;
    const storeRef = firebase.firestore().collection("stores").doc(listeningStoreId);

    // Theo dõi đơn hàng để tạo danh sách những khách đã mua hàng.
    unsubscribeOrders = storeRef.collection("orders").onSnapshot(function (snapshot) {
      // Bỏ qua phản hồi cũ nếu người dùng đã chuyển sang cửa hàng khác.
      if (selectedStoreId !== listeningStoreId) return;
      const paidOrders = [];
      snapshot.forEach(function (orderSnapshot) {
        const data = orderSnapshot.data();
        // Chỉ tính đơn đã thanh toán hoặc đã hoàn tất là lần mua hợp lệ.
        if (data.paymentStatus !== "paid" && data.status !== "completed") return;
        paidOrders.push({ id: orderSnapshot.id, data: data });
      });
      ordersLoadError = false;
      ordersLoaded = true;
      buyers = aggregateBuyers(paidOrders);
      if (!buyers.some(function (buyer) { return buyer.id === selectedCustomerId; })) {
        selectedCustomerId = "";
      }
      updateCustomerStatus();
      renderBuyers();
      if (!selectedCustomerId) clearCustomerForm();
    }, function (error) {
      if (selectedStoreId !== listeningStoreId) return;
      console.error("Không tải được đơn hàng để lập danh sách khách:", error);
      ordersLoadError = true;
      ordersLoaded = true;
      updateCustomerStatus();
      renderBuyers("Không thể tải danh sách khách đã mua.");
    });

    unsubscribeCustomerProfiles = storeRef.collection("customers").onSnapshot(function (snapshot) {
      if (selectedStoreId !== listeningStoreId) return;
      customerProfilesById = new Map();
      snapshot.forEach(function (customerSnapshot) {
        const data = customerSnapshot.data();
        const customerId = String(data.customerId || customerSnapshot.id);
        const current = customerProfilesById.get(customerId);
        if (!current || customerSnapshot.id === customerId) {
          customerProfilesById.set(customerId, {
            documentId: customerSnapshot.id,
            data: data
          });
        }
      });
      customerProfilesLoadError = false;
      customerProfilesLoaded = true;
      updateCustomerStatus();
      renderBuyers();
      populateCustomerForm();
    }, function (error) {
      if (selectedStoreId !== listeningStoreId) return;
      console.error("Không tải được hồ sơ khách hàng:", error);
      customerProfilesLoadError = true;
      customerProfilesLoaded = true;
      updateCustomerStatus();
      renderBuyers();
      customerSubmit.disabled = true;
      customerFormStatus.textContent = "Không tải được hồ sơ khách hàng. Hãy kiểm tra quyền Firestore cho mục customers.";
    });
  }

  // Gom nhiều đơn của cùng một mã khách thành một dòng khách hàng.
  // Hàm aggregateBuyers: Tổng hợp khách hàng từ các đơn đã thanh toán.

  function aggregateBuyers(paidOrders) {
    const buyersById = new Map();
    paidOrders.forEach(function (order) {
      const customerId = String(order.data.customerId || "").trim();
      if (!customerId) return;
      let buyer = buyersById.get(customerId);
      if (!buyer) {
        // Tạo thông tin tổng hợp ban đầu; tên/số điện thoại có thể lấy từ đơn cũ.
        buyer = {
          id: customerId,
          nameFromOrder: "",
          phoneFromOrder: "",
          orderCount: 0,
          lastPurchase: null,
          lastPurchaseValue: 0
        };
        buyersById.set(customerId, buyer);
      }

      buyer.orderCount += 1;
      buyer.nameFromOrder = buyer.nameFromOrder || order.data.customerName || "";
      buyer.phoneFromOrder = buyer.phoneFromOrder || order.data.customerPhone || "";
      const purchaseValue = timestampValue(order.data.createdAt);
      // Giữ lại thời điểm mua gần nhất để sắp xếp khách mới mua lên trước.
      if (purchaseValue >= buyer.lastPurchaseValue) {
        buyer.lastPurchase = order.data.createdAt || null;
        buyer.lastPurchaseValue = purchaseValue;
      }
    });

    return Array.from(buyersById.values()).sort(function (left, right) {
      return right.lastPurchaseValue - left.lastPurchaseValue ||
        displayBuyerName(left).localeCompare(displayBuyerName(right), "vi");
    });
  }

  // Hiển thị các trạng thái tải/lỗi, sau đó lọc và dựng bảng khách hàng.
  // Hàm renderBuyers: Hiển thị danh sách khách hàng đã tổng hợp.

  function renderBuyers(errorMessage) {
    customerRows.replaceChildren();
    customerCount.textContent = buyers.length.toLocaleString("vi-VN");
    if (errorMessage) {
      appendEmptyRow(errorMessage);
      return;
    }
    if (!selectedStoreId) {
      appendEmptyRow("Chọn cửa hàng để xem khách hàng.");
      return;
    }
    if (!ordersLoaded) {
      appendEmptyRow("Đang tải khách hàng từ đơn hàng...");
      return;
    }
    if (ordersLoadError) {
      appendEmptyRow("Không thể tải đơn hàng để xác định khách đã mua.");
      return;
    }

    // Tìm trên cả dữ liệu đơn mua và hồ sơ đã được bổ sung.
    const query = customerSearch.value.trim().toLocaleLowerCase("vi");
    const filteredBuyers = buyers.filter(function (buyer) {
      const profile = customerProfilesById.get(buyer.id);
      const profileData = profile ? profile.data : {};
      return [
        displayBuyerName(buyer),
        buyer.id,
        buyer.phoneFromOrder,
        profileData.phone,
        profileData.email,
        profileData.address
      ].some(function (value) {
        return String(value || "").toLocaleLowerCase("vi").indexOf(query) !== -1;
      });
    });
    if (filteredBuyers.length === 0) {
      appendEmptyRow(buyers.length === 0
        ? "Chưa có khách hàng trong đơn đã thanh toán."
        : "Không tìm thấy khách hàng phù hợp.");
      return;
    }

    filteredBuyers.forEach(function (buyer) {
      const row = document.createElement("tr");
      if (buyer.id === selectedCustomerId) row.className = "is-selected";
      const nameCell = document.createElement("td");
      const selectButton = document.createElement("button");
      selectButton.type = "button";
      selectButton.className = "customer-select-button";
      const name = document.createElement("strong");
      const profile = customerProfilesById.get(buyer.id);
      const profileData = profile ? profile.data : {};
      // Ưu tiên tên trong hồ sơ; nếu chưa có thì dùng tên trong đơn hoặc mã khách.
      name.textContent = profileData.name || profileData.fullName || profileData.customerName ||
        buyer.nameFromOrder || buyer.id;
      const id = document.createElement("small");
      id.textContent = "Mã khách: " + buyer.id;
      selectButton.append(name, id);
      selectButton.addEventListener("click", function () { selectBuyer(buyer); });
      nameCell.append(selectButton);

      const ordersCell = document.createElement("td");
      ordersCell.textContent = buyer.orderCount.toLocaleString("vi-VN");
      const profileCell = document.createElement("td");
      profileCell.className = "customer-profile-state" + (profile ? " is-complete" : "");
      profileCell.textContent = profile ? "Đã bổ sung" : "Cần bổ sung";
      row.append(nameCell, ordersCell, profileCell);
      customerRows.append(row);
    });
  }

  // Chọn khách trong bảng để mở hồ sơ của khách đó ở biểu mẫu bên cạnh.
  // Hàm selectBuyer: Chọn một khách hàng và nạp dữ liệu vào form.

  function selectBuyer(buyer) {
    selectedCustomerId = buyer.id;
    customerFormStatus.textContent = "";
    populateCustomerForm();
    renderBuyers();
  }

  // Đổ dữ liệu hiện có vào biểu mẫu hoặc đặt biểu mẫu về trạng thái trống.
  // Hàm populateCustomerForm: Điền thông tin khách hàng đang chọn vào form.

  function populateCustomerForm() {
    const buyer = buyers.find(function (item) { return item.id === selectedCustomerId; });
    if (!buyer) {
      clearCustomerForm();
      return;
    }

    const profile = customerProfilesById.get(buyer.id);
    const data = profile ? profile.data : {};
    customerDetailFields.disabled = false;
    customerSubmit.disabled = !customerProfilesLoaded || customerProfilesLoadError || savingCustomer;
    document.getElementById("customerName").value =
      data.name || data.fullName || data.customerName || buyer.nameFromOrder || "";
    document.getElementById("customerPhone").value =
      data.phone || data.phoneNumber || buyer.phoneFromOrder || "";
    document.getElementById("customerEmail").value = data.email || "";
    document.getElementById("customerAddress").value = data.address || "";
    document.getElementById("customerFormTitle").textContent =
      profile ? "Cập nhật thông tin khách hàng" : "Bổ sung thông tin khách hàng";
    document.getElementById("selectedCustomerSummary").textContent =
      "Mã " + buyer.id + " · " + buyer.orderCount.toLocaleString("vi-VN") +
      " đơn đã mua · Gần nhất " + formatTimestamp(buyer.lastPurchase);
  }

  // Kiểm tra dữ liệu hợp lệ rồi lưu hồ sơ khách vào cửa hàng đang chọn.
  // Hàm saveCustomerProfile: Lưu hoặc cập nhật hồ sơ khách hàng.

  function saveCustomerProfile(event) {
    event.preventDefault();
    if (!currentUser || !selectedStoreId ||
        !ownedStores.some(function (store) { return store.id === selectedStoreId; })) {
      customerFormStatus.textContent = "Vui lòng chọn cửa hàng hợp lệ.";
      return;
    }
    if (customerProfilesLoadError) {
      customerFormStatus.textContent = "Không thể lưu khi chưa tải được hồ sơ hiện tại.";
      return;
    }
    if (!customerProfilesLoaded) {
      customerFormStatus.textContent = "Đang tải hồ sơ khách hàng. Vui lòng đợi một chút.";
      return;
    }
    const buyer = buyers.find(function (item) { return item.id === selectedCustomerId; });
    if (!buyer) {
      customerFormStatus.textContent = "Hãy chọn khách hàng đã mua hàng trước.";
      return;
    }

    const name = document.getElementById("customerName").value.trim();
    if (!name) {
      customerFormStatus.textContent = "Vui lòng nhập tên khách hàng.";
      return;
    }
    const profile = customerProfilesById.get(selectedCustomerId);
    // Tái sử dụng document cũ nếu tìm thấy; nếu chưa có thì tạo ID ổn định từ mã khách.
    const profileRef = firebase.firestore().collection("stores").doc(selectedStoreId)
      .collection("customers").doc(profile ? profile.documentId : encodeURIComponent(selectedCustomerId));
    const profileData = {
      customerId: selectedCustomerId,
      name: name,
      phone: document.getElementById("customerPhone").value.trim(),
      email: document.getElementById("customerEmail").value.trim(),
      address: document.getElementById("customerAddress").value.trim(),
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    };
    if (!profile) profileData.createdAt = firebase.firestore.FieldValue.serverTimestamp();

    // Khóa thao tác trong lúc lưu để tránh gửi nhiều lần hoặc đổi cửa hàng giữa chừng.
    savingCustomer = true;
    customerStore.disabled = true;
    customerSubmit.disabled = true;
    customerFormStatus.textContent = "Đang lưu thông tin khách hàng...";
    profileRef.set(profileData, { merge: true }).then(function () {
      customerFormStatus.textContent = "Đã lưu thông tin khách hàng.";
    }).catch(function (error) {
      console.error("Không thể lưu hồ sơ khách hàng:", error);
      customerFormStatus.textContent = "Không thể lưu hồ sơ khách hàng. Hãy kiểm tra quyền truy cập Firestore.";
    }).then(function () {
      savingCustomer = false;
      customerStore.disabled = ownedStores.length === 0;
      customerSubmit.disabled = !selectedCustomerId || customerProfilesLoadError;
    });
  }

  // Xóa dữ liệu đang xem và khóa trường nhập khi chưa chọn khách hàng.
  // Hàm clearCustomerForm: Xóa dữ liệu form khách hàng.

  function clearCustomerForm() {
    customerForm.reset();
    customerDetailFields.disabled = true;
    customerSubmit.disabled = true;
    document.getElementById("customerFormTitle").textContent = "Thông tin khách hàng";
    document.getElementById("selectedCustomerSummary").textContent =
      "Chọn khách hàng đã mua để bổ sung thông tin.";
    if (!savingCustomer) customerFormStatus.textContent = "";
  }

  // Lấy tên khách theo cùng thứ tự ưu tiên dùng trong bảng và biểu mẫu.
  // Hàm displayBuyerName: Trả về tên hiển thị phù hợp của khách hàng.

  function displayBuyerName(buyer) {
    const profile = customerProfilesById.get(buyer.id);
    const data = profile ? profile.data : {};
    return String(data.name || data.fullName || data.customerName || buyer.nameFromOrder || buyer.id);
  }

  // Tạo một hàng thông báo dùng khi bảng chưa có dữ liệu hoặc gặp lỗi.
  // Hàm appendEmptyRow: Thêm hàng trống kèm thông báo vào bảng.

  function appendEmptyRow(message) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.colSpan = 3;
    cell.className = "customer-empty";
    cell.textContent = message;
    row.append(cell);
    customerRows.append(row);
  }

  // Cập nhật thông báo tổng quan dựa trên trạng thái tải đơn và hồ sơ khách.
  // Hàm updateCustomerStatus: Hiển thị trạng thái thao tác với khách hàng.

  function updateCustomerStatus() {
    if (!selectedStoreId) return;
    if (ordersLoadError) {
      customerStatus.textContent = "Không tải được đơn hàng để lập danh sách khách hàng.";
    } else if (customerProfilesLoadError) {
      customerStatus.textContent = "Không tải được hồ sơ. Hãy kiểm tra quyền Firestore cho mục customers.";
    } else if (!ordersLoaded || !customerProfilesLoaded) {
      customerStatus.textContent = "Đang tải dữ liệu khách hàng...";
    } else {
      customerStatus.textContent = "Đã tìm thấy " + buyers.length.toLocaleString("vi-VN") +
        " khách hàng có đơn đã thanh toán.";
    }
  }

  // Chuyển Firestore Timestamp hoặc Date thành số mili giây để so sánh/sắp xếp.
  // Hàm timestampValue: Lấy giá trị thời gian dạng mili giây từ dữ liệu Firestore.

  function timestampValue(value) {
    if (value && typeof value.toMillis === "function") return value.toMillis();
    if (value instanceof Date) return value.getTime();
    return 0;
  }

  // Định dạng thời điểm mua gần nhất để hiển thị; trả về thông báo nếu chưa có ngày.
  // Hàm formatTimestamp: Chuyển timestamp thành chuỗi ngày giờ dễ đọc.

  function formatTimestamp(value) {
    const date = value && typeof value.toDate === "function"
      ? value.toDate()
      : value instanceof Date ? value : null;
    return date
      ? new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short" }).format(date)
      : "không rõ";
  }
})();
