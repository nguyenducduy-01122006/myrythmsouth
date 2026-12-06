const API = "/api";
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
let songs = [], selectedSong = null, selectedDifficulty = "NORMAL", lastSetup = null;
let game = null, raf = 0, toastTimer = 0;

async function api(url, options={}) {
  const res = await fetch(API + url, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Có lỗi xảy ra.");
  return data;
}
function toast(message) {
  const el=$("#toast"); el.textContent=message; el.classList.add("show");
  clearTimeout(toastTimer); toastTimer=setTimeout(()=>el.classList.remove("show"),2600);
}
function showPage(name) {
  $$(".page").forEach(p=>p.classList.remove("active"));
  $$(".nav-btn").forEach(b=>b.classList.toggle("active",b.dataset.page===name));
  $(`#${name}-page`).classList.add("active");
  if(name==="history") loadHistory();
  if(name==="home") loadStats();
}
function openModal(id){$(`#${id}`).classList.remove("hidden")}
function closeModal(id){$(`#${id}`).classList.add("hidden")}
$$("[data-page]").forEach(b=>b.addEventListener("click",()=>showPage(b.dataset.page)));
$$("[data-goto]").forEach(b=>b.addEventListener("click",()=>showPage(b.dataset.goto)));
$$("[data-close]").forEach(b=>b.addEventListener("click",()=>closeModal(b.dataset.close)));
$("#hero-upload").onclick=()=>openModal("upload-modal");
$("#open-upload").onclick=()=>openModal("upload-modal");
$("#empty-upload").onclick=()=>openModal("upload-modal");

function escapeHtml(s=""){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function coverClass(i){return `c${(i%4)+1}`}
function songCard(song,i){
  const bpm=song.bpm?`${Math.round(song.bpm)} BPM`:"Chưa phân tích";
  return `<article class="song-card">
    <div class="cover ${coverClass(i)}">♫</div>
    <div class="song-info"><h3 title="${escapeHtml(song.title)}">${escapeHtml(song.title)}</h3><p>${escapeHtml(song.artist||"Unknown artist")}</p><div class="song-tags"><span>${bpm}</span><span>${song.duration?formatTime(song.duration):"Audio"}</span></div></div>
    <div class="card-actions"><button class="icon-btn play-song" data-id="${song._id}" title="Chơi">▶</button><button class="icon-btn delete-song" data-id="${song._id}" title="Xóa">×</button></div>
  </article>`;
}
function formatTime(sec){sec=Math.max(0,Math.floor(sec||0));return `${String(Math.floor(sec/60)).padStart(2,"0")}:${String(sec%60).padStart(2,"0")}`;}
async function loadSongs(){
  try{
    songs=await api("/songs");
    renderSongs();
    await loadStats();
  }catch(e){toast("Không tải được thư viện: "+e.message);}
}
function renderSongs(){
  const q=$("#search-input").value.toLowerCase();
  const filtered=songs.filter(s=>(s.title+" "+s.artist).toLowerCase().includes(q));
  $("#library-grid").innerHTML=filtered.map(songCard).join("");
  $("#recent-grid").innerHTML=songs.slice(0,3).map(songCard).join("")||`<div class="empty-state"><p>Chưa có bài hát. Hãy tải nhạc đầu tiên của bạn.</p></div>`;
  $("#song-count-label").textContent=`${songs.length} bài hát`;
  $("#empty-library").classList.toggle("hidden",songs.length>0);
  bindSongCards();
}
function bindSongCards(){
  $$(".play-song").forEach(b=>b.onclick=()=>openSetup(b.dataset.id));
  $$(".delete-song").forEach(b=>b.onclick=async()=>{
    if(!confirm("Xóa bài hát này và beatmap/lịch sử liên quan?"))return;
    try{await api(`/songs/${b.dataset.id}`,{method:"DELETE"});toast("Đã xóa bài hát.");await loadSongs();}
    catch(e){toast(e.message);}
  });
}
$("#search-input").addEventListener("input",renderSongs);

async function loadStats(){
  try{
    const s=await api("/results/statistics");
    $("#stat-songs").textContent=s.songCount;
    $("#stat-plays").textContent=s.resultCount;
    $("#stat-best").textContent=Number(s.bestScore).toLocaleString("en-US");
    $("#stat-rank").textContent=s.bestRank==="-"?"Chưa có thành tích":`Thành tích cao nhất: ${s.bestRank}`;
  }catch{}
}
async function loadHistory(){
  try{
    const rows=await api("/results");
    $("#history-list").innerHTML=rows.length?rows.map(r=>`<div class="history-item"><div><strong>${escapeHtml(r.songTitle)}</strong><small>${escapeHtml(r.difficulty)} · ${new Date(r.playedAt).toLocaleString("vi-VN")} · Accuracy ${Number(r.accuracy).toFixed(2)}%</small></div><div class="history-score">${Number(r.score).toLocaleString("en-US")}</div><div class="rank-chip">${escapeHtml(r.rank)}</div></div>`).join(""):`<div class="empty-state"><div class="empty-icon">✧</div><h3>Chưa có lịch sử chơi</h3><p>Chọn một bài hát và bắt đầu cuộc chơi đầu tiên.</p></div>`;
  }catch(e){toast(e.message);}
}

const fileInput=$("#audio-file");
fileInput.addEventListener("change",()=>{
  const f=fileInput.files[0]; $("#file-label").textContent=f?f.name:"Kéo thả hoặc nhấn để chọn file";
  if(f&&!$("#upload-title").value)$("#upload-title").value=f.name.replace(/\.[^.]+$/,"");
});
const drop=$("#drop-zone");
drop.addEventListener("dragover",e=>{e.preventDefault();drop.style.borderColor="var(--cyan)"});
drop.addEventListener("dragleave",()=>drop.style.borderColor="");
drop.addEventListener("drop",e=>{e.preventDefault();drop.style.borderColor="";if(e.dataTransfer.files[0]){fileInput.files=e.dataTransfer.files;fileInput.dispatchEvent(new Event("change"));}});
$("#upload-form").addEventListener("submit",async e=>{
  e.preventDefault();const f=fileInput.files[0];if(!f)return;
  if(f.size>50*1024*1024){$("#upload-message").textContent="File vượt quá 50MB.";return;}
  const fd=new FormData();fd.append("audio",f);fd.append("title",$("#upload-title").value);fd.append("artist",$("#upload-artist").value);
  const btn=$("#upload-submit");btn.disabled=true;btn.textContent="ĐANG TẢI LÊN...";
  try{
    const song=await api("/songs/upload",{method:"POST",body:fd});
    $("#upload-message").textContent="Đã lưu bài hát thành công!";
    fileInput.value="";$("#upload-title").value="";$("#upload-artist").value="";
    await loadSongs();setTimeout(()=>{closeModal("upload-modal");$("#upload-message").textContent="";openSetup(song._id);},650);
  }catch(err){$("#upload-message").textContent=err.message;}
  finally{btn.disabled=false;btn.textContent="TẢI LÊN THƯ VIỆN";}
});

function openSetup(id){
  selectedSong=songs.find(s=>s._id===id);if(!selectedSong)return;
  $("#setup-title").textContent=selectedSong.title;
  $("#setup-meta").textContent=`${selectedSong.artist||"Unknown artist"} · ${selectedSong.duration?formatTime(selectedSong.duration):"Duration will be analyzed"}`;
  $("#setup-message").textContent="";
  $$(".difficulty-grid button").forEach(b=>b.classList.toggle("selected",b.dataset.difficulty===selectedDifficulty));
  closeModal("upload-modal");openModal("setup-modal");
}
$$(".difficulty-grid button").forEach(b=>b.onclick=()=>{
  selectedDifficulty=b.dataset.difficulty;
  $$(".difficulty-grid button").forEach(x=>x.classList.toggle("selected",x===b));
});
$("#note-speed").oninput=e=>$("#speed-label").textContent=Number(e.target.value).toFixed(1)+"×";

async function decodeAndAnalyze(song){
  const response=await fetch(`/api/songs/${song._id}/audio`);
  if(!response.ok)throw new Error("Không đọc được file nhạc.");
  const array=await response.arrayBuffer();
  const AudioCtx=window.AudioContext||window.webkitAudioContext;
  const ctx=new AudioCtx();
  const buffer=await ctx.decodeAudioData(array.slice(0));
  const channel=buffer.getChannelData(0);
  const sampleRate=buffer.sampleRate;
  const duration=buffer.duration;
  // Short-window energy flux: lightweight onset estimate from the uploaded audio.
  const hop=512, frame=1024, energies=[];
  for(let start=0;start+frame<channel.length;start+=hop){
    let sum=0;for(let j=0;j<frame;j+=2)sum+=channel[start+j]*channel[start+j];
    energies.push(Math.sqrt(sum/(frame/2)));
  }
  const flux=energies.map((v,i)=>Math.max(0,v-(energies[i-1]||0)));
  const sorted=[...flux].sort((a,b)=>a-b);
  const threshold=sorted[Math.floor(sorted.length*.72)]||0;
  const peaks=[];
  for(let i=2;i<flux.length-2;i++){
    if(flux[i]>threshold&&flux[i]>=flux[i-1]&&flux[i]>flux[i+1]&&flux[i]>flux[i-2]&&flux[i]>flux[i+2]){
      const t=i*hop/sampleRate;
      if(t>.08&&t<duration-.08&&(!peaks.length||t-peaks[peaks.length-1]>.105))peaks.push(t);
    }
  }
  // Estimate BPM from onset intervals; clamp to a musically useful range.
  const intervals=[];
  for(let i=1;i<peaks.length;i++){const d=peaks[i]-peaks[i-1];if(d>.22&&d<1.1)intervals.push(d);}
  let bpm=120;
  if(intervals.length){
    const avg=intervals.reduce((a,b)=>a+b,0)/intervals.length;
    bpm=60/avg;while(bpm<70)bpm*=2;while(bpm>180)bpm/=2;
  }
  bpm=Math.round(bpm);
  await ctx.close();
  return {duration,bpm,onsets:peaks};
}
function seededRandom(seed){let x=seed>>>0;return()=>{x=(x*1664525+1013904223)>>>0;return x/4294967296;};}
function generateBeatmap(analysis,difficulty,speed,laneCount=5){
  const config={
    EASY:{subdiv:1,density:.58,hold:.03,flick:.01,minGap:.34},
    NORMAL:{subdiv:2,density:.72,hold:.07,flick:.04,minGap:.23},
    HARD:{subdiv:2,density:.91,hold:.11,flick:.08,minGap:.16},
    EXPERT:{subdiv:4,density:.98,hold:.14,flick:.12,minGap:.115}
  }[difficulty];
  const seed=Date.now()%2147483647,rand=seededRandom(seed);
  const beat=60/analysis.bpm,step=beat/config.subdiv;
  const onsetSet=analysis.onsets;
  const candidates=[];
  // Beat grid plus nearby detected transients. The small seeded variation changes lane/selection,
  // while note timing remains anchored to the musical structure.
  for(let t=.65;t<analysis.duration-.25;t+=step){
    const nearby=onsetSet.some(x=>Math.abs(x-t)<Math.min(.095,step*.25));
    const phase=(t/beat)%1;
    const strongBeat=phase<.08||phase>.92;
    const probability=config.density*(nearby?1:.72)*(strongBeat?1:.82);
    if(rand()>probability)continue;
    candidates.push({time:t,accent:nearby||strongBeat});
  }
  // Add detected onsets that fall between grid points, avoiding over-dense charts.
  for(const t of onsetSet){
    if(t<.65||t>analysis.duration-.25)continue;
    if(rand()<.28&&!candidates.some(c=>Math.abs(c.time-t)<config.minGap)){
      candidates.push({time:t,accent:true});
    }
  }
  candidates.sort((a,b)=>a.time-b.time);
  const notes=[];let lastTime=-999,lastLane=-1;
  for(const c of candidates){
    if(c.time-lastTime<config.minGap)continue;
    let lane=Math.floor(rand()*laneCount);
    if(lane===lastLane)lane=(lane+1+Math.floor(rand()*(laneCount-1)))%laneCount;
    let type="tap",endTime=c.time;
    const r=rand();
    if(r<config.flick)type="flick";
    else if(r<config.flick+config.hold){type="hold";endTime=c.time+beat*(1+Math.floor(rand()*2));}
    notes.push({id:`${difficulty}-${notes.length}`,type,lane,startTime:Number(c.time.toFixed(4)),endTime:Number(Math.min(endTime,analysis.duration-.05).toFixed(4)),flickDirection:rand()>.5?"left":"right"});
    lastTime=c.time;lastLane=lane;
  }
  return {notes,seed};
}

$("#start-game").onclick=async()=>{
  if(!selectedSong)return;
  const btn=$("#start-game");btn.disabled=true;btn.textContent="ĐANG PHÂN TÍCH NHẠC...";
  try{
    const analysis=await decodeAndAnalyze(selectedSong);
    selectedSong=await api(`/songs/${selectedSong._id}/analysis`,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({duration:analysis.duration,bpm:analysis.bpm})});
    const speed=Number($("#note-speed").value);
    const laneCount=Number($("#lane-count").value)||5;
    const generated=generateBeatmap(analysis,selectedDifficulty,speed,laneCount);
    const beatmap=await api(`/beatmaps/generate/${selectedSong._id}`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({difficulty:selectedDifficulty,bpm:analysis.bpm,notes:generated.notes,seed:generated.seed,noteSpeed:speed})});
    lastSetup={song:selectedSong,difficulty:selectedDifficulty,speed,laneCount,analysis,generated,beatmap};
    closeModal("setup-modal");startGameplay(lastSetup);
  }catch(e){$("#setup-message").textContent=e.message;toast("Không thể tạo beatmap: "+e.message);}
  finally{btn.disabled=false;btn.textContent="TẠO BEATMAP & CHƠI";}
};

const audio=$("#game-audio");
const DEFAULT_LANE_KEYS=["d","f","j","k","l"];
const AVAILABLE_LANE_KEYS=["a","s","d","f","j","k","l"];
let laneCount=Number(localStorage.getItem("my-rhythm-lane-count")||5);
if(![3,4,5,6,7].includes(laneCount))laneCount=5;
let laneKeys=loadLaneKeys();
let listeningLane=null;
let pendingLaneKeys=[...laneKeys];
function defaultKeys(count){
  const sets={3:["d","j","k"],4:["d","f","j","k"],5:["d","f","j","k","l"],6:["s","d","f","j","k","l"],7:["a","s","d","f","j","k","l"]};
  return [...sets[count]];
}
function loadLaneKeys(){
  try{
    const saved=JSON.parse(localStorage.getItem("my-rhythm-lane-keys")||"null");
    if(Array.isArray(saved)&&saved.length===laneCount&&saved.every(k=>typeof k==="string"&&k.length===1)&&new Set(saved).size===laneCount)return saved;
  }catch{}
  return defaultKeys(laneCount);
}
function keyLabel(key){return key.length===1?key.toUpperCase():key;}
function renderLaneKeys(){
  const laneBox=$("#lane-keys");
  laneBox.innerHTML=laneKeys.map((key,i)=>`<button data-lane="${i}" type="button">${keyLabel(key)}</button>`).join("");
  laneBox.style.gridTemplateColumns=`repeat(${laneCount}, minmax(0,1fr))`;
  laneBox.querySelectorAll("button").forEach(b=>b.addEventListener("pointerdown",e=>{e.preventDefault();hitLane(Number(b.dataset.lane));}));
  const bindings=$("#key-bindings");
  bindings.innerHTML=pendingLaneKeys.map((key,i)=>`<div class="key-binding-row"><span>LANE ${i+1}</span><button class="key-bind-btn" data-bind-lane="${i}">${keyLabel(key)}</button></div>`).join("");
  bindings.querySelectorAll(".key-bind-btn").forEach(b=>b.addEventListener("click",()=>{
    listeningLane=Number(b.dataset.bindLane);
    bindings.querySelectorAll(".key-bind-btn").forEach(x=>x.classList.toggle("listening",x===b));
    $("#key-settings-message").textContent=`Đang chờ phím cho LANE ${listeningLane+1}...`;
  }));
  $(".game-hint").textContent=`${laneKeys.map(keyLabel).join(" · ")} hoặc chạm các lane khi note tới vạch sáng`;
}
function openKeySettings(){
  pendingLaneKeys=[...laneKeys];listeningLane=null;renderLaneKeys();
  $("#key-settings-message").textContent="Chọn lane rồi nhấn phím muốn gán.";
  openModal("key-settings-modal");
}
$("#open-key-settings").addEventListener("click",openKeySettings);
$("#lane-count").value=String(laneCount);
$("#lane-count").addEventListener("change",e=>{
  const count=Number(e.target.value);
  if(![3,4,5,6,7].includes(count))return;
  laneCount=count;laneKeys=defaultKeys(count);pendingLaneKeys=[...laneKeys];
  localStorage.setItem("my-rhythm-lane-count",String(count));
  localStorage.setItem("my-rhythm-lane-keys",JSON.stringify(laneKeys));
  renderLaneKeys();
});
$("#reset-key-bindings").addEventListener("click",()=>{
  pendingLaneKeys=defaultKeys(laneCount);listeningLane=null;renderLaneKeys();
  $("#key-settings-message").textContent="Đã khôi phục phím mặc định. Nhấn LƯU để áp dụng.";
});
$("#save-key-bindings").addEventListener("click",()=>{
  if(new Set(pendingLaneKeys).size!==laneCount){$("#key-settings-message").textContent="Mỗi lane phải dùng một phím khác nhau.";return;}
  laneKeys=[...pendingLaneKeys];localStorage.setItem("my-rhythm-lane-keys",JSON.stringify(laneKeys));
  listeningLane=null;renderLaneKeys();closeModal("key-settings-modal");toast("Đã lưu cài đặt phím bấm.");
});
window.addEventListener("keydown",e=>{
  if(!$("#key-settings-modal").classList.contains("hidden")&&listeningLane!==null){
    e.preventDefault();e.stopImmediatePropagation();
    if(e.key.length!==1||e.key===" "){$("#key-settings-message").textContent="Hãy chọn một phím ký tự (ví dụ A, S, D, J, K, L).";return;}
    const key=e.key.toLowerCase();
    const duplicate=pendingLaneKeys.findIndex((k,i)=>k===key&&i!==listeningLane);
    if(duplicate!==-1){$("#key-settings-message").textContent=`Phím ${keyLabel(key)} đã được dùng ở LANE ${duplicate+1}. Hãy chọn phím khác.`;return;}
    pendingLaneKeys[listeningLane]=key;const changed=listeningLane;listeningLane=null;renderLaneKeys();
    $("#key-settings-message").textContent=`Đã gán ${keyLabel(key)} cho LANE ${changed+1}. Nhấn LƯU để áp dụng.`;
  }
},true);
function startGameplay(setup){
  cancelAnimationFrame(raf);
  const {song,difficulty,analysis,generated,beatmap,speed}=setup;
  laneCount=setup.laneCount||laneCount;laneKeys=laneKeys.length===laneCount?laneKeys:defaultKeys(laneCount);
  $("#game-page").classList.add("active");$$(".page").filter(p=>p.id!=="game-page").forEach(p=>p.classList.remove("active"));
  $$(".nav-btn").forEach(b=>b.classList.remove("active"));
  $("#game-song-title").textContent=song.title;$("#game-difficulty").textContent=difficulty;
  audio.src=`/api/songs/${song._id}/audio`;audio.currentTime=0;audio.volume=.8;
  const stage=$("#game-stage"),stageHeight=stage.clientHeight-57;
  stage.style.setProperty("--lane-count",String(laneCount));
  $(".lane-lines").style.gridTemplateColumns=`repeat(${laneCount}, minmax(0,1fr))`;
  const travelSeconds=2.2/speed;
  game={setup,notes:generated.notes.map(n=>({...n,hit:false,missed:false,el:null})),score:0,combo:0,maxCombo:0,perfect:0,great:0,good:0,bad:0,miss:0,judged:0,started:false,paused:false,travelSeconds,stageHeight,animationStart:0};
  $("#note-layer").innerHTML="";
  game.notes.forEach(n=>{
    const el=document.createElement("div");el.className="note"+(n.type==="hold"?" hold":n.type==="flick"?" flick":"");
    el.style.left=`${(n.lane+.5)*(100/laneCount)}%`;
    el.style.width=`${Math.max(8,82/laneCount)}%`;
    if(n.type==="hold")el.style.height=`${Math.max(28,(n.endTime-n.startTime)*90)}px`;
    $("#note-layer").appendChild(el);n.el=el;
  });
  updateHud();
  audio.onended=()=>finishGame();
  audio.play().then(()=>{
    game.started=true;game.animationStart=audio.currentTime;raf=requestAnimationFrame(gameLoop);
  }).catch(()=>toast("Trình duyệt chặn phát nhạc. Hãy nhấn nút chơi lại."));
}
function gameLoop(){
  if(!game||game.paused)return;
  const now=audio.currentTime,stageH=game.stageHeight,lineY=stageH-7;
  for(const n of game.notes){
    if(n.hit||n.missed)continue;
    const y=lineY-((n.startTime-now)/game.travelSeconds)*stageH;
    n.el.style.top=`${y}px`;
    n.el.style.opacity=y<-25?"0":y>stageH+30?"0":"1";
    if(now>n.startTime+.19){n.missed=true;n.el.remove();game.miss++;game.combo=0;game.judged++;updateHud();showJudge("MISS","#ff648d");}
  }
  $("#game-time").textContent=formatTime(now);
  $("#game-duration").textContent=formatTime(game.setup.analysis.duration);
  $("#game-progress").style.width=`${Math.min(100,now/game.setup.analysis.duration*100)}%`;
  if(now>=game.setup.analysis.duration-.02){finishGame();return;}
  raf=requestAnimationFrame(gameLoop);
}
function hitLane(lane){
  if(!game||game.paused||!game.started)return;
  const now=audio.currentTime;
  const candidates=game.notes.filter(n=>!n.hit&&!n.missed&&n.lane===lane&&Math.abs(n.startTime-now)<.2).sort((a,b)=>Math.abs(a.startTime-now)-Math.abs(b.startTime-now));
  const key=$(`.lane-keys button[data-lane="${lane}"]`);key?.classList.add("hit");setTimeout(()=>key?.classList.remove("hit"),90);
  if(!candidates.length)return;
  const n=candidates[0],delta=Math.abs(n.startTime-now);
  let judgement,points;
  if(delta<=.055){judgement="PERFECT";points=1000;game.perfect++;}
  else if(delta<=.105){judgement="GREAT";points=800;game.great++;}
  else if(delta<=.155){judgement="GOOD";points=500;game.good++;}
  else{judgement="BAD";points=200;game.bad++;}
  n.hit=true;n.el.remove();game.score+=points;game.combo++;game.maxCombo=Math.max(game.maxCombo,game.combo);game.judged++;
  updateHud();showJudge(judgement,judgement==="PERFECT"?"#69e8f7":"#b69bff");
}
function updateHud(){
  if(!game)return;
  $("#game-score").textContent=String(game.score).padStart(7,"0");
  $("#game-combo").textContent=game.combo;
  const total=game.notes.length||1;
  const weighted=game.perfect+game.great*.8+game.good*.5+game.bad*.2;
  $("#game-accuracy").textContent=(weighted/total*100).toFixed(2)+"%";
}
function showJudge(text,color){
  const el=$("#judge-text");el.textContent=text;el.style.color=color;el.classList.remove("show");void el.offsetWidth;el.classList.add("show");
}
function finishGame(){
  if(!game)return;
  cancelAnimationFrame(raf);audio.pause();
  game.notes.forEach(n=>{if(!n.hit&&!n.missed){n.missed=true;game.miss++;}});
  game.combo=0;updateHud();
  const total=game.notes.length||1,accuracy=(game.perfect+game.great*.8+game.good*.5+game.bad*.2)/total*100;
  const rank=accuracy>=99?"SSS":accuracy>=95?"SS":accuracy>=90?"S":accuracy>=80?"A":accuracy>=65?"B":"C";
  const payload={songId:game.setup.song._id,beatmapId:game.setup.beatmap._id,songTitle:game.setup.song.title,difficulty:game.setup.difficulty,score:game.score,accuracy,combo:game.combo,maxCombo:game.maxCombo,perfect:game.perfect,great:game.great,good:game.good,bad:game.bad,miss:game.miss,rank};
  api("/results",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)}).catch(e=>toast("Không lưu được kết quả: "+e.message));
  $("#result-rank").textContent=rank+" RANK";$("#result-song").textContent=game.setup.song.title;
  $("#result-score").textContent=game.score.toLocaleString("en-US");$("#result-accuracy").textContent=`Accuracy ${accuracy.toFixed(2)}%`;
  $("#res-perfect").textContent=game.perfect;$("#res-great").textContent=game.great;$("#res-good").textContent=game.good;$("#res-miss").textContent=game.miss;$("#res-combo").textContent=game.maxCombo;
  $("#note-layer").innerHTML="";
  openModal("result-modal");game.started=false;loadStats();
}
$("#exit-game").onclick=()=>{if(confirm("Thoát màn chơi? Kết quả chưa hoàn thành sẽ không được lưu.")){cancelAnimationFrame(raf);audio.pause();game=null;$("#game-page").classList.remove("active");showPage("library");}};
$("#retry-game").onclick=()=>{closeModal("result-modal");if(lastSetup)startGameplay(lastSetup);};
$("#result-home").onclick=()=>{closeModal("result-modal");$("#game-page").classList.remove("active");showPage("home");};
window.addEventListener("keydown",e=>{
  if(e.repeat||!$("#key-settings-modal").classList.contains("hidden"))return;
  const lane=laneKeys.indexOf(e.key.toLowerCase());if(lane>=0){e.preventDefault();hitLane(lane);}
});
window.addEventListener("beforeunload",()=>{audio.pause();});

renderLaneKeys();

async function init(){
  try{
    const h=await api("/health");
    if(h.database!=="connected")toast("MongoDB chưa kết nối.");
    await loadSongs();
  }catch(e){
    toast("Không kết nối máy chủ. Hãy kiểm tra MongoDB và chạy npm start.");
  }
}
init();
