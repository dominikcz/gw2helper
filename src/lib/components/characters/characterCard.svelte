<script lang="ts">
	import { asset } from '$app/paths';
	import helperUtils from '#lib/utils/helper-utils';
	import { t as _ } from '#lib/services/i18n';
	import { grungeBorder } from '#lib/actions/grungeBorder';
	import { fromAction } from 'svelte/attachments';
	import type { ApiCharacterDto } from '#lib/types/gw2-api';

	interface Props {
		char: ApiCharacterDto;
	}

	let { char }: Props = $props();

	const days = $derived(helperUtils.tillBirthday(char.created || new Date().toISOString()));
	const gender = $derived((char.gender || '').toLowerCase());
	const crafting = $derived((char.crafting || []).filter((x): x is NonNullable<typeof x> => x != null));

	function professionIcon(name: string) {
		return asset(`assets/professions/${name}_icon.png`);
	}

	function craftIcon(name: string) {
		return asset(`assets/craft/map_crafting_${name.toLowerCase()}.png`);
	}

	function iconScale(createdAt: string) {
		return Math.round(28 + ((365 - helperUtils.tillBirthday(createdAt)) / 365) * 100) + 'px';
	}

	function deathsPerHour() {
		const age = Number(char.age || 0);
		const deaths = Number(char.deaths || 0);
		return (age > 3600 ? deaths / helperUtils.hoursPlayed(age) : deaths).toFixed(2);
	}
</script>

<details {@attach fromAction(grungeBorder)} open>
	<summary>{char.name}</summary>
	<article class="character">
		<section>
			<div class="sect-prof">
				<span>{char.profession || '-'}</span>
				<img src={professionIcon(char.profession || 'Warrior')} alt={char.profession || 'Unknown profession'} />
				<span>lvl. {char.level || 0}</span>
			</div>
			<div class="sect-info">
				<div class="info">{char.gender || '-'} {char.race || '-'}</div>
				{#if char.crafting}
					<ul class="info icons">
						{#each crafting as craft (craft.discipline)}
							<li><img src={craftIcon(craft.discipline || 'unknown')} alt="craft.discipline" />{craft.discipline || '-'}: {craft.rating}</li>
						{:else}
							<li class="no-results">{$_('characters.no_crafting_professions')}</li>
						{/each}
					</ul>
				{/if}
				<div class="info">{$_('characters.hours_played')}</div>
				<div class="counter">{helperUtils.hoursPlayed(Number(char.age || 0))}</div>
			</div>
		</section>
		<section>
			<div class="sect-prof">
				<img src={asset('assets/Present_quaggan_icon.png')} alt="present" style:width={iconScale(char.created || new Date().toISOString())} />
			</div>
			<div class="sect-info">
				<div class="counter">{$_('characters.years', { age: helperUtils.age(char.created || new Date().toISOString()) })}</div>
				<div class="info">{$_('characters.next_birthday_in')}</div>
				<div class="counter">{days} <span class="info">{$_('characters.days', { days })}</span></div>
			</div>
		</section>
		<section>
			<div class="sect-prof">
				<img src={asset('assets/Grave_Finisher.png')} alt="gravestone" />
			</div>
			<div class="sect-info">
				<div class="info">{$_('characters.died', { gender })}</div>
				<div class="counter">{char.deaths || 0} <span class="info">{$_('characters.times', { times: char.deaths || 0 })}</span></div>
				<div class="info">({deathsPerHour()}/h)</div>
			</div>
		</section>
	</article>
</details>

<style lang="scss">
	.character {
		display: flex;
		margin: 0;
		padding: 0.625em;
		width: 100%;
		gap: 1em;
		padding-bottom: 1em;

		flex-flow: column nowrap;
		justify-content: space-between;
		align-items: center;
		background-color: var(--gw2helper-module);
		color: var(--gw2helper-module-text);
		height: fit-content;

		.sect-prof {
			display: flex;
			width: 128px;
			flex-flow: column nowrap;
			justify-content: center;
			align-items: center;
			min-height: 128px;
			span {
				font-weight: bold;
				text-align: center;
			}
		}

		.sect-info {
			display: flex;
			flex-flow: column nowrap;
			align-items: flex-start;
			justify-content: center;
			min-width: 10em;
			ul {
				margin: 0.2em 0;
			}
		}

		.counter {
			padding: 0 0 0.5em 0;
			font-size: x-large;
			font-weight: bold;
		}
		.info {
			font-size: 1em;
			font-weight: normal;
		}
	}

	section {
		margin: 0;
		padding: 0;
		display: flex;
		flex-flow: row nowrap;
		column-gap: 0.5em;
		max-height: 13.75em;
		min-width: 20em;
		align-items: flex-start;
		justify-content: flex-start;
		align-content: flex-start;
		row-gap: 0.6em;

		ul {
			margin: 1em 0;
			list-style-type: none;
			list-style-position: inside;
			padding: 0;
			&.icons {
				img {
					width: 2em;
					vertical-align: middle;
					margin: 0.125em 0.3125em 0.125em 0;
				}
			}
		}
	}

	@media (min-width: 700px) {
		.character {
			flex-flow: row wrap;
			align-items: center;
			justify-content: space-evenly;

			section {
				flex-flow: column wrap;
			}
		}
	}
</style>
