import {Controller,Get,Post,Patch,Headers,Body,Param,Query,Req} from '@nestjs/common';
import {ApiTags,ApiBearerAuth,ApiHeader} from '@nestjs/swagger';
import type {Request} from 'express';
import {IdentityService} from '../auth/identity.service';
import {FinanceService} from './finance.service';
@ApiTags('finance') @ApiBearerAuth() @ApiHeader({name:'X-Workspace-Id',required:true})
@Controller({path:'finance',version:'1'})
export class FinanceController {
 constructor(private readonly service:FinanceService,private readonly identity:IdentityService){}
 private auth(r:Request){this.identity.limit(r.socket.remoteAddress??'unknown','protected');return r.headers.authorization;}
 @Get('preview') preview(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Query('classId') c:unknown,@Query('period') p:unknown){return this.service.preview(this.auth(r),w,c,p);}
 @Post('invoices/issue') issue(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Body() b:unknown){return this.service.issue(this.auth(r),w,b);}
 @Get('invoices') invoices(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Query('period') p:unknown,@Query('classId') c:unknown,@Query('limit') l:unknown,@Query('cursor') cur:unknown){return this.service.invoices(this.auth(r),w,p,c,l,cur);}
 @Get('invoices/:id') invoice(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Param('id') id:string){return this.service.getInvoice(this.auth(r),w,id);}
 @Post('receipts') receipt(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Body() b:unknown,@Headers('idempotency-key') k:string|undefined){return this.service.receipt(this.auth(r),w,b,k);}
 @Post('allocations') allocate(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Body() b:unknown,@Headers('idempotency-key') k:string|undefined){return this.service.allocate(this.auth(r),w,b,k);}
 @Post('refunds') refund(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Body() b:unknown,@Headers('idempotency-key') k:string|undefined){return this.service.refund(this.auth(r),w,b,k);}
 @Post('discounts') discount(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Body() b:unknown,@Headers('idempotency-key') k:string|undefined){return this.service.discount(this.auth(r),w,b,k);}
 @Post('expenses') expense(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Body() b:unknown,@Headers('idempotency-key') k:string|undefined){return this.service.expense(this.auth(r),w,b,k);}
 @Get('ledger') ledger(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Query('classId') c:unknown,@Query('from') f:unknown,@Query('until') u:unknown,@Query('limit') l:unknown,@Query('cursor') cur:unknown){return this.service.ledger(this.auth(r),w,c,f,u,l,cur);}
 @Get('credits') credits(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Query('classId') c:unknown){return this.service.credits(this.auth(r),w,c);}
 @Get('summary') summary(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Query('from') f:unknown,@Query('until') u:unknown,@Query('classId') c:unknown){return this.service.report(this.auth(r),w,f,u,c);}
 @Get('reminder') reminder(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Query('classId') c:unknown,@Query('period') p:unknown){return this.service.reminder(this.auth(r),w,c,p);}

 @Post('reversals') reverse(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Body() b:unknown,@Headers('idempotency-key') k:string|undefined){return this.service.reverse(this.auth(r),w,b,k);}
 @Post('surcharges') surcharge(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Body() b:unknown,@Headers('idempotency-key') k:string|undefined){return this.service.surcharge(this.auth(r),w,b,k);}
 @Post('closes') close(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Body() b:unknown){return this.service.closeMonth(this.auth(r),w,b);}
 @Get('closes/:period') getClose(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Param('period') p:string){return this.service.getClose(this.auth(r),w,p);}
 @Get('dashboard') dashboard(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Query('period') p:unknown){return this.service.dashboard(this.auth(r),w,p);}
 @Post('packages') createPackage(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Body() b:unknown,@Headers('idempotency-key') k:string|undefined){return this.service.createPackage(this.auth(r),w,b,k);}
 @Get('packages') packages(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Query('classId') c:unknown){return this.service.listPackages(this.auth(r),w,c);}
 @Get('packages/:id') packageInfo(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Param('id') id:string){return this.service.getPackage(this.auth(r),w,id);}
 @Post('packages/:id/uses') usePackage(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Param('id') id:string,@Body() b:unknown,@Headers('idempotency-key') k:string|undefined){return this.service.usePackage(this.auth(r),w,id,b,k);}
 @Get('packages/:id/uses') uses(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Param('id') id:string){return this.service.packageUses(this.auth(r),w,id);}
 @Patch('packages/:id/extend') extend(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Param('id') id:string,@Headers('if-match') v:string|undefined,@Body() b:unknown){return this.service.extendPackage(this.auth(r),w,id,v,b);}
 @Patch('packages/:id/cancel') cancel(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Param('id') id:string,@Headers('if-match') v:string|undefined){return this.service.cancelPackage(this.auth(r),w,id,v);}
}
