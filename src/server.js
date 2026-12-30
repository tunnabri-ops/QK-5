'use strict';
const http=require('node:http');const fs=require('node:fs');const path=require('node:path');
const core=require('./core');
function send(res,code,type,body){res.writeHead(code,{'Content-Type':type});res.end(body);}
function json(res,code,obj){send(res,code,'application/json',JSON.stringify(obj));}
function readBody(req){return new Promise((resolve,reject)=>{let d='';req.on('data',c=>{d+=c;if(d.length>5e6)req.destroy();});req.on('end',()=>resolve(d));req.on('error',reject);});}
function createServer(){
  return http.createServer(async(req,res)=>{
    try{
      const url=new URL(req.url,'http://localhost');
      if(req.method==='GET'&&(url.pathname==='/'||url.pathname==='/index.html'))
        return send(res,200,'text/html; charset=utf-8',fs.readFileSync(path.join(__dirname,'..','public','index.html')));
      if(url.pathname==='/api/health')return json(res,200,{ok:true,name:'QK-5'});
      if(req.method!=='POST')return json(res,404,{error:'not found'});
      const data=JSON.parse(await readBody(req)||'{}');
      if(url.pathname==='/api/run')return json(res,200,await core.runRequest(data.request,{env:data.env||{}}));
      if(url.pathname==='/api/run-collection')return json(res,200,await core.runCollection(data.collection,{env:data.env||{}}));
      if(url.pathname==='/api/import/postman')return json(res,200,core.importPostman(data.text));
      if(url.pathname==='/api/import/bruno')return json(res,200,core.importBruno(data.text));
      if(url.pathname==='/api/import/curl')return json(res,200,core.importCurl(data.text));
      if(url.pathname==='/api/export/curl')return json(res,200,{curl:core.toCurl(data.request,data.env||{})});
      if(url.pathname==='/api/export/postman')return json(res,200,core.exportPostman(data.collection));
      return json(res,404,{error:'not found'});
    }catch(e){return json(res,400,{error:String(e.message||e)});}
  });
}
if(require.main===module){const port=Number(process.env.PORT||4175);
  createServer().listen(port,()=>console.log(`QK-5 studio: http://localhost:${port}`));}
module.exports={createServer};
