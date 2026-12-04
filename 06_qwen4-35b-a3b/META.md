# 06 — Qwen4-35B-A3B (UD-Q4_K_XL · 35B MoE)

| 項目 | 實測記錄 |
| :--- | :--- |
| **測試日期** | 2026-12-04 |
| **模型檔案** | `unsloth/Qwen4-35B-A3B-GGUF` (`UD-Q4_K_XL`, 36.2 GB, 2 分片) |
| **類型** | 最新 Qwen4 世代 35B MoE（每次啟動 3B，原生思考模式 `high`） |
| **推論引擎** | `llama.cpp` (`llama-server` 1.1.0-dev, 64K Context, `-ot '.ffn_.*_exps.=CPU'`) |
| **執行硬體** | RTX 3060 Ti (8GB VRAM) + 62GB RAM（~24.6 tok/s） |
| **開發 Agent** | `Pi` (`@mariozechner/pi-coding-agent` 0.73.1, thinking=`high`) |
| **完成耗時** | 約 13 分鐘 |
| **產出檔案** | `index.html` (2.6 KB)、`style.css` (4.4 KB)、`game.js` (40.8 KB)，總計 47.9 KB |
| **語法驗證** | `node --check game.js` ➔ **0 錯誤通過** |
| **實玩評語** | 雖仍略遜 180B 級模型（04 / 05），但**整體表現微幅勝過 02 去審版 Inkling-2-Mini**，在單張 8GB 顯卡上以純開源 `llama-server` 表現極為驚豔（小缺點是 4 種防禦塔外觀較相似） |
