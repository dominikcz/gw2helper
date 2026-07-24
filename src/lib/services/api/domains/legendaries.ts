import { groupBy, mapFields } from '$lib/utils/helper-utils';
import type { LegendariesData, LegendaryItemSummary } from '$lib/types/gw2-api';
import { asset } from '$app/paths';
import { EMPTY_LEGENDARIES_DATA } from '$lib/types/gw2-api';

type LegendaryEntry = {
    id: number;
    type?: string;
    subtype?: string;
    description?: string;
    icon?: string;
    name?: string;
    rarity?: string;
    max_count?: number;
    count?: number;
    details?: Record<string, unknown>;
    [key: string]: unknown;
};

function normalizeWeaponSubtype(entry: LegendaryEntry): void {
    if (entry.subtype === 'Harpoon') entry.subtype = 'Spear';
    else if (entry.subtype === 'Speargun') entry.subtype = 'Harpoon gun';
    else if (entry.subtype === 'LongBow') entry.subtype = 'Long bow';
    else if (entry.subtype === 'ShortBow') entry.subtype = 'Short bow';
}

export function buildLegendariesData(data: LegendaryEntry[]): LegendariesData {
    const armor = groupBy(data.filter((x) => x.type === 'Armor'), ['details.weight_class', 'subtype'], ['id', 'name', 'icon', 'max_count', 'count', 'rarity']) as unknown as LegendariesData['armor'];
    const trinkets = groupBy(data.filter((x) => x.type === 'Trinket' && x.id !== 95093), ['subtype'], ['id', 'name', 'description', 'icon', 'max_count', 'count', 'rarity']) as unknown as LegendariesData['trinkets'];
    const back = data.filter((x) => x.type === 'Back').map((x) => mapFields(x, ['id', 'name', 'description', 'icon', 'max_count', 'count', 'rarity']) as unknown as LegendaryItemSummary);
    const upgrades = data
        .filter((x) => ['Rune', 'Sigil'].includes(String(x.subtype)) || x.type === 'Relic')
        .map((x) => mapFields(x, ['id', 'name', 'description', 'icon', 'max_count', 'count', 'rarity', { equipped: true }]) as unknown as LegendaryItemSummary);
    const weaponsData = data.filter((x) => x.type === 'Weapon');
    weaponsData.forEach(normalizeWeaponSubtype);
    const weapons = groupBy(weaponsData, ['subtype'], ['id', 'name', 'description', 'icon', 'max_count', 'count', 'rarity']) as unknown as LegendariesData['weapons'];

    return { armor, trinkets, back, upgrades, weapons };
}

// ─── Wiki-based armor data loader ───────────────────────────────────

export interface WikiArmorPiece {
    id: number;
    name: string;
    icon?: string | null;
    ingredients: Array<{
        item_id: number;
        count: number;
        name: string;
    }>;
}

/**
 * Map an armor piece name to a standard slot (Helm, Shoulders, Coat, Gloves, Leggings, Boots).
 */
function getArmorSlot(name: string): string | null {
    const n = name.toLowerCase();
    // Helm
    if (/cowl|helmet|mask|cap|plate helm|crown|masque|faceguard|warhelm|helm\b/i.test(n)) return 'Helm';
    // Shoulders
    if (/mantle|pauldrons?|epaulets?|shoulderpads?|shoulderguards?/i.test(n)) return 'Shoulders';
    // Coat
    if (/jerkin|breastplate|raiment|vestments?|brigandine/i.test(n)) return 'Coat';
    // Gloves
    if (/gauntlets?|gloves?|armguards?|wristplates?|vambraces?/i.test(n)) return 'Gloves';
    // Leggings
    if (/leggings?|greaves?|legplates?|legguards?|pants?|tassets?/i.test(n)) return 'Leggings';
    // Boots
    if (/boots?|shinplates?|wargreaves?|footgear?|shoes?/i.test(n)) return 'Boots';
    return null;
}

/**
 * Determine weight class from armor piece name context.
 * Uses known patterns for each set.
 */
function getWeightClass(name: string): 'Light' | 'Medium' | 'Heavy' | null {
    const n = name.toLowerCase();

    // Light weight indicators
    if (/(mask|epaulets?|shoulderpads?|raiment|vestments?|gloves|armguards|wristplates|pants|shoes|footgear|masque|crown|shoulderguards|legguards)/i.test(n)) return 'Light';
    // Heavy weight indicators
    if (/(helmet|pauldrons?|breastplate|greaves|legplates|wargreaves|warhelm|shinplates|plate helm)/i.test(n)) return 'Heavy';
    // Medium weight indicators
    if (/(cowl|jerkin|mantle|gauntlets|leggings|boots|brigandine|cap|faceguard)/i.test(n)) return 'Medium';
    // Eikasia and Selachimorpha have explicit weight in name
    if (n.includes('(light)')) return 'Light';
    if (n.includes('(medium)')) return 'Medium';
    if (n.includes('(heavy)')) return 'Heavy';

    return null;
}

export async function loadLegendaryArmorFromWiki(): Promise<{
    armor: LegendariesData['armor'];
}> {
    try {
        // Try static data first (for production)
        let response = await fetch(asset('/data/legendary/armor.json'));
        if (!response.ok) {
            throw new Error(`Failed to load armor data: ${response.status}`);
        }

        const data = await response.json() as { armor: WikiArmorPiece[] };

        // Group by weight class and slot
        const result: LegendariesData['armor'] = {
            Light: { Helm: [], Shoulders: [], Coat: [], Gloves: [], Leggings: [], Boots: [], HelmAquatic: [] },
            Medium: { Helm: [], Shoulders: [], Coat: [], Gloves: [], Leggings: [], Boots: [], HelmAquatic: [] },
            Heavy: { Helm: [], Shoulders: [], Coat: [], Gloves: [], Leggings: [], Boots: [], HelmAquatic: [] },
        };

        for (const piece of data.armor) {
            const slot = getArmorSlot(piece.name);
            const weightClass = getWeightClass(piece.name);

            if (!slot || !weightClass || slot === 'HelmAquatic') continue;

            const entry: LegendaryItemSummary = {
                id: piece.id,
                name: piece.name,
                icon: piece.icon || '',
                max_count: 1,
                count: 0, // Not owned (no API token)
                rarity: 'Legendary',
            };

            (result[weightClass][slot as keyof typeof result.Light] as LegendaryItemSummary[]).push(entry);
        }

        return { armor: result };
    } catch (error) {
        console.error('Failed to load legendary armor from wiki:', error);
        return {
            armor: {
                Light: { Helm: [], Shoulders: [], Coat: [], Gloves: [], Leggings: [], Boots: [], HelmAquatic: [] },
                Medium: { Helm: [], Shoulders: [], Coat: [], Gloves: [], Leggings: [], Boots: [], HelmAquatic: [] },
                Heavy: { Helm: [], Shoulders: [], Coat: [], Gloves: [], Leggings: [], Boots: [], HelmAquatic: [] },
            },
        };
    }
}

export interface WikiWeapon {
    id: number;
    name: string;
    icon?: string | null;
    rarity?: string;
    type?: string;
    flags?: string[];
    description?: string | null;
    recipeId?: number | null;
    output_count: number;
    ingredients: Array<{
        item_id: number;
        count: number;
        name: string;
        icon?: string | null;
        rarity?: string;
    }>;
    disciplines?: string[];
}

export async function loadLegendaryWeaponsFromWiki(): Promise<LegendariesData> {
    try {
        // Try static data first (for production)
        let response = await fetch(asset('/data/legendary/weapons.json'));
        if (!response.ok) {
            // Try src/lib path (for development)
            response = await fetch('/src/lib/legendary/weapons.json');
        }
        if (!response.ok) {
            throw new Error(`Failed to load weapons data: ${response.status}`);
        }
        
        const data = await response.json() as { weapons: WikiWeapon[] };
        
        // Convert to LegendaryEntry format for buildLegendariesData
        const entries: LegendaryEntry[] = data.weapons.map(weapon => ({
            id: weapon.id,
            type: weapon.type === 'Axe' ? 'Weapon' :
                  weapon.type === 'Dagger' ? 'Weapon' :
                  weapon.type === 'Longbow' ? 'Weapon' :
                  weapon.type === 'Shortbow' ? 'Weapon' :
                  weapon.type === 'Greatsword' ? 'Weapon' :
                  weapon.type === 'Hammer' ? 'Weapon' :
                  weapon.type === 'Mace' ? 'Weapon' :
                  weapon.type === 'Pistol' ? 'Weapon' :
                  weapon.type === 'Rifle' ? 'Weapon' :
                  weapon.type === 'Scepter' ? 'Weapon' :
                  weapon.type === 'Focus' ? 'Weapon' :
                  weapon.type === 'Shield' ? 'Weapon' :
                  weapon.type === 'Staff' ? 'Weapon' :
                  weapon.type === 'Torch' ? 'Weapon' :
                  weapon.type === 'Warhorn' ? 'Weapon' : undefined,
            subtype: weapon.type as string | undefined,
            name: weapon.name,
            icon: weapon.icon || undefined,
            rarity: weapon.rarity as string | undefined,
        }));
        
        return buildLegendariesData(entries);
    } catch (error) {
        console.error('Failed to load legendary weapons from wiki:', error);
        return EMPTY_LEGENDARIES_DATA;
    }
}
