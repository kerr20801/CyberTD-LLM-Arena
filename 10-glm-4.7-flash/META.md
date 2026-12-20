# 10 — GLM-4.7-Flash (UD-Q4_K_XL · 30B MoE)

| 項目 | 實測記錄 |
| :--- | :--- |
| **測試日期** | 2026-12-20 |
| **模型檔案** | `unsloth/GLM-4.7-Flash-GGUF` (`UD-Q4_K_XL`, 16.32 GB) |
| **類型** | 智譜 GLM-4.7-Flash 30B MoE（`deepseek2` 架構） |
| **推論引擎** | `llama.cpp` (`llama-server` 1.1.1-dev, 64K Context, `q8_0` KV) |
| **執行硬體** | RTX 4070 (12GB VRAM) + 64GB RAM |
| **開發 Agent** | `Pi` (`@mariozechner/pi-coding-agent`) |
| **產出檔案** | `index.html` (4.7 KB)、`style.css` (7.0 KB)、`game.js` (40.4 KB)，總計 52.0 KB |
| **語法驗證** | `node --check game.js` ➔ **0 錯誤通過** |
| **實玩評語** | ❌ **目前實測表現最差之一（連防禦塔都蓋不起來！）**——雖然 `game.js` 寫了 40 KB 且語法檢查 0 錯誤，但核心建塔互動直接失效，再次印證「只看語法過關與檔案大小完全不準，實際開玩才能驗出真本事」。 |
