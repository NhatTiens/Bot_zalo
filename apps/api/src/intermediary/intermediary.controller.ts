import {Body,Controller,Get,Post,Put,Headers,Param,Query,Req} from '@nestjs/common';
import {ApiTags,ApiBearerAuth} from '@nestjs/swagger';
import type {Request} from 'express';
import {IdentityService} from '../auth/identity.service';
import {IntermediaryService} from './intermediary.service';
@ApiTags('intermediary') @ApiBearerAuth()
@Controller({path:'intermediary',version:'1'})
export class IntermediaryController {
 constructor(private readonly service:IntermediaryService,private readonly identity:IdentityService){}
 private auth(r:Request){this.identity.limit(r.socket.remoteAddress??'unknown','protected');return r.headers.authorization;}
 @Get('profile') profile(@Req() r:Request,@Headers('x-workspace-id') w:unknown){return this.service.profile(this.auth(r),w);}
 @Put('profile') updateProfile(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Headers('if-match') v:string|undefined,@Body() b:unknown){return this.service.updateProfile(this.auth(r),w,v,b);}
 @Post('summary-export') report(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Body() b:unknown){return this.service.report(this.auth(r),w,b);}
 @Get('recruitments/:id/ranking') ranking(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Param('id') id:string){return this.service.ranking(this.auth(r),w,id);}
 @Post('recruitments/:id/applicants/:aid/cv') cv(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Param('id') id:string,@Param('aid') aid:string,@Headers('if-match') v:string|undefined,@Body() b:unknown){return this.service.cv(this.auth(r),w,id,aid,v,b);}
 @Post('recruitments/:id/applicants/:aid/redact') redact(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Param('id') id:string,@Param('aid') aid:string,@Headers('if-match') v:string|undefined,@Body() b:unknown){return this.service.redact(this.auth(r),w,id,aid,v,b);}
 @Get('recruitments/:id/assignments/:aid/fees') feeHistory(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Param('id') id:string,@Param('aid') aid:string){return this.service.feeHistory(this.auth(r),w,id,aid);}
 @Post('recruitments/:id/assignments/:aid/fees') fee(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Param('id') id:string,@Param('aid') aid:string,@Headers('if-match') v:string|undefined,@Body() b:unknown){return this.service.fee(this.auth(r),w,id,aid,v,b);}
 @Get('dashboard') dashboard(@Req() r:Request,@Headers('x-workspace-id') w:unknown){return this.service.dashboard(this.auth(r),w);}
 @Get('recruitments') list(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Query('limit') l:unknown,@Query('cursor') c:unknown){return this.service.list(this.auth(r),w,l,c);}
 @Post('recruitments') create(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Body() b:unknown){return this.service.create(this.auth(r),w,b);}
 @Get('recruitments/:id') get(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Param('id') id:string){return this.service.get(this.auth(r),w,id);}
 @Get('recruitments/:id/applicants') applicants(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Param('id') id:string,@Query('limit') l:unknown,@Query('cursor') c:unknown){return this.service.applicants(this.auth(r),w,id,l,c);}
 @Post('recruitments/:id/applicants') add(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Param('id') id:string,@Body() b:unknown){return this.service.addApplicant(this.auth(r),w,id,b);}
 @Post('recruitments/:id/applicants/:aid/review') review(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Param('id') id:string,@Param('aid') aid:string,@Headers('if-match') v:string|undefined,@Body() b:unknown){return this.service.review(this.auth(r),w,id,aid,v,b);}
 @Post('recruitments/:id/action') act(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Param('id') id:string,@Headers('if-match') v:string|undefined,@Body() b:unknown){return this.service.act(this.auth(r),w,id,v,b);}
 @Post('recruitments/:id/reply-draft') draft(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Param('id') id:string,@Body() b:unknown){return this.service.draft(this.auth(r),w,id,b);}

 @Post('recruitments/:id/reply-jobs') enqueueReply(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Param('id') id:string,@Body() b:unknown){return this.service.enqueueReply(this.auth(r),w,id,b);}
 @Get('recruitments/:id/reply-jobs') replyJobs(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Param('id') id:string){return this.service.replyJobs(this.auth(r),w,id);}
 @Post('reply-jobs/process') processReplies(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Body() b:unknown){return this.service.processReplies(this.auth(r),w,b);}
 @Post('reply-jobs/:id/cancel') cancelReply(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Param('id') id:string,@Body() b:unknown){return this.service.cancelReply(this.auth(r),w,id,b);}
 @Post('reply-jobs/:id/draft') copyReply(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Param('id') id:string,@Body() b:unknown){return this.service.copyReply(this.auth(r),w,id,b);}
 @Get('recruitments/:id/applicants/:aid/cv-text') cvTextMeta(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Param('id') id:string,@Param('aid') aid:string){return this.service.cvTextMeta(this.auth(r),w,id,aid);}
 @Put('recruitments/:id/applicants/:aid/cv-text') saveCvText(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Param('id') id:string,@Param('aid') aid:string,@Headers('if-match') v:string|undefined,@Body() b:unknown){return this.service.saveCvText(this.auth(r),w,id,aid,v,b);}
 @Post('recruitments/:id/applicants/:aid/cv-text/read') readCvText(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Param('id') id:string,@Param('aid') aid:string,@Body() b:unknown){return this.service.readCvText(this.auth(r),w,id,aid,b);}
 @Post('recruitments/:id/applicants/:aid/cv-text/clear') clearCvText(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Param('id') id:string,@Param('aid') aid:string,@Headers('if-match') v:string|undefined,@Body() b:unknown){return this.service.clearCvText(this.auth(r),w,id,aid,v,b);}
 @Get('retention/preview') retentionPreview(@Req() r:Request,@Headers('x-workspace-id') w:unknown){return this.service.retentionPreview(this.auth(r),w);}
 @Post('retention/apply') retentionApply(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Body() b:unknown){return this.service.retentionApply(this.auth(r),w,b);}
 @Post('monthly-report') monthlyReport(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Body() b:unknown){return this.service.monthlyReport(this.auth(r),w,b);}
 @Put('worker-policy') workerPolicy(@Req() r:Request,@Headers('x-workspace-id') w:unknown,@Headers('if-match') v:string|undefined,@Body() b:unknown){return this.service.workerPolicy(this.auth(r),w,v,b);}
}
