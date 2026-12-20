<script lang="ts">
	import Item from '#lib/components/items/item.svelte';
	import helperUtils from '#lib/utils/helper-utils';
	import Awaiter from '#lib/components/ui/awaiter.svelte';
	import { autotooltip } from '#lib/actions/autotooltip';
	import { itemTooltipRenderer } from './itemTooltipRenderer';
	import { t as _ } from '#lib/services/i18n';
	import { grungeBorder } from '#lib/actions/grungeBorder';
	import { fromAction } from 'svelte/attachments';
	import type { Snippet } from 'svelte';

	type ItemListEntry = {
		id: number;
		name?: string;
		icon?: string;
		description?: string;
		type?: string;
		subtype?: string;
		subdescr?: string;
		rarity?: string;
		count: number;
		locked?: boolean;
		flags?: string[];
	};

	interface Props {
		summary: string;
		items: Promise<ItemListEntry[]> | ItemListEntry[];
		filter?: string;
		useBorder?: boolean;
		additionalInfo?: string;
		filterFlags?: boolean;
		error?: string;
		noResults?: Snippet;
	}

	let {
		summary,
		items,
		filter = '',
		useBorder = true,
		additionalInfo = '',
		filterFlags = false,
		error = '',
		noResults,
	}: Props = $props();

	const fields_def = ['name', 'description', 'type', 'subtype', 'subdescr', 'rarity', 'count'];

	const tooltipOptions = {
		customRenderers: {
			'img.item': itemTooltipRenderer,
		},
	};

	function filterColletion(collection: ItemListEntry[], filter: string, filterFlags: boolean): ItemListEntry[] {
		const fields = [...fields_def];
		if (filterFlags) {
			fields.push('flags');
		}
		return helperUtils.filterCollection(collection, fields, filter, { nonZero: true, nonZeroField: 'count' }) as ItemListEntry[];
	}
</script>

<details class="searchable" open {@attach fromAction(grungeBorder, () => ({ grunge: useBorder }))}>
	<summary>{summary}</summary>
	<article>
		{#if error}
			<div class="items">
				<span class="no-results">{error}</span>
			</div>
		{:else}
		<Awaiter promise={items}>
			{#snippet children(result: ItemListEntry[])}
				<div class="items autotooltip autotooltip-sticky" {@attach fromAction(autotooltip, () => tooltipOptions)}>
					{#if additionalInfo}
						<span class="additional-info">{additionalInfo}</span>
					{/if}
					{#each filterColletion(result, filter, filterFlags) as item, index (`${item.id}-${index}`)}
						<Item {item} />
					{:else}
						{#if noResults}
							{@render noResults()}
						{:else}
							<span class="no-results">{$_('common.nothing_found')}</span>
						{/if}
					{/each}
				</div>
			{/snippet}
		</Awaiter>
		{/if}
	</article>
</details>

<style>
	.additional-info {
		width: 100%;
		margin-bottom: 1rem;
	}
</style>

