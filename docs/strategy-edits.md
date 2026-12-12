# Making strategy edits

Open **Strategy edits**, create a team or private edit, and add scenes. Changes save automatically; wait for the Saved indicator before leaving or sending a link. You can also use Save now or retry a failed save. Team edits are visible to signed-in members; private edits are only visible to their creator. The author and administrators (for team edits) can edit them.

## Plan the roadmap

Select a roadmap scene and type up to eight step names, one per line. Drag the numbered points on the preview (or focus one and use the arrow keys). In the scene details, choose a straight line, curve up or curve down for each connection. Set the current step to highlight the road so far.

Use **Add next step scene** to make the next highlighted roadmap scene. Between roadmap scenes, add as many hero reveals, draft sequences or map plays as you need. Choose their **Roadmap step** in scene details; the step name appears during playback. Scenes play in their order in the scene list, so move them up or down to arrange the lesson. Each roadmap scene keeps its own route design; duplicate a roadmap scene to retain its layout.

## Build a draft

Add a **Draft sequence** scene. Pick a hero, select our team or enemy and choose pick or ban. Add the actions in order; use the arrows to rearrange or remove one. During playback the cards appear in sequence. Increase the scene duration if viewers need more time. Picks use the app's rectangular hero art; bans use hero heads.

## Show a play

Add a **Map play** scene, place heroes on the supplied minimap, and drag them to their starting positions. Use Undo and Redo for recent scene edits (the project title is not part of this history). The motion timeline has one track per hero. Select a marker, move the playhead to a later time, then drag the marker to record a position keyframe. Press Play preview or drag the playhead to inspect the motion. You can add or remove keyframes and focus a marker and use arrow keys for fine placement. Animation is linear between positions. With Move heroes selected, use Record movement to run the playhead while dragging a hero; positions are sampled every half second. You can rewind and record another hero in a separate pass. Stop recording before leaving so changes can autosave. Keyframes beyond a shortened scene duration remain saved but don't play until the duration is increased again.

To draw map annotations, select **Draw arrow**, choose straight or curved, then drag across empty map space. Choose **Move heroes** to move markers again; each arrow can be removed in the map tools. Older map scenes without keyframes continue to animate their markers between consecutive map scenes.

Add narration text to a scene for captions. Viewers may turn on their device's built-in speech voice during playback; its availability depends on the browser. Use Play edit to present in full screen. This is an interactive in-app presentation; it does not export video. The scene list, roadmap and draft controls are editable by the author (and administrators for team edits), while other members can view and play team edits.

## Backups and copies

Use the duplicate button in the library to make a private copy of an existing team edit. In an open edit, **Export project** downloads a JSON backup of the current editor state, including unsaved changes. In the library, **Import project** validates an exported file and creates a new private copy after confirmation; it never overwrites an existing edit. The import limit is 1 MB. Project JSON files contain your lesson content, so share them only with people you trust.

## Camera motion

Map scenes have a camera track above the hero tracks. Move the playhead, then change Zoom, Horizontal or Vertical to set a camera keyframe at that time. Set another keyframe later in the scene; preview or scrub to see the camera interpolate. Click a diamond to jump to a camera keyframe, and use Remove camera keyframe to remove it. Zoom is limited to 1–3× and pan is limited to ±50% of the map. Camera and hero keyframes beyond a shortened scene remain saved but are not played until the duration is increased.

## Captions and draft timing

Add optional **Timed captions** to any scene and set each caption's start and end time in seconds. The player shows captions only while their time range is active; overlapping captions appear together. If no timed captions are added, the scene's narration text appears for the entire scene as before. Narration text remains separate from captions and can still be read by the device voice; device speech is not word-synchronized to caption times.

Map and draft scenes have a seek control in the player. Draft picks and bans appear according to scene time, so seeking or pausing does not skip the sequence. Captions on map scenes also appear as a track in the editor timeline; click a caption bar to jump to its start. Shortening a scene does not delete captions that extend beyond it.

## Tactical zones

In a map scene, use **Tactical zones** to add a danger, vision or objective circle. Adjust its label and radius in the inspector. With Move heroes selected, drag the centre dot or focus it and use arrow keys to move the zone. Zones and arrows are saved with the scene and move with its camera; zone placement is static within that scene. Duplicate the scene if you want a different zone layout later in the lesson.

## Publishing

New edits default to a private draft. Select **Publish to team** in the editor when the lesson is ready; confirm the prompt to save the current changes and make it visible to signed-in team members. Choose **Make private** to restrict it to its creator again. A team administrator can change a team edit, but when an edit becomes private only the creator can open it, including if an administrator made it private. Imported and duplicated projects start private. Selecting “Publish to team” in the creation form publishes immediately.

## Hero appearance

Select a hero marker or its position track. The **look** track lets you keyframe size, angle and opacity separately from position. Move the playhead and change a value to add an appearance keyframe; choose a diamond to jump back to it or remove it. Values interpolate over time. In the editor a fully transparent marker remains faintly visible so you can still select it; playback uses the actual opacity. Appearance frames beyond the scene duration remain saved but do not play until the duration is increased.

## Templates, text scenes and presets

When creating an edit, choose a roadmap starter, example rotation or example draft lesson. The examples are editable illustrations, not strategy recommendations. Add a **Text lesson** scene for longer teaching points; it supports rise, fade or typewriter entrances. Text scenes can be sought in the player. Device reduced-motion settings keep text fully visible.

On a map, select a hero and choose Fade in, Pulse or Spin in from **Animation presets**. Apply at the playhead to create editable appearance keyframes over up to 1.6 seconds. The preset does not change position keyframes. If appearance keyframes already exist in that interval, the editor asks before replacing them; frames outside the interval remain intact. Use Undo if you change your mind.

## Device voice preview

During playback, turn **Voice on** and optionally choose a device voice and speed. The available voices depend on the viewer's browser and operating system and may include network-backed voices. The narration field is spoken; timed captions are separate. Pausing and resuming pauses and resumes device speech, but seeking is not word-synchronized, and changing voice or speed restarts the current narration. This preview is not a generated audio file and is not included in a video export.

## Discussion prompts

Add a **Discussion prompt** scene, enter the question or scenario and a suggested answer, then arrange it in the scene list. During presentation, playback pauses on the question so the team can discuss it. Press **Reveal answer** when ready, then Play or Next to continue. The editor has its own reveal preview. This is a presenter-led discussion, not an assessment: answers are part of the project data and the app does not record responses or scores.
