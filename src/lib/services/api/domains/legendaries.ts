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

// ─── Wiki-based data loader ───────────────────────────────────────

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
