# Soundscape Presets

Nine seeded arrangements for the Web Audio API. Notes, rhythm, textures, reverb and timed accents are synthesized locally. No sample packs are required.

Run `python3 -m http.server 8000 --bind 127.0.0.1` in this directory and open [the player](http://127.0.0.1:8000). Select a preset and a seed, then press **Play**. **Stop** cancels playback even if rendering is still underway. Save the same 20-second clip with **Save WAV**. The playback slider starts at 18% and tops out at 50%. It leaves the exported samples unchanged.

## Use the engine

```js
import { renderWav } from './engine.js';
const { wav, peak, rms } = await renderWav('Harp', 10, 0.42);
const sound = new Blob([wav], {type: 'audio/wav'});
```

Use an integer duration of 1–60 seconds and a fractional seed in [0, 1). The player divides its displayed seed by one million. Output is 44.1 kHz stereo 16-bit PCM with a short fade at the end and a peak limit of 0.85. A fixed seed repeats the note sequence. Rounding in the Web Audio engine can still change individual samples. The player saves the exact buffer used for playback.

## License

MIT.
