import {execFileSync,spawnSync} from 'node:child_process';
import {mkdirSync,rmSync,writeFileSync} from 'node:fs';
import {homedir} from 'node:os';
import {dirname,join} from 'node:path';
import {Trouble} from './store.mjs';

const label='com.happytohelp.desk-watch',mark=`# ${label}`;
const plist=join(homedir(),'Library','LaunchAgents',label+'.plist'),domain=`gui/${process.getuid?.()}`;
const xml=text=>text.replace(/[&<>]/g,sign=>({'&':'&amp;','<':'&lt;','>':'&gt;'})[sign]);
const strings=list=>list.map(text=>`<string>${xml(text)}</string>`).join('');
const quiet=(command,args,input)=>spawnSync(command,args,{encoding:'utf8',input});

const launchd={
 set(command,minutes){
  mkdirSync(dirname(plist),{recursive:true});
  writeFileSync(plist,`<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict><key>Label</key><string>${label}</string><key>ProgramArguments</key><array>${strings(command)}</array>
<key>StartInterval</key><integer>${minutes*60}</integer><key>RunAtLoad</key><true/></dict></plist>
`);
  quiet('launchctl',['bootout',`${domain}/${label}`]);
  const {status,stderr}=quiet('launchctl',['bootstrap',domain,plist]);
  if(status!==0){rmSync(plist,{force:true});throw new Trouble(`This Mac did not take the timer: ${stderr.trim()}`);}
 },
 remove(){const was=launchd.on();if(was)quiet('launchctl',['bootout',`${domain}/${label}`]);rmSync(plist,{force:true});return was;},
 on:()=>quiet('launchctl',['print',`${domain}/${label}`]).status===0,
};
// In a crontab a percent sign ends the command, so it is escaped, and so is a quote in a path.
const word=text=>`'${text.replaceAll("'",`'\\''`).replaceAll('%','\\%')}'`;
const lines=()=>{const {status,stdout}=quiet('crontab',['-l']);return status===0?stdout.split('\n').filter((line,index,all)=>line||index<all.length-1):[];};
const cron={
 save(all){const {status,error,stderr}=quiet('crontab',['-'],all.map(line=>line+'\n').join(''));if(status!==0)throw new Trouble(`This computer did not take the timer: ${error?.code==='ENOENT'?'it has no crontab command':stderr.trim()}.`);},
 set(command,minutes){cron.save([...lines().filter(line=>!line.endsWith(mark)),`${minutes===60?'0':`*/${minutes}`} * * * * ${command.map(word).join(' ')} >/dev/null 2>&1 ${mark}`]);},
 remove(){const all=lines(),rest=all.filter(line=>!line.endsWith(mark));if(rest.length===all.length)return false;cron.save(rest);return true;},
 on:()=>lines().some(line=>line.endsWith(mark)),
};
/** The timer that the computer itself has. */
export function timer(){
 if(process.platform==='darwin')return launchd;
 if(process.platform==='linux')return cron;
 throw new Trouble('This program sets a timer on macOS and Linux only. On another system let its own scheduler run the command look.');
}
/** One line on the screen of whoever sits there. Without a screen there is only status. */
export function tell(text){
 const [command,args]=process.platform==='darwin'?['osascript',['-e','on run argv','-e','display notification (item 1 of argv) with title "HappyToHelp"','-e','end run',text]]:['notify-send',['HappyToHelp',text]];
 try{execFileSync(command,args,{stdio:'ignore',timeout:10_000});return true;}catch{return false;}
}
