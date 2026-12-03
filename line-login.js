import { liffId } from "./line-config.js";

const sdkUrl = "https://static.line-scdn.net/liff/edge/2/sdk.js";

function loadSdk() {
  if (window.liff) return Promise.resolve(window.liff);
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = sdkUrl;
    script.onload = () => window.liff ? resolve(window.liff) : reject(new Error("LINE SDK unavailable"));
    script.onerror = reject;
    document.head.append(script);
  });
}

export async function startLineLogin() {
  const login = document.getElementById("line-in");
  const logout = document.getElementById("line-out");
  const status = document.getElementById("line-status");
  const name = document.getElementById("line-name");
  const photo = document.getElementById("line-photo");
  if (!/^\d+-[A-Za-z0-9]+$/.test(liffId)) {
    status.textContent = "LINE 登入待設定 LIFF ID。";
    return;
  }

  try {
    const callbackError = new URL(window.location.href).searchParams.get("error");
    const liff = await loadSdk();
    await liff.init({ liffId });
    const inLiffBrowser = liff.isInClient();

    async function renderProfile() {
      const loggedIn = liff.isLoggedIn();
      login.hidden = loggedIn || inLiffBrowser;
      login.disabled = false;
      logout.hidden = !loggedIn;
      logout.textContent = inLiffBrowser ? "關閉 LINE 視窗" : "登出 LINE";
      name.hidden = true;
      name.textContent = "";
      photo.hidden = true;
      photo.removeAttribute("src");
      status.textContent = loggedIn
        ? "LINE 已登入。備忘錄可用 Google 或訪客清單開啟。"
        : callbackError ? "LINE 登入未完成，可以再試一次。" : "使用 LINE 登入以顯示名稱和頭像。";
      if (!loggedIn) return;

      try {
        const profile = await liff.getProfile();
        name.hidden = false;
        name.textContent = profile.displayName;
        if (profile.pictureUrl?.startsWith("https://")) {
          photo.src = profile.pictureUrl;
          photo.hidden = false;
        }
      } catch {
        status.textContent = "已登入 LINE，但暫時讀不到個人資料。請重新開啟網頁再試。";
      }
    }

    login.addEventListener("click", () => {
      login.disabled = true;
      try {
        liff.login({ redirectUri: new URL("./", window.location.href).href });
      } catch {
        login.disabled = false;
        status.textContent = "無法開啟 LINE 登入。請稍後再試。";
      }
    });
    logout.addEventListener("click", () => {
      try {
        if (inLiffBrowser) liff.closeWindow();
        else {
          liff.logout();
          renderProfile();
          status.textContent = "已登出 LINE。";
        }
      } catch {
        status.textContent = "無法結束此 LINE 工作階段。請重新開啟網頁再試。";
      }
    });
    await renderProfile();
  } catch {
    status.textContent = "LINE 登入目前無法連線。請重新整理，或從 LIFF 網址開啟。";
  }
}
