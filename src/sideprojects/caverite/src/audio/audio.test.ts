import { describe, expect, it } from "vitest";

import {
  allMusicAssets,
  allMusicDefinitions,
  allSfxAssets,
  allSfxDefinitions,
  AIR_WIND_FADE_IN_SECONDS,
  airWindFadeVolume,
  applySoundCue,
  createPhaserMusicPlayer,
  createPhaserSoundPlayer,
  createRecordingMusicPlayer,
  createRecordingSoundPlayer,
  createSilentMusicPlayer,
  createSilentSoundPlayer,
  createSpeedLoopSyncState,
  iceGlideVolume,
  intensityFromSpeed,
  MUSIC_CATALOG,
  MUSIC_IDS,
  musicDefinition,
  preloadAudio,
  preloadMusic,
  preloadSfx,
  SFX_CATALOG,
  SFX_IDS,
  sfxIdForPlayerEvent,
  sfxDefinition,
  soundCueForPlayerEvent,
  syncSpeedLoopVolumes,
  wallSlideVolume,
} from "@/audio";
import {
  DEFAULT_LEVEL_MUSIC_ID,
  LEVEL_IDS,
  LEVELS,
} from "@/game/levels";
import { DEFAULT_PLAYER_CONFIG, PLAYER_EVENTS } from "@/player";

describe("SFX catalog", () => {
  it("covers every SFX id exactly once", () => {
    expect(allSfxDefinitions()).toHaveLength(SFX_IDS.length);
    for (const id of SFX_IDS) {
      const definition = SFX_CATALOG[id];
      expect(definition.id).toBe(id);
      expect(definition.assets.length).toBeGreaterThan(0);
      for (const asset of definition.assets) {
        expect(asset.key.length).toBeGreaterThan(0);
        expect(asset.url).toMatch(/^\/assets\/sfx\/.+\.wav$/);
      }
    }
  });

  it("maps every player event to a catalogued SFX cue", () => {
    for (const event of PLAYER_EVENTS) {
      const cue = soundCueForPlayerEvent(event);
      expect(SFX_IDS).toContain(cue.id);
      expect(sfxDefinition(cue.id).id).toBe(cue.id);
      expect(sfxIdForPlayerEvent(event)).toBe(cue.id);
    }
  });

  it("maps wall-slide transitions to start/stop of the looped wallSlide SFX", () => {
    expect(soundCueForPlayerEvent("wallSlideStart")).toEqual({
      action: "start",
      id: "wallSlide",
    });
    expect(soundCueForPlayerEvent("wallSlideStop")).toEqual({
      action: "stop",
      id: "wallSlide",
    });
    expect(sfxDefinition("wallSlide").loop).toBe(true);
    expect(sfxDefinition("wallSlide").assets[0].url).toBe(
      "/assets/sfx/wall-slide.wav",
    );
  });

  it("maps ice-glide transitions to start/stop of the looped iceGlide SFX", () => {
    expect(soundCueForPlayerEvent("iceGlideStart")).toEqual({
      action: "start",
      id: "iceGlide",
    });
    expect(soundCueForPlayerEvent("iceGlideStop")).toEqual({
      action: "stop",
      id: "iceGlide",
    });
    expect(sfxDefinition("iceGlide").loop).toBe(true);
    expect(sfxDefinition("iceGlide").assets[0].url).toBe(
      "/assets/sfx/ice-glide.wav",
    );
  });

  it("maps air-wind transitions to start/stop of the looped airWind SFX", () => {
    expect(soundCueForPlayerEvent("airWindStart")).toEqual({
      action: "start",
      id: "airWind",
    });
    expect(soundCueForPlayerEvent("airWindStop")).toEqual({
      action: "stop",
      id: "airWind",
    });
    expect(sfxDefinition("airWind").loop).toBe(true);
    expect(sfxDefinition("airWind").assets[0].url).toBe(
      "/assets/sfx/air-wind.wav",
    );
  });

  it("registers five round-robin run step assets under run/", () => {
    const run = sfxDefinition("run");
    expect(run.assets).toHaveLength(5);
    expect(run.assets.map((asset) => asset.url)).toEqual([
      "/assets/sfx/run/step-1.wav",
      "/assets/sfx/run/step-2.wav",
      "/assets/sfx/run/step-3.wav",
      "/assets/sfx/run/step-4.wav",
      "/assets/sfx/run/step-5.wav",
    ]);
  });

  it("registers five round-robin climb step assets under climb/", () => {
    const climb = sfxDefinition("climb");
    expect(climb.assets).toHaveLength(5);
    expect(climb.assets.map((asset) => asset.url)).toEqual([
      "/assets/sfx/climb/step-1.wav",
      "/assets/sfx/climb/step-2.wav",
      "/assets/sfx/climb/step-3.wav",
      "/assets/sfx/climb/step-4.wav",
      "/assets/sfx/climb/step-5.wav",
    ]);
  });
});

describe("Music catalog", () => {
  it("covers every music id exactly once", () => {
    expect(allMusicDefinitions()).toHaveLength(MUSIC_IDS.length);
    for (const id of MUSIC_IDS) {
      const definition = MUSIC_CATALOG[id];
      expect(definition.id).toBe(id);
      expect(definition.asset.key.length).toBeGreaterThan(0);
      expect(definition.asset.url).toMatch(/^\/assets\/music\/.+\.wav$/);
      expect(definition.volume).toBeGreaterThan(0);
      expect(definition.volume).toBeLessThanOrEqual(1);
    }
  });

  it("registers mystery1 against the existing mysery1 asset", () => {
    expect(musicDefinition("mystery1").asset).toEqual({
      key: "music-mystery1",
      url: "/assets/music/mysery1.wav",
    });
  });

  it("assigns a catalogued track to every level", () => {
    for (const levelId of LEVEL_IDS) {
      const { musicId } = LEVELS[levelId];
      expect(MUSIC_IDS).toContain(musicId);
      expect(musicDefinition(musicId).id).toBe(musicId);
    }
    expect(DEFAULT_LEVEL_MUSIC_ID).toBe("mystery1");
  });
});

describe("SoundPlayer adapters", () => {
  it("preloads every catalogued asset including run and climb variants", () => {
    const loaded: Array<{ key: string; url: string }> = [];
    preloadSfx({
      audio(key, url) {
        loaded.push({ key, url });
      },
    });

    expect(loaded).toEqual(
      allSfxAssets().map((asset) => ({
        key: asset.key,
        url: asset.url,
      })),
    );
    expect(loaded.filter((entry) => entry.key.startsWith("sfx-run-"))).toHaveLength(
      5,
    );
    expect(
      loaded.filter((entry) => entry.key.startsWith("sfx-climb-step-")),
    ).toHaveLength(5);
    expect(loaded.some((entry) => entry.key === "sfx-wall-slide")).toBe(true);
    expect(loaded.some((entry) => entry.key === "sfx-ice-glide")).toBe(true);
    expect(loaded.some((entry) => entry.key === "sfx-air-wind")).toBe(true);
  });

  it("plays through the Phaser adapter with catalog volume", () => {
    const played: Array<{ key: string; volume?: number; loop?: boolean }> = [];
    const player = createPhaserSoundPlayer({
      play(key, config) {
        if (config?.volume === undefined) {
          played.push({ key });
          return true;
        }
        const entry: { key: string; volume?: number; loop?: boolean } = {
          key,
          volume: config.volume,
        };
        if (config.loop !== undefined) {
          entry.loop = config.loop;
        }
        played.push(entry);
        return true;
      },
      add() {
        throw new Error("one-shots must not use add()");
      },
      stopByKey() {
        // unused
      },
    });

    player.play("jump");
    expect(played).toEqual([
      {
        key: sfxDefinition("jump").assets[0].key,
        volume: sfxDefinition("jump").volume,
      },
    ]);
  });

  it("starts and stops looped SFX via a stable add() instance", () => {
    const plays: Array<{ volume?: number; loop?: boolean }> = [];
    const volumes: number[] = [];
    let stopCount = 0;
    let addCount = 0;
    const player = createPhaserSoundPlayer({
      play() {
        throw new Error("loops must not use play(key)");
      },
      add(key) {
        addCount += 1;
        expect(key).toBe("sfx-wall-slide");
        return {
          play(config?: { volume?: number; loop?: boolean }) {
            const entry: { volume?: number; loop?: boolean } = {};
            if (config?.volume !== undefined) {
              entry.volume = config.volume;
            }
            if (config?.loop !== undefined) {
              entry.loop = config.loop;
            }
            plays.push(entry);
            return true;
          },
          stop() {
            stopCount += 1;
          },
          setVolume(volume: number) {
            volumes.push(volume);
          },
        };
      },
      stopByKey() {
        throw new Error("loops must stop the instance, not stopByKey");
      },
    });

    player.start("wallSlide", 0);
    player.start("wallSlide", 0);
    expect(addCount).toBe(1);
    expect(plays).toEqual([{ volume: 0, loop: true }]);

    player.setVolume("wallSlide", 0.2);
    expect(volumes).toEqual([0.2]);

    player.stop("wallSlide");
    player.stop("wallSlide");
    expect(stopCount).toBe(1);

    // Second airtime must reuse the same instance (Phaser play(key) would
    // orphan the first and leave setVolume targeting a stopped sound).
    player.start("wallSlide", 0);
    player.setVolume("wallSlide", 0.15);
    expect(addCount).toBe(1);
    expect(plays).toEqual([
      { volume: 0, loop: true },
      { volume: 0, loop: true },
    ]);
    expect(volumes).toEqual([0.2, 0.15]);
  });

  it("applies sound cues for play, start, and stop", () => {
    const recording = createRecordingSoundPlayer();
    applySoundCue(recording, soundCueForPlayerEvent("jump"));
    applySoundCue(recording, soundCueForPlayerEvent("iceGlideStart"));
    applySoundCue(recording, soundCueForPlayerEvent("iceGlideStop"));
    applySoundCue(recording, soundCueForPlayerEvent("wallSlideStart"));
    applySoundCue(recording, soundCueForPlayerEvent("wallSlideStop"));
    applySoundCue(recording, soundCueForPlayerEvent("airWindStart"));
    applySoundCue(recording, soundCueForPlayerEvent("airWindStop"));
    expect(recording.played).toEqual(["jump"]);
    expect(recording.started).toEqual(["iceGlide", "wallSlide", "airWind"]);
    expect(recording.stopped).toEqual(["iceGlide", "wallSlide", "airWind"]);
  });

  it("scales wall-slide volume from speed and air-wind from fade-in", () => {
    expect(intensityFromSpeed(0, 10, 100)).toBe(0);
    expect(intensityFromSpeed(10, 10, 100)).toBe(0);
    expect(intensityFromSpeed(55, 10, 100)).toBeCloseTo(0.5);
    expect(intensityFromSpeed(100, 10, 100)).toBe(1);
    expect(intensityFromSpeed(200, 10, 100)).toBe(1);

    expect(wallSlideVolume(0)).toBe(0);
    expect(wallSlideVolume(40)).toBe(0);
    expect(wallSlideVolume(160)).toBe(sfxDefinition("wallSlide").volume);

    expect(iceGlideVolume(15)).toBe(0);
    expect(iceGlideVolume(135)).toBe(sfxDefinition("iceGlide").volume);

    expect(airWindFadeVolume(0)).toBe(0);
    expect(airWindFadeVolume(AIR_WIND_FADE_IN_SECONDS / 2)).toBeCloseTo(
      sfxDefinition("airWind").volume / 2,
    );
    expect(airWindFadeVolume(AIR_WIND_FADE_IN_SECONDS)).toBe(
      sfxDefinition("airWind").volume,
    );
    expect(airWindFadeVolume(AIR_WIND_FADE_IN_SECONDS * 2)).toBe(
      sfxDefinition("airWind").volume,
    );
  });

  it("syncs speed-loop volumes from player motion", () => {
    const recording = createRecordingSoundPlayer();
    const fade = createSpeedLoopSyncState();
    recording.start("iceGlide", 0);
    recording.start("wallSlide", 0);
    recording.start("airWind", 0);

    const maxFall = DEFAULT_PLAYER_CONFIG.maximumFallSpeed;

    syncSpeedLoopVolumes(
      recording,
      {
        grounded: true,
        iceGliding: true,
        climbDirection: 0,
        wallSlideDirection: 0,
        dashTimeRemaining: 0,
        velocity: { x: 75, y: 0 },
      },
      { dt: 0.1, maximumFallSpeed: maxFall, fade },
    );
    expect(recording.volumes.iceGlide).toBeCloseTo(iceGlideVolume(75));

    syncSpeedLoopVolumes(
      recording,
      {
        grounded: false,
        iceGliding: false,
        climbDirection: 0,
        wallSlideDirection: 1,
        dashTimeRemaining: 0,
        velocity: { x: 120, y: 84 },
      },
      { dt: 0.1, maximumFallSpeed: maxFall, fade },
    );

    expect(recording.volumes.wallSlide).toBeCloseTo(wallSlideVolume(84));
    // Wall-sliding is not terminal free-fall — air wind volume left unchanged.
    expect(recording.volumes.airWind).toBeUndefined();
    expect(fade.airWindFadeElapsed).toBe(0);

    syncSpeedLoopVolumes(
      recording,
      {
        grounded: false,
        iceGliding: false,
        climbDirection: 0,
        wallSlideDirection: 0,
        dashTimeRemaining: 0,
        velocity: { x: 200, y: 84 },
      },
      { dt: 0.1, maximumFallSpeed: maxFall, fade },
    );
    // Below terminal fall speed — no fade / volume update.
    expect(recording.volumes.airWind).toBeUndefined();
    expect(fade.airWindFadeElapsed).toBe(0);

    syncSpeedLoopVolumes(
      recording,
      {
        grounded: false,
        iceGliding: false,
        climbDirection: 0,
        wallSlideDirection: 0,
        dashTimeRemaining: 0,
        velocity: { x: 0, y: maxFall },
      },
      { dt: 0.25, maximumFallSpeed: maxFall, fade },
    );
    expect(fade.airWindFadeElapsed).toBeCloseTo(0.25);
    expect(recording.volumes.airWind).toBeCloseTo(airWindFadeVolume(0.25));

    syncSpeedLoopVolumes(
      recording,
      {
        grounded: false,
        iceGliding: false,
        climbDirection: 0,
        wallSlideDirection: 0,
        dashTimeRemaining: 0,
        velocity: { x: 0, y: maxFall },
      },
      { dt: 0.25, maximumFallSpeed: maxFall, fade },
    );
    expect(fade.airWindFadeElapsed).toBeCloseTo(0.5);
    expect(recording.volumes.airWind).toBeCloseTo(
      sfxDefinition("airWind").volume,
    );

    // Leaving terminal resets fade so a later re-entry starts from silence.
    syncSpeedLoopVolumes(
      recording,
      {
        grounded: false,
        iceGliding: false,
        climbDirection: 0,
        wallSlideDirection: 0,
        dashTimeRemaining: 0,
        velocity: { x: 0, y: maxFall - 1 },
      },
      { dt: 0.1, maximumFallSpeed: maxFall, fade },
    );
    expect(fade.airWindFadeElapsed).toBe(0);

    syncSpeedLoopVolumes(
      recording,
      {
        grounded: false,
        iceGliding: false,
        climbDirection: 0,
        wallSlideDirection: 0,
        dashTimeRemaining: 0,
        velocity: { x: 0, y: maxFall },
      },
      { dt: 0.1, maximumFallSpeed: maxFall, fade },
    );
    expect(fade.airWindFadeElapsed).toBeCloseTo(0.1);
    expect(recording.volumes.airWind).toBeCloseTo(airWindFadeVolume(0.1));
  });

  it("round-robins run step variants", () => {
    const played: string[] = [];
    const player = createPhaserSoundPlayer({
      play(key) {
        played.push(key);
        return true;
      },
      add() {
        throw new Error("one-shots must not use add()");
      },
      stopByKey() {
        // unused
      },
    });

    const keys = sfxDefinition("run").assets.map((asset) => asset.key);
    for (let i = 0; i < keys.length + 2; i += 1) {
      player.play("run");
    }

    expect(played).toEqual([...keys, keys[0], keys[1]]);
  });

  it("round-robins climb step variants", () => {
    const played: string[] = [];
    const player = createPhaserSoundPlayer({
      play(key) {
        played.push(key);
        return true;
      },
      add() {
        throw new Error("one-shots must not use add()");
      },
      stopByKey() {
        // unused
      },
    });

    const keys = sfxDefinition("climb").assets.map((asset) => asset.key);
    for (let i = 0; i < keys.length + 2; i += 1) {
      player.play("climb");
    }

    expect(played).toEqual([...keys, keys[0], keys[1]]);
  });

  it("records plays for tests and stays silent otherwise", () => {
    const recording = createRecordingSoundPlayer();
    recording.play("dash");
    recording.play("land");
    expect(recording.played).toEqual(["dash", "land"]);
    recording.clear();
    expect(recording.played).toEqual([]);

    expect(() => createSilentSoundPlayer().play("death")).not.toThrow();
    expect(() => createSilentSoundPlayer().start("wallSlide")).not.toThrow();
    expect(() => createSilentSoundPlayer().stop("wallSlide")).not.toThrow();
    expect(() =>
      createSilentSoundPlayer().setVolume("wallSlide", 0.5),
    ).not.toThrow();
  });
});

describe("MusicPlayer adapters", () => {
  it("preloads every catalogued music asset", () => {
    const loaded: Array<{ key: string; url: string }> = [];
    preloadMusic({
      audio(key, url) {
        loaded.push({ key, url });
      },
    });

    expect(loaded).toEqual(
      allMusicAssets().map((asset) => ({
        key: asset.key,
        url: asset.url,
      })),
    );
  });

  it("preloads SFX and music together", () => {
    const loaded: string[] = [];
    preloadAudio({
      audio(key) {
        loaded.push(key);
      },
    });

    expect(loaded).toEqual([
      ...allSfxAssets().map((asset) => asset.key),
      ...allMusicAssets().map((asset) => asset.key),
    ]);
  });

  it("plays looping music once and no-ops when the same track is already playing", () => {
    const played: Array<{ key: string; volume?: number; loop?: boolean }> = [];
    const sounds = new Map<string, { isPlaying: boolean }>();
    const player = createPhaserMusicPlayer({
      play(key, config) {
        const entry: { key: string; volume?: number; loop?: boolean } = {
          key,
        };
        if (config?.volume !== undefined) {
          entry.volume = config.volume;
        }
        if (config?.loop !== undefined) {
          entry.loop = config.loop;
        }
        played.push(entry);
        sounds.set(key, { isPlaying: true });
      },
      stopByKey(key) {
        sounds.set(key, { isPlaying: false });
      },
      isPlaying(key) {
        return sounds.get(key)?.isPlaying === true;
      },
    });

    player.play("mystery1");
    player.play("mystery1");
    expect(played).toEqual([
      {
        key: "music-mystery1",
        volume: musicDefinition("mystery1").volume,
        loop: true,
      },
    ]);
    expect(player.current).toBe("mystery1");
  });

  it("resumes tracking a track already playing after a scene restart", () => {
    const played: string[] = [];
    const player = createPhaserMusicPlayer({
      play(key) {
        played.push(key);
      },
      stopByKey() {
        // unused
      },
      isPlaying(key) {
        return key === "music-mystery1";
      },
    });

    expect(player.current).toBe("mystery1");
    player.play("mystery1");
    expect(played).toEqual([]);
  });

  it("does not duplicate music after returning to the menu and advancing a level", () => {
    const sounds: Array<{ key: string; isPlaying: boolean }> = [];
    const manager = {
      play(key: string) {
        sounds.push({ key, isPlaying: true });
      },
      stopByKey(key: string) {
        for (const sound of sounds) {
          if (sound.key === key) {
            sound.isPlaying = false;
          }
        }
      },
      // Phaser's get(key) returns the oldest matching instance, even when a
      // newer matching instance is the one currently playing.
      get(key: string) {
        return sounds.find((sound) => sound.key === key) ?? null;
      },
      isPlaying(key: string) {
        return sounds.some((sound) => sound.key === key && sound.isPlaying);
      },
    };

    const firstLevel = createPhaserMusicPlayer(manager);
    firstLevel.play("mystery1");
    firstLevel.stop();

    // MenuScene creates a fresh adapter and stops any gameplay music.
    createPhaserMusicPlayer(manager).stop();

    const selectedLevel = createPhaserMusicPlayer(manager);
    selectedLevel.play("mystery1");

    // Advancing restarts GameScene and creates another fresh adapter.
    const advancedLevel = createPhaserMusicPlayer(manager);
    advancedLevel.play("mystery1");

    expect(
      sounds.filter((sound) => sound.key === "music-mystery1" && sound.isPlaying),
    ).toHaveLength(1);
  });

  it("stops the current track", () => {
    const stopped: string[] = [];
    const sounds = new Map<string, { isPlaying: boolean }>();
    const player = createPhaserMusicPlayer({
      play(key) {
        sounds.set(key, { isPlaying: true });
      },
      stopByKey(key) {
        stopped.push(key);
        sounds.set(key, { isPlaying: false });
      },
      isPlaying(key) {
        return sounds.get(key)?.isPlaying === true;
      },
    });

    player.play("mystery1");
    player.stop();
    player.stop();
    expect(stopped).toEqual(["music-mystery1"]);
    expect(player.current).toBeNull();
  });

  it("records plays for tests and stays silent otherwise", () => {
    const recording = createRecordingMusicPlayer();
    recording.play("mystery1");
    recording.play("mystery1");
    expect(recording.played).toEqual(["mystery1"]);
    expect(recording.current).toBe("mystery1");
    recording.stop();
    expect(recording.stopCount).toBe(1);
    expect(recording.current).toBeNull();
    recording.clear();
    expect(recording.played).toEqual([]);
    expect(recording.stopCount).toBe(0);

    expect(() => createSilentMusicPlayer().play("mystery1")).not.toThrow();
    expect(() => createSilentMusicPlayer().stop()).not.toThrow();
  });
});
