# The Field of White

A browser-based 3D snowscape prototype built with Three.js and cannon-es.

## Run locally

```sh
npm install
npm run dev
```

Open the URL printed by Vite. Enter a three-emoji seed or use the suggested random seed, then launch the world.

## Controls

- Drag empty snow or use WASD or arrow keys to pan; right-drag to orbit.
- Scroll or pinch to zoom while developing the viewing distance.
- Move the mouse over an ice block to push it across the terrain.
- Push the base of a stack to move it, or touch an upper block to send it and the blocks above it falling.
- Ice blocks slide downhill and periodically spawn beside the glacier.
- Penguins form persistent colonies, build walls, pyramids and bridges, dive for bright-colored fish, and grow colony piles. Ducks can raid piles and fling builds apart.

The terrain and colonies are procedurally generated from the entered seed.

## Cool worlds...

🥶🧤🪩 - nice sheltered colonies at start.

## Future Ideas

0 smoothe camera (now that clipping guard working)

0 if click penguin, then framed by thin purle line. Its name in little tag above -- light purple background with clear black test. First, I need to come up with a random naming system -- so that we combine simple elements that produce amusing little binomial names, e.g. 'Edward Smartly', 'Brin Winkles'. Relative to this, a performant datasystem that records names for this session, so that if user returns to certain areas, then same names found. Indeed, if playing again after browser closes, same seed to result in same names for penguins -- giving sense of world and penguin persistence.

0 if we wander far, do we still periodically encounter ducks?

0 Easter egg ideas: star wars characters, han and luke and a bantha? anyway, apt to opening of empire strikes back
+ superman and his Fortress of Tranquility!

0 Key idea: user can create own blueprints for new ice-block structures. All colonies will aim to make this. If compete, them move on to make various of the other builds as already established. This will need a dedicated editor page.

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

