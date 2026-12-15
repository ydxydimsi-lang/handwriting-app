import type { Tier } from './scoring';
import { FX_SHEET } from './gameAssets';

/** OT 2026-11-30 clinical caps. Scoring / thresholds / damage tables are not represented here. */
export const HIT_FX_BOUNDS = {
  flightMs: 420,
  flightMsMin: 350,
  flightMsMax: 500,
  hitVisibleMs: 1200,
  flashMs: 420,
  shakeMaxPx: 6,
  shakeMaxMs: 450,
  shakeTurnsMin: 3,
  shakeTurnsMax: 4,
  shakeGoodPx: 5,
  shakeOkayPx: 3.5,
  shakeGoodMs: 450,
  shakeOkayMs: 420,
  reducedFadeMs: 450,
} as const;

/** Flight art is documented tip-on-right; display size matches CSS / FX_SHEET. */
export const FLIGHT_DISPLAY = { w: FX_SHEET.flightSize.w, h: FX_SHEET.flightSize.h } as const;
export const FLIGHT_TIP_FRACTION = { x: 1, y: 0.5 } as const;
/** Hero chest / hand point, relative to the spirit avatar box. The tip does not sit here at t=0. */
export const HERO_RELEASE_FRACTION = { x: 0.72, y: 0.42 } as const;
/** Monster body aim point, relative to .monster-art (not the outer .monster box). */
export const FOE_BODY_FRACTION = { x: 0.5, y: 0.45 } as const;
/**
 * Air past the avatar box along the flight vector, so the tip-anchored 180×90 body
 * (and its glow) sits just in front of the hand / chest — never over the face or body.
 */
export const FLIGHT_FRONT_PAD_PX = 16;
/** Keep some visible tip travel even on a short path. */
export const FLIGHT_MIN_TRAVEL_PX = 48;

export type Box = { left: number; top: number; width: number; height: number };

export type FlightAnchor = {
  startX: number;
  startY: number;
  impactX: number;
  impactY: number;
  dx: number;
  dy: number;
  angleRad: number;
};

export function tipOffset(width = FLIGHT_DISPLAY.w, height = FLIGHT_DISPLAY.h): { x: number; y: number } {
  return { x: width * FLIGHT_TIP_FRACTION.x, y: height * FLIGHT_TIP_FRACTION.y };
}

/** How far the tip overshoots the aim point if the 180×90 centre is placed on the path. */
export function tipOvershootIfCentered(width = FLIGHT_DISPLAY.w): number {
  return width * FLIGHT_TIP_FRACTION.x - width / 2;
}

export function pointInBox(box: Box, nx: number, ny: number): { x: number; y: number } {
  return { x: box.left + box.width * nx, y: box.top + box.height * ny };
}

/** Distance along a unit ray to leave an axis-aligned box. 0 if the ray never crosses it going forward. */
export function rayBoxExitDistance(box: Box, originX: number, originY: number, ux: number, uy: number): number {
  const minX = box.left;
  const maxX = box.left + box.width;
  const minY = box.top;
  const maxY = box.top + box.height;
  let tEnter = -Infinity;
  let tExit = Infinity;

  if (Math.abs(ux) < 1e-12) {
    if (originX < minX || originX > maxX) return 0;
  } else {
    let t1 = (minX - originX) / ux;
    let t2 = (maxX - originX) / ux;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tEnter = Math.max(tEnter, t1);
    tExit = Math.min(tExit, t2);
  }

  if (Math.abs(uy) < 1e-12) {
    if (originY < minY || originY > maxY) return 0;
  } else {
    let t1 = (minY - originY) / uy;
    let t2 = (maxY - originY) / uy;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tEnter = Math.max(tEnter, t1);
    tExit = Math.min(tExit, t2);
  }

  if (tExit < tEnter || tExit <= 0) return 0;
  return tExit;
}

/**
 * How far to place the tip in front of the chest/hand along the flight vector
 * so the bolt body (tip-on-right, 180px back) does not cover the hero.
 * Clamped so the tip still has room to travel to the monster body.
 */
export function flightTipForwardPx(
  hero: Box,
  releaseX: number,
  releaseY: number,
  ux: number,
  uy: number,
  pathLen: number,
  width = FLIGHT_DISPLAY.w,
  height = FLIGHT_DISPLAY.h,
): number {
  const halfH = height / 2;
  const px = -uy;
  const py = ux;
  const exit = Math.max(
    rayBoxExitDistance(hero, releaseX, releaseY, ux, uy),
    rayBoxExitDistance(hero, releaseX + px * halfH, releaseY + py * halfH, ux, uy),
    rayBoxExitDistance(hero, releaseX - px * halfH, releaseY - py * halfH, ux, uy),
  );
  const desired = width + exit + FLIGHT_FRONT_PAD_PX;
  const reserved = Math.min(FLIGHT_MIN_TRAVEL_PX, pathLen * 0.5);
  const maxForward = Math.max(0, pathLen - reserved);
  return Math.min(desired, maxForward);
}

/** Oriented 180×90 bolt corners when the tip is at (tipX, tipY) and the body trails opposite the flight angle. */
export function flightBodyCornersAtTip(
  tipX: number,
  tipY: number,
  angleRad: number,
  width = FLIGHT_DISPLAY.w,
  height = FLIGHT_DISPLAY.h,
): Array<{ x: number; y: number }> {
  const ux = Math.cos(angleRad);
  const uy = Math.sin(angleRad);
  const px = -uy;
  const py = ux;
  const halfH = height / 2;
  const backX = tipX - ux * width;
  const backY = tipY - uy * width;
  return [
    { x: tipX + px * halfH, y: tipY + py * halfH },
    { x: tipX - px * halfH, y: tipY - py * halfH },
    { x: backX + px * halfH, y: backY + py * halfH },
    { x: backX - px * halfH, y: backY - py * halfH },
  ];
}

export function pointInsideBox(box: Box, x: number, y: number, epsilon = 0): boolean {
  return (
    x > box.left + epsilon &&
    x < box.left + box.width - epsilon &&
    y > box.top + epsilon &&
    y < box.top + box.height - epsilon
  );
}

export function flightAnchorsFromBoxes(field: Box, hero: Box, foeArt: Box): FlightAnchor | null {
  if (field.width < 8 || field.height < 8 || hero.width < 2 || foeArt.width < 2) return null;
  const release = pointInBox(hero, HERO_RELEASE_FRACTION.x, HERO_RELEASE_FRACTION.y);
  const impact = pointInBox(foeArt, FOE_BODY_FRACTION.x, FOE_BODY_FRACTION.y);
  const rx = impact.x - release.x;
  const ry = impact.y - release.y;
  const pathLen = Math.hypot(rx, ry);
  const ux = pathLen > 1e-9 ? rx / pathLen : 1;
  const uy = pathLen > 1e-9 ? ry / pathLen : 0;
  const forward = flightTipForwardPx(hero, release.x, release.y, ux, uy, pathLen);
  const startX = release.x + ux * forward - field.left;
  const startY = release.y + uy * forward - field.top;
  const impactX = impact.x - field.left;
  const impactY = impact.y - field.top;
  const dx = impactX - startX;
  const dy = impactY - startY;
  return {
    startX,
    startY,
    impactX,
    impactY,
    dx,
    dy,
    angleRad: Math.atan2(ry, rx),
  };
}

export function measureFlightAnchors(
  field: HTMLElement | null,
  spirit: HTMLElement | null,
  monster: HTMLElement | null,
): FlightAnchor | null {
  if (!field || !spirit || !monster) return null;
  const heroEl = (spirit.querySelector('.spirit-avatar') as HTMLElement | null) ?? spirit;
  const foeEl = (monster.querySelector('.monster-art') as HTMLElement | null) ?? monster;
  return flightAnchorsFromBoxes(field.getBoundingClientRect(), heroEl.getBoundingClientRect(), foeEl.getBoundingClientRect());
}

export function isDamagingHitTier(tier: Tier, damage: number): boolean {
  return (tier === 'good' || tier === 'okay') && damage > 0;
}

/** Motion FX (flight, trail, shake, flash, particles) — off when FX disabled or reduced-motion. */
export function shouldPlayMotionHitFx(opts: {
  visualFxEnabled: boolean;
  reducedMotion: boolean;
  tier: Tier;
  damage: number;
}): boolean {
  return opts.visualFxEnabled && !opts.reducedMotion && isDamagingHitTier(opts.tier, opts.damage);
}

/** Reduced-motion may still show a short static / fade hit marker when FX remain enabled. */
export function shouldPlayHitMarker(opts: { visualFxEnabled: boolean; tier: Tier; damage: number }): boolean {
  return opts.visualFxEnabled && isDamagingHitTier(opts.tier, opts.damage);
}

export function assertClinicalTiming(): void {
  if (FX_SHEET.flightTravelMs !== HIT_FX_BOUNDS.flightMs) throw new Error('flightTravelMs drifted');
  if (FX_SHEET.hitVisibleMs !== HIT_FX_BOUNDS.hitVisibleMs) throw new Error('hitVisibleMs drifted');
  if (FX_SHEET.flightTravelMs < HIT_FX_BOUNDS.flightMsMin || FX_SHEET.flightTravelMs > HIT_FX_BOUNDS.flightMsMax) {
    throw new Error('flightTravelMs outside clinical window');
  }
}
