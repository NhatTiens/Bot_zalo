import 'dart:async';
import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import '../auth/session.dart';
import '../firebase_options.dart';

bool get nativePushEnabled => true;

final _coordinators=Expando<G111PushCoordinator>();
G111PushCoordinator? coordinatorFor(Session session)=>_coordinators[session];

/// Mounted once per signed-in generation; does not initialize Firebase without opt-in.
class G111PushHost extends StatefulWidget{
  const G111PushHost({super.key,required this.session,required this.child});
  final Session session;
  final Widget child;
  @override State<G111PushHost> createState()=>_G111PushHostState();
}
class _G111PushHostState extends State<G111PushHost>{
  late final G111PushCoordinator coordinator;
  @override void initState(){super.initState();coordinator=G111PushCoordinator(widget.session,(){if(mounted){ScaffoldMessenger.maybeOf(context)?.showSnackBar(const SnackBar(content:Text('Có thông báo mới. Mở Hộp thông báo để xem.')));}});_coordinators[widget.session]=coordinator;}
  @override void dispose(){if(identical(_coordinators[widget.session],coordinator)){_coordinators[widget.session]=null;}coordinator.dispose();super.dispose();}
  @override Widget build(BuildContext context)=>widget.child;
}
class G111PushCoordinator extends ChangeNotifier{
  G111PushCoordinator(this.session,this.foreground):generation=session.generation{session.addListener(sessionChanged);}
  final Session session;
  final VoidCallback foreground;
  final int generation;
  bool busy=false, enrolled=false, configured=false, closed=false;
  String message='Chưa xác nhận thiết bị trong lần mở app này.';
  String? selected;
  int epoch=0;
  StreamSubscription<String>? tokens;
  StreamSubscription<RemoteMessage>? messages;
  bool active(String w)=>!closed&&session.signedIn&&session.generation==generation&&session.selected?.id==w&&session.selected?.personal==true;
  bool current(String w,int e)=>active(w)&&epoch==e;
  bool supported()=>!kIsWeb&&[TargetPlatform.android,TargetPlatform.iOS].contains(defaultTargetPlatform);
  String get platform=>defaultTargetPlatform==TargetPlatform.iOS?'IOS':'ANDROID';
  void changed(){if(!closed){notifyListeners();}}
  void stopSubscriptions(){unawaited(tokens?.cancel());unawaited(messages?.cancel());tokens=null;messages=null;}
  void sessionChanged(){if(selected!=null&&!active(selected!)){epoch++;stopSubscriptions();selected=null;enrolled=false;configured=false;busy=false;message='Phiên hoặc Workspace thay đổi. Đăng ký lại nếu cần.';changed();}}
  Future<void> status(String w)async{
    if(busy||!active(w))return;
    selected=w;final e=epoch;busy=true;changed();
    try{final j=await session.authorized('GET','integrations/status',workspace:w);if(current(w,e)){configured=j['pushConfigured']==true;message=j['deviceRegistered']==true?'Backend có thiết bị của phiên. Đăng ký lại để đồng bộ token lần mở app này.':'Chưa đăng ký thiết bị.';}}
    catch(_){if(current(w,e)){message='Không đọc được trạng thái.';}}
    finally{if(current(w,e)){busy=false;changed();}}
  }
  Future<void> register(String w,String token,int e)async{
    if(!current(w,e))throw StateError('Scope changed');
    final j=await session.authorized('PUT','integrations/push/device',workspace:w,body:{'token':token,'platform':platform,'consent':true});
    if(j['registered']!=true)throw StateError('Registration rejected');
    if(!current(w,e))throw StateError('Scope changed');
  }
  Future<void> enable(String w)async{
    if(busy||!active(w)||!supported())return;
    selected=w;final e=++epoch;busy=true;enrolled=false;stopSubscriptions();changed();
    try{
      final j=await session.authorized('GET','integrations/status',workspace:w);if(!current(w,e))return;
      configured=j['pushConfigured']==true;if(!configured)throw StateError('Provider off');
      if(Firebase.apps.isEmpty){await Firebase.initializeApp(options:DefaultFirebaseOptions.currentPlatform);}
      if(!current(w,e))return;
      final fm=FirebaseMessaging.instance;
      final settings=await fm.requestPermission(alert:true,badge:true,sound:true);
      if(![AuthorizationStatus.authorized,AuthorizationStatus.provisional].contains(settings.authorizationStatus)||!current(w,e))throw StateError('Permission unavailable');
      await fm.setAutoInitEnabled(true);
      if(platform=='IOS'){
        String? apns;
        for(var i=0;i<10&&current(w,e);i++){apns=await fm.getAPNSToken();if(apns!=null)break;await Future<void>.delayed(const Duration(seconds:1));}
        if(apns==null)throw StateError('APNs unavailable');
        await fm.setForegroundNotificationPresentationOptions(alert:true,badge:true,sound:true);
      }
      if(!current(w,e))return;
      final token=await fm.getToken();if(token==null)throw StateError('FCM unavailable');
      await register(w,token,e);if(!current(w,e))return;
      enrolled=true;
      tokens=fm.onTokenRefresh.listen((token) async {
        if(!current(w,e)||!enrolled)return;
        if(busy){message='Token có thể đã đổi. Kiểm tra và đăng ký lại.';changed();return;}
        busy=true;changed();
        try{await register(w,token,e);if(current(w,e)){message='Đã đồng bộ token.';}}
        catch(_){if(current(w,e)){message='Token đổi nhưng chưa đồng bộ. Đăng ký lại.';}}
        finally{if(current(w,e)){busy=false;changed();}}
      });
      messages=FirebaseMessaging.onMessage.listen((_){if(current(w,e)&&enrolled&&platform=='ANDROID'){foreground();}});
      message='Đã đăng ký. Cần thử push thực tế.';
    }catch(_){if(current(w,e)){message='Chưa xác nhận đăng ký. Kiểm tra quyền, Firebase và API.';}}
    finally{if(current(w,e)){busy=false;changed();}}
  }
  Future<void> disable(String w)async{
    if(busy||!active(w))return;selected=w;final e=++epoch;busy=true;enrolled=false;stopSubscriptions();changed();
    try{await session.authorized('DELETE','integrations/push/device',workspace:w);if(!current(w,e))return;message='Đã thu hồi đăng ký trên Backend.';
      if(Firebase.apps.isNotEmpty){await FirebaseMessaging.instance.setAutoInitEnabled(false);await FirebaseMessaging.instance.deleteToken();}
    }catch(_){if(current(w,e)){message='Chưa xác nhận hoàn tất thu hồi. Kiểm tra lại Backend và tắt quyền OS nếu cần.';}}
    finally{if(current(w,e)){busy=false;changed();}}
  }
  @override void dispose(){closed=true;epoch++;stopSubscriptions();session.removeListener(sessionChanged);super.dispose();}
}
