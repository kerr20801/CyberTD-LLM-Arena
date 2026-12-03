# 03 — Qwen3-Coder-30B-A3B-Instruct (原廠版)

| 項目 | 實測記錄 |
| :--- | :--- |
| **測試日期** | 2026-12-03 |
| **模型檔案** | `Qwen3-Coder-30B-A3B-Instruct-Q4_K_M.gguf`（17.28 GB） |
| **類型** | 非思考型寫碼專精模型（Non-Reasoning Instruct） |
| **推論引擎** | `llama-server` (`-c 65536 -ngl 99 -ot '.ffn_.*_exps.=CPU'`) |
| **執行硬體** | Ubuntu 24.04, RTX 3060 Ti (8GB VRAM) + 62GB RAM |
| **開發 Agent** | `Pi` (`@mariozechner/pi-coding-agent` 0.73.1) |
| **完成耗時** | **約 7 分鐘**（速度極快） |
| **產出檔案** | `index.html` (3.0 KB)、`style.css` (5.1 KB)、`game.js` (29.2 KB)，總計 37.3 KB |
| **語法驗證** | `node --check game.js` ➔ **0 錯誤通過** |
| **對比實玩體感** | **速度最快、語法沒錯，但畫面質感、2.5D 立體度與遊戲性遠不如 Inkling-2-Mini（01 / 02）**——印證「無思考鏈的純寫碼模型適合精準改既有程式碼（`$code-surgery`），不適合從零創作完整遊戲」 |
