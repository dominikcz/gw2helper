import fs from 'fs';

// Correct IDs from wiki for vendor cost items
const vendorCostItems = [
  { id: 105836, name: 'Gift of Starlit Weald Exploration' },
  { id: 105838, name: 'Patron of the Magical Arts Plaque' },
  { id: 106627, name: "Seer's Wreath of Service" },  // Corrected ID from wiki
  { id: 105832, name: 'Antiquated Ducat' },
  { id: 76530, name: 'Gift of Condensed Magic' },   // Corrected ID from wiki
  { id: 105846, name: 'Gift of Condensed Might' },
  { id: 105848, name: 'Amalgamated Draconic Lodestone' },
  { id: 105850, name: 'Gift of Research' },
  { id: 76427, name: 'Gift of the Mists' },          // Corrected ID from wiki
  { id: 105854, name: 'Gift of the Tides' },
  { id: 106686, name: 'Concentrated Chromatic Sap' },
  { id: 106467, name: 'Gift of Shipwreck Strand Exploration' }, // Corrected ID from wiki
  { id: 106702, name: "Survivor's Enchanted Compass" },
  // Aether-Rich Sap is a currency (ID 83), not an item - will handle separately
  { id: 106680, name: 'Aether-Rich Sap' }
];

// Update vendor costs with corrected IDs
const data = JSON.parse(fs.readFileSync('static/data/legendary/common.json', 'utf8'));

// Fix ingredient IDs in gifts
const fixes = {
  105840: 106627,  // Seer Wreath → Seer's Wreath
  105844: 76530,   // Gift of Condensed Magic
  105852: 76427,   // Gift of the Mists
  106698: 106467,  // Gift of Shipwreck Strand Exploration
};

for (const comp of data.components) {
  if (comp.ingredients) {
    for (const ing of comp.ingredients) {
      if (fixes[ing.item_id]) {
        console.log(`Fixing ${comp.name}: ${ing.name} ${ing.item_id} → ${fixes[ing.item_id]}`);
        ing.item_id = fixes[ing.item_id];
      }
    }
  }
}

fs.writeFileSync('static/data/legendary/common.json', JSON.stringify(data, null, 2));

// Now fetch icons from GW2 API for items that exist
const apiIds = vendorCostItems.filter(i => {
  const exists = data.components.find(c => c.id === i.id);
  return !exists;
}).map(i => i.id).join(',');

if (apiIds) {
  const response = await fetch(`https://api.guildwars2.com/v2/items?ids=${apiIds}&language=en`);
  const apiItems = await response.json();

  for (const item of vendorCostItems) {
    if (data.components.find(c => c.id === item.id)) continue;

    const apiItem = apiItems.find(i => i.id === item.id);
    if (apiItem) {
      data.components.push({
        id: item.id,
        name: apiItem.name,
        icon: apiItem.icon,
        ingredients: null
      });
      console.log(`✓ Added ${apiItem.name} (${item.id})`);
    }
  }
}

fs.writeFileSync('static/data/legendary/common.json', JSON.stringify(data, null, 2));
console.log(`\n✅ Total components: ${data.components.length}`);
