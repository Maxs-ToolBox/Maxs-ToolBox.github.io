# maxs-toolbox.github.io

Personal site of Max Monaghan: a first-person walk through a 3D data hall, where each screen is a chapter of my work.

- `index.html` — the 3D hall (three.js, vendored in `vendor/`, no build step)
- `classic.html` — the same content as a normal scrolling page
- `js/content.js` — all the text, in one place
- `assets/Max_Monaghan_CV.pdf` — downloadable CV

Inspired by the game Viewfinder: every polaroid in the hall is a live window into another world. Pick one up, hold it up and place it: the photo's view is cut into the world you are standing in, with every triangle, line and point sliced exactly along the edges of the frame (`js/slice.js`), and you can walk out into it. Or step into the photo to go there.

Controls: click to capture the mouse, move to look, WASD to walk, Shift to run, Space to jump. Click a photo to pick it up, then click again to place its world into the one you are in, or press E to step into it; Q puts it back and Z undoes the last placed photo. In a world, R holds up a photo of the hall to take you back. Click a screen to open the project on GitHub. On phones: drag to look, tap to act, on-screen buttons to walk, jump and go back.

The visuals on the screens are built from real results: each dot in the Titans spiral is one of the 8,746 compiler functions from my MSc dissertation, coloured by whether a formal verifier proved it correct.
