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
  var probeBox = document.getElementById("probes");
  var score = { A: document.getElementById("score-A"), B: document.getElementById("score-B"),
                C: document.getElementById("score-C"), D: document.getElementById("score-D") };
  var movelog = document.getElementById("movelog");
  var camMsg = document.getElementById("camMsg");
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

  var probes = [];
  for(var i=0;i<12;i++){
    var d=document.createElement("div");
    d.className="probe";
    probeBox.appendChild(d);
    probes.push(d);
  }

  var swap = false;
  var started = false, starting = false;
  var landmarker = null, raf = 0, stream = null;
  var dwell = { C: 0, D: 0 }, locked = { C: false, D: false };
  var aiTimer = 0, reachTimer = 0;
  var svgCache = { C: null, D: null };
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
    5:{t:1,i:1,m:1,r:1,p:1}, 6:{t:1,p:1}, 7:{t:1,i:1,m:1}, 8:{t:1,i:1},
    9:{i:2}, 10:{}
  };
  function finger(x, state){
    var y, h;
    if(state===1){ y=10; h=38; }
    else if(state===2){ y=22; h=26; }
    else { y=34; h=14; }
    return '<rect x="'+x+'" y="'+y+'" width="10" height="'+h+'" rx="5"/>';
  }
  function handSVG(v){
    var g = GESTURE[v] || {};
    var s = '<svg viewBox="0 0 80 80" fill="#f4ecd9" stroke="#2a2622" stroke-width="2">';
    s += '<rect x="6" y="'+(g.t?26:40)+'" width="10" height="'+(g.t?26:12)+'" rx="5" transform="rotate(-28 11 50)"/>';
    s += finger(22, g.i||0) + finger(34, g.m||0) + finger(46, g.r||0) + finger(58, g.p||0);
    s += '<rect x="18" y="44" width="50" height="28" rx="12"/>';
    s += '</svg>';
    return s;
  }

  function setMsg(t){ camMsg.textContent = t; }

  function refreshHud(wait){
    ["C","D"].forEach(function(h){
      var v = core.state.hands[h], folded = (v===10);
      ring[h].querySelector(".ring-val").textContent = v;
      opp[h].classList.toggle("folded", folded);
      if(svgCache[h]!==v){ oppHand[h].innerHTML = handSVG(v); svgCache[h]=v; }
    });
    ["A","B","C","D"].forEach(function(h){
      var v = core.state.hands[h], folded = (v===10);
      score[h].querySelector("b").textContent = folded ? "收起" : v;
      score[h].classList.toggle("folded", folded);
    });
    ["A","B"].forEach(function(h){
      badges[h].querySelector("b").textContent = (core.state.hands[h]===10?"收起":core.state.hands[h]);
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
    }else if(core.state.turn===1){
      setMsg("电脑思考中…");
    }else if(wait){
      setMsg("有一只手不在画面里，等它回来再碰。");
    }else{
      setMsg("你的回合：任意指尖或掌心移进橙圈，停 0.2 秒。");
    }
  }

  function aiMove(){
    if(core.state.winner!==null || core.state.turn!==1) return;
    var ai = core.live(1), me = core.live(0);
    if(!ai.length || !me.length) return;
    var best=null, bestScore=-1;
    ai.forEach(function(a){
      me.forEach(function(t){
        var tot = core.state.hands[a]+core.state.hands[t];
        var res = tot>10?tot-10:tot;
        var score = (tot===10)?1000:res;
        if(score>bestScore){bestScore=score;best=[a,t];}
      });
    });
    if(best){
      var el = opp[best[0]];
      el.classList.add("reaching");
      clearTimeout(reachTimer);
      reachTimer=setTimeout(function(){ el.classList.remove("reaching"); }, 600);
      core.bump(best[0], best[1], false);
    }
  }

  function touch(hand, pad){
    core.bump(hand, pad, true);
    locked[pad]=true; dwell[pad]=0;
    clearTimeout(aiTimer);
    aiTimer=setTimeout(aiMove, 900);
  }

  function process(res){
    var rect = video.getBoundingClientRect();
    var orect = overlay.getBoundingClientRect();
    badges.A.style.display="none"; badges.B.style.display="none";
    probes.forEach(function(p){p.style.display="none";});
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
      var badge = badges[h];
      badge.style.display="flex";
      badge.style.left = sp.x+"px"; badge.style.top = (sp.y-14)+"px";
      pts.forEach(function(pt, j){
        var el = probes[(i%2)*6 + j];
        if(!el) return;
        el.style.display="block";
        el.classList.toggle("palm", j===5);
        el.style.left = pt.x+"px"; el.style.top = pt.y+"px";
      });
    });

    var detected = {};
    hands.forEach(function(o){ detected[o.h]=true; });
    var required = core.live(0);
    var wait = started && core.state.winner===null && core.state.turn===0 &&
               !required.every(function(h){return detected[h];});
    var canTouch = started && core.state.winner===null && core.state.turn===0 && !wait;

    ["C","D"].forEach(function(padH){
      if(core.state.hands[padH]===10){ dwell[padH]=0; locked[padH]=false; return; }
      var r = ring[padH].getBoundingClientRect();
      var cx=(r.left+r.right)/2-orect.left, cy=(r.top+r.bottom)/2-orect.top, rad=r.width/2;
      var hit=false, hitHand=null;
      if(canTouch){
        hands.forEach(function(o){
          if(hit || core.state.hands[o.h]===10) return;
          o.pts.forEach(function(pt){
            if(hit) return;
            var dx=pt.x-cx, dy=pt.y-cy;
            if(dx*dx+dy*dy <= rad*rad){ hit=true; hitHand=o.h; }
          });
        });
      }
      if(hit){
        if(locked[padH]) return;
        if(!dwell[padH]) dwell[padH]=now;
        else if(now-dwell[padH]>DWELL){ touch(hitHand, padH); }
      }else{
        dwell[padH]=0; locked[padH]=false;
      }
    });
    refreshHud(wait);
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
    setMsg("正在开启摄像头…");
    Promise.resolve()
      .then(function(){ return navigator.mediaDevices.getUserMedia({video:{facingMode:"user",width:{ideal:640},height:{ideal:480}},audio:false}); })
      .then(function(s){
        stream=s; video.srcObject=s; return video.play();
      })
      .then(loadBundle)
      .then(function(){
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
        landmarker=lm; started=true; starting=false;
        btnStart.disabled=true;
        setMsg("摄像头已开启，跟踪双手中…");
        raf=requestAnimationFrame(loop);
      })
      .catch(function(e){
        starting=false;
        stop();
        setMsg("无法开启摄像头："+(e && e.message ? e.message : e)+"。摄像头模式请用 python3 NUMBERS.py --camera 启动。");
      });
  }

  function stop(){
    started=false; starting=false;
    cancelAnimationFrame(raf);
    clearTimeout(aiTimer); clearTimeout(reachTimer);
    if(landmarker){ try{landmarker.close();}catch(e){} landmarker=null; }
    if(stream){ stream.getTracks().forEach(function(t){t.stop();}); stream=null; }
    video.srcObject=null;
    btnStart.disabled=false;
    badges.A.style.display="none"; badges.B.style.display="none";
    probes.forEach(function(p){p.style.display="none";});
    opp.C.classList.remove("reaching"); opp.D.classList.remove("reaching");
    dwell={C:0,D:0}; locked={C:false,D:false};
  }

  function toCamera(){
    lcdHot.hidden=true; lcdCam.hidden=false; camControls.hidden=false;
    modeCam.classList.add("on"); modeHot.classList.remove("on");
    core.setMode("camera");
    refreshHud(false);
    setMsg("点「开启摄像头」开始对战。");
  }
  function toHotseat(){
    stop();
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