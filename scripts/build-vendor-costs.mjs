import fs from 'fs';

console.log('=== Building vendor costs for FF17 gifts ===\n');

// 1. Read current common.json
const data = JSON.parse(fs.readFileSync('static/data/legendary/common.json', 'utf8'));

// 2. Define vendor costs from wiki with CORRECT item names (will be resolved via API search)
const vendorCosts = {
  106712: [ // Gift of the Survivors
    { name: 'Concentrated Chromatic Sap', count: 1 },
    { name: 'Gift of Shipwreck Strand Exploration', count: 1 },
    { name: "Survivor's Enchanted Compass", count: 1 },
    { name: 'Aether-Rich Sap', count: 500 }
  ],
  105804: [ // Gift of the People
    { name: 'Gift of Starlit Weald Exploration', count: 1 },
    { name: 'Patron of the Magical Arts Plaque', count: 1 },
    { name: "Seer's Wreath of Service", count: 1 },
    { name: 'Antiquated Ducat', count: 500 }
  ],
  105875: [ // Gift of Insight
    { name: 'Gift of Condensed Magic', count: 4 },
    { name: 'Gift of Condensed Might', count: 4 },
    { name: 'Amalgamated Draconic Lodestone', count: 55 },
    { name: 'Mystic Clover', count: 100 }
  ],
  106632: [ // Gift of the Elders
    { name: 'Bloodstone Shard', count: 1 },
    { name: 'Gift of Research', count: 1 },
    { name: 'Gift of the Mists', count: 1 },
    { name: 'Gift of the Tides', count: 1 }
  ]
};

// 3. Resolve all item names to IDs via GW2 API search
const allNames = new Set();
for (const costs of Object.values(vendorCosts)) {
  for (const c of costs) allNames.add(c.name);
}

const nameToId = {};
const nameToIcon = {};
const nameToApiName = {};

for (const name of allNames) {
  const r = await fetch(`https://api.guildwars2.com/v2/search/item?name=${encodeURIComponent(name)}&language=en`);
  const results = await r.json();
  
  if (results.length > 0) {
    const id = results[0];
    nameToId[name] = id;
    
    // Get icon from API
    const iconR = await fetch(`https://api.guildwars2.com/v2/items?ids=${id}&language=en`);
    const iconData = await iconR.json();
    if (iconData[0]) {
      nameToIcon[name] = iconData[0].icon;
      nameToApiName[name] = iconData[0].name;
      console.log(`✓ ${name} → ${id}`);
    } else {
      console.log(`⚠ ${name} → ${id} (no icon data)`);
    }
  } else {
    console.log(`✗ ${name} → NOT FOUND in API`);
  }
}

// 4. Update gifts in common.json with vendor costs
for (const [giftId, costs] of Object.entries(vendorCosts)) {
  const comp = data.components.find(c => c.id === Number(giftId));
  if (!comp) {
    console.log(`⚠ Gift ${giftId} not found in common.json`);
    continue;
  }

  const ingredients = [];
  for (const cost of costs) {
    const id = nameToId[cost.name];
    if (!id) {
      console.log(`⚠ Skipping ${cost.name} for ${comp.name} (ID not found)`);
      continue;
    }
    ingredients.push({
      item_id: id,
      count: cost.count,
      name: cost.name
    });
  }

  if (ingredients.length > 0) {
    comp.ingredients = ingredients;
    console.log(`✓ ${comp.name} now has ${ingredients.length} vendor cost ingredients`);
  }
}

// 5. Add missing items to common.json
const addedCount = { value: 0 };
for (const [name, id] of Object.entries(nameToId)) {
  if (!data.components.find(c => c.id === id)) {
    data.components.push({
      id: id,
      name: nameToApiName[name] || name,
      icon: nameToIcon[name] || '',
      ingredients: null
    });
    addedCount.value++;
  }
}

// 6. Save
fs.writeFileSync('static/data/legendary/common.json', JSON.stringify(data, null, 2));
console.log(`\n✅ Added ${addedCount.value} new components`);
console.log(`Total components: ${data.components.length}`);
