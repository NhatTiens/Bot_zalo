import {ArgumentsHost,Catch,ExceptionFilter,HttpException} from '@nestjs/common';
import type {Request,Response} from 'express';
import {ContractError,errorBody,requestId} from '../foundation/contracts';
import {IdentityError} from '../auth/security';
@Catch()
export class SafeErrorFilter implements ExceptionFilter {
  catch(exception:unknown,host:ArgumentsHost){
    const ctx=host.switchToHttp();const res=ctx.getResponse<Response>();const req=ctx.getRequest<Request>();
    const id=String(res.getHeader('X-Request-Id')??requestId());
    const status=(exception instanceof ContractError||exception instanceof IdentityError)?exception.status:exception instanceof HttpException?exception.getStatus():500;
    const body=errorBody(status,id,(exception instanceof ContractError||exception instanceof IdentityError)?exception.code:undefined,(exception instanceof ContractError||exception instanceof IdentityError)?exception.message:undefined);
    if(status>=500)console.error(JSON.stringify({event:'http_error',method:req.method,status,requestId:id}));
    if(!res.headersSent){res.setHeader('X-Request-Id',id);res.status(status).json(body);}
  }
}
