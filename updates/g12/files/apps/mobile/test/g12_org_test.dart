import 'package:flutter_test/flutter_test.dart';
import 'package:zalo_auto_tutor/ui/organization_hub.dart';
void main(){
 test('G12 recruitment form sends bounded numeric values',(){final f={'code':'BH01','title':'Toán','subject':'Toán','grade':'11','mode':'ONLINE','sessionsPerWeek':'2','duration':'90','payVnd':'250000','feeVnd':'0','minExperienceYears':'1'};expect(recruitmentForm(f)['payVnd'],250000);expect(()=>recruitmentForm({...f,'duration':'0'}),throwsFormatException);});
 test('G12 applicant consent is explicit',(){final f={'sourceRef':'A1','alias':'A','subject':'Toán','grade':'11','mode':'ONLINE','experienceYears':'2','minPayVnd':'200000','availabilityConfirmed':'true','consentConfirmed':'false'};expect(applicantForm(f)['consentConfirmed'],false);expect(applicantForm({...f,'consentConfirmed':'true'})['consentConfirmed'],true);});
 test('G12 states translated without representing delivery',(){expect(orgStatus('OFFERED'),'Chờ ứng viên đồng ý');expect(orgStatus('FILLED'),'Đã giao lớp');});
}
