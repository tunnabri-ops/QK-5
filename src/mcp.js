'use strict';
// Minimal MCP stdio server (newline-delimited JSON-RPC).
const readline=require('node:readline');const core=require('./core');
const tools=[
 {name:'qk5_import_postman',description:'Parse a Postman collection JSON string into QK-5 requests',inputSchema:{type:'object',properties:{text:{type:'string'}},required:['text']}},
 {name:'qk5_import_curl',description:'Parse a curl command into a QK-5 request',inputSchema:{type:'object',properties:{text:{type:'string'}},required:['text']}},
 {name:'qk5_to_curl',description:'Render a QK-5 request as a curl command',inputSchema:{type:'object',properties:{request:{type:'object'},env:{type:'object'}},required:['request']}},
 {name:'qk5_run',description:'Send one HTTP request and return status, timing and assertions',inputSchema:{type:'object',properties:{request:{type:'object'},env:{type:'object'}},required:['request']}}
];
async function call(name,a={}){
  if(name==='qk5_import_postman')return core.importPostman(a.text);
  if(name==='qk5_import_curl')return core.importCurl(a.text);
  if(name==='qk5_to_curl')return {curl:core.toCurl(a.request,a.env||{})};
  if(name==='qk5_run')return core.runRequest(a.request,{env:a.env||{}});
  throw new Error(`Unknown tool: ${name}`);
}
const rl=readline.createInterface({input:process.stdin});
rl.on('line',async line=>{
  if(!line.trim())return;let msg;try{msg=JSON.parse(line);}catch{return;}
  const reply=(result)=>process.stdout.write(JSON.stringify({jsonrpc:'2.0',id:msg.id,result})+'\n');
  try{
    if(msg.method==='initialize')reply({protocolVersion:'2024-11-05',capabilities:{tools:{}},serverInfo:{name:'qk-5',version:'1.0.0'}});
    else if(msg.method==='tools/list')reply({tools});
    else if(msg.method==='tools/call'){const out=await call(msg.params.name,msg.params.arguments);
      reply({content:[{type:'text',text:JSON.stringify(out,null,2)}]});}
    else if(msg.id!=null)reply({});
  }catch(e){process.stdout.write(JSON.stringify({jsonrpc:'2.0',id:msg.id,error:{code:-32000,message:String(e.message||e)}})+'\n');}
});
