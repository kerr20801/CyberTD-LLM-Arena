# 05 — Qwen3.8-Flash-Next (DGX Spark GB10 雙節點 · vLLM)

| 項目 | 實測記錄 |
| :--- | :--- |
| **測試日期** | 2026-12-04 |
| **模型名稱** | `qwen3.8-flash-next`（DGX Spark GB10 雙節點） |
| **推論引擎** | `vLLM`（`--tensor-parallel-size 2 --nnodes 2`，`131,072` Context，預設 `enable_thinking: false`） |
| **實測速度** | ~11.2 tok/s（受限跨節點 TP=2 同步與未開 MTP） |
| **開發 Agent** | `Pi` (`@mariozechner/pi-coding-agent` 0.73.1) |
| **產出檔案** | `index.html` (4.2 KB)、`style.css` (6.5 KB)、`game.js` (50.3 KB)，總計 60.9 KB |
| **語法驗證** | `node --check game.js` ➔ **0 錯誤通過** |
| **實玩評語** | **地圖較精巧但畫面細節最細膩、整體表現極佳**，展現高精密度模型在空間繪圖上的明顯優勢 |
