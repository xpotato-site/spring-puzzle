const assert=require('node:assert/strict');
// m/k in s2, encoded independently as exact numerator / denominator, with m converted from grams.
// For g=10, equilibrium extension in mm = 10,000*(m/k).
const cases=[
  {masses:[100],springs:[5,10,20],staticMm:100,qNum:1n,qDen:100n,solutions:['100/10']},
  {masses:[100,150,200],springs:[10,15,20],staticMm:100,qNum:1n,qDen:100n,solutions:['100/10','150/15','200/20']},
  {masses:[100,150,200],springs:[10,15,20],staticMm:50,qNum:1n,qDen:100n,solutions:[]},
];
(async()=> {
const {challenges,choose,startTrial,check}=await import(require('node:url').pathToFileURL(process.argv[2] || require('node:path').resolve(__dirname,'../../src/oscillation-puzzle/physics.mjs')));
for(const [index,p] of cases.entries()){
  assert.deepEqual(challenges[index].masses,p.masses); assert.deepEqual(challenges[index].springs,p.springs);
  const found=[],matches={extension:0,period:0,both:0};
  for(const grams of p.masses)for(const stiffness of p.springs){
    const n=BigInt(grams),d=1000n*BigInt(stiffness);
    const extension=10000n*n===BigInt(p.staticMm)*d;
    const period=p.qDen*n===p.qNum*d;
    if(extension)matches.extension++;
    if(period)matches.period++;
    let trial=choose(choose(startTrial(index),'grams',grams),'stiffness',stiffness);
    assert.deepEqual(check(trial).result.matches,{length:extension,period});
    assert.equal(check(trial).result.passed,extension&&period);
    assert.equal(check(trial,'impossible').result.passed,p.staticMm===50);
    if(extension&&period){matches.both++;found.push(grams+'/'+stiffness);}
  }
  assert.deepEqual(found,p.solutions);
  const algebraCompatible=BigInt(p.staticMm)*p.qDen===10000n*p.qNum;
  assert.equal(algebraCompatible,p.staticMm===100);
  // Display values only: one second figure is approximate, never used to grade.
  const periodIfExtension=2*Math.PI*Math.sqrt(p.staticMm/10000);
  const targetPeriod=2*Math.PI*Math.sqrt(Number(p.qNum)/Number(p.qDen));
  if(!algebraCompatible){
    assert.ok(matches.period && matches.extension, 'candidate set must distinguish each target from the other');
    assert.equal(periodIfExtension.toFixed(3),'0.444');
  }
  assert.equal(targetPeriod.toFixed(3),'0.628');
  console.log(JSON.stringify({cases:p.springs.length*p.masses.length,exactSolutions:found,algebraCompatible,matches,periodIfExtension:periodIfExtension.toFixed(3),targetPeriod:targetPeriod.toFixed(3)}));
}
})().catch(e=>{console.error(e.stack);process.exitCode=1});