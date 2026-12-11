# Import a slideshow from a text file

Create a slideshow, open its editor and choose **Import text**. Download the template, edit it in a plain-text editor such as Notepad, and save it as a UTF-8 `.txt` file. Upload the file (or paste its contents) and check the preview and any line-numbered errors. Choose **Add after existing chapters** or **Replace all existing chapters and slides**, then confirm. The normal autosave saves the result; wait for the saved indicator. Replace removes the existing slides, so duplicate the slideshow first if you want a backup.

## Example

```text
[settings]
duration: 8
autoplay: yes
loop: no
letterbox: auto
grain: yes
intro: yes
outro: yes

[chapter: Chapter one]
subtitle: Getting started
card: yes

[slide: title]
title: Team practice
subtitle: Learning together
seconds: 10
transition: fade
motion: still

[slide: bullets]
title: Our plan
body:
| Watch the map
| Talk to your teammates
| Review what happened
notes: Ask the team what they noticed.

[chapter: Chapter two]
[slide: quote]
body: Communication makes the team stronger.
subtitle: Team lesson

[slide: hero]
title: Playing Layla
hero: Layla
skin: Blue Spectre.png
body:
| Stay behind the frontline
| Keep an eye on the map
seconds: 12
motion: zoom-in
transition: zoom

[slide: stat]
title: Match numbers
body:
| 62% | Win rate
| 12 | Games
```

## Format and options

- Lines starting with `#` are comments. Blank lines are ignored. Section names and field names are case-insensitive.
- Put the optional `[settings]` section first. Only settings included in the file change the current slideshow's settings; this also applies when appending. Set the slideshow title, theme, visibility, date and time in the editor, not in the file.
- Start each chapter with `[chapter: Name]`. Optional chapter fields: `subtitle` and `card` (`yes` or `no`). A chapter may contain multiple slides.
- Start each slide with `[slide: layout]`. Layouts: `title`, `image`, `split`, `bullets`, `quote`, `hero`, `stat`.
- Slide text fields: `title`, `subtitle`, `body`, `notes`, `hero`, `skin`. `notes` are presenter notes. Use the hero's name for `hero` and the exact splash filename (including `.png`) for `skin`; see the Hero splash menu in the editor for names. Omit `skin` for the default splash.
- For several lines in `body` or `notes`, write the field first, then start each following line with `|`. For a `stat` slide use `value | label` inside each body line, as in the example.
- `image` accepts an `https://` image URL or a supported existing app image path such as `/api/files/...`. Local computer paths and images embedded in a text file are not supported. You can upload a picture in the editor afterwards. A picture takes priority over hero art.
- Per-slide settings: `seconds` (whole number 2–120), `motion` (`still`, `zoom-in`, `zoom-out`, `pan-left`, `pan-right`), `transition` (`fade`, `zoom`, `slide`, `blur`, `iris`, `dip`), `fit` (`cover`, `contain`), and `side` (`left`, `right`, for split layouts).
- Show settings: `duration` (whole number 2–120), `autoplay`, `loop`, `grain`, `intro`, `outro` (`yes` or `no`), and `letterbox` (`auto`, `on`, `off`). A slide's `seconds` overrides the show duration.
- A slideshow can contain at most 40 chapters and 400 slides. Title, chapter and body fields also have length limits; the importer reports errors instead of silently cutting text. The uploaded file must be under 1 MB, and the resulting slideshow must fit the app's save limit.

Hero splash images load from the community-maintained Sparkies01/Splash collection; if unavailable, the app falls back to local hero art. The collection is a snapshot and may not contain every hero or skin.
