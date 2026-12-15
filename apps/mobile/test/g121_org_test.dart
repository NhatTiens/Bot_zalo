import 'package:flutter_test/flutter_test.dart';
import 'package:zalo_auto_tutor/ui/organization_hub.dart';
void main(){
 test('G12.1 financial form limits partial payments and refunds',(){final x=<String,dynamic>{'feeVnd':300000,'netFeeVnd':100000};expect(orgFeeMaximum(x,'RECEIVE'),200000);expect(orgFeeMaximum(x,'REFUND'),100000);expect(orgFeeForm(x,'REFUND','50000'),{'kind':'REFUND','amountVnd':50000,'confirm':true});expect(()=>orgFeeForm(x,'REFUND','100001'),throwsFormatException);expect(()=>orgFeeForm(x,'RECEIVE','0'),throwsFormatException);expect(()=>orgFeeMaximum(x,'TRANSFER'),throwsFormatException);});
 test('G12.1 applicant details limited to recruiting roles',(){for(final role in ['OWNER','MANAGER','RECRUITER']){expect(orgCanViewApplicants(role),true);}for(final role in ['SUPPORT','VIEWER','']){expect(orgCanViewApplicants(role),false);}});
 test('G12.1 profile form submits only expected fields',(){expect(orgProfileForm({'displayName':' Center ','area':' Biên Hòa ','description':'','extra':'not sent'}),{'displayName':'Center','area':'Biên Hòa','description':''});});
}
