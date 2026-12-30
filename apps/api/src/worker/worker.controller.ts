import {Controller,Get,Post,Put,Headers,Body,Query,Req,Param} from '@nestjs/common';
import {ApiTags,ApiBearerAuth,ApiHeader} from '@nestjs/swagger';
import type {Request} from 'express';
import {IdentityService} from '../auth/identity.service';
import {WorkerService} from './worker.service';
@ApiTags('tutor-worker') @ApiBearerAuth() @ApiHeader({name:'X-Workspace-Id',required:true})
@Controller({path:'tutor-worker',version:'1'})
export class WorkerController {
 constructor(private readonly service:WorkerService,private readonly identity:IdentityService){}
 private auth(r:Request){this.identity.limit(r.socket.remoteAddress??'unknown','protected');return r.headers.authorization;}
 @Get('operations') operations(@Req() r:Request,@Headers('x-workspace-id') w:unknown){return this.service.operations(this.auth(r),w);}
 @Get('control') get(@Req() r:Request,@Headers('x-workspace-id') w:unknown){return this.service.get(this.auth(r),w);}
 @Put('control') set(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Headers('if-match') v:string|undefined,@Body() b:unknown){return this.service.set(this.auth(r),w,b,v);}
 @Post('jobs') enqueue(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Body() b:unknown){return this.service.enqueue(this.auth(r),w,b);}
 @Get('jobs') jobs(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Query('limit') l:unknown,@Query('cursor') c:unknown){return this.service.list(this.auth(r),w,l,c);}
 @Get('inbox') inbox(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Query('limit') l:unknown,@Query('cursor') c:unknown){return this.service.list(this.auth(r),w,l,c,true);}
 @Post('inbox/:id/read') read(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Param('id') id:string){return this.service.read(this.auth(r),w,id);}
}
