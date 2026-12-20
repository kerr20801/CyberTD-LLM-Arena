# 09 — Qwen4-35B-A3B (Strata Balanced + PLE-Q8_0 + MTP)

| 項目 | 實測記錄 |
| :--- | :--- |
| **測試日期** | 2026-12-20 |
| **模型檔案** | `Qwen4-35B-A3B-Balanced.strata` (21.08 GB) + `PLE-Q8_0.gguf` (20.27 GB) + `MTP.strata` (0.35 GB) + `Vision.strata` (0.83 GB) |
| **類型** | Qwen4 35B MoE（3B Active · Strata 原生引擎 + Q8 高精度 PLE + MTP 加速） |
| **推論引擎** | `Strata CLI` (Port 8080, Balanced 模式) |
| **執行硬體** | RTX 4070 (12GB VRAM) + 64GB RAM |
| **開發 Agent** | `Pi` (`@mariozechner/pi-coding-agent`, thinking=`high`) |
| **產出檔案** | `index.html` (3.4 KB)、`style.css` (5.8 KB)、`game.js` (45.4 KB)，總計 54.6 KB |
| **語法驗證** | `node --check game.js` ➔ **0 錯誤通過** |
| **實玩評語** | ✨ **整體效果與玩法都很不錯！** 特別是**防禦塔射程範圍掃描視覺表現最佳**，Strata Balanced + PLE-Q8_0 + MTP 在 12G+64G 上的綜合體驗非常紮實。 |
