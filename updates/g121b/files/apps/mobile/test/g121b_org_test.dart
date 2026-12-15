import 'package:flutter_test/flutter_test.dart';
import 'package:zalo_auto_tutor/ui/organization_hub.dart';
void main(){
 test('G12.1B synthetic reply event UUID shape and uniqueness',(){final a=orgReplyEventId(),b=orgReplyEventId();expect(a, matches(RegExp(r'^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$')));expect(a,isNot(b));});
 test('G12.1B report month is bounded',(){expect(orgMonth(' 2026-12 '),'2026-12');expect(()=>orgMonth('2026-13'),throwsFormatException);expect(()=>orgMonth(null),throwsFormatException);});
 test('G12.1B CV text requires explicit consent and UTF-8 byte bound',(){expect(orgCvTextForm({'text':' CV text ','consent':'true'}),{'text':'CV text','confirm':true,'consentConfirmed':true});expect(()=>orgCvTextForm({'text':'CV','consent':'false'}),throwsFormatException);expect(()=>orgCvTextForm({'text':List.filled(4097,'é').join(),'consent':'true'}),throwsFormatException);});
}
