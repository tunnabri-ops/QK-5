#!/usr/bin/env node
'use strict';
const fs=require('node:fs');const core=require('../src/core');
const [cmd,...args]=process.argv.slice(2);
function flag(name){const i=args.indexOf(name);return i>=0?args[i+1]:undefined;}
function envFrom(){const e={};for(const a of args){const m=a.match(/^--env=([^=]+)=(.*)$/);if(m)e[m[1]]=m[2];}return e;}
async function main(){
  if(cmd==='serve'){require('../src/server');const {createServer}=require('../src/server');
    const port=Number(flag('--port')||4175);createServer().listen(port,()=>console.log(`QK-5 studio: http://localhost:${port}`));return;}
  if(cmd==='import-postman'){console.log(JSON.stringify(core.importPostman(fs.readFileSync(args[0],'utf8')),null,2));return;}
  if(cmd==='import-bruno'){console.log(JSON.stringify(core.importBruno(fs.readFileSync(args[0],'utf8')),null,2));return;}
  if(cmd==='import-curl'){console.log(JSON.stringify(core.importCurl(args.join(' ')),null,2));return;}
  if(cmd==='run'){
    const col=JSON.parse(fs.readFileSync(args[0],'utf8'));
    const report=col.requests?await core.runCollection(col,{env:envFrom()})
      :await core.runRequest(col,{env:envFrom()});
    console.log(JSON.stringify(report,null,2));
    const ok=col.requests?report.failed===0:report.ok;
    process.exit(ok?0:1);
  }
  if(cmd==='curl'){const r=JSON.parse(fs.readFileSync(args[0],'utf8'));console.log(core.toCurl(r,envFrom()));return;}
  console.log(`QK-5 — local API client, no account

Usage:
  qk5 serve [--port 4175]
  qk5 run <collection-or-request.json> [--env=baseUrl=https://api.example.com]
  qk5 import-postman <collection.json>
  qk5 import-bruno <request.bru>
  qk5 import-curl "curl https://example.com"
  qk5 curl <request.json>`);
}
main().catch(e=>{console.error(e.message);process.exit(1);});
