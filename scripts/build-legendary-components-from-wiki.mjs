/**
 * build-legendary-components-from-wiki.mjs
 *
 * Builds complete legendary weapon BOM from GW2 Wiki.
 *
 * Approach:
 *   1. Parse "Legendary weapon/table" subpage - extract all legendary weapons
 *      with their components: Precursor, Legendary Gift, Fortune Gift, Mastery Gift.
 *   2. For each unique component (Gift), fetch its wiki page and parse {{Recipe}} block.
 *   3. For each recipe ingredient that is also a craftable item (has a {{Recipe}} on its page),
 *      fetch one more level deep (max 2 levels of recipe expansion).
 *   4. Precursor weapons are treated as leaves (buyable/craftable via collections).
 *   5. Items bought from vendors (no {{Recipe}} block) are leaves.
 *
 * Output:
 *   - static/data/legendary/weapons.json  (legendary weapons with ingredient IDs)
 *   - static/data/legendary/common.json   (components with recipe trees)
 *
 * Usage:
 *   node scripts/build-legendary-components-from-wiki.mjs [--force]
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
    if (!Array.isArray(idList) || idList.length === 0) {
        console.log('  ⚠ Failed to load legendary armory');
        return;
    }
    console.log(`  Found ${idList.length} IDs, fetching details in batches...`);

    const batchSize = 50;
    for (let i = 0; i < idList.length; i += batchSize) {
        const batch = idList.slice(i, i + batchSize);
        const detailUrl = `${GW2_API}/items?ids=${batch.join(',')}&language=en`;
        const details = await throttledFetch(detailUrl, 500);

        if (Array.isArray(details)) {
            for (const item of details) {
                if (item.id && item.name) {
                    nameToIdMap.set(item.name, item.id);
                    idToDetailsMap.set(item.id, { name: item.name, icon: item.icon });
                }
            }
        }
    }
    console.log(`  ✓ Loaded ${nameToIdMap.size} legendary armory items`);
}

/**
 * Extract item ID from wiki infobox: | id = NUMBER
 */
async function extractItemIdFromInfobox(pageTitle) {
    const wikitext = await fetchPageWikitext(pageTitle);
    const idMatch = wikitext.match(/\|\s*id\s*=\s*(\d+)/i);
    return idMatch ? Number(idMatch[1]) : null;
}

/**
 * Resolve item ID by name.
 * 1. Check legendary armory cache (case-insensitive)
 * 2. Fetch from wiki infobox
 */
async function resolveItemIdByName(name) {
    const lower = name.toLowerCase();
    for (const [cachedName, id] of nameToIdMap.entries()) {
        if (cachedName.toLowerCase() === lower) return id;
    }
    const pageTitle = name.replace(/\s+/g, '_');
    const itemId = await extractItemIdFromInfobox(pageTitle);
    if (itemId) {
        nameToIdMap.set(name, itemId);
        return itemId;
    }
    console.log(`    ⚠ Could not resolve ID for "${name}"`);
    return 0;
}

// ─── Wiki table parsing ──────────────────────────────────────────────

/**
 * Parse {{item icon|Name}} or {{item icon|Name|large=1}} or {{item icon|Name|Name (weapon)}}
 * Returns the item name.
 */
function parseItemIconName(text) {
    const match = text.match(/\{\{\s*item\s+icon\s*\|\s*([^}|]+)/i);
    return match ? match[1].trim() : null;
}

/**
 * Parse the "Legendary weapon/table" subpage.
 * Returns array of { name, precursor, legendaryGift, fortuneGift, masteryGift, generation }.
 *
 * Table columns (Gen 1):
 *   Name | Weapon type | Crafting | Precursor | Legendary gift | Fortune gift | Mastery gift | TP price
 *
 * Table columns (Gen 2+):
 *   Name | Weapon type | Expansion | Crafting | Precursor | Legendary gift | Fortune gift | Mastery gift
 *
 * Table columns (Standalone):
 *   Same as Gen 2+
 */
function parseWeaponsTable(wikitext) {
    const weapons = [];
    const lines = wikitext.split('\n');

    // Detect current generation
    let generation = 'Gen 1';

    // Track current table row state
    let row = {};
    let colIndex = 0; // Which column we're in for the current row

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();

        // Detect generation headers
        const genMatch = line.match(/^===\s*(.+?)\s*===/);
        if (genMatch && !line.includes('Variant')) {
            generation = genMatch[1].trim();
            continue;
        }

        // Skip sub-sections like "Generation 3 Variants"
        if (line.startsWith('====')) continue;

        // Table row start: |-
        if (line === '|-') {
            if (row.name) {
                weapons.push(row);
            }
            row = {};
            colIndex = 0;
            continue;
        }

        // Table header: !!
        if (line.startsWith('!!')) continue;

        // Table start/end
        if (line.startsWith('|{') || line.startsWith('|}')) continue;

        // Table cell: | ... or | style="..." | ...
        // Extract the cell content
        const cellMatch = line.match(/^\|\s*(?:style="[^"]*"\s*\|)?\s*(.*)/);
        if (cellMatch && row !== null) {
            const cellContent = cellMatch[1].trim();

            // Try to parse item icon
            const itemName = parseItemIconName(cellContent);

            if (itemName) {
                // Map column index to field
                // Gen 1: Name(0), Weapon type(1), Crafting(2), Precursor(3), Legendary gift(4), Fortune gift(5), Mastery gift(6), TP(7)
                // Gen 2+: Name(0), Weapon type(1), Expansion(2), Crafting(3), Precursor(4), Legendary gift(5), Fortune gift(6), Mastery gift(7)
                // Standalone: same as Gen 2+

                if (generation === 'Generation 1') {
                    if (colIndex === 0) row.name = itemName;
                    else if (colIndex === 3) row.precursor = itemName;
                    else if (colIndex === 4) row.legendaryGift = itemName;
                    else if (colIndex === 5) row.fortuneGift = itemName;
                    else if (colIndex === 6) row.masteryGift = itemName;
                } else {
                    // Generation 2, Generation 3, Standalone
                    if (colIndex === 0) row.name = itemName;
                    else if (colIndex === 4) row.precursor = itemName;
                    else if (colIndex === 5) row.legendaryGift = itemName;
                    else if (colIndex === 6) row.fortuneGift = itemName;
                    else if (colIndex === 7) row.masteryGift = itemName;
                }
            }

            colIndex++;
        }
    }

    // Push last row
    if (row.name) {
        weapons.push(row);
    }

    return weapons.filter(w => w.name);
}

// ─── Recipe parsing from wiki pages ──────────────────────────────────

/**
 * Parse {{Recipe ...}} block from wikitext.
 * Returns { ingredients: [{name, count}], source: string } or null.
 */
function parseRecipeBlock(wikitext) {
    // Find {{Recipe ...}} block - case insensitive (wiki uses both {{Recipe}} and {{recipe}})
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
        // Clean up wiki links if present
        name = name.replace(/\[\[([^\]|]+)(?:\|[^\]]*)?\]\]/g, '$1');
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
 * Returns { ingredients: [{name, count}], source } or null if no recipe found.
 */
async function fetchItemRecipe(itemName) {
    const pageTitle = itemName.replace(/\s+/g, '_');
    const wikitext = await fetchPageWikitext(pageTitle);
    if (!wikitext) return null;

    return parseRecipeBlock(wikitext);
}

// ─── Main build logic ────────────────────────────────────────────────

// Wiki table uses "Gift of The HMS Divinity" but the actual item is "Gift of Divinity"
const WIKI_NAME_OVERRIDES = {
    'Gift of The HMS Divinity': 'Gift of Divinity',
};

async function main() {
    const force = process.argv.includes('--force');

    console.log('=== Legendary BOM Builder (Wiki-Based) ===\n');

    // ─── Step 0: Pre-load legendary armory for ID resolution ───
    await loadLegendaryArmory();
    console.log('');

    // ─── Step 1: Parse weapons table ───
    console.log('Step 1: Parsing Legendary weapon/table...');
    const tableWikitext = await fetchPageWikitext('Legendary_weapon/table');
    if (!tableWikitext) {
        console.error('Error: Could not fetch Legendary weapon/table');
        process.exit(1);
    }

    let weapons = parseWeaponsTable(tableWikitext);

    // Apply name overrides
    for (const w of weapons) {
        if (w.legendaryGift && WIKI_NAME_OVERRIDES[w.legendaryGift]) {
            console.log(`  Renaming ${w.legendaryGift} → ${WIKI_NAME_OVERRIDES[w.legendaryGift]}`);
            w.legendaryGift = WIKI_NAME_OVERRIDES[w.legendaryGift];
        }
        if (w.fortuneGift && WIKI_NAME_OVERRIDES[w.fortuneGift]) {
            w.fortuneGift = WIKI_NAME_OVERRIDES[w.fortuneGift];
        }
        if (w.masteryGift && WIKI_NAME_OVERRIDES[w.masteryGift]) {
            w.masteryGift = WIKI_NAME_OVERRIDES[w.masteryGift];
        }
    }

    // Filter out Eternity (special case: uses two other legendaries, not craftable in the normal way)
    // and TBA items
    weapons = weapons.filter(w => w.name !== 'Eternity' && w.name !== 'TBA');

    console.log(`  ✓ Found ${weapons.length} legendary weapons (after filters)`);

    // Print summary
    for (const w of weapons) {
        console.log(`    ${w.name}: precursor=${w.precursor || '-'}, gift=${w.legendaryGift || '-'}, fortune=${w.fortuneGift || '-'}, mastery=${w.masteryGift || '-'}`);
    }
    console.log('');

    // ─── Step 2: Collect all unique components + legendary weapons themselves ───
    console.log('Step 2: Collecting unique components...');
    const componentSet = new Set();
    const legendaryNames = new Set();

    for (const w of weapons) {
        legendaryNames.add(w.name);
        if (w.precursor) componentSet.add(w.precursor);
        if (w.legendaryGift) componentSet.add(w.legendaryGift);
        if (w.fortuneGift) componentSet.add(w.fortuneGift);
        if (w.masteryGift) componentSet.add(w.masteryGift);
    }
    const components = [...componentSet];
    console.log(`  ✓ Found ${components.length} unique components + ${legendaryNames.size} legendary weapons`);
    console.log('');

    // ─── Step 3: Resolve IDs for all components AND legendary weapons ───
    console.log('Step 3: Resolving item IDs...');
    const componentMap = new Map(); // name → { id, name, icon }

    // Resolve components first
    for (const name of components) {
        const id = await resolveItemIdByName(name);
        if (id) {
            const details = idToDetailsMap.get(id) || { name, icon: '' };
            componentMap.set(name, { id, name: details.name || name, icon: details.icon || '' });
            console.log(`  ✓ ${name} → ID ${id}`);
        }
    }

    // Then resolve legendary weapons themselves
    for (const name of legendaryNames) {
        const id = await resolveItemIdByName(name);
        if (id) {
            const details = idToDetailsMap.get(id) || { name, icon: '' };
            componentMap.set(name, { id, name: details.name || name, icon: details.icon || '' });
            console.log(`  ✓ [LEG] ${name} → ID ${id}`);
        }
    }
    console.log('');

    // ─── Step 4: Recursively fetch recipes for gifts ───
    console.log('Step 4: Fetching recipes for components (recursive for gifts)...');

    /** @type {Map<number, {name: string, icon: string, ingredients: {item_id: number, count: number, name: string}[] | null}>} */
    const recipeCache = new Map();

    // Track which items are precursors (leaves)
    const precursorSet = new Set();
    for (const w of weapons) {
        if (w.precursor) precursorSet.add(w.precursor);
    }

    /**
     * Check if an item name looks like a gift that should be expanded.
     */
    function isGiftName(name) {
        return /^gift\s+of\s+/i.test(name);
    }

    /**
     * Recursively fetch recipe for an item.
     * If the item name starts with "Gift of..." and has a recipe, expand its ingredients too.
     */
    async function fetchRecipeRecursive(name, depth) {
        depth = depth || 1;
        const comp = componentMap.get(name);
        if (!comp) return;

        // Already processed
        if (recipeCache.has(comp.id)) return;

        const indent = '  '.repeat(depth);

        // Precursors are leaves - no recipe
        if (precursorSet.has(name)) {
            console.log(`${indent}[Leaf] ${name} (precursor - no recipe)`);
            recipeCache.set(comp.id, {
                name: comp.name,
                icon: comp.icon,
                ingredients: null
            });
            return;
        }

        // Only expand "Gift of..." items recursively
        const shouldExpand = isGiftName(name);

        console.log(`${indent}Fetching recipe: ${name} (ID ${comp.id})${shouldExpand ? ' (gift - expand)' : ''}`);
        const recipe = await fetchItemRecipe(name);

        if (!recipe) {
            console.log(`${indent}  → No recipe found (leaf item)`);
            recipeCache.set(comp.id, {
                name: comp.name,
                icon: comp.icon,
                ingredients: null
            });
            return;
        }

        // Resolve ingredient IDs
        const resolvedIngredients = [];
        for (const ing of recipe.ingredients) {
            const ingId = await resolveItemIdByName(ing.name);
            resolvedIngredients.push({ item_id: ingId, count: ing.count, name: ing.name });
        }

        recipeCache.set(comp.id, {
            name: comp.name,
            icon: comp.icon,
            ingredients: resolvedIngredients
        });
        console.log(`${indent}  → ${resolvedIngredients.length} ingredients`);

        // Recursively expand gift ingredients
        if (shouldExpand) {
            for (const ing of recipe.ingredients) {
                const ingId = await resolveItemIdByName(ing.name);
                if (ingId && !recipeCache.has(ingId)) {
                    // Ensure ingredient is in componentMap
                    if (!componentMap.has(ing.name)) {
                        const details = idToDetailsMap.get(ingId) || { name: ing.name, icon: '' };
                        componentMap.set(ing.name, { id: ingId, name: details.name || ing.name, icon: details.icon || '' });
                    }
                    await fetchRecipeRecursive(ing.name, depth + 1);
                }
            }
        }
    }

    // Process all unique components
    for (const name of components) {
        if (!componentMap.has(name)) continue;
        if (!recipeCache.has(componentMap.get(name).id)) {
            await fetchRecipeRecursive(name);
        }
    }
    console.log('');

    // ─── Step 5: Build weapons.json ───
    console.log('Step 5: Building weapons.json...');
    const weaponsData = { weapons: [] };

    for (const w of weapons) {
        const legComp = componentMap.get(w.name);
        if (!legComp) {
            console.log(`  ⚠ Skipping ${w.name} (no ID)`);
            continue;
        }

        const ingredients = [];

        // Precursor
        if (w.precursor) {
            const p = componentMap.get(w.precursor);
            if (p) ingredients.push({ item_id: p.id, count: 1, name: p.name });
        }

        // Legendary gift
        if (w.legendaryGift) {
            const g = componentMap.get(w.legendaryGift);
            if (g) ingredients.push({ item_id: g.id, count: 1, name: g.name });
        }

        // Fortune gift
        if (w.fortuneGift) {
            const f = componentMap.get(w.fortuneGift);
            if (f) ingredients.push({ item_id: f.id, count: 1, name: f.name });
        }

        // Mastery gift
        if (w.masteryGift) {
            const m = componentMap.get(w.masteryGift);
            if (m) ingredients.push({ item_id: m.id, count: 1, name: m.name });
        }

        weaponsData.weapons.push({
            id: legComp.id,
            name: legComp.name,
            icon: legComp.icon,
            ingredients
        });
    }

    console.log(`  ✓ ${weaponsData.weapons.length} weapons`);

    // ─── Step 6: Build common.json ───
    console.log('Step 6: Building common.json...');
    const commonData = { components: [] };

    for (const [id, data] of recipeCache.entries()) {
        commonData.components.push({
            id,
            name: data.name,
            icon: data.icon,
            ingredients: data.ingredients || null
        });
    }

    // Sort by ID for consistency
    commonData.components.sort((a, b) => a.id - b.id);

    console.log(`  ✓ ${commonData.components.length} components`);
    const withRecipes = commonData.components.filter(c => c.ingredients && c.ingredients.length > 0).length;
    const leaves = commonData.components.filter(c => !c.ingredients || c.ingredients.length === 0).length;
    console.log(`    - ${withRecipes} with recipes, ${leaves} leaves (buyable)`);

    // ─── Step 8: Write output files ───
    console.log('\nStep 8: Writing output files...');

    await fs.writeFile(
        path.join(LEGENDARY_DIR, 'weapons.json'),
        JSON.stringify(weaponsData, null, 2),
        'utf-8'
    );
    console.log(`  ✓ weapons.json (${weaponsData.weapons.length} weapons)`);

    await fs.writeFile(
        path.join(LEGENDARY_DIR, 'common.json'),
        JSON.stringify(commonData, null, 2),
        'utf-8'
    );
    console.log(`  ✓ common.json (${commonData.components.length} components)`);

    console.log('\n=== Done ===');
}

main();

