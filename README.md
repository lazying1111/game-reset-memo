# 遊戲刷新備忘錄

記錄遊戲名稱、每日刷新時間與備註，並查看下一次刷新的倒數。每天以台灣時間（UTC+8）計算。

- [開啟 GitHub Pages 網頁](https://lazying1111.github.io/game-reset-memo/)
- [開啟這份作業的 Firebase 專案](https://console.firebase.google.com/project/game-reset-memo-lazying1111/overview)

## 本機試用

在這個資料夾啟動靜態 HTTP 伺服器並開啟網頁。例如已安裝 Python 時可執行 `python -m http.server 8000`，再開啟 `http://localhost:8000/`。啟用 Firebase 前，資料會保存在目前的瀏覽器。

## 維護 Firebase

1. 在 [Firebase Console](https://console.firebase.google.com/) 建立或選取專案，註冊一個網頁應用程式。把網頁應用程式的 SDK 設定物件填入 `firebase-config.js`，取代 `null`。
2. 在 Authentication 啟用 Anonymous（匿名登入），並建立預設的 Cloud Firestore 資料庫。
3. 把 `firestore.rules` 的內容貼到 Cloud Firestore 的 Rules 頁籤並發布。也可以用已登入的 Firebase CLI 執行 `npx -y firebase-tools@latest deploy --only auth,firestore:rules --project 專案ID`。若使用既有資料庫，請保留其他功能的規則，並合併本專案的規則。
4. 開啟網頁，等右上角顯示「Firebase 已連線」，新增一筆測試備忘錄並重新整理，確認它仍在清單中。

訪客會自動匿名登入。每位訪客只能存取自己的備忘錄。清除瀏覽器資料或換裝置會失去原本的匿名身分。切換到 Firebase 時，本機試用的資料會留在原本的瀏覽器儲存空間。

## 發布到 GitHub Pages

把專案檔案推送到 GitHub。在儲存庫的 Settings → Pages 選擇 Deploy from a branch，接著選取 `main` 和 `/(root)` 並儲存。發布網址會顯示在同一頁。
