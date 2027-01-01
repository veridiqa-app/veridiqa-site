'use strict'
// node --test .github/academy/acceptance.cjs
// Release builds also set ACADEMY_SHELL to the private, digest-checked .gz file.
// No invitation, API, personal records or browser session required.
const test=require('node:test')
require('./branded-route.cjs')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const vm=require('node:vm')
const read=path=>readFileSync(path,'utf8')
const join=read('academy/join/index.html')
const personal=read('academy/live/index.html')
function code(s){
 const script=s.match(/<script>([\s\S]+)<\/script>/)
 assert.ok(script)
 return script[1]
}
function part(s,a,b){
 const i=s.indexOf(a), j=s.indexOf(b,i+1)
 assert.ok(i>=0 && j>i,'Missing boundary '+a)
 return s.slice(i,j)
}
test('All Academy participant entry points parse and the personal entry points agree',()=>{
 assert.equal(personal,read('academy/index.html'))
 for(const s of [join,personal])new vm.Script(code(s))
})
test('Government appears first in the picker and in multi-team view, with stable team IDs',()=>{
 const order=vm.runInNewContext(part(join,'const trackOrder=', ';')+'; trackOrder')
 assert.deepEqual(Array.from(order),[8,0,1,2,3,4,5,7,6,9])
 assert.match(join,/for\(const index of trackOrder\)/)
 assert.match(join,/const order=trackOrder;/)
 assert.match(join,/guestMode=role!=='participant'\|\|gov\|\|empty/)
 assert.doesNotMatch(part(join,'function showViewer','const roleButtons'),/\bfetch\s*\(|\/api\/|\.token\b/)
})
test('Only public role and team labels become interactive while the directory is pending',()=>{
 const element=()=>({value:'',hidden:false,disabled:false,dataset:{},setAttribute(){}})
 const nodes=new Map()
 const el=id=>{if(!nodes.has(id))nodes.set(id,element());return nodes.get(id)}
 const team=el('team'),nameField=el('name'),submit=el('go'),roleButtons=Array.from({length:4},element)
 const ctx={team,el,nameField,submit,roleButtons,people:new Map(),programme:[],role:'participant',
   status:{classList:{contains:()=>false}},eventMode:'',busy:true,choosingTeam:true,
   t:key=>key,guestMode:false,selection:()=>null}
 vm.runInNewContext(part(join,'function ready()', 'function names(')
    +part(join,'function updateForm()', 'function viewSessions()'),ctx)
 for(const role of ['participant','guest','manager','organizer']){
   ctx.role=role
   for(const value of ['','0','8','2']){
     team.value=value
     ctx.ready()
     assert.ok(!team.disabled&&roleButtons.every(b=>!b.disabled))
     assert.ok(nameField.disabled&&submit.disabled&&el('share').hidden&&el('quick').hidden)
   }
 }
 ctx.choosingTeam=false
 ctx.ready()
 assert.ok(team.disabled&&submit.disabled&&roleButtons.every(b=>b.disabled))
 assert.match(join,/if\(!saved\(\)&&!people\.size\)/)
 assert.match(join,/choosingTeam=false;eventMode=mode;people=roster;fields\(\)/)
})
test('Viewing Government does not change the selected role or suppress the next name picker',()=>{
 let namesRefreshed=0
 const ctx={team:{value:'8'},role:'participant',announce(){},names(){namesRefreshed++},fields(){}}
 vm.runInNewContext(join.match(/^ team\.onchange=.*$/m)[0],ctx)
 ctx.team.onchange()
 assert.equal(ctx.role,'participant')
 ctx.team.value='2';ctx.team.onchange()
 assert.equal(ctx.role,'participant')
 assert.equal(namesRefreshed,2)
 ctx.role='manager';ctx.team.value='8';ctx.team.onchange()
 assert.equal(ctx.role,'manager')
})
for(const [entry,s] of [['shared',join],['personal',personal]]){
 test(entry+' entry uses only the authenticated assignment and escapes profile data',()=>{
  const ctx={crypto:globalThis.crypto,btoa,arabic:false,document:{querySelector:()=>({content:"script-src 'unsafe-inline'"})},requireThat:ok=>assert.ok(ok)}
  vm.runInNewContext(part(s,'function prepare(','function install('),ctx)
  const html='<!doctype html><head></head><script>const profile=__VERIDIQA_BOOTSTRAP_41__</script>'
  const identity={shared:true,role:'participant',key:'sample',track:2,label:'Sample </script>',city:'riyadh',cityScope:'example'}
  const result=ctx.prepare(html,identity)
  assert.ok(result.includes('"city":"riyadh"')&&result.includes('"cityScope":"example"'))
  assert.equal(result.split('</script>').length,2)
  assert.match(result,/<script nonce="/)
  assert.throws(()=>ctx.prepare(html+html,identity))
  assert.match(s,/identity\.mode==='live'.*auth\.city/)
  assert.match(s,/crypto\.subtle\.digest\('SHA-256',await packed\.arrayBuffer\(\)\)/)
  assert.match(s,/redirect:'error'/)
  if(entry==='shared'){
   assert.throws(()=>ctx.prepare(html,{...identity,shared:false}))
   assert.match(s,/match\(auth,session\)&&active\(session,device\)/)
   assert.match(s,/if\(!session&&guestMode\)return viewSessions\(\)/)
  }
 })
}
if(process.env.ACADEMY_SHELL){
 test('Release retains the local city, bilingual intro, fallback, feedback and programme',()=>{
  const html=require('node:zlib').gunzipSync(readFileSync(process.env.ACADEMY_SHELL)).toString('utf8')
  assert.equal(html.split('__VERIDIQA_BOOTSTRAP_41__').length,2)
  for(const s of ['const lineMap=Object.freeze([0,1,2,3,4,5,7,6,9,8])','academyMenuOrder=Object.freeze([8,0,1,2,3,4,5,7,6,9])',
    'getCity(currentWork28()?.city)','choice?.scope===boot41.cityScope','rememberCity(d.explore)','cityStrip42','start(fromLink?boot:view.lang,true)',
    'volume(auto||wantsMute)','thumb.playsInline=true','Tap for sound','اضغط للصوت','navigator.connection?.saveData',
    'finish(retryFilm)','sessionTest41','Promise.race([cancelled,response.json()])','/api/respond','/api/state'])assert.ok(html.includes(s),'Missing '+s)
 })
}

// Exercise the shipping code with an artificial clock. No real requests or records.
function gateHarness(steps) {
 const timers=new Map(),calls=[],notices=[]
 let clock=0,sequence=0
 const ctx={
   AbortController, AbortSignal, endpoint:'https://fixture.invalid', current:()=>true,
   performance:{now:()=>clock},navigator:{onLine:true},listResult:null,
   dictionary:{network:1,temporary:1,invalid:1,unavailable:1,limited:1,timeout:1,offline:1,expired:1},
   setTimeout(fn,ms){timers.set(++sequence,{due:clock+ms,fn});return sequence},
   clearTimeout(id){timers.delete(id)},announce:key=>notices.push(key),
   native:async (url,opts)=>{
     assert.ok(url.startsWith('https://fixture.invalid?'))
     const payload=JSON.parse(opts.body)
     calls.push({path:payload.path,signal:opts.signal,type:opts.headers['Content-Type']})
     const step=steps.shift()
     if(step==='drop')throw new TypeError('Fetch failed')
     if(step==='hang')return new Promise(()=>{})
     if(step==='slow')await new Promise(resolve=>ctx.setTimeout(resolve,5600))
     return {ok:step===200||typeof step==='string',status:typeof step==='string'?200:step,
       json:async()=>{
         if(step==='body')return new Promise(()=>{})
         if(step==='bad')throw new SyntaxError('Invalid reply')
         return {programme:[{}]}
       }}
   }
 }
 vm.runInNewContext(part(join,'function failureReason(', 'function announce(')
   +part(join,'function stop(', 'function selection(')
   +part(join,'async function api(', 'async function directory('),ctx)
 async function run(path='/api/directory'){
   const work=path==='/api/directory'?ctx.readTeamList('fixture'):ctx.checked({path})
   let ended=false,outcome
   work.then(()=>{outcome='ok'},e=>{outcome=e.reason}).finally(()=>{ended=true})
   for(let n=0;n<12;n++){
     await new Promise(resolve=>setImmediate(resolve))
     if(ended)break
     assert.ok(timers.size,'request has no deadline')
     const [id,{fn,due}]=[...timers].sort((a,b)=>a[1].due-b[1].due)[0]
     timers.delete(id);clock=due;fn()
   }
   assert.ok(ended,'a response or a timeout is required')
   assert.equal(timers.size,0,'unexpected pending timer')
   return {outcome,clock,calls,notices}
 }
 return {run,ctx}
}
test('An ordinary directory lookup requires only one call and no delay',async()=>{
 const {outcome,clock,calls}=await gateHarness([200]).run()
 assert.equal(outcome,'ok')
 assert.equal(clock,0)
 assert.equal(calls.length,1)
 assert.equal(calls[0].type,'text/plain;charset=UTF-8')
})
test('A legacy service can still serve the list and all other calls remain JSON',async()=>{
 const fallback=await gateHarness([415,200]).run()
 assert.equal(fallback.outcome,'ok')
 assert.deepEqual(fallback.calls.map(c=>c.type),['text/plain;charset=UTF-8','application/json'])
 for(const path of ['/api/join','/api/app','/api/asset','/api/state','/api/respond','/api/logout']){
   const result=await gateHarness([200]).run(path)
   assert.equal(result.calls.length,1)
   assert.equal(result.calls[0].type,'application/json')
 }
})
test('A temporary read failure can recover with just one extra request',async()=>{
 for(const step of ['drop',502,503,504,'hang','body']){
  const {outcome,clock,calls}=await gateHarness([step,200]).run()
  assert.equal(outcome,'ok')
  assert.equal(calls.length,2)
  assert.ok(calls.every(c=>c.path==='/api/directory'&&c.signal.aborted))
  assert.ok(clock<5000)
 }
})
test('The total deadline includes a stalled response body and cancels outstanding reads',async()=>{
 const {outcome,clock,calls,notices}=await gateHarness(['body','hang']).run()
 assert.equal(outcome,'timeout')
 assert.equal(clock,10000)
 assert.equal(calls.length,2)
 assert.ok(calls.every(c=>c.signal.aborted))
 assert.deepEqual(notices,['slow','retrying'])
})
test('No repeat after invitation denial, throttling or an unreadable reply',async()=>{
 for(const [code,reason] of [[401,'invalid'],[410,'invalid'],[403,'unavailable'],[429,'limited'],['bad','response']]){
   const {outcome,calls}=await gateHarness([code]).run()
   assert.equal(outcome,reason)
   assert.equal(calls.length,1)
 }
})
test('Failed joins and responses are never automatically submitted twice',async()=>{
 for(const path of ['/api/join','/api/respond']){
   const {outcome,calls}=await gateHarness(['drop',200]).run(path)
   assert.equal(outcome,'network')
   assert.deepEqual(calls.map(c=>c.path),[path])
 }
})
test('Offline indication stops automatic retries and is separate from a service failure',async()=>{
 const h=gateHarness(['drop'])
 h.ctx.navigator.onLine=false
 const {outcome,calls}=await h.run()
 assert.equal(outcome,'offline')
 assert.equal(calls.length,1)
 const down=await gateHarness([503,503]).run()
 assert.equal(down.outcome,'temporary')
 assert.equal(down.calls.length,2)
})
test('A slow success survives an overlapping failed retry, but access denial stops both',async()=>{
 for(const step of [429,'bad',503]){
   const {outcome,calls,clock}=await gateHarness(['slow',step]).run()
   assert.equal(outcome,'ok')
   assert.equal(clock,5600)
   assert.equal(calls.length,2)
 }
 const denied=await gateHarness(['hang',401]).run()
 assert.equal(denied.outcome,'invalid')
 assert.ok(denied.calls.every(c=>c.signal.aborted))
})
