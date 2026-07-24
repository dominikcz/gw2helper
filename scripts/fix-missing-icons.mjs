#!/usr/bin/env node
/**
 * Fix missing icons in common.json
 * Run: node scripts/fix-missing-icons.mjs
 */

import fs from 'fs';

const COMMON_JSON = 'static/data/legendary/common.json';
const API_BASE = 'https://api.guildwars2.com/v2';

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

  const missing = commonData.components.filter(c => c.id && c.id > 0 && (!c.icon || c.icon === ''));
  console.log(`Found ${missing.length} components missing icons\n`);

  let fixed = 0;
  for (const comp of missing) {
    const icon = await getIconUrl(comp.id);
    if (icon) {
      comp.icon = icon;
      console.log(`✓ ${comp.name} (${comp.id}): ${icon.substring(0, 60)}...`);
      fixed++;
    } else {
      console.log(`⚠ ${comp.name} (${comp.id}): no icon`);
    }
  }

  fs.writeFileSync(COMMON_JSON, JSON.stringify(commonData, null, 2));
  console.log(`\n✅ Fixed ${fixed} missing icons`);
}

main().catch(console.error);
