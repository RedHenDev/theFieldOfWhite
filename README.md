# The Field of White

A browser-based 3D snowscape prototype built with Three.js and cannon-es.

## Run locally

```sh
npm install
npm run dev
```

Open the URL printed by Vite. Enter a three-emoji seed or use the suggested random seed, then launch the world.

## Deploy to GitHub Pages

In the repository's Settings > Pages, set the source to GitHub Actions. Push to `main` or run the Deploy to GitHub Pages workflow manually; it builds the app and publishes `dist/`.

## Controls

- Drag empty snow or use WASD or arrow keys to pan; right-drag to orbit.
- Click a penguin to see its name; click empty snow to deselect it. Names are determined by the world seed and remain the same when revisiting a colony or reopening that world.
- Scroll or pinch to zoom while developing the viewing distance.
- Move the mouse over an ice block to push it across the terrain.
- Push the base of a stack to move it, or touch an upper block to send it and the blocks above it falling.
- Ice blocks slide downhill and periodically spawn beside the glacier.
- Penguins form persistent colonies, build walls, pyramids and bridges, dive for bright-colored fish, and grow colony piles. Ducks can raid piles and shove nearby blocks across the ground, bringing structures apart.
- Hover over or focus the penguin radio for playback, track navigation and volume controls.

The terrain and colonies are procedurally generated from the entered seed.

## World exploration

Use the map button beside the seed badge to open the field atlas. Moving through the world reveals terrain contours and irregular named regions; select a region to rename it. Drag the map or use its zoom and location controls to navigate. A jingle and colorful sparkles mark each new region. New regions add field notes to the journal, with a new clue every three discoveries. A mysterious location becomes visible after further exploration.

Exploration, region names, discoveries and the ending are saved in browser storage separately for each seed. The secret blueprint can be loaded from the editor's Discoveries collection and saved for colonies to build.

## Blueprint editor

Click the blocks button beside the seed badge while playing to open the blueprint editor over the world without interrupting it (Esc or "Back to the world" closes it, and unsaved edits are kept until the page reloads). Use it to design your own ice-block structure on a 9 x 9 grid, up to 6 layers high and 40 blocks. Blocks must touch face to face and at least one must sit on the ground. Saved blueprints live in your browser's local storage.

Browse the portfolio to load built-in structures or your saved designs into the editor. Built-in designs include penguin lore. Use New build to start a fresh design.

Every colony builds each saved blueprint once, after the structure it is currently working on, and then returns to the built-in designs. Re-saving a blueprint makes colonies build the new version.

Run the exploration regression checks with `npm test`.

## Cool worlds...

🥶🧤🪩 - nice sheltered colonies at start.

## Future Ideas

0 Ice pools sometimes interrupt terrain or look too thin/arificial. Solution might be to thicken the edge 'stones' and perhaps the water an extruded prism? DONE

0 Brief note for all default, non-user made build designs in the editor about the penguins' use for each. Oh, they should have a penguin lore -- almost always to do with magic. One of the builds humorously ordinary. DONE

0 radio skip, back etc buttons/controls. ONly appear after hovering over radio icon. Also need to redesign penguin radio icon. DONE

0 Ducks should make their way to the user's location. Perhaps some teleporting allowed to accomplish this? DONE

0 Christmas element?

0 Both penguin colonies and regions need to be more sparse and rarer to discover (also regions not sqaure shaped; so, only issue will be to not overlap them). Minimap should, therefore, look like a topographical style map -- rather beautiful and technical, inviting further exploration. The narrative should not reveal ducks' secret provenance so quickly. Perhaps a new key element of the secret revealed every 3 new regions discovered. Otherwise, field notes observant of both penguin and duck behaviours, but not including narrative revelation. Oh, plenty of (humours) details about penguin frustration with the newcomers, of course. DONE

0 Jingle when new region discovered. DONE

0 UI overhaul. Featuring little ducks and penguins. DONE

0 smoothe camera (now that clipping guard working) DONE

0 if click penguin, frame it and show its seed-persistent name. DONE

0 if we wander far, do we still periodically encounter ducks?

0 Easter egg ideas: star wars characters, han and luke and a bantha? anyway, apt to opening of empire strikes back
0 + superman and his Fortress of Tranquility!

0 Key idea: user can create own blueprints for new ice-block structures. All colonies will aim to make this. If compete, them move on to make various of the other builds as already established. This will need a dedicated editor page. DONE

0 Still can't hear honks and quacks.DONE

0 refine penguin dive into pools. Small hop, then forward dive with rotation matching facing direction; swim upward with a little hop and shake on return. DONE

0 Let's try fish sprites 2x larger.DONE

0 named terrain regions and region-aware colony discovery. Map page?

0 penguins can slip down slopes (not ducks?)
BUG (can't see this behaviour)

0 fishing and collecting fish needs to be more visible. DONE

0 baby penguins chasing each other playfully
DONE99 - 

0 ducks more obviously destructive: flinging around ice-blocks; fish theft: quickly running in and grabbing loads of fish from a pile once sufficiently large, dashing away with swag. Penguins should try to pursue, but ducks able to get away with their burst of speed that the penguins lack (plus no mechanic for penguins to steal back fish). DONE

0 terrain co-ordinate system. Perhaps using names of areas procedurally, rather than just numbers.

0 Ducks should always knock towers over when encountered. Mechanic should be this: when contact with tower made, a sequence set in motion: starting with top block, all blocks topple off.DONE

0 Jolty camera at start if we begin to pan.
DONE

0 issue with tower physics -- toppling and 'insta spring' via user interactions.DONE

0 Rethink user interaction with towers: if touch a stacked (i.e. non-ground-level) block, then it and the above blocks given force in X or Z dimension, enough so as to clear tower x,z co-ordinate, then, fall to ground with physics gravity or simulated gravity if simpler to avoid erratic forces. if user touches ground block in a stack, then the tower itself stays stable, but whole tower can be slid around as usual.
DONE99

0 Think deeper about the kinds of structures penguins could be making. Walls, cross beams (allow this via kinematic logic) and approximate pyramids.DONE99

0 'Glacier eggs' transparent and larger, and always sitting in a cracked-edge ice pools with lovely glowing aqua-blue icy-water. DONE

0 Pools of aqua-blue icy-water that penguins jump into (disappearing) and reappearing a little later. Perhaps to get fish. Then returning fish to a pile for colony to share and slowly deplete. Of course, this will be a target for those pesky ducks. DONE

0 different sizes of penguins. DONE

