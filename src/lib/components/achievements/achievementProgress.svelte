<script lang="ts">
	import { asset } from '$app/paths';
	import helperUtils from '#lib/utils/helper-utils';
	import { t as _ } from '#lib/services/i18n';
	import type { AchievementBit, CachedEntity } from '#lib/types/achievements';
	interface Props {
		type: string;
		bits?: AchievementBit[];
		bitsDone?: number[];
		done?: boolean;
		detailed?: boolean;
		itemsCache?: (id: number) => CachedEntity;
		minisCache?: (id: number) => CachedEntity;
		skinsCache?: (id: number) => CachedEntity;
	}
	let {
		type,
		bits = [],
		bitsDone = [],
		done = false,
		detailed = false,
		itemsCache = (_id: number) => ({}),
		minisCache = (_id: number) => ({}),
		skinsCache = (_id: number) => ({})
	}: Props = $props();

	function isBitDoneByIndexOrId(idx: number, bit: AchievementBit) {
		// API payloads for bits_done may be index-based or id-based depending on achievement type/source.
		return bitsDone.includes(idx) || (bit?.id != null && bitsDone.includes(bit.id));
	}

	function resolveBitEntity(bit: AchievementBit): CachedEntity | null {
		if (bit?.id == null) return null;
		if (bit?.type === 'Item') return itemsCache(bit.id);
		if (bit?.type === 'Minipet') return minisCache(bit.id);
		if (bit?.type === 'Skin') return skinsCache(bit.id);
		return null;
	}

</script>

{#snippet progressText(bits: AchievementBit[], bitsDone: number[])}
	<ol>
		{#each bits as item, idx (`text-${item.id ?? idx}-${idx}`)}
			<li class={{ done: isBitDoneByIndexOrId(idx, item) }}>{item.text}</li>
		{/each}
	</ol>
{/snippet}

{#snippet progressItemSet(bits: AchievementBit[], bitsDone: number[])}
	<div class="items condensed autotooltip autotooltip-sticky">
		{#each bits as x, idx (`set-${x.id ?? idx}-${idx}`)}
			{#if resolveBitEntity(x)?.icon}
				<a href={helperUtils.wikiLink(resolveBitEntity(x)?.name || '')} target="_blank" rel="noopener noreferrer" class="wiki-link">
					<img alt={resolveBitEntity(x)?.name} src={resolveBitEntity(x)?.icon} class={{ done: isBitDoneByIndexOrId(idx, x) }} />
				</a>
			{:else}
				<img src={asset('assets/Talk_question_mark_option.png')} alt="item id {x.id} not found" />
			{/if}
		{/each}
	</div>
{/snippet}

{#snippet progressItemSetDetailed(bits: AchievementBit[], bitsDone: number[])}
	<ul class="item-set-detailed">
		{#each bits as x, idx (`details-${x.id ?? idx}-${idx}`)}
			<li class={{ done: isBitDoneByIndexOrId(idx, x) }}>
				{#if resolveBitEntity(x)?.icon}
					<img alt={resolveBitEntity(x)?.name} src={resolveBitEntity(x)?.icon} class={{ done: isBitDoneByIndexOrId(idx, x) }} />
				{/if}
				<a href={helperUtils.wikiLink(resolveBitEntity(x)?.name || x.text || '')} target="_blank" rel="noopener noreferrer" class="wiki-link-text">
					{resolveBitEntity(x)?.name || x.text || $_('achievements.unknown_item')}
				</a>
			</li>
		{/each}
	</ul>
{/snippet}

{#if type == 'Default'}
	{@render progressText(bits, bitsDone)}
{:else if type == 'ItemSet'}
	{#if detailed}
		{@render progressItemSetDetailed(bits, bitsDone)}
	{:else}
		{@render progressItemSet(bits, bitsDone)}
	{/if}
{/if}

<style lang="scss">
	img {
		filter: grayscale(100%) opacity(50%);
		max-width: 64px;
		max-height: 64px;
		width: 64px;
		height: 64px;
		object-fit: contain;

		&.done {
			filter: none;
		}
	}

	li {
		font-size: inherit;
		&.done {
			text-decoration: line-through;
			color: var(--gw2helper-not-important);
		}
	}

	.item-set-detailed {
		list-style: none;
		padding: 0;
		margin: 0;
		display: flex;
		flex-flow: column nowrap;
		gap: 0.5em;

		li {
			display: flex;
			align-items: center;
			gap: 0.5em;
		}

		img {
			width: 64px;
			height: 64px;
		}
	}

	.wiki-link,
	.wiki-link-text {
		display: inline-block;
		background: transparent;
		padding: 0;
		cursor: pointer;
		text-align: left;
		color: inherit;
		text-decoration: none;
	}
</style>
