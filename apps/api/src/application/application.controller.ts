import {Controller,Get,Post,Headers,Body,Query,Req,Param} from '@nestjs/common';
import {ApiTags,ApiBearerAuth,ApiHeader} from '@nestjs/swagger';
import type {Request} from 'express';
import {IdentityService} from '../auth/identity.service';
import {ApplicationService} from './application.service';
@ApiTags('tutor-applications') @ApiBearerAuth() @ApiHeader({name:'X-Workspace-Id',required:true})
@Controller({path:'tutor-applications',version:'1'})
export class ApplicationController {
 constructor(private readonly service:ApplicationService,private readonly identity:IdentityService){}
 private auth(r:Request){this.identity.limit(r.socket.remoteAddress??'unknown','protected');return r.headers.authorization;}
 @Post() submit(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Body() b:unknown){return this.service.submit(this.auth(r),w,b);}
 @Get() list(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Query('limit') l:unknown,@Query('cursor') c:unknown){return this.service.list(this.auth(r),w,l,c);}
 @Get(':id') get(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Param('id') id:string){return this.service.get(this.auth(r),w,id);}
 @Post(':id/renew') renew(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Param('id') id:string,@Headers('if-match') v:string|undefined,@Body() b:unknown){return this.service.renew(this.auth(r),w,id,v,b);}
 @Post(':id/cancel') cancel(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Param('id') id:string,@Headers('if-match') v:string|undefined,@Body() b:unknown){return this.service.cancel(this.auth(r),w,id,v,b);}
 @Post(':id/assign') assign(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Param('id') id:string,@Headers('if-match') v:string|undefined,@Body() b:unknown){return this.service.assign(this.auth(r),w,id,v,b);}
 @Post(':id/fee-paid') paid(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Param('id') id:string,@Headers('if-match') v:string|undefined,@Body() b:unknown){return this.service.paid(this.auth(r),w,id,v,b);}
}
