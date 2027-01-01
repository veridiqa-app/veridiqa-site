'use strict'
// node --test .github/academy/acceptance.cjs
// Release builds also set ACADEMY_SHELL to the private, digest-checked .gz file.
// No invitation, API, personal records or browser session required.
const test=require('node:test')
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
