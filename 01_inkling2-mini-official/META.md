# 01 — Inkling-2-Mini (Official / 原廠版)

| 項目 | 實測記錄 |
| :--- | :--- |
| **測試日期** | 2026-12-03 |
| **模型檔案** | `Inkling-2-Mini-UD-Q4_K_M.gguf`（15.47 GB） |
| **類型** | 原廠對齊版（Standard / Non-Abliterated） |
| **推論引擎** | Strata (`strata-inkling` 0.1.72, `--context 65536`) |
| **執行硬體** | Ubuntu 24.04, RTX 3060 Ti (8GB VRAM) + 62GB RAM（~18.5 tok/s） |
| **開發 Agent** | `Pi` (`@mariozechner/pi-coding-agent` 0.73.1, thinking=`medium`) |
| **產出檔案** | `index.html` (4.2 KB)、`style.css` (10.7 KB)、`game.js` (47.8 KB) |
| **語法驗證** | `node --check game.js` ➔ **0 錯誤通過** |
| **初玩體感** | 完整可玩、細節豐富、互動與手感佳（自我檢查極度仔細） |
