# Caverite

A competitive multiplayer platformer whose movement and hazards follow Celeste-style rules on 16×16 tiles.

## Language

**Standable tile**:
A tile the player can stand on: ground, scaffolding, tree trunk, ice, crumble, or ground pipe.
_Avoid_: solid (ice and ground pipe are solid but crumble is not; spikes, signs, and tree leaves are neither)

**Tree leaves**:
Enterable canopy tiles the player occupies rather than colliding with.
_Avoid_: foliage (that's grass and vines), canopy, bushes

**In leaves**:
The player occupying tree-leaf tiles, with a crouch-sized hitbox and directional movement only.
_Avoid_: swimming, hiding, camouflage, climbing

**Spike orientation**:
Which way a spike's tips point: up, down, left, or right.
_Avoid_: rotation, flip

**Grass lean**:
How far a grass tuft's free (top) end is displaced sideways from rest, from full left through rest to full right. The rooted end stays put.
_Avoid_: sway, wind, influence, skew

**Decoration overlay**:
Mushrooms auto-placed in empty cells that touch a ground floor or wall, and stones only in empty cells that touch a ground floor, drawn in front of grass and vines.
_Avoid_: scatter, props, clutter, foliage

**Cave backdrop**:
Darkened autotiled ground and ice grown from ground, ice, crumble, and ground pipe, drawn behind the playable tiles.
_Avoid_: background, overlay, scenery, parallax layer

**Ground pipe**:
A full ground solid with a 6px metal pipe. Straights put the pipe on one edge (10px of ground beside it); outer corners put it on two adjacent edges; quarter corners put a 6×6 pipe in one corner, with the rest of the tile either ground or air.
_Avoid_: tube, conduit, half-tile, thin ground, inner corner

**Evening parallax**:
A camera-locked golden-hour sky the size of the player camera area, drawn behind the cave backdrop.
_Avoid_: background, skybox, wallpaper, scenery

**Overlay direction**:
Which way a mushroom grows from the ground it touches: up from a floor, or left or right from a wall. Stones only grow up from a floor.
_Avoid_: rotation, flip, orientation

**Spawn**:
A 16×32 rectangle on the entities layer marking the level start.
_Avoid_: spawn point, insert point

**Checkpoint**:
A 16×32 rectangle on the entities layer, distinct from spawn.
_Avoid_: insert point
