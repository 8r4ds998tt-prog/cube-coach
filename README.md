# Cube Coach

An animated guide that solves your own 3x3 cube with you, one turn at a time. Plain HTML, CSS and JavaScript: no build step, no libraries, works offline once opened.

## Put it on an iPhone or iPad
1. Publish this folder with GitHub Pages (repository Settings, Pages, Deploy from a branch, `main`, `/ (root)`).
2. Open the page in Safari, tap Share, then Add to Home Screen.

When there's an update, the app fetches it as it opens and reloads itself once. The version number is in the corner of the first screen. For each release, raise the number in both `sw.js` and `js/app.js`.

## Files
- `js/cube.js` the cube, its turns, and the checks for impossible cubes
- `js/solver.js` the three routes, stage by stage, with every special case
- `js/words.js` stage descriptions, colours and turn names
- `js/cases.js` the follow-along guide: every case in every stage, with a picture and its turns
- `js/lesson.js` breaks each solving step into small beats that follow the stage's numbered instructions
- `js/view.js` draws and animates the cube
- `js/noodle.js` Noodle, the hognose snake who says the instructions
- `js/app.js` entering colours, choosing a route, the player
- `sw.js`, `manifest.webmanifest`, `icons/` offline use and the Home Screen

## Tests
- `node tests/solver.test.js 5000` solves random and awkward cubes by every route and replays each result
- `node tests/words.test.js` checks that the instructions match what the cube shows
- `node tests/cases.test.js` checks every follow-along case looks the way it's described, that its turns work, and that each stage has its start and finish pictures. It also follows the words to the letter from every cross position and every last-edge position
- `node tests/lesson.test.js` checks every turn in the walkthrough is explained before it happens, and that the words match the cube
- `node tests/fit.test.js` checks that a cube copied in with each side any way up is put together correctly, and that wrong squares are found
- `node tests/rescue.test.js` checks the short way back for a cube that came apart during Finish
- `node tests/serve.js` runs the app at http://localhost:5178
