# Geography World — front

Globo 3D interativo para explorar o planeta: espécies, vegetação e tipos de
clima, com dados científicos verificáveis. React 19 + Vite + MapLibre GL.

## Camadas

| Camada | O que mostra | Fonte |
|---|---|---|
| Animais | espécies e sua distribuição real de ocorrências | GBIF, Wikipédia, IUCN |
| Indústrias | fábricas, usinas e áreas de uso industrial | OpenStreetMap (Overpass) |
| Áreas protegidas | unidades de conservação, reservas, parques | OpenStreetMap (Overpass) |
| Vegetação | ecorregiões e o bioma de cada uma | RESOLVE 2017 (CC BY 4.0) |
| Tipos de clima | equatorial, semiárido, subtropical… | Köppen-Geiger, Beck et al. 2023 (CC BY 4.0) |
| Tempo agora | temperatura, umidade e vento no ponto clicado | Open-Meteo |
| População | países pelo total de habitantes e cidades pelo tamanho | Banco Mundial e Natural Earth |
| Placas tectônicas | onde as placas se encontram, e se colidem, se afastam ou deslizam | Modelo PB2002, Bird 2003 (ODC-BY) |

O globo usa **MapLibre GL** com tiles do **OpenFreeMap** — sem chave de API e
sem cobrança por carregamento.

## Rodando

```bash
pnpm install
pnpm dev      # http://localhost:5173
```

> **Este front não funciona sozinho.** Todas as camadas vêm da API do projeto,
> que serve as espécies, consulta o OpenStreetMap e as ecorregiões, e desenha
> os tiles do mapa de climas. Sem ela o globo abre, mas vazio.

Por padrão o front procura a API em `http://localhost:3333/api`. Para apontar
para outro endereço, copie `.env.example` para `.env` e ajuste `VITE_API_URL`.

## Estrutura

```
src/
  components/   painéis, legendas, busca e ficha da espécie
  map/          criação do globo, camadas e o hook useGlobe
  lib/          cliente da API e utilidades
```

O `useGlobe` concentra o estado do mapa: qual camada está ativa, o que cada uma
busca e como responde ao clique. As camadas do OpenStreetMap chegam em lotes
por SSE — o mapa vai se preenchendo em vez de esperar a consulta inteira, que
leva de 7 a 60 segundos.

## Créditos dos dados

- Ecorregiões: Dinerstein et al. (2017), *An Ecoregion-Based Approach to
  Protecting Half the Terrestrial Realm*, BioScience 67:534 — CC BY 4.0
- Tipos de clima: Beck et al. (2023), *High-resolution (1 km) Köppen-Geiger
  maps for 1901–2099*, Scientific Data — CC BY 4.0
  ([doi](https://doi.org/10.1038/s41597-023-02549-6))
- Placas tectônicas: Bird (2003), *An updated digital model of plate
  boundaries*, G³ 4(3) — modelo PB2002, ODC-BY 1.0
- População: Banco Mundial (indicador SP.POP.TOTL) — CC BY 4.0; geometria do
  Natural Earth — domínio público
- Mapa base: © OpenMapTiles © OpenStreetMap contributors
- Ocorrências: GBIF · Conservação: IUCN Red List · Textos: Wikipédia
