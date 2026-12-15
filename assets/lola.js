/* 15.12 (Александр): Лола — голосовой ИИ-консультант после результатов диагностики (/biznes-model).
   Агент ElevenLabs «[FBT] Лола — обратный звонок». Сайт передаёт ей итог диагностики (переменная diagnostika).
   Клиент ElevenLabs лежит у нас (assets/vendor, MIT) и грузится только по нажатию «Поговорить».
   Сфера — порт компонента Orb из ElevenLabs UI (MIT License, (c) 2025 Eleven Labs Inc.) на чистый WebGL2.
   Агента меняют в ElevenLabs; здесь только его id. */
(function () {
  'use strict';
  var AGENT = 'agent_4801m9wxddq6f2dtw8622a8pf6va';
  var LIB = '/assets/vendor/elevenlabs-client-1.42.1.min.js';
  var COLORS = ['#C60000', '#FF9C9C'];   // красный FBT (Александр 15.12)
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- сфера ---------- */
  var NOISE = null;
  function noiseCanvas() {   // бесшовный шум вместо perlin-noise.png из CDN ElevenLabs
    var N = 256, c = document.createElement('canvas'); c.width = c.height = N;
    var x = c.getContext('2d'), img = x.createImageData(N, N);
    var oct = [[4, .5], [8, .27], [16, .15], [32, .08]].map(function (o) {
      var a = new Float32Array(o[0] * o[0]); for (var i = 0; i < a.length; i++) a[i] = Math.random();
      return { g: o[0], w: o[1], v: a };
    });
    function sm(t) { return t * t * (3 - 2 * t); }
    for (var y = 0; y < N; y++) for (var X = 0; X < N; X++) {
      var s = 0;
      oct.forEach(function (o) {
        var g = o.g, v = o.v, fx = X / N * g, fy = y / N * g, ix = fx | 0, iy = fy | 0, tx = sm(fx - ix), ty = sm(fy - iy);
        var a = v[iy * g + ix], b = v[iy * g + (ix + 1) % g], c2 = v[((iy + 1) % g) * g + ix], d = v[((iy + 1) % g) * g + (ix + 1) % g];
        s += o.w * ((a * (1 - tx) + b * tx) * (1 - ty) + (c2 * (1 - tx) + d * tx) * ty);
      });
      var p = (y * N + X) * 4, q = Math.max(0, Math.min(255, s * 255));
      img.data[p] = img.data[p + 1] = img.data[p + 2] = q; img.data[p + 3] = 255;
    }
    x.putImageData(img, 0, 0); return c;
  }
  var VS = '#version 300 es\nin vec2 p;out vec2 vUv;void main(){vUv=p*.5+.5;gl_Position=vec4(p,0.,1.);}';
  var FS = ['#version 300 es',
    'precision highp float;',
    'uniform float uTime,uAnimation,uInputVolume,uOutputVolume;uniform float uOffsets[7];uniform vec3 uColor1,uColor2;uniform sampler2D uPerlinTexture;',
    'in vec2 vUv;out vec4 fragColor;const float PI=3.14159265358979;',
    'bool drawOval(vec2 q,vec2 c,float a,float b,bool rev,float soft,out vec4 color){vec2 p=q-c;float o=(p.x*p.x)/(a*a)+(p.y*p.y)/(b*b);float e=smoothstep(1.0,1.0-soft,o);',
    ' if(e>0.0){float g=rev?(1.0-(p.x/a+1.0)/2.0):((p.x/a+1.0)/2.0);g=mix(0.5,g,0.1);color=vec4(vec3(g),0.85*e);return true;}return false;}',
    'vec3 ramp(float g,vec3 a,vec3 b,vec3 c,vec3 d){if(g<0.33)return mix(a,b,g*3.0);if(g<0.66)return mix(b,c,(g-0.33)*3.0);return mix(c,d,(g-0.66)*3.0);}',
    'vec2 hash2(vec2 p){return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.5453);}',
    'float noise2D(vec2 p){vec2 i=floor(p),f=fract(p),u=f*f*(3.0-2.0*f);float n=mix(mix(dot(hash2(i),f),dot(hash2(i+vec2(1,0)),f-vec2(1,0)),u.x),mix(dot(hash2(i+vec2(0,1)),f-vec2(0,1)),dot(hash2(i+vec2(1,1)),f-vec2(1,1)),u.x),u.y);return 0.5+0.5*n;}',
    'float sharpRing(vec3 d,float t){float n=mix(noise2D(vec2(d.x,t)*5.0),noise2D(vec2(d.y,t)*5.0),d.z);n=(n-0.5)*2.5;return 1.0+n*0.45;}',
    'float smoothRing(vec3 d,float t){float n=mix(noise2D(vec2(d.x,t)*6.0),noise2D(vec2(d.y,t)*6.0),d.z);n=(n-0.5)*5.0;return 0.9+n*0.2;}',
    'float flow(vec3 d,float t){return mix(texture(uPerlinTexture,vec2(t,d.x/2.0)).r,texture(uPerlinTexture,vec2(t,d.y/2.0)).r,d.z);}',
    'void main(){vec2 uv=vUv*2.0-1.0;float radius=length(uv);float theta=atan(uv.y,uv.x);if(theta<0.0)theta+=2.0*PI;',
    ' vec3 dec=vec3(theta/(2.0*PI),mod(theta/(2.0*PI)+0.5,1.0)+1.0,abs(theta/PI-1.0));',
    ' float nz=flow(dec,radius*0.03-uAnimation*0.2)-0.5;theta+=nz*mix(0.08,0.25,uOutputVolume);',
    ' vec4 color=vec4(1.0);float oc[7]=float[7](0.0,0.5*PI,PI,1.5*PI,2.0*PI,2.5*PI,3.0*PI);vec4 ov;',
    ' for(int i=0;i<7;i++){float c=oc[i]+0.5*sin(uTime/20.0+uOffsets[i]);float n=texture(uPerlinTexture,vec2(mod(c+uTime*0.05,1.0),0.5)).r;',
    '  float a=0.5+n*0.3;float b=n*mix(3.5,2.5,uInputVolume);float dt=min(abs(theta-c),min(abs(theta+2.0*PI-c),abs(theta-2.0*PI-c)));',
    '  if(drawOval(vec2(dt,radius),vec2(0.0),a,b,(i%2==1),0.6,ov)){color.rgb=mix(color.rgb,ov.rgb,ov.a);}}',
    ' float r1=sharpRing(dec,uTime*0.1),r2=smoothRing(dec,uTime*0.1);float ir1=radius+uInputVolume*0.2,ir2=radius+uInputVolume*0.15;',
    ' float a1=(ir2>=r1)?mix(0.2,0.6,uInputVolume):0.0;float a2=smoothstep(r2-0.05,r2+0.05,ir1)*mix(0.15,0.45,uInputVolume);',
    ' float ra=max(a1,a2);color.rgb=1.0-(1.0-color.rgb)*(1.0-ra);',
    ' color.rgb=ramp(color.r,vec3(0.0),uColor1,uColor2,vec3(1.0));fragColor=vec4(color.rgb,1.0);}'].join('\n');
  function hex(h) { return [1, 3, 5].map(function (i) { return parseInt(h.slice(i, i + 2), 16) / 255; }); }
  function clamp(n) { return isFinite(n) ? Math.max(0, Math.min(1, n)) : 0; }

  /* orb(canvas, src) — src() возвращает {state, inV, outV}: state null|'thinking'|'listening'|'talking',
     inV/outV — громкость 0..1 (тогда сфера дышит в такт голосу) */
  function orb(c, src) {
    var gl = c.getContext('webgl2', { antialias: true });
    if (!gl) { c.parentNode.classList.add('flat'); return; }
    if (!NOISE) NOISE = noiseCanvas();
    function sh(t, s) { var o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; }
    var pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { c.parentNode.classList.add('flat'); return; }
    gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, NOISE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    var U = {}; ['uTime', 'uAnimation', 'uInputVolume', 'uOutputVolume', 'uColor1', 'uColor2', 'uOffsets', 'uPerlinTexture'].forEach(function (n) { U[n] = gl.getUniformLocation(pr, n); });
    var offs = []; for (var i = 0; i < 7; i++) offs.push(Math.random() * Math.PI * 2);
    gl.uniform1fv(U.uOffsets, offs); gl.uniform1i(U.uPerlinTexture, 0);
    gl.uniform3fv(U.uColor1, hex(COLORS[0])); gl.uniform3fv(U.uColor2, hex(COLORS[1]));
    var time = 0, anim = .1, speed = .1, ci = 0, co = 0, last = performance.now();
    var rim = c.closest('.lola-rim'), rot = 0, pulse = 0;   // «живая» сфера: дышит и крутится в такт голосу
    function frame(now) {
      var dt = Math.min(.05, (now - last) / 1000); last = now;
      var r = c.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1);
      if (!r.width) { requestAnimationFrame(frame); return; }
      if (c.width !== Math.round(r.width * d)) { c.width = Math.round(r.width * d); c.height = Math.round(r.height * d); }
      time += reduce ? 0 : dt * .5;
      var t = time * 2, s = src ? src() : {}, ti = 0, to = .3;
      if (s.inV != null) { ti = clamp(s.inV * 1.6); to = clamp(s.outV * 1.6); if (s.state === 'thinking') { ti = .38; to = .48; } }
      else if (s.state === 'listening') { ti = clamp(.55 + Math.sin(t * 3.2) * .35); to = .45; }
      else if (s.state === 'talking') { ti = clamp(.65 + Math.sin(t * 4.8) * .22); to = clamp(.75 + Math.sin(t * 3.6) * .22); }
      else if (s.state === 'thinking') { ti = .38 + .07 * Math.sin(t * .7); to = .48 + .12 * Math.sin(t * 1.05 + .6); }
      ci += (ti - ci) * .2; co += (to - co) * .2;
      speed += (.1 + (1 - Math.pow(co - 1, 2)) * .9 - speed) * .12; anim += reduce ? 0 : dt * speed;
      if (!reduce && rim) {
        var lv = s.inV != null ? Math.max(ci, co) : (s.state ? co * .5 : 0);
        pulse += (lv - pulse) * .25;
        rot += dt * (8 + 70 * co);
        var br = s.state || s.inV != null ? 0 : Math.sin(now / 900) * .025;   // в покое — лёгкое дыхание
        rim.style.transform = 'scale(' + (1 + br + pulse * .14).toFixed(3) + ')';
        rim.style.boxShadow = '0 0 ' + (10 + pulse * 46).toFixed(0) + 'px ' + (pulse * 12).toFixed(0) + 'px rgba(198,0,0,' + (.18 + pulse * .4).toFixed(2) + '), inset 0 2px 8px rgba(0,0,0,.1)';
        c.style.transform = 'rotate(' + rot.toFixed(1) + 'deg)';
      }
      gl.viewport(0, 0, c.width, c.height);
      gl.uniform1f(U.uTime, time); gl.uniform1f(U.uAnimation, anim); gl.uniform1f(U.uInputVolume, ci); gl.uniform1f(U.uOutputVolume, co);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  /* ---------- быстрый старт (Александр 15.12: «подключается долго»):
     1) адреса ElevenLabs прогреваем заранее (preconnect);
     2) пропуск в разговор (conversation token) берём, пока человек читает итог, и обновляем раз в 4 минуты;
     3) микрофон, клиент и пропуск готовим параллельно, а не по очереди;
     4) если связь не встала за 12 секунд — сами пробуем ещё раз (WebRTC; WebSocket у Александра не открывался 15.12). ---------- */
  ['https://api.elevenlabs.io', 'https://livekit.rtc.elevenlabs.io'].forEach(function (h) {
    var l = document.createElement('link'); l.rel = 'preconnect'; l.href = h; l.crossOrigin = ''; document.head.appendChild(l);
  });
  var tok = null, tokAt = 0, tokP = null;
  function fetchToken() {
    if (tokP) return tokP;
    tokP = fetch('https://api.elevenlabs.io/v1/convai/conversation/token?agent_id=' + AGENT + '&source=js_sdk&version=1.42.1')
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { tokP = null; if (d && d.token) { tok = d.token; tokAt = Date.now(); } return tok; },
            function () { tokP = null; return null; });
    return tokP;
  }
  function takeToken() {   // свежий пропуск одноразовый: отдаём и сразу забываем
    var t = tok && Date.now() - tokAt < 4 * 60 * 1000 ? tok : null;
    tok = null; return t;
  }
  var warmT = null;
  function warm() { fetchToken(); clearInterval(warmT); warmT = setInterval(fetchToken, 4 * 60 * 1000); }

  /* ---------- загрузка клиента ElevenLabs ---------- */
  var libP = null;
  function loadLib() {
    if (window.ElevenLabsClient) return Promise.resolve(window.ElevenLabsClient);
    if (libP) return libP;
    libP = new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = LIB; s.async = true;
      s.onload = function () { window.ElevenLabsClient ? res(window.ElevenLabsClient) : rej(new Error('no_lib')); };
      s.onerror = function () { libP = null; rej(new Error('no_lib')); };
      document.head.appendChild(s);
    });
    return libP;
  }

  var MIC = '<svg viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0013 0M12 17.5V21"/></g></svg>';

  /* mount(after, opt): карточка-приглашение сразу после элемента after.
     opt.diag() — текст итога диагностики для Лолы; opt.onStart(), opt.onEnd({sec, id}), opt.onSkip(); opt.done — уже говорил */
  function mount(after, opt) {
    opt = opt || {};
    var card = document.createElement('div');
    card.className = 'lola';
    card.innerHTML = '<div class="lola-rim"><div class="lola-bowl"><canvas></canvas></div></div>' +
      '<div><div class="lola-tags"><span class="lola-tag free">🎁 Бесплатно</span><span class="lola-tag">⏱ 4 минуты</span></div>' +
        '<h3>Обсудите результаты с Лолой</h3><p>Разберёт ответы и поможет<br>подготовить вопрос эксперту.</p></div>' +
      '<div class="lola-row">' +
        '<button type="button" class="lola-go">' + MIC + '<span>Поговорить с Лолой</span></button>' +
        (opt.done ? '' : '<button type="button" class="lola-skip">Пропустить</button>') +
      '</div>';
    after.parentNode.insertBefore(card, after.nextSibling);
    orb(card.querySelector('canvas'), function () { return { state: null }; });
    loadLib().catch(function () {});   // пока человек читает итог — клиент уже грузится
    warm();
    var skip = card.querySelector('.lola-skip');
    if (skip) skip.addEventListener('click', function () { skip.remove(); if (opt.onSkip) opt.onSkip(); });
    card.querySelector('.lola-go').addEventListener('click', function () { talk(opt, card); });
    return card;
  }

  function talk(opt, card) {
    var ov = document.createElement('div');
    ov.className = 'lola-ov';
    ov.innerHTML = '<div class="lola-sheet" role="dialog" aria-modal="true" aria-label="Разговор с Лолой">' +
      '<div class="lola-head"><span class="lola-who"><span class="lola-ava"><img src="assets/lola-avatar.jpg" alt="" width="40" height="40" onerror="this.style.visibility=\'hidden\'"><i></i></span><span><b>Лола</b> · ИИ-консультант</span></span><span class="lola-t">00:00</span></div>' +
      '<div class="lola-rim lola-big"><div class="lola-bowl"><canvas></canvas></div></div>' +
      '<p class="lola-st wait" aria-live="polite">Подключаемся…</p>' +
      '<div class="lola-sub" data-clarity-mask="true"><span class="lola-hint">Разрешите доступ к микрофону, если браузер спросит.</span></div>' +
      '<div class="lola-ctrl"><button type="button" class="lola-mute" aria-label="Выключить микрофон">' + MIC + '</button>' +
      '<button type="button" class="lola-end">Завершить</button></div></div>';
    document.body.appendChild(ov);
    document.documentElement.style.overflow = 'hidden';
    var $ = function (s) { return ov.querySelector(s); };
    var conv = null, state = 'thinking', sec = 0, timer = null, muted = false, closed = false, convId = '';
    orb($('canvas'), function () {
      if (!conv) return { state: state };
      var o = { state: state };
      try { o.inV = muted ? 0 : conv.getInputVolume(); o.outV = conv.getOutputVolume(); } catch (e) {}
      return o;
    });
    function status(t, wait) { var s = $('.lola-st'); s.textContent = t; s.classList.toggle('wait', !!wait); }
    /* субтитры как караоке (Александр 15.12): кусок до 2 строк, слова подсвечиваются в темпе речи.
       В промпте у Лолы стоят ударения (U+0301) и подсказки произношения — на экран выводим обычное написание. */
    var chunks = [], wTimer = null, lastLola = '', curWords = null, wi = 0;
    function clean(t) {
      return String(t).replace(/[\u0300\u0301]/g, '')
        .replace(/\[[^\]]*\]|<[^>]*>/g, ' ')
        .replace(/И-И/g, 'ИИ').replace(/([Мм])одэл/g, '$1одел').replace(/([Кк])онешно/g, '$1онечно')
        .replace(/ИИ[\s-]+консультант/g, 'ИИ-консультант').replace(/([Бб]изнес)[\s-]+(модел)/g, '$1-$2')
        .replace(/[^0-9A-Za-zА-Яа-яЁё\s.,!?%:;()"«»—–…-]/g, ' ')
        .replace(/\s+([.,!?:;…])/g, '$1').replace(/\s+/g, ' ').trim();
    }
    var MAXC = 70;   // примерно 2 строки на телефоне
    function split(t) {
      var out = [], cur = '';
      (t.match(/[^.!?…]+[.!?…]*/g) || [t]).forEach(function (sn) {
        sn = sn.trim(); if (!sn) return;
        if (cur && (cur + ' ' + sn).length <= MAXC) { cur += ' ' + sn; return; }
        if (cur) out.push(cur);
        cur = '';
        if (sn.length <= MAXC) { cur = sn; return; }
        sn.split(' ').forEach(function (w) {   // длинное предложение — режем по словам, лучше после запятой
          if (cur && ((cur + ' ' + w).length > MAXC || (/[,;:—]$/.test(cur) && cur.length > MAXC * 0.6))) { out.push(cur); cur = w; }
          else cur = cur ? cur + ' ' + w : w;
        });
      });
      if (cur) out.push(cur);
      return out;
    }
    function showLine(t, who, lit) {
      var box = $('.lola-sub'); if (!box) return;
      var el = document.createElement('p'); el.className = 'lola-line' + (who === 'user' ? ' me' : '');
      if (who === 'user') el.textContent = t;
      else t.split(' ').forEach(function (w, k) {
        var sp = document.createElement('span'); sp.className = 'w' + (lit ? ' on' : ''); sp.textContent = w; el.appendChild(sp);
        if (k) el.insertBefore(document.createTextNode(' '), sp);
      });
      box.textContent = ''; box.appendChild(el);
      curWords = who === 'user' ? null : el.querySelectorAll('.w'); wi = 0;
    }
    function step() {
      wTimer = null;
      if (curWords && wi < curWords.length) {
        var w = curWords[wi++]; w.classList.add('on');
        var t = w.textContent;
        wTimer = setTimeout(step, 70 + t.length * 60 + (/[,;:—–]$/.test(t) ? 160 : /[.!?…]$/.test(t) ? 330 : 0));
        return;
      }
      if (chunks.length) { showLine(chunks.shift(), 'lola'); step(); }
    }
    function say(t, who) {
      t = clean(t); if (!t) return;
      if (who === 'user') { stopWords(); showLine(t, 'user'); return; }
      if (lastLola && t.indexOf(lastLola) === 0) {   // тот же ответ дописался — добавляем только новое
        var rest = t.slice(lastLola.length).trim(); lastLola = t;
        if (rest) { chunks = chunks.concat(split(rest)); if (!wTimer) step(); }
        return;
      }
      lastLola = t;
      stopWords(); chunks = split(t); curWords = null; step();
    }
    function stopWords() { chunks = []; if (wTimer) { clearTimeout(wTimer); wTimer = null; } }
    function close() {
      if (closed) return; closed = true;
      clearInterval(timer); stopWords();
      var c = conv; conv = null;
      if (c) { try { c.endSession(); } catch (e) {} }
      ov.remove(); document.documentElement.style.overflow = '';
      if (opt.onEnd) opt.onEnd({ sec: sec, id: convId });
    }
    function fail(kind) {
      clearInterval(timer); state = null; stopWords();
      var c = conv; conv = null; if (c) { try { c.endSession(); } catch (e) {} }
      status('Лола вас не слышит');
      var box = document.createElement('div'); box.className = 'lola-err';
      box.innerHTML = kind === 'mic'
        ? '<b>Нет доступа к микрофону.</b><ol><li>Нажмите на значок 🔒 слева от адреса сайта.</li><li>В строке «Микрофон» выберите «Разрешить».</li><li>Закройте это окно и нажмите «Поговорить с Лолой» ещё раз.</li></ol>' +
          (window.Telegram && Telegram.WebApp && Telegram.WebApp.initData ? '<p style="margin:6px 0 0">В Telegram микрофон может не работать: откройте страницу в браузере (⋮ → «Открыть в браузере»).</p>' : '')
        : 'Не получилось подключиться. Проверьте интернет и попробуйте ещё раз.';
      $('.lola-sub').replaceWith(box);
      $('.lola-mute').remove(); $('.lola-end').textContent = 'Закрыть';
    }
    $('.lola-end').addEventListener('click', close);
    $('.lola-mute').addEventListener('click', function () {
      muted = !muted; this.classList.toggle('on', muted);
      this.setAttribute('aria-label', muted ? 'Включить микрофон' : 'Выключить микрофон');
      try { if (conv) conv.setMicMuted(muted); } catch (e) {}
    });
    if (opt.onStart) opt.onStart();
    /* микрофон, клиент и пропуск — параллельно */
    var micP = navigator.mediaDevices && navigator.mediaDevices.getUserMedia
      ? navigator.mediaDevices.getUserMedia({ audio: true }).then(function (s) { s.getTracks().forEach(function (t) { t.stop(); }); }, function () { throw new Error('mic'); })
      : Promise.reject(new Error('mic'));
    var libP2 = loadLib(), tokP2 = takeToken() || fetchToken().then(function () { return takeToken(); });
    var tries = 0, cur = null;
    function start(L, token) {
      tries++;
      var tag = {};
      var cfg = {
        connectionType: 'webrtc',
        dynamicVariables: { name: 'гость', diagnostika: String((opt.diag && opt.diag()) || 'нет').slice(0, 7000) },
        onConnect: function (p) { convId = (p && p.conversationId) || ''; },
        onModeChange: function (p) {
          if (cur !== tag) return;
          state = p.mode === 'speaking' ? 'talking' : 'listening';
          status(p.mode === 'speaking' ? 'Лола говорит' : 'Слушаю вас');
          if (state === 'listening' && (chunks.length || (curWords && wi < curWords.length))) { var last = chunks.length ? chunks[chunks.length - 1] : null; stopWords(); if (last) showLine(last, 'lola', true); else if (curWords) [].forEach.call(curWords, function (x) { x.classList.add('on'); }); }   // Лола договорила — сразу её последний кусок (обычно вопрос)
        },
        onMessage: function (m) {
          if (cur !== tag) return;
          var me = (m.role || m.source) === 'user';
          if (m.message) say(m.message, me ? 'user' : 'lola');
        },
        onDisconnect: function () { if (!closed && cur === tag) { status('Разговор завершён'); state = null; clearInterval(timer); $('.lola-end').textContent = 'Дальше'; var mu = $('.lola-mute'); if (mu) mu.remove(); } },
        onError: function () {}
      };
      if (token) cfg.conversationToken = token; else cfg.agentId = AGENT;
      var done = false, sess = L.Conversation.startSession(cfg);
      var guard = new Promise(function (res, rej) {
        setTimeout(function () { if (!done) rej(new Error('slow')); }, 12000);
      });
      sess.then(function (c) { if (done) { try { c.endSession(); } catch (e) {} } }, function () {});
      return Promise.race([sess, guard]).then(function (c) { done = true; cur = tag; return c; }, function (e) {
        done = true;
        if (closed || tries >= 2) throw e;
        status('Ещё секунду…', true);
        return start(L, null);   // вторая попытка: без заготовленного пропуска
      });
    }
    Promise.all([micP, libP2, tokP2])
      .then(function (r) {
        if (closed) return;
        return start(r[1], r[2]).then(function (c) {
          if (closed) { try { c.endSession(); } catch (e) {} return; }
          conv = c;
          ov.querySelector('.lola-head i').classList.add('on');
          timer = setInterval(function () { sec++; $('.lola-t').textContent = String(sec / 60 | 0).padStart(2, '0') + ':' + String(sec % 60).padStart(2, '0'); }, 1000);
          fetchToken();   // на случай повторного разговора
        });
      })
      .catch(function (e) { if (!closed) fail(e && e.message === 'mic' ? 'mic' : 'net'); });
  }

  window.FBTLola = { mount: mount, orb: orb };
})();
