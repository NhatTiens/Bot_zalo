import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:http/http.dart' as http;
import 'auth/session.dart';
import 'core/api.dart';
import 'ui/auth_screen.dart';
import 'ui/home.dart';
import 'ui/g111_push_host.dart';

final sessionProvider = ChangeNotifierProvider<Session>((ref) {
  final client=http.Client(); ref.onDispose(client.close);
  const configured=String.fromEnvironment('API_BASE_URL');
  final defaultBase=defaultTargetPlatform==TargetPlatform.android
      ? 'http://10.0.2.2:3000/api/v1/' : 'http://127.0.0.1:3000/api/v1/';
  final base=Uri.parse(configured.isEmpty?defaultBase:configured);
  final s=Session(Api(base,client),SecureTokenStore(base));
  // Defer notification until provider creation completes.
  Future.microtask(s.initialize);
  return s;
});
final themeProvider=StateProvider<ThemeMode>((ref)=>ThemeMode.system);
void main() { WidgetsFlutterBinding.ensureInitialized();runApp(const ProviderScope(child:TutorApp())); }
class TutorApp extends ConsumerWidget {
  const TutorApp({super.key});
  ThemeData theme(Brightness brightness) => ThemeData(useMaterial3:true,
    colorScheme:ColorScheme.fromSeed(seedColor:const Color(0xff087c71),brightness:brightness),
    inputDecorationTheme:const InputDecorationTheme(border:OutlineInputBorder()));
  @override Widget build(BuildContext context, WidgetRef ref) {
    return MaterialApp(title:'Zalo Auto Tutor',debugShowCheckedModeBanner:false,
      theme:theme(Brightness.light),darkTheme:theme(Brightness.dark),themeMode:ref.watch(themeProvider),
      home:const Gate());
  }
}
class Gate extends ConsumerWidget {
  const Gate({super.key});
  @override Widget build(BuildContext context,WidgetRef ref) {
    // Prevent startup provider exceptions from exposing configuration or tokens.
    try {
      final s=ref.watch(sessionProvider);
      if(s.loading) return const Scaffold(body:Center(child:CircularProgressIndicator()));
      if(s.signedIn) return G111PushHost(session:s,key:ValueKey(s.generation),child:Home(session:s,key:ValueKey(s.generation),theme:ref.watch(themeProvider),onTheme:(mode)=>ref.read(themeProvider.notifier).state=mode));
      return AuthScreen(session:s);
    } catch (_) {
      return const Scaffold(body:SafeArea(child:Center(child:Padding(padding:EdgeInsets.all(24),child:Text('API chưa được cấu hình hợp lệ. Kiểm tra API_BASE_URL (HTTPS; HTTP chỉ cho debug emulator).')))));
    }
  }
}
