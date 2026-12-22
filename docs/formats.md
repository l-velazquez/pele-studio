# File and link formats

Everything you make in Pele Studio can be read without it. Diagrams are Mermaid text, and themes and share links are the JSON described here. Any tool may read or write these formats.

## Diagrams

A diagram is plain [Mermaid](https://mermaid.js.org) source, saved as `.mmd`. Pele Studio adds nothing to it. Themes are kept separately.

## Themes

A theme is a JSON object. **Export JSON** in the design panel saves one, and **Import JSON** reads it.

```json
{
  "name": "Studio",
  "dark": false,
  "colors": {
    "bg": "#ffffff",
    "fg": "#1b2433",
    "muted": "#5d6b82",
    "line": "#3d4b63",
    "surface": "#f1edff",
    "surfaceAlt": "#e2dbff",
    "border": "#9982e6",
    "accent": "#7147d9"
  },
  "series": ["#0b5cd5", "#00a3a3", "#f59f00", "#5c6ac4", "#e8590c", "#2b8a3e", "#c2255c", "#495057"],
  "font": "plex",
  "radius": 9,
  "fontSize": 16,
  "keepSize": true
}
```

All of these fields are required. Other fields, such as the `id` in exported files, are ignored.

| Field | Value |
| --- | --- |
| `name` | 1 to 60 characters |
| `dark` | `true` if the theme has a dark background. A hint only; it doesn't change the diagram. |
| `colors` | The eight colors above, each written as `#rrggbb` |
| `series` | Exactly eight `#rrggbb` colors for charts |
| `font` | A font ID from the list below |
| `radius` | Corner radius in pixels, 0 to 24 |
| `fontSize` | Whole number of pixels, 10 to 32 |
| `keepSize` | `true` keeps the diagram's overall size when the font size changes |

Font IDs: `inter`, `plex`, `grotesk`, `roboto`, `open-sans`, `montserrat`, `nunito`, `dm-sans`, `serif`, `lora`, `merriweather`, `playfair`, `mono`, `fira-code`, `hand`, `caveat`, `system`, `arial`, `helvetica`, `verdana`, `times`, `georgia`, `courier`.

## Share links

The content is in the URL fragment, which browsers don't send to the server:

```text
https://pele-studio.cc/#d=1.<data>   a diagram
https://pele-studio.cc/#t=1.<data>   a theme
```

`1` is the format version. `<data>` is JSON, encoded as UTF-8, compressed with raw DEFLATE ([RFC 1951](https://www.rfc-editor.org/rfc/rfc1951)), then written as [base64url](https://www.rfc-editor.org/rfc/rfc4648#section-5) without padding.

- **Theme link:** the theme object above.
- **Diagram link:** `{ "title": "…", "source": "…", "theme": { … } }`. `source` is Mermaid text of up to 50,000 characters. `title` and `theme` are optional. Without a theme, the diagram opens in the reader's own theme.

The data is compressed, not encrypted. Anyone with the link can read it.

### Read and write links in Python

```python
import base64, json, zlib

def read_link(url):
    data = url.split("#", 1)[1].split(".", 1)[1]
    raw = base64.urlsafe_b64decode(data + "=" * (-len(data) % 4))
    return json.loads(zlib.decompress(raw, -15))

def diagram_link(source, title="Untitled diagram"):
    c = zlib.compressobj(9, zlib.DEFLATED, -15)
    raw = c.compress(json.dumps({"title": title, "source": source}).encode()) + c.flush()
    return "https://pele-studio.cc/#d=1." + base64.urlsafe_b64encode(raw).decode().rstrip("=")
```

### Compatibility

Published links must keep working. A change that older links or readers can't handle gets a new version number, and version 1 stays readable.
