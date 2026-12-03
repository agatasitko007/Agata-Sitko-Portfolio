# Changelog

Every version of the portfolio site is listed here, newest first. Each version has a git tag (for example `v0.3`), so any of them can be restored.

Versions below 1.0 are pre-release. Version 1.0 will be the first public release.

## How to go back to an earlier version

- **See what changed:** `git log --stat` lists every commit and the files it touched. `git show v0.2` shows the full detail of one version.
- **Look at an old version without changing anything:** `git switch --detach v0.2`. Go back to the latest work with `git switch main`.
- **Undo one version but keep everything after it:** `git revert <commit>`. This adds a new commit that reverses the old one, so history is never lost.
- **Restore one file from an old version:** `git restore --source v0.2 index.html`, then commit.

## v0.4 · 3 December 2026

Put the work and the 3D model first, so a recruiter sees them in the first screen.

- A short menu bar (Work, About, Skills, CV, Contact) is visible from the start on phone and desktop. It highlights the section you are reading, and still works as plain links without JavaScript. It replaces the side rail.
- The live 3D MantaSieve model is now the hero image, with the feature buttons and zoom controls under it. The final render shows if the browser has no WebGL or JavaScript. The mouse wheel scrolls the page until you click the model.
- Each 3D feature now has a real description instead of "Description coming soon".
- "See my work" goes straight to Selected projects. The projects come first, then skills, CAD and models, then About.
- Removed the empty photo box. About is now one column.
- Removed the hero video loop and the duplicate final render in the MantaSieve chapter. The video file stays in `assets/` for now.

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
