# AUDIO: sounds, music and the mixer

From playing one sound to mixing, positions in the world and what browsers allow.

## What browsers allow

| # | Spec | Source | Lasse |
|---|---|---|---|
| AUDIO-001 | A browser plays no sound until the player clicks, taps or presses a key. A game with a start screen gets that click by itself. | `M:tutorials/export/exporting_for_web.rst:277`, `E:docs/astro/src/content/docs/assets/audio/overview.mdx:25` | yes: `unlock()`, called from a click |
| AUDIO-002 | Both engines start sound by themselves: Estella at the first touch, mouse button or key anywhere on the page, Godot at every key, click or touch on the game. | `E:sdk/src/audio/WebAudioBackend.ts:430`, `S:platform/web/display_server_web.cpp:182`, `S:platform/web/display_server_web.cpp:299`, `S:platform/web/display_server_web.cpp:759` | differs: the game has to call `unlock()` |
| AUDIO-003 | The browser must be asked inside the click itself. After waiting for a download first, the click may no longer count. | `E:sdk/src/audio/WebAudioBackend.ts:464` | yes: `unlock()` asks at once |
| AUDIO-004 | Music asked for too early should start at the first click. In Estella a blocked piece is tried again when sound is allowed. | `E:sdk/src/audio/WebAudioBackend.ts:234` | yes: music starts at `unlock`; earlier sound effects are dropped |
| AUDIO-005 | On the web, Godot leaves the playing to the browser (playback type Sample). Everywhere else it mixes the sound itself (Stream). | `C:ProjectSettings.audio/general/default_playback_type.web`, `M:tutorials/export/exporting_for_web.rst:113` | yes: the browser plays everything |
| AUDIO-006 | Godot's samples have no effects on buses, no reverb and no sounds generated while playing, and positions may not always work. | `M:tutorials/export/exporting_for_web.rst:117` | differs: Web Audio has effects of its own; Lasse uses none yet |
| AUDIO-007 | A looping sample is started again by the page when the browser reports its end, so there can be a gap. The loop's own begin and end aren't used: it always starts again where `play` started. | `S:platform/web/js/libs/library_godot_audio.js:787`, `S:platform/web/js/libs/library_godot_audio.js:789`, `S:platform/web/js/libs/library_godot_audio.js:739` | yes: `loop` of the browser itself, without a gap |
| AUDIO-008 | A sample that should loop back and forth plays once, and nothing notices that it ended. | `S:platform/web/js/libs/library_godot_audio.js:791` | no |
| AUDIO-009 | Samples stop, and change their volume, at once and without a fade, so a click can be heard. | `S:platform/web/js/libs/library_godot_audio.js:677`, `S:platform/web/js/libs/library_godot_audio.js:288` | differs: `stopMusic` stops at once too; `muted` fades |
| AUDIO-010 | A browser can't hold a sound. Godot stops the sample, remembers the time, and later starts a new one from there. | `S:platform/web/js/libs/library_godot_audio.js:752`, `S:platform/web/js/libs/library_godot_audio.js:753`, `S:platform/web/js/libs/library_godot_audio.js:739` | differs: the whole `AudioContext` is held |
| AUDIO-011 | With samples only one bus can be solo; a second one ends the first. All other buses go silent, and that includes `Master`, which the solo bus itself goes through. | `S:platform/web/js/libs/library_godot_audio.js:1030`, `S:platform/web/js/libs/library_godot_audio.js:1103`, `S:platform/web/js/libs/library_godot_audio.js:992` | no |
| AUDIO-012 | `playback_type` can force Stream for one player. Then everything works, but sound comes later and may crackle, above all without threads. | `M:tutorials/export/exporting_for_web.rst:122`, `C:ProjectSettings.audio/general/default_playback_type.web` | no |
| AUDIO-013 | Threads need special headers from the server (cross-origin isolation), which many sites can't set. | `M:tutorials/export/exporting_for_web.rst:176` | yes: no threads are used |
| AUDIO-014 | The first time a sample plays, it has to be handed to the browser, which can stutter. `AudioServer.register_stream_as_sample` does that while loading. | `C:AudioServer.register_stream_as_sample`, `C:AudioServer.is_stream_registered_as_sample` | no: every sound is decoded when it is first played |
| AUDIO-015 | Godot asks for a delay of 50 ms on the web and 15 ms elsewhere. Less delay costs more work and can crackle. | `C:ProjectSettings.audio/driver/output_latency.web`, `C:ProjectSettings.audio/driver/output_latency` | yes: the browser decides |
| AUDIO-016 | The sample rate is left to the browser, as some don't like it to be forced. | `C:ProjectSettings.audio/driver/mix_rate.web` | yes |
| AUDIO-017 | In a hidden tab the browser stops the game's frames, so its sound must be stopped too. Estella pauses the game and its sound together. | `M:tutorials/export/exporting_for_web.rst:250`, `E:sdk/src/ecs/lifecycle.ts:139`, `E:sdk/src/audio/AudioPlugin.ts:96` | partly: `setPaused` exists; nothing calls it for a hidden page |

## Playing a sound

| # | Spec | Source | Lasse |
|---|---|---|---|
| AUDIO-018 | A sound is played by a node: `AudioStreamPlayer` for menus and music, `AudioStreamPlayer2D` for a sound at a place in the world. | `C:AudioStreamPlayer`, `C:AudioStreamPlayer2D` | no: only `AudioPlayer`, by name, and `world` doesn't know it |
| AUDIO-019 | `play(from_position)` starts at the beginning or at a given second. Outside the tree it is an error, and nothing plays. | `S:scene/audio/audio_stream_player_internal.cpp:142`, `C:AudioStreamPlayer.play` | partly: always from the beginning |
| AUDIO-020 | A sound starts at its full volume at once, without a fade, so that a drum keeps its punch. | `S:servers/audio/audio_server.cpp:474` | yes |
| AUDIO-021 | A player plays one sound at a time (`max_polyphony`, 1). Playing again stops the oldest, whatever it is. For quick shots it is raised. | `S:scene/audio/audio_stream_player_internal.cpp:86`, `S:scene/audio/audio_stream_player_internal.cpp:85`, `C:AudioStreamPlayer.max_polyphony` | differs: sounds overlap without limit |
| AUDIO-022 | `stop()` ends all sounds of the player. | `S:scene/audio/audio_stream_player_internal.cpp:275`, `C:AudioStreamPlayer.stop` | partly: only `stopMusic` |
| AUDIO-023 | So that there is no click, the sound goes to silence over one block of the mix. The same happens when the oldest makes room. | `S:servers/audio/audio_server.cpp:1306`, `S:servers/audio/audio_server.cpp:470`, `S:servers/audio/audio_server.cpp:525` | no: `stopMusic` stops at once |
| AUDIO-024 | A recording that ends in the middle of a wave is faded out quickly too, over 64 samples at most. | `S:servers/audio/audio_server.cpp:423`, `S:servers/audio/audio_server.h:205` | no |
| AUDIO-025 | `finished` comes when a sound has reached its end. It doesn't come after `stop()`, nor when the node leaves the tree. | `S:scene/audio/audio_stream_player_internal.cpp:80`, `S:scene/audio/audio_stream_player_internal.cpp:278`, `C:AudioStreamPlayer.finished` | no |
| AUDIO-026 | With several sounds in one player it comes for each, also while others still play. Those that end in the same frame give one signal together. | `S:scene/audio/audio_stream_player_internal.cpp:79`, `S:scene/audio/audio_stream_player_internal.cpp:67` | no |
| AUDIO-027 | For a sound that loops it never comes. | `M:tutorials/assets_pipeline/importing_audio_samples.rst:163` | no |
| AUDIO-028 | Removing a player from the tree holds its sound; put back in, it goes on. Deleting it ends the sound. So a coin that deletes itself cuts off its own sound: delete it after `finished`, or play the sound from elsewhere. | `S:scene/audio/audio_stream_player_internal.cpp:101`, `S:scene/audio/audio_stream_player_internal.cpp:97`, `S:scene/audio/audio_stream_player_internal.cpp:110` | yes: sounds don't belong to a node |
| AUDIO-029 | When the game is paused, players that are paused with it fade out over one block of the mix and later go on where they were. | `S:scene/audio/audio_stream_player_internal.cpp:120`, `S:scene/audio/audio_stream_player_internal.cpp:132`, `S:servers/audio/audio_server.cpp:1409`, `S:servers/audio/audio_server.cpp:531` | partly: `setPaused` holds all sound at once |
| AUDIO-030 | `stream_paused` holds one player. `playing` is false meanwhile, while `has_stream_playback` stays true. (Not so for samples on the web: there `playing` stays true.) | `S:servers/audio/audio_server.cpp:1448`, `S:servers/audio/audio_server.cpp:1437`, `C:AudioStreamPlayer.stream_paused`, `C:AudioStreamPlayer.has_stream_playback` | no |
| AUDIO-031 | The end of a pause of the game lets a sound go on even if it was held with `stream_paused` before. And `stream_paused` set while nothing plays is forgotten. | `S:scene/audio/audio_stream_player_internal.cpp:132`, `S:scene/audio/audio_stream_player_internal.cpp:180` | no |
| AUDIO-032 | Giving a player another `stream` stops what it was playing. | `S:scene/audio/audio_stream_player_internal.cpp:258`, `C:AudioStreamPlayer.stream` | no |
| AUDIO-033 | `autoplay` (off by default) starts the sound when the node enters the tree. | `C:AudioStreamPlayer.autoplay` | no |
| AUDIO-034 | `pitch_scale` (1.0) changes height and speed together: 2 is an octave higher and twice as short. It must be above 0, and works on sounds that are already playing. | `S:scene/audio/audio_stream_player_internal.cpp:314`, `S:scene/audio/audio_stream_player_internal.cpp:318`, `C:AudioStreamPlayer.pitch_scale` | no |
| AUDIO-035 | `seek(seconds)` stops all sounds of the player and starts one from there. It does nothing when none is playing, or while the player is held. | `S:scene/audio/audio_stream_player_internal.cpp:268`, `S:scene/audio/audio_stream_player_internal.cpp:269`, `S:scene/audio/audio_stream_player_internal.cpp:270` | no |
| AUDIO-036 | Slow motion (`Engine.time_scale`) doesn't slow sound. For that there is `AudioServer.playback_speed_scale`. | `C:AudioServer.playback_speed_scale` | yes: sound has its own clock |
| AUDIO-037 | In Estella playing gives a handle for that one sound: volume, balance, speed, loop, pause, stop, time and `onEnd`. | `E:docs/astro/src/content/docs/assets/audio/overview.mdx:99` | no: `play` gives nothing back |
| AUDIO-038 | A sound that isn't loaded yet is loaded and then played. That can be too late for a shot, so `preload` loads it before. | `E:docs/astro/src/content/docs/assets/audio/overview.mdx:52`, `E:docs/astro/src/content/docs/assets/audio/overview.mdx:134` | partly: without `preload` |
| AUDIO-039 | Stopping a sound that is still loading keeps it from starting. | `E:sdk/src/audio/Audio.ts:684` | partly: for music |
| AUDIO-040 | `AudioStreamPolyphonic` lets one player play up to 32 different sounds at once. `play_stream` gives a number for each, or `INVALID_ID` when it is full: then the new sound isn't played. | `C:AudioStreamPolyphonic.polyphony`, `S:scene/resources/audio_stream_polyphonic.cpp:269` | differs: no limit |
| AUDIO-041 | The number of a sound that has ended does nothing any more, also when its place was given to another. | `S:scene/resources/audio_stream_polyphonic.cpp:281` | no |

**Easy to get wrong**
- Calling `play()` every frame while a key is held: the sound starts over and over, and only a crackle is heard (AUDIO-021).
- Waiting for `finished` of a looping sound (AUDIO-027).
- Fading or looping that works on the desktop, but clicks or leaves a gap as a sample in the browser (AUDIO-007, AUDIO-009).
- A coin or enemy whose sound disappears with it (AUDIO-028).

## Volume

| # | Spec | Source | Lasse |
|---|---|---|---|
| AUDIO-042 | Volume is in decibels: 0 is the sound as it is, −6 dB is half the amplitude, −20 dB a tenth. Below about −60 to −80 dB nothing is heard. | `M:tutorials/audio/audio_buses.rst:28`, `M:tutorials/audio/audio_buses.rst:40`, `C:AudioStreamPlayer.volume_db` | differs: 0 to 1 |
| AUDIO-043 | `volume_linear` is the same from 0 to 1. Silence is 0 there; in decibels it can't be written as a number. | `C:AudioStreamPlayer.volume_linear`, `M:tutorials/audio/audio_buses.rst:30` | yes |
| AUDIO-044 | A slider from 0 to 1 is turned into decibels with `linear_to_db`. A slider that is in decibels itself feels wrong. | `C:@GlobalScope.linear_to_db` | yes: the slider's value fits |
| AUDIO-045 | Everything together must stay below 0 dB, or it distorts. That is the sum of all sounds that play at once. Godot cuts off what is above. | `M:tutorials/audio/audio_buses.rst:31`, `S:servers/audio/audio_server.cpp:306` | no: nothing guards against it |
| AUDIO-046 | `AudioEffectHardLimiter` on the master bus prevents that. Its ceiling is −0.3 dB. | `C:AudioEffectHardLimiter.ceiling_db`, `M:tutorials/audio/audio_effects.rst:127` | no |
| AUDIO-047 | A jump in volume makes a click. Estella smooths changes of a bus with a time constant of 15 ms. Godot moves a player's volume evenly over one block of the mix, but a bus's volume jumps. | `E:sdk/src/audio/AudioBus.ts:19`, `E:sdk/src/audio/AudioBus.ts:56`, `S:servers/audio/audio_server.cpp:478`, `S:servers/audio/audio_server.cpp:627` | yes: `muted`, with 20 ms |
| AUDIO-048 | Muting leaves the volume as it was, so it comes back when unmuted. | `E:sdk/src/audio/AudioBus.ts:65`, `C:AudioServer.set_bus_mute` | yes |

## Buses

| # | Spec | Source | Lasse |
|---|---|---|---|
| AUDIO-049 | Sounds go through a bus, a channel with its own volume. With buses for music, effects and voices, a settings screen needs only one slider for each. | `M:tutorials/audio/audio_buses.rst:54`, `C:AudioStreamPlayer.bus` | no: one master volume, only on or off |
| AUDIO-050 | There is always a `Master` bus, the first one. Everything ends there. It can't be removed, moved or renamed. | `S:servers/audio/audio_server.cpp:847`, `S:servers/audio/audio_server.cpp:919`, `S:servers/audio/audio_server.cpp:950`, `M:tutorials/audio/audio_buses.rst:60` | yes |
| AUDIO-051 | Each other bus sends to a bus further to the left, `Master` by default. That way there can be no loops. A bus that is told to send to the right, or to a name that doesn't exist, sends to `Master`. | `S:servers/audio/audio_server.cpp:594`, `S:servers/audio/audio_server.cpp:598`, `C:AudioServer.set_bus_send` | no |
| AUDIO-052 | The buses are worked out from right to left: first the effects of a bus, then its volume. So effects such as a compressor hear the sound before the bus's volume. | `S:servers/audio/audio_server.cpp:541`, `S:servers/audio/audio_server.cpp:555`, `S:servers/audio/audio_server.cpp:627` | no |
| AUDIO-053 | Another `bus` for a player also moves the sounds it is playing. They fade out on the old bus over one block. | `S:scene/audio/audio_stream_player.cpp:145`, `S:servers/audio/audio_server.cpp:506` | no |
| AUDIO-054 | A bus name that is taken gets a number: `Music 2`. | `S:servers/audio/audio_server.cpp:982` | no |
| AUDIO-055 | A player knows its bus by name. If the name doesn't exist, it plays on `Master` without an error, also after the bus was renamed. | `M:tutorials/audio/audio_buses.rst:120`, `C:AudioStreamPlayer.bus` | no |
| AUDIO-056 | The functions of `AudioServer` take a number instead: `get_bus_index(name)`, −1 if there is none. The number changes when buses are moved. | `C:AudioServer.get_bus_index`, `C:AudioServer.move_bus` | no |
| AUDIO-057 | A bus can be muted, played alone (solo), or skip its effects (bypass). | `C:AudioServer.set_bus_mute`, `C:AudioServer.set_bus_solo`, `C:AudioServer.set_bus_bypass_effects` | partly: `muted`, for everything |
| AUDIO-058 | With solo on, only the solo buses and the ones they send through are heard. Several can be solo. Mute is ignored meanwhile. | `S:servers/audio/audio_server.cpp:353`, `S:servers/audio/audio_server.cpp:368`, `S:servers/audio/audio_server.cpp:616` | no |
| AUDIO-059 | `get_bus_peak_volume_left_db` and `_right_db` tell how loud a bus is right now, for a meter. | `C:AudioServer.get_bus_peak_volume_left_db` | no |
| AUDIO-060 | The buses are saved in `default_bus_layout.tres` and loaded at the start. `set_bus_layout` changes them all at once. | `M:tutorials/audio/audio_buses.rst:129`, `C:AudioServer.set_bus_layout` | no |
| AUDIO-061 | A bus that has been below −60 dB for 2 seconds is switched off with its effects, to save work. | `C:ProjectSettings.audio/buses/channel_disable_threshold_db`, `C:ProjectSettings.audio/buses/channel_disable_time` | no |
| AUDIO-062 | Estella starts with `master`, `music`, `sfx`, `ui` and `voice`. Music is at 0.8, the others at 1. | `E:docs/astro/src/content/docs/assets/audio/mixer.mdx:112`, `E:docs/astro/src/content/docs/assets/audio/mixer.mdx:21` | no |
| AUDIO-063 | Playing on a bus that doesn't exist creates it, under `master`. | `E:sdk/src/audio/Audio.ts:1051` | no |
| AUDIO-064 | `setBusDucking("music", { trigger: "voice", amount: 0.3 })` makes music softer while someone speaks. It takes 0.05 seconds down and 0.4 back (time constants), and is separate from the player's volume. | `E:docs/astro/src/content/docs/assets/audio/mixer.mdx:41`, `E:docs/astro/src/content/docs/assets/audio/mixer.mdx:49`, `E:docs/astro/src/content/docs/assets/audio/mixer.mdx:53` | no |
| AUDIO-065 | In Godot the same is done with `AudioEffectCompressor.sidechain`, so not with samples on the web. | `C:AudioEffectCompressor.sidechain`, `M:tutorials/export/exporting_for_web.rst:117` | no |

## Effects on a bus

| # | Spec | Source | Lasse |
|---|---|---|---|
| AUDIO-066 | A bus has any number of effects, applied in order. They work on everything that goes through the bus. | `M:tutorials/audio/audio_buses.rst:99`, `C:AudioServer.add_bus_effect` | no |
| AUDIO-067 | `set_bus_effect_enabled(bus, effect, on)` switches one on or off while playing, such as a muffled sound in the pause menu. | `C:AudioServer.set_bus_effect_enabled` | no |
| AUDIO-068 | `AudioEffectLowPassFilter` takes away high tones above `cutoff_hz` (2000): under water, behind a wall, far away. | `C:AudioEffectFilter.cutoff_hz`, `M:tutorials/audio/audio_effects.rst:161` | no |
| AUDIO-069 | `AudioEffectHighPassFilter` takes away low tones, `AudioEffectBandPassFilter` leaves a band in between (an old telephone), `AudioEffectNotchFilter` takes that band out. | `M:tutorials/audio/audio_effects.rst:134`, `M:tutorials/audio/audio_effects.rst:24`, `M:tutorials/audio/audio_effects.rst:174` | no |
| AUDIO-070 | `AudioEffectReverb` makes a room: `room_size` 0.8, `damping` 0.5, `wet` 0.5, `dry` 1. | `C:AudioEffectReverb.room_size`, `C:AudioEffectReverb.wet` | no |
| AUDIO-071 | `AudioEffectDelay` makes echoes, by default after 250 and 500 ms. Going on with ever softer ones (feedback) is off by default. | `C:AudioEffectDelay.tap1_delay_ms`, `C:AudioEffectDelay.feedback_active` | no |
| AUDIO-072 | `AudioEffectCompressor` makes what is louder than `threshold` (0 dB) softer, by default 4 to 1. | `C:AudioEffectCompressor.threshold`, `C:AudioEffectCompressor.ratio` | no |
| AUDIO-073 | `AudioEffectPitchShift` changes the height without the speed, at the cost of some delay. | `C:AudioEffectPitchShift.pitch_scale`, `C:AudioEffectPitchShift.fft_size` | no |
| AUDIO-074 | `AudioEffectAmplify`, `AudioEffectPanner` (−1 left to 1 right), `AudioEffectEQ6`, `10` and `21`, `AudioEffectChorus`, `AudioEffectPhaser`, `AudioEffectDistortion` and `AudioEffectStereoEnhance` exist as well. | `M:tutorials/audio/audio_effects.rst:17`, `C:AudioEffectPanner.pan`, `M:tutorials/audio/audio_effects.rst:109` | no |
| AUDIO-075 | `AudioEffectSpectrumAnalyzer` changes nothing, but tells how loud each range of tones is, for things that move with the music. In Estella `getSpectrum` does that for the whole mix. | `M:tutorials/audio/audio_effects.rst:218`, `E:docs/astro/src/content/docs/assets/audio/overview.mdx:125` | no |
| AUDIO-076 | Estella has three kinds on the web: filter, reverb and compressor. The room for its reverb is computed, so it needs no recording. | `E:sdk/src/audio/BusEffects.ts:39`, `E:sdk/src/audio/BusEffects.ts:48` | no |

## Sounds with a place

| # | Spec | Source | Lasse |
|---|---|---|---|
| AUDIO-077 | A sound is heard from the middle of the screen, unless an `AudioListener2D` is current (`make_current()`). Only one can be. | `C:AudioListener2D`, `S:scene/2d/audio_stream_player_2d.cpp:155` | no |
| AUDIO-078 | Volume falls with distance as `(1 − distance / max_distance) ^ attenuation`. `max_distance` is 2000 pixels and `attenuation` 1, a straight line. | `S:scene/2d/audio_stream_player_2d.cpp:165`, `C:AudioStreamPlayer2D.max_distance`, `C:AudioStreamPlayer2D.attenuation` | no |
| AUDIO-079 | Beyond `max_distance` nothing is heard, but the sound goes on, so a loop is in the right place when the player comes back. | `S:scene/2d/audio_stream_player_2d.cpp:161` | no |
| AUDIO-080 | Left and right follow the place on the screen: `x / screen width`, times `panning_strength` (1) and the project's strength (0.5). | `S:scene/2d/audio_stream_player_2d.cpp:168`, `S:scene/2d/audio_stream_player_2d.cpp:173` | no |
| AUDIO-081 | By default a sound never plays on one side only: a whole screen away is still 25% on the far side against 75% on the near one. | `S:scene/2d/audio_stream_player_2d.cpp:173`, `S:scene/2d/audio_stream_player_2d.cpp:175` | no |
| AUDIO-082 | A sound in the middle gets half on each side, so it is 6 dB softer than the same sound in an `AudioStreamPlayer`. | `S:scene/2d/audio_stream_player_2d.cpp:175`, `S:scene/2d/audio_stream_player_2d.cpp:181` | no |
| AUDIO-083 | Zooming the camera changes left and right, but not the distance, which is in the world's pixels. | `S:scene/2d/audio_stream_player_2d.cpp:153`, `S:scene/2d/audio_stream_player_2d.cpp:159` | no |
| AUDIO-084 | A positional sound starts in the next physics step, and its place is brought up to date there. `playing` is already true at once. Samples on the web start at once. | `S:scene/2d/audio_stream_player_2d.cpp:58`, `S:scene/2d/audio_stream_player_2d.cpp:262`, `S:scene/2d/audio_stream_player_2d.cpp:248` | no |
| AUDIO-085 | Two calls of `play()` before that step start only the second sound, also with a higher `max_polyphony`. | `S:scene/2d/audio_stream_player_2d.cpp:239`, `S:scene/2d/audio_stream_player_2d.cpp:240` | no |
| AUDIO-086 | Hiding the node doesn't silence it. | `C:AudioStreamPlayer2D` | no |
| AUDIO-087 | An `Area2D` with `audio_bus_override` sends the sounds of players inside it to its own bus, such as one with an echo for a cave. What counts is where the sound is, not the listener. | `C:Area2D.audio_bus_override`, `S:scene/2d/audio_stream_player_2d.cpp:106` | no |
| AUDIO-088 | `area_mask` (layer 1) tells which areas count. At most 32 are looked at, and the first with a bus of its own wins. | `C:AudioStreamPlayer2D.area_mask`, `S:scene/2d/audio_stream_player_2d.cpp:99`, `S:scene/2d/audio_stream_player_2d.cpp:110` | no |
| AUDIO-089 | With several views on one world (split screen), the loudest one counts for each side. | `S:scene/2d/audio_stream_player_2d.cpp:183` | no |
| AUDIO-090 | In Estella a listener has to be placed (`AudioListener`). Without one it measures from the origin of the world and warns once. | `E:docs/astro/src/content/docs/assets/audio/sources.mdx:39` | no |
| AUDIO-091 | Estella has full volume up to `minDistance` (100), then one of three curves. Only the straight one (`Linear`) reaches 0 at `maxDistance`; the default (`Inverse`) is still at a tenth at 1000. | `E:sdk/src/audio/SpatialAudio.ts:47`, `E:sdk/src/audio/SpatialAudio.ts:43`, `E:docs/astro/src/content/docs/assets/audio/sources.mdx:28` | no |
| AUDIO-092 | `rolloff` only works with `Exponential`. | `E:sdk/src/audio/SpatialAudio.ts:51` | no |
| AUDIO-093 | Left and right come from the distance in the world, `x / maxDistance`, not from the screen, and can reach one side only. | `E:sdk/src/audio/SpatialAudio.ts:81` | no |
| AUDIO-094 | Neither has the Doppler effect in 2D. | `E:docs/astro/src/content/docs/assets/audio/sources.mdx:68`, `M:tutorials/audio/audio_streams.rst:79` | no |

## Sounds that vary

| # | Spec | Source | Lasse |
|---|---|---|---|
| AUDIO-095 | `AudioStreamRandomizer` holds several recordings and picks one each time: footsteps don't sound like a machine. | `C:AudioStreamRandomizer` | no |
| AUDIO-096 | By default never the same twice in a row, if there is more than one. Or purely random, or in order. | `S:servers/audio/audio_stream.cpp:634`, `S:servers/audio/audio_stream.cpp:642`, `C:AudioStreamRandomizer.PLAYBACK_RANDOM_NO_REPEATS`, `C:AudioStreamRandomizer.PLAYBACK_SEQUENTIAL` | no |
| AUDIO-097 | The last one played is remembered in the `AudioStreamRandomizer`, so players that share it also don't repeat each other. | `S:servers/audio/audio_stream.cpp:657` | no |
| AUDIO-098 | In order means: weights don't count, and a recording that is in the list twice is played once. | `S:servers/audio/audio_stream.cpp:676`, `S:servers/audio/audio_stream.cpp:681` | no |
| AUDIO-099 | Each recording has a weight: how often it is picked compared with the others. With 0 it is never picked. | `S:servers/audio/audio_stream.cpp:602`, `S:servers/audio/audio_stream.cpp:613`, `C:AudioStreamRandomizer.set_stream_probability_weight` | no |
| AUDIO-100 | `random_pitch` 1.1 varies the height between 1/1.1 and 1.1, and `random_volume_offset_db` 3 varies the volume by 3 dB up or down. Both are off by default. Higher and lower are equally likely. | `S:servers/audio/audio_stream.cpp:797`, `S:servers/audio/audio_stream.cpp:800`, `S:servers/audio/audio_stream.cpp:806`, `C:AudioStreamRandomizer.random_pitch`, `C:AudioStreamRandomizer.random_volume_offset_db` | no |
| AUDIO-101 | Estella's sound event is a file with recordings, weights, ranges for volume and speed, a bus, a priority, a limit and a pause. The code only names the event. | `E:docs/astro/src/content/docs/assets/audio/sound-events.mdx:37` | no |
| AUDIO-102 | `cooldown` is the least time between two. `maxInstances` is how many can play at once, over all objects together. | `E:docs/astro/src/content/docs/assets/audio/sound-events.mdx:46`, `E:docs/astro/src/content/docs/assets/audio/sound-events.mdx:47` | no |
| AUDIO-103 | With a fixed `seed` the choices are the same every time, for tests and replays. | `E:docs/astro/src/content/docs/assets/audio/sound-events.mdx:72` | no |

## Too many sounds

| # | Spec | Source | Lasse |
|---|---|---|---|
| AUDIO-104 | Estella plays at most 32 sounds at once, over the whole game. | `E:sdk/src/audio/Audio.ts:78`, `E:docs/astro/src/content/docs/assets/audio/mixer.mdx:58` | no: no limit |
| AUDIO-105 | When it is full, the sound with the lowest priority makes room. If all are more important, the new one isn't played. | `E:sdk/src/audio/Audio.ts:1126` | no |
| AUDIO-106 | With equal priority the oldest stops, so a machine gun stays audible. (The guide says the opposite; the code does this.) | `E:sdk/src/audio/Audio.ts:1111`, `E:docs/astro/src/content/docs/assets/audio/mixer.mdx:59` | no |
| AUDIO-107 | Music has priority 0 like everything else, unless told otherwise, so with 32 newer sounds it is the oldest and stops. | `E:sdk/src/audio/Audio.ts:1066`, `E:sdk/src/audio/Audio.ts:738` | yes: nothing is stopped |
| AUDIO-108 | In Godot the limit is per player only (AUDIO-021). A crowd of enemies that die at once plays them all. | `C:AudioStreamPlayer.max_polyphony`, `C:AudioStreamPlayer2D.max_polyphony` | no |

## Music

| # | Spec | Source | Lasse |
|---|---|---|---|
| AUDIO-109 | Whether a sound loops is set with the file at import, not in the player. | `M:tutorials/assets_pipeline/importing_audio_samples.rst:185`, `C:AudioStreamWAV.loop_mode` | differs: `playMusic` always loops, `play` never |
| AUDIO-110 | An Ogg or MP3 file can start its loop later (`loop_offset`, in seconds, 0 by default), so an intro is heard only once. `loop` itself is off by default. | `S:modules/vorbis/doc_classes/AudioStreamOggVorbis.xml:38`, `S:modules/vorbis/doc_classes/AudioStreamOggVorbis.xml:35`, `S:modules/mp3/doc_classes/AudioStreamMP3.xml:60`, `S:modules/mp3/doc_classes/AudioStreamMP3.xml:57` | no |
| AUDIO-111 | A WAV can loop between two points, forward, back and forth, or backward. The points are in samples, not seconds. | `C:AudioStreamWAV.loop_begin`, `C:AudioStreamWAV.LOOP_PINGPONG` | no |
| AUDIO-112 | Estella has one piece of music at a time. `playBGM` with `crossFade` fades the old one out while the new one fades in. | `E:docs/astro/src/content/docs/assets/audio/overview.mdx:51`, `E:sdk/src/audio/Audio.ts:735` | partly: one at a time, without fading |
| AUDIO-113 | Asking for the piece that is already playing starts it again. The game has to look first when a new room has the same music. | `E:sdk/src/audio/Audio.ts:726` | yes: the same |
| AUDIO-114 | If two pieces are asked for quickly, only the last one plays, whichever loads first. | `E:sdk/src/audio/Audio.ts:728` | yes |
| AUDIO-115 | Fades run on the game's frames, so they stand still with the game. | `E:sdk/src/audio/Audio.ts:1231` | no |
| AUDIO-116 | Godot has no function for fading: a tween moves `volume_db`. | `C:AudioStreamPlayer.volume_db`, `C:Tween.tween_property` | no |
| AUDIO-117 | `playLayers` plays several recordings of one piece (drums, bass, melody) in step, each with its own volume, so music can grow with the action. | `E:docs/astro/src/content/docs/assets/audio/overview.mdx:56`, `E:docs/astro/src/content/docs/assets/audio/overview.mdx:69` | no |
| AUDIO-118 | To start in step they are given a common start 0.03 seconds ahead. Starting them one after another doesn't do. | `E:sdk/src/audio/WebAudioBackend.ts:684` | no |
| AUDIO-119 | Godot has `AudioStreamSynchronized` for this: up to 32 recordings that start, seek and stop together, each with its own volume. It ends when the last one ends. | `S:modules/interactive_music/doc_classes/AudioStreamSynchronized.xml:49`, `S:modules/interactive_music/audio_stream_synchronized.cpp:203`, `S:modules/interactive_music/audio_stream_synchronized.cpp:231`, `S:modules/interactive_music/audio_stream_synchronized.cpp:259` | no |
| AUDIO-120 | `AudioStreamPlaylist` plays up to 64 recordings one after another, with an overlap of 0.3 seconds in which the old one fades out. It starts again at the end unless `loop` is off. | `S:modules/interactive_music/doc_classes/AudioStreamPlaylist.xml:48`, `S:modules/interactive_music/doc_classes/AudioStreamPlaylist.xml:34`, `S:modules/interactive_music/audio_stream_playlist.cpp:290`, `S:modules/interactive_music/audio_stream_playlist.cpp:356` | no |
| AUDIO-121 | With `shuffle` it is mixed anew at each start and each round. The last piece of one round can then be the first of the next. | `S:modules/interactive_music/audio_stream_playlist.cpp:217`, `S:modules/interactive_music/audio_stream_playlist.cpp:299`, `S:modules/interactive_music/audio_stream_playlist.cpp:196` | no |
| AUDIO-122 | `AudioStreamInteractive` holds several clips and a table of how to go from one to another, such as from calm to fight. A script only names the clip it wants. | `S:modules/interactive_music/doc_classes/AudioStreamInteractive.xml:7`, `S:modules/interactive_music/audio_stream_interactive.cpp:976` | no |
| AUDIO-123 | A change starts at once, at the next beat, at the next bar or at the end of the clip. Beats and bars need the clip's `bpm`; without it the change starts at once. | `S:modules/interactive_music/audio_stream_interactive.cpp:686`, `S:modules/interactive_music/audio_stream_interactive.cpp:690`, `S:modules/interactive_music/audio_stream_interactive.cpp:696`, `S:modules/interactive_music/audio_stream_interactive.cpp:708`, `S:modules/interactive_music/audio_stream_interactive.cpp:730` | no |
| AUDIO-124 | The new clip starts at its beginning or at the same place as the old one. If it is too short for that place, it starts at its beginning. | `S:modules/interactive_music/audio_stream_interactive.cpp:739`, `S:modules/interactive_music/audio_stream_interactive.cpp:748`, `S:modules/interactive_music/audio_stream_interactive.cpp:755` | no |
| AUDIO-125 | The fade is measured in beats, or in seconds if the clip has no `bpm`. Left to Godot, the old clip fades out when the new one starts at its beginning, and both cross when it starts at the same place. | `S:modules/interactive_music/audio_stream_interactive.cpp:720`, `S:modules/interactive_music/audio_stream_interactive.cpp:732`, `S:modules/interactive_music/audio_stream_interactive.cpp:660`, `S:modules/interactive_music/audio_stream_interactive.cpp:662` | no |
| AUDIO-126 | The most exact rule wins: from this clip to that one, then from this one to any, then from any to that one, then any to any. | `S:modules/interactive_music/audio_stream_interactive.cpp:644`, `S:modules/interactive_music/audio_stream_interactive.cpp:645`, `S:modules/interactive_music/audio_stream_interactive.cpp:646`, `S:modules/interactive_music/audio_stream_interactive.cpp:647` | no |
| AUDIO-127 | A short clip can be played in between, such as a drum roll. The new clip starts when it is over. | `S:modules/interactive_music/audio_stream_interactive.cpp:801`, `S:modules/interactive_music/audio_stream_interactive.cpp:833` | no |
| AUDIO-128 | A clip can go on to another by itself at its end, or back to the one that was playing before. | `S:modules/interactive_music/audio_stream_interactive.cpp:622`, `S:modules/interactive_music/audio_stream_interactive.cpp:667`, `S:modules/interactive_music/audio_stream_interactive.cpp:790` | no |
| AUDIO-129 | An interactive piece can't be moved to another second, and always gives 0 as its position. | `S:modules/interactive_music/audio_stream_interactive.cpp:850`, `S:modules/interactive_music/audio_stream_interactive.cpp:1029` | no |
| AUDIO-130 | Music should go on when the room changes, so its player mustn't be in the room. | `C:AudioStreamPlayer.finished`, `C:AudioStreamPlayer.stream_paused` | yes: `AudioPlayer` belongs to the game |

## In time with the music

| # | Spec | Source | Lasse |
|---|---|---|---|
| AUDIO-131 | What `play()` starts is heard a little later: at the next block of the mix, plus the way to the speakers. | `M:tutorials/audio/sync_with_audio.rst:33`, `C:AudioServer.get_output_latency` | yes: also so, but it can't be asked |
| AUDIO-132 | `get_playback_position()` moves in jumps, a block at a time. Adding `AudioServer.get_time_since_last_mix()` makes it smooth. | `C:AudioStreamPlayer.get_playback_position`, `M:tutorials/audio/sync_with_audio.rst:90` | no: the position can't be asked |
| AUDIO-133 | With several sounds in one player it is the position of the newest one. | `S:scene/audio/audio_stream_player_internal.cpp:296` | no |
| AUDIO-134 | What is heard now is: position + time since the last mix − output latency. | `M:tutorials/audio/sync_with_audio.rst:112` | no |
| AUDIO-135 | That value can go back a little. A game ignores one that is smaller than the last. | `M:tutorials/audio/sync_with_audio.rst:118` | no |
| AUDIO-136 | Counting along with the game's own clock is smoother and fine for a few minutes. Over a longer time it drifts from the music. | `M:tutorials/audio/sync_with_audio.rst:83`, `M:tutorials/audio/sync_with_audio.rst:85` | no |
| AUDIO-137 | `get_output_latency()` is slow, so not for every frame. | `C:AudioServer.get_output_latency` | no |

## Files

| # | Spec | Source | Lasse |
|---|---|---|---|
| AUDIO-138 | Godot takes WAV, Ogg Vorbis and MP3. Short effects are best as WAV, music and speech as Ogg; MP3 costs less work to play than Ogg, useful on phones and the web. | `M:tutorials/assets_pipeline/importing_audio_samples.rst:9`, `M:tutorials/assets_pipeline/importing_audio_samples.rst:59` | partly: whatever the browser can decode |
| AUDIO-139 | One second is 88 KB as WAV (16 bit, mono), 24 KB as MP3 (192 kbit/s) and 16 KB as Ogg (128 kbit/s). | `M:tutorials/assets_pipeline/importing_audio_samples.rst:37`, `M:tutorials/assets_pipeline/importing_audio_samples.rst:43`, `M:tutorials/assets_pipeline/importing_audio_samples.rst:45` | yes: files stay as they are |
| AUDIO-140 | Once decoded, size on disk no longer matters: three minutes of stereo take about 69 MB of memory. | `E:docs/astro/src/content/docs/assets/audio/import.mdx:25`, `E:sdk/src/audio/audioStreaming.ts:7` | yes: everything is decoded, also music |
| AUDIO-141 | So Estella plays files of 30 seconds or more straight from the file, without decoding it all. If the length can't be read, 600 KB counts as long. | `E:sdk/src/audio/audioStreaming.ts:17`, `E:sdk/src/audio/audioStreaming.ts:20` | no |
| AUDIO-142 | Such a sound can't loop without a gap, and can't play twice at once: the second play ends the first. | `E:docs/astro/src/content/docs/assets/audio/import.mdx:28`, `E:sdk/src/audio/WebAudioBackend.ts:616` | no |
| AUDIO-143 | An MP3 begins with about 1/40 second of silence, and has some at the end. That makes effects late and leaves a hole in loops. Estella notes the true length when exporting and skips the silence. | `E:docs/astro/src/content/docs/assets/audio/import.mdx:38` | no: music from an MP3 would have a gap |
| AUDIO-144 | Estella keeps decoded sounds up to 32 MB, and drops the ones unused for longest. | `E:docs/astro/src/content/docs/assets/audio/overview.mdx:33` | differs: everything is kept |
| AUDIO-145 | `decodeAudioData` uses up the bytes it is given, so it gets a copy. | `E:sdk/src/audio/WebAudioBackend.ts:566` | yes |
| AUDIO-146 | Importing a WAV can cut silence off both ends (below −50 dB) and make it as loud as possible (`normalize`). Both are off by default. | `C:ResourceImporterWAV.edit/trim`, `C:ResourceImporterWAV.edit/normalize` | no |
| AUDIO-147 | One channel is enough for most effects and voices, and halves the size. | `M:tutorials/assets_pipeline/importing_audio_samples.rst:296`, `C:ResourceImporterWAV.force/mono` | yes: for sounds made in code |
| AUDIO-148 | By default Godot compresses WAV files (Quite OK Audio) with little loss. | `C:ResourceImporterWAV.compress/mode` | no |
| AUDIO-149 | `AudioStreamGenerator` plays sound that a script computes while playing, with 0.5 seconds in store. On the web not as a sample. | `C:AudioStreamGenerator.buffer_length`, `M:tutorials/export/exporting_for_web.rst:119` | partly: `synthesize` computes the whole sound first |

**Easy to get wrong**
- Trying sound on the developer's own page, where a click has always come first, and never noticing that it is silent for others (AUDIO-001).
- Building on effects in Godot and finding them gone in the browser (AUDIO-006).
- Using decibels as if they were percent: −50 is almost silent, not half (AUDIO-042).
- Decoding all music when the game starts (AUDIO-140).
- An MP3 for a loop that has to be seamless (AUDIO-143).

**Godot and Estella differ**
- Volume: decibels in Godot (AUDIO-042), 0 to 1 in Estella (E:docs/assets/audio/overview.mdx, line 101).
- Effects on the web: Estella's work in the browser (AUDIO-076), Godot's need the slower Stream (AUDIO-012).
- Where sounds are heard from: Godot takes the middle of the screen (AUDIO-077), Estella needs a listener (AUDIO-090).
- When a player gets a second sound: Godot cuts off its first (AUDIO-021). In Estella `playSFX` overlaps, up to the limit for the whole game (AUDIO-104).
- A sound inside a cave: Godot has areas for it (AUDIO-087). Estella's pages describe nothing like it.

## Covered

- **Catalogued:** `AudioStreamPlayer`, `AudioStreamPlayer2D`, `AudioListener2D`, `AudioServer`, `AudioBusLayout`, `AudioStream`, `AudioStreamPlayback`, `AudioStreamPolyphonic`, `AudioStreamPlaybackPolyphonic`, `AudioStreamRandomizer`, `AudioStreamWAV`, `AudioStreamGenerator`, `AudioStreamOggVorbis` and `AudioStreamMP3` (their loops), `AudioStreamInteractive`, `AudioStreamPlaylist` and `AudioStreamSynchronized` (in short), `ResourceImporterWAV`, the effects on buses (the usual ones in detail, the others by name), the audio parts of `Area2D` and `ProjectSettings`; the manual's pages on buses, effects, streams, timing, importing and (its audio part) exporting for the web; Estella's five audio pages and its audio code for the web; Godot's code for the players, the mixer, the randomizer and samples in browsers.
- **Left out:** `AudioStreamPlayer3D`, `AudioListener3D` (3D); microphone, `AudioEffectCapture`, `AudioEffectRecord` (recording, not a game's basics); text to speech (its own topic); `AudioEffectLimiter` (outdated); `AudioSample`, `AudioSamplePlayback`, `AudioStreamPlaybackResampled`, `AudioEffectInstance` (inner workings); surround sound (desktop); Estella's player for mini-game apps (not a browser); its sound event editor and generated clips (belong to the editor). **Not reached, as it wasn't in the sources:** the code that decodes Ogg and MP3, so whether their loops have a gap isn't said.
