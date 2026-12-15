import 'package:flutter/material.dart';
import '../auth/session.dart';
import 'push_panel.dart';

/// Install only after configuring Firebase and copying the G10.3 panel.
class G11PushEntry extends StatelessWidget {
  const G11PushEntry({super.key, required this.session, required this.workspace});
  final Session session;
  final String workspace;
  @override Widget build(BuildContext context) => OutlinedButton(
    onPressed:()=>showDialog<void>(context:context,builder:(_)=>Dialog.fullscreen(child:Column(children:[SafeArea(bottom:false,child:Align(alignment:Alignment.centerRight,child:CloseButton())),Expanded(child:PushPanel(session:session,workspace:workspace))]))),
    child:const Text('Đăng ký / quản lý Push Firebase'),
  );
}
