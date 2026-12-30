import {forgetPhone} from '../../apps/phone-pwa/store.mjs';
import {check,fresh,slotId,backups,readBackup} from './storage.mjs';
import {checkRuntime,initialize,identity,migrate,quarantine,requireEmpty} from './database.mjs';

// Opening an existing profile never creates a volume or a new owner.
export function lifecycle({root,mode,store,driver}){
 const required=()=>{const s=store.load();check(s?.active,'NO_SAVED_PROFILE');return s;};
 async function existing(s,slot,task){
  const db=await driver.open(s,slot,false);
  try{
   const {actor,pending}=await identity(db,s);
   const copies=backups(root,s,db);
   if(pending){await copies.run();await migrate(db);await identity(db,s);}
   await checkRuntime(db);
   return await task({db,actor,copies,s});
  }finally{await db.close();}
 }
 async function candidate(s,setup){
  const id=slotId(),db=await driver.open(s,id,true);
  try{
   await requireEmpty(db);
   await setup(db);
   const {pending}=await identity(db,s);
   if(pending){await migrate(db);await identity(db,s);}
   await checkRuntime(db);
  }finally{await db.close();}
  // A crash anywhere before this atomic rename leaves the original profile active.
  forgetPhone(root);
  store.save({...s,active:id,previous:s.active});
 }
 return {
  current:required,
  async setup(password){
   check(!store.load(),'PROFILE_ALREADY_EXISTS');
   check(typeof password==='string'&&password.length>=12&&password.length<=128,'PASSWORD_LENGTH');
   const s=fresh(mode);
   await candidate(s,async db=>{await migrate(db);await initialize(db,s,password);});
  },
  async use(task){
   const s=required();return existing(s,s.active,task);
  },
  verify(file){return readBackup(file,required()).manifest;},
  async restore(file,recovery){
   const s=store.load()??fresh(mode,recovery??'');
   const {dump}=readBackup(file,s);  // Verify before allocating any resources.
   await candidate(s,async db=>{
    await db.restore(dump);await identity(db,s);await quarantine(db);
   });
  },
  async rollback(){
   const s=required();check(s.previous,'NO_PREVIOUS_VOLUME');
   await existing(s,s.previous,async({db})=>quarantine(db));
   forgetPhone(root);
   store.save({...s,active:s.previous,previous:s.active});
  },
  async reset(password){
   check(typeof password==='string'&&password.length>=12&&password.length<=128,'PASSWORD_LENGTH');
   const s=required();
   await existing(s,s.active,async({db,copies})=>{
    await copies.run(true);
    forgetPhone(root);
    await quarantine(db,{resetPassword:password});
   });
  }
 };
}
