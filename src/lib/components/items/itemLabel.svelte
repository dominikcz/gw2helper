<script lang="ts">
	import { resolve } from '$app/paths';
	import Item from '#lib/components/items/item.svelte';

	interface Props {
		id?: number;
		name?: string;
		icon?: string;
		rarity?: string;
		count?: number;
		showCount?: boolean;
		countOnIcon?: boolean;
		showId?: boolean;
		iconSize?: string;
		href?: string;
		linkTitle?: string;
		linkCaption?: boolean;
		crossed?: boolean;
		showRarity?: boolean;
		class?: string;
	}

	let {
		id,
		name,
		icon,
		rarity,
		count = 0,
		showCount = false,
		countOnIcon = false,
		showId = false,
		iconSize = '3.75em',
		href,
		linkTitle,
		linkCaption = false,
		crossed = false,
		showRarity = true,
		class: className = ''
	}: Props = $props();

	const rarityClass = $derived(showRarity && rarity ? `rarity-${rarity.toLowerCase()}` : '');
	const label = $derived(name || (id != null ? `#${id}` : '?'));
	const resolvedHref = $derived(href ? (href.startsWith('http') ? href : resolve(href)) : undefined);
	const iconItem = $derived({ id: id ?? 0, name, icon, rarity, count: showCount && countOnIcon ? count : 0 });

	function formatCount(n: number): string {
		if (n < 2000) return String(n);
		return (Math.round(n / 100) / 10) + 'k';
	}
</script>

<span class={['item-label', className]}>
	<Item item={iconItem} href={resolvedHref} {iconSize} {showRarity} />
	{#if resolvedHref && linkCaption}
		<a class="caption-link" href={resolvedHref} target="_blank" rel="noopener noreferrer" title={linkTitle}>
			<span class={['caption', rarityClass, { crossed }]}>
				{#if showCount && count > 1 && !countOnIcon}{formatCount(count)}x {/if}{label}{#if showId && id != null} (id: {id}){/if}
			</span>
		</a>
	{:else}
		<span class={['caption', rarityClass, { crossed }]}>
			{#if showCount && count > 1 && !countOnIcon}{formatCount(count)}x {/if}{label}{#if showId && id != null} (id: {id}){/if}
		</span>
	{/if}
</span>

<style lang="scss">
	.item-label {
		display: inline-flex;
		align-items: center;
		gap: 0.45em;
		min-width: 0;
	}

	.caption-link {
		color: inherit;
		text-decoration: none;
		min-width: 0;
	}

	.caption-link:hover {
		text-decoration: underline;
	}

	.caption {
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.caption.crossed {
		text-decoration: line-through;
		text-decoration-thickness: 0.12em;
	}
</style>
