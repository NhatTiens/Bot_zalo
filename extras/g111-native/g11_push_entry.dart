import 'package:flutter/material.dart';
import '../auth/session.dart';
import 'g111_push_host.dart';

class G11PushEntry extends StatelessWidget{
  const G11PushEntry({super.key,required this.session,required this.workspace});
  final Session session;
  final String workspace;
  Future<bool> confirm(BuildContext context,String title,String text)async=>await showDialog<bool>(context:context,builder:(c)=>AlertDialog(title:Text(title),content:Text(text),actions:[TextButton(onPressed:()=>Navigator.pop(c,false),child:const Text('Hủy')),FilledButton(onPressed:()=>Navigator.pop(c,true),child:const Text('Xác nhận'))]))==true;
  @override Widget build(BuildContext context){
    final c=coordinatorFor(session);if(c==null)return const Text('Chưa có phiên nhận push.');
    return AnimatedBuilder(animation:c,builder:(context,_)=>Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:[
      Text(c.message),const Text('Một thiết bị/Workspace. Chỉ thông báo chung. Thu hồi trước khi đổi tài khoản. Sau khi khởi động lại app, đăng ký lại để đồng bộ token.'),
      if(c.busy)const LinearProgressIndicator(),
      OutlinedButton(onPressed:c.busy||!c.active(workspace)?null:()=>c.status(workspace),child:const Text('Kiểm tra trạng thái thiết bị')),
      FilledButton(onPressed:c.busy||!c.active(workspace)||!c.supported()?null:()async{if(await confirm(context,'Bật push','Cho phép đăng ký thiết bị này nhận thông báo. Thiết bị mới có thể thay thiết bị cũ.')){await c.enable(workspace);}},child:const Text('Đồng ý và đăng ký thiết bị')),
      OutlinedButton(onPressed:c.busy||!c.active(workspace)?null:()async{if(await confirm(context,'Thu hồi push','Thu hồi thiết bị của Workspace. Thông báo đã gửi không thể thu hồi.')){await c.disable(workspace);}},child:const Text('Thu hồi và tắt push')),
    ]));
  }
}
