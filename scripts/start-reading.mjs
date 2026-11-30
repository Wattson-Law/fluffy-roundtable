import { existsSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';

// Local exhibition only: the Next server always binds to loopback, not a LAN or public tunnel.
const root=resolve(dirname(fileURLToPath(import.meta.url)), '..');
const config=resolve(process.env.FLUFFY_LOCAL_CONFIG_DIR || root);
for(const file of ['.env.development.local','.env.local']) {
  const source=join(config,file);
  if (existsSync(source)) process.loadEnvFile(source);
}
if (!process.env.ZHIHU_ACCESS_SECRET && !process.env.ZHIHU_CLI_PATH && process.platform==='win32' && process.env.LOCALAPPDATA) {
  const official=join(process.env.LOCALAPPDATA,'ZhihuCLI','current','zhihu-cli.exe');
  if(existsSync(official)) process.env.ZHIHU_CLI_PATH=official;
}
const port=Number(process.env.FLUFFY_LOCAL_PORT || 3100);
if(!Number.isInteger(port) || port<1 || port>65535) throw Error('Invalid local port');
const next=createRequire(import.meta.url).resolve('next/dist/bin/next');
const app=spawn(process.execPath,[next,'dev','--webpack','--hostname','127.0.0.1','--port',String(port)],{cwd:root,stdio:'inherit',windowsHide:true});
for(const sig of ['SIGINT','SIGTERM']) process.on(sig,()=>app.kill(sig));
app.on('error',()=>{ console.error('Could not start the local reading product.'); process.exitCode=1; });
app.on('exit',code=>{process.exitCode=code??1;});
