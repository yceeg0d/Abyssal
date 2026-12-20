// ABYSSAL MVP. Online rooms use Supabase Realtime; local demo works without credentials.
const savedConfig = JSON.parse(localStorage.getItem("abyssal_supabase") || "{}");
let SUPABASE_URL = savedConfig.url || "";
let SUPABASE_ANON_KEY = savedConfig.key || "";
const $ = id => document.getElementById(id);
const screens = ["home","lobby","game","result"];
let client=null, channel=null, room=null, playerId=localStorage.getItem("abyssal_pid")||crypto.randomUUID();
localStorage.setItem("abyssal_pid",playerId);
let state=null, isHost=false, online=false, hasRolled=false;
let sound=true;
const names=["Мандрівник","Океанолог","Шукач","Навігатор"];
const code=()=>Math.random().toString(36).slice(2,8).toUpperCase();
const me=()=>state?.players.find(p=>p.id===playerId);
function toast(t){$("toast").textContent=t;$("toast").classList.add("show");setTimeout(()=>$("toast").classList.remove("show"),2300)}
function show(id){screens.forEach(s=>$(s).classList.toggle("active",s===id))}
function newState(){return {players:[{id:playerId,name:localStorage.getItem("abyssal_name")||names[Math.floor(Math.random()*names.length)],score:0,relics:0,alive:true}],turn:0,round:1,depth:1,phase:"lobby",lastRoll:null,message:"Експедиція готова. Очікуємо екіпаж."};}
function renderPlayers(target){$(target).innerHTML=state.players.map((p,i)=>`<div class="player"><div class="avatar">${["◈","⌁","◇","✦"][i]}</div><span class="pname">${esc(p.name)} ${p.id===playerId?"(ТИ)":""}</span><small>${p.score} ОЧКІВ</small></div>`).join("");}
function esc(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
async function publish(){if(!online||!channel)return;await channel.send({type:"broadcast",event:"state",payload:{state,from:playerId}});}
function applyState(s){if(!s||!Array.isArray(s.players))return;state=s;renderLobby();renderGame();}
function connect(codeValue,host){
  online=!!client;room=codeValue;isHost=host;
  if(!online){toast("Демо-режим: онлайн не налаштовано. Грай локально.");return Promise.resolve();}
  channel=client.channel("abyssal-"+room,{config:{broadcast:{self:false},presence:{key:playerId}}});
  channel.on("broadcast",{event:"state"},({payload})=>{if(payload.from!==playerId)applyState(payload.state);});
  channel.on("presence",{event:"sync"},()=>{const pres=channel.presenceState();if(isHost){Object.values(pres).flat().forEach(x=>{if(x.player&&!state.players.some(p=>p.id===x.player.id)&&state.players.length<4)state.players.push(x.player)});publish();renderLobby();}});
  return channel.subscribe(async status=>{if(status==="SUBSCRIBED"){await channel.track({player:{id:playerId,name:localStorage.getItem("abyssal_name")||"Дослідник"}});if(host)publish();else channel.send({type:"broadcast",event:"request",payload:{from:playerId}});}});
}
async function init(){
 if(SUPABASE_URL&&SUPABASE_ANON_KEY&&window.supabase){try{client=window.supabase.createClient(SUPABASE_URL,SUPABASE_ANON_KEY);}catch(e){toast("Не вдалося підключити Supabase. Перевір дані.");}}
 $("settingsBtn").onclick=()=>{$("settingsPanel").style.display="block";$ ("supabaseUrl").value=SUPABASE_URL;$ ("supabaseKey").value=SUPABASE_ANON_KEY;};
 $("closeSettings").onclick=()=>$("settingsPanel").style.display="none";
 $("saveSettings").onclick=()=>{const url=$("supabaseUrl").value.trim().replace(/\/$/,"");const key=$("supabaseKey").value.trim();if(url&&!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url))return toast("Перевір Project URL у Supabase.");if((url&&!key)||(!url&&key))return toast("Встав обидва значення або залиш обидва порожніми.");SUPABASE_URL=url;SUPABASE_ANON_KEY=key;localStorage.setItem("abyssal_supabase",JSON.stringify({url,key}));client=url&&key&&window.supabase?window.supabase.createClient(url,key):null;if(channel&&client)client.removeChannel(channel);channel=null;online=false;toast(client?"Налаштування збережено. Онлайн готовий до тесту.":"Онлайн вимкнено.");$("settingsPanel").style.display="none";};
 $("createBtn").onclick=async()=>{state=newState();room=code();isHost=true;await connect(room,true);$("roomCode").textContent=room;show("lobby");renderLobby();};
 $("joinBtn").onclick=async()=>{const c=$("roomInput").value.trim().toUpperCase();if(c.length!==6)return toast("Введи 6-значний код кімнати.");if(!client)return toast("Онлайн ще не налаштовано. Демо доступне через самостійну гру.");state=newState();await connect(c,false);$("roomCode").textContent=c;show("lobby");renderLobby();};
 $("soloBtn").onclick=()=>{state=newState();state.players.push({id:"bot1",name:"Глибинний бот",score:0,relics:0,alive:true});room="SOLO";isHost=true;online=false;startGame();};
 $("copyBtn").onclick=()=>navigator.clipboard?.writeText(room).then(()=>toast("Код скопійовано")).catch(()=>toast("Код кімнати: "+room));
 $("startBtn").onclick=()=>{if(!isHost)return toast("Почати може лише творець кімнати.");if(state.players.length<1)return;startGame();};
 $("rollBtn").onclick=roll;$("bankBtn").onclick=bank;
 $("leaveBtn").onclick=()=>{if(channel)client.removeChannel(channel);channel=null;online=false;show("home");};
 $("againBtn").onclick=()=>{state=newState();room=code();isHost=true;online=false;show("lobby");$("roomCode").textContent=room;renderLobby();};
 $("soundBtn").onclick=()=>{sound=!sound;$("soundBtn").textContent=sound?"♫":"♪";};
 document.querySelectorAll("[data-go]").forEach(b=>b.onclick=()=>show(b.dataset.go));
 if("serviceWorker" in navigator)navigator.serviceWorker.register("./sw.js").catch(()=>{});
}
function renderLobby(){if(!state)return;$("playerCount").textContent=state.players.length+" / 4";renderPlayers("lobbyPlayers");$("startBtn").style.display=isHost?"block":"none";$("lobbyHint").textContent=client?"Поділися кодом кімнати. Коли екіпаж збереться, починай.":"Демо-режим: мережеву кімнату можна ввімкнути після налаштування Supabase.";}
function startGame(){state.phase="game";state.turn=0;state.message="Твій хід. Кинь кубик, щоб дослідити руїни.";hasRolled=false;show("game");renderGame();publish();}
function renderGame(){if(!state||state.phase!=="game")return;const p=me()||state.players[0];$("depth").textContent=String(state.depth).padStart(2,"0");$("round").textContent=state.round;$("myScore").textContent=p.score;$("danger").textContent=state.depth>4?"ВИСОКА":state.depth>2?"СЕРЕДНЯ":"НИЗЬКА";$("relicCount").textContent=p.relics;$("gameMessage").textContent=state.message;$("dice").textContent=state.lastRoll??"?";$("turnTitle").textContent=state.players[state.turn]?.id===playerId?"ТВІЙ ХІД":"ХІД ІНШОГО ГРАВЦЯ";$("turnNumber").textContent=(state.turn+1)+"/"+state.players.length;$("rollBtn").disabled=state.players[state.turn]?.id!==playerId||hasRolled;$("bankBtn").disabled=!hasRolled;renderPlayers("gamePlayers");}
function roll(){if(state.players[state.turn]?.id!==playerId)return toast("Зараз хід іншого гравця.");if(hasRolled)return;hasRolled=true;const n=1+Math.floor(Math.random()*6);state.lastRoll=n;const p=me();if(n===1){p.score=Math.max(0,p.score-2);state.message="Небезпека! Ти втратив 2 очки. Можеш завершити хід.";}else if(n<=3){p.score+=1;state.message="Ти знайшов уламки стародавньої карти. +1 очко.";}else if(n<=5){p.score+=3;p.relics++;state.message="Реліквія знайдена! +3 очки та артефакт.";}else{p.score+=5;p.relics+=2;state.message="РІДКІСНИЙ СКАРБ! +5 очок та 2 реліквії.";}renderGame();publish();if(!online&&state.players[state.turn+1]?.id==="bot1"){setTimeout(botTurn,900);}}
function bank(){if(!hasRolled)return;hasRolled=false;state.depth++;state.turn=(state.turn+1)%state.players.length;if(state.turn===0)state.round++;if(state.depth>8){finish();return;}state.message="Експедиція триває. Наступний дослідник, твій хід.";renderGame();publish();if(!online&&state.players[state.turn]?.id==="bot1")setTimeout(botTurn,900);}
function botTurn(){if(!state||state.phase!=="game"||state.players[state.turn]?.id!=="bot1")return;const n=1+Math.floor(Math.random()*6),p=state.players[state.turn];state.lastRoll=n;p.score+=n===1?-1:n<=3?1:n<=5?3:5;p.relics+=n>=4?1:0;state.message=`Глибинний бот кинув ${n}. Його здобич змінюється.`;state.depth++;state.turn=0;state.round++;renderGame();if(state.depth>8)finish();}
function finish(){state.phase="done";const sorted=[...state.players].sort((a,b)=>b.score-a.score);$("winner").textContent="ПЕРЕМОЖЕЦЬ: "+sorted[0].name;$("finalScores").innerHTML=sorted.map(p=>`<div class="scoreline"><b>${esc(p.name)}</b><span>${p.score} очок · ${p.relics} реліквій</span></div>`).join("");show("result");publish();}
init();
