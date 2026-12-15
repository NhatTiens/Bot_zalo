import {Body,Controller,Get,Post,Headers,Param,Req,StreamableFile} from '@nestjs/common';
import {ApiTags,ApiBearerAuth,ApiHeader} from '@nestjs/swagger';
import type {Request} from 'express';
import {IdentityService} from '../auth/identity.service';
import {DataService} from './data.service';
@ApiTags('data')
@ApiBearerAuth()
@ApiHeader({name:'X-Workspace-Id',required:true})
@Controller({version:'1',path:'data'})
export class DataController {
 constructor(private readonly service:DataService,private readonly identity:IdentityService){}
 private auth(r:Request){this.identity.limit(r.socket.remoteAddress??'unknown','protected');return r.headers.authorization;}
 @Post('export') async exportData(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Body() b:unknown){const result=await this.service.exportData(this.auth(r),w,b);if(result.format==='xlsx')return new StreamableFile(result.payload as Buffer,{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',disposition:'attachment; filename="tutor-export.xlsx"'});return result.payload;}
 @Post('privacy-export') async privacyExport(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Body() b:unknown){return (await this.service.exportData(this.auth(r),w,b,true)).payload;}
 @Post('import/preview') preview(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Body() b:unknown){return this.service.preview(this.auth(r),w,b);}
 @Post('import/apply') apply(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Body() b:unknown){return this.service.apply(this.auth(r),w,b);}
 @Get('privacy/requests/:id') requestStatus(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Param('id') id:string){return this.service.requestStatus(this.auth(r),w,id);}
}
