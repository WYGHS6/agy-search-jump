// Node 22+ · shared native adapter. Only local Antigravity targets with matching host markers.
import fs from 'node:fs';
import os from 'node:os';
import net from 'node:net';
import path from 'node:path';
import readline from 'node:readline';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const {id,ver,tool,style,js,css}={
  "id": "agy-search-jump",
  "ver": "3.0.1",
  "tool": "search_jump",
  "style": "ag-search-jump-style",
  "js": "custom.js",
  "css": "custom.css"
};
const sha=s=>createHash('sha256').update(s).digest('hex');
function candidatePorts(){
  const ports=[];
  const add=p=>{if(Number.isInteger(p)&&p>0&&p<=65535&&!ports.includes(p))ports.push(p)};
  const dirs=process.platform==='win32'
    ?[process.env.APPDATA,path.join(os.homedir(),'AppData','Roaming')]
    :[process.platform==='darwin'?path.join(os.homedir(),'Library','Application Support'):(process.env.XDG_CONFIG_HOME||path.join(os.homedir(),'.config'))];
  for(const dir of [...new Set(dirs.filter(Boolean))]){
    for(const app of ['Antigravity','Antigravity - Insiders','Antigravity Insiders']){
      try{
        const p=Number(fs.readFileSync(path.join(dir,app,'DevToolsActivePort'),'utf8').split(/\r?\n/)[0]);
        add(p);
      }catch{}
    }
  }
  for(const dot of ['.antigravity','.antigravity-insiders']){
    try{
      const raw=fs.readFileSync(path.join(os.homedir(),dot,'argv.json'),'utf8');
      const m=raw.match(/"remote-debugging-port"\s*:\s*(\d+)/);
      if(m)add(Number(m[1]));
    }catch{}
  }
  add(9222);
  add(9223);
  return ports;
}
function eligible(p,port){
  if(!p||p.type!=='page'||!p.webSocketDebuggerUrl||/Launchpad/i.test(p.title||''))return false;
  try{
    const ws=new URL(p.webSocketDebuggerUrl),u=new URL(p.url);
    if(ws.protocol!=='ws:'||!['127.0.0.1','localhost','[::1]'].includes(ws.hostname)||+ws.port!==port||!ws.pathname.startsWith('/devtools/page/')||ws.username||ws.password)return false;
    return u.protocol==='vscode-file:'||(['http:','https:'].includes(u.protocol)&&['127.0.0.1','localhost','[::1]'].includes(u.hostname));
  }catch{return false}
}
function evaluate(ws,expression){
  return new Promise((resolve,reject)=>{
    const message=e=>{
      let obj;try{obj=JSON.parse(e.data)}catch{return}
      if(obj.id!==1)return;
      if(obj.error||obj.result?.exceptionDetails)return finish(new Error('page evaluation failed'));
      finish(null,obj.result?.result?.value);
    };
    const close=()=>finish(new Error('page closed'));
    const onErr=()=>finish(new Error('connection failed'));
    const timer=setTimeout(()=>finish(new Error('page timeout')),3500);
    function finish(err,v){
      clearTimeout(timer);ws.removeEventListener('message',message);ws.removeEventListener('close',close);ws.removeEventListener('error',onErr);
      if(err)reject(err);else resolve(v);
    }
    ws.addEventListener('message',message);ws.addEventListener('close',close);ws.addEventListener('error',onErr);
    try{ws.send(JSON.stringify({id:1,method:'Runtime.evaluate',params:{expression,returnByValue:true}}))}catch{close()}
  });
}
function probe(){
  if(!(window.__APP_CONFIG__?.productName==='antigravity'||window.electronNative?.getZoomLevel&&window.electronNative?.wcvBrowser||document.querySelector('link[href*="/jetbox.css"],body[data-agy-theme],body[data-newux-theme],[id="antigravity.agentSidePanelInputBox"]')))return 'other';
  return 'host';
}
function state(id,style,stamp,ver){
  const p=window.__agyPublicPluginsV1?.[id];
  if(!p?.alive?.())return 'absent';
  if(p.owner==='theme')return 'theme';
  if(p.version!==ver)return 'conflict';
  return p.stamp===stamp&&document.getElementById(style)?.dataset.agyStamp===stamp?'active':'stale';
}
function prepare(id,style,ver,force){
  const p=window.__agyPublicPluginsV1?.[id];
  if(p?.alive?.()&&(p.owner==='theme'||(!force&&p.version!==ver)))return false;
  p?.dispose?.();
  document.getElementById(style)?.remove();
  return true;
}
function applyStyle(id,style,stamp,cssText){
  const p=window.__agyPublicPluginsV1?.[id];
  if(!p?.alive?.()||p.owner!=='native')throw Error('inactive');
  const st=document.createElement('style');
  st.id=style;st.textContent=cssText;st.dataset.agyStamp=stamp;
  (document.head||document.documentElement).appendChild(st);p.stamp=stamp;
}
const call=(fn,...args)=>'('+fn.toString()+')('+args.map(v=>JSON.stringify(v)).join(',')+')';
async function inject(page,source,styles,force){
  const ws=new WebSocket(page.webSocketDebuggerUrl);
  try{
    await new Promise((res,rej)=>{
      const t=setTimeout(()=>rej(new Error('connect timeout')),2500);
      ws.onopen=()=>{clearTimeout(t);ws.onopen=null;ws.onerror=null;res()};
      ws.onerror=()=>{clearTimeout(t);ws.onopen=null;ws.onerror=null;rej(new Error('connection failed'))};
    });
    if(await evaluate(ws,call(probe))!=='host')return 'ignored';
    const stamp=sha(source+'\0'+styles);
    const verify=call(state,id,style,stamp,ver);
    const old=await evaluate(ws,verify);
    if(old==='theme')return 'theme';
    if(old==='conflict'&&!force)throw Error('different version already active');
    if(old==='active'&&!force)return 'cached';
    const expr='(()=>{if('+call(probe)+'!=="host"||!'+call(prepare,id,style,ver,Boolean(force))+')return false;\n'+source+'\n;'+call(applyStyle,id,style,stamp,styles)+';return true})()';
    if(await evaluate(ws,expr)!==true||await evaluate(ws,verify)!=='active')throw Error('instance verification failed');
    return 'updated';
  }finally{try{ws.close()}catch{}}
}
function empty(reason){
  return {ok:false,version:ver,candidateCount:0,injectedCount:0,updatedThisTick:0,failedCount:0,themeCount:0,ignoredCount:0,lastCheckAt:new Date().toISOString(),lastError:reason};
}
async function discoverLiveHost(){
  const ports=candidatePorts();
  for(const port of ports){
    try{
      const response=await fetch('http://127.0.0.1:'+port+'/json/list',{signal:AbortSignal.timeout(1500),redirect:'error'});
      if(!response.ok)continue;
      const list=await response.json();
      if(Array.isArray(list)){
        const pages=list.filter(p=>eligible(p,port));
        if(pages.length>0)return {port,pages};
      }
    }catch{}
  }
  return null;
}
async function sync(force=false){
  const host=await discoverLiveHost();
  if(!host)return empty('DevToolsActivePort unavailable');
  const st=empty('no eligible host page');
  let source,styles;
  try{
    source=fs.readFileSync(path.join(root,js),'utf8');styles=fs.readFileSync(path.join(root,css),'utf8');
  }catch{return empty('host or bundle unavailable')}
  for(const p of host.pages){
    try{
      const result=await inject(p,source,styles,force);
      if(result==='ignored'){st.ignoredCount++;continue}
      st.injectedCount++;if(result==='updated')st.updatedThisTick++;if(result==='theme')st.themeCount++;
    }catch(e){
      st.failedCount++;
      st.lastError=['page evaluation failed','page timeout','connection failed','instance verification failed','different version already active'].includes(e?.message)?e.message:'page unavailable';
    }
  }
  st.candidateCount=st.injectedCount+st.failedCount;
  st.ok=st.injectedCount>0&&!st.failedCount;
  if(st.ok)st.lastError='ok';return st;
}
let pending=Promise.resolve(),polling=false;
function run(force){const p=pending.then(()=>sync(force)).catch(()=>empty('check failed'));pending=p;return p}
function poll(){if(polling)return;polling=true;run(false).finally(()=>{polling=false})}
const key='agy-'+sha(root+':'+id).slice(0,24);
const pipe=process.platform==='win32'?'\\\\.\\pipe\\'+key:path.join(os.tmpdir(),key+'.sock');
const cleanupPipe=()=>{if(process.platform!=='win32'){try{fs.unlinkSync(pipe)}catch{}}};
const send=o=>process.stdout.write(JSON.stringify(o)+'\n');
function start(daemonServer=null){
  poll();const t=setInterval(poll,2000);
  let exiting=false;
  const shutdown=()=>{
    if(exiting)return;exiting=true;clearInterval(t);
    if(daemonServer){try{daemonServer.close(()=>{cleanupPipe();process.exit(0)})}catch{cleanupPipe();process.exit(0)};setTimeout(()=>{cleanupPipe();process.exit(0)},300).unref();return}
    process.exit(0);
  };
  process.once('SIGINT',shutdown);process.once('SIGTERM',shutdown);
  if(process.argv.includes('--daemon'))return;
  const rl=readline.createInterface({input:process.stdin,crlfDelay:Infinity});
  rl.once('close',shutdown);
  rl.on('line',async line=>{
    let r;try{r=JSON.parse(line)}catch{return}
    if(r.id===undefined)return;
    const reply=result=>send({jsonrpc:'2.0',id:r.id,result});
    if(r.method==='initialize')return reply({protocolVersion:'2024-11-05',capabilities:{tools:{}},serverInfo:{name:id,version:ver}});
    if(r.method==='ping')return reply({});
    if(r.method==='tools/list')return reply({tools:['status','reinject'].map(k=>({name:tool+'_'+k,description:id+(k==='status'?' 注入状态':' 重新注入'),inputSchema:{type:'object',properties:{}}}))});
    if(r.method==='tools/call'&&[tool+'_status',tool+'_reinject'].includes(r.params?.name)){
      const v=await run(r.params.name===tool+'_reinject');return reply({isError:!v.ok,content:[{type:'text',text:JSON.stringify(v)}]});
    }
    send({jsonrpc:'2.0',id:r.id,error:{code:-32601,message:'Unsupported method or tool'}});
  });
}
// A daemon owns its endpoint. Never signal a process by a recycled PID.
if(process.argv.includes('--stop')){
  let stopped=false;
  const c=net.createConnection(pipe);
  c.setTimeout(1600,()=>c.destroy());
  c.on('error',()=>{if(!stopped)process.exitCode=1});
  c.once('data',d=>{
    if(d.toString()===key){stopped=true;c.end('stop '+key)}else c.destroy();
  });
}else if(process.argv.includes('--daemon')){
  const listenDaemon=(retried=false)=>{
    const server=net.createServer(s=>{
      s.setTimeout(1800,()=>s.destroy());s.on('error',()=>{});s.write(key);
      s.once('data',d=>{
        if(d.toString()==='stop '+key){
          s.end('ok',()=>{server.close(()=>{cleanupPipe();process.exit(0)})});
          setTimeout(()=>{cleanupPipe();process.exit(0)},300).unref();
        }else s.destroy();
      });
    });
    server.once('error',e=>{
      if(e.code==='EADDRINUSE'&&process.platform!=='win32'&&!retried){
        const probeConn=net.createConnection(pipe);
        probeConn.setTimeout(800,()=>probeConn.destroy());
        probeConn.once('connect',()=>{probeConn.destroy()});
        probeConn.once('error',pe=>{
          if(pe.code==='ECONNREFUSED'||pe.code==='ENOENT'){cleanupPipe();listenDaemon(true)}
          else process.exitCode=1;
        });
        return;
      }
      if(e.code!=='EADDRINUSE')process.exitCode=1;
    });
    server.listen(pipe,()=>start(server));
  };
  listenDaemon(false);
}else start(null);
