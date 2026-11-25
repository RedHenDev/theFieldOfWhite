# The Field of White

A browser-based 3D snowscape prototype built with Three.js and cannon-es.

## Run locally

```sh
npm install
npm run dev
```

Open the URL printed by Vite. Enter a three-emoji seed or use the suggested random seed, then launch the world.

## Controls

- Drag empty snow to orbit the camera.
- Scroll or pinch to zoom while developing the viewing distance.
- Move the mouse over an ice block to push it across the terrain.
- Ice blocks slide downhill and periodically spawn beside the glacier.
- Penguins form persistent colonies, travel in groups, and push ice blocks into simple arrangements.

This prototype uses emoji sprites for penguins and ducks; the terrain is procedurally generated from the entered seed.

## Future Ideas

0 use arrow keys in addition to wsad

0 broader penguin behaviour, migration, seasonal activity, and social encounters

0 named terrain regions and region-aware colony discovery. Map page?

0 terrain co-ordinate system. Perhaps using names of areas procedurally, rather than just numbers.

0 issue with tower physics -- toppling and 'insta spring' via user interactions.