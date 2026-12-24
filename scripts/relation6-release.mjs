// Review-only release helper. Do not merge/activate until RELATION 6 is publicly reachable and approved.
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const url='https://relation-6.dailycoaching.chatgpt.site';
const target=url+'/?source=dailycoaching#experience';
const marker=/<template data-relation6-release="(promo|directory|service)">([\s\S]*?)<\/template>/g;
const dirCount='코칭을 경험하다 <span class="group-count">3개</span>';
const groupCount='<span>관계와 소통을 연습하고 싶어요</span><span class="group-count">3개</span>';
const intentCount='<strong>관계와 소통을 연습하고 싶어요</strong><span class="intent-foot"><span>3개 항목</span>';
const once=(s,a,b)=>{assert.equal(s.split(a).length,2,'Changed source anchor; rebase and review');return s.replace(a,b)};
function activate(html,isPath){
 const kinds=[...html.matchAll(marker)].map(m=>m[1]).sort();
 assert.deepEqual(kinds,isPath?['directory','promo','service']:['directory','promo'],'Expected inactive template set');
 assert.equal((html.match(/relation-6\.dailycoaching\.chatgpt\.site/g)||[]).length,kinds.length);
 let out=html.replace(marker,(_,kind,body)=>body);
 out=once(out,dirCount,dirCount.replace('3개','4개'));
 if(isPath){out=once(out,groupCount,groupCount.replace('3개','4개'));out=once(out,intentCount,intentCount.replace('3개 항목','4개 항목'))}
 assert.equal((out.match(/relation-6\.dailycoaching\.chatgpt\.site/g)||[]).length,kinds.length);
 assert(!out.includes('data-relation6-release='));
 assert(out.includes(target));
 return out;
}
const files=['index.html','path/coaching/index.html'];
const original=await Promise.all(files.map(f=>fs.readFile(path.join(root,f),'utf8')));
const enabled=original.map((s,i)=>activate(s,i===1));
if(process.argv.includes('--activate')){
 assert(process.argv.includes('--approved-free-launch'),'Explicit operator approval required: --approved-free-launch');
 const health=await fetch(url+'/health',{redirect:'manual',signal:AbortSignal.timeout(10000)});
 assert.equal(health.status,200,'Anonymous health check failed');
 const data=await health.json();
 assert(data.ok===true&&data.interestOpen===true&&data.registrationOpen===false,'Free-only launch gate not verified');
 const landing=await fetch(url+'/?source=dailycoaching',{redirect:'manual',signal:AbortSignal.timeout(15000)});
 assert.equal(landing.status,200,'Anonymous landing not accessible');
 const html=await landing.text();assert(html.includes('RELATION 6')&&html.includes('id="experience"'),'Landing content mismatch');
 for(let i=0;i<files.length;i++)await fs.writeFile(path.join(root,files[i]),enabled[i]);
 console.log('Activated approved free-launch entry points. Review diff before committing.');
}else{
 assert(!process.argv.includes('--approved-free-launch'),'Use only with --activate');
 console.log('PASS: 2 homepage entries, 3 coaching entries, correct counts when activated. No files changed; release remains gated.');
}
