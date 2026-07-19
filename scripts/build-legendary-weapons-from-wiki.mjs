/**
 * build-legendary-weapons-from-wiki.mjs
 *
 * Parses GW2 Wiki legendary weapon pages and generates complete weapons.json
 * with all necessary item details (id, name, icon, rarity, flags, etc.)
 * 
 * Output files:
 *   - src/lib/legendary/common.json (all components with full details)
 *   - src/lib/legendary/weapons.json (all weapon recipes)
 *
 * Usage:
 *   node scripts/build-legendary-weapons-from-wiki.mjs [--force]
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const OUTPUT_DIR = path.join(ROOT_DIR, 'src', 'lib', 'legendary');

// Configuration
const GW2_WIKI = 'https://wiki.guildwars2.com/api.php';
const WEAPON_PAGE = 'Legendary_weapon';
const MAX_PARALLEL_REQUESTS = 5;
const REQUEST_DELAY_MS = 200;

// ─── Types ─────────────────────────────────────────────────────────────

/** @typedef {{ id: number, name: string, icon?: string, rarity?: string, type?: string, flags?: string[], details?: any }} ItemDetails */
/** @typedef {{ item_id: number, count: number, name: string, icon?: string, rarity?: string }} Ingredient */
/** @typedef {{ id: number, name: string, icon?: string, rarity?: string, type?: string, flags?: string[], ingredients: Ingredient[], output_count: number, recipeId?: number }} WeaponRecipe */
/** @typedef {{ components: ItemDetails[], weapons: WeaponRecipe[] }} LegendaryData */

// ─── Global state ─────────────────────────────────────────────────────

/** @type {Map<number, ItemDetails>} */
const itemsById = new Map();
/** @type {Set<string>} */
const processedPages = new Set();

// ─── HTTP helpers ─────────────────────────────────────────────────────

let lastRequestTime = 0;

async function sleep(ms) {
	if (ms > 0) await new Promise(resolve => setTimeout(resolve, ms));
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

// Helper function to add origin=* parameter (for browser-based requests)
function addOriginParam(url) {
	const urlObj = new URL(url);
	if (!urlObj.searchParams.has('origin')) {
		urlObj.searchParams.set('origin', '*');
	}
	return urlObj.toString();
}

// ─── Wiki API helpers ────────────────────────────────────────────────

async function fetchWeaponList() {
	// First, get the category page to see how many pages it contains
	const categoryUrl = `${GW2_WIKI}?action=query&list=categorymembers&cmtitle=Category:Legendary_weapons&cmlimit=500&format=json`;
	const categoryJson = await throttledFetch(categoryUrl);
	
	if (!categoryJson?.query?.categorymembers) {
		console.log('Failed to fetch category members, trying alternative method...');
		
		// Alternative: parse the main Legendary weapon page directly
		const mainPageUrl = `${GW2_WIKI}?action=parse&page=${encodeURIComponent('Legendary weapon')}&prop=wikitext&section=0&format=json`;
		const mainPageJson = await throttledFetch(mainPageUrl);
		
		if (!mainPageJson?.parse?.wikitext) {
			throw new Error('Failed to fetch legendary weapon page');
		}
		
		const wikitext = mainPageJson.parse.wikitext['*'];
		return parseWeaponsFromMainPage(wikitext);
	}
	
	const weapons = [];
	for (const member of categoryJson.query.categorymembers) {
		if (member.ns === 0) { // Main namespace
			weapons.push({
				name: member.title,
				pageTitle: member.title,
				gameId: null, // Will be resolved later
			});
		}
	}
	
	// Get more results if available
	let continueToken = categoryJson.continue?.cmContinue;
	while (continueToken) {
		const contUrl = `${categoryUrl}&cmcontinue=${encodeURIComponent(continueToken)}`;
		const contJson = await throttledFetch(contUrl);
		
		if (contJson?.query?.categorymembers) {
			for (const member of contJson.query.categorymembers) {
				if (member.ns === 0) {
					weapons.push({
						name: member.title,
						pageTitle: member.title,
						gameId: null,
					});
				}
			}
		}
		
		continueToken = contJson.continue?.cmContinue;
	}
	
	return weapons;
}

function parseWeaponsFromMainPage(wikitext) {
	// Parse the main Legendary weapon page to extract individual weapon links
	const weapons = [];
	
	// Look for weapon infoboxes or links to weapon pages
	const lines = wikitext.split('\n');
	
	for (const line of lines) {
		// Match infobox templates
		const infoboxMatch = line.match(/\{\{Weapon\s*infobox[^\}]*\|name=([^}]*)/i);
		if (infoboxMatch) {
			const name = infoboxMatch[1].trim();
			weapons.push({ name, pageTitle: name, gameId: null });
			continue;
		}
		
		// Match [[Page Name|Display Name]] format
		const linkMatch = line.match(/\[\[([^\]|]+)(?:\|[^\]]*)?\]\]/);
		if (linkMatch) {
			const page = linkMatch[1];
			// Filter for likely weapon pages
			if (page.includes('Legendary') || page.includes('Weapon')) {
				weapons.push({ name: page, pageTitle: page, gameId: null });
			}
		}
	}
	
	return weapons;
}

async function fetchItemDetailsFromWiki(pageTitle) {
	// Fetch infobox to get item details
	const url = `${GW2_WIKI}?action=parse&page=${encodeURIComponent(pageTitle)}&prop=wikitext&section=0&format=json`;
	const json = await throttledFetch(url);
	if (!json?.parse?.wikitext) return null;
	
	const wikitext = json.parse.wikitext['*'];
	return parseInfobox(wikitext);
}

function parseInfobox(wikitext) {
	const lines = wikitext.split('\n');
	let inInfobox = false;
	const infobox = {
		type: null,
		id: null,
		name: null,
		rarity: null,
		description: null,
		icon: null,
		flags: [],
	};
	
	for (const rawLine of lines) {
		const line = rawLine.trim();
		
		if (/^\{\{[^}]*infobox/i.test(line)) {
			inInfobox = true;
			continue;
		}
		
		if (inInfobox) {
			if (/^\}\}/.test(line)) break;
			
			// type
			const typeMatch = line.match(/^\|\s*type\s*=\s*(.+)$/i);
			if (typeMatch) {
				infobox.type = typeMatch[1].trim();
				continue;
			}
			
			// id
			const idMatch = line.match(/^\|\s*id\s*=\s*(.+)$/i);
			if (idMatch) {
				const ids = idMatch[1].split(',').map(s => Number(s.trim())).filter(n => n > 0);
				if (ids.length > 0) infobox.id = ids[0];
				continue;
			}
			
			// name
			const nameMatch = line.match(/^\|\s*name\s*=\s*(.+)$/i);
			if (nameMatch) {
				infobox.name = nameMatch[1].trim();
				continue;
			}
			
			// rarity
			const rarityMatch = line.match(/^\|\s*rarity\s*=\s*(.+)$/i);
			if (rarityMatch) {
				infobox.rarity = rarityMatch[1].trim();
				continue;
			}
			
			// description
			const descMatch = line.match(/^\|\s*description\s*=\s*(.+)$/i);
			if (descMatch) {
				infobox.description = descMatch[1].trim();
				continue;
			}
			
			// icon
			const iconMatch = line.match(/^\|\s*icon\s*=\s*(.+)$/i);
			if (iconMatch) {
				infobox.icon = iconMatch[1].trim();
				continue;
			}
			
			// flags
			const flagsMatch = line.match(/^\|\s*flags\s*=\s*(.+)$/i);
			if (flagsMatch) {
				const flagStr = flagsMatch[1].trim();
				infobox.flags = flagStr.split(',').map(f => f.trim()).filter(Boolean);
			}
		}
	}
	
	return infobox;
}

async function fetchRecipeFromWiki(pageTitle, itemId) {
	// Get sections to find recipe section
	const sectionsUrl = `${GW2_WIKI}?action=parse&page=${encodeURIComponent(pageTitle)}&prop=sections&format=json`;
	const sectionsJson = await throttledFetch(sectionsUrl);
	if (!sectionsJson?.parse?.sections) return null;
	
	// Find recipe section (look for "Recipe" in line)
	const recipeSection = sectionsJson.parse.sections.find(s => 
		s.line && /recipe/i.test(s.line)
	);
	
	if (!recipeSection?.index) {
		console.log(`  ⚠ No recipe section found`);
		return null;
	}
	
	// Fetch wikitext for the recipe section
	const url = `${GW2_WIKI}?action=parse&page=${encodeURIComponent(pageTitle)}&prop=wikitext&section=${recipeSection.index}&format=json`;
	const json = await throttledFetch(url);
	if (!json?.parse?.wikitext) {
		console.log(`  ⚠ No wikitext for recipe section`);
		return null;
	};
	
	return parseRecipeBlocks(json.parse.wikitext['*'], itemId);
}

function parseRecipeBlocks(wikitext, expectedItemId) {
	const lines = wikitext.split('\n');
	const blocks = [];
	let current = null;
	
	for (const rawLine of lines) {
		const line = rawLine.trim();
		
		if (/^\{\{recipe/i.test(line) || /^\{\{Mystic\s*forge/i.test(line)) {
			current = { lines: [rawLine], isMysticForge: /mystic forge/i.test(line) };
			continue;
		}
		
		if (current) {
			current.lines.push(rawLine);
			
			if (/^\}\}\s*$/.test(line)) {
				const recipe = parseSingleRecipe(current.lines, current.isMysticForge);
				if (recipe.ingredients.length > 0) {
					blocks.push(recipe);
				}
				current = null;
			}
		}
	}
	
	return selectBestRecipe(blocks, expectedItemId);
}

function parseSingleRecipe(lines, isMysticForge) {
	const recipe = {
		outputItemId: null,
		outputCount: 1,
		ingredients: [],
		disciplines: isMysticForge ? ['Mystic Forge'] : [],
		baseIngredientsCalculation: false,
	};
	
	for (const rawLine of lines) {
		const line = rawLine.trim();
		
		// output item id (for some recipes)
		const outputIdMatch = line.match(/^\|\s*output\s*item\s*id\s*=\s*(\d+)/i);
		if (outputIdMatch) {
			recipe.outputItemId = Number(outputIdMatch[1]);
			continue;
		}
		
		// quantity / output count
		const outputCountMatch = line.match(/^\|\s*(?:quantity|output\s*count)\s*=\s*([\d.]+)/i);
		if (outputCountMatch) {
			const parsed = parseFloat(outputCountMatch[1]);
			if (parsed > 0) recipe.outputCount = parsed;
			continue;
		}
		
		// base ingredients calculation
		const baseCalcMatch = line.match(/^\|\s*base\s*ingredients?\s*calculation\s*=\s*(\S+)/i);
		if (baseCalcMatch) {
			recipe.baseIngredientsCalculation = /^y(es)?$/i.test(baseCalcMatch[1].trim());
			continue;
		}
		
		// discipline / source
		const discMatch = line.match(/^\|\s*disciplines?\d*\s*=\s*(.+)$/i);
		if (discMatch) {
			const val = discMatch[1].trim();
			if (val && !recipe.disciplines.includes(val)) {
				recipe.disciplines.push(val);
			}
			continue;
		}
		
		const sourceMatch = line.match(/^\|\s*source\s*=\s*(.+)$/i);
		if (sourceMatch) {
			const val = sourceMatch[1].trim();
			if (val && !recipe.disciplines.includes(val)) {
				recipe.disciplines.push(val);
			}
			continue;
		}
		
		// ingredient1 = count name format
		const ingMatch = line.match(/^\|\s*ingredient\d+\s*=\s*(\d+)\s+(.+)$/i);
		if (ingMatch) {
			const count = Number(ingMatch[1]);
			let name = ingMatch[2].trim();
			
			// Clean up name (remove links like [[name|display]])
			name = name.replace(/\[\[([^\]|]+)(?:\|[^\]]*)?\]\]/g, '$1');
			// Remove display text after pipe: name|display -> name
			name = name.split('|')[0];
			
			if (count > 0 && name) {
				recipe.ingredients.push({ item_id: 0, count, name }); // Will resolve ID later
			}
		}
	}
	
	return recipe;
}

function selectBestRecipe(blocks, expectedItemId) {
	if (blocks.length === 0) return null;
	
	const id = Number(expectedItemId);
	
	// Filter by expected item ID if provided
	let candidates = blocks;
	if (id > 0) {
		candidates = blocks.filter(b => 
			b.outputItemId == null || Number(b.outputItemId) === id
		);
	}
	
	if (candidates.length === 0) {
		return blocks.sort((a, b) => b.ingredients.length - a.ingredients.length)[0];
	}
	
	// Prefer base ingredients calculation
	const preferred = candidates.find(b => b.baseIngredientsCalculation);
	if (preferred) return preferred;
	
	// Otherwise pick the one with most ingredients
	return candidates.sort((a, b) => b.ingredients.length - a.ingredients.length)[0];
}

// ─── GW2 API helpers ────────────────────────────────────────────────

async function fetchItemDetailsFromAPI(itemId) {
	const url = `https://api.guildwars2.com/v2/items?ids=${itemId}&language=en`;
	const json = await throttledFetch(url);
	if (!json || !Array.isArray(json) || json.length === 0) return null;
	
	const item = json[0];
	return {
		id: item.id,
		name: item.name,
		icon: item.icon,
		rarity: item.rarity,
		type: item.type,
		flags: item.flags || [],
		description: item.description,
	};
}

async function resolveItemIdByName(name) {
	// First try local cache
	for (const [id, item] of itemsById.entries()) {
		if (item.name && item.name.toLowerCase() === name.toLowerCase()) {
			return id;
		}
	}
	
	// Fallback: use GW2 API search with more precise query
	const url = `https://api.guildwars2.com/v2/items?names=${encodeURIComponent(name)}&language=en`;
	const json = await throttledFetch(url);
	if (!json || !Array.isArray(json)) return null;
	
	// Try to find exact match (case-insensitive)
	for (const item of json) {
		if (item.name && item.name.toLowerCase() === name.toLowerCase()) {
			return item.id;
		}
	}
	
	// Fallback: first match
	if (json.length > 0 && json[0].id) {
		return json[0].id;
	}
	
	return null;
}

async function resolveItemDetailsByName(name) {
	// First try local cache
	for (const [id, item] of itemsById.entries()) {
		if (item.name && item.name.toLowerCase() === name.toLowerCase()) {
			return { ...item, name: item.name };
		}
	}
	
	// Use GW2 API to find the item - use names parameter (can handle multiple comma-separated names)
	const url = `https://api.guildwars2.com/v2/items?names=${encodeURIComponent(name)}&language=en`;
	const json = await throttledFetch(url);
	if (!json || !Array.isArray(json) || json.length === 0) return null;
	
	// Try to find exact match (case-insensitive)
	for (const item of json) {
		if (item.name && item.name.toLowerCase() === name.toLowerCase()) {
			return {
				id: item.id,
				name: item.name,
				icon: item.icon || null,
				rarity: item.rarity || 'Common',
				type: item.type || 'Unknown',
				flags: item.flags || [],
			};
		}
	}
	
	// Fallback: first match
	if (json.length > 0) {
		const item = json[0];
		return {
			id: item.id,
			name: item.name,
			icon: item.icon || null,
			rarity: item.rarity || 'Common',
			type: item.type || 'Unknown',
			flags: item.flags || [],
		};
	}
	
	return null;
}

async function enrichIngredient(ingredient) {
	// If item_id is already set and > 0, just fetch details if missing
	if (ingredient.item_id && ingredient.item_id > 0) {
		if (!ingredient.name || !ingredient.rarity) {
			const details = await fetchItemDetailsFromAPI(ingredient.item_id);
			if (details) {
				ingredient.name = details.name;
				ingredient.rarity = details.rarity;
				ingredient.icon = details.icon;
			}
		}
		return ingredient;
	}
	
	// If no item_id, try to resolve from name using wiki pages
	if (ingredient.name) {
		const details = await resolveItemDetailsByName(ingredient.name);
		if (details && details.id > 0) {
			ingredient.item_id = details.id;
			ingredient.name = details.name;
			ingredient.rarity = details.rarity;
			ingredient.icon = details.icon;
			return ingredient;
		}
		
		// Fallback: try to fetch from wiki page directly
		console.log(`  Resolving item ID for "${ingredient.name}" from wiki...`);
		const itemId = await resolveItemIdFromWiki(ingredient.name);
		if (itemId && itemId > 0) {
			const details = await fetchItemDetailsFromAPI(itemId);
			if (details) {
				ingredient.item_id = details.id;
				ingredient.name = details.name;
				ingredient.rarity = details.rarity;
				ingredient.icon = details.icon;
			}
		}
	}
	
	return ingredient;
}

async function resolveItemIdFromWiki(pageTitle) {
	// Fetch the page's infobox to get item ID
	const url = `${GW2_WIKI}?action=parse&page=${encodeURIComponent(pageTitle)}&prop=wikitext&section=0&format=json`;
	const json = await throttledFetch(url);
	if (!json?.parse?.wikitext) return null;
	
	const wikitext = json.parse.wikitext['*'];
	
	// Look for id in infobox
	const infoboxMatch = wikitext.match(/{{[^}]*infobox[^}]*\|[^}]*(?:id\s*=\s*(\d+)[^}]*)/is);
	if (infoboxMatch) {
		const id = Number(infoboxMatch[1]);
		return id > 0 ? id : null;
	}
	
	// Try alternative patterns
	const idPatterns = [
		/\|\s*id\s*=\s*(\d+)/i,
		/\[\[API:[^\]]*\]\]/, // Look for API link format
	];
	
	for (const pattern of idPatterns) {
		const match = wikitext.match(pattern);
		if (match) {
			const idMatch = match[0].match(/(\d+)/);
			if (idMatch) return Number(idMatch[1]);
		}
	}
	
	return null;
}

// ─── Data collection ────────────────────────────────────────────────

async function processWeapon(weapon) {
	const { name, pageTitle, gameId } = weapon;
	
	console.log(`Processing: ${name} (page: ${pageTitle})`);
	
	// Step 1: Fetch infobox details
	const infobox = await fetchItemDetailsFromWiki(pageTitle);
	if (!infobox) {
		console.log(`  ⚠ No infobox found`);
		return null;
	}
	
	// Use the ID from infobox (more reliable than category parsing)
	const itemId = infobox.id || gameId;
	if (!itemId) {
		console.log(`  ⚠ No item ID found`);
		return null;
	}
	
	// Step 2: Fetch recipe
	const recipe = await fetchRecipeFromWiki(pageTitle, itemId);
	if (!recipe) {
		console.log(`  ⚠ No recipe found`);
		return null;
	}
	
	// Step 3: Enrich ingredients
	const enrichedIngredients = [];
	for (const ing of recipe.ingredients) {
		await enrichIngredient(ing);
		
		// Add to components
		if (ing.item_id && ing.item_id > 0) {
			const existing = itemsById.get(ing.item_id);
			if (!existing || !existing.rarity) {
				itemsById.set(ing.item_id, {
					id: ing.item_id,
					name: ing.name || `Item #${ing.item_id}`,
					rarity: ing.rarity,
					icon: ing.icon,
				});
			}
		}
		
		enrichedIngredients.push(ing);
	}
	
	// Step 4: Build weapon record
	const weaponRecord = {
		id: itemId,
		name: infobox.name || name,
		icon: infobox.icon,
		rarity: infobox.rarity || 'Legendary',
		type: infobox.type,
		flags: infobox.flags,
		description: infobox.description,
		recipeId: recipe.outputItemId || null,
		output_count: recipe.outputCount,
		ingredients: enrichedIngredients,
		disciplines: recipe.disciplines,
	};
	
	return weaponRecord;
}

async function collectAllWeapons() {
	console.log('Fetching weapon list from wiki...');
	const weapons = await fetchWeaponList();
	console.log(`Found ${weapons.length} legendary weapons`);
	
	// Process weapons with limited parallelism
	const results = [];
	for (let i = 0; i < weapons.length; i += MAX_PARALLEL_REQUESTS) {
		const batch = weapons.slice(i, i + MAX_PARALLEL_REQUESTS);
		
		console.log(`\nProcessing batch ${Math.floor(i / MAX_PARALLEL_REQUESTS) + 1} (${batch.length} weapons)...`);
		
		const batchResults = await Promise.all(batch.map(processWeapon));
		results.push(...batchResults.filter(Boolean));
		
		console.log(`  ✓ Processed ${batchResults.length} weapons, ${results.length} total`);
	}
	
	return results;
}

async function collectAllComponents(weapons) {
	console.log('\nCollecting all components...');
	
	// Collect unique ingredient names from weapons
	const ingredientNames = new Set();
	for (const weapon of weapons) {
		for (const ing of weapon.ingredients || []) {
			if (ing.name && !ingredientNames.has(ing.name.toLowerCase())) {
				ingredientNames.add(ing.name.toLowerCase());
			}
		}
	}
	
	console.log(`Found ${ingredientNames.size} unique ingredient names`);
	
	// Fetch legendary armory items to get IDs
	const url = 'https://api.guildwars2.com/v2/legendaryarmory?ids=all&language=en';
	const json = await throttledFetch(url);
	
	if (!Array.isArray(json)) {
		console.log('Failed to fetch legendary armory');
		return [...itemsById.values()];
	}
	
	// Build map of item IDs to details
	for (const item of json) {
		if (item.id && item.name) {
			itemsById.set(item.id, {
				id: item.id,
				name: item.name,
				icon: item.icon || null,
				rarity: item.rarity || 'Legendary',
				type: item.type || 'Unknown',
				flags: item.flags || [],
			});
		}
	}
	
	console.log(`Cached ${itemsById.size} items from legendary armory`);
	
	// Try to enrich components with details from weapons
	for (const ing of Array.from(ingredientNames)) {
		const exactMatch = [...itemsById.values()].find(i => i.name && i.name.toLowerCase() === ing);
		if (exactMatch) {
			console.log(`Found match for "${ing}": ${exactMatch.name}`);
		}
	}
	
	return [...itemsById.values()];
}

// ─── Output generation ──────────────────────────────────────────────

function prepareOutput(weapons, components) {
	// Sort weapons by ID
	const sortedWeapons = [...weapons].sort((a, b) => a.id - b.id);
	
	// Sort components by ID
	const sortedComponents = [...components].sort((a, b) => a.id - b.id);
	
	return {
		weapons: sortedWeapons,
		common: sortedComponents,
	};
}

async function writeOutput(output) {
	// Create output directory if needed
	await fs.mkdir(OUTPUT_DIR, { recursive: true });
	
	// Write weapons.json
	const weaponsPath = path.join(OUTPUT_DIR, 'weapons.json');
	await fs.writeFile(
		weaponsPath,
		JSON.stringify({ weapons: output.weapons }, null, 2),
		'utf-8'
	);
	console.log(`✓ Wrote ${weaponsPath} (${(output.weapons.length)} weapons)`);
	
	// Write common.json with metadata
	const commonPath = path.join(OUTPUT_DIR, 'common.json');
	const commonData = {
		metadata: {
			generatedAt: new Date().toISOString(),
			description: "Component data for legendary weapons parsed from GW2 Wiki",
			componentsWithoutDetails: output.common.filter(c => !c.rarity || !c.icon).length,
			totalComponents: output.common.length
		},
		components: output.common
	};
	await fs.writeFile(
		commonPath,
		JSON.stringify(commonData, null, 2),
		'utf-8'
	);
	console.log(`✓ Wrote ${commonPath} (${output.common.length} components)`);
	
	// Copy to static/data for browser access
	const STATIC_DIR = path.join(ROOT_DIR, 'static', 'data', 'legendary');
	await fs.mkdir(STATIC_DIR, { recursive: true });
	
	const staticWeaponsPath = path.join(STATIC_DIR, 'weapons.json');
	await fs.copyFile(weaponsPath, staticWeaponsPath);
	console.log(`✓ Copied to ${staticWeaponsPath}`);
	
	const staticCommonPath = path.join(STATIC_DIR, 'common.json');
	await fs.copyFile(commonPath, staticCommonPath);
	console.log(`✓ Copied to ${staticCommonPath}`);
}

// ─── Main ───────────────────────────────────────────────────────────

async function main() {
	const force = process.argv.includes('--force');
	
	console.log('=== Legendary Weapon Builder from Wiki ===\n');
	
	// Check if output files exist
	const weaponsPath = path.join(OUTPUT_DIR, 'weapons.json');
	const commonPath = path.join(OUTPUT_DIR, 'common.json');
	
	if (!force && (await fs.access(weaponsPath).then(() => true).catch(() => false))) {
		const stats = await fs.stat(weaponsPath);
		const ageHours = ((Date.now() - stats.mtimeMs) / (1000 * 60 * 60)).toFixed(1);
		const answer = confirm(`Output files exist (age: ${ageHours}h). Use --force to overwrite.`);
		if (!answer) {
			console.log('Aborted.');
			return;
		}
	}
	
	try {
		// Step 1: Collect weapons and their ingredients
		const weapons = await collectAllWeapons();
		
		// Step 2: Collect and enrich all components
		const components = await collectAllComponents(weapons);
		
		// Step 3: Prepare final output
		const output = prepareOutput(weapons, components);
		
		// Step 4: Write files
		await writeOutput(output);
		
		console.log('\n=== Summary ===');
		console.log(`Weapons: ${output.weapons.length}`);
		console.log(`Components: ${output.common.length}`);
		
	} catch (error) {
		console.error('Error:', error.message);
		process.exit(1);
	}
}

// Run main
main();
