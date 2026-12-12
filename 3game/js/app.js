(function (global) {
  'use strict';

  const BMB = (global.BMB = global.BMB || {});

  class App {
    constructor() {
      this.sound = new BMB.SoundManager();
      this.engine = new BMB.GameEngine();
      this.mode = null; // 'host' | 'guest' | 'solo'
      this.mySlot = 0;
      this.roomCode = null;
      this.winTarget = 2;

      // 3 lobby slots: { type: 'human'|'bot'|'empty', name, peerId }
      this.slots = [
        { type: 'empty', name: '', peerId: null },
        { type: 'empty', name: '', peerId: null },
        { type: 'empty', name: '', peerId: null }
      ];

      this.latestSnapshot = null;
      this.cachedGrid = null;
      this.cachedGridVer = -1;
      this.cachedNames = BMB.CONST.PLAYER_NAMES.slice();
      this.lastSentGridVer = -1;
      this.broadcastCount = 0;
      this.hudCache = { timer: '', hurry: null, players: ['', '', ''], stats: '' };
      this.lastEventSeq = 0;
      this.rafId = null;
      this.lastFrameTime = 0;
      this.lastBroadcastTime = 0;
      this.toastTimer = null;
      this.hurryBannerUntil = 0;
      this.goBannerUntil = 0;
      this.prevPhase = 'idle';
      this.prevSuddenDeath = false;

      this._cacheDom();
      this.renderer = new BMB.GameRenderer(this.el.canvas);
      this.controls = new BMB.InputController(
        this.el.dpad,
        this.el.dpadKnob,
        this.el.btnBomb,
        (dir, bombSeq) => this._onLocalInput(dir, bombSeq)
      );

      this.net = new BMB.NetManager({
        onGuestHello: (conn, name) => this._handleGuestHello(conn, name),
        onGuestReady: () => this._broadcastLobby(),
        onGuestInput: (slot, dir, bombSeq) => this._handleGuestInput(slot, dir, bombSeq),
        onSyncRequest: () => { this.lastSentGridVer = -1; },
        onGuestDisconnect: (slot) => this._handleGuestDisconnect(slot),
        onLobbyUpdate: (data) => this._handleLobbyUpdate(data),
        onMatchStart: (data) => this._handleMatchStart(data),
        onStateSnapshot: (snap) => this._handleStateSnapshot(snap),
        onReturnToLobby: (data) => this._handleReturnToLobby(data),
        onHostDisconnect: () => this._handleHostDisconnect(),
        onToast: (msg) => this.showToast(msg),
        onError: (msg) => this.showToast(msg)
      });

      this._bindUi();
      this._checkUrlRoomParam();
    }

    _cacheDom() {
      const $ = (id) => document.getElementById(id);
      this.el = {
        screenHome: $('screen-home'),
        screenLobby: $('screen-lobby'),
        screenGame: $('screen-game'),

        inputName: $('input-name'),
        inputRoomCode: $('input-room-code'),
        btnCreateRoom: $('btn-create-room'),
        btnJoinRoom: $('btn-join-room'),
        btnSoloPractice: $('btn-solo-practice'),
        btnReload: $('btn-reload'),
        orientBtns: Array.from(document.querySelectorAll('[data-orient-btn]')),
        fsBtns: Array.from(document.querySelectorAll('[data-fs-btn]')),
        homeStatus: $('home-status'),

        btnLobbyBack: $('btn-lobby-back'),
        lobbyRoomCode: $('lobby-room-code'),
        btnCopyLink: $('btn-copy-link'),
        lobbyShareArea: $('lobby-share-area'),
        lobbyQr: $('lobby-qr'),
        lobbyRoleBadge: $('lobby-role-badge'),
        lobbySlots: $('lobby-slots'),
        lobbyHostOptions: $('lobby-host-options'),
        selectWinTarget: $('select-win-target'),
        btnStartMatch: $('btn-start-match'),
        lobbyStatus: $('lobby-status'),

        hudPlayers: $('hud-players'),
        hudTimer: $('hud-timer'),
        btnSoundToggle: $('btn-sound-toggle'),
        btnGameExit: $('btn-game-exit'),
        canvas: $('game-canvas'),
        boardBanner: $('board-banner'),
        bannerText: $('banner-text'),
        bannerSub: $('banner-sub'),
        resultOverlay: $('result-overlay'),
        resultBadge: $('result-badge'),
        resultTitle: $('result-title'),
        resultScores: $('result-scores'),
        resultActions: $('result-actions'),
        btnRematch: $('btn-rematch'),
        btnToLobby: $('btn-to-lobby'),
        resultWaitMsg: $('result-wait-msg'),

        dpad: $('touch-dpad'),
        dpadKnob: $('dpad-knob'),
        btnBomb: $('btn-bomb'),
        statBombs: $('stat-bombs'),
        statFire: $('stat-fire'),
        statSpeed: $('stat-speed'),

        toast: $('toast')
      };

      // Restore saved nickname
      try {
        const saved = localStorage.getItem('bmb3_name');
        if (saved) this.el.inputName.value = saved;
      } catch (_) {}
    }

    _bindUi() {
      this.el.inputName.addEventListener('change', () => {
        try {
          localStorage.setItem('bmb3_name', this.el.inputName.value.trim());
        } catch (_) {}
      });

      this.el.btnCreateRoom.addEventListener('click', () => {
        this.sound.unlock();
        this._startCreateRoom();
      });

      this.el.btnJoinRoom.addEventListener('click', () => {
        this.sound.unlock();
        this._startJoinRoom();
      });

      this.el.inputRoomCode.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          this.sound.unlock();
          this._startJoinRoom();
        }
      });

      this.el.btnSoloPractice.addEventListener('click', () => {
        this.sound.unlock();
        this._startSoloPractice();
      });

      if (this.el.btnReload) {
        this.el.btnReload.addEventListener('click', () => {
          this._hardReload();
        });
      }

      this.el.orientBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          this._toggleOrientation();
        });
      });

      this.el.fsBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          this._toggleFullscreen();
        });
      });

      const onFsChange = () => {
        this._syncViewButtons();
        this._scheduleCanvasResize();
      };
      document.addEventListener('fullscreenchange', onFsChange);
      document.addEventListener('webkitfullscreenchange', onFsChange);

      this.el.btnLobbyBack.addEventListener('click', () => {
        this._leaveToHome();
      });

      this.el.btnCopyLink.addEventListener('click', () => {
        this._copyInviteLink();
      });

      this.el.selectWinTarget.addEventListener('change', () => {
        this.winTarget = Number(this.el.selectWinTarget.value) || 2;
        this._broadcastLobby();
      });

      this.el.btnStartMatch.addEventListener('click', () => {
        this.sound.unlock();
        this._hostStartMatch();
      });

      this.el.btnSoundToggle.addEventListener('click', () => {
        const muted = this.sound.toggleMute();
        this.el.btnSoundToggle.textContent = muted ? '🔇' : '🔊';
      });

      this.el.btnGameExit.addEventListener('click', () => {
        if (this.mode === 'host') {
          this._hostReturnToLobby();
        } else if (this.mode === 'solo') {
          this._stopLoop();
          this.controls.setEnabled(false);
          this._showScreen('home');
        } else {
          this._leaveToHome();
        }
      });

      this.el.btnRematch.addEventListener('click', () => {
        this.sound.unlock();
        if (this.mode === 'host' || this.mode === 'solo') {
          this._hostStartMatch();
        }
      });

      this.el.btnToLobby.addEventListener('click', () => {
        if (this.mode === 'host') {
          this._hostReturnToLobby();
        } else {
          this._leaveToHome();
        }
      });

      const onResize = () => {
        // If phone physically rotated into real landscape, release CSS 90deg rotation so it never double-rotates
        if (document.body.classList.contains('force-landscape') && global.innerWidth > global.innerHeight) {
          document.body.classList.remove('force-landscape');
        }
        if (document.body.classList.contains('force-portrait') && global.innerWidth < global.innerHeight) {
          document.body.classList.remove('force-portrait');
        }
        this._syncViewButtons();
        this._scheduleCanvasResize();
      };
      global.addEventListener('resize', onResize);
      global.addEventListener('orientationchange', onResize);
      this._syncViewButtons();
    }

    _scheduleCanvasResize() {
      if (!this.el.screenGame.classList.contains('active')) return;
      this.renderer.resize();
      requestAnimationFrame(() => {
        if (this.el.screenGame.classList.contains('active')) {
          this.renderer.resize();
        }
      });
      setTimeout(() => {
        if (this.el.screenGame.classList.contains('active')) {
          this.renderer.resize();
        }
      }, 180);
    }

    _isEffectiveLandscape() {
      if (document.body.classList.contains('force-landscape')) return true;
      if (document.body.classList.contains('force-portrait')) return false;
      return global.innerWidth >= global.innerHeight;
    }

    _isFullscreen() {
      return Boolean(document.fullscreenElement || document.webkitFullscreenElement);
    }

    _syncViewButtons() {
      const isLand = this._isEffectiveLandscape();
      const isFs = this._isFullscreen();

      this.el.orientBtns.forEach((btn) => {
        const isCompact = btn.classList.contains('icon-btn');
        if (isCompact) {
          btn.textContent = isLand ? '縦' : '横';
        } else {
          btn.textContent = isLand ? '📱 縦にする' : '📱 横にする';
        }
        btn.classList.toggle('active', document.body.classList.contains('force-landscape'));
      });

      this.el.fsBtns.forEach((btn) => {
        const isCompact = btn.classList.contains('icon-btn');
        if (isCompact) {
          btn.textContent = isFs ? '✕⛶' : '⛶';
        } else {
          btn.textContent = isFs ? '⛶ 全画面解除' : '⛶ 全画面';
        }
        btn.classList.toggle('active', isFs);
      });
    }

    async _toggleOrientation() {
      const isLand = this._isEffectiveLandscape();
      if (!isLand) {
        // Switch to Landscape
        document.body.classList.remove('force-portrait');
        if (global.innerWidth < global.innerHeight) {
          document.body.classList.add('force-landscape');
          // Try native orientation lock if allowed (e.g. Android fullscreen)
          if (global.screen && global.screen.orientation && typeof global.screen.orientation.lock === 'function') {
            try {
              await global.screen.orientation.lock('landscape');
            } catch (_) {
              // Fallback CSS 90deg force-landscape stays active
            }
          }
        }
      } else {
        // Switch to Portrait
        document.body.classList.remove('force-landscape');
        if (global.screen && global.screen.orientation && typeof global.screen.orientation.unlock === 'function') {
          try {
            global.screen.orientation.unlock();
          } catch (_) {}
        }
        if (global.innerWidth >= global.innerHeight) {
          document.body.classList.add('force-portrait');
        }
      }
      this._syncViewButtons();
      this._scheduleCanvasResize();
    }

    async _toggleFullscreen() {
      if (this._isFullscreen()) {
        try {
          if (document.exitFullscreen) await document.exitFullscreen();
          else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
        } catch (_) {}
        this._syncViewButtons();
        this._scheduleCanvasResize();
        return;
      }

      const root = document.documentElement;
      const req = root.requestFullscreen || root.webkitRequestFullscreen;
      if (typeof req === 'function') {
        try {
          await req.call(root);
          this._syncViewButtons();
          this._scheduleCanvasResize();
          return;
        } catch (_) {}
      }

      // iPhone Safari fallback guidance
      const isStandalone =
        global.navigator.standalone === true ||
        (global.matchMedia && global.matchMedia('(display-mode: standalone)').matches);
      if (isStandalone) {
        this.showToast('すでに全画面（PWA）モードで表示中です');
      } else {
        this.showToast('iPhoneは共有ボタン→「ホーム画面に追加」で全画面になります');
      }
    }

    _checkUrlRoomParam() {
      const url = new URL(global.location.href);
      const room = url.searchParams.get('room');
      if (url.searchParams.has('_r')) {
        url.searchParams.delete('_r');
        try {
          global.history.replaceState(null, '', url.toString());
        } catch (_) {}
      }
      if (room) {
        const clean = room.trim().toUpperCase().slice(0, 4);
        this.el.inputRoomCode.value = clean;
        this._setHomeStatus(`招待コード「${clean}」が入力されました。「参加」を押してください。`, false);
      }
    }

    async _hardReload() {
      this._stopLoop();
      this.net.disconnect();
      if (this.el.btnReload) {
        this.el.btnReload.disabled = true;
        this.el.btnReload.textContent = '読み込み中...';
      }
      try {
        if ('caches' in global) {
          const keys = await global.caches.keys();
          await Promise.all(keys.map((k) => global.caches.delete(k)));
        }
      } catch (_) {}
      try {
        const url = new URL(global.location.href);
        url.searchParams.set('_r', String(Date.now()));
        global.location.replace(url.toString());
      } catch (_) {
        global.location.reload();
      }
    }

    _getMyName(fallbackIdx) {
      const val = this.el.inputName.value.trim();
      return val || BMB.CONST.PLAYER_NAMES[fallbackIdx || 0];
    }

    _showScreen(name) {
      this.el.screenHome.classList.toggle('active', name === 'home');
      this.el.screenLobby.classList.toggle('active', name === 'lobby');
      this.el.screenGame.classList.toggle('active', name === 'game');
      if (name === 'game') {
        requestAnimationFrame(() => this.renderer.resize());
      }
    }

    _setHomeStatus(text, isError) {
      this.el.homeStatus.textContent = text || '';
      this.el.homeStatus.classList.toggle('error', Boolean(isError));
    }

    _setHomeBusy(busy) {
      this.el.btnCreateRoom.disabled = busy;
      this.el.btnJoinRoom.disabled = busy;
      this.el.btnSoloPractice.disabled = busy;
    }

    showToast(message) {
      this.el.toast.textContent = message;
      this.el.toast.classList.remove('hidden');
      clearTimeout(this.toastTimer);
      this.toastTimer = setTimeout(() => {
        this.el.toast.classList.add('hidden');
      }, 2400);
    }

    // ===== HOME ACTIONS =====
    async _startCreateRoom() {
      this._setHomeBusy(true);
      this._setHomeStatus('部屋を作成しています...', false);
      try {
        const { roomCode } = await this.net.createHostRoom();
        this.mode = 'host';
        this.mySlot = 0;
        this.roomCode = roomCode;
        this.winTarget = Number(this.el.selectWinTarget.value) || 2;
        this.slots = [
          { type: 'human', name: this._getMyName(0), peerId: 'host' },
          { type: 'empty', name: '', peerId: null },
          { type: 'empty', name: '', peerId: null }
        ];
        this._setHomeStatus('', false);
        this._enterLobbyUi();
      } catch (err) {
        this._setHomeStatus(err.message || '部屋の作成に失敗しました。', true);
      } finally {
        this._setHomeBusy(false);
      }
    }

    async _startJoinRoom() {
      const code = this.el.inputRoomCode.value.trim().toUpperCase();
      if (code.length !== 4) {
        this._setHomeStatus('4文字の部屋コードを入力してください。', true);
        return;
      }
      this._setHomeBusy(true);
      this._setHomeStatus(`部屋 ${code} に接続中...`, false);
      try {
        const { slot, roomCode } = await this.net.joinRoom(
          code,
          this.el.inputName.value.trim(),
          (msg) => this._setHomeStatus(msg, false)
        );
        this.mode = 'guest';
        this.mySlot = slot;
        this.roomCode = roomCode;
        this._setHomeStatus('', false);
        this._enterLobbyUi();
      } catch (err) {
        this._setHomeStatus(err.message || '参加できませんでした。', true);
      } finally {
        this._setHomeBusy(false);
      }
    }

    _startSoloPractice() {
      this.net.disconnect();
      this.mode = 'solo';
      this.mySlot = 0;
      this.roomCode = null;
      this.winTarget = 2;
      this.slots = [
        { type: 'human', name: this._getMyName(0), peerId: 'local' },
        { type: 'bot', name: 'CPU Blue', peerId: null },
        { type: 'bot', name: 'CPU Yellow', peerId: null }
      ];
      this._hostStartMatch();
    }

    _leaveToHome() {
      this._stopLoop();
      this.controls.setEnabled(false);
      this.net.disconnect();
      this.mode = null;
      this.roomCode = null;
      this._setHomeStatus('', false);
      this._showScreen('home');
    }

    // ===== LOBBY =====
    _enterLobbyUi() {
      const isHost = this.mode === 'host';
      this.el.lobbyRoomCode.textContent = this.roomCode || '----';
      this.el.lobbyRoleBadge.textContent = isHost ? 'HOST' : `P${this.mySlot + 1}`;
      this.el.lobbyShareArea.classList.toggle('hidden', !isHost);
      this.el.btnCopyLink.classList.toggle('hidden', !isHost);
      this.el.lobbyHostOptions.classList.toggle('hidden', !isHost);
      this.el.btnStartMatch.classList.toggle('hidden', !isHost);

      if (isHost) {
        this._renderQr();
      }

      this._renderLobbySlots();
      this._showScreen('lobby');
    }

    _getInviteUrl() {
      const url = new URL(global.location.href);
      url.searchParams.delete('_r');
      url.searchParams.set('room', this.roomCode);
      return url.toString();
    }

    _renderQr() {
      this.el.lobbyQr.innerHTML = '';
      if (typeof global.qrcode !== 'function' || !this.roomCode) {
        this.el.lobbyQr.classList.add('hidden');
        return;
      }
      this.el.lobbyQr.classList.remove('hidden');
      try {
        const qr = global.qrcode(0, 'M');
        qr.addData(this._getInviteUrl());
        qr.make();
        this.el.lobbyQr.innerHTML = qr.createSvgTag({ scalable: true, margin: 1 });
      } catch (_) {
        this.el.lobbyQr.classList.add('hidden');
      }
    }

    async _copyInviteLink() {
      const url = this._getInviteUrl();
      try {
        await navigator.clipboard.writeText(url);
        this.showToast('招待URLをコピーしました！');
      } catch (_) {
        this.showToast(`部屋コード: ${this.roomCode}`);
      }
    }

    _renderLobbySlots() {
      const C = BMB.CONST;
      const isHost = this.mode === 'host';
      this.el.lobbySlots.innerHTML = '';

      this.slots.forEach((slot, idx) => {
        const row = document.createElement('div');
        row.className = `slot-row ${slot.type === 'empty' ? 'empty' : ''}`;

        const left = document.createElement('div');
        left.className = 'slot-left';

        const avatar = document.createElement('div');
        avatar.className = 'slot-avatar';
        avatar.style.background = C.PLAYER_COLORS[idx];
        avatar.textContent = `P${idx + 1}`;

        const nameWrap = document.createElement('div');
        nameWrap.className = 'slot-name';
        if (slot.type === 'empty') {
          nameWrap.textContent = '参加待ち...';
          nameWrap.style.color = '#94a3b8';
        } else {
          nameWrap.textContent = slot.name || C.PLAYER_NAMES[idx];
          const tag = document.createElement('span');
          tag.className = 'slot-tag';
          if (idx === this.mySlot) tag.textContent = '(あなた)';
          else if (slot.type === 'bot') tag.textContent = '(CPU)';
          nameWrap.appendChild(tag);
        }

        left.appendChild(avatar);
        left.appendChild(nameWrap);
        row.appendChild(left);

        if (isHost && idx > 0) {
          if (slot.type === 'empty') {
            const btn = document.createElement('button');
            btn.className = 'slot-btn';
            btn.textContent = '+ CPU追加';
            btn.addEventListener('click', () => {
              this.slots[idx] = { type: 'bot', name: `CPU ${C.PLAYER_NAMES[idx]}`, peerId: null };
              this._renderLobbySlots();
              this._broadcastLobby();
            });
            row.appendChild(btn);
          } else if (slot.type === 'bot') {
            const btn = document.createElement('button');
            btn.className = 'slot-btn';
            btn.textContent = 'CPUを外す';
            btn.addEventListener('click', () => {
              this.slots[idx] = { type: 'empty', name: '', peerId: null };
              this._renderLobbySlots();
              this._broadcastLobby();
            });
            row.appendChild(btn);
          }
        }

        this.el.lobbySlots.appendChild(row);
      });

      if (isHost) {
        const filled = this.slots.filter((s) => s.type !== 'empty').length;
        this.el.btnStartMatch.disabled = false;
        this.el.lobbyStatus.textContent =
          filled < 3
            ? '空いている枠は自動でCPUが入って開始できます'
            : '3人そろいました！ゲーム開始できます';
      } else {
        this.el.lobbyStatus.textContent = 'ホストがゲームを開始するのを待っています...';
      }
    }

    _broadcastLobby() {
      if (this.mode !== 'host') return;
      this.net.broadcast({
        type: 'lobby',
        data: {
          slots: this.slots.map((s) => ({ type: s.type, name: s.name })),
          winTarget: this.winTarget
        }
      });
    }

    _handleGuestHello(conn, rawName) {
      if (this.el.screenGame.classList.contains('active')) {
        return -1;
      }
      // Prefer empty slot; if full with bots, replace a bot slot so human can join!
      let slotIdx = this.slots.findIndex((s, i) => i > 0 && s.type === 'empty');
      if (slotIdx === -1) {
        slotIdx = this.slots.findIndex((s, i) => i > 0 && s.type === 'bot');
      }
      if (slotIdx === -1) return -1;

      const cleanName = (rawName || '').trim().slice(0, 10) || BMB.CONST.PLAYER_NAMES[slotIdx];
      this.slots[slotIdx] = {
        type: 'human',
        name: cleanName,
        peerId: conn.peer
      };
      this._renderLobbySlots();
      this.showToast(`${cleanName} が参加しました`);
      return slotIdx;
    }

    _handleGuestDisconnect(slot) {
      const old = this.slots[slot];
      const name = (old && old.name) || `P${slot + 1}`;
      if (this.el.screenGame.classList.contains('active')) {
        // Take over with CPU so the other 2 players can finish!
        this.slots[slot] = { type: 'bot', name: `${name}(CPU)`, peerId: null };
        this.engine.setPlayerBotMode(slot, true);
        if (this.engine.players[slot]) {
          this.engine.players[slot].name = `${name}(CPU)`;
        }
        const msg = `${name} が切断しました（CPUが引き継ぎます）`;
        this.showToast(msg);
        this.net.broadcast({ type: 'toast', message: msg });
      } else {
        this.slots[slot] = { type: 'empty', name: '', peerId: null };
        this._renderLobbySlots();
        this._broadcastLobby();
        this.showToast(`${name} が退出しました`);
      }
    }

    _handleLobbyUpdate(data) {
      if (!data) return;
      this.slots = data.slots.map((s) => ({ type: s.type, name: s.name, peerId: null }));
      this.winTarget = data.winTarget || 2;
      this._renderLobbySlots();
    }

    _handleHostDisconnect() {
      this.showToast('ホストとの接続が切れました');
      this._leaveToHome();
    }

    // ===== MATCH LIFECYCLE =====
    _hostStartMatch() {
      const C = BMB.CONST;
      const configs = this.slots.map((s, idx) => {
        if (s.type === 'human') {
          return { name: s.name || C.PLAYER_NAMES[idx], isBot: false };
        }
        return { name: s.name || `CPU ${C.PLAYER_NAMES[idx]}`, isBot: true };
      });

      this.lastEventSeq = 0;
      this.lastSentGridVer = -1;
      this.broadcastCount = 0;
      this.hudCache = { timer: '', hurry: null, players: ['', '', ''], stats: '' };
      this.prevSuddenDeath = false;
      this.prevPhase = 'countdown';
      this.hurryBannerUntil = 0;
      this.goBannerUntil = 0;
      this.engine.resetMatch(configs, this.winTarget);
      this.latestSnapshot = this.engine.getSnapshot(true, true);
      this.lastSentGridVer = this.latestSnapshot.gridVer;
      this.renderer.resetSmoothing();
      this.controls.reset();
      this.controls.setEnabled(true);

      this.el.resultOverlay.classList.add('hidden');
      this._showScreen('game');
      this._updateHud(this.latestSnapshot);

      if (this.mode === 'host') {
        this.net.broadcast({
          type: 'start',
          data: { winTarget: this.winTarget, names: configs.map((c) => c.name) }
        });
        this.net.broadcast({ type: 'state', data: this.latestSnapshot });
      }

      this._startLoop();
    }

    _handleMatchStart(data) {
      this.winTarget = (data && data.winTarget) || 2;
      if (data && Array.isArray(data.names)) {
        this.cachedNames = data.names.slice();
      }
      this.lastEventSeq = 0;
      this.latestSnapshot = null;
      this.cachedGrid = null;
      this.cachedGridVer = -1;
      this.hudCache = { timer: '', hurry: null, players: ['', '', ''], stats: '' };
      this.prevSuddenDeath = false;
      this.prevPhase = 'countdown';
      this.hurryBannerUntil = 0;
      this.goBannerUntil = 0;
      this.renderer.resetSmoothing();
      this.controls.reset();
      this.controls.setEnabled(true);
      this.el.resultOverlay.classList.add('hidden');
      this._showScreen('game');
      this._startLoop();
    }

    _hostReturnToLobby() {
      this._stopLoop();
      this.controls.setEnabled(false);
      // Restore disconnected CPU-replaced slots to empty
      this.slots.forEach((s, idx) => {
        if (idx > 0 && s.type === 'bot' && s.name.endsWith('(CPU)')) {
          this.slots[idx] = { type: 'empty', name: '', peerId: null };
        }
      });
      this._enterLobbyUi();
      this.net.broadcast({
        type: 'to_lobby',
        data: {
          slots: this.slots.map((s) => ({ type: s.type, name: s.name })),
          winTarget: this.winTarget
        }
      });
    }

    _handleReturnToLobby(data) {
      this._stopLoop();
      this.controls.setEnabled(false);
      if (data) {
        this.slots = data.slots.map((s) => ({ type: s.type, name: s.name, peerId: null }));
        this.winTarget = data.winTarget || 2;
      }
      this._enterLobbyUi();
    }

    // ===== INPUT & SYNC =====
    _onLocalInput(dir, bombSeq) {
      if (this.mode === 'host' || this.mode === 'solo') {
        this.engine.setPlayerInput(this.mySlot, dir, bombSeq);
      } else if (this.mode === 'guest') {
        this.net.sendInput(dir, bombSeq);
      }
    }

    _handleGuestInput(slot, dir, bombSeq) {
      this.engine.setPlayerInput(slot, dir, bombSeq);
    }

    _handleStateSnapshot(snap) {
      if (!snap) return;
      // Merge delta grid & cached player names
      if (snap.grid) {
        this.cachedGrid = snap.grid;
        this.cachedGridVer = snap.gridVer;
      } else {
        if (snap.gridVer !== undefined && snap.gridVer !== this.cachedGridVer) {
          this.net.sendSyncRequest();
        }
        if (this.cachedGrid) {
          snap.grid = this.cachedGrid;
          snap.gridVer = this.cachedGridVer;
        }
      }
      if (Array.isArray(snap.players)) {
        for (let i = 0; i < snap.players.length; i++) {
          const p = snap.players[i];
          if (p.name) {
            this.cachedNames[p.id] = p.name;
          } else {
            p.name = this.cachedNames[p.id] || BMB.CONST.PLAYER_NAMES[p.id];
          }
        }
      }
      this.latestSnapshot = snap;
      this._processSnapshotEvents(snap);
      this._updateHud(snap);
    }

    _processSnapshotEvents(snap) {
      if (!snap || !Array.isArray(snap.events)) return;
      for (const ev of snap.events) {
        if (ev.seq > this.lastEventSeq) {
          this.lastEventSeq = ev.seq;
          this.sound.play(ev.type);
        }
      }
      if (snap.phase === 'playing' && this.prevPhase === 'countdown') {
        this.goBannerUntil = performance.now() + 550;
      }
      this.prevPhase = snap.phase;
      if (snap.suddenDeath && !this.prevSuddenDeath) {
        this.prevSuddenDeath = true;
        this.hurryBannerUntil = performance.now() + 1400;
      } else if (!snap.suddenDeath) {
        this.prevSuddenDeath = false;
      }
    }

    // ===== GAME LOOP =====
    _startLoop() {
      this._stopLoop();
      this.lastFrameTime = performance.now();
      this.lastBroadcastTime = 0;

      const tick = (now) => {
        const dt = (now - this.lastFrameTime) / 1000;
        this.lastFrameTime = now;

        if (this.mode === 'host' || this.mode === 'solo') {
          this.engine.step(dt);
          const snap = this.engine.getSnapshot(true, true);
          this.latestSnapshot = snap;
          this._processSnapshotEvents(snap);
          this._updateHud(snap);

          if (this.mode === 'host') {
            const elapsedSinceSend = now - this.lastBroadcastTime;
            const urgent = this.engine.dirtyNet && elapsedSinceSend >= 16;
            if (urgent || elapsedSinceSend >= BMB.CONST.SNAPSHOT_MS) {
              this.lastBroadcastTime = now;
              this.engine.dirtyNet = false;
              this.broadcastCount += 1;
              const isKeyframe = this.broadcastCount % 25 === 0;
              const needGrid = isKeyframe || this.engine.gridVer !== this.lastSentGridVer;
              const netSnap = needGrid || isKeyframe
                ? this.engine.getSnapshot(needGrid, isKeyframe)
                : this.engine.getSnapshot(false, false);
              if (needGrid) this.lastSentGridVer = this.engine.gridVer;
              this.net.broadcast({ type: 'state', data: netSnap });
            }
          }
        }

        if (this.latestSnapshot) {
          this.renderer.render(
            this.latestSnapshot,
            this.mySlot,
            now / 1000,
            dt,
            this.mode === 'guest',
            this.controls.activeDir
          );
          this._updateBanners(this.latestSnapshot, now);
        }

        this.rafId = requestAnimationFrame(tick);
      };

      this.rafId = requestAnimationFrame(tick);
    }

    _stopLoop() {
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    }

    // ===== HUD & OVERLAYS (DOM-diffed to avoid mobile reflow overhead) =====
    _updateHud(snap) {
      if (!snap) return;
      const C = BMB.CONST;

      // Timer (only mutate DOM when second changes)
      const sec = Math.ceil(snap.timeLeft);
      const mm = String(Math.floor(sec / 60)).padStart(2, '0');
      const ss = String(sec % 60).padStart(2, '0');
      const timerStr = `${mm}:${ss}`;
      if (this.hudCache.timer !== timerStr) {
        this.hudCache.timer = timerStr;
        this.el.hudTimer.textContent = timerStr;
      }
      if (this.hudCache.hurry !== snap.suddenDeath) {
        this.hudCache.hurry = snap.suddenDeath;
        this.el.hudTimer.classList.toggle('hurry', snap.suddenDeath);
      }

      // Create 3 player pills once
      if (this.el.hudPlayers.children.length !== 3) {
        this.el.hudPlayers.innerHTML = '';
        for (let i = 0; i < 3; i++) {
          const pill = document.createElement('div');
          pill.className = 'hud-pill';
          pill.innerHTML = `
            <span class="hud-dot" style="background:${C.PLAYER_COLORS[i]}"></span>
            <div class="hud-pill-info">
              <div class="hud-pill-name"></div>
              <div class="hud-pill-wins"></div>
            </div>
          `;
          this.el.hudPlayers.appendChild(pill);
        }
      }

      const target = snap.winTarget || 2;
      for (let idx = 0; idx < snap.players.length; idx++) {
        const p = snap.players[idx];
        const w = (snap.wins && snap.wins[idx]) || 0;
        const sig = `${p.name}|${p.a}|${w}|${target}|${idx === this.mySlot ? 1 : 0}`;
        if (this.hudCache.players[idx] === sig) continue;
        this.hudCache.players[idx] = sig;

        const pill = this.el.hudPlayers.children[idx];
        if (!pill) continue;
        pill.classList.toggle('me', idx === this.mySlot);
        pill.classList.toggle('dead', !p.a);
        pill.querySelector('.hud-pill-name').textContent = p.name;

        let pipsHtml = '';
        for (let k = 0; k < target; k++) {
          pipsHtml += `<span class="win-pip ${k < w ? 'filled' : ''}"></span>`;
        }
        pill.querySelector('.hud-pill-wins').innerHTML = pipsHtml;
      }

      // Local player stats strip
      const me = snap.players[this.mySlot];
      if (me) {
        const statSig = `${me.mb}|${me.r}|${me.s}`;
        if (this.hudCache.stats !== statSig) {
          this.hudCache.stats = statSig;
          this.el.statBombs.textContent = me.mb;
          this.el.statFire.textContent = me.r;
          this.el.statSpeed.textContent = me.s;
        }
      }
    }

    _updateBanners(snap, nowMs) {
      const banner = this.el.boardBanner;
      const overlay = this.el.resultOverlay;

      if (snap.phase === 'match_end') {
        banner.classList.add('hidden');
        if (overlay.classList.contains('hidden')) {
          this._showResultOverlay(snap);
        }
        return;
      }

      overlay.classList.add('hidden');

      if (snap.phase === 'countdown') {
        const n = Math.max(1, Math.ceil(snap.phaseTimer));
        this.el.bannerText.textContent = String(n);
        this.el.bannerSub.textContent = `ROUND ${snap.roundNumber}`;
        banner.classList.remove('hidden');
      } else if (snap.phase === 'round_end') {
        if (snap.roundDraw) {
          this.el.bannerText.textContent = 'DRAW';
          this.el.bannerSub.textContent = '引き分け！次のラウンドへ';
        } else {
          const winner = snap.players[snap.roundWinnerId];
          this.el.bannerText.textContent = `${winner ? winner.name : 'WIN'} WIN!`;
          this.el.bannerSub.textContent = '次のラウンドへ...';
        }
        banner.classList.remove('hidden');
      } else if (nowMs < this.goBannerUntil) {
        this.el.bannerText.textContent = 'GO!';
        this.el.bannerSub.textContent = '';
        banner.classList.remove('hidden');
      } else if (nowMs < this.hurryBannerUntil) {
        this.el.bannerText.textContent = 'HURRY UP!';
        this.el.bannerSub.textContent = '外周からブロックが迫ります';
        banner.classList.remove('hidden');
      } else {
        banner.classList.add('hidden');
      }
    }

    _showResultOverlay(snap) {
      const C = BMB.CONST;
      const winner = snap.players[snap.matchWinnerId];
      this.el.resultBadge.textContent = 'CHAMPION';
      this.el.resultTitle.textContent = winner ? `${winner.name} の勝利！` : '試合終了';
      this.el.resultTitle.style.color = winner ? C.PLAYER_COLORS[winner.id] : '#1e293b';

      this.el.resultScores.innerHTML = '';
      const ranked = snap.players
        .map((p, idx) => ({ p, wins: snap.wins[idx] || 0 }))
        .sort((a, b) => b.wins - a.wins);

      for (const item of ranked) {
        const row = document.createElement('div');
        row.className = 'result-score-row';
        row.innerHTML = `
          <div class="result-score-left">
            <span class="dot" style="background:${C.PLAYER_COLORS[item.p.id]}"></span>
            <span>${this._escapeHtml(item.p.name)}</span>
          </div>
          <span>${item.wins} 勝</span>
        `;
        this.el.resultScores.appendChild(row);
      }

      const canControl = this.mode === 'host' || this.mode === 'solo';
      this.el.resultActions.classList.toggle('hidden', !canControl);
      this.el.btnToLobby.textContent = this.mode === 'solo' ? 'トップへ' : 'ロビーへ';
      this.el.resultWaitMsg.textContent = canControl ? '' : 'ホストの選択を待っています...';

      this.el.resultOverlay.classList.remove('hidden');
    }

    _escapeHtml(str) {
      return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    }
  }

  global.addEventListener('DOMContentLoaded', () => {
    BMB.app = new App();
  });
})(window);
