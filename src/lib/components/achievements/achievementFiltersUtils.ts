import type { AchievementSettings } from '#lib/utils';

export interface AchievFilterState {
	notCompleted: boolean;
	withPoints: boolean;
	withMasteryCentral: boolean;
	withMasteryHoT: boolean;
	withMasteryPoF: boolean;
	withMasteryIce: boolean;
	withMasteryEoD: boolean;
	withMasterySofO: boolean;
	withMasteryJW: boolean;
	withMasteryVoE: boolean;
	withTitles: boolean;
	withItems: boolean;
	withCoins: boolean;
	daily: boolean;
	weekly: boolean;
	sortBy: string;
}

export const defaultFilters: AchievFilterState = {
	notCompleted: true,
	withPoints: false,
	withMasteryCentral: false,
	withMasteryHoT: false,
	withMasteryPoF: false,
	withMasteryIce: false,
	withMasteryEoD: false,
	withMasterySofO: false,
	withMasteryJW: false,
	withMasteryVoE: false,
	withTitles: false,
	withItems: false,
	withCoins: false,
	daily: false,
	weekly: false,
	sortBy: 'ap',
};

export function getSelectedMasteryRegions(filters: AchievFilterState): string[] {
	const regions: string[] = [];
	if (filters.withMasteryCentral) regions.push('Tyria');
	if (filters.withMasteryHoT) regions.push('Maguuma');
	if (filters.withMasteryPoF) regions.push('Desert');
	if (filters.withMasteryIce) regions.push('Tundra');
	if (filters.withMasteryEoD) regions.push('Jade');
	if (filters.withMasterySofO) regions.push('Sky');
	if (filters.withMasteryJW) regions.push('Wild', 'Unknown');
	if (filters.withMasteryVoE) regions.push('Magic');
	return regions;
}

export function applySettings(filters: AchievFilterState, settings: AchievementSettings): void {
	(Object.keys(settings) as (keyof AchievementSettings)[]).forEach((key) => {
		if (settings[key] !== undefined && key in filters) {
			(filters as Record<string, unknown>)[key] = settings[key];
		}
	});
}
