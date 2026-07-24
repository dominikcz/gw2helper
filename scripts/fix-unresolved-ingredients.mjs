#!/usr/bin/env node
/**
 * Fix unresolved ingredients (item_id: 0) in common.json
 * Runs: node scripts/fix-unresolved-ingredients.mjs
 */

import fs from 'fs';
import { wikiResolveGameIdByPage, wikiSearchByName } from './lib/wiki-utils.mjs';

const COMMON_JSON = 'static/data/legendary/common.json';

// Known name mappings (wiki plural → API singular)
const NAME_ALIASES = {
  'Mystic Clovers': 'Mystic Clover',
  'Obsidian Shards': 'Obsidian Shard',
};

async function main() {
  const commonData = JSON.parse(fs.readFileSync(COMMON_JSON, 'utf-8'));

  let fixed = 0;

  for (const component of commonData.components) {
    if (!component.ingredients) continue;

    for (const ing of component.ingredients) {
      if (ing.item_id && ing.item_id > 0) continue;

      let nameToSearch = ing.name;

      // Try alias first
      if (NAME_ALIASES[nameToSearch]) {
        nameToSearch = NAME_ALIASES[nameToSearch];
      }

      console.log(`Resolving: "${ing.name}" → searching "${nameToSearch}"`);

      const searchResult = await wikiSearchByName(nameToSearch);
      if (searchResult) {
        const id = await wikiResolveGameIdByPage(searchResult);
        if (id && id > 0) {
          ing.item_id = id;
          // Update name to match API
          ing.name = nameToSearch;
          console.log(`  ✓ ${ing.name} → ID ${id}`);
          fixed++;
        } else {
          console.log(`  ⚠ Could not resolve ID for "${searchResult}"`);
        }
      } else {
        console.log(`  ⚠ Could not find wiki page for "${nameToSearch}"`);
      }
    }
  }

  fs.writeFileSync(COMMON_JSON, JSON.stringify(commonData, null, 2));
  console.log(`\n✅ Fixed ${fixed} unresolved ingredients`);
}

main().catch(console.error);
