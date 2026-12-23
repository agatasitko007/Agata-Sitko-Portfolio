# Changelog

Every version of the portfolio site is listed here, newest first. Each version has a git tag (for example `v0.3`), so any of them can be restored.

Versions below 1.0 are pre-release. Version 1.0 will be the first public release.

## How to go back to an earlier version

- **See what changed:** `git log --stat` lists every commit and the files it touched. `git show v0.2` shows the full detail of one version.
- **Look at an old version without changing anything:** `git switch --detach v0.2`. Go back to the latest work with `git switch main`.
- **Undo one version but keep everything after it:** `git revert <commit>`. This adds a new commit that reverses the old one, so history is never lost.
- **Restore one file from an old version:** `git restore --source v0.2 index.html`, then commit.

## v0.11 · 23 December 2026

A full redesign of the site, with an interactive 3D model for every project.

- New colours on every page: blue background, beige text and dark grey panels.
- The front page shows the five projects as floating 3D models. The arrows, a swipe or a click bring a project to the front, and pressing it opens the project.
- Each project now has its own page. The toolbar at the top has Front page, a Projects drop-down list, About, Skills, Contact, CV, Email and LinkedIn.
- New 3D models of the racing chassis, the smart lamp post and the moulded handle. They can be dragged, zoomed, paused and reset.
- The lamp post has a glowing lantern and five labels that appear while scrolling.
- The speaker comes apart while scrolling, and MantaSieve turns to show each feature.
- Sketches, CAD steps and logbook pages are now full-screen slides that change while scrolling.
- With reduced motion switched on, the pages show everything without the scroll animations.
- Files: changed `index.html`. The scripts for the models are inside it, so `assets/manta3d.js`, `assets/speaker3d.js` and the `thumb_` images are no longer used. They are kept for now.

## v0.10 · 22 December 2026

A rebuilt MantaSieve model in the intro, matched to my final renders.

- The front opening has a smooth rounded lip, a mesh screen in each corner that follows its curve, and a dark open middle.
- Underneath, the front section is mesh and the panel behind it is the same blue metal as the body. The panel around the main propeller is carbon fibre.
- The carbon-fibre weave runs unbroken over each wing. The body has a satin brushed finish, and thin part lines mark where the panels meet.
- The dome has a camera lens inside, and the propellers turn.
- Marker 1 sits above the camera so it no longer covers it. Markers 2 and 3 moved to the front opening and the mesh underneath. The model slides down when a label opens, so less of it is covered.
- The model file grew from about 1 MB to 1.5 MB.
- Files: changed `assets/manta.glb`, `assets/manta3d.js`, `assets/manta_hotspots.json` and `index.html`.

## v0.9 · 22 December 2026

The rugged speaker is now an interactive 3D model.

- The model replaces the main render at the top of the speaker section. Dragging it half a turn takes it apart into the ends, screws, speakers, control panel and switch, and a full turn puts it back together. It has pause, zoom and reset buttons and works with the arrow keys.
- The sheet of four renders under "Design choices" is gone, because the model shows every side.
- The model loads only when a visitor gets near it. The main render still shows if a browser can't run 3D.
- Files: new `assets/speaker3d.js`, changed `index.html`, deleted `assets/spk_views.webp`.

## v0.8.1 · 3 December 2026

Removed the water splash image from behind the 3D model in the intro, so the model stands on its own.

## v0.8 · 3 December 2026

A real photo of my speaker print and tidier gallery headings.

- Prototypes and models: a photo of my speaker 3D print, cut out from its background, replaces the second view of the red moulded part. The red part's caption is now simply "Moulded part".
- The "CAD work" and "Prototypes and models" headings are centred above their galleries.

Commit: `e2ebb9b`

## v0.7 · 3 December 2026

Put the process back: more images, and no project section is cut short or hidden.

- MantaSieve now shows my concept sketches, the version 1 and 2 development models, the first steps of how I built the final surface model in Fusion 360, the zebra surface check and early renders.
- Chassis: the race-day photo in front of the Aston letters is back, the logbook shows four pages, and the frame sketch is a sharper scan.
- Lamp post: our CAD model, cut out from its background, sits next to the street visualisation. The group poster is now a small thumbnail; the eye icon opens it at full size.
- Injection-moulded handle: the brief, design changes, both technical drawings at full width and what I learnt, so it is a full project page.
- Nothing is collapsed on phones any more; every process section is always shown.
- Enlargeable images show an eye icon instead of a plus.
- Every project is now at least three and a half screens long on a laptop.

Commit: `e1338a3`

## v0.6 · 3 December 2026

Polish: fixed the details that made the site feel unfinished.

- New seamless paper texture. The old one was a mirrored image that showed a symmetric blot in the middle of wide screens. It is also lighter, so orange text reads at 5.6:1 or better everywhere.
- The 3D model spins like a turntable, never tipping onto its edge, and a pause button stops the spin. A percentage shows while the model loads.
- Corrected the MantaSieve microplastic figures and added their sources (Eriksen et al. 2023; van Sebille et al. 2015).
- The storyboard caption says it was made in Vizcom.
- The chassis banner shows the cut-out timber frame; the team photo moved to the design reviews.
- Project cards show a "View project" cue, and the footer has a "Copy address" button next to the email.
- The skip link stays readable on hover, headings and paragraphs no longer end on a lone word, and images no longer make the page jump while they load.
- Deleted files the page no longer uses: the hero video loop, its poster frame and the old poster intro crop.

Commit: `9ac55fe`

## v0.5 · 3 December 2026

Made every project answer the same questions and cut repetition, so the page is shorter and easier to scan.

- A pitch line under my name says what I'm good at.
- Every project banner has the same facts: role, duration, team size and tools. The chassis and lamp post also say what my part was, and the lamp post names its award.
- The lamp post's content (brief, problem, solution, design reasoning, feasibility, impact) is now written on the page instead of only in poster images. The full group poster opens at full size.
- Sketches, drawings, the logbook, the storyboard and the poster open in a lightbox (keyboard and Esc work). Without JavaScript they are links to the image.
- One "Skills & software" section replaces What I bring, CAD skills and Prototypes. The CAD and model images have captions.
- Every image appears once. Removed the repeated renders, the footer bottle and the near-duplicate Aston photo.
- If the 3D model can't load, the page says so and shows the final render.
- Phones: the 3D controls fit on one row, the back-to-top button no longer covers text, and long process sections start collapsed. The phone page is about 30 screens instead of 38.
- Darker orange for text on paper so it is readable everywhere. The script font is now only on my name and project titles.
- Section headings match the menu. "Thank you" became "Let's talk". Fun facts became one sentence in a shorter About.

Commit: `625c97e`

## v0.4 · 3 December 2026

Put the work and the 3D model first, so a recruiter sees them in the first screen.

- A short menu bar (Work, About, Skills, CV, Contact) is visible from the start on phone and desktop. It highlights the section you are reading, and still works as plain links without JavaScript. It replaces the side rail.
- The live 3D MantaSieve model is now the hero image, with the feature buttons and zoom controls under it. The final render shows if the browser has no WebGL or JavaScript. The mouse wheel scrolls the page until you click the model.
- Each 3D feature now has a real description instead of "Description coming soon".
- "See my work" goes straight to Selected projects. The projects come first, then skills, CAD and models, then About.
- Removed the empty photo box. About is now one column.
- Removed the hero video loop and the duplicate final render in the MantaSieve chapter. The video file stays in `assets/` for now.

Commit: `c1ced9c`

## v0.3.1 · 3 December 2026

Made the repository private until the site is ready to release, and added this changelog with a tag for every earlier version.

## v0.3 · 3 December 2026

Added the interactive 3D MantaSieve model.

- The model (`assets/manta.glb`) loads in a three.js viewer you can rotate, with lighting from a studio environment.
- Clickable hotspots on the model explain each feature: the dome, the fins, the intake and the vents (`assets/manta_hotspots.json`).
- Bundled three.js locally, with its licence, so the site does not depend on an outside server.

Commit: `e188ec7`

## v0.2 · 3 December 2026

Added a README with the live site link, a short introduction and the project list.

Commit: `9d6939e`

## v0.1 · 3 December 2026

First version of the site, moved from Canva to GitHub Pages.

- One-page portfolio (`index.html`) with a fixed side menu and scroll animations.
- Five projects: MantaSieve, the rugged speaker, the racing chassis, the smart lamp post and the injection-moulded handle.
- Hero video loop, project images in WebP, self-hosted fonts (Poppins and Kaushan Script), favicon and downloadable CV.

Commit: `e6c1314`
