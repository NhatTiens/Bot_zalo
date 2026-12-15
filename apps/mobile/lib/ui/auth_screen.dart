import 'package:flutter/material.dart';
import '../auth/session.dart';
import '../core/api.dart';

enum AuthMode {login,register,verify,forgot,reset}
class AuthScreen extends StatefulWidget {
  final Session session;
  const AuthScreen({super.key,required this.session});
  @override State<AuthScreen> createState()=>_AuthScreenState();
}
class _AuthScreenState extends State<AuthScreen> {
  AuthMode mode=AuthMode.login;
  final form=GlobalKey<FormState>();
  final email=TextEditingController(), password=TextEditingController(), token=TextEditingController();
  bool pending=false, obscure=true; String? message; bool success=false;
  @override void dispose(){email.dispose();password.dispose();token.dispose();super.dispose();}
  void change(AuthMode m){setState((){mode=m;password.clear();token.clear();message=null;success=false;});}
  Future<void> submit() async {
    if(pending || !form.currentState!.validate())return;
    setState((){pending=true;message=null;success=false;});
    final e=email.text.trim(),p=password.text,t=token.text.trim();
    password.clear();token.clear();
    try {
      final s=widget.session;
      switch(mode){
        case AuthMode.login: await s.login(e,p); break;
        case AuthMode.register: await s.api.send('POST','auth/register',body:{'email':e,'password':p}); if(mounted){change(AuthMode.verify);success=true;message='Yêu cầu đã được tiếp nhận. Dùng mã xác minh từ hộp thư kiểm thử.';} break;
        case AuthMode.verify: await s.api.send('POST','auth/verify',body:{'token':t,'password':p}); if(mounted){change(AuthMode.login);success=true;message='Đã xác minh. Bạn có thể đăng nhập.';} break;
        case AuthMode.forgot: await s.api.send('POST','auth/forgot',body:{'email':e}); if(mounted){change(AuthMode.reset);success=true;message='Nếu tài khoản hợp lệ, mã đặt lại sẽ được tạo.';} break;
        case AuthMode.reset: await s.api.send('POST','auth/reset',body:{'token':t,'password':p}); if(mounted){change(AuthMode.login);success=true;message='Đã đặt lại mật khẩu. Hãy đăng nhập.';} break;
      }
    } on ApiFailure catch(e){if(mounted)message=e.message;}
      catch(_){if(mounted)message='Không thể hoàn thành. Hãy thử lại.';}
    finally{if(mounted)setState(()=>pending=false);}
  }
  @override Widget build(BuildContext context){
    final needsEmail=[AuthMode.login,AuthMode.register,AuthMode.forgot].contains(mode);
    final needsToken=[AuthMode.verify,AuthMode.reset].contains(mode);
    final title=switch(mode){AuthMode.login=>'Đăng nhập',AuthMode.register=>'Đăng ký tài khoản',AuthMode.verify=>'Xác minh email',AuthMode.forgot=>'Quên mật khẩu',AuthMode.reset=>'Đặt lại mật khẩu'};
    return Scaffold(body:SafeArea(child:Center(child:SingleChildScrollView(padding:const EdgeInsets.all(24),child:ConstrainedBox(constraints:const BoxConstraints(maxWidth:440),child:Form(key:form,child:Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:[
      Icon(Icons.school_rounded,size:52,color:Theme.of(context).colorScheme.primary),const SizedBox(height:16),
      Text('Zalo Auto Tutor',textAlign:TextAlign.center,style:Theme.of(context).textTheme.headlineSmall),const SizedBox(height:8),
      const Text('G8 • Bản phát triển, email kiểm thử',textAlign:TextAlign.center),const SizedBox(height:32),Text(title,style:Theme.of(context).textTheme.titleLarge),const SizedBox(height:16),
      if(needsEmail) ...[TextFormField(controller:email,enabled:!pending,keyboardType:TextInputType.emailAddress,autocorrect:false,decoration:const InputDecoration(labelText:'Email'),validator:(v)=>v==null||!v.contains('@')?'Nhập email hợp lệ':null),const SizedBox(height:12)],
      if(needsToken) ...[TextFormField(controller:token,enabled:!pending,autocorrect:false,enableSuggestions:false,obscureText:true,decoration:const InputDecoration(labelText:'Mã từ hộp thư kiểm thử'),validator:(v)=>v==null||v.trim().isEmpty?'Nhập mã':null),const SizedBox(height:12)],
      if(mode!=AuthMode.forgot) TextFormField(controller:password,enabled:!pending,autocorrect:false,enableSuggestions:false,obscureText:obscure,decoration:InputDecoration(labelText:'Mật khẩu (12–128 ký tự)',suffixIcon:IconButton(onPressed:()=>setState(()=>obscure=!obscure),icon:Icon(obscure?Icons.visibility:Icons.visibility_off))),validator:(v)=>v==null||v.length<12||v.length>128?'Mật khẩu phải từ 12 đến 128 ký tự':null),
      if(message!=null||widget.session.error!=null) Padding(padding:const EdgeInsets.only(top:12),child:Text(message??widget.session.error!,style:TextStyle(color:success?Theme.of(context).colorScheme.primary:Theme.of(context).colorScheme.error))),
      const SizedBox(height:20),FilledButton(onPressed:pending?null:submit,child:pending?const SizedBox(width:20,height:20,child:CircularProgressIndicator(strokeWidth:2)):Text(title)),
      if(mode==AuthMode.login) ...[TextButton(onPressed:pending?null:()=>change(AuthMode.register),child:const Text('Tạo tài khoản')),TextButton(onPressed:pending?null:()=>change(AuthMode.forgot),child:const Text('Quên mật khẩu')),TextButton(onPressed:pending?null:()=>change(AuthMode.verify),child:const Text('Đã có mã xác minh'))] else TextButton(onPressed:pending?null:()=>change(AuthMode.login),child:const Text('Quay lại đăng nhập')),
    ])))))));
  }
}
