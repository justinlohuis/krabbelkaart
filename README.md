# Krabbelkaart

Een getekende kaart-app voor je telefoon (PWA). Kaartdata van OpenStreetMap via OpenFreeMap, zoeken via Photon, routes via routing.openstreetmap.de (OSRM) en uitleg van Wikipedia.

Live: https://krabbelkaart.netlify.app — open op je iPhone in Safari en kies *Deel → Zet op beginscherm*.

Netlify publiceert automatisch elke push naar `main` (repo gekoppeld in Netlify).

- `public/style.js` – de getekende kaartstijl en patronen (boompjes, golfjes)
- `public/app.js` – zoeken, plekken, routes en navigatie
- `public/fonts/` – Patrick Hand als kaartlettertype (SIL OFL)
- `netlify/functions/ov.mjs` – treinadvies via de NS API (zet `NS_API_KEY` in Netlify)
