/** Design resolution. The Scale Manager uses RESIZE, so treat these as a reference frame. */
export const DESIGN_WIDTH = 1280;
export const DESIGN_HEIGHT = 720;

export const SceneKeys = {
  Boot: 'boot',
  Preload: 'preload',
  MainMenu: 'main-menu',
  Battle: 'battle',
} as const;
export type SceneKey = (typeof SceneKeys)[keyof typeof SceneKeys];

/**
 * Atlas textures are loaded from `public/assets/ships/`; the starfield and
 * particle textures are still generated procedurally in PreloadScene.
 */
export const TextureKeys = {
  /** Ship parts atlas (`poer_atlas.png`). */
  PoerAtlas: 'atlas-poer',
  /** Ship, bullet and asteroid sprites (`space_atlas.png`). */
  SpaceAtlas: 'atlas-space',
  Starfield: 'tex-starfield',
  Particle: 'tex-particle',
} as const;
export type TextureKey = (typeof TextureKeys)[keyof typeof TextureKeys];

/** Keys for non-texture loaded assets. */
export const AssetKeys = {
  PoerAtlasDescriptor: 'desc-atlas-poer',
  SpaceAtlasDescriptor: 'desc-atlas-space',
  /** Player spaceship blueprint (`ships/spaceship_01.json`). */
  PlayerSpaceship: 'blueprint-spaceship-01',
} as const;

/** Frame names in `space_atlas.json`. */
export const SpaceFrames = {
  Ship: 'ship-small',
  Bullet: 'ship-bullet',
  AsteroidBig: 'asteroid-big',
  AsteroidMedium: 'asteroid-medium',
  AsteroidSmall: 'asteroid-small',
} as const;
export type SpaceFrame = (typeof SpaceFrames)[keyof typeof SpaceFrames];

/**
 * Heading (math angle, 0 = +X, clockwise on screen) that a sprite faces when its
 * `angle` is 0. The atlas sprites are drawn nose-up, i.e. facing -90°.
 * sprite.angle = heading - SPRITE_FACING_DEG, so change this if art is redrawn.
 */
export const SPRITE_FACING_DEG = -90;

/** Render order inside the Phaser scene. */
export const Depths = {
  StarfieldFar: 0,
  StarfieldNear: 10,
  /** Faint marker drawn at world (0, 0). */
  OriginMarker: 15,
  Asteroids: 20,
  Bullets: 30,
  Player: 40,
  Effects: 50,
} as const;

export const Palette = {
  Space: 0x05070f,
  Hud: 0x6ef2ff,
  Hull: 0xd7e3ff,
  Thruster: 0xff9f45,
  Bullet: 0xfff3a0,
  Asteroid: 0x8a94ad,
  Danger: 0xff5470,
} as const;

/** Matter collision categories (bit masks). Only asteroids collide with ship and bullets. */
export const CollisionCategory = {
  Ship: 0b001,
  Asteroid: 0b010,
  Bullet: 0b100,
} as const;

export const Gameplay = {
  playerMaxSpeed: 340,
  playerTurnRate: 220, // maximum rotation speed, degrees / second
  /** Matter air friction of the ship (per 1/60 s step): it slows down on its own. */
  playerFrictionAir: 0.01,
  /** Acceleration of one working forward thruster (issue #15), px / s^2. */
  forwardThrusterAccel: 210,
  /** Sideways acceleration of one maneuver thruster, px / s^2. */
  strafeThrusterAccel: 150,
  /** Angular acceleration of one maneuver thruster, degrees / s^2. */
  turnThrusterAccel: 700,
  /** Maneuver thrusters only strafe up to this fraction of `playerMaxSpeed`. */
  maxStrafeSpeedFactor: 0.3,
  /** Rotation damping per 1/60 s step while no turn thruster fires (0 = stops at once). */
  angularDamping: 0.88,
  /** Display scale of the blueprint-built spaceship (1 = atlas pixels; issue #6: no downscale). */
  spaceshipScale: 1,
  /**
   * Virtual vertical resolution of the camera in world units. The camera zoom is
   * `screenHeight / viewHeight`, so the ship stays full-size while a taller area of
   * space is visible (bigger value = more world on screen, smaller ship on screen).
   */
  //viewHeight: 2880,
  viewHeight: 1440,
  /** Where the ship sits vertically on screen (0 = top, 0.5 = centre, 1 = bottom). */
  shipScreenY: 0.6,
  /** Energy stored on the ship (issue #11). Used by shooting and thrusting. */
  playerMaxEnergy: 100,
  /** Energy one shot costs. */
  energyPerShot: 5,
  /** Energy every firing thruster drains per second (issue #15). */
  energyPerThrusterPerSec: 7.5,
  /** Energy regained per second for every engineer at the engine room. */
  energyRegenPerEngineerPerSec: 12,
  bulletSpeed: 620,
  bulletLifespanMs: 1100,
  fireCooldownMs: 180,
  asteroidSpawnMs: 900,
  /** Cap for timed spawns only; split children may exceed it. */
  asteroidMaxCount: 18,
  /** Display scale of every asteroid tier (issue #6). */
  asteroidScale: 2,
  asteroidMinSpeed: 70,
  asteroidMaxSpeed: 170,
  /** Extra distance beyond the farthest view corner where asteroids appear (world units). */
  asteroidSpawnMargin: 200,
  /** Asteroids farther than `spawn radius * this` from the ship are removed. */
  asteroidDespawnFactor: 1.5,
  /** Speed added to split children, in opposite directions (world units / s). */
  asteroidSplitSpeed: 90,
  scorePerAsteroid: 10,
  /** Crew walking speed in ship pixels per second (issue #8). */
  crewSpeed: 36,
  /** Crew waits this long at both ends of its path. */
  crewEndWaitMs: 1200,
  /** Duration of one walk animation frame. */
  crewStepFrameMs: 160,
  /** Duration of one frame while a crew member manipulates something (issue #12). */
  crewWorkFrameMs: 400,
  /** Duration of one frame of a crew member that floats dead in space. */
  crewHoverFrameMs: 700,
  /** Crew member attributes (issue #12). Energy and focus drop constantly, 0 energy = death. */
  crewMaxEnergy: 100,
  crewMaxFocus: 100,
  crewEnergyDecayPerSec: 1,
  crewFocusDecayPerSec: 0.8,
  /** Energy regained per second while dining in the messhall. */
  crewDineRegenPerSec: 8,
  /** Focus regained per second while sleeping in a cabin bed. */
  crewSleepRegenPerSec: 8,
  /** A crew member that burns this long dies. */
  crewBurnDeathMs: 5000,
  /**
   * A door opens when a crew member is within this distance of its centre. Crew stands on
   * nodes 16 px (1 cell) from the door node, so keep it below 16: a member waiting next to the
   * door must not hold it open.
   */
  doorOpenRadius: 14,
  /** Time a door needs to slide fully open or closed. */
  doorSlideMs: 250,
  /** A door starts closing this long after the last crew member left. */
  doorCloseDelayMs: 300,
  /** Parallax factors of the star layers relative to ship movement. */
  starfieldFarParallax: 0.15,
  starfieldNearParallax: 0.4,
} as const;

export const StorageKeys = {
  HighScore: 'revenger:high-score',
} as const;
