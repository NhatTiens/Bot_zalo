import {Body,Controller,Get,Post,Patch,Delete,Headers,Param,Query,Req,HttpCode} from '@nestjs/common';
import {ApiTags,ApiBearerAuth} from '@nestjs/swagger';
import type {Request} from 'express';
import {IdentityService} from './identity.service';
@ApiTags('identity')
@Controller({version:'1'})
export class IdentityController {
  constructor(private readonly service:IdentityService){}
  private check(r:Request,action:string){this.service.limit(r.socket.remoteAddress??'unknown',action);}
  private auth(r:Request){this.check(r,'protected');return r.headers.authorization;}
  @Post('auth/register') @HttpCode(200) register(@Req() r:Request,@Body() b:unknown){this.check(r,'register');return this.service.register(b);}
  @Post('auth/verify') @HttpCode(200) verify(@Req() r:Request,@Body() b:unknown){this.check(r,'verify');return this.service.verify(b);}
  @Post('auth/login') @HttpCode(200) login(@Req() r:Request,@Body() b:unknown){this.check(r,'login');return this.service.login(b);}
  @Post('auth/refresh') @HttpCode(200) refresh(@Req() r:Request,@Body() b:unknown){this.check(r,'refresh');return this.service.refresh(b);}
  @Post('auth/forgot') @HttpCode(200) forgot(@Req() r:Request,@Body() b:unknown){this.check(r,'forgot');return this.service.forgot(b);}
  @Post('auth/reset') @HttpCode(200) reset(@Req() r:Request,@Body() b:unknown){this.check(r,'reset');return this.service.reset(b);}
  @Post('auth/logout') @HttpCode(200) @ApiBearerAuth() logout(@Req() r:Request,@Body() b:unknown){return this.service.logout(this.auth(r),b);}
  @Get('users/me') @ApiBearerAuth() me(@Req() r:Request){return this.service.me(this.auth(r));}
  @Get('auth/sessions') @ApiBearerAuth() sessions(@Req() r:Request){return this.service.sessions(this.auth(r));}
  @Delete('auth/sessions/:familyId') @ApiBearerAuth() revoke(@Req() r:Request,@Param('familyId') id:string){return this.service.revoke(this.auth(r),id);}
  @Get('workspaces') @ApiBearerAuth() workspaces(@Req() r:Request,@Query('limit') limit:unknown,@Query('cursor') cursor:unknown){return this.service.listWorkspaces(this.auth(r),limit,cursor);}
  @Post('workspaces') @ApiBearerAuth() org(@Req() r:Request,@Body() b:unknown){return this.service.createOrg(this.auth(r),b);}
  @Get('workspaces/invitations') @ApiBearerAuth() invitations(@Req() r:Request){return this.service.invitations(this.auth(r));}
  @Get('workspaces/:id/members') @ApiBearerAuth() members(@Req() r:Request,@Param('id') id:string){return this.service.members(this.auth(r),id);}
  @Post('workspaces/:id/members') @ApiBearerAuth() invite(@Req() r:Request,@Param('id') id:string,@Body() b:unknown){return this.service.invite(this.auth(r),id,b);}
  @Post('workspaces/:id/accept') @HttpCode(200) @ApiBearerAuth() accept(@Req() r:Request,@Param('id') id:string,@Headers('if-match') v:string|undefined){return this.service.accept(this.auth(r),id,v);}
  @Patch('workspaces/:id/members/:memberId') @ApiBearerAuth() change(@Req() r:Request,@Param('id') id:string,@Param('memberId') mid:string,@Headers('if-match') v:string|undefined,@Body() b:unknown){return this.service.changeMember(this.auth(r),id,mid,v,b);}
  @Post('auth/reauth') @HttpCode(200) @ApiBearerAuth() reauth(@Req() r:Request,@Body() b:unknown){this.check(r,'reauth');return this.service.reauth(this.auth(r),b);}
  @Post('privacy/requests') @HttpCode(202) @ApiBearerAuth() privacy(@Req() r:Request,@Body() b:unknown,@Headers('idempotency-key') key:string|undefined){return this.service.privacy(this.auth(r),b,key);}
  @Get('privacy/requests') @ApiBearerAuth() privacyList(@Req() r:Request){return this.service.privacyList(this.auth(r));}
}
