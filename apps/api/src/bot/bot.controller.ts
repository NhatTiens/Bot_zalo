import {Controller,Get,Post,Put,Headers,Body,Query,Req} from '@nestjs/common';
import {ApiTags,ApiBearerAuth,ApiHeader} from '@nestjs/swagger';
import type {Request} from 'express';
import {IdentityService} from '../auth/identity.service';
import {BotService} from './bot.service';
@ApiTags('tutor-bot') @ApiBearerAuth() @ApiHeader({name:'X-Workspace-Id',required:true})
@Controller({path:'tutor-bot',version:'1'})
export class BotController {
 constructor(private readonly service:BotService,private readonly identity:IdentityService){}
 private auth(r:Request){this.identity.limit(r.socket.remoteAddress??'unknown','protected');return r.headers.authorization;}
 @Get('config') config(@Req() r:Request,@Headers('x-workspace-id') w:unknown){return this.service.getConfig(this.auth(r),w);}
 @Put('config') setConfig(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Headers('if-match') v:string|undefined,@Body() b:unknown){return this.service.setConfig(this.auth(r),w,b,v);}
 @Post('stop') stop(@Req() r:Request,@Headers('x-workspace-id') w:unknown){return this.service.stop(this.auth(r),w);}
 @Post('simulate') simulate(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Body() b:unknown){return this.service.simulate(this.auth(r),w,b);}
 @Post('history') record(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Body() b:unknown){return this.service.record(this.auth(r),w,b);}
 @Get('history') history(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Query('limit') l:unknown,@Query('cursor') c:unknown){return this.service.history(this.auth(r),w,l,c);}
 @Post('draft') draft(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Body() b:unknown){return this.service.createDraft(this.auth(r),w,b);}
}
