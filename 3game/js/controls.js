(function (global) {
  'use strict';

  const BMB = (global.BMB = global.BMB || {});

  class InputController {
    constructor(dpadEl, knobEl, bombBtnEl, onChange) {
      this.dpadEl = dpadEl;
      this.knobEl = knobEl;
      this.bombBtnEl = bombBtnEl;
      this.onChange = onChange;

      this.dirEls = {};
      dpadEl.querySelectorAll('.dpad-dir').forEach((el) => {
        this.dirEls[el.dataset.dir] = el;
      });

      this.touchDir = null;
      this.keyStack = [];
      this.activeDir = null;
      this.bombSeq = 0;
      this.activePointerId = null;
      this.enabled = false;

      this._bindTouch();
      this._bindKeyboard();
    }

    setEnabled(flag) {
      this.enabled = Boolean(flag);
      if (!this.enabled) {
        this.touchDir = null;
        this.keyStack = [];
        this.activePointerId = null;
        this._syncDir();
      }
    }

    reset() {
      this.touchDir = null;
      this.keyStack = [];
      this.activePointerId = null;
      this.activeDir = null;
      this._updateVisuals(null);
    }

    _bindTouch() {
      const dpad = this.dpadEl;

      const calcDir = (clientX, clientY) => {
        const rect = dpad.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        let dx = clientX - cx;
        let dy = clientY - cy;
        // Remap screen vector to local D-pad axes when CSS 90deg landscape rotation is active
        if (document.body.classList.contains('force-landscape')) {
          const sx = dx;
          const sy = dy;
          dx = sy;
          dy = -sx;
        }
        if (Math.hypot(dx, dy) < 12) return null;
        if (Math.abs(dx) >= Math.abs(dy)) {
          return dx > 0 ? 'right' : 'left';
        }
        return dy > 0 ? 'down' : 'up';
      };

      dpad.addEventListener('pointerdown', (e) => {
        if (!this.enabled) return;
        e.preventDefault();
        this.activePointerId = e.pointerId;
        try { dpad.setPointerCapture(e.pointerId); } catch (_) {}
        dpad.classList.add('pressed');
        this.touchDir = calcDir(e.clientX, e.clientY);
        this._syncDir();
      });

      dpad.addEventListener('pointermove', (e) => {
        if (!this.enabled || e.pointerId !== this.activePointerId) return;
        e.preventDefault();
        this.touchDir = calcDir(e.clientX, e.clientY);
        this._syncDir();
      });

      const endDpad = (e) => {
        if (e.pointerId !== this.activePointerId) return;
        this.activePointerId = null;
        dpad.classList.remove('pressed');
        this.touchDir = null;
        this._syncDir();
      };

      dpad.addEventListener('pointerup', endDpad);
      dpad.addEventListener('pointercancel', endDpad);

      // Bomb button (zero-delay pointerdown trigger)
      const bomb = this.bombBtnEl;
      bomb.addEventListener('pointerdown', (e) => {
        if (!this.enabled) return;
        e.preventDefault();
        bomb.classList.add('pressed');
        this._triggerBomb();
      });
      const endBomb = () => bomb.classList.remove('pressed');
      bomb.addEventListener('pointerup', endBomb);
      bomb.addEventListener('pointercancel', endBomb);
      bomb.addEventListener('pointerleave', endBomb);
    }

    _bindKeyboard() {
      const keyMap = {
        ArrowUp: 'up',
        KeyW: 'up',
        ArrowDown: 'down',
        KeyS: 'down',
        ArrowLeft: 'left',
        KeyA: 'left',
        ArrowRight: 'right',
        KeyD: 'right'
      };

      global.addEventListener('keydown', (e) => {
        if (!this.enabled) return;
        const tag = document.activeElement && document.activeElement.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

        const dir = keyMap[e.code];
        if (dir) {
          e.preventDefault();
          if (!this.keyStack.includes(dir)) {
            this.keyStack.push(dir);
            this._syncDir();
          }
          return;
        }

        if (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyZ' || e.code === 'KeyJ') {
          e.preventDefault();
          if (!e.repeat) {
            this.bombBtnEl.classList.add('pressed');
            this._triggerBomb();
          }
        }
      });

      global.addEventListener('keyup', (e) => {
        const dir = keyMap[e.code];
        if (dir) {
          this.keyStack = this.keyStack.filter((d) => d !== dir);
          this._syncDir();
          return;
        }
        if (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyZ' || e.code === 'KeyJ') {
          this.bombBtnEl.classList.remove('pressed');
        }
      });

      global.addEventListener('blur', () => {
        this.keyStack = [];
        this.touchDir = null;
        this._syncDir();
      });
    }

    _triggerBomb() {
      this.bombSeq += 1;
      if (navigator.vibrate) {
        try { navigator.vibrate(18); } catch (_) {}
      }
      if (this.onChange) {
        this.onChange(this.activeDir, this.bombSeq);
      }
    }

    _syncDir() {
      const next = this.touchDir || (this.keyStack.length ? this.keyStack[this.keyStack.length - 1] : null);
      if (next !== this.activeDir) {
        this.activeDir = next;
        this._updateVisuals(next);
        if (this.onChange) {
          this.onChange(this.activeDir, this.bombSeq);
        }
      }
    }

    _updateVisuals(dir) {
      for (const key of Object.keys(this.dirEls)) {
        this.dirEls[key].classList.toggle('active', key === dir);
      }
      let tx = 0;
      let ty = 0;
      if (dir === 'up') ty = -10;
      else if (dir === 'down') ty = 10;
      else if (dir === 'left') tx = -10;
      else if (dir === 'right') tx = 10;
      this.knobEl.style.transform = `translate(${tx}px, ${ty}px)`;
    }
  }

  BMB.InputController = InputController;
})(window);
