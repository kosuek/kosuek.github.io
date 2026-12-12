(function (global) {
  'use strict';

  const BMB = (global.BMB = global.BMB || {});

  class GameEngine {
    constructor() {
      this.bot = new BMB.BotController();
      this.eventSeq = 0;
      this.recentEvents = [];
      this.resetMatch([], 2);
    }

    resetMatch(playerConfigs, winTarget) {
      this.winTarget = winTarget || 2;
      this.roundNumber = 0;
      this.matchWinnerId = null;
      this.phase = 'idle'; // countdown | playing | round_end | match_end
      this.phaseTimer = 0;
      this.roundWinnerId = null;
      this.roundDraw = false;
      this.wins = [0, 0, 0];
      this.playerConfigs = playerConfigs.map((cfg, idx) => ({
        id: idx,
        name: cfg.name || BMB.CONST.PLAYER_NAMES[idx],
        isBot: Boolean(cfg.isBot)
      }));
      this.inputs = [
        { dir: null, bombSeq: 0, lastProcessedBombSeq: 0 },
        { dir: null, bombSeq: 0, lastProcessedBombSeq: 0 },
        { dir: null, bombSeq: 0, lastProcessedBombSeq: 0 }
      ];
      this.grid = [];
      this.gridVer = 0;
      this.dirtyNet = false;
      this.hiddenItems = new Map();
      this.players = [];
      this.bombs = [];
      this.flames = [];
      this.items = [];
      this.crushPath = [];
      this.nextCrushIndex = 0;
      this.suddenDeathActive = false;
      this.suddenDeathTimer = 0;
      this.timeLeft = BMB.CONST.ROUND_DURATION;
      this.elapsed = 0;
      this.roundEndCheckTimer = null;
      this.nextBombId = 1;
      this.lastCountdownDigit = 4;

      if (this.playerConfigs.length === 3) {
        this.startNextRound();
      }
    }

    startNextRound() {
      const C = BMB.CONST;
      this.roundNumber += 1;
      this.phase = 'countdown';
      this.phaseTimer = C.COUNTDOWN_SECONDS;
      this.lastCountdownDigit = 4;
      this.roundWinnerId = null;
      this.roundDraw = false;
      this.roundEndCheckTimer = null;
      this.timeLeft = C.ROUND_DURATION;
      this.elapsed = 0;
      this.suddenDeathActive = false;
      this.suddenDeathTimer = 0;
      this.bombs = [];
      this.flames = [];
      this.items = [];
      this.hiddenItems.clear();
      this.bot.reset();

      for (const inp of this.inputs) {
        inp.dir = null;
        inp.lastProcessedBombSeq = inp.bombSeq;
      }

      this._generateMap();
      this._buildCrushPath();
      this.dirtyNet = true;

      // Rotate spawn points each round for fairness
      this.players = this.playerConfigs.map((cfg, idx) => {
        const sp = C.SPAWNS[(idx + this.roundNumber - 1) % C.SPAWNS.length];
        return {
          id: idx,
          name: cfg.name,
          isBot: cfg.isBot,
          x: sp.x + 0.5,
          y: sp.y + 0.5,
          facing: 'down',
          alive: true,
          maxBombs: C.BASE_BOMBS,
          range: C.BASE_RANGE,
          speedLevel: 1,
          moving: false
        };
      });
    }

    _generateMap() {
      const C = BMB.CONST;
      const size = C.GRID_SIZE;
      this.grid = Array.from({ length: size }, () => new Array(size).fill(C.TILE_EMPTY));
      this.gridVer += 1;

      // Safe tiles around the 3 spawns
      const safeSet = new Set();
      const markSafe = (x, y) => safeSet.add(`${x},${y}`);
      // Top-left (1,1)
      markSafe(1, 1); markSafe(2, 1); markSafe(1, 2);
      // Top-right (9,1)
      markSafe(9, 1); markSafe(8, 1); markSafe(9, 2);
      // Bottom-center (5,9)
      markSafe(5, 9); markSafe(4, 9); markSafe(6, 9); markSafe(5, 8);

      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          if (x === 0 || x === size - 1 || y === 0 || y === size - 1) {
            this.grid[y][x] = C.TILE_WALL;
          } else if (x % 2 === 0 && y % 2 === 0) {
            this.grid[y][x] = C.TILE_WALL;
          } else if (!safeSet.has(`${x},${y}`)) {
            if (Math.random() < 0.68) {
              this.grid[y][x] = C.TILE_SOFT;
              if (Math.random() < 0.38) {
                const r = Math.random();
                const type = r < 0.38 ? 'bomb' : r < 0.76 ? 'fire' : 'speed';
                this.hiddenItems.set(`${x},${y}`, type);
              }
            }
          }
        }
      }
    }

    _buildCrushPath() {
      const C = BMB.CONST;
      const path = [];
      let left = 1;
      let right = C.GRID_SIZE - 2;
      let top = 1;
      let bottom = C.GRID_SIZE - 2;

      while (left < right && top < bottom) {
        for (let x = left; x <= right; x++) path.push({ x, y: top });
        for (let y = top + 1; y <= bottom; y++) path.push({ x: right, y });
        for (let x = right - 1; x >= left; x--) path.push({ x, y: bottom });
        for (let y = bottom - 1; y > top; y--) path.push({ x: left, y });
        left++;
        right--;
        top++;
        bottom--;
      }

      // Skip permanent solid pillars so falling block rhythm stays uniform
      this.crushPath = path.filter((pt) => this.grid[pt.y][pt.x] !== C.TILE_WALL);
      this.nextCrushIndex = 0;
    }

    setPlayerInput(playerId, dir, bombSeq) {
      const inp = this.inputs[playerId];
      if (!inp) return;
      inp.dir = dir || null;
      if (typeof bombSeq === 'number' && bombSeq > inp.bombSeq) {
        inp.bombSeq = bombSeq;
      }
    }

    setPlayerBotMode(playerId, isBot) {
      if (this.playerConfigs[playerId]) {
        this.playerConfigs[playerId].isBot = isBot;
      }
      if (this.players[playerId]) {
        this.players[playerId].isBot = isBot;
      }
    }

    _pushEvent(type) {
      this.eventSeq += 1;
      this.dirtyNet = true;
      this.recentEvents.push({ seq: this.eventSeq, type });
      if (this.recentEvents.length > 6) {
        this.recentEvents.shift();
      }
    }

    step(dt) {
      const C = BMB.CONST;
      const clampedDt = Math.min(dt, 0.05);
      this.elapsed += clampedDt;

      if (this.phase === 'countdown') {
        for (const inp of this.inputs) {
          inp.lastProcessedBombSeq = inp.bombSeq;
        }
        this.phaseTimer -= clampedDt;
        const digit = Math.ceil(this.phaseTimer);
        if (digit < this.lastCountdownDigit && digit >= 1) {
          this.lastCountdownDigit = digit;
          this._pushEvent('tick');
        }
        if (this.phaseTimer <= 0) {
          this.phase = 'playing';
          this._pushEvent('go');
        }
        return;
      }

      if (this.phase === 'round_end') {
        this.phaseTimer -= clampedDt;
        if (this.phaseTimer <= 0) {
          this.startNextRound();
        }
        return;
      }

      if (this.phase !== 'playing') return;

      // Timer & Sudden Death
      this.timeLeft = Math.max(0, this.timeLeft - clampedDt);
      if (!this.suddenDeathActive && this.timeLeft <= C.SUDDEN_DEATH_START) {
        this.suddenDeathActive = true;
        this.suddenDeathTimer = 1.1;
        this._pushEvent('hurry');
      }
      if (this.suddenDeathActive) {
        this.suddenDeathTimer -= clampedDt;
        if (this.suddenDeathTimer <= 0 && this.nextCrushIndex < this.crushPath.length) {
          this.suddenDeathTimer = C.SUDDEN_DEATH_INTERVAL;
          this._applyNextCrush();
        }
      }

      // Process player inputs & bots
      for (const p of this.players) {
        if (!p.alive) {
          p.moving = false;
          continue;
        }
        let dir = null;
        let wantsBomb = false;

        if (p.isBot) {
          const botIn = this.bot.computeInput(this, p, clampedDt);
          dir = botIn.dir;
          wantsBomb = botIn.bomb;
        } else {
          const inp = this.inputs[p.id];
          dir = inp.dir;
          if (inp.bombSeq > inp.lastProcessedBombSeq) {
            wantsBomb = true;
            inp.lastProcessedBombSeq = inp.bombSeq;
          }
        }

        if (dir && C.DIRS[dir]) {
          p.facing = dir;
          p.moving = true;
          this._movePlayer(p, C.DIRS[dir].x, C.DIRS[dir].y, clampedDt);
        } else {
          p.moving = false;
        }

        if (wantsBomb) {
          this._tryPlaceBomb(p);
        }

        this._checkItemPickup(p);
      }

      // Update bomb pass-through tracking & fuses
      this._updateBombs(clampedDt);

      // Update flames & check hits
      this._updateFlames(clampedDt);

      // Update item grace period
      for (const it of this.items) {
        if (it.grace > 0) it.grace = Math.max(0, it.grace - clampedDt);
      }

      // Check win / draw condition (with brief grace for mutual KOs)
      const alive = this.players.filter((p) => p.alive);
      if (alive.length <= 1 || this.timeLeft <= 0) {
        if (this.roundEndCheckTimer === null) {
          this.roundEndCheckTimer = this.timeLeft <= 0 ? 0 : C.ROUND_END_GRACE;
        } else {
          this.roundEndCheckTimer -= clampedDt;
        }
        if (this.roundEndCheckTimer <= 0) {
          this._finishRound();
        }
      }
    }

    _movePlayer(player, dx, dy, dt) {
      const C = BMB.CONST;
      const speed = C.BASE_SPEED + (player.speedLevel - 1) * C.SPEED_STEP;
      const dist = speed * dt;
      const R = C.PLAYER_RADIUS;

      if (dx !== 0) {
        const nx = player.x + dx * dist;
        if (!this._collides(player, nx, player.y, R)) {
          player.x = nx;
          return;
        }
        // Snap close to obstacle edge
        this._snapX(player, dx, R);

        // Corner sliding assist
        const aheadX = dx > 0 ? Math.floor(player.x) + 1 : Math.floor(player.x) - 1;
        const cy = Math.floor(player.y);
        const offsetY = player.y - (cy + 0.5);

        if (!this._isTileSolidFor(player, aheadX, cy)) {
          // Center of current row is open: nudge smoothly toward row center
          const nudge = Math.sign(-offsetY) * Math.min(Math.abs(offsetY), dist * 1.15);
          if (!this._collides(player, player.x, player.y + nudge, R)) {
            player.y += nudge;
          }
        } else if (offsetY < -0.05 && !this._isTileSolidFor(player, aheadX, cy - 1)) {
          const ny = player.y - dist * 1.05;
          if (!this._collides(player, player.x, ny, R)) player.y = ny;
        } else if (offsetY > 0.05 && !this._isTileSolidFor(player, aheadX, cy + 1)) {
          const ny = player.y + dist * 1.05;
          if (!this._collides(player, player.x, ny, R)) player.y = ny;
        }
      } else if (dy !== 0) {
        const ny = player.y + dy * dist;
        if (!this._collides(player, player.x, ny, R)) {
          player.y = ny;
          return;
        }
        this._snapY(player, dy, R);

        const aheadY = dy > 0 ? Math.floor(player.y) + 1 : Math.floor(player.y) - 1;
        const cx = Math.floor(player.x);
        const offsetX = player.x - (cx + 0.5);

        if (!this._isTileSolidFor(player, cx, aheadY)) {
          const nudge = Math.sign(-offsetX) * Math.min(Math.abs(offsetX), dist * 1.15);
          if (!this._collides(player, player.x + nudge, player.y, R)) {
            player.x += nudge;
          }
        } else if (offsetX < -0.05 && !this._isTileSolidFor(player, cx - 1, aheadY)) {
          const nx = player.x - dist * 1.05;
          if (!this._collides(player, nx, player.y, R)) player.x = nx;
        } else if (offsetX > 0.05 && !this._isTileSolidFor(player, cx + 1, aheadY)) {
          const nx = player.x + dist * 1.05;
          if (!this._collides(player, nx, player.y, R)) player.x = nx;
        }
      }
    }

    _snapX(player, dx, R) {
      const eps = 0.001;
      const targetX = dx > 0 ? Math.floor(player.x + R) + 1 - R - eps : Math.floor(player.x - R) + R + eps;
      if ((dx > 0 && targetX > player.x) || (dx < 0 && targetX < player.x)) {
        if (!this._collides(player, targetX, player.y, R)) {
          player.x = targetX;
        }
      }
    }

    _snapY(player, dy, R) {
      const eps = 0.001;
      const targetY = dy > 0 ? Math.floor(player.y + R) + 1 - R - eps : Math.floor(player.y - R) + R + eps;
      if ((dy > 0 && targetY > player.y) || (dy < 0 && targetY < player.y)) {
        if (!this._collides(player, player.x, targetY, R)) {
          player.y = targetY;
        }
      }
    }

    _isTileSolidFor(player, tx, ty) {
      const C = BMB.CONST;
      if (tx < 0 || tx >= C.GRID_SIZE || ty < 0 || ty >= C.GRID_SIZE) return true;
      if (this.grid[ty][tx] !== C.TILE_EMPTY) return true;
      for (const b of this.bombs) {
        if (b.x === tx && b.y === ty && !b.passableBy.includes(player.id)) {
          return true;
        }
      }
      return false;
    }

    _collides(player, x, y, R) {
      const minX = Math.floor(x - R);
      const maxX = Math.floor(x + R);
      const minY = Math.floor(y - R);
      const maxY = Math.floor(y + R);
      for (let ty = minY; ty <= maxY; ty++) {
        for (let tx = minX; tx <= maxX; tx++) {
          if (this._isTileSolidFor(player, tx, ty)) return true;
        }
      }
      return false;
    }

    _overlapsTile(player, tx, ty) {
      const R = BMB.CONST.PLAYER_RADIUS;
      return (
        player.x + R > tx &&
        player.x - R < tx + 1 &&
        player.y + R > ty &&
        player.y - R < ty + 1
      );
    }

    _tryPlaceBomb(player) {
      const C = BMB.CONST;
      const bx = Math.floor(player.x);
      const by = Math.floor(player.y);
      if (this.grid[by][bx] !== C.TILE_EMPTY) return;

      const ownedCount = this.bombs.filter((b) => b.ownerId === player.id).length;
      if (ownedCount >= player.maxBombs) return;
      if (this.bombs.some((b) => b.x === bx && b.y === by)) return;

      const passableBy = [];
      for (const other of this.players) {
        if (other.alive && this._overlapsTile(other, bx, by)) {
          passableBy.push(other.id);
        }
      }

      this.bombs.push({
        id: this.nextBombId++,
        ownerId: player.id,
        x: bx,
        y: by,
        range: player.range,
        fuse: C.BOMB_FUSE,
        passableBy
      });
      this._pushEvent('bomb');
    }

    _updateBombs(dt) {
      const toExplode = [];
      for (const b of this.bombs) {
        // Update passableBy once players leave the bomb tile
        if (b.passableBy.length > 0) {
          b.passableBy = b.passableBy.filter((pid) => {
            const p = this.players[pid];
            return p && p.alive && this._overlapsTile(p, b.x, b.y);
          });
        }
        b.fuse -= dt;
        if (b.fuse <= 0) {
          toExplode.push(b);
        }
      }
      for (const b of toExplode) {
        if (this.bombs.includes(b)) {
          this._explodeBomb(b);
        }
      }
    }

    _explodeBomb(bomb) {
      const C = BMB.CONST;
      this.bombs = this.bombs.filter((b) => b.id !== bomb.id);
      this._pushEvent('explode');

      const spawnFlame = (x, y, kind) => {
        const existing = this.flames.find((f) => f.x === x && f.y === y);
        if (existing) {
          existing.timer = C.FLAME_DURATION;
          if (kind === 'center') existing.kind = 'center';
        } else {
          this.flames.push({ x, y, timer: C.FLAME_DURATION, kind, ownerId: bomb.ownerId });
        }

        // Chain detonation
        const otherBomb = this.bombs.find((b) => b.x === x && b.y === y);
        if (otherBomb && otherBomb.fuse > C.CHAIN_DELAY) {
          otherBomb.fuse = C.CHAIN_DELAY;
        }

        // Burn exposed items (respecting grace period so freshly revealed items survive)
        this.items = this.items.filter((it) => !(it.x === x && it.y === y && it.grace <= 0));
      };

      spawnFlame(bomb.x, bomb.y, 'center');

      const rays = [
        { dx: 1, dy: 0, kind: 'h' },
        { dx: -1, dy: 0, kind: 'h' },
        { dx: 0, dy: 1, kind: 'v' },
        { dx: 0, dy: -1, kind: 'v' }
      ];

      for (const ray of rays) {
        for (let step = 1; step <= bomb.range; step++) {
          const nx = bomb.x + ray.dx * step;
          const ny = bomb.y + ray.dy * step;
          if (nx < 0 || nx >= C.GRID_SIZE || ny < 0 || ny >= C.GRID_SIZE) break;

          const tile = this.grid[ny][nx];
          if (tile === C.TILE_WALL || tile === C.TILE_CRUSH) break;

          if (tile === C.TILE_SOFT) {
            this.grid[ny][nx] = C.TILE_EMPTY;
            this.gridVer += 1;
            spawnFlame(nx, ny, ray.kind);
            const key = `${nx},${ny}`;
            if (this.hiddenItems.has(key)) {
              this.items.push({
                x: nx,
                y: ny,
                type: this.hiddenItems.get(key),
                grace: C.ITEM_GRACE
              });
              this.hiddenItems.delete(key);
            }
            break;
          }

          spawnFlame(nx, ny, ray.kind);
        }
      }
    }

    _updateFlames(dt) {
      for (const fl of this.flames) {
        fl.timer -= dt;
      }

      // Check player hits against active flames (slightly forgiving inner hitbox)
      const hitR = 0.24;
      for (const p of this.players) {
        if (!p.alive) continue;
        for (const fl of this.flames) {
          if (fl.timer <= 0.05) continue;
          if (
            p.x + hitR > fl.x + 0.08 &&
            p.x - hitR < fl.x + 0.92 &&
            p.y + hitR > fl.y + 0.08 &&
            p.y - hitR < fl.y + 0.92
          ) {
            p.alive = false;
            this._pushEvent('death');
            break;
          }
        }
      }

      this.flames = this.flames.filter((fl) => fl.timer > 0);
    }

    _checkItemPickup(player) {
      const C = BMB.CONST;
      const px = Math.floor(player.x);
      const py = Math.floor(player.y);
      const idx = this.items.findIndex((it) => it.x === px && it.y === py);
      if (idx === -1) return;

      const item = this.items[idx];
      this.items.splice(idx, 1);

      if (item.type === 'bomb') {
        player.maxBombs = Math.min(C.MAX_BOMBS, player.maxBombs + 1);
      } else if (item.type === 'fire') {
        player.range = Math.min(C.MAX_RANGE, player.range + 1);
      } else if (item.type === 'speed') {
        player.speedLevel = Math.min(C.MAX_SPEED_LEVEL, player.speedLevel + 1);
      }
      this._pushEvent('item');
    }

    _applyNextCrush() {
      const C = BMB.CONST;
      const pt = this.crushPath[this.nextCrushIndex++];
      if (!pt) return;

      this.grid[pt.y][pt.x] = C.TILE_CRUSH;
      this.gridVer += 1;
      this.dirtyNet = true;
      this.hiddenItems.delete(`${pt.x},${pt.y}`);
      this.items = this.items.filter((it) => !(it.x === pt.x && it.y === pt.y));
      this.bombs = this.bombs.filter((b) => !(b.x === pt.x && b.y === pt.y));

      for (const p of this.players) {
        if (p.alive && Math.floor(p.x) === pt.x && Math.floor(p.y) === pt.y) {
          p.alive = false;
          this._pushEvent('death');
        }
      }
    }

    _finishRound() {
      const C = BMB.CONST;
      const alive = this.players.filter((p) => p.alive);
      if (alive.length === 1) {
        const winner = alive[0];
        this.roundWinnerId = winner.id;
        this.roundDraw = false;
        this.wins[winner.id] += 1;
        this._pushEvent('win');

        if (this.wins[winner.id] >= this.winTarget) {
          this.matchWinnerId = winner.id;
          this.phase = 'match_end';
          return;
        }
      } else {
        this.roundWinnerId = null;
        this.roundDraw = true;
      }

      this.phase = 'round_end';
      this.phaseTimer = C.ROUND_NEXT_DELAY;
    }

    getSnapshot(includeGrid, includeNames) {
      const wantGrid = includeGrid !== false;
      const wantNames = includeNames !== false;
      const nextCrush =
        this.suddenDeathActive && this.nextCrushIndex < this.crushPath.length
          ? this.crushPath[this.nextCrushIndex]
          : null;

      const snap = {
        phase: this.phase,
        phaseTimer: Math.round(this.phaseTimer * 100) / 100,
        roundNumber: this.roundNumber,
        winTarget: this.winTarget,
        wins: this.wins.slice(),
        roundWinnerId: this.roundWinnerId,
        roundDraw: this.roundDraw,
        matchWinnerId: this.matchWinnerId,
        timeLeft: Math.round(this.timeLeft * 10) / 10,
        suddenDeath: this.suddenDeathActive,
        nextCrush,
        gridVer: this.gridVer,
        players: this.players.map((p) => {
          const obj = {
            id: p.id,
            x: Math.round(p.x * 100) / 100,
            y: Math.round(p.y * 100) / 100,
            f: p.facing,
            a: p.alive ? 1 : 0,
            m: p.moving ? 1 : 0,
            mb: p.maxBombs,
            r: p.range,
            s: p.speedLevel
          };
          if (wantNames) obj.name = p.name;
          return obj;
        }),
        bombs: this.bombs.map((b) => {
          let pb = 0;
          for (const pid of b.passableBy) pb |= 1 << pid;
          return {
            id: b.id,
            x: b.x,
            y: b.y,
            f: Math.round(b.fuse * 100) / 100,
            pb
          };
        }),
        flames: this.flames.map((fl) => ({
          x: fl.x,
          y: fl.y,
          t: Math.round(fl.timer * 100) / 100
        })),
        items: this.items.map((it) => ({
          x: it.x,
          y: it.y,
          t: it.type
        })),
        events: this.recentEvents
      };

      if (wantGrid) {
        snap.grid = this.grid.map((row) => row.join('')).join('|');
      }
      return snap;
    }
  }

  BMB.GameEngine = GameEngine;
})(window);
