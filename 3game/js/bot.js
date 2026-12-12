(function (global) {
  'use strict';

  const BMB = (global.BMB = global.BMB || {});

  class BotController {
    constructor() {
      this.memory = new Map();
    }

    reset() {
      this.memory.clear();
    }

    computeInput(engine, player, dt) {
      const C = BMB.CONST;
      const size = C.GRID_SIZE;
      const out = { dir: null, bomb: false };
      if (!player.alive) return out;

      let mem = this.memory.get(player.id);
      if (!mem) {
        mem = { thinkTimer: 0, target: null, lastDir: null, bombCooldown: 0 };
        this.memory.set(player.id, mem);
      }

      mem.thinkTimer -= dt;
      mem.bombCooldown = Math.max(0, mem.bombCooldown - dt);

      const cx = Math.floor(player.x);
      const cy = Math.floor(player.y);

      const danger = this._buildDangerMap(engine);
      const inDanger = danger[cy][cx] > 0;

      // Re-evaluate immediately if in danger or timer elapsed or reached target
      const reachedTarget =
        mem.target &&
        Math.hypot(player.x - (mem.target.x + 0.5), player.y - (mem.target.y + 0.5)) < 0.18;

      if (inDanger || mem.thinkTimer <= 0 || reachedTarget) {
        mem.thinkTimer = inDanger ? 0.08 : 0.22;
        mem.target = null;

        if (inDanger) {
          mem.target = this._findNearestSafeTile(engine, player, cx, cy, danger);
        } else {
          // 1. Seek nearby safe item
          const itemTarget = this._findBestGoal(engine, player, cx, cy, danger, (x, y) => {
            return engine.items.some((it) => it.x === x && it.y === y);
          }, 7);

          if (itemTarget) {
            mem.target = itemTarget;
          } else {
            // 2. Check if standing next to an enemy or soft block and can safely bomb
            if (mem.bombCooldown <= 0 && this._canPlaceBomb(engine, player, cx, cy)) {
              const adjEnemy = this._isEnemyInRange(engine, player, cx, cy);
              const adjSoft = this._hasAdjacentSoft(engine, cx, cy);
              if ((adjEnemy || adjSoft) && this._hasSafeEscapeAfterBomb(engine, player, cx, cy, danger)) {
                out.bomb = true;
                mem.bombCooldown = 0.65;
                mem.thinkTimer = 0.05;
                return out;
              }
            }

            // 3. Move toward an opponent or soft block
            const attackTarget = this._findBestGoal(engine, player, cx, cy, danger, (x, y) => {
              return this._hasAdjacentSoft(engine, x, y) || this._isEnemyNear(engine, player, x, y);
            }, 14);

            if (attackTarget) {
              mem.target = attackTarget;
            } else {
              // Move toward center to avoid sudden death walls
              mem.target = this._findBestGoal(engine, player, cx, cy, danger, (x, y) => {
                return Math.abs(x - 5) + Math.abs(y - 5) <= 2;
              }, 14);
            }
          }
        }
      }

      if (mem.target) {
        const nextStep = this._nextStepToward(engine, player, cx, cy, mem.target.x, mem.target.y, danger, inDanger);
        if (nextStep) {
          out.dir = this._steerToTile(player, nextStep.x, nextStep.y);
        }
      }

      return out;
    }

    _buildDangerMap(engine, extraBomb) {
      const C = BMB.CONST;
      const size = C.GRID_SIZE;
      const map = Array.from({ length: size }, () => new Uint8Array(size));

      for (const fl of engine.flames) {
        if (fl.y >= 0 && fl.y < size && fl.x >= 0 && fl.x < size) {
          map[fl.y][fl.x] = 2;
        }
      }

      const bombs = extraBomb ? engine.bombs.concat([extraBomb]) : engine.bombs;
      for (const b of bombs) {
        map[b.y][b.x] = Math.max(map[b.y][b.x], 2);
        const dirs = [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1]
        ];
        for (const [dx, dy] of dirs) {
          for (let step = 1; step <= b.range; step++) {
            const nx = b.x + dx * step;
            const ny = b.y + dy * step;
            if (nx < 0 || nx >= size || ny < 0 || ny >= size) break;
            const tile = engine.grid[ny][nx];
            if (tile === C.TILE_WALL || tile === C.TILE_CRUSH) break;
            map[ny][nx] = Math.max(map[ny][nx], 1);
            if (tile === C.TILE_SOFT) break;
          }
        }
      }

      // Upcoming sudden death tiles
      if (engine.suddenDeathActive && engine.nextCrushIndex < engine.crushPath.length) {
        for (let i = 0; i < 3; i++) {
          const idx = engine.nextCrushIndex + i;
          if (idx < engine.crushPath.length) {
            const pt = engine.crushPath[idx];
            map[pt.y][pt.x] = 2;
          }
        }
      }

      return map;
    }

    _isWalkableTile(engine, player, x, y, extraBomb) {
      const C = BMB.CONST;
      if (x < 0 || x >= C.GRID_SIZE || y < 0 || y >= C.GRID_SIZE) return false;
      if (engine.grid[y][x] !== C.TILE_EMPTY) return false;
      if (extraBomb && extraBomb.x === x && extraBomb.y === y) return false;
      for (const b of engine.bombs) {
        if (b.x === x && b.y === y && !b.passableBy.includes(player.id)) {
          return false;
        }
      }
      return true;
    }

    _findNearestSafeTile(engine, player, sx, sy, danger, extraBomb) {
      const C = BMB.CONST;
      const size = C.GRID_SIZE;
      const visited = Array.from({ length: size }, () => new Uint8Array(size));
      const queue = [{ x: sx, y: sy, dist: 0 }];
      visited[sy][sx] = 1;

      while (queue.length > 0) {
        const cur = queue.shift();
        if (danger[cur.y][cur.x] === 0 && (cur.x !== sx || cur.y !== sy)) {
          return { x: cur.x, y: cur.y };
        }
        if (cur.dist >= 8) continue;

        const dirs = [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1]
        ];
        for (const [dx, dy] of dirs) {
          const nx = cur.x + dx;
          const ny = cur.y + dy;
          if (nx < 0 || nx >= size || ny < 0 || ny >= size) continue;
          if (visited[ny][nx]) continue;
          if (!this._isWalkableTile(engine, player, nx, ny, extraBomb)) continue;
          // Avoid walking directly into active flames if possible
          if (engine.flames.some((f) => f.x === nx && f.y === ny)) continue;
          visited[ny][nx] = 1;
          queue.push({ x: nx, y: ny, dist: cur.dist + 1 });
        }
      }
      return null;
    }

    _findBestGoal(engine, player, sx, sy, danger, predicate, maxDist) {
      const C = BMB.CONST;
      const size = C.GRID_SIZE;
      const visited = Array.from({ length: size }, () => new Uint8Array(size));
      const queue = [{ x: sx, y: sy, dist: 0 }];
      visited[sy][sx] = 1;

      while (queue.length > 0) {
        const cur = queue.shift();
        if (cur.dist > 0 && predicate(cur.x, cur.y)) {
          return { x: cur.x, y: cur.y };
        }
        if (cur.dist >= maxDist) continue;

        const dirs = [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1]
        ];
        // Slight shuffle for variety
        const offset = (player.id + Math.floor(engine.elapsed * 2)) % 4;
        for (let i = 0; i < 4; i++) {
          const [dx, dy] = dirs[(i + offset) % 4];
          const nx = cur.x + dx;
          const ny = cur.y + dy;
          if (nx < 0 || nx >= size || ny < 0 || ny >= size) continue;
          if (visited[ny][nx]) continue;
          if (danger[ny][nx] > 0) continue;
          if (!this._isWalkableTile(engine, player, nx, ny)) continue;
          visited[ny][nx] = 1;
          queue.push({ x: nx, y: ny, dist: cur.dist + 1 });
        }
      }
      return null;
    }

    _nextStepToward(engine, player, sx, sy, tx, ty, danger, allowDanger) {
      if (sx === tx && sy === ty) return { x: tx, y: ty };
      const C = BMB.CONST;
      const size = C.GRID_SIZE;
      const visited = Array.from({ length: size }, () => new Uint8Array(size));
      const parent = Array.from({ length: size }, () => new Array(size).fill(null));
      const queue = [{ x: sx, y: sy }];
      visited[sy][sx] = 1;

      let found = false;
      while (queue.length > 0) {
        const cur = queue.shift();
        if (cur.x === tx && cur.y === ty) {
          found = true;
          break;
        }
        const dirs = [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1]
        ];
        for (const [dx, dy] of dirs) {
          const nx = cur.x + dx;
          const ny = cur.y + dy;
          if (nx < 0 || nx >= size || ny < 0 || ny >= size) continue;
          if (visited[ny][nx]) continue;
          if (!this._isWalkableTile(engine, player, nx, ny)) continue;
          if (!allowDanger && danger[ny][nx] > 0) continue;
          if (engine.flames.some((f) => f.x === nx && f.y === ny)) continue;
          visited[ny][nx] = 1;
          parent[ny][nx] = cur;
          queue.push({ x: nx, y: ny });
        }
      }

      if (!found) return null;
      let step = { x: tx, y: ty };
      while (parent[step.y][step.x] && !(parent[step.y][step.x].x === sx && parent[step.y][step.x].y === sy)) {
        step = parent[step.y][step.x];
      }
      return step;
    }

    _steerToTile(player, tx, ty) {
      const dx = tx + 0.5 - player.x;
      const dy = ty + 0.5 - player.y;
      if (Math.abs(dx) < 0.06 && Math.abs(dy) < 0.06) return null;
      if (Math.abs(dx) >= Math.abs(dy)) {
        return dx > 0 ? 'right' : 'left';
      }
      return dy > 0 ? 'down' : 'up';
    }

    _canPlaceBomb(engine, player, cx, cy) {
      const active = engine.bombs.filter((b) => b.ownerId === player.id).length;
      if (active >= player.maxBombs) return false;
      if (engine.bombs.some((b) => b.x === cx && b.y === cy)) return false;
      return true;
    }

    _hasAdjacentSoft(engine, x, y) {
      const C = BMB.CONST;
      const dirs = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1]
      ];
      for (const [dx, dy] of dirs) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx >= 0 && nx < C.GRID_SIZE && ny >= 0 && ny < C.GRID_SIZE) {
          if (engine.grid[ny][nx] === C.TILE_SOFT) return true;
        }
      }
      return false;
    }

    _isEnemyInRange(engine, player, x, y) {
      for (const other of engine.players) {
        if (!other.alive || other.id === player.id) continue;
        const ox = Math.floor(other.x);
        const oy = Math.floor(other.y);
        if (ox === x && Math.abs(oy - y) <= Math.min(player.range, 3)) return true;
        if (oy === y && Math.abs(ox - x) <= Math.min(player.range, 3)) return true;
      }
      return false;
    }

    _isEnemyNear(engine, player, x, y) {
      for (const other of engine.players) {
        if (!other.alive || other.id === player.id) continue;
        const ox = Math.floor(other.x);
        const oy = Math.floor(other.y);
        if (Math.abs(ox - x) + Math.abs(oy - y) <= 2) return true;
      }
      return false;
    }

    _hasSafeEscapeAfterBomb(engine, player, cx, cy) {
      const fakeBomb = { x: cx, y: cy, range: player.range };
      const simDanger = this._buildDangerMap(engine, fakeBomb);
      const safe = this._findNearestSafeTile(engine, player, cx, cy, simDanger, fakeBomb);
      return Boolean(safe);
    }
  }

  BMB.BotController = BotController;
})(window);
