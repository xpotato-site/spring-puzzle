const assert=require('node:assert/strict');
const test=require('./portable-browser.cjs');
const root=process.argv[2]||require('node:path').resolve(__dirname,'../../dist/oscillation-puzzle');
test(root, async page=>{
 const press=key=>page.keyboard.press(key);
 async function tabTo(loc) {
  for(let i=0;i<48;i++) {
   if(await loc.evaluate(el=>el===document.activeElement))return;
   await press('Tab');
  }
  assert.fail('not keyboard reachable: '+await loc.evaluate(el=>el.outerHTML.slice(0,90)));
 }
 async function enter(loc){await tabTo(loc);await press('Enter');}
 const goal=page.locator('#goal-mm'), pgoal=page.locator('#goal-period');
 const extend=page.locator('#actual-mm'), period=page.locator('#actual-period');
 const feedback=page.getByRole('status');
 const check=page.getByRole('button',{name:'この組み合わせを判定'}), impossible=page.locator('#impossible');
 const nav=page.getByRole('navigation',{name:'問題を選ぶ'}).getByRole('button');
 async function pick(group,value){
  const all=page.locator('#'+group+' input[type=radio]');
  const labels=await all.evaluateAll(nodes=>nodes.map(n=>({value:n.value,accessible:n.labels?.length>0})));
  assert.ok(labels.every(n=>n.accessible),'inputs must have native labels');
  const target=labels.findIndex(n=>n.value===value);
  assert.ok(target>=0,'unknown choice '+value);
  const current=page.locator('#'+group+' input[type=radio]:checked');
  if(await current.count()){
   const currentValue=await current.inputValue();
   const from=labels.findIndex(n=>n.value===currentValue);
   if (from===target)return;
   await tabTo(current);
   for(let i=0;i<Math.abs(from-target);i++)await press(target>from?'ArrowRight':'ArrowLeft');
   assert.equal(await current.inputValue(),value);
  } else {
   await tabTo(all.first());await press('Space');
   for(let i=0;i<target;i++)await press('ArrowRight');
   assert.equal(await current.inputValue(),value);
  }
 }
 assert.equal(await nav.count(),3);
 assert.equal(await feedback.getAttribute('aria-live'),'polite');
 const frame=await check.boundingBox();assert.ok(frame.width>=44&&frame.height>=44);
 assert.match(await pgoal.innerText(),/0[.]628/);
 assert.match(await goal.innerText(),/100/);
 assert.equal(await impossible.isVisible(),false);
 await enter(check);
 assert.doesNotMatch(await feedback.innerText(),/クリア|正解/);
 await pick('springs','10');
 await enter(check);
 assert.match(await feedback.innerText(),/クリア|達成|正解|両方が一致/);
 await enter(nav.nth(1));
 await pick('masses','150');await pick('springs','15');await enter(check);
 assert.match(await feedback.innerText(),/3通り|3 通り/);
 assert.match(await extend.innerText(),/100/);
 await pick('masses','200');
 assert.equal(await feedback.getAttribute('data-passed'),null,'old pass must clear after edit');
 await pick('springs','20');await enter(check);
 assert.match(await feedback.innerText(),/3通り|3 通り/);
 await enter(page.locator('#reset'));
 assert.equal(await feedback.getAttribute('data-passed'),null,'old pass must clear after reset');
 await enter(nav.nth(2));
 assert.match(await goal.innerText(),/50/);
 assert.match(await pgoal.innerText(),/0[.]628/);
 await pick('masses','100');await pick('springs','20');await enter(check);
 assert.match(await extend.innerText(),/50/);
 assert.match(await period.innerText(),/0[.]444/);
 assert.equal(await impossible.isVisible(),true);
 await enter(impossible);
 assert.match(await feedback.innerText(),/両立しない|同時には|満たせない|両立でき|不可能/);
 assert.match(await page.locator('#progress-count').innerText(),/3\s*\/\s*3/);
 const guide=page.locator('#open-guide');
 await enter(guide);
 assert.equal(await page.locator('#guide').isVisible(),true);
 await press('Escape');
 assert.equal(await page.locator('#guide').isVisible(),false);
 await page.reload();
 assert.match(await page.locator('#progress-count').innerText(),/0\s*\/\s*3/);
 return {allLevelsKeyboard:true,unique:true,equivalentSolutions:3,impossibleCaught:true,guideEscape:true,displayPeriodIf50mm:0.444};
}).catch(e=>{console.error(e.stack);process.exitCode=1;});