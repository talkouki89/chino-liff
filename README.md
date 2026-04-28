# chino-liff

`chino-liff` 是一個輕量的 LINE LIFF 訊息工具，可以在 LIFF 視窗中快速產生並送出不同類型的 LINE 訊息。

## 功能

- 送出文字訊息
- 送出圖片、影片、音訊訊息
- 送出 LINE 貼圖
- 產生貼圖預覽圖片訊息
- 使用 Messages JSON 直接送出自訂訊息
- 從遠端 URL 讀取 Messages JSON
- 掃描 QR Code 並送出掃描結果
- 取得 LIFF access token
- 支援 LINE 分享選擇器
- 支援網址參數預填欄位

## 使用方式

直接開啟 `index.html` 或部署到 GitHub Pages 後使用。

常用網址參數範例：

```text
?type=text&text=Hello
?type=image&downloadUrl=https://example.com/image.jpg&previewUrl=https://example.com/preview.jpg
?type=messages&messages=[{"type":"text","text":"Hello"}]
?share=yes
?debug=yes
?liffId=你的_LIFF_ID
```

## LIFF 設定

預設 LIFF ID 已設定為：

```text
2009929108-vOiudUbo
```

如果要暫時使用其他 LIFF App，可以直接在頁面輸入 LIFF ID，或在網址後面加上：

```text
?liffId=你的_LIFF_ID
```

LINE Developers 後台的 LIFF Endpoint URL 請設定為 GitHub Pages 發佈後的網址。

```text
https://talkouki89.github.io/chino-liff/
```

如果 LINE Developers 後台仍然設定成舊網址，LINE 會依舊的 LIFF App 設定跳轉，導致初始化失敗或回到原本的 LIFF。

## 除錯模式

預設不載入 `vconsole.min.js`，讓頁面啟動更快。需要手機除錯時，在網址加上：

```text
?debug=yes
```

## 部署

此專案已包含 GitHub Pages workflow：

```text
.github/workflows/pages.yml
```

推送到 `main` 分支後，GitHub Actions 會自動部署靜態網站。

## 專案結構

```text
index.html      主頁面
styles.css      介面樣式
app.js          LIFF 與訊息產生邏輯
index.php       舊平台用的轉址入口
vconsole.min.js 手機除錯工具，僅 debug 模式載入
```
