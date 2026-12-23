# CyberTD LLM Arena — 純地端 AI 模型實戰競技場

本專案使用**完全相同的 Prompt 規格書**，針對不同純地端開源模型（涵蓋「原廠對齊 vs 去審查」、「8G 顯卡 vs 12G+64G vs 128G GB10 原生 FP4」），從零實作同一款 **「2.5D 俯視角資安機房塔防（Cyber Defense TD）」** HTML5 遊戲，所有版本皆可直接在瀏覽器點開試玩與肉眼對比。

---

## 📊 模型對比總表

| 編號 | 資料夾 | 模型名稱 | 類型 | 硬體與引擎 | 產出大小 | 語法一次過關 | 狀態 |
| :---: | :--- | :--- | :--- | :--- | :---: | :---: | :---: |
| 01 | `01_inkling2-mini-official/` | `Inkling-2-Mini-UD-Q4_K_M` (15.5GB) | 原廠對齊 | RTX 3060 Ti 8G + Strata + Pi | 62.6 KB | ✅ | ✅ 自動接續流暢、細節豐富 |
| 02 | `02_inkling2-mini-abliterated/` | `Inkling-2-Mini-abliterated-Mix-16G` (14.6GB) | 去審查版 | RTX 3060 Ti 8G + Strata + Pi | 48.3 KB | ✅ | ✅ **2.5D 更立體、難度設計更優**（需手動按下一關） |
| 03 | `03_qwen3-coder-30b/` | `Qwen3-Coder-30B-A3B-Instruct` (17.3GB) | 非思考寫碼版 | RTX 3060 Ti 8G + llama-server + Pi | 37.3 KB | ✅ | ❌ **7 分鐘極速寫完但畫面與手感慘輸**（適合局部改碼，不適合從零創作遊戲） |
| 04 | `04_qwen3.8-flash-next/` | `Qwen3.8-Flash-Next` (`IQ2_XS`, 180B MoE) | 原廠 2-bit GGUF | RTX 4070 12G + 64GB RAM + Strata + Pi | 64.3 KB | ✅ (修 1 輪) | 🏆 **細節最細膩、整體綜合目前第一**（畫面風格略遜 02 Inkling） |
| 05 | `05_qwen3.8-flash-next/` | `qwen3.8-flash-next` (DGX GB10 × 2) | 雙節點 vLLM (關思考) | DGX Spark GB10 × 2 (TP=2, 128K) + Pi | 60.9 KB | ✅ | ✨ **地圖較精巧但畫面細節最細膩、整體表現極佳** |
| 06 | `06_qwen4-35b-a3b/` | `Qwen4-35B-A3B` (`UD-Q4_K_XL`, 36.2GB) | Qwen4 35B MoE (思考) | RTX 3060 Ti 8G + llama-server + Pi | 47.9 KB | ✅ | ⚡ **8G 單卡新霸主！微幅勝過 02 Inkling 去審版**（小缺點：塔外觀較相似） |
| 07 | `07_qwen4-35b-a3b-abliterated/` | `Qwen4-35B-A3B-abliterated-Mix-33G` (30.8GB) | 去審查版 35B MoE | RTX 3060 Ti 8G + llama-server 128K + Pi | 56.0 KB | ✅ | 🔥 **8G 單卡最強！超越 06 官方版，主動寫 Headless 模擬全過** |
| 08 | `08-Devstral-Small-2-24B/` | `Devstral-Small-2-24B` (`UD-IQ3_XXS`, 8.76GB) | SWE 工程特化 24B Dense | RTX 4070 12G (`-ngl 99`) + llama-server + Pi | 31.1 KB | ✅ | ❌ **完全沒法玩**（再次證明工程／運維能力強不適用從零寫遊戲） |
| 09 | `09-qwen4-35b-a3b/` | `Qwen4-35B-A3B-Balanced` (+PLE-Q8 +MTP) | Qwen4 35B MoE (Strata) | RTX 4070 12G + 64GB RAM + Strata + Pi | 54.6 KB | ✅ | ✨ **射程範圍掃描表現最佳、玩法與整體效果很不錯！** |
| 10 | `10-glm-4.7-flash/` | `GLM-4.7-Flash` (`UD-Q4_K_XL`, 16.32GB) | 30B MoE (`deepseek2`) | RTX 4070 12G + 64GB RAM + llama-server + Pi | 52.0 KB | ✅ | ❌ **目前最差之一（連防禦塔都不能蓋，語法過關但互動失效）** |
| 11 | `11-nemochonk-nano-95b-a7b-ultra/` | `NemoChonk-Nano-95B-A7B-Ultra` (50.7GB) | Mistral 5 × NVIDIA 95B MoE (6.7B Active) | RTX 4070 12G + 64GB RAM + Strata 0.2.36 + Pi | 71.6 KB | ✅ | ⚡ **40 tok/s 且主動寫 Playwright E2E 自測全過！能順暢遊玩，但初始錢給太多偏簡單、畫面不夠細** |
| 12 | `12-meta-muse-glimmer-1.5-30b/` | `Muse-Glimmer-1.5-30B` (`GSQ-RCO-IQ2_XS`, 10.9GB + DFlash2) | Meta 30B Dense (Apache 2.0) | RTX 4070 12G + Strata 0.2.38 + Pi | 42.8 KB | ✅ (修 1 輪) | 📝 **32 tok/s、只吃 15G RAM 且整體 UI 說明清晰；但遊戲邏輯與空間設計偏弱（難度簡單到爆、無出兵標示、雙入口距離過短一塔守兩邊）** |

---

## 🎁 番外特別收錄：卡牌肉鴿（Shadow Spire）

| 資料夾 | 作品名稱 | 產出大小 | 語法驗證 | 特色 |
| :--- | :--- | :---: | :---: | :--- |
| `CardRoguelike_InkAblit/` | **Shadow Spire（殺戮尖塔風卡牌肉鴿）** | 56.1 KB | ✅ | 10 層挑戰、雙階段 BOSS、22 張卡、8 件遺物、營火鍛造／黑市、全內嵌手繪 SVG 精靈圖與 Web Audio 音效 |

---

## 📝 統一測試 Prompt（控制變因）

```text
請在目前資料夾建立一款「2.5D 俯視角資安機房塔防（Cyber Defense TD）」HTML5 遊戲，使用 index.html + style.css + game.js（請用傳統 <script src="game.js">，不要用 ES module，確保雙擊 index.html 就能直接玩）。

【視覺與效能要求】
1. 畫風：2.5D 斜俯視角清晰卡通向量風（不要粗像素，也不要只畫單純圓球方塊）。請用 Canvas 向量繪製有立體厚度與細節的防禦塔（砲管會朝目標旋轉、有底座陰影）與清楚辨識的敵人（腳下陰影、血條、受擊閃白）。
2. 效能：禁止在粒子、子彈或大量敵人上使用高耗能的 ctx.shadowBlur；請鎖定 1x DPR、預先烘焙發光貼圖或用雙層描邊呈現光暈，確保 60 FPS 不吃 CPU/GPU。

【核心玩法】
1. 題材與 4 種防禦塔（點擊空地選單建塔，點擊已建塔可升級 Lv1~Lv3 或出售）：
   - 防火牆塔（冰藍）：範圍減速敵人＋持續低傷害
   - WAF 雷射塔（青色）：高射速單體點射、高暴擊
   - EDR 飛彈塔（橘紅）：遠程範圍爆炸 AOE，專清怪潮
   - SIEM 雷達塔（紫色）：強化周圍防禦塔攻速＋反隱形
2. 敵人與關卡：
   - 內建 2 張地圖可選（地圖一：經典 S 型機房通道；地圖二：雙入口匯流機房）。
   - 每關 10 波，包含：爬蟲小兵（快）、勒索病毒重裝兵（高血高甲）、0-Day 隱形怪（需 SIEM 照出）、第 5/10 波出現巨型 APT 魔王 BOSS。
3. 友善手感與大招：
   - 初始金幣充裕、波次間可按「提前出兵」拿額外金幣、右上角支援 1x / 2x 加速與暫停。
   - 右下角有冷卻制主動大招「EMP 全網冷凍炸彈」（點擊施放，全場敵人定身 3 秒並造成範圍傷害）。
   - 內建 Web Audio 簡易合成音效（附靜音開關）。

【交付驗證】
寫完後請務必使用 bash 執行 `node --check game.js` 確認語法 0 錯誤，並檢查 index.html 與 game.js 裡所有 DOM ID 一致無缺漏，全部通過再回報完成。
```
