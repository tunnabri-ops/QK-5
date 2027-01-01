'use strict';
const METHODS = ['GET','POST','PUT','PATCH','DELETE','HEAD','OPTIONS'];

function slug(s){return String(s||'request').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'request';}
function normHeaders(h){
  if(!h) return {};
  if(Array.isArray(h)){const o={};for(const x of h){if(x&&x.key&&!x.disabled)o[x.key]=String(x.value??'');}return o;}
  const o={};for(const [k,v] of Object.entries(h))o[k]=String(v);return o;
}
function normalizeRequest(r={}){
  const method=String(r.method||'GET').toUpperCase();
  if(!METHODS.includes(method)) throw new Error(`Unsupported method: ${method}`);
  return {id:r.id||slug(r.name),name:String(r.name||'Untitled request'),method,
    url:String(r.url||''),headers:normHeaders(r.headers),
    body:r.body==null?'':(typeof r.body==='string'?r.body:JSON.stringify(r.body)),
    auth:r.auth||null,assertions:Array.isArray(r.assertions)?r.assertions:[]};
}
function applyVars(text,env={}){
  const missing=[];
  const out=String(text??'').replace(/\{\{\s*([\w.-]+)\s*\}\}/g,(m,k)=>{
    if(Object.prototype.hasOwnProperty.call(env,k))return String(env[k]);
    missing.push(k);return m;});
  return {text:out,missing:[...new Set(missing)]};
}
function resolveRequest(req,env={}){
  const r=normalizeRequest(req);const missing=new Set();
  const take=v=>{const x=applyVars(v,env);x.missing.forEach(m=>missing.add(m));return x.text;};
  r.url=take(r.url);r.body=take(r.body);
  for(const k of Object.keys(r.headers))r.headers[k]=take(r.headers[k]);
  if(r.auth){
    r.auth={...r.auth};
    for(const k of ['token','username','password','key','value']){
      if(r.auth[k])r.auth[k]=take(r.auth[k]);
    }
  }
  return {request:r,missing:[...missing]};
}
function authHeaders(auth){
  if(!auth)return {};
  if(auth.type==='bearer'&&auth.token)return {Authorization:`Bearer ${auth.token}`};
  if(auth.type==='basic')return {Authorization:'Basic '+Buffer.from(`${auth.username||''}:${auth.password||''}`).toString('base64')};
  if(auth.type==='apikey'&&auth.key)return {[auth.key]:auth.value||''};
  return {};
}
function postmanUrl(u){
  if(!u)return '';
  if(typeof u==='string')return u;
  if(u.raw)return u.raw;
  const host=Array.isArray(u.host)?u.host.join('.'):(u.host||'');
  const path=Array.isArray(u.path)?'/'+u.path.join('/'):(u.path||'');
  return `${u.protocol||'https'}://${host}${path}`;
}
function postmanAuth(a){
  if(!a)return null;
  const get=(arr,k)=>{const x=(arr||[]).find(i=>i.key===k);return x?x.value:'';};
  if(a.type==='bearer')return {type:'bearer',token:get(a.bearer,'token')};
  if(a.type==='basic')return {type:'basic',username:get(a.basic,'username'),password:get(a.basic,'password')};
  if(a.type==='apikey')return {type:'apikey',key:get(a.apikey,'key'),value:get(a.apikey,'value')};
  return null;
}
function postmanBody(b){
  if(!b)return '';
  if(b.mode==='raw')return b.raw||'';
  if(b.mode==='urlencoded')return (b.urlencoded||[]).filter(x=>!x.disabled).map(x=>`${encodeURIComponent(x.key)}=${encodeURIComponent(x.value??'')}`).join('&');
  if(b.mode==='formdata')return JSON.stringify(Object.fromEntries((b.formdata||[]).filter(x=>!x.disabled).map(x=>[x.key,x.value??''])));
  if(b.mode==='graphql'&&b.graphql)return JSON.stringify({query:b.graphql.query||'',variables:b.graphql.variables?JSON.parse(b.graphql.variables):{}});
  return '';
}
function importPostman(json){
  const col=typeof json==='string'?JSON.parse(json):json;
  const requests=[];
  const walk=(items,folder)=>{
    for(const item of items||[]){
      if(item.item)walk(item.item,folder?`${folder} / ${item.name}`:item.name);
      else if(item.request){
        const q=item.request;
        requests.push(normalizeRequest({name:folder?`${folder} / ${item.name}`:item.name,
          method:q.method,url:postmanUrl(q.url),headers:q.header,body:postmanBody(q.body),
          auth:postmanAuth(q.auth||col.auth)}));
      }
    }};
  walk(col.item,'');
  const variables={};
  for(const v of col.variable||[])variables[v.key]=v.value??'';
  return {name:col.info?.name||'Imported collection',requests,variables};
}
function parseBruBlocks(text){
  const blocks={};const re=/^([a-zA-Z][\w:.-]*)\s*\{\n([\s\S]*?)^\}/gm;let m;
  while((m=re.exec(text)))blocks[m[1]]=m[2];
  return blocks;
}
function bruPairs(block){
  const o={};
  for(const line of String(block||'').split('\n')){
    const t=line.trim();if(!t||t.startsWith('//')||t.startsWith('~'))continue;
    const i=t.indexOf(':');if(i>0)o[t.slice(0,i).trim()]=t.slice(i+1).trim();
  }return o;
}
function importBruno(text,name='Bruno request'){
  const blocks=parseBruBlocks(text);
  const meta=bruPairs(blocks.meta);
  const methodKey=Object.keys(blocks).find(k=>METHODS.includes(k.toUpperCase()));
  if(!methodKey)throw new Error('No HTTP method block found in .bru file');
  const req=bruPairs(blocks[methodKey]);
  let auth=null;
  if(blocks['auth:bearer'])auth={type:'bearer',token:bruPairs(blocks['auth:bearer']).token||''};
  else if(blocks['auth:basic']){const b=bruPairs(blocks['auth:basic']);auth={type:'basic',username:b.username||'',password:b.password||''};}
  const body=blocks['body:json']?blocks['body:json'].trim():(blocks['body:text']?blocks['body:text'].trim():'');
  return normalizeRequest({name:meta.name||name,method:methodKey.toUpperCase(),url:req.url||'',
    headers:bruPairs(blocks.headers),body,auth});
}
function shellTokens(s){
  const out=[];let cur='',q=null;
  for(let i=0;i<s.length;i++){const c=s[i];
    if(q){if(c===q)q=null;else if(c==='\\'&&q==='"'&&i+1<s.length)cur+=s[++i];else cur+=c;}
    else if(c==='"'||c==="'")q=c;
    else if(/\s/.test(c)){if(cur){out.push(cur);cur='';}}
    else if(c==='\\'&&i+1<s.length)cur+=s[++i];
    else cur+=c;}
  if(cur)out.push(cur);return out;
}
function importCurl(command){
  const t=shellTokens(String(command).replace(/\\\n/g,' ').trim());
  if(t[0]!=='curl')throw new Error('Command must start with curl');
  let method=null,url='',auth=null,getWithData=false;const headers={};const dataParts=[];
  const addData=(v)=>{dataParts.push(v??'');if(!method)method='POST';};
  for(let i=1;i<t.length;i++){const a=t[i];
    if(a==='-X'||a==='--request')method=t[++i];
    else if(a==='-H'||a==='--header'){const h=t[++i]||'';const j=h.indexOf(':');
      if(j>0)headers[h.slice(0,j).trim()]=h.slice(j+1).trim();
      else if(h.endsWith(';'))headers[h.slice(0,-1).trim()]='';}
    else if(['-d','--data','--data-raw','--data-binary','--data-ascii'].includes(a))addData(t[++i]);
    else if(a==='--data-urlencode'){const v=t[++i]||'';const j=v.indexOf('=');
      addData(j>0?`${encodeURIComponent(v.slice(0,j))}=${encodeURIComponent(v.slice(j+1))}`:encodeURIComponent(v));}
    else if(a==='--json'){addData(t[++i]);
      if(!Object.keys(headers).some(k=>k.toLowerCase()==='content-type'))headers['Content-Type']='application/json';
      if(!Object.keys(headers).some(k=>k.toLowerCase()==='accept'))headers.Accept='application/json';}
    else if(a==='-G'||a==='--get')getWithData=true;
    else if(a==='-u'||a==='--user'){const [u,...p]=(t[++i]||'').split(':');auth={type:'basic',username:u,password:p.join(':')};}
    else if(a==='-b'||a==='--cookie')headers.Cookie=t[++i]||'';
    else if(a==='--url')url=t[++i]||'';
    else if(!a.startsWith('-')&&!url)url=a;
    // Flags that take a value we do not model: skip the value too, so it is
    // never mistaken for the URL. Bare switches (-s, -i, --compressed...)
    // fall through and are ignored.
    else if(['-o','--output','-A','--user-agent','-e','--referer','--max-time','--connect-timeout',
      '--retry','--retry-delay','-w','--write-out','--cacert','--cert','--key','-x','--proxy',
      '--resolve','--interface','-F','--form','--upload-file','-T'].includes(a))i++;
  }
  if(!url)throw new Error('No URL found in curl command');
  let body=dataParts.join('&');
  if(getWithData&&body){
    url+=`${url.includes('?')?'&':'?'}${body}`;body='';
    if(method==='POST')method='GET';
  }
  return normalizeRequest({name:`${(method||'GET').toUpperCase()} ${url}`,method:method||'GET',url,headers,body,auth});
}
function q(s){return `'${String(s).replace(/'/g,`'\\''`)}'`;}
function toCurl(req,env={}){
  const {request:r}=resolveRequest(req,env);
  const parts=[`curl -X ${r.method} ${q(r.url)}`];
  const headers={...r.headers,...authHeaders(r.auth)};
  for(const [k,v] of Object.entries(headers))parts.push(`-H ${q(`${k}: ${v}`)}`);
  if(r.body&&!['GET','HEAD'].includes(r.method))parts.push(`--data-raw ${q(r.body)}`);
  return parts.join(' \\\n  ');
}
function postmanAuthOut(auth){
  if(!auth)return undefined;
  if(auth.type==='bearer')return {type:'bearer',bearer:[{key:'token',value:auth.token||''}]};
  if(auth.type==='basic')return {type:'basic',basic:[
    {key:'username',value:auth.username||''},{key:'password',value:auth.password||''}]};
  if(auth.type==='apikey')return {type:'apikey',apikey:[
    {key:'key',value:auth.key||''},{key:'value',value:auth.value||''}]};
  return undefined;
}
function exportPostman(collection){
  return {info:{name:collection.name||'QK-5 collection',
    schema:'https://schema.getpostman.com/json/collection/v2.1.0/collection.json'},
    variable:Object.entries(collection.variables||{}).map(([key,value])=>({key,value})),
    item:(collection.requests||[]).map(r=>{const n=normalizeRequest(r);return {name:n.name,request:{
      method:n.method,header:Object.entries(n.headers).map(([key,value])=>({key,value})),
      auth:postmanAuthOut(n.auth),
      url:{raw:n.url},body:n.body?{mode:'raw',raw:n.body}:undefined}};})};
}
function getPath(obj,path){
  return String(path).replace(/\[(\d+)\]/g,'.$1').split('.').filter(Boolean)
    .reduce((o,k)=>(o==null?undefined:o[k]),obj);
}
function checkAssertions(assertions,result){
  return (assertions||[]).map(a=>{
    let pass=false,actual;
    if(a.type==='status'){actual=result.status;pass=actual===Number(a.expected);}
    else if(a.type==='bodyContains'){actual=result.body.includes(String(a.expected));pass=actual;}
    else if(a.type==='jsonEquals'){let j;try{j=JSON.parse(result.body);}catch{j=null;}
      actual=getPath(j,a.path);pass=JSON.stringify(actual)===JSON.stringify(a.expected);}
    else if(a.type==='headerContains'){actual=result.headers[String(a.header||'').toLowerCase()]||'';
      pass=String(actual).includes(String(a.expected));}
    else if(a.type==='maxMs'){actual=result.ms;pass=result.ms<=Number(a.expected);}
    return {type:a.type,expected:a.expected,path:a.path,actual,pass};
  });
}
async function runRequest(req,{env={},fetchImpl=globalThis.fetch,timeoutMs=30000}={}){
  const {request:r,missing}=resolveRequest(req,env);
  if(!r.url)throw new Error('Request URL is empty');
  const headers={...r.headers,...authHeaders(r.auth)};
  const init={method:r.method,headers,signal:AbortSignal.timeout(timeoutMs)};
  if(r.body&&!['GET','HEAD'].includes(r.method))init.body=r.body;
  const started=Date.now();
  const res=await fetchImpl(r.url,init);
  const body=await res.text();
  const ms=Date.now()-started;
  const outHeaders={};
  if(res.headers&&typeof res.headers.forEach==='function')res.headers.forEach((v,k)=>{outHeaders[k.toLowerCase()]=v;});
  const result={name:r.name,method:r.method,url:r.url,status:res.status,ms,
    headers:outHeaders,body,missingVariables:missing};
  result.assertions=checkAssertions(r.assertions,result);
  result.ok=result.status<400&&result.assertions.every(a=>a.pass);
  return result;
}
async function runCollection(collection,opts={}){
  const env={...(collection.variables||{}),...(opts.env||{})};
  const results=[];
  for(const r of collection.requests||[]){
    try{results.push(await runRequest(r,{...opts,env}));}
    catch(e){results.push({name:r.name,method:r.method,url:r.url,ok:false,error:String(e.message||e),assertions:[]});}
  }
  return {name:collection.name,total:results.length,
    passed:results.filter(r=>r.ok).length,failed:results.filter(r=>!r.ok).length,results};
}
module.exports={METHODS,normalizeRequest,applyVars,resolveRequest,authHeaders,importPostman,
  importBruno,importCurl,toCurl,exportPostman,getPath,checkAssertions,runRequest,runCollection};
