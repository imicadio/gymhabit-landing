# GymHabit: strona i wersja przykładowa

**[Otwórz stronę GymHabit](https://imicadio.github.io/gymhabit-landing/)** | [Przeklikaj wersję przykładową](https://imicadio.github.io/gymhabit-landing/demo/)

Statyczna strona bez etapu budowania. Pliki z gałęzi `main` publikuje GitHub Pages.

- `index.html`, `style.css`, `page.js`, `scene.js`: strona i scena 3D. Adresy sklepów wpisuje się na górze `page.js`
- `hint.js`: reguła ciężaru, ta sama co w aplikacji
- `v2/`: przekierowanie ze starego adresu
- `demo/`: przykładowa PWA ze zmyślonymi danymi, zapis w `localStorage`
- `three.js`: potrzebna część three.js 0.188.0 (MIT), złożona przez esbuild
- `fonts/`: Gabarito i Figtree (SIL OFL 1.1); `demo/icons.svg`: Material Symbols (Apache 2.0)

Podgląd: `python3 -m http.server` w tym folderze. Test liczenia: `node demo/test.mjs`, reguły ciężaru: `node test.mjs`.
