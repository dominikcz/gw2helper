/**
 * parse-weapon-wiki.mjs
 *
 * Script to parse the Guild Wars 2 Wiki legendary weapon page
 * and extract recipe information for weapons.
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const OUTPUT_DIR = path.join(ROOT_DIR, 'src', 'lib', 'legendary');

// URL of the legendary weapon wiki page
const WIKI_URL = 'https://wiki.guildwars2.com/wiki/Legendary_weapon';
const WIKI_EDIT_URL = 'https://wiki.guildwars2.com/index.php?title=Legendary_weapon&action=edit';

async function fetchWikiPage(url) {
  try {
    console.log(`Fetching wiki page: ${url}`);
    
    // Check if we have a cached version first
    const cachePath = path.join(__dirname, 'wiki-cache', 'legendary_weapon.html');
    try {
      const cachedContent = await fs.readFile(cachePath, 'utf-8');
      console.log('Using cached wiki page');
      return cachedContent;
    } catch (error) {
      console.log('No cached version found. Fetching from web...');
      
      // Try to fetch the actual page
      const response = await fetch(url, {
        headers: {
          'User-Agent': 'gw2helper-wiki-parser/1.0',
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
        }
      });
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
      
      const content = await response.text();
      
      // Cache the content for future use
      await fs.writeFile(cachePath, content);
      console.log('Wiki page cached locally');
      
      return content;
    }
  } catch (error) {
    console.error('Failed to fetch wiki page:', error.message);
    throw error;
  }
}

/**
 * Alternative approach: Try to fetch the wiki edit page which might be easier to parse
 */
async function fetchWikiEditPage() {
  try {
    console.log(`Fetching wiki edit page: ${WIKI_EDIT_URL}`);
    
    const response = await fetch(WIKI_EDIT_URL, {
      headers: {
        'User-Agent': 'gw2helper-wiki-parser/1.0',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
      }
    });
    
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }
    
    const content = await response.text();
    
    // Cache the edit page content
    const cachePath = path.join(__dirname, 'wiki-cache', 'legendary_weapon_edit.html');
    await fs.writeFile(cachePath, content);
    console.log('Wiki edit page cached locally');
    
    return content;
  } catch (error) {
    console.error('Failed to fetch wiki edit page:', error.message);
    return null;
  }
}

async function parseWeaponWiki(htmlContent) {
  /**
   * Parses the legendary weapon wiki HTML and extracts two collections:
   *   - weapons: rows that represent a full weapon recipe
   *   - components: rows from tables that list "Primary component" entries
   */
  try {
    const dom = new JSDOM(htmlContent);
    const document = dom.window.document;

    console.log('Parsing wiki content for weapon and component data...');

    // Identify the weapon list table via its heading ID
    const weapons = [];
    const components = [];

    // Locate the heading that marks the legendary weapons list
    const listHeading = document.getElementById('List_of_legendary_weapons');
    if (listHeading) {
      // The element with the ID is a <span> inside an <h2>. Use its closest heading parent.
      const headingParent = listHeading.closest('h2') || listHeading;
      let next = headingParent.nextElementSibling;
      while (next && next.tagName !== 'TABLE') {
        // Skip over paragraphs, subheadings, etc., until we hit a table
        next = next.nextElementSibling;
      }
      if (next && next.tagName === 'TABLE') {
        console.log('Found weapon list table via heading');
        const rows = next.querySelectorAll('tr');
        for (let r = 1; r < rows.length; r++) { // skip header row
          const cells = rows[r].querySelectorAll('td');
          if (cells.length >= 2) {
            const weaponNameCell = cells[0];
            const ingredientsCell = cells[1];
            const weaponName = weaponNameCell.textContent.trim();
            const ingredientsText = ingredientsCell.textContent.trim();
            if (!weaponName) continue;
            let weaponId = null;
            const link = weaponNameCell.querySelector('a');
            if (link && link.href) {
              const idMatch = link.href.match(/\/(\d+)\.html/);
              if (idMatch) weaponId = parseInt(idMatch[1]);
            }
            weapons.push({
              name: weaponName,
              id: weaponId,
              recipeUrl: link ? link.href : null,
              ingredients: ingredientsText
            });
          }
        }
      } else {
        console.log('Warning: No table found after List_of_legendary_weapons heading');
      }
    } else {
      console.log('Warning: Could not locate List_of_legendary_weapons heading');
    }

    // Process remaining tables for component data (primary component tables)
    const allTables = document.querySelectorAll('#mw-content-text table');
    console.log(`Scanning ${allTables.length} tables for components`);
    allTables.forEach((table, idx) => {
      const headerTexts = Array.from(table.querySelectorAll('th')).map(th => th.textContent.trim().toLowerCase());
      if (headerTexts.some(h => h.includes('primary component'))) {
        console.log(`Found components table ${idx + 1}`);
        const rows = Array.from(table.querySelectorAll('tr'));
        
        // Skip header row and process only data rows that represent actual components
        for (let r = 1; r < rows.length; r++) {
          const row = rows[r];
          const cells = Array.from(row.querySelectorAll('td'));
          
           // Skip rows with colspan="2" or colspan="3" - these are notes/costs, not components
          if (row.querySelector('td[colspan="2"]') || row.querySelector('td[colspan="3"]')) {
            continue;
           }
          
           // Only process rows where the first cell has rowspan > 1
           // These are the main component headers - continuation rows have no rowspan
          const firstCell = cells[0];
          if (!firstCell) continue;
          
          const rowspan = firstCell.getAttribute('rowspan');
          if (rowspan && parseInt(rowspan) > 1) {
             // This is a main component row with rowspan - extract it
            const nameCell = firstCell;
            const componentName = nameCell.textContent.trim();
            let componentId = null;
            const link = nameCell.querySelector('a');
            if (link && link.href) {
              const idMatch = link.href.match(/\/(\d+)\.html/);
              if (idMatch) componentId = parseInt(idMatch[1]);
            }
            components.push({ id: componentId, name: componentName, quantity: '' });
           }
           // else: this is a continuation row (no rowspan), skip it
          }
        }
      }
    });

    console.log(`Extracted ${weapons.length} weapons and ${components.length} components`);
    return { weapons, components };
   } catch (error) {
    console.error('Failed to parse wiki page:', error.message);
    console.error('Stack:', error.stack);
    throw error;
  }
}

async function extractIngredients(ingredientsText) {
  // This is a simplified parser - in reality, we'd need more sophisticated parsing
  // to handle the complex wiki markup and ingredient lists
  
  const ingredients = [];
  
  // Simple extraction logic - this would need to be enhanced for real use
  if (ingredientsText.includes(',')) {
    const parts = ingredientsText.split(',');
    for (const part of parts) {
      const trimmed = part.trim();
      if (trimmed && !trimmed.includes('and')) {
        ingredients.push(trimmed);
      }
    }
  } else {
    ingredients.push(ingredientsText.trim());
  }
  
  return ingredients;
}

async function main() {
  try {
    console.log('Starting weapon wiki parsing...');
    
    // Try to fetch the wiki page (first attempt)
    let htmlContent;
    try {
      htmlContent = await fetchWikiPage(WIKI_URL);
    } catch (error) {
      console.log('Failed to fetch regular wiki page, trying edit page...');
      // Fallback to edit page approach
      htmlContent = await fetchWikiEditPage();
      
      if (!htmlContent) {
        throw new Error('Could not fetch any wiki content');
      }
    }
    
    console.log('Parsing wiki content...');
    
    // Parse the content – now returns an object with weapons and components
    const { weapons, components } = await parseWeaponWiki(htmlContent);

    console.log(`Extracted ${weapons.length} weapons`);

    // Save weapons to file
    const weaponsOutputPath = path.join(OUTPUT_DIR, 'wiki-weapons.json');
    await fs.writeFile(weaponsOutputPath, JSON.stringify(weapons, null, 2));
    console.log(`Saved weapon data to ${weaponsOutputPath}`);

    // Save common components to file (matches expected src/lib/legendary/common.json structure)
    const commonOutputPath = path.join(OUTPUT_DIR, 'common.json');
    await fs.writeFile(commonOutputPath, JSON.stringify({ components }, null, 2));
    console.log(`Saved common components to ${commonOutputPath}`);
    
    if (weapons.length === 0) {
      console.log('Warning: No weapons were extracted. The parsing logic may need adjustment for the actual wiki structure.');
      console.log('This is expected if the HTML structure doesn\'t match our assumptions.');
    }
    
  } catch (error) {
    console.error('Error in main process:', error.message);
    console.error('Stack trace:', error.stack);
    process.exit(1);
  }
}

function extractCommonComponents(weapons) {
  // This is a placeholder - in reality we'd need to parse the ingredients
  // and identify common components across multiple weapons
  
  const componentMap = new Map();
  
  // For now, return an empty structure but with proper format
  return {
    components: [],
    weaponRecipes: weapons.map(weapon => ({
      id: weapon.id,
      name: weapon.name,
      recipe: {
        ingredients: []
      }
    }))
  };
}

// Run the script if called directly
await main().catch(console.error);

export { main, extractCommonComponents };