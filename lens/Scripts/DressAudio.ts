// The Lens's sounds: one voice per cue, plus the looping music. The cues
// were generated with CLAD's /build-sfx and the music with /build-music
// (dress-lens/tempAssetGen holds the scripts), so all of it is synthesised
// and carries no licence.
//
// Any script plays a cue with DressAudio.play("TearFree"). It is a static
// call so the seven exhibits don't each need the bank wired to them; before
// the bank has started, and in a scene without one, it does nothing.
//
// SPECS plays every AudioComponent in LowPower mode unless a script says
// otherwise, which adds a lag you can hear after a pinch. Cues that answer
// a hand get LowLatency; the rest keep LowPower to save the battery.
// Runs in SPECS 27 Preview (Lens Studio 5.25.0).

export type Sound =
  | "HemHover"
  | "FabricPull"
  | "TearFree"
  | "GarmentSettle"
  | "TurnSwish"
  | "LabelFound"
  | "PanelOpen"
  | "PanelClose"
  | "QuoteReady"
  | "OrderConfirmed"
  | "OrderProblem"
  | "Shutter"
  | "MirrorReveal"
  | "DressReturn"
  | "LookCapture"
  | "MatchFound"
  | "NoMatch";

// requireAsset takes a literal path: the bundler reads it to pack the file.
const TRACKS: { [name in Sound]: AudioTrackAsset } = {
  HemHover: requireAsset("../../GeneratedSFX/HemHover.wav") as AudioTrackAsset,
  FabricPull: requireAsset("../../GeneratedSFX/FabricPull.wav") as AudioTrackAsset,
  TearFree: requireAsset("../../GeneratedSFX/TearFree.wav") as AudioTrackAsset,
  GarmentSettle: requireAsset("../../GeneratedSFX/GarmentSettle.wav") as AudioTrackAsset,
  TurnSwish: requireAsset("../../GeneratedSFX/TurnSwish.wav") as AudioTrackAsset,
  LabelFound: requireAsset("../../GeneratedSFX/LabelFound.wav") as AudioTrackAsset,
  PanelOpen: requireAsset("../../GeneratedSFX/PanelOpen.wav") as AudioTrackAsset,
  PanelClose: requireAsset("../../GeneratedSFX/PanelClose.wav") as AudioTrackAsset,
  QuoteReady: requireAsset("../../GeneratedSFX/QuoteReady.wav") as AudioTrackAsset,
  OrderConfirmed: requireAsset("../../GeneratedSFX/OrderConfirmed.wav") as AudioTrackAsset,
  OrderProblem: requireAsset("../../GeneratedSFX/OrderProblem.wav") as AudioTrackAsset,
  Shutter: requireAsset("../../GeneratedSFX/Shutter.wav") as AudioTrackAsset,
  MirrorReveal: requireAsset("../../GeneratedSFX/MirrorReveal.wav") as AudioTrackAsset,
  DressReturn: requireAsset("../../GeneratedSFX/DressReturn.wav") as AudioTrackAsset,
  LookCapture: requireAsset("../../GeneratedSFX/LookCapture.wav") as AudioTrackAsset,
  MatchFound: requireAsset("../../GeneratedSFX/MatchFound.wav") as AudioTrackAsset,
  NoMatch: requireAsset("../../GeneratedSFX/NoMatch.wav") as AudioTrackAsset,
};
const MUSIC = requireAsset("../../GeneratedSFX/SalonAmbience.wav") as AudioTrackAsset;

// Cues that answer the wearer's hand directly.
const REACTIVE: Sound[] = ["HemHover", "FabricPull", "TearFree", "TurnSwish", "PanelOpen", "PanelClose", "Shutter", "LookCapture"];

@component
export class DressAudio extends BaseScriptComponent {
  @input
  @hint("Volume of the looping music, 0 to 1; 0 leaves it off")
  musicVolume: number = 0.22;

  private static bank: DressAudio | null = null;
  private voices: { [name: string]: AudioComponent } = {};

  onAwake() {
    this.createEvent("OnStartEvent").bind(() => {
      const host = this.getSceneObject();
      for (const name of Object.keys(TRACKS) as Sound[]) {
        const voice = host.createComponent("Component.AudioComponent") as AudioComponent;
        voice.audioTrack = TRACKS[name];
        voice.playbackMode = REACTIVE.indexOf(name) >= 0 ? Audio.PlaybackMode.LowLatency : Audio.PlaybackMode.LowPower;
        this.voices[name] = voice;
      }
      if (this.musicVolume > 0) {
        const music = host.createComponent("Component.AudioComponent") as AudioComponent;
        music.audioTrack = MUSIC;
        music.volume = this.musicVolume;
        music.playbackMode = Audio.PlaybackMode.LowPower;
        music.play(-1);
      }
      DressAudio.bank = this;
    });
    this.createEvent("OnDestroyEvent").bind(() => {
      if (DressAudio.bank === this) DressAudio.bank = null;
    });
  }

  // Plays a cue once, from its start if it was still sounding.
  static play(name: Sound, volume: number = 1) {
    const bank = DressAudio.bank;
    const voice = bank ? bank.voices[name] : null;
    if (!voice) return;
    voice.volume = volume;
    voice.play(1);
  }
}
