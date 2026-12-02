/* 摄像头对战：镜像实时画面 + MediaPipe 双手跟踪 + 橙圈碰靶 + 电脑对手 */
(function(){
  "use strict";
  var core = window.PengShuCore;
  if(!core) return;

  var video = document.getElementById("camVideo");
  var overlay = document.getElementById("camOverlay");
  var opp = { C: document.getElementById("opp-C"), D: document.getElementById("opp-D") };
  var oppHand = { C: document.getElementById("oppHand-C"), D: document.getElementById("oppHand-D") };
  var ring = { C: document.getElementById("ring-C"), D: document.getElementById("ring-D") };
  var badges = { A: document.getElementById("badge-A"), B: document.getElementById("badge-B") };
  var score = { A: document.getElementById("score-A"), B: document.getElementById("score-B"),
                C: document.getElementById("score-C"), D: document.getElementById("score-D") };
  var movelog = document.getElementById("movelog");
  var camMsg = document.getElementById("camMsg");
  var guide = document.getElementById("camGuide");
  var btnStart = document.getElementById("camStart");
  var btnSwap = document.getElementById("camSwap");
  var btnExit = document.getElementById("camExit");
  var lcdHot = document.getElementById("lcd-hotseat");
  var lcdCam = document.getElementById("lcd-camera");
  var modeHot = document.getElementById("modeHotseat");
  var modeCam = document.getElementById("modeCamera");
  var camControls = document.getElementById("camControls");

  var TIPS = [4,8,12,16,20];
  var PALM_IDS = [0,5,9,13,17];
  var DWELL = 200;

  var swap = false;
  var started = false, starting = false;
  var startSeq = 0;
  var landmarker = null, raf = 0, stream = null;
  var dwell = { C: 0, D: 0 }, locked = { C: false, D: false };
  var lockHand = { C: null, D: null };
  var aiTimer = 0, reachTimer = 0;
  var chase = null;
  var tags = { C: document.getElementById("tag-C"), D: document.getElementById("tag-D") };
  var svgCache = { C: null, D: null };
  var valCache = { A: null, B: null, C: null, D: null };
  var handPos = { A: null, B: null };
  var seen = { A: false, B: false };
  var logKey = null;

  function mapHand(label){
    var left = (label === "Left");
    if(swap) left = !left;
    return left ? "A" : "B";
  }
  function palm(lm){
    var x=0,y=0;
    PALM_IDS.forEach(function(i){x+=lm[i].x;y+=lm[i].y;});
    return {x:x/PALM_IDS.length, y:y/PALM_IDS.length};
  }
  function toScreen(lm, rect){ return { x:(1-lm.x)*rect.width, y:lm.y*rect.height }; }

  /* 卡通手形随点数变（中国手势 1-10） */
  var GESTURE = {
    1:{i:1}, 2:{i:1,m:1}, 3:{i:1,m:1,r:1}, 4:{i:1,m:1,r:1,p:1},
    5:{t:1,i:1,m:1,r:1,p:1}, 6:{t:2,p:1}, 7:{t:1,i:1,m:1,pinch:1},
    8:{t:2,i:1}, 9:{i:2}, 10:{fist:1}
  };
  var FINGERS = [
    {k:"i", cx:34, w:12, tip:14, rot:-8},
    {k:"m", cx:45, w:12, tip:10, rot:-2},
    {k:"r", cx:56, w:12, tip:14, rot:5},
    {k:"p", cx:65, w:10, tip:24, rot:14}
  ];
  function limb(cx, w, tip, rot, base){
    var r=w/2, x0=cx-r, x1=cx+r, yT=tip+r;
    return '<path d="M'+x0+','+base+' L'+x0+','+yT+' Q'+x0+','+tip+' '+cx+','+tip+' Q'+x1+','+tip+' '+x1+','+yT+' L'+x1+','+base+'" transform="rotate('+rot+' '+cx+' 50)"/>';
  }
  function hook(){
    var d='M34,50 L34,26 Q34,16 43,16 Q51,16 51,24 L51,28';
    return '<path d="'+d+'" fill="none" stroke="#2a2622" stroke-width="15" stroke-linecap="round"/>'+
           '<path d="'+d+'" fill="none" stroke="#f6efdd" stroke-width="10" stroke-linecap="round"/>';
  }
  function thumb(state, g){
    if(state===1){ var rot=g.pinch?18:-48, len=g.pinch?30:28; return limb(30,12,58-len,rot,62); }
    if(state===2) return limb(30,12,30,-65,62);
    return '';
  }
  function handSVG(v, mirror){
    var g = GESTURE[v] || {};
    var palm = 'M28,50 Q28,46 32,46 L66,46 Q70,46 70,50 L68,66 Q66,78 54,78 L42,78 Q30,78 28,66 Z';
    var s = '<svg viewBox="10 4 76 84" fill="#f6efdd" stroke="#2a2622" stroke-width="2.5" stroke-linejoin="round">';
    if(mirror) s += '<g transform="translate(96 0) scale(-1 1)">';
    FINGERS.forEach(function(f){ if((g[f.k]||0)===2) s += hook(); });
    s += '<path d="'+palm+'"/>';
    if(!g.fist) s += thumb(g.t||0, g);
    FINGERS.forEach(function(f){
      var st = g[f.k]||0;
      if(g.pinch && f.k==="i") s += limb(f.cx, f.w, f.tip, 10, 54);
      else if(st===1) s += limb(f.cx, f.w, f.tip, f.rot, 54);
      else if(st!==2) s += limb(f.cx, f.w, 44, f.rot, 54);
    });
    s += '<path d="'+palm+'" stroke="none"/>';
    s += '<rect x="36" y="77" width="24" height="9" rx="4.5" fill="#e8862a"/>';
    if(g.fist) s += '<rect x="32" y="58" width="30" height="10" rx="5" transform="rotate(-8 47 63)"/>';
    if(mirror) s += '</g>';
    s += '</svg>';
    return s;
  }

  function setMsg(t){ camMsg.textContent = t; }

  function flash(el, cls){
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
    el.addEventListener("animationend", function(){ el.classList.remove(cls); }, { once: true });
  }
  function tapEl(h){ flash(h === "A" || h === "B" ? badges[h] : ring[h], "tapped"); }

  function refreshHud(wait){
    ["C","D"].forEach(function(h){
      var v = core.state.hands[h], folded = (v===10);
      var rv = ring[h].querySelector(".ring-val");
      rv.textContent = v;
      var changed = valCache[h]!==null && valCache[h]!==v;
      if(changed) flash(rv, "pop");
      valCache[h]=v;
      opp[h].classList.toggle("folded", folded);
      if(svgCache[h]!==v){ oppHand[h].innerHTML = handSVG(v, h==="D"); svgCache[h]=v; }
      var tb = tags[h].querySelector("b");
      tb.textContent = v;
      if(changed) flash(tb, "pop");
    });
    ["A","B","C","D"].forEach(function(h){
      var v = core.state.hands[h], folded = (v===10);
      score[h].querySelector("b").textContent = folded ? "收起" : v;
      score[h].classList.toggle("folded", folded);
    });
    ["A","B"].forEach(function(h){
      var v = core.state.hands[h];
      var bb = badges[h].querySelector("b");
      bb.textContent = (v===10?"收起":v);
      if(valCache[h]!==null && valCache[h]!==v) flash(bb, "pop");
      valCache[h]=v;
      badges[h].querySelector("i").textContent = h;
    });
    var key = core.state.log.join("|");
    if(key!==logKey){
      logKey = key;
      movelog.innerHTML = core.state.log.map(function(t){return "<li></li>";}).join("");
      var lis = movelog.children;
      core.state.log.forEach(function(t,idx){ lis[idx].textContent = t; });
    }
    if(core.state.winner!==null){
      setMsg(core.NAMES[core.state.winner]+" 获胜！点「重新开始」再来一局。");
    }else if(wait){
      setMsg(core.state.turn===1 ? "有一只手不在画面里，电脑等它回来再走。" : "有一只手不在画面里，等它回来再碰。");
    }else if(core.state.turn===1){
      setMsg(chase ? "电脑正伸手碰你的 "+chase.t+" 手…" : "电脑思考中…");
    }else{
      setMsg("你的回合：任意指尖或掌心移进橙圈，停 0.2 秒。");
    }
  }

  function missing(){
    return !core.live(0).every(function(h){ return seen[h]; });
  }

  function aiMove(){
    aiTimer=0;
    if(core.state.winner!==null || core.state.turn!==1) return;
    var ai = core.live(1), me = core.live(0);
    if(!ai.length || !me.length) return;
    if(missing()){ aiTimer=setTimeout(aiMove, 250); return; }
    var best=null, bestScore=-1;
    ai.forEach(function(a){
      me.forEach(function(t){
        var tot = core.state.hands[a]+core.state.hands[t];
        var res = tot>10?tot-10:tot;
        var score = (tot===10)?1000:res;
        if(score>bestScore){bestScore=score;best=[a,t];}
      });
    });
    if(best) reach(best[0], best[1]);
  }

  /* 探手每帧追着目标手走，真碰上才结算；一直碰空就收回去再找机会 */
  function reach(a, t){
    var el = oppHand[a];
    var orect = overlay.getBoundingClientRect();
    var hr = el.getBoundingClientRect();
    var fx = (hr.left + hr.right) / 2 - orect.left, fy = (hr.top + hr.bottom) / 2 - orect.top;
    var pr = opp[a].getBoundingClientRect();
    var to0 = handPos[t];
    chase = { a:a, t:t, t0:performance.now(), last:performance.now(),
              fx:fx, fy:fy, x:fx, y:fy, rot:0, sc:1,
              side: to0 && to0.x > orect.width/2 ? -64 : 64,
              bx:fx-(pr.left-orect.left), by:fy-(pr.top-orect.top) };
    opp[a].classList.add("reaching");
    el.style.transition = "none";
    tags[a].style.transform = "translate("+(fx-chase.bx)+"px,"+(fy-44-chase.by)+"px)";
  }
  function chaseStep(now, orect){
    var c = chase, el = oppHand[c.a];
    if(core.state.winner!==null || core.state.turn!==1 || missing() || !handPos[c.t]){
      var a0 = c.a;
      endChase(); home(a0); aiTimer=setTimeout(aiMove, 250); return;
    }
    var to = handPos[c.t];
    var tx = to.x + c.side, ty = to.y - 40;
    var dt = Math.min(now - c.last, 100); c.last = now;
    var k = 1 - Math.exp(-dt/110);
    c.x += (tx-c.x)*k; c.y += (ty-c.y)*k;
    c.rot += (180-c.rot)*k; c.sc += (1.06-c.sc)*k;
    el.style.transform = "translate("+(c.x-c.fx)+"px,"+(c.y-c.fy)+"px) rotate("+c.rot+"deg) scale("+c.sc+")";
    tags[c.a].style.transform = "translate("+(c.x-c.bx)+"px,"+(c.y-44-c.by)+"px)";
    var elapsed = now - c.t0;
    var dist = Math.hypot(tx-c.x, ty-c.y);
    if(elapsed>=460 && dist<=20){
      var a=c.a, t=c.t;
      endChase();
      core.bump(a, t, false);
      refreshHud(false);
      tapEl(t);
      home(a);
    }else if(elapsed>2400){
      var a2=c.a;
      endChase(); home(a2); aiTimer=setTimeout(aiMove, 250);
    }
  }
  function endChase(){
    oppHand[chase.a].style.transition = "";
    chase = null;
  }
  function home(a){
    oppHand[a].style.transform = "";
    tags[a].style.transform = "";
    clearTimeout(reachTimer);
    reachTimer = setTimeout(function(){ reachTimer=0; opp[a].classList.remove("reaching"); }, 460);
  }
  /* 轮到电脑且没有待办任务时挂上出招timer：续局/悔棋回到电脑回合也接得上 */
  function ensureAi(){
    if(core.state.winner===null && core.state.turn===1 && !aiTimer && !reachTimer && !chase){
      aiTimer=setTimeout(aiMove, 900);
    }
  }

  function touch(hand, pad, inside, hitHand){
    core.bump(hand, pad, true);
    tapEl(pad);
    locked[pad]=true; lockHand[pad]=hand; dwell[pad]=0;
    /* 同帧被同时碰到的其它圈也算已出招，须离圈再伸 */
    ["C","D"].forEach(function(h){
      if(h!==pad && inside[h] && hitHand[h]){ locked[h]=true; lockHand[h]=hitHand[h]; dwell[h]=0; }
    });
    clearTimeout(aiTimer);
    aiTimer=setTimeout(aiMove, 900);
  }

  function process(res){
    var rect = video.getBoundingClientRect();
    var orect = overlay.getBoundingClientRect();
    badges.A.style.display="none"; badges.B.style.display="none";
    var now = performance.now();

    var hands = [];
    (res.landmarks||[]).forEach(function(lm, i){
      var label = (res.handednesses && res.handednesses[i] && res.handednesses[i][0]) ? res.handednesses[i][0].categoryName : "Right";
      var h = mapHand(label);
      var p = palm(lm);
      var pts = TIPS.map(function(t){return toScreen(lm[t], rect);});
      pts.push(toScreen(p, rect));
      hands.push({h:h, pts:pts});
      var sp = toScreen(p, rect);
      handPos[h] = sp;
      var badge = badges[h];
      badge.style.display="flex";
      /* 手伸到画面边缘时名牌收进画面，保证点数始终看得见 */
      var bw = badge.offsetWidth, bh = badge.offsetHeight;
      var bx = Math.min(Math.max(sp.x, bw/2+4), orect.width-bw/2-4);
      var by = sp.y-14;
      if(by-bh < 4) by = bh+4;
      /* 名牌压住圈上点数时挪到圈下方，够角时两者都看得见 */
      var pushed = false;
      ["C","D"].forEach(function(rh){
        var rr = ring[rh].getBoundingClientRect();
        var cx=(rr.left+rr.right)/2-orect.left, cy=(rr.top+rr.bottom)/2-orect.top;
        if(Math.abs(bx-cx)<bw/2+12 && by>cy-12 && by-bh<cy+12){
          by = Math.min(rr.bottom-orect.top+bh+6, orect.height-4);
          pushed = true;
        }
      });
      badge.classList.toggle("below", pushed);
      badge.style.left = bx+"px"; badge.style.top = by+"px";
    });

    var detected = {};
    hands.forEach(function(o){ detected[o.h]=true; });
    seen = detected;
    guide.hidden = !started || hands.length>=2 || core.state.winner!==null;
    var required = core.live(0);
    var wait = started && core.state.winner===null &&
               !required.every(function(h){return detected[h];});

    /* presence 每帧都测：锁只能由手真正离圈解除，电脑回合停留不算离圈 */
    var inside = { C: false, D: false }, hitHand = { C: null, D: null };
    ["C","D"].forEach(function(padH){
      if(core.state.hands[padH]===10) return;
      var r = ring[padH].getBoundingClientRect();
      var cx=(r.left+r.right)/2-orect.left, cy=(r.top+r.bottom)/2-orect.top, rad=r.width/2;
      hands.forEach(function(o){
        o.pts.forEach(function(pt){
          var dx=pt.x-cx, dy=pt.y-cy;
          if(dx*dx+dy*dy <= rad*rad){
            inside[padH]=true;
            if(!hitHand[padH] && core.state.hands[o.h]!==10) hitHand[padH]=o.h;
          }
        });
      });
    });
    ["C","D"].forEach(function(padH){
      if(core.state.hands[padH]===10){ dwell[padH]=0; locked[padH]=false; lockHand[padH]=null; return; }
      /* 解锁必须亲眼看到出招那只手在圈外；跟踪看丢了不算离圈 */
      if(locked[padH]){
        var lh = lockHand[padH];
        if(detected[lh] && !inside[padH]){ locked[padH]=false; lockHand[padH]=null; dwell[padH]=0; }
        else { dwell[padH]=0; return; }
      }
      if(!inside[padH]){ dwell[padH]=0; return; }
      var can = started && core.state.winner===null && core.state.turn===0 && !wait;
      if(!can || !hitHand[padH]){ dwell[padH]=0; return; }
      if(!dwell[padH]) dwell[padH]=now;
      else if(now-dwell[padH]>DWELL){ touch(hitHand[padH], padH, inside, hitHand); }
    });
    if(chase) chaseStep(now, orect);
    refreshHud(wait);
    ensureAi();
  }

  function loop(t){
    if(!started) return;
    if(video.readyState>=2 && landmarker){
      var res = landmarker.detectForVideo(video, t);
      process(res);
    }
    raf = requestAnimationFrame(loop);
  }

  function loadBundle(){
    if(window.MediaPipeVision) return Promise.resolve();
    return new Promise(function(resolve, reject){
      var s=document.createElement("script");
      s.src="vendor/mediapipe/vision_bundle.global.js";
      s.onload=resolve; s.onerror=function(){reject(new Error("加载 MediaPipe 脚本失败"));};
      document.head.appendChild(s);
    });
  }

  function start(){
    if(started||starting) return;
    starting=true;
    var seq=++startSeq;
    function stale(){ return seq!==startSeq; }
    setMsg("正在开启摄像头…");
    Promise.resolve()
      .then(function(){ return navigator.mediaDevices.getUserMedia({video:{facingMode:"user",width:{ideal:640},height:{ideal:480}},audio:false}); })
      .then(function(s){
        if(stale()){ s.getTracks().forEach(function(t){t.stop();}); return Promise.reject(new Error("cancelled")); }
        stream=s; video.srcObject=s; return video.play();
      })
      .then(loadBundle)
      .then(function(){
        if(stale()) return Promise.reject(new Error("cancelled"));
        var V=window.MediaPipeVision;
        return V.FilesetResolver.forVisionTasks("vendor/mediapipe/wasm")
          .then(function(fs){
            return V.HandLandmarker.createFromOptions(fs,{
              baseOptions:{modelAssetPath:"vendor/mediapipe/hand_landmarker.task",delegate:"GPU"},
              runningMode:"VIDEO", numHands:2
            });
          })
          .catch(function(){
            return V.FilesetResolver.forVisionTasks("vendor/mediapipe/wasm")
              .then(function(fs){
                return V.HandLandmarker.createFromOptions(fs,{
                  baseOptions:{modelAssetPath:"vendor/mediapipe/hand_landmarker.task",delegate:"CPU"},
                  runningMode:"VIDEO", numHands:2
                });
              });
          });
      })
      .then(function(lm){
        if(stale()){ try{lm.close();}catch(e){} return; }
        landmarker=lm; started=true; starting=false;
        btnStart.disabled=true;
        setMsg("摄像头已开启，跟踪双手中…");
        raf=requestAnimationFrame(loop);
      })
      .catch(function(e){
        if(stale()) return;
        starting=false;
        stop();
        setMsg("无法开启摄像头："+(e && e.message ? e.message : e)+"。摄像头模式请用 python3 NUMBERS.py --camera 启动。");
      });
  }

  function stop(){
    started=false; starting=false;
    startSeq++;
    cancelAnimationFrame(raf);
    clearTimeout(aiTimer); clearTimeout(reachTimer);
    aiTimer=0; reachTimer=0;
    if(landmarker){ try{landmarker.close();}catch(e){} landmarker=null; }
    if(stream){ stream.getTracks().forEach(function(t){t.stop();}); stream=null; }
    video.srcObject=null;
    btnStart.disabled=false;
    badges.A.style.display="none"; badges.B.style.display="none";
    guide.hidden=true;
    opp.C.classList.remove("reaching"); opp.D.classList.remove("reaching");
    oppHand.C.style.transform=""; oppHand.D.style.transform="";
    oppHand.C.style.transition=""; oppHand.D.style.transition="";
    tags.C.style.transform=""; tags.D.style.transform="";
    chase=null;
    dwell={C:0,D:0}; locked={C:false,D:false}; lockHand={C:null,D:null};
  }

  function toCamera(){
    document.body.classList.add("cam-wide");
    lcdHot.hidden=true; lcdCam.hidden=false; camControls.hidden=false;
    modeCam.classList.add("on"); modeHot.classList.remove("on");
    core.setMode("camera");
    refreshHud(false);
    ensureAi();
    setMsg("点「开启摄像头」开始对战。");
  }
  function toHotseat(){
    stop();
    document.body.classList.remove("cam-wide");
    lcdCam.hidden=true; lcdHot.hidden=false; camControls.hidden=true;
    modeHot.classList.add("on"); modeCam.classList.remove("on");
    core.setMode("hotseat");
  }

  btnStart.addEventListener("click", start);
  btnSwap.addEventListener("click", function(){ swap=!swap; btnSwap.classList.toggle("on",swap); refreshHud(false); setMsg(swap?"已交换左右手映射。":"已恢复默认左右手映射。"); });
  btnExit.addEventListener("click", toHotseat);
  modeCam.addEventListener("click", toCamera);
  modeHot.addEventListener("click", toHotseat);
  window.addEventListener("pagehide", stop);

  if(new URLSearchParams(location.search).get("mode")==="camera") toCamera();
  window.PengShuCamera = { start:start, stop:stop, process:process, mapHand:mapHand, handSVG:handSVG, isStarted:function(){return started;} };
})();