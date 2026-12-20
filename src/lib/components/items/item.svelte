<script lang="ts">
	import { asset } from '$app/paths';
	import helperUtils from '#lib/utils/helper-utils';
	import { getQueryStringFlag } from '#lib/utils';
	import type { ItemBaseData } from '#lib/types/items';
	interface Props {
		item: ItemBaseData;
		/** Override the icon link. undefined = auto wiki link, null/'' = no link */
		href?: string | null;
		/** Override icon size, applied as CSS --item-size variable */
		iconSize?: string;
		/** Whether to render the rarity-coloured outline. Default true */
		showRarity?: boolean;
	}

	let { item, href = undefined, iconSize = undefined, showRarity = true }: Props = $props();
	const showApiLinks = getQueryStringFlag('show-api-links');

	const linkHref = $derived(
		href === null || href === '' ? null :
		href !== undefined ? href :
		item.name ? helperUtils.wikiLink(item.name) : null
	);

	function rarityClass() {
		if (!showRarity) return 'rarity no-rarity';
		return item.rarity ? `rarity rarity-${item.rarity.toLowerCase()}` : 'rarity';
	}

	function formatCount(n: number): string {
		if (n < 2000) return String(n);
		return (Math.round(n / 100) / 10) + 'k';
	}
</script>

<figure class={rarityClass()} style={iconSize ? `--item-size: ${iconSize}` : undefined}>
	{#if item.name}
		<span data-autotooltip-renderer="img.item" data-autotooltip-id={item.id} data-autotooltip-params={JSON.stringify({ count: item.count ?? 0 })}>
			{#if linkHref}
				<a href={linkHref} target="_blank">
					{#if item.icon}
						<img alt={item.name} src={item.icon} class={{ locked: item.locked }} loading="lazy" decoding="async" fetchpriority="low" />
					{:else}
						<span class="icon-placeholder"></span>
					{/if}
				</a>
			{:else if item.icon}
				<img alt={item.name} src={item.icon} class={['no-link', { locked: item.locked }]} loading="lazy" decoding="async" fetchpriority="low" />
			{:else}
				<span class="icon-placeholder"></span>
			{/if}
		</span>
		{#if showApiLinks}<figcaption class="api-link"><a href={helperUtils.apiItemLink(item.id)} target="_blank">api</a></figcaption>{/if}
	{:else if showApiLinks}
		<a href={helperUtils.apiItemLink(item.id)} target="_blank">
			<img alt="invalid id: {item.id}" src={asset('assets/Talk_question_mark_option.png')} />
		</a>
		<figcaption class="api-link"><a href={helperUtils.apiItemLink(item.id)} target="_blank">api</a></figcaption>
	{:else}
		<img alt="invalid id: {item.id}" src={asset('assets/Talk_question_mark_option.png')} class="no-link" />
		<figcaption class="id-label">id: {item.id}</figcaption>
	{/if}
	{#if (item.count ?? 0) > 1}<figcaption>{formatCount(item.count ?? 0)}</figcaption>{/if}
</figure>

<style lang="scss">
	figure {
		width: var(--item-size, 3.75em);
		height: var(--item-size, 3.75em);
		outline-width: 0.1875em;
		outline-style: solid;
		&.no-rarity {
			outline-color: #000;
		}
		position: relative;
		margin: 0;
		padding: 0;
		img, .icon-placeholder {
			width: var(--item-size, 3.75em);
			height: var(--item-size, 3.75em);
		}
		img {
			cursor: pointer;
			&.locked {
				filter: grayscale(100%) opacity(50%);
			}
			&.no-link {
				cursor: default;
			}
		}
		.icon-placeholder {
			display: block;
			background: rgba(255, 255, 255, 0.15);
		}
		figcaption {
			position: absolute;
			top: 0;
			right: 0;
			color: #fff;
			background: rgba(0, 0, 0, 0.5);
			font-size: 80%;
			padding: 0 0.2em;
			&.api-link {
				left: 0;
				right: auto;
				a {
					color: #adf;
					text-decoration: none;
				}
			}
		}
	}
</style>
