import fs from 'fs';

// Vendor costs from wiki for FF17 gifts
const vendorCosts = {
  106712: [ // Gift of the Survivors
    { item_id: 106686, count: 1, name: 'Concentrated Chromatic Sap' },
    { item_id: 106698, count: 1, name: 'Gift of Shipwreck Strand Exploration' },
    { item_id: 106702, count: 1, name: "Survivor's Enchanted Compass" },
    { item_id: 106680, count: 500, name: 'Aether-Rich Sap' }
  ],
  105804: [ // Gift of the People
    { item_id: 105836, count: 1, name: 'Gift of Starlit Weald Exploration' },
    { item_id: 105838, count: 1, name: 'Patron of the Magical Arts Plaque' },
    { item_id: 105840, count: 1, name: 'Seer Wreath of Service' },
    { item_id: 105832, count: 500, name: 'Antiquated Ducat' }
  ],
  105875: [ // Gift of Insight
    { item_id: 105844, count: 4, name: 'Gift of Condensed Magic' },
    { item_id: 105846, count: 4, name: 'Gift of Condensed Might' },
    { item_id: 105848, count: 55, name: 'Amalgamated Draconic Lodestone' },
    { item_id: 19675, count: 100, name: 'Mystic Clover' }
  ],
  106632: [ // Gift of the Elders
    { item_id: 19721, count: 1, name: 'Bloodstone Shard' },
    { item_id: 105850, count: 1, name: 'Gift of Research' },
    { item_id: 105852, count: 1, name: 'Gift of the Mists' },
    { item_id: 105854, count: 1, name: 'Gift of the Tides' }
  ]
};

const data = JSON.parse(fs.readFileSync('static/data/legendary/common.json', 'utf8'));

for (const [id, costs] of Object.entries(vendorCosts)) {
  const comp = data.components.find(c => c.id === Number(id));
  if (comp) {
    console.log(`Updating ${comp.name} (${comp.id}) with ${costs.length} vendor costs`);
    comp.ingredients = costs;
  } else {
    console.log(`NOT FOUND: ${id}`);
  }
}

fs.writeFileSync('static/data/legendary/common.json', JSON.stringify(data, null, 2));
console.log('✅ Updated common.json with vendor costs');

// Also need to add vendor cost ingredients to common.json if they don't exist
const allVendorItemIds = new Set();
for (const costs of Object.values(vendorCosts)) {
  for (const c of costs) allVendorItemIds.add(c.item_id);
}

const missingIds = [...allVendorItemIds].filter(id => !data.components.find(c => c.id === id));
console.log(`\nMissing vendor ingredients in common.json: ${missingIds.length}`);
for (const id of missingIds) {
  const cost = Object.values(vendorCosts).flat().find(c => c.item_id === id);
  if (cost) console.log(`  ${id}: ${cost.name} (x${cost.count})`);
}
