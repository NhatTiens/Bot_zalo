import {Controller,Get,Post,Put,Delete,Req,Headers,Body,HttpCode} from '@nestjs/common';
import type {Request} from 'express';
import {IdentityService} from '../auth/identity.service';
import {WorkerService} from '../worker/worker.service';
import {fields} from '../auth/security';
import {ContractError} from '../foundation/contracts';
import {signedZalo,zaloConfig} from './rules';
import {oaDirectConfig,signedOaDirect} from './oa-direct';
@Controller({path:'integrations',version:'1'})
export class IntegrationController {
 constructor(private readonly worker:WorkerService,private readonly identity:IdentityService){}
 private auth(r:Request){this.identity.limit(r.socket.remoteAddress??'unknown','protected');return r.headers.authorization;}
 @Get('zalo/personal') personal(@Req() r:Request,@Headers('x-workspace-id') w:unknown){return this.worker.personalView(this.auth(r),w);}
 @Post('zalo/personal') @HttpCode(200) personalControl(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Body() b:unknown){return this.worker.personalControl(this.auth(r),w,b);}
 @Get('status') status(@Req() r:Request,@Headers('x-workspace-id') w:unknown){return this.worker.integrationStatus(this.auth(r),w);}
 @Get('zalo/pilot') pilot(@Req() r:Request,@Headers('x-workspace-id') w:unknown){return this.worker.pilotStatus(this.auth(r),w);}
 @Put('push/device') register(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Body() b:unknown){return this.worker.registerPush(this.auth(r),w,b);}
 @Delete('push/device') revoke(@Req() r:Request,@Headers('x-workspace-id') w:unknown){return this.worker.revokePush(this.auth(r),w);}
 @Post('zalo/oa/poll') @HttpCode(200) oaPoll(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Body() b:unknown){fields(b,[]);return this.worker.pollOaDirect(this.auth(r),w);}
 @Post('zalo/oa/webhook') @HttpCode(200) async oaWebhook(@Req() r:Request){
  this.identity.limit(r.socket.remoteAddress??'unknown','protected');
  const cfg=oaDirectConfig(process.env);if(!cfg||cfg.mode!=='WEBHOOK')throw new ContractError(404,'NOT_FOUND','Resource not found');
  const input=signedOaDirect((r as Request & {rawBody?:Buffer}).rawBody!,r.headers['x-zevent-signature'],cfg);
  if(!input)return {accepted:true,ignored:true};
  const result=await this.worker.enqueueOaDirect(cfg.actor,input);return {accepted:true,duplicate:result.duplicate};
 }
 @Post('zalo/webhook') @HttpCode(200) async webhook(@Req() r:Request){
  this.identity.limit(r.socket.remoteAddress??'unknown','protected');
  const cfg=zaloConfig(process.env);if(!cfg)throw new ContractError(404,'NOT_FOUND','Resource not found');
  const input=signedZalo((r as Request & {rawBody?:Buffer}).rawBody!,r.headers['x-zevent-signature'],cfg);
  if(!input)return {accepted:true,ignored:true};
  // Authenticated provider, fixed server-side actor; never trust workspace from webhook.
  const result=await this.worker.enqueueZalo(cfg.actor,input);return {accepted:true,duplicate:result.duplicate};
 }
}
