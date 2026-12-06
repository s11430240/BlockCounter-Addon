const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const mainScriptPath = path.join(root, "BlockCounter_BP", "scripts", "main.js");
const entityPath = path.join(root, "BlockCounter_RP", "entity", "hologram_block.entity.json");
const controllerPath = path.join(root, "BlockCounter_RP", "render_controllers", "hologram_block.render_controllers.json");
const behaviorEntityPath = path.join(root, "BlockCounter_BP", "entities", "hologram_block.json");
const outputPath = path.join(root, "BlockCounter_BP", "scripts", "block_texture_icons.js");

const mainScript = fs.readFileSync(mainScriptPath, "utf8");
const tableMatch = mainScript.match(/const BLOCK_TEXTURE_TABLE = (\[[\s\S]*?\n\]);/);
if (!tableMatch) throw new Error("BLOCK_TEXTURE_TABLE was not found in main.js.");

const textureTable = JSON.parse(tableMatch[1]);
const indexes = textureTable.map(([index]) => index);
const maxIndex = Math.max(...indexes);
const expectedIndexes = Array.from({ length: maxIndex }, (_, offset) => offset + 1);
if (JSON.stringify(indexes) !== JSON.stringify(expectedIndexes)) {
    throw new Error("BLOCK_TEXTURE_TABLE indexes must be unique and contiguous from 1.");
}

const mappedIds = new Set();
for (const [, ids] of textureTable) {
    for (const id of ids) {
        if (mappedIds.has(id)) throw new Error(`Block ID is mapped more than once: ${id}`);
        mappedIds.add(id);
    }
}

const requiredBlockIds = [
    "minecraft:cinnabar_bricks",
    "minecraft:cinnabar_brick_wall",
    "minecraft:mud_bricks",
    "minecraft:mud_brick_wall",
    "minecraft:resin_bricks",
    "minecraft:resin_brick_wall",
    "minecraft:sulfur_bricks",
    "minecraft:sulfur_brick_wall",
    "minecraft:iron_bars",
    "minecraft:prismarine_bricks",
    "minecraft:dark_prismarine",
    "minecraft:sandstone",
    "minecraft:red_sandstone",
    "minecraft:cut_sandstone",
    "minecraft:smooth_sandstone",
    "minecraft:cut_red_sandstone",
    "minecraft:smooth_red_sandstone"
];
for (const id of requiredBlockIds) {
    if (!mappedIds.has(id)) throw new Error(`Required block texture mapping is missing: ${id}`);
}

const entity = JSON.parse(fs.readFileSync(entityPath, "utf8"));
const textureAliases = entity["minecraft:client_entity"].description.textures;
const iconPaths = [];
for (let index = 0; index <= maxIndex; index++) {
    const key = `tex_${index}`;
    if (typeof textureAliases[key] !== "string") {
        throw new Error(`Resource-pack entity texture alias is missing: ${key}`);
    }
    iconPaths.push(textureAliases[key]);
}
for (const key of Object.keys(textureAliases)) {
    const match = key.match(/^tex_(\d+)$/);
    if (match && Number(match[1]) > maxIndex) {
        throw new Error(`Resource-pack entity has an out-of-range texture alias: ${key}`);
    }
}

const controller = JSON.parse(fs.readFileSync(controllerPath, "utf8"));
const textureArrays = [];
function collectTextureArrays(value) {
    if (!value || typeof value !== "object") return;
    if (Array.isArray(value) && value[0] === "Texture.tex_0") {
        textureArrays.push(value);
        return;
    }
    for (const nestedValue of Object.values(value)) collectTextureArrays(nestedValue);
}
collectTextureArrays(controller);
if (textureArrays.length !== 4) {
    throw new Error(`Expected four render-controller texture arrays, found ${textureArrays.length}.`);
}
for (const textureArray of textureArrays) {
    if (textureArray.length !== maxIndex + 1) {
        throw new Error(`Render-controller texture array has ${textureArray.length} entries; expected ${maxIndex + 1}.`);
    }
    for (let index = 0; index <= maxIndex; index++) {
        if (textureArray[index] !== `Texture.tex_${index}`) {
            throw new Error(`Render-controller texture array is out of sync at index ${index}.`);
        }
    }
}

const behaviorEntity = JSON.parse(fs.readFileSync(behaviorEntityPath, "utf8"));
const properties = behaviorEntity["minecraft:entity"].description.properties;
for (const propertyName of [
    "custom:tex_index",
    "custom:tex_side",
    "custom:tex_top",
    "custom:tex_bottom"
]) {
    const property = properties[propertyName];
    if (!property || property.range[0] !== 0 || property.range[1] !== maxIndex) {
        throw new Error(`${propertyName} range must be [0, ${maxIndex}].`);
    }
}

const fallbackMatch = mainScript.match(/const BLOCK_FALLBACK_MAP = \{([\s\S]*?)\n\};/);
if (!fallbackMatch) throw new Error("BLOCK_FALLBACK_MAP was not found in main.js.");
const fallbackJson = fallbackMatch[1]
    .replace(/\/\/[^\r\n]*/g, "")
    .replace(/,\s*$/, "");
const fallbackMap = JSON.parse(`{${fallbackJson}}`);
for (const [blockId, fallbackId] of Object.entries(fallbackMap)) {
    if (!mappedIds.has(fallbackId)) {
        throw new Error(`Fallback for ${blockId} has no texture-table mapping: ${fallbackId}`);
    }
}

const aliasMatch = mainScript.match(/const IRREGULAR_BASE_BLOCK = \{([\s\S]*?)\n\};/);
if (!aliasMatch) throw new Error("IRREGULAR_BASE_BLOCK was not found in main.js.");
const aliasJson = aliasMatch[1]
    .replace(/\/\/[^\r\n]*/g, "")
    .replace(/,\s*$/, "");
const irregularAliases = JSON.parse(`{${aliasJson}}`);
for (const [blockName, aliasId] of Object.entries(irregularAliases)) {
    if (!mappedIds.has(aliasId)) {
        throw new Error(`Alias for ${blockName} has no texture-table mapping: ${aliasId}`);
    }
}

const woodSpeciesMatch = mainScript.match(/const WOOD_SPECIES = new Set\(\[([\s\S]*?)\]\);/);
if (!woodSpeciesMatch) throw new Error("WOOD_SPECIES was not found in main.js.");
const woodSpecies = [...woodSpeciesMatch[1].matchAll(/"([^"]+)"/g)].map((match) => match[1]);
for (const species of woodSpecies) {
    if (!mappedIds.has(`minecraft:${species}_planks`)) {
        throw new Error(`Wood species has no planks texture mapping: ${species}`);
    }
}

const suffixMatch = mainScript.match(/const NON_FULL_BLOCK_SUFFIXES = \[([\s\S]*?)\];/);
if (!suffixMatch) throw new Error("NON_FULL_BLOCK_SUFFIXES was not found in main.js.");
const nonFullSuffixes = new Set([...suffixMatch[1].matchAll(/"([^"]+)"/g)].map((match) => match[1]));
for (const suffix of [
    "_slab", "_double_slab", "_stairs", "_wall", "_fence", "_fence_gate",
    "_pressure_plate", "_button", "_trapdoor", "_door", "_pane", "_carpet",
    "_sign", "_standing_sign", "_hanging_sign"
]) {
    if (!nonFullSuffixes.has(suffix)) {
        throw new Error(`Non-full block suffix is missing: ${suffix}`);
    }
}

const generated = [
    "// Generated from BlockCounter_RP/entity/hologram_block.entity.json by scripts/generate-block-icon-map.js.",
    `export const BLOCK_TEXTURE_ICON_PATHS = Object.freeze(${JSON.stringify(iconPaths, null, 4)});`,
    ""
].join("\n");
fs.writeFileSync(outputPath, generated, "utf8");
console.log(`Validated ${mappedIds.size} mapped block IDs and ${maxIndex + 1} synchronized texture icons.`);
