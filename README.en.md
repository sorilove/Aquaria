# Aquaria

[한국어](README.md) · **English** · [日本語](README.ja.md) · [简体中文](README.zh-CN.md)

Build a 3D aquarium in your browser, then dive in. Swim alongside a discus or tap the surface and watch the light shimmer across the ripples.

**[Open Aquaria][play]** · [Download the offline HTML file][html] · [Releases and ZIP files][releases]

![Aquaria running the Amazon tank, with discus and angelfish swimming among plants and bubbles](docs/aquaria.jpg)

## Get started

1. [**Open Aquaria**][play] in a browser that supports WebGL 2. No installation or separate download is required.
2. Aquaria uses your browser’s primary language on first launch. It supports Korean, English, Japanese and Simplified Chinese. Other languages default to English. Your choice under **Settings → General → Language** takes priority. Turn on **Use browser language** to switch back to automatic selection.
3. Select the tank name in the upper left to change the scenery. Choose **Dive** to explore underwater.
4. Aquaria starts muted. Select the speaker in the upper right or press **M** to hear the water and bubbles.

**To use Aquaria offline**, save [Aquaria.html][html] and double-click it. This single file includes the images, 3D models, fonts, and sounds. The web and offline versions save your tank settings separately.

[User guide](docs/guide.md) · [Species observation guide](docs/swimming.md) (both in Korean)

## Things to try

- **Follow a fish** — Select an animal, then choose **Follow**. In the **Coral Reef** tank, compare how an ocellaris clownfish and a yellow tang use their fins to stay in place.
- **Dive underwater** — Press **V** and swim toward an air stone. Listen to how the sound changes as you approach the bubbles and turn the camera. Under **Settings → Sound**, you can adjust the volume of the water, bubbles, and equipment separately.
- **Play with light and ripples** — Press **N** to darken the room and **T** to look down at the tank. Tap the surface to make ripples and hear a splash where you touched the water.
- **[Look closely at dwarf baby tears](docs/cuba.jpg)** — Watch oxygen bubbles form on the tiny leaves at the front of a new **Highlands** tank. In a saved tank, choose **Décor → Plants → Dwarf baby tears** and select **View up close**.
- **Design your own tank** — Start with one of six preset tanks or an empty tank. Pick from 29 species, including fish, turtles, seahorses, and shrimp. Decorate with a selection of 31 plants and ornaments, then add filters, lights, or other equipment from seven available types. To use your own photo as a backdrop, go to **Settings → General → Background & substrate**.

## Controls

| Action | Keyboard and mouse |
| --- | --- |
| Move the camera and zoom | Drag to move the camera and scroll to zoom |
| Enter or leave underwater mode | **V** |
| Swim | **W A S D** or arrow keys · **E** to ascend · **Q** to descend · **Shift** to swim faster |
| Switch between exterior and front views | **G** |
| Look down from above · Toggle room lights | **T** · **N** |
| Feed the animals · Pause or resume | **F** · **P** |
| Mute or unmute | **M** |
| Hide the controls | Press **H** or select **Hide controls** in the upper right. Click the screen or press **Esc** to bring them back. |

On a touchscreen, pinch to zoom. Underwater, use the joystick on the left to swim and the buttons on the right to move up or down.

Aquaria saves your tank layout and volume levels in the current browser. To return to the same tank, open the same URL or file path in that browser. Some browsers restrict storage for local files. If the animation stutters, choose **Settings → General → Quality → Power saving**.

For long viewing sessions, choose **30 fps** or **60 fps** under **Settings → General → Frame rate limit**. The default is **Unlimited**. At 30 fps, motion may look less smooth. Your quality setting and simulation speed stay the same.

## Development

Aquaria uses TypeScript, Three.js, WebGL 2, and the Web Audio API. Development and builds require Node.js and npm. The project has been tested with Node.js 26.2.

```sh
git clone https://github.com/sorilove/Aquaria.git
cd Aquaria
npm ci
npm run dev
```

Open the address printed in your terminal.

| Command | What it does |
| --- | --- |
| `npm test` | Tests animal movement, fin attachment, water currents, equipment, sound, and saving and restoring settings. |
| `npm run standalone` | Checks types and creates the single file `output/Aquaria.html`. |
| `npm run build` | Builds both the website in `dist/` and the standalone HTML file. |
| `npm run package` | Builds the project and bundles the HTML file, website files, Mac launcher, and documentation in `output/Aquaria.zip`. Requires Python 3. |

For each update, run `npm test` and `npm run build`. Commit the updated source together with the new `output/Aquaria.html`. Git excludes `node_modules/`, `dist/`, the release ZIP, and test videos.

### Web deployment and releases

On each push to `main`, [GitHub Actions](https://github.com/sorilove/Aquaria/actions/workflows/pages.yml) runs the tests, builds the project, and deploys `dist/` to [GitHub Pages][play]. The website runs the latest successful deployment.

The [Releases page][releases] offers two downloads for each version. `Aquaria.html` runs offline. `Aquaria.zip` also includes the website files, Mac launcher, and documentation. To publish a release, run `npm run package` and attach both files built from the same commit.

### Project layout

| Location | Contents |
| --- | --- |
| [src/world](src/world) | Tank layouts, animal behavior, currents, and surface simulation |
| [src/scene](src/scene) | 3D models, cameras, reflection and refraction, and lighting |
| [src/ui](src/ui) | Menus, input handling, and positional audio |
| [public](public) | Models, textures, previews, audio, and credits |
| [tools](tools) | Tests, standalone HTML generation, launcher, and ZIP packaging |

[Test results and reproduction steps](docs/checks.md) · [Artwork and sound recordings](docs/art.md) · [Font and library licenses](public/credits/)

## License

The project code is licensed under the [MIT License](LICENSE). The resources above list the sources and terms of use for models, images, fonts, sounds, and libraries.

[play]: https://sorilove.github.io/Aquaria/
[html]: https://github.com/sorilove/Aquaria/releases/latest/download/Aquaria.html
[releases]: https://github.com/sorilove/Aquaria/releases
