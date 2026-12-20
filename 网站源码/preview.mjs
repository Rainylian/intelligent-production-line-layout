import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {execFile} from 'node:child_process';
const root='http://127.0.0.1:4276';
const server=createServer(async(req,res)=>{
  try{
    if(req.headers.host!=='127.0.0.1:4276'||!['HEAD','GET'].includes(req.method))throw Error();
    const path=new URL(req.url,root).pathname.replace(/^\/$/,'/index.html');
    if(!/^\/(?:index\.html|(?:src|node_modules\/three\/(?:build|examples\/jsm))\/[a-zA-Z0-9_./-]+\.(?:css|js))$/.test(path)||path.includes('..'))throw Error();
    const data=await readFile(new URL('.'+path,import.meta.url));
    res.writeHead(200,{'Content-Type':({'js':'text/javascript','css':'text/css','html':'text/html'})[path.split('.').at(-1)]+'; charset=utf-8','Cache-Control':'no-cache'});
    res.end(data);
  }catch{res.writeHead(404);res.end()}
});
const open=()=>{if(process.argv.includes('--open'))execFile('explorer.exe',[root+'/'],{windowsHide:true},()=>{})};
server.on('error',async err=>{
  if(err.code==='EADDRINUSE'&&await fetch(root).then(r=>r.text()).then(t=>t.includes('产线智设')).catch(()=>false)){open();return}
  console.error(err.message);process.exitCode=1;
});
server.listen(4276,'127.0.0.1',()=>{console.log('产线智设 V18.76  '+root+'   Ctrl+C 停止服务');open()});





