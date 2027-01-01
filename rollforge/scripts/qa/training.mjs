// Onboarding, the log sheet, journal, review, quiz, My Game and the youth rules as the user meets them. Synthetic data only.
//   ROOT=. BASE=http://localhost:4173 npx tsx scripts/qa/training.mjs        ONLY=log,journal runs a part, SHOTS=<dir> saves screenshots
import { mkdirSync } from 'node:fs';
import { launch, open, seedPage, dump, BASE } from './lib.mjs';
import { makeHistory, iso } from './seed.mjs';
const S = process.env.SHOTS ? process.env.SHOTS.replace(/\/$/, '') + '/' : null;
if (S) mkdirSync(S, { recursive: true });
const b=await launch({webgl:false}); let fails=0;
const ok=(n,c,x='')=>{ if(!c) fails++; console.log(c?'ok  ':'FAIL',n,c?'':x); };
const shot=(p,name,fullPage=false)=>S&&p.screenshot({path:S+name,fullPage});
const only=process.env.ONLY?.split(',');
const run=async(name,fn)=>{ if(only&&!only.includes(name)) return; try{ await fn(); }catch(e){ fails++; console.log('FAIL',name,String(e).slice(0,400)); } };
const txt=(p,sel='#main')=>p.evaluate((s)=>document.querySelector(s)?.innerText??'',sel);
const go=async(p,h)=>{ await p.evaluate((h)=>{location.hash='#'+h},h); await p.waitForTimeout(500); };
const vp={viewport:{width:390,height:844}};

await run('onboarding',async()=>{
  const {ctx,page:p,log}=await open(b,vp);
  await p.goto(BASE); await p.getByText('Set up my profile').waitFor();
  console.log('   welcome:',(await p.locator('.fl-welcome-copy p').first().innerText()));
  ok('no "every technique in 3D"',!/every technique in 3d/i.test(await p.evaluate(()=>document.body.innerText)));
  await p.getByText('Set up my profile').click();
  await p.getByRole('radio',{name:/blue/i}).click(); await p.getByLabel(/name/i).fill('Tester');
  // setup ignores a second tap within 300 ms of a step change, so each move waits that long
  await p.waitForTimeout(400); await p.getByText('Continue').click(); await p.getByRole('button',{name:'Guard passing'}).click();
  await p.reload(); await p.waitForTimeout(1200);
  ok('refresh keeps the step',/how you train/i.test(await p.evaluate(()=>document.body.innerText)));
  ok('refresh keeps the goal',await p.getByRole('button',{name:'Guard passing'}).getAttribute('aria-pressed')==='true');
  await shot(p, 'onboarding-step2-390.png');
  await p.getByText('Back',{exact:true}).click(); await p.waitForTimeout(300);
  ok('refresh keeps the name',await p.getByLabel(/name/i).inputValue()==='Tester'); await shot(p, 'onboarding-step1-390.png');
  await p.getByText('Continue').click(); await p.waitForTimeout(400); await p.getByText('Continue').click(); await p.waitForTimeout(500); await p.getByText('Continue').click();
  await p.getByText('Enter ROLLFORGE').click(); await p.locator('.nav').waitFor(); await p.waitForTimeout(800);
  const d=await dump(p); ok('profile stored',d.profile[0].name==='Tester'&&d.profile[0].goals.includes('Guard passing')&&d.profile[0].rank.belt==='blue');
  ok('draft cleared',await p.evaluate(()=>!Object.keys(localStorage).some(k=>k.includes('onboarding'))));
  const t=await txt(p); ok('home new user',/log your first session/i.test(t)); await shot(p, 'home-new-390.png');
  console.log('   errors',log.errors.filter(e=>!/WebGL/i.test(e)).slice(0,3)); await ctx.close();
});

await run('log',async()=>{
  const {ctx,page:p,log}=await open(b,vp); await seedPage(p,makeHistory(5)); await p.waitForTimeout(600);
  const before=(await dump(p)).sessions.length;
  await p.locator('.log-btn').click(); const sheet=p.locator('.sheet'); await sheet.waitFor();
  await p.waitForTimeout(300); await shot(p, 'log-390.png');
  await sheet.getByLabel('Search techniques to add').fill('scissor'); await sheet.locator('.list .item').first().click();
  await sheet.getByText('Add details').click();
  await sheet.getByRole('group',{name:'Stuck in'}).getByText('Mount').click();
  await sheet.getByRole('group',{name:'Escaped from'}).getByText('Side control').click();
  await sheet.locator('.fl-tech').first().scrollIntoViewIfNeeded(); await shot(p, 'log-positions-390.png');
  await sheet.locator('textarea').fill('Tried a kimura, not sure. Hit a triangle choke. Swept twice. Worked berimbolo. Got stuck in turtle.');
  // draft
  await p.reload(); await p.locator('.nav').waitFor(); await p.waitForTimeout(500); await p.locator('.log-btn').click(); await sheet.waitFor(); await p.waitForTimeout(300);
  ok('refresh keeps the log draft',/berimbolo/.test(await sheet.locator('textarea').inputValue()));
  ok('draft note',/not saved yet/i.test(await sheet.innerText())); ok('no stale wording',!/saved version has changed/i.test(await sheet.innerText()));
  await shot(p, 'log-draft-390.png');
  await sheet.getByText('Fill from notes',{exact:true}).click(); await p.waitForTimeout(600);
  console.log('   proposal:',(await p.locator('.fl-proposal').innerText()).replace(/\n+/g,' | ')); await p.locator('.fl-proposal').scrollIntoViewIfNeeded(); await shot(p, 'log-proposal-390.png');
  const apply=p.locator('.fl-proposal .row .btn').last(); ok('apply waits for answers',await apply.isDisabled(),await apply.innerText());
  while(await p.locator('.fl-proposal .fl-tech').getByText('Skip',{exact:true}).and(p.locator('[aria-pressed=false]')).count()) await p.locator('.fl-proposal .fl-tech').getByText('Skip',{exact:true}).and(p.locator('[aria-pressed=false]')).first().click();
  ok('apply after skip',await apply.isEnabled()); await apply.click();
  // tags with a space and comma
  const tags=sheet.getByLabel(/^Tags/); await tags.click(); await p.keyboard.type('open mat, no gi'); ok('tags type freely',await tags.inputValue()==='open mat, no gi',await tags.inputValue());
  await sheet.getByLabel('Session date').fill('2031-01-01'); await p.waitForTimeout(100); await sheet.locator('.sheet-f .btn.primary').click(); await p.waitForTimeout(300);
  ok('future date refused',await sheet.isVisible()&&/in the future/.test(await sheet.innerText())); await shot(p, 'log-date-error-390.png');
  await sheet.getByRole('button',{name:'Today'}).click();
  // double tap save
  await p.evaluate(()=>{const x=document.querySelector('.sheet-f .btn.primary'); x.click(); x.click(); x.click();}); await p.waitForTimeout(900);
  const d=await dump(p); ok('one session from three taps',d.sessions.length===before+1,d.sessions.length);
  const s=d.sessions.sort((a,b)=>a.createdAt<b.createdAt?1:-1)[0]; console.log('  ',JSON.stringify({t:s.techniques,po:s.positionOutcomes,tags:s.tags,sf:s.subsFor,sa:s.subsAgainst}));
  ok('evidence once per technique',new Set(d.reviews.filter(r=>r.id.startsWith('mat-'+s.id)).map(r=>r.techniqueId)).size===d.reviews.filter(r=>r.id.startsWith('mat-'+s.id)).length);
  ok('tags stored',JSON.stringify(s.tags)==='["open mat","no gi"]'); ok('draft cleared after save',await p.evaluate(()=>!Object.keys(localStorage).some(k=>k.includes('log:'))));
  // edit
  await go(p,'/train/s/'+s.id); await shot(p, 'session-390.png', true); await p.getByText('Edit session').click(); await sheet.waitFor(); await sheet.locator('textarea').fill('changed text'); await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  ok('escape keeps the edit as a draft',!(await sheet.isVisible())); await p.getByText('Edit session').click(); await p.waitForTimeout(400); ok('edit draft is back',await sheet.locator('textarea').inputValue()==='changed text');
  await sheet.getByRole('button',{name:'Discard',exact:true}).click(); await sheet.getByText('Discard changes').click(); await p.waitForTimeout(300); await p.getByText('Edit session').click(); await p.waitForTimeout(300); ok('discard goes back to the stored text',/berimbolo/.test(await sheet.locator('textarea').inputValue()));
  await sheet.getByRole('button',{name:'Cancel'}).click(); await p.waitForTimeout(300);
  // failed save keeps the sheet
  await p.getByText('Edit session').click(); await sheet.locator('textarea').fill('x1');
  await p.evaluate(()=>{ const o=IDBObjectStore.prototype.put; window.__o=o; IDBObjectStore.prototype.put=function(){ throw new DOMException('full','QuotaExceededError'); }; });
  await sheet.locator('.sheet-f .btn.primary').click(); await p.waitForTimeout(800); ok('failed save says so and stays open',await sheet.isVisible()&&/not saved/i.test(await p.evaluate(()=>document.body.innerText))); await shot(p, 'log-save-failed-390.png');
  await p.evaluate(()=>{IDBObjectStore.prototype.put=window.__o}); await sheet.locator('.sheet-f .btn.primary').click(); await p.waitForTimeout(700); ok('save works afterwards',!(await sheet.isVisible())&&(await dump(p)).sessions.find(x=>x.id===s.id).notes==='x1');
  console.log('   errors',[...new Set(log.errors.filter(e=>!/WebGL|quota|\[save\]/i.test(e)))].slice(0,3)); await ctx.close();
});

await run('journal',async()=>{
  const {ctx,page:p,log}=await open(b,vp); await seedPage(p,makeHistory(60)); await go(p,'/train'); await p.locator('.fl-sess').first().waitFor();
  await shot(p, 'journal-390.png');
  await p.getByLabel('Search journal').fill('grip'); await p.waitForTimeout(300); const n=await p.locator('.fl-hint[role=status]').innerText();
  await p.locator('.fl-sess').first().click(); await p.waitForTimeout(500); await p.goBack(); await p.waitForTimeout(500);
  ok('search kept after opening a result',await p.getByLabel('Search journal').inputValue()==='grip'&&await p.locator('.fl-hint[role=status]').innerText()===n);
  await p.getByLabel('Search journal').fill(''); await p.waitForTimeout(300);
  await p.evaluate(()=>{document.querySelector('#main').scrollTop=2500}); await p.waitForTimeout(500); const y=await p.evaluate(()=>document.querySelector('#main').scrollTop);
  ok('rows drawn after scrolling',await p.evaluate(()=>{const r=document.querySelector('#main').getBoundingClientRect(); return !!document.elementFromPoint(r.x+150,r.y+300)?.closest('.fl-sess, .group-h, section');}));
  await p.evaluate(()=>{const r=document.querySelector('#main').getBoundingClientRect(); for(let dy=250;dy<600;dy+=20){const a=document.elementFromPoint(r.x+150,r.y+dy)?.closest('.fl-sess'); if(a){a.click();return;}}}); await p.waitForTimeout(500);
  const len0=await p.evaluate(()=>history.length); await p.goBack(); await p.waitForTimeout(700); const y2=await p.evaluate(()=>document.querySelector('#main').scrollTop); ok('scroll position kept',Math.abs(y2-y)<30,`${y} ${y2}`);
  // delete + undo
  await go(p,'/home'); await p.waitForTimeout(500); await go(p,'/train'); await p.locator('.fl-sess').first().click(); await p.waitForTimeout(400); const id=await p.evaluate(()=>location.hash.split('/').pop());
  await p.getByLabel('Delete session').click(); await p.locator('.sheet .btn.danger').click(); await p.waitForTimeout(900);
  ok('delete returns to the journal',await p.evaluate(()=>location.hash)==='#/train'); ok('undo offered',/Session deleted/.test(await txt(p))); ok('gone',!(await dump(p)).sessions.some(s=>s.id===id)); await shot(p, 'journal-undo-390.png');
  await p.getByRole('button',{name:'Undo'}).click(); await p.waitForTimeout(500); ok('undo restores',(await dump(p)).sessions.some(s=>s.id===id)&&!/Session deleted/.test(await txt(p)));
  await p.goBack(); await p.waitForTimeout(600); ok('one Back leaves the journal',await p.evaluate(()=>location.hash)!=='#/train',await p.evaluate(()=>location.hash));
  // long word
  const long='x'.repeat(900); await p.evaluate(async([id,long])=>{const db=await new Promise(r=>{const q=indexedDB.open('rollforge');q.onsuccess=()=>r(q.result)}); await new Promise(r=>{const t=db.transaction('sessions','readwrite');const o=t.objectStore('sessions');const g=o.get(id);g.onsuccess=()=>o.put({...g.result,notes:long,tags:[long.slice(0,80)]});t.oncomplete=r}); db.close()},[id,long]);
  await go(p,'/home'); await go(p,'/train/s/'+id); ok('long words wrap',await p.evaluate(()=>{const m=document.querySelector('#main');return m.scrollWidth<=m.clientWidth+1})); await shot(p, 'session-long-390.png');
  await go(p,'/train'); ok('long words wrap in the list',await p.evaluate(()=>{const m=document.querySelector('#main');return m.scrollWidth<=m.clientWidth+1}));
  console.log('   errors',[...new Set(log.errors.filter(e=>!/WebGL/i.test(e)))].slice(0,3)); await ctx.close();
});

await run('review',async()=>{
  const {ctx,page:p,log}=await open(b,vp); const h=makeHistory(200); const past=(d)=>{const x=new Date();x.setDate(x.getDate()-d);x.setHours(0,0,0,0);return iso(x)};
  h.sessions=h.sessions.slice(40); h.reviews=[]; h.progress=h.progress.slice(0,30).map((x,i)=>({...x,state:'drilling',due:past(3+i)}));
  await seedPage(p,h); await p.waitForTimeout(600); console.log('   home:',(await p.locator('.next').innerText()).replace(/\n+/g,' | ')); await shot(p, 'home-return-390.png');
  await go(p,'/progress/coach'); await p.waitForTimeout(400); const first=await p.locator('.fl-rec').first().innerText(); 
  await go(p,'/home'); await p.waitForTimeout(500); const ht=await p.locator('.next-t').innerText(); ok('Home and coach agree',first.toLowerCase().includes(ht.toLowerCase()),first.slice(0,90)+' / '+ht);
  await go(p,'/train/review'); await p.waitForTimeout(300); console.log('   review:',(await txt(p)).replace(/\n+/g,' | ').slice(0,420)); await shot(p, 'review-return-390.png');
  await p.locator('.btn.primary').first().click(); await p.waitForTimeout(300); ok('short first round',/of 5/i.test(await txt(p)),(await txt(p)).slice(0,60));
  await p.getByRole('button',{name:'Show the answer'}).click(); await p.evaluate(()=>{const x=document.querySelector('.fl-grades button.good');x.click();x.click();}); await p.waitForTimeout(500);
  ok('double tap grades one card',(await dump(p)).reviews.length===1&&/card 2 of 5/i.test(await txt(p)));
  await p.getByRole('button',{name:'Show the answer'}).click(); await p.locator('.fl-card a.btn').click(); await p.waitForTimeout(700); ok('record opened',/learn\/t/.test(await p.evaluate(()=>location.hash))); await p.goBack(); await p.waitForTimeout(700);
  ok('review survives opening a record',/card 2 of 5/i.test(await txt(p))&&await p.locator('.fl-grades').isVisible()); await shot(p, 'review-card-390.png');
  for(let i=0;i<4;i++){ if(await p.getByRole('button',{name:'Show the answer'}).count()) await p.getByRole('button',{name:'Show the answer'}).click(); await p.locator('.fl-grades button.good').click(); await p.waitForTimeout(300);} 
  console.log('   after:',(await txt(p)).replace(/\n+/g,' | ').slice(0,330)); ok('can go on',await p.getByText(/Keep going/).isVisible()); await shot(p, 'review-done-390.png');
  // quiz
  await go(p,'/train/quiz'); await p.getByText('Start quiz').click(); await p.waitForTimeout(300); const r0=(await dump(p)).reviews.length;
  await p.locator('.fl-opt').first().click(); await p.waitForTimeout(300); await p.getByText('Open the record').click(); await p.waitForTimeout(600); await p.goBack(); await p.waitForTimeout(600); ok('quiz survives opening a record',/question 1 of 8/i.test(await txt(p))&&await p.getByText('Next question').isVisible());
  for(let i=1;i<8;i++){await p.getByText('Next question').click(); await p.locator('.fl-opt').first().click(); await p.waitForTimeout(120);} await p.getByText('See result').click(); await p.waitForTimeout(400); const rs=(await dump(p)).reviews.slice(); const q=rs.filter(x=>x.source==='quiz').map(x=>x.techniqueId); ok('one grade per technique per quiz',q.length===new Set(q).size&&q.length>0,q.join()); await shot(p, 'quiz-result-390.png');
  console.log('   errors',[...new Set(log.errors.filter(e=>!/WebGL/i.test(e)))].slice(0,3)); await ctx.close();
});

await run('game',async()=>{
  const {ctx,page:p,log}=await open(b,vp); const h=makeHistory(60); h.gamePlans=[]; await seedPage(p,h); await go(p,'/learn/t/scissor-sweep'); await p.waitForTimeout(500);
  if(await p.getByText('Add to my game').count()) await p.getByText('Add to my game').click(); await p.waitForTimeout(300); await go(p,'/game'); await p.waitForTimeout(700);
  ok('bookmark shows in My Game',/scissor sweep/i.test(await txt(p))); await shot(p, 'game-390.png', true); console.log('   ',(await txt(p)).replace(/\n+/g,' | ').slice(0,500));
  await p.getByText(/Build a plan from/).click(); await p.waitForTimeout(1200); ok('plan opened',/#\/game\/.+/.test(await p.evaluate(()=>location.hash))); await shot(p, 'game-built-390.png');
  await p.getByLabel('All game plans').click(); await p.waitForTimeout(600); ok('back link',await p.evaluate(()=>location.hash)==='#/game'); await p.goBack(); await p.waitForTimeout(500); ok('Back does not return to the plan',!/#\/game\/.+/.test(await p.evaluate(()=>location.hash)),await p.evaluate(()=>location.hash));
  console.log('   errors',[...new Set(log.errors.filter(e=>!/WebGL/i.test(e)))].slice(0,3)); await ctx.close();
});

await run('youth',async()=>{
  // the child was thrown with osoto-gari and caught in a triangle: the coach may name those to offer a defence, and nothing else may
  const NEVER=/osoto|o goshi|heel hook|kneebar|toe hold|omoplata|triangle choke|guillotine choke|wrist lock|bicep slicer|calf slicer/i;
  for(const belt of ['white','grey','yellow','orange','green']){
    const {ctx,page:p}=await open(b,vp); const h=makeHistory(30); h.gamePlans=[]; h.tournaments=[]; h.profile[0].rank={system:'youth',belt,stripes:1}; h.profile[0].goals=['Takedowns','Submissions'];
    for(const s of h.sessions){ s.techniques=[{techniqueId:'osoto-gari',outcome:'got-caught'},{techniqueId:'triangle-choke',outcome:'got-caught'}]; s.notes=''; }
    const past=new Date(); past.setDate(past.getDate()-5); h.progress=h.progress.map((x)=>({...x,state:'live',inGame:true,due:iso(past)})); h.reviews=[];
    // barred moves and throws are the most overdue cards of all, so only the youth rules keep them off these screens
    const older=new Date(); older.setDate(older.getDate()-40); const barred=['osoto-gari','o-goshi','kneebar','omoplata','triangle-choke'];
    h.progress=[...h.progress.filter((x)=>!barred.includes(x.techniqueId)),...barred.map((techniqueId)=>({...h.progress[0],techniqueId,inGame:false,favourite:false,due:iso(older)}))];
    await seedPage(p,h); await p.waitForTimeout(500); const said=[];
    for(const r of ['/home','/progress/coach','/train/review','/train/quiz','/game']){ await go(p,r); if(r==='/game'&&await p.getByText(/^Show all/).count()) await p.getByText(/^Show all/).click();
      const t=await p.evaluate((r)=>{const m=document.querySelector('#main').cloneNode(true); for(const x of m.querySelectorAll('.fl-rec, .next, .item')) if(/Shore up your defense/.test(x.textContent)&&!x.querySelector('a[href*="osoto"],a[href*="triangle-choke"]')) x.remove(); if(r==='/home') for(const x of m.querySelectorAll('section')) if(/last session/i.test(x.textContent)&&x.querySelector('a[href*="/train/s/"]')) x.remove(); return m.textContent;},r);
      const why=t.match(NEVER); if(why) said.push(r+': '+t.slice(Math.max(0,why.index-90),why.index+60)); await shot(p,'youth-'+belt+r.replace(/\//g,'-')+'.png',true); }
    ok('youth '+belt+' is not pointed at a barred move or a throw',said.length===0,said.join(' || '));
    await p.getByText('New plan').first().click(); await p.waitForTimeout(400); const t=await p.locator('.sheet').innerText(); ok('youth '+belt+' is not offered the attack chain',!/attack chain/i.test(t)&&/not offered/i.test(t)); await ctx.close();
  }
});

await run('loading',async()=>{
  const {ctx,page:p}=await open(b,vp); await seedPage(p,makeHistory(400));
  await p.addInitScript(()=>{window.__said=[]; const f=()=>{const t=document.querySelector('#main')?.innerText??''; const m=t.match(/log your first session|journal is empty|no sessions yet|nothing to review yet/i); if(m) window.__said.push(m[0]); requestAnimationFrame(f);}; requestAnimationFrame(f);});
  for(const r of ['/home','/train','/train/review']){ await p.goto('about:blank'); await p.goto(BASE+'#'+r); await p.waitForTimeout(1800); const said=await p.evaluate(()=>[...new Set(window.__said)]); ok('no empty state before the data is read: '+r,said.length===0,said.join()); }
  await ctx.close();
});

await run('dictation',async()=>{
  const {ctx,page:p}=await open(b,vp); await p.addInitScript(()=>{ window.SpeechRecognition=window.webkitSpeechRecognition=class{ start(){window.__rec=this} stop(){this.onend?.()} }; });
  const h=makeHistory(3); h.kv=[{key:'voice.enabled',value:true}]; await seedPage(p,h); await p.locator('.log-btn').click(); await p.getByRole('button',{name:'Dictate'}).click();
  await p.evaluate(()=>{ const r=(t)=>Object.assign([{transcript:t}],{isFinal:true}); const all=[r('drilled the knee slice'),r(' then five rounds'),r(' got tired')]; for(let i=1;i<=3;i++) window.__rec.onresult({resultIndex:i-1,results:all.slice(0,i)}); });
  await p.waitForTimeout(200); const v=await p.locator('.sheet textarea').inputValue(); ok('dictation writes each phrase once',v==='drilled the knee slice then five rounds got tired',v); await ctx.close();
});

await b.close(); console.log(fails?`${fails} FAILED`:'all ok');
process.exit(fails?1:0);
