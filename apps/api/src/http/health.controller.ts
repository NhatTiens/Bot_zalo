import {Controller,Get,Res,Version} from '@nestjs/common';
import {ApiOkResponse,ApiServiceUnavailableResponse,ApiTags} from '@nestjs/swagger';
import type {Response} from 'express';
import {PrismaService} from '../database/prisma.service';
import {metadata,errorBody,requestId} from '../foundation/contracts';
const errorSchema={type:'object',required:['code','message','requestId'],additionalProperties:false,properties:{code:{type:'string'},message:{type:'string'},requestId:{type:'string'}}};
const healthSchema={type:'object',required:['status'],additionalProperties:false,properties:{status:{type:'string',enum:['ok','not_ready']}}};
@ApiTags('foundation')
@Controller()
export class HealthController {
  constructor(private readonly db:PrismaService){}
  @Get('health/live') @ApiOkResponse({schema:healthSchema})
  live(){return {status:'ok'};}
  @Get('health/ready') @ApiOkResponse({schema:healthSchema}) @ApiServiceUnavailableResponse({schema:errorSchema})
  async ready(@Res({passthrough:true}) res:Response){
    let timer:ReturnType<typeof setTimeout>|undefined;
    try {
      const ok=await Promise.race([this.db.ready(),new Promise<boolean>(resolve=>{timer=setTimeout(()=>resolve(false),2500);})]);
      res.status(ok?200:503);return ok?{status:'ok'}:errorBody(503,String(res.getHeader('X-Request-Id')??requestId()));
    } catch {res.status(503);return errorBody(503,String(res.getHeader('X-Request-Id')??requestId()));} finally {if(timer)clearTimeout(timer);}
  }
  @Get('meta') @Version('1')
  @ApiOkResponse({schema:{type:'object',properties:{version:{type:'string'},phase:{type:'string'},productionReady:{type:'boolean'},integration:{type:'object',properties:{provider:{type:'string'},mode:{type:'string'},externalActions:{type:'boolean'}}}}}})
  meta(){return metadata;}
}
