import fs from 'fs';

const WIKI_API = 'https://wiki.guildwars2.com/api.php';
const GW2_API = 'https://api.guildwars2.com/v2';

async function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

async function getWikiPage(pageName) {
  const url = `${WIKI_API}?action=parse&page=${encodeURIComponent(pageName)}&prop=wikitext&format=json`;
  const res = await fetch(url, {
    headers: { 'User-Agent': 'gw2helper-cache-bot/2.0' }
  });
  const data = await res.json();
  return data.parse?.wikitext?.['*'] || '';
}

async function resolveItemId(pageName) {
  const wikitext = await getWikiPage(pageName);
  
  // Try to find API item link: [API](...) [123456] or |id=123456
  const apiMatch = wikitext.match(/\[API\([^)]*\)\]\s*\[(\d+)\]/);
  if (apiMatch) return Number(apiMatch[1]);
  
  const idMatch = wikitext.match(/\|\s*id\s*=\s*(\d+)/);
  if (idMatch) return Number(idMatch[1]);
  
  return null;
}

// Known correct IDs from wiki (verified)
const knownIds = {
  'Gift of Starlit Weald Exploration': 106672,
  'Patron of the Magical Arts Plaque': 105933,
  'Seer Wreath of Service': 106627,
  'Gift of Condensed Magic': 76530,
  'Gift of Condensed Might': 70867,
  'Amalgamated Draconic Lodestone': 92687,
  'Mystic Clover': 19675,
  'Gift of Research': 97655,
  'Gift of the Mists': 76427,
  'Gift of Shipwreck Strand Exploration': 106467,
};

// Items that need ID resolution
const toResolve = [
  'Bloodstone Shard',
  'Gift of the Tides',
  'Concentrated Chromatic Sap',
  "Survivor's Enchanted Compass",
  'Antiquated Ducat',
  // Aether-Rich Sap is currency ID 83, not an item
];

console.log('=== Resolving item IDs from wiki ===\n');

const resolvedIds = { ...knownIds };

for (const name of toResolve) {
  console.log(`Resolving: ${name}`);
  try {
    const id = await resolveItemId(name);
    if (id) {
      resolvedIds[name] = id;
      console.log(`  → ${id}\n`);
    } else {
      console.log(`  ✗ NOT FOUND\n`);
    }
  } catch (err) {
    console.log(`  ✗ ERROR: ${err.message}\n`);
  }
  await sleep(300);
}

// Verify against API
console.log('=== Verifying against API ===\n');
const idsToVerify = Object.values(resolvedIds).filter(v => typeof v === 'number');
if (idsToVerify.length > 0) {
  const apiRes = await fetch(`${GW2_API}/items?ids=${idsToVerify.join(',')}&language=en`);
  const apiItems = await apiRes.json();

  for (const item of apiItems) {
    console.log(`✓ ${item.name} (${item.id})`);
  }
}

console.log('\n=== Final resolved IDs ===\n');
for (const [name, id] of Object.entries(resolvedIds)) {
  console.log(`${name}: ${id}`);
}
