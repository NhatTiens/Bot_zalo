// Generate native shells using the installed Flutter SDK. Never overwrite existing platform code.
import {spawnSync} from 'node:child_process';
import {mkdtempSync,rmSync,cpSync,existsSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
const mobile=fileURLToPath(new URL('../apps/mobile/',import.meta.url));
const targets=['android','ios'];
export function patchAndroid(dir){
 const main=join(dir,'app/src/main/AndroidManifest.xml');
 let x=readFileSync(main,'utf8');
 if(!x.includes('<application')||!x.includes('</manifest>'))throw Error('Unexpected Android manifest');
 if(!x.includes('android.permission.INTERNET'))x=x.replace('<application','<uses-permission android:name="android.permission.INTERNET"/>\n    <application');
 if(/android:(allowBackup|usesCleartextTraffic)=/.test(x))throw Error('Review generated Android security attributes');
 x=x.replace('<application','<application android:allowBackup="false" android:usesCleartextTraffic="false"');writeFileSync(main,x);
 const debug=join(dir,'app/src/debug/AndroidManifest.xml');
 mkdirSync(join(dir,'app/src/debug'),{recursive:true});
 writeFileSync(debug,`<manifest xmlns:android="http://schemas.android.com/apk/res/android" xmlns:tools="http://schemas.android.com/tools">\n  <uses-permission android:name="android.permission.INTERNET"/>\n  <application android:usesCleartextTraffic="true" tools:replace="android:usesCleartextTraffic"/>\n</manifest>\n`);
 const k=join(dir,'app/build.gradle.kts'),g=join(dir,'app/build.gradle');
 if(existsSync(k)){const s=readFileSync(k,'utf8');if(!s.includes('minSdk = flutter.minSdkVersion'))throw Error('Review generated minSdk');writeFileSync(k,s.replace('minSdk = flutter.minSdkVersion','minSdk = maxOf(23, flutter.minSdkVersion)'));}
 else if(existsSync(g)){const s=readFileSync(g,'utf8');if(!/minSdkVersion\s+flutter.minSdkVersion/.test(s))throw Error('Review generated minSdk');writeFileSync(g,s.replace(/minSdkVersion\s+flutter.minSdkVersion/,'minSdkVersion Math.max(23, flutter.minSdkVersion)'));}
 else throw Error('Missing Android app Gradle config');
}
export function patchIos(dir){
 // Keep ATS default (HTTPS required for physical devices). No arbitrary network exceptions.
 const p=join(dir,'Runner.xcodeproj/project.pbxproj');let s=readFileSync(p,'utf8');
 if(!s.includes('INFOPLIST_FILE = Runner/Info.plist;')||s.includes('CODE_SIGN_ENTITLEMENTS = Runner/Runner.entitlements;'))throw Error('Review generated iOS signing configuration');
 s=s.replaceAll('INFOPLIST_FILE = Runner/Info.plist;','CODE_SIGN_ENTITLEMENTS = Runner/Runner.entitlements;\n\t\t\t\tINFOPLIST_FILE = Runner/Info.plist;');writeFileSync(p,s);
 writeFileSync(join(dir,'Runner/Runner.entitlements'),`<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0"><dict><key>keychain-access-groups</key><array/></dict></plist>\n`);
}
export function init(){
 if(targets.some(t=>existsSync(join(mobile,t)))){
  if(targets.every(t=>existsSync(join(mobile,t)))&&existsSync(join(mobile,'.g8-native-generated'))){console.log('Native shells already initialized; no changes.');return;}
  throw Error('Existing/incomplete native folders; review manually. No overwrite.');
 }
 const temp=mkdtempSync(join(tmpdir(),'zat-mobile-'));
 const copied=[];
 try{
  const r=spawnSync('flutter',['create','--platforms=android,ios','--org','com.zaloautotutor.dev','--project-name','zalo_auto_tutor','--no-pub','--empty','.'],{cwd:temp,stdio:'inherit',shell:process.platform==='win32'});
  if(r.status!==0)throw Error('flutter create failed. Install Flutter and run flutter doctor.');
  patchAndroid(join(temp,'android'));patchIos(join(temp,'ios'));
  for(const t of targets){cpSync(join(temp,t),join(mobile,t),{recursive:true,errorOnExist:true,force:false});copied.push(t);}
  if(existsSync(join(temp,'.metadata'))&&!existsSync(join(mobile,'.metadata'))){cpSync(join(temp,'.metadata'),join(mobile,'.metadata'));copied.push('.metadata');}
  writeFileSync(join(mobile,'.g8-native-generated'),'Generated locally using Flutter SDK; review and commit native shells.\n',{flag:'wx'});
  console.log('Native Android/iOS shells generated. Run flutter pub get, analyze and tests.');
 }catch(e){for(const t of copied)rmSync(join(mobile,t),{recursive:true,force:true});throw e;}
 finally{rmSync(temp,{recursive:true,force:true});}
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1])init();
