import { 
    world, 
    system, 
    ItemStack, 
    BlockTypes,
    BlockComponentTypes, 
    BlockPermutation,
    Direction,
    GameMode
} from "@minecraft/server";
import { 
    ModalFormData, 
    ActionFormData 
} from "@minecraft/server-ui";
import { BLOCK_TEXTURE_ICON_PATHS } from "./block_texture_icons.js";

const BLOCKCOUNTER_VERSION = "1.4.21";
const versionNotifiedPlayers = new Set();

function notifyPlayerOfVersion(player) {
    if (!player || versionNotifiedPlayers.has(player.id)) return;
    try {
        if (!player.isValid()) return;
        player.sendMessage(`§e[系統提示] BlockCounter v${BLOCKCOUNTER_VERSION} 已載入`);
        versionNotifiedPlayers.add(player.id);
    } catch (error) {
        console.warn(`[BlockCounter] 無法顯示版本資訊: ${error}`);
    }
}

// ==========================================
// 1. 全域變數與數據儲存
// ==========================================

const playerSelections = new Map();
const playerIntervals = new Map();
const playerFilterLists = new Map();
const playerClipboards = new Map();
const playerPreviews = new Map();
const activeHologramEntities = new Map();

// 儲存每個玩家上一次操作前區域的方塊數據 (Undo 機制)
const playerUndoHistory = new Map();

const MAX_BLOCK_LIMIT = 250000;

const DEFAULT_FILTER_LIST = [
    "minecraft:air",
    "minecraft:dirt",
    "minecraft:grass_block",
    "minecraft:stone",
    "minecraft:deepslate",
    "minecraft:water",
    "minecraft:lava"
];

// ==========================================
// 1-1. 方塊材質對照表 (index 必須與 RP 的
//      render_controllers / entity 貼圖陣列順序完全一致，
//      index 0 為找不到對應材質時的預留未知貼圖)
// ==========================================

const BLOCK_TEXTURE_TABLE = [
    [1, ["minecraft:stone"]],
    [2, ["minecraft:granite", "minecraft:granite_wall"]],
    [3, ["minecraft:polished_granite"]],
    [4, ["minecraft:diorite", "minecraft:diorite_wall"]],
    [5, ["minecraft:polished_diorite"]],
    [6, ["minecraft:andesite", "minecraft:andesite_wall"]],
    [7, ["minecraft:polished_andesite"]],
    [8, ["minecraft:dirt"]],
    [9, ["minecraft:grass_block"]],
    [10, ["minecraft:cobblestone", "minecraft:cobblestone_wall"]],
    [11, ["minecraft:mossy_cobblestone", "minecraft:mossy_cobblestone_wall"]],
    [12, ["minecraft:oak_planks", "minecraft:fence_gate", "minecraft:wall_sign", "minecraft:standing_sign"]],
    [13, ["minecraft:spruce_planks"]],
    [14, ["minecraft:birch_planks"]],
    [15, ["minecraft:jungle_planks"]],
    [16, ["minecraft:acacia_planks"]],
    [17, ["minecraft:dark_oak_planks"]],
    [18, ["minecraft:oak_log"]],
    [19, ["minecraft:spruce_log"]],
    [20, ["minecraft:birch_log"]],
    [21, ["minecraft:jungle_log"]],
    [22, ["minecraft:oak_leaves"]],
    [23, ["minecraft:spruce_leaves"]],
    [24, ["minecraft:bedrock"]],
    [25, ["minecraft:sand"]],
    [26, ["minecraft:red_sand"]],
    [27, ["minecraft:gravel"]],
    [28, ["minecraft:gold_ore"]],
    [29, ["minecraft:iron_ore"]],
    [30, ["minecraft:coal_ore"]],
    [31, ["minecraft:diamond_ore"]],
    [32, ["minecraft:emerald_ore"]],
    [33, ["minecraft:redstone_ore"]],
    [34, ["minecraft:lapis_ore"]],
    [35, ["minecraft:lapis_block"]],
    [36, ["minecraft:glass"]],
    [37, ["minecraft:white_wool"]],
    [38, ["minecraft:orange_wool"]],
    [39, ["minecraft:magenta_wool"]],
    [40, ["minecraft:light_blue_wool"]],
    [41, ["minecraft:yellow_wool"]],
    [42, ["minecraft:lime_wool"]],
    [43, ["minecraft:pink_wool"]],
    [44, ["minecraft:gray_wool"]],
    [45, ["minecraft:light_gray_wool"]],
    [46, ["minecraft:cyan_wool"]],
    [47, ["minecraft:purple_wool"]],
    [48, ["minecraft:blue_wool"]],
    [49, ["minecraft:brown_wool"]],
    [50, ["minecraft:green_wool"]],
    [51, ["minecraft:red_wool"]],
    [52, ["minecraft:black_wool"]],
    [53, ["minecraft:gold_block"]],
    [54, ["minecraft:iron_block"]],
    [55, ["minecraft:diamond_block"]],
    [56, ["minecraft:emerald_block"]],
    [57, ["minecraft:bricks", "minecraft:brick_wall"]],
    [58, ["minecraft:bookshelf"]],
    [59, ["minecraft:obsidian"]],
    [60, ["minecraft:furnace"]],
    [61, ["minecraft:crafting_table"]],
    [62, ["minecraft:ice"]],
    [63, ["minecraft:packed_ice"]],
    [64, ["minecraft:snow", "minecraft:snow_block", "minecraft:snow_layer"]],
    [65, ["minecraft:clay"]],
    [66, ["minecraft:netherrack"]],
    [67, ["minecraft:soul_sand"]],
    [68, ["minecraft:glowstone"]],
    [69, ["minecraft:nether_bricks", "minecraft:nether_brick_wall"]],
    [70, ["minecraft:end_stone"]],
    [71, ["minecraft:quartz_block"]],
    [72, ["minecraft:sea_lantern"]],
    [73, ["minecraft:purpur_block"]],
    [74, ["minecraft:magma_block"]],
    [75, ["minecraft:hay_block"]],
    [76, ["minecraft:melon_block"]],
    [77, ["minecraft:pumpkin", "minecraft:carved_pumpkin"]],
    [78, ["minecraft:mycelium"]],
    [79, ["minecraft:podzol"]],
    [80, ["minecraft:stone_bricks", "minecraft:stone_brick_wall"]],
    [81, ["minecraft:mossy_stone_bricks", "minecraft:mossy_stone_brick_wall"]],
    [82, ["minecraft:cracked_stone_bricks"]],
    [83, ["minecraft:chiseled_stone_bricks"]],
    [84, ["minecraft:white_concrete"]],
    [85, ["minecraft:orange_concrete"]],
    [86, ["minecraft:gray_concrete"]],
    [87, ["minecraft:black_concrete"]],
    [88, ["minecraft:red_concrete"]],
    [89, ["minecraft:blue_concrete"]],
    [90, ["minecraft:magenta_concrete"]],
    [91, ["minecraft:light_blue_concrete"]],
    [92, ["minecraft:yellow_concrete"]],
    [93, ["minecraft:lime_concrete"]],
    [94, ["minecraft:pink_concrete"]],
    [95, ["minecraft:light_gray_concrete"]],
    [96, ["minecraft:cyan_concrete"]],
    [97, ["minecraft:purple_concrete"]],
    [98, ["minecraft:brown_concrete"]],
    [99, ["minecraft:green_concrete"]],
    [100, ["minecraft:white_stained_glass"]],
    [101, ["minecraft:orange_stained_glass"]],
    [102, ["minecraft:magenta_stained_glass"]],
    [103, ["minecraft:light_blue_stained_glass"]],
    [104, ["minecraft:yellow_stained_glass"]],
    [105, ["minecraft:lime_stained_glass"]],
    [106, ["minecraft:pink_stained_glass"]],
    [107, ["minecraft:gray_stained_glass"]],
    [108, ["minecraft:light_gray_stained_glass"]],
    [109, ["minecraft:cyan_stained_glass"]],
    [110, ["minecraft:purple_stained_glass"]],
    [111, ["minecraft:blue_stained_glass"]],
    [112, ["minecraft:brown_stained_glass"]],
    [113, ["minecraft:green_stained_glass"]],
    [114, ["minecraft:red_stained_glass"]],
    [115, ["minecraft:black_stained_glass"]],
    [116, ["minecraft:white_terracotta"]],
    [117, ["minecraft:orange_terracotta"]],
    [118, ["minecraft:magenta_terracotta"]],
    [119, ["minecraft:light_blue_terracotta"]],
    [120, ["minecraft:yellow_terracotta"]],
    [121, ["minecraft:lime_terracotta"]],
    [122, ["minecraft:pink_terracotta"]],
    [123, ["minecraft:gray_terracotta"]],
    [124, ["minecraft:light_gray_terracotta"]],
    [125, ["minecraft:cyan_terracotta"]],
    [126, ["minecraft:purple_terracotta"]],
    [127, ["minecraft:blue_terracotta"]],
    [128, ["minecraft:brown_terracotta"]],
    [129, ["minecraft:green_terracotta"]],
    [130, ["minecraft:red_terracotta"]],
    [131, ["minecraft:black_terracotta"]],
    [132, ["minecraft:terracotta"]],
    [133, ["minecraft:tnt", "minecraft:tnt_side"]],
    [134, ["minecraft:enchanting_table", "minecraft:enchanting_table_side"]],
    [135, ["minecraft:torch", "minecraft:wall_torch", "minecraft:torch_on"]],
    [136, ["minecraft:door_wood_lower"]],
    [137, ["minecraft:door_spruce_lower"]],
    [138, ["minecraft:door_birch_lower"]],
    [139, ["minecraft:door_jungle_lower"]],
    [140, ["minecraft:door_acacia_lower"]],
    [141, ["minecraft:door_dark_oak_lower"]],
    [142, ["minecraft:door_iron_lower"]],
    [143, ["minecraft:tnt_top"]],
    [144, ["minecraft:tnt_bottom"]],
    [145, ["minecraft:enchanting_table_top"]],
    [146, ["minecraft:enchanting_table_bottom"]],
    [147, ["minecraft:door_wood_upper"]],
    [148, ["minecraft:door_spruce_upper"]],
    [149, ["minecraft:door_birch_upper"]],
    [150, ["minecraft:door_jungle_upper"]],
    [151, ["minecraft:door_acacia_upper"]],
    [152, ["minecraft:door_dark_oak_upper"]],
    [153, ["minecraft:door_iron_upper"]],
    [154, ["minecraft:trapdoor", "minecraft:oak_trapdoor"]],
    [155, ["minecraft:acacia_trapdoor"]],
    [156, ["minecraft:birch_trapdoor"]],
    [157, ["minecraft:dark_oak_trapdoor"]],
    [158, ["minecraft:jungle_trapdoor"]],
    [159, ["minecraft:spruce_trapdoor"]],
    [160, ["minecraft:iron_trapdoor"]],
    [161, ["minecraft:crimson_trapdoor"]],
    [162, ["minecraft:warped_trapdoor"]],
    [163, ["minecraft:mangrove_trapdoor"]],
    [164, ["minecraft:bamboo_trapdoor"]],
    [165, ["minecraft:cherry_trapdoor"]],
    [166, ["minecraft:copper_trapdoor", "minecraft:waxed_copper_trapdoor"]],
    [167, ["minecraft:exposed_copper_trapdoor", "minecraft:waxed_exposed_copper_trapdoor"]],
    [168, ["minecraft:weathered_copper_trapdoor", "minecraft:waxed_weathered_copper_trapdoor"]],
    [169, ["minecraft:oxidized_copper_trapdoor", "minecraft:waxed_oxidized_copper_trapdoor"]],
    [170, ["minecraft:pale_oak_trapdoor"]],
    [171, ["minecraft:poplar_trapdoor"]],
    [172, ["minecraft:soul_torch", "minecraft:soul_wall_torch"]],
    [173, ["minecraft:copper_torch"]],
    [174, ["minecraft:redstone_torch"]],
    [175, ["minecraft:bamboo_planks"]],
    [176, ["minecraft:mangrove_planks"]],
    [177, ["minecraft:cherry_planks"]],
    [178, ["minecraft:crimson_planks"]],
    [179, ["minecraft:warped_planks"]],
    [180, ["minecraft:pale_oak_planks"]],
    [181, ["minecraft:poplar_planks"]],
    [182, ["minecraft:polished_blackstone", "minecraft:polished_blackstone_wall"]],
    [183, ["minecraft:moss_block", "minecraft:moss_carpet"]],
    [184, ["minecraft:pale_moss_block", "minecraft:pale_moss_carpet"]],
    [185, ["minecraft:pale_moss_carpet_side_base"]],
    [186, ["minecraft:bamboo_door_bottom"]],
    [187, ["minecraft:bamboo_door_top"]],
    [188, ["minecraft:cherry_door_bottom"]],
    [189, ["minecraft:cherry_door_top"]],
    [190, ["minecraft:mangrove_door_bottom"]],
    [191, ["minecraft:mangrove_door_top"]],
    [192, ["minecraft:pale_oak_door_bottom"]],
    [193, ["minecraft:pale_oak_door_top"]],
    [194, ["minecraft:poplar_door_bottom"]],
    [195, ["minecraft:poplar_door_top"]],
    [196, ["minecraft:crimson_door_lower"]],
    [197, ["minecraft:crimson_door_top"]],
    [198, ["minecraft:warped_door_lower"]],
    [199, ["minecraft:warped_door_top"]],
    [200, ["minecraft:redstone_torch_off", "minecraft:unlit_redstone_torch"]],
    [201, ["minecraft:copper_door_bottom"]],
    [202, ["minecraft:copper_door_top"]],
    [203, ["minecraft:exposed_copper_door_bottom"]],
    [204, ["minecraft:exposed_copper_door_top"]],
    [205, ["minecraft:weathered_copper_door_bottom"]],
    [206, ["minecraft:weathered_copper_door_top"]],
    [207, ["minecraft:oxidized_copper_door_bottom"]],
    [208, ["minecraft:oxidized_copper_door_top"]],
    [209, ["minecraft:bed_white"]],
    [210, ["minecraft:bed_orange"]],
    [211, ["minecraft:bed_magenta"]],
    [212, ["minecraft:bed_light_blue"]],
    [213, ["minecraft:bed_yellow"]],
    [214, ["minecraft:bed_lime"]],
    [215, ["minecraft:bed_pink"]],
    [216, ["minecraft:bed_gray"]],
    [217, ["minecraft:bed_silver"]],
    [218, ["minecraft:bed_cyan"]],
    [219, ["minecraft:bed_purple"]],
    [220, ["minecraft:bed_blue"]],
    [221, ["minecraft:bed_brown"]],
    [222, ["minecraft:bed_green"]],
    [223, ["minecraft:bed_red"]],
    [224, ["minecraft:bed_black"]],
    [225, ["minecraft:grass_top"]],
    [226, ["minecraft:oak_log_top"]],
    [227, ["minecraft:spruce_log_top"]],
    [228, ["minecraft:birch_log_top"]],
    [229, ["minecraft:jungle_log_top"]],
    [230, ["minecraft:acacia_log_top"]],
    [231, ["minecraft:dark_oak_log_top"]],
    [232, ["minecraft:furnace_top"]],
    [233, ["minecraft:crafting_table_top"]],
    [234, ["minecraft:hay_block_top"]],
    [235, ["minecraft:melon_top"]],
    [236, ["minecraft:pumpkin_top"]],
    [237, ["minecraft:mycelium_top"]],
    [238, ["minecraft:dirt_podzol_top"]],
    [239, ["minecraft:quartz_block_top"]],
    [240, ["minecraft:cactus", "minecraft:cactus_side"]],
    [241, ["minecraft:cactus_top"]],
    [242, ["minecraft:cactus_bottom"]],
    [243, ["minecraft:chest", "minecraft:trapped_chest", "minecraft:chest_side"]],
    [244, ["minecraft:chest_top"]],
    [245, ["minecraft:ender_chest", "minecraft:ender_chest_side"]],
    [246, ["minecraft:ender_chest_top"]],
    [247, ["minecraft:barrel", "minecraft:barrel_side"]],
    [248, ["minecraft:barrel_top"]],
    [249, ["minecraft:composter", "minecraft:composter_side"]],
    [250, ["minecraft:composter_top"]],
    [251, ["minecraft:dispenser", "minecraft:dispenser_front_horizontal"]],
    [252, ["minecraft:dropper", "minecraft:dropper_front_horizontal"]],
    [253, ["minecraft:observer", "minecraft:observer_side"]],
    [254, ["minecraft:observer_top"]],
    [255, ["minecraft:jukebox", "minecraft:jukebox_side"]],
    [256, ["minecraft:jukebox_top"]],
    [257, ["minecraft:hopper", "minecraft:hopper_outside"]],
    [258, ["minecraft:hopper_top"]],
    [259, ["minecraft:sandstone", "minecraft:sandstone_wall"]],
    [260, ["minecraft:red_sandstone", "minecraft:red_sandstone_wall"]],
    [261, ["minecraft:prismarine", "minecraft:prismarine_wall"]],
    [262, ["minecraft:red_nether_brick", "minecraft:red_nether_brick_wall"]],
    [263, ["minecraft:blackstone", "minecraft:blackstone_wall"]],
    [264, ["minecraft:polished_blackstone_bricks", "minecraft:polished_blackstone_brick_wall"]],
    [265, ["minecraft:cobbled_deepslate", "minecraft:cobbled_deepslate_wall"]],
    [266, ["minecraft:polished_deepslate", "minecraft:polished_deepslate_wall"]],
    [267, ["minecraft:deepslate_bricks", "minecraft:deepslate_brick_wall"]],
    [268, ["minecraft:deepslate_tiles", "minecraft:deepslate_tile_wall"]],
    [269, ["minecraft:tuff", "minecraft:tuff_wall"]],
    [270, ["minecraft:polished_tuff", "minecraft:polished_tuff_wall"]],
    [271, ["minecraft:tuff_bricks", "minecraft:tuff_brick_wall"]],
    [272, ["minecraft:end_bricks", "minecraft:end_brick_wall", "minecraft:end_stone_brick_wall"]],
    [273, ["minecraft:sandstone_top"]],
    [274, ["minecraft:sandstone_bottom"]],
    [275, ["minecraft:red_sandstone_top"]],
    [276, ["minecraft:red_sandstone_bottom"]],
    [277, ["minecraft:cinnabar_bricks", "minecraft:cinnabar_brick_wall"]],
    [278, ["minecraft:mud_bricks", "minecraft:mud_brick_wall"]],
    [279, ["minecraft:resin_bricks", "minecraft:resin_brick_wall"]],
    [280, ["minecraft:sulfur_bricks", "minecraft:sulfur_brick_wall"]],
    [281, ["minecraft:iron_bars"]],
    [282, ["minecraft:rail"]],
    [283, ["minecraft:golden_rail", "minecraft:powered_rail"]],
    [284, ["minecraft:detector_rail"]],
    [285, ["minecraft:activator_rail"]],
    [286, ["minecraft:prismarine_bricks"]],
    [287, ["minecraft:dark_prismarine"]],
    [288, ["minecraft:chiseled_sandstone"]],
    [289, ["minecraft:smooth_sandstone"]],
    [290, ["minecraft:cut_red_sandstone", "minecraft:chiseled_red_sandstone"]],
    [291, ["minecraft:smooth_red_sandstone"]],
    [292, ["minecraft:mud"]],
    [293, ["minecraft:web"]],
    [294, ["minecraft:bell"]],
    [295, ["minecraft:loom"]],
    [296, ["minecraft:vine"]],
    [297, ["minecraft:sculk"]],
    [298, ["minecraft:slime"]],
    [299, ["minecraft:vault"]],
    [300, ["minecraft:basalt"]],
    [301, ["minecraft:beacon"]],
    [302, ["minecraft:candle"]],
    [303, ["minecraft:jigsaw"]],
    [304, ["minecraft:piston", "minecraft:sticky_piston"]],
    [305, ["minecraft:smoker"]],
    [306, ["minecraft:sponge"]],
    [307, ["minecraft:target"]],
    [308, ["minecraft:barrier"]],
    [309, ["minecraft:beehive"]],
    [310, ["minecraft:calcite"]],
    [311, ["minecraft:conduit"]],
    [312, ["minecraft:crafter"]],
    [313, ["minecraft:bee_nest"]],
    [314, ["minecraft:blue_ice"]],
    [315, ["minecraft:deepslate", "minecraft:infested_deepslate"]],
    [316, ["minecraft:lodestone"]],
    [317, ["minecraft:noteblock"]],
    [318, ["minecraft:soul_soil"]],
    [319, ["minecraft:acacia_log", "minecraft:acacia_wood"]],
    [320, ["minecraft:bone_block"]],
    [321, ["minecraft:cherry_log", "minecraft:cherry_wood"]],
    [322, ["minecraft:coal_block"]],
    [323, ["minecraft:copper_ore"]],
    [324, ["minecraft:cut_copper", "minecraft:waxed_cut_copper"]],
    [325, ["minecraft:dragon_egg"]],
    [326, ["minecraft:frog_spawn"]],
    [327, ["minecraft:grass_path"]],
    [328, ["minecraft:grindstone"]],
    [329, ["minecraft:heavy_core"]],
    [330, ["minecraft:lit_smoker"]],
    [331, ["minecraft:packed_mud"]],
    [332, ["minecraft:quartz_ore"]],
    [333, ["minecraft:red_candle"]],
    [334, ["minecraft:sculk_vein"]],
    [335, ["minecraft:sea_pickle"]],
    [336, ["minecraft:turtle_egg"]],
    [337, ["minecraft:wet_sponge"]],
    [338, ["minecraft:blue_candle"]],
    [339, ["minecraft:copper_bulb"]],
    [340, ["minecraft:cyan_candle"]],
    [341, ["minecraft:frosted_ice"]],
    [342, ["minecraft:glow_lichen"]],
    [343, ["minecraft:gray_candle"]],
    [344, ["minecraft:honey_block"]],
    [345, ["minecraft:lime_candle"]],
    [346, ["minecraft:mob_spawner"]],
    [347, ["minecraft:pink_candle"]],
    [348, ["minecraft:powder_snow"]],
    [349, ["minecraft:resin_block"]],
    [350, ["minecraft:resin_clump"]],
    [351, ["minecraft:shroomlight"]],
    [352, ["minecraft:shulker_box", "minecraft:white_shulker_box"]],
    [353, ["minecraft:sniffer_egg"]],
    [354, ["minecraft:warped_stem", "minecraft:warped_hyphae"]],
    [355, ["minecraft:bamboo_block"]],
    [356, ["minecraft:birch_leaves"]],
    [357, ["minecraft:black_candle"]],
    [358, ["minecraft:brown_candle"]],
    [359, ["minecraft:chorus_plant"]],
    [360, ["minecraft:copper_block", "minecraft:waxed_copper"]],
    [361, ["minecraft:copper_grate"]],
    [362, ["minecraft:crimson_stem", "minecraft:crimson_hyphae"]],
    [363, ["minecraft:green_candle"]],
    [364, ["minecraft:mangrove_log", "minecraft:mangrove_wood"]],
    [365, ["minecraft:pale_oak_log", "minecraft:pale_oak_wood"]],
    [366, ["minecraft:sculk_sensor"]],
    [367, ["minecraft:smooth_stone"]],
    [368, ["minecraft:white_candle"]],
    [369, ["minecraft:acacia_leaves"]],
    [370, ["minecraft:azalea_leaves"]],
    [371, ["minecraft:bamboo_mosaic"]],
    [372, ["minecraft:blast_furnace"]],
    [373, ["minecraft:brewing_stand"]],
    [374, ["minecraft:cherry_leaves"]],
    [375, ["minecraft:chiseled_tuff"]],
    [376, ["minecraft:chorus_flower"]],
    [377, ["minecraft:command_block"]],
    [378, ["minecraft:dark_oak_wood"]],
    [379, ["minecraft:decorated_pot"]],
    [380, ["minecraft:jungle_leaves"]],
    [381, ["minecraft:lightning_rod"]],
    [382, ["minecraft:mushroom_stem"]],
    [383, ["minecraft:orange_candle"]],
    [384, ["minecraft:purple_candle"]],
    [385, ["minecraft:purpur_pillar"]],
    [386, ["minecraft:quartz_bricks"]],
    [387, ["minecraft:quartz_pillar"]],
    [388, ["minecraft:redstone_lamp"]],
    [389, ["minecraft:smooth_basalt"]],
    [390, ["minecraft:smooth_quartz"]],
    [391, ["minecraft:spore_blossom"]],
    [392, ["minecraft:trial_spawner"]],
    [393, ["minecraft:warped_nylium"]],
    [394, ["minecraft:yellow_candle"]],
    [395, ["minecraft:amethyst_block"]],
    [396, ["minecraft:ancient_debris"]],
    [397, ["minecraft:creaking_heart"]],
    [398, ["minecraft:crimson_nylium"]],
    [399, ["minecraft:exposed_copper", "minecraft:waxed_exposed_copper"]],
    [400, ["minecraft:magenta_candle"]],
    [401, ["minecraft:mangrove_roots"]],
    [402, ["minecraft:raw_gold_block"]],
    [403, ["minecraft:raw_iron_block"]],
    [404, ["minecraft:redstone_block"]],
    [405, ["minecraft:respawn_anchor"]],
    [406, ["minecraft:sculk_catalyst"]],
    [407, ["minecraft:sculk_shrieker"]],
    [408, ["minecraft:smithing_table"]],
    [409, ["minecraft:chiseled_copper"]],
    [410, ["minecraft:crying_obsidian"]],
    [411, ["minecraft:dark_oak_leaves"]],
    [412, ["minecraft:dripstone_block"]],
    [413, ["minecraft:fletching_table"]],
    [414, ["minecraft:honeycomb_block"]],
    [415, ["minecraft:mangrove_leaves"]],
    [416, ["minecraft:netherite_block"]],
    [417, ["minecraft:ochre_froglight"]],
    [418, ["minecraft:oxidized_copper", "minecraft:waxed_oxidized_copper"]],
    [419, ["minecraft:pale_oak_leaves"]],
    [420, ["minecraft:polished_basalt"]],
    [421, ["minecraft:red_shulker_box"]],
    [422, ["minecraft:structure_block"]],
    [423, ["minecraft:suspicious_sand"]],
    [424, ["minecraft:amethyst_cluster"]],
    [425, ["minecraft:blue_shulker_box"]],
    [426, ["minecraft:budding_amethyst"]],
    [427, ["minecraft:cyan_shulker_box"]],
    [428, ["minecraft:dried_kelp_block"]],
    [429, ["minecraft:end_portal_frame"]],
    [430, ["minecraft:fire_coral_block"]],
    [431, ["minecraft:gray_shulker_box"]],
    [432, ["minecraft:horn_coral_block"]],
    [433, ["minecraft:lime_shulker_box"]],
    [434, ["minecraft:pink_shulker_box"]],
    [435, ["minecraft:raw_copper_block"]],
    [436, ["minecraft:tube_coral_block"]],
    [437, ["minecraft:weathered_copper", "minecraft:waxed_weathered_copper"]],
    [438, ["minecraft:black_shulker_box"]],
    [439, ["minecraft:brain_coral_block"]],
    [440, ["minecraft:brown_shulker_box"]],
    [441, ["minecraft:cartography_table"]],
    [442, ["minecraft:daylight_detector", "minecraft:daylight_detector_inverted"]],
    [443, ["minecraft:gilded_blackstone"]],
    [444, ["minecraft:green_shulker_box"]],
    [445, ["minecraft:light_blue_candle"]],
    [446, ["minecraft:light_gray_candle"]],
    [447, ["minecraft:lit_blast_furnace"]],
    [448, ["minecraft:lit_redstone_lamp"]],
    [449, ["minecraft:nether_wart_block"]],
    [450, ["minecraft:pointed_dripstone"]],
    [451, ["minecraft:stonecutter_block"]],
    [452, ["minecraft:suspicious_gravel"]],
    [453, ["minecraft:verdant_froglight"]],
    [454, ["minecraft:warped_wart_block"]],
    [455, ["minecraft:bubble_coral_block"]],
    [456, ["minecraft:chiseled_bookshelf"]],
    [457, ["minecraft:chiseled_deepslate"]],
    [458, ["minecraft:deepslate_coal_ore"]],
    [459, ["minecraft:deepslate_gold_ore"]],
    [460, ["minecraft:deepslate_iron_ore"]],
    [461, ["minecraft:exposed_cut_copper", "minecraft:waxed_exposed_cut_copper"]],
    [462, ["minecraft:large_amethyst_bud"]],
    [463, ["minecraft:orange_shulker_box"]],
    [464, ["minecraft:purple_shulker_box"]],
    [465, ["minecraft:red_mushroom_block"]],
    [466, ["minecraft:small_amethyst_bud"]],
    [467, ["minecraft:undyed_shulker_box"]],
    [468, ["minecraft:yellow_shulker_box"]],
    [469, ["minecraft:chain_command_block"]],
    [470, ["minecraft:deepslate_lapis_ore"]],
    [471, ["minecraft:exposed_copper_bulb"]],
    [472, ["minecraft:magenta_shulker_box"]],
    [473, ["minecraft:medium_amethyst_bud"]],
    [474, ["minecraft:oxidized_cut_copper", "minecraft:waxed_oxidized_cut_copper"]],
    [475, ["minecraft:red_concrete_powder"]],
    [476, ["minecraft:stripped_acacia_log"]],
    [477, ["minecraft:stripped_cherry_log"]],
    [478, ["minecraft:blue_concrete_powder"]],
    [479, ["minecraft:brown_mushroom_block"]],
    [480, ["minecraft:chiseled_tuff_bricks"]],
    [481, ["minecraft:cyan_concrete_powder"]],
    [482, ["minecraft:deepslate_copper_ore"]],
    [483, ["minecraft:exposed_copper_grate"]],
    [484, ["minecraft:gray_concrete_powder"]],
    [485, ["minecraft:lime_concrete_powder"]],
    [486, ["minecraft:muddy_mangrove_roots"]],
    [487, ["minecraft:oxidized_copper_bulb"]],
    [488, ["minecraft:pink_concrete_powder"]],
    [489, ["minecraft:reinforced_deepslate"]],
    [490, ["minecraft:stripped_warped_stem", "minecraft:stripped_warped_hyphae"]],
    [491, ["minecraft:weathered_cut_copper", "minecraft:waxed_weathered_cut_copper"]],
    [492, ["minecraft:black_concrete_powder"]],
    [493, ["minecraft:brown_concrete_powder"]],
    [494, ["minecraft:chiseled_quartz_block"]],
    [495, ["minecraft:cracked_nether_bricks"]],
    [496, ["minecraft:dead_fire_coral_block"]],
    [497, ["minecraft:dead_horn_coral_block"]],
    [498, ["minecraft:dead_tube_coral_block"]],
    [499, ["minecraft:deepslate_diamond_ore"]],
    [500, ["minecraft:deepslate_emerald_ore"]],
    [501, ["minecraft:green_concrete_powder"]],
    [502, ["minecraft:oxidized_copper_grate"]],
    [503, ["minecraft:pearlescent_froglight"]],
    [504, ["minecraft:red_glazed_terracotta"]],
    [505, ["minecraft:stripped_bamboo_block"]],
    [506, ["minecraft:stripped_crimson_stem", "minecraft:stripped_crimson_hyphae"]],
    [507, ["minecraft:stripped_dark_oak_log"]],
    [508, ["minecraft:stripped_mangrove_log"]],
    [509, ["minecraft:stripped_pale_oak_log"]],
    [510, ["minecraft:weathered_copper_bulb"]],
    [511, ["minecraft:white_concrete_powder"]],
    [512, ["minecraft:azalea_leaves_flowered"]],
    [513, ["minecraft:blue_glazed_terracotta"]],
    [514, ["minecraft:chiseled_nether_bricks"]],
    [515, ["minecraft:cyan_glazed_terracotta"]],
    [516, ["minecraft:dead_brain_coral_block"]],
    [517, ["minecraft:deepslate_redstone_ore", "minecraft:lit_deepslate_redstone_ore"]],
    [518, ["minecraft:gray_glazed_terracotta"]],
    [519, ["minecraft:light_blue_shulker_box"]],
    [520, ["minecraft:light_gray_shulker_box"]],
    [521, ["minecraft:lime_glazed_terracotta"]],
    [522, ["minecraft:orange_concrete_powder"]],
    [523, ["minecraft:pink_glazed_terracotta"]],
    [524, ["minecraft:purple_concrete_powder"]],
    [525, ["minecraft:weathered_copper_grate"]],
    [526, ["minecraft:yellow_concrete_powder"]],
    [527, ["minecraft:black_glazed_terracotta"]],
    [528, ["minecraft:brown_glazed_terracotta"]],
    [529, ["minecraft:calibrated_sculk_sensor"]],
    [530, ["minecraft:cracked_deepslate_tiles"]],
    [531, ["minecraft:dead_bubble_coral_block"]],
    [532, ["minecraft:green_glazed_terracotta"]],
    [533, ["minecraft:magenta_concrete_powder"]],
    [534, ["minecraft:repeating_command_block"]],
    [535, ["minecraft:white_glazed_terracotta"]],
    [536, ["minecraft:cracked_deepslate_bricks"]],
    [537, ["minecraft:orange_glazed_terracotta"]],
    [538, ["minecraft:purple_glazed_terracotta"]],
    [539, ["minecraft:silver_glazed_terracotta", "minecraft:light_gray_glazed_terracotta"]],
    [540, ["minecraft:yellow_glazed_terracotta"]],
    [541, ["minecraft:magenta_glazed_terracotta"]],
    [542, ["minecraft:light_blue_concrete_powder"]],
    [543, ["minecraft:light_gray_concrete_powder"]],
    [544, ["minecraft:chiseled_polished_blackstone"]],
    [545, ["minecraft:light_blue_glazed_terracotta"]],
    [546, ["minecraft:cracked_polished_blackstone_bricks"]],
    [547, ["minecraft:scaffolding"]],
    [548, ["minecraft:rail_curved"]],
    [549, ["minecraft:scaffolding_top"]],
    [550, ["minecraft:scaffolding_bottom"]],
    [551, ["minecraft:cave_vines", "minecraft:cave_vines_body_with_berries", "minecraft:cave_vines_head_with_berries"]],
    [552, ["minecraft:mangrove_propagule"]],
    [553, ["minecraft:sweet_berry_bush"]],
    [554, ["minecraft:azalea", "minecraft:flowering_azalea"]],
    [555, ["minecraft:glow_lichen_bc"]],
    [556, ["minecraft:hanging_roots"]],
    [557, ["minecraft:spore_blossom_bc"]],
    [558, ["minecraft:big_dripleaf"]],
    [559, ["minecraft:small_dripleaf"]],
    [560, ["minecraft:pitcher_crop", "minecraft:pitcher_plant"]],
    [561, ["minecraft:torchflower_crop"]],
    [562, ["minecraft:pink_petals"]],
    [563, ["minecraft:cinnabar"]],
    [564, ["minecraft:polished_cinnabar"]],
    [565, ["minecraft:cinnabar_bricks_bc"]],
    [566, ["minecraft:chiseled_cinnabar"]],
    [567, ["minecraft:sulfur"]],
    [568, ["minecraft:polished_sulfur"]],
    [569, ["minecraft:sulfur_bricks_bc"]],
    [570, ["minecraft:chiseled_sulfur"]],
    [571, ["minecraft:tube_coral"]],
    [572, ["minecraft:brain_coral"]],
    [573, ["minecraft:bubble_coral"]],
    [574, ["minecraft:fire_coral"]],
    [575, ["minecraft:horn_coral"]],
    [576, ["minecraft:dead_tube_coral"]],
    [577, ["minecraft:dead_brain_coral"]],
    [578, ["minecraft:dead_bubble_coral"]],
    [579, ["minecraft:dead_fire_coral"]],
    [580, ["minecraft:dead_horn_coral"]],
    [581, ["minecraft:lantern"]],
    [582, ["minecraft:soul_lantern"]],
    [583, ["minecraft:snow_bricks", "minecraft:snow_brick_stairs", "minecraft:snow_brick_slab", "minecraft:snow_brick_wall"]],
    [584, ["minecraft:campfire"]],
    [585, ["minecraft:soul_campfire"]],
    [586, ["minecraft:oak_shelf"]],
    [587, ["minecraft:spruce_shelf"]],
    [588, ["minecraft:birch_shelf"]],
    [589, ["minecraft:jungle_shelf"]],
    [590, ["minecraft:acacia_shelf"]],
    [591, ["minecraft:dark_oak_shelf"]],
    [592, ["minecraft:mangrove_shelf"]],
    [593, ["minecraft:cherry_shelf"]],
    [594, ["minecraft:bamboo_shelf"]],
    [595, ["minecraft:crimson_shelf"]],
    [596, ["minecraft:warped_shelf"]],
    [597, ["minecraft:pale_oak_shelf"]],
    [598, ["minecraft:poplar_shelf"]],
    [599, ["minecraft:copper_chest", "minecraft:waxed_copper_chest"]],
    [600, ["minecraft:exposed_copper_chest", "minecraft:waxed_exposed_copper_chest"]],
    [601, ["minecraft:weathered_copper_chest", "minecraft:waxed_weathered_copper_chest"]],
    [602, ["minecraft:oxidized_copper_chest", "minecraft:waxed_oxidized_copper_chest"]],
    [603, ["minecraft:copper_chest_top"]],
    [604, ["minecraft:exposed_copper_chest_top"]],
    [605, ["minecraft:weathered_copper_chest_top"]],
    [606, ["minecraft:oxidized_copper_chest_top"]],
    [607, ["minecraft:copper_lantern", "minecraft:waxed_copper_lantern"]],
    [608, ["minecraft:exposed_copper_lantern", "minecraft:waxed_exposed_copper_lantern"]],
    [609, ["minecraft:weathered_copper_lantern", "minecraft:waxed_weathered_copper_lantern"]],
    [610, ["minecraft:oxidized_copper_lantern", "minecraft:waxed_oxidized_copper_lantern"]],
    [611, ["minecraft:coarse_dirt"]],
    [612, ["minecraft:stripped_oak_log"]],
    [613, ["minecraft:stripped_spruce_log"]],
    [614, ["minecraft:stripped_birch_log"]],
    [615, ["minecraft:stripped_jungle_log"]],
    [616, ["minecraft:cut_sandstone"]]
];

// 未知材質時使用 index 0 (RP 中的 hologram_unknown 棋盤格貼圖)
const UNKNOWN_TEXTURE_INDEX = 0;

const BLOCK_TEXTURE_INDEX_MAP = new Map();
for (const [index, ids] of BLOCK_TEXTURE_TABLE) {
    for (const id of ids) {
        BLOCK_TEXTURE_INDEX_MAP.set(id, index);
    }
}

// ==========================================
// 方塊中文名稱 (顯示用，不用方塊 ID)
// 先查完整對照表，查不到用「材質 + 種類」組合推算，
// 例如 oak_door -> 橡木 + 門 = 橡木門；搜尋打「橡木」會找到所有橡木變種。
// ==========================================
const BLOCK_NAME_ZH_EXACT = {
    "minecraft:air": "空氣", "minecraft:stone": "石頭", "minecraft:grass_block": "草地",
    "minecraft:dirt": "泥土", "minecraft:coarse_dirt": "粗泥", "minecraft:podzol": "灰壤",
    "minecraft:mycelium": "菌絲體", "minecraft:bedrock": "基岩", "minecraft:sand": "沙",
    "minecraft:red_sand": "紅沙", "minecraft:gravel": "礫石", "minecraft:clay": "黏土",
    "minecraft:water": "水", "minecraft:flowing_water": "流動的水",
    "minecraft:lava": "熔岩", "minecraft:flowing_lava": "流動的熔岩",
    "minecraft:ice": "冰", "minecraft:packed_ice": "浮冰", "minecraft:blue_ice": "藍冰",
    "minecraft:snow": "雪", "minecraft:snow_layer": "雪片", "minecraft:powder_snow": "細雪",
    "minecraft:glass": "玻璃", "minecraft:tinted_glass": "遮光玻璃",
    "minecraft:glowstone": "螢光石", "minecraft:sea_lantern": "海燈籠",
    "minecraft:obsidian": "黑曜石", "minecraft:crying_obsidian": "哭泣的黑曜石",
    "minecraft:netherrack": "地獄石", "minecraft:soul_sand": "靈魂沙",
    "minecraft:soul_soil": "靈魂土", "minecraft:magma_block": "岩漿塊", "minecraft:magma": "岩漿塊",
    "minecraft:end_stone": "終界石", "minecraft:bedrock": "基岩",
    "minecraft:crafting_table": "工作台", "minecraft:furnace": "熔爐",
    "minecraft:blast_furnace": "高爐", "minecraft:smoker": "煙燻爐",
    "minecraft:chest": "箱子", "minecraft:trapped_chest": "陷阱箱",
    "minecraft:ender_chest": "終界箱", "minecraft:barrel": "木桶",
    "minecraft:shulker_box": "界伏盒", "minecraft:anvil": "鐵砧",
    "minecraft:enchanting_table": "附魔台", "minecraft:brewing_stand": "釀造台",
    "minecraft:cauldron": "鍋釜", "minecraft:composter": "堆肥桶",
    "minecraft:cartography_table": "製圖台", "minecraft:fletching_table": "製箭台",
    "minecraft:smithing_table": "鍛造台", "minecraft:grindstone": "砂輪",
    "minecraft:loom": "織布機", "minecraft:stonecutter": "切石機",
    "minecraft:lectern": "講台", "minecraft:bell": "鐘", "minecraft:beacon": "烽火台",
    "minecraft:conduit": "潮湧核心", "minecraft:lodestone": "磁石",
    "minecraft:respawn_anchor": "重生錨", "minecraft:tnt": "TNT",
    "minecraft:bookshelf": "書櫃", "minecraft:chiseled_bookshelf": "雕紋書櫃",
    "minecraft:jukebox": "唱片機", "minecraft:note_block": "音階盒",
    "minecraft:dispenser": "發射器", "minecraft:dropper": "投擲器",
    "minecraft:hopper": "漏斗", "minecraft:piston": "活塞",
    "minecraft:sticky_piston": "黏性活塞", "minecraft:observer": "偵測器",
    "minecraft:redstone_block": "紅石方塊", "minecraft:redstone_lamp": "紅石燈",
    "minecraft:redstone_torch": "紅石火把", "minecraft:redstone_wire": "紅石粉",
    "minecraft:lever": "拉桿", "minecraft:target": "標靶",
    "minecraft:rail": "鐵軌", "minecraft:powered_rail": "動力鐵軌",
    "minecraft:detector_rail": "感測鐵軌", "minecraft:activator_rail": "觸發鐵軌",
    "minecraft:scaffolding": "鷹架", "minecraft:ladder": "梯子",
    "minecraft:torch": "火把", "minecraft:soul_torch": "靈魂火把",
    "minecraft:lantern": "燈籠", "minecraft:soul_lantern": "靈魂燈籠",
    "minecraft:chain": "鎖鏈", "minecraft:end_rod": "終界燭",
    "minecraft:lightning_rod": "避雷針", "minecraft:candle": "蠟燭",
    "minecraft:flower_pot": "花盆", "minecraft:bed": "床",
    "minecraft:cobblestone": "鵝卵石", "minecraft:mossy_cobblestone": "青苔鵝卵石",
    "minecraft:stone_bricks": "石磚", "minecraft:bricks": "磚塊",
    "minecraft:sandstone": "砂岩", "minecraft:red_sandstone": "紅砂岩",
    "minecraft:quartz_block": "石英方塊", "minecraft:purpur_block": "紫珀方塊",
    "minecraft:prismarine": "海磷石", "minecraft:dark_prismarine": "暗海磷石",
    "minecraft:nether_bricks": "地獄磚", "minecraft:red_nether_bricks": "紅地獄磚",
    "minecraft:basalt": "玄武岩", "minecraft:polished_basalt": "拋光玄武岩",
    "minecraft:smooth_basalt": "平滑玄武岩", "minecraft:blackstone": "黑石",
    "minecraft:deepslate": "深板岩", "minecraft:cobbled_deepslate": "深板岩鵝卵石",
    "minecraft:calcite": "方解石", "minecraft:tuff": "凝灰岩",
    "minecraft:dripstone_block": "滴水石方塊", "minecraft:amethyst_block": "紫水晶方塊",
    "minecraft:budding_amethyst": "紫水晶母岩", "minecraft:sculk": "伏聆",
    "minecraft:mud": "泥巴", "minecraft:packed_mud": "泥磚胚", "minecraft:mud_bricks": "泥磚",
    "minecraft:grass": "草", "minecraft:short_grass": "矮草", "minecraft:tall_grass": "高草",
    "minecraft:fern": "蕨類", "minecraft:large_fern": "大型蕨類",
    "minecraft:dead_bush": "枯灌木", "minecraft:vine": "藤蔓",
    "minecraft:lily_pad": "荷葉", "minecraft:seagrass": "海草",
    "minecraft:kelp": "海帶", "minecraft:bamboo": "竹子",
    "minecraft:sugar_cane": "甘蔗", "minecraft:cactus": "仙人掌",
    "minecraft:pumpkin": "南瓜", "minecraft:carved_pumpkin": "雕刻過的南瓜",
    "minecraft:jack_o_lantern": "南瓜燈", "minecraft:melon_block": "西瓜",
    "minecraft:hay_block": "乾草捆", "minecraft:bone_block": "骨塊",
    "minecraft:slime": "史萊姆方塊", "minecraft:honey_block": "蜂蜜塊",
    "minecraft:honeycomb_block": "蜂巢塊", "minecraft:bee_nest": "蜂窩",
    "minecraft:beehive": "蜂箱", "minecraft:sponge": "海綿",
    "minecraft:wet_sponge": "濕海綿", "minecraft:farmland": "耕地",
    "minecraft:dirt_path": "土徑", "minecraft:grass_path": "土徑",
    "minecraft:iron_bars": "鐵柵欄", "minecraft:iron_door": "鐵門",
    "minecraft:iron_trapdoor": "鐵地板門", "minecraft:iron_block": "鐵方塊",
    "minecraft:gold_block": "金方塊", "minecraft:diamond_block": "鑽石方塊",
    "minecraft:emerald_block": "綠寶石方塊", "minecraft:netherite_block": "獄髓方塊",
    "minecraft:copper_block": "銅方塊", "minecraft:lapis_block": "青金石方塊",
    "minecraft:coal_block": "煤炭方塊", "minecraft:raw_iron_block": "粗鐵方塊",
    "minecraft:raw_gold_block": "粗金方塊", "minecraft:raw_copper_block": "粗銅方塊",
    "minecraft:ancient_debris": "遠古遺骸", "minecraft:gilded_blackstone": "鑲金黑石",
    "minecraft:reinforced_deepslate": "強化深板岩",
    "custom:block_counter": "方塊統計器", "custom:block_counter_tool": "方塊統計工具",
    "custom:block_counter_selector": "選區工具", "custom:block_counter_checker": "缺料比對器"
};

const BLOCK_NAME_ZH_LANG = {
    "minecraft:acacia_button": "相思木按鈕",
    "minecraft:acacia_door": "相思木門",
    "minecraft:acacia_fence_gate": "相思木柵欄門",
    "minecraft:acacia_hanging_sign": "懸掛式相思木告示牌",
    "minecraft:acacia_pressure_plate": "相思木壓力板",
    "minecraft:acacia_shelf": "相思木展示架",
    "minecraft:acacia_stairs": "相思木階梯",
    "minecraft:acacia_standing_sign": "相思木告示牌",
    "minecraft:acacia_trapdoor": "相思木地板門",
    "minecraft:acacia_wall_sign": "相思木牆上告示牌",
    "minecraft:activator_rail": "觸發鐵軌",
    "minecraft:air": "空氣",
    "minecraft:allow": "允許",
    "minecraft:amethyst_block": "紫水晶方塊",
    "minecraft:amethyst_cluster": "紫水晶簇",
    "minecraft:ancient_debris": "古代碎片",
    "minecraft:andesite_stairs": "安山岩階梯",
    "minecraft:anvil": "鐵砧",
    "minecraft:azalea": "杜鵑花",
    "minecraft:azalea_leaves": "杜鵑葉",
    "minecraft:azalea_leaves_flowered": "盛開的杜鵑葉",
    "minecraft:bamboo": "竹子",
    "minecraft:bamboo_block": "竹子方塊",
    "minecraft:bamboo_button": "竹子按鈕",
    "minecraft:bamboo_door": "竹門",
    "minecraft:bamboo_double_slab": "竹子雙板",
    "minecraft:bamboo_fence": "竹子柵欄",
    "minecraft:bamboo_fence_gate": "竹子柵欄門",
    "minecraft:bamboo_hanging_sign": "懸掛式竹告示牌",
    "minecraft:bamboo_mosaic": "竹子馬賽克",
    "minecraft:bamboo_mosaic_double_slab": "竹子馬賽克雙板",
    "minecraft:bamboo_mosaic_slab": "竹子馬賽克板",
    "minecraft:bamboo_mosaic_stairs": "竹子馬賽克階梯",
    "minecraft:bamboo_planks": "竹材",
    "minecraft:bamboo_pressure_plate": "竹子壓力板",
    "minecraft:bamboo_sapling": "竹子樹苗",
    "minecraft:bamboo_shelf": "竹子展示架",
    "minecraft:bamboo_slab": "竹板",
    "minecraft:bamboo_stairs": "竹階梯",
    "minecraft:bamboo_standing_sign": "竹子告示牌",
    "minecraft:bamboo_trapdoor": "竹子地板門",
    "minecraft:bamboo_wall_sign": "竹子牆上告示牌",
    "minecraft:barrel": "木桶",
    "minecraft:barrier": "屏障",
    "minecraft:basalt": "玄武岩",
    "minecraft:beacon": "烽火台",
    "minecraft:bed": "床舖",
    "minecraft:bedrock": "基岩",
    "minecraft:bee_nest": "蜂巢",
    "minecraft:beehive": "蜂箱",
    "minecraft:beetroot": "甜菜根",
    "minecraft:bell": "鐘",
    "minecraft:big_dripleaf": "大垂滴葉",
    "minecraft:birch_button": "樺木按鈕",
    "minecraft:birch_door": "樺木門",
    "minecraft:birch_fence_gate": "樺木柵欄門",
    "minecraft:birch_hanging_sign": "懸掛式樺木告示牌",
    "minecraft:birch_pressure_plate": "樺木壓力板",
    "minecraft:birch_shelf": "樺木展示架",
    "minecraft:birch_stairs": "樺木階梯",
    "minecraft:birch_standing_sign": "樺木告示牌",
    "minecraft:birch_trapdoor": "樺木地板門",
    "minecraft:birch_wall_sign": "樺木牆上告示牌",
    "minecraft:black_candle": "黑色蠟燭",
    "minecraft:black_candle_cake": "蛋糕與黑色蠟燭",
    "minecraft:black_concrete_double_slab": "黑色混凝土雙板",
    "minecraft:black_concrete_slab": "黑色混凝土板",
    "minecraft:black_concrete_stairs": "黑色混凝土階梯",
    "minecraft:black_wool_double_slab": "黑色羊毛雙板",
    "minecraft:black_wool_slab": "黑色羊毛板",
    "minecraft:black_wool_stairs": "黑色羊毛階梯",
    "minecraft:blackstone": "黑石",
    "minecraft:blackstone_double_slab": "黑石雙板",
    "minecraft:blackstone_slab": "黑石板",
    "minecraft:blackstone_stairs": "黑石階梯",
    "minecraft:blackstone_wall": "黑石牆",
    "minecraft:blast_furnace": "高爐",
    "minecraft:blue_candle": "藍色蠟燭",
    "minecraft:blue_candle_cake": "蛋糕與藍色蠟燭",
    "minecraft:blue_concrete_double_slab": "藍色混凝土雙板",
    "minecraft:blue_concrete_slab": "藍色混凝土板",
    "minecraft:blue_concrete_stairs": "藍色混凝土階梯",
    "minecraft:blue_ice": "藍冰",
    "minecraft:blue_wool_double_slab": "藍色羊毛雙板",
    "minecraft:blue_wool_slab": "藍色羊毛板",
    "minecraft:blue_wool_stairs": "藍色羊毛階梯",
    "minecraft:bone_block": "骨頭方塊",
    "minecraft:bookshelf": "書架",
    "minecraft:border_block": "邊界",
    "minecraft:brain_coral_wall_fan": "腦珊瑚牆上風扇",
    "minecraft:brick_block": "磚",
    "minecraft:brick_stairs": "磚階梯",
    "minecraft:brittle_ice": "脆冰",
    "minecraft:brown_candle": "棕色蠟燭",
    "minecraft:brown_candle_cake": "蛋糕與棕色蠟燭",
    "minecraft:brown_concrete_double_slab": "棕色混凝土雙板",
    "minecraft:brown_concrete_slab": "棕色混凝土板",
    "minecraft:brown_concrete_stairs": "棕色混凝土階梯",
    "minecraft:brown_mushroom": "棕色蘑菇",
    "minecraft:brown_wool_double_slab": "棕色羊毛雙板",
    "minecraft:brown_wool_slab": "棕色羊毛板",
    "minecraft:brown_wool_stairs": "棕色羊毛階梯",
    "minecraft:bubble_column": "氣泡柱",
    "minecraft:bubble_coral_wall_fan": "氣泡珊瑚牆上風扇",
    "minecraft:budding_amethyst": "紫水晶芽床",
    "minecraft:bush": "灌木叢",
    "minecraft:cactus": "仙人掌",
    "minecraft:cactus_flower": "仙人掌花",
    "minecraft:cake": "蛋糕",
    "minecraft:calcite": "方解石",
    "minecraft:calcite_double_slab": "方解石雙板",
    "minecraft:calcite_pillar": "方解石柱",
    "minecraft:calcite_slab": "方解石板",
    "minecraft:calcite_stairs": "方解石階梯",
    "minecraft:calcite_wall": "方解石牆",
    "minecraft:calibrated_sculk_sensor": "校準伏聆振測器",
    "minecraft:camera": "相機",
    "minecraft:campfire": "營火",
    "minecraft:candle": "蠟燭",
    "minecraft:candle_cake": "蛋糕與蠟燭",
    "minecraft:carpet": "地毯",
    "minecraft:carrots": "胡蘿蔔",
    "minecraft:cartography_table": "製圖台",
    "minecraft:carved_pumpkin": "雕刻過的南瓜",
    "minecraft:cauldron": "鍋釜",
    "minecraft:cave_vines": "洞穴藤蔓",
    "minecraft:cave_vines_body_with_berries": "洞穴藤蔓",
    "minecraft:cave_vines_head_with_berries": "洞穴藤蔓",
    "minecraft:chain": "鎖鏈",
    "minecraft:chain_command_block": "鎖鏈指令方塊",
    "minecraft:cherry_button": "櫻花木按鈕",
    "minecraft:cherry_door": "櫻花木門",
    "minecraft:cherry_double_slab": "櫻花木雙板",
    "minecraft:cherry_fence": "櫻花木柵欄",
    "minecraft:cherry_fence_gate": "櫻花木柵欄門",
    "minecraft:cherry_hanging_sign": "懸掛式櫻花木告示牌",
    "minecraft:cherry_leaves": "櫻花樹葉",
    "minecraft:cherry_log": "櫻花樹原木",
    "minecraft:cherry_planks": "櫻花木材",
    "minecraft:cherry_pressure_plate": "櫻花木壓力板",
    "minecraft:cherry_sapling": "櫻花樹苗",
    "minecraft:cherry_shelf": "櫻花木展示架",
    "minecraft:cherry_slab": "櫻花木板",
    "minecraft:cherry_stairs": "櫻花木階梯",
    "minecraft:cherry_standing_sign": "櫻花木告示牌",
    "minecraft:cherry_trapdoor": "櫻花木地板門",
    "minecraft:cherry_wall_sign": "櫻花木牆上告示牌",
    "minecraft:cherry_wood": "櫻花樹木塊",
    "minecraft:chest": "儲物箱",
    "minecraft:chiseled_bookshelf": "鑿刻書櫃",
    "minecraft:chiseled_cinnabar": "鑿刻朱砂塊",
    "minecraft:chiseled_copper": "鑿刻銅塊",
    "minecraft:chiseled_deepslate": "鑿刻深板岩",
    "minecraft:chiseled_nether_bricks": "鑿刻地獄磚",
    "minecraft:chiseled_packed_ice": "鑿刻冰磚",
    "minecraft:chiseled_polished_blackstone": "鑿刻拋光黑石",
    "minecraft:chiseled_resin_bricks": "雕刻樹脂磚",
    "minecraft:chiseled_soulshale": "鑿刻靈魂頁岩",
    "minecraft:chiseled_sulfur": "鑿刻硫磺",
    "minecraft:chiseled_tuff": "鑿刻凝灰岩",
    "minecraft:chiseled_tuff_bricks": "鑿刻凝灰岩磚",
    "minecraft:chorus_flower": "歌萊花",
    "minecraft:chorus_plant": "歌萊枝",
    "minecraft:cinnabar": "朱砂塊",
    "minecraft:cinnabar_brick_double_slab": "朱砂磚雙板",
    "minecraft:cinnabar_brick_slab": "朱砂磚板",
    "minecraft:cinnabar_brick_stairs": "朱砂磚階梯",
    "minecraft:cinnabar_brick_wall": "朱砂磚牆",
    "minecraft:cinnabar_bricks": "朱砂磚",
    "minecraft:cinnabar_double_slab": "朱砂雙板",
    "minecraft:cinnabar_slab": "朱砂板",
    "minecraft:cinnabar_stairs": "朱砂階梯",
    "minecraft:cinnabar_wall": "朱砂牆",
    "minecraft:clay": "黏土",
    "minecraft:closed_eyeblossom": "閉合的夜眼之花",
    "minecraft:coal_block": "煤炭方塊",
    "minecraft:coal_ore": "煤礦",
    "minecraft:cobbled_deepslate": "鵝卵石深板岩",
    "minecraft:cobbled_deepslate_double_slab": "鵝卵石深板岩雙板",
    "minecraft:cobbled_deepslate_slab": "鵝卵石深板岩板",
    "minecraft:cobbled_deepslate_stairs": "鵝卵石深板岩階梯",
    "minecraft:cobbled_deepslate_wall": "鵝卵石深板岩牆",
    "minecraft:cobblestone": "鵝卵石",
    "minecraft:cocoa": "可可",
    "minecraft:command_block": "指令方塊",
    "minecraft:composter": "堆肥箱",
    "minecraft:conduit": "海靈核心",
    "minecraft:copper_bars": "銅柵欄",
    "minecraft:copper_block": "銅方塊",
    "minecraft:copper_bulb": "銅燈泡",
    "minecraft:copper_chain": "銅鏈",
    "minecraft:copper_chest": "銅儲物箱",
    "minecraft:copper_door": "銅門",
    "minecraft:copper_golem_statue": "銅像",
    "minecraft:copper_grate": "銅雕花格",
    "minecraft:copper_lantern": "銅燈籠",
    "minecraft:copper_ore": "銅礦",
    "minecraft:copper_torch": "銅火把",
    "minecraft:copper_trapdoor": "銅製地板門",
    "minecraft:cracked_deepslate_bricks": "裂紋深板岩磚",
    "minecraft:cracked_deepslate_tiles": "裂紋深板岩磚瓦",
    "minecraft:cracked_nether_bricks": "裂紋地獄磚",
    "minecraft:cracked_polished_blackstone_bricks": "裂紋拋光黑石磚",
    "minecraft:crafter": "合成器",
    "minecraft:crafting_table": "精製台",
    "minecraft:creaking_heart": "闇響之心",
    "minecraft:crimson_button": "緋紅蕈木按鈕",
    "minecraft:crimson_door": "緋紅蕈木門",
    "minecraft:crimson_double_slab": "緋紅蕈木板",
    "minecraft:crimson_fence": "緋紅蕈木柵欄",
    "minecraft:crimson_fence_gate": "緋紅蕈木柵欄門",
    "minecraft:crimson_fungus": "緋紅蕈菇",
    "minecraft:crimson_hanging_sign": "懸掛式緋紅蕈木告示牌",
    "minecraft:crimson_hyphae": "緋紅菌絲體",
    "minecraft:crimson_nylium": "緋紅菌絲石",
    "minecraft:crimson_planks": "緋紅蕈木材",
    "minecraft:crimson_pressure_plate": "緋紅蕈木壓力板",
    "minecraft:crimson_shelf": "緋紅蕈木展示架",
    "minecraft:crimson_slab": "緋紅蕈木板",
    "minecraft:crimson_stairs": "緋紅蕈木階梯",
    "minecraft:crimson_standing_sign": "緋紅蕈木告示牌",
    "minecraft:crimson_stem": "緋紅蕈柄",
    "minecraft:crimson_trapdoor": "緋紅蕈木地板門",
    "minecraft:crimson_wall_sign": "緋紅蕈木告示牌",
    "minecraft:crying_obsidian": "哭泣黑曜石",
    "minecraft:cut_copper": "切製銅方塊",
    "minecraft:cut_copper_slab": "切製銅半磚",
    "minecraft:cut_copper_stairs": "切製銅階梯",
    "minecraft:cyan_candle": "青綠色蠟燭",
    "minecraft:cyan_candle_cake": "蛋糕與青綠色蠟燭",
    "minecraft:cyan_concrete_double_slab": "青綠色混凝土雙板",
    "minecraft:cyan_concrete_slab": "青綠色混凝土板",
    "minecraft:cyan_concrete_stairs": "青綠色混凝土階梯",
    "minecraft:cyan_wool_double_slab": "青綠色羊毛雙板",
    "minecraft:cyan_wool_slab": "青綠色羊毛板",
    "minecraft:cyan_wool_stairs": "青綠色羊毛階梯",
    "minecraft:dark_oak_button": "黑橡木按鈕",
    "minecraft:dark_oak_door": "黑橡木門",
    "minecraft:dark_oak_fence_gate": "黑橡木柵欄門",
    "minecraft:dark_oak_hanging_sign": "懸掛式黑橡木告示牌",
    "minecraft:dark_oak_pressure_plate": "黑橡木壓力板",
    "minecraft:dark_oak_shelf": "黑橡木展示架",
    "minecraft:dark_oak_stairs": "黑橡木階梯",
    "minecraft:dark_oak_trapdoor": "黑橡木地板門",
    "minecraft:dark_prismarine_stairs": "暗海磷石階梯",
    "minecraft:darkoak_standing_sign": "黑橡木告示牌",
    "minecraft:darkoak_wall_sign": "黑橡木牆上告示牌",
    "minecraft:daylight_detector": "日光偵測器",
    "minecraft:daylight_detector_inverted": "反向日光偵測器",
    "minecraft:dead_brain_coral_wall_fan": "死亡的腦珊瑚牆上風扇",
    "minecraft:dead_bubble_coral_wall_fan": "死亡的氣泡珊瑚牆上風扇",
    "minecraft:dead_fire_coral_wall_fan": "死亡的火珊瑚牆上風扇",
    "minecraft:dead_horn_coral_wall_fan": "死亡的角珊瑚牆上風扇",
    "minecraft:dead_tube_coral_wall_fan": "死亡的管珊瑚牆上風扇",
    "minecraft:deadbush": "枯灌木叢",
    "minecraft:decorated_pot": "飾紋陶罐",
    "minecraft:deepslate": "深板岩",
    "minecraft:deepslate_brick_double_slab": "深板岩磚雙板",
    "minecraft:deepslate_brick_slab": "深板岩磚板",
    "minecraft:deepslate_brick_stairs": "深板岩磚階梯",
    "minecraft:deepslate_brick_wall": "深板岩磚牆",
    "minecraft:deepslate_bricks": "深板岩磚",
    "minecraft:deepslate_coal_ore": "深板岩煤礦",
    "minecraft:deepslate_copper_ore": "深板岩銅礦",
    "minecraft:deepslate_diamond_ore": "深板岩鑽石礦",
    "minecraft:deepslate_emerald_ore": "深石翡翠礦",
    "minecraft:deepslate_gold_ore": "深板岩黃金礦",
    "minecraft:deepslate_iron_ore": "深板岩鐵礦",
    "minecraft:deepslate_lapis_ore": "深板岩青金石礦",
    "minecraft:deepslate_redstone_ore": "深板岩紅石礦",
    "minecraft:deepslate_tile_double_slab": "深板岩磚瓦雙板",
    "minecraft:deepslate_tile_slab": "深板岩磚瓦板",
    "minecraft:deepslate_tile_stairs": "深板岩磚瓦階梯",
    "minecraft:deepslate_tile_wall": "深板岩磚瓦牆",
    "minecraft:deepslate_tiles": "深板岩磚瓦",
    "minecraft:deny": "拒絕",
    "minecraft:detector_rail": "偵測器軌道",
    "minecraft:diamond_block": "鑽石方塊",
    "minecraft:diamond_ore": "鑽石礦",
    "minecraft:diorite_stairs": "閃長岩階梯",
    "minecraft:dirt": "泥土",
    "minecraft:dirt_with_roots": "纏根泥土",
    "minecraft:dispenser": "發射器",
    "minecraft:double_cut_copper_slab": "切製銅方塊雙板",
    "minecraft:double_plant": "植物",
    "minecraft:double_stone_slab": "石板",
    "minecraft:dragon_egg": "龍蛋",
    "minecraft:dried_ghast": "乾枯地獄幽靈",
    "minecraft:dried_kelp_block": "乾海帶方塊",
    "minecraft:dripstone_block": "滴水石方塊",
    "minecraft:dropper": "投擲器",
    "minecraft:emerald_block": "翡翠方塊",
    "minecraft:emerald_ore": "翡翠礦",
    "minecraft:enchanting_table": "附魔台",
    "minecraft:end_brick_stairs": "終界石磚階梯",
    "minecraft:end_bricks": "終界石磚",
    "minecraft:end_gateway": "終界折躍門",
    "minecraft:end_portal": "終界傳送門",
    "minecraft:end_portal_frame": "終界傳送門框架",
    "minecraft:end_rod": "終界燭",
    "minecraft:end_stone": "終界石",
    "minecraft:ender_chest": "終界儲物箱",
    "minecraft:exposed_chiseled_copper": "外露的鑿刻銅塊",
    "minecraft:exposed_copper": "外露的銅塊",
    "minecraft:exposed_copper_bars": "外露的銅柵欄",
    "minecraft:exposed_copper_bulb": "外露的銅燈泡",
    "minecraft:exposed_copper_chain": "外露的銅鏈",
    "minecraft:exposed_copper_chest": "外露的銅儲物箱",
    "minecraft:exposed_copper_door": "外露的銅門",
    "minecraft:exposed_copper_golem_statue": "外露的銅像",
    "minecraft:exposed_copper_grate": "外露的銅雕花格",
    "minecraft:exposed_copper_lantern": "外露的銅燈籠",
    "minecraft:exposed_copper_trapdoor": "外露的銅地板門",
    "minecraft:exposed_cut_copper": "外露的切製銅方塊",
    "minecraft:exposed_cut_copper_slab": "外露的切製銅半磚",
    "minecraft:exposed_cut_copper_stairs": "外露的切製銅階梯",
    "minecraft:exposed_double_cut_copper_slab": "外露的切製銅方塊雙板",
    "minecraft:exposed_lightning_rod": "外露的避雷針",
    "minecraft:farmland": "農地",
    "minecraft:fence": "橡木柵欄",
    "minecraft:fence_gate": "橡木柵欄門",
    "minecraft:fire": "火",
    "minecraft:fire_coral_wall_fan": "火珊瑚牆上風扇",
    "minecraft:firefly_bush": "螢火蟲灌木叢",
    "minecraft:fletching_table": "製箭台",
    "minecraft:flower_pot": "花盆",
    "minecraft:flowering_azalea": "盛開的杜鵑花",
    "minecraft:flowing_lava": "熔岩",
    "minecraft:flowing_water": "水",
    "minecraft:frame": "物品框架",
    "minecraft:frog_spawn": "青蛙卵",
    "minecraft:frosted_ice": "冰霜",
    "minecraft:furnace": "熔爐",
    "minecraft:gilded_blackstone": "鑲金黑石",
    "minecraft:glass": "玻璃",
    "minecraft:glass_pane": "玻璃片",
    "minecraft:glow_frame": "發光物品框架",
    "minecraft:glow_lichen": "發光地衣",
    "minecraft:glowingobsidian": "發光黑曜石",
    "minecraft:glowstone": "螢光石",
    "minecraft:gold_block": "黃金方塊",
    "minecraft:gold_ore": "黃金礦",
    "minecraft:golden_dandelion": "金黃蒲公英",
    "minecraft:golden_rail": "動力軌道",
    "minecraft:granite_stairs": "花崗岩階梯",
    "minecraft:grass": "青草方塊",
    "minecraft:grass_path": "土徑",
    "minecraft:gravel": "礫石",
    "minecraft:gray_candle": "灰色蠟燭",
    "minecraft:gray_candle_cake": "蛋糕與灰色蠟燭",
    "minecraft:gray_concrete_double_slab": "灰色混凝土雙板",
    "minecraft:gray_concrete_slab": "灰色混凝土板",
    "minecraft:gray_concrete_stairs": "灰色混凝土階梯",
    "minecraft:gray_wool_double_slab": "灰色羊毛雙板",
    "minecraft:gray_wool_slab": "灰色羊毛板",
    "minecraft:gray_wool_stairs": "灰色羊毛階梯",
    "minecraft:green_candle": "綠色蠟燭",
    "minecraft:green_candle_cake": "蛋糕與綠色蠟燭",
    "minecraft:green_concrete_double_slab": "綠色混凝土雙板",
    "minecraft:green_concrete_slab": "綠色混凝土板",
    "minecraft:green_concrete_stairs": "綠色混凝土階梯",
    "minecraft:green_wool_double_slab": "綠色羊毛雙板",
    "minecraft:green_wool_slab": "綠色羊毛板",
    "minecraft:green_wool_stairs": "綠色羊毛階梯",
    "minecraft:grindstone": "砂輪",
    "minecraft:hanging_roots": "垂根",
    "minecraft:hardened_clay": "陶土",
    "minecraft:hay_block": "乾草捆",
    "minecraft:heavy_core": "沉重核心",
    "minecraft:heavy_weighted_pressure_plate": "重型測重壓力板",
    "minecraft:honey_block": "蜂蜜方塊",
    "minecraft:honeycomb_block": "蜂巢方塊",
    "minecraft:hopper": "漏斗",
    "minecraft:horn_coral_wall_fan": "角珊瑚牆上風扇",
    "minecraft:ice": "冰塊",
    "minecraft:ice_crystal": "冰晶",
    "minecraft:icicle": "冰柱",
    "minecraft:infested_deepslate": "蛀蝕的深板岩",
    "minecraft:invisibleBedrock": "隱形方塊",
    "minecraft:iron_bars": "鐵柵欄",
    "minecraft:iron_block": "鐵方塊",
    "minecraft:iron_door": "鐵門",
    "minecraft:iron_ore": "鐵礦",
    "minecraft:iron_trapdoor": "鐵地板門",
    "minecraft:jigsaw": "拼圖方塊",
    "minecraft:jukebox": "唱片機",
    "minecraft:jungle_button": "叢林木按鈕",
    "minecraft:jungle_door": "叢林木門",
    "minecraft:jungle_fence_gate": "叢林木柵欄門",
    "minecraft:jungle_hanging_sign": "懸掛式叢林木告示牌",
    "minecraft:jungle_pressure_plate": "叢林木壓力板",
    "minecraft:jungle_shelf": "叢林木展示架",
    "minecraft:jungle_stairs": "叢林木階梯",
    "minecraft:jungle_standing_sign": "叢林木告示牌",
    "minecraft:jungle_trapdoor": "叢林地板門",
    "minecraft:jungle_wall_sign": "叢林木牆上告示牌",
    "minecraft:kelp": "海帶",
    "minecraft:ladder": "梯子",
    "minecraft:lantern": "燈籠",
    "minecraft:lapis_block": "青金石方塊",
    "minecraft:lapis_ore": "青金石礦",
    "minecraft:large_amethyst_bud": "大型紫水晶芽",
    "minecraft:lava": "熔岩",
    "minecraft:leaf_litter": "枯葉",
    "minecraft:leaves": "樹葉",
    "minecraft:lectern": "講台",
    "minecraft:lever": "拉桿",
    "minecraft:light_block": "光源",
    "minecraft:light_blue_candle": "淺藍色蠟燭",
    "minecraft:light_blue_candle_cake": "蛋糕與淺藍色蠟燭",
    "minecraft:light_blue_concrete_double_slab": "淺藍色混凝土雙板",
    "minecraft:light_blue_concrete_slab": "淺藍色混凝土板",
    "minecraft:light_blue_concrete_stairs": "淺藍色混凝土階梯",
    "minecraft:light_blue_wool_double_slab": "淺藍色羊毛雙板",
    "minecraft:light_blue_wool_slab": "淺藍色羊毛板",
    "minecraft:light_blue_wool_stairs": "淺藍色羊毛階梯",
    "minecraft:light_gray_candle": "淺灰色蠟燭",
    "minecraft:light_gray_candle_cake": "蛋糕與淺灰色蠟燭",
    "minecraft:light_gray_concrete_double_slab": "淺灰色混凝土雙板",
    "minecraft:light_gray_concrete_slab": "淺灰色混凝土板",
    "minecraft:light_gray_concrete_stairs": "淺灰色混凝土階梯",
    "minecraft:light_gray_wool_double_slab": "淺灰色羊毛雙板",
    "minecraft:light_gray_wool_slab": "淺灰色羊毛板",
    "minecraft:light_gray_wool_stairs": "淺灰色羊毛階梯",
    "minecraft:light_weighted_pressure_plate": "輕型測重壓力板",
    "minecraft:lightning_rod": "避雷針",
    "minecraft:lime_candle": "淡黃綠色蠟燭",
    "minecraft:lime_candle_cake": "蛋糕與淡黃綠色蠟燭",
    "minecraft:lime_concrete_double_slab": "淡黃綠色混凝土雙板",
    "minecraft:lime_concrete_slab": "淡黃綠色混凝土板",
    "minecraft:lime_concrete_stairs": "淡黃綠色混凝土階梯",
    "minecraft:lime_wool_double_slab": "淡黃綠色羊毛雙板",
    "minecraft:lime_wool_slab": "淡黃綠色羊毛板",
    "minecraft:lime_wool_stairs": "淡黃綠色羊毛階梯",
    "minecraft:lit_blast_furnace": "燃燒的高爐",
    "minecraft:lit_deepslate_redstone_ore": "發光的深板岩紅石礦",
    "minecraft:lit_furnace": "燃燒的熔爐",
    "minecraft:lit_pumpkin": "南瓜燈",
    "minecraft:lit_redstone_lamp": "點亮的紅石燈",
    "minecraft:lit_redstone_ore": "發光的紅石礦",
    "minecraft:lit_smoker": "燃燒的煙燻爐",
    "minecraft:lodestone": "磁石",
    "minecraft:log": "原木",
    "minecraft:loom": "織布機",
    "minecraft:magenta_candle": "洋紅色蠟燭",
    "minecraft:magenta_candle_cake": "蛋糕與洋紅色蠟燭",
    "minecraft:magenta_concrete_double_slab": "洋紅色混凝土雙板",
    "minecraft:magenta_concrete_slab": "洋紅色混凝土板",
    "minecraft:magenta_concrete_stairs": "洋紅色混凝土階梯",
    "minecraft:magenta_wool_double_slab": "洋紅色羊毛雙板",
    "minecraft:magenta_wool_slab": "洋紅色羊毛板",
    "minecraft:magenta_wool_stairs": "洋紅色羊毛階梯",
    "minecraft:magma": "熔岩方塊",
    "minecraft:mangrove_button": "紅樹林木按鈕",
    "minecraft:mangrove_door": "紅樹林門",
    "minecraft:mangrove_double_slab": "紅樹林木雙板",
    "minecraft:mangrove_fence": "紅樹林柵欄",
    "minecraft:mangrove_fence_gate": "紅樹林柵欄門",
    "minecraft:mangrove_hanging_sign": "懸掛式紅樹林木告示牌",
    "minecraft:mangrove_leaves": "紅樹林樹葉",
    "minecraft:mangrove_log": "紅樹林原木",
    "minecraft:mangrove_planks": "紅樹林木材",
    "minecraft:mangrove_pressure_plate": "紅樹林木壓力板",
    "minecraft:mangrove_propagule": "紅樹林繁殖體",
    "minecraft:mangrove_roots": "紅樹林根",
    "minecraft:mangrove_shelf": "紅樹林木展示架",
    "minecraft:mangrove_slab": "紅樹林木板",
    "minecraft:mangrove_stairs": "紅樹林木階梯",
    "minecraft:mangrove_standing_sign": "紅樹林木告示牌",
    "minecraft:mangrove_trapdoor": "紅樹林地板門",
    "minecraft:mangrove_wall_sign": "紅樹林木牆上告示牌",
    "minecraft:mangrove_wood": "紅樹林木塊",
    "minecraft:medium_amethyst_bud": "中型紫水晶芽",
    "minecraft:melon_block": "西瓜",
    "minecraft:melon_stem": "西瓜莖",
    "minecraft:mob_spawner": "怪物生成器",
    "minecraft:monster_egg": "蛀蝕的石頭",
    "minecraft:moss_block": "青苔方塊",
    "minecraft:moss_carpet": "青苔地毯",
    "minecraft:mossy_cobblestone": "青苔鵝卵石",
    "minecraft:mossy_cobblestone_stairs": "青苔鵝卵石階梯",
    "minecraft:mossy_stone_brick_stairs": "青苔石磚階梯",
    "minecraft:mud": "泥",
    "minecraft:mud_brick_double_slab": "泥磚雙板",
    "minecraft:mud_brick_slab": "泥磚板",
    "minecraft:mud_brick_stairs": "泥磚階梯",
    "minecraft:mud_brick_wall": "泥磚牆",
    "minecraft:mud_bricks": "泥磚",
    "minecraft:muddy_mangrove_roots": "泥濘紅樹林根",
    "minecraft:mycelium": "菌絲土",
    "minecraft:nether_brick": "地獄磚",
    "minecraft:nether_brick_fence": "地獄磚柵欄",
    "minecraft:nether_brick_stairs": "地獄磚階梯",
    "minecraft:nether_gold_ore": "地獄金礦",
    "minecraft:nether_sprouts": "地獄芽",
    "minecraft:nether_wart": "地獄疙瘩",
    "minecraft:nether_wart_block": "地獄疙瘩方塊",
    "minecraft:netherite_block": "獄髓方塊",
    "minecraft:netherrack": "地獄石",
    "minecraft:netherreactor": "地獄反應核",
    "minecraft:normal_stone_stairs": "石階梯",
    "minecraft:noteblock": "音階盒",
    "minecraft:oak_hanging_sign": "懸掛式橡木告示牌",
    "minecraft:oak_shelf": "橡木展示架",
    "minecraft:oak_stairs": "橡木階梯",
    "minecraft:observer": "偵測器",
    "minecraft:obsidian": "黑曜石",
    "minecraft:ochre_froglight": "赭黃蛙光體",
    "minecraft:open_eyeblossom": "盛開的夜眼之花",
    "minecraft:orange_candle": "橙色蠟燭",
    "minecraft:orange_candle_cake": "蛋糕與橙色蠟燭",
    "minecraft:orange_concrete_double_slab": "橙色混凝土雙板",
    "minecraft:orange_concrete_slab": "橙色混凝土板",
    "minecraft:orange_concrete_stairs": "橙色混凝土階梯",
    "minecraft:orange_poplar_leaves": "橙色楊樹樹葉",
    "minecraft:orange_wool_double_slab": "橙色羊毛雙板",
    "minecraft:orange_wool_slab": "橙色羊毛板",
    "minecraft:orange_wool_stairs": "橙色羊毛階梯",
    "minecraft:oxidized_chiseled_copper": "氧化的鑿刻銅塊",
    "minecraft:oxidized_copper": "氧化的銅方塊",
    "minecraft:oxidized_copper_bars": "氧化的銅柵欄",
    "minecraft:oxidized_copper_bulb": "氧化的銅燈泡",
    "minecraft:oxidized_copper_chain": "氧化的銅鏈",
    "minecraft:oxidized_copper_chest": "氧化的銅儲物箱",
    "minecraft:oxidized_copper_door": "氧化的銅門",
    "minecraft:oxidized_copper_golem_statue": "氧化的銅方塊銅像",
    "minecraft:oxidized_copper_grate": "氧化的銅雕花格",
    "minecraft:oxidized_copper_lantern": "氧化的銅燈籠",
    "minecraft:oxidized_copper_trapdoor": "氧化的銅地板門",
    "minecraft:oxidized_cut_copper": "氧化的切製銅方塊",
    "minecraft:oxidized_cut_copper_slab": "氧化的切製銅半磚",
    "minecraft:oxidized_cut_copper_stairs": "氧化的切製銅階梯",
    "minecraft:oxidized_double_cut_copper_slab": "氧化的切製銅方塊雙板",
    "minecraft:oxidized_lightning_rod": "氧化的避雷針",
    "minecraft:packed_ice": "冰磚",
    "minecraft:packed_ice_brick_double_slab": "積冰磚雙板",
    "minecraft:packed_ice_brick_slab": "積冰磚板",
    "minecraft:packed_ice_brick_stairs": "積冰磚階梯",
    "minecraft:packed_ice_brick_wall": "積冰磚牆",
    "minecraft:packed_ice_bricks": "積冰磚",
    "minecraft:packed_mud": "泥坯",
    "minecraft:pale_hanging_moss": "蒼白垂苔",
    "minecraft:pale_moss_block": "蒼白青苔方塊",
    "minecraft:pale_moss_carpet": "蒼白青苔地毯",
    "minecraft:pale_oak_button": "蒼白橡木按鈕",
    "minecraft:pale_oak_door": "蒼白橡木門",
    "minecraft:pale_oak_double_slab": "蒼白橡木雙板",
    "minecraft:pale_oak_fence": "蒼白橡木柵欄",
    "minecraft:pale_oak_fence_gate": "蒼白橡木柵欄門",
    "minecraft:pale_oak_hanging_sign": "懸掛式蒼白橡木告示牌",
    "minecraft:pale_oak_leaves": "蒼白橡木樹葉",
    "minecraft:pale_oak_log": "蒼白橡木原木",
    "minecraft:pale_oak_planks": "蒼白橡木木材",
    "minecraft:pale_oak_pressure_plate": "蒼白橡木壓力板",
    "minecraft:pale_oak_sapling": "蒼白橡木樹苗",
    "minecraft:pale_oak_shelf": "蒼白橡木展示架",
    "minecraft:pale_oak_slab": "蒼白橡木半磚",
    "minecraft:pale_oak_stairs": "蒼白橡木階梯",
    "minecraft:pale_oak_standing_sign": "蒼白橡木告示牌",
    "minecraft:pale_oak_trapdoor": "蒼白橡木地板門",
    "minecraft:pale_oak_wall_sign": "蒼白橡木牆上告示牌",
    "minecraft:pale_oak_wood": "蒼白橡木木塊",
    "minecraft:pearlescent_froglight": "珠紫蛙光體",
    "minecraft:pink_candle": "粉紅色蠟燭",
    "minecraft:pink_candle_cake": "蛋糕與粉紅色蠟燭",
    "minecraft:pink_concrete_double_slab": "粉紅色混凝土雙板",
    "minecraft:pink_concrete_slab": "粉紅色混凝土板",
    "minecraft:pink_concrete_stairs": "粉紅色混凝土階梯",
    "minecraft:pink_petals": "粉紅色花瓣",
    "minecraft:pink_wool_double_slab": "粉紅色羊毛雙板",
    "minecraft:pink_wool_slab": "粉紅色羊毛板",
    "minecraft:pink_wool_stairs": "粉紅色羊毛階梯",
    "minecraft:piston": "活塞",
    "minecraft:pitcher_crop": "豬籠草作物",
    "minecraft:pitcher_plant": "豬籠草",
    "minecraft:planks": "木材",
    "minecraft:podzol": "灰壤",
    "minecraft:pointed_dripstone": "鐘乳石",
    "minecraft:polished_andesite_stairs": "拋光安山岩階梯",
    "minecraft:polished_basalt": "拋光玄武岩",
    "minecraft:polished_blackstone": "拋光黑石",
    "minecraft:polished_blackstone_brick_double_slab": "拋光黑石磚雙板",
    "minecraft:polished_blackstone_brick_slab": "拋光黑石磚板",
    "minecraft:polished_blackstone_brick_stairs": "拋光黑石磚階梯",
    "minecraft:polished_blackstone_brick_wall": "拋光黑石磚牆",
    "minecraft:polished_blackstone_bricks": "拋光黑石磚",
    "minecraft:polished_blackstone_button": "拋光黑石按鈕",
    "minecraft:polished_blackstone_double_slab": "拋光黑石雙板",
    "minecraft:polished_blackstone_pressure_plate": "拋光黑石壓力板",
    "minecraft:polished_blackstone_slab": "拋光黑石板",
    "minecraft:polished_blackstone_stairs": "拋光黑石階梯",
    "minecraft:polished_blackstone_wall": "拋光黑石牆",
    "minecraft:polished_calcite": "拋光方解石",
    "minecraft:polished_calcite_brick_double_slab": "拋光方解石磚雙板",
    "minecraft:polished_calcite_brick_slab": "拋光方解石磚板",
    "minecraft:polished_calcite_brick_stairs": "拋光方解石磚階梯",
    "minecraft:polished_calcite_brick_wall": "拋光方解石磚牆",
    "minecraft:polished_calcite_bricks": "拋光方解石磚",
    "minecraft:polished_calcite_double_slab": "拋光方解石雙板",
    "minecraft:polished_calcite_slab": "拋光方解石板",
    "minecraft:polished_calcite_stairs": "拋光方解石階梯",
    "minecraft:polished_calcite_wall": "拋光方解石牆",
    "minecraft:polished_cinnabar": "拋光朱砂塊",
    "minecraft:polished_cinnabar_double_slab": "拋光朱砂雙板",
    "minecraft:polished_cinnabar_slab": "拋光朱砂板",
    "minecraft:polished_cinnabar_stairs": "拋光朱砂階梯",
    "minecraft:polished_cinnabar_wall": "拋光朱砂牆",
    "minecraft:polished_deepslate": "拋光深板岩",
    "minecraft:polished_deepslate_double_slab": "拋光深板岩雙板",
    "minecraft:polished_deepslate_slab": "拋光深板岩板",
    "minecraft:polished_deepslate_stairs": "拋光深板岩階梯",
    "minecraft:polished_deepslate_wall": "拋光深板岩牆",
    "minecraft:polished_diorite_stairs": "拋光閃長岩階梯",
    "minecraft:polished_granite_stairs": "拋光花崗岩階梯",
    "minecraft:polished_sulfur": "拋光硫磺",
    "minecraft:polished_sulfur_double_slab": "拋光硫磺雙板",
    "minecraft:polished_sulfur_slab": "拋光硫磺板",
    "minecraft:polished_sulfur_stairs": "拋光硫磺階梯",
    "minecraft:polished_sulfur_wall": "拋光硫磺牆",
    "minecraft:polished_tuff": "拋光凝灰岩",
    "minecraft:polished_tuff_double_slab": "拋光凝灰岩雙板",
    "minecraft:polished_tuff_slab": "拋光凝灰岩板",
    "minecraft:polished_tuff_stairs": "拋光凝灰岩階梯",
    "minecraft:polished_tuff_wall": "拋光凝灰岩牆",
    "minecraft:poplar_button": "楊木按鈕",
    "minecraft:poplar_door": "楊木門",
    "minecraft:poplar_double_slab": "楊木雙板",
    "minecraft:poplar_fence": "楊木柵欄",
    "minecraft:poplar_fence_gate": "楊木柵欄門",
    "minecraft:poplar_hanging_sign": "懸掛式楊木告示牌",
    "minecraft:poplar_log": "楊樹原木",
    "minecraft:poplar_planks": "楊木材",
    "minecraft:poplar_pressure_plate": "楊木壓力板",
    "minecraft:poplar_sapling": "楊樹樹苗",
    "minecraft:poplar_shelf": "楊木展示架",
    "minecraft:poplar_slab": "楊木板",
    "minecraft:poplar_stairs": "楊木階梯",
    "minecraft:poplar_standing_sign": "楊木告示牌",
    "minecraft:poplar_trapdoor": "楊木地板門",
    "minecraft:poplar_wall_sign": "牆上的楊木告示牌",
    "minecraft:poplar_wood": "楊木塊",
    "minecraft:portal": "傳送門",
    "minecraft:potatoes": "馬鈴薯",
    "minecraft:potent_sulfur": "濃硫磺",
    "minecraft:powder_snow": "粉雪",
    "minecraft:powered_comparator": "已充能比較器",
    "minecraft:powered_repeater": "已充能中繼器",
    "minecraft:prismarine_bricks_stairs": "海磷石磚階梯",
    "minecraft:prismarine_stairs": "海磷石階梯",
    "minecraft:pumpkin": "南瓜",
    "minecraft:pumpkin_stem": "南瓜莖",
    "minecraft:purple_candle": "紫色蠟燭",
    "minecraft:purple_candle_cake": "蛋糕與紫色蠟燭",
    "minecraft:purple_concrete_double_slab": "紫色混凝土雙板",
    "minecraft:purple_concrete_slab": "紫色混凝土板",
    "minecraft:purple_concrete_stairs": "紫色混凝土階梯",
    "minecraft:purple_wool_double_slab": "紫色羊毛雙板",
    "minecraft:purple_wool_slab": "紫色羊毛板",
    "minecraft:purple_wool_stairs": "紫色羊毛階梯",
    "minecraft:purpur_stairs": "紫珀階梯",
    "minecraft:quartz_block": "石英方塊",
    "minecraft:quartz_bricks": "石英磚",
    "minecraft:quartz_ore": "地獄石英礦",
    "minecraft:quartz_stairs": "石英階梯",
    "minecraft:rail": "軌道",
    "minecraft:raw_copper_block": "粗銅方塊",
    "minecraft:raw_gold_block": "粗金方塊",
    "minecraft:raw_iron_block": "粗鐵方塊",
    "minecraft:red_candle": "紅色蠟燭",
    "minecraft:red_candle_cake": "蛋糕與紅色蠟燭",
    "minecraft:red_concrete_double_slab": "紅色混凝土雙板",
    "minecraft:red_concrete_slab": "紅色混凝土板",
    "minecraft:red_concrete_stairs": "紅色混凝土階梯",
    "minecraft:red_flower": "花朵",
    "minecraft:red_mushroom": "紅色蘑菇",
    "minecraft:red_mushroom_block": "紅色蘑菇方塊",
    "minecraft:red_nether_brick": "紅色地獄磚",
    "minecraft:red_nether_brick_stairs": "紅色地獄磚階梯",
    "minecraft:red_poplar_leaves": "紅色楊樹樹葉",
    "minecraft:red_sandstone": "紅沙岩",
    "minecraft:red_sandstone_stairs": "紅沙岩階梯",
    "minecraft:red_shrub": "紅色灌木",
    "minecraft:red_wool_double_slab": "紅色羊毛雙板",
    "minecraft:red_wool_slab": "紅色羊毛板",
    "minecraft:red_wool_stairs": "紅色羊毛階梯",
    "minecraft:redstone_block": "紅石方塊",
    "minecraft:redstone_lamp": "紅石燈",
    "minecraft:redstone_ore": "紅石礦",
    "minecraft:redstone_torch": "紅石火把",
    "minecraft:redstone_wire": "紅石塵",
    "minecraft:reeds": "甘蔗",
    "minecraft:reinforced_deepslate": "強化深板岩",
    "minecraft:repeating_command_block": "重複指令方塊",
    "minecraft:resin_block": "樹脂方塊",
    "minecraft:resin_brick_double_slab": "樹脂磚塊雙板",
    "minecraft:resin_brick_slab": "樹脂磚板",
    "minecraft:resin_brick_stairs": "樹脂磚階梯",
    "minecraft:resin_brick_wall": "樹脂磚牆",
    "minecraft:resin_bricks": "樹脂磚",
    "minecraft:resin_clump": "樹脂塊",
    "minecraft:respawn_anchor": "重生錨",
    "minecraft:sand": "沙",
    "minecraft:sandstone": "沙岩",
    "minecraft:sandstone_stairs": "沙岩階梯",
    "minecraft:scaffolding": "鷹架",
    "minecraft:sculk": "伏聆",
    "minecraft:sculk_catalyst": "伏聆觸媒",
    "minecraft:sculk_sensor": "伏聆振測器",
    "minecraft:sculk_shrieker": "伏聆嘯口",
    "minecraft:sculk_vein": "伏聆脈絡",
    "minecraft:seaLantern": "海燈籠",
    "minecraft:sea_pickle": "海鞘",
    "minecraft:shelf_mushroom": "架子蘑菇",
    "minecraft:short_dry_grass": "稀疏乾草",
    "minecraft:shroomlight": "菌光體",
    "minecraft:slime": "史萊姆方塊",
    "minecraft:small_amethyst_bud": "小型紫水晶芽",
    "minecraft:small_dripleaf_block": "小垂滴葉",
    "minecraft:smithing_table": "鍛造台",
    "minecraft:smoker": "煙燻爐",
    "minecraft:smooth_basalt": "平滑玄武岩",
    "minecraft:smooth_quartz_stairs": "平滑石英階梯",
    "minecraft:smooth_red_sandstone_stairs": "平滑紅沙岩階梯",
    "minecraft:smooth_sandstone_stairs": "平滑沙岩階梯",
    "minecraft:smooth_stone": "平滑石頭",
    "minecraft:sniffer_egg": "嗅探獸蛋",
    "minecraft:snow": "雪塊",
    "minecraft:snow_brick_double_slab": "雪磚雙板",
    "minecraft:snow_brick_slab": "雪磚板",
    "minecraft:snow_brick_stairs": "雪磚階梯",
    "minecraft:snow_brick_wall": "雪磚牆",
    "minecraft:snow_bricks": "雪磚",
    "minecraft:snow_layer": "雪",
    "minecraft:soul_campfire": "靈魂營火",
    "minecraft:soul_fire": "靈魂火",
    "minecraft:soul_lantern": "靈魂燈籠",
    "minecraft:soul_sand": "靈魂砂",
    "minecraft:soul_soil": "靈魂土",
    "minecraft:soul_torch": "靈魂火把",
    "minecraft:spore_blossom": "孢子花",
    "minecraft:spruce_button": "杉木按鈕",
    "minecraft:spruce_door": "杉木門",
    "minecraft:spruce_fence_gate": "杉木柵欄門",
    "minecraft:spruce_hanging_sign": "懸掛式杉木告示牌",
    "minecraft:spruce_pressure_plate": "杉木壓力板",
    "minecraft:spruce_shelf": "杉木展示架",
    "minecraft:spruce_stairs": "杉木階梯",
    "minecraft:spruce_standing_sign": "杉木告示牌",
    "minecraft:spruce_trapdoor": "杉木地板門",
    "minecraft:spruce_wall_sign": "杉木牆上告示牌",
    "minecraft:stained_hardened_clay": "陶土",
    "minecraft:standing_banner": "旗幟",
    "minecraft:standing_sign": "牌子",
    "minecraft:sticky_piston": "黏性活塞",
    "minecraft:stone_brick_stairs": "石磚階梯",
    "minecraft:stone_button": "石頭按鈕",
    "minecraft:stone_pressure_plate": "石製壓力板",
    "minecraft:stone_slab": "石板",
    "minecraft:stone_stairs": "鵝卵石階梯",
    "minecraft:stonebrick": "石磚",
    "minecraft:stonecutter": "切石機",
    "minecraft:stonecutter_block": "切石機",
    "minecraft:straw_bed": "稻草床舖",
    "minecraft:stripped_acacia_log": "剝皮相思樹原木",
    "minecraft:stripped_bamboo_block": "剝皮竹子方塊",
    "minecraft:stripped_birch_log": "剝皮樺樹原木",
    "minecraft:stripped_cherry_log": "剝皮櫻花樹原木",
    "minecraft:stripped_cherry_wood": "剝皮櫻花樹木塊",
    "minecraft:stripped_crimson_hyphae": "剝皮緋紅菌絲體",
    "minecraft:stripped_crimson_stem": "剝皮緋紅蕈柄",
    "minecraft:stripped_dark_oak_log": "剝皮黑橡樹原木",
    "minecraft:stripped_jungle_log": "剝皮叢林原木",
    "minecraft:stripped_mangrove_log": "剝皮紅樹林原木",
    "minecraft:stripped_mangrove_wood": "剝皮紅樹林木塊",
    "minecraft:stripped_oak_log": "剝皮橡樹原木",
    "minecraft:stripped_pale_oak_log": "剝皮蒼白橡木原木",
    "minecraft:stripped_pale_oak_wood": "剝皮蒼白橡木木塊",
    "minecraft:stripped_poplar_log": "剝皮楊樹原木",
    "minecraft:stripped_poplar_wood": "剝皮楊木塊",
    "minecraft:stripped_spruce_log": "剝皮杉木原木",
    "minecraft:stripped_warped_hyphae": "剝皮扭曲菌絲體",
    "minecraft:stripped_warped_stem": "剝皮扭曲蕈柄",
    "minecraft:structure_block": "結構方塊",
    "minecraft:structure_void": "結構空位",
    "minecraft:sulfur": "硫磺",
    "minecraft:sulfur_brick_double_slab": "硫磺磚雙板",
    "minecraft:sulfur_brick_slab": "硫磺磚板",
    "minecraft:sulfur_brick_stairs": "硫磺磚階梯",
    "minecraft:sulfur_brick_wall": "硫磺磚牆",
    "minecraft:sulfur_bricks": "硫磺磚",
    "minecraft:sulfur_double_slab": "硫磺雙板",
    "minecraft:sulfur_slab": "硫磺板",
    "minecraft:sulfur_spike": "硫磺尖刺",
    "minecraft:sulfur_stairs": "硫磺階梯",
    "minecraft:sulfur_wall": "硫磺牆",
    "minecraft:suspicious_gravel": "可疑的礫石",
    "minecraft:suspicious_sand": "可疑的沙",
    "minecraft:sweet_berry_bush": "甜莓灌木叢",
    "minecraft:tall_dry_grass": "茂密乾草",
    "minecraft:tallgrass": "稀疏青草",
    "minecraft:target": "標靶",
    "minecraft:tinted_glass": "遮光玻璃",
    "minecraft:tnt": "TNT",
    "minecraft:torch": "火把",
    "minecraft:torchflower": "火炬花",
    "minecraft:torchflower_crop": "火炬花作物",
    "minecraft:trapdoor": "橡木地板門",
    "minecraft:trapped_chest": "陷阱儲物箱",
    "minecraft:trial_spawner": "試煉生成器",
    "minecraft:tripWire": "絆線",
    "minecraft:tripwire_hook": "絆線鉤",
    "minecraft:tube_coral_wall_fan": "管珊瑚牆上風扇",
    "minecraft:tuff": "凝灰岩",
    "minecraft:tuff_brick_double_slab": "凝灰岩磚塊雙板",
    "minecraft:tuff_brick_slab": "凝灰岩磚板",
    "minecraft:tuff_brick_stairs": "凝灰岩磚階梯",
    "minecraft:tuff_brick_wall": "凝灰岩磚牆",
    "minecraft:tuff_bricks": "凝灰岩磚",
    "minecraft:tuff_double_slab": "凝灰岩雙板",
    "minecraft:tuff_slab": "凝灰岩板",
    "minecraft:tuff_stairs": "凝灰岩階梯",
    "minecraft:tuff_wall": "凝灰岩牆",
    "minecraft:turtle_egg": "海龜蛋",
    "minecraft:twisting_vines": "扭曲藤蔓",
    "minecraft:unlit_redstone_torch": "紅石火把",
    "minecraft:unpowered_comparator": "未充能比較器",
    "minecraft:unpowered_repeater": "未充能中繼器",
    "minecraft:vault": "保險庫",
    "minecraft:verdant_froglight": "蒼翠蛙光體",
    "minecraft:vine": "藤蔓",
    "minecraft:wall_banner": "牆上旗幟",
    "minecraft:wall_sign": "牆上告示牌",
    "minecraft:warped_button": "扭曲蕈木按鈕",
    "minecraft:warped_door": "扭曲蕈木門",
    "minecraft:warped_double_slab": "扭曲蕈木板",
    "minecraft:warped_fence": "扭曲蕈木柵欄",
    "minecraft:warped_fence_gate": "扭曲蕈木柵欄門",
    "minecraft:warped_fungus": "扭曲蕈菇",
    "minecraft:warped_hanging_sign": "懸掛式扭曲蕈木告示牌",
    "minecraft:warped_hyphae": "扭曲菌絲體",
    "minecraft:warped_nylium": "扭曲菌絲石",
    "minecraft:warped_planks": "扭曲蕈木材",
    "minecraft:warped_pressure_plate": "扭曲蕈木壓力板",
    "minecraft:warped_shelf": "扭曲蕈木展示架",
    "minecraft:warped_slab": "扭曲蕈木板",
    "minecraft:warped_stairs": "扭曲蕈木階梯",
    "minecraft:warped_standing_sign": "扭曲蕈木告示牌",
    "minecraft:warped_stem": "扭曲蕈柄",
    "minecraft:warped_trapdoor": "扭曲蕈木地板門",
    "minecraft:warped_wall_sign": "扭曲蕈木告示牌",
    "minecraft:warped_wart_block": "扭曲疙瘩塊",
    "minecraft:water": "水",
    "minecraft:waterlily": "蓮葉",
    "minecraft:waxed_chiseled_copper": "上蠟的鑿刻銅塊",
    "minecraft:waxed_copper": "上蠟的銅方塊",
    "minecraft:waxed_copper_bars": "上蠟的銅柵欄",
    "minecraft:waxed_copper_bulb": "上蠟的銅燈泡",
    "minecraft:waxed_copper_chain": "上蠟的銅鏈",
    "minecraft:waxed_copper_chest": "上蠟的銅儲物箱",
    "minecraft:waxed_copper_door": "上蠟的銅門",
    "minecraft:waxed_copper_golem_statue": "上蠟的銅像",
    "minecraft:waxed_copper_grate": "上蠟的銅雕花格",
    "minecraft:waxed_copper_lantern": "上蠟的銅燈籠",
    "minecraft:waxed_copper_trapdoor": "上蠟的銅地板門",
    "minecraft:waxed_cut_copper": "上蠟的切製銅方塊",
    "minecraft:waxed_cut_copper_slab": "上蠟的切製銅半磚",
    "minecraft:waxed_cut_copper_stairs": "上蠟的切製銅階梯",
    "minecraft:waxed_double_cut_copper_slab": "上蠟的切製銅方塊雙板",
    "minecraft:waxed_exposed_chiseled_copper": "上蠟的外露鑿刻銅塊",
    "minecraft:waxed_exposed_copper": "上蠟的外露銅塊",
    "minecraft:waxed_exposed_copper_bars": "上蠟的外露銅柵欄",
    "minecraft:waxed_exposed_copper_bulb": "上蠟的外露銅燈泡",
    "minecraft:waxed_exposed_copper_chain": "上蠟的外露銅鏈",
    "minecraft:waxed_exposed_copper_chest": "上蠟的外露銅儲物箱",
    "minecraft:waxed_exposed_copper_door": "上蠟的外露銅門",
    "minecraft:waxed_exposed_copper_golem_statue": "上蠟的外露銅像",
    "minecraft:waxed_exposed_copper_grate": "上蠟的外露銅雕花格",
    "minecraft:waxed_exposed_copper_lantern": "上蠟的外露銅燈籠",
    "minecraft:waxed_exposed_copper_trapdoor": "上蠟的外露銅地板門",
    "minecraft:waxed_exposed_cut_copper": "上蠟的外露切製銅方塊",
    "minecraft:waxed_exposed_cut_copper_slab": "上蠟的外露切製銅半磚",
    "minecraft:waxed_exposed_cut_copper_stairs": "上蠟的外露切製銅階梯",
    "minecraft:waxed_exposed_double_cut_copper_slab": "上蠟外露的切製銅方塊雙板",
    "minecraft:waxed_exposed_lightning_rod": "上蠟的外露避雷針",
    "minecraft:waxed_lightning_rod": "上蠟的避雷針",
    "minecraft:waxed_oxidized_chiseled_copper": "上蠟的氧化鑿刻銅塊",
    "minecraft:waxed_oxidized_copper": "上蠟的氧化銅方塊",
    "minecraft:waxed_oxidized_copper_bars": "上蠟的氧化銅柵欄",
    "minecraft:waxed_oxidized_copper_bulb": "上蠟的氧化銅燈泡",
    "minecraft:waxed_oxidized_copper_chain": "上蠟的氧化銅鏈",
    "minecraft:waxed_oxidized_copper_chest": "上蠟的氧化銅儲物箱",
    "minecraft:waxed_oxidized_copper_door": "上蠟的氧化銅門",
    "minecraft:waxed_oxidized_copper_golem_statue": "上蠟的氧化銅像",
    "minecraft:waxed_oxidized_copper_grate": "上蠟的氧化銅雕花格",
    "minecraft:waxed_oxidized_copper_lantern": "上蠟的氧化銅燈籠",
    "minecraft:waxed_oxidized_copper_trapdoor": "上蠟的氧化銅地板門",
    "minecraft:waxed_oxidized_cut_copper": "上蠟的氧化切製銅方塊",
    "minecraft:waxed_oxidized_cut_copper_slab": "上蠟的氧化切製銅半磚",
    "minecraft:waxed_oxidized_cut_copper_stairs": "上蠟的氧化切製銅階梯",
    "minecraft:waxed_oxidized_double_cut_copper_slab": "上蠟氧化的切製銅方塊雙板",
    "minecraft:waxed_oxidized_lightning_rod": "上蠟的氧化避雷針",
    "minecraft:waxed_weathered_chiseled_copper": "上蠟的風化鑿刻銅塊",
    "minecraft:waxed_weathered_copper": "上蠟的風化銅方塊",
    "minecraft:waxed_weathered_copper_bars": "上蠟的風化銅柵欄",
    "minecraft:waxed_weathered_copper_bulb": "上蠟的風化銅燈泡",
    "minecraft:waxed_weathered_copper_chain": "上蠟的風化銅鏈",
    "minecraft:waxed_weathered_copper_chest": "上蠟的風化銅儲物箱",
    "minecraft:waxed_weathered_copper_door": "上蠟的風化銅門",
    "minecraft:waxed_weathered_copper_golem_statue": "上蠟的風化銅像",
    "minecraft:waxed_weathered_copper_grate": "上蠟的風化銅雕花格",
    "minecraft:waxed_weathered_copper_lantern": "上蠟的風化銅燈籠",
    "minecraft:waxed_weathered_copper_trapdoor": "上蠟的風化銅地板門",
    "minecraft:waxed_weathered_cut_copper": "上蠟的風化切製銅方塊",
    "minecraft:waxed_weathered_cut_copper_slab": "上蠟的風化切製銅半磚",
    "minecraft:waxed_weathered_cut_copper_stairs": "上蠟的風化切製銅階梯",
    "minecraft:waxed_weathered_double_cut_copper_slab": "上蠟的風化切製銅方塊雙板",
    "minecraft:waxed_weathered_lightning_rod": "上蠟的風化避雷針",
    "minecraft:weathered_chiseled_copper": "風化的鑿刻銅塊",
    "minecraft:weathered_copper": "風化的銅方塊",
    "minecraft:weathered_copper_bars": "風化的銅柵欄",
    "minecraft:weathered_copper_bulb": "風化的銅燈泡",
    "minecraft:weathered_copper_chain": "風化的銅鏈",
    "minecraft:weathered_copper_chest": "風化的銅儲物箱",
    "minecraft:weathered_copper_door": "風化的銅門",
    "minecraft:weathered_copper_golem_statue": "風化的銅像",
    "minecraft:weathered_copper_grate": "風化的銅雕花格",
    "minecraft:weathered_copper_lantern": "風化的銅燈籠",
    "minecraft:weathered_copper_trapdoor": "風化的銅地板門",
    "minecraft:weathered_cut_copper": "風化的切製銅方塊",
    "minecraft:weathered_cut_copper_slab": "風化的切製銅半磚",
    "minecraft:weathered_cut_copper_stairs": "風化的切製銅階梯",
    "minecraft:weathered_double_cut_copper_slab": "風化的切製銅方塊雙板",
    "minecraft:weathered_lightning_rod": "風化的避雷針",
    "minecraft:web": "蜘蛛網",
    "minecraft:weeping_vines": "垂泣藤",
    "minecraft:wheat": "作物",
    "minecraft:white_candle": "白色蠟燭",
    "minecraft:white_candle_cake": "蛋糕與白色蠟燭",
    "minecraft:white_concrete_double_slab": "白色混凝土雙板",
    "minecraft:white_concrete_slab": "白色混凝土板",
    "minecraft:white_concrete_stairs": "白色混凝土階梯",
    "minecraft:white_wool_double_slab": "白色羊毛雙板",
    "minecraft:white_wool_slab": "白色羊毛板",
    "minecraft:white_wool_stairs": "白色羊毛階梯",
    "minecraft:wildflowers": "野花",
    "minecraft:wither_rose": "凋零玫瑰",
    "minecraft:wooden_button": "橡木按鈕",
    "minecraft:wooden_door": "木門",
    "minecraft:wooden_pressure_plate": "橡木壓力板",
    "minecraft:wooden_slab": "木板",
    "minecraft:wool": "羊毛",
    "minecraft:yellow_candle": "黃色蠟燭",
    "minecraft:yellow_candle_cake": "蛋糕與黃色蠟燭",
    "minecraft:yellow_concrete_double_slab": "黃色混凝土雙板",
    "minecraft:yellow_concrete_slab": "黃色混凝土板",
    "minecraft:yellow_concrete_stairs": "黃色混凝土階梯",
    "minecraft:yellow_flower": "花朵",
    "minecraft:yellow_poplar_leaves": "黃色楊樹樹葉",
    "minecraft:yellow_wool_double_slab": "黃色羊毛雙板",
    "minecraft:yellow_wool_slab": "黃色羊毛板",
    "minecraft:yellow_wool_stairs": "黃色羊毛階梯",
    "minecraft:stone": "石頭",
    "minecraft:grass_block": "青草方塊"
};

const BLOCK_MATERIAL_ZH = {
    oak: "橡木", spruce: "杉木", birch: "樺木", jungle: "叢林木", acacia: "相思木",
    dark_oak: "黑橡木", mangrove: "紅樹林木", cherry: "櫻花木", bamboo: "竹",
    pale_oak: "蒼白橡木", poplar: "白楊木", crimson: "緋紅", warped: "扭曲",
    stone: "石", cobblestone: "鵝卵石", mossy_cobblestone: "青苔鵝卵石",
    stone_brick: "石磚", mossy_stone_brick: "青苔石磚", cracked_stone_brick: "裂紋石磚",
    chiseled_stone_brick: "雕紋石磚", granite: "花崗岩", polished_granite: "拋光花崗岩",
    diorite: "閃長岩", polished_diorite: "拋光閃長岩", andesite: "安山岩",
    polished_andesite: "拋光安山岩", sandstone: "砂岩", red_sandstone: "紅砂岩",
    smooth_sandstone: "平滑砂岩", smooth_red_sandstone: "平滑紅砂岩",
    cut_sandstone: "切製砂岩", cut_red_sandstone: "切製紅砂岩",
    chiseled_sandstone: "雕紋砂岩", chiseled_red_sandstone: "雕紋紅砂岩",
    brick: "磚", nether_brick: "地獄磚", red_nether_brick: "紅地獄磚",
    quartz: "石英", smooth_quartz: "平滑石英", purpur: "紫珀",
    prismarine: "海磷石", prismarine_brick: "海磷石磚", dark_prismarine: "暗海磷石",
    end_stone_brick: "終界石磚", deepslate: "深板岩", cobbled_deepslate: "深板岩鵝卵石",
    polished_deepslate: "拋光深板岩", deepslate_brick: "深板岩磚",
    deepslate_tile: "深板岩瓦", blackstone: "黑石", polished_blackstone: "拋光黑石",
    polished_blackstone_brick: "拋光黑石磚", basalt: "玄武岩",
    tuff: "凝灰岩", polished_tuff: "拋光凝灰岩", tuff_brick: "凝灰岩磚",
    calcite: "方解石", mud_brick: "泥磚", resin_brick: "樹脂磚",
    cinnabar: "朱砂", cinnabar_brick: "朱砂磚", sulfur: "硫磺", sulfur_brick: "硫磺磚",
    copper: "銅", exposed_copper: "斑駁銅", weathered_copper: "風化銅",
    oxidized_copper: "氧化銅", waxed_copper: "上蠟銅", waxed_exposed_copper: "上蠟斑駁銅",
    waxed_weathered_copper: "上蠟風化銅", waxed_oxidized_copper: "上蠟氧化銅",
    cut_copper: "切製銅", exposed_cut_copper: "斑駁切製銅",
    weathered_cut_copper: "風化切製銅", oxidized_cut_copper: "氧化切製銅",
    iron: "鐵", gold: "金", diamond: "鑽石", emerald: "綠寶石",
    netherite: "獄髓", lapis: "青金石", coal: "煤炭", redstone: "紅石",
    amethyst: "紫水晶", obsidian: "黑曜石", ice: "冰", packed_ice: "浮冰",
    snow: "雪", mossy: "青苔", mushroom: "蘑菇", red_mushroom: "紅色蘑菇",
    brown_mushroom: "棕色蘑菇", nether_wart: "地獄疙瘩", warped_wart: "扭曲疙瘩",
    shroomlight: "蕈光體", froglight: "蛙光燈", ochre_froglight: "赭黃蛙光燈",
    verdant_froglight: "青翠蛙光燈", pearlescent_froglight: "珠光蛙光燈",
    glow_lichen: "螢光地衣", sculk: "伏聆", resin: "樹脂",
    white: "白色", orange: "橙色", magenta: "洋紅色", light_blue: "淺藍色",
    yellow: "黃色", lime: "淺綠色", pink: "粉紅色", gray: "灰色",
    light_gray: "淺灰色", silver: "淺灰色", cyan: "青色", purple: "紫色",
    blue: "藍色", brown: "棕色", green: "綠色", red: "紅色", black: "黑色"
};

const BLOCK_KIND_ZH = [
    ["_double_slab", "雙層半磚"], ["_slab", "半磚"], ["_stairs", "階梯"],
    ["_fence_gate", "柵欄門"], ["_fence", "柵欄"], ["_wall", "牆"],
    ["_trapdoor", "地板門"], ["_door", "門"], ["_pressure_plate", "壓力板"],
    ["_button", "按鈕"], ["_hanging_sign", "懸掛式告示牌"],
    ["_standing_sign", "告示牌"], ["_wall_sign", "牆上告示牌"], ["_sign", "告示牌"],
    ["_shelf", "櫃子"], ["_sapling", "樹苗"], ["_leaves", "樹葉"],
    ["_log", "原木"], ["_wood", "木材"], ["_planks", "木材"],
    ["_stem", "菌柄"], ["_hyphae", "菌絲"], ["_pane", "玻璃片"],
    ["_carpet", "地毯"], ["_wool", "羊毛"], ["_concrete_powder", "混凝土粉末"],
    ["_concrete", "混凝土"], ["_terracotta", "陶土"],
    ["_glazed_terracotta", "釉陶"], ["_stained_glass", "染色玻璃"],
    ["_shulker_box", "界伏盒"], ["_candle", "蠟燭"], ["_bed", "床"],
    ["_banner", "旗幟"], ["_coral_block", "珊瑚方塊"], ["_coral_fan", "珊瑚扇"],
    ["_coral", "珊瑚"], ["_ore", "礦石"], ["_block", "方塊"],
    ["_bricks", "磚"], ["_tiles", "瓦"], ["_pillar", "柱"]
];

function getBlockDisplayName(typeId) {
    if (!typeId) return "未知方塊";
    if (BLOCK_NAME_ZH_EXACT[typeId]) return BLOCK_NAME_ZH_EXACT[typeId];
    if (BLOCK_NAME_ZH_LANG[typeId]) return BLOCK_NAME_ZH_LANG[typeId];
    const bare = typeId.replace(/^minecraft:/, "");
    for (const [suffix, kind] of BLOCK_KIND_ZH) {
        if (!bare.endsWith(suffix)) continue;
        const material = bare.slice(0, -suffix.length);
        const materialZh = BLOCK_MATERIAL_ZH[material] ??
            BLOCK_NAME_ZH_EXACT[`minecraft:${material}`];
        if (materialZh) return materialZh + kind;
    }
    if (BLOCK_MATERIAL_ZH[bare]) return BLOCK_MATERIAL_ZH[bare];
    // 組合不出來時才退回 ID，避免顯示空白。
    return bare;
}

function blockMatchesQuery(typeId, query) {
    if (!query) return true;
    const q = query.trim().toLowerCase();
    return typeId.toLowerCase().includes(q) ||
        getBlockDisplayName(typeId).includes(query.trim());
}

const BLOCK_ICON_OVERRIDES = {
    // 這些方塊沒有可直接當表單圖示的原版貼圖，不覆寫會顯示紫黑格子。
    "minecraft:campfire": "textures/items/campfire",
    "minecraft:soul_campfire": "textures/items/soul_campfire",
    "minecraft:water": "textures/items/bucket_water",
    "minecraft:flowing_water": "textures/items/bucket_water",
    "minecraft:lava": "textures/items/bucket_lava",
    "minecraft:flowing_lava": "textures/items/bucket_lava",
    "minecraft:air": "textures/items/bucket_empty",
    "custom:block_counter": "textures/items/block_counter_icon",
    "custom:block_counter_tool": "textures/items/block_counter_icon",
    "custom:block_counter_selector": "textures/items/block_counter_selector_icon",
    "custom:block_counter_checker": "textures/items/block_counter_checker_icon",
    "minecraft:allow": "textures/blocks/bedrock",
    "minecraft:deny": "textures/blocks/bedrock",
    "minecraft:border_block": "textures/blocks/bedrock",
    "minecraft:camera": "textures/blocks/bedrock",
    "minecraft:light_block": "textures/blocks/glowstone",
    "minecraft:barrier": "textures/blocks/bedrock",
    "minecraft:structure_void": "textures/blocks/bedrock",
    "minecraft:fire": "textures/items/flint_and_steel",
    "minecraft:soul_fire": "textures/items/flint_and_steel",
    "minecraft:jungle_leaves": "textures/blocks/leaves_jungle_opaque",
    "minecraft:oak_leaves": "textures/blocks/leaves_oak_opaque",
    "minecraft:spruce_leaves": "textures/blocks/leaves_spruce_opaque",
    "minecraft:birch_leaves": "textures/blocks/leaves_birch_opaque",
    "minecraft:acacia_leaves": "textures/blocks/leaves_acacia_opaque",
    "minecraft:dark_oak_leaves": "textures/blocks/leaves_big_oak_opaque"
};

function getBlockIconPath(typeId, permutation) {
    if (BLOCK_ICON_OVERRIDES[typeId]) return BLOCK_ICON_OVERRIDES[typeId];
    const textureIndex = getTextureIndexForBlock(typeId, permutation);
    return BLOCK_TEXTURE_ICON_PATHS[textureIndex] ?? BLOCK_TEXTURE_ICON_PATHS[UNKNOWN_TEXTURE_INDEX];
}

const HOLOGRAM_SHAPE = {
    FULL: 0,
    SLAB_BOTTOM: 1,
    SLAB_TOP: 2,
    THIN_SURFACE: 3,
    STAIRS_BOTTOM: 4,
    STAIRS_TOP: 5,
    WALL: 6,
    FENCE: 7,
    PANE: 8,
    DOOR: 9,
    TRAPDOOR_BOTTOM: 10,
    TRAPDOOR_TOP: 11,
    TRAPDOOR_OPEN: 12,
    BUTTON: 13,
    TORCH: 14,
    RAIL: 15,
    SIGN: 16,
    CHAIN: 17,
    FENCE_GATE: 18,
    LANTERN: 19,
    PLANT: 20,
    SCAFFOLDING: 21,
    WALL_SIGN: 22,
    WALL_TORCH: 23,
    PRESSURE_PLATE: 24,
    BUSH: 25,
    CHEST: 26,
    SHELF: 27,
    CAMPFIRE: 28
};

const HOLOGRAM_DIRECTION_YAW = { south: 0, west: 90, north: 180, east: 270 };
const LEGACY_STAIR_DIRECTIONS = ["east", "west", "south", "north"];
const CROSS_SHAPE_BLOCK_IDS = new Set([
    "minecraft:short_grass", "minecraft:tall_grass", "minecraft:fern", "minecraft:large_fern",
    "minecraft:dead_bush", "minecraft:dandelion", "minecraft:poppy", "minecraft:blue_orchid",
    "minecraft:allium", "minecraft:azure_bluet", "minecraft:red_tulip", "minecraft:orange_tulip",
    "minecraft:white_tulip", "minecraft:pink_tulip", "minecraft:oxeye_daisy", "minecraft:cornflower",
    "minecraft:lily_of_the_valley", "minecraft:wither_rose", "minecraft:torchflower",
    "minecraft:red_mushroom", "minecraft:brown_mushroom", "minecraft:crimson_fungus",
    "minecraft:warped_fungus", "minecraft:crimson_roots", "minecraft:warped_roots"
]);

function getHologramShape(typeId, permutation, projectionRotation, neighborConnections = null) {
    const states = permutation ? permutation.getAllStates() : {};
    const stateValue = (...keys) => {
        for (const key of keys) {
            if (states[key] !== undefined) return states[key];
            if (states[`minecraft:${key}`] !== undefined) return states[`minecraft:${key}`];
        }
        return undefined;
    };
    const isEnabled = (value) => value === true || value === 1 || value === "true";
    const isTopHalf = () => {
        const half = stateValue("vertical_half");
        return half === "top" || isEnabled(stateValue("top_slot_bit", "upside_down_bit"));
    };

    let shapeIndex = HOLOGRAM_SHAPE.FULL;
    if (typeId.includes("double") && typeId.endsWith("_slab")) {
        shapeIndex = HOLOGRAM_SHAPE.FULL;
    } else if (typeId.endsWith("_slab") || typeId === "minecraft:wooden_slab" || typeId === "minecraft:stone_block_slab") {
        shapeIndex = isTopHalf() ? HOLOGRAM_SHAPE.SLAB_TOP : HOLOGRAM_SHAPE.SLAB_BOTTOM;
    } else if (typeId.endsWith("_stairs")) {
        shapeIndex = isTopHalf() ? HOLOGRAM_SHAPE.STAIRS_TOP : HOLOGRAM_SHAPE.STAIRS_BOTTOM;
    } else if (typeId.endsWith("_wall")) {
        shapeIndex = HOLOGRAM_SHAPE.WALL;
    } else if (typeId.endsWith("_fence_gate") || typeId === "minecraft:fence_gate") {
        shapeIndex = HOLOGRAM_SHAPE.FENCE_GATE;
    } else if (typeId.endsWith("_fence")) {
        shapeIndex = HOLOGRAM_SHAPE.FENCE;
    } else if (typeId.endsWith("_pane") || typeId === "minecraft:iron_bars") {
        shapeIndex = HOLOGRAM_SHAPE.PANE;
    } else if (
        typeId.endsWith("_carpet") ||
        typeId === "minecraft:snow_layer" || typeId === "minecraft:redstone_wire" ||
        typeId === "minecraft:tripwire"
    ) {
        shapeIndex = HOLOGRAM_SHAPE.THIN_SURFACE;
    } else if (typeId.endsWith("_pressure_plate")) {
        shapeIndex = HOLOGRAM_SHAPE.PRESSURE_PLATE;
    } else if (typeId.endsWith("_door")) {
        shapeIndex = HOLOGRAM_SHAPE.DOOR;
    } else if (typeId.endsWith("_trapdoor") || typeId === "minecraft:trapdoor") {
        shapeIndex = isEnabled(stateValue("open_bit", "open")) ? HOLOGRAM_SHAPE.TRAPDOOR_OPEN :
            isTopHalf() ? HOLOGRAM_SHAPE.TRAPDOOR_TOP : HOLOGRAM_SHAPE.TRAPDOOR_BOTTOM;
    } else if (typeId.endsWith("_button") || typeId === "minecraft:lever") {
        shapeIndex = HOLOGRAM_SHAPE.BUTTON;
    } else if (typeId.includes("wall_torch") ||
        ["north", "south", "east", "west"].includes(stateValue("torch_facing_direction"))) {
        shapeIndex = HOLOGRAM_SHAPE.WALL_TORCH;
    } else if (typeId.endsWith("_torch") || typeId === "minecraft:torch" || typeId === "minecraft:end_rod") {
        shapeIndex = HOLOGRAM_SHAPE.TORCH;
    } else if (typeId.endsWith("_rail") || typeId === "minecraft:rail") {
        shapeIndex = HOLOGRAM_SHAPE.RAIL;
    } else if (typeId.endsWith("_wall_sign") || typeId === "minecraft:wall_sign") {
        shapeIndex = HOLOGRAM_SHAPE.WALL_SIGN;
    } else if (typeId.endsWith("_sign") || typeId.endsWith("_hanging_sign")) {
        shapeIndex = HOLOGRAM_SHAPE.SIGN;
    } else if (typeId === "minecraft:chain") {
        shapeIndex = HOLOGRAM_SHAPE.CHAIN;
    } else if (typeId === "minecraft:lantern" || typeId.endsWith("_lantern")) {
        shapeIndex = HOLOGRAM_SHAPE.LANTERN;
    } else if (typeId.endsWith("_shelf")) {
        shapeIndex = HOLOGRAM_SHAPE.SHELF;
    } else if (typeId.endsWith("campfire")) {
        shapeIndex = HOLOGRAM_SHAPE.CAMPFIRE;
    } else if (["minecraft:chest", "minecraft:trapped_chest", "minecraft:ender_chest"].includes(typeId) || typeId.endsWith("copper_chest")) {
        shapeIndex = HOLOGRAM_SHAPE.CHEST;
    } else if (typeId === "minecraft:azalea" || typeId === "minecraft:flowering_azalea") {
        shapeIndex = HOLOGRAM_SHAPE.BUSH;
    } else if (CROSS_SHAPE_BLOCK_IDS.has(typeId) || typeId.endsWith("_sapling") || typeId.endsWith("_flower")) {
        shapeIndex = HOLOGRAM_SHAPE.PLANT;
    }

    let direction = stateValue("cardinal_direction", "facing_direction", "block_face", "torch_facing_direction");
    const legacyStairDirection = stateValue("weirdo_direction");
    if (typeof legacyStairDirection === "number") {
        direction = LEGACY_STAIR_DIRECTIONS[legacyStairDirection] ?? direction;
    }
    if (typeof direction === "number") {
        direction = ({ 2: "north", 3: "south", 4: "west", 5: "east" })[direction] ?? "south";
    }
    const yaw = HOLOGRAM_DIRECTION_YAW[direction] ?? 0;
    // Bedrock rail_direction 是數字：0 南北、1 東西、2 上升東、3 上升西、
    // 4 上升北、5 上升南、6 東南彎、7 西南彎、8 西北彎、9 東北彎。
    const railDirection = stateValue("rail_direction");
    const railDirNum = typeof railDirection === "number" ? railDirection :
        ({ north_south: 0, east_west: 1, ascending_east: 2, ascending_west: 3,
           ascending_north: 4, ascending_south: 5 }[railDirection] ?? 0);
    const railYaw = [1, 2, 3].includes(railDirNum) ? 90 :
        railDirNum === 6 ? 0 : railDirNum === 7 ? 90 : railDirNum === 8 ? 180 : railDirNum === 9 ? 270 : 0;
    const railCurved = railDirNum >= 6;
    const rotatesWithFacing = [
        HOLOGRAM_SHAPE.STAIRS_BOTTOM, HOLOGRAM_SHAPE.STAIRS_TOP,
        HOLOGRAM_SHAPE.FENCE_GATE, HOLOGRAM_SHAPE.DOOR, HOLOGRAM_SHAPE.TRAPDOOR_OPEN, HOLOGRAM_SHAPE.BUTTON,
        HOLOGRAM_SHAPE.TORCH, HOLOGRAM_SHAPE.WALL_TORCH, HOLOGRAM_SHAPE.RAIL, HOLOGRAM_SHAPE.SIGN, HOLOGRAM_SHAPE.WALL_SIGN
    ].includes(shapeIndex);

    // 連接方向以「複製來源座標」為準算好，再依投影旋轉角度轉到世界方向。
    // 柵欄與玻璃窗格的連接不是 permutation 狀態，必須由呼叫端依剪貼簿鄰居傳入，
    // 否則只會顯示中間柱子、沒有橫桿；牆則可退回讀 wall_connection_type_* 狀態。
    const sourceConnections = {};
    for (const directionName of ["north", "south", "east", "west"]) {
        if (neighborConnections) {
            sourceConnections[directionName] = neighborConnections[directionName] ? 1 : 0;
            continue;
        }
        const connection = stateValue(
            `wall_connection_type_${directionName}`,
            `connection_type_${directionName}`,
            `${directionName}_connection`,
            directionName
        );
        sourceConnections[directionName] = connection === undefined ? 0 :
            (connection === "none" || connection === "false" ? 0 :
                (typeof connection === "number" ? Number(connection !== 0) : (isEnabled(connection) || typeof connection === "string" ? 1 : 0)));
    }
    const connections = { north: 0, south: 0, east: 0, west: 0 };
    const rot = ((projectionRotation % 4) + 4) % 4;
    for (const directionName of ["north", "south", "east", "west"]) {
        connections[rotateHorizontalValue(directionName, rot)] = sourceConnections[directionName];
    }

    let finalYaw = rotatesWithFacing
        ? ((shapeIndex === HOLOGRAM_SHAPE.RAIL ? railYaw : yaw) + projectionRotation * 90) % 360 : 0;
    if ([HOLOGRAM_SHAPE.DOOR, HOLOGRAM_SHAPE.TRAPDOOR_OPEN].includes(shapeIndex)) {
        // cardinal_direction 是鉸鏈軸方向，門板平面與它平行，所以要再轉 90 度。
        // 柵欄門的幾何本來就沿 X 軸展開，與基礎朝向表一致，不需要額外 +90 (1.4.21 起移除)。
        finalYaw = (finalYaw + 90) % 360;
    }
    if ([HOLOGRAM_SHAPE.BUTTON, HOLOGRAM_SHAPE.WALL_SIGN].includes(shapeIndex)) {
        // facing 是朝外方向，幾何面板在北緣，要轉 180 度才貼到正確牆面。
        finalYaw = (finalYaw + 180) % 360;
    }
    if (shapeIndex === HOLOGRAM_SHAPE.FENCE_GATE && isEnabled(stateValue("open_bit", "open"))) {
        finalYaw = (finalYaw + 90) % 360;
    }
    if (shapeIndex === HOLOGRAM_SHAPE.DOOR && isEnabled(stateValue("open_bit", "open"))) {
        // 開著的門板與關閉時垂直；鉸鏈在右側時往反方向轉。
        const hingeRight = isEnabled(stateValue("door_hinge_bit"));
        finalYaw = (finalYaw + (hingeRight ? 270 : 90)) % 360;
    }
    return { shapeIndex, yaw: finalYaw, connections, railCurved };
}

function sendUnknownTextureDiagnostics(player, unknownTypes, label = "材質診斷") {
    const sortedTypes = [...new Set(unknownTypes)].sort();
    const chunkSize = 4;
    const chunkCount = Math.ceil(sortedTypes.length / chunkSize);
    for (let offset = 0; offset < sortedTypes.length; offset += chunkSize) {
        const chunkIndex = Math.floor(offset / chunkSize) + 1;
        const types = sortedTypes.slice(offset, offset + chunkSize).join(", ");
        player.sendMessage(`§c[${label} ${chunkIndex}/${chunkCount}] 找不到材質索引 (${sortedTypes.length} 種)：${types}`);
    }
}

/**
 * 依方塊 typeId 找出對應的材質索引；找不到時回傳診斷貼圖索引。
 */
const LEGACY_WOOD_TYPES = ["oak", "spruce", "birch", "jungle", "acacia", "dark_oak"];
const CARPET_COLOR_NAMES = [
    "white", "orange", "magenta", "light_blue", "yellow", "lime", "pink", "gray",
    "silver", "cyan", "purple", "blue", "brown", "green", "red", "black"
];
const LEGACY_BLOCK_TEXTURE_DEFAULTS = {
    "minecraft:planks": 12,
    "minecraft:wooden_door": 136,
    "minecraft:wooden_button": 12,
    "minecraft:bed": 209,
    "minecraft:carpet": 37
};
const SANDSTONE_FACE_TEXTURES = {
    "minecraft:sandstone": { side: 259, top: 273, bottom: 274 },
    "minecraft:cut_sandstone": { side: 288, top: 273, bottom: 274 },
    "minecraft:chiseled_sandstone": { side: 288, top: 273, bottom: 274 },
    "minecraft:smooth_sandstone": { side: 289, top: 273, bottom: 274 },
    "minecraft:red_sandstone": { side: 260, top: 275, bottom: 276 },
    "minecraft:cut_red_sandstone": { side: 290, top: 275, bottom: 276 },
    "minecraft:chiseled_red_sandstone": { side: 290, top: 275, bottom: 276 },
    "minecraft:smooth_red_sandstone": { side: 291, top: 275, bottom: 276 }
};

const DOOR_TEXTURE_PAIRS = {
    "minecraft:wooden_door": [136, 147],
    "minecraft:oak_door": [136, 147],
    "minecraft:spruce_door": [137, 148],
    "minecraft:birch_door": [138, 149],
    "minecraft:jungle_door": [139, 150],
    "minecraft:acacia_door": [140, 151],
    "minecraft:dark_oak_door": [141, 152],
    "minecraft:iron_door": [142, 153],
    "minecraft:bamboo_door": [186, 187],
    "minecraft:cherry_door": [188, 189],
    "minecraft:mangrove_door": [190, 191],
    "minecraft:pale_oak_door": [192, 193],
    "minecraft:poplar_door": [194, 195],
    "minecraft:crimson_door": [196, 197],
    "minecraft:warped_door": [198, 199],
    "minecraft:copper_door": [201, 202],
    "minecraft:waxed_copper_door": [201, 202],
    "minecraft:exposed_copper_door": [203, 204],
    "minecraft:waxed_exposed_copper_door": [203, 204],
    "minecraft:weathered_copper_door": [205, 206],
    "minecraft:waxed_weathered_copper_door": [205, 206],
    "minecraft:oxidized_copper_door": [207, 208],
    "minecraft:waxed_oxidized_copper_door": [207, 208]
};

function getLegacyWoodType(permutation) {
    if (!permutation) return null;

    const states = permutation.getAllStates();
    const woodType = states.wood_type ?? states["minecraft:wood_type"];
    if (typeof woodType === "number") {
        return LEGACY_WOOD_TYPES[woodType] ?? null;
    }
    if (typeof woodType !== "string") return null;

    const normalized = woodType.toLowerCase();
    if (normalized === "big_oak") return "dark_oak";
    return LEGACY_WOOD_TYPES.includes(normalized) ? normalized : null;
}

function getColorNameFromPermutation(permutation) {
    if (!permutation) return null;

    const states = permutation.getAllStates();
    const color = states.color ?? states["minecraft:color"];
    if (typeof color === "number") return CARPET_COLOR_NAMES[color] ?? null;
    if (typeof color !== "string") return null;

    const normalized = color.toLowerCase();
    if (normalized === "light_gray") return "silver";
    return CARPET_COLOR_NAMES.includes(normalized) ? normalized : null;
}

function getTextureIndexForBlock(typeId, permutation) {
    if (!typeId) return UNKNOWN_TEXTURE_INDEX;

    if (permutation) {
        const states = permutation.getAllStates();
        const woodType = getLegacyWoodType(permutation);

        if (typeId === "minecraft:planks" && woodType) {
            const plankId = `minecraft:${woodType}_planks`;
            if (BLOCK_TEXTURE_INDEX_MAP.has(plankId)) return BLOCK_TEXTURE_INDEX_MAP.get(plankId);
        }

        if (typeId === "minecraft:wooden_door" && woodType) {
            const doorId = woodType === "oak"
                ? "minecraft:door_wood_lower"
                : `minecraft:door_${woodType}_lower`;
            if (BLOCK_TEXTURE_INDEX_MAP.has(doorId)) return BLOCK_TEXTURE_INDEX_MAP.get(doorId);
        }

        if (typeId === "minecraft:wooden_button" && woodType) {
            const plankId = `minecraft:${woodType}_planks`;
            if (BLOCK_TEXTURE_INDEX_MAP.has(plankId)) return BLOCK_TEXTURE_INDEX_MAP.get(plankId);
        }

        if (typeId === "minecraft:bed") {
            const colorName = getColorNameFromPermutation(permutation);
            const colorIndex = CARPET_COLOR_NAMES.indexOf(colorName);
            if (colorIndex >= 0) return 209 + colorIndex;
        }

        if (typeId === "minecraft:carpet") {
            const colorName = getColorNameFromPermutation(permutation);
            const woolColor = colorName === "silver" ? "light_gray" : colorName;
            if (woolColor && BLOCK_TEXTURE_INDEX_MAP.has(`minecraft:${woolColor}_wool`)) {
                return BLOCK_TEXTURE_INDEX_MAP.get(`minecraft:${woolColor}_wool`);
            }
        }
    }

    if (LEGACY_BLOCK_TEXTURE_DEFAULTS[typeId] !== undefined) {
        return LEGACY_BLOCK_TEXTURE_DEFAULTS[typeId];
    }

    if (DOOR_TEXTURE_PAIRS[typeId]) {
        const states = permutation ? permutation.getAllStates() : {};
        const upperBit = states.upper_block_bit ?? states["minecraft:upper_block_bit"];
        const pair = DOOR_TEXTURE_PAIRS[typeId];
        return upperBit === true || upperBit === 1 ? pair[1] : pair[0];
    }

    if (BLOCK_TEXTURE_INDEX_MAP.has(typeId)) return BLOCK_TEXTURE_INDEX_MAP.get(typeId);

    const aliasId = resolveNonFullBlockAlias(typeId);
    if (aliasId && BLOCK_TEXTURE_INDEX_MAP.has(aliasId)) return BLOCK_TEXTURE_INDEX_MAP.get(aliasId);

    return UNKNOWN_TEXTURE_INDEX;
}

function getTextureFacesForBlock(typeId, permutation) {
    const baseIndex = getTextureIndexForBlock(typeId, permutation);
    const faces = { side: baseIndex, top: baseIndex, bottom: baseIndex, multiFace: false };
    const states = permutation ? permutation.getAllStates() : {};

    if (SANDSTONE_FACE_TEXTURES[typeId]) {
        Object.assign(faces, SANDSTONE_FACE_TEXTURES[typeId]);
        faces.multiFace = true;
    } else if (typeId === "minecraft:cactus") {
        faces.top = 241;
        faces.bottom = 242;
        faces.multiFace = true;
    } else if (typeId === "minecraft:chest" || typeId === "minecraft:trapped_chest") {
        faces.top = 244;
        faces.multiFace = true;
    } else if (typeId === "minecraft:ender_chest") {
        faces.top = 246;
        faces.multiFace = true;
    } else if (typeId.endsWith("copper_chest")) {
        const stage = typeId.replace("minecraft:", "").replace(/^waxed_/, "");
        faces.top = { "copper_chest": 603, "exposed_copper_chest": 604,
                      "weathered_copper_chest": 605, "oxidized_copper_chest": 606 }[stage] ?? baseIndex;
        faces.multiFace = true;
    } else if (typeId === "minecraft:barrel") {
        faces.top = 248;
        faces.multiFace = true;
    } else if (typeId === "minecraft:composter") {
        faces.top = 250;
        faces.multiFace = true;
    } else if (typeId === "minecraft:observer") {
        faces.top = 254;
        faces.multiFace = true;
    } else if (typeId === "minecraft:jukebox") {
        faces.top = 256;
        faces.multiFace = true;
    } else if (typeId === "minecraft:hopper") {
        faces.top = 258;
        faces.multiFace = true;
    } else if (typeId === "minecraft:tnt") {
        faces.top = 143;
        faces.bottom = 144;
        faces.side = 133;
        faces.multiFace = true;
    } else if (typeId === "minecraft:enchanting_table") {
        faces.top = 145;
        faces.bottom = 146;
        faces.side = 134;
        faces.multiFace = true;
    } else if (typeId === "minecraft:bookshelf") {
        faces.top = 12;
        faces.bottom = 12;
        faces.side = 58;
        faces.multiFace = true;
    } else if (typeId === "minecraft:bed") {
        faces.top = baseIndex;
        faces.bottom = 12;
        faces.side = baseIndex;
        faces.multiFace = true;
    } else if (typeId === "minecraft:pale_moss_carpet") {
        faces.top = 184;
        faces.bottom = 184;
        faces.side = 185;
        faces.multiFace = true;
    } else if (typeId === "minecraft:grass_block") {
        faces.top = 225;
        faces.bottom = 8;
        faces.multiFace = true;
    } else if (typeId.endsWith("_log")) {
        const logTopIndex = {
            "minecraft:oak_log": 226,
            "minecraft:spruce_log": 227,
            "minecraft:birch_log": 228,
            "minecraft:jungle_log": 229,
            "minecraft:acacia_log": 230,
            "minecraft:dark_oak_log": 231
        }[typeId];
        if (logTopIndex !== undefined) {
            faces.top = logTopIndex;
            faces.bottom = logTopIndex;
            faces.multiFace = true;
        }
    } else if (typeId === "minecraft:furnace") {
        faces.top = 232;
        faces.bottom = 232;
        faces.multiFace = true;
    } else if (typeId === "minecraft:crafting_table") {
        faces.top = 233;
        faces.bottom = 12;
        faces.multiFace = true;
    } else if (typeId === "minecraft:hay_block") {
        faces.top = 234;
        faces.bottom = 234;
        faces.multiFace = true;
    } else if (typeId === "minecraft:melon_block") {
        faces.top = 235;
        faces.bottom = 235;
        faces.multiFace = true;
    } else if (typeId === "minecraft:pumpkin" || typeId === "minecraft:carved_pumpkin") {
        faces.top = 236;
        faces.bottom = 236;
        faces.multiFace = true;
    } else if (typeId === "minecraft:mycelium") {
        faces.top = 237;
        faces.bottom = 8;
        faces.multiFace = true;
    } else if (typeId === "minecraft:podzol") {
        faces.top = 238;
        faces.bottom = 8;
        faces.multiFace = true;
    } else if (typeId === "minecraft:scaffolding") {
        faces.top = 549;
        faces.bottom = 550;
        faces.multiFace = true;
    } else if (typeId === "minecraft:quartz_block") {
        faces.top = 239;
        faces.bottom = 239;
        faces.multiFace = true;
    }
    // 門的上下半貼圖已由 getTextureIndexForBlock 依 upper_block_bit 選好，
    // 不可再開 multiFace，否則會多畫一層完整方塊外殼蓋住門板。

    return faces;
}

// ==========================================
// 1-2b. 明確指定的方塊備援字典 (BLOCK_FALLBACK_MAP)
//      優先權最高：這裡列出的方塊一律直接用指定的完整方塊材質顯示，
//      不需要再靠下面的自動後綴推算。之後要手動微調某個方塊的
//      投影材質，就直接改這裡最快。
// ==========================================
const BLOCK_FALLBACK_MAP = {
    // --- 木頭家具類 (不是靠後綴推算得出的特殊方塊) ---
    "minecraft:bed": "minecraft:white_wool",
    "minecraft:flower_pot": "minecraft:oak_planks",
    "minecraft:cauldron": "minecraft:iron_block",
    "minecraft:lectern": "minecraft:oak_planks",
    "minecraft:campfire": "minecraft:oak_log",
    "minecraft:soul_campfire": "minecraft:oak_log",
    "minecraft:cake": "minecraft:white_wool",
    "minecraft:anvil": "minecraft:iron_block",
    "minecraft:end_rod": "minecraft:quartz_block",
    "minecraft:chain": "minecraft:iron_block",
    "minecraft:light_weighted_pressure_plate": "minecraft:gold_block",
    "minecraft:heavy_weighted_pressure_plate": "minecraft:iron_block",
    "minecraft:lever": "minecraft:cobblestone",
    "minecraft:tripwire_hook": "minecraft:iron_block",
    "minecraft:redstone_wire": "minecraft:redstone_ore",
    "minecraft:repeater": "minecraft:redstone_ore",
    "minecraft:comparator": "minecraft:redstone_ore",
    "minecraft:ladder": "minecraft:oak_planks",
    "minecraft:torch": "minecraft:glowstone",
    "minecraft:redstone_torch": "minecraft:redstone_ore",
    "minecraft:soul_torch": "minecraft:soul_sand",

    // --- 範例中明確提到的方塊，直接寫死對照，確保 100% 正確 ---
    "minecraft:spruce_stairs": "minecraft:spruce_planks",
    "minecraft:spruce_slab": "minecraft:spruce_planks",
    "minecraft:spruce_double_slab": "minecraft:spruce_planks",
    "minecraft:spruce_door": "minecraft:door_spruce_lower",
    "minecraft:spruce_trapdoor": "minecraft:spruce_planks",
    "minecraft:spruce_fence": "minecraft:spruce_planks",
    "minecraft:spruce_fence_gate": "minecraft:spruce_planks",
    "minecraft:spruce_button": "minecraft:spruce_planks",
    "minecraft:spruce_pressure_plate": "minecraft:spruce_planks",
    "minecraft:wooden_button": "minecraft:oak_planks",
    "minecraft:wooden_pressure_plate": "minecraft:oak_planks",
    "minecraft:wooden_door": "minecraft:door_wood_lower",
    "minecraft:oak_door": "minecraft:door_wood_lower",
    "minecraft:birch_door": "minecraft:door_birch_lower",
    "minecraft:jungle_door": "minecraft:door_jungle_lower",
    "minecraft:acacia_door": "minecraft:door_acacia_lower",
    "minecraft:dark_oak_door": "minecraft:door_dark_oak_lower",
    "minecraft:iron_door": "minecraft:door_iron_lower",
    "minecraft:iron_trapdoor": "minecraft:iron_block",
    "minecraft:stone_button": "minecraft:stone",
    "minecraft:stone_pressure_plate": "minecraft:stone",
    "minecraft:glass_pane": "minecraft:glass",

    // --- 地毯 (顏色跟羊毛一樣，直接借用羊毛材質顯示) ---
    "minecraft:white_carpet": "minecraft:white_wool",
    "minecraft:orange_carpet": "minecraft:orange_wool",
    "minecraft:magenta_carpet": "minecraft:magenta_wool",
    "minecraft:light_blue_carpet": "minecraft:light_blue_wool",
    "minecraft:yellow_carpet": "minecraft:yellow_wool",
    "minecraft:lime_carpet": "minecraft:lime_wool",
    "minecraft:pink_carpet": "minecraft:pink_wool",
    "minecraft:gray_carpet": "minecraft:gray_wool",
    "minecraft:light_gray_carpet": "minecraft:light_gray_wool",
    "minecraft:cyan_carpet": "minecraft:cyan_wool",
    "minecraft:purple_carpet": "minecraft:purple_wool",
    "minecraft:blue_carpet": "minecraft:blue_wool",
    "minecraft:brown_carpet": "minecraft:brown_wool",
    "minecraft:green_carpet": "minecraft:green_wool",
    "minecraft:red_carpet": "minecraft:red_wool",
    "minecraft:black_carpet": "minecraft:black_wool",
    "minecraft:birch_wood": "minecraft:birch_log",
    "minecraft:copper_door": "minecraft:copper_door_top",
    "minecraft:farmland": "minecraft:dirt",
    "minecraft:infested_chiseled_stone_bricks": "minecraft:chiseled_stone_bricks",
    "minecraft:infested_cobblestone": "minecraft:cobblestone",
    "minecraft:infested_cracked_stone_bricks": "minecraft:cracked_stone_bricks",
    "minecraft:infested_mossy_stone_bricks": "minecraft:mossy_stone_bricks",
    "minecraft:infested_stone": "minecraft:stone",
    "minecraft:infested_stone_bricks": "minecraft:stone_bricks",
    "minecraft:jungle_wood": "minecraft:jungle_log",
    "minecraft:magma": "minecraft:magma_block",
    "minecraft:oak_wood": "minecraft:oak_log",
    "minecraft:spruce_wood": "minecraft:spruce_log"
};

// ==========================================
// 1-3. 非完整方塊 (半磚/樓梯/按鈕/門/檔板/柵欄/牆/壓力板) 材質備援
//      全息實體只有「同材質的完整方塊」貼圖，所以遇到這類方塊時，
//      改用它「同材質的完整方塊」代替顯示，避免出現黑紫網格 (Missing Texture)。
//      優先順序：BLOCK_FALLBACK_MAP (明確指定) > 後綴自動推算 > 未知材質診斷貼圖
// ==========================================

// 木頭類方塊，去掉結構後綴會得到樹種名稱，直接補上 "_planks"
const WOOD_SPECIES = new Set([
    "oak", "spruce", "birch", "jungle", "acacia", "dark_oak",
    "crimson", "warped", "mangrove", "cherry", "bamboo", "pale_oak", "poplar"
]);

// 去掉結構後綴後名稱對不上完整方塊命名的特例，直接指定完整方塊 id
const IRREGULAR_BASE_BLOCK = {
    "stone": "minecraft:stone",
    "stone_block": "minecraft:stone",
    "double_stone": "minecraft:stone",
    "cobblestone": "minecraft:cobblestone",
    "mossy_cobblestone": "minecraft:mossy_cobblestone",
    "stone_brick": "minecraft:stone_bricks",
    "mossy_stone_brick": "minecraft:mossy_stone_bricks",
    "end_stone_brick": "minecraft:end_bricks",
    "prismarine_brick": "minecraft:prismarine_bricks",
    "brick": "minecraft:bricks",
    "nether_brick": "minecraft:nether_bricks",
    "deepslate_brick": "minecraft:deepslate_bricks",
    "deepslate_tile": "minecraft:deepslate_tiles",
    "tuff_brick": "minecraft:tuff_bricks",
    "polished_blackstone_brick": "minecraft:polished_blackstone_bricks",
    "smooth_sandstone": "minecraft:sandstone",
    "cut_sandstone": "minecraft:sandstone",
    "chiseled_sandstone": "minecraft:sandstone",
    "smooth_red_sandstone": "minecraft:red_sandstone",
    "cut_red_sandstone": "minecraft:red_sandstone",
    "chiseled_red_sandstone": "minecraft:red_sandstone",
    "quartz": "minecraft:quartz_block",
    "purpur": "minecraft:purpur_block",
    "granite": "minecraft:granite",
    "diorite": "minecraft:diorite",
    "andesite": "minecraft:andesite",
    "polished_granite": "minecraft:polished_granite",
    "polished_diorite": "minecraft:polished_diorite",
    "polished_andesite": "minecraft:polished_andesite",
    "iron": "minecraft:iron_block",
    "gold": "minecraft:gold_block",
    "cinnabar_brick": "minecraft:cinnabar_bricks",
    "mud_brick": "minecraft:mud_bricks",
    "resin_brick": "minecraft:resin_bricks",
    "sulfur_brick": "minecraft:sulfur_bricks",
    // 沒有樹種名稱的舊版通用木製按鈕/壓力板，一律用橡木代表
    "wooden": "minecraft:oak_planks",
    "wood": "minecraft:oak_planks"
};

// 依出現機率排序，較長/較特殊的後綴要放前面，避免被較短的後綴誤先比對到
const NON_FULL_BLOCK_SUFFIXES = [
    "_double_slab", "_slab",
    "_stairs",
    "_fence_gate", "_fence",
    "_wall",
    "_pressure_plate",
    "_button",
    "_trapdoor",
    "_door",
    "_pane",
    "_hanging_sign", "_standing_sign", "_wall_sign", "_sign",
    "_shelf", "_sapling",
    "_carpet"
];

const NON_FULL_ALIAS_CACHE = new Map();

/**
 * 把半磚/樓梯/按鈕/門/柵欄/牆/壓力板等非完整方塊的 typeId，
 * 轉換成「同材質完整方塊」的 typeId，讓全息投影能顯示接近的材質，
 * 而不是直接顯示遺失材質網格。找不到合理對應時回傳 null。
 */
function resolveNonFullBlockAlias(typeId) {
    if (NON_FULL_ALIAS_CACHE.has(typeId)) return NON_FULL_ALIAS_CACHE.get(typeId);

    // 1. 先查明確指定的字典，這個優先權最高
    if (BLOCK_FALLBACK_MAP[typeId]) {
        NON_FULL_ALIAS_CACHE.set(typeId, BLOCK_FALLBACK_MAP[typeId]);
        return BLOCK_FALLBACK_MAP[typeId];
    }

    // 1b. 家族規則：上蠟銅、氧化銅變體、珊瑚扇、蠟燭蛋糕等共用同家族貼圖
    const bareForFamily = typeId.replace("minecraft:", "").replace(/^waxed_/, "");
    const familyRules = [
        [/^(exposed_|weathered_|oxidized_)?chiseled_copper$/, "minecraft:chiseled_copper"],
        [/copper_bars$/, "minecraft:iron_bars"],
        [/copper_chain$/, "minecraft:chain"],
        [/copper_golem_statue$/, "minecraft:copper_block"],
        [/lightning_rod$/, "minecraft:lightning_rod"],
        [/_candle_cake$/, "minecraft:cake"],
        [/^(dead_)?(brain|bubble|fire|horn|tube)_coral(_fan|_wall_fan)?$/, null]
    ];
    for (const [pattern, target] of familyRules) {
        const match = bareForFamily.match(pattern);
        if (!match) continue;
        const resolved = target ?? `minecraft:${match[1] ?? ""}${match[2]}_coral_block`;
        NON_FULL_ALIAS_CACHE.set(typeId, resolved);
        return resolved;
    }
    if (bareForFamily !== typeId.replace("minecraft:", "")) {
        const unwaxed = resolveNonFullBlockAlias(`minecraft:${bareForFamily}`);
        if (unwaxed) {
            NON_FULL_ALIAS_CACHE.set(typeId, unwaxed);
            return unwaxed;
        }
    }

    // 2. 字典裡沒有的話，再用後綴自動推算
    const namespaceSeparator = typeId.indexOf(":");
    const namespace = namespaceSeparator === -1 ? "minecraft" : typeId.slice(0, namespaceSeparator);
    const bareId = namespaceSeparator === -1 ? typeId : typeId.slice(namespaceSeparator + 1);
    let result = null;

    for (const suffix of NON_FULL_BLOCK_SUFFIXES) {
        if (!bareId.endsWith(suffix)) continue;

        const base = bareId.slice(0, -suffix.length);

        if (WOOD_SPECIES.has(base)) {
            result = `${namespace}:${base}_planks`;
        } else if (namespace === "minecraft" && IRREGULAR_BASE_BLOCK[base]) {
            result = IRREGULAR_BASE_BLOCK[base];
        } else {
            result = `${namespace}:${base}`;
        }
        break;
    }

    NON_FULL_ALIAS_CACHE.set(typeId, result);
    return result;
}

// ==========================================
// 1-2. 方塊旋轉 (角度) 輔助工具
//      負責讓方塊自身的朝向 (門、樓梯、原木等) 隨著
//      投影/貼上的旋轉角度一起轉動，而不是永遠維持原始朝向
// ==========================================

// 與 rotateRelCoords 的座標旋轉方向保持一致：順時鐘 90 度為一個單位
const HORIZONTAL_CYCLE = ["north", "east", "south", "west"];

function rotateHorizontalValue(value, rotation) {
    const idx = HORIZONTAL_CYCLE.indexOf(value);
    if (idx === -1) return value; // 不是水平方向 (例如 up / down)，不處理
    return HORIZONTAL_CYCLE[(idx + rotation) % 4];
}

// 舊版樓梯 "weirdo_direction" 的方向對照 (0=east,1=west,2=south,3=north)
const STAIR_DIRECTION_CYCLE = ["east", "west", "south", "north"];

function rotateStatesInPlace(states, rotation) {
    if (!states || rotation === 0) return states;

    if (typeof states["minecraft:cardinal_direction"] === "string") {
        states["minecraft:cardinal_direction"] = rotateHorizontalValue(states["minecraft:cardinal_direction"], rotation);
    }

    if (typeof states["minecraft:facing_direction"] === "string") {
        states["minecraft:facing_direction"] = rotateHorizontalValue(states["minecraft:facing_direction"], rotation);
    }

    if (typeof states["minecraft:block_face"] === "string") {
        states["minecraft:block_face"] = rotateHorizontalValue(states["minecraft:block_face"], rotation);
    }

    if (typeof states["weirdo_direction"] === "number") {
        const cur = STAIR_DIRECTION_CYCLE[states["weirdo_direction"]] ?? "east";
        const rotated = rotateHorizontalValue(cur, rotation);
        const newIdx = STAIR_DIRECTION_CYCLE.indexOf(rotated);
        if (newIdx !== -1) states["weirdo_direction"] = newIdx;
    }

    if (typeof states["minecraft:pillar_axis"] === "string" && rotation % 2 === 1) {
        // 90 度或 270 度旋轉時，原木的 X / Z 軸互換；Y 軸原木不受影響
        if (states["minecraft:pillar_axis"] === "x") states["minecraft:pillar_axis"] = "z";
        else if (states["minecraft:pillar_axis"] === "z") states["minecraft:pillar_axis"] = "x";
    }

    return states;
}

/**
 * 依旋轉角度回傳一個「朝向已修正」的方塊排列 (permutation)。
 * 只調整已知的方向性狀態，其餘狀態原樣保留；失敗時安全退回原始 permutation。
 */
function rotatePermutation(permutation, rotation) {
    if (!permutation || rotation === 0) return permutation;
    try {
        const typeId = permutation.type.id;
        const states = { ...permutation.getAllStates() };
        rotateStatesInPlace(states, rotation);
        return BlockPermutation.resolve(typeId, states);
    } catch (e) {
        return permutation;
    }
}

/**
 * 依右鍵點擊的面向，回傳應該疊加的座標偏移量。
 * 用於讓投影/貼上的基準點對齊到「點擊面的外側」(例如點擊地面 = 蓋在地面之上)，
 * 而不是直接嵌入被點擊的方塊本身 (這正是造成投影「高度」偏低 1 格的原因)。
 */
function getFaceOffset(face) {
    switch (face) {
        case Direction.Up: return { x: 0, y: 1, z: 0 };
        case Direction.Down: return { x: 0, y: -1, z: 0 };
        case Direction.North: return { x: 0, y: 0, z: -1 };
        case Direction.South: return { x: 0, y: 0, z: 1 };
        case Direction.East: return { x: 1, y: 0, z: 0 };
        case Direction.West: return { x: -1, y: 0, z: 0 };
        default: return { x: 0, y: 1, z: 0 }; // 沒有面向資訊時，預設蓋在方塊上方
    }
}

function applyFaceOffset(pos, face) {
    const off = getFaceOffset(face);
    return { x: pos.x + off.x, y: pos.y + off.y, z: pos.z + off.z };
}

// ==========================================
// 2. 基礎輔助工具函式
// ==========================================

function checkIsOp(player) {
    try {
        return player.isOp;
    } catch (e) {
        return true;
    }
}

function getPlayerFilterList(pId) {
    if (!playerFilterLists.has(pId)) {
        playerFilterLists.set(pId, [...DEFAULT_FILTER_LIST]);
    }
    return playerFilterLists.get(pId);
}

function isContainer(typeId) {
    if (!typeId) return false;
    const id = typeId.toLowerCase();
    return id.includes("shulker") || id.includes("chest") || id.includes("barrel");
}

function formatItemAmount(amount) {
    const stack = Math.floor(amount / 64);
    const remainder = amount % 64;
    
    if (stack > 0 && remainder > 0) return `${stack}組 ${remainder}個 (${amount})`;
    if (stack > 0) return `${stack}組 (${amount})`;
    return `${remainder}個 (${amount})`;
}

function safeShowForm(player, form, onComplete) {
    form.show(player).then((response) => {
        if (!response.canceled && onComplete) {
            onComplete(response);
        }
    }).catch((err) => {
        console.warn("[BlockCounter] UI 顯示異常: " + err);
    });
}

function getMinMax(p1, p2) {
    return {
        minX: Math.min(p1.x, p2.x),
        maxX: Math.max(p1.x, p2.x),
        minY: Math.min(p1.y, p2.y),
        maxY: Math.max(p1.y, p2.y),
        minZ: Math.min(p1.z, p2.z),
        maxZ: Math.max(p1.z, p2.z)
    };
}

/**
 * 依角度差旋轉相對座標 (relX, relZ)。
 * 注意：這裡的 rotation 必須是「目前方向 - 複製當下方向」的差值 (0~3)，
 * 不能直接傳入絕對方向，否則複製與貼上朝向剛好相同時仍可能被錯誤旋轉。
 * rotation=0 時保證直接回傳 { rx: relX, rz: relZ }，完全不偏移。
 */
function rotateRelCoords(relX, relZ, sizeX, sizeZ, rotation) {
    const rot = ((rotation % 4) + 4) % 4;
    switch (rot) {
        case 1: return { rx: -relZ, rz: relX };   // 順時鐘 90 度
        case 2: return { rx: -relX, rz: -relZ };  // 180 度
        case 3: return { rx: relZ, rz: -relX };   // 逆時鐘 90 度 (270 度)
        case 0:
        default: return { rx: relX, rz: relZ };   // 方向一致，不旋轉
    }
}

/**
 * 記錄指定區域當前的方塊，作為 Undo 備份
 */
function recordUndoSnapshot(player, minX, maxX, minY, maxY, minZ, maxZ) {
    const dim = player.dimension;
    const snapshot = [];

    for (let x = minX; x <= maxX; x++) {
        for (let y = minY; y <= maxY; y++) {
            for (let z = minZ; z <= maxZ; z++) {
                const b = dim.getBlock({ x, y, z });
                snapshot.push({
                    pos: { x, y, z },
                    typeId: b ? b.typeId : "minecraft:air",
                    permutation: b ? b.permutation : null
                });
            }
        }
    }
    playerUndoHistory.set(player.id, snapshot);
}

/**
 * 執行 Undo 還原動作
 */
function performUndo(player) {
    const history = playerUndoHistory.get(player.id);
    if (!history || history.length === 0) {
        player.sendMessage("§c[錯誤] 目前沒有可以復原 (Undo) 的動作記錄！");
        return;
    }

    const dim = player.dimension;
    let count = 0;

    for (const item of history) {
        try {
            const block = dim.getBlock(item.pos);
            if (block) {
                if (item.permutation) {
                    block.setPermutation(item.permutation);
                } else {
                    block.setType(item.typeId);
                }
                count++;
            }
        } catch (e) {}
    }

    playerUndoHistory.delete(player.id);
    player.sendMessage(`§a[復原成功] 已還原 ${count} 個方塊至操作前的狀態！`);
}

// ==========================================
// 3. 全息 3D 實體管理邏輯 (修復材質異常)
// ==========================================

function clearHologramEntities(pId, player = null) {
    if (activeHologramEntities.has(pId)) {
        const list = activeHologramEntities.get(pId);
        for (const entity of list) {
            if (entity && entity.isValid()) {
                try { entity.remove(); } catch (e) {}
            }
        }
        activeHologramEntities.set(pId, []);
    }

    if (player && player.isValid()) {
        try {
            const entities = player.dimension.getEntities({
                type: "custom:hologram_block",
                location: player.location,
                maxDistance: 96
            });
            for (const e of entities) {
                try { e.remove(); } catch (err) {}
            }
        } catch (e) {}
    }
}


// 牆／柵欄／窗格在投影裡要不要往某方向伸出連接臂，看剪貼簿裡那個方向
// 有沒有可連接的鄰居（同類、柵欄門，或近似完整方塊）。
function hologramConnectionCategory(typeId) {
    if (typeId.endsWith("_wall")) return "wall";
    if (typeId.endsWith("_fence_gate") || typeId === "minecraft:fence_gate") return "fence_gate";
    if (typeId.endsWith("_fence")) return "fence";
    if (typeId.endsWith("_pane") || typeId === "minecraft:iron_bars") return "pane";
    return null;
}

function isConnectableNeighbor(typeId) {
    if (!typeId || typeId === "minecraft:air") return false;
    if (hologramConnectionCategory(typeId)) return true;
    const nonSolidSuffixes = ["_carpet", "_pressure_plate", "_button", "_torch", "_rail",
        "_sign", "_sapling", "_flower", "_door"];
    if (nonSolidSuffixes.some((suffix) => typeId.endsWith(suffix))) return false;
    return !["minecraft:lever", "minecraft:lantern", "minecraft:soul_lantern",
        "minecraft:chain", "minecraft:ladder", "minecraft:vine", "minecraft:scaffolding",
        "minecraft:rail", "minecraft:torch", "minecraft:end_rod", "minecraft:snow_layer",
        "minecraft:redstone_wire", "minecraft:tripwire"].includes(typeId);
}

function computeNeighborConnections(block, occupancy) {
    if (!hologramConnectionCategory(block.typeId)) return null;
    const offsets = {
        north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0]
    };
    const connections = {};
    for (const [direction, [dx, dz]] of Object.entries(offsets)) {
        const neighborType = occupancy.get(`${block.relX + dx},${block.relY},${block.relZ + dz}`);
        connections[direction] = isConnectableNeighbor(neighborType) ? 1 : 0;
    }
    return connections;
}

function refreshHologramEntities(player, preview, options = {}) {
    const pId = player.id;
    if (options.clearFirst !== false) clearHologramEntities(pId, player);

    const { origin, size, blocks, rotation, layerFilter } = preview;
    const dim = player.dimension;
    const createdEntities = [];
    const pendingTextureProperties = [];
    const occupancy = new Map(blocks.map((b) => [`${b.relX},${b.relY},${b.relZ}`, b.typeId]));
    const unknownTextureTypes = new Set();
    const texturePropertyErrors = [];

    for (const b of blocks) {
        if (layerFilter !== -1 && b.relY !== layerFilter) continue;
        if (!b.typeId || b.typeId === "minecraft:air") continue;

        const rotated = rotateRelCoords(b.relX, b.relZ, size.x, size.z, rotation);
        const worldX = origin.x + rotated.rx;
        const worldY = origin.y + b.relY;
        const worldZ = origin.z + rotated.rz;

        try {
            // 生成基底全息實體
            const holo = dim.spawnEntity("custom:hologram_block", {
                x: worldX + 0.5,
                y: worldY,
                z: worldZ + 0.5
            });

            createdEntities.push(holo);

            const shape = getHologramShape(b.typeId, b.permutation, rotation, computeNeighborConnections(b, occupancy));
            try {
                holo.setRotation({ x: 0, y: shape.yaw });
            } catch (error) {
                console.warn(`[BlockCounter] 無法設定 ${b.typeId} 投影方向: ${error}`);
            }

            // 依實際方塊 typeId 設定材質索引 entity property，
            // render controller 會依此索引切換成對應的貼圖陣列成員，
            // 使全息投影的材質與被複製/選取的方塊材質一致。
            const textureIndex = shape.railCurved ? 548 : getTextureIndexForBlock(b.typeId, b.permutation);
            const faces = getTextureFacesForBlock(b.typeId, b.permutation);
            if (textureIndex === UNKNOWN_TEXTURE_INDEX) {
                unknownTextureTypes.add(b.typeId);
            }
            pendingTextureProperties.push({ entity: holo, typeId: b.typeId, textureIndex, faces, shape });

            // 記錄這個全息實體對應投影裡的哪一個相對座標，
            // 讓玩家右鍵點擊這個實體時，能反查出該放哪個真實方塊 (Easy-Place)。
            try {
                holo.setDynamicProperty("bc:relX", b.relX);
                holo.setDynamicProperty("bc:relY", b.relY);
                holo.setDynamicProperty("bc:relZ", b.relZ);
                holo.setDynamicProperty("bc:ownerId", player.id);
            } catch (e) {}

        } catch (error) {
            console.warn(`[BlockCounter] 建立 ${b.typeId} 投影實體失敗: ${error}`);
        }
    }

    if (options.clearFirst === false) {
        const existing = activeHologramEntities.get(pId) ?? [];
        activeHologramEntities.set(pId, existing.concat(createdEntities));
    } else {
        activeHologramEntities.set(pId, createdEntities);
        if (typeof bcRefreshExtraPreviews === "function") bcRefreshExtraPreviews(player);
    }
    system.run(() => {
        for (const entry of pendingTextureProperties) {
            try {
                if (!entry.entity.isValid()) continue;
                entry.entity.setProperty("custom:tex_index", entry.textureIndex);
                entry.entity.setProperty("custom:tex_side", entry.faces.side);
                entry.entity.setProperty("custom:tex_top", entry.faces.top);
                entry.entity.setProperty("custom:tex_bottom", entry.faces.bottom);
                // 多面貼圖的外殼是完整方塊形狀，非完整方塊（門、地毯等）開了會被外殼蓋住。
                entry.entity.setProperty("custom:multi_face",
                    entry.faces.multiFace && entry.shape.shapeIndex === HOLOGRAM_SHAPE.FULL ? 1 : 0);
                entry.entity.setProperty("custom:shape_index", entry.shape.shapeIndex);
                for (const direction of ["north", "south", "east", "west"]) {
                    entry.entity.setProperty(`custom:connection_${direction}`, entry.shape.connections[direction]);
                }
            } catch (error) {
                texturePropertyErrors.push(`${entry.typeId}: ${error}`);
            }
        }

        if (texturePropertyErrors.length > 0) {
            console.warn(`[BlockCounter] ${texturePropertyErrors.join(" | ")}`);
            if (player.isValid()) {
                player.sendMessage(`§c[材質診斷] ${texturePropertyErrors.length} 個投影無法設定材質屬性，請查看遊戲內容記錄。`);
            }
        }
    });

    if (unknownTextureTypes.size > 0) {
        sendUnknownTextureDiagnostics(player, [...unknownTextureTypes]);
    }
}

world.beforeEvents.playerLeave.subscribe((event) => {
    if (event.player) {
        versionNotifiedPlayers.delete(event.player.id);
        clearHologramEntities(event.player.id, event.player);
        clearPlayerBorder(event.player.id);
    }
});

// ==========================================
// 4. 事件監聽 (Event Handlers)
// ==========================================

function handleToolInteraction(player, item, hitBlock, face) {
    if (!player || !item) return;
    const itemTypeId = item.typeId;

    if (itemTypeId === "custom:block_counter_selector") {
        if (!hitBlock) {
            const viewHit = player.getBlockFromViewDirection({ maxDistance: 7 });
            hitBlock = viewHit?.block;
            if (face === undefined) face = viewHit?.face;
        }
        if (!hitBlock) {
            player.sendMessage("§c[提示] 未瞄準任何方塊，請靠近方塊後再按右鍵！");
            return;
        }

        const blockPos = { 
            x: Math.floor(hitBlock.location.x), 
            y: Math.floor(hitBlock.location.y), 
            z: Math.floor(hitBlock.location.z) 
        };
        const pId = player.id;

        if (playerClipboards.has(pId) && !player.isSneaking) {
            // 不蹲下的右鍵 = 設定/更新投影目標起點。
            // 蹲下右鍵永遠保留給 P1/P2 選區使用 (即使剪貼簿已經有資料)，
            // 這樣你才能隨時蹲下重新框選/測量別的區域，
            // 不會不小心把蹲下點擊也誤判成「投影放出」，
            // 導致舊投影跟新框選的區域疊在一起變成破圖。
            // 用點擊面偏移，讓結構「蓋在」點擊的方塊之上/外側，
            // 而不是直接嵌入該方塊本身 (修正投影高度低了一格的問題)
            const targetPos = applyFaceOffset(blockPos, face);
            setPlacementTarget(player, targetPos);
            return;
        }

        if (!player.isSneaking) {
            player.sendMessage("§e[提示] 請「蹲下 + 按右鍵」點擊方塊記錄 P1 / P2 座標！");
            return;
        }

        let sel = playerSelections.get(pId) || {};
        
        if (!sel.p1 || (sel.p1 && sel.p2)) {
            clearPlayerBorder(pId);
            clearHologramEntities(pId, player);
            
            sel = { p1: blockPos, p2: null };
            playerSelections.set(pId, sel);
            
            player.sendMessage(`§a[P1 已設定] §7(${blockPos.x}, ${blockPos.y}, ${blockPos.z})`);
            player.sendMessage(`§e▶ 請繼續對第二個方塊「蹲下+右鍵」來設定 P2...`);
        } else {
            sel.p2 = blockPos;
            playerSelections.set(pId, sel);
            
            player.sendMessage(`§a[P2 已設定] §7(${blockPos.x}, ${blockPos.y}, ${blockPos.z})`);
            
            startBorderParticles(player, sel.p1, sel.p2);
            system.run(() => countBlocks(player, sel.p1, sel.p2));
        }
        return;
    }

    if (itemTypeId === "custom:block_counter_checker") {
        if (!hitBlock) {
            hitBlock = player.getBlockFromViewDirection({ maxDistance: 7 })?.block;
        }
        system.run(() => checkContainerOrArea(player, hitBlock));
        return;
    }

    if (itemTypeId === "custom:block_counter_tool") {
        system.run(() => openMainMenu(player));
    }
}

world.afterEvents.itemUse.subscribe((event) => {
    try { handleToolInteraction(event.source, event.itemStack, null, undefined); } catch (e) {}
});

world.afterEvents.playerInteractWithBlock.subscribe((event) => {
    try { handleToolInteraction(event.player, event.itemStack, event.block, event.face); } catch (e) {}
});

// ==========================================
// 5. 複製、貼上與座標精確對齊
// ==========================================

function copyArea(player, p1, p2) {
    const { minX, maxX, minY, maxY, minZ, maxZ } = getMinMax(p1, p2);
    const volume = (maxX - minX + 1) * (maxY - minY + 1) * (maxZ - minZ + 1);

    if (volume > MAX_BLOCK_LIMIT) {
        player.sendMessage(`§c[錯誤] 選區體積超過上限 (${volume} > ${MAX_BLOCK_LIMIT})！`);
        return;
    }

    const dim = player.dimension;
    const blocks = [];

    for (let x = minX; x <= maxX; x++) {
        for (let y = minY; y <= maxY; y++) {
            for (let z = minZ; z <= maxZ; z++) {
                const b = dim.getBlock({ x, y, z });
                if (b && !b.isAir) {
                    const blockData = {
                        relX: x - p1.x,
                        relY: y - p1.y,
                        relZ: z - p1.z,
                        typeId: b.typeId,
                        permutation: b.permutation
                    };
                    try {
                        const inventory = b.getComponent("minecraft:inventory");
                        const container = inventory?.container;
                        if (container) {
                            const items = [];
                            for (let slot = 0; slot < container.size; slot++) {
                                const item = container.getItem(slot);
                                if (item) items.push({ slot, typeId: item.typeId, amount: item.amount, nameTag: item.nameTag });
                            }
                            if (items.length) blockData.containerItems = items;
                        }
                    } catch (e) {}
                    blocks.push(blockData);
                }
            }
        }
    }

    const copiedEntities = [];
    try {
        const center = { x: (minX + maxX) / 2, y: (minY + maxY) / 2, z: (minZ + maxZ) / 2 };
        const radius = Math.max(maxX - minX, maxY - minY, maxZ - minZ) / 2 + 2;
        for (const entity of dim.getEntities({ location: center, maxDistance: radius })) {
            if (entity.typeId === "minecraft:player" || entity.typeId === "custom:hologram_block") continue;
            const loc = entity.location;
            if (loc.x < minX || loc.x > maxX + 1 || loc.y < minY || loc.y > maxY + 1 || loc.z < minZ || loc.z > maxZ + 1) continue;
            copiedEntities.push({
                typeId: entity.typeId,
                relX: loc.x - p1.x, relY: loc.y - p1.y, relZ: loc.z - p1.z,
                rotationY: entity.getRotation?.().y ?? 0,
                nameTag: entity.nameTag
            });
        }
    } catch (e) {}

    const clipboardData = {
        size: {
            x: maxX - minX + 1,
            y: maxY - minY + 1,
            z: maxZ - minZ + 1
        },
        anchor: {
            x: p1.x - minX,
            y: p1.y - minY,
            z: p1.z - minZ
        },
        blocks: blocks,
        entities: copiedEntities
    };

    playerClipboards.set(player.id, clipboardData);
    player.sendMessage(`§a[系統] 已成功複製區域！共 ${blocks.length} 個方塊、${copiedEntities.length} 個實體，容器內容一併記錄。`);
    player.sendMessage(`§e▶ 請拿「選區工具」對目標位置右鍵，即可確定貼上起點！`);
}

// ==========================================
// 5-1. 生存模式：依背包材料自動建造投影
// ==========================================

function isPlayerInSurvival(player) {
    try {
        if (typeof player.getGameMode === "function") {
            return player.getGameMode() === GameMode.Survival;
        }
    } catch (e) {}
    try {
        const found = player.dimension.getPlayers({
            gameMode: GameMode.Survival,
            location: player.location,
            maxDistance: 3
        });
        return found.some((p) => p.id === player.id);
    } catch (e) {
        return false;
    }
}

/**
 * 嘗試用背包裡的材料，放置「一個」指定的投影方塊。
 * 成功會實際改變世界方塊、扣掉 1 個背包物品，並回傳 true；
 * 背包沒有材料或發生錯誤則回傳 false，投影原封不動保留。
 * 這個函式是「手動點擊放置」跟「一鍵由下而上建造」共用的核心邏輯。
 */
function placeOneBlockFromInventory(player, container, dim, b, rotation, origin) {
    if (!b.typeId || b.typeId === "minecraft:air") return false;

    const rotated = rotateRelCoords(b.relX, b.relZ, 0, 0, rotation);
    const worldX = origin.x + rotated.rx;
    const worldY = origin.y + b.relY;
    const worldZ = origin.z + rotated.rz;


    if (!currentBlock) return false;
    if (currentBlock.typeId === b.typeId) return true; // 已經是正確方塊，視為已完成

    // 在背包中尋找相符的方塊物品
    let slotIndex = -1;
    for (let i = 0; i < container.size; i++) {
        const item = container.getItem(i);
        if (item && item.typeId === b.typeId) { slotIndex = i; break; }
    }
    if (slotIndex === -1) return false; // 背包沒有這個材料

    try {
        const rotatedPermutation = b.permutation ? rotatePermutation(b.permutation, rotation) : null;
        if (rotatedPermutation) {
            currentBlock.setPermutation(rotatedPermutation);
        } else {
            currentBlock.setType(b.typeId);
        }

        const item = container.getItem(slotIndex);
        if (item.amount > 1) {
            item.amount -= 1;
            container.setItem(slotIndex, item);
        } else {
            container.setItem(slotIndex, undefined);
        }
        return true;
    } catch (e) {
        return false;
    }
}

/**
 * Litematica「Easy-Place」互動模式：玩家自己右鍵點擊某一格全息投影，
 * 才會用背包材料放置「那一格」，不會自動掃描全部投影。
 */
function tryPlaceSingleHologramBlock(player, holoEntity) {
    if (!isPlayerInSurvival(player)) {
        player.sendMessage("§c[提示] 只有生存模式才能用背包材料放置投影方塊！");
        return;
    }

    const pId = player.id;
    const preview = playerPreviews.get(pId);
    if (!preview) return;

    let relX, relY, relZ;
    try {
        relX = holoEntity.getDynamicProperty("bc:relX");
        relY = holoEntity.getDynamicProperty("bc:relY");
        relZ = holoEntity.getDynamicProperty("bc:relZ");
    } catch (e) { return; }
    if (relX === undefined || relY === undefined || relZ === undefined) return;

    const idx = preview.blocks.findIndex(bb => bb.relX === relX && bb.relY === relY && bb.relZ === relZ);
    if (idx === -1) return; // 這格可能已經被別的方式蓋掉了
    const b = preview.blocks[idx];

    const invComp = player.getComponent("minecraft:inventory") || player.getComponent(BlockComponentTypes.Inventory);
    if (!invComp || !invComp.container) return;

    const placed = placeOneBlockFromInventory(player, invComp.container, player.dimension, b, preview.rotation, preview.origin);

    if (!placed) {
        player.sendMessage(`§c[提示] 背包裡沒有 ${b.typeId.replace("minecraft:", "")}，無法放置這一格！`);
        return;
    }

    preview.blocks.splice(idx, 1);
    playerPreviews.set(pId, preview);
    refreshHologramEntities(player, preview);
    try { player.playSound("dig.wood", { volume: 0.5, pitch: 1.4 }); } catch (e) {}

    if (preview.blocks.length === 0) {
        player.sendMessage("§a[完成] 投影結構已全部用背包材料建造完成！");
        clearPlayerBorder(pId);
        clearHologramEntities(pId, player);
        playerPreviews.delete(pId);
    }
}

world.afterEvents.playerInteractWithEntity.subscribe((event) => {
    try {
        if (event.target?.typeId === "custom:hologram_block") {
            tryPlaceSingleHologramBlock(event.player, event.target);
        }
    } catch (e) {}
});

/**
 * 選單按鈕用：一次把整個投影「由下而上」自動建造完成 (仍然只消耗背包裡實際擁有的材料，
 * 缺料的格子會照樣保留投影，不會強行跳過中間樓層)。
 * 跟 tryPlaceSingleHologramBlock 的差異：這個是一次處理所有格子，並保證由下往上蓋，
 * 不會出現上層先蓋好、下層還空著的懸空情況。
 */
function buildFromInventoryBottomUp(player, preview) {
    if (!preview || !preview.blocks || preview.blocks.length === 0) {
        player.sendMessage("§c[錯誤] 目前沒有投影可以建造！");
        return;
    }
    if (!isPlayerInSurvival(player)) {
        player.sendMessage("§c[提示] 只有生存模式才能用背包材料自動建造！");
        return;
    }

    const invComp = player.getComponent("minecraft:inventory") || player.getComponent(BlockComponentTypes.Inventory);
    if (!invComp || !invComp.container) return;
    const container = invComp.container;
    const dim = player.dimension;
    const { origin, rotation, layerFilter } = preview;

    // 由下而上排序：relY 小的 (最底層) 排最前面，同一層內用 relZ、relX 排序讓建造順序更穩定
    const ordered = [...preview.blocks].sort((a, c) => {
        if (a.relY !== c.relY) return a.relY - c.relY;
        if (a.relZ !== c.relZ) return a.relZ - c.relZ;
        return a.relX - c.relX;
    });

    const remaining = [];
    let filledCount = 0;

    for (const b of ordered) {
        if (layerFilter !== -1 && b.relY !== layerFilter) { remaining.push(b); continue; }

        const placed = placeOneBlockFromInventory(player, container, dim, b, rotation, origin);
        if (placed) {
            filledCount++;
        } else {
            remaining.push(b);
        }
    }

    if (filledCount > 0) {
        preview.blocks = remaining;
        playerPreviews.set(player.id, preview);
        refreshHologramEntities(player, preview);
        try { player.playSound("random.orb", { volume: 0.5, pitch: 1.2 }); } catch (e) {}
        player.sendMessage(`§a[由下而上建造] 已使用背包材料填入 ${filledCount} 個方塊！`);

        if (preview.blocks.length === 0) {
            player.sendMessage("§a[完成] 投影結構已全部用背包材料建造完成！");
            clearPlayerBorder(player.id);
            clearHologramEntities(player.id, player);
            playerPreviews.delete(player.id);
        }
    } else {
        player.sendMessage("§c[提示] 背包裡沒有找到任何投影需要的材料！");
    }
}

function setPlacementTarget(player, targetPos) {
    const clip = playerClipboards.get(player.id);
    if (!clip) return;

    const previewData = {
        origin: targetPos,
        size: clip.size,
        anchor: clip.anchor,
        blocks: clip.blocks,
        entities: clip.entities ?? [],
        rotation: 0,
        layerFilter: -1
    };

    playerPreviews.set(player.id, previewData);
    player.sendMessage(`§b[Construct 投影啟動] 基點對齊至：(${targetPos.x}, ${targetPos.y}, ${targetPos.z})`);
    player.sendMessage("§7▶ 生存模式：右鍵點擊全息投影可用背包材料放置該格 (Easy-Place)，或用選單「由下而上」一次建造。");

    startConstructProjection(player, previewData);
}

function startConstructProjection(player, preview) {
    const pId = player.id;
    clearPlayerBorder(pId);

    refreshHologramEntities(player, preview);

    const dim = player.dimension;

    const intervalId = system.runInterval(() => {
        if (!player.isValid()) return clearPlayerBorder(pId);

        const stillPreview = playerPreviews.get(pId);
        if (!stillPreview) return;

        for (const b of stillPreview.blocks) {
            if (stillPreview.layerFilter !== -1 && b.relY !== stillPreview.layerFilter) continue;

            const rotated = rotateRelCoords(b.relX, b.relZ, stillPreview.size.x, stillPreview.size.z, stillPreview.rotation);
            const worldX = stillPreview.origin.x + rotated.rx;
            const worldY = stillPreview.origin.y + b.relY;
            const worldZ = stillPreview.origin.z + rotated.rz;

            const currentBlock = dim.getBlock({ x: worldX, y: worldY, z: worldZ });

            if (currentBlock && !currentBlock.isAir && currentBlock.typeId !== b.typeId) {
                spawnCustomParticle(dim, "minecraft:redstone_ore_dust_particle", worldX + 0.5, worldY + 0.5, worldZ + 0.5);
            }
        }
    }, 15);

    playerIntervals.set(pId, intervalId);
}

function pasteStructure(player) {
    const preview = playerPreviews.get(player.id);
    if (!preview) {
        player.sendMessage("§c[錯誤] 未設定投影目標位置！請先用選區工具右鍵點擊地面。");
        return;
    }

    const dim = player.dimension;
    const { origin, size, rotation, blocks } = preview;

    const anchor = preview.anchor ?? { x: 0, y: 0, z: 0 };
    const corners = [
        rotateRelCoords(-anchor.x, -anchor.z, size.x, size.z, rotation),
        rotateRelCoords(size.x - 1 - anchor.x, -anchor.z, size.x, size.z, rotation),
        rotateRelCoords(-anchor.x, size.z - 1 - anchor.z, size.x, size.z, rotation),
        rotateRelCoords(size.x - 1 - anchor.x, size.z - 1 - anchor.z, size.x, size.z, rotation)
    ];
    const minX = origin.x + Math.min(...corners.map((corner) => corner.rx));
    const maxX = origin.x + Math.max(...corners.map((corner) => corner.rx));
    const minY = origin.y - anchor.y;
    const maxY = minY + size.y - 1;
    const minZ = origin.z + Math.min(...corners.map((corner) => corner.rz));
    const maxZ = origin.z + Math.max(...corners.map((corner) => corner.rz));

    recordUndoSnapshot(player, minX, maxX, minY, maxY, minZ, maxZ);

    let count = 0;
    for (const b of blocks) {
        try {
            const rotated = rotateRelCoords(b.relX, b.relZ, size.x, size.z, rotation);
            const targetBlock = dim.getBlock({
                x: origin.x + rotated.rx,
                y: origin.y + b.relY,
                z: origin.z + rotated.rz
            });

            if (targetBlock) {
                if (b.permutation) {
                    // 依貼上時選擇的旋轉角度，把方塊自身的朝向(門/樓梯/原木等)一併轉正
                    targetBlock.setPermutation(rotatePermutation(b.permutation, rotation));
                } else {
                    targetBlock.setType(b.typeId);
                }
                count++;
            }
        } catch (e) {}
    }

    let restoredContainers = 0;
    for (const b of blocks) {
        if (!b.containerItems?.length) continue;
        try {
            const rotated = rotateRelCoords(b.relX, b.relZ, size.x, size.z, rotation);
            const targetBlock = dim.getBlock({ x: origin.x + rotated.rx, y: origin.y + b.relY, z: origin.z + rotated.rz });
            const container = targetBlock?.getComponent("minecraft:inventory")?.container;
            if (!container) continue;
            for (const saved of b.containerItems) {
                if (saved.slot >= container.size) continue;
                const item = new ItemStack(saved.typeId, saved.amount);
                if (saved.nameTag) item.nameTag = saved.nameTag;
                container.setItem(saved.slot, item);
            }
            restoredContainers++;
        } catch (e) {}
    }
    let spawnedEntities = 0;
    for (const saved of preview.entities ?? []) {
        try {
            const rotated = rotateRelCoords(Math.floor(saved.relX), Math.floor(saved.relZ), size.x, size.z, rotation);
            const entity = dim.spawnEntity(saved.typeId, {
                x: origin.x + rotated.rx + (saved.relX - Math.floor(saved.relX)),
                y: origin.y + saved.relY,
                z: origin.z + rotated.rz + (saved.relZ - Math.floor(saved.relZ))
            });
            try { entity.setRotation({ x: 0, y: saved.rotationY + rotation * 90 }); } catch (e) {}
            if (saved.nameTag) entity.nameTag = saved.nameTag;
            spawnedEntities++;
        } catch (e) {}
    }

    player.sendMessage(`§a[系統] 已成功貼上結構！共放置 ${count} 個方塊、還原 ${restoredContainers} 個容器、${spawnedEntities} 個實體。`);
    player.sendMessage(`§e若貼錯位置，可打開選單點擊「↩復原 (Undo) 上一次操作」。`);

    clearPlayerBorder(player.id);
    clearHologramEntities(player.id, player);
    playerPreviews.delete(player.id);
}

function spawnCustomParticle(dimension, particleName, x, y, z) {
    try { dimension.spawnParticle(particleName, { x, y, z }); } catch (e) {}
}

// ==========================================
// 6. 統計與物資比對系統
// ==========================================

function getAreaBlockCounts(player, p1, p2) {
    const { minX, maxX, minY, maxY, minZ, maxZ } = getMinMax(p1, p2);

    const length = maxX - minX + 1;
    const height = maxY - minY + 1;
    const width = maxZ - minZ + 1;
    const volume = length * height * width;

    if (volume > MAX_BLOCK_LIMIT) {
        player.sendMessage(`§c[警告] 選區體積超過安全限制 ${MAX_BLOCK_LIMIT} 方塊！`);
        return { counts: {}, layerCounts: {}, info: { length: 0, height: 0, width: 0, volume: 0, minY: 0, maxY: 0 } };
    }

    const filterList = getPlayerFilterList(player.id);
    const dimension = player.dimension;
    const counts = {};
    const layerCounts = {}; 

    for (let y = minY; y <= maxY; y++) {
        layerCounts[y] = {};
        for (let x = minX; x <= maxX; x++) {
            for (let z = minZ; z <= maxZ; z++) {
                const b = dimension.getBlock({ x, y, z });
                if (b) {
                    const type = b.typeId;
                    if (filterList.includes(type)) continue;

                    counts[type] = (counts[type] || 0) + 1;
                    layerCounts[y][type] = (layerCounts[y][type] || 0) + 1;
                }
            }
        }
    }

    return { counts, layerCounts, info: { length, height, width, volume, minY, maxY } };
}

function checkContainerOrArea(player, targetBlock) {
    const sel = playerSelections.get(player.id);
    if (!sel || !sel.p1 || !sel.p2) {
        player.sendMessage("§c[錯誤] 請先使用「選區工具」設定 P1 與 P2 區域！");
        return;
    }

    const { counts: requiredCounts } = getAreaBlockCounts(player, sel.p1, sel.p2);
    const containerCounts = {};

    const invComp = player.getComponent("minecraft:inventory") || player.getComponent(BlockComponentTypes.Inventory);
    if (invComp && invComp.container) {
        const c = invComp.container;
        for (let i = 0; i < c.size; i++) {
            const item = c.getItem(i);
            if (item) containerCounts[item.typeId] = (containerCounts[item.typeId] || 0) + item.amount;
        }
    }

    if (targetBlock && isContainer(targetBlock.typeId)) {
        try {
            const containerComp = targetBlock.getComponent("minecraft:inventory") || targetBlock.getComponent(BlockComponentTypes.Inventory);
            if (containerComp && containerComp.container) {
                const c = containerComp.container;
                for (let i = 0; i < c.size; i++) {
                    const item = c.getItem(i);
                    if (item) containerCounts[item.typeId] = (containerCounts[item.typeId] || 0) + item.amount;
                }
            }
        } catch (e) {}
    }

    let reportText = "§1====================\n§q§l物資缺料比對報告§r\n§1====================\n\n";
    const missingItems = {};
    let totalMissing = 0;

    for (const [typeId, reqAmount] of Object.entries(requiredCounts)) {
        const totalHas = containerCounts[typeId] || 0;
        const missing = reqAmount - totalHas;
        const cleanName = typeId.replace("minecraft:", "");

        if (missing <= 0) {
            reportText += `§a${cleanName}: 物資充足\n   §7├ 需求: ${formatItemAmount(reqAmount)} | 現有: ${formatItemAmount(totalHas)}\n\n`;
        } else {
            missingItems[typeId] = missing;
            totalMissing += missing;
            reportText += `§c${cleanName}: 缺少 ${formatItemAmount(missing)}\n   §7├ 需求: ${formatItemAmount(reqAmount)} | 現有: ${formatItemAmount(totalHas)}\n\n`;
        }
    }

    if (totalMissing === 0) {
        reportText += "§a當前持有物資完全足夠建造此區域！";
    } else {
        reportText += `§e總共缺少: ${formatItemAmount(totalMissing)}`;
    }

    const isOpUser = checkIsOp(player);
    const form = new ActionFormData();
    form.title("缺料比對結果");
    form.body(reportText);
    form.button("確定");
    form.button("發送報告到聊天室");
    if (isOpUser) form.button("OP] 一鍵補齊缺料物品");

    safeShowForm(player, form, (res) => {
        if (res.selection === 1) {
            world.sendMessage(`§e[${player.name} 的建材缺料清單]\n` + reportText.replace(/§[0-9a-fk-r]/g, ""));
        } else if (res.selection === 2 && isOpUser) {
            giveMissingItems(player, missingItems);
        }
    });
}

function giveMissingItems(player, missingItems) {
    const invComp = player.getComponent("minecraft:inventory") || player.getComponent(BlockComponentTypes.Inventory);
    if (!invComp || !invComp.container) return;

    let count = 0;
    for (const [typeId, missingAmount] of Object.entries(missingItems)) {
        let amountLeft = missingAmount;
        while (amountLeft > 0) {
            const giveAmount = Math.min(amountLeft, 64);
            try {
                const item = new ItemStack(typeId, giveAmount);
                invComp.container.addItem(item);
            } catch (e) { break; }
            amountLeft -= giveAmount;
        }
        count++;
    }
    player.sendMessage(`§a[系統] 已成功補齊 ${count} 種缺失材料至背包！`);
}

// ==========================================
// 7. 使用者介面選單 (含 Undo)
// ==========================================


// ==========================================
// 投影匯出／匯入代碼 (跨世界搬移)
// Bedrock Script API 不能讀寫檔案，所以投影以文字代碼搬移：
// 在舊世界匯出複製整段代碼，到新世界貼上匯入即可，不需要任何檔案。
// 格式：BC1. + base64url(調色盤 + 相對座標的二進位資料)
// ==========================================
// BC-CODEC-START
const BC_CODE_PREFIX = "BC1.";
const BC_BASE64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

function bcEncodeBytesToBase64(bytes) {
    let out = "";
    for (let i = 0; i < bytes.length; i += 3) {
        const a = bytes[i], b = bytes[i + 1] ?? 0, c = bytes[i + 2] ?? 0;
        out += BC_BASE64[a >> 2];
        out += BC_BASE64[((a & 3) << 4) | (b >> 4)];
        if (i + 1 < bytes.length) out += BC_BASE64[((b & 15) << 2) | (c >> 6)];
        if (i + 2 < bytes.length) out += BC_BASE64[c & 63];
    }
    return out;
}

function bcDecodeBase64ToBytes(text) {
    const clean = text.replace(/[^A-Za-z0-9\-_]/g, "");
    const bytes = [];
    let buffer = 0, bits = 0;
    for (const ch of clean) {
        const value = BC_BASE64.indexOf(ch);
        if (value === -1) throw new Error("代碼含有無效字元");
        buffer = (buffer << 6) | value;
        bits += 6;
        if (bits >= 8) {
            bits -= 8;
            bytes.push((buffer >> bits) & 255);
        }
    }
    return bytes;
}

function bcWriteVarint(bytes, value) {
    let v = value >>> 0;
    do {
        let byte = v & 127;
        v >>>= 7;
        if (v) byte |= 128;
        bytes.push(byte);
    } while (v);
}

function bcWriteZigzag(bytes, value) {
    bcWriteVarint(bytes, (value << 1) ^ (value >> 31));
}

function bcWriteString(bytes, text) {
    const encoded = [];
    for (let i = 0; i < text.length; i++) {
        let code = text.charCodeAt(i);
        if (code < 128) encoded.push(code);
        else if (code < 2048) encoded.push(192 | (code >> 6), 128 | (code & 63));
        else encoded.push(224 | (code >> 12), 128 | ((code >> 6) & 63), 128 | (code & 63));
    }
    bcWriteVarint(bytes, encoded.length);
    for (const byte of encoded) bytes.push(byte);
}

const BC_STATE_SHORT_KEYS = {
    "minecraft:cardinal_direction": "c", "minecraft:facing_direction": "f",
    "minecraft:block_face": "b", "minecraft:pillar_axis": "p",
    "upper_block_bit": "u", "open_bit": "o", "door_hinge_bit": "h",
    "minecraft:vertical_half": "v", "top_slot_bit": "t",
    "upside_down_bit": "d", "weirdo_direction": "w",
    "rail_direction": "r", "wood_type": "y", "color": "l"
};
const BC_STATE_LONG_KEYS = Object.fromEntries(
    Object.entries(BC_STATE_SHORT_KEYS).map(([long, short]) => [short, long]));

function bcCompactStates(states) {
    const out = {};
    for (const [key, value] of Object.entries(states ?? {})) {
        // 連接狀態由鄰居推導，存了只會讓代碼變長。
        if (key.includes("connection_type") || key.endsWith("_connection")) continue;
        const shortKey = BC_STATE_SHORT_KEYS[key] ?? key;
        out[shortKey] = value === true ? 1 : value === false ? 0 : value;
    }
    return out;
}

function bcExpandStates(states) {
    const out = {};
    for (const [key, value] of Object.entries(states ?? {})) {
        const longKey = BC_STATE_LONG_KEYS[key] ?? key;
        out[longKey] = longKey.endsWith("_bit") && (value === 0 || value === 1)
            ? value === 1 : value;
    }
    return out;
}

// clipboard: { size, anchor, blocks: [{relX, relY, relZ, typeId, states}] }
function encodeClipboardToCode(clipboard) {
    const palette = [];
    const paletteIndex = new Map();
    const entries = clipboard.blocks.map((block) => {
        const compactStates = bcCompactStates(block.states);
        const shortTypeId = block.typeId.replace(/^minecraft:/, "");
        const key = `${shortTypeId}\n${JSON.stringify(compactStates)}`;
        if (!paletteIndex.has(key)) {
            paletteIndex.set(key, palette.length);
            palette.push({ typeId: shortTypeId, states: compactStates });
        }
        return { ...block, palette: paletteIndex.get(key) };
    }).sort((a, b) => a.relY - b.relY || a.relZ - b.relZ || a.relX - b.relX);

    const bytes = [];
    bcWriteVarint(bytes, clipboard.size.x);
    bcWriteVarint(bytes, clipboard.size.y);
    bcWriteVarint(bytes, clipboard.size.z);
    bcWriteZigzag(bytes, clipboard.anchor?.x ?? 0);
    bcWriteZigzag(bytes, clipboard.anchor?.y ?? 0);
    bcWriteZigzag(bytes, clipboard.anchor?.z ?? 0);
    bcWriteVarint(bytes, palette.length);
    for (const entry of palette) {
        bcWriteString(bytes, entry.typeId);
        bcWriteString(bytes, JSON.stringify(entry.states));
    }
    bcWriteVarint(bytes, entries.length);
    let prevY = 0, prevZ = 0, prevX = 0;
    for (const entry of entries) {
        bcWriteZigzag(bytes, entry.relY - prevY);
        bcWriteZigzag(bytes, entry.relZ - prevZ);
        bcWriteZigzag(bytes, entry.relX - prevX);
        bcWriteVarint(bytes, entry.palette);
        prevY = entry.relY; prevZ = entry.relZ; prevX = entry.relX;
    }
    return BC_CODE_PREFIX + bcEncodeBytesToBase64(bytes);
}

function decodeCodeToClipboard(code) {
    const text = String(code ?? "").trim();
    if (!text.startsWith(BC_CODE_PREFIX)) throw new Error("這不是 BlockCounter 投影代碼（開頭應為 BC1.）");
    const bytes = bcDecodeBase64ToBytes(text.slice(BC_CODE_PREFIX.length));
    let pos = 0;
    const readVarint = () => {
        let result = 0, shift = 0;
        while (true) {
            if (pos >= bytes.length) throw new Error("代碼不完整，請確認整段都複製到了");
            const byte = bytes[pos++];
            result |= (byte & 127) << shift;
            if (!(byte & 128)) return result >>> 0;
            shift += 7;
            if (shift > 35) throw new Error("代碼損壞");
        }
    };
    const readZigzag = () => {
        const value = readVarint();
        return (value >>> 1) ^ -(value & 1);
    };
    const readString = () => {
        const length = readVarint();
        if (pos + length > bytes.length) throw new Error("代碼不完整，請確認整段都複製到了");
        let out = "";
        const end = pos + length;
        while (pos < end) {
            const a = bytes[pos++];
            if (a < 128) out += String.fromCharCode(a);
            else if (a < 224) out += String.fromCharCode(((a & 31) << 6) | (bytes[pos++] & 63));
            else out += String.fromCharCode(((a & 15) << 12) | ((bytes[pos++] & 63) << 6) | (bytes[pos++] & 63));
        }
        return out;
    };

    const size = { x: readVarint(), y: readVarint(), z: readVarint() };
    const anchor = { x: readZigzag(), y: readZigzag(), z: readZigzag() };
    if (size.x * size.y * size.z > 250000) throw new Error("投影體積超過上限");
    const palette = [];
    const paletteCount = readVarint();
    for (let i = 0; i < paletteCount; i++) {
        const typeId = readString();
        let states = {};
        try { states = JSON.parse(readString()); } catch (e) { states = {}; }
        palette.push({
            typeId: typeId.includes(":") ? typeId : `minecraft:${typeId}`,
            states: bcExpandStates(states)
        });
    }
    const blocks = [];
    const blockCount = readVarint();
    let y = 0, z = 0, x = 0;
    for (let i = 0; i < blockCount; i++) {
        y += readZigzag(); z += readZigzag(); x += readZigzag();
        const entry = palette[readVarint()];
        if (!entry) throw new Error("代碼損壞");
        blocks.push({ relX: x, relY: y, relZ: z, typeId: entry.typeId, states: entry.states });
    }
    return { size, anchor, blocks };
}
// BC-CODEC-END

const BC_CODE_CHUNK_SIZE = 800;

function openExportCodeForm(player, chunkIndex = 0) {
    const clip = playerClipboards.get(player.id);
    if (!clip) return player.sendMessage("§c[錯誤] 剪貼簿是空的，請先複製一個區域或匯入代碼！");
    const code = bcClipboardToCode(clip);
    const chunkCount = Math.ceil(code.length / BC_CODE_CHUNK_SIZE);
    const current = Math.max(0, Math.min(chunkIndex, chunkCount - 1));
    const chunk = code.slice(current * BC_CODE_CHUNK_SIZE, (current + 1) * BC_CODE_CHUNK_SIZE);

    const form = new ActionFormData();
    form.title("匯出投影代碼");
    form.body(`共 ${clip.blocks.length} 個方塊，代碼 ${code.length} 字。\n` +
        "「顯示完整代碼」會一次顯示全部文字，全選即可一次複製；若被截斷，改用分段複製或轉換工具的匯入包。");
    form.button("顯示完整代碼（一次全選複製）");
    form.button(`顯示第 ${current + 1}/${chunkCount} 段（分段複製）`);
    if (current > 0) form.button("上一段");
    if (current + 1 < chunkCount) form.button("下一段");
    form.button("返回主選單");
    safeShowForm(player, form, (res) => {
        const labels = ["full", "show",
            ...(current > 0 ? ["prev"] : []),
            ...(current + 1 < chunkCount ? ["next"] : []),
            "back"];
        const action = labels[res.selection];
        if (action === "full") {
            const codeForm = new ModalFormData();
            codeForm.title(`投影代碼 完整 ${code.length} 字`);
            codeForm.textField("全部代碼都在這裡，全選（Ctrl+A）一次複製。", "", code);
            safeShowForm(player, codeForm, () => openExportCodeForm(player, current));
        } else if (action === "show") {
            const codeForm = new ModalFormData();
            codeForm.title(`投影代碼 第 ${current + 1}/${chunkCount} 段`);
            codeForm.textField(`全選複製這一段（${chunk.length} 字），到另一個世界依序貼上。`, "", chunk);
            safeShowForm(player, codeForm, () => openExportCodeForm(player, current));
        } else if (action === "prev") {
            openExportCodeForm(player, current - 1);
        } else if (action === "next") {
            openExportCodeForm(player, current + 1);
        } else {
            openMainMenu(player);
        }
    });
}

function openImportCodeForm(player) {
    const form = new ModalFormData();
    form.title("匯入投影代碼（多欄位一次貼完）");
    form.textField("第 1 欄：貼代碼開頭（每欄上限 100 字，依序往下貼，貼完留空即可）", "BC1....");
    for (let i = 2; i <= 30; i++) form.textField(`第 ${i} 欄`, "");
    safeShowForm(player, form, (res) => {
        const code = res.formValues.map((v) => String(v ?? "")).join("").replace(/\s+/g, "");
        if (!code) return;
        try {
            const { blocks, size } = bcApplyImportedCode(player, code);
            player.sendMessage(`[匯入] 成功！共 ${blocks.length} 個方塊（${size.x}x${size.y}x${size.z}）。`);
            player.sendMessage("拿「選區工具」對目標位置右鍵，即可在這個世界放下投影。");
        } catch (error) {
            player.sendMessage(`[匯入失敗] 收到 ${code.length} 字，代碼不完整或格式錯誤：${error.message ?? error}`);
        }
    });
}

// ==========================================
// 投影存檔庫 (存在這個世界裡，關掉重開還在)
// 用 world dynamic property 存投影代碼，太長就分段存。
// ==========================================
const BC_SAVE_INDEX_KEY = "bc:saves:index";
const BC_SAVE_CHUNK_SIZE = 8000;

function bcGetSaveNames() {
    try {
        return JSON.parse(world.getDynamicProperty(BC_SAVE_INDEX_KEY) ?? "[]");
    } catch (e) { return []; }
}

function bcSetSaveNames(names) {
    world.setDynamicProperty(BC_SAVE_INDEX_KEY, JSON.stringify(names));
}

function bcSaveProjection(name, code) {
    const chunks = Math.ceil(code.length / BC_SAVE_CHUNK_SIZE);
    world.setDynamicProperty(`bc:save:${name}:count`, chunks);
    for (let i = 0; i < chunks; i++) {
        world.setDynamicProperty(`bc:save:${name}:${i}`,
            code.slice(i * BC_SAVE_CHUNK_SIZE, (i + 1) * BC_SAVE_CHUNK_SIZE));
    }
    const names = bcGetSaveNames();
    if (!names.includes(name)) {
        names.push(name);
        bcSetSaveNames(names);
    }
}

function bcLoadProjectionCode(name) {
    const chunks = world.getDynamicProperty(`bc:save:${name}:count`);
    if (!chunks) return null;
    let code = "";
    for (let i = 0; i < chunks; i++) {
        code += world.getDynamicProperty(`bc:save:${name}:${i}`) ?? "";
    }
    return code;
}

function bcDeleteProjection(name) {
    const chunks = world.getDynamicProperty(`bc:save:${name}:count`) ?? 0;
    for (let i = 0; i < chunks; i++) {
        world.setDynamicProperty(`bc:save:${name}:${i}`, undefined);
    }
    world.setDynamicProperty(`bc:save:${name}:count`, undefined);
    bcSetSaveNames(bcGetSaveNames().filter((n) => n !== name));
}

function bcClipboardToCode(clip) {
    return encodeClipboardToCode({
        size: clip.size,
        anchor: clip.anchor,
        blocks: clip.blocks.map((block) => ({
            relX: block.relX, relY: block.relY, relZ: block.relZ,
            typeId: block.typeId,
            states: block.permutation ? block.permutation.getAllStates() : (block.states ?? {})
        }))
    });
}

function bcApplyImportedCode(player, code) {
    const decoded = decodeCodeToClipboard(code);
    const blocks = decoded.blocks.map((block) => {
        let permutation = null;
        try {
            permutation = BlockPermutation.resolve(block.typeId, block.states);
        } catch (e) {
            try { permutation = BlockPermutation.resolve(block.typeId); } catch (e2) {}
        }
        return { ...block, permutation };
    });
    playerClipboards.set(player.id, { size: decoded.size, anchor: decoded.anchor, blocks });
    playerPreviews.delete(player.id);
    clearHologramEntities(player.id, player);
    return { blocks, size: decoded.size };
}

function openSaveProjectionForm(player) {
    const clip = playerClipboards.get(player.id);
    if (!clip) return player.sendMessage("§c[錯誤] 剪貼簿是空的，請先複製一個區域！");
    const form = new ModalFormData();
    form.title("存入投影存檔庫");
    form.textField(`幫這個投影取個名字（${clip.blocks.length} 個方塊，存在這個世界裡）`, "例如：我的房子");
    safeShowForm(player, form, (res) => {
        const name = String(res.formValues[0] ?? "").trim();
        if (!name) return;
        try {
            bcSaveProjection(name, bcClipboardToCode(clip));
            player.sendMessage(`§a[存檔] 已存入「${name}」，之後在主選單「投影存檔庫」載入。`);
        } catch (error) {
            player.sendMessage(`§c[存檔失敗] ${error.message ?? error}`);
        }
    });
}

function openProjectionLibrary(player) {
    const names = bcGetSaveNames();
    const form = new ActionFormData();
    form.title("投影存檔庫");
    form.body(names.length
        ? `這個世界存了 ${names.length} 個投影，點名稱載入到剪貼簿。`
        : "還沒有存檔。先複製區域，再用主選單「存入投影存檔庫」。");
    const actions = [];
    for (const name of names) {
        form.button(`${name}`);
        actions.push({ type: "load", name });
    }
    for (const name of names) {
        form.button(`刪除「${name}」`);
        actions.push({ type: "delete", name });
    }
    form.button("返回主選單");
    actions.push({ type: "back" });
    safeShowForm(player, form, (res) => {
        const action = actions[res.selection];
        if (!action || action.type === "back") return openMainMenu(player);
        if (action.type === "extra") {
            return bcAddExtraPreview(player, action.name);
        }
        if (action.type === "delete") {
            bcDeleteProjection(action.name);
            player.sendMessage(`§e[存檔] 已刪除「${action.name}」。`);
            return openProjectionLibrary(player);
        }
        try {
            const code = bcLoadProjectionCode(action.name);
            if (!code) throw new Error("找不到存檔資料");
            const { blocks, size } = bcApplyImportedCode(player, code);
            player.sendMessage(`§a[載入] 「${action.name}」共 ${blocks.length} 個方塊（${size.x}×${size.y}×${size.z}），拿選區工具右鍵目標位置放下投影。`);
        } catch (error) {
            player.sendMessage(`§c[載入失敗] ${error.message ?? error}`);
        }
    });
}

// ==========================================
// Litematica 功能：微移、鏡像、多投影、進度、驗證
// ==========================================
const playerExtraPreviews = new Map();

function bcMirrorStates(states, axis) {
    const out = { ...(states ?? {}) };
    const flip = axis === "x"
        ? { east: "west", west: "east" }
        : { north: "south", south: "north" };
    for (const key of Object.keys(out)) {
        if (typeof out[key] === "string" && flip[out[key]]) out[key] = flip[out[key]];
    }
    return out;
}

function bcMirrorClipboard(player, axis) {
    const clip = playerClipboards.get(player.id);
    if (!clip) return player.sendMessage("[錯誤] 剪貼簿是空的！");
    const anchor = clip.anchor ?? { x: 0, y: 0, z: 0 };
    clip.blocks = clip.blocks.map((b) => {
        const states = b.permutation ? bcMirrorStates(b.permutation.getAllStates(), axis) : b.states;
        let permutation = null;
        try { permutation = BlockPermutation.resolve(b.typeId, states); } catch (e) { permutation = b.permutation; }
        return {
            ...b,
            relX: axis === "x" ? clip.size.x - 1 - 2 * anchor.x - b.relX : b.relX,
            relZ: axis === "z" ? clip.size.z - 1 - 2 * anchor.z - b.relZ : b.relZ,
            states, permutation
        };
    });
    const preview = playerPreviews.get(player.id);
    if (preview) {
        preview.blocks = clip.blocks;
        refreshHologramEntities(player, preview);
    }
    player.sendMessage(axis === "x" ? "[投影] 已左右鏡像翻轉。" : "[投影] 已前後鏡像翻轉。");
}

function bcNudgePreview(player, dx, dy, dz) {
    const preview = playerPreviews.get(player.id);
    if (!preview) return player.sendMessage("[錯誤] 還沒有投影，請先放下投影。");
    preview.origin = { x: preview.origin.x + dx, y: preview.origin.y + dy, z: preview.origin.z + dz };
    playerPreviews.set(player.id, preview);
    refreshHologramEntities(player, preview);
    player.sendMessage(`[投影] 已微移到 (${preview.origin.x}, ${preview.origin.y}, ${preview.origin.z})`);
}

function bcScanPreview(player) {
    const preview = playerPreviews.get(player.id);
    if (!preview) return null;
    const { origin, size, blocks, rotation } = preview;
    let correct = 0, wrong = 0, missing = 0;
    const remaining = {};
    const wrongPositions = [];
    for (const b of blocks) {
        const rotated = rotateRelCoords(b.relX, b.relZ, size.x, size.z, rotation);
        const pos = { x: origin.x + rotated.rx, y: origin.y + b.relY, z: origin.z + rotated.rz };
        let current = null;
        try { current = player.dimension.getBlock(pos); } catch (e) {}
        if (current && current.typeId === b.typeId) {
            correct++;
        } else if (!current || current.isAir) {
            missing++;
            remaining[b.typeId] = (remaining[b.typeId] ?? 0) + 1;
        } else {
            wrong++;
            remaining[b.typeId] = (remaining[b.typeId] ?? 0) + 1;
            if (wrongPositions.length < 200) wrongPositions.push(pos);
        }
    }
    return { total: blocks.length, correct, wrong, missing, remaining, wrongPositions };
}

function bcShowProgress(player, verify) {
    const scan = bcScanPreview(player);
    if (!scan) return player.sendMessage("[錯誤] 還沒有投影，請先放下投影。");
    const percent = scan.total ? Math.floor(scan.correct / scan.total * 100) : 100;
    const remainingText = Object.entries(scan.remaining)
        .sort((a, b) => b[1] - a[1])
        .map(([type, amount]) => `${getBlockDisplayName(type)} x ${amount}`)
        .join("\n") || "無，全部完成";
    const form = new ActionFormData();
    form.title(verify ? "放置驗證" : "建造進度");
    form.body(`完成 ${scan.correct}/${scan.total}（${percent}%）\n還沒放：${scan.missing}，放錯：${scan.wrong}\n\n還需要：\n${remainingText}`);
    form.button(verify ? "標出放錯位置（紅色粒子）" : "標出放錯位置（紅色粒子）");
    form.button("返回主選單");
    safeShowForm(player, form, (res) => {
        if (res.selection === 0) {
            for (const pos of scan.wrongPositions) {
                spawnCustomParticle(player.dimension, "minecraft:redstone_wire_dust_particle",
                    pos.x + 0.5, pos.y + 0.5, pos.z + 0.5);
            }
            player.sendMessage(`[驗證] 已標出 ${scan.wrongPositions.length} 個放錯位置。`);
        } else {
            openMainMenu(player);
        }
    });
}

function bcAddExtraPreview(player, name) {
    const code = bcLoadProjectionCode(name);
    if (!code) return player.sendMessage("[錯誤] 找不到存檔資料。");
    try {
        const decoded = decodeCodeToClipboard(code);
        const blocks = decoded.blocks.map((block) => {
            let permutation = null;
            try { permutation = BlockPermutation.resolve(block.typeId, block.states); }
            catch (e) { try { permutation = BlockPermutation.resolve(block.typeId); } catch (e2) {} }
            return { ...block, permutation };
        });
        const extras = playerExtraPreviews.get(player.id) ?? [];
        extras.push({
            name,
            preview: {
                origin: { x: Math.floor(player.location.x), y: Math.floor(player.location.y), z: Math.floor(player.location.z) },
                size: decoded.size, anchor: decoded.anchor, blocks, rotation: 0, layerFilter: -1
            }
        });
        playerExtraPreviews.set(player.id, extras);
        const main = playerPreviews.get(player.id);
        if (main) refreshHologramEntities(player, main);
        else bcRefreshExtraPreviews(player);
        player.sendMessage(`[多投影] 已同時顯示「${name}」（共 ${extras.length} 個附加投影），位置在你腳下。`);
    } catch (error) {
        player.sendMessage(`[多投影失敗] ${error.message ?? error}`);
    }
}

function bcRefreshExtraPreviews(player) {
    const extras = playerExtraPreviews.get(player.id) ?? [];
    for (const extra of extras) {
        refreshHologramEntities(player, extra.preview, { clearFirst: false });
    }
}

function bcClearExtraPreviews(player) {
    playerExtraPreviews.delete(player.id);
    const main = playerPreviews.get(player.id);
    if (main) refreshHologramEntities(player, main);
    else clearHologramEntities(player.id, player);
    player.sendMessage("[多投影] 已清除所有附加投影。");
}

function openProjectionAdjustMenu(player) {
    const form = new ActionFormData();
    form.title("投影微調與驗證");
    form.body("微移投影位置、鏡像翻轉、查看建造進度與驗證放錯的方塊。");
    const actions = [
        ["往東移 1 格", () => bcNudgePreview(player, 1, 0, 0)],
        ["往西移 1 格", () => bcNudgePreview(player, -1, 0, 0)],
        ["往南移 1 格", () => bcNudgePreview(player, 0, 0, 1)],
        ["往北移 1 格", () => bcNudgePreview(player, 0, 0, -1)],
        ["往上移 1 格", () => bcNudgePreview(player, 0, 1, 0)],
        ["往下移 1 格", () => bcNudgePreview(player, 0, -1, 0)],
        ["左右鏡像翻轉", () => bcMirrorClipboard(player, "x")],
        ["前後鏡像翻轉", () => bcMirrorClipboard(player, "z")],
        ["建造進度與剩餘材料", () => bcShowProgress(player, false)],
        ["放置驗證（標出放錯）", () => bcShowProgress(player, true)],
        ["清除附加投影", () => bcClearExtraPreviews(player)],
        ["返回主選單", () => openMainMenu(player)]
    ];
    for (const [label] of actions) form.button(label);
    safeShowForm(player, form, (res) => {
        const action = actions[res.selection];
        if (action) action[1]();
    });
}

function openMainMenu(player) {
    if (!player) return;
    const sel = playerSelections.get(player.id) || {};
    const clip = playerClipboards.get(player.id);
    const preview = playerPreviews.get(player.id);
    const hasUndo = playerUndoHistory.has(player.id);

    const p1Text = sel.p1 ? `${sel.p1.x}, ${sel.p1.y}, ${sel.p1.z}` : "未設定";
    const p2Text = sel.p2 ? `${sel.p2.x}, ${sel.p2.y}, ${sel.p2.z}` : "未設定";
    const clipText = clip ? `已複製 (${clip.blocks.length} 個方塊)` : "無";
    const rotation = preview?.rotation ?? 0;
    const rotText = `${((rotation % 4 + 4) % 4) * 90}°`;

    const form = new ActionFormData();
    form.title(`§b§c§m§r方塊統計控制台 v${BLOCKCOUNTER_VERSION}`);
    form.body(`目前座標：\nP1: §a${p1Text}\n§rP2: §a${p2Text}\n剪貼簿狀態：§e${clipText}\n投影角度：§b${rotText}`);

    // 用陣列依序註冊按鈕文字與對應動作，避免手動計算 index 造成錯位。
    const actions = [];

    actions.push({
        label: "方塊統計與分層檢視",
        run: () => {
            if (!sel.p1 || !sel.p2) return player.sendMessage("§c[錯誤] 請先設定 P1 與 P2！");
            countBlocks(player, sel.p1, sel.p2);
        }
    });

    actions.push({
        label: "複製目前區域",
        run: () => {
            if (!sel.p1 || !sel.p2) return player.sendMessage("§c[錯誤] 請先設定 P1 與 P2！");
            copyArea(player, sel.p1, sel.p2);
        }
    });

    if (clip) {
        actions.push({
            label: "手動輸入放置起點座標",
            run: () => openPlacementCoordForm(player)
        });
        actions.push({
            label: `旋轉投影角度 (目前 ${rotText})`,
            run: () => rotatePreviewInPlace(player, preview)
        });
    }

    if (preview) {
        actions.push({
            label: "切換分層顯示 (Layer Mode)",
            run: () => openLayerSelectMenu(player, preview)
        });
        actions.push({
            label: "一鍵貼上/建置結構",
            run: () => pasteStructure(player)
        });
        actions.push({
            label: "生存模式：用背包材料建造 (由下而上)",
            run: () => buildFromInventoryBottomUp(player, preview)
        });
    }

    if (hasUndo) {
        actions.push({
            label: "復原 (Undo) 上一次貼上/編輯",
            run: () => performUndo(player)
        });
    }

    if (clip) {
        actions.push({
            label: "匯出投影代碼（跨世界搬移）",
            run: () => openExportCodeForm(player)
        });
    }
    actions.push({
        label: "匯入投影代碼（貼上 BC1. 代碼）",
        run: () => openImportCodeForm(player)
    });
    if (clip) {
        actions.push({
            label: "存入投影存檔庫（這個世界）",
            run: () => openSaveProjectionForm(player)
        });
    }
    actions.push({
        label: "投影存檔庫",
        run: () => openProjectionLibrary(player)
    });
    {
        actions.push({
            label: "載入匯入包投影（一次匯入）",
            run: () => {
                try {
                    const chunks = world.getDynamicProperty("bc:import:count");
                    if (!chunks) {
                        player.sendMessage("[匯入包] 還沒偵測到匯入包。步驟：1) 用轉換工具下載 .mcpack 2) 雙擊匯入遊戲 3) 編輯世界、在行為包啟用「BlockCounter 投影匯入包」4) 進世界再按這個按鈕。");
                        return;
                    }
                    let code = "";
                    for (let i = 0; i < chunks; i++) code += world.getDynamicProperty(`bc:import:${i}`) ?? "";
                    const { blocks, size } = bcApplyImportedCode(player, code);
                    player.sendMessage(`[匯入包] 成功！共 ${blocks.length} 個方塊（${size.x}x${size.y}x${size.z}），拿選區工具右鍵目標位置放下投影。`);
                } catch (error) {
                    player.sendMessage(`[匯入包失敗] ${error.message ?? error}`);
                }
            }
        });
    }
    actions.push({
        label: "投影微調、鏡像、進度與驗證",
        run: () => openProjectionAdjustMenu(player)
    });
    actions.push({
        label: "自訂過濾方塊清單",
        run: () => openFilterMenu(player)
    });
    actions.push({
        label: "手動修改座標",
        run: () => openCoordForm(player, sel.p1 || { x: 0, y: 0, z: 0 }, sel.p2 || { x: 0, y: 0, z: 0 })
    });
    actions.push({
        label: "區域編輯 (清空/填滿/替換)",
        run: () => {
            if (!sel.p1 || !sel.p2) return player.sendMessage("§c[錯誤] 請先設定 P1 與 P2！");
            openAreaEditForm(player, sel.p1, sel.p2);
        }
    });
    actions.push({
        label: "清除選區與投影",
        run: () => {
            playerSelections.delete(player.id);
            playerClipboards.delete(player.id);
            playerPreviews.delete(player.id);
            clearPlayerBorder(player.id);
            clearHologramEntities(player.id, player);
            player.sendMessage("§e[系統] 已清除所有座標與投影狀態，蹲下+右鍵可重新框選 P1/P2。");
        }
    });

    for (const action of actions) form.button(action.label);

    safeShowForm(player, form, (res) => {
        const action = actions[res.selection];
        if (action) action.run();
    });
}

/**
 * 在原地把目前投影角度切換到下一個 90 度增量 (0 -> 90 -> 180 -> 270 -> 0)，
 * 不需要玩家重新站位、重新面向，馬上刷新全息實體。
 */
function rotatePreviewInPlace(player, preview) {
    if (!preview) {
        player.sendMessage("§e[投影] 新投影固定從 0° 開始；請先設定放置位置，再使用旋轉功能。");
        system.run(() => openMainMenu(player));
        return;
    }

    preview.rotation = ((preview.rotation ?? 0) + 1) % 4;
    playerPreviews.set(player.id, preview);
    refreshHologramEntities(player, preview);
    player.sendMessage(`§b[投影] 已旋轉至 ${preview.rotation * 90}°`);
    system.run(() => openMainMenu(player));
}

/**
 * 讓玩家直接輸入 X Y Z 座標，把投影起點設定在該座標，
 * 不需要親自走到該處點擊方塊。
 */
function openPlacementCoordForm(player) {
    const clip = playerClipboards.get(player.id);
    if (!clip) return player.sendMessage("§c[錯誤] 請先複製一個區域，剪貼簿才有結構可以放置！");

    const preview = playerPreviews.get(player.id);
    const fallback = preview ? preview.origin : player.location;

    const form = new ModalFormData();
    form.title("手動輸入放置起點座標");
    form.textField("X 座標", "例如：100", String(Math.floor(fallback.x)));
    form.textField("Y 座標", "例如：-60", String(Math.floor(fallback.y)));
    form.textField("Z 座標", "例如：200", String(Math.floor(fallback.z)));

    safeShowForm(player, form, (res) => {
        if (res.canceled || !res.formValues) return;
        const [xStr, yStr, zStr] = res.formValues;
        const x = parseInt(xStr, 10);
        const y = parseInt(yStr, 10);
        const z = parseInt(zStr, 10);

        if (Number.isNaN(x) || Number.isNaN(y) || Number.isNaN(z)) {
            player.sendMessage("§c[錯誤] 座標必須是整數！");
            return;
        }

        setPlacementTarget(player, { x, y, z });
    });
}

// ==========================================
// 格狀介面 (JSON UI)：統計結果與方塊選取共用
// 資源包 ui/bc_grid.json 把帶標記的表單畫成 12x5 格子，
// 圖示右下角顯示數量/，下方顯示中文名稱。
// 按鈕文字協定：§b§c§r + 6 字元標籤 + 中文名稱
// ==========================================
const BC_GRID_MARKER = "§b§c§g§r";
const BC_GRID_PAGE_SIZE = 60;

function bcGridButtonText(label, name) {
    return `§b§c§r${String(label ?? "").padStart(6, " ")}${name}`;
}

// items: [{name, label, icon, action}]，nav: [{label, action}]
function openGridForm(player, title, body, items, nav, onAction) {
    const form = new ActionFormData();
    form.title(BC_GRID_MARKER + title);
    form.body(body);
    for (let i = 0; i < BC_GRID_PAGE_SIZE; i++) {
        const item = items[i];
        if (item) form.button(bcGridButtonText(item.label, item.name), item.icon);
        else form.button("", "");
    }
    for (let i = 0; i < 8; i++) {
        const navItem = nav[i];
        form.button(navItem ? navItem.label : "", "");
    }
    safeShowForm(player, form, (res) => {
        if (res.selection === undefined) return;
        if (res.selection < BC_GRID_PAGE_SIZE) {
            const item = items[res.selection];
            if (item) onAction(item.action);
        } else {
            const navItem = nav[res.selection - BC_GRID_PAGE_SIZE];
            if (navItem) onAction(navItem.action);
        }
    });
}

function showResult(player, total, counts, layerCounts, info, page = 0) {
    const entries = Object.entries(counts)
        .filter(([, amount]) => amount > 0)
        .sort(([a], [b]) => a.localeCompare(b));
    const pageCount = Math.max(1, Math.ceil(entries.length / BC_GRID_PAGE_SIZE));
    const currentPage = Math.max(0, Math.min(page, pageCount - 1));
    const pageEntries = entries.slice(currentPage * BC_GRID_PAGE_SIZE, (currentPage + 1) * BC_GRID_PAGE_SIZE);
    const body = `體積 ${info.length}×${info.width}×${info.height}｜總數 ${formatItemAmount(total)}｜${entries.length} 種｜第 ${currentPage + 1}/${pageCount} 頁`;

    const items = pageEntries.map(([type, amount]) => ({
        name: getBlockDisplayName(type),
        label: amount > 99999 ? "99999+" : String(amount),
        icon: getBlockIconPath(type),
        action: { type: "block", id: type }
    }));
    const nav = [];
    if (currentPage > 0) nav.push({ label: "上一頁", action: { type: "page", page: currentPage - 1 } });
    if (currentPage + 1 < pageCount) nav.push({ label: "下一頁", action: { type: "page", page: currentPage + 1 } });
    nav.push({ label: "複製區域", action: { type: "copy" } });
    nav.push({ label: "分層", action: { type: "layers" } });
    nav.push({ label: "聊天清單", action: { type: "chat" } });
    nav.push({ label: "快速過濾", action: { type: "iconPicker" } });
    nav.push({ label: "確定", action: { type: "close" } });

    openGridForm(player, "方塊統計結果", body, items, nav, (action) => {
        if (action.type === "block") {
            openRegionBlockIconPicker(player, total, counts, layerCounts, info, action.id);
        } else if (action.type === "page") {
            showResult(player, total, counts, layerCounts, info, action.page);
        } else if (action.type === "copy") {
            const sel = playerSelections.get(player.id);
            if (sel && sel.p1 && sel.p2) copyArea(player, sel.p1, sel.p2);
        } else if (action.type === "layers") {
            showLayerResult(player, layerCounts, info);
        } else if (action.type === "chat") {
            const list = entries
                .map(([type, amount]) => `${getBlockDisplayName(type)}: ${formatItemAmount(amount)}`)
                .join("\n");
            world.sendMessage(`§e[${player.name} 的區域建材清單]\n${list}`);
        } else if (action.type === "iconPicker") {
            openRegionBlockIconPicker(player, total, counts, layerCounts, info);
        }
    });
}

function openRegionBlockIconPicker(player, total, counts, layerCounts, info, query = "", page = 0) {
    const filterList = getPlayerFilterList(player.id);
    const blockIds = Object.keys(counts)
        .filter((id) => counts[id] > 0)
        .sort((a, b) => a.localeCompare(b));
    const matchingIds = blockIds.filter((id) => blockMatchesQuery(id, query));
    const pageCount = Math.max(1, Math.ceil(matchingIds.length / BC_GRID_PAGE_SIZE));
    const currentPage = Math.max(0, Math.min(page, pageCount - 1));
    const pageIds = matchingIds.slice(currentPage * BC_GRID_PAGE_SIZE, (currentPage + 1) * BC_GRID_PAGE_SIZE);

    const items = pageIds.map((id) => ({
        name: getBlockDisplayName(id),
        label: filterList.includes(id) ? "" : String(counts[id]),
        icon: getBlockIconPath(id),
        action: { type: "block", id }
    }));
    const nav = [{ label: "搜尋", action: { type: "search" } }];
    if (currentPage > 0) nav.push({ label: "上一頁", action: { type: "page", page: currentPage - 1 } });
    if (currentPage + 1 < pageCount) nav.push({ label: "下一頁", action: { type: "page", page: currentPage + 1 } });
    nav.push({ label: "返回統計", action: { type: "back" } });

    openGridForm(player, "選取範圍方塊",
        `搜尋：${query || "全部"}｜${matchingIds.length} 種｜第 ${currentPage + 1}/${pageCount} 頁｜點格子加入過濾，已排除`,
        items, nav, (action) => {
            if (action.type === "search") {
                const searchForm = new ModalFormData();
                searchForm.title("搜尋選區方塊");
                searchForm.textField("輸入中文名稱或 ID", "例如：橡木、石頭、glass", query);
                safeShowForm(player, searchForm, (searchResponse) => {
                    const searchTerm = String(searchResponse.formValues[0] ?? "").trim();
                    openRegionBlockIconPicker(player, total, counts, layerCounts, info, searchTerm, 0);
                });
            } else if (action.type === "block") {
                const existingIndex = filterList.indexOf(action.id);
                if (existingIndex !== -1) filterList.splice(existingIndex, 1);
                filterList.unshift(action.id);
                player.sendMessage(existingIndex === -1
                    ? `§a[設定] 已將${getBlockDisplayName(action.id)}加入過濾清單。`
                    : `§e[設定] 已將${getBlockDisplayName(action.id)}移到最近使用最上方。`);
                const selection = playerSelections.get(player.id);
                if (!selection || !selection.p1 || !selection.p2) return;
                const updated = getAreaBlockCounts(player, selection.p1, selection.p2);
                const updatedTotal = Object.values(updated.counts).reduce((sum, count) => sum + count, 0);
                showResult(player, updatedTotal, updated.counts, updated.layerCounts, updated.info);
            } else if (action.type === "page") {
                openRegionBlockIconPicker(player, total, counts, layerCounts, info, query, action.page);
            } else {
                showResult(player, total, counts, layerCounts, info);
            }
        });
}

function openLayerSelectMenu(player, preview) {
    let currentLayer = preview.layerFilter;
    const maxLayer = preview.size.y - 1;

    let statusText = currentLayer === -1 
        ? "當前狀態：§a顯示全部層級 (All Layers)§r" 
        : `當前狀態：§e僅顯示第 ${currentLayer + 1} 層 / 共 ${preview.size.y} 層 (Y + ${currentLayer})§r`;

    const form = new ActionFormData();
    form.title("分層顯示設定");
    form.body(`${statusText}\n\n請點擊下方按鈕進行調整：`);

    form.button("向上一層");
    form.button("向下一層");
    form.button(currentLayer === -1 ? "切換為：單層顯示 (第 1 層)" : "切換為：顯示全部");
    form.button("關閉選單");

    safeShowForm(player, form, (res) => {
        const btnIndex = res.selection;

        if (btnIndex === 0) {
            currentLayer = currentLayer === -1 ? 0 : Math.min(currentLayer + 1, maxLayer);
        } else if (btnIndex === 1) {
            currentLayer = currentLayer === -1 ? maxLayer : Math.max(currentLayer - 1, 0);
        } else if (btnIndex === 2) {
            currentLayer = currentLayer === -1 ? 0 : -1;
        } else {
            return player.sendMessage("§a[系統] 已完成分層顯示設定。");
        }

        preview.layerFilter = currentLayer;
        playerPreviews.set(player.id, preview);
        refreshHologramEntities(player, preview);
        openLayerSelectMenu(player, preview);
    });
}

function openFilterMenu(player) {
    const filterList = getPlayerFilterList(player.id);
    let body = "§l當前過濾不統計的方塊：§r\n--------------------\n";
    filterList.forEach((id, index) => {
        body += `${index + 1}. ${getBlockDisplayName(id)}\n`;
    });

    const form = new ActionFormData();
    form.title("設定過濾方塊");
    form.body(body);
    form.button("新增過濾方塊");
    form.button("原版圖示物品籃選取");
    form.button("稽核所有可用方塊材質");
    form.button("移除過濾方塊");
    form.button("重置為預設清單");
    form.button("返回主選單");

    safeShowForm(player, form, (res) => {
        if (res.selection === 0) {
            openAddFilterForm(player);
        } else if (res.selection === 1) {
            openBlockFilterPicker(player);
        } else if (res.selection === 2) {
            auditAvailableBlockTextureMappings(player);
            openFilterMenu(player);
        } else if (res.selection === 3) {
            openRemoveFilterForm(player);
        } else if (res.selection === 4) {
            playerFilterLists.set(player.id, [...DEFAULT_FILTER_LIST]);
            player.sendMessage("§a[設定] 過濾清單已重置！");
            openFilterMenu(player);
        } else if (res.selection === 5) {
            openMainMenu(player);
        }
    });
}

function auditAvailableBlockTextureMappings(player) {
    let blockIds;
    try {
        blockIds = BlockTypes.getAll()
            .map((blockType) => blockType.id)
            .filter((id) => id !== "minecraft:air");
    } catch (error) {
        console.warn(`[BlockCounter] 無法稽核方塊材質對應: ${error}`);
        player.sendMessage("§c[錯誤] 無法載入世界可用方塊清單，請確認目前 Minecraft 版本支援新版 Script API。");
        return;
    }

    const unknownTypes = blockIds.filter((id) => getTextureIndexForBlock(id) === UNKNOWN_TEXTURE_INDEX);
    if (unknownTypes.length === 0) {
        player.sendMessage(`§a[材質稽核] 已檢查 ${blockIds.length} 種方塊，全部都有材質索引。`);
        return;
    }

    player.sendMessage(`§e[材質稽核] 已檢查 ${blockIds.length} 種方塊，尚有 ${unknownTypes.length} 種未映射：`);
    sendUnknownTextureDiagnostics(player, unknownTypes, "材質稽核");
}

function openBlockFilterPicker(player, query = "", page = 0) {
    let blockIds;
    try {
        blockIds = BlockTypes.getAll()
            .map((blockType) => blockType.id)
            .filter((id) => id !== "minecraft:air")
            .sort((a, b) => a.localeCompare(b));
    } catch (error) {
        console.warn(`[BlockCounter] 無法取得可選方塊清單: ${error}`);
        player.sendMessage("§c[錯誤] 無法載入方塊清單，請確認目前 Minecraft 版本支援新版 Script API。");
        return;
    }

    const filterList = getPlayerFilterList(player.id);
    const filterPriority = new Map(filterList.map((id, index) => [id, index]));
    const matchingIds = blockIds
        .filter((id) => blockMatchesQuery(id, query))
        .sort((a, b) => {
            const aPriority = filterPriority.has(a) ? filterPriority.get(a) : Number.POSITIVE_INFINITY;
            const bPriority = filterPriority.has(b) ? filterPriority.get(b) : Number.POSITIVE_INFINITY;
            return aPriority - bPriority || a.localeCompare(b);
        });
    const pageCount = Math.max(1, Math.ceil(matchingIds.length / BC_GRID_PAGE_SIZE));
    const currentPage = Math.max(0, Math.min(page, pageCount - 1));
    const pageIds = matchingIds.slice(currentPage * BC_GRID_PAGE_SIZE, (currentPage + 1) * BC_GRID_PAGE_SIZE);

    const items = pageIds.map((id) => ({
        name: getBlockDisplayName(id),
        label: filterList.includes(id) ? "" : "",
        icon: getBlockIconPath(id),
        action: { type: "block", id }
    }));
    const nav = [{ label: "搜尋", action: { type: "search" } }];
    if (currentPage > 0) nav.push({ label: "上一頁", action: { type: "page", page: currentPage - 1 } });
    if (currentPage + 1 < pageCount) nav.push({ label: "下一頁", action: { type: "page", page: currentPage + 1 } });
    nav.push({ label: "返回設定", action: { type: "back" } });

    openGridForm(player, "選取要排除的方塊",
        `搜尋：${query || "全部方塊"}｜${matchingIds.length} 個｜第 ${currentPage + 1}/${pageCount} 頁｜點格子切換，已排除`,
        items, nav, (action) => {
            if (action.type === "search") {
                const searchForm = new ModalFormData();
                searchForm.title("搜尋方塊");
                searchForm.textField("輸入中文名稱或 ID", "例如：橡木、石頭、glass", query);
                safeShowForm(player, searchForm, (searchResponse) => {
                    const searchTerm = String(searchResponse.formValues[0] ?? "").trim();
                    openBlockFilterPicker(player, searchTerm, 0);
                });
            } else if (action.type === "block") {
                const existingIndex = filterList.indexOf(action.id);
                if (existingIndex !== -1) {
                    filterList.splice(existingIndex, 1);
                    player.sendMessage(`§e[設定] 已將${getBlockDisplayName(action.id)}移出過濾清單，之後會統計它。`);
                } else {
                    filterList.unshift(action.id);
                    player.sendMessage(`§a[設定] 已將${getBlockDisplayName(action.id)}加入過濾清單！`);
                }
                openBlockFilterPicker(player, query, currentPage);
            } else if (action.type === "page") {
                openBlockFilterPicker(player, query, action.page);
            } else {
                openFilterMenu(player);
            }
        });
}

function openAddFilterForm(player) {
    const form = new ModalFormData();
    form.title("新增過濾方塊");
    form.textField("輸入要過濾的方塊 ID", "minecraft:glass", "glass");

    safeShowForm(player, form, (res) => {
        let input = res.formValues[0].trim();
        if (!input) return;
        if (!input.includes(":")) input = "minecraft:" + input;

        const list = getPlayerFilterList(player.id);
        const existingIndex = list.indexOf(input);
        if (existingIndex !== -1) list.splice(existingIndex, 1);
        list.unshift(input);
        player.sendMessage(existingIndex === -1
            ? `§a[設定] 已將 ${input} 加入過濾清單並移到最上方！`
            : `§e[設定] 已將 ${input} 移到最近使用清單最上方。`);
        openFilterMenu(player);
    });
}

function openRemoveFilterForm(player) {
    const list = getPlayerFilterList(player.id);
    if (list.length === 0) return openFilterMenu(player);

    const form = new ModalFormData();
    form.title("移除過濾方塊");
    form.dropdown("選擇要移除的過濾方塊：", list.map(item => getBlockDisplayName(item)));

    safeShowForm(player, form, (res) => {
        const removedItem = list.splice(res.formValues[0], 1);
        player.sendMessage(`§e[設定] 已移除 ${removedItem}！`);
        openFilterMenu(player);
    });
}

function showLayerResult(player, layerCounts, info) {
    let body = "§lY 軸分層數據：§r\n--------------------\n";
    for (let y = info.minY; y <= info.maxY; y++) {
        const lData = layerCounts[y];
        if (!lData) continue;
        const items = Object.entries(lData);
        if (items.length === 0) continue;

        body += `§e[Y = ${y}]§r\n`;
        for (const [type, num] of items) {
            body += ` ├ ${getBlockDisplayName(type)}: ${num} 個\n`;
        }
        body += "\n";
    }

    const form = new ActionFormData();
    form.title("Y 軸分層數據");
    form.body(body);
    form.button("返回主統計");

    safeShowForm(player, form, () => {
        const sel = playerSelections.get(player.id);
        if (!sel || !sel.p1 || !sel.p2) return;
        const { counts, layerCounts: lc, info: inf } = getAreaBlockCounts(player, sel.p1, sel.p2);
        let total = 0;
        for (const num of Object.values(counts)) total += num;
        showResult(player, total, counts, lc, inf);
    });
}

// ==========================================
// 8. 區域編輯 (Fill / Replace / Clear)
// ==========================================

function openAreaEditForm(player, p1, p2) {
    const form = new ActionFormData();
    form.title("區域編輯工具");
    form.body("警告：此操作將會直接變更世界中的方塊！");
    form.button("清空選區 (清為空氣)");
    form.button("填滿選區 (Fill)");
    form.button("替換特定方塊 (Replace)");

    safeShowForm(player, form, (res) => {
        if (res.selection === 0) {
            executeFill(player, p1, p2, "minecraft:air");
        } else if (res.selection === 1) {
            openBlockInputForm(player, "填滿區域", (blockId) => {
                executeFill(player, p1, p2, blockId);
            });
        } else if (res.selection === 2) {
            openReplaceForm(player, p1, p2);
        }
    });
}

function openBlockInputForm(player, title, onConfirm) {
    const form = new ModalFormData();
    form.title(title);
    form.textField("輸入目標方塊 ID", "minecraft:stone", "stone");
    
    safeShowForm(player, form, (res) => {
        let raw = res.formValues[0].trim();
        if (!raw.includes(":")) raw = "minecraft:" + raw;
        onConfirm(raw);
    });
}

function openReplaceForm(player, p1, p2) {
    const form = new ModalFormData();
    form.title("替換特定方塊");
    form.textField("要被換掉的方塊 (Target)", "minecraft:dirt", "dirt");
    form.textField("替換成的新方塊 (New)", "minecraft:stone", "stone");

    safeShowForm(player, form, (res) => {
        let target = res.formValues[0].trim();
        let newBlock = res.formValues[1].trim();
        if (!target.includes(":")) target = "minecraft:" + target;
        if (!newBlock.includes(":")) newBlock = "minecraft:" + newBlock;

        executeReplace(player, p1, p2, target, newBlock);
    });
}

function executeFill(player, p1, p2, blockTypeId) {
    const { minX, maxX, minY, maxY, minZ, maxZ } = getMinMax(p1, p2);

    recordUndoSnapshot(player, minX, maxX, minY, maxY, minZ, maxZ);

    const dim = player.dimension;
    let count = 0;

    for (let x = minX; x <= maxX; x++) {
        for (let y = minY; y <= maxY; y++) {
            for (let z = minZ; z <= maxZ; z++) {
                try {
                    dim.getBlock({ x, y, z })?.setType(blockTypeId);
                    count++;
                } catch (e) {}
            }
        }
    }
    player.sendMessage(`§a[系統] 已將 ${count} 個方塊設定為 ${blockTypeId}！`);
    player.sendMessage(`§e可在主選單點擊「↩復原 (Undo)」復原此操作。`);
}

function executeReplace(player, p1, p2, targetId, newId) {
    const { minX, maxX, minY, maxY, minZ, maxZ } = getMinMax(p1, p2);

    recordUndoSnapshot(player, minX, maxX, minY, maxY, minZ, maxZ);

    const dim = player.dimension;
    let count = 0;

    for (let x = minX; x <= maxX; x++) {
        for (let y = minY; y <= maxY; y++) {
            for (let z = minZ; z <= maxZ; z++) {
                try {
                    const b = dim.getBlock({ x, y, z });
                    if (b && b.typeId === targetId) {
                        b.setType(newId);
                        count++;
                    }
                } catch (e) {}
            }
        }
    }
    player.sendMessage(`§a[系統] 已將 ${count} 個 ${targetId} 替換為 ${newId}！`);
    player.sendMessage(`§e可在主選單點擊「↩復原 (Undo)」復原此操作。`);
}

function openCoordForm(player, p1, p2) {
    const form = new ModalFormData();
    form.title("手動設定座標");
    form.textField("[P1 座標] (x y z)", "例如: 10 -60 15", `${p1.x} ${p1.y} ${p1.z}`);
    form.textField("[P2 座標] (x y z)", "例如: 20 -50 25", `${p2.x} ${p2.y} ${p2.z}`);

    safeShowForm(player, form, response => {
        const [p1Str, p2Str] = response.formValues;
        const parsePos = (str) => {
            const parts = str.trim().split(/\s+/).map(Number);
            if (parts.length === 3 && parts.every((n) => !isNaN(n))) {
                return { x: parts[0], y: parts[1], z: parts[2] };
            }
            return null;
        };

        const pos1 = parsePos(p1Str);
        const pos2 = parsePos(p2Str);
        if (!pos1 || !pos2) return player.sendMessage("§c[錯誤] 座標格式不正確！");

        playerSelections.set(player.id, { p1: pos1, p2: pos2 });
        startBorderParticles(player, pos1, pos2);
        countBlocks(player, pos1, pos2);
    });
}

function countBlocks(player, p1, p2) {
    const { counts, layerCounts, info } = getAreaBlockCounts(player, p1, p2);
    let total = 0;
    for (const num of Object.values(counts)) total += num;
    showResult(player, total, counts, layerCounts, info);
}

// ==========================================
// 9. 粒子邊框顯示 (Border Particle Effects)
// ==========================================

function startBorderParticles(player, p1, p2) {
    const pId = player.id;
    clearPlayerBorder(pId);

    const { minX, maxX, minY, maxY, minZ, maxZ } = getMinMax(p1, p2);
    const dimension = player.dimension;

    const intervalId = system.runInterval(() => {
        if (!player.isValid()) return clearPlayerBorder(pId);
        
        for (let x = minX; x <= maxX + 1; x += 1) {
            spawnCustomParticle(dimension, "minecraft:villager_happy", x, minY, minZ);
            spawnCustomParticle(dimension, "minecraft:villager_happy", x, maxY + 1, minZ);
            spawnCustomParticle(dimension, "minecraft:villager_happy", x, minY, maxZ + 1);
            spawnCustomParticle(dimension, "minecraft:villager_happy", x, maxY + 1, maxZ + 1);
        }
        
        for (let y = minY; y <= maxY + 1; y += 1) {
            spawnCustomParticle(dimension, "minecraft:villager_happy", minX, y, minZ);
            spawnCustomParticle(dimension, "minecraft:villager_happy", maxX + 1, y, minZ);
            spawnCustomParticle(dimension, "minecraft:villager_happy", minX, y, maxZ + 1);
            spawnCustomParticle(dimension, "minecraft:villager_happy", maxX + 1, y, maxZ + 1);
        }
        
        for (let z = minZ; z <= maxZ + 1; z += 1) {
            spawnCustomParticle(dimension, "minecraft:villager_happy", minX, minY, z);
            spawnCustomParticle(dimension, "minecraft:villager_happy", minX, maxY + 1, z);
            spawnCustomParticle(dimension, "minecraft:villager_happy", maxX + 1, minY, z);
            spawnCustomParticle(dimension, "minecraft:villager_happy", maxX + 1, maxY + 1, z);
        }
    }, 10);

    playerIntervals.set(pId, intervalId);
}

function clearPlayerBorder(pId) {
    if (playerIntervals.has(pId)) {
        system.clearRun(playerIntervals.get(pId));
        playerIntervals.delete(pId);
    }
}

world.afterEvents.playerSpawn.subscribe((event) => {
    system.runTimeout(() => notifyPlayerOfVersion(event.player), 40);
});

system.runTimeout(() => {
    for (const player of world.getPlayers()) {
        notifyPlayerOfVersion(player);
    }
}, 40);
// ===== 校準展廳 /scriptevent bc:calib =====
system.afterEvents.scriptEventReceive.subscribe((event) => {
    if (event.id !== "bc:calib" || !event.sourceEntity) return;
    const player = event.sourceEntity;
    const dim = player.dimension;
    const base = { x: Math.floor(player.location.x), y: Math.floor(player.location.y), z: Math.floor(player.location.z) + 3 };
    const items = [
        ["minecraft:oak_stairs", "weirdo_direction"],
        ["minecraft:torch", "torch_facing_direction"],
        ["minecraft:fence_gate", "minecraft:cardinal_direction"],
        ["minecraft:wall_sign", "facing_direction"],
        ["minecraft:wooden_door", "minecraft:cardinal_direction"]
    ];
    const dirs = ["north", "east", "south", "west"];
    try { for (const e of dim.getEntities({ type: "minecraft:item", location: base, maxDistance: 30 })) e.remove(); } catch (e) {}
    items.forEach(([typeId, stateKey], row) => {
        dirs.forEach((dir, col) => {
            const x = base.x + col * 3, y = base.y, z = base.z + row * 4;
            try {
                const stateVal = stateKey === "weirdo_direction" ? col : stateKey === "facing_direction" ? ({north:2,south:3,west:4,east:5})[dir] : dir;
                const perm = BlockPermutation.resolve(typeId, { [stateKey]: stateVal });
                if (typeId === "minecraft:torch") { const off = {north:[0,-1],south:[0,1],east:[1,0],west:[-1,0]}[dir];
                    try { dim.getBlock({ x: x + off[0], y, z: z + off[1] })?.setType("minecraft:stone"); } catch (e) {} }
                dim.getBlock({ x, y, z })?.setPermutation(perm);
                if (typeId === "minecraft:wooden_door") { try { dim.getBlock({ x, y: y + 1, z })?.setPermutation(BlockPermutation.resolve(typeId, { [stateKey]: stateVal, "upper_block_bit": true })); } catch (e) {} }
                const shape = getHologramShape(typeId, perm, 0, null);
                const holo = dim.spawnEntity("custom:hologram_block", { x: x + 0.5, y, z: z + 2.5 });
                holo.setRotation({ x: 0, y: shape.yaw });
                holo.nameTag = `${typeId.replace("minecraft:", "")} ${dir} yaw${shape.yaw}`;
                system.run(() => {
                    try {
                        holo.setProperty("custom:tex_index", getTextureIndexForBlock(typeId, perm));
                        holo.setProperty("custom:shape_index", shape.shapeIndex);
                    } catch (e) {}
                });
            } catch (e) { player.sendMessage(`[calib] ${typeId} ${dir} 失敗: ${e}`);
                try { player.sendMessage(`[calib] 合法狀態: ${JSON.stringify(BlockPermutation.resolve(typeId).getAllStates())}`); } catch (e2) {} }
        });
    });
    // 四色方位標記：北紅 東藍 南黃 西綠
    const wool = [["minecraft:red_wool",4,-2],["minecraft:blue_wool",11,8],["minecraft:yellow_wool",4,19],["minecraft:green_wool",-2,8]];
    for (const [w,dx,dz] of wool) { try { dim.getBlock({x:base.x+dx,y:base.y,z:base.z+dz})?.setType(w); } catch(e){} }
    player.sendMessage("[calib] 已排出真方塊與全息投影。方位標記：北=紅 東=藍 南=黃 西=綠，請俯視截圖。");
});

system.afterEvents.scriptEventReceive.subscribe((event) => {
    if (!event.sourceEntity) return;
    const player = event.sourceEntity;
    if (event.id === "bc:states") {
        const id = (event.message || "").trim() || "minecraft:oak_door";
        try { player.sendMessage(`[states] ${id} ${JSON.stringify(BlockPermutation.resolve(id).getAllStates())}`); }
        catch (e) { const kw = id.replace("minecraft:", "").split("_").pop();
            const near = BlockTypes.getAll().map(t => t.id).filter(x => x.includes(kw)).slice(0, 15);
            player.sendMessage(`[states] ${id} 不存在。相近ID: ${near.join(", ")}`); }
    } else if (event.id === "bc:facing") {
        const r = player.getRotation(), l = player.location;
        const dirs = ["south","southwest","west","northwest","north","northeast","east","southeast"];
        player.sendMessage(`[facing] yaw=${r.y.toFixed(1)} pitch=${r.x.toFixed(1)} 面向=${dirs[Math.round(((r.y%360)+360)%360/45)%8]} 座標=${l.x.toFixed(1)},${l.y.toFixed(1)},${l.z.toFixed(1)}`);
    }
});
