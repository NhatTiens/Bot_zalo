import {Controller,Get,Post,Put,Delete,Headers,Body,Param,Query,Req} from '@nestjs/common';
import {ApiTags,ApiBearerAuth,ApiHeader} from '@nestjs/swagger';
import type {Request} from 'express';
import {IdentityService} from '../auth/identity.service';
import {CalendarService} from './calendar.service';
@ApiTags('calendar') @ApiBearerAuth() @ApiHeader({name:'X-Workspace-Id',required:true})
@Controller({path:'calendar',version:'1'})
export class CalendarController {
 constructor(private readonly service:CalendarService,private readonly identity:IdentityService){}
 private auth(r:Request){this.identity.limit(r.socket.remoteAddress??'unknown','protected');return r.headers.authorization;}
 @Get('rules') rules(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Query('limit') l:unknown,@Query('cursor') c:unknown){return this.service.listRules(this.auth(r),w,l,c);}
 @Get('rules/:id') rule(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Param('id') id:string){return this.service.getRule(this.auth(r),w,id);}
 @Post('rules') createRule(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Headers('if-match') v:string|undefined,@Headers('idempotency-key') k:string|undefined,@Body() b:unknown){return this.service.writeRule(this.auth(r),w,b,v,k);}
 @Put('rules/:id') updateRule(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Param('id') id:string,@Headers('if-match') v:string|undefined,@Headers('idempotency-key') k:string|undefined,@Body() b:unknown){return this.service.writeRule(this.auth(r),w,b,v,k,id);}
 @Delete('rules/:id') archiveRule(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Param('id') id:string,@Headers('if-match') v:string|undefined,@Headers('idempotency-key') k:string|undefined,@Body() b:unknown){return this.service.writeRule(this.auth(r),w,b,v,k,id,true);}
 @Get('busy') busys(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Query('limit') l:unknown,@Query('cursor') c:unknown){return this.service.listBusy(this.auth(r),w,l,c);}
 @Get('busy/:id') busy(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Param('id') id:string){return this.service.getBusy(this.auth(r),w,id);}
 @Post('busy') createBusy(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Headers('idempotency-key') k:string|undefined,@Body() b:unknown){return this.service.createBusy(this.auth(r),w,b,k);}
 @Put('busy/:id') updateBusy(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Param('id') id:string,@Headers('if-match') v:string|undefined,@Body() b:unknown){return this.service.updateBusy(this.auth(r),w,id,b,v);}
 @Delete('busy/:id') archiveBusy(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Param('id') id:string,@Headers('if-match') v:string|undefined,@Headers('idempotency-key') k:string|undefined){return this.service.archiveBusy(this.auth(r),w,id,v,k);}
 @Get('events') events(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Query('from') f:unknown,@Query('until') u:unknown){return this.service.events(this.auth(r),w,f,u);}
 @Get('lessons') lessons(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Query('from') f:unknown,@Query('until') u:unknown){return this.service.events(this.auth(r),w,f,u,true);}
 @Post('check') check(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Body() b:unknown){return this.service.check(this.auth(r),w,b);}
 @Post('availability') availability(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Body() b:unknown){return this.service.availability(this.auth(r),w,b);}
 @Put('lessons/:id/attendance') attendance(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Param('id') id:string,@Headers('if-match') v:string|undefined,@Body() b:unknown){return this.service.attendance(this.auth(r),w,id,b,v);}
 @Post('makeups') makeup(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Headers('if-match') v:string|undefined,@Headers('idempotency-key') k:string|undefined,@Body() b:unknown){return this.service.makeup(this.auth(r),w,b,v,k);}
 @Put('makeups/:id/attendance') makeupAttendance(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Param('id') id:string,@Headers('if-match') v:string|undefined,@Body() b:unknown){return this.service.updateMakeup(this.auth(r),w,id,b,v);}
 @Delete('makeups/:id') cancelMakeup(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Param('id') id:string,@Headers('if-match') v:string|undefined){return this.service.updateMakeup(this.auth(r),w,id,undefined,v,true);}
 @Get('reservations') reservations(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Query('limit') l:unknown,@Query('cursor') c:unknown){return this.service.listReservations(this.auth(r),w,l,c);}
 @Post('reservations') reserve(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Headers('idempotency-key') k:string|undefined,@Body() b:unknown){return this.service.createReservation(this.auth(r),w,b,k);}
 @Delete('reservations/:id') release(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Param('id') id:string,@Headers('if-match') v:string|undefined,@Headers('idempotency-key') k:string|undefined){return this.service.release(this.auth(r),w,id,v,k);}
}
