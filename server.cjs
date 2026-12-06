const http = require('node:http');
const {randomUUID, randomInt} = require('node:crypto');
const {readFileSync} = require('node:fs');
const page = readFileSync(__dirname+'/index.html');
const staticAssets = Object.fromEntries([
 ['favicon.svg','image/svg+xml'],
 ['favicon.ico','image/x-icon'],
 ['favicon-32x32.png','image/png'],
 ['apple-touch-icon.png','image/png'],
 ['icon-192x192.png','image/png'],
 ['icon-512x512.png','image/png'],
 ['og-image.png','image/png'],
 ['site.webmanifest','application/manifest+json; charset=utf-8']
].map(([f,type])=>['/'+f,{type,body:readFileSync(__dirname+'/public/'+f)}]));
const rooms = new Map();
const colors = ['red','blue','green','yellow'];
function check(ok,msg){if(!ok)throw Error(msg)}
function shuffle(cards){for(let i=cards.length-1;i>0;i--){let j=randomInt(i+1);[cards[i],cards[j]]=[cards[j],cards[i]]}return cards}
function deck(){const cards=[];for(const c of colors){for(const v of ['0',...Array(2).fill(['1','2','3','4','5','6','7','8','9','⊘','⇄','+2']).flat()])cards.push({c,v});cards.push({c:'wild',v:'W'},{c:'wild',v:'+4'})}return shuffle(cards)}
function player(name){return {id:randomUUID(),name:String(name||'Pemain').trim().slice(0,24)||'Pemain',hand:[]}}
function draw(r,p,n,refill=false){while(n--){if(!r.stock.length){const top=r.pile.pop();r.stock=shuffle(r.pile);r.pile=[top]}if(!r.stock.length && refill)r.stock=deck();if(!r.stock.length)break;p.hand.push(r.stock.pop())}}
function next(r){
 do {r.turn=(r.turn+r.dir+r.players.length)%r.players.length} while(r.players[r.turn].rank)
}
function penaltyCard(a){return a.v==='+2'||a.v==='+4'}
function legal(r,p,k){const a=p.hand[k],t=r.pile.at(-1);if(r.pending)return !!a&&penaltyCard(a);return a&&(a.c==='wild'?a.v!=='+4'||!p.hand.some(x=>x.c===r.color):a.c===r.color||a.v===t.v)}
function record(r,p,type,card,combo){
 r.events.push({seq:++r.seq,seat:r.players.indexOf(p),type,card,combo});
 if(r.events.length>100)r.events.shift();
}
function move(r,p,b){
 check(r.phase==='play'&&r.players[r.turn]===p,'Tunggu giliranmu.');
 if(b.action==='draw'){check(!r.pending,'Balas tumpukan dengan +2 atau +4.');draw(r,p,1);record(r,p,"draw");r.log=p.name+' mengambil kartu.';next(r);return}
 const k=b.index;check(Number.isInteger(k)&&legal(r,p,k),'Kartu ini belum bisa dimainkan.');
 const a=p.hand[k];check(a.c!=='wild'||colors.includes(b.color),'Pilih warna.');
 const group=[a];
 if(/^[0-9⊘⇄]$/.test(a.v)){
  for(const other of p.hand){
   if(other!==a && other.v===a.v)group.push(other)
  }
 }
 if(['⊘','⇄'].includes(a.v)){
  const limit=Math.min(3,group.length);
  const count=b.count===undefined?(p.bot?limit:1):b.count;
  check(Number.isInteger(count)&&count>=1&&count<=limit,'Jumlah kartu tidak tersedia.');
  group.length=count;
 }
 const needsUno=p.hand.length>=2 && p.hand.length-group.length<=1;
 const combo=r.seq+1;
 for(const card of group){
  p.hand.splice(p.hand.indexOf(card),1);
  record(r,p,"play",card,combo);r.pile.push(card);r.color=card.c==='wild'?b.color:card.c;
 }
 r.log=p.name+' memainkan '+(group.length>1?group.length+' × ':'')+(a.v==='W'?'Wild':a.v)+'.';
 if(needsUno){if(b.uno)r.log+=' UNO!';else{draw(r,p,2);record(r,p,"draw");r.log+=' Lupa UNO, ambil 2.'}}
 const remaining=r.players.filter(x=>!x.rank).length;
 if(!p.hand.length)p.rank=r.players.length-remaining+1;
 if(a.v==='⇄' && group.length%2===1)r.dir*=-1;
 next(r);
 if(penaltyCard(a)){
  const target=r.players[r.turn];
  const stackable=a.v==='+2'||r.pending>0;
  r.pending=(r.pending||0)+Number(a.v);
  if(!stackable || (p.rank && remaining===2) || !target.hand.some(penaltyCard)){
   const total=r.pending;
   draw(r,target,total,true);
   record(r,target,"draw");
   r.log+=' '+target.name+' mengambil '+total+' kartu.';
   r.pending=0;
   next(r);
  }
 }
 if(a.v==='⊘'||(a.v==='⇄'&&remaining===2)){
  for(let skipped=0;skipped<group.length;skipped++)next(r);
 }
 if(p.rank){
  r.log=p.name+' selesai di peringkat '+p.rank+'.';
  if(remaining===2){r.players[r.turn].rank=r.players.length;r.phase='done';r.log='Ronde selesai.'}
 }
}
const botNames={Easy:'Bot Anak Magang',Medium:'Bot Kartap',Mahir:'Bot Bos Besar'};
const levels=Object.keys(botNames);
function botName(r,level){
 const base=botNames[level];
 const names=new Set(r.players.map(p=>p.name));
 let name=base;
 for(let n=2;names.has(name);n++)name=base+' '+n;
 return name;
}
function addBot(r,level){
 r.players.push({...player(botName(r,level)),bot:true,level});
}
function bot(r){
 const p=r.players[r.turn];
 if(r.phase!=='play'||!p.bot)return;
 const level=p.level||'Medium';
 const choices=p.hand.map((a,i)=>i).filter(i=>legal(r,p,i));
 if(!choices.length){move(r,p,{action:'draw'});return}
 const counts=Object.fromEntries(colors.map(c=>[c,p.hand.filter(a=>a.c===c).length]));
 let opponent=r.turn;
 do{opponent=(opponent+r.dir+r.players.length)%r.players.length}while(r.players[opponent].rank);
 const threat=r.players[opponent].hand.length<=2;
 function score(i){
  const a=p.hand[i],same=p.hand.filter(other=>other.v===a.v).length;
  const shed=/^[0-9]$/.test(a.v)?same:['⇄','⊘'].includes(a.v)?Math.min(3,same):1;
  if(level==='Medium')return shed;
  const attack=penaltyCard(a)||a.v==='⊘'||(a.v==='⇄'&&r.players.filter(x=>!x.rank).length===2);
  return (shed===p.hand.length?1000:0)+shed*5+(threat&&attack?12:0)+(counts[a.c]||0)-(a.c==='wild'?2:0);
 }
 let i=choices[randomInt(choices.length)],color=colors[randomInt(4)];
 if(level!=='Easy'){
  for(const candidate of choices)if(score(candidate)>score(i))i=candidate;
  for(const c of colors)if(counts[c]>counts[color])color=c;
 }
 move(r,p,{action:'card',index:i,color,count:level==='Easy'?1:undefined,uno:true});
}
function cancelBot(r){
 clearTimeout(r.botTimer);
 r.botTimer=null;
}
function scheduleBot(r){
 if(r.botTimer || r.phase!=='play' || !r.players[r.turn].bot)return;
 r.botTimer=setTimeout(()=>{
  r.botTimer=null;
  bot(r);
  r.rev++;
  scheduleBot(r);
 },randomInt(2000,4001));
}
function api(b){
 let r=rooms.get(b.code),p;
 if(b.action==='create'){check(Number.isInteger(b.cards)&&b.cards>=1&&b.cards<=20,'Pilih 1–20 kartu.');let code;do{code=randomUUID().slice(0,6).toUpperCase()}while(rooms.has(code));p=player(b.name);r={code,players:[p],cards:b.cards,phase:'lobby',rev:0};rooms.set(code,r);return {code,id:p.id}}
 check(r,'Ruang tidak ditemukan.');
 if(b.action==='join'){check(r.phase==='lobby'&&r.players.length<10,'Ruang penuh atau permainan sudah dimulai.');p=player(b.name);r.players.push(p);r.rev++;return {code:r.code,id:p.id}}
 p=r.players.find(x=>x.id===b.id);check(p,'Sesi tidak ditemukan.');
 const host=r.players.find(x=>!x.bot);
 if(b.action==='leave'){
  if(r.phase==='play'){p.bot=true;p.id=randomUUID();p.level='Medium';p.name=botName(r,p.level)}
  else r.players=r.players.filter(x=>x!==p);
  if(!r.players.some(x=>!x.bot)){cancelBot(r);rooms.delete(r.code)}
  else scheduleBot(r);
  r.rev++;return {left:true};
 }
 if(b.action==='addBot'||b.action==='removeBot'){
  check(p===host && r.phase==='lobby','Hanya tuan rumah dapat mengatur bot di lobi.');
  check(b.rev===r.rev,'Daftar pemain berubah. Silakan coba lagi.');
  if(b.action==='addBot'){
   check(r.players.length<10,'Ruang sudah penuh.');
   check(levels.includes(b.level),'Pilih tingkat bot.');
   addBot(r,b.level);
  }else{
   check(Number.isInteger(b.seat)&&r.players[b.seat]?.bot,'Pilih bot dari daftar.');
   r.players.splice(b.seat,1);
  }
  r.rev++;
 }
 if(b.action==='reset'){
  check(p===host,'Hanya tuan rumah yang dapat mereset ruang.');
  cancelBot(r);
  r.players=r.players.filter(x=>!x.bot);
  for(const x of r.players){x.hand=[];x.rank=0}
  Object.assign(r,{phase:'lobby',pending:0,round:null,events:[],pile:[],stock:[],turn:0,log:'',rev:r.rev+1});
 }
 if(b.action==='start'){check(p===host&&r.phase!=='play','Tunggu tuan rumah.');if(r.players.length===1)addBot(r,'Medium');r.pending=0;r.events=[];r.seq=0;r.round=randomUUID();r.stock=[];while(r.stock.length<r.cards*r.players.length+30)r.stock.push(...deck());shuffle(r.stock);r.pile=[r.stock.splice(r.stock.findIndex(x=>/^\d$/.test(x.v)),1)[0]];r.color=r.pile[0].c;r.dir=1;r.turn=r.players.indexOf(host);r.phase='play';r.log='Ronde dimulai.';for(const x of r.players){x.rank=0;x.hand=[];draw(r,x,r.cards)}r.rev++}
 if(['card','draw'].includes(b.action)){check(b.rev===r.rev,'Meja sudah berubah.');move(r,p,b);scheduleBot(r);r.rev++}
 return {pending:r.pending||0,round:r.round,events:r.events,code:r.code,host:p===host,phase:r.phase,cards:r.cards,players:r.players.map(x=>({name:x.name,bot:!!x.bot,level:x.bot?(x.level||'Medium'):undefined,count:x.hand.length,you:x===p,rank:x.rank,visibleHand:p.rank?x.hand:undefined})),hand:p.hand,valid:p.hand.map((_,i)=>legal(r,p,i)),turn:r.turn,dir:r.dir,color:r.color,top:r.pile?.at(-1),log:r.log,rev:r.rev}
}
http.createServer(async(req,res)=>{try{const pathname=(req.url||'/').split('?')[0];if((req.method==='GET'||req.method==='HEAD')&&staticAssets[pathname]){const a=staticAssets[pathname];res.setHeader('Cache-Control','public, max-age=604800');res.setHeader('Content-Type',a.type);return res.end(req.method==='HEAD'?undefined:a.body)}res.setHeader('Cache-Control','no-store');if((pathname==='/'||pathname==='/index.html')&&(req.method==='GET'||req.method==='HEAD')){res.setHeader('Content-Type','text/html; charset=utf-8');return res.end(req.method==='HEAD'?undefined:page)}check(pathname==='/api'&&req.method==='POST','Rute tidak tersedia.');let s='';for await(const buf of req){s+=buf;check(s.length<4096,'Permintaan terlalu besar.')}res.setHeader('Content-Type','application/json');res.end(JSON.stringify(api(JSON.parse(s))))}catch(e){res.statusCode=400;res.end(JSON.stringify({error:e.message}))}}).listen(Number(process.env.PORT||3883),'0.0.0.0');


