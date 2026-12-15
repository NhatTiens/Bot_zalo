import 'dart:async';
import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import '../auth/session.dart';
import '../core/api.dart';
import '../firebase_options.dart';

/// Opt-in only. No token is logged, stored in preferences or displayed.
class PushPanel extends StatefulWidget {
  const PushPanel({super.key, required this.session, required this.workspace});
  final Session session;
  final String workspace;
  @override
  State<PushPanel> createState() => _PushPanelState();
}

class _PushPanelState extends State<PushPanel> {
  bool busy = false;
  bool enrolled = false;
  bool configured = false;
  String message = 'Chưa bật thông báo đẩy.';
  StreamSubscription<String>? refresh;
  StreamSubscription<RemoteMessage>? foreground;
  late final int generation = widget.session.generation;
  bool get active => mounted && widget.session.signedIn && widget.session.generation == generation;
  String get platform => defaultTargetPlatform == TargetPlatform.iOS ? 'IOS' : 'ANDROID';
  @override
  void initState() { super.initState(); unawaited(status()); }
  Future<void> status() async {
    try {
      final j = await widget.session.authorized('GET', 'integrations/status', workspace: widget.workspace);
      if (!active) return;
      setState(() {configured = j['pushConfigured'] == true; enrolled = j['deviceRegistered'] == true; message = enrolled ? 'Đã đăng ký. Kiểm tra thiết bị nếu token thay đổi.' : 'Chưa đăng ký thiết bị.';});
    } catch (_) {if (active) setState(() => message = 'Không đọc được cấu hình thông báo.');}
  }
  Future<void> sendToken(String token) async {
    if (!active) return;
    await widget.session.authorized('PUT', 'integrations/push/device', workspace: widget.workspace, body: {'token':token,'platform':platform,'consent':true});
  }
  Future<void> enable() async {
    if (busy || !active) return;
    setState(() => busy = true);
    try {
      if (kIsWeb || ![TargetPlatform.android, TargetPlatform.iOS].contains(defaultTargetPlatform)) throw StateError('Unsupported device');
      if (Firebase.apps.isEmpty) await Firebase.initializeApp(options: DefaultFirebaseOptions.currentPlatform);
      final fm = FirebaseMessaging.instance;
      final settings = await fm.requestPermission(alert:true,badge:true,sound:true);
      if (settings.authorizationStatus != AuthorizationStatus.authorized && settings.authorizationStatus != AuthorizationStatus.provisional) throw StateError('Permission denied');
      await fm.setAutoInitEnabled(true);
      if (platform == 'IOS') {
        String? apns;
        for (var i=0; i<10 && active; i++) {apns=await fm.getAPNSToken(); if (apns!=null) break; await Future<void>.delayed(const Duration(seconds:1));}
        if (apns==null) throw StateError('APNs token unavailable');
        await fm.setForegroundNotificationPresentationOptions(alert:true,badge:true,sound:true);
      }
      if (!active) return;
      final token=await fm.getToken();
      if (token==null || !active) throw StateError('FCM token unavailable');
      await sendToken(token);
      if (!active) return;
      await refresh?.cancel();
      refresh=fm.onTokenRefresh.listen((token) async {try {if(active && enrolled) await sendToken(token);} catch (_) {if(active) setState(()=>message='Token thay đổi, hãy đăng ký lại.');}});
      await foreground?.cancel();
      foreground=FirebaseMessaging.onMessage.listen((_) {if(active && platform=='ANDROID') ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content:Text('Có thông báo mới.')));});
      setState(() {enrolled=true; message='Đã đăng ký thiết bị. Chưa xác nhận nhận push thực tế.';});
    } catch (_) {if(active) setState(()=>message='Không đăng ký được. Kiểm tra quyền thông báo, Firebase và API.');}
    finally {if(active) setState(()=>busy=false);}
  }
  Future<void> disable() async {
    if(busy || !active) return;
    setState(()=>busy=true);
    await refresh?.cancel();await foreground?.cancel();
    try {
      await widget.session.authorized('DELETE','integrations/push/device',workspace:widget.workspace);
      if(Firebase.apps.isNotEmpty){await FirebaseMessaging.instance.setAutoInitEnabled(false);await FirebaseMessaging.instance.deleteToken();}
      if(active) setState((){enrolled=false;message='Đã thu hồi thiết bị.';});
    } catch (_) {if(active) setState(()=>message='Chưa xác nhận thu hồi. Hãy thử lại hoặc tắt quyền thông báo trong cài đặt điện thoại.');}
    finally {if(active) setState(()=>busy=false);}
  }
  @override
  void dispose(){unawaited(refresh?.cancel());unawaited(foreground?.cancel());super.dispose();}
  @override
  Widget build(BuildContext context)=>Scaffold(appBar:AppBar(title:const Text('Thông báo nhận lớp')),body:ListView(padding:const EdgeInsets.all(16),children:[Text(message),const SizedBox(height:8),Text(configured?'Backend bật cấu hình push':'Backend chưa bật push hoặc chưa cấu hình'),const SizedBox(height:12),const Text('Mỗi Workspace dùng một thiết bị thử nghiệm. Chỉ gửi thông báo chung, không đưa thông tin lớp lên màn hình khóa. Đăng ký lại khi token thay đổi hoặc chuyển tài khoản.'),FilledButton(onPressed:busy?null:enable,child:Text(enrolled?'Đăng ký lại thiết bị':'Đồng ý và bật thông báo')),OutlinedButton(onPressed:busy?null:disable,child:const Text('Tắt và thu hồi thiết bị')),OutlinedButton(onPressed:busy?null:status,child:const Text('Kiểm tra trạng thái')),const SizedBox(height:16),const Text('Hộp thông báo'),Inbox(session:widget.session,workspace:widget.workspace)]));
}

class Inbox extends StatefulWidget {
  const Inbox({super.key,required this.session,required this.workspace});
  final Session session;final String workspace;
  @override State<Inbox> createState()=>_InboxState();
}
class _InboxState extends State<Inbox>{
  late Future<Json> data=load();
  Future<Json> load()=>widget.session.authorized('GET','tutor-worker/inbox',workspace:widget.workspace,query:{'limit':'100'});
  void reload(){setState(()=>data=load());}
  @override Widget build(BuildContext context)=>FutureBuilder<Json>(future:data,builder:(context,s){if(s.connectionState!=ConnectionState.done)return const Center(child:CircularProgressIndicator());if(s.hasError)return OutlinedButton(onPressed:reload,child:const Text('Lỗi tải thông báo. Thử lại'));final rows=items(s.data!);return Column(children:[OutlinedButton(onPressed:reload,child:const Text('Tải lại hộp thông báo')),if(rows.isEmpty)const Text('Chưa có thông báo'),for(final r in rows)ListTile(title:Text('Có ${r['notificationCount']} kết quả cần xem'),subtitle:Text('${r['createdAt']} · Push: ${r['pushState']}'),trailing:r['readAt']==null?const Icon(Icons.mark_email_unread_outlined):const Icon(Icons.done),onTap:()async{if(r['readAt']!=null)return;try{await widget.session.authorized('POST','tutor-worker/inbox/${r['id']}/read',workspace:widget.workspace);if(mounted)reload();}catch(_){if(mounted)ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content:Text('Không đánh dấu được.')));}}),if(s.data!['nextCursor']!=null)const Text('Có thêm thông báo; giao diện phân trang đầy đủ thuộc G11.')]);});
}
