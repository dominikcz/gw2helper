<script lang="ts">
	import { autotooltip } from '#lib/actions/autotooltip';
	import { dragHandleZone } from 'svelte-dnd-action';
	import type { DndZoneAttributes } from 'svelte-dnd-action';
	import { flip } from 'svelte/animate';
	import { fromAction } from 'svelte/attachments';
	import helperUtils from '#lib/utils/helper-utils';
	import Currency from './currency.svelte';
	import type { WalletCurrency } from '#lib/types/gw2-api';

	interface Props {
		items?: WalletCurrency[];
		onWalletReorder?: (payload: { order: number[] }) => void;
	}

	let { items = $bindable([]), onWalletReorder = () => {} }: Props = $props();

	const flipDurationMs = 200;

	function handleSort(e: CustomEvent<{ items: NonNullable<Props['items']> }>) {
		items = e.detail.items;
		const order = items.map((x: { id: number }) => x.id);
		onWalletReorder({
			order,
		});
	}

	const dndEvents: DndZoneAttributes<WalletCurrency> = {
		onconsider: handleSort,
		onfinalize: handleSort,
	};
</script>

<section class="wallet autotooltip" {@attach fromAction(autotooltip, () => undefined)} {@attach fromAction(dragHandleZone, () => ({ items, flipDurationMs }))} {...dndEvents}>
	{#each items as currency (currency.id)}
		<a href={helperUtils.wikiLink(currency.name)} target="_blank" class="autotooltip" animate:flip={{ duration: flipDurationMs }}>
			<Currency {currency} />
		</a>
	{/each}
</section>

<style lang="scss">
	.wallet {
		max-width: 37.5em;
		display: flex;
		flex-flow: column nowrap;
		gap: 0.2em;
		a {
			text-decoration: none;
		}
	}
</style>
