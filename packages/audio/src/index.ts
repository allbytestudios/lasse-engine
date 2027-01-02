export { synthesize, type Note } from "./synth";

/** Mono samples from -1 to 1, an encoded audio file, or where to download one. Matches the assets package's `SoundSource`. */
export type SoundData = { samples: Float32Array; sampleRate: number } | { file: ArrayBuffer } | { url: string };

export interface SoundOptions {
  /** From -1 (left) to 1 (right). Default 0. */
  side?: number;
  /** Which of the volumes in `setVolume` counts for it. Default "effects", and "music" for music. */
  group?: string;
  /** 2 is twice as fast and an octave higher. Default 1. */
  speed?: number;
}

/** A sound that goes on and on. `key` says which one it is from one call to the next. */
export interface Loop extends SoundOptions { key: unknown; name: string; volume: number }

/** Something that plays, with its own volume. */
interface Playing { gain: GainNode; side: StereoPannerNode; stop(): void }

/** Changes of volume take about this long, in seconds, because a jump can be heard as a click. */
const SOFT = 0.02;

/** Plays sound effects, sounds that go on, and one piece of music at a time. */
export class AudioPlayer {
  private context: AudioContext | undefined;
  private master: GainNode | undefined;
  private readonly buffers = new Map<string, Promise<AudioBuffer>>();
  private readonly groups = new Map<string, GainNode>();
  private readonly volumes = new Map<string, number>();
  private readonly loops = new Map<unknown, { name: string; playing?: Playing }>();
  private music: { name: string; volume: number; fade: number; group: string } | undefined;
  private track: Playing | undefined;
  private isMuted = false;
  private isPaused = false;

  constructor(private readonly sounds: Readonly<Record<string, SoundData>>) {}

  /** Browsers only allow sound after a click, a tap or a key: call this from one. Safe to call every time. */
  unlock(): void {
    if (!this.context) {
      this.context = new AudioContext();
      this.master = this.context.createGain();
      this.master.gain.value = this.isMuted ? 0 : 1;
      this.master.connect(this.context.destination);
      if (this.music) void this.startMusic();
    }
    // A call or another app interrupts it on a phone, which is another state than `suspended`, and it doesn't go on by itself.
    if (this.context.state !== "running" && this.context.state !== "closed" && !this.isPaused) this.hold(false);
  }

  /** Plays a sound effect once. Does nothing before `unlock`. */
  play(name: string, volume = 1, { wait = 0, ...options }: SoundOptions & { /** Begins so many seconds from now. */ wait?: number } = {}): void {
    if (!this.context) return;
    const at = this.context.currentTime + wait;
    // One that is late because it had to be decoded first begins at once.
    void this.source(name, volume, options).then((made) => made?.source.start(wait > 0 ? at : 0), reportError);
  }

  /** The sounds that go on now, each time all of them: new ones start, others change, and those that are missing stop. */
  setLoops(wanted: readonly Loop[]): void {
    const { context } = this;
    if (!context) return;
    for (const [key, { name, playing }] of this.loops) {
      if (wanted.some((one) => one.key === key && one.name === name)) continue;
      this.loops.delete(key);
      if (playing) this.fadeOut(playing, 0.3);
    }
    for (const { key, name, volume, ...options } of wanted) {
      const known = this.loops.get(key);
      if (known) {
        known.playing?.gain.gain.setTargetAtTime(volume, context.currentTime, SOFT);
        known.playing?.side.pan.setTargetAtTime(options.side ?? 0, context.currentTime, SOFT);
        continue;
      }
      const entry: { name: string; playing?: Playing } = { name };
      this.loops.set(key, entry);
      void this.source(name, volume, options).then((made) => {
        if (!made || this.loops.get(key) !== entry) return; // stopped while decoding
        made.source.loop = true;
        made.source.start();
        entry.playing = made;
      }, reportError);
    }
  }

  /** Loops a track, starting as soon as audio is unlocked. With `fade`, it gets louder over this many seconds, and the one before it softer. */
  playMusic(name: string, volume = 0.4, { fade = 0, group = "music" }: { fade?: number; group?: string } = {}): void {
    this.stopMusic(fade);
    this.music = { name, volume, fade, group };
    if (this.context) void this.startMusic();
  }

  stopMusic(fade = 0): void {
    this.music = undefined;
    if (this.track) this.fadeOut(this.track, fade);
    this.track = undefined;
  }

  /** How loud one sort of sound is, from 0 to 1. */
  setVolume(group: string, volume: number): void {
    this.volumes.set(group, volume);
    if (this.context) this.groups.get(group)?.gain.setTargetAtTime(volume, this.context.currentTime, SOFT);
  }

  get muted(): boolean {
    return this.isMuted;
  }

  set muted(muted: boolean) {
    this.isMuted = muted;
    // A short fade avoids a click.
    if (this.context) this.master!.gain.setTargetAtTime(muted ? 0 : 1, this.context.currentTime, SOFT);
  }

  /** Holds all sound, including sounds played meanwhile, until it is unpaused. */
  setPaused(paused: boolean): void {
    if (paused === this.isPaused) return;
    this.isPaused = paused;
    this.hold(paused);
  }

  private hold(still: boolean): void {
    const { context } = this;
    if (!context) return;
    (still ? context.suspend() : context.resume()).catch((error: unknown) => {
      // A game can be closed while its sound is still starting. That isn't a mistake.
      if (context.state !== "closed") reportError(error);
    });
  }

  destroy(): void {
    this.stopMusic();
    this.setLoops([]);
    void this.context?.close();
    this.context = undefined;
  }

  private async startMusic(): Promise<void> {
    const music = this.music!, sound = this.sounds[music.name];
    try {
      let track: Playing;
      if (sound && "url" in sound) track = this.stream(sound.url, music.group);
      else {
        const made = await this.source(music.name, 0, music);
        if (!made || this.music !== music) return; // stopped or changed while decoding
        made.source.loop = true;
        made.source.start();
        track = made;
      }
      this.track = track;
      const { gain } = track.gain, { currentTime } = this.context!;
      gain.setValueAtTime(music.fade > 0 ? 0 : music.volume, currentTime);
      if (music.fade > 0) gain.linearRampToValueAtTime(music.volume, currentTime + music.fade);
    } catch (error) {
      reportError(error);
    }
  }

  /** Plays a long file while it is downloading. Decoded at once, three minutes of music would take about 70 MB. */
  private stream(url: string, group: string): Playing {
    const element = new Audio(url);
    element.loop = true;
    const source = this.context!.createMediaElementSource(element), made = this.connect(source, 0, { group });
    element.play().catch((error: unknown) => {
      // Stopping it before it began isn't a mistake.
      if ((error as Error).name !== "AbortError") reportError(error);
    });
    return { ...made, stop: () => {
      element.pause();
      element.removeAttribute("src");
      element.load();
      source.disconnect();
    } };
  }

  private fadeOut({ gain: { gain }, stop }: Playing, seconds: number): void {
    const { currentTime } = this.context!;
    if (seconds <= 0) return stop();
    gain.cancelScheduledValues(currentTime);
    gain.setValueAtTime(gain.value, currentTime);
    gain.linearRampToValueAtTime(0, currentTime + seconds);
    setTimeout(stop, seconds * 1000 + 50);
  }

  private async source(name: string, volume: number, options: SoundOptions): Promise<(Playing & { source: AudioBufferSourceNode }) | undefined> {
    const buffer = await this.buffer(name);
    if (!this.context) return undefined; // destroyed while decoding
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = options.speed ?? 1;
    return { ...this.connect(source, volume, options), source, stop: () => source.stop() };
  }

  private connect(source: AudioNode, volume: number, { side = 0, group = "effects" }: SoundOptions): Omit<Playing, "stop"> {
    const context = this.context!, gain = context.createGain(), panner = context.createStereoPanner();
    gain.gain.value = volume;
    panner.pan.value = side;
    source.connect(gain).connect(panner).connect(this.group(group));
    return { gain, side: panner };
  }

  private group(name: string): GainNode {
    let group = this.groups.get(name);
    if (!group) {
      group = this.context!.createGain();
      group.gain.value = this.volumes.get(name) ?? 1;
      group.connect(this.master!);
      this.groups.set(name, group);
    }
    return group;
  }

  private buffer(name: string): Promise<AudioBuffer> {
    let buffer = this.buffers.get(name);
    if (!buffer) {
      buffer = this.decode(name);
      this.buffers.set(name, buffer);
      // A download that failed can be tried again.
      buffer.catch(() => this.buffers.delete(name));
    }
    return buffer;
  }

  private async decode(name: string): Promise<AudioBuffer> {
    const sound = this.sounds[name];
    if (!sound) throw new Error(`No sound named "${name}"`);
    const context = this.context!;
    if ("url" in sound) {
      const response = await fetch(sound.url);
      if (!response.ok) throw new Error(`Could not load sound "${name}": ${response.status}`);
      return context.decodeAudioData(await response.arrayBuffer());
    }
    // decodeAudioData takes ownership of its input, so hand it a copy.
    if ("file" in sound) return context.decodeAudioData(sound.file.slice(0));
    const buffer = context.createBuffer(1, sound.samples.length, sound.sampleRate);
    buffer.getChannelData(0).set(sound.samples);
    return buffer;
  }
}
