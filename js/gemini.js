// Mục đích file: Gửi câu hỏi đến API Gemini và nhận văn bản phản hồi để hiển thị.

import { getApp, getApps, initializeApp } from "firebase/app";
import { initializeAppCheck, ReCaptchaV3Provider } from "firebase/app-check";
import { getAI, getGenerativeModel, GoogleAIBackend } from "firebase/ai";

import { initializeAppCheck, ReCaptchaEnterpriseProvider } from "firebase/app-check";

const isLocal = ["localhost", "127.0.0.1"].includes(window.location.hostname);
if (isLocal) self.FIREBASE_APPCHECK_DEBUG_TOKEN = true;

initializeAppCheck(firebaseApp, {
  provider: new ReCaptchaEnterpriseProvider("DÁN_SITE_KEY_VÀO_ĐÂY"),
  isTokenAutoRefreshEnabled: true,
});

const firebaseConfig = {
  apiKey: "AIzaSyAXHRrolJt_9c498867NYDtN3KDxU6IrVM",
  authDomain: "minibiz-aa482.firebaseapp.com",
  projectId: "minibiz-aa482",
  storageBucket: "minibiz-aa482.firebasestorage.app",
  messagingSenderId: "1052728518466",
  appId: "1:1052728518466:web:03e76e1b04e23585f84adb",
  measurementId: "G-L6W3KZSVJ3"
};

const firebaseApp = getApps().length
  ? getApp()
  : initializeApp(firebaseConfig);

if (["localhost", "127.0.0.1"].includes(window.location.hostname)) {
  self.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
  initializeAppCheck(firebaseApp, {
    provider: new ReCaptchaV3Provider("debug-token-only"),
    isTokenAutoRefreshEnabled: true,
  });
}

const ai = getAI(firebaseApp, {
  backend: new GoogleAIBackend(),
});
const model = getGenerativeModel(ai, {
  model: "gemini-4-hydrogen",
  systemInstruction:
    "Bạn là MiniBiz AI, trợ lý kinh doanh nói tiếng Việt. Hãy trả lời rõ ràng, thực tế và thân thiện. Bạn không được truy cập dữ liệu cửa hàng MiniBiz của người dùng; nếu cần số liệu, hãy yêu cầu người dùng cung cấp và không tự bịa số liệu.",
});
let chatSession = model.startChat();

// Hàm askGemini: Kiểm tra câu hỏi, gửi nội dung đến Gemini AI và trả về văn bản phản hồi.
export async function askGemini(question) {
  if (typeof question !== "string" || !question.trim()) {
    throw new TypeError("Câu hỏi không được để trống.");
  }

  const result = await chatSession.sendMessage(question);
  return result.response.text();
}

// Hàm resetGeminiChat: Tạo lại phiên chat Gemini để bắt đầu hội thoại mới.
export function resetGeminiChat() {
  chatSession = model.startChat();
}
