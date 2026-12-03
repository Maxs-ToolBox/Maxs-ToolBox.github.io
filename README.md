# maxs-toolbox.github.io

Personal site of Max Monaghan: a first-person walk through a 3D data hall, where each screen is a chapter of my work.

- `index.html` — the 3D hall (three.js, vendored in `vendor/`, no build step)
- `classic.html` — the same content as a normal scrolling page
- `js/content.js` — all the text, in one place
- `assets/Max_Monaghan_CV.pdf` — downloadable CV

Inspired by the game Viewfinder: every polaroid in the hall is a live window into another world. Step into one and follow the glowing trail: each station along it is an insight about that piece of work, collected by reading it, and the trail ends in a question you answer by walking through one of three gates. Progress is saved in the browser and shown on each pedestal. Nothing is locked: every panel is there to read, and the classic page has it all too.

You can also cut a photo into the world you are standing in: its view is sliced into the scene, with every triangle, line and point clipped exactly along the edges of the frame (`js/slice.js`), and you can walk out into it.

To add depth to a world, add entries to its `exhibits` (and its `quiz`) in `js/content.js`: the trail grows to fit.

Controls: click to capture the mouse, move to look, WASD to walk, Shift to run, Space to jump. Click a photo to pick it up and click again to step into it; F instead cuts it into the world you are in, Z undoes the last cut, Q puts a photo back. In a world, R holds up a photo of the hall to take you back. Click a screen to open the project on GitHub. On phones: drag to look, tap to act, on-screen buttons to walk, jump and go back.

The visuals on the screens are built from real results: each dot in the Titans spiral is one of the 8,746 compiler functions from my MSc dissertation, coloured by whether a formal verifier proved it correct.
