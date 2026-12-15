import 'dart:convert';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:zalo_auto_tutor/auth/session.dart';
import 'package:zalo_auto_tutor/core/api.dart';
import 'package:zalo_auto_tutor/ui/home.dart';

class MemoryStore implements TokenStore {
 String? value;
 @override Future<String?> read()async=>value;
 @override Future<void> write(String t)async{value=t;}
 @override Future<void> clear()async{value=null;}
}
String token(String kind,String char)=>'$kind.12345678-1234-1234-1234-123456789012.${List.filled(43,char).join()}';
Json pair(String char)=>{'accessToken':token('a',char),'refreshToken':token('r',char),'expiresIn':900};
http.Response response(Json j,[int status=200])=>http.Response.bytes(utf8.encode(jsonEncode(j)),status,headers:{'content-type':'application/json; charset=utf-8'});
void main(){
 test('release HTTPS only; debug loopback only',(){
  final c=MockClient((_)async=>response({}));
  expect(()=>Api(Uri.parse('http://10.0.2.2:3000/api/v1/'),c,debug:false),throwsArgumentError);
  expect(()=>Api(Uri.parse('http://192.168.1.10:3000/api/v1/'),c,debug:true),throwsArgumentError);
  expect(()=>Api(Uri.parse('https://example.invalid/api/v1/'),c,debug:false),returnsNormally);
 });
 test('scope header and no redirects',()async{
  final a=Api(Uri.parse('https://example.invalid/api/v1/'),MockClient((r)async{
    expect(r.followRedirects,isFalse);expect(r.headers['Authorization'],'Bearer x');expect(r.headers['X-Workspace-Id'],'w');return response({},302);
  }));
  await expectLater(a.send('GET','classes',access:'x',workspace:'w'),throwsA(isA<ApiFailure>()));
  await expectLater(a.send('GET','../outside'),throwsArgumentError);
 });
 test('exact VND, date and minutes formatting',(){expect(vnd('9000000000000001'),'9.000.000.000.000.001 đ');expect(clock(1170),'19:30');expect(dateKey(DateTime.utc(2027,1,1)),'2027-01-01');});
 test('restore, select personal and single-flight refresh',()async{
  final store=MemoryStore()..value=token('r','A'); var calls=0;
  final s=Session(Api(Uri.parse('https://example.invalid/api/v1/'),MockClient((r)async{
   switch(r.url.path){case '/api/v1/auth/refresh':calls++;expect(store.value,isNull);await Future<void>.delayed(const Duration(milliseconds:5));return response(pair(calls==1?'B':'C'));
    case '/api/v1/users/me':return response({'email':'test@example.invalid'});
    case '/api/v1/workspaces':return response({'items':[{'id':'org','name':'Center','kind':'ORG','role':'OWNER'},{'id':'p','name':'Tutor','kind':'PERSONAL','role':'OWNER'}],'nextCursor':null});
    case '/api/v1/classes':return r.headers['Authorization']=='Bearer ${token('a','B')}'?response({},401):response({'items':[]});
    default:return response({},404);
   }
  })),store);
  await s.initialize();expect(s.signedIn,isTrue);expect(s.selected!.id,'p');
  await Future.wait([s.authorized('GET','classes',workspace:'p'),s.authorized('GET','classes',workspace:'p')]);
  expect(calls,2);expect(store.value,token('r','C'));s.dispose();
 });
 test('ambiguous refresh invalidates local session and cannot replay old token',()async{
  final store=MemoryStore()..value=token('r','A');var calls=0;
  final s=Session(Api(Uri.parse('https://example.invalid/api/v1/'),MockClient((r)async{calls++;return response({},503);})),store);
  await s.initialize();expect(s.signedIn,isFalse);expect(store.value,isNull);expect(calls,1);s.dispose();
 });
 test('logout deletes token even if remote unavailable',()async{
  final store=MemoryStore();final s=Session(Api(Uri.parse('https://example.invalid/api/v1/'),MockClient((r)async{
   switch(r.url.path){case '/api/v1/auth/login':return response(pair('A'));case '/api/v1/users/me':return response({'email':'test@example.invalid'});case '/api/v1/workspaces':return response({'items':[],'nextCursor':null});default:return response({},503);}
  })),store);
  await s.initialize();await s.login('test@example.invalid','Synthetic password!');expect(await s.logout(),isFalse);expect(store.value,isNull);expect(s.selected,isNull);expect(s.signedIn,isFalse);s.dispose();
 });
 test('no automatic replay for a mutation after 401',()async{
  final store=MemoryStore();var mutations=0,refreshes=0;
  final s=Session(Api(Uri.parse('https://example.invalid/api/v1/'),MockClient((r)async{
    switch(r.url.path){case '/api/v1/auth/login':return response(pair('A'));case '/api/v1/users/me':return response({'email':'test@example.invalid'});case '/api/v1/workspaces':if(r.method=='POST'){mutations++;return response({},401);}return response({'items':[],'nextCursor':null});case '/api/v1/auth/refresh':refreshes++;return response(pair('B'));default:return response({},404);}
  })),store);await s.initialize();await s.login('test@example.invalid','Synthetic password!');
  await expectLater(s.authorized('POST','workspaces',body:{'name':'Test'}),throwsA(isA<ApiFailure>()));expect(mutations,1);expect(refreshes,0);s.dispose();
 });
}
