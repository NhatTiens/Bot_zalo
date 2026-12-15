import {Body,Controller,Get,Post,Put,Patch,Delete,Headers,Param,Query,Req} from '@nestjs/common';
import {ApiTags,ApiBearerAuth,ApiHeader} from '@nestjs/swagger';
import type {Request} from 'express';
import {IdentityService} from '../auth/identity.service';
import {TutorService} from './tutor.service';
@ApiTags('tutor')
@ApiBearerAuth()
@ApiHeader({name:'X-Workspace-Id',required:true})
@Controller({version:'1'})
export class TutorController {
 constructor(private readonly service:TutorService,private readonly identity:IdentityService){}
 private auth(r:Request){this.identity.limit(r.socket.remoteAddress??'unknown','protected');return r.headers.authorization;}
 @Get('profile') getProfile(@Req() r:Request,@Headers('x-workspace-id') w:unknown){return this.service.getProfile(this.auth(r),w);}
 @Put('profile') putProfile(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Headers('if-match') v:string|undefined,@Body() b:unknown){return this.service.putProfile(this.auth(r),w,v,b);}
 @Get('students') listStudents(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Query('limit') limit:unknown,@Query('cursor') cursor:unknown,@Query('q') q:unknown,@Query('status') status:unknown){return this.service.listStudents(this.auth(r),w,limit,cursor,q,status);}
 @Post('students') createStudent(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Body() b:unknown,@Headers('idempotency-key') key:string|undefined){return this.service.createStudent(this.auth(r),w,b,key);}
 @Get('students/:id') getStudent(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Param('id') id:string){return this.service.getStudent(this.auth(r),w,id);}
 @Put('students/:id') putStudent(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Param('id') id:string,@Headers('if-match') v:string|undefined,@Body() b:unknown){return this.service.putStudent(this.auth(r),w,id,v,b);}
 @Delete('students/:id') archiveStudent(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Param('id') id:string,@Headers('if-match') v:string|undefined,@Headers('idempotency-key') key:string|undefined){return this.service.archiveStudent(this.auth(r),w,id,v,key);}
 @Get('classes') listClasses(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Query('limit') limit:unknown,@Query('cursor') cursor:unknown,@Query('q') q:unknown,@Query('status') status:unknown){return this.service.listClasses(this.auth(r),w,limit,cursor,q,status);}
 @Post('classes') createClass(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Body() b:unknown,@Headers('idempotency-key') key:string|undefined){return this.service.createClass(this.auth(r),w,b,key);}
 @Get('classes/:id') getClass(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Param('id') id:string){return this.service.getClass(this.auth(r),w,id);}
 @Put('classes/:id') putClass(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Param('id') id:string,@Headers('if-match') v:string|undefined,@Body() b:unknown){return this.service.putClass(this.auth(r),w,id,v,b);}
 @Delete('classes/:id') endClass(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Param('id') id:string,@Headers('if-match') v:string|undefined,@Headers('idempotency-key') key:string|undefined){return this.service.endClass(this.auth(r),w,id,v,key);}
 @Get('classes/:id/revisions') revisions(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Param('id') id:string,@Query('limit') limit:unknown,@Query('cursor') cursor:unknown){return this.service.revisions(this.auth(r),w,id,limit,cursor);}
 @Post('classes/:id/revisions') addRevision(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Param('id') id:string,@Headers('if-match') v:string|undefined,@Headers('idempotency-key') key:string|undefined,@Body() b:unknown){return this.service.addRevision(this.auth(r),w,id,v,key,b);}
 @Patch('classes/:id/status') setStatus(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Param('id') id:string,@Headers('if-match') v:string|undefined,@Headers('idempotency-key') key:string|undefined,@Body() b:unknown){return this.service.setStatus(this.auth(r),w,id,v,key,b);}
 @Get('classes/:id/status-history') statusHistory(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Param('id') id:string,@Query('limit') limit:unknown,@Query('cursor') cursor:unknown){return this.service.statusHistory(this.auth(r),w,id,limit,cursor);}
}
