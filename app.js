(function () {
  "use strict";

  const DEFAULT_LIFF_ID = "2009929108-vOiudUbo";
  const LIFF_ID_STORAGE_KEY = "chino-liff-id";
  const params = new URLSearchParams(window.location.search);
  const state = {
    liffId: getParam("liffId") || localStorage.getItem(LIFF_ID_STORAGE_KEY) || DEFAULT_LIFF_ID,
    ready: false,
    loggedIn: false,
    inClient: false,
    profile: null
  };

  const fieldSets = {
    text: [
      { id: "text", label: "文字內容", type: "text", placeholder: "輸入要送出的文字", required: true }
    ],
    image: mediaFields(),
    video: mediaFields(),
    audio: [
      { id: "downloadUrl", label: "檔案 URL", type: "url", placeholder: "https://example.com/audio.m4a", required: true }
    ],
    sticker: stickerFields(),
    stickerimage: [
      ...stickerFields(),
      { id: "animation", label: "使用動態貼圖圖檔", type: "checkbox" }
    ],
    messages: [
      { id: "messages", label: "Messages JSON", type: "textarea", placeholder: '[{"type":"text","text":"Hello"}]', required: true }
    ],
    messagesUrl: [
      { id: "messagesUrl", label: "Messages JSON URL", type: "url", placeholder: "https://example.com/messages.json", required: true }
    ],
    scanQr: [
      { id: "qrResult", label: "QR Code 結果", type: "text", placeholder: "掃描後會自動填入", required: true }
    ],
    liffToken: [
      { id: "liffToken", label: "LIFF token", type: "text", placeholder: "登入後自動填入", required: true }
    ],
    genToken: [
      { id: "lineAuthKey", label: "LINE Auth Key", type: "text", placeholder: "輸入 LINE Auth Key", required: true }
    ]
  };

  document.addEventListener("DOMContentLoaded", boot);

  async function boot() {
    bindEvents();
    hydrateFromQuery();
    renderFields(getType());
    await loadDebugConsole();
    await initLiff();
  }

  function bindEvents() {
    byId("liffIdInput").addEventListener("change", applyLiffIdFromInput);
    byId("type").addEventListener("change", (event) => {
      renderFields(event.target.value);
      clearFeedback();
    });
    byId("primaryAction").addEventListener("click", handlePrimaryAction);
    byId("secondaryAction").addEventListener("click", logoutLiff);
  }

  function hydrateFromQuery() {
    if (state.liffId) {
      byId("liffIdInput").value = state.liffId;
      localStorage.setItem(LIFF_ID_STORAGE_KEY, state.liffId);
    }

    const type = getParam("type");
    if (type && byId("type").querySelector(`option[value="${cssEscape(type)}"]`)) {
      byId("type").value = type;
    }
    byId("share").checked = getParam("share") === "yes";
  }

  async function loadDebugConsole() {
    if (getParam("debug") !== "yes") return;
    await new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "./vconsole.min.js";
      script.onload = resolve;
      script.onerror = reject;
      document.head.appendChild(script);
    });
    if (window.VConsole) {
      window.vConsole = new window.VConsole({
        defaultPlugins: ["system", "network", "element", "storage"],
        maxLogNumber: 500
      });
    }
  }

  async function initLiff() {
    if (!state.liffId) {
      byId("statusText").textContent = "請先填入 LINE Developers 的 LIFF ID。";
      byId("primaryAction").textContent = "套用 LIFF ID";
      showFeedback("請將 LIFF Endpoint URL 設為目前的 GitHub Pages 網址，避免 LINE 跳回舊 LIFF。");
      return;
    }

    try {
      setBusy(true, "正在連線到 LINE LIFF...");
      await liff.init({ liffId: state.liffId });
      state.ready = true;
      state.loggedIn = liff.isLoggedIn();
      state.inClient = liff.isInClient();

      if (state.loggedIn) {
        state.profile = await safeGetProfile();
      }

      updateAppState();

      if (getType() === "liffToken") {
        fillLiffToken();
      }
      if (getType() === "scanQr") {
        await scanCodeQr();
      }
      if (getParam("auto") === "yes" && getType() !== "choose") {
        await sendLiffMessage();
      }
    } catch (error) {
      console.error(error);
      state.ready = false;
      byId("primaryAction").textContent = "重新套用 LIFF ID";
      showError("LIFF 初始化失敗。請確認 LIFF ID 正確，且 LINE Developers 的 Endpoint URL 已設為這個 GitHub Pages 網址。");
    } finally {
      setBusy(false);
    }
  }

  function updateAppState() {
    const name = state.profile && state.profile.displayName;
    byId("statusText").textContent = state.loggedIn
      ? `${name || "使用者"}，選擇內容後即可送出。`
      : "尚未登入 LINE，請先登入後再送出。";

    const primary = byId("primaryAction");
    primary.textContent = state.loggedIn ? "送出訊息" : "登入 LINE";
    byId("secondaryAction").hidden = !state.loggedIn || state.inClient;
  }

  async function handlePrimaryAction() {
    if (!state.liffId || !state.ready) {
      applyLiffIdFromInput();
      return;
    }
    if (!state.ready) return;
    if (!state.loggedIn) {
      loginLiff();
      return;
    }
    await sendLiffMessage();
  }

  async function sendLiffMessage() {
    const type = getType();
    if (type === "choose") {
      showError("請先選擇訊息類型。");
      return;
    }

    try {
      setBusy(true, "正在準備訊息...");
      const messages = await buildMessages(type);
      if (!messages) return;
      await sendMessages(messages);
    } catch (error) {
      console.error(error);
      showError(error.message || "送出失敗，請檢查輸入內容。");
    } finally {
      setBusy(false);
    }
  }

  async function buildMessages(type) {
    if (type === "profile") return [buildProfileMessage()];
    if (type === "text") return [{ type: "text", text: valueOf("text") }];
    if (type === "sticker") {
      return [{ type: "sticker", packageId: valueOf("packageId"), stickerId: valueOf("stickerId") }];
    }
    if (type === "stickerimage") return [buildStickerPreviewMessage()];
    if (type === "image" || type === "video") {
      return [{ type, originalContentUrl: valueOf("downloadUrl"), previewImageUrl: valueOf("previewUrl") }];
    }
    if (type === "audio") {
      return [{ type: "audio", originalContentUrl: valueOf("downloadUrl"), duration: 60000 }];
    }
    if (type === "messages") return parseMessages(valueOf("messages"));
    if (type === "messagesUrl") {
      const response = await fetch(valueOf("messagesUrl"), { cache: "no-store" });
      if (!response.ok) throw new Error("無法讀取 Messages JSON URL。");
      return parseMessages(await response.text());
    }
    if (type === "scanQr") return [{ type: "text", text: valueOf("qrResult") }];
    if (type === "liffToken") return [{ type: "text", text: valueOf("liffToken") }];
    if (type === "genToken") {
      const response = await fetch(`generateToken.php?lineAuthKey=${encodeURIComponent(valueOf("lineAuthKey"))}`, { cache: "no-store" });
      if (!response.ok) throw new Error("產生 LINE token 失敗。");
      return [{ type: "text", text: await response.text() }];
    }
    throw new Error("尚未支援此訊息類型。");
  }

  async function sendMessages(messages) {
    if (!state.inClient) {
      throw new Error("請在 LINE App 的 LIFF 視窗中開啟，才能直接送出訊息。");
    }

    if (byId("share").checked) {
      if (!liff.isApiAvailable("shareTargetPicker")) {
        throw new Error("目前環境不支援分享選擇器。");
      }
      await liff.shareTargetPicker(messages);
      showFeedback("分享選擇器已開啟。");
      return;
    }

    await liff.sendMessages(messages);
    showFeedback("訊息已送出。");
    liff.closeWindow();
  }

  function buildProfileMessage() {
    const profile = state.profile || {};
    const pictureUrl = profile.pictureUrl || "https://i.imgur.com/ZD6XFET.png";
    const displayName = profile.displayName || "LINE 使用者";
    const statusMessage = profile.statusMessage || "透過 chino-liff 分享個人資料";

    return {
      type: "flex",
      altText: `Profile ${displayName}`,
      contents: {
        type: "bubble",
        hero: {
          type: "image",
          url: pictureUrl,
          size: "full",
          aspectRatio: "1:1",
          aspectMode: "cover",
          action: {
            type: "uri",
            uri: `line://app/${state.liffId}?auto=yes&type=image&downloadUrl=${encodeURIComponent(pictureUrl)}&previewUrl=${encodeURIComponent(pictureUrl)}`
          }
        },
        body: {
          type: "box",
          layout: "vertical",
          contents: [
            { type: "text", text: displayName, align: "center", weight: "bold", size: "xl" },
            {
              type: "box",
              layout: "vertical",
              margin: "lg",
              spacing: "sm",
              contents: [{ type: "text", text: statusMessage, wrap: true, color: "#666666", size: "sm", maxLines: 5 }]
            }
          ]
        },
        footer: {
          type: "box",
          layout: "horizontal",
          spacing: "sm",
          contents: [
            { type: "button", style: "primary", height: "sm", color: "#06c755", action: { type: "uri", label: "Open Chat", uri: "https://line.me/ti/g2/JGUODBE4RE" } },
            { type: "button", style: "primary", height: "sm", action: { type: "uri", label: "Profile", uri: `line://app/${state.liffId}?auto=yes&type=profile` } }
          ]
        }
      }
    };
  }

  function buildStickerPreviewMessage() {
    const stickerId = valueOf("stickerId");
    const packageId = valueOf("packageId");
    const fileName = byId("animation").checked ? "sticker_animation@2x.png" : "sticker@2x.png";
    const imageUrl = `https://stickershop.line-scdn.net/stickershop/v1/sticker/${stickerId}/IOS/${fileName}`;
    const displayName = state.profile && state.profile.displayName ? state.profile.displayName : "Someone";

    return {
      type: "template",
      altText: `${displayName} sent a sticker.`,
      template: {
        type: "image_carousel",
        columns: [{ imageUrl, action: { type: "uri", uri: `line://shop/sticker/detail/${packageId}` } }]
      }
    };
  }

  function renderFields(type) {
    const container = byId("dynamicFields");
    container.replaceChildren();
    const fields = fieldSets[type] || [];

    for (const field of fields) {
      const row = document.createElement("div");
      row.className = "field";

      if (field.type === "checkbox") {
        row.className = "switch-row";
        const input = inputFor(field);
        const text = document.createElement("span");
        text.textContent = field.label;
        row.append(input, text);
      } else {
        const label = document.createElement("label");
        label.htmlFor = field.id;
        label.textContent = field.label;
        row.append(label, inputFor(field));
      }

      container.appendChild(row);
    }

    hydrateFieldValues(fields);
    if (type === "scanQr") scanCodeQr();
    if (type === "liffToken" && state.ready) fillLiffToken();
  }

  function inputFor(field) {
    const input = field.type === "textarea" ? document.createElement("textarea") : document.createElement("input");
    input.id = field.id;
    input.name = field.id;
    if (field.type !== "textarea") input.type = field.type;
    if (field.placeholder) input.placeholder = field.placeholder;
    if (field.required) input.required = true;
    return input;
  }

  function hydrateFieldValues(fields) {
    for (const field of fields) {
      const value = getParam(field.id);
      const input = byId(field.id);
      if (!input) continue;
      if (field.type === "checkbox") {
        input.checked = value === "yes";
      } else if (value) {
        input.value = value;
      }
    }
  }

  async function scanCodeQr() {
    if (!state.ready) return;
    if (!state.inClient) {
      showError("QR 掃描需在 LINE App 的 LIFF 視窗中使用。");
      return;
    }
    try {
      const result = await liff.scanCode();
      byId("qrResult").value = result.value || "";
    } catch (error) {
      console.error(error);
      showError("QR 掃描失敗。");
    }
  }

  function fillLiffToken() {
    const input = byId("liffToken");
    if (!input) return;
    input.value = state.loggedIn ? liff.getAccessToken() : "請先登入 LINE";
  }

  async function safeGetProfile() {
    try {
      return await liff.getProfile();
    } catch (error) {
      console.error(error);
      return null;
    }
  }

  function loginLiff() {
    if (!state.loggedIn) liff.login();
  }

  function applyLiffIdFromInput() {
    const liffId = byId("liffIdInput").value.trim();
    if (!liffId) {
      showError("請先填入 LIFF ID。");
      return;
    }

    localStorage.setItem(LIFF_ID_STORAGE_KEY, liffId);
    const nextUrl = new URL(window.location.href);
    nextUrl.searchParams.set("liffId", liffId);
    window.location.replace(nextUrl.toString());
  }

  function logoutLiff() {
    if (!state.loggedIn) return;
    liff.logout();
    window.location.reload();
  }

  function parseMessages(source) {
    const messages = JSON.parse(source);
    if (!Array.isArray(messages)) throw new Error("Messages JSON 必須是陣列。");
    return messages;
  }

  function mediaFields() {
    return [
      { id: "downloadUrl", label: "原始內容 URL", type: "url", placeholder: "https://example.com/file", required: true },
      { id: "previewUrl", label: "預覽圖片 URL", type: "url", placeholder: "https://example.com/preview.jpg", required: true }
    ];
  }

  function stickerFields() {
    return [
      { id: "packageId", label: "Sticker Package ID", type: "text", placeholder: "例如 446", required: true },
      { id: "stickerId", label: "Sticker ID", type: "text", placeholder: "例如 1988", required: true }
    ];
  }

  function valueOf(id) {
    const element = byId(id);
    if (!element || !element.value.trim()) {
      throw new Error("請先填完必要欄位。");
    }
    return element.value.trim();
  }

  function getType() {
    return byId("type").value;
  }

  function byId(id) {
    return document.getElementById(id);
  }

  function getParam(name) {
    return params.get(name);
  }

  function setBusy(isBusy, text) {
    byId("primaryAction").disabled = isBusy;
    if (text) showFeedback(text);
  }

  function showFeedback(message) {
    const feedback = byId("feedback");
    feedback.classList.remove("error");
    feedback.textContent = message || "";
  }

  function showError(message) {
    const feedback = byId("feedback");
    feedback.classList.add("error");
    feedback.textContent = message;
  }

  function clearFeedback() {
    const feedback = byId("feedback");
    feedback.classList.remove("error");
    feedback.textContent = "";
  }

  function cssEscape(value) {
    if (window.CSS && CSS.escape) return CSS.escape(value);
    return value.replace(/"/g, '\\"');
  }
})();
