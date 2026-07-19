/**
 * demo-wiki-data.mjs
 *
 * Demo script to show how wiki-based weapon data would be loaded and used.
 * This demonstrates the structure that will be populated by the actual parser.
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const LEGENDARY_DIR = path.join(ROOT_DIR, 'src', 'lib', 'legendary');

async function demoWikiDataLoading() {
  console.log('=== Demo: Wiki-based Weapon Data Loading ===');
  console.log('');
  
  try {
    // Load the sample data (this would be replaced with actual parsed data)
    const sampleDataPath = path.join(LEGENDARY_DIR, 'weapons-sample.json');
    const sampleData = await fs.readFile(sampleDataPath, 'utf-8');
    const weaponsData = JSON.parse(sampleData);
    
    console.log('Loaded sample weapon data:');
    console.log(`Found ${weaponsData.weapons.length} weapons`);
    console.log('');
    
    weaponsData.weapons.forEach((weapon, index) => {
      console.log(`${index + 1}. ${weapon.name} (ID: ${weapon.id})`);
      console.log('   Ingredients:');
      weapon.recipe.ingredients.forEach(ing => {
        console.log(`     - ${ing.name} (x${ing.count})`);
      });
      console.log('');
    });
    
    console.log('=== Data Structure Ready ===');
    console.log('This demonstrates the structure that will be populated by the wiki parser.');
    console.log('The actual parsing would extract this information from the GW2 Wiki pages.');
    
  } catch (error) {
    console.error('Error loading demo data:', error.message);
  }
}

// Run if called directly
if (import.meta.url === `file://${process.argv[1]}`) {
  demoWikiDataLoading().catch(console.error);
}

export { demoWikiDataLoading };