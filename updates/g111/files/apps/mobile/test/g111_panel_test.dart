import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:zalo_auto_tutor/auth/session.dart';
import 'package:zalo_auto_tutor/core/api.dart';
import 'package:zalo_auto_tutor/ui/g111_panel.dart';
import 'session_test.dart' show MemoryStore,response,pair;

void main(){
  test('G11.1 date windows use VN calendar dates and exclusive end',(){
    expect(calendarWindow(DateTime.utc(2026,12,13),'week'),{'from':'2026-12-07','until':'2026-12-14'});
    expect(calendarWindow(DateTime.utc(2028,2,29),'month'),{'from':'2028-02-01','until':'2028-03-01'});
    expect(calendarWindow(DateTime.utc(2026,12,31),'day'),{'from':'2026-12-31','until':'2027-01-01'});
    expect(()=>checkedDay('2026-02-30'),throwsFormatException);
  });
  test('G11.1 starter rejects full exports and oversized documents',(){
    expect(()=>starterDocument('{"schema":"zalo-auto-tutor-export/1","data":{}}'),throwsFormatException);
    expect(()=>starterDocument(List.filled(60001,'a').join()),throwsFormatException);
    final raw=jsonEncode({'schema':'zalo-auto-tutor-starter/1','students':[{'sourceId':'s1','alias':'Student'}],'classes':[]});
    expect(starterDocument(raw)['schema'],'zalo-auto-tutor-starter/1');
  });
  test('G11.1 profile preserves exact types and separate makeup rule',(){
    final body=profileBody({'subjects':'Toán, Toán, Anh','gradeLevels':'10,11','qualifications':'GV','teachingModes':'ONLINE','areas':'Biên Hòa','experienceYears':'3','gapMinutes':'30','includeMakeupsInMatching':'false'});
    expect(body['subjects'],['Toán','Anh']);expect(body['gapMinutes'],30);expect(body['includeMakeupsInMatching'],false);expect(body['timezone'],'Asia/Ho_Chi_Minh');
  });
  test('G11.1 XLSX allowed only for scoped export, checks content type and header',()async{
    final a=Api(Uri.parse('https://example.invalid/api/v1/'),MockClient((r)async{
      expect(r.followRedirects,isFalse);expect(r.headers['X-Workspace-Id'],'p');expect(r.headers['Authorization'],'Bearer a');
      return http.Response.bytes([80,75,3,4,1],200,headers:{'content-type':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
    }));
    final r=await a.send('POST','data/export',body:{'format':'xlsx'},access:'a',workspace:'p');expect(base64Decode(r['xlsxBase64'] as String),[80,75,3,4,1]);
    await expectLater(a.send('GET','classes',access:'a',workspace:'p'),throwsA(isA<ApiFailure>()));
    final bad=Api(Uri.parse('https://example.invalid/api/v1/'),MockClient((_)async=>response({})));
    await expectLater(bad.send('POST','data/export',body:{'format':'xlsx'}),throwsA(isA<ApiFailure>()));
  });
  test('G11.1 original lesson keys bind the selected class',(){
    const c='00000000-0000-4000-8000-000000000001';
    expect(originalLesson({'classId':c,'originalKey':'$c:2026-12-14:1170'}),{'date':'2026-12-14','start':'1170'});
    expect(()=>originalLesson({'classId':'different','originalKey':'$c:2026-12-14:1170'}),throwsFormatException);
  });
  testWidgets('G11.1 profile loads the personal Workspace and confirms updates',(tester)async{
    var writes=0;
    final profile=<String,dynamic>{'subjects':['Toán'],'gradeLevels':['11'],'qualifications':[],'teachingModes':['ONLINE'],'areas':[],'experienceYears':2,'gapMinutes':30,'includeMakeupsInMatching':false,'timezone':'Asia/Ho_Chi_Minh','version':1};
    final s=Session(Api(Uri.parse('https://example.invalid/api/v1/'),MockClient((r)async{
      switch(r.url.path){
        case '/api/v1/auth/login':return response(pair('A'));
        case '/api/v1/users/me':return response({'email':'test@example.invalid'});
        case '/api/v1/workspaces':return response({'items':[{'id':'p','name':'Gia sư','kind':'PERSONAL','role':'OWNER'}],'nextCursor':null});
        case '/api/v1/profile':
          expect(r.headers['X-Workspace-Id'],'p');
          if(r.method=='PUT'){expect(r.headers['If-Match'],'"1"');expect(jsonDecode(r.body)['includeMakeupsInMatching'],false);writes++;}
          return response(profile);
        default:return response({},404);
      }
    })),MemoryStore());
    await s.initialize();await s.login('test@example.invalid','Synthetic password!');
    await tester.pumpWidget(MaterialApp(home:G111Panel(session:s,workspace:'p')));await tester.pumpAndSettle();
    await tester.tap(find.text('Hồ sơ gia sư'));await tester.pumpAndSettle();
    expect(find.text('Môn: Toán'),findsOneWidget);
    await tester.ensureVisible(find.widgetWithText(OutlinedButton,'Sửa hồ sơ'));
    await tester.tap(find.widgetWithText(OutlinedButton,'Sửa hồ sơ'));await tester.pump();await tester.pump(const Duration(milliseconds:400));
    expect(writes,0);await tester.tap(find.widgetWithText(TextButton,'Hủy'));await tester.pumpAndSettle();expect(writes,0);
    await tester.tap(find.widgetWithText(OutlinedButton,'Sửa hồ sơ'));await tester.pump();await tester.pump(const Duration(milliseconds:400));
    await tester.tap(find.widgetWithText(FilledButton,'Xác nhận'));await tester.pumpAndSettle();expect(writes,1);
    await tester.pumpWidget(const SizedBox());s.dispose();
  });
}
