# Pesca Badia

**App web gratuita y de código abierto para la pesca recreativa desde costa en Mallorca:** mapa de zonas y reservas marinas, previsión de viento y mar, guía de especies, normas y diario de capturas. Es instalable en el móvil como PWA y no requiere cuenta.

**Abrir la app:** https://alexvip130.github.io/pesca-badia/

Para instalarla, ábrela en el móvil y elige «Añadir a pantalla de inicio». El diario de capturas se guarda solo en tu dispositivo.

> **In English:** Pesca Badia is a free, open-source, installable web app for shore fishing in Mallorca, Spain. It brings together fishing spots, marine reserves and prohibited areas, weather and sea forecasts, species information, minimum sizes, local regulations and a private catch diary — information that is otherwise scattered across official documents, maps and local knowledge. It is maintained by a solo developer for local anglers, especially beginners who need to know where fishing is legal and suitable before going to the coast.

## Qué incluye

- **Mapa de zonas de toda Mallorca**, con buscador y filtros, reservas marinas y zonas donde la pesca está prohibida claramente diferenciadas. Las zonas prohibidas, sin datos de pesca, con normas sin contrastar o junto a un puerto nunca se recomiendan.
- **Previsión de viento y mar** para planificar la salida.
- **Guía de especies** con tallas mínimas y datos útiles para identificar capturas.
- **Normas resumidas** con enlace a la fuente oficial y fecha de revisión.
- **Diario de capturas privado**, guardado únicamente en el dispositivo del usuario.
- **PWA instalable**, pensada para usarse en el móvil, también en la costa.

## Por qué existe

La información necesaria para pescar desde costa en Baleares está repartida entre boletines oficiales, mapas institucionales, webs locales y conocimiento de pescadores. Pesca Badia la reúne en un solo sitio, en lenguaje claro, para que cualquier persona —sobre todo quien empieza— pueda elegir una zona legal y adecuada, evitar áreas protegidas y entender las tallas mínimas y normas básicas antes de salir.

## Estado del proyecto

Proyecto joven, mantenido activamente por una sola persona. Las prioridades actuales son:

- Verificar zonas, coordenadas, accesos y normativa con fuentes contrastables.
- Separar sin ambigüedad las zonas prohibidas o sin verificar de las recomendables.
- Mejorar la accesibilidad y la experiencia en móvil.
- Contrastar con pescadores locales las zonas que todavía no tienen datos de pesca.
- Documentar mejor el proyecto para facilitar contribuciones de pescadores y desarrolladores locales.

## Ejecutar en local

Es una web estática (HTML, CSS y JavaScript, sin paso de compilación). Clona el repo y sirve la carpeta con cualquier servidor estático, por ejemplo:

```bash
git clone https://github.com/alexvip130/pesca-badia.git
cd pesca-badia
python3 -m http.server 8000
```

Después abre http://localhost:8000 en el navegador.

## Contribuir

Las correcciones de zonas, normativa y especies son especialmente bienvenidas, siempre con fuente verificable. Lee [CONTRIBUTING.md](CONTRIBUTING.md) antes de abrir un issue o un pull request.

## Aviso

Las normas están resumidas con enlace a su fuente oficial y fecha de revisión. **Si hay diferencias, manda la norma oficial y la señalización del lugar.** La información de pesca de cada zona procede de pescadores y webs citadas y no está comprobada sobre el terreno. La previsión del tiempo procede de modelos y puede fallar: mira siempre el mar antes de ponerte en la roca.

## Datos y créditos

- Mapa: © colaboradores de [OpenStreetMap](https://www.openstreetmap.org/copyright). Ortofoto PNOA © [IGN](https://www.ign.es).
- Reservas marinas y praderas de posidonia: Govern de les Illes Balears ([IDEIB](https://ideib.caib.es)).
- Profundidad: [EMODnet Bathymetry](https://emodnet.ec.europa.eu/en/bathymetry).
- Previsión: [Open-Meteo.com](https://open-meteo.com/) (CC BY 4.0).
- Relaciones talla-peso: [FishBase](https://www.fishbase.se).
- Fotos de especies: [Wikimedia Commons](https://commons.wikimedia.org). El autor y la licencia de cada foto aparecen en su ficha.
- Normativa: BOIB, BOE, Govern de les Illes Balears y Autoridad Portuaria de Baleares (enlaces en cada punto).

Revisión de datos: 24/12/2026.

## Licencia

El código de este proyecto se publica bajo la [licencia MIT](LICENSE). Los datos, mapas, fotos y demás materiales de terceros mantienen las licencias de sus respectivas fuentes, indicadas arriba y en cada ficha.
