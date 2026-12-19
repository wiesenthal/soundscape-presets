import { PRESETS, renderWav } from "./engine.js";
const $ = (id) => document.getElementById(id);
const preset = $("preset"),
  seed = $("seed"),
  volume = $("level"),
  play = $("play"),
  save = $("save"),
  state = $("state");
for (const [key, p] of Object.entries(PRESETS))
  preset.add(new Option(key + " · " + p.bpm + " BPM", key));
const audio = new Audio();
function gain() {
  audio.volume = Math.min(0.5, Math.max(0, Number(volume.value) / 100));
}
volume.oninput = gain;
gain();
let href = "",
  revision = 0;
function stop() {
  revision++;
  audio.pause();
  audio.currentTime = 0;
  play.textContent = "Play";
  save.disabled = false;
  state.textContent = "Stopped";
}
function reset() {
  stop();
  audio.removeAttribute("src");
  if (href) URL.revokeObjectURL(href);
  href = "";
  draw(null);
  state.textContent = "Ready";
}
preset.onchange = seed.oninput = reset;
audio.onended = stop;
window.addEventListener("pagehide", reset);
function draw(bytes) {
  const ctx = document.querySelector("canvas").getContext("2d");
  const samples = bytes ? new Int16Array(bytes, 44) : null;
  ctx.clearRect(0, 0, 960, 185);
  ctx.fillStyle = "#f2c288";
  for (let i = 0; i < 240; i++) {
    let amp = 0;
    if (samples)
      for (
        let j = ((i * samples.length) / 240) | 0;
        j < ((i + 1) * samples.length) / 240;
        j += 5
      )
        amp = Math.max(amp, Math.abs(samples[j]) / 32768);
    const h = samples ? Math.max(3, amp * 200) : 3;
    ctx.fillRect(i * 4, 92 - h / 2, 2, h);
  }
}
draw(null);
async function act(listen) {
  if (play.textContent === "Stop") {
    stop();
    return;
  }
  if (!seed.value || !seed.reportValidity()) {
    state.textContent = "Choose a seed from 1 to 999999";
    return;
  }
  const id = ++revision;
  save.disabled = true;
  play.textContent = "Stop";
  try {
    if (!href) {
      state.textContent = "Rendering locally…";
      const { wav } = await renderWav(
        preset.value,
        20,
        Number(seed.value) / 1000000,
      );
      if (id !== revision) return;
      draw(wav);
      href = URL.createObjectURL(new Blob([wav], { type: "audio/wav" }));
      audio.src = href;
    }
    if (listen) {
      await audio.play();
      if (id === revision) state.textContent = "Playing · 20 s";
    } else {
      const link = document.createElement("a");
      link.href = href;
      link.download = preset.value + "-" + seed.value + ".wav";
      link.click();
      stop();
      state.textContent = "WAV prepared";
    }
  } catch (e) {
    if (id === revision) {
      stop();
      state.textContent = "Audio unavailable. Try a different browser.";
    }
  }
}
play.onclick = () => act(true);
save.onclick = () => act(false);
