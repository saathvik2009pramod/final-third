import type { Settings } from "./settings.ts";
export class Sound {
  private ctx: AudioContext | null = null;
  private gain: GainNode | null = null;
  private crowd: GainNode | null = null;
  constructor(private settings: Settings) {}
  init() {
    try {
      if (!this.ctx) {
        this.ctx = new AudioContext();
        this.gain = this.ctx.createGain();
        this.gain.connect(this.ctx.destination);
        const n = this.ctx.createBuffer(
            1,
            this.ctx.sampleRate * 2,
            this.ctx.sampleRate,
          ),
          a = n.getChannelData(0);
        let smooth = 0;
        for (let i = 0; i < a.length; i++) {
          smooth = 0.95 * smooth + 0.05 * (Math.random() * 2 - 1);
          a[i] = smooth;
        }
        const noise = this.ctx.createBufferSource();
        noise.buffer = n;
        noise.loop = true;
        this.crowd = this.ctx.createGain();
        this.crowd.gain.value = 0;
        noise.connect(this.crowd).connect(this.gain);
        noise.start();
      }
      void this.ctx.resume();
      this.update();
    } catch {
      /* audio unsupported */
    }
  }
  update() {
    if (this.gain)
      this.gain.gain.value = this.settings.muted ? 0 : this.settings.volume;
  }
  playing(on: boolean) {
    if (this.crowd && this.ctx)
      this.crowd.gain.setTargetAtTime(on ? 0.22 : 0, this.ctx.currentTime, 0.2);
  }
  tone(f: number, d = 0.13, type: OscillatorType = "sine", vol = 0.16) {
    const c = this.ctx;
    if (!c || !this.gain) return;
    const o = c.createOscillator(),
      g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, c.currentTime);
    o.frequency.exponentialRampToValueAtTime(
      Math.max(34, f * 0.6),
      c.currentTime + d,
    );
    g.gain.setValueAtTime(vol, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + d);
    o.connect(g).connect(this.gain);
    o.start();
    o.stop(c.currentTime + d);
  }
  event(event: string) {
    if (event === "GOAL!") {
      this.tone(440, 0.7, "triangle", 0.24);
      this.tone(660, 0.65, "triangle", 0.15);
    } else if (event === "POST" || event === "CROSSBAR")
      this.tone(850, 0.16, "triangle");
    else if (event === "PLAY" || event === "FULL TIME" || event === "KICK OFF")
      this.tone(1800, 0.25, "sine", 0.1);
    else this.tone(100, 0.11, "triangle", 0.15);
  }
}
