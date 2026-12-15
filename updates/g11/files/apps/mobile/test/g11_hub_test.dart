import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/testing.dart';
import 'package:zalo_auto_tutor/auth/session.dart';
import 'package:zalo_auto_tutor/core/api.dart';
import 'package:zalo_auto_tutor/ui/tutor_hub.dart';
import 'session_test.dart' show MemoryStore,response,pair;

void main(){
  test('G11 parses schedule in ISO weekdays and minute intervals',(){
    expect(parseSlots('1 19:30-21:00\n7 09:00-10:30'),[{'weekday':1,'start':1170,'end':1260},{'weekday':7,'start':540,'end':630}]);
    expect(()=>parseSlots('2 21:00-19:30'),throwsFormatException);
    expect(()=>minute('24:01'),throwsFormatException);
    expect(operationKey(),matches(r'^[a-f0-9]{48}$'));
    expect(words('SV, GV, SV'),['SV','GV']);
  });
  test('G11 draft and application eligibility fail closed for unconfirmed terms',(){
    final d=<String,dynamic>{'status':'REVIEW','schedule':[{'weekday':1,'start':1170,'end':1260}],'review':['PROPOSED_SCHEDULE'],'feeAssumed':false,'pay':{'unit':'SESSION'}};
    final row=<String,dynamic>{'listing':{'code':'BH1'},'subject':'Toan','decision':d};
    expect(canSubmit(row),isTrue);
    d['feeAssumed']=true;expect(canDraft(row),isTrue);expect(canSubmit(row),isFalse);
    d['review']=['UNKNOWN_FEE'];expect(canDraft(row),isFalse);
    d['status']='REJECTED';expect(canSubmit(row),isFalse);
  });
  test('G11 sends version and idempotency headers with existing authorization',()async{
    final api=Api(Uri.parse('https://example.invalid/api/v1/'),MockClient((r)async{
      expect(r.headers['If-Match'],'"7"');expect(r.headers['Idempotency-Key'],'g11-test-operation-123');expect(r.headers['X-Workspace-Id'],'p');expect(r.followRedirects,isFalse);expect(jsonDecode(r.body),{'enabled':false});return response({});
    }));
    await api.send('PUT','tutor-worker/control',workspace:'p',version:7,idempotencyKey:'g11-test-operation-123',body:{'enabled':false});
    await expectLater(api.send('PUT','tutor-worker/control',version:0),throwsArgumentError);
  });
  test('G11 only permits encoded attendance ID, not arbitrary encoded paths',()async{
    final id='00000000-0000-4000-8000-000000000001:2026-12-12:1170';
    final api=Api(Uri.parse('https://example.invalid/api/v1/'),MockClient((r)async{
      expect(r.url.pathSegments,[ 'api','v1','calendar','lessons',id,'attendance']);return response({});
    }));
    await api.send('PUT','calendar/lessons/${Uri.encodeComponent(id)}/attendance');
    await expectLater(api.send('GET','classes/%2e%2e'),throwsArgumentError);
  });
  testWidgets('G11 dashboard reads actual API shape; stop requires confirmation',(tester)async{
    final writes=<String>[];
    var botEnabled=true, workerEnabled=true;
    var workerVersion=1;
    final s=Session(Api(Uri.parse('https://example.invalid/api/v1/'),MockClient((r)async{
      switch(r.url.path){
        case '/api/v1/auth/login':return response(pair('A'));
        case '/api/v1/users/me':return response({'email':'test@example.invalid'});
        case '/api/v1/workspaces':return response({'items':[{'id':'p','name':'Gia sư','kind':'PERSONAL','role':'OWNER'}],'nextCursor':null});
        case '/api/v1/tutor-worker/control':
          expect(r.headers['X-Workspace-Id'],'p');
          if(r.method=='PUT'){
            expect(r.headers['If-Match'],'"$workerVersion"');
            expect(jsonDecode(r.body),{'enabled':false});
            expect(botEnabled,isFalse);
            writes.add('worker');
            workerEnabled=false;
            workerVersion++;
          }else{
            expect(r.method,'GET');
          }
          return response({'enabled':workerEnabled,'botEnabled':botEnabled,'version':workerVersion,'heartbeatAt':null});
        case '/api/v1/integrations/status':return response({'zaloReceiveConfigured':false,'pushConfigured':false});
        case '/api/v1/finance/dashboard':return response({'period':'2026-12','projectedVnd':'1234567','earnedVnd':'0','complete':true});
        case '/api/v1/tutor-bot/stop':
          expect(r.method,'POST');
          expect(r.headers['X-Workspace-Id'],'p');
          writes.add('bot');
          botEnabled=false;
          return response({});
        default:return response({},404);
      }
    })),MemoryStore());
    await s.initialize();await s.login('test@example.invalid','Synthetic password!');
    await tester.pumpWidget(MaterialApp(home:Scaffold(body:TutorHub(session:s,workspace:'p'))));await tester.pumpAndSettle();
    expect(find.text('1.234.567 đ'),findsOneWidget);
    // The hub remains busy while awaiting a confirmation. Its indeterminate
    // progress indicator can keep scheduling frames indefinitely. Pump only
    // the finite dialog transition; settle after the dialog has been resolved.
    Future<void> openStopDialog() async {
      await tester.ensureVisible(find.widgetWithText(OutlinedButton,'Dừng khẩn cấp'));
      await tester.tap(find.widgetWithText(OutlinedButton,'Dừng khẩn cấp'));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 400));
      expect(find.byType(AlertDialog),findsOneWidget);
      expect(find.widgetWithText(FilledButton,'Xác nhận'),findsOneWidget);
      expect(writes,isEmpty);
    }
    await openStopDialog();
    await tester.tap(find.widgetWithText(TextButton,'Hủy'));
    await tester.pumpAndSettle();
    expect(find.byType(AlertDialog),findsNothing);
    expect(writes,isEmpty);
    expect(botEnabled,isTrue);
    expect(workerEnabled,isTrue);
    await openStopDialog();
    await tester.tap(find.widgetWithText(FilledButton,'Xác nhận'));
    await tester.pumpAndSettle();
    expect(find.byType(AlertDialog),findsNothing);
    expect(writes,['bot','worker']);
    expect(botEnabled,isFalse);
    expect(workerEnabled,isFalse);
    expect(find.text('Bot: Đã dừng • Worker: Tạm dừng'),findsOneWidget);
    await tester.pumpWidget(const SizedBox());s.dispose();
  });
}
