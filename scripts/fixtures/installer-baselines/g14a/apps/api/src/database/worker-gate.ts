import type {Prisma} from '@prisma/client';
import {ContractError} from '../foundation/contracts';
// Must run inside the same interactive transaction as the protected operation.
export async function globalWorkerAllowed(tx:Prisma.TransactionClient):Promise<boolean>{
 const rows=await tx.$queryRaw<Array<{allowed:boolean}>>`SELECT ops_worker_gate.allowed() AS allowed`;
 return rows.length===1&&rows[0]?.allowed===true;
}
export async function requireGlobalWorker(tx:Prisma.TransactionClient):Promise<void>{
 if(!await globalWorkerAllowed(tx))throw new ContractError(409,'GLOBAL_WORKER_PAUSED','Worker is paused by system administration');
}
