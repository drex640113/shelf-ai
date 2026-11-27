# Shelf AI 盤點 — 獨立網站版

## 部署（Vercel）
1. 整個資料夾部署到 Vercel（靜態網站 + api/analyze.js 無伺服器函式，不需 build）
2. 在 Vercel 專案 Settings → Environment Variables 設定：
   - ANTHROPIC_API_KEY：Claude API 金鑰（必填）
   - ACCESS_CODE：店家代碼，例如 1234（選填，多組用逗號分隔）
   - DAILY_LIMIT：每個 IP 每天分析次數，預設 150（選填）
3. 重新部署一次讓環境變數生效
