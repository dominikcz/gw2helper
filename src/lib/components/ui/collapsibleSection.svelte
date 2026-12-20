<script lang="ts">
	import { grungeBorder } from '#lib/actions/grungeBorder';
	import { autotooltip } from '#lib/actions/autotooltip';
	import { fromAction } from 'svelte/attachments';

	interface Props {
		summary: string;
		open?: boolean;
		className?: string;
		tooltip?: boolean;
		stickyTooltip?: boolean;
		tooltipOptions?: unknown;
		summaryExtra?: import('svelte').Snippet;
		children?: import('svelte').Snippet;
	}

	let {
		summary,
		open = false,
		className = '',
		tooltip = false,
		stickyTooltip = false,
		tooltipOptions = undefined,
		summaryExtra,
		children,
	}: Props = $props();
</script>

<details
	class={[className, { autotooltip: tooltip, 'autotooltip-sticky': tooltip && stickyTooltip }]}
	{open}
	{@attach fromAction(grungeBorder)}
	{@attach fromAction(autotooltip, () => (tooltip ? tooltipOptions : undefined))}
>
	<summary>
		{summary}
		{#if summaryExtra}
			{@render summaryExtra()}
		{/if}
	</summary>
	{#if children}
		{@render children()}
	{/if}
</details>
