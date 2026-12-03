# 02 — Inkling-2-Mini (Abliterated / 去審查版)

| 項目 | 實測記錄 |
| :--- | :--- |
| **測試日期** | 2026-12-03 |
| **模型檔案** | `Inkling-2-Mini-abliterated-Mix-16G.gguf`（14.64 GB） |
| **類型** | 去審查版（Abliterated / Uncensored） |
| **推論引擎** | Strata (`strata-inkling` 0.1.72, `--context 65536`) |
| **執行硬體** | Ubuntu 24.04, RTX 3060 Ti (8GB VRAM) + 62GB RAM |
| **開發 Agent** | `Pi` (`@mariozechner/pi-coding-agent` 0.73.1) |
| **產出檔案** | `index.html` (4.2 KB)、`style.css` (5.4 KB)、`game.js` (38.7 KB)，總計 48.3 KB |
| **語法驗證** | `node --check game.js` ➔ **0 錯誤通過** |
| **對比 01 實玩體感** | **2.5D 立體感明顯更優、難度曲線與策略思考更好**（但比 01 更精簡）；小缺點是需手動按下一關（01 自動接續），各有千秋 |
