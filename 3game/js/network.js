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

  class NetManager {
    constructor(handlers) {
      this.handlers = handlers || {};
      this.peer = null;
      this.role = null; // 'host' | 'guest' | 'solo'
      this.roomCode = null;
      this.mySlot = 0;
      this.hostConn = null;
      this.guestConns = new Map(); // peerId -> { conn, slot }
      this._joinTimer = null;
      this._onVisibilityBound = () => this._handleVisibilityReturn();
      if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', this._onVisibilityBound);
      }
      if (typeof global.addEventListener === 'function') {
        global.addEventListener('online', this._onVisibilityBound);
      }
    }

    _handleVisibilityReturn() {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      if (this.peer && !this.peer.destroyed && this.peer.disconnected) {
        try {
          this.peer.reconnect();
          if (this.handlers.onToast) {
            this.handlers.onToast('通信サーバーへ再接続しました');
          }
        } catch (_) {}
      }
    }

    _createPeer(id) {
      if (typeof global.Peer === 'undefined') {
        throw new Error('PeerJSライブラリを読み込めませんでした。インターネット接続を確認してください。');
      }
      return new global.Peer(id, {
        debug: 0,
        pingInterval: 5000,
        config: {
          iceCandidatePoolSize: 4,
          iceServers: [
            { urls: 'stun:stun.l.google.com:19302' },
            { urls: 'stun:stun1.l.google.com:19302' },
            { urls: 'stun:stun2.l.google.com:19302' },
            { urls: 'stun:stun.cloudflare.com:3478' }
          ]
        }
      });
    }

    createHostRoom() {
      this.disconnect();
      return new Promise((resolve, reject) => {
        const tryCreate = (attempt) => {
          const code = generateRoomCode();
          const peerId = BMB.CONST.NET_PREFIX + code;
          let settled = false;

          let peer;
          try {
            peer = this._createPeer(peerId);
          } catch (err) {
            reject(err);
            return;
          }

          this.peer = peer;
          this.role = 'host';
          this.mySlot = 0;

          const timeout = setTimeout(() => {
            if (!settled) {
              settled = true;
              this.disconnect();
              reject(new Error('通信サーバーへの接続がタイムアウトしました。'));
            }
          }, 12000);

          peer.on('open', () => {
            if (settled) return;
            settled = true;
            clearTimeout(timeout);
            this.roomCode = code;
            this._setupHostListeners(peer);
            resolve({ roomCode: code });
          });

          peer.on('error', (err) => {
            if (!settled) {
              clearTimeout(timeout);
              if (err && err.type === 'unavailable-id' && attempt < 4) {
                try { peer.destroy(); } catch (_) {}
                tryCreate(attempt + 1);
                return;
              }
              settled = true;
              this.disconnect();
              reject(new Error(this._friendlyError(err)));
            } else if (this.handlers.onError) {
              this.handlers.onError(this._friendlyError(err));
            }
          });
        };

        tryCreate(0);
      });
    }

    _setupHostListeners(peer) {
      peer.on('connection', (conn) => {
        conn.on('open', () => {
          // Wait for guest hello message with player name
        });

        conn.on('data', (msg) => {
          if (!msg || typeof msg !== 'object') return;
          if (msg.type === 'hello') {
            if (this.handlers.onGuestHello) {
              const slot = this.handlers.onGuestHello(conn, msg.name);
              if (slot === -1) {
                this._safeSend(conn, { type: 'reject', reason: '満員、または対戦中です。' });
                setTimeout(() => {
                  try { conn.close(); } catch (_) {}
                }, 250);
              } else {
                this.guestConns.set(conn.peer, { conn, slot });
                this._safeSend(conn, { type: 'welcome', slot });
                if (this.handlers.onGuestReady) {
                  this.handlers.onGuestReady(slot);
                }
              }
            }
          } else if (msg.type === 'input') {
            const entry = this.guestConns.get(conn.peer);
            if (entry && this.handlers.onGuestInput) {
              this.handlers.onGuestInput(entry.slot, msg.dir, msg.bombSeq);
            }
          }
        });

        const handleClose = () => {
          const entry = this.guestConns.get(conn.peer);
          if (entry) {
            this.guestConns.delete(conn.peer);
            if (this.handlers.onGuestDisconnect) {
              this.handlers.onGuestDisconnect(entry.slot);
            }
          }
        };

        conn.on('close', handleClose);
        conn.on('error', handleClose);
      });

      peer.on('disconnected', () => {
        if (this.peer && !this.peer.destroyed) {
          try { this.peer.reconnect(); } catch (_) {}
        }
      });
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
        let settled = false;
        let stage = 'signaling';
        let lastIceState = 'new';
        let peer;
        try {
          report('通信サーバーに接続中...');
          peer = this._createPeer(undefined);
        } catch (err) {
          reject(err);
          return;
        }

        this.peer = peer;
        this.role = 'guest';
        this.roomCode = code;

        const fail = (message) => {
          if (settled) return;
          settled = true;
          clearTimeout(this._joinTimer);
          this.disconnect();
          reject(new Error(message));
        };

        this._joinTimer = setTimeout(() => {
          if (stage === 'signaling') {
            fail('通信サーバーへの接続がタイムアウトしました。電波状況をご確認ください。');
          } else if (stage === 'ice') {
            fail(`P2P接続がタイムアウトしました (${lastIceState})。4G/5G回線やWi-Fiの制限で直接通信がブロックされている可能性があります。`);
          } else {
            fail('ホストからの応答がありません。ホストが部屋画面を開いたままか確認してください。');
          }
        }, 18000);

        peer.on('open', () => {
          stage = 'ice';
          report(`部屋 ${code} へP2P接続中...`);
          const hostId = BMB.CONST.NET_PREFIX + code;
          const conn = peer.connect(hostId, {
            reliable: true,
            serialization: 'json'
          });
          this.hostConn = conn;

          // Monitor ICE state to diagnose carrier NAT / firewall blocks
          let iceWatched = false;
          const watchIce = (tries) => {
            if (settled || iceWatched) return;
            const pc = conn.peerConnection;
            if (!pc) {
              if (tries < 20) setTimeout(() => watchIce(tries + 1), 150);
              return;
            }
            iceWatched = true;
            const updateIce = () => {
              lastIceState = pc.iceConnectionState || lastIceState;
              if (!settled && stage === 'ice') {
                report(`部屋 ${code} へP2P接続中... (${lastIceState})`);
                if (lastIceState === 'failed') {
                  fail('P2P通信が回線側でブロックされました (ICE failed)。同じWi-Fiに繋ぐか、別の人がホストを試してください。');
                }
              }
            };
            pc.addEventListener('iceconnectionstatechange', updateIce);
            updateIce();
          };
          setTimeout(() => watchIce(0), 50);

          conn.on('open', () => {
            stage = 'handshake';
            report('ホストの応答を待っています...');
            this._safeSend(conn, { type: 'hello', name: playerName || '' });
          });

          conn.on('data', (msg) => {
            if (!msg || typeof msg !== 'object') return;
            if (msg.type === 'welcome') {
              if (!settled) {
                settled = true;
                clearTimeout(this._joinTimer);
                this.mySlot = msg.slot;
                resolve({ slot: msg.slot, roomCode: code });
              }
            } else if (msg.type === 'reject') {
              fail(msg.reason || '入室できませんでした。');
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

          const onHostDrop = () => {
            if (!settled) {
              fail('ホストに接続できませんでした。部屋コードを確認してください。');
            } else if (this.handlers.onHostDisconnect) {
              this.handlers.onHostDisconnect();
            }
          };

          conn.on('close', onHostDrop);
          conn.on('error', onHostDrop);
        });

        peer.on('error', (err) => {
          fail(this._friendlyError(err));
        });
      });
    }

    broadcast(msg) {
      if (this.role !== 'host') return;
      for (const entry of this.guestConns.values()) {
        this._safeSend(entry.conn, msg);
      }
    }

    sendToSlot(slot, msg) {
      if (this.role !== 'host') return;
      for (const entry of this.guestConns.values()) {
        if (entry.slot === slot) {
          this._safeSend(entry.conn, msg);
        }
      }
    }

    sendInput(dir, bombSeq) {
      if (this.role !== 'guest' || !this.hostConn) return;
      this._safeSend(this.hostConn, { type: 'input', dir, bombSeq });
    }

    _safeSend(conn, msg) {
      if (conn && conn.open) {
        try {
          conn.send(msg);
        } catch (_) {}
      }
    }

    _friendlyError(err) {
      if (!err) return '通信エラーが発生しました。';
      switch (err.type) {
        case 'peer-unavailable':
          return '指定された部屋が見つかりませんでした。コードを確認してください。';
        case 'network':
        case 'server-error':
        case 'socket-error':
          return 'ネットワーク接続に問題があります。回線を確認して再度お試しください。';
        case 'browser-incompatible':
          return 'お使いのブラウザはWebRTC通信に対応していません。';
        default:
          return `通信エラー (${err.type || 'unknown'})`;
      }
    }

    disconnect() {
      clearTimeout(this._joinTimer);
      for (const entry of this.guestConns.values()) {
        try { entry.conn.close(); } catch (_) {}
      }
      this.guestConns.clear();
      if (this.hostConn) {
        try { this.hostConn.close(); } catch (_) {}
        this.hostConn = null;
      }
      if (this.peer) {
        try { this.peer.destroy(); } catch (_) {}
        this.peer = null;
      }
      this.role = null;
      this.roomCode = null;
    }
  }

  BMB.NetManager = NetManager;
})(window);
