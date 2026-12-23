import 'reflect-metadata';
import {NestFactory} from '@nestjs/core';
import {RequestMethod,ValidationPipe,VERSION_NEUTRAL,VersioningType,INestApplication} from '@nestjs/common';
import {DocumentBuilder,SwaggerModule} from '@nestjs/swagger';
import express,{Request,Response,NextFunction} from 'express';
import helmet from 'helmet';
import {AppModule} from './app.module';
import {SafeErrorFilter} from './http/error.filter';
import {errorBody,requestId,metadata} from './foundation/contracts';
import {readConfig} from './foundation/config';
export function openapi(app:INestApplication){
  const document=SwaggerModule.createDocument(app,new DocumentBuilder().setTitle('Zalo Auto Tutor – Foundation').setVersion(metadata.version).setDescription('G15 controlled inbound pilot RC; not production-ready.').addBearerAuth({type:'http',scheme:'bearer'}).build());
  return document;
}
export async function createApp({shutdownHooks=true}:{shutdownHooks?:boolean}={}){
  const config=readConfig(process.env);
  const app=await NestFactory.create(AppModule,{logger:false,bodyParser:false,abortOnError:false});
  app.use((req:Request,res:Response,next:NextFunction)=>{
    const id=requestId(), started=Date.now();res.setHeader('X-Request-Id',id);res.setHeader('Cache-Control','no-store');
    res.on('finish',()=>console.log(JSON.stringify({event:'http_request',requestId:id,method:req.method,status:res.statusCode,durationMs:Date.now()-started})));
    next();
  });
  app.use(helmet());
  app.use(express.json({limit:'64kb',strict:true,inflate:false,verify:(req,_res,buf)=>{if(['/api/v1/integrations/zalo/webhook','/api/v1/integrations/zalo/oa/webhook'].includes(req.url?.split('?')[0]??''))(req as Request & {rawBody?:Buffer}).rawBody=Buffer.from(buf);}}));
  app.use((err:unknown,_req:Request,res:Response,next:NextFunction)=>{
    const type=(err as {type?:string}|null)?.type;
    if(type==='entity.parse.failed'||type==='entity.too.large') {const status=type==='entity.too.large'?413:400;res.status(status).json(errorBody(status,String(res.getHeader('X-Request-Id'))));return;}
    next(err);
  });
  app.setGlobalPrefix('api',{exclude:[{path:'health/live',method:RequestMethod.GET},{path:'health/ready',method:RequestMethod.GET}]});
  app.enableVersioning({type:VersioningType.URI,defaultVersion:VERSION_NEUTRAL});
  app.useGlobalFilters(new SafeErrorFilter());
  app.useGlobalPipes(new ValidationPipe({whitelist:true,forbidNonWhitelisted:true,transform:false,disableErrorMessages:true}));
  if(config.docsEnabled) SwaggerModule.setup('docs',app,openapi(app),{ui:false,raw:['json']});
  if(shutdownHooks)app.enableShutdownHooks();
  await app.init();return app;
}
