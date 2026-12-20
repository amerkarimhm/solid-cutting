
/* ---- الصوت: نغمة قصيرة داخل الصفحة (WebAudio) ---- */
(function(){
  var on = true, ctx = null;
  var b = document.getElementById('snd');
  if(!b) return;
  b.addEventListener('click', function(){ on = !on; b.style.opacity = on ? 1 : .4; b.title = on ? 'الصوت: مفتوح' : 'الصوت: مقفول'; });
  window.akBeep = function(freq, dur, type){
    if(!on) return;
    try{
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type || 'sine'; o.frequency.value = freq || 520;
      g.gain.setValueAtTime(0.0001, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.06, ctx.currentTime + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + (dur || 0.12));
      o.connect(g); g.connect(ctx.destination);
      o.start(); o.stop(ctx.currentTime + (dur || 0.12) + 0.02);
    }catch(e){}
  };
  window.akSoundOn = function(){ return on; };
})();

/* ===== AK-L2 — ورشة القطع الفراغي ===== */
(function(){
  'use strict';
  var $ = function(id){ return document.getElementById(id); };
  var EPS = 1e-9;

  /* ---------- vec3 ---------- */
  function V(x,y,z){ return {x:x,y:y,z:z}; }
  function add(a,b){ return V(a.x+b.x,a.y+b.y,a.z+b.z); }
  function sub(a,b){ return V(a.x-b.x,a.y-b.y,a.z-b.z); }
  function mul(a,s){ return V(a.x*s,a.y*s,a.z*s); }
  function dot(a,b){ return a.x*b.x+a.y*b.y+a.z*b.z; }
  function cross(a,b){ return V(a.y*b.z-a.z*b.y, a.z*b.x-a.x*b.z, a.x*b.y-a.y*b.x); }
  function len(a){ return Math.sqrt(dot(a,a)); }
  function norm(a){ var l=len(a)||1; return mul(a,1/l); }

  var S = { a:6, th:35, ph:45, d:1, yaw:-0.6, pitch:0.9 };

  /* ---------- cube & plane ---------- */
  function half(){ return S.a/2; }
  function planeNormal(){
    var t = S.th*Math.PI/180, p = S.ph*Math.PI/180;
    return V(Math.sin(t)*Math.cos(p), Math.sin(t)*Math.sin(p), Math.cos(t));
  }
  function cubeCorners(){
    var h = half(), out=[];
    for(var i=0;i<2;i++) for(var j=0;j<2;j++) for(var k=0;k<2;k++)
      out.push(V(i?h:-h, j?h:-h, k?h:-h));
    return out;
  }
  var EDGES = [[0,1],[0,2],[0,4],[1,3],[1,5],[2,3],[2,6],[3,7],[4,5],[4,6],[5,7],[6,7]];

  function cubeFaces(){
    var h = half();
    return [
      [V(h,-h,-h),V(h,h,-h),V(h,h,h),V(h,-h,h)],
      [V(-h,-h,-h),V(-h,-h,h),V(-h,h,h),V(-h,h,-h)],
      [V(-h,h,-h),V(h,h,-h),V(h,h,h),V(-h,h,h)],
      [V(-h,-h,-h),V(-h,-h,h),V(h,-h,h),V(h,-h,-h)],
      [V(-h,-h,h),V(h,-h,h),V(h,h,h),V(-h,h,h)],
      [V(-h,-h,-h),V(h,-h,-h),V(h,h,-h),V(-h,h,-h)]
    ];
  }

  function clipPoly(poly, n, d){
    /* keep n·p - d <= 0 */
    var out=[];
    for(var i=0;i<poly.length;i++){
      var p = poly[i], q = poly[(i+1)%poly.length];
      var fp = dot(n,p)-d, fq = dot(n,q)-d;
      if(fp <= 1e-12) out.push(p);
      if((fp < -1e-12 && fq > 1e-12) || (fp > 1e-12 && fq < -1e-12)){
        var t = fp/(fp-fq);
        out.push(add(p, mul(sub(q,p), t)));
      }
    }
    return out;
  }

  function section(n, d){
    var cs = cubeCorners(), pts = [];
    for(var i=0;i<EDGES.length;i++){
      var p = cs[EDGES[i][0]], q = cs[EDGES[i][1]];
      var fp = dot(n,p)-d, fq = dot(n,q)-d;
      if(Math.abs(fp) < 1e-12){ pts.push(p); }
      if((fp < -1e-12 && fq > 1e-12) || (fp > 1e-12 && fq < -1e-12)){
        var t = fp/(fp-fq);
        pts.push(add(p, mul(sub(q,p), t)));
      }
    }
    /* dedupe */
    var uniq=[];
    for(var a=0;a<pts.length;a++){
      var dup=false;
      for(var b=0;b<uniq.length;b++) if(len(sub(pts[a],uniq[b]))<1e-7){ dup=true; break; }
      if(!dup) uniq.push(pts[a]);
    }
    if(uniq.length<3) return {pts:[], area:0, per:0, sides:0};
    /* order around centroid */
    var c = V(0,0,0);
    uniq.forEach(function(p){ c = add(c,p); });
    c = mul(c, 1/uniq.length);
    var u = norm(sub(uniq[0], c));
    var w = cross(n, u);
    uniq.sort(function(p,q){
      var dp = sub(p,c), dq = sub(q,c);
      return Math.atan2(dot(dp,w), dot(dp,u)) - Math.atan2(dot(dq,w), dot(dq,u));
    });
    var per=0;
    for(var k=0;k<uniq.length;k++){
      var p1 = uniq[k], p2 = uniq[(k+1)%uniq.length];
      per += len(sub(p2,p1));
    }
    /* area via vector sum (works for any planar polygon) */
    var acc = V(0,0,0);
    for(var m=0;m<uniq.length;m++){
      var a1 = uniq[m], a2 = uniq[(m+1)%uniq.length];
      acc = add(acc, cross(a1,a2));
    }
    var area = len(acc)/2;
    return {pts:uniq, area:area, per:per, sides:uniq.length, center:c};
  }

  function pieceVolume(n, d){
    var cs = cubeCorners();
    var all = cs.every(function(p){ return dot(n,p)-d <= 1e-12; });
    if(all) return S.a*S.a*S.a;
    var verts = cs.filter(function(p){ return dot(n,p)-d <= 1e-12; });
    var sec = section(n,d);
    sec.pts.forEach(function(p){ verts.push(p); });
    if(verts.length < 4) return 0;
    var P0 = V(0,0,0);
    verts.forEach(function(p){ P0 = add(P0,p); });
    P0 = mul(P0, 1/verts.length);
    var faces = [];
    cubeFaces().forEach(function(f){
      var cl = clipPoly(f, n, d);
      if(cl.length >= 3) faces.push(cl);
    });
    if(sec.pts.length >= 3) faces.push(sec.pts);
    var vol = 0;
    faces.forEach(function(f){
      for(var i=1;i<f.length-1;i++){
        var A = sub(f[0],P0), B = sub(f[i],P0), C = sub(f[i+1],P0);
        vol += Math.abs(dot(A, cross(B,C)))/6;
      }
    });
    return vol;
  }

  /* ---------- projection ---------- */
  function project(p, w, h, scale, ox, oy){
    ox = (ox===undefined) ? w/2 : ox; oy = (oy===undefined) ? h/2 : oy;
    var cy = Math.cos(S.yaw), sy = Math.sin(S.yaw);
    var x1 = p.x*cy - p.y*sy;
    var y1 = p.x*sy + p.y*cy;
    var cp = Math.cos(S.pitch), sp = Math.sin(S.pitch);
    var X = x1;
    var Y = -p.z*cp + y1*sp;
    return { x: ox + X*scale, y: oy + Y*scale, depth: y1*cp + p.z*sp };
  }

  var cv = $('cv1'), cx = cv.getContext('2d');
  var LOGW = 920, LOGH = 520;
  function fit1(){
    var dpr = window.devicePixelRatio||1, w = cv.clientWidth||920;
    var h = Math.round(w*LOGH/LOGW);
    cv.width = Math.round(w*dpr); cv.height = Math.round(h*dpr); cv.style.height = h+'px';
    cx.setTransform(dpr*w/LOGW,0,0,dpr*w/LOGW,0,0);
    draw1();
  }

  function draw1(){
    var w = LOGW, h = LOGH;
    cx.direction='ltr'; cx.clearRect(0,0,w,h);
    cx.fillStyle = '#fffdf8'; cx.fillRect(0,0,w,h);
    var scale = Math.min(w,h) / (S.a*2.1);
    var n = planeNormal(), d = S.d;
    var sec = section(n,d);

    /* cut-off piece faces (tinted) */
    if(sec.pts.length >= 3){
      cubeFaces().forEach(function(f){
        var cl = clipPoly(f, n, d);
        if(cl.length < 3) return;
        cx.beginPath();
        cl.forEach(function(p,i){ var q = project(p,w,h,scale); i? cx.lineTo(q.x,q.y) : cx.moveTo(q.x,q.y); });
        cx.closePath();
        cx.fillStyle = 'rgba(201,162,39,.13)'; cx.fill();
        cx.strokeStyle = 'rgba(201,162,39,.35)'; cx.lineWidth = 1; cx.stroke();
      });
    }

    /* cube edges */
    var cs = cubeCorners();
    cx.lineWidth = 2; cx.strokeStyle = '#cbbfa8';
    EDGES.forEach(function(e){
      var p = project(cs[e[0]],w,h,scale), q = project(cs[e[1]],w,h,scale);
      cx.beginPath(); cx.moveTo(p.x,p.y); cx.lineTo(q.x,q.y); cx.stroke();
    });

    /* section */
    if(sec.pts.length >= 3){
      cx.beginPath();
      sec.pts.forEach(function(p,i){ var q = project(p,w,h,scale); i? cx.lineTo(q.x,q.y) : cx.moveTo(q.x,q.y); });
      cx.closePath();
      cx.fillStyle = 'rgba(138,90,43,.42)'; cx.fill();
      cx.strokeStyle = '#8a5a2b'; cx.lineWidth = 2.5; cx.stroke();
      sec.pts.forEach(function(p){
        var q = project(p,w,h,scale);
        cx.beginPath(); cx.arc(q.x,q.y,4.5,0,Math.PI*2);
        cx.fillStyle = '#fff'; cx.fill(); cx.strokeStyle='#8a5a2b'; cx.lineWidth=2; cx.stroke();
      });
    } else {
      cx.textAlign='center'; cx.fillStyle='#a8441f'; cx.font='700 17px "Segoe UI",Tahoma,sans-serif';
      cx.fillText('السكين بره المكعب — مفيش مقطع', w/2, 40);
    }

    /* axis hint */
    cx.textAlign='left'; cx.font='600 12.5px "Segoe UI",Tahoma,sans-serif'; cx.fillStyle='#a89c88';
    cx.fillText('x →', 16, h-16); cx.fillText('z ↑', 16, h-34);
  }

  /* ---------- numbers ---------- */
  function f2(x){ return (Math.round(x*100)/100).toFixed(2).replace(/\.00$/,''); }
  function refresh(){
    var n = planeNormal(), sec = section(n,S.d);
    var vol = pieceVolume(n,S.d);
    var ang = 90 - S.th; /* angle between plane and horizontal base */
    $('r_sides').textContent = sec.sides || 0;
    $('r_area').innerHTML = f2(sec.area) + ' <small>سم²</small>';
    $('r_per').innerHTML = f2(sec.per) + ' <small>سم</small>';
    $('r_vol').innerHTML = f2(vol) + ' <small>سم³</small>';
    $('r_ang').innerHTML = f2(Math.abs(ang)) + ' <small>°</small>';
    $('live_plane').textContent = 'المستوى: ' + f2(n.x) + 'x + ' + f2(n.y) + 'y + ' + f2(n.z) + 'z = ' + f2(S.d)
      + '\nحجم المكعب = ' + f2(S.a*S.a*S.a) + ' سم³   |   مساحة وجه = ' + f2(S.a*S.a) + ' سم²';
    draw1();
    renderChallenge();
  }

  /* ---------- validation ---------- */
  function err(id,msg){ var e=$(id); if(!msg){ e.className='err'; e.textContent=''; } else { e.className='err show'; e.textContent=msg; } }

  function bindNum(rngId, numId, key, min, max, msg){
    var r = $(rngId), num = $(numId);
    function apply(raw){
      var v = Number(raw);
      if(raw==='' || !isFinite(v)){ err('err1', msg); return false; }
      if(v<min || v>max){ err('err1', msg); return false; }
      err('err1','');
      S[key] = v; r.value = v; num.value = v; refresh(); return true;
    }
    r.addEventListener('input', function(){ apply(this.value); });
    num.addEventListener('change', function(){ if(!apply(this.value)) this.value = S[key]; });
    return apply;
  }
  bindNum('a_rng','a_num','a',2,10,'طول ضلع المكعب لازم يكون بين ٢ و ١٠ سم.');
  bindNum('th_rng','th_num','th',0,90,'ميل السكين لازم يكون بين ٠ و ٩٠ درجة.');
  bindNum('ph_rng','ph_num','ph',0,360,'دوران السكين لازم يكون بين ٠ و ٣٦٠ درجة.');
  bindNum('d_rng','d_num','d',-20,20,'بُعد السكين لازم يكون بين −٢٠ و ٢٠ سم.');

  /* orbit */
  var drag = null;
  cv.addEventListener('pointerdown', function(e){ drag = {x:e.clientX, y:e.clientY, yaw:S.yaw, pitch:S.pitch}; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', function(e){
    if(!drag) return;
    S.yaw = drag.yaw + (e.clientX-drag.x)*0.01;
    S.pitch = Math.max(0.15, Math.min(1.45, drag.pitch + (e.clientY-drag.y)*0.008));
    draw1();
  });
  cv.addEventListener('pointerup', function(){ drag=null; });

  /* ---------- station 2: vectors ---------- */
  var cv2 = $('cv2'), cx2 = cv2.getContext('2d');
  function fit2(){
    var dpr = window.devicePixelRatio||1, w = cv2.clientWidth||920;
    var h = Math.round(w*460/920);
    cv2.width = Math.round(w*dpr); cv2.height = Math.round(h*dpr); cv2.style.height = h+'px';
    cx2.setTransform(dpr*w/920,0,0,dpr*w/920,0,0);
    draw2();
  }
  function readVec(px,py,pz){
    var out = [];
    [px,py,pz].forEach(function(id){
      var v = Number($(id).value);
      if($(id).value==='' || !isFinite(v)){ out.push(NaN); return; }
      if(Math.abs(v)>50){ out.push(NaN); return; }
      out.push(v);
    });
    return out;
  }
  function draw2(){
    var w=920,h=460;
    cx2.direction='ltr'; cx2.clearRect(0,0,w,h); cx2.fillStyle='#fffdf8'; cx2.fillRect(0,0,w,h);
    var scale = Math.min(w,h)/8;
    function P(p){ return project(p,w,h,scale, w*0.42, h*0.60); }
    var o = P(V(0,0,0));
    /* axes */
    [[V(8,0,0),'x'],[V(0,8,0),'y'],[V(0,0,8),'z']].forEach(function(ax){
      var q = P(ax[0]);
      cx2.beginPath(); cx2.moveTo(o.x,o.y); cx2.lineTo(q.x,q.y);
      cx2.strokeStyle='#e3d9c8'; cx2.lineWidth=1.5; cx2.stroke();
      cx2.fillStyle='#b6ab98'; cx2.font='600 12px "Segoe UI",Tahoma,sans-serif'; cx2.textAlign='center';
      cx2.fillText(ax[1], q.x, q.y-6);
    });
    var uv = readVec('ux','uy','uz'), vv = readVec('vx','vy','vz');
    var ok = uv.every(isFinite) && vv.every(isFinite);
    if(ok){
      var u = V(uv[0],uv[1],uv[2]), v = V(vv[0],vv[1],vv[2]);
      [[u,'#8a5a2b','u'],[v,'#c9a227','v']].forEach(function(item){
        var q = P(item[0]);
        cx2.beginPath(); cx2.moveTo(o.x,o.y); cx2.lineTo(q.x,q.y);
        cx2.strokeStyle=item[1]; cx2.lineWidth=3; cx2.stroke();
        cx2.beginPath(); cx2.arc(q.x,q.y,5,0,Math.PI*2); cx2.fillStyle=item[1]; cx2.fill();
        cx2.fillStyle=item[1]; cx2.font='800 14px "Segoe UI",Tahoma,sans-serif';
        cx2.fillText(item[2], q.x+10, q.y-8);
      });
      /* parallelogram */
      var s = add(u,v);
      cx2.beginPath();
      [o, P(u), P(s), P(v)].forEach(function(q,i){ i? cx2.lineTo(q.x,q.y) : cx2.moveTo(q.x,q.y); });
      cx2.closePath(); cx2.fillStyle='rgba(138,90,43,.10)'; cx2.fill();
      cx2.setLineDash([5,5]); cx2.strokeStyle='rgba(138,90,43,.4)'; cx2.lineWidth=1.2; cx2.stroke(); cx2.setLineDash([]);
    }
  }
  function updateVectors(){
    var uv = readVec('ux','uy','uz'), vv = readVec('vx','vy','vz');
    if(!uv.every(isFinite) || !vv.every(isFinite)){
      err('err2','كل مركبة لازم تكون رقم بين −٥٠ و ٥٠. الخانة الفاضية أو الرقم الكبير مش مقبول.');
      draw2(); return;
    }
    err('err2','');
    var u = V(uv[0],uv[1],uv[2]), v = V(vv[0],vv[1],vv[2]);
    var dt = dot(u,v), cr = cross(u,v), lu = len(u), lv = len(v);
    var ang = (lu<1e-9||lv<1e-9) ? NaN : Math.acos(Math.max(-1,Math.min(1,dt/(lu*lv))))*180/Math.PI;
    $('v_dot').textContent = f2(dt);
    $('v_cross').textContent = f2(len(cr));
    $('v_ang').innerHTML = isFinite(ang) ? f2(ang)+' <small>°</small>' : '— <small>متجه صفري</small>';
    $('v_area').innerHTML = f2(len(cr))+' <small>وحدة²</small>';
    $('v_proj').innerHTML = lv<1e-9 ? '—' : f2(dt/lv)+' <small>وحدة</small>';
    draw2();
  }
  ['ux','uy','uz','vx','vy','vz'].forEach(function(id){ $(id).addEventListener('input', updateVectors); });

  /* ---------- challenge ---------- */
  var CH = [
    {t:'خلّي المقطع سداسي الأضلاع (٦ أضلاع).', test:function(s){ return s.sides===6; }},
    {t:'خلّي المقطع مثلث (٣ أضلاع).', test:function(s){ return s.sides===3; }},
    {t:'خلّي المقطع مربع بمساحة تساوي مساحة وجه المكعب.', test:function(s){ return s.sides===4 && Math.abs(s.area - S.a*S.a) < 0.01*S.a*S.a; }},
    {t:'خلّي حجم الجزء المقطوع يساوي نص حجم المكعب.', test:function(s){ return Math.abs(pieceVolume(planeNormal(),S.d) - S.a*S.a*S.a/2) < 0.02*S.a*S.a*S.a; }}
  ];
  var chIdx = 0;
  function renderChallenge(){
    var sec = section(planeNormal(), S.d);
    $('ch_text').textContent = CH[chIdx].t;
    $('ch_now').textContent = 'المقطع دلوقتي: ' + (sec.sides||0) + ' أضلاع · مساحة ' + f2(sec.area) + ' سم² · حجم ' + f2(pieceVolume(planeNormal(),S.d)) + ' سم³';
    var p = $('ch_panel');
    if(p) p.innerHTML = '<div style="font-size:13px;color:#6f6759;margin-bottom:8px">المهمة بتتحقق على حالة السكين الحالية. عدّل الميل والدوران والبُعد من تبويب «سكين القطع».</div>'
      + '<div class="formula">مساحة الوجه = a² = ' + f2(S.a*S.a) + ' سم²\nحجم المكعب = a³ = ' + f2(S.a*S.a*S.a) + ' سم³</div>';
  }
  $('ch_check').addEventListener('click', function(){
    var sec = section(planeNormal(), S.d);
    if(CH[chIdx].test(sec)){
      err('err3',''); $('ch_ok').style.display='block';
      if(window.akBeep){ window.akBeep(660,.1); setTimeout(function(){ window.akBeep(880,.16); },120); }
    } else {
      $('ch_ok').style.display='none';
      err('err3','المهمة لسه مش متحققة: المقطع الحالي ' + (sec.sides||0) + ' أضلاع بمساحة ' + f2(sec.area) + ' سم².');
    }
  });
  $('ch_new').addEventListener('click', function(){
    chIdx = Math.floor(Math.random()*CH.length);
    $('ch_ok').style.display='none'; err('err3','');
    renderChallenge();
    if(window.akBeep) window.akBeep(480,.08,'square');
  });

  /* tabs */
  Array.prototype.forEach.call(document.querySelectorAll('.tab'), function(t){
    t.addEventListener('click', function(){
      var i = t.dataset.st;
      Array.prototype.forEach.call(document.querySelectorAll('.tab'), function(x){ x.setAttribute('aria-selected', String(x===t)); });
      Array.prototype.forEach.call(document.querySelectorAll('.station'), function(s){ s.hidden = (s.dataset.st !== i); });
      if(i==='0') fit1();
      if(i==='1'){ fit2(); updateVectors(); }
      if(i==='2') renderChallenge();
    });
  });
  window.addEventListener('resize', function(){ fit1(); fit2(); });

  /* init */
  fit1(); fit2(); refresh(); updateVectors(); renderChallenge();
  window.__geom = { S:S, section:function(){ return section(planeNormal(), S.d); }, volume:function(){ return pieceVolume(planeNormal(), S.d); } };
})();


/* رابط مباشر لتبويب: ?tab=0..3 */
(function(){
  try{
    var m = /[?&]tab=(\d)/.exec(location.search);
    if(!m) return;
    var t = document.querySelector('.tab[data-st="'+m[1]+'"]');
    if(t) setTimeout(function(){ t.click(); }, 80);
  }catch(e){}
})();
