// Mục đích file: Tính doanh thu, lọc đơn hàng và vẽ các báo cáo doanh thu.

      const revenueStatus = document.getElementById("revenueStatus");
      const revenuePeriod = document.getElementById("revenuePeriod");
      const revenueTotal = document.getElementById("revenueTotal");
      const paidOrderCount = document.getElementById("paidOrderCount");
      const averageOrderValue = document.getElementById("averageOrderValue");
      const revenueChart = document.getElementById("revenueChart");
      const revenueOrdersBody = document.getElementById("revenueOrdersBody");
      const currencyFormat = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 });
      let unsubscribeStores = null;
      let unsubscribeBalance = null;
      let orderUnsubscribers = {};
      let ordersByStore = {};
      let storeNamesById = {};
      let orderLoadErrors = {};

      firebase.auth().onAuthStateChanged(function (user) {
        if (!user) {
          window.location.replace("login.html");
          return;
        }

        const displayName = user.displayName || "Vinh";
        const initial = displayName.trim().charAt(0).toUpperCase() || "V";
        document.getElementById("greetingName").textContent = displayName;
        document.getElementById("topName").textContent = displayName;
        document.getElementById("sidebarName").textContent = displayName;
        document.getElementById("topAvatar").textContent = initial;
        document.getElementById("sidebarAvatar").textContent = initial;
        document.getElementById("userEmail").textContent = user.email || "";

        if (unsubscribeBalance) unsubscribeBalance();
        unsubscribeBalance = firebase.firestore().collection("users").doc(user.uid)
          .onSnapshot(function (snapshot) {
            const balance = snapshot.exists ? Number(snapshot.data().balance || 0) : 0;
            document.getElementById("topbarBalance").textContent = Number.isFinite(balance)
              ? formatCurrency(balance) + " đ"
              : "Không hợp lệ";
          }, function (error) {
            console.error("Không tải được số dư tài khoản:", error);
            document.getElementById("topbarBalance").textContent = "Không tải được";
          });

        listenStores(user.uid);
      });

      revenuePeriod.addEventListener("change", renderRevenue);

      // Hàm listenStores: Theo dõi danh sách cửa hàng của người dùng.

      function listenStores(uid) {
        if (unsubscribeStores) unsubscribeStores();
        Object.keys(orderUnsubscribers).forEach(function (storeId) {
          orderUnsubscribers[storeId]();
        });
        orderUnsubscribers = {};
        ordersByStore = {};
        storeNamesById = {};
        orderLoadErrors = {};

        unsubscribeStores = firebase.firestore().collection("stores")
          .where("ownerId", "==", uid)
          .onSnapshot(function (snapshot) {
            const activeStoreIds = [];
            snapshot.forEach(function (storeSnapshot) {
              const storeId = storeSnapshot.id;
              activeStoreIds.push(storeId);
              const storeData = storeSnapshot.data();
              storeNamesById[storeId] = storeData.name || storeData.storeName || "Cửa hàng " + storeId;

              if (orderUnsubscribers[storeId]) return;
              orderUnsubscribers[storeId] = storeSnapshot.ref.collection("orders")
                .orderBy("createdAt", "desc")
                .onSnapshot(function (ordersSnapshot) {
                  ordersByStore[storeId] = [];
                  delete orderLoadErrors[storeId];
                  ordersSnapshot.forEach(function (orderSnapshot) {
                    ordersByStore[storeId].push({
                      id: orderSnapshot.id,
                      storeId: storeId,
                      data: orderSnapshot.data()
                    });
                  });
                  renderRevenue();
                }, function (error) {
                  console.error("Không tải được đơn hàng để tính doanh thu:", error);
                  orderLoadErrors[storeId] = true;
                  renderRevenue();
                });
            });

            Object.keys(orderUnsubscribers).forEach(function (storeId) {
              if (activeStoreIds.indexOf(storeId) !== -1) return;
              orderUnsubscribers[storeId]();
              delete orderUnsubscribers[storeId];
              delete ordersByStore[storeId];
              delete storeNamesById[storeId];
              delete orderLoadErrors[storeId];
            });
            renderRevenue();
          }, function (error) {
            console.error("Không tải được danh sách cửa hàng:", error);
            revenueStatus.textContent = "Không tải được cửa hàng. Hãy kiểm tra quyền truy cập Firestore.";
            renderRevenueEmpty("Không thể tải dữ liệu doanh thu.");
          });
      }

      // Hàm renderRevenue: Tính và hiển thị dữ liệu doanh thu.

      function renderRevenue() {
        if (Object.keys(orderLoadErrors).length > 0) {
          revenueTotal.textContent = "—";
          paidOrderCount.textContent = "—";
          averageOrderValue.textContent = "—";
          revenueStatus.textContent = "Không tải được đơn hàng của một hoặc nhiều cửa hàng. Hãy kiểm tra quyền truy cập Firestore.";
          renderRevenueEmpty("Không thể tải dữ liệu doanh thu.");
          return;
        }

        const orders = [];
        Object.keys(ordersByStore).forEach(function (storeId) {
          orders.push.apply(orders, ordersByStore[storeId]);
        });
        const now = new Date();
        const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const periodDays = revenuePeriod.value === "all" ? null : Number(revenuePeriod.value);
        const startDate = periodDays ? new Date(today) : null;
        if (startDate) startDate.setDate(startDate.getDate() - periodDays + 1);

        const paidOrders = orders.filter(function (order) {
          if (order.data.paymentStatus !== "paid") return false;
          if (!startDate) return true;
          const date = orderDate(order.data.createdAt);
          return date && date >= startDate && date < nextDay(today);
        });
        paidOrders.sort(function (left, right) {
          return orderTimestampValue(right.data.createdAt) - orderTimestampValue(left.data.createdAt);
        });

        const validPaidOrders = paidOrders.filter(function (order) {
          const amount = Number(order.data.total);
          return Number.isFinite(amount) && amount >= 0;
        });
        const total = validPaidOrders.reduce(function (sum, order) {
          const amount = Number(order.data.total);
          return sum + amount;
        }, 0);
        revenueTotal.textContent = formatCurrency(total) + " đ";
        paidOrderCount.textContent = paidOrders.length.toLocaleString("vi-VN");
        averageOrderValue.textContent = (validPaidOrders.length ? formatCurrency(total / validPaidOrders.length) : "0") + " đ";
        const periodLabel = periodDays ? periodDays + " ngày qua" : "toàn bộ thời gian";
        document.getElementById("revenuePeriodNote").textContent = "Trong " + periodLabel;
        document.getElementById("revenueChartNote").textContent = periodDays
          ? "Trong " + periodLabel + "."
          : "30 ngày gần nhất; tổng doanh thu phía trên tính toàn bộ thời gian.";
        revenueStatus.textContent = validPaidOrders.length !== paidOrders.length
          ? "Có đơn đã thanh toán với tổng tiền không hợp lệ; các đơn này không được tính vào tổng doanh thu."
          : "";

        renderRevenueChart(paidOrders, periodDays || 30, today);
        renderOrdersTable(paidOrders);
      }

      // Hàm renderRevenueChart: Vẽ biểu đồ cột doanh thu theo khoảng thời gian.

      function renderRevenueChart(orders, daysCount, today) {
        revenueChart.replaceChildren();
        const days = [];
        const firstDate = new Date(today);
        firstDate.setDate(firstDate.getDate() - daysCount + 1);
        for (let offset = 0; offset < daysCount; offset += 1) {
          const date = new Date(firstDate);
          date.setDate(firstDate.getDate() + offset);
          days.push({ date: date, total: 0 });
        }

        orders.forEach(function (order) {
          const date = orderDate(order.data.createdAt);
          const amount = Number(order.data.total);
          if (!date || !Number.isFinite(amount) || amount < 0) return;
          const day = days.find(function (item) {
            return item.date.getFullYear() === date.getFullYear() &&
              item.date.getMonth() === date.getMonth() &&
              item.date.getDate() === date.getDate();
          });
          if (day) day.total += amount;
        });

        if (!days.some(function (day) { return day.total > 0; })) {
          const empty = document.createElement("div");
          empty.className = "chart-empty";
          const title = document.createElement("strong");
          title.textContent = "Chưa có doanh thu";
          const message = document.createElement("span");
          message.textContent = "Đơn đã thanh toán sẽ được tổng hợp tại đây.";
          empty.append(title, message);
          revenueChart.append(empty);
          return;
        }

        const bars = document.createElement("div");
        bars.className = "revenue-chart";
        bars.setAttribute("role", "list");
        bars.setAttribute("aria-label", "Doanh thu từng ngày");
        const maxTotal = Math.max.apply(null, days.map(function (day) { return day.total; }));
        days.forEach(function (day) {
          const column = document.createElement("div");
          column.className = "revenue-day";
          column.setAttribute("role", "listitem");
          column.setAttribute("aria-label", formatShortDate(day.date) + ": " + formatCurrency(day.total) + " đ");
          const barArea = document.createElement("div");
          barArea.className = "revenue-bar-area";
          const bar = document.createElement("span");
          bar.className = "revenue-day-bar" + (day.total === 0 ? " is-empty" : "");
          bar.style.height = day.total === 0 ? "0%" : Math.max(6, day.total / maxTotal * 100) + "%";
          bar.title = formatCurrency(day.total) + " đ";
          barArea.append(bar);
          const label = document.createElement("small");
          label.textContent = new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit" }).format(day.date);
          column.append(barArea, label);
          bars.append(column);
        });
        revenueChart.append(bars);
      }

      // Hàm renderOrdersTable: Hiển thị bảng chi tiết các đơn hàng.

      function renderOrdersTable(orders) {
        revenueOrdersBody.replaceChildren();
        if (orders.length === 0) {
          const row = document.createElement("tr");
          const cell = document.createElement("td");
          cell.colSpan = 5;
          cell.className = "revenue-empty";
          cell.textContent = "Chưa có đơn hàng đã thanh toán trong khoảng thời gian này.";
          row.append(cell);
          revenueOrdersBody.append(row);
          return;
        }

        orders.forEach(function (order) {
          const row = document.createElement("tr");
          appendCell(row, order.data.orderCode || order.id);
          appendCell(row, storeNamesById[order.storeId] || "Cửa hàng");
          appendCell(row, formatOrderDate(order.data.createdAt));
          appendCell(row, paymentMethodLabel(order.data.paymentMethod));
          const amount = Number(order.data.total);
          appendCell(row, Number.isFinite(amount) && amount >= 0 ? formatCurrency(amount) + " đ" : "—");
          revenueOrdersBody.append(row);
        });
      }

      // Hàm appendCell: Thêm một ô dữ liệu vào hàng bảng.

      function appendCell(row, text) {
        const cell = document.createElement("td");
        cell.textContent = text;
        row.append(cell);
      }

      // Hàm renderRevenueEmpty: Hiển thị thông báo khi báo cáo không có dữ liệu.

      function renderRevenueEmpty(message) {
        revenueChart.replaceChildren();
        const empty = document.createElement("div");
        empty.className = "chart-empty";
        const title = document.createElement("strong");
        title.textContent = message;
        empty.append(title);
        revenueChart.append(empty);
        revenueOrdersBody.replaceChildren();
        const row = document.createElement("tr");
        const cell = document.createElement("td");
        cell.colSpan = 5;
        cell.className = "revenue-empty";
        cell.textContent = message;
        row.append(cell);
        revenueOrdersBody.append(row);
      }

      // Hàm orderDate: Chuyển timestamp đơn hàng thành đối tượng ngày.

      function orderDate(timestamp) {
        if (timestamp && typeof timestamp.toDate === "function") return timestamp.toDate();
        return timestamp instanceof Date ? timestamp : null;
      }

      // Hàm orderTimestampValue: Lấy mili giây thời gian của đơn hàng.

      function orderTimestampValue(timestamp) {
        const date = orderDate(timestamp);
        return date ? date.getTime() : 0;
      }

      // Hàm nextDay: Tính ngày kế tiếp của một đối tượng ngày.

      function nextDay(date) {
        const next = new Date(date);
        next.setDate(next.getDate() + 1);
        return next;
      }

      // Hàm formatOrderDate: Định dạng ngày của đơn hàng.

      function formatOrderDate(timestamp) {
        const date = orderDate(timestamp);
        return date ? new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short" }).format(date) : "—";
      }

      // Hàm formatShortDate: Định dạng ngày ngắn để dùng trên trục biểu đồ.

      function formatShortDate(date) {
        return new Intl.DateTimeFormat("vi-VN", { day: "numeric", month: "long" }).format(date);
      }

      // Hàm formatCurrency: Định dạng số thành chuỗi tiền tệ Việt Nam.

      function formatCurrency(amount) {
        return currencyFormat.format(amount);
      }

      // Hàm paymentMethodLabel: Chuyển mã phương thức thanh toán thành nhãn dễ đọc.

      function paymentMethodLabel(method) {
        const labels = {
          cash: "Tiền mặt",
          bank_transfer: "Chuyển khoản",
          card: "Thẻ",
          e_wallet: "Ví điện tử"
        };
        return labels[method] || method || "—";
      }

      document.getElementById("signOutButton").addEventListener("click", function () {
        firebase.auth().signOut().then(function () {
          window.location.replace("login.html");
        }).catch(function (error) {
          console.error("Không thể đăng xuất:", error);
          revenueStatus.textContent = "Không thể đăng xuất. Vui lòng thử lại.";
        });
      });
