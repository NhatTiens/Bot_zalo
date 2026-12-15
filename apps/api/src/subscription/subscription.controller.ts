import {Controller,Get,Headers,Req} from '@nestjs/common';
import {ApiTags,ApiBearerAuth,ApiHeader} from '@nestjs/swagger';
import type {Request} from 'express';
import {IdentityService} from '../auth/identity.service';
import {catalog} from './rules';
import {subscriptionSnapshot} from './access';
@ApiTags('subscription') @ApiBearerAuth()
@Controller({path:'subscription',version:'1'})
export class SubscriptionController {
 constructor(private readonly identity:IdentityService){}
 private auth(r:Request){this.identity.limit(r.socket.remoteAddress??'unknown','protected');return r.headers.authorization;}
 @Get('catalog') async plans(@Req() r:Request){await this.identity.me(this.auth(r));return {items:catalog,pricesConfigured:false,checkoutEnabled:false,pilot:true};}
 @Get('personal') @ApiHeader({name:'X-Workspace-Id',required:true}) personal(@Req() r:Request,@Headers('x-workspace-id') w:unknown){return this.identity.withPersonalWorkspace(this.auth(r),w,(tx,a)=>subscriptionSnapshot(tx,a.wid,'PERSONAL'));}
 @Get('organization') @ApiHeader({name:'X-Workspace-Id',required:true}) organization(@Req() r:Request,@Headers('x-workspace-id') w:unknown){return this.identity.withOrgWorkspace(this.auth(r),w,(tx,a)=>subscriptionSnapshot(tx,a.wid,'ORG'));}
}
