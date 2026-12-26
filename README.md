# GymHabit: strona i wersja przykładowa

**[Otwórz stronę GymHabit](https://imicadio.github.io/gymhabit-landing/)** | [Przeklikaj wersję przykładową](https://imicadio.github.io/gymhabit-landing/demo/)

Statyczna strona bez etapu budowania. Pliki z gałęzi `main` publikuje GitHub Pages.

- `index.html`, `style.css`, `scene.js`: strona i scena 3D
- `v2/`: druga wersja strony, <https://imicadio.github.io/gymhabit-landing/v2/>. Adresy sklepów wpisuje się na górze `v2/page.js`, `v2/three.js` to osobna paczka three.js 0.188.0
- `demo/`: przykładowa PWA ze zmyślonymi danymi, zapis w `localStorage`
- `vendor/three.js`: potrzebna część three.js 0.188.0 (MIT), złożona przez esbuild
- `fonts/`: Gabarito i Figtree (SIL OFL 1.1); `demo/icons.svg`: Material Symbols (Apache 2.0)

Podgląd: `python3 -m http.server` w tym folderze. Test liczenia: `node demo/test.mjs`, reguła ciężaru w v2: `node v2/test.mjs`.
