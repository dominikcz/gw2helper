<script lang="ts" generics="T">
	import Spinner from '#lib/components/branding/gw2spinner.svelte';
	import { invalidateAll } from '$app/navigation';
	import InfoBlock from '#lib/components/infoBlock/infoBlock.svelte';
	import { t as _ } from '#lib/services/i18n';

	interface Props {
		promise: Promise<T> | T;
		children?: import('svelte').Snippet<[T]>;
	}

	let { promise, children }: Props = $props();

	function getErrorCaption(error: unknown): string {
		const errorName = (error as { name?: unknown })?.name;
		return errorName == 'ScopeError' ? $_('layout.token_error') : $_('layout.network_error');
	}
</script>

{#await promise}
	<Spinner />
{:then result}
	{@render children?.(result)}
{:catch error}
	<InfoBlock caption={getErrorCaption(error)} kind="error">
		{error.message}
		{#if error.name !== "ScopeError"}
		<p style="text-align: right;"><button onclick={() => invalidateAll()}>{$_("layout.retry")}</button></p>
		{/if}
	</InfoBlock>
{/await}
