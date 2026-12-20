import { describe, expect, it } from 'vitest';
import { hasExpansionAccess } from './account-characters-guilds';

describe('hasExpansionAccess', () => {
	it('uses the account access value when available', () => {
		expect(hasExpansionAccess({ access: ['JanthirWilds'] }, 'JanthirWilds')).toBe(true);
	});

	it('detects Visions of Eternity from mastery points when the API access value is missing', () => {
		const account = { access: ['JanthirWilds'] };
		const masteryPoints = { totals: [{ region: 'Visions of Eternity' }] };

		expect(hasExpansionAccess(account, 'VisionsOfEternity', masteryPoints)).toBe(true);
	});

	it('does not apply the Visions fallback to other expansions', () => {
		const masteryPoints = { totals: [{ region: 'Visions of Eternity' }] };

		expect(hasExpansionAccess({ access: [] }, 'JanthirWilds', masteryPoints)).toBe(false);
	});
});
