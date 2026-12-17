"use client";

import { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { SEASON } from "@/lib/season";
import { cn, initials, isTeamCaptain, textOn } from "@/lib/utils";
import type { Player, PlayerRole, Team } from "@/types";

const ROLE_LABEL: Record<PlayerRole, string> = {
  Batter: "Batter",
  Bowler: "Bowler",
  "All-rounder": "All-rounder",
  "Wicket-keeper": "Wicket-keeper",
  Fielder: "Fielder",
};

const PAD = 60;
const GAP = 36;
const HEADER_H = 230;
const TEAM_HEAD_H = 300;
const ROW_H = 84;
const FOOTER_H = 150;

const C = {
  ink: "#340f78",
  night: "#240a57",
  royal: "#421d87",
  violet: "#573499",
  lilac: "#d0c5e6",
  mist: "#f3effa",
  accent: "#ff7f27",
  cream: "#ffec96",
};

/**
 * "Download team list": the squads of the given teams (all of them, or just one), with team logos,
 * drawn to a PNG in the browser. Roles are shown as icons; prices are left out.
 */
export function TeamListDownload({
  teams,
  players,
  label = "Download team list",
  compact = false,
  className,
}: {
  teams: Team[];
  players: Player[];
  label?: string;
  /** Icon-only round button (for overlaying on a team card). */
  compact?: boolean;
  className?: string;
}) {
  const [busy, setBusy] = useState(false);

  async function download() {
    setBusy(true);
    try {
      const blob = await drawTeamList(teams, players);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${SEASON.short.toLowerCase()}-${teams.length === 1 ? teams[0]!.slug : "team-list"}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      console.error(err);
      toast.error("Could not create the team list image.");
    } finally {
      setBusy(false);
    }
  }

  if (teams.length === 0) return null;
  if (compact) {
    return (
      <button
        type="button"
        onClick={download}
        disabled={busy}
        aria-label={label}
        title={label}
        className={cn(
          "inline-flex size-11 items-center justify-center rounded-full bg-night/70 text-white backdrop-blur transition-colors hover:bg-night focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-70",
          className,
        )}
      >
        {busy ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <Download className="size-5" aria-hidden />}
      </button>
    );
  }
  return (
    <Button onClick={download} disabled={busy} className={className}>
      {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Download className="size-4" aria-hidden />}
      {busy ? "Preparing image…" : label}
    </Button>
  );
}

// ---------------------------------------------------------------- drawing

function loadImage(src: string | null | undefined): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/** The page's own fonts (next/font exposes them as CSS variables). */
async function fonts() {
  const style = getComputedStyle(document.body);
  const display = style.getPropertyValue("--font-barlow").trim() || '"Arial Narrow", sans-serif';
  const sans = style.getPropertyValue("--font-inter").trim() || "system-ui, sans-serif";
  await Promise.all([
    document.fonts.load(`900 64px ${display}`),
    document.fonts.load(`800 40px ${display}`),
    document.fonts.load(`600 28px ${sans}`),
    document.fonts.load(`400 22px ${sans}`),
  ]).catch(() => undefined);
  return { display, sans };
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/** Draw an image inside a box, scaled to fit (contain) or fill (cover). */
function drawImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  mode: "contain" | "cover",
) {
  const scale = mode === "contain" ? Math.min(w / img.width, h / img.height) : Math.max(w / img.width, h / img.height);
  const dw = img.width * scale;
  const dh = img.height * scale;
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

/** Shorten text with "…" until it fits. */
function fit(ctx: CanvasRenderingContext2D, text: string, max: number) {
  if (ctx.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > max) t = t.slice(0, -1);
  return `${t}…`;
}

/** Simple cricket glyphs on a 24-unit grid, centred on (0, 0). */
function drawBat(ctx: CanvasRenderingContext2D) {
  ctx.save();
  ctx.rotate(Math.PI / 4);
  roundRect(ctx, -3.4, -11, 6.8, 15, 2.2);
  ctx.fill();
  ctx.fillRect(-1.1, 3, 2.2, 8);
  ctx.restore();
}

function drawBall(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, seam: string) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.strokeStyle = seam;
  ctx.lineWidth = Math.max(1, r / 5);
  ctx.beginPath();
  ctx.arc(x - r * 1.45, y, r * 1.15, -0.55, 0.55);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x + r * 1.45, y, r * 1.15, Math.PI - 0.55, Math.PI + 0.55);
  ctx.stroke();
  ctx.restore();
}

function drawStumps(ctx: CanvasRenderingContext2D) {
  ctx.lineCap = "round";
  ctx.lineWidth = 2.4;
  for (const x of [-5, 0, 5]) {
    ctx.beginPath();
    ctx.moveTo(x, -6);
    ctx.lineTo(x, 10);
    ctx.stroke();
  }
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-6, -9);
  ctx.lineTo(-0.8, -9);
  ctx.moveTo(0.8, -9);
  ctx.lineTo(6, -9);
  ctx.stroke();
}

/** A ball dropping into cupped hands. */
function drawCatch(ctx: CanvasRenderingContext2D, seam: string) {
  drawBall(ctx, 0, -4, 5, seam);
  ctx.lineCap = "round";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, -1, 10, Math.PI * 0.08, Math.PI * 0.92);
  ctx.stroke();
}

function drawRoleIcon(ctx: CanvasRenderingContext2D, role: PlayerRole, cx: number, cy: number, size: number, color: string, bg: string) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(size / 24, size / 24);
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  if (role === "Bowler") drawBall(ctx, 0, 0, 9, bg);
  else if (role === "All-rounder") {
    drawBat(ctx);
    drawBall(ctx, -7, -7, 4.4, bg);
  } else if (role === "Wicket-keeper") drawStumps(ctx);
  else if (role === "Fielder") drawCatch(ctx, bg);
  else drawBat(ctx);
  ctx.restore();
}

async function drawTeamList(teams: Team[], players: Player[]): Promise<Blob> {
  const { display, sans } = await fonts();

  const squads = teams.map((team) => {
    const squad = players.filter((p) => p.status === "sold" && p.soldToTeamId === team.id);
    const captain = (p: Player) => Number(isTeamCaptain(p, team));
    squad.sort((a, b) => captain(b) - captain(a) || a.draw - b.draw || a.order - b.order);
    return { team, squad };
  });

  const cols = Math.min(teams.length, 3);
  const W = cols === 1 ? 1080 : 1800;
  const gridRows = Math.ceil(teams.length / cols);
  const colW = (W - PAD * 2 - GAP * (cols - 1)) / cols;
  const maxRows = Math.max(1, ...squads.map((s) => s.squad.length));
  const cardH = TEAM_HEAD_H + maxRows * ROW_H + 30;
  const H = HEADER_H + gridRows * cardH + (gridRows - 1) * GAP + FOOTER_H;

  const [leagueLogo, teamLogos, photos] = await Promise.all([
    loadImage("/bcl-logo.png"),
    Promise.all(teams.map((t) => loadImage(t.logo))),
    Promise.all(squads.map((s) => Promise.all(s.squad.map((p) => loadImage(p.photoUrl))))),
  ]);

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not supported.");
  ctx.textBaseline = "alphabetic";

  // Background
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, C.night);
  bg.addColorStop(1, C.ink);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Header
  let textX = PAD;
  if (leagueLogo) {
    drawImage(ctx, leagueLogo, PAD, 40, 150, 150, "contain");
    textX = PAD + 180;
  }
  const single = teams.length === 1;
  ctx.fillStyle = C.cream;
  ctx.font = `700 24px ${sans}`;
  ctx.letterSpacing = "6px";
  ctx.fillText(fit(ctx, `${SEASON.season} · ${single ? "Squad" : SEASON.edition}`.toUpperCase(), W - textX - PAD), textX, 88);
  ctx.letterSpacing = "0px";
  const rightW = single ? 0 : 300;
  let titleSize = 76;
  do {
    ctx.font = `900 ${titleSize}px ${display}`;
  } while (ctx.measureText(SEASON.name.toUpperCase()).width > W - textX - PAD - rightW && --titleSize > 40);
  ctx.fillStyle = "#ffffff";
  ctx.fillText(fit(ctx, SEASON.name.toUpperCase(), W - textX - PAD - rightW), textX, 166);
  if (!single) {
    ctx.textAlign = "right";
    ctx.font = `800 56px ${display}`;
    ctx.fillStyle = C.mist;
    ctx.fillText("TEAM LIST", W - PAD, 166);
    ctx.textAlign = "left";
  }

  // Team cards
  squads.forEach(({ team, squad }, i) => {
    const x = PAD + (i % cols) * (colW + GAP);
    const y = HEADER_H + Math.floor(i / cols) * (cardH + GAP);
    const fg = textOn(team.color);

    ctx.save();
    roundRect(ctx, x, y, colW, cardH, 28);
    ctx.clip();
    ctx.fillStyle = C.royal;
    ctx.fillRect(x, y, colW, cardH);

    // Coloured team head with logo
    ctx.fillStyle = team.color;
    ctx.fillRect(x, y, colW, TEAM_HEAD_H);
    ctx.fillStyle = "rgba(255,255,255,0.12)";
    ctx.save();
    ctx.translate(x + colW - 40, y - 30);
    ctx.rotate(Math.PI / 14);
    roundRect(ctx, -90, -60, 200, 200, 36);
    ctx.fill();
    ctx.restore();

    const logo = teamLogos[i];
    if (logo) {
      ctx.shadowColor = "rgba(0,0,0,0.35)";
      ctx.shadowBlur = 24;
      drawImage(ctx, logo, x + colW / 2 - 80, y + 18, 160, 160, "contain");
      ctx.shadowBlur = 0;
    } else {
      ctx.fillStyle = fg;
      ctx.font = `900 120px ${display}`;
      ctx.textAlign = "center";
      ctx.fillText(team.initial, x + colW / 2, y + 150);
      ctx.textAlign = "left";
    }
    ctx.textAlign = "center";
    ctx.fillStyle = fg;
    ctx.font = `900 52px ${display}`;
    ctx.fillText(fit(ctx, team.name.toUpperCase(), colW - 40), x + colW / 2, y + 236);
    ctx.font = `600 24px ${sans}`;
    ctx.fillText(fit(ctx, `Captain: ${team.captain || "—"}`, colW - 40), x + colW / 2, y + 276);
    ctx.textAlign = "left";

    // Squad rows
    if (squad.length === 0) {
      ctx.fillStyle = C.lilac;
      ctx.font = `400 24px ${sans}`;
      ctx.fillText("Squad to be announced", x + 30, y + TEAM_HEAD_H + 60);
    }
    squad.forEach((p, r) => {
      const ry = y + TEAM_HEAD_H + 15 + r * ROW_H;
      const isCap = isTeamCaptain(p, team);
      if (r % 2 === 1) {
        ctx.fillStyle = "rgba(255,255,255,0.03)";
        ctx.fillRect(x, ry, colW, ROW_H);
      }

      // Photo (or initials) in a circle
      const cx = x + 30 + 30;
      const cy = ry + ROW_H / 2;
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, 30, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = team.color;
      ctx.fillRect(cx - 30, cy - 30, 60, 60);
      const photo = photos[i]![r];
      if (photo) drawImage(ctx, photo, cx - 30, cy - 30, 60, 60, "cover");
      else {
        ctx.fillStyle = fg;
        ctx.font = `800 26px ${display}`;
        ctx.textAlign = "center";
        ctx.fillText(initials(p.name), cx, cy + 9);
        ctx.textAlign = "left";
      }
      ctx.restore();
      if (isCap) {
        ctx.strokeStyle = C.accent;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(cx, cy, 31, 0, Math.PI * 2);
        ctx.stroke();
      }

      const nameX = cx + 46;
      const chipR = 30;
      const chipX = x + colW - 28 - chipR;
      const badgeW = isCap ? 50 : 0;

      ctx.fillStyle = "#ffffff";
      ctx.font = `800 34px ${display}`;
      const name = fit(ctx, p.name, chipX - chipR - 20 - nameX - badgeW);
      ctx.fillText(name, nameX, cy + 12);
      if (isCap) {
        const bx = nameX + ctx.measureText(name).width + 12;
        ctx.fillStyle = C.accent;
        roundRect(ctx, bx, cy - 15, 38, 30, 8);
        ctx.fill();
        ctx.fillStyle = C.ink;
        ctx.font = `800 22px ${display}`;
        ctx.textAlign = "center";
        ctx.fillText("C", bx + 19, cy + 8);
        ctx.textAlign = "left";
      }

      ctx.fillStyle = C.violet;
      ctx.beginPath();
      ctx.arc(chipX, cy, chipR, 0, Math.PI * 2);
      ctx.fill();
      drawRoleIcon(ctx, p.role, chipX, cy, 40, C.mist, C.violet);
    });
    ctx.restore();
  });

  // Footer: key for the role icons
  ctx.font = `600 22px ${sans}`;
  const items = (Object.keys(ROLE_LABEL) as PlayerRole[]).map((role) => ({ role, w: 62 + ctx.measureText(ROLE_LABEL[role]).width }));
  const keyW = items.reduce((s, it) => s + it.w, 0) + 36 * (items.length - 1);
  let kx = (W - keyW) / 2;
  const ky = H - 112;
  for (const it of items) {
    ctx.fillStyle = C.violet;
    ctx.beginPath();
    ctx.arc(kx + 22, ky, 22, 0, Math.PI * 2);
    ctx.fill();
    drawRoleIcon(ctx, it.role, kx + 22, ky, 26, C.mist, C.violet);
    ctx.fillStyle = C.mist;
    ctx.fillText(ROLE_LABEL[it.role], kx + 56, ky + 8);
    kx += it.w + 36;
  }

  ctx.fillStyle = C.lilac;
  ctx.font = `400 22px ${sans}`;
  ctx.fillText(`${SEASON.organiser} · ${SEASON.dates}`, PAD, H - 38);
  ctx.textAlign = "right";
  ctx.fillText(`${SEASON.short} ${SEASON.season}`, W - PAD, H - 38);

  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not encode the image."))), "image/png"),
  );
}
