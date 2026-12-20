# 08 — Devstral-Small-2-24B (UD-IQ3_XXS · 24B Dense)

| 項目 | 實測記錄 |
| :--- | :--- |
| **測試日期** | 2026-12-20 |
| **模型檔案** | `unsloth/Devstral-Small-2-24B-Instruct-2512-GGUF` (`UD-IQ3_XXS`, 8.76 GB) |
| **類型** | 法國 Mistral 軟體工程特化 24B Dense（Apache 2.0，無長思考鏈） |
| **推論引擎** | `llama.cpp` (`llama-server` build 12977, 32K Context, `-ngl 99`, `q8_0` KV) |
| **執行硬體** | RTX 4070 (12GB VRAM，全顯存滿速運行) |
| **開發 Agent** | `Pi` (`@mariozechner/pi-coding-agent`) |
| **產出檔案** | `index.html` (1.9 KB)、`style.css` (2.3 KB)、`game.js` (26.9 KB)，總計 31.1 KB |
| **語法驗證** | `node --check game.js` ➔ **0 錯誤通過** |
| **實玩評語** | ❌ **完全沒法玩**——再次印證「SWE / DevOps 工程能力強（寫 K8s / YAML / 後端修 Bug 不廢話又準），並不代表適合從零創作互動遊戲！」 |
