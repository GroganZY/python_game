/* 摄像头对战：镜像实时画面 + MediaPipe 双手跟踪 + 碰靶 + 电脑对手 */
(function(){
  "use strict";
  var core = window.PengShuCore;
  if(!core) return;

  var video = document.getElementById("camVideo");
  var overlay = document.getElementById("camOverlay");
  var pads = { C: document.getElementById("pad-C"), D: document.getElementById("pad-D") };
  var badges = { A: document.getElementById("badge-A"), B: document.getElementById("badge-B") };
  var ptrs = [ document.getElementById("ptr-0"), document.getElementById("ptr-1") ];
  var camMsg = document.getElementById("camMsg");
  var btnStart = document.getElementById("camStart");
  var btnSwap = document.getElementById("camSwap");
  var btnExit = document.getElementById("camExit");
  var lcdHot = document.getElementById("lcd-hotseat");
  var lcdCam = document.getElementById("lcd-camera");
  var modeHot = document.getElementById("modeHotseat");
  var modeCam = document.getElementById("modeCamera");
  var camControls = document.getElementById("camControls");

  var swap = false;
  var started = false, starting = false;
  var landmarker = null, raf = 0, stream = null;
  var dwell = { C: 0, D: 0 }, locked = { C: false, D: false };
  var aiTimer = 0;

  function mapHand(label){
    var left = (label === "Left");
    if(swap) left = !left;
    return left ? "A" : "B";
  }
  function palm(lm){
    var ids=[0,5,9,13,17],x=0,y=0;
    ids.forEach(function(i){x+=lm[i].x;y+=lm[i].y;});
    return {x:x/ids.length, y:y/ids.length};
  }
  function toScreen(lm, rect){ return { x:(1-lm.x)*rect.width, y:lm.y*rect.height }; }
  function inRect(p, r){ return p.x>=r.left && p.x<=r.right && p.y>=r.top && p.y<=r.bottom; }

  function setMsg(t){ camMsg.textContent = t; }

  function refreshHud(){
    ["C","D"].forEach(function(h){
      var v = core.state.hands[h];
      pads[h].querySelector(".pad-val").textContent = (v===10?"收起":v);
      pads[h].classList.toggle("folded", v===10);
    });
    ["A","B"].forEach(function(h){
      var v = core.state.hands[h];
      badges[h].querySelector("b").textContent = (v===10?"收起":v);
      badges[h].querySelector("i").textContent = h;
    });
    if(core.state.winner!==null){
      setMsg(core.NAMES[core.state.winner]+" 获胜！点「重新开始」再来一局。");
    }else if(core.state.turn===0){
      setMsg("你的回合：伸小指或掌心去碰 C / D。");
    }else{
      setMsg("电脑思考中…");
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
    if(best) core.bump(best[0], best[1], false);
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
    ptrs[0].style.display="none"; ptrs[1].style.display="none";
    var now = performance.now();
    var canTouch = started && core.state.winner===null && core.state.turn===0;

    (res.landmarks||[]).forEach(function(lm, i){
      var label = (res.handednesses && res.handednesses[i] && res.handednesses[i][0]) ? res.handednesses[i][0].categoryName : "Right";
      var h = mapHand(label);
      var p = palm(lm), pinky = lm[20];
      var sp = toScreen(p, rect), sk = toScreen(pinky, rect);
      var badge = badges[h];
      badge.style.display="flex";
      badge.style.left = sp.x+"px"; badge.style.top = (sp.y-14)+"px";
      var ptr = ptrs[i%2];
      ptr.style.display="block";
      ptr.style.left = sk.x+"px"; ptr.style.top = sk.y+"px";

      if(core.state.hands[h]===10) return;
      if(!canTouch) return;
      ["C","D"].forEach(function(padH){
        if(core.state.hands[padH]===10) return;
        var pr = pads[padH].getBoundingClientRect();
        var rel = { left:pr.left-orect.left, right:pr.right-orect.left, top:pr.top-orect.top, bottom:pr.bottom-orect.top };
        var hit = inRect(sp, rel) || inRect(sk, rel);
        if(hit){
          if(locked[padH]) return;
          if(!dwell[padH]) dwell[padH]=now;
          else if(now-dwell[padH]>280){ touch(h, padH); }
        }else{
          dwell[padH]=0; locked[padH]=false;
        }
      });
    });
    refreshHud();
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
    clearTimeout(aiTimer);
    if(landmarker){ try{landmarker.close();}catch(e){} landmarker=null; }
    if(stream){ stream.getTracks().forEach(function(t){t.stop();}); stream=null; }
    video.srcObject=null;
    btnStart.disabled=false;
    badges.A.style.display="none"; badges.B.style.display="none";
    ptrs[0].style.display="none"; ptrs[1].style.display="none";
  }

  function toCamera(){
    lcdHot.hidden=true; lcdCam.hidden=false; camControls.hidden=false;
    modeCam.classList.add("on"); modeHot.classList.remove("on");
    core.setMode("camera");
    refreshHud();
    setMsg("点「开启摄像头」开始对战。");
  }
  function toHotseat(){
    stop();
    lcdCam.hidden=true; lcdHot.hidden=false; camControls.hidden=true;
    modeHot.classList.add("on"); modeCam.classList.remove("on");
    core.setMode("hotseat");
  }

  btnStart.addEventListener("click", start);
  btnSwap.addEventListener("click", function(){ swap=!swap; btnSwap.classList.toggle("on",swap); refreshHud(); setMsg(swap?"已交换左右手映射。":"已恢复默认左右手映射。"); });
  btnExit.addEventListener("click", toHotseat);
  modeCam.addEventListener("click", toCamera);
  modeHot.addEventListener("click", toHotseat);
  window.addEventListener("pagehide", stop);

  if(new URLSearchParams(location.search).get("mode")==="camera") toCamera();
  window.PengShuCamera = { start:start, stop:stop, process:process, mapHand:mapHand, isStarted:function(){return started;} };
})();