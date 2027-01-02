# Oekaki

Draw pictures in Obsidian with watercolor, pencil and layers, and keep them in your vault as PNG images.

[日本語の説明はこちら (Japanese)](README_JA.md)

> **Note:** The plugin's screens are in English, or in Japanese when Obsidian's language is set to Japanese.

## Features

- **Tools**: pen, pencil, watercolor, airbrush, marker, crayon, ink brush, blur, eraser, lasso, move and eyedropper
- **Ink brush**: draw slowly for a thick line, quickly for a thin one, even with a finger or a mouse
- **Layers**: up to 8 layers, with visibility, opacity, order and names
- **Paper size**: choose landscape, portrait, square or a custom size for each new drawing
- **Undo**: up to 40 steps (fewer on large paper after changes to the whole picture, such as moving it)
- **Pen pressure**: line width and darkness follow pen pressure (not yet tested with a real pen tablet or Apple Pencil)
- **Keep drawing later**: each drawing is saved as an `.oekaki` file that keeps its layers, so you can open it again and continue
- **PNG export**: save the finished picture as a PNG next to the drawing, to embed in notes or share
- **Post to Bluesky**: if the [Post To Bluesky](https://github.com/RieTamura/Post-To-Bluesky) plugin is installed and enabled, `Post to Bluesky` saves the PNG and opens its post window with the picture attached
- **Desktop and phone**: works on desktop and on iPhone. Tablets should work too, but have not been tested on a real device
- **Languages**: the screens follow Obsidian's language: Japanese when it is set to Japanese, English otherwise

## Usage

1. Click the brush icon in the ribbon, or run the command `New drawing`.
   Choose a paper size (landscape, portrait, square, or custom from 100 to 4000 pixels per side) and click `Create`.
   A new `.oekaki` file is created in the folder set in the plugin settings (default: `Oekaki`), and the drawing screen opens.
2. Click the brush button (the first tool) to choose a brush, then draw. If you are using another tool, such as the eraser, the button first takes you back to your last brush. Your drawing is saved automatically.
3. Click `Save as image` to save a PNG with the same name, in the same folder.
   If a PNG with that name already exists, you are asked whether to overwrite it, save with another name, or cancel.
4. Click an `.oekaki` file at any time to continue drawing.
5. If Post To Bluesky is enabled, click `Post to Bluesky` to save the PNG and open the post window with it attached. Nothing is posted until you post from that window.

### Keyboard shortcuts

These work only while the drawing screen has focus, so they never interfere with writing notes.

| Key | Action |
| --- | --- |
| `1`–`5` | Pen, pencil, watercolor, airbrush, blur |
| `6` / `7` / `8` | Marker / crayon / ink brush |
| `E` / `L` / `V` / `I` | Eraser / lasso / move / eyedropper |
| `[` / `]` | Smaller / larger brush |
| `Delete` | Erase the area selected with the lasso |
| `Ctrl+Z` / `Ctrl+Shift+Z` (`Cmd` on Mac) | Undo / redo |
| `F2` | Rename the selected layer (or double-click its name) |

### Moving part of a picture

Choose `Move` and drag to move the whole layer. To move only part of it, circle that part with `Lasso` first.

## Settings

- `Folder for drawings`: where new `.oekaki` files are created. PNG images are saved next to their `.oekaki` file.
- `Default paper size`: the size selected first when you create a new drawing. Existing drawings keep their size.
- `Tools to show`: choose which tools appear on the drawing screen. A tool that is turned off loses its button (or its place in the brush list) and its shortcut key. At least one tool always stays on.

## About the `.oekaki` file

An `.oekaki` file is a JSON file that keeps each layer as a PNG image, along with its name, visibility and opacity.
Oekaki never overwrites an `.oekaki` file it cannot read; it shows the reason instead.

## Privacy

Oekaki works entirely inside your vault. It does not connect to the internet and does not send any data. Posting to Bluesky is done by the Post To Bluesky plugin, only when you post from its window.

## Installation

- **From Obsidian**: open **Settings → Community plugins → Browse**, search for **Oekaki**, then install and enable it.
- **Manually**: download `main.js`, `manifest.json` and `styles.css` from the latest [release](https://github.com/RieTamura/Oekaki/releases), put them in `<your vault>/.obsidian/plugins/oekaki/`, then enable Oekaki in **Settings → Community plugins**.

Requires Obsidian 1.13 or later.

## License

[0BSD](LICENSE)
