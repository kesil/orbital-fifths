(function (global) {
  'use strict';

  var NS = (global.OrbitalFifths = global.OrbitalFifths || {});
  var Audio = NS.Audio;
  var Theory = NS.Theory;

  var SVG_NS = 'http://www.w3.org/2000/svg';
  var PITCH_NAMES = ['C', '♯', 'D', '♭', 'E', 'F', '♯', 'G', '♭', 'A', '♭', 'B'];

  function setTipAttrs(el, tip) {
    if (!el || !tip) return;
    if (tip.title) el.setAttribute('data-tip-title', tip.title);
    if (tip.badge) el.setAttribute('data-tip-badge', tip.badge);
    if (tip.tone) el.setAttribute('data-tip-tone', tip.tone);
    if (tip.body) el.setAttribute('data-tip-body', tip.body);
    if (tip.meta) el.setAttribute('data-tip-meta', tip.meta);
    if (tip.hint) el.setAttribute('data-tip-hint', tip.hint);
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

  function initStudioVisualizer(canvas, getModeFn) {
    if (!canvas) return function () {};
    var ctx2d = canvas.getContext('2d');
    var animId = null;
    var cachedW = 0;
    var cachedH = 0;
    var cachedGradH = 0;
    var cachedSpecGrad = null;
    var peakHold = new Array(32);
    for (var ph = 0; ph < 32; ph++) peakHold[ph] = 0;

    function updateSize() {
      var rect = canvas.getBoundingClientRect();
      var dpr = global.devicePixelRatio || 1;
      var w = Math.max(120, Math.floor((rect.width || 152) * dpr));
      var h = Math.max(28, Math.floor((rect.height || 34) * dpr));
      if (w !== cachedW || h !== cachedH) {
        cachedW = w;
        cachedH = h;
        canvas.width = w;
        canvas.height = h;
        cachedSpecGrad = null;
      }
    }
    var throttledTimer = null;
    var silentFrames = 0;
    function wakeDraw() {
      silentFrames = 0;
      if (throttledTimer) { clearTimeout(throttledTimer); throttledTimer = null; }
      if (!animId && canvas.offsetWidth > 0 && canvas.offsetHeight > 0 && (!document || !document.hidden)) {
        animId = global.requestAnimationFrame(draw);
      }
    }
    var ro = null;
    function onResizeOrShow() {
      updateSize();
      wakeDraw();
    }
    if (typeof global.ResizeObserver === 'function') {
      ro = new global.ResizeObserver(onResizeOrShow);
      ro.observe(canvas);
    } else if (global.addEventListener) {
      global.addEventListener('resize', onResizeOrShow);
    }

    var motionQuery = global.matchMedia ? global.matchMedia('(prefers-reduced-motion: reduce)') : null;
    var prefersReducedMotion = Boolean(motionQuery && motionQuery.matches);
    function onMotionPrefChange(ev) {
      prefersReducedMotion = Boolean(ev && ev.matches);
      wakeDraw();
    }
    if (motionQuery && motionQuery.addEventListener) {
      motionQuery.addEventListener('change', onMotionPrefChange);
    }
    if (Audio && Audio.onAudioStateChange) {
      Audio.onAudioStateChange(wakeDraw);
    }
    if (typeof document !== 'undefined' && document.addEventListener) {
      document.addEventListener('visibilitychange', function () {
        if (!document.hidden) wakeDraw();
      });
    }

    function draw() {
      animId = null;
      var docHidden = typeof document !== 'undefined' && document.hidden;
      var isVisible = !docHidden && canvas.offsetWidth > 0 && canvas.offsetHeight > 0;
      if (!isVisible) {
        return;
      }

      if (!cachedW || !cachedH) updateSize();
      var w = canvas.width;
      var h = canvas.height;
      var dpr = global.devicePixelRatio || 1;
      var mode = typeof getModeFn === 'function' ? getModeFn() : 'spectrum';
      ctx2d.clearRect(0, 0, w, h);

      var data = Audio.getAnalyserData ? Audio.getAnalyserData() : null;
      var isPlayingNow = Boolean(Audio && Audio.isPlaying && Audio.isPlaying());
      var hasEnergy = isPlayingNow;
      if (!hasEnergy && data && data.freqData) {
        for (var ef = 1; ef < 48; ef += 3) {
          if (data.freqData[ef] > 6) { hasEnergy = true; break; }
        }
      }
      if (hasEnergy) silentFrames = 0;
      else silentFrames++;

      if (mode === 'chroma') {
        var chroma = Audio.getChromaEnergy ? Audio.getChromaEnergy() : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
        var cols = 12;
        var cGap = 2.5 * dpr;
        var cWidth = (w - cGap * (cols - 1)) / cols;
        var labelH = 10 * dpr;
        var maxH = Math.max(6, h - labelH - 3 * dpr);
        ctx2d.font = 'bold ' + Math.round(8.5 * dpr) + 'px monospace';
        ctx2d.textAlign = 'center';
        ctx2d.textBaseline = 'bottom';

        for (var pc = 0; pc < 12; pc++) {
          var energy = chroma[pc] || 0;
          var barH = Math.max(2 * dpr, energy * maxH);
          var cx = pc * (cWidth + cGap);
          var cy = h - labelH - barH;

          ctx2d.fillStyle = energy > 0.45 ? '#f5b841' : (energy > 0.15 ? '#38bdf8' : 'rgba(56, 189, 248, 0.32)');
          ctx2d.fillRect(cx, cy, Math.max(2, cWidth), barH);

          ctx2d.fillStyle = energy > 0.35 ? '#f5b841' : '#94a3b8';
          ctx2d.fillText(PITCH_NAMES[pc], cx + cWidth / 2, h);
        }
      } else if (mode === 'scope') {
        ctx2d.strokeStyle = 'rgba(148, 163, 184, 0.2)';
        ctx2d.lineWidth = dpr;
        ctx2d.beginPath();
        ctx2d.moveTo(0, h / 2);
        ctx2d.lineTo(w, h / 2);
        ctx2d.stroke();

        if (data && data.timeData) {
          var td = data.timeData;
          var trig = 0;
          var halfTd = Math.floor(td.length / 2);
          for (var z = 1; z < halfTd; z++) {
            if (td[z - 1] < 128 && td[z] >= 128) {
              trig = z;
              break;
            }
          }
          ctx2d.beginPath();
          ctx2d.strokeStyle = '#34d399';
          ctx2d.lineWidth = 1.8 * dpr;
          var span = Math.max(64, td.length - trig);
          var step = w / 96;
          for (var s = 0; s < 96; s++) {
            var idx = trig + Math.min(span - 1, Math.floor((s / 96) * Math.min(256, span)));
            var amp = td[idx] / 128.0 - 1.0;
            var sy = h * 0.5 + amp * (h * 0.44);
            if (s === 0) ctx2d.moveTo(0, sy);
            else ctx2d.lineTo(s * step, sy);
          }
          ctx2d.stroke();

          ctx2d.beginPath();
          ctx2d.strokeStyle = 'rgba(245, 184, 65, 0.52)';
          ctx2d.lineWidth = 1.05 * dpr;
          for (var s2 = 0; s2 < 96; s2++) {
            var idx2 = trig + Math.min(span - 1, Math.floor((((s2 + 5) % 96) / 96) * Math.min(256, span)));
            var amp2 = td[idx2] / 128.0 - 1.0;
            var sy2 = h * 0.5 + amp2 * (h * 0.30);
            if (s2 === 0) ctx2d.moveTo(0, sy2);
            else ctx2d.lineTo(s2 * step, sy2);
          }
          ctx2d.stroke();
        }
      } else {
        var barCount = 32;
        var gap = 2 * dpr;
        var barWidth = (w - gap * (barCount - 1)) / barCount;

        if (!cachedSpecGrad || cachedGradH !== h) {
          cachedGradH = h;
          cachedSpecGrad = ctx2d.createLinearGradient(0, 0, 0, h);
          cachedSpecGrad.addColorStop(0, '#f5b841');
          cachedSpecGrad.addColorStop(0.55, '#38bdf8');
          cachedSpecGrad.addColorStop(1, 'rgba(56, 189, 248, 0.22)');
        }

        if (data && data.freqData) {
          for (var i = 0; i < barCount; i++) {
            var binIdx = Math.floor((i / barCount) * 48) + 1;
            var val = data.freqData[binIdx] / 255;
            var barH2 = Math.max(2 * dpr, val * (h - 4 * dpr));
            peakHold[i] = Math.max(barH2, (peakHold[i] || 0) - 0.55 * dpr);
            var x = i * (barWidth + gap);
            var y = h - barH2;

            ctx2d.fillStyle = cachedSpecGrad;
            ctx2d.fillRect(x, y, Math.max(1, barWidth), barH2);
            if (peakHold[i] > 3 * dpr) {
              ctx2d.fillStyle = 'rgba(254, 240, 138, 0.85)';
              ctx2d.fillRect(x, h - peakHold[i], Math.max(1, barWidth), 1.6 * dpr);
            }
          }

          var peakAmp = 0;
          for (var pa = 0; pa < 64; pa++) {
            var aVal = Math.abs(data.timeData[pa * 16] / 128.0 - 1.0);
            if (aVal > peakAmp) peakAmp = aVal;
          }
          if (peakAmp > 0.015) {
            ctx2d.beginPath();
            ctx2d.strokeStyle = 'rgba(245, 184, 65, 0.52)';
            ctx2d.lineWidth = 1.25 * dpr;
            var slice = w / 64;
            for (var t = 0; t < 64; t++) {
              var sample = data.timeData[t * 16] / 128.0 - 1.0;
              var wy = h * 0.5 + sample * (h * 0.42);
              if (t === 0) ctx2d.moveTo(0, wy);
              else ctx2d.lineTo(t * slice, wy);
            }
            ctx2d.stroke();
          }
        } else {
          ctx2d.fillStyle = 'rgba(148, 163, 184, 0.25)';
          for (var j = 0; j < barCount; j++) {
            var rx = j * (barWidth + gap);
            ctx2d.fillRect(rx, h - 2 * dpr, Math.max(1, barWidth), 2 * dpr);
          }
        }
      }

      if (!prefersReducedMotion && (isPlayingNow || silentFrames < 20)) {
        animId = global.requestAnimationFrame(draw);
      } else if (prefersReducedMotion && isPlayingNow) {
        if (throttledTimer) clearTimeout(throttledTimer);
        throttledTimer = setTimeout(function () {
          throttledTimer = null;
          wakeDraw();
        }, 260);
      }
    }

    if (global.addEventListener) {
      global.addEventListener('pointerdown', wakeDraw, { passive: true });
      global.addEventListener('keydown', wakeDraw, { passive: true });
    }
    animId = global.requestAnimationFrame(draw);
    return function stop() {
      if (animId) global.cancelAnimationFrame(animId);
      if (throttledTimer) clearTimeout(throttledTimer);
      if (motionQuery && motionQuery.removeEventListener) {
        motionQuery.removeEventListener('change', onMotionPrefChange);
      }
      if (ro && ro.disconnect) ro.disconnect();
      else if (global.removeEventListener) global.removeEventListener('resize', onResizeOrShow);
    };
  }

  function renderHarmonicArcSvg(container, visualItems, playingIdx, selectedIdx, onSelectIdx) {
    if (!container) return;
    container.innerHTML = '';
    if (!visualItems || visualItems.length === 0) {
      var empty = document.createElement('div');
      empty.className = 'song-meta-text';
      empty.style.padding = '8px 4px';
      empty.textContent = 'Add chords to visualize harmonic tension curves & 4-voice smooth voice-leading motion.';
      container.appendChild(empty);
      return;
    }

    var totalBeats = 0;
    for (var i = 0; i < visualItems.length; i++) totalBeats += (visualItems[i].beats || 4);
    totalBeats = Math.max(4, totalBeats);

    var svgW = 680;
    var svgH = 158;
    var padL = 34;
    var padR = 14;
    var plotW = svgW - padL - padR;

    var svg = svgEl('svg', {
      viewBox: '0 0 ' + svgW + ' ' + svgH,
      class: 'harmonic-arc-svg',
      role: 'img',
      'aria-label': 'Harmonic tension arc and 4-voice smooth voice leading'
    }, container);

    var arcDefs = svgEl('defs', {}, svg);
    var arcGrad = svgEl('linearGradient', { id: 'harm-arc-grad', x1: '0', y1: '0', x2: '0', y2: '1' }, arcDefs);
    svgEl('stop', { offset: '0%', 'stop-color': '#f5b841', 'stop-opacity': '0.26' }, arcGrad);
    svgEl('stop', { offset: '100%', 'stop-color': '#f5b841', 'stop-opacity': '0.01' }, arcGrad);

    // Subtle horizontal grid lines
    var funcColors = {
      tonic: '#f5b841',
      subdominant: '#38bdf8',
      dominant: '#fb7185',
      borrowed: '#a78bfa',
      secondary: '#a78bfa',
      chromatic: '#34d399'
    };

    // Map MIDI range 36..78 onto voice swimlane Y coordinates (78..146)
    function midiToY(midi) {
      var clamped = Math.max(36, Math.min(78, midi));
      var norm = (clamped - 36) / 42;
      return 146 - norm * 64;
    }

    // Tension curve Y coordinates (30..64, safely below chord symbol at y=16)
    function tensionToY(tension) {
      var norm = Math.max(0, Math.min(100, tension)) / 100;
      return 64 - norm * 34;
    }

    svgEl('line', { x1: padL, y1: 70, x2: svgW - padR, y2: 70, stroke: 'rgba(148,163,184,0.18)', 'stroke-dasharray': '3 4' }, svg);
    var lblTop = svgEl('text', { x: 4, y: 34, fill: '#94a3b8', 'font-size': '9', 'font-family': 'monospace' }, svg);
    lblTop.textContent = 'TENS';
    var lblBot = svgEl('text', { x: 4, y: 110, fill: '#94a3b8', 'font-size': '9', 'font-family': 'monospace' }, svg);
    lblBot.textContent = 'VOICE';

    // Compute X center and column box per chord proportional to beats
    var cols = [];
    var beatCursor = 0;
    for (var c = 0; c < visualItems.length; c++) {
      var item = visualItems[c];
      var b = item.beats || 4;
      var xStart = padL + (beatCursor / totalBeats) * plotW;
      var xWidth = (b / totalBeats) * plotW;
      var xMid = xStart + xWidth / 2;
      cols.push({
        idx: c,
        item: item,
        xStart: xStart,
        xWidth: xWidth,
        xMid: xMid,
        tY: tensionToY(item.tension),
        vYs: item.voices.map(midiToY)
      });
      beatCursor += b;
    }

    // Background chord columns (clickable)
    for (var bIdx = 0; bIdx < cols.length; bIdx++) {
      var col = cols[bIdx];
      var isPlay = playingIdx === col.idx;
      var isSel = selectedIdx === col.idx;
      var rect = svgEl('rect', {
        role: 'button',
        tabindex: '0',
        'aria-label': 'Bar ' + (col.idx + 1) + ' ' + col.item.symbol + ' (' + col.item.roman + '), tension ' + col.item.tension + ' of 100',
        x: (col.xStart + 2).toFixed(1),
        y: 6,
        width: Math.max(12, col.xWidth - 4).toFixed(1),
        height: svgH - 12,
        rx: 6,
        fill: isPlay ? 'rgba(245,184,65,0.16)' : isSel ? 'rgba(56,189,248,0.12)' : 'rgba(255,255,255,0.02)',
        stroke: isPlay ? '#f5b841' : isSel ? '#38bdf8' : 'rgba(148,163,184,0.12)',
        'stroke-width': isPlay || isSel ? '1.5' : '1',
        style: 'cursor:pointer;'
      }, svg);
      var it = col.item;
      var vlParts = [];
      if (it.commonTonesWithPrev && it.commonTonesWithPrev.length) {
        vlParts.push(it.commonTonesWithPrev.length + ' held common tone' + (it.commonTonesWithPrev.length > 1 ? 's' : ''));
      }
      if (it.halfStepResolutions && it.halfStepResolutions.length) {
        vlParts.push(it.halfStepResolutions.length + ' ½-step pull' + (it.halfStepResolutions.length > 1 ? 's' : ''));
      }
      var arcBody = 'Harmonic tension is ' + it.tension + '/100 (' + it.harmonicFunction + ' role). ';
      arcBody += vlParts.length > 0
        ? ('Smooth voice-leading into this chord uses ' + vlParts.join(' & ') + '.')
        : (col.idx === 0 ? 'Bar 1 establishes the opening 4-voice chord register.' : 'Steps cleanly across voice lanes into the next chord.');
      setTipAttrs(rect, {
        title: 'Bar ' + (col.idx + 1) + ': ' + it.symbol + ' (' + it.roman + ')',
        badge: 'Tension ' + it.tension + '/100',
        tone: it.harmonicFunction === 'dominant' ? 'coral' : it.harmonicFunction === 'subdominant' ? 'cyan' : (it.harmonicFunction === 'borrowed' || it.harmonicFunction === 'secondary') ? 'violet' : 'gold',
        body: arcBody,
        meta: '4-Voice Register: ' + (it.voiceNames ? it.voiceNames.join(' · ') : '') + ' • ' + (it.beats || 4) + ' beats',
        hint: 'Click this column to hear its 4-voice voicing & inspect it on Piano + Guitar.'
      });
      (function (idxRef) {
        rect.addEventListener('click', function () {
          if (onSelectIdx) onSelectIdx(idxRef);
        });
        rect.addEventListener('keydown', function (ev) {
          if (ev.key === 'Enter' || ev.key === ' ') {
            ev.preventDefault();
            if (onSelectIdx) onSelectIdx(idxRef);
          }
        });
      })(col.idx);
    }

    // Tension smooth bezier path + gradient fill
    if (cols.length >= 2) {
      var areaParts = ['M', cols[0].xMid.toFixed(1), '68', 'L', cols[0].xMid.toFixed(1), cols[0].tY.toFixed(1)];
      var pathParts = ['M', cols[0].xMid.toFixed(1), cols[0].tY.toFixed(1)];
      for (var t = 0; t < cols.length - 1; t++) {
        var c1 = cols[t];
        var c2 = cols[t + 1];
        var mx = ((c1.xMid + c2.xMid) / 2).toFixed(1);
        pathParts.push('C', mx, c1.tY.toFixed(1), mx, c2.tY.toFixed(1), c2.xMid.toFixed(1), c2.tY.toFixed(1));
        areaParts.push('C', mx, c1.tY.toFixed(1), mx, c2.tY.toFixed(1), c2.xMid.toFixed(1), c2.tY.toFixed(1));
      }
      areaParts.push('L', cols[cols.length - 1].xMid.toFixed(1), '68', 'Z');
      svgEl('path', {
        d: areaParts.join(' '),
        fill: 'url(#harm-arc-grad)',
        'pointer-events': 'none'
      }, svg);
      svgEl('path', {
        d: pathParts.join(' '),
        fill: 'none',
        stroke: 'rgba(245, 184, 65, 0.85)',
        'stroke-width': '2.4',
        'stroke-linecap': 'round'
      }, svg);
    }

    // 4-voice smooth voice-leading connecting paths
    for (var vc = 0; vc < cols.length - 1; vc++) {
      var curCol = cols[vc];
      var nxtCol = cols[vc + 1];
      for (var lane = 0; lane < 4; lane++) {
        var y1 = curCol.vYs[lane];
        var y2 = nxtCol.vYs[lane];
        var dMidi = Math.abs(nxtCol.item.voices[lane] - curCol.item.voices[lane]);
        var isCommon = dMidi === 0;
        var isHalfStep = dMidi === 1;
        svgEl('line', {
          x1: curCol.xMid.toFixed(1),
          y1: y1.toFixed(1),
          x2: nxtCol.xMid.toFixed(1),
          y2: y2.toFixed(1),
          stroke: isCommon ? 'rgba(245, 184, 65, 0.7)' : isHalfStep ? 'rgba(52, 211, 153, 0.8)' : 'rgba(56, 189, 248, 0.35)',
          'stroke-width': isCommon || isHalfStep ? '1.8' : '1.2',
          'stroke-dasharray': isCommon ? '4 3' : ''
        }, svg);
      }
    }

    // Nodes & labels
    for (var n = 0; n < cols.length; n++) {
      var nc = cols[n];
      var fCol = funcColors[nc.item.harmonicFunction] || '#38bdf8';

      // Tension dot + chord symbol above
      svgEl('circle', {
        cx: nc.xMid.toFixed(1),
        cy: nc.tY.toFixed(1),
        r: '4.5',
        fill: fCol,
        stroke: '#0b0e14',
        'stroke-width': '1.2'
      }, svg);

      var chTxt = svgEl('text', {
        x: nc.xMid.toFixed(1),
        y: 16,
        'text-anchor': 'middle',
        fill: '#ffffff',
        'font-size': '11.5',
        'font-weight': '800',
        style: 'pointer-events:none;'
      }, svg);
      chTxt.textContent = nc.item.symbol;

      // 4 voice nodes
      for (var vl = 0; vl < nc.vYs.length; vl++) {
        svgEl('circle', {
          cx: nc.xMid.toFixed(1),
          cy: nc.vYs[vl].toFixed(1),
          r: vl === 0 ? '3.5' : '3',
          fill: vl === 0 ? '#38bdf8' : fCol,
          'pointer-events': 'none'
        }, svg);
      }
    }
  }

  function renderInteractiveFretboard(container, fretMap, opts, onPluckMidi) {
    if (!container || !fretMap || !fretMap.strings) return;
    container.innerHTML = '';
    opts = opts || {};
    var leftHanded = Boolean(opts.leftHanded);
    var lensMode = opts.lensMode || (opts.showFullScale === false ? 'hookBox' : 'full');
    var labelMode = opts.labelMode === 'intervals' ? 'intervals' : 'notes';
    var capoFret = fretMap.capoFret || 0;

    var stringLabels = ['6E', '5A', '4D', '3G', '2B', '1e'];
    // Physical taper: Low E (sIdx=0) is thickest wound string -> High e (sIdx=5) is thinnest plain steel
    var NECK_STRING_WIDTHS = [3.4, 2.75, 2.2, 1.65, 1.25, 0.92];
    var w = 680;
    var h = 188;
    var padL = leftHanded ? 18 : 34;
    var padR = leftHanded ? 34 : 18;
    var padT = 26;
    var padB = 22;
    var neckW = w - padL - padR;
    var neckH = h - padT - padB;
    var fretW = neckW / 13;
    var strGap = neckH / 5;

    function colForFret(f) {
      return leftHanded ? (12 - f) : f;
    }

    var svg = svgEl('svg', {
      viewBox: '0 0 ' + w + ' ' + h,
      class: 'fretboard-svg',
      role: 'group',
      'aria-label': 'Interactive 12-fret guitar neck explorer'
    }, container);

    var nDefs = svgEl('defs', {}, svg);
    var woodGrad = svgEl('linearGradient', { id: 'neck-wood-grad', x1: '0', y1: '0', x2: '0', y2: '1' }, nDefs);
    svgEl('stop', { offset: '0%', 'stop-color': '#162033' }, woodGrad);
    svgEl('stop', { offset: '50%', 'stop-color': '#0b111d' }, woodGrad);
    svgEl('stop', { offset: '100%', 'stop-color': '#162033' }, woodGrad);
    var inlayGrad = svgEl('radialGradient', { id: 'neck-inlay-grad', cx: '50%', cy: '50%', r: '50%' }, nDefs);
    svgEl('stop', { offset: '0%', 'stop-color': 'rgba(226, 232, 240, 0.36)' }, inlayGrad);
    svgEl('stop', { offset: '100%', 'stop-color': 'rgba(148, 163, 184, 0.14)' }, inlayGrad);

    // 1. Fretboard wood backing ONLY across fretted columns 1..12 (column 0 stays open behind nut)
    var woodX = leftHanded ? padL : (padL + fretW);
    svgEl('rect', {
      x: woodX.toFixed(1),
      y: padT - 6,
      width: (12 * fretW).toFixed(1),
      height: neckH + 12,
      rx: 6,
      fill: 'url(#neck-wood-grad)',
      stroke: 'rgba(148, 163, 184, 0.24)'
    }, svg);

    // 2. Active Box Frame (for Arpeggio Box or Pentatonic Hook Box) — no <g> wrapper!
    var boxRange = lensMode === 'arpeggio' ? fretMap.arpBoxRange : (lensMode === 'hookBox' ? fretMap.hookBoxRange : null);
    if (boxRange && boxRange.length === 2) {
      var minColB = Math.min(colForFret(boxRange[0]), colForFret(boxRange[1]));
      var maxColB = Math.max(colForFret(boxRange[0]), colForFret(boxRange[1]));
      var bxX = padL + minColB * fretW + 2;
      var bxW = (maxColB - minColB + 1) * fretW - 4;
      svgEl('rect', {
        x: bxX.toFixed(1),
        y: padT - 10,
        width: Math.max(20, bxW).toFixed(1),
        height: neckH + 20,
        rx: 6,
        fill: lensMode === 'arpeggio' ? 'rgba(245, 184, 65, 0.06)' : 'rgba(56, 189, 248, 0.06)',
        stroke: lensMode === 'arpeggio' ? 'rgba(245, 184, 65, 0.34)' : 'rgba(56, 189, 248, 0.34)',
        'stroke-width': '1.4',
        'stroke-dasharray': '4 3',
        'pointer-events': 'none'
      }, svg);
      var bxLbl = svgEl('text', {
        x: (bxX + bxW / 2).toFixed(1),
        y: 11,
        'text-anchor': 'middle',
        fill: lensMode === 'arpeggio' ? '#f5b841' : '#38bdf8',
        'font-size': '10',
        'font-weight': '800',
        'pointer-events': 'none'
      }, svg);
      bxLbl.textContent = (lensMode === 'arpeggio' ? 'Arpeggio Box: Frets ' : 'Hook Box: Frets ') + boxRange[0] + '–' + boxRange[1];
    } else if (lensMode === 'voicing' && fretMap.activeChordSymbol) {
      var vLbl = svgEl('text', {
        x: (padL + neckW / 2).toFixed(1),
        y: 11,
        'text-anchor': 'middle',
        fill: '#f5b841',
        'font-size': '10',
        'font-weight': '800',
        'pointer-events': 'none'
      }, svg);
      vLbl.textContent = 'Active Shape: ' + fretMap.activeChordSymbol + (capoFret > 0 ? (' (Capo ' + capoFret + ')') : '') + (labelMode === 'intervals' ? (' • Intervals from ' + fretMap.chordRootName) : '');
    } else if (labelMode === 'intervals' && fretMap.chordRootName) {
      var iLbl = svgEl('text', {
        x: (padL + neckW / 2).toFixed(1),
        y: 11,
        'text-anchor': 'middle',
        fill: '#94a3b8',
        'font-size': '10',
        'font-weight': '700',
        'pointer-events': 'none'
      }, svg);
      iLbl.textContent = 'Intervals relative to ' + (fretMap.activeChordSymbol ? (fretMap.activeChordSymbol + ' root ') : 'Key ') + fretMap.chordRootName;
    }

    // 3. Pearloid fret inlays at physical frets 3, 5, 7, 9 (between D&G) and double 12 (between G/B & A/D)
    [3, 5, 7, 9, 12].forEach(function (inf) {
      var infX = padL + colForFret(inf) * fretW + fretW / 2;
      if (inf === 12) {
        svgEl('circle', { cx: infX.toFixed(1), cy: (padT + 1.5 * strGap).toFixed(1), r: '4.2', fill: 'url(#neck-inlay-grad)', 'pointer-events': 'none' }, svg);
        svgEl('circle', { cx: infX.toFixed(1), cy: (padT + 3.5 * strGap).toFixed(1), r: '4.2', fill: 'url(#neck-inlay-grad)', 'pointer-events': 'none' }, svg);
      } else {
        svgEl('circle', { cx: infX.toFixed(1), cy: (padT + 2.5 * strGap).toFixed(1), r: '4.2', fill: 'url(#neck-inlay-grad)', 'pointer-events': 'none' }, svg);
      }
    });

    // 4. Nut wire (separating open column 0 from fret 1) & fret wires 1..12 + fret numbers
    var nutX = leftHanded ? (padL + 12 * fretW) : (padL + fretW);
    svgEl('line', {
      x1: nutX.toFixed(1), y1: padT - 5, x2: nutX.toFixed(1), y2: padT + neckH + 5,
      stroke: '#f8fafc', 'stroke-width': '4.5'
    }, svg);

    for (var f = 0; f <= 12; f++) {
      var visualCol = colForFret(f);
      var x = padL + visualCol * fretW;
      if (f >= 1) {
        var fretLineX = leftHanded ? x : (x + fretW);
        svgEl('line', {
          x1: fretLineX.toFixed(1), y1: padT - 4, x2: fretLineX.toFixed(1), y2: padT + neckH + 4,
          stroke: 'rgba(148, 163, 184, 0.36)', 'stroke-width': '1.6'
        }, svg);
      }
      if (f === 0 || f === 3 || f === 5 || f === 7 || f === 9 || f === 12) {
        var numX = x + fretW / 2;
        var fTxt = svgEl('text', {
          x: numX.toFixed(1),
          y: h - 5,
          'text-anchor': 'middle',
          fill: f === 12 ? '#f5b841' : '#94a3b8',
          'font-size': '10.5',
          'font-family': 'monospace',
          'font-weight': '700'
        }, svg);
        fTxt.textContent = f === 0 ? 'Open' : String(f);
      }
    }

    // 5. Virtual Capo behind-capo shade & Capo Clamp Bar
    if (capoFret > 0 && capoFret <= 12) {
      var minDead = Math.min(colForFret(0), colForFret(capoFret - 1));
      svgEl('rect', {
        x: (padL + minDead * fretW).toFixed(1),
        y: padT - 6,
        width: (capoFret * fretW).toFixed(1),
        height: neckH + 12,
        fill: 'rgba(2, 6, 23, 0.56)',
        'pointer-events': 'none'
      }, svg);
      var cCol = colForFret(capoFret);
      var cxBar = padL + cCol * fretW + fretW * 0.16;
      svgEl('rect', {
        x: cxBar.toFixed(1),
        y: padT - 8,
        width: (fretW * 0.24).toFixed(1),
        height: neckH + 16,
        rx: 3,
        fill: 'rgba(245, 184, 65, 0.45)',
        stroke: '#f5b841',
        'stroke-width': '1.5',
        'pointer-events': 'none'
      }, svg);
    }

    // 6. 6 Strings (sIdx 0 = Low 6E at bottom row 5 -> sIdx 5 = High 1e at top row 0)
    // Gauge physically tapers: wound Low E (3.4px) down to plain High e (0.92px)
    var lblX = leftHanded ? (w - 17) : 17;
    var noteGroups = [];
    for (var sIdx = 0; sIdx < 6; sIdx++) {
      var rowIdx = 5 - sIdx;
      var sy = padT + rowIdx * strGap;
      var isWoundBass = sIdx <= 2;
      svgEl('line', {
        x1: (leftHanded ? padL : padL + fretW * 0.15).toFixed(1),
        y1: sy.toFixed(1),
        x2: (leftHanded ? (w - padR - fretW * 0.15) : (w - padR)).toFixed(1),
        y2: sy.toFixed(1),
        'data-neck-string': String(sIdx),
        stroke: isWoundBass ? '#9c8a72' : '#94a3b8',
        'stroke-width': NECK_STRING_WIDTHS[sIdx].toFixed(2),
        'stroke-linecap': 'round'
      }, svg);
      if (isWoundBass) {
        svgEl('line', {
          x1: (leftHanded ? padL : padL + fretW * 0.15).toFixed(1),
          y1: sy.toFixed(1),
          x2: (leftHanded ? (w - padR - fretW * 0.15) : (w - padR)).toFixed(1),
          y2: sy.toFixed(1),
          stroke: 'rgba(248, 250, 252, 0.18)',
          'stroke-width': Math.max(1, NECK_STRING_WIDTHS[sIdx] - 0.9).toFixed(2),
          'stroke-dasharray': '2 1.5',
          'pointer-events': 'none'
        }, svg);
      }

      var sLbl = svgEl('text', {
        x: lblX.toFixed(1),
        y: (sy + 4).toFixed(1),
        'text-anchor': 'middle',
        fill: isWoundBass ? '#e2c9a0' : '#cbd5e1',
        'font-size': '10.5',
        'font-family': 'monospace',
        'font-weight': '800'
      }, svg);
      sLbl.textContent = stringLabels[sIdx];

      if (lensMode === 'voicing' && fretMap.mutedStrings && fretMap.mutedStrings[sIdx]) {
        var xMut = svgEl('text', {
          x: (padL + colForFret(capoFret) * fretW + fretW / 2).toFixed(1),
          y: (sy + 4).toFixed(1),
          'text-anchor': 'middle',
          fill: '#fb7185',
          'font-size': '12',
          'font-weight': '800',
          'pointer-events': 'none'
        }, svg);
        xMut.textContent = '×';
      }

      var fretsArr = fretMap.strings[sIdx];
      for (var fr = 0; fr < fretsArr.length; fr++) {
        var cell = fretsArr[fr];
        if (cell.isBehindCapo) continue;

        var inFocus = false;
        var isGhost = false;
        if (lensMode === 'voicing') {
          if (cell.inVoicingShape) inFocus = true;
          else if (cell.isChordTone) { inFocus = true; isGhost = true; }
        } else if (lensMode === 'arpeggio') {
          if (cell.isChordTone && (cell.inArpBox || cell.inVoicingShape)) inFocus = true;
          else if (cell.isChordTone) { inFocus = true; isGhost = true; }
        } else if (lensMode === 'hookBox') {
          if (cell.inHookBox && (cell.isPentatonic || cell.isChordTone)) inFocus = true;
          else if (cell.isPentatonic || cell.isChordTone) { inFocus = true; isGhost = true; }
        } else {
          if (cell.inScale || cell.isChordTone) inFocus = true;
        }
        if (!inFocus) continue;

        var fCol = colForFret(cell.fret);
        var fx = padL + fCol * fretW + fretW / 2;
        var fill = cell.isRoot ? '#f5b841'
          : cell.isChordTone ? '#fb7185'
          : cell.isPentatonic ? '#38bdf8'
          : '#1e293b';
        var txtColor = (cell.isRoot || cell.isChordTone || cell.isPentatonic) ? '#0b0e14' : '#e2e8f0';
        var rad = cell.isRoot ? 10 : cell.isChordTone ? 9.2 : (cell.isPentatonic ? 8.4 : 7.2);
        if (isGhost) rad = Math.max(6.2, rad - 2);

        var displayLbl = labelMode === 'intervals' ? cell.interval : cell.noteName;
        var grpOpacity = isGhost ? '0.24' : (lensMode === 'full' && !cell.isChordTone && !cell.isPentatonic ? '0.86' : '1');
        var grp = svgEl('g', {
          style: 'cursor:pointer;opacity:' + grpOpacity + ';',
          'data-string': String(sIdx),
          'data-fret': String(cell.fret),
          role: 'button',
          tabindex: noteGroups.length === 0 ? '0' : '-1',
          'aria-label': stringLabels[sIdx] + ' string, Fret ' + cell.fret + ', ' + cell.noteName + ' (' + cell.interval + ')'
        }, svg);

        var capoHint = capoFret > 0 ? (' (Capo +' + capoFret + ')') : '';
        var fTip = (Theory && Theory.getNoteTheoryTooltip)
          ? Theory.getNoteTheoryTooltip(cell.midi, opts.keyInfo || { tonicPc: 0, modeKey: 'major', preferFlats: fretMap.preferFlats }, opts.activeChordObj || null, stringLabels[sIdx] + ' string • Fret ' + cell.fret + capoHint + ' • Interval ' + cell.interval + ' — click to pluck.')
          : {
              title: cell.noteName + ' (' + cell.interval + ') • ' + stringLabels[sIdx] + ' Fret ' + cell.fret,
              badge: cell.isChordTone ? 'Chord Tone' : (cell.isPentatonic ? 'Pentatonic Hook' : 'In-Key Scale'),
              tone: cell.isChordTone ? 'gold' : 'cyan',
              body: 'Sounded note ' + cell.noteName + ' (interval ' + cell.interval + ', degree ' + (cell.degree || 'chromatic') + ').',
              hint: 'Click or press Enter/Space to pluck this fret.'
            };
        setTipAttrs(grp, fTip);

        svgEl('circle', {
          cx: fx.toFixed(1),
          cy: sy.toFixed(1),
          r: '12',
          fill: 'transparent'
        }, grp);
        if (cell.isRoot && !isGhost) {
          svgEl('circle', {
            cx: fx.toFixed(1), cy: sy.toFixed(1), r: String(rad + 2.2),
            fill: 'none', stroke: '#f5b841', 'stroke-width': '1.2', 'pointer-events': 'none'
          }, grp);
        }
        var baseDotStroke = cell.isOpenAtCapo
          ? '#f5b841'
          : ((cell.isRoot || cell.isChordTone || cell.isPentatonic) ? '#0b0e14' : '#64748b');
        var dot = svgEl('circle', {
          cx: fx.toFixed(1),
          cy: sy.toFixed(1),
          r: String(rad),
          fill: fill,
          stroke: baseDotStroke,
          'stroke-width': cell.isOpenAtCapo ? '2.0' : '1.2'
        }, grp);
        var txt = svgEl('text', {
          x: fx.toFixed(1),
          y: sy.toFixed(1),
          'text-anchor': 'middle',
          'dominant-baseline': 'central',
          fill: txtColor,
          'font-size': displayLbl.length > 1 ? '8.8' : '10',
          'font-weight': '800',
          'font-family': 'monospace',
          'pointer-events': 'none'
        }, grp);
        txt.textContent = displayLbl;

        (function (midiVal, dotEl, grpEl, grpIdx, restStroke, metaObj) {
          function doPluck() {
            grpEl.classList.add('is-plucking');
            dotEl.setAttribute('stroke', '#ffffff');
            setTimeout(function () {
              grpEl.classList.remove('is-plucking');
              dotEl.setAttribute('stroke', restStroke);
            }, 240);
            if (onPluckMidi) onPluckMidi(midiVal, metaObj);
          }
          grpEl.addEventListener('click', doPluck);
          grpEl.addEventListener('keydown', function (ev) {
            if (ev.key === 'Enter' || ev.key === ' ') {
              ev.preventDefault();
              ev.stopPropagation();
              doPluck();
            } else if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') {
              ev.preventDefault();
              ev.stopPropagation();
              var nextI = ev.key === 'ArrowRight'
                ? Math.min(noteGroups.length - 1, grpIdx + 1)
                : Math.max(0, grpIdx - 1);
              if (noteGroups[nextI]) {
                grpEl.setAttribute('tabindex', '-1');
                noteGroups[nextI].setAttribute('tabindex', '0');
                noteGroups[nextI].focus();
              }
            }
          });
        })(cell.midi, dot, grp, noteGroups.length, baseDotStroke, { stringIdx: sIdx, fret: cell.fret });
        noteGroups.push(grp);
      }
    }
  }

  function renderSongEnergySvg(container, energyItems, activeArrIdx, onSelectArrIdx) {
    if (!container) return;
    container.innerHTML = '';
    if (!energyItems || energyItems.length === 0) {
      var empty = document.createElement('div');
      empty.className = 'song-meta-text';
      empty.style.padding = '4px 2px';
      empty.textContent = 'Add sections to view the full-song dynamic energy & tension curve.';
      container.appendChild(empty);
      return;
    }

    var svgW = 680;
    var svgH = 112;
    var padL = 28;
    var padR = 14;
    var plotW = svgW - padL - padR;
    var colW = plotW / Math.max(1, energyItems.length);

    var svg = svgEl('svg', {
      viewBox: '0 0 ' + svgW + ' ' + svgH,
      class: 'builder-energy-svg',
      role: 'img',
      'aria-label': 'Full-song arrangement energy and harmonic tension arc'
    }, container);

    var defs = svgEl('defs', {}, svg);
    var grad = svgEl('linearGradient', { id: 'builder-energy-grad', x1: '0%', y1: '0%', x2: '0%', y2: '100%' }, defs);
    svgEl('stop', { offset: '0%', 'stop-color': '#f5b841', 'stop-opacity': '0.35' }, grad);
    svgEl('stop', { offset: '100%', 'stop-color': '#38bdf8', 'stop-opacity': '0.03' }, grad);

    function energyToY(val) {
      var norm = Math.max(0, Math.min(100, val)) / 100;
      return 86 - norm * 62;
    }

    var shortMap = { Intro: 'INT', Verse: 'VRS', 'Pre-Chorus': 'PRE', Chorus: 'CHR', Bridge: 'BRG', Outro: 'OUT' };
    var pts = [];
    for (var i = 0; i < energyItems.length; i++) {
      var it = energyItems[i];
      var xMid = padL + (i + 0.5) * colW;
      var yVal = energyToY(it.energy);
      pts.push({ idx: i, item: it, x: xMid, y: yVal, tY: energyToY(it.tension), colX: padL + i * colW });
    }

    for (var b = 0; b < pts.length; b++) {
      var p = pts[b];
      var isAct = b === activeArrIdx;
      var rect = svgEl('rect', {
        class: 'energy-bar',
        role: 'button',
        tabindex: '0',
        'aria-label': 'Slot ' + (b + 1) + ': ' + p.item.sectionName + (p.item.empty ? ' (empty)' : (' — Energy ' + p.item.energy + '%')),
        x: (p.colX + 2).toFixed(1),
        y: 6,
        width: Math.max(12, colW - 4).toFixed(1),
        height: 98,
        rx: 6,
        fill: isAct ? 'rgba(245,184,65,0.16)' : (p.item.empty ? 'rgba(255,255,255,0.015)' : 'rgba(56,189,248,0.05)'),
        stroke: isAct ? '#f5b841' : 'rgba(148,163,184,0.14)',
        'stroke-width': isAct ? '1.6' : '1',
        style: 'cursor:pointer;'
      }, svg);
      setTipAttrs(rect, {
        title: 'Slot ' + (b + 1) + ': ' + p.item.sectionName,
        badge: 'Energy ' + p.item.energy + '% • Tension ' + p.item.tension,
        tone: p.item.sectionName === 'Chorus' ? 'gold' : p.item.sectionName === 'Bridge' ? 'violet' : 'cyan',
        body: p.item.empty
          ? 'This part is empty. Click to jump here and fill chords or run Fill Empty Parts.'
          : ('Groove: ' + p.item.groove + ' • Style: ' + p.item.playStyle + ' • Repeats: ' + p.item.barsRepeat + '× loop.'),
        hint: 'Click slot to select ' + p.item.sectionName + ' in the Song Builder.'
      });
      (function (idxRef) {
        rect.addEventListener('click', function () {
          if (onSelectArrIdx) onSelectArrIdx(idxRef);
        });
        rect.addEventListener('keydown', function (ev) {
          if (ev.key === 'Enter' || ev.key === ' ') {
            ev.preventDefault();
            if (onSelectArrIdx) onSelectArrIdx(idxRef);
          }
        });
      })(b);
    }

    if (pts.length >= 2) {
      var area = ['M', pts[0].x.toFixed(1), '88', 'L', pts[0].x.toFixed(1), pts[0].y.toFixed(1)];
      var line = ['M', pts[0].x.toFixed(1), pts[0].y.toFixed(1)];
      for (var k = 0; k < pts.length - 1; k++) {
        var a = pts[k];
        var nxt = pts[k + 1];
        var mx = ((a.x + nxt.x) / 2).toFixed(1);
        line.push('C', mx, a.y.toFixed(1), mx, nxt.y.toFixed(1), nxt.x.toFixed(1), nxt.y.toFixed(1));
        area.push('C', mx, a.y.toFixed(1), mx, nxt.y.toFixed(1), nxt.x.toFixed(1), nxt.y.toFixed(1));
      }
      area.push('L', pts[pts.length - 1].x.toFixed(1), '88', 'Z');
      svgEl('path', { d: area.join(' '), fill: 'url(#builder-energy-grad)', 'pointer-events': 'none' }, svg);
      svgEl('path', { d: line.join(' '), fill: 'none', stroke: '#f5b841', 'stroke-width': '2.4', 'stroke-linecap': 'round', 'pointer-events': 'none' }, svg);

      var tLine = ['M', pts[0].x.toFixed(1), pts[0].tY.toFixed(1)];
      for (var tk = 0; tk < pts.length - 1; tk++) {
        var ta = pts[tk];
        var tn = pts[tk + 1];
        var tmx = ((ta.x + tn.x) / 2).toFixed(1);
        tLine.push('C', tmx, ta.tY.toFixed(1), tmx, tn.tY.toFixed(1), tn.x.toFixed(1), tn.tY.toFixed(1));
      }
      svgEl('path', {
        d: tLine.join(' '),
        fill: 'none',
        stroke: 'rgba(56, 189, 248, 0.82)',
        'stroke-width': '1.6',
        'stroke-dasharray': '4 3',
        'stroke-linecap': 'round',
        'pointer-events': 'none'
      }, svg);
    }

    for (var n = 0; n < pts.length; n++) {
      var nd = pts[n];
      svgEl('circle', {
        cx: nd.x.toFixed(1),
        cy: nd.y.toFixed(1),
        r: n === activeArrIdx ? '5.2' : '4',
        fill: nd.item.empty ? '#94a3b8' : (nd.item.sectionName === 'Chorus' ? '#f5b841' : '#38bdf8'),
        stroke: '#0b0e14',
        'stroke-width': '1.2',
        'pointer-events': 'none'
      }, svg);
      var lbl = svgEl('text', {
        x: nd.x.toFixed(1),
        y: '99',
        'text-anchor': 'middle',
        fill: n === activeArrIdx ? '#f5b841' : '#cbd5e1',
        'font-size': '9.5',
        'font-weight': '700',
        'font-family': 'monospace',
        'pointer-events': 'none'
      }, svg);
      lbl.textContent = (shortMap[nd.item.sectionName] || nd.item.sectionName.slice(0, 3).toUpperCase()) + (nd.item.barsRepeat > 1 ? ('×' + nd.item.barsRepeat) : '');
    }

    var axisLbl = svgEl('text', { x: 4, y: 20, fill: '#94a3b8', 'font-size': '8.5', 'font-family': 'monospace' }, svg);
    axisLbl.textContent = 'ENG';
  }

  NS.Visuals = {
    initStudioVisualizer: initStudioVisualizer,
    renderHarmonicArcSvg: renderHarmonicArcSvg,
    renderInteractiveFretboard: renderInteractiveFretboard,
    renderSongEnergySvg: renderSongEnergySvg
  };
})(window);
