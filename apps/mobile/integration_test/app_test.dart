import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:http/testing.dart';
import 'package:zalo_auto_tutor/main.dart';
import 'package:zalo_auto_tutor/auth/session.dart';
import 'package:zalo_auto_tutor/core/api.dart';
import '../test/session_test.dart' show MemoryStore,response,pair;
void main(){
 IntegrationTestWidgetsFlutterBinding.ensureInitialized();
 testWidgets('native secure storage round trip using isolated synthetic key',(tester)async{
  final store=SecureTokenStore(Uri.parse('https://g8-storage-test.invalid/api/v1/'));
  await store.clear();
  try{await store.write('synthetic-storage-test');expect(await store.read(),'synthetic-storage-test');}
  finally{await store.clear();}
  expect(await store.read(),isNull);
 });
 testWidgets('native app navigation smoke with synthetic HTTP and in-memory storage',(tester)async{
  final session=Session(Api(Uri.parse('https://example.invalid/api/v1/'),MockClient((r)async{
   switch(r.url.path){case '/api/v1/auth/login':return response(pair('A'));case '/api/v1/users/me':return response({'email':'test@example.invalid'});case '/api/v1/workspaces':return response({'items':[{'id':'p','name':'Gia sư cá nhân','kind':'PERSONAL','role':'OWNER'}],'nextCursor':null});case '/api/v1/classes':return response({'items':[{'name':'Toán thử nghiệm','priceVnd':250000,'billingPolicy':'EARNED_SESSION','status':'ACTIVE'}],'nextCursor':null});default:return response({},404);}
  })),MemoryStore());
  await session.initialize();await session.login('test@example.invalid','Synthetic password!');
  await tester.pumpWidget(ProviderScope(overrides:[sessionProvider.overrideWith((ref)=>session)],child:const TutorApp()));
  await tester.pumpAndSettle();expect(find.text('Toán thử nghiệm'),findsOneWidget);
 });
}
