import {Body,Controller,Get,Headers,Post,Req} from '@nestjs/common';
import {ApiTags,ApiBearerAuth,ApiHeader} from '@nestjs/swagger';
import type {Request} from 'express';
import type {Prisma} from '@prisma/client';
import {IdentityService} from '../auth/identity.service';
import {ContractError} from '../foundation/contracts';
import {parseOrder,sameQuote,orderState,type Kind,type OrderInput} from './rules';
import {subscriptionSnapshot} from '../subscription/access';
type Tx=Prisma.TransactionClient;
type Row=OrderInput&{baseVersion:number;createdAt:Date;expiresAt:Date;settled:boolean;entitlementVersion:number|null;entitlementExpiresAt:Date|null;now:Date};
function dto(r:Row){return {requestId:r.requestId,plan:r.plan,days:r.days,amountVnd:r.amountVnd,priceVersion:r.priceVersion,baseVersion:r.baseVersion,createdAt:r.createdAt.toISOString(),expiresAt:r.expiresAt.toISOString(),status:orderState(r.settled,r.expiresAt,r.now),entitlementVersion:r.entitlementVersion,entitlementExpiresAt:r.entitlementExpiresAt?.toISOString()??null,simulationOnly:true};}
async function list(tx:Tx,wid:string){return tx.$queryRaw<Row[]>`SELECT request_id AS "requestId",plan,days,amount_vnd AS "amountVnd",price_version AS "priceVersion",base_version AS "baseVersion",created_at AS "createdAt",expires_at AT TIME ZONE 'UTC' AS "expiresAt",settlement_id IS NOT NULL AS settled,entitlement_version AS "entitlementVersion",entitlement_expires_at AS "entitlementExpiresAt",clock_timestamp() AS now FROM ops_billing.orders WHERE workspace_id=${wid}::uuid ORDER BY created_at DESC,request_id DESC LIMIT 100`;}
async function one(tx:Tx,wid:string,id:string){return (await tx.$queryRaw<Row[]>`SELECT request_id AS "requestId",plan,days,amount_vnd AS "amountVnd",price_version AS "priceVersion",base_version AS "baseVersion",created_at AS "createdAt",expires_at AT TIME ZONE 'UTC' AS "expiresAt",settlement_id IS NOT NULL AS settled,entitlement_version AS "entitlementVersion",entitlement_expires_at AS "entitlementExpiresAt",clock_timestamp() AS now FROM ops_billing.orders WHERE workspace_id=${wid}::uuid AND request_id=${id}::uuid`)[0];}
function conflict(){return new ContractError(409,'BILLING_CONFLICT','Quote or entitlement changed; refresh before creating a new order');}
@ApiTags('billing-pilot') @ApiBearerAuth()
@Controller({path:'billing',version:'1'})
export class BillingController{
 constructor(private readonly identity:IdentityService){}
 private auth(r:Request){this.identity.limit(r.socket.remoteAddress??'unknown','protected');return r.headers.authorization;}
 private scope<T>(r:Request,w:unknown,kind:Kind,fn:(tx:Tx,a:{wid:string;uid:string})=>Promise<T>){const auth=this.auth(r);return kind==='PERSONAL'?this.identity.withPersonalWorkspace(auth,w,fn):this.identity.withOrgWorkspace(auth,w,(tx,a)=>{if(a.role!=='OWNER')throw new ContractError(403,'FORBIDDEN','Organization owner required');return fn(tx,a);});}
 private view(r:Request,w:unknown,kind:Kind){return this.scope(r,w,kind,async(tx,a)=>{const prices=await tx.$queryRaw<Array<{plan:string;days:number;amountVnd:number;priceVersion:number}>>`SELECT plan,days,amount_vnd AS "amountVnd",version AS "priceVersion" FROM ops_billing.prices WHERE enabled AND ((${kind}='PERSONAL' AND plan='TUTOR_PRO') OR (${kind}='ORG' AND plan IN ('INTERMEDIARY','CENTER'))) ORDER BY plan,days`;return {simulationOnly:true,checkoutEnabled:false,prices,subscription:await subscriptionSnapshot(tx,a.wid,kind),items:(await list(tx,a.wid)).map(dto),limit:100};});}
 private create(r:Request,w:unknown,kind:Kind,body:unknown){return this.scope(r,w,kind,async(tx,a)=>{
   let b:OrderInput;try{b=parseOrder(kind,body);}catch{throw new ContractError(400,'INVALID_ORDER','Invalid order or quote');}
   const old=await one(tx,a.wid,b.requestId);if(old){if(!sameQuote(old,b))throw conflict();return dto(old);}
   const s=await subscriptionSnapshot(tx,a.wid,kind);if(s.status==='ACTIVE'&&s.assignedPlan!==b.plan)throw conflict();
   const counts=await tx.$queryRaw<Array<{total:number;pending:number}>>`SELECT count(*)::integer AS total,count(*) FILTER(WHERE settlement_id IS NULL AND expires_at>(clock_timestamp() AT TIME ZONE 'UTC'))::integer AS pending FROM ops_billing.orders WHERE workspace_id=${a.wid}::uuid`;
   if(!counts[0]||counts[0].total>=500||counts[0].pending>=3)throw new ContractError(409,'BILLING_LIMIT','Pilot order limit reached');
   const n=await tx.$executeRaw`INSERT INTO ops_billing.orders(workspace_id,request_id,created_by,plan,days,amount_vnd,price_version,base_version) SELECT ${a.wid}::uuid,${b.requestId}::uuid,${a.uid}::uuid,p.plan,p.days,p.amount_vnd,p.version,${s.version}::integer FROM ops_billing.prices p WHERE p.plan=${b.plan} AND p.days=${b.days}::integer AND p.version=${b.priceVersion}::integer AND p.amount_vnd=${b.amountVnd}::integer AND p.enabled`;
   if(n!==1)throw conflict();const row=await one(tx,a.wid,b.requestId);if(!row)throw Error('Order unavailable');return dto(row);
 });}
 @Get('personal') @ApiHeader({name:'X-Workspace-Id',required:true}) personal(@Req() r:Request,@Headers('x-workspace-id') w:unknown){return this.view(r,w,'PERSONAL');}
 @Get('organization') @ApiHeader({name:'X-Workspace-Id',required:true}) org(@Req() r:Request,@Headers('x-workspace-id') w:unknown){return this.view(r,w,'ORG');}
 @Post('personal/orders') @ApiHeader({name:'X-Workspace-Id',required:true}) personalOrder(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Body() body:unknown){return this.create(r,w,'PERSONAL',body);}
 @Post('organization/orders') @ApiHeader({name:'X-Workspace-Id',required:true}) orgOrder(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Body() body:unknown){return this.create(r,w,'ORG',body);}
}
