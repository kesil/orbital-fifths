(function (global) {
  'use strict';

  var NS = (global.OrbitalFifths = global.OrbitalFifths || {});
  var Theory = NS.Theory;
  var Audio = NS.Audio;

  var SVG_NS = 'http://www.w3.org/2000/svg';
  var CX = 380;
  var CY = 380;

  var RINGS = {
    bezel: { rIn: 342, rOut: 368 },
    major: { rIn: 256, rOut: 336, labelR: 304, romanR: 274 },
    minor: { rIn: 184, rOut: 252, labelR: 226, romanR: 199 },
    dim: { rIn: 124, rOut: 180, labelR: 158, romanR: 136 }
  };

  function degToRad(deg) {
    return (deg * Math.PI) / 180;
  }

  function polar(cx, cy, r, angleDeg) {
    var rad = degToRad(angleDeg);
    return {
      x: cx + r * Math.cos(rad),
      y: cy + r * Math.sin(rad)
    };
  }

  function createAnnularSectorPath(cx, cy, rIn, rOut, startDeg, endDeg) {
    var p1 = polar(cx, cy, rOut, startDeg);
    var p2 = polar(cx, cy, rOut, endDeg);
    var p3 = polar(cx, cy, rIn, endDeg);
    var p4 = polar(cx, cy, rIn, startDeg);
    var largeArc = Math.abs(endDeg - startDeg) > 180 ? 1 : 0;

    return [
      'M', p1.x.toFixed(2), p1.y.toFixed(2),
      'A', rOut, rOut, 0, largeArc, 1, p2.x.toFixed(2), p2.y.toFixed(2),
      'L', p3.x.toFixed(2), p3.y.toFixed(2),
      'A', rIn, rIn, 0, largeArc, 0, p4.x.toFixed(2), p4.y.toFixed(2),
      'Z'
    ].join(' ');
  }

  function createArcPath(cx, cy, r, startDeg, endDeg) {
    var p1 = polar(cx, cy, r, startDeg);
    var p2 = polar(cx, cy, r, endDeg);
    var largeArc = Math.abs(endDeg - startDeg) > 180 ? 1 : 0;
    return [
      'M', p1.x.toFixed(2), p1.y.toFixed(2),
      'A', r, r, 0, largeArc, 1, p2.x.toFixed(2), p2.y.toFixed(2)
    ].join(' ');
  }

  function createHarmonicWindowPath(kCenter) {
    var centerDeg = -90 + kCenter * 30;
    var outerStart = centerDeg - 44.7;
    var outerEnd = centerDeg + 44.7;
    var innerStart = centerDeg - 14.7;
    var innerEnd = centerDeg + 14.7;

    var rOuter = 340;
    var rMidStep = 183;
    var rInner = 122;

    var p1 = polar(CX, CY, rOuter, outerStart);
    var p2 = polar(CX, CY, rOuter, outerEnd);
    var p3 = polar(CX, CY, rMidStep, outerEnd);
    var p4 = polar(CX, CY, rMidStep, innerEnd);
    var p5 = polar(CX, CY, rInner, innerEnd);
    var p6 = polar(CX, CY, rInner, innerStart);
    var p7 = polar(CX, CY, rMidStep, innerStart);
    var p8 = polar(CX, CY, rMidStep, outerStart);

    return [
      'M', p1.x.toFixed(2), p1.y.toFixed(2),
      'A', rOuter, rOuter, 0, 0, 1, p2.x.toFixed(2), p2.y.toFixed(2),
      'L', p3.x.toFixed(2), p3.y.toFixed(2),
      'A', rMidStep, rMidStep, 0, 0, 0, p4.x.toFixed(2), p4.y.toFixed(2),
      'L', p5.x.toFixed(2), p5.y.toFixed(2),
      'A', rInner, rInner, 0, 0, 0, p6.x.toFixed(2), p6.y.toFixed(2),
      'L', p7.x.toFixed(2), p7.y.toFixed(2),
      'A', rMidStep, rMidStep, 0, 0, 0, p8.x.toFixed(2), p8.y.toFixed(2),
      'Z'
    ].join(' ');
  }

  function svgEl(tag, attrs, parent) {
    var el = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      for (var k in attrs) {
        if (Object.prototype.hasOwnProperty.call(attrs, k)) {
          el.setAttribute(k, attrs[k]);
        }
      }
    }
    if (parent) parent.appendChild(el);
    return el;
  }

  function setTipAttrs(el, tip) {
    if (!el || !tip) return;
    if (tip.title) el.setAttribute('data-tip-title', tip.title);
    if (tip.badge) el.setAttribute('data-tip-badge', tip.badge);
    if (tip.tone) el.setAttribute('data-tip-tone', tip.tone);
    if (tip.body) el.setAttribute('data-tip-body', tip.body);
    if (tip.meta) el.setAttribute('data-tip-meta', tip.meta);
    if (tip.hint) el.setAttribute('data-tip-hint', tip.hint);
  }

  function createWheel(container, onWedgeActivate, onBezelSelect, opts) {
    container.innerHTML = '';
    opts = opts || {};
    var isZen = Boolean(opts.isZen);
    var idPrefix = isZen ? 'zen-' : '';
    var wedgeBaseCls = isZen ? 'zen-cof-wedge' : 'cof-wedge';
    var labelBaseCls = isZen ? 'zen-cof-chord-label' : 'cof-chord-label';
    var bezelBaseCls = isZen ? 'zen-cof-bezel-slot' : 'cof-bezel-slot';
    var lastTouchInfo = { t: 0, x: -999, y: -999 };
    var ZEN_DRAG_THRESHOLD = 6;
    var ZEN_HOLD_SPIN_MS = 280;
    var currentBaseRotDeg = 0;
    var userSpinDeg = 0;
    var lastZoomToKey = null;
    var lastKeySig = '';
    var spinSession = null;
    var lastSpinEndTime = 0;
    var spinMoveRaf = null;
    var spinInertiaRaf = null;
    var activePressCancelFns = [];

    function isSyntheticTouchGhost(ev) {
      return (Date.now() - lastTouchInfo.t < 450) &&
        Math.abs(ev.clientX - lastTouchInfo.x) < 14 &&
        Math.abs(ev.clientY - lastTouchInfo.y) < 14;
    }

    function isSpinDraggingNow() {
      return Boolean((spinSession && spinSession.dragging) || (performance.now() - lastSpinEndTime < 80));
    }

    function stopSpinInertia() {
      if (spinInertiaRaf !== null) {
        global.cancelAnimationFrame(spinInertiaRaf);
        spinInertiaRaf = null;
      }
    }

    function cancelPendingPresses() {
      for (var cpi = 0; cpi < activePressCancelFns.length; cpi++) {
        try { activePressCancelFns[cpi](); } catch (e) {}
      }
      activePressCancelFns = [];
    }

    var svg = svgEl('svg', {
      viewBox: '0 0 760 760',
      class: isZen ? 'cof-svg zen-cof-svg' : 'cof-svg',
      role: 'group',
      'aria-label': isZen ? 'Zen Interactive Circle of Fifths' : 'Interactive Circle of Fifths Instrument'
    }, container);

    // Defs for studio glow and radial backdrop
    var defs = svgEl('defs', {}, svg);

    var bgGrad = svgEl('radialGradient', { id: idPrefix + 'cof-hub-grad', cx: '50%', cy: '50%', r: '50%' }, defs);
    svgEl('stop', { offset: '0%', 'stop-color': '#182236' }, bgGrad);
    svgEl('stop', { offset: '75%', 'stop-color': '#0f1624' }, bgGrad);
    svgEl('stop', { offset: '100%', 'stop-color': '#090d16' }, bgGrad);

    function addRingGrad(id, innerHex, outerHex) {
      var g = svgEl('radialGradient', {
        id: id,
        gradientUnits: 'userSpaceOnUse',
        cx: String(CX),
        cy: String(CY),
        r: '345'
      }, defs);
      svgEl('stop', { offset: '38%', 'stop-color': innerHex }, g);
      svgEl('stop', { offset: '100%', 'stop-color': outerHex }, g);
    }
    addRingGrad(idPrefix + 'cof-grad-tonic', '#3d3118', '#231c10');
    addRingGrad(idPrefix + 'cof-grad-subdom', '#18364a', '#0f202e');
    addRingGrad(idPrefix + 'cof-grad-dom', '#3e1e2b', '#23111a');
    addRingGrad(idPrefix + 'cof-grad-borrowed', '#251d3b', '#141124');
    addRingGrad(idPrefix + 'cof-grad-playing', '#6d4d14', '#3b2a0b');

    var glowFilter = svgEl('filter', { id: idPrefix + 'cof-glow', x: '-20%', y: '-20%', width: '140%', height: '140%' }, defs);
    svgEl('feGaussianBlur', { stdDeviation: '4', result: 'blur' }, glowFilter);
    var merge = svgEl('feMerge', {}, glowFilter);
    svgEl('feMergeNode', { in: 'blur' }, merge);
    svgEl('feMergeNode', { in: 'SourceGraphic' }, merge);

    var arrowMarker = svgEl('marker', {
      id: idPrefix + 'constellation-arrow',
      viewBox: '0 0 10 10',
      refX: '7',
      refY: '5',
      markerWidth: '5',
      markerHeight: '5',
      orient: 'auto-start-reverse'
    }, defs);
    svgEl('path', { d: 'M 0 1 L 10 5 L 0 9 z', fill: '#f5b841' }, arrowMarker);

    // Rotatable outer + orbital group so key-zoomed view rotates selected key to 12 o'clock
    var rotatableLayer = svgEl('g', { class: 'cof-rotatable-layer' }, svg);

    // Ambient outer aura ring
    svgEl('circle', {
      cx: CX,
      cy: CY,
      r: 372,
      class: 'cof-outer-aura'
    }, rotatableLayer);

    // Layer 1: Key signature outer bezel (interactive key selector)
    var bezelLayer = svgEl('g', { class: 'cof-bezel-layer' }, rotatableLayer);
    var bezelSlots = [];
    for (var b = 0; b < 12; b++) {
      var bCenter = -90 + b * 30;
      var slot = Theory.WHEEL_SLOTS[b];
      var gB = svgEl('g', {
        class: bezelBaseCls,
        tabindex: b === 0 ? '0' : '-1',
        role: 'button',
        'aria-label': 'Set key to ' + slot.major + ' (' + slot.keySig + ')'
      }, bezelLayer);
      svgEl('path', {
        d: createAnnularSectorPath(CX, CY, 336, 376, bCenter - 14.55, bCenter + 14.55),
        fill: 'transparent'
      }, gB);
      svgEl('path', {
        d: createAnnularSectorPath(CX, CY, RINGS.bezel.rIn, RINGS.bezel.rOut, bCenter - 14.55, bCenter + 14.55),
        class: 'cof-bezel-arc'
      }, gB);
      var posB = polar(CX, CY, 354, bCenter);
      var txtB = svgEl('text', {
        x: posB.x.toFixed(2),
        y: posB.y.toFixed(2),
        class: 'cof-bezel-text',
        'text-anchor': 'middle',
        'dominant-baseline': 'central'
      }, gB);
      txtB.textContent = slot.keySig;

      (function (slotIdx, bezelEl) {
        var bTouch = null;
        var bMouse = null;
        bezelEl.addEventListener('pointerdown', function (ev) {
          if (ev.pointerType !== 'mouse') {
            bTouch = { pointerId: ev.pointerId, x: ev.clientX, y: ev.clientY, downTime: performance.now(), moved: false };
            return;
          }
          if (isSyntheticTouchGhost(ev)) return;
          if (ev.button !== 0) return;
          ev.preventDefault();
          if (isZen) {
            bMouse = { pointerId: ev.pointerId, x: ev.clientX, y: ev.clientY, downTime: performance.now(), moved: false };
            return;
          }
          bezelSlots.forEach(function (bs) {
            bs.group.setAttribute('tabindex', bs.index === slotIdx ? '0' : '-1');
          });
          bezelEl.focus({ preventScroll: true });
          if (onBezelSelect) onBezelSelect(slotIdx);
        });
        bezelEl.addEventListener('pointermove', function (ev) {
          var bLim = isZen ? ZEN_DRAG_THRESHOLD : 20;
          if (bTouch && ev.pointerType !== 'mouse' && bTouch.pointerId === ev.pointerId && Math.hypot(ev.clientX - bTouch.x, ev.clientY - bTouch.y) > bLim) {
            bTouch.moved = true;
          }
          if (bMouse && ev.pointerType === 'mouse' && bMouse.pointerId === ev.pointerId && Math.hypot(ev.clientX - bMouse.x, ev.clientY - bMouse.y) > bLim) {
            bMouse.moved = true;
          }
        });
        bezelEl.addEventListener('pointerup', function (ev) {
          if (ev.pointerType !== 'mouse' && bTouch && bTouch.pointerId === ev.pointerId) {
            var bHeld = isZen && (performance.now() - bTouch.downTime) >= ZEN_HOLD_SPIN_MS;
            var bDist = Math.hypot(ev.clientX - bTouch.x, ev.clientY - bTouch.y);
            var moved = bTouch.moved || bHeld || (isZen && bDist > ZEN_DRAG_THRESHOLD) || isSpinDraggingNow();
            bTouch = null;
            if (!moved) {
              if (ev.cancelable) ev.preventDefault();
              lastTouchInfo = { t: Date.now(), x: ev.clientX, y: ev.clientY };
              if (onBezelSelect) onBezelSelect(slotIdx);
            }
            return;
          }
          if (isZen && ev.pointerType === 'mouse' && bMouse && bMouse.pointerId === ev.pointerId) {
            var bmHeld = (performance.now() - bMouse.downTime) >= ZEN_HOLD_SPIN_MS;
            var mMoved = bMouse.moved || bmHeld || isSpinDraggingNow() || Math.hypot(ev.clientX - bMouse.x, ev.clientY - bMouse.y) > ZEN_DRAG_THRESHOLD;
            bMouse = null;
            if (!mMoved) {
              bezelSlots.forEach(function (bs) {
                bs.group.setAttribute('tabindex', bs.index === slotIdx ? '0' : '-1');
              });
              bezelEl.focus({ preventScroll: true });
              if (onBezelSelect) onBezelSelect(slotIdx);
            }
          }
        });
        bezelEl.addEventListener('pointercancel', function () {
          bTouch = null;
          bMouse = null;
        });
        bezelEl.addEventListener('keydown', function (ev) {
          if (ev.key === 'Enter' || ev.key === ' ') {
            ev.preventDefault();
            ev.stopPropagation();
            if (onBezelSelect) onBezelSelect(slotIdx);
          } else if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') {
            ev.preventDefault();
            ev.stopPropagation();
            var nextB = (slotIdx + (ev.key === 'ArrowRight' ? 1 : 11)) % 12;
            bezelEl.setAttribute('tabindex', '-1');
            bezelSlots[nextB].group.setAttribute('tabindex', '0');
            bezelSlots[nextB].group.focus();
          }
        });
      })(b, gB);

      bezelSlots.push({ group: gB, text: txtB, pos: posB, index: b });
    }

    // Layer 2: Wedges (Major, Minor, Diminished)
    var wedgesLayer = svgEl('g', { class: 'cof-wedges-layer' }, rotatableLayer);
    var wedgeRefs = {};

    var ringOrder = [
      { key: 'major', spec: RINGS.major },
      { key: 'minor', spec: RINGS.minor },
      { key: 'dim', spec: RINGS.dim }
    ];

    for (var r = 0; r < ringOrder.length; r++) {
      var ringKey = ringOrder[r].key;
      var spec = ringOrder[r].spec;

      for (var i = 0; i < 12; i++) {
        var centerDeg = -90 + i * 30;
        var halfSpan = 14.55;
        var id = ringKey + '-' + i;

        var g = svgEl('g', {
          class: wedgeBaseCls + ' cof-ring-' + ringKey,
          'data-ring': ringKey,
          'data-index': String(i),
          tabindex: (ringKey === 'major' && i === 0) ? '0' : '-1',
          role: 'button',
          'aria-label': 'Chord wedge'
        }, wedgesLayer);

        var pathEl = svgEl('path', {
          d: createAnnularSectorPath(CX, CY, spec.rIn, spec.rOut, centerDeg - halfSpan, centerDeg + halfSpan),
          class: 'cof-wedge-bg'
        }, g);

        var gravityArc = svgEl('path', {
          d: createArcPath(CX, CY, spec.rOut - 2.5, centerDeg - 13, centerDeg + 13),
          class: 'cof-gravity-arc'
        }, g);

        var lblPos = polar(CX, CY, spec.labelR, centerDeg);
        var labelText = svgEl('text', {
          x: lblPos.x.toFixed(2),
          y: lblPos.y.toFixed(2),
          class: labelBaseCls + ' cof-label-' + ringKey,
          'text-anchor': 'middle',
          'dominant-baseline': 'central'
        }, g);

        var romPos = polar(CX, CY, spec.romanR, centerDeg);
        var romanText = svgEl('text', {
          x: romPos.x.toFixed(2),
          y: romPos.y.toFixed(2),
          class: 'cof-roman-label cof-roman-' + ringKey,
          'text-anchor': 'middle',
          'dominant-baseline': 'central'
        }, g);

        // Bind low-latency mouse pointerdown + scroll-safe touch/pen tap / 520ms long-press + keyboard
        (function (rKey, idx, groupEl) {
          var touchState = null;
          var mouseState = null;

          function triggerFlash() {
            groupEl.classList.add('is-pressed');
            setTimeout(function () {
              groupEl.classList.remove('is-pressed');
            }, 180);
          }

          function clearLocalPress() {
            if (touchState) {
              touchState.moved = true;
              if (touchState.timer) {
                clearTimeout(touchState.timer);
                touchState.timer = null;
              }
            }
            if (mouseState) {
              mouseState.moved = true;
            }
          }

          groupEl.addEventListener('pointerdown', function (ev) {
            if (ev.pointerType !== 'mouse') {
              if (Audio && Audio.ensureContext) Audio.ensureContext();
              var didPreview = false;
              if (isZen && typeof opts.onWedgeTouchPreview === 'function') {
                if (ev.cancelable) ev.preventDefault();
                triggerFlash();
                opts.onWedgeTouchPreview(rKey, idx, { event: ev });
                didPreview = true;
              }
              // Differentiate tap vs drag vs hold-to-spin (Zen) / 520ms long-press (Studio) per pointerId
              var state = { pointerId: ev.pointerId, x: ev.clientX, y: ev.clientY, downTime: performance.now(), moved: false, longPressed: false, previewedAudio: didPreview, timer: null };
              if (!isZen) {
                state.timer = setTimeout(function () {
                  if (!state.moved && !isSpinDraggingNow() && touchState === state) {
                    state.longPressed = true;
                    lastTouchInfo = { t: Date.now(), x: ev.clientX, y: ev.clientY };
                    triggerFlash();
                    onWedgeActivate(rKey, idx, { auditionOnly: true, isLongPress: true, skipAudio: state.previewedAudio, event: ev });
                  }
                }, 520);
              }
              touchState = state;
              if (isZen) activePressCancelFns.push(clearLocalPress);
              return;
            }
            if (isSyntheticTouchGhost(ev)) return;
            if (ev.button === 2) {
              ev.preventDefault();
              triggerFlash();
              onWedgeActivate(rKey, idx, { auditionOnly: true, event: ev });
              return;
            }
            if (ev.button !== 0) return;
            ev.preventDefault();
            if (isZen) {
              mouseState = { pointerId: ev.pointerId, x: ev.clientX, y: ev.clientY, downTime: performance.now(), shiftKey: ev.shiftKey, moved: false };
              activePressCancelFns.push(clearLocalPress);
              return;
            }
            Object.keys(wedgeRefs).forEach(function (wk) {
              if (wedgeRefs[wk] && wedgeRefs[wk].group) {
                wedgeRefs[wk].group.setAttribute('tabindex', wk === (rKey + '-' + idx) ? '0' : '-1');
              }
            });
            groupEl.focus({ preventScroll: true });
            triggerFlash();
            onWedgeActivate(rKey, idx, { auditionOnly: ev.shiftKey, event: ev });
          });

          groupEl.addEventListener('pointermove', function (ev) {
            if (touchState && ev.pointerType !== 'mouse' && touchState.pointerId === ev.pointerId) {
              if (Math.hypot(ev.clientX - touchState.x, ev.clientY - touchState.y) > (isZen ? ZEN_DRAG_THRESHOLD : 20)) {
                touchState.moved = true;
                if (touchState.timer) {
                  clearTimeout(touchState.timer);
                  touchState.timer = null;
                }
              }
              return;
            }
            if (isZen && mouseState && ev.pointerType === 'mouse' && mouseState.pointerId === ev.pointerId) {
              if (Math.hypot(ev.clientX - mouseState.x, ev.clientY - mouseState.y) > ZEN_DRAG_THRESHOLD) {
                mouseState.moved = true;
              }
            }
          });

          groupEl.addEventListener('pointerup', function (ev) {
            if (touchState && ev.pointerType !== 'mouse' && touchState.pointerId === ev.pointerId) {
              var st = touchState;
              touchState = null;
              if (st.timer) {
                clearTimeout(st.timer);
                st.timer = null;
              }
              if (st.longPressed) {
                if (ev.cancelable) ev.preventDefault();
                lastTouchInfo = { t: Date.now(), x: ev.clientX, y: ev.clientY };
                if (Audio && Audio.ensureContext) Audio.ensureContext();
                return;
              }
              var tHeldToSpin = isZen && (performance.now() - st.downTime) >= ZEN_HOLD_SPIN_MS;
              var tDist = Math.hypot(ev.clientX - st.x, ev.clientY - st.y);
              if (!st.moved && !tHeldToSpin && (!isZen || tDist <= ZEN_DRAG_THRESHOLD) && !isSpinDraggingNow()) {
                if (ev.cancelable) ev.preventDefault();
                lastTouchInfo = { t: Date.now(), x: ev.clientX, y: ev.clientY };
                if (!st.previewedAudio) triggerFlash();
                onWedgeActivate(rKey, idx, { auditionOnly: false, skipAudio: st.previewedAudio, event: ev });
              }
              return;
            }
            if (isZen && mouseState && ev.pointerType === 'mouse' && mouseState.pointerId === ev.pointerId) {
              var ms = mouseState;
              mouseState = null;
              var mHeldToSpin = (performance.now() - ms.downTime) >= ZEN_HOLD_SPIN_MS;
              if (!ms.moved && !mHeldToSpin && !isSpinDraggingNow() && Math.hypot(ev.clientX - ms.x, ev.clientY - ms.y) <= ZEN_DRAG_THRESHOLD) {
                Object.keys(wedgeRefs).forEach(function (wk) {
                  if (wedgeRefs[wk] && wedgeRefs[wk].group) {
                    wedgeRefs[wk].group.setAttribute('tabindex', wk === (rKey + '-' + idx) ? '0' : '-1');
                  }
                });
                groupEl.focus({ preventScroll: true });
                triggerFlash();
                onWedgeActivate(rKey, idx, { auditionOnly: ms.shiftKey, event: ev });
              }
            }
          });

          groupEl.addEventListener('pointercancel', function (ev) {
            if (touchState && (!ev || touchState.pointerId === ev.pointerId)) {
              if (touchState.timer) {
                clearTimeout(touchState.timer);
              }
              touchState = null;
            }
            if (mouseState && (!ev || mouseState.pointerId === ev.pointerId)) {
              mouseState = null;
            }
          });

          groupEl.addEventListener('contextmenu', function (ev) {
            ev.preventDefault();
          });

          groupEl.addEventListener('keydown', function (ev) {
            if (ev.key === 'Enter' || ev.key === ' ') {
              ev.preventDefault();
              ev.stopPropagation();
              triggerFlash();
              onWedgeActivate(rKey, idx, { auditionOnly: ev.shiftKey, event: ev });
            } else if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft' || ev.key === 'ArrowUp' || ev.key === 'ArrowDown') {
              ev.preventDefault();
              ev.stopPropagation();
              var ringsList = ['major', 'minor', 'dim'];
              var curR = ringsList.indexOf(rKey);
              var nxtR = curR;
              var nxtIdx = idx;
              if (ev.key === 'ArrowRight') nxtIdx = (idx + 1) % 12;
              else if (ev.key === 'ArrowLeft') nxtIdx = (idx + 11) % 12;
              else if (ev.key === 'ArrowDown') nxtR = Math.min(2, curR + 1);
              else if (ev.key === 'ArrowUp') nxtR = Math.max(0, curR - 1);
              var targetRef = wedgeRefs[ringsList[nxtR] + '-' + nxtIdx];
              if (targetRef && targetRef.group) {
                groupEl.setAttribute('tabindex', '-1');
                targetRef.group.setAttribute('tabindex', '0');
                targetRef.group.focus();
              }
            }
          });
        })(ringKey, i, g);

        wedgeRefs[id] = {
          id: id,
          ring: ringKey,
          index: i,
          group: g,
          path: pathEl,
          gravityArc: gravityArc,
          labelText: labelText,
          romanText: romanText,
          lblPos: lblPos,
          romPos: romPos
        };
      }
    }

    // Layer 3: Diatonic Harmonic Window Contour Overlay (non-pointer-blocking)
    var windowLayer = svgEl('g', { class: 'cof-window-layer', 'pointer-events': 'none' }, rotatableLayer);
    var harmonicWindowHalo = svgEl('path', {
      d: createHarmonicWindowPath(0),
      class: 'cof-harmonic-window-halo'
    }, windowLayer);
    var harmonicWindowPath = svgEl('path', {
      d: createHarmonicWindowPath(0),
      class: 'cof-harmonic-window',
      filter: 'url(#' + idPrefix + 'cof-glow)'
    }, windowLayer);

    // Layer 4: Inner Constellation Hub & Readout (geometry rotates with wheel, typography stays upright)
    var hubBackdropCircle = svgEl('circle', {
      cx: CX,
      cy: CY,
      r: 118,
      fill: 'url(#' + idPrefix + 'cof-hub-grad)',
      class: 'cof-hub-backdrop'
    }, svg);
    var hubGeoLayer = svgEl('g', { class: 'cof-hub-geo-layer', 'pointer-events': 'none' }, rotatableLayer);
    svgEl('circle', {
      cx: CX,
      cy: CY,
      r: 104,
      class: 'cof-constellation-orbit'
    }, hubGeoLayer);

    var chordPolygon = svgEl('polygon', {
      points: '',
      class: 'cof-chord-polygon',
      'pointer-events': 'none'
    }, hubGeoLayer);

    var constellationPathsLayer = svgEl('g', { class: 'cof-constellation-paths', 'pointer-events': 'none' }, hubGeoLayer);
    var orbitalNodesLayer = svgEl('g', { class: 'cof-orbital-nodes', 'pointer-events': 'none' }, hubGeoLayer);

    var orbitalDots = [];
    for (var o = 0; o < 12; o++) {
      var oPos = polar(CX, CY, 104, -90 + o * 30);
      var dot = svgEl('circle', {
        cx: oPos.x.toFixed(2),
        cy: oPos.y.toFixed(2),
        r: '3.2',
        class: 'cof-orbital-dot'
      }, orbitalNodesLayer);
      orbitalDots.push({ el: dot, pos: oPos });
    }

    var hubLayer = svgEl('g', { class: 'cof-hub-layer' }, svg);

    // Frosted center medallion shields hub typography from crossing polygon & constellation lines
    svgEl('circle', {
      cx: CX,
      cy: CY,
      r: 74,
      fill: 'rgba(11, 15, 25, 0.86)',
      stroke: 'rgba(148, 163, 184, 0.16)',
      'stroke-width': '1',
      'pointer-events': 'none'
    }, hubLayer);

    var hubChordText = svgEl('text', {
      x: CX,
      y: CY - 14,
      class: 'cof-hub-chord',
      'text-anchor': 'middle',
      'dominant-baseline': 'central'
    }, hubLayer);
    hubChordText.textContent = 'Press Chord';

    var hubFunctionText = svgEl('text', {
      x: CX,
      y: CY + 22,
      class: 'cof-hub-function',
      'text-anchor': 'middle',
      'dominant-baseline': 'central'
    }, hubLayer);
    hubFunctionText.textContent = 'Click any ring to hear & build';

    var hubNotesText = svgEl('text', {
      x: CX,
      y: CY + 48,
      class: 'cof-hub-notes',
      'text-anchor': 'middle',
      'dominant-baseline': 'central'
    }, hubLayer);
    hubNotesText.textContent = '';

    var hubKeyGroup = svgEl('g', {
      id: idPrefix + 'cof-hub-key',
      class: 'cof-hub-key-group',
      tabindex: '0',
      role: 'button',
      'aria-label': 'Active key signature and musical character'
    }, hubLayer);
    svgEl('rect', {
      x: String(CX - 84),
      y: String(CY - 64),
      width: '168',
      height: '24',
      rx: '12',
      fill: 'transparent'
    }, hubKeyGroup);
    var hubKeyText = svgEl('text', {
      x: CX,
      y: CY - 52,
      class: 'cof-hub-key',
      'text-anchor': 'middle',
      'dominant-baseline': 'central'
    }, hubKeyGroup);
    hubKeyText.textContent = 'KEY OF C MAJOR';

    function handleHubKeyActivation() {
      if (typeof opts.onHubKeyClick === 'function') {
        opts.onHubKeyClick();
        return;
      }
      var modBtn = document.getElementById('modulate-btn');
      if (modBtn) modBtn.click();
    }
    hubKeyGroup.addEventListener('click', function () {
      handleHubKeyActivation();
    });
    hubKeyGroup.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        ev.stopPropagation();
        handleHubKeyActivation();
      }
    });

    var lastStaticWedgeSig = null;

    function getWheelCenterClient() {
      try {
        if (svg.createSVGPoint && svg.getScreenCTM) {
          var ctm = svg.getScreenCTM();
          if (ctm) {
            var pt = svg.createSVGPoint();
            pt.x = CX;
            pt.y = CY;
            var scr = pt.matrixTransform(ctm);
            if (Number.isFinite(scr.x) && Number.isFinite(scr.y)) {
              return { x: scr.x, y: scr.y };
            }
          }
        }
      } catch (e) {}
      var r = svg.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }

    function applyWheelRotation(deg) {
      var rounded = Math.abs(deg) < 0.05 ? 0 : Math.round(deg * 100) / 100;
      rotatableLayer.setAttribute('transform', rounded ? ('rotate(' + rounded + ' ' + CX + ' ' + CY + ')') : '');
      for (var bIdx = 0; bIdx < bezelSlots.length; bIdx++) {
        var bs = bezelSlots[bIdx];
        if (rounded) {
          bs.text.setAttribute('transform', 'rotate(' + (-rounded) + ' ' + bs.pos.x.toFixed(2) + ' ' + bs.pos.y.toFixed(2) + ')');
        } else {
          bs.text.removeAttribute('transform');
        }
      }
      var wKeys = Object.keys(wedgeRefs);
      for (var wi = 0; wi < wKeys.length; wi++) {
        var ref = wedgeRefs[wKeys[wi]];
        if (!ref) continue;
        if (rounded) {
          ref.labelText.setAttribute('transform', 'rotate(' + (-rounded) + ' ' + ref.lblPos.x.toFixed(2) + ' ' + ref.lblPos.y.toFixed(2) + ')');
          ref.romanText.setAttribute('transform', 'rotate(' + (-rounded) + ' ' + ref.romPos.x.toFixed(2) + ' ' + ref.romPos.y.toFixed(2) + ')');
        } else {
          ref.labelText.removeAttribute('transform');
          ref.romanText.removeAttribute('transform');
        }
      }
    }

    function startSpinInertia(initialVel) {
      stopSpinInertia();
      var vel = Math.max(-0.85, Math.min(0.85, initialVel));
      var lastTs = performance.now();
      function step(now) {
        var dt = Math.min(48, Math.max(1, now - lastTs));
        lastTs = now;
        userSpinDeg += vel * dt;
        applyWheelRotation(currentBaseRotDeg + userSpinDeg);
        vel *= Math.pow(0.92, dt / 16.67);
        if (Math.abs(vel) >= 0.015) {
          spinInertiaRaf = global.requestAnimationFrame(step);
        } else {
          spinInertiaRaf = null;
        }
      }
      spinInertiaRaf = global.requestAnimationFrame(step);
    }

    if (isZen) {
      var onSpinMove = function (ev) {
        if (!spinSession || ev.pointerId !== spinSession.pointerId) return;
        var moveDist = Math.hypot(ev.clientX - spinSession.startX, ev.clientY - spinSession.startY);
        if (!spinSession.dragging) {
          if (moveDist <= ZEN_DRAG_THRESHOLD) return;
          if (spinSession.holdTimer) {
            clearTimeout(spinSession.holdTimer);
            spinSession.holdTimer = null;
          }
          spinSession.dragging = true;
          svg.classList.add('is-spinning');
          cancelPendingPresses();
        }
        if (ev.cancelable) ev.preventDefault();
        var dx = ev.clientX - spinSession.center.x;
        var dy = ev.clientY - spinSession.center.y;
        if (Math.hypot(dx, dy) < 18) return;
        var curAngle = Math.atan2(dy, dx) * (180 / Math.PI);
        var dAng = curAngle - spinSession.lastAngle;
        if (dAng > 180) dAng -= 360;
        if (dAng < -180) dAng += 360;
        var now = performance.now();
        var dt = Math.max(1, now - spinSession.lastTime);
        userSpinDeg += dAng;
        spinSession.velDegPerMs = spinSession.velDegPerMs * 0.45 + (dAng / dt) * 0.55;
        spinSession.lastAngle = curAngle;
        spinSession.lastTime = now;
        if (spinMoveRaf === null) {
          spinMoveRaf = global.requestAnimationFrame(function () {
            spinMoveRaf = null;
            applyWheelRotation(currentBaseRotDeg + userSpinDeg);
          });
        }
      };

      var onSpinEnd = function (ev) {
        if (!spinSession || ev.pointerId !== spinSession.pointerId) return;
        if (spinSession.holdTimer) {
          clearTimeout(spinSession.holdTimer);
          spinSession.holdTimer = null;
        }
        var wasDragging = spinSession.dragging;
        var vel = spinSession.velDegPerMs;
        var idleMs = performance.now() - spinSession.lastTime;
        var pType = spinSession.pointerType;
        spinSession = null;
        svg.classList.remove('is-spinning');
        global.removeEventListener('pointermove', onSpinMove);
        global.removeEventListener('pointerup', onSpinEnd);
        global.removeEventListener('pointercancel', onSpinEnd);
        activePressCancelFns = [];
        if (spinMoveRaf !== null) {
          global.cancelAnimationFrame(spinMoveRaf);
          spinMoveRaf = null;
          applyWheelRotation(currentBaseRotDeg + userSpinDeg);
        }
        if (wasDragging) {
          lastSpinEndTime = performance.now();
          if (pType !== 'mouse') {
            lastTouchInfo = { t: Date.now(), x: ev.clientX, y: ev.clientY };
          }
          if (ev.type === 'pointerup' && idleMs < 90 && Math.abs(vel) > 0.04) {
            startSpinInertia(vel);
          }
        }
      };

      svg.addEventListener('pointerdown', function (ev) {
        if (ev.pointerType === 'mouse' && ev.button !== 0) return;
        if (ev.pointerType === 'mouse' && isSyntheticTouchGhost(ev)) return;
        if (hubKeyGroup && ev.target && hubKeyGroup.contains(ev.target)) return;
        if (spinSession) return;
        stopSpinInertia();
        var ctr = getWheelCenterClient();
        var dx0 = ev.clientX - ctr.x;
        var dy0 = ev.clientY - ctr.y;
        var sess = {
          pointerId: ev.pointerId,
          pointerType: ev.pointerType,
          startX: ev.clientX,
          startY: ev.clientY,
          center: ctr,
          lastAngle: Math.atan2(dy0, dx0) * (180 / Math.PI),
          lastTime: performance.now(),
          velDegPerMs: 0,
          dragging: false,
          holdTimer: null
        };
        sess.holdTimer = setTimeout(function () {
          if (spinSession === sess) {
            sess.holdTimer = null;
            sess.dragging = true;
            svg.classList.add('is-spinning');
            cancelPendingPresses();
          }
        }, ZEN_HOLD_SPIN_MS);
        spinSession = sess;
        global.addEventListener('pointermove', onSpinMove, { passive: false });
        global.addEventListener('pointerup', onSpinEnd);
        global.addEventListener('pointercancel', onSpinEnd);
      });
    }

    function update(state) {
      var analysis = state.wheelAnalysis;
      var progressionChords = state.progressionChords || [];
      var activeChordObj = state.activeChordObj;
      var playingChordIdx = typeof state.playingChordIdx === 'number' ? state.playingChordIdx : -1;
      var nextSuggestions = state.nextSuggestions || [];
      var extMode = state.extMode || 'triad';
      var zoomToKey = Boolean(state.zoomToKey);
      currentBaseRotDeg = zoomToKey ? -(analysis.kCenter * 30) : 0;
      var keySig = analysis.tonicPc + '|' + analysis.modeKey;
      if (isZen) {
        if (lastZoomToKey !== null && zoomToKey !== lastZoomToKey) {
          stopSpinInertia();
          userSpinDeg = 0;
        } else if (zoomToKey && lastKeySig !== '' && keySig !== lastKeySig) {
          stopSpinInertia();
          userSpinDeg = 0;
        }
        lastZoomToKey = zoomToKey;
        lastKeySig = keySig;
      }
      var rawRot = currentBaseRotDeg + (isZen ? userSpinDeg : 0);
      var rotDeg = Math.abs(rawRot) < 0.05 ? 0 : Math.round(rawRot * 100) / 100;

      var sugSigParts = [];
      for (var sg = 0; sg < Math.min(3, nextSuggestions.length); sg++) {
        sugSigParts.push(nextSuggestions[sg].rootPc + ':' + nextSuggestions[sg].baseQuality);
      }
      var progSigParts = [];
      for (var ps = 0; ps < progressionChords.length; ps++) {
        progSigParts.push(progressionChords[ps].normalizedSymbol || progressionChords[ps].symbol);
      }
      var staticWedgeSig = [
        analysis.tonicPc,
        analysis.modeKey,
        extMode,
        zoomToKey ? '1' : '0',
        sugSigParts.join(','),
        progSigParts.join(',')
      ].join('|');
      var refreshAllWedgeMeta = (staticWedgeSig !== lastStaticWedgeSig);
      lastStaticWedgeSig = staticWedgeSig;

      if (refreshAllWedgeMeta) {
        svg.setAttribute('viewBox', zoomToKey ? '64 4 632 456' : '0 0 760 760');
        svg.classList.toggle('is-key-zoomed', zoomToKey);
        applyWheelRotation(rotDeg);
        hubNotesText.setAttribute('y', String(zoomToKey ? (CY + 42) : (CY + 48)));
        if (hubBackdropCircle) hubBackdropCircle.setAttribute('r', '118');
      }

      // Update key bezel active tonic marker + roving tabindex + generous theory tooltip
      var tonicIdx = Theory.getWheelIndexForPc(analysis.tonicPc);
      for (var b = 0; b < bezelSlots.length; b++) {
        bezelSlots[b].group.classList.toggle('is-key-center', b === analysis.kCenter);
        bezelSlots[b].group.classList.toggle('is-tonic-slot', b === tonicIdx);
        bezelSlots[b].group.setAttribute('tabindex', b === tonicIdx ? '0' : '-1');
        bezelSlots[b].group.setAttribute('aria-pressed', b === tonicIdx ? 'true' : 'false');
        if (rotDeg) {
          bezelSlots[b].text.setAttribute('transform', 'rotate(' + (-rotDeg) + ' ' + bezelSlots[b].pos.x.toFixed(2) + ' ' + bezelSlots[b].pos.y.toFixed(2) + ')');
        } else {
          bezelSlots[b].text.removeAttribute('transform');
        }
        if (Theory.getBezelTheoryTooltip) {
          setTipAttrs(bezelSlots[b].group, Theory.getBezelTheoryTooltip(b, analysis.tonicPc, analysis.modeKey));
        }
      }

      if (Theory.getKeyTheoryTooltip) {
        setTipAttrs(hubKeyGroup, Theory.getKeyTheoryTooltip(analysis.tonicPc, analysis.modeKey));
      }
      var modeNameObj = (Theory.MODES && Theory.MODES[analysis.modeKey]) ? Theory.MODES[analysis.modeKey] : { name: 'Major' };
      hubKeyGroup.setAttribute('aria-label', isZen
        ? ('Active key: ' + analysis.tonicName + ' ' + modeNameObj.name + '. Tap to toggle wheel zoom.')
        : ('Active key: ' + analysis.tonicName + ' ' + modeNameObj.name + '. Activate to modulate or change key.'));

      // Center hub constellation & geometry tooltip
      setTipAttrs(hubLayer, {
        title: 'Center Hub • Constellation & Chord Polygon',
        badge: 'Harmonic Geometry',
        tone: 'gold',
        body: 'Numbered dots trace your progression around the Circle of Fifths. The glowing inner polygon connects every pitch class inside the active chord (triangles = triads, 4+ sides = lush 7th/9th chords).',
        meta: 'Gold Window = 7 in-key chords • Arrows = progression flow',
        hint: 'Hover any colored chord wedge outside to inspect its harmonic role and next-move suggestions.'
      });

      // Update harmonic window contour
      var winD = createHarmonicWindowPath(analysis.kCenter);
      harmonicWindowHalo.setAttribute('d', winD);
      harmonicWindowPath.setAttribute('d', winD);

      // Map active chord & playing chord to wedge IDs
      var selectedWedge = activeChordObj ? Theory.findWedgeForChord(activeChordObj) : null;
      var selectedId = selectedWedge ? (selectedWedge.ring + '-' + selectedWedge.index) : null;

      var playingWedge = (playingChordIdx >= 0 && progressionChords[playingChordIdx])
        ? Theory.findWedgeForChord(progressionChords[playingChordIdx])
        : null;
      var playingId = playingWedge ? (playingWedge.ring + '-' + playingWedge.index) : null;

      // Map progression memberships
      var progWedgeMap = {};
      for (var p = 0; p < progressionChords.length; p++) {
        var pw = Theory.findWedgeForChord(progressionChords[p]);
        if (pw) {
          progWedgeMap[pw.ring + '-' + pw.index] = true;
        }
      }

      // Map top 3 next-chord suggestions
      var suggestionMap = {};
      var sugObjMap = {};
      for (var s = 0; s < Math.min(3, nextSuggestions.length); s++) {
        var sug = nextSuggestions[s];
        var sw = Theory.findWedgeForChord({ rootPc: sug.rootPc, baseQuality: sug.baseQuality });
        if (sw) {
          suggestionMap[sw.ring + '-' + sw.index] = s + 1;
          sugObjMap[sw.ring + '-' + sw.index] = sug;
        }
      }

      // Update all 36 wedges
      var tonicIdxW = Theory.getWheelIndexForPc(analysis.tonicPc);
      var defaultTabId = selectedId || ('major-' + tonicIdxW);
      for (var w = 0; w < analysis.wedges.length; w++) {
        var wInfo = analysis.wedges[w];
        var ref = wedgeRefs[wInfo.id];
        if (!ref) continue;

        var isSelW = selectedId === wInfo.id;
        ref.group.classList.toggle('is-selected', isSelW);
        ref.group.classList.toggle('is-playing', playingId === wInfo.id);
        ref.group.setAttribute('tabindex', wInfo.id === defaultTabId ? '0' : '-1');

        if (!refreshAllWedgeMeta) continue;

        var displaySymbol = wInfo.symbol;
        if (extMode !== 'triad') {
          var extChord = Theory.applyExtension(wInfo.rootPc, wInfo.baseQuality, extMode, analysis);
          if (extChord) displaySymbol = extChord.normalizedSymbol;
        }

        var sugRank = suggestionMap[wInfo.id] || 0;
        ref.labelText.textContent = displaySymbol;
        ref.romanText.textContent = wInfo.roman;
        if (rotDeg) {
          ref.labelText.setAttribute('transform', 'rotate(' + (-rotDeg) + ' ' + ref.lblPos.x.toFixed(2) + ' ' + ref.lblPos.y.toFixed(2) + ')');
          ref.romanText.setAttribute('transform', 'rotate(' + (-rotDeg) + ' ' + ref.romPos.x.toFixed(2) + ' ' + ref.romPos.y.toFixed(2) + ')');
        } else {
          ref.labelText.removeAttribute('transform');
          ref.romanText.removeAttribute('transform');
        }
        ref.group.setAttribute(
          'aria-label',
          displaySymbol + ' (' + wInfo.roman + ', ' +
            (wInfo.isDiatonic ? 'in key, ' : 'chromatic, ') +
            wInfo.harmonicFunction +
            (sugRank > 0 ? ', suggested next #' + sugRank : '') +
            (isSelW ? ', selected' : '') +
            ')'
        );

        if (Theory.getWedgeTheoryTooltip) {
          setTipAttrs(ref.group, Theory.getWedgeTheoryTooltip(wInfo, displaySymbol, analysis, progressionChords, sugObjMap[wInfo.id]));
        }

        ref.group.classList.toggle('is-diatonic', wInfo.isDiatonic);
        ref.group.classList.toggle('is-non-diatonic', !wInfo.isDiatonic);
        ref.group.classList.toggle('func-tonic', wInfo.harmonicFunction === 'tonic');
        ref.group.classList.toggle('func-subdominant', wInfo.harmonicFunction === 'subdominant');
        ref.group.classList.toggle('func-dominant', wInfo.harmonicFunction === 'dominant');
        ref.group.classList.toggle('func-borrowed', wInfo.harmonicFunction === 'borrowed');
        ref.group.classList.toggle('func-secondary', wInfo.harmonicFunction === 'secondary');
        ref.group.classList.toggle('is-in-progression', Boolean(progWedgeMap[wInfo.id]));
        ref.group.classList.toggle('is-suggested', sugRank > 0);
        ref.group.classList.toggle('is-suggested-top', sugRank === 1);
      }

      // Update inner constellation lines
      constellationPathsLayer.innerHTML = '';
      for (var o = 0; o < orbitalDots.length; o++) {
        orbitalDots[o].el.classList.remove('is-active');
      }

      var nodePoints = [];
      for (var c = 0; c < progressionChords.length; c++) {
        var cw = Theory.findWedgeForChord(progressionChords[c]);
        if (cw) {
          var radOffset = cw.ring === 'major' ? 104 : cw.ring === 'minor' ? 94 : 84;
          var pt = polar(CX, CY, radOffset, -90 + cw.index * 30);
          nodePoints.push({ pt: pt, slotIdx: cw.index, step: c + 1 });
          orbitalDots[cw.index].el.classList.add('is-active');
        }
      }

      for (var k = 0; k < nodePoints.length - 1; k++) {
        var a = nodePoints[k].pt;
        var bPt = nodePoints[k + 1].pt;
        // Pull curve subtly toward center for clean constellation arcs
        var midX = (a.x + bPt.x) / 2;
        var midY = (a.y + bPt.y) / 2;
        var ctrlX = midX + (CX - midX) * 0.42;
        var ctrlY = midY + (CY - midY) * 0.42;
        var dAttr = 'M ' + a.x.toFixed(1) + ' ' + a.y.toFixed(1) +
          ' Q ' + ctrlX.toFixed(1) + ' ' + ctrlY.toFixed(1) +
          ' ' + bPt.x.toFixed(1) + ' ' + bPt.y.toFixed(1);

        var isSegPlaying = playingChordIdx === k || playingChordIdx === k + 1;
        svgEl('path', {
          d: dAttr,
          class: 'cof-constellation-arc' + (isSegPlaying ? ' is-playing' : ''),
          'marker-end': 'url(#' + idPrefix + 'constellation-arrow)'
        }, constellationPathsLayer);
      }

      // Render crisp step number badges combining repeated steps (e.g. 1·5)
      var nodeGroups = {};
      var nodeOrder = [];
      for (var np = 0; np < nodePoints.length; np++) {
        var nItem = nodePoints[np];
        var posKey = Math.round(nItem.pt.x) + ':' + Math.round(nItem.pt.y);
        if (!nodeGroups[posKey]) {
          nodeGroups[posKey] = { pt: nItem.pt, steps: [], isPlaying: false };
          nodeOrder.push(posKey);
        }
        nodeGroups[posKey].steps.push(nItem.step);
        if (playingChordIdx === nItem.step - 1) {
          nodeGroups[posKey].isPlaying = true;
        }
      }
      for (var ng = 0; ng < nodeOrder.length; ng++) {
        var grp = nodeGroups[nodeOrder[ng]];
        var badgeLabel = grp.steps.join('·');
        var badgeR = badgeLabel.length > 2 ? 10.5 : 9;
        svgEl('circle', {
          cx: grp.pt.x.toFixed(1),
          cy: grp.pt.y.toFixed(1),
          r: String(badgeR),
          class: 'cof-step-badge-bg' + (grp.isPlaying ? ' is-playing' : '')
        }, constellationPathsLayer);
        var txtAttrs = {
          x: grp.pt.x.toFixed(1),
          y: grp.pt.y.toFixed(1),
          class: 'cof-step-badge-text',
          'text-anchor': 'middle',
          'dominant-baseline': 'central'
        };
        if (rotDeg) {
          txtAttrs.transform = 'rotate(' + (-rotDeg) + ' ' + grp.pt.x.toFixed(1) + ' ' + grp.pt.y.toFixed(1) + ')';
        }
        var stepTxt = svgEl('text', txtAttrs, constellationPathsLayer);
        stepTxt.textContent = badgeLabel;
      }

      // Inner geometric chord pitch-class polygon inside the hub
      if (activeChordObj && activeChordObj.chordTonePcs && activeChordObj.chordTonePcs.length >= 2) {
        var polyItems = [];
        var seenPolyIdx = {};
        for (var ct = 0; ct < activeChordObj.chordTonePcs.length; ct++) {
          var sIdx = Theory.getWheelIndexForPc(activeChordObj.chordTonePcs[ct]);
          if (seenPolyIdx[sIdx]) continue;
          seenPolyIdx[sIdx] = true;
          polyItems.push({ slotIdx: sIdx, pt: polar(CX, CY, 96, -90 + sIdx * 30) });
        }
        polyItems.sort(function (a, b) { return a.slotIdx - b.slotIdx; });
        var ptsStr = polyItems.map(function (it) {
          return it.pt.x.toFixed(1) + ',' + it.pt.y.toFixed(1);
        }).join(' ');
        chordPolygon.setAttribute('points', ptsStr);
        chordPolygon.classList.add('is-active');
      } else {
        chordPolygon.setAttribute('points', '');
        chordPolygon.classList.remove('is-active');
      }

      // Center Hub readout
      var modeObj = Theory.MODES[analysis.modeKey] || Theory.MODES.major;
      hubKeyText.textContent = 'KEY: ' + analysis.tonicName.toUpperCase() + ' ' + modeObj.shortName.toUpperCase();

      if (activeChordObj) {
        var activeWedge = Theory.findWedgeForChord(activeChordObj);
        var activeInfo = null;
        if (activeWedge) {
          for (var aw = 0; aw < analysis.wedges.length; aw++) {
            if (analysis.wedges[aw].id === activeWedge.ring + '-' + activeWedge.index) {
              activeInfo = analysis.wedges[aw];
              break;
            }
          }
        }
        var romanStr = activeInfo ? activeInfo.roman : Theory.getRomanForChord(activeChordObj.rootPc, activeChordObj.baseQuality, analysis.tonicPc, analysis.modeKey);
        var funcLabel = activeInfo ? activeInfo.harmonicFunction : 'chromatic';
        var prettyFunc = funcLabel.charAt(0).toUpperCase() + funcLabel.slice(1);

        hubChordText.textContent = activeChordObj.symbol;
        hubChordText.setAttribute('font-size', activeChordObj.symbol.length >= 6 ? '24' : '30');
        hubFunctionText.textContent = romanStr + ' • ' + prettyFunc;
        hubNotesText.textContent = activeChordObj.noteNames.join('  •  ');
      } else {
        hubChordText.textContent = analysis.tonicName + (analysis.modeKey === 'minor' ? 'm' : '');
        hubChordText.setAttribute('font-size', '26');
        hubFunctionText.textContent = 'Tap any chord to hear';
        hubNotesText.textContent = 'Build combos to match hits';
      }
    }

    return {
      update: update,
      resetSpin: function () {
        stopSpinInertia();
        userSpinDeg = 0;
        applyWheelRotation(currentBaseRotDeg);
      },
      getRotationDeg: function () {
        return currentBaseRotDeg + (isZen ? userSpinDeg : 0);
      }
    };
  }

  function initVisualizer(canvas) {
    if (!canvas) return function () {};
    var ctx2d = canvas.getContext('2d');
    var animId = null;

    function resize() {
      var rect = canvas.getBoundingClientRect();
      var dpr = global.devicePixelRatio || 1;
      var w = Math.max(120, Math.floor(rect.width * dpr));
      var h = Math.max(28, Math.floor(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    }

    function draw() {
      resize();
      var w = canvas.width;
      var h = canvas.height;
      var dpr = global.devicePixelRatio || 1;
      ctx2d.clearRect(0, 0, w, h);

      var data = Audio.getAnalyserData();
      var barCount = 28;
      var gap = 2 * dpr;
      var barWidth = (w - gap * (barCount - 1)) / barCount;

      if (data && data.freqData) {
        for (var i = 0; i < barCount; i++) {
          // Focus on musical lower-mid frequency bins
          var binIdx = Math.floor((i / barCount) * 44) + 1;
          var val = data.freqData[binIdx] / 255;
          var barH = Math.max(2 * dpr, val * (h - 4 * dpr));
          var x = i * (barWidth + gap);
          var y = h - barH;

          var grad = ctx2d.createLinearGradient(0, y, 0, h);
          grad.addColorStop(0, '#f5b841');
          grad.addColorStop(0.55, '#38bdf8');
          grad.addColorStop(1, 'rgba(56, 189, 248, 0.2)');
          ctx2d.fillStyle = grad;
          ctx2d.fillRect(x, y, Math.max(1, barWidth), barH);
        }

        // Subtle waveform overlay
        ctx2d.beginPath();
        ctx2d.strokeStyle = 'rgba(245, 184, 65, 0.48)';
        ctx2d.lineWidth = 1.25 * dpr;
        var slice = w / 64;
        for (var t = 0; t < 64; t++) {
          var sample = data.timeData[t * 16] / 128.0 - 1.0;
          var wy = h * 0.5 + sample * (h * 0.42);
          if (t === 0) ctx2d.moveTo(0, wy);
          else ctx2d.lineTo(t * slice, wy);
        }
        ctx2d.stroke();
      } else {
        // Resting subtle idle baseline
        ctx2d.fillStyle = 'rgba(148, 163, 184, 0.25)';
        for (var j = 0; j < barCount; j++) {
          var rx = j * (barWidth + gap);
          ctx2d.fillRect(rx, h - 2 * dpr, Math.max(1, barWidth), 2 * dpr);
        }
      }

      animId = global.requestAnimationFrame(draw);
    }

    animId = global.requestAnimationFrame(draw);
    return function stop() {
      if (animId) global.cancelAnimationFrame(animId);
    };
  }

  NS.Wheel = {
    createWheel: createWheel,
    initVisualizer: initVisualizer
  };
})(window);
