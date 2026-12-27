import { Container, Graphics, Text, type TextStyleOptions } from 'pixi.js';
import { damp } from '@/utils/math';

const HUD_COLOR = 0x6ef2ff;
const DANGER_COLOR = 0xff5470;
const MARGIN = 24;
/** Width of the hull and energy bars. */
const HULL_BAR_WIDTH = 210;

const labelStyle: TextStyleOptions = {
  fontFamily: 'Segoe UI, system-ui, sans-serif',
  fontSize: 14,
  fontWeight: '600',
  letterSpacing: 2,
  fill: HUD_COLOR,
};

const valueStyle: TextStyleOptions = {
  ...labelStyle,
  fontSize: 30,
  letterSpacing: 1,
  fill: 0xffffff,
};

/**
 * The whole HUD is Pixi-rendered. It knows nothing about Phaser — `main.ts`
 * feeds it plain numbers/strings from the EventBus.
 */
export class HudLayer extends Container {
  private readonly scoreLabel = new Text({ text: 'SCORE', style: labelStyle });
  private readonly scoreValue = new Text({ text: '0', style: valueStyle });
  private readonly fpsValue = new Text({ text: '60 FPS', style: { ...labelStyle, fontSize: 12 } });
  private readonly hullLabel = new Text({ text: 'HULL', style: labelStyle });
  private readonly hullBar = new Graphics();
  private readonly energyLabel = new Text({ text: 'ENERGY', style: labelStyle });
  private readonly energyBar = new Graphics();
  private readonly crewValue = new Text({ text: '', style: labelStyle });
  private readonly poseLabel = new Text({ text: 'POSITION', style: labelStyle });
  private readonly poseValue = new Text({
    text: 'X 0   Y 0\nHDG 000°',
    style: {
      ...valueStyle,
      fontFamily: 'Consolas, Menlo, monospace',
      fontSize: 20,
      align: 'right',
    },
  });
  private readonly message = new Text({
    text: '',
    style: { ...valueStyle, fontSize: 24, align: 'center', fill: HUD_COLOR },
  });

  private viewWidth = 0;
  private viewHeight = 0;

  private displayedScore = 0;
  private targetScore = 0;
  private hullIntact = 0;
  private hullTotal = 0;
  private energy = 0;
  private maxEnergy = 0;
  private smoothedFps = 60;
  private messageTimerMs = 0;

  constructor() {
    super();
    this.message.anchor.set(0.5);
    this.hullLabel.visible = false;
    this.poseLabel.anchor.set(1, 1);
    this.poseValue.anchor.set(1, 1);
    this.addChild(
      this.scoreLabel,
      this.scoreValue,
      this.fpsValue,
      this.hullLabel,
      this.hullBar,
      this.energyLabel,
      this.energyBar,
      this.crewValue,
      this.poseLabel,
      this.poseValue,
      this.message,
    );
    this.setAttributes({
      energy: 0,
      maxEnergy: 0,
      crew: 0,
      pilots: 0,
      operators: 0,
      engineers: 0,
    });
  }

  /** Energy bar and crew counters (issue #11). `maxEnergy` 0 hides them (menu). */
  setAttributes(attributes: {
    energy: number;
    maxEnergy: number;
    crew: number;
    pilots: number;
    operators: number;
    engineers: number;
  }): void {
    this.energy = attributes.energy;
    this.maxEnergy = attributes.maxEnergy;
    const visible = attributes.maxEnergy > 0;
    this.energyLabel.visible = visible;
    this.crewValue.visible = visible;
    this.crewValue.text = `CREW ${attributes.crew}   PILOTS ${attributes.pilots}   OPERATORS ${attributes.operators}   ENGINEERS ${attributes.engineers}`;
    this.drawEnergyBar();
  }

  /** `x`/`y` are world coordinates (Y up); `headingDeg` is 0 = north, clockwise. */
  setShipPose(x: number, y: number, headingDeg: number): void {
    const heading = Math.round(headingDeg) % 360;
    const text = `X ${Math.round(x)}   Y ${Math.round(y)}\nHDG ${heading
      .toString()
      .padStart(3, '0')}°`;
    if (this.poseValue.text !== text) {
      this.poseValue.text = text;
    }
  }

  setScore(score: number): void {
    this.targetScore = score;
  }

  /** One bar segment per platform tile of the ship (issue #14). `total` 0 hides the bar. */
  setHull(intact: number, total: number): void {
    this.hullIntact = intact;
    this.hullTotal = total;
    this.hullLabel.visible = total > 0;
    this.drawHullBar();
  }

  setMessage(text: string, durationMs = 0): void {
    this.message.text = text;
    this.message.alpha = 1;
    this.messageTimerMs = durationMs;
  }

  clearMessage(): void {
    this.message.text = '';
    this.messageTimerMs = 0;
  }

  /** Per-frame animation; called from PixiOverlay.update(). */
  tick(deltaMs: number): void {
    // Score rolls up smoothly instead of snapping.
    this.displayedScore = damp(this.displayedScore, this.targetScore, 0.2, deltaMs);
    if (Math.abs(this.targetScore - this.displayedScore) < 0.5) {
      this.displayedScore = this.targetScore;
    }
    const rounded = Math.round(this.displayedScore).toString();
    if (this.scoreValue.text !== rounded) {
      this.scoreValue.text = rounded;
    }

    if (deltaMs > 0) {
      this.smoothedFps = damp(this.smoothedFps, 1000 / deltaMs, 0.08, deltaMs);
      this.fpsValue.text = `${Math.round(this.smoothedFps)} FPS`;
    }

    if (this.messageTimerMs > 0) {
      this.messageTimerMs -= deltaMs;
      if (this.messageTimerMs <= 0) {
        this.clearMessage();
      } else if (this.messageTimerMs < 400) {
        this.message.alpha = this.messageTimerMs / 400;
      }
    }
  }

  /** Re-anchors HUD elements after a viewport resize. */
  layout(width: number, height: number): void {
    this.viewWidth = width;
    this.viewHeight = height;

    this.scoreLabel.position.set(MARGIN, MARGIN);
    this.scoreValue.position.set(MARGIN, MARGIN + 18);

    this.hullLabel.position.set(MARGIN, height - MARGIN - 34);
    this.hullBar.position.set(MARGIN, height - MARGIN - 12);

    this.energyLabel.position.set(MARGIN, height - MARGIN - 84);
    this.energyBar.position.set(MARGIN, height - MARGIN - 62);
    this.crewValue.position.set(MARGIN, height - MARGIN - 112);

    this.fpsValue.position.set(width - MARGIN - this.fpsValue.width, MARGIN);

    this.poseValue.position.set(width - MARGIN, height - MARGIN);
    this.poseLabel.position.set(width - MARGIN, height - MARGIN - this.poseValue.height - 6);

    this.message.position.set(width / 2, height * 0.62);

    this.drawHullBar();
  }

  private drawEnergyBar(): void {
    const width = HULL_BAR_WIDTH;
    const height = 8;
    const ratio = this.maxEnergy > 0 ? Math.min(1, this.energy / this.maxEnergy) : 0;

    this.energyBar.clear();
    if (this.maxEnergy <= 0) return;
    this.energyBar.rect(0, 0, width, height).fill({ color: HUD_COLOR, alpha: 0.18 });
    this.energyBar
      .rect(0, 0, width * ratio, height)
      .fill({ color: ratio > 0.2 ? HUD_COLOR : DANGER_COLOR, alpha: 1 });
  }

  private drawHullBar(): void {
    const segmentHeight = 8;
    const gap = 3;
    const total = this.hullTotal;
    const segmentWidth = total > 0 ? (HULL_BAR_WIDTH - gap * (total - 1)) / total : 0;

    this.hullBar.clear();
    for (let i = 0; i < total; i += 1) {
      const intact = i < this.hullIntact;
      this.hullBar
        .rect(i * (segmentWidth + gap), 0, segmentWidth, segmentHeight)
        .fill({ color: intact ? HUD_COLOR : DANGER_COLOR, alpha: intact ? 1 : 0.18 });
    }

    // Keep the bar pinned to the bottom-left after layout changes.
    if (this.viewWidth > 0 && this.viewHeight > 0) {
      this.hullBar.position.set(MARGIN, this.viewHeight - MARGIN - 12);
    }
  }
}
