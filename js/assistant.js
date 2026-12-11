// Mục đích file: Điều khiển giao diện và luồng hội thoại của chatbot.

import { askGemini, resetGeminiChat } from "./gemini.js";

const chatForm = document.getElementById("chatForm");
const chatInput = document.getElementById("chatInput");
const chatMessages = document.getElementById("chatMessages");
const welcomeState = document.getElementById("welcomeState");
const chatPending = document.getElementById("chatPending");
const sendButton = document.getElementById("sendButton");
const clearChatButton = document.getElementById("clearChatButton");
const characterCount = document.getElementById("characterCount");
const assistantStatus = document.getElementById("assistantStatus");
const signOutButton = document.getElementById("signOutButton");
let isAuthenticated = false;
let isSending = false;
let unsubscribeBalance = null;

// Hàm showStatus: Hiển thị thông báo trạng thái hoặc thay đổi thời gian chờ gửi tin nhắn.

function showStatus(message, isError) {
  assistantStatus.textContent = message;
  assistantStatus.classList.toggle("is-error", Boolean(isError));
}

// Hàm updateComposer: Bật hoặc tắt nút gửi dựa trên nội dung ô nhập.

function updateComposer() {
  sendButton.disabled = isSending || !isAuthenticated || !chatInput.value.trim();
  clearChatButton.disabled = isSending;
  document.querySelectorAll(".assistant-prompt").forEach(function (button) {
    button.disabled = isSending || !isAuthenticated;
  });
}

// Hàm scrollToLatestMessage: Cuộn khu vực hội thoại xuống tin nhắn mới nhất.

function scrollToLatestMessage() {
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

// Hàm addMessage: Thêm một tin nhắn người dùng hoặc trợ lý vào giao diện.

function addMessage(role, text, isError) {
  welcomeState.hidden = true;

  const message = document.createElement("article");
  message.className = "chat-message" + (role === "user" ? " is-user" : "");
  if (isError) message.classList.add("is-error");

  const avatar = document.createElement("span");
  avatar.className = "chat-message-avatar";
  avatar.setAttribute("aria-hidden", "true");
  avatar.textContent = role === "user" ? "B" : "M";

  const body = document.createElement("div");
  body.className = "chat-message-body";

  const author = document.createElement("span");
  author.className = "chat-message-author";
  author.textContent = role === "user" ? "Bạn" : "MiniBiz AI";

  const content = document.createElement("p");
  content.className = "chat-message-text";
  content.textContent = text;

  body.append(author, content);
  message.append(avatar, body);
  chatMessages.append(message);
  scrollToLatestMessage();
  return message;
}

// Hàm getErrorMessage: Chuyển mã lỗi Firebase hoặc lỗi API thành thông báo thân thiện.

function getErrorMessage(error) {
  const code = String(error && error.code || "").toLowerCase();
  const message = String(error && error.message || "").toLowerCase();

  if (code.includes("resource-exhausted") || message.includes("quota")) {
    return "Đã vượt giới hạn sử dụng Gemini. Vui lòng thử lại sau.";
  }
  if (code.includes("api-key") || code.includes("permission-denied")) {
    return "Firebase AI chưa được cấp quyền hoặc chưa được cấu hình. Hãy kiểm tra cấu hình dự án.";
  }
  if (message.includes("access_denied") || message.includes("permission denied on the service")) {
    return "Firebase từ chối yêu cầu Gemini. Hãy đăng ký App Check debug token trong Firebase Console và kiểm tra Firebase AI Logic API được bật, API key cho phép dịch vụ này.";
  }
  if (message.includes("network") || message.includes("fetch")) {
    return "Không thể kết nối tới Gemini. Hãy kiểm tra mạng rồi thử lại.";
  }
  return "Gemini chưa thể trả lời lúc này. Hãy thử lại sau ít phút.";
}

// Hàm sendMessage: Thực hiện tác vụ sendMessage trong luồng xử lý của trang.

async function sendMessage(question) {
  const trimmedQuestion = question.trim();
  if (!trimmedQuestion || isSending || !isAuthenticated) return;

  isSending = true;
  welcomeState.hidden = true;
  showStatus("Gemini đang phản hồi. Vui lòng đợi...", false);
  addMessage("user", trimmedQuestion);
  chatPending.hidden = false;
  chatMessages.append(chatPending);
  updateComposer();
  scrollToLatestMessage();

  try {
    const answer = await askGemini(trimmedQuestion);
    if (!answer.trim()) {
      throw new Error("Gemini không trả về nội dung.");
    }
    addMessage("assistant", answer);
    showStatus("AI có thể trả lời chưa chính xác. Không chia sẻ thông tin nhạy cảm trong cuộc trò chuyện.", false);
  } catch (error) {
    console.error("Không thể gửi câu hỏi tới Gemini:", error);
    const errorMessage = getErrorMessage(error);
    addMessage("assistant", errorMessage, true);
    showStatus(errorMessage, true);
    if (!chatInput.value.trim()) {
      chatInput.value = trimmedQuestion;
      resizeInput();
    }
  } finally {
    chatPending.hidden = true;
    isSending = false;
    updateComposer();
    chatInput.focus();
    scrollToLatestMessage();
  }
}

// Hàm resizeInput: Tự điều chỉnh chiều cao ô nhập theo nội dung.

function resizeInput() {
  chatInput.style.height = "auto";
  chatInput.style.height = Math.min(chatInput.scrollHeight, 150) + "px";
  chatInput.style.overflowY = chatInput.scrollHeight > 150 ? "auto" : "hidden";
  characterCount.textContent = chatInput.value.length + "/2000";
  updateComposer();
}

chatForm.addEventListener("submit", function (event) {
  event.preventDefault();
  const question = chatInput.value;
  if (!question.trim()) return;
  chatInput.value = "";
  resizeInput();
  sendMessage(question);
});

chatInput.addEventListener("input", resizeInput);
chatInput.addEventListener("keydown", function (event) {
  if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    if (!sendButton.disabled) chatForm.requestSubmit();
  }
});

document.querySelectorAll(".assistant-prompt").forEach(function (button) {
  button.addEventListener("click", function () {
    const question = button.dataset.prompt || "";
    if (question && !isSending) sendMessage(question);
  });
});

clearChatButton.addEventListener("click", function () {
  if (isSending) return;
  try {
    resetGeminiChat();
    chatMessages.querySelectorAll(".chat-message").forEach(function (message) {
      message.remove();
    });
    chatPending.hidden = true;
    welcomeState.hidden = false;
    chatInput.value = "";
    resizeInput();
    showStatus("AI có thể trả lời chưa chính xác. Không chia sẻ thông tin nhạy cảm trong cuộc trò chuyện.", false);
    chatInput.focus();
  } catch (error) {
    console.error("Không thể làm mới cuộc trò chuyện:", error);
    showStatus("Không thể làm mới cuộc trò chuyện. Vui lòng tải lại trang.", true);
  }
});

signOutButton.addEventListener("click", function () {
  if (typeof firebase === "undefined" || !firebase.auth) {
    showStatus("Không thể kết nối Firebase để đăng xuất.", true);
    return;
  }

  signOutButton.disabled = true;
  firebase.auth().signOut()
    .then(function () {
      window.location.replace("login.html");
    })
    .catch(function (error) {
      console.error("Không thể đăng xuất:", error);
      showStatus("Không thể đăng xuất. Vui lòng thử lại.", true);
      signOutButton.disabled = false;
    });
});

if (typeof firebase === "undefined" || !firebase.auth || !firebase.firestore) {
  showStatus("Chưa kết nối được Firebase. Vui lòng tải lại trang.", true);
  signOutButton.disabled = true;
  updateComposer();
} else {
  firebase.auth().onAuthStateChanged(function (user) {
    if (!user) {
      window.location.replace("login.html");
      return;
    }

    isAuthenticated = true;
    const displayName = user.displayName || (user.email && user.email.split("@")[0]) || "Bạn";
    const initial = displayName.trim().charAt(0).toUpperCase() || "B";
    document.getElementById("greetingName").textContent = displayName;
    document.getElementById("topName").textContent = displayName;
    document.getElementById("sidebarName").textContent = displayName;
    document.getElementById("topAvatar").textContent = initial;
    document.getElementById("sidebarAvatar").textContent = initial;
    document.getElementById("userEmail").textContent = user.email || "";
    updateComposer();

    if (unsubscribeBalance) unsubscribeBalance();
    unsubscribeBalance = firebase.firestore().collection("users").doc(user.uid)
      .onSnapshot(function (snapshot) {
        const balance = snapshot.exists ? Number(snapshot.data().balance || 0) : 0;
        document.getElementById("topbarBalance").textContent = Number.isFinite(balance)
          ? new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 }).format(balance) + " đ"
          : "Không hợp lệ";
      }, function (error) {
        console.error("Không tải được số dư tài khoản:", error);
        document.getElementById("topbarBalance").textContent = "Không tải được";
      });
  }, function (error) {
    console.error("Không xác thực được tài khoản:", error);
    showStatus("Không thể xác thực tài khoản. Vui lòng tải lại trang.", true);
    updateComposer();
  });
}

window.addEventListener("pagehide", function () {
  if (unsubscribeBalance) unsubscribeBalance();
});

resizeInput();
