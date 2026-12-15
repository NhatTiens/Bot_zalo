import 'package:flutter_test/flutter_test.dart';
import 'package:zalo_auto_tutor/ui/billing_panel.dart';
void main(){
  test('Billing request IDs are UUID v4 and distinct',(){final a=billingRequestId(),b=billingRequestId();expect(a, matches(RegExp(r'^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$')));expect(a,isNot(b));});
  test('Billing labels never imply real payment',(){expect(billingState('SIMULATED'),contains('giả lập'));expect(billingState('PAID'),'Không rõ trạng thái');expect(billingMoney(125000),'125.000 đ');expect(billingMoney('125000'),'—');});
}
