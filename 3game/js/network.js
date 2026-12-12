(function (global) {
  'use strict';

  const BMB = (global.BMB = global.BMB || {});

  const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

  function generateRoomCode() {
    let s = '';
    for (let i = 0; i < 4; i++) {
      s += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    }
    return s;
  }

  function randomClientId() {
    return 'bmb3_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  }

  const textDecoder = typeof TextDecoder !== 'undefined' ? new TextDecoder('utf-8') : null;
  function decodePayload(payload) {
    if (typeof payload === 'string') return payload;
    if (textDecoder && payload instanceof Uint8Array) {
      return textDecoder.decode(payload);
    }
    return payload.toString();
  }

  class NetManager {
    constructor(handlers) {
      this.handlers = handlers || {};
      this.client = null;
      this.cid = null;
      this.role = null; // 'host' | 'guest'
      this.roomCode = null;
      this.mySlot = 0;
      this.guestMap = new Map(); // cid -> { slot, lastSeen }
      this._joinTimer = null;
      this._helloInterval = null;
      this._heartbeatInterval = null;
    }

    _topics(code) {
      const base = BMB.CONST.NET_PREFIX + code;
      return {
        c2h: base + '/c2h',
        h2c: base + '/h2c'
      };
    }

    _connectBroker(cid, willTopic, willPayload) {
      if (typeof global.mqtt === 'undefined' || typeof global.mqtt.connect !== 'function') {
        throw new Error('通信ライブラリを読み込めませんでした。ページを再読み込みしてください。');
      }
      this.cid = cid;
      return global.mqtt.connect(BMB.CONST.MQTT_BROKER, {
        clientId: cid,
        clean: true,
        connectTimeout: 10000,
        reconnectPeriod: 1500,
        keepalive: 20,
        will: {
          topic: willTopic,
          payload: JSON.stringify(willPayload),
          qos: 0,
          retain: false
        }
      });
    }

    _publish(topic, obj) {
      if (!this.client || !this.client.connected) return;
      try {
        this.client.publish(topic, JSON.stringify(obj), { qos: 0, retain: false });
      } catch (_) {}
    }

    createHostRoom() {
      this.disconnect();
      return new Promise((resolve, reject) => {
        const code = generateRoomCode();
        const topics = this._topics(code);
        let settled = false;

        let client;
        try {
          const cid = randomClientId();
          client = this._connectBroker(cid, topics.h2c, { type: 'host_leave' });
        } catch (err) {
          reject(err);
          return;
        }

        this.client = client;
        this.role = 'host';
        this.roomCode = code;
        this.mySlot = 0;

        const timeout = setTimeout(() => {
          if (!settled) {
            settled = true;
            this.disconnect();
            reject(new Error('通信サーバーへの接続がタイムアウトしました。電波状況をご確認ください。'));
          }
        }, 12000);

        client.on('connect', () => {
          client.subscribe(topics.c2h, { qos: 0 }, (err) => {
            if (err) {
              if (!settled) {
                settled = true;
                clearTimeout(timeout);
                this.disconnect();
                reject(new Error('部屋の作成に失敗しました。'));
              }
              return;
            }
            if (!settled) {
              settled = true;
              clearTimeout(timeout);
              this._startHostHeartbeat();
              resolve({ roomCode: code });
            }
          });
        });

        client.on('message', (topic, payload) => {
          if (topic !== topics.c2h) return;
          let msg;
          try {
            msg = JSON.parse(decodePayload(payload));
          } catch (_) {
            return;
          }
          if (!msg || typeof msg !== 'object') return;
          this._handleHostMessage(msg, topics);
        });

        client.on('error', (err) => {
          if (!settled) {
            settled = true;
            clearTimeout(timeout);
            this.disconnect();
            reject(new Error('通信サーバーに接続できませんでした。(' + (err && err.message ? err.message : 'error') + ')'));
          }
        });
      });
    }

    _handleHostMessage(msg, topics) {
      const cid = msg.cid;
      if (!cid) return;

      if (msg.type === 'hello') {
        const existing = this.guestMap.get(cid);
        if (existing) {
          existing.lastSeen = Date.now();
          this._publish(topics.h2c, { type: 'welcome', to: cid, slot: existing.slot });
          if (this.handlers.onGuestReady) this.handlers.onGuestReady(existing.slot);
          return;
        }
        if (this.handlers.onGuestHello) {
          const slot = this.handlers.onGuestHello({ peer: cid }, msg.name);
          if (slot === -1) {
            this._publish(topics.h2c, { type: 'reject', to: cid, reason: '満員、または対戦中です。' });
          } else {
            this.guestMap.set(cid, { slot, lastSeen: Date.now() });
            this._publish(topics.h2c, { type: 'welcome', to: cid, slot });
            if (this.handlers.onGuestReady) this.handlers.onGuestReady(slot);
          }
        }
      } else if (msg.type === 'input') {
        const entry = this.guestMap.get(cid);
        if (entry) {
          entry.lastSeen = Date.now();
          if (this.handlers.onGuestInput) {
            this.handlers.onGuestInput(entry.slot, msg.dir, msg.bombSeq);
          }
        }
      } else if (msg.type === 'sync_req') {
        const entry = this.guestMap.get(cid);
        if (entry) {
          entry.lastSeen = Date.now();
          if (this.handlers.onSyncRequest) this.handlers.onSyncRequest();
        }
      } else if (msg.type === 'ping') {
        const entry = this.guestMap.get(cid);
        if (entry) {
          entry.lastSeen = Date.now();
          this._publish(topics.h2c, { type: 'pong', to: cid });
        }
      } else if (msg.type === 'leave') {
        const entry = this.guestMap.get(cid);
        if (entry) {
          this.guestMap.delete(cid);
          if (this.handlers.onGuestDisconnect) {
            this.handlers.onGuestDisconnect(entry.slot);
          }
        }
      }
    }

    _startHostHeartbeat() {
      clearInterval(this._heartbeatInterval);
      this._heartbeatInterval = setInterval(() => {
        if (this.role !== 'host') return;
        const now = Date.now();
        for (const [cid, entry] of this.guestMap.entries()) {
          if (now - entry.lastSeen > 15000) {
            this.guestMap.delete(cid);
            if (this.handlers.onGuestDisconnect) {
              this.handlers.onGuestDisconnect(entry.slot);
            }
          }
        }
      }, 3000);
    }

    joinRoom(rawCode, playerName, onProgress) {
      this.disconnect();
      const code = (rawCode || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (code.length !== 4) {
        return Promise.reject(new Error('4文字の部屋コードを入力してください。'));
      }

      const report = (text) => {
        if (typeof onProgress === 'function') onProgress(text);
      };

      return new Promise((resolve, reject) => {
        const topics = this._topics(code);
        let settled = false;
        let connectedToBroker = false;

        let client;
        try {
          report('通信サーバーに接続中...');
          const cid = randomClientId();
          client = this._connectBroker(cid, topics.c2h, { type: 'leave', cid });
        } catch (err) {
          reject(err);
          return;
        }

        this.client = client;
        this.role = 'guest';
        this.roomCode = code;

        const fail = (message) => {
          if (settled) return;
          settled = true;
          clearTimeout(this._joinTimer);
          clearInterval(this._helloInterval);
          this.disconnect();
          reject(new Error(message));
        };

        this._joinTimer = setTimeout(() => {
          if (!connectedToBroker) {
            fail('通信サーバーへの接続がタイムアウトしました。電波状況をご確認ください。');
          } else {
            fail('部屋が見つからないか、ホストの応答がありません。4桁コードを確認してください。');
          }
        }, 12000);

        const sendHello = () => {
          this._publish(topics.c2h, {
            type: 'hello',
            cid: this.cid,
            name: playerName || ''
          });
        };

        client.on('connect', () => {
          connectedToBroker = true;
          client.subscribe(topics.h2c, { qos: 0 }, (err) => {
            if (err) {
              fail('部屋への参加処理に失敗しました。');
              return;
            }
            if (!settled) {
              report(`部屋 ${code} のホストを呼び出し中...`);
              sendHello();
              clearInterval(this._helloInterval);
              this._helloInterval = setInterval(() => {
                if (!settled) sendHello();
              }, 1200);
            }
          });
        });

        client.on('message', (topic, payload) => {
          if (topic !== topics.h2c) return;
          let msg;
          try {
            msg = JSON.parse(decodePayload(payload));
          } catch (_) {
            return;
          }
          if (!msg || typeof msg !== 'object') return;
          if (msg.to && msg.to !== this.cid) return;

          if (msg.type === 'welcome') {
            if (!settled) {
              settled = true;
              clearTimeout(this._joinTimer);
              clearInterval(this._helloInterval);
              this.mySlot = msg.slot;
              this._startGuestHeartbeat(topics);
              resolve({ slot: msg.slot, roomCode: code });
            }
          } else if (msg.type === 'reject') {
            fail(msg.reason || '入室できませんでした。');
          } else if (msg.type === 'host_leave') {
            if (settled && this.handlers.onHostDisconnect) {
              this.handlers.onHostDisconnect();
            }
          } else if (msg.type === 'lobby') {
            if (this.handlers.onLobbyUpdate) this.handlers.onLobbyUpdate(msg.data);
          } else if (msg.type === 'start') {
            if (this.handlers.onMatchStart) this.handlers.onMatchStart(msg.data);
          } else if (msg.type === 'state') {
            if (this.handlers.onStateSnapshot) this.handlers.onStateSnapshot(msg.data);
          } else if (msg.type === 'to_lobby') {
            if (this.handlers.onReturnToLobby) this.handlers.onReturnToLobby(msg.data);
          } else if (msg.type === 'toast') {
            if (this.handlers.onToast) this.handlers.onToast(msg.message);
          }
        });

        client.on('error', (err) => {
          if (!settled) {
            fail('通信エラーが発生しました。(' + (err && err.message ? err.message : 'error') + ')');
          }
        });
      });
    }

    _startGuestHeartbeat(topics) {
      clearInterval(this._heartbeatInterval);
      this._heartbeatInterval = setInterval(() => {
        if (this.role !== 'guest') return;
        this._publish(topics.c2h, { type: 'ping', cid: this.cid });
      }, 3000);
    }

    broadcast(msg) {
      if (this.role !== 'host' || !this.roomCode) return;
      const topics = this._topics(this.roomCode);
      this._publish(topics.h2c, msg);
    }

    sendSyncRequest() {
      if (this.role !== 'guest' || !this.roomCode || !this.cid) return;
      const topics = this._topics(this.roomCode);
      this._publish(topics.c2h, { type: 'sync_req', cid: this.cid });
    }

    sendInput(dir, bombSeq) {
      if (this.role !== 'guest' || !this.roomCode) return;
      const topics = this._topics(this.roomCode);
      this._publish(topics.c2h, {
        type: 'input',
        cid: this.cid,
        dir,
        bombSeq
      });
    }

    disconnect() {
      clearTimeout(this._joinTimer);
      clearInterval(this._helloInterval);
      clearInterval(this._heartbeatInterval);

      if (this.client && this.roomCode) {
        const topics = this._topics(this.roomCode);
        if (this.role === 'host') {
          this._publish(topics.h2c, { type: 'host_leave' });
        } else if (this.role === 'guest' && this.cid) {
          this._publish(topics.c2h, { type: 'leave', cid: this.cid });
        }
      }

      if (this.client) {
        try { this.client.end(true); } catch (_) {}
        this.client = null;
      }

      this.guestMap.clear();
      this.role = null;
      this.roomCode = null;
      this.cid = null;
    }
  }

  BMB.NetManager = NetManager;
})(window);
