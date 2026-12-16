import {roster2021} from './real2021';
import type {World,Command,Club,League} from '../../domain/src/index';
export function random(w:World){w.seed=(Math.imul(w.seed,1664525)+1013904223)>>>0;return w.seed/4294967296}
export function datePlus(d:string,n:number){const x=new Date(d+'T00:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)}
export function windowOpen(d:string){return ['06','07','08','01'].includes(d.slice(5,7))}
export function createWorld(clubId='c0',seed=2021,id:string=crypto.randomUUID()):World{
 const clubs:Club[]=roster2021.map(({id,name,coach,cash,budget,league})=>({id,name,coach,cash,budget,league:league as League,debt:0,points:0,gf:0,ga:0,played:0}));
 if(!clubs.some(c=>c.id===clubId))throw Error('球队不存在');
 const w:World={schema:1,dataset:'real2021-five-v6',id,date:'2021-06-01',season:2021,seed,revision:0,clubId,clubs,players:[],offers:[],matches:[],messages:['欢迎上任。2021年6月历史阵容预览：五大联赛98队阵容预览；能力、工资、身价、合同和预算均为游戏估算。']};
 w.players=roster2021.flatMap(c=>c.players.map(p=>{
  const value=Math.max(500000,Math.round(Math.exp((p.ca-65)*.15)*1500000*(p.age<25?1.35:p.age>31?.55:1)/100000)*100000);
  const wage=Math.max(3000,Math.round(Math.exp((p.ca-65)*.1)*6000/1000)*1000);
  const pa=Math.min(99,p.ca+Math.max(0,Math.round((26-p.age)*1.25+random(w)*5)));
  return {...p,clubId:c.id,pa,value,wage,contractEnd:'2024-06-30',attributes:{passing:Math.max(1,p.ca-(p.position==='GK'?12:0)),pace:Math.max(1,p.ca-(p.age>30?8:2))}};
 }));
 return w;
}
// Circle-method fixtures: each club plays each other twice per cycle.
export function roundPairs(clubs:Club[],round:number):[Club,Club][]{
 if(clubs.length<2||clubs.length%2!==0)throw Error('测试联赛需要偶数支球队');
 const n=clubs.length,cycle=n-1,offset=round%cycle,rotation=[...clubs];
 for(let i=0;i<offset;i++)rotation.splice(1,0,rotation.pop()!);
 const reverse=Math.floor(round/cycle)%2===1;
 return Array.from({length:n/2},(_,i)=>{const a=rotation[i],b=rotation[n-1-i];return (reverse!==((i===0)&&offset%2===1)?[b,a]:[a,b]) as [Club,Club]});
}
// Synthetic calendar: 38 rounds across 41 Saturdays, August to May.
export function leagueRoundDate(season:number,round:number,totalRounds=38){const base=season+'-08-10';const weekday=new Date(base+'T00:00:00Z').getUTCDay();return datePlus(base,(6-weekday+7)%7+7*Math.floor(round*40/(totalRounds-1)))}
function goals(w:World,lambda:number){let k=0,p=1;do{k++;p*=random(w)}while(p>Math.exp(-lambda));return k-1}
function match(w:World,a:Club,b:Club){const strength=(c:Club)=>w.players.filter(p=>p.clubId===c.id).sort((a,b)=>b.ca-a.ca).slice(0,11).reduce((s,p)=>s+p.ca,0)/11;const diff=strength(a)-strength(b);const hg=goals(w,1.4*Math.exp(diff*.035+.12)),ag=goals(w,1.4*Math.exp(-diff*.035));a.gf+=hg;a.ga+=ag;b.gf+=ag;b.ga+=hg;a.played++;b.played++;a.points+=hg>ag?3:hg===ag?1:0;b.points+=ag>hg?3:hg===ag?1:0;w.matches.push({league:a.league,date:w.date,home:a.id,away:b.id,hg,ag})}
export function execute(old:World,cmd:Command):World{const w=structuredClone(old),club=w.clubs.find(c=>c.id===w.clubId)!;if(cmd.type==='offer'){const p=w.players.find(p=>p.id===cmd.playerId);if(!windowOpen(w.date)||!p||p.clubId===club.id||!Number.isSafeInteger(cmd.fee)||cmd.fee<=0||cmd.fee>club.budget||w.offers.some(o=>o.playerId===p.id&&['pending','accepted'].includes(o.status)))throw Error('报价无效');w.offers.push({id:`o${w.revision}`,playerId:p.id,fee:cmd.fee,due:datePlus(w.date,1+Math.floor(random(w)*3)),status:'pending',buyerId:club.id,sellerId:p.clubId})}else if(cmd.type==='sign'){const o=w.offers.find(o=>o.id===cmd.offerId),p=w.players.find(p=>p.id===o?.playerId);if(!o||!p||o.status!=='accepted'||p.clubId!==o.sellerId||!windowOpen(w.date)||o.fee>club.cash||o.fee>club.budget||!Number.isInteger(cmd.years)||cmd.years<1||cmd.years>5||!Number.isSafeInteger(cmd.wage)||cmd.wage<p.wage)throw Error('签约条件不满足');const seller=w.clubs.find(c=>c.id===p.clubId)!;club.cash-=o.fee;club.budget-=o.fee;seller.cash+=o.fee;seller.budget+=Math.floor(o.fee*.6);p.clubId=club.id;p.wage=cmd.wage;p.contractEnd=`${Number(w.date.slice(0,4))+cmd.years}-06-30`;o.status='completed';w.messages.unshift(`签约完成：${p.name}`)}else{if(!Number.isInteger(cmd.days)||cmd.days<1||cmd.days>366)throw Error('推进天数无效');for(let i=0;i<cmd.days;i++){const wasOpen=windowOpen(w.date);w.date=datePlus(w.date,1);let pause=false;if(w.date.endsWith('-06-01')){w.season++;for(const c of w.clubs){c.points=c.gf=c.ga=c.played=0;c.budget=Math.max(0,Math.floor(c.cash*.5))}for(const p of w.players)p.age++}if(wasOpen&&!windowOpen(w.date)){for(const o of w.offers){if(o.status==='pending'||o.status==='accepted'){o.status='rejected';w.messages.unshift('转会窗关闭：未完成的报价已失效')}}}if(!wasOpen&&windowOpen(w.date)){w.messages.unshift('转会窗开启');pause=true}for(const o of w.offers){if(o.status==='pending'&&o.due<=w.date){const p=w.players.find(p=>p.id===o.playerId)!;o.status=windowOpen(w.date)&&o.fee>=p.value*(1+random(w)*.3)?'accepted':'rejected';w.messages.unshift(`${p.name}：${o.status==='accepted'?'卖方接受报价':'卖方拒绝报价'}`);pause=true}}const day=new Date(w.date+'T00:00:00Z');if(w.dataset==='real2021-epl-v2'||w.dataset==='real2021-eng-esp-v3'||w.dataset==='real2021-eng-esp-ger-v4'||w.dataset==='real2021-four-v5'||w.dataset==='real2021-five-v6'){for(const clubs of leagueGroups(w)){const round=Math.min(...clubs.map(c=>c.played));if(round<2*(clubs.length-1)&&w.date===leagueRoundDate(w.season,round,2*(clubs.length-1))){for(const [a,b] of roundPairs(clubs,round))match(w,a,b)}}}else if(day.getUTCDay()===6&&![5,6].includes(day.getUTCMonth())){const round=Math.min(...w.clubs.map(c=>c.played));if(round<6*(w.clubs.length-1)){for(const [a,b] of roundPairs(w.clubs,round))match(w,a,b)}}if(pause)break}}w.revision++;return w}

export function leagueGroups(w:World):Club[][]{const groups=new Map<string,Club[]>();for(const c of w.clubs){const k=c.league??'ENG';if(!groups.has(k))groups.set(k,[]);groups.get(k)!.push(c)}return [...groups.values()]}
