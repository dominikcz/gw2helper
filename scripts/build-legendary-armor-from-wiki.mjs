/**
 * build-legendary-armor-from-wiki.mjs
 *
 * Builds complete legendary armor BOM from GW2 Wiki.
 *
 * Approach:
 *   1. Parse "Legendary armor" main page to discover all armor sets.
 *   2. For each armor set, fetch individual piece pages (e.g., Perfected Envoy Boots).
 *   3. Parse {{recipe}} blocks from each piece page to get ingredients.
 *   4. Recursively expand "Gift of..." items using existing common.json components.
 *   5. Output: static/data/legendary/armor.json
 *
 * Output:
 *   - static/data/legendary/armor.json  (armor pieces with ingredient IDs)
 *
 * Usage:
 *   node scripts/build-legendary-armor-from-wiki.mjs [--force]
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const LEGENDARY_DIR = path.join(ROOT_DIR, 'static', 'data', 'legendary');

// ─── Configuration ───────────────────────────────────────────────────

const GW2_WIKI = 'https://wiki.guildwars2.com/api.php';
const GW2_API = 'https://api.guildwars2.com/v2';
const REQUEST_DELAY_MS = 200;

// ─── HTTP helpers ────────────────────────────────────────────────────

let lastRequestTime = 0;

async function sleep(ms) {
    if (ms > 0) await new Promise(r => setTimeout(r, ms));
}

async function throttledFetch(url, delayMs = REQUEST_DELAY_MS) {
    const elapsed = Date.now() - lastRequestTime;
    if (elapsed < delayMs) await sleep(delayMs - elapsed);

    const res = await fetch(url, {
        headers: { 'User-Agent': 'gw2helper-cache-bot/2.0', Accept: 'application/json' },
    });
    lastRequestTime = Date.now();

    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    return await res.json();
}

// ─── Wiki API helpers ────────────────────────────────────────────────

async function fetchPageWikitext(pageTitle) {
    const url = `${GW2_WIKI}?action=parse&page=${encodeURIComponent(pageTitle)}&prop=wikitext&format=json`;
    const json = await throttledFetch(url);
    return json?.parse?.wikitext?.['*'] || '';
}

// ─── Item ID resolution ──────────────────────────────────────────────

/** @type {Map<string, number>} name → ID (case-insensitive lookup) */
const nameToIdMap = new Map();
/** @type {Map<number, {name: string, icon: string}>} ID → details */
const idToDetailsMap = new Map();

/**
 * Pre-load all legendary armory items into cache.
 */
async function loadLegendaryArmory() {
    console.log('  Loading legendary armory items...');
    const listUrl = `${GW2_API}/legendaryarmory?language=en`;
    const idList = await throttledFetch(listUrl);

    if (!idList || idList.length === 0) {
        console.log('  ⚠ No legendary armory items found');
        return;
    }

    console.log(`  Found ${idList.length} IDs, fetching details in batches...`);

    // Fetch item details in batches of 50
    const batchSize = 50;
    for (let i = 0; i < idList.length; i += batchSize) {
        const batch = idList.slice(i, i + batchSize);
        const ids = batch.join(',');
        const detailsUrl = `${GW2_API}/items?ids=${ids}&language=en`;
        const details = await throttledFetch(detailsUrl);

        if (details) {
            for (const item of details) {
                const key = item.name.toLowerCase();
                nameToIdMap.set(key, item.id);
                idToDetailsMap.set(item.id, { name: item.name, icon: item.icon });
            }
        }
    }

    console.log(`  ✓ Loaded ${idToDetailsMap.size} legendary armory items`);
}

/**
 * Resolve item ID by name.
 * @param {string} name
 * @returns {number | null}
 */
async function resolveItemIdByName(name) {
    // Clean up wiki artifacts
    name = name.replace(/}}$/, '').trim();

    // Check cache first (case-insensitive)
    const key = name.toLowerCase();
    if (nameToIdMap.has(key)) {
        return nameToIdMap.get(key);
    }

    // Try wiki infobox as fallback
    const pageTitle = name.replace(/\s+/g, '_');
    const wikitext = await fetchPageWikitext(pageTitle);
    if (!wikitext) return null;

    // Extract ID from infobox
    const idMatch = wikitext.match(/\|\s*id\s*=\s*(\d+)/i);
    if (idMatch) {
        const id = Number(idMatch[1]);
        nameToIdMap.set(key, id);
        return id;
    }

    // Try variant table for armor (legendary version)
    const variantMatch = wikitext.match(/{{equipment variant table row\s*\n\s*\|\s*rarity\s*=\s*legendary[\s\S]*?\|\s*id\s*=\s*(\d+)/i);
    if (variantMatch) {
        const id = Number(variantMatch[1]);
        nameToIdMap.set(key, id);
        return id;
    }

    console.log(`    ⚠ Could not resolve ID for "${name}"`);
    return null;
}

// ─── Recipe parsing ──────────────────────────────────────────────────

/**
 * Parse a {{recipe}} block from wikitext.
 * @param {string} wikitext
 * @returns {{ingredients: [{name: string, count: number}], source: string} | null}
 */
function parseRecipeBlock(wikitext) {
    // Find {{recipe ...}} block - case insensitive
    const recipeRegex = /\{\{recipe[\s\n]/gi;
    let match;
    let recipeStart = -1;

    match = recipeRegex.exec(wikitext);
    if (match) {
        recipeStart = match.index;
    }

    if (recipeStart < 0) return null;

    const recipeEnd = wikitext.indexOf('}}', recipeStart);
    if (recipeEnd < 0) return null;

    const recipeBlock = wikitext.substring(recipeStart, recipeEnd + 2);
    const ingredients = [];

    // Parse ingredient lines: | ingredient1 = 250 Vial of Powerful Blood
    const ingMatches = recipeBlock.matchAll(/\|\s*ingredient\d*\s*=\s*(\d+)\s+(.+?)\s*$/gm);
    for (const m of ingMatches) {
        const count = Number(m[1]);
        let name = m[2].trim();
        // Clean up wiki links
        name = name.replace(/\[\[([^\]|]+)(?:\|[^\]]*)?\]\]/g, '$1');
        // Remove #item1 references
        name = name.replace(/#item\d*$/i, '').trim();
        // Remove trailing pipe descriptions
        name = name.split('|')[0].trim();
        if (name) {
            ingredients.push({ name, count });
        }
    }

    // Parse source
    const sourceMatch = recipeBlock.match(/\|\s*source\s*=\s*(.+?)\s*$/im);
    const source = sourceMatch ? sourceMatch[1].trim() : 'Mystic Forge';

    if (ingredients.length === 0) return null;
    return { ingredients, source };
}

/**
 * Fetch recipe for an item from its wiki page.
 * @param {string} itemName
 * @returns {Promise<{ingredients: [{name: string, count: number}], source: string} | null>}
 */
async function fetchItemRecipe(itemName) {
    const pageTitle = itemName.replace(/\s+/g, '_');
    const wikitext = await fetchPageWikitext(pageTitle);
    if (!wikitext) return null;

    return parseRecipeBlock(wikitext);
}

// ─── Armor set definitions ───────────────────────────────────────────
// Each set has a name, weight classes, and piece names per weight class.
// The wiki uses different naming conventions for different sets.

/**
 * Known legendary armor sets with their piece names.
 * Each set has 6 pieces: head, hands, chest, shoulders, legs, feet.
 */
const ARMOR_SETS = [
    {
        name: 'Perfected Envoy armor',
        wikiPage: 'Perfected_Envoy_armor',
        pieces: {
            medium: ['Perfected Envoy Cowl', 'Perfected Envoy Gauntlets', 'Perfected Envoy Jerkin', 'Perfected Envoy Mantle', 'Perfected Envoy Leggings', 'Perfected Envoy Boots'],
            heavy: ['Perfected Envoy Helmet', 'Perfected Envoy Gauntlets', 'Perfected Envoy Breastplate', 'Perfected Envoy Pauldrons', 'Perfected Envoy Greaves', 'Perfected Envoy Boots'],
            light: ['Perfected Envoy Mask', 'Perfected Envoy Gloves', 'Perfected Envoy Vestments', 'Perfected Envoy Shoulderpads', 'Perfected Envoy Pants', 'Perfected Envoy Shoes'],
        }
    },
    {
        name: 'Glorious Hero\'s armor',
        wikiPage: 'Glorious_Hero\'s_armor',
        pieces: {
            medium: ['Glorious Hero\'s Cap', 'Glorious Hero\'s Gauntlets', 'Glorious Hero\'s Brigandine', 'Glorious Hero\'s Epaulets', 'Glorious Hero\'s Leggings', 'Glorious Hero\'s Footgear'],
            heavy: ['Glorious Hero\'s Plate Helm', 'Glorious Hero\'s Gauntlets', 'Glorious Hero\'s Breastplate', 'Glorious Hero\'s Pauldrons', 'Glorious Hero\'s Legplates', 'Glorious Hero\'s Wargreaves'],
            light: ['Glorious Hero\'s Crown', 'Glorious Hero\'s Armguards', 'Glorious Hero\'s Raiment', 'Glorious Hero\'s Shoulderguards', 'Glorious Hero\'s Legguards', 'Glorious Hero\'s Wristplates'],
        }
    },
    {
        name: 'Mistforged Glorious Hero\'s armor',
        wikiPage: 'Mistforged_Glorious_Hero\'s_armor',
        pieces: {
            medium: ['Mistforged Glorious Hero\'s Cap', 'Mistforged Glorious Hero\'s Gauntlets', 'Mistforged Glorious Hero\'s Brigandine', 'Mistforged Glorious Hero\'s Epaulets', 'Mistforged Glorious Hero\'s Leggings', 'Mistforged Glorious Hero\'s Footgear'],
            heavy: ['Mistforged Glorious Hero\'s Plate Helm', 'Mistforged Glorious Hero\'s Gauntlets', 'Mistforged Glorious Hero\'s Breastplate', 'Mistforged Glorious Hero\'s Pauldrons', 'Mistforged Glorious Hero\'s Legplates', 'Mistforged Glorious Hero\'s Wargreaves'],
            light: ['Mistforged Glorious Hero\'s Crown', 'Mistforged Glorious Hero\'s Armguards', 'Mistforged Glorious Hero\'s Raiment', 'Mistforged Glorious Hero\'s Shoulderguards', 'Mistforged Glorious Hero\'s Legguards', 'Mistforged Glorious Hero\'s Wristplates'],
        }
    },
    {
        name: 'Triumphant Hero\'s armor',
        wikiPage: 'Triumphant_Hero\'s_armor',
        pieces: {
            medium: ['Triumphant Hero\'s Faceguard', 'Triumphant Hero\'s Wristplates', 'Triumphant Hero\'s Brigandine', 'Triumphant Hero\'s Shoulderguards', 'Triumphant Hero\'s Legguards', 'Triumphant Hero\'s Shinplates'],
            heavy: ['Triumphant Hero\'s Warhelm', 'Triumphant Hero\'s Gauntlets', 'Triumphant Hero\'s Breastplate', 'Triumphant Hero\'s Pauldrons', 'Triumphant Hero\'s Legplates', 'Triumphant Hero\'s Wargreaves'],
            light: ['Triumphant Hero\'s Masque', 'Triumphant Hero\'s Armguards', 'Triumphant Hero\'s Raiment', 'Triumphant Hero\'s Epaulets', 'Triumphant Hero\'s Leggings', 'Triumphant Hero\'s Footgear'],
        }
    },
    {
        name: 'Mistforged Triumphant Hero\'s armor',
        wikiPage: 'Mistforged_Triumphant_Hero\'s_armor',
        pieces: {
            medium: ['Mistforged Triumphant Hero\'s Faceguard', 'Mistforged Triumphant Hero\'s Wristplates', 'Mistforged Triumphant Hero\'s Brigandine', 'Mistforged Triumphant Hero\'s Shoulderguards', 'Mistforged Triumphant Hero\'s Legguards', 'Mistforged Triumphant Hero\'s Shinplates'],
            heavy: ['Mistforged Triumphant Hero\'s Warhelm', 'Mistforged Triumphant Hero\'s Gauntlets', 'Mistforged Triumphant Hero\'s Breastplate', 'Mistforged Triumphant Hero\'s Pauldrons', 'Mistforged Triumphant Hero\'s Legplates', 'Mistforged Triumphant Hero\'s Wargreaves'],
            light: ['Mistforged Triumphant Hero\'s Masque', 'Mistforged Triumphant Hero\'s Armguards', 'Mistforged Triumphant Hero\'s Raiment', 'Mistforged Triumphant Hero\'s Epaulets', 'Mistforged Triumphant Hero\'s Leggings', 'Mistforged Triumphant Hero\'s Footgear'],
        }
    },
];

// Single items (not sets) - each has 3 weight variants
const SINGLE_ITEMS = [
    {
        name: 'Eikasia, Mists-Grasper',
        wikiPage: 'Eikasia,_Mists-Grasper',
        variants: ['Eikasia, Mists-Grasper (light)', 'Eikasia, Mists-Grasper (medium)', 'Eikasia, Mists-Grasper (heavy)'],
    },
    {
        name: 'Selachimorpha',
        wikiPage: 'Selachimorpha',
        variants: ['Selachimorpha (light)', 'Selachimorpha (medium)', 'Selachimorpha (heavy)'],
    },
];

// ─── Main build logic ────────────────────────────────────────────────

async function main() {
    const force = process.argv.includes('--force');

    console.log('=== Legendary Armor BOM Builder (Wiki-Based) ===\n');

    // ─── Step 0: Pre-load legendary armory for ID resolution ───
    await loadLegendaryArmory();
    console.log('');

    // ─── Step 1: Collect all armor piece names ───
    console.log('Step 1: Collecting armor piece names...');

    /** @type {Map<string, {setName: string, weightClass: string}>} piece name → metadata */
    const pieceMetadata = new Map();

    // From sets
    for (const set of ARMOR_SETS) {
        for (const [weightClass, pieces] of Object.entries(set.pieces)) {
            for (const pieceName of pieces) {
                pieceMetadata.set(pieceName, { setName: set.name, weightClass });
            }
        }
    }

    // From single items
    for (const item of SINGLE_ITEMS) {
        for (const variant of item.variants) {
            const weightClass = variant.includes('(light)') ? 'light' : variant.includes('(medium)') ? 'medium' : 'heavy';
            pieceMetadata.set(variant, { setName: item.name, weightClass });
        }
    }

    console.log(`  ✓ Found ${pieceMetadata.size} armor pieces`);
    console.log('');

    // ─── Step 2: Resolve IDs for all pieces ───
    console.log('Step 2: Resolving item IDs...');

    /** @type {Map<string, {id: number, name: string, icon: string}>} piece name → details */
    const pieceDetails = new Map();

    for (const [pieceName, meta] of pieceMetadata) {
        const id = await resolveItemIdByName(pieceName);
        if (!id) {
            console.log(`  ⚠ Skipping ${pieceName} (no ID)`);
            continue;
        }

        const details = idToDetailsMap.get(id) || { name: pieceName, icon: '' };
        pieceDetails.set(pieceName, { id, name: details.name || pieceName, icon: details.icon || '' });
        console.log(`  ✓ ${pieceName} → ID ${id}`);
    }
    console.log(`  ✓ ${pieceDetails.size} pieces resolved`);
    console.log('');

    // ─── Step 3: Fetch recipes for each piece ───
    console.log('Step 3: Fetching recipes for each piece...');

    /** @type {{id: number, name: string, icon: string, ingredients: {item_id: number, count: number, name: string}[]}[]} */
    const armorData = [];

    for (const [pieceName, details] of pieceDetails) {
        console.log(`  Fetching recipe: ${pieceName} (ID ${details.id})`);

        const recipe = await fetchItemRecipe(pieceName);
        if (!recipe) {
            console.log(`    → No recipe found (may be vendor-only or achievement reward)`);
            armorData.push({
                id: details.id,
                name: details.name,
                icon: details.icon,
                ingredients: []
            });
            continue;
        }

        // Resolve ingredient IDs
        const resolvedIngredients = [];
        for (const ing of recipe.ingredients) {
            const ingId = await resolveItemIdByName(ing.name);
            if (ingId) {
                resolvedIngredients.push({ item_id: ingId, count: ing.count, name: ing.name });
            } else {
                resolvedIngredients.push({ item_id: 0, count: ing.count, name: ing.name });
            }
        }

        armorData.push({
            id: details.id,
            name: details.name,
            icon: details.icon,
            ingredients: resolvedIngredients
        });
        console.log(`    → ${resolvedIngredients.length} ingredients`);
    }
    console.log('');

    // ─── Step 4: Write output ───
    console.log('Step 4: Writing armor.json...');

    const output = { armor: armorData };

    await fs.mkdir(LEGENDARY_DIR, { recursive: true });
    await fs.writeFile(
        path.join(LEGENDARY_DIR, 'armor.json'),
        JSON.stringify(output, null, 2)
    );

    console.log(`  ✓ armor.json (${armorData.length} pieces)`);
    console.log('\n=== Done ===');
}

main().catch(err => {
    console.error('Fatal:', err);
    process.exit(1);
});
