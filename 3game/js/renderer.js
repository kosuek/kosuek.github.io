(function (global) {
  'use strict';

  const BMB = (global.BMB = global.BMB || {});

  class GameRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false });
      this.smoothPos = new Map(); // playerId -> { x, y }
      this.predState = null; // { x, y, roundNumber } for guest self-prediction
      this.cachedGridVer = -1;
      this.cachedGrid = null; // 2D array [y][x]
      this.logicalSize = 330;
      this.resize();
    }

    resize() {
      const w = this.canvas.clientWidth || this.canvas.getBoundingClientRect().width;
      const h = this.canvas.clientHeight || this.canvas.getBoundingClientRect().height;
      if (w <= 0 || h <= 0) return;
      // Cap DPR at 2 for crisp visuals without 3x Retina GPU slowdown on phones
      const dpr = Math.min(global.devicePixelRatio || 1, 2);
      const size = Math.floor(Math.min(w, h));
      if (size <= 0) return;
      this.logicalSize = size;
      const px = Math.floor(size * dpr);
      if (this.canvas.width !== px || this.canvas.height !== px) {
        this.canvas.width = px;
        this.canvas.height = px;
      }
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    resetSmoothing() {
      this.smoothPos.clear();
      this.predState = null;
      this.cachedGridVer = -1;
      this.cachedGrid = null;
    }

    _ensureGrid(snapshot) {
      if (!snapshot.grid) return this.cachedGrid;
      if (snapshot.gridVer !== undefined && snapshot.gridVer === this.cachedGridVer && this.cachedGrid) {
        return this.cachedGrid;
      }
      const N = BMB.CONST.GRID_SIZE;
      const rows = snapshot.grid.split('|');
      const grid = new Array(N);
      for (let y = 0; y < N; y++) {
        const r = rows[y] || '';
        const arr = new Uint8Array(N);
        for (let x = 0; x < N; x++) {
          arr[x] = r.charCodeAt(x) - 48;
        }
        grid[y] = arr;
      }
      this.cachedGrid = grid;
      this.cachedGridVer = snapshot.gridVer;
      return grid;
    }

    // Client-side movement + corner-sliding prediction matching GameEngine physics
    _predictMove(pred, dir, speedLevel, grid, bombs, mySlot, dt) {
      const C = BMB.CONST;
      const vec = C.DIRS[dir];
      if (!vec || !grid) return;

      const R = C.PLAYER_RADIUS;
      const speed = C.BASE_SPEED + (speedLevel - 1) * C.SPEED_STEP;
      const dist = speed * dt;
      const dx = vec.x;
      const dy = vec.y;
      const myBit = 1 << mySlot;

      const isSolid = (tx, ty) => {
        if (tx < 0 || tx >= C.GRID_SIZE || ty < 0 || ty >= C.GRID_SIZE) return true;
        if (grid[ty][tx] !== C.TILE_EMPTY) return true;
        if (bombs) {
          for (let i = 0; i < bombs.length; i++) {
            const b = bombs[i];
            if (b.x === tx && b.y === ty && ((b.pb || 0) & myBit) === 0) {
              return true;
            }
          }
        }
        return false;
      };

      const collides = (x, y) => {
        const minX = Math.floor(x - R);
        const maxX = Math.floor(x + R);
        const minY = Math.floor(y - R);
        const maxY = Math.floor(y + R);
        for (let ty = minY; ty <= maxY; ty++) {
          for (let tx = minX; tx <= maxX; tx++) {
            if (isSolid(tx, ty)) return true;
          }
        }
        return false;
      };

      const eps = 0.001;
      if (dx !== 0) {
        const nx = pred.x + dx * dist;
        if (!collides(nx, pred.y)) {
          pred.x = nx;
          return;
        }
        const targetX = dx > 0 ? Math.floor(pred.x + R) + 1 - R - eps : Math.floor(pred.x - R) + R + eps;
        if (((dx > 0 && targetX > pred.x) || (dx < 0 && targetX < pred.x)) && !collides(targetX, pred.y)) {
          pred.x = targetX;
        }
        const aheadX = dx > 0 ? Math.floor(pred.x) + 1 : Math.floor(pred.x) - 1;
        const cy = Math.floor(pred.y);
        const offsetY = pred.y - (cy + 0.5);
        if (!isSolid(aheadX, cy)) {
          const nudge = Math.sign(-offsetY) * Math.min(Math.abs(offsetY), dist * 1.15);
          if (!collides(pred.x, pred.y + nudge)) pred.y += nudge;
        } else if (offsetY < -0.05 && !isSolid(aheadX, cy - 1)) {
          if (!collides(pred.x, pred.y - dist * 1.05)) pred.y -= dist * 1.05;
        } else if (offsetY > 0.05 && !isSolid(aheadX, cy + 1)) {
          if (!collides(pred.x, pred.y + dist * 1.05)) pred.y += dist * 1.05;
        }
      } else if (dy !== 0) {
        const ny = pred.y + dy * dist;
        if (!collides(pred.x, ny)) {
          pred.y = ny;
          return;
        }
        const targetY = dy > 0 ? Math.floor(pred.y + R) + 1 - R - eps : Math.floor(pred.y - R) + R + eps;
        if (((dy > 0 && targetY > pred.y) || (dy < 0 && targetY < pred.y)) && !collides(pred.x, targetY)) {
          pred.y = targetY;
        }
        const aheadY = dy > 0 ? Math.floor(pred.y) + 1 : Math.floor(pred.y) - 1;
        const cx = Math.floor(pred.x);
        const offsetX = pred.x - (cx + 0.5);
        if (!isSolid(cx, aheadY)) {
          const nudge = Math.sign(-offsetX) * Math.min(Math.abs(offsetX), dist * 1.15);
          if (!collides(pred.x + nudge, pred.y)) pred.x += nudge;
        } else if (offsetX < -0.05 && !isSolid(cx - 1, aheadY)) {
          if (!collides(pred.x - dist * 1.05, pred.y)) pred.x -= dist * 1.05;
        } else if (offsetX > 0.05 && !isSolid(cx + 1, aheadY)) {
          if (!collides(pred.x + dist * 1.05, pred.y)) pred.x += dist * 1.05;
        }
      }
    }

    render(snapshot, mySlot, nowSec, dt, isGuest, localDir) {
      if (!snapshot) return;
      const grid = this._ensureGrid(snapshot);
      if (!grid) return;

      const C = BMB.CONST;
      const ctx = this.ctx;
      const size = this.logicalSize;
      const N = C.GRID_SIZE;
      const tile = size / N;
      const clampedDt = Math.min(Math.max(dt || 0.016, 0.001), 0.05);

      // 1. Floor checkerboard & walls & blocks
      for (let y = 0; y < N; y++) {
        const row = grid[y];
        for (let x = 0; x < N; x++) {
          const px = x * tile;
          const py = y * tile;
          const code = row[x];

          ctx.fillStyle = (x + y) % 2 === 0 ? '#eef2f6' : '#e5ebf2';
          ctx.fillRect(px, py, tile + 0.5, tile + 0.5);

          if (code === C.TILE_WALL) {
            this._drawWall(ctx, px, py, tile, false);
          } else if (code === C.TILE_CRUSH) {
            this._drawWall(ctx, px, py, tile, true);
          } else if (code === C.TILE_SOFT) {
            this._drawSoftBlock(ctx, px, py, tile);
          }
        }
      }

      // 2. Next sudden death warning tile
      if (snapshot.nextCrush) {
        const { x, y } = snapshot.nextCrush;
        const pulse = 0.35 + 0.35 * Math.sin(nowSec * 14);
        ctx.fillStyle = `rgba(239, 68, 68, ${pulse * 0.35})`;
        ctx.fillRect(x * tile + 1, y * tile + 1, tile - 2, tile - 2);
        ctx.strokeStyle = `rgba(239, 68, 68, ${0.5 + pulse * 0.5})`;
        ctx.lineWidth = 2;
        ctx.strokeRect(x * tile + 2, y * tile + 2, tile - 4, tile - 4);
      }

      // 3. Items
      const items = snapshot.items || [];
      for (let i = 0; i < items.length; i++) {
        this._drawItem(ctx, items[i], tile, nowSec);
      }

      // 4. Bombs
      const bombs = snapshot.bombs || [];
      for (let i = 0; i < bombs.length; i++) {
        this._drawBomb(ctx, bombs[i], tile, nowSec);
      }

      // 5. Flames
      const flames = snapshot.flames || [];
      for (let i = 0; i < flames.length; i++) {
        this._drawFlame(ctx, flames[i], tile);
      }

      // 6. Players (with instant client-side prediction for Guest self + smooth dt interpolation for others)
      const players = snapshot.players || [];
      const drawList = [];
      const otherAlpha = 1 - Math.exp(-20 * clampedDt);

      for (let i = 0; i < players.length; i++) {
        const p = players[i];
        if (!p.a) {
          this.smoothPos.delete(p.id);
          if (p.id === mySlot) this.predState = null;
          continue;
        }

        let rx = p.x;
        let ry = p.y;
        let facing = p.f;
        let moving = Boolean(p.m);

        if (isGuest && p.id === mySlot) {
          if (
            !this.predState ||
            this.predState.roundNumber !== snapshot.roundNumber ||
            snapshot.phase === 'countdown' ||
            Math.hypot(p.x - this.predState.x, p.y - this.predState.y) > 1.35
          ) {
            this.predState = { x: p.x, y: p.y, roundNumber: snapshot.roundNumber };
          } else if (snapshot.phase === 'playing') {
            if (localDir) {
              this._predictMove(this.predState, localDir, p.s || 1, grid, bombs, mySlot, clampedDt);
              facing = localDir;
              moving = true;
              // Gentle reconciliation if server diverges significantly
              const err = Math.hypot(p.x - this.predState.x, p.y - this.predState.y);
              if (err > 0.55) {
                const pull = 1 - Math.exp(-8 * clampedDt);
                this.predState.x += (p.x - this.predState.x) * pull;
                this.predState.y += (p.y - this.predState.y) * pull;
              }
            } else {
              // Converge cleanly to authoritative stop position
              const snapPull = 1 - Math.exp(-16 * clampedDt);
              this.predState.x += (p.x - this.predState.x) * snapPull;
              this.predState.y += (p.y - this.predState.y) * snapPull;
              moving = Math.hypot(p.x - this.predState.x, p.y - this.predState.y) > 0.04;
            }
          }
          rx = this.predState.x;
          ry = this.predState.y;
        } else if (isGuest) {
          let sp = this.smoothPos.get(p.id);
          if (!sp || Math.hypot(p.x - sp.x, p.y - sp.y) > 2.0) {
            sp = { x: p.x, y: p.y };
            this.smoothPos.set(p.id, sp);
          } else {
            sp.x += (p.x - sp.x) * otherAlpha;
            sp.y += (p.y - sp.y) * otherAlpha;
          }
          rx = sp.x;
          ry = sp.y;
        }

        drawList.push({ id: p.id, x: rx, y: ry, f: facing, m: moving });
      }

      drawList.sort((a, b) => a.y - b.y);
      for (let i = 0; i < drawList.length; i++) {
        const dp = drawList[i];
        this._drawPlayer(ctx, dp, tile, dp.id === mySlot, nowSec);
      }
    }

    _roundRect(ctx, x, y, w, h, r) {
      const rr = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + rr, y);
      ctx.arcTo(x + w, y, x + w, y + h, rr);
      ctx.arcTo(x + w, y + h, x, y + h, rr);
      ctx.arcTo(x, y + h, x, y, rr);
      ctx.arcTo(x, y, x + w, y, rr);
      ctx.closePath();
    }

    _drawWall(ctx, px, py, tile, isCrush) {
      const pad = 1;
      const r = tile * 0.16;
      ctx.fillStyle = isCrush ? '#1e293b' : '#334155';
      this._roundRect(ctx, px + pad, py + pad, tile - pad * 2, tile - pad * 2, r);
      ctx.fill();

      ctx.fillStyle = isCrush ? '#334155' : '#475569';
      this._roundRect(ctx, px + pad + 1.5, py + pad + 1.5, tile - pad * 2 - 3, (tile - pad * 2) * 0.42, r * 0.7);
      ctx.fill();
    }

    _drawSoftBlock(ctx, px, py, tile) {
      const pad = 1.5;
      const r = tile * 0.16;
      const w = tile - pad * 2;
      const h = tile - pad * 2;

      ctx.fillStyle = '#c8a98b';
      this._roundRect(ctx, px + pad, py + pad, w, h, r);
      ctx.fill();

      ctx.fillStyle = '#d7bc9f';
      this._roundRect(ctx, px + pad + 1, py + pad + 1, w - 2, h * 0.44, r * 0.65);
      ctx.fill();

      ctx.strokeStyle = 'rgba(120, 86, 56, 0.28)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(px + pad + 2, py + tile * 0.5);
      ctx.lineTo(px + tile - pad - 2, py + tile * 0.5);
      ctx.moveTo(px + tile * 0.5, py + pad + 1);
      ctx.lineTo(px + tile * 0.5, py + tile * 0.5);
      ctx.stroke();
    }

    _drawItem(ctx, it, tile, nowSec) {
      const cx = (it.x + 0.5) * tile;
      const bob = Math.sin(nowSec * 5 + it.x + it.y) * (tile * 0.05);
      const cy = (it.y + 0.5) * tile + bob;
      const r = tile * 0.33;

      ctx.fillStyle = 'rgba(15, 23, 42, 0.12)';
      ctx.beginPath();
      ctx.ellipse(cx, (it.y + 0.8) * tile, r * 0.7, r * 0.25, 0, 0, Math.PI * 2);
      ctx.fill();

      let bg = '#1e293b';
      if (it.t === 'fire') bg = '#f97316';
      else if (it.t === 'speed') bg = '#10b981';

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx, cy, r + 1.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1.8, tile * 0.075);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      if (it.t === 'bomb') {
        const s = r * 0.45;
        ctx.beginPath();
        ctx.moveTo(cx - s, cy);
        ctx.lineTo(cx + s, cy);
        ctx.moveTo(cx, cy - s);
        ctx.lineTo(cx, cy + s);
        ctx.stroke();
      } else if (it.t === 'fire') {
        ctx.beginPath();
        ctx.moveTo(cx, cy - r * 0.55);
        ctx.quadraticCurveTo(cx + r * 0.5, cy, cx, cy + r * 0.5);
        ctx.quadraticCurveTo(cx - r * 0.5, cy, cx, cy - r * 0.55);
        ctx.fill();
      } else if (it.t === 'speed') {
        ctx.beginPath();
        ctx.moveTo(cx + r * 0.1, cy - r * 0.52);
        ctx.lineTo(cx - r * 0.32, cy + r * 0.05);
        ctx.lineTo(cx + r * 0.02, cy + r * 0.05);
        ctx.lineTo(cx - r * 0.12, cy + r * 0.52);
        ctx.lineTo(cx + r * 0.34, cy - r * 0.06);
        ctx.lineTo(cx, cy - r * 0.06);
        ctx.closePath();
        ctx.fill();
      }
    }

    _drawBomb(ctx, b, tile, nowSec) {
      const cx = (b.x + 0.5) * tile;
      const cy = (b.y + 0.54) * tile;
      const urgency = b.f < 0.7 ? 16 : 7;
      const pulse = 1 + Math.sin(nowSec * urgency + b.id) * (b.f < 0.7 ? 0.09 : 0.05);
      const r = tile * 0.34 * pulse;

      ctx.fillStyle = 'rgba(15, 23, 42, 0.18)';
      ctx.beginPath();
      ctx.ellipse(cx, (b.y + 0.84) * tile, tile * 0.28, tile * 0.1, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = b.f < 0.55 && Math.floor(nowSec * 14) % 2 === 0 ? '#dc2626' : '#1e293b';
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
      ctx.beginPath();
      ctx.arc(cx - r * 0.3, cy - r * 0.3, r * 0.24, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = Math.max(2, tile * 0.07);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx + r * 0.2, cy - r * 0.85);
      ctx.quadraticCurveTo(cx + r * 0.55, cy - r * 1.25, cx + r * 0.78, cy - r * 1.0);
      ctx.stroke();

      const sparkR = tile * (0.1 + 0.03 * Math.sin(nowSec * 24));
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.arc(cx + r * 0.78, cy - r * 1.0, sparkR, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(cx + r * 0.78, cy - r * 1.0, sparkR * 0.52, 0, Math.PI * 2);
      ctx.fill();
    }

    _drawFlame(ctx, fl, tile) {
      const C = BMB.CONST;
      const ratio = Math.max(0, Math.min(1, fl.t / C.FLAME_DURATION));
      const scale = 0.55 + 0.45 * Math.sin(ratio * Math.PI * 0.85 + 0.15);
      const px = fl.x * tile;
      const py = fl.y * tile;

      ctx.save();
      ctx.globalAlpha = Math.min(1, ratio * 2.2);

      const outerPad = tile * (1 - scale) * 0.34;
      ctx.fillStyle = '#fb923c';
      this._roundRect(ctx, px + outerPad, py + outerPad, tile - outerPad * 2, tile - outerPad * 2, tile * 0.24);
      ctx.fill();

      const innerPad = tile * (0.2 + (1 - scale) * 0.28);
      ctx.fillStyle = '#fef08a';
      this._roundRect(ctx, px + innerPad, py + innerPad, tile - innerPad * 2, tile - innerPad * 2, tile * 0.18);
      ctx.fill();

      ctx.restore();
    }

    _drawPlayer(ctx, p, tile, isMe, nowSec) {
      const C = BMB.CONST;
      const cx = p.x * tile;
      const walkBob = p.m ? Math.abs(Math.sin(nowSec * 16 + p.id)) * tile * 0.08 : 0;
      const cy = p.y * tile - walkBob;
      const r = tile * 0.36;
      const color = C.PLAYER_COLORS[p.id] || '#ef4444';
      const dark = C.PLAYER_DARK[p.id] || '#991b1b';

      ctx.fillStyle = 'rgba(15, 23, 42, 0.2)';
      ctx.beginPath();
      ctx.ellipse(cx, p.y * tile + r * 0.78, r * 0.82, r * 0.32, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx, cy, r + (isMe ? 2.4 : 1.6), 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = dark;
      ctx.globalAlpha = 0.22;
      ctx.beginPath();
      ctx.arc(cx, cy + r * 0.18, r * 0.85, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.fill();
      ctx.globalAlpha = 1;

      let ex = 0;
      let ey = 0;
      if (p.f === 'left') ex = -r * 0.24;
      else if (p.f === 'right') ex = r * 0.24;
      else if (p.f === 'up') ey = -r * 0.26;
      else ey = r * 0.14;

      const eyeSpread = r * 0.28;
      const eyeR = Math.max(1.8, r * 0.16);
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(cx + ex - eyeSpread, cy + ey - r * 0.06, eyeR, 0, Math.PI * 2);
      ctx.arc(cx + ex + eyeSpread, cy + ey - r * 0.06, eyeR, 0, Math.PI * 2);
      ctx.fill();

      if (isMe) {
        const tipY = cy - r - 4;
        const triH = Math.max(5, tile * 0.16);
        const triW = Math.max(4, tile * 0.14);
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.moveTo(cx, tipY);
        ctx.lineTo(cx - triW, tipY - triH);
        ctx.lineTo(cx + triW, tipY - triH);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  BMB.GameRenderer = GameRenderer;
})(window);
