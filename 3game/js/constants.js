(function (global) {
  'use strict';

  const BMB = (global.BMB = global.BMB || {});

  BMB.CONST = {
    GRID_SIZE: 11,
    TILE_EMPTY: 0,
    TILE_WALL: 1,
    TILE_SOFT: 2,
    TILE_CRUSH: 3,

    PLAYER_RADIUS: 0.34,
    BASE_SPEED: 3.55,
    SPEED_STEP: 0.45,
    MAX_SPEED_LEVEL: 5,
    BASE_BOMBS: 1,
    MAX_BOMBS: 5,
    BASE_RANGE: 2,
    MAX_RANGE: 6,

    BOMB_FUSE: 2.35,
    CHAIN_DELAY: 0.06,
    FLAME_DURATION: 0.48,
    ITEM_GRACE: 0.65,

    ROUND_DURATION: 90,
    SUDDEN_DEATH_START: 30,
    SUDDEN_DEATH_INTERVAL: 0.55,

    COUNTDOWN_SECONDS: 2.7,
    ROUND_END_GRACE: 0.85,
    ROUND_NEXT_DELAY: 2.4,

    NET_PREFIX: 'bmb3/v1/',
    MQTT_BROKER: 'wss://broker.emqx.io:8084/mqtt',
    SNAPSHOT_MS: 60,

    PLAYER_COLORS: ['#ef4444', '#3b82f6', '#eab308'],
    PLAYER_DARK: ['#b91c1c', '#1d4ed8', '#a16207'],
    PLAYER_NAMES: ['Red', 'Blue', 'Yellow'],

    SPAWNS: [
      { x: 1, y: 1 },
      { x: 9, y: 1 },
      { x: 5, y: 9 }
    ],

    DIRS: {
      up: { x: 0, y: -1 },
      down: { x: 0, y: 1 },
      left: { x: -1, y: 0 },
      right: { x: 1, y: 0 }
    },

    ITEM_TYPES: ['bomb', 'fire', 'speed']
  };
})(window);
