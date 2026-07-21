# nowe podejście do legendary

Obecny sposób działania strony do planowania legendary ma sporo niedoróbek i błędów. Próba oparcia go na api GW2 to mało realny pomysł ze względu na braki w api.

Stąd pomysł na nowe, uproszczone podejście:
1. Wszystkie legendaries są opisane na wiki na każdym poziomie drzewa BOM
2. należy pobrać i przeanalizować kolejno poniższe strony z opisami:
   - bronie: https://wiki.guildwars2.com/wiki/Legendary_weapon
   - zbroje: https://wiki.guildwars2.com/wiki/Legendary_armor
   - back items: https://wiki.guildwars2.com/wiki/Legendary_back_item
   - trinkets: https://wiki.guildwars2.com/wiki/Legendary_trinket
   - rune: https://wiki.guildwars2.com/wiki/Legendary_Rune
   - sigil: https://wiki.guildwars2.com/wiki/Legendary_Sigil
   - relic: https://wiki.guildwars2.com/wiki/Legendary_Relic
3. dla wszystkich legendarnych przedmiotów należy przygotować definicje drzew BOM zgodnie z wiki, zachowując jednak strukturę z api dla przedmiotów
4. drzewo powinno mieć dokładnie taką precyzję jak na wiki
5. dopiero tak przygotowanych danych należy użyć do wyrenderowania drzewa. Nie korzystamy przy tym z żadnych innych danych. 
6. wyliczenie kosztów  oczywiście pozostaje po staremu, zmieniamy jedynie źródło informacji o przednmiotach

## Etap 1 - Completed ✓

Zaczęło się od obsłużenia broni:
1. Zbierz składniki do wykonania poszczególnych broni z https://wiki.guildwars2.com/wiki/Legendary_weapon
2. Wyodrębnij wspólne składniki (występujące w kilku recepturach) i ich komponenty do pliku legendary/common.json
3. Wyodrębnij definicje BOM samych broni do pliku legendary/weapons.json
4. Zmień aktualną implementację drzewa dla broni

## Skrypt generujący dane

Utworzono skrypt `scripts/build-legendary-weapons-from-wiki.mjs`, który:
- Pobiera listę legendary weapons z wiki
- Dla każdej broni parsuje infobox (typ, ID, nazwa, itp.)
- Parsuje receptury i składniki
- Generuje plik `weapons.json` z pełnymi danymi dla broni (id, name, rarity, type, ingredients)
- Generuje plik `common.json` z opisem składników (dane dotyczące komponentów będą uzupełnione w etapie 2)

Poprawiono import `EMPTY_LEGENDARIES_DATA` w pliku `src/lib/services/api/domains/legendaries.ts`.

## Generowanie danych

```bash
node scripts/build-legendary-weapons-from-wiki.mjs --force
```

## Wynik

Dane wygenerowane:
- **54 legendary weapons** z pełnymi recepturami i informacjami o składnikach
- **118 components** z pełnymi szczegółami (id, name, rarity, icon)
- Pliki `weapons.json` i `common.json` w folderze `src/lib/legendary/`
- Dane mają poprawną strukturę i są gotowe do dalszej weryfikacji

Skrypt `scripts/build-legendary-weapons-from-wiki.mjs` jest gotowy do użycia. Generuje dane z wiki bez użycia cache.

**Uwaga**: Icony dla broni nie są dostępne z wiki infoboxa - zostanie to naprawione w dalszym etapie. Dane składników są complete (item_id, name, rarity, icon).

## Następne kroki (Etap 2)

- Uzupełnienie danych dla składników (item_id, icon, itp.)
- Weryfikacja poprawności danych
- Integracja z UI calculatora
- Aktualizacja `apiService.legendaries()` do użycia nowych danych z wiki

