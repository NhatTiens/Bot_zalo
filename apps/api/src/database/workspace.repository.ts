import {Injectable} from '@nestjs/common';
import {Prisma} from '@prisma/client';
import {PrismaService} from './prisma.service';
import {assertUuid, ContractError} from '../foundation/contracts';
// Internal only. G3 MUST supply actor from verified authentication, not request body.
export type TrustedActor = Readonly<{userId:string}>;
@Injectable()
export class WorkspaceRepository {
  constructor(private readonly db:PrismaService){}
  async withMembership<T>(actor:TrustedActor, workspaceId:string, work:(tx:Prisma.TransactionClient,role:string)=>Promise<T>):Promise<T>{
    const wid=assertUuid(workspaceId), uid=assertUuid(actor.userId);
    return this.db.$transaction(async tx=>{
      await tx.$queryRaw`SELECT set_config('app.workspace_id', ${wid}, true)`;
      const membership=await tx.membership.findUnique({where:{workspaceId_userId:{workspaceId:wid,userId:uid}},select:{status:true,role:true}});
      if(!membership||membership.status!=='ACTIVE')throw new ContractError(404,'NOT_FOUND','Resource not found');
      const workspace=await tx.workspace.findUnique({where:{id:wid},select:{status:true}});
      if(workspace?.status!=='ACTIVE')throw new ContractError(404,'NOT_FOUND','Resource not found');
      // Callback must authorize individual action by role (G3); no provider calls in DB transaction.
      return work(tx,membership.role);
    },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable,maxWait:2000,timeout:5000});
  }
}
