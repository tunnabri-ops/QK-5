'use strict';
const test=require('node:test');const assert=require('node:assert');
const core=require('../src/core');
const postman={info:{name:'Demo'},variable:[{key:'baseUrl',value:'https://api.example.com'}],
 item:[{name:'Users',item:[{name:'Get user',request:{method:'GET',header:[{key:'Accept',value:'application/json'}],
   url:{raw:'{{baseUrl}}/users/1'},auth:{type:'bearer',bearer:[{key:'token',value:'{{token}}'}]}}}]},
  {name:'Create',request:{method:'POST',header:[],url:'{{baseUrl}}/users',
   body:{mode:'raw',raw:'{"name":"Ada"}'}}}]};

test('imports nested Postman collection with variables and auth',()=>{
  const c=core.importPostman(postman);assert.equal(c.name,'Demo');assert.equal(c.requests.length,2);
  assert.equal(c.requests[0].name,'Users / Get user');assert.deepEqual(c.requests[0].auth,{type:'bearer',token:'{{token}}'});
  assert.equal(c.variables.baseUrl,'https://api.example.com');});
test('imports Postman urlencoded body',()=>{
  const c=core.importPostman({info:{name:'x'},item:[{name:'a',request:{method:'POST',url:'https://x.test',
    body:{mode:'urlencoded',urlencoded:[{key:'a',value:'1 2'}]}}}]});
  assert.equal(c.requests[0].body,'a=1%202');});
test('imports Bruno .bru request',()=>{
  const r=core.importBruno(`meta {\n  name: List pets\n}\n\nget {\n  url: {{baseUrl}}/pets\n}\n\nheaders {\n  Accept: application/json\n}\n\nauth:bearer {\n  token: {{token}}\n}`);
  assert.equal(r.name,'List pets');assert.equal(r.method,'GET');assert.equal(r.headers.Accept,'application/json');
  assert.equal(r.auth.type,'bearer');});
test('imports Bruno JSON body',()=>{
  const r=core.importBruno(`post {\n  url: https://x.test/a\n}\n\nbody:json {\n  {"a":1}\n}`);
  assert.equal(r.body,'{"a":1}');});
test('imports curl with headers, data and basic auth',()=>{
  const r=core.importCurl(`curl -X POST 'https://x.test/a' -H 'Content-Type: application/json' -d '{"a":1}' -u ada:secret`);
  assert.equal(r.method,'POST');assert.equal(r.headers['Content-Type'],'application/json');
  assert.deepEqual(r.auth,{type:'basic',username:'ada',password:'secret'});});
test('curl import defaults data to POST and rejects non-curl',()=>{
  assert.equal(core.importCurl(`curl https://x.test -d a=1`).method,'POST');
  assert.throws(()=>core.importCurl('wget https://x.test'));});
test('variable substitution reports missing names',()=>{
  const {request,missing}=core.resolveRequest({method:'GET',url:'{{baseUrl}}/{{id}}'},{baseUrl:'https://x.test'});
  assert.equal(request.url,'https://x.test/{{id}}');assert.deepEqual(missing,['id']);});
test('toCurl includes auth and body, escapes quotes',()=>{
  const c=core.toCurl({method:'POST',url:'https://x.test',body:"it's",auth:{type:'bearer',token:'t'}});
  assert.match(c,/Authorization: Bearer t/);assert.match(c,/it'\\''s/);});
test('exports a Postman collection that re-imports',()=>{
  const c=core.importPostman(postman);const back=core.importPostman(core.exportPostman(c));
  assert.equal(back.requests.length,2);assert.equal(back.requests[1].body,'{"name":"Ada"}');});
test('getPath reads nested arrays',()=>assert.equal(core.getPath({a:[{b:3}]},'a[0].b'),3));
test('assertions cover status, json, header and timing',()=>{
  const out=core.checkAssertions([{type:'status',expected:200},{type:'jsonEquals',path:'id',expected:1},
    {type:'headerContains',header:'Content-Type',expected:'json'},{type:'maxMs',expected:500},
    {type:'bodyContains',expected:'Ada'}],
    {status:200,ms:12,headers:{'content-type':'application/json'},body:'{"id":1,"name":"Ada"}'});
  assert.ok(out.every(a=>a.pass));});
test('runRequest sends resolved request and checks assertions',async()=>{
  let seen;const fake=async(url,init)=>{seen={url,init};
    return {status:200,headers:new Map([['content-type','application/json']]),
      text:async()=>'{"id":1}'};};
  // Map lacks forEach(value,key) order used by Headers; wrap it
  const fetchImpl=async(url,init)=>{const r=await fake(url,init);
    r.headers={forEach:fn=>fn('application/json','content-type')};return r;};
  const r=await core.runRequest({name:'x',method:'GET',url:'{{baseUrl}}/users/1',
    assertions:[{type:'status',expected:200},{type:'jsonEquals',path:'id',expected:1}]},
    {env:{baseUrl:'https://x.test'},fetchImpl});
  assert.equal(seen.url,'https://x.test/users/1');assert.equal(r.ok,true);assert.equal(r.status,200);});
test('runCollection summarises pass and failure',async()=>{
  const fetchImpl=async()=>({status:500,headers:{forEach:()=>{}},text:async()=>'err'});
  const report=await core.runCollection({name:'c',requests:[{name:'a',method:'GET',url:'https://x.test'}]},{fetchImpl});
  assert.equal(report.total,1);assert.equal(report.failed,1);});
test('runCollection records network errors instead of throwing',async()=>{
  const report=await core.runCollection({name:'c',requests:[{name:'a',method:'GET',url:'https://x.test'}]},
    {fetchImpl:async()=>{throw new Error('boom');}});
  assert.equal(report.results[0].error,'boom');});
test('normalizeRequest rejects unknown methods',()=>
  assert.throws(()=>core.normalizeRequest({method:'FETCH',url:'https://x.test'})));
test('basic auth header is base64',()=>
  assert.equal(core.authHeaders({type:'basic',username:'a',password:'b'}).Authorization,'Basic YTpi'));
test('curl import joins repeated data and encodes urlencode parts',()=>{
  const r=core.importCurl('curl https://x.test -d a=1 -d b=2 --data-urlencode "q=hello world"');
  assert.equal(r.body,'a=1&b=2&q=hello%20world');assert.equal(r.method,'POST');});
test('curl --json sets JSON headers',()=>{
  const r=core.importCurl(`curl https://x.test --json '{"a":1}'`);
  assert.equal(r.headers['Content-Type'],'application/json');
  assert.equal(r.headers.Accept,'application/json');});
test('curl -G moves data into the query string',()=>{
  const r=core.importCurl('curl -G https://x.test/search -d q=ada -d page=2');
  assert.equal(r.method,'GET');assert.equal(r.url,'https://x.test/search?q=ada&page=2');
  assert.equal(r.body,'');});
test('curl import does not mistake flag values for the URL',()=>{
  const r=core.importCurl('curl -s --retry 3 --max-time 10 https://x.test/a');
  assert.equal(r.url,'https://x.test/a');});
test('variables resolve inside every auth field',()=>{
  const {request,missing}=core.resolveRequest(
    {method:'GET',url:'https://x.test',auth:{type:'basic',username:'{{user}}',password:'{{pass}}'}},
    {user:'ada'});
  assert.equal(request.auth.username,'ada');assert.deepEqual(missing,['pass']);
  const key=core.resolveRequest(
    {method:'GET',url:'https://x.test',auth:{type:'apikey',key:'X-Key',value:'{{apiKey}}'}},
    {apiKey:'k1'});
  assert.equal(key.request.auth.value,'k1');});
test('Postman export keeps auth through a round-trip',()=>{
  const c=core.importPostman(postman);
  const back=core.importPostman(core.exportPostman(c));
  assert.deepEqual(back.requests[0].auth,{type:'bearer',token:'{{token}}'});});
