import type { PageLoad } from './$types';
import { buildLegendariesData, loadLegendaryWeaponsFromWiki, loadLegendaryArmorFromWiki } from '$lib/services/api/domains/legendaries';
import type { LegendariesData } from '$lib/types/gw2-api';
import { EMPTY_LEGENDARIES_DATA } from '$lib/types/gw2-api';

export const load: PageLoad = async ({ fetch, parent }) => {
        const { apiService } = await parent();
        const key = apiService.getApiKey();
        
        if (key) {
                return {
                        legendaries: apiService.legendaries(),
                };
        }
        
        // Fallback to wiki data if no API key
        try {
                const [weaponsData, armorData] = await Promise.all([
                        loadLegendaryWeaponsFromWiki(),
                        loadLegendaryArmorFromWiki()
                ]);
                
                // Merge: armor from wiki takes precedence over weapons-only data
                const legendaries: LegendariesData = {
                        armor: armorData.armor,
                        trinkets: weaponsData.trinkets,
                        back: weaponsData.back,
                        upgrades: weaponsData.upgrades,
                        weapons: weaponsData.weapons,
                };
                
                return { legendaries };
        } catch (error) {
                console.error('Failed to load legendary data from wiki:', error);
                return { legendaries: EMPTY_LEGENDARIES_DATA };
        }
};
