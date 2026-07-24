import fs from 'fs';

// All IDs verified against GW2 API
const vendorCostItems = {
  // Gift of the People (105804) ingredients
  'Gift of Starlit Weald Exploration': { id: 106672, count: 1 },
  'Patron of the Magical Arts Plaque': { id: 105933, count: 1 },
  'Seer Wreath of Service': { id: 106627, count: 1 },
  'Antiquated Ducat': { id: null, count: 500, icon: 'https://wiki.guildwars2.com/images/9/93/Antiquated_Ducat.png', note: 'currency, not in API' },

  // Gift of Insight (105875) ingredients
  'Gift of Condensed Magic': { id: 76530, count: 1 },
  'Gift of Condensed Might': { id: 70867, count: 1 },
  'Amalgamated Draconic Lodestone': { id: 92687, count: 1 },
  'Mystic Clover': { id: 19675, count: 1 },

  // Gift of the Elders (106632) ingredients
  'Bloodstone Shard': { id: 20797, count: 1 },
  'Gift of Research': { id: 97655, count: 1 },
  'Gift of the Mists': { id: 76427, count: 1 },
  'Gift of the Tides': { id: 106275, count: 1 },

  // Gift of the Survivors (106712) ingredients
  'Concentrated Chromatic Sap': { id: 105848, count: 1 },
  'Gift of Shipwreck Strand Exploration': { id: 106467, count: 1 },
  "Survivor's Enchanted Compass": { id: 106370, count: 1 },
  'Aether-Rich Sap': { id: null, count: 1, icon: 'https://wiki.guildwars2.com/images/0/07/Aether-Rich_Sap.png', note: 'currency ID 83, not in items API' },
};

// FF17 gifts
const ff17Gifts = [
  { id: 105804, name: 'Gift of the People' },
  { id: 105875, name: 'Gift of Insight' },
  { id: 106632, name: 'Gift of the Elders' },
  { id: 106712, name: 'Gift of the Survivors' },
];

// Map gift to ingredients
const giftIngredients = {
  'Gift of the People': [
    'Gift of Starlit Weald Exploration',
    'Patron of the Magical Arts Plaque',
    'Seer Wreath of Service',
    'Antiquated Ducat',
  ],
  'Gift of Insight': [
    'Gift of Condensed Magic',
    'Gift of Condensed Might',
    'Amalgamated Draconic Lodestone',
    'Mystic Clover',
  ],
  'Gift of the Elders': [
    'Bloodstone Shard',
    'Gift of Research',
    'Gift of the Mists',
    'Gift of the Tides',
  ],
  'Gift of the Survivors': [
    'Concentrated Chromatic Sap',
    'Gift of Shipwreck Strand Exploration',
    "Survivor's Enchanted Compass",
    'Aether-Rich Sap',
  ],
};

console.log('=== Adding vendor costs to FF17 gifts ===\n');

// Load common.json
const commonPath = 'static/data/legendary/common.json';
const commonData = JSON.parse(fs.readFileSync(commonPath, 'utf8'));

// Collect all unique item IDs to add
const itemsToAdd = new Map();
for (const [name, info] of Object.entries(vendorCostItems)) {
  if (info.id) {
    itemsToAdd.set(name, info);
  }
}

// Fetch item details from API
const idsToFetch = Array.from(itemsToAdd.values()).map(x => x.id);
console.log(`Fetching ${idsToFetch.length} items from API...`);
const apiItems = await fetch(`https://api.guildwars2.com/v2/items?ids=${idsToFetch.join(',')}&language=en`)
  .then(r => r.json());

// Add new components
let addedCount = 0;
for (const item of apiItems) {
  const existing = commonData.components.find(c => c.id === item.id);
  if (existing) {
    console.log(`⊘ ${item.name} (${item.id}) already exists`);
    continue;
  }

  commonData.components.push({
    id: item.id,
    name: item.name,
    icon: item.icon,
  });
  console.log(`✓ Added: ${item.name} (${item.id})`);
  addedCount++;
}

// Add currency items (not in API)
for (const [name, info] of Object.entries(vendorCostItems)) {
  if (!info.id && info.icon) {
    const existing = commonData.components.find(c => c.name === name);
    if (existing) {
      console.log(`⊘ ${name} already exists`);
      continue;
    }

    commonData.components.push({
      id: 0,
      name: name,
      icon: info.icon,
      count: info.count,
      note: info.note,
    });
    console.log(`✓ Added (currency): ${name}`);
    addedCount++;
  }
}

// Update FF17 gifts with ingredients
for (const gift of ff17Gifts) {
  const component = commonData.components.find(c => c.id === gift.id);
  if (!component) {
    console.log(`⚠ ${gift.name} not found in common.json`);
    continue;
  }

  const ingredientNames = giftIngredients[gift.name];
  const ingredients = ingredientNames.map(name => {
    const info = vendorCostItems[name];
    const comp = commonData.components.find(c => c.name === name);
    return {
      item_id: comp ? comp.id : (info.id || 0),
      count: info.count,
    };
  });

  component.ingredients = ingredients;
  console.log(`✓ ${gift.name}: ${ingredients.length} ingredients`);
}

// Save
fs.writeFileSync(commonPath, JSON.stringify(commonData, null, 2));
console.log(`\n✅ Added ${addedCount} new components`);
console.log(`Total components: ${commonData.components.length}`);
