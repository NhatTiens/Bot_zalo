import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/testing.dart';
import 'package:zalo_auto_tutor/auth/session.dart';
import 'package:zalo_auto_tutor/core/api.dart';
import 'package:zalo_auto_tutor/ui/auth_screen.dart';
import 'session_test.dart' show MemoryStore,response;
void main(){
 testWidgets('login form validates empty fields and switches to forgot screen',(tester)async{
  final s=Session(Api(Uri.parse('https://example.invalid/api/v1/'),MockClient((_)async=>response({}))),MemoryStore());
  await s.initialize();await tester.pumpWidget(MaterialApp(home:AuthScreen(session:s)));
  await tester.tap(find.widgetWithText(FilledButton,'Đăng nhập'));await tester.pump();
  expect(find.text('Nhập email hợp lệ'),findsOneWidget);
  await tester.ensureVisible(find.text('Quên mật khẩu'));await tester.tap(find.text('Quên mật khẩu'));await tester.pumpAndSettle();
  expect(find.widgetWithText(FilledButton,'Quên mật khẩu'),findsOneWidget);
  await tester.pumpWidget(const SizedBox());s.dispose();
 });
}
