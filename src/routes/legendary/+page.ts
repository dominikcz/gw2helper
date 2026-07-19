import type { PageLoad } from './$types';
import { buildLegendariesData, loadLegendaryWeaponsFromWiki } from '$lib/services/api/domains/legendaries';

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
                const legendaries = await loadLegendaryWeaponsFromWiki();
                return { legendaries };
        } catch (error) {
                console.error('Failed to load legendary weapons from wiki:', error);
                return { legendaries: buildLegendariesData([]) };
        }
};
