import { useEffect, useRef } from 'react';
import { press } from './press';
import { MinimapBlip } from '../game/types';
import { HIGHWAYS, REGIONS, RIVER, ROAD_COORDS, WORLD_LOCATIONS } from '../game/worldData';

interface MinimapProps {
  playerX: number;
  playerZ: number;
  playerYaw: number;
  blips: MinimapBlip[];
  gpsTarget: { name: string; x: number; z: number } | null;
  onOpenSearch: () => void;
}

export function Minimap({
  playerX,
  playerZ,
  playerYaw,
  blips,
  gpsTarget,
  onOpenSearch,
}: MinimapProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const scale = 1.12; // pixels per world meter

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#13201b';
    ctx.fillRect(0, 0, w, h);

    // Ocean edge
    const toMap = (wx: number, wz: number) => ({
      mx: w / 2 + (wx - playerX) * scale,
      my: h / 2 + (wz - playerZ) * scale,
    });

    // Rio
    const riverTop = toMap(0, RIVER.z0).my;
    const riverBottom = toMap(0, RIVER.z1).my;
    if (riverBottom > 0 && riverTop < h) {
      ctx.fillStyle = '#0e7490';
      ctx.fillRect(0, Math.max(0, riverTop), w, Math.min(h, riverBottom) - Math.max(0, riverTop));
    }
    // Rodovias do mapa grande
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 7 * scale;
    for (const hw of HIGHWAYS) {
      const a = toMap(hw.x1, hw.z1);
      const b = toMap(hw.x2, hw.z2);
      ctx.beginPath();
      ctx.moveTo(a.mx, a.my);
      ctx.lineTo(b.mx, b.my);
      ctx.stroke();
    }

    // Ruas da Vila Brasil
    ctx.fillStyle = '#334155';
    for (const r of Math.hypot(playerX, playerZ) < 320 ? ROAD_COORDS : []) {
      const p = toMap(r, r);
      ctx.fillRect(p.mx - 5 * scale, 0, 10 * scale, h);
      ctx.fillRect(0, p.my - 5 * scale, w, 10 * scale);
    }

    // Building footprints
    for (const loc of WORLD_LOCATIONS) {
      const tl = toMap(loc.x - loc.width / 2, loc.z - loc.depth / 2);
      ctx.fillStyle = loc.id === 'aeroporto' ? '#1e293b' : '#475569';
      ctx.fillRect(tl.mx, tl.my, loc.width * scale, loc.depth * scale);
    }

    // GPS Line
    if (gpsTarget) {
      const targetPt = toMap(gpsTarget.x, gpsTarget.z);
      ctx.save();
      ctx.strokeStyle = '#06b6d4';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(w / 2, h / 2);
      ctx.lineTo(targetPt.mx, targetPt.my);
      ctx.stroke();
      ctx.restore();
    }

    // Blips
    for (const b of blips) {
      const pt = toMap(b.x, b.z);
      const cx = Math.max(7, Math.min(w - 7, pt.mx));
      const cy = Math.max(7, Math.min(h - 7, pt.my));

      ctx.beginPath();
      if (b.kind === 'mission' || b.kind === 'gps') {
        ctx.fillStyle = b.color;
        ctx.arc(cx, cy, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#090d12';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else if (b.kind === 'location') {
        ctx.fillStyle = b.color;
        ctx.fillRect(cx - 3, cy - 3, 6, 6);
      } else if (b.kind === 'police' || b.kind === 'ambulance') {
        ctx.fillStyle = b.color;
        ctx.arc(cx, cy, 3.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (b.kind === 'npc') {
        ctx.fillStyle = b.color;
        ctx.arc(cx, cy, 2.1, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(cx - 1.5, cy - 1.5, 3, 3);
      }
    }

    // Nome da cidade/vilarejo perto
    ctx.font = 'bold 9px sans-serif';
    ctx.textAlign = 'center';
    for (const r of REGIONS) {
      const pt = toMap(r.x, r.z);
      if (pt.mx > -40 && pt.mx < w + 40 && pt.my > 0 && pt.my < h) {
        ctx.fillStyle = '#fde68a';
        ctx.strokeStyle = '#090d12';
        ctx.lineWidth = 3;
        ctx.strokeText(r.name, Math.max(34, Math.min(w - 34, pt.mx)), Math.max(10, Math.min(h - 4, pt.my - 12)));
        ctx.fillText(r.name, Math.max(34, Math.min(w - 34, pt.mx)), Math.max(10, Math.min(h - 4, pt.my - 12)));
      }
    }

    // Player Arrow at Center
    ctx.save();
    ctx.translate(w / 2, h / 2);
    // In Three.js: yaw=0 faces +Z (down on map), yaw=PI faces -Z (up on map)
    ctx.rotate(-playerYaw + Math.PI);
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = '#090d12';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(5, 6);
    ctx.lineTo(0, 3);
    ctx.lineTo(-5, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }, [playerX, playerZ, playerYaw, blips, gpsTarget]);

  return (
    <button
      type="button"
      {...press((el) => { el.blur(); onOpenSearch(); })}
      tabIndex={-1}
      aria-label="Abrir Minimapa e Pesquisa de Locais"
      className="pointer-events-auto group relative block rounded-full border border-white/25 bg-black/40 p-0.5 opacity-90 shadow backdrop-blur-sm focus-visible:outline-2 focus-visible:outline-amber-400"
    >
      <canvas
        ref={canvasRef}
        width={168}
        height={168}
        data-testid="minimap-canvas"
        className="hud-minimap-canvas block h-16 w-16 rounded-full"
      />
      <span className="pointer-events-none absolute left-1/2 top-0.5 -translate-x-1/2 text-[8px] font-black text-amber-200 hud-text-stroke">N</span>
    </button>
  );
}
