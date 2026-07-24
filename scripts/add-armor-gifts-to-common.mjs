#!/usr/bin/env node
/**
 * Add armor-specific gifts to common.json
 * Run: node scripts/add-armor-gifts-to-common.mjs
 */

import fs from 'fs';
import { wikiResolveGameIdByPage, wikiSearchByName } from './lib/wiki-utils.mjs';

const COMMON_JSON = 'static/data/legendary/common.json';
const API_BASE = 'https://api.guildwars2.com/v2';

const ARMOR_GIFTS = [
  {
    name: 'Gift of Prosperity',
    id: 78866,
    ingredients: [
      { name: 'Gift of Craftsmanship', count: 1 },
      { name: 'Mystic Clover', count: 15 },
      { name: 'Gift of Condensed Magic', count: 1 },
      { name: 'Gift of Condensed Might', count: 1 },
    ],
  },
  {
    name: 'Gift of Prowess',
    id: 78989,
    ingredients: [
      { name: 'Legendary Insight (consumable)', count: 25 },
      { name: 'Eldritch Scroll', count: 1 },
      { name: 'Obsidian Shard', count: 50 },
      { name: 'Cube of Stabilized Dark Energy', count: 1 },
    ],
  },
  {
    name: 'Gift of Dedication',
    id: 78936,
    ingredients: [
      { name: 'Chak Egg', count: 5 },
      { name: 'Auric Ingot', count: 5 },
      { name: 'Reclaimed Metal Plate', count: 5 },
      { name: 'Gift of the Pact', count: 1 },
    ],
  },
  {
    name: 'Gift of Competitive Prosperity',
    id: 84174,
    ingredients: [
      { name: 'Mist Core Fragment', count: 1 },
      { name: 'Mystic Clover', count: 15 },
      { name: 'Gift of Condensed Might', count: 1 },
      { name: 'Gift of Condensed Magic', count: 1 },
    ],
  },
  {
    name: 'Gift of Competitive Prowess',
    id: 82350,
    ingredients: [
      { name: 'Record of League Victories', count: 1 },
      { name: 'Eldritch Scroll', count: 1 },
      { name: 'Obsidian Shard', count: 50 },
      { name: 'Cube of Stabilized Dark Energy', count: 1 },
    ],
  },
  {
    name: 'Gift of Competitive Dedication',
    id: 84203,
    ingredients: [
      { name: 'Record of League Participation', count: 1 },
      { name: 'Star of Glory', count: 1 },
      { name: 'Glob of Condensed Spirit Energy', count: 1 },
      { name: 'Jar of Distilled Glory', count: 1 },
    ],
  },
  {
    name: 'Gift of War Prosperity',
    id: 82746,
    ingredients: [
      { name: 'Gift of Battle', count: 1 },
      { name: 'Mystic Clover', count: 15 },
      { name: 'Gift of Condensed Might', count: 1 },
      { name: 'Gift of Condensed Magic', count: 1 },
    ],
  },
  {
    name: 'Gift of War Prowess',
    id: 84168,
    ingredients: [
      { name: 'Legendary War Insight', count: 1 },
      { name: 'Eldritch Scroll', count: 1 },
      { name: 'Obsidian Shard', count: 50 },
      { name: 'Cube of Stabilized Dark Energy', count: 1 },
    ],
  },
  {
    name: 'Gift of War Dedication',
    id: 83259,
    ingredients: [
      { name: 'Certificate of Honor', count: 1 },
      { name: 'Certificate of Heroics', count: 1 },
      { name: 'Glob of Condensed Spirit Energy', count: 1 },
      { name: 'Memory of Battle', count: 250 },
    ],
  },
];

async function resolveIngredientIds(ingredients) {
  const allNames = ingredients.map(i => i.name);
  const uniqueNames = [...new Set(allNames)];

  console.log(`Resolving IDs for ${uniqueNames.length} unique ingredients...`);

  const idMap = {};
  for (const name of uniqueNames) {
    let id = null;
    
    // Try direct search by name
    const searchResult = await wikiSearchByName(name);
    if (searchResult) {
      id = await wikiResolveGameIdByPage(searchResult);
    }
    
    if (id) {
      idMap[name] = id;
    } else {
      console.warn(`  ⚠ Could not resolve: ${name}`);
    }
  }

  return ingredients.map(i => ({
    item_id: idMap[i.name] || 0,
    count: i.count,
    name: i.name,
  }));
}

async function getIconUrl(id) {
  try {
    const url = `${API_BASE}/items?ids=${id}&language=en`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'gw2helper-cache-bot/2.0' },
    });
    const data = await res.json();
    return data[0]?.icon || '';
  } catch (e) {
    console.error(`  ⚠ Failed to fetch icon for ${id}:`, e.message);
    return '';
  }
}

async function main() {
  const commonData = JSON.parse(fs.readFileSync(COMMON_JSON, 'utf-8'));

  console.log('Building armor gift components...\n');

  for (const gift of ARMOR_GIFTS) {
    const existing = commonData.components.find(c => c.id === gift.id);
    if (existing) {
      console.log(`⏭  ${gift.name} already exists`);
      continue;
    }

    console.log(`📦 ${gift.name} (ID: ${gift.id})`);

    const ingredients = await resolveIngredientIds(gift.ingredients);
    const icon = await getIconUrl(gift.id);

    commonData.components.push({
      id: gift.id,
      name: gift.name,
      icon,
      ingredients,
    });

    console.log(`  ✓ Added with ${ingredients.length} ingredients\n`);
  }

  fs.writeFileSync(COMMON_JSON, JSON.stringify(commonData, null, 2));
  console.log(`\n✅ Updated ${COMMON_JSON} with ${ARMOR_GIFTS.length} armor gifts`);
}

main().catch(console.error);
