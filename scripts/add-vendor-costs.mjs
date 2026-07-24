import fs from 'fs';

// IDs resolved from wiki guildwars2.com
const vendorCosts = {
  106712: [ // Gift of the Survivors - from Castaway Agnes in Hullgarden
    { id: 106686, count: 1, name: 'Concentrated Chromatic Sap' },
    { id: 106467, count: 1, name: 'Gift of Shipwreck Strand Exploration' },
    { id: 106702, count: 1, name: "Survivor's Enchanted Compass" },
    { id: 106680, count: 500, name: 'Aether-Rich Sap' }
  ],
  105804: [ // Gift of the People - from Canach in Breezy Cay
    { id: 105836, count: 1, name: 'Gift of Starlit Weald Exploration' },
    { id: 105838, count: 1, name: 'Patron of the Magical Arts Plaque' },
    { id: 106627, count: 1, name: "Seer's Wreath of Service" },
    { id: 105832, count: 500, name: 'Antiquated Ducat' }
  ],
  105875: [ // Gift of Insight - from Magister Sirkk in Crumbling Precipice
    { id: 76530, count: 4, name: 'Gift of Condensed Magic' },
    { id: 105846, count: 4, name: 'Gift of Condensed Might' },
    { id: 105848, count: 55, name: 'Amalgamated Draconic Lodestone' },
    { id: 19675, count: 100, name: 'Mystic Clover' }
  ],
  106632: [ // Gift of the Elders - from Captain Emund in Shimmering Basin
    { id: 19721, count: 1, name: 'Bloodstone Shard' },
    { id: 105850, count: 1, name: 'Gift of Research' },
    { id: 76427, count: 1, name: 'Gift of the Mists' },
    { id: 105854, count: 1, name: 'Gift of the Tides' }
  ]
};

const data = JSON.parse(fs.readFileSync('static/data/legendary/common.json', 'utf8'));

// Collect all unique ingredient IDs
const allIds = new Set();
for (const costs of Object.values(vendorCosts)) {
  for (const c of costs) allIds.add(c.id);
}

// Fetch from GW2 API - batch by 50
const idArrays = [];
let batch = [];
for (const id of allIds) {
  batch.push(id);
  if (batch.length >= 50) {
    idArrays.push(batch);
    batch = [];
  }
}
if (batch.length > 0) idArrays.push(batch);

const apiItems = {};
for (const batch of idArrays) {
  const ids = batch.join(',');
  const r = await fetch(`https://api.guildwars2.com/v2/items?ids=${ids}&language=en`);
  const items = await r.json();
  for (const item of items) {
    apiItems[item.id] = item;
  }
}

// Add missing items to common.json
let added = 0;
for (const id of allIds) {
  if (data.components.find(c => c.id === id)) continue;
  const api = apiItems[id];
  if (api) {
    data.components.push({
      id: api.id,
      name: api.name,
      icon: api.icon,
      ingredients: null
    });
    console.log(`✓ Added: ${api.name} (${id})`);
    added++;
  } else {
    console.log(`✗ Not in API: ${id}`);
  }
}

// Update gifts with vendor costs
for (const [giftId, costs] of Object.entries(vendorCosts)) {
  const comp = data.components.find(c => c.id === Number(giftId));
  if (comp) {
    comp.ingredients = costs.map(c => ({
      item_id: c.id,
      count: c.count,
      name: c.name
    }));
    console.log(`✓ ${comp.name}: ${comp.ingredients.length} ingredients`);
  }
}

fs.writeFileSync('static/data/legendary/common.json', JSON.stringify(data, null, 2));
console.log(`\n✅ Added ${added} items, total: ${data.components.length}`);
