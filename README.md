# 遊戲刷新備忘錄

記錄遊戲名稱、每日刷新時間與備註。頁首列出清單中每款遊戲的倒數，按最近刷新排序。每天以台灣時間（UTC+8）計算。Google 帳戶的清單可以跨裝置同步。

- [開啟 GitHub Pages 網頁](https://lazying1111.github.io/game-reset-memo/)
- [開啟這份作業的 Firebase 專案](https://console.firebase.google.com/project/game-reset-memo-lazying1111/overview)

## 本機試用

在這個資料夾啟動靜態 HTTP 伺服器並開啟網頁。例如已安裝 Python 時可執行 `python -m http.server 8000`，再開啟 `http://localhost:8000/`。啟用 Firebase 前，資料會保存在目前的瀏覽器。

## 維護 Firebase

1. 在 [Firebase Console](https://console.firebase.google.com/) 建立或選取專案，註冊一個網頁應用程式。把網頁應用程式的 SDK 設定物件填入 `firebase-config.js`，取代 `null`。
2. 在 Authentication 啟用 Google 和 Anonymous（匿名登入），把 GitHub Pages 的主機名稱加進 Authorized domains，並建立預設的 Cloud Firestore 資料庫。
3. 把 `firestore.rules` 的內容貼到 Cloud Firestore 的 Rules 頁籤並發布。也可以用已登入的 Firebase CLI 執行 `npx -y firebase-tools@latest deploy --only auth,firestore:rules --project 專案ID`。若使用既有資料庫，請保留其他功能的規則，並合併本專案的規則。
4. 開啟網頁，等右上角顯示「Firebase 已連線」，新增一筆測試備忘錄並重新整理，確認它仍在清單中。

訪客可透過「開啟訪客清單」取回這個瀏覽器原有的匿名備忘錄。訪客和 Google 帳戶各有自己的清單。每個身分只能存取自己的資料。

## Project A 展示與測試

1. 從正式網址點「使用 Google 登入」。分別測試取消登入，以及成功登入後顯示帳戶名稱和頭像、重新整理後維持登入、登出後清除畫面上的個人資料。
2. 新增一筆遊戲備忘錄，重新整理後確認仍在，再測編輯和刪除。若有另一台裝置，用同一帳戶確認清單能同步。
3. 加入「每日簽到」「打副本」「刷材料」等備註，按「產生我的任務順序」，檢查分類與刷新順序。訪客也能用「試用範例」展示此功能。
4. 請同學用手機開啟正式網址，記錄一個順利完成的操作和一個可以改進的地方，連同網址填入課程繳交表單。

AI 小幫手在桌面版固定於主內容右側，手機版可用「前往 AI 小助理」快速跳轉。它採用在瀏覽器執行的樸素貝氏文字模型，以範例備註訓練並分類，保持 Firebase Spark 方案。這個版本使用本機模型，與講義示範的 Gemini 雲端 AI API 架構有差異。

## LINE 登入設定

1. 在 [LINE Developers Console](https://developers.line.biz/console/) 開啟自己的 LINE Login channel，到 LIFF 頁籤新增 Web App。
2. Endpoint URL 填寫 `https://lazying1111.github.io/game-reset-memo/`，尺寸選 Full，Scopes 勾選 `profile`。若控制台要求隱私政策網址，可填 `https://lazying1111.github.io/game-reset-memo/privacy.html`。
3. 把公開的 LIFF ID 填到 `line-config.js` 並發布。完成後從正式網頁與 LINE 的 LIFF 網址各測一次。LINE 登入顯示名稱和頭像，Google 登入用於 Firebase 跨裝置同步。

## 遊戲版本查詢

版本區會列出目前清單的所有遊戲，並顯示版本名稱與倒數。原神、崩壞：星穹鐵道、絕區零的官方公告會依遊戲名稱自動比對。若查無版本名稱或結束時間，可按「補填版本」並以台灣時間儲存。若官方已公布下一版維護時間，頁面會標為「下版維護開始」。每日刷新時間使用 24 小時制，例如 `23:00`。

GitHub Actions 每六小時查核公告，網頁優先讀取儲存庫的最新資料。開發者可以在 GitHub Actions 手動執行「Refresh game version dates」，也可在本機執行 `node scripts/refresh-versions.mjs`。修改前端程式後仍照下方方式透過 GitHub Pages 發布。

## 發布到 GitHub Pages

把專案檔案推送到 GitHub。在儲存庫的 Settings → Pages 選擇 Deploy from a branch，接著選取 `main` 和 `/(root)` 並儲存。發布網址會顯示在同一頁。
