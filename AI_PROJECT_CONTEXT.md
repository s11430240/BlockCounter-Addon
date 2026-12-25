# BlockCounter 專案 AI 上下文

> 給後續 AI 維護、除錯或擴充此專案時使用的整合摘要。此文件只描述目前版本，不替代原始程式與 JSON 設定。

## 1. 專案定位

BlockCounter 是 Minecraft Bedrock Edition 的 Add-On，提供：

- 三維區域選取與方塊數量統計
- Y 軸分層統計與方塊過濾清單
- 區域複製、旋轉全息投影、分層投影與手動座標放置
- 生存模式 Easy-Place：右鍵全息方塊消耗背包材料放置
- 生存模式由下而上批次建造
- 結構貼上與上一次貼上／編輯操作的 Undo
- 背包與選定界伏盒／箱子／木桶等容器的缺料比對
- 區域清空、填滿與指定方塊替換
- 投影代碼匯出／匯入：`encodeClipboardToCode()`／`decodeCodeToClipboard()` 將剪貼簿編成 `BC1.` 文字代碼，跨世界貼上還原（Script API 不能讀寫檔案，不用 .mcstructure 檔）

目前版本：`1.3.2`。

## 2. 技術與環境

- 平台：Minecraft Bedrock Edition
- 行為包最小引擎版本：`1.21.70`
- 主要依賴：`@minecraft/server 1.17.0`
- UI 依賴：`@minecraft/server-ui 1.2.0`
- 主邏輯語言：JavaScript
- 建置工具：npm 與 `bestzip`
- 建置指令：`npm run build`
- 建置產物：`BlockCounter.mcaddon`
- 建置會先執行 `scripts/generate-block-icon-map.js`，檢查材質索引、RP texture aliases、四組 render-controller arrays 與 BP property range，並產生 BP 使用的圖示索引模組。

### 建置後提交與推送規則

每次完成程式或資源包修改，且 `npm run build` 成功產生最新 `BlockCounter.mcaddon` 後，除非使用者明確指示「先不推送」，否則必須自動執行 `git add`、`git commit` 與 `git push`，將變更推送到目前所在分支。推送完成後回報最新 commit 編號及推送狀態；若建置、提交或推送失敗，明確回報失敗原因與目前狀態，不可宣稱已推送。

建置時將 `BlockCounter_BP/` 與 `BlockCounter_RP/` 包成 `.mcaddon`。根目錄不應把來源檔案名稱或 manifests 的 UUID 隨意改動。

## 3. 專案目錄與職責

- `BlockCounter_BP/`：行為包
  - `manifest.json`：BP 套件資訊、腳本模組與 Script API 依賴
  - `blocks/block_counter.json`：自訂方塊定義
  - `entities/hologram_block.json`：全息方塊實體定義，包含材質、形狀與連接狀態 properties
  - `items/`：統計工具、選區工具、缺料比對器的物品定義
  - `scripts/main.js`：所有遊戲邏輯、選單、複製／貼上、統計、編輯與全息投影
- `BlockCounter_RP/`：資源包
  - `manifest.json`：RP 套件資訊
  - `entity/hologram_block.entity.json`：全息實體材質、幾何與 render controller 連結
  - `models/entity/hologram_cube.geo.json`：完整方塊與常見非完整方塊共用幾何部件
  - `render_controllers/hologram_block.render_controllers.json`：依材質索引及形狀／連接狀態選擇貼圖與幾何部件
  - `textures/item_texture.json`：三種自訂物品圖示的 atlas 名稱
  - `textures/blocks/hologram_unknown.png`：未知方塊材質備援貼圖
  - `textures/items/`：三種物品圖示
- `README.md`：基本專案與功能說明
- `package.json`：建置腳本與 `bestzip` 相依
- `BlockCounter.mcaddon`：已打包產物

## 4. 核心實體與物品識別碼

- 方塊：`custom:block_counter`
- 全息實體：`custom:hologram_block`
- 結果／控制工具：`custom:block_counter_tool`
- 區域／投影選區工具：`custom:block_counter_selector`
- 缺料比對器：`custom:block_counter_checker`

物品右鍵透過 `world.afterEvents.itemUse` 或 `world.afterEvents.playerInteractWithBlock` 呼叫共同的 `handleToolInteraction()`。

全息實體會使用 entity properties `custom:tex_index`、`custom:tex_side`、`custom:tex_top`、`custom:tex_bottom`、`custom:multi_face`、`custom:shape_index` 與四個 `custom:connection_*`。材質索引範圍是 `0~550`，形狀索引範圍是 `0~21`。材質索引必須與：

1. `BLOCK_TEXTURE_TABLE` 的 index
2. `hologram_block.entity.json` 的 `tex_0` 至 `tex_550`
3. render controller 四組 `Array.texture` 的 `Texture.tex_0` 至 `Texture.tex_550`
4. BP property range 上限及 build 產生的 `block_texture_icons.js`

材質索引與圖示資料保持一致；形狀索引則必須與 `HOLOGRAM_SHAPE`、RP model bones、render-controller part visibility 和 BP properties 同步。

## 5. `main.js` 核心資料結構

所有資料以玩家 ID 為主鍵，儲存在記憶體中，不是持久化資料：

- `playerSelections`：玩家目前的 P1／P2座標
- `playerIntervals`：選區邊框與 Construct 投影檢查 interval
- `playerFilterLists`：統計時排除的方塊 typeId
- `playerClipboards`：複製區域的尺寸、方塊清單、來源面向
- `playerPreviews`：投影基準座標、旋轉、分層、剩餘方塊
- `activeHologramEntities`：目前產生的全息實體
- `playerUndoHistory`：填滿／替換／貼上前的方塊快照

玩家離開時會清理區域邊框、投影實體與部分玩家狀態。

## 6. 主要功能流程

### 區域選取與統計

1. 手持 `block_counter_selector`。
2. 蹲下並右鍵方塊：第一格設 P1，第二格設 P2。
3. 設定完成後，顯示綠色粒子邊框並進行統計。
4. 統計會掃描長方體內每個方塊，套用玩家自訂過濾清單。
5. 結果包含總數、依方塊 ID 分類、區域尺寸與 Y 層分層資料。

選區體積上限為 `250000` 方塊。超過上限會拒絕複製或統計，需在其他流程中保留相同限制。

預設過濾方塊：

- `minecraft:air`
- `minecraft:dirt`
- `minecraft:grass_block`
- `minecraft:stone`
- `minecraft:deepslate`
- `minecraft:water`
- `minecraft:lava`

### 主選單

`block_counter_tool` 右鍵開啟控制台，可執行：

- 方塊統計與分層檢視
- 複製目前區域
- 手動輸入投影起點座標
- 切換投影分層顯示
- 原地旋轉投影至下一個 90 度角度
- 一鍵貼上結構
- 生存模式由下而上建造
- Undo
- 過濾清單管理
- 手動修改 P1／P2
- 清空、填滿、替換區域
- 清除選區與投影

### 複製與全息投影

`copyArea()` 會：

- 正規化 P1／P2 為最小／最大座標
- 記錄不含 air 的方塊相對座標與原始 permutation
- 將資料存入 `playerClipboards`

複製流程只掃描選區中的方塊（`dimension.getBlock()`）；展示框等實體不會被複製或投影。要支援實體需另行實作實體快照、旋轉與放置流程。

選區工具在未蹲下且剪貼簿有資料時，右鍵方塊會設定投影基準點。點擊面會套用外側偏移，避免投影埋入目標方塊內。

每次新建或重新設定投影起點時，preview rotation 固定初始化為 `0°`，不使用玩家朝向或前次殘留角度。投影建立後仍支援 `0°、90°、180°、270°` 手動旋轉；座標、方向性幾何與貼上 permutation 會同步旋轉。

投影會透過 `refreshHologramEntities()` 重建全息實體：

- 依分層設定略過方塊
- 略過 air
- 略過目標世界座標已是相同方塊的格子
- 設定材質 index、依方塊狀態選出的 `shape_index`、連接旗標與相對座標 dynamic properties

每個全息實體記錄 ownerId 與 relX／relY／relZ，Easy-Place 可反查要放置的原始方塊。

### 非完整方塊材質備援

全息實體以 `shape_index` 和來源 permutation 狀態選擇常見幾何部件，包括半磚、階梯、牆、柵欄、玻璃窗格、地毯／壓力板、門／活板門、按鈕、火把、軌道、招牌、燈籠及常見植物。牆、柵欄與窗格依來源 permutation 可取得的連接狀態顯示對應方向的部件。若方塊有自訂模型或未涵蓋的狀態，形狀仍以最近似的通用幾何呈現；材質備援仍依序使用：

1. `BLOCK_FALLBACK_MAP` 明確對應
2. `resolveNonFullBlockAlias()` 後綴自動推算
3. 找不到時使用 index `0` 的未知材質診斷貼圖，並在遊戲聊天欄列出無對應的方塊 ID

材質診斷會依字母順序分批列出全部未知方塊 ID，每則最多 4 種，避免聊天訊息截斷。過濾設定內的「稽核所有可用方塊材質」會透過 `BlockTypes.getAll()` 掃描目前世界可用的方塊，列出所有仍未映射的 ID。新增方塊材質時也要確認其牆壁、階梯、半磚及其他非完整變體是否需要明確加到 `BLOCK_TEXTURE_TABLE` 或別名規則。

過濾方塊選擇器、統計結果材料清單與選區圖示清單使用 `ActionFormData.button(text, iconPath)` 顯示圖示；`getBlockIconPath()` 先走相同的 `getTextureIndexForBlock()`，再從建置產生的 `BLOCK_TEXTURE_ICON_PATHS` 取得原版貼圖路徑。最近點選／已過濾方塊維持在選擇清單最前方。

一般方塊使用單一貼圖；支援多面材質的方塊會透過 `tex_index`、`tex_side`、`tex_top`、`tex_bottom` 與 `multi_face` 選擇各面貼圖。工作台、箱子、砂岩等方塊的側面方向仍屬近似呈現。

修改備援規則時優先更新 `BLOCK_FALLBACK_MAP`；只有規則通用時再修改樹種、特例或後綴推算邏輯。
新增材質時須同步更新 `BLOCK_TEXTURE_TABLE`、RP entity texture 別名、render controller 四組 texture array 與 BP property range。索引 `0` 是未知材質診斷貼圖；不要將其當作一般方塊材質。

### 貼上與 Undo

`pasteStructure()` 會：

- 記錄貼上目標區域快照
- 套用相對座標旋轉
- 套用方塊 permutation 或直接 setType
- 清除全息投影與邊框

`executeFill()`、`executeReplace()` 與貼上都會呼叫 `recordUndoSnapshot()`。一次只保留每位玩家最近一次操作的快照；執行 `performUndo()` 後刪除該快照。

### 缺料比對

缺料比對器會：

1. 掃描目前 P1／P2 選區需求
2. 合併玩家背包數量
3. 若右鍵容器，也合併目標界伏盒／箱子／木桶數量
4. 顯示每種方塊需求、現有、缺少數量
5. 可發送聊天室報告
6. 只有 `player.isOp` 會顯示 OP 一鍵補齊功能

缺料物品使用 `new ItemStack(typeId, amount)` 補至背包，每次最多 64 個。

### 生存模式建造

單格 Easy-Place：

- 玩家右鍵全息實體
- 必須處於 Survival
- 找到對應 relX／relY／relZ 方塊
- 背包含相同 typeId 時 setPermutation／setType
- 扣除背包一個物品
- 從投影清單移除該格並刷新實體

批次建造：

- 排序為 relY，由低到高；同層再依 relZ／relX 排序
- 僅處理目前分層設定允許的方塊
- 缺少材料的格子保留投影，不會跳過中間層而強行懸空放置

## 7. Script API 事件與執行模式

主要事件：

- `world.afterEvents.itemUse`
- `world.afterEvents.playerInteractWithBlock`
- `world.afterEvents.playerInteractWithEntity`
- `world.beforeEvents.playerLeave`

週期工作：

- 選區邊框：每 10 ticks 重繪粒子邊框
- Construct 投影衝突提示：每 15 ticks 比對目標座標並生成紅石粒子

Script API 執行中使用 `system.run()` 避免直接在事件回呼內開表單或執行部分世界操作。以逾時或例外處理包住多人數量、實體與表單操作，避免單次失敗中斷整段邏輯。

## 8. 資產與材質維護規則

新增物品時需同步：

- 行為包 `items/*.json` 的 identifier、icon 與顯示名稱
- 資源包 `textures/item_texture.json`
- 對應 PNG 圖示
- `main.js` 的工具判斷與互動邏輯

新增全息材質時需同步：

- `main.js` 的 `BLOCK_TEXTURE_TABLE`
- `hologram_block.entity.json` 的 texture 別名
- `hologram_block.render_controllers.json` 的 texture array
- 實體 property range 不可低於最大 texture index

index `0` 的 `hologram_unknown.png` 是未知材質診斷貼圖；找不到有效材質對應時會使用此索引，並顯示聊天診斷。

## 9. 已知設計限制

- 玩家資料只存在記憶體，不會跨世界／伺服器重新啟動持久化。
- 複製、投影與 Undo 的資料沒有世界儲存或資料庫持久化。
- 結構複製只保存方塊與 permutation，不保存實體、方塊實體內詳細資料、容器內容或其他複雜 NBT 類資料。
- 一次 Undo 只保存最近一次貼上／區域編輯操作。
- 非完整方塊使用通用模型幾何近似常見形狀；Script API 未提供自訂實體直接讀取 vanilla block mesh 的功能，特殊模型或所有狀態細節不保證與原版逐面完全一致。
- 複製投影只處理方塊，不包含展示框等實體。
- 缺料比對會比對方塊 typeId；特殊方塊、物品形式與方塊 ID 不一致時可能需要額外對應。
- 區域清空／填滿／替換會直接修改世界，僅可透過最近一次快照 Undo。
- 外掛或特殊 Script API 功能若被版本變更移除，需要同步檢查 manifest dependency 與主邏輯。

## 10. 常見修改位置

- 新增工具功能：先在 `handleToolInteraction()` 分流，再在 `openMainMenu()` 或相應表單函數實作。
- 新增主選單按鈕：修改 `openMainMenu()` 的 `actions` 陣列，執行動作放在對應 `run`。
- 修改統計過濾：修改 `DEFAULT_FILTER_LIST` 或 `openFilterMenu()` 流程。
- 修改材質：檢查前述三個材質索引陣列／mapping。
- 修改非完整方塊：優先修改 `BLOCK_FALLBACK_MAP`，再檢查 suffix matching。
- 修改區域上限：同步修改 `MAX_BLOCK_LIMIT` 與所有超限提示／統計邏輯。
- 修改貼上旋轉：檢查 `setPlacementTarget()` 的 0° 初始化、`rotateRelCoords()`、`rotatePermutation()` 與 `getHologramShape()`。
- 修改生存建造：檢查 `placeOneBlockFromInventory()`、`tryPlaceSingleHologramBlock()` 與 `buildFromInventoryBottomUp()`。
- 修改選區邊框：檢查 `startBorderParticles()`、`clearPlayerBorder()` 與 `playerIntervals`。
- 修改缺料比對：檢查 `checkContainerOrArea()`、`giveMissingItems()` 與容器判斷 `isContainer()`。

## 11. 建議維護順序

修改前先確認：

1. 需要改的是資料定義、Script API 邏輯、資源材質，還是 UI。
2. 是否涉及玩家狀態，並確認需要存於哪個 `Map`。
3. 是否涉及方塊旋轉，並確認座標與 permutation 都同步。
4. 是否涉及新增材質，並確認 0~550 索引、圖示生成資料及四組 render-controller arrays 完整同步；`npm run build` 會在封包前驗證這些設定。
5. 是否涉及世界直接修改，並確認 Undo 快照在操作前完成。

修改後至少執行：

- `npm run build`
- 檢查產物是否成功產生 `BlockCounter.mcaddon`
- 在 Bedrock 測試區確認 P1／P2、統計、複製、投影、貼上、Undo、缺料比對與 Easy-Place。
