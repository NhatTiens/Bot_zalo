import 'dart:math';
import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../auth/session.dart';
import '../core/api.dart';
import 'home.dart' show dateKey, vnNow, clock, vnd, label;
import 'g11_push_entry.dart';
import 'g111_panel.dart';
import 'g111_push_host.dart';

String operationKey() { final random=Random.secure(); return List.generate(24, (_) => random.nextInt(256).toRadixString(16).padLeft(2, '0')).join(); }
String textOf(dynamic x) => x?.toString() ?? '—';
List<String> words(String value) => value.split(',').map((s) => s.trim()).where((s) => s.isNotEmpty).toSet().toList();
int number(String? raw, int min, int max) {
  final n = int.tryParse(raw ?? '');
  if (n == null || n < min || n > max) throw const FormatException('Số không hợp lệ');
  return n;
}
int minute(String raw) {
  final m = RegExp(r'^(\d{1,2}):(\d{2})$').firstMatch(raw.trim());
  if (m == null) throw const FormatException('Giờ HH:mm');
  final h = number(m[1], 0, 24), v = number(m[2], 0, 59);
  if (h == 24 && v != 0) throw const FormatException('Giờ không hợp lệ');
  return h * 60 + v;
}
List<Json> parseSlots(String raw) {
  final result = <Json>[];
  for (final line in raw.split('\n').where((x) => x.trim().isNotEmpty)) {
    final m = RegExp(r'^\s*([1-7])\s+(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})\s*$').firstMatch(line);
    if (m == null) throw const FormatException('Mỗi dòng: thứ ISO HH:mm-HH:mm');
    final start = minute(m[2]!), end = minute(m[3]!);
    if (end <= start) throw const FormatException('Giờ kết thúc phải sau giờ bắt đầu');
    result.add({'weekday': int.parse(m[1]!), 'start': start, 'end': end});
  }
  if (result.isEmpty || result.length > 28) throw const FormatException('Cần 1–28 buổi');
  return result;
}
String scheduleText(dynamic raw) => raw is List ? raw.map((x) {final s = object(x); return '${s['weekday'] == 7 ? 'CN' : 'T${(s['weekday'] as int) + 1}'} ${clock(s['start'])}–${clock(s['end'])}';}).join('\n') : 'Chưa có lịch';
bool canDraft(Json row) {
  final d=object(row['decision']), l=object(row['listing']);
  return ['MATCHED','REVIEW'].contains(d['status']) && row['subject'] is String && l['code'] is String && d['schedule'] is List && (d['schedule'] as List).isNotEmpty && d['review'] is List && (d['review'] as List).every((r)=>r=='PROPOSED_SCHEDULE'||r=='TRAVEL_REVIEW');
}
bool canSubmit(Json row) {
  if(!canDraft(row))return false;
  final d=object(row['decision']);
  return d['feeAssumed']==false && d['pay'] is Map && ['SESSION','HOUR'].contains(object(d['pay'])['unit']);
}
String stateLabel(dynamic v) => switch(v) {'MATCHED'=>'Phù hợp','REVIEW'=>'Cần xem lại','REJECTED'=>'Không phù hợp','WAITING'=>'Chờ phản hồi','ASSIGNED'=>'Đã giao lớp','EXPIRED'=>'Hết giữ chỗ','CANCELLED'=>'Đã hủy','PENDING'=>'Đang chờ','RUNNING'=>'Đang xử lý','DONE'=>'Đã xử lý','DEAD'=>'Lỗi / hết hạn',_=>label(v)};
String reasonLabel(dynamic v) => switch(v) {'PROPOSED_SCHEDULE'=>'Lịch đề xuất cần xác nhận','TRAVEL_REVIEW'=>'Cần kiểm tra di chuyển','STOPPED'=>'Bot đang dừng','MULTI_SUBJECT_TERMS'=>'Cần tách điều khoản từng môn',_=>textOf(v)};

class FieldSpec {
  const FieldSpec(this.key, this.label, {this.initial = '', this.options, this.lines = 1, this.secret = false});
  final String key, label, initial;
  final Map<String,String>? options;
  final int lines;
  final bool secret;
}
class InputDialog extends StatefulWidget {
  const InputDialog({super.key, required this.title, required this.fields, required this.note, required this.submit});
  final String title, note, submit;
  final List<FieldSpec> fields;
  @override State<InputDialog> createState() => _InputDialogState();
}
class _InputDialogState extends State<InputDialog> {
  late final Map<String,String> values = {for (final f in widget.fields) f.key:f.initial};
  @override Widget build(BuildContext context) => AlertDialog(title: Text(widget.title), content: SizedBox(width: 420, child: SingleChildScrollView(child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
    if(widget.note.isNotEmpty) Padding(padding: const EdgeInsets.only(bottom: 12), child:Text(widget.note)),
    for(final f in widget.fields) Padding(padding: const EdgeInsets.only(bottom: 12), child: f.options == null
      ? TextFormField(initialValue: values[f.key], obscureText:f.secret, maxLines:f.lines, decoration:InputDecoration(labelText:f.label, alignLabelWithHint:true), onChanged:(v)=>values[f.key]=v)
      : DropdownButtonFormField<String>(isExpanded:true, initialValue:f.options!.containsKey(values[f.key])?values[f.key]:null, decoration:InputDecoration(labelText:f.label), items:f.options!.entries.map((e)=>DropdownMenuItem(value:e.key,child:Text(e.value,overflow:TextOverflow.ellipsis))).toList(), onChanged:(v){if(v!=null){values[f.key]=v;}})),
  ]))), actions:[TextButton(onPressed:()=>Navigator.pop(context),child:const Text('Hủy')),FilledButton(onPressed:()=>Navigator.pop(context,Map<String,String>.from(values)),child:Text(widget.submit))]);
}

/// No local fabricated rows. Session, Workspace and version checks apply to every action.
class TutorHub extends StatefulWidget {
  const TutorHub({super.key, required this.session, required this.workspace});
  final Session session;
  final String workspace;
  @override State<TutorHub> createState()=>_TutorHubState();
}
class _TutorHubState extends State<TutorHub> {
  String screen='home';
  String? cursor;
  late Future<Json> data;
  late final int generation=widget.session.generation;
  bool busy=false;
  String historyFilter='CANDIDATES';
  final pendingKeys=<String,String>{};
  Json? source, simulation;
  String? draftText;
  bool get active=>mounted && widget.session.signedIn && widget.session.generation==generation && widget.session.selected?.id==widget.workspace;
  Future<Json> call(String method,String path,{Json? body,Map<String,String>? query,int? version,String? key}) async {
    if(!active) throw const ApiFailure(401);
    // Keep a bounded in-memory replay key for an ambiguous write with the same body.
    final signature=key==null?null:jsonEncode([method,path,version,body]);
    if(signature!=null&&!pendingKeys.containsKey(signature)&&pendingKeys.length>=64) throw const FormatException('Cần đối chiếu các thao tác chưa rõ kết quả trước khi tiếp tục.');
    final actualKey=signature==null?null:pendingKeys.putIfAbsent(signature,()=>key!);
    try{
      final result=await widget.session.authorized(method,path,workspace:widget.workspace,body:body,query:query,version:version,idempotencyKey:actualKey);
      if(signature!=null)pendingKeys.remove(signature);
      return result;
    }on ApiFailure catch(e){
      if(signature!=null&&e.status>=400&&e.status<500&&e.status!=401&&e.status!=429)pendingKeys.remove(signature);
      rethrow;
    }
  }
  @override void initState(){super.initState();data=load();}
  Future<Json> load() async {
    final q={'limit':'25',if(cursor!=null)'cursor':cursor!};
    final period=dateKey(vnNow()).substring(0,7);
    switch(screen){
      case 'home':
        final overview=await Future.wait([call('GET','tutor-worker/control'),call('GET','integrations/status'),call('GET','finance/dashboard',query:{'period':period})]);
        return {'control':overview[0],'integration':overview[1],'finance':overview[2]};
      case 'bot':
        final rows=await Future.wait([call('GET','tutor-bot/config'),call('GET','tutor-worker/control')]);return {'config':rows[0],'control':rows[1]};
      case 'find': return {};
      case 'history': return call('GET','tutor-bot/history',query:q);
      case 'applications': return call('GET','tutor-applications',query:q);
      case 'inbox': return call('GET','tutor-worker/inbox',query:q);
      case 'jobs': return call('GET','tutor-worker/jobs',query:q);
      case 'students': return call('GET','students',query:q);
      case 'classes': return call('GET','classes',query:q);
      case 'busy': return call('GET','calendar/busy',query:q);
      case 'attendance': final lessons=await call('GET','calendar/lessons',query:{'from':dateKey(vnNow().subtract(const Duration(days:7))),'until':dateKey(vnNow().add(const Duration(days:7)))});final names=await choices('classes','name');return {...lessons,'classNames':names};
      case 'invoices': return call('GET','finance/invoices',query:{...q,'period':period});
      case 'finance': final range={'from':'$period-01','until':dateKey(DateTime.utc(vnNow().year,vnNow().month+1,1))}; final parts=await Future.wait([call('GET','finance/ledger',query:{...q,...range}),call('GET','finance/summary',query:range)]);return {...parts[0],'summary':parts[1]};
      case 'integration': return call('GET','integrations/status');
      default: return {};
    }
  }
  void go(String value){if(busy||!active)return;setState((){screen=value;cursor=null;source=null;simulation=null;draftText=null;data=load();});}
  Future<void> reload() async {if(!active)return;setState(()=>data=load());try{await data;}catch(_) { /* FutureBuilder displays safe error. */ }}
  void notice(String message){if(active)ScaffoldMessenger.of(context).showSnackBar(SnackBar(content:Text(message)));}
  Future<void> act(Future<void> Function() fn,{bool refresh=true}) async {
    if(busy||!active)return;setState(()=>busy=true);
    try{await fn();if(active&&refresh)await reload();}
    on ApiFailure catch(e){notice('${e.message} Nếu thao tác ghi bị gián đoạn, tải lại để kiểm tra trước khi thử lại.');}
    on FormatException catch(e){notice(e.message);}
    catch(_){notice('Không thể hoàn thành. Tải lại để kiểm tra.');}
    finally{if(active)setState(()=>busy=false);}
  }
  Future<Map<String,String>?> ask(String title,List<FieldSpec> fields,{String note='',String submit='Xác nhận'}) async {
    if(!active)return null;
    final result=await showDialog<Map<String,String>>(context:context,barrierDismissible:false,builder:(_)=>InputDialog(title:title,fields:fields,note:note,submit:submit));
    return active?result:null;
  }
  Future<bool> confirm(String title,String note) async => await ask(title,[],note:note)!=null;
  Widget button(String title, Future<void> Function() action,{bool refresh=true})=>OutlinedButton(onPressed:busy?null:()=>act(action,refresh:refresh),child:Text(title));
  Widget tile(String title,String subtitle,{Widget? action})=>Card(child:ListTile(title:Text(title),subtitle:Text(subtitle),trailing:action));
  Widget block(String title,List<Widget> children)=>Card(child:Padding(padding:const EdgeInsets.all(14),child:Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:[Text(title,style:Theme.of(context).textTheme.titleMedium),const SizedBox(height:8),...children])));
  Widget pageButton(String name,String title,IconData icon)=>Card(child:ListTile(leading:Icon(icon),title:Text(title),trailing:const Icon(Icons.chevron_right),onTap:busy?null:()=>go(name)));
  Future<void> editConfig(Json cfg) async {
    final settings=object(cfg['settings']);
    String csv(String k)=>(settings[k] as List).join(', ');
    final f=await ask('Bộ lọc nhận lớp',[
      FieldSpec('groups','ID nhóm nguồn (phân cách dấu phẩy)',initial:csv('groups')),
      FieldSpec('senders','ID người đăng (trống = mọi người trong nhóm)',initial:csv('senders')),
      FieldSpec('subjects','Môn: Toan,Van,Anh,Ly,Hoa,Sinh,Su,Dia,Tin,Python,Cpp,DSA,SQL,PLC',initial:csv('subjects')),
      FieldSpec('grades','Khối 1–12',initial:csv('grades')),
      FieldSpec('roles','Vai trò: SV,GV,GSTN',initial:csv('roles')),
      FieldSpec('gender','Giới tính',initial:settings['gender']?.toString()??'',options:const {'':'Không lọc','NAM':'Nam','NU':'Nữ'}),
      FieldSpec('modes','Hình thức: ONLINE,OFFLINE',initial:csv('modes')),
      FieldSpec('areas','Khu vực dạy trực tiếp',initial:csv('areas')),
      for(final entry in {'experienceYears':'Kinh nghiệm (năm)','minSession':'Tối thiểu đ/buổi','minHourly':'Tối thiểu đ/giờ','minMonth':'Tối thiểu đ/tháng','maxFee':'Phí tối đa (%)','defaultFee':'Phí mặc định (%)'}.entries) FieldSpec(entry.key,entry.value,initial:textOf(settings[entry.key])),
      FieldSpec('prioritizeFree','Ưu tiên miễn phí',initial:settings['prioritizeFree'].toString(),options:const {'true':'Có','false':'Không'}),
    ],note:'Chỉ nhập nguồn bạn được phép sử dụng. Nhóm trống = không nhận nguồn nào. Môn/khối trống = không giới hạn tương ứng.');
    if(f==null)return;
    final next=<String,dynamic>{...settings};
    for(final k in ['groups','senders','subjects','roles','modes','areas']){next[k]=words(f[k]!);}
    next['grades']=words(f['grades']!).map((s)=>number(s,1,12)).toList();next['gender']=f['gender']==''?null:f['gender'];
    for(final k in ['minSession','minHourly','minMonth']){next[k]=number(f[k],0,1000000000);}
    next['experienceYears']=number(f['experienceYears'],0,80);next['maxFee']=number(f['maxFee'],0,100);next['defaultFee']=number(f['defaultFee'],0,100);next['prioritizeFree']=f['prioritizeFree']=='true';
    await call('PUT','tutor-bot/config',body:next,version:cfg['version'] as int);notice('Đã lưu bộ lọc.');
  }
  Future<void> simulate() async {
    final f=await ask('Phân tích tin đăng',[
      FieldSpec('group','ID nhóm',initial:source?['group']?.toString()??''),FieldSpec('sender','ID người đăng',initial:source?['sender']?.toString()??''),FieldSpec('message','Tin đăng lớp',lines:7,initial:source?['message']?.toString()??'')
    ],note:'Dán tin được phép sử dụng. Mô phỏng không gửi tin ra ngoài.',submit:'Phân tích');
    if(f==null)return;
    final next=<String,dynamic>{'group':f['group']!.trim(),'sender':f['sender']!.trim(),'message':f['message']!};
    final result=await call('POST','tutor-bot/simulate',body:next);
    if(active)setState((){source=next;simulation=result;draftText=null;});
  }
  Future<void> draft(Json row) async {
    if(source==null)return;
    final listing=object(row['listing']);
    if(!await confirm('Tạo bản nháp','Xác nhận lịch và điều khoản của lớp ${listing['code']}. Bản nháp không được gửi tự động.'))return;
    final result=await call('POST','tutor-bot/draft',body:{...source!,'code':listing['code'],'subject':row['subject'],'confirm':true});
    if(active)setState(()=>draftText=result['text'] as String);
  }
  Future<void> submit(Json row) async {
    if(source==null)return;
    final listing=object(row['listing']);
    final f=await ask('Ghi nhận đã đăng ký',[const FieldSpec('ttl','Giữ chỗ (phút, 1–120)',initial:'120')],note:'Chỉ xác nhận nếu bạn đã tự gửi đăng ký lớp ${listing['code']} và đã kiểm tra điều khoản, lịch học. Backend tính lại lịch; nếu lịch đề xuất thay đổi, xem ngay hồ sơ và hủy nếu không đúng thỏa thuận. Hệ thống không gửi Zalo.',submit:'Tôi đã đăng ký');
    if(f==null)return;
    final r=await call('POST','tutor-applications',body:{...source!,'code':listing['code'],'subject':row['subject'],'submittedManually':true,'confirmTerms':true,'ttlMinutes':number(f['ttl'],1,120)});notice('Hồ sơ: ${stateLabel(r['status'])}.');
  }
  Future<Map<String,String>> choices(String path,String field,{String? status})async{
    final rows=<Json>[];String? next;final seen=<String>{};
    do{final j=await call('GET',path,query:{'limit':'100',if(next!=null)'cursor':next,if(status!=null)'status':status});rows.addAll(items(j));next=j['nextCursor'] as String?;if(next!=null&&(!seen.add(next)||seen.length>=10))throw const FormatException('Danh sách quá lớn, cần thu hẹp.');}while(next!=null);
    return {for(final r in rows) r['id'] as String:'${r[field]} · ${(r['id'] as String).substring(0,8)}'};
  }
  Future<void> applicationAction(Json row,String action) async {
    final id=row['id'] as String;Json body;
    if(action=='renew'){
      final f=await ask('Gia hạn giữ chỗ',[const FieldSpec('ttl','Số phút',initial:'120')],note:'Bạn xác nhận vẫn đang chờ phản hồi?');if(f==null)return;body={'ttlMinutes':number(f['ttl'],1,120),'confirmStillWaiting':true};
    }else if(action=='cancel'){
      if(!await confirm('Hủy hồ sơ','Giải phóng lịch giữ chỗ; không gửi tin hủy ra Zalo.'))return;body={'confirmCancel':true};
    }else if(action=='assign'){
      final students=await choices('students','alias',status:'ACTIVE');if(students.isEmpty){notice('Tạo học sinh trước trong mục Học sinh.');return;}
      if(!active)return;
      final terms=object(row['terms']);
      final f=await ask('Xác nhận được giao lớp',[FieldSpec('studentId','Học sinh',initial:students.keys.first,options:students),const FieldSpec('name','Tên lớp'),FieldSpec('startDate','Ngày bắt đầu YYYY-MM-DD',initial:dateKey(vnNow().add(const Duration(days:1)))),FieldSpec('feeBasisVnd','Căn cứ tính phí (VNĐ)',initial:terms['feePercent']==0?'0':'')],note:'Chỉ xác nhận khi thực sự được giao lớp. Backend kiểm tra lại lịch, tạo lớp và lịch chính thức. Căn cứ phí phải theo thỏa thuận; lớp miễn phí nhập 0.',submit:'Đã được giao lớp');if(f==null)return;
      body={'studentId':f['studentId'],'name':f['name'],'startDate':f['startDate'],'feeBasisVnd':number(f['feeBasisVnd'],0,9000000000000000),'confirmAssigned':true};
    }else{
      final f=await ask('Ghi nhận đã đóng phí',[FieldSpec('occurredOn','Ngày thanh toán YYYY-MM-DD',initial:dateKey(vnNow()))],note:'Chỉ xác nhận khoản phí đã thực sự thanh toán: ${vnd(object(row['estimate'])['feeVnd'])}. Đây không phải lệnh chuyển tiền.',submit:'Đã thanh toán');if(f==null)return;body={'occurredOn':f['occurredOn'],'confirmPaid':true};
    }
    await call('POST','tutor-applications/$id/$action',body:body,version:row['version'] as int);notice('Đã cập nhật hồ sơ.');
  }
  Future<void> student([Json? row]) async {
    final f=await ask(row==null?'Thêm học sinh':'Đổi tên học sinh',[FieldSpec('alias','Tên hoặc bí danh',initial:row?['alias']?.toString()??'')]);if(f==null)return;
    final body={'alias':f['alias']!.trim()};
    if(row==null){await call('POST','students',body:body,key:operationKey());}else{await call('PUT','students/${row['id']}',body:body,version:row['version'] as int);}
    notice('Đã lưu học sinh.');
  }
  Future<void> addClass() async {
    final students=await choices('students','alias',status:'ACTIVE');if(students.isEmpty){notice('Tạo học sinh trước.');return;}
    final f=await ask('Tạo lớp học',[FieldSpec('studentId','Học sinh',initial:students.keys.first,options:students),const FieldSpec('name','Tên lớp'),FieldSpec('startDate','Bắt đầu YYYY-MM-DD',initial:dateKey(vnNow().add(const Duration(days:1)))),const FieldSpec('priceVnd','Học phí VNĐ'),const FieldSpec('billingPolicy','Cách tính',initial:'EARNED_SESSION',options:{'EARNED_SESSION':'Theo buổi','EARNED_HOUR':'Theo giờ','ADVANCE_MONTH':'Theo tháng','PACKAGE':'Theo gói'})],note:'Sau khi tạo lớp, hãy khai báo lịch định kỳ. Lớp thiếu lịch có thể khiến Bot không tìm lớp mới.');if(f==null)return;
    await call('POST','classes',body:{...f,'priceVnd':number(f['priceVnd'],1,9000000000000000)},key:operationKey());notice('Đã tạo lớp. Khai báo lịch ngay trong danh sách lớp.');
  }
  Future<void> createSchedule(Json row)async{
    final rules=<Json>[];String? next;final seen=<String>{};
    do{final j=await call('GET','calendar/rules',query:{'limit':'100',if(next!=null)'cursor':next});rules.addAll(items(j).where((r)=>r['classId']==row['id']));next=j['nextCursor'] as String?;if(next!=null&&(!seen.add(next)||seen.length>=50))throw const FormatException('Danh sách lịch quá lớn.');}while(next!=null);
    rules.sort((a,b)=>textOf(b['effectiveFrom']).compareTo(textOf(a['effectiveFrom'])));
    final last=rules.isEmpty?null:rules.first;
    final tomorrow=dateKey(vnNow().add(const Duration(days:1)));
    final after=last==null?tomorrow:dateKey(DateTime.parse('${last['effectiveFrom']}T00:00:00Z').add(const Duration(days:1)));
    final start=after.compareTo(tomorrow)>0?after:tomorrow;
    final slots=last==null?'':(last['slots'] as List).map((r)=>"${r['weekday']} ${clock(r['start'])}-${clock(r['end'])}").join('\n');
    final f=await ask(last==null?'Khai báo lịch ban đầu':'Tạo phiên bản lịch mới',[FieldSpec('effectiveFrom','Có hiệu lực từ YYYY-MM-DD',initial:start),FieldSpec('slots','Mỗi dòng: thứ ISO (1=T2, 7=CN) HH:mm-HH:mm',lines:5,initial:slots)],note:'Lịch mới không sửa lịch sử. Ví dụ 1 19:30-21:00. Backend kiểm tra phiên bản và trùng lịch.');if(f==null)return;
    await call(last==null?'POST':'PUT',last==null?'calendar/rules':'calendar/rules/${last['id']}',body:{'classId':row['id'],'effectiveFrom':f['effectiveFrom'],'slots':parseSlots(f['slots']!)},version:row['version'] as int,key:operationKey());notice('Đã lưu lịch định kỳ.');
  }
  Future<void> attendance(Json row)async{
    final lesson=row['kind']=='LESSON';final f=await ask('Xác nhận buổi học',[FieldSpec('status','Trạng thái',initial:'ATTENDED',options:{'ATTENDED':'Đã học','ABSENT_FREE':'Nghỉ không phí','ABSENT_CHARGED':'Nghỉ có phí',if(lesson)'PLANNED':'Khôi phục dự kiến'})],note:'${row['date']} ${clock(row['start'])}–${clock(row['end'])}. Trạng thái ảnh hưởng đến học phí. Backend kiểm tra thời điểm và các giao dịch đã ghi.');if(f==null)return;
    final id=Uri.encodeComponent(row['id'] as String);
    await call('PUT',lesson?'calendar/lessons/$id/attendance':'calendar/makeups/$id/attendance',body:{if(lesson)...{'classId':row['classId'],'date':row['date'],'start':row['start']},'status':f['status']},version:row['version'] as int);notice('Đã cập nhật buổi học.');
  }
  Future<void> issueInvoice()async{
    final classes=await choices('classes','name');if(classes.isEmpty){notice('Chưa có lớp.');return;}
    final f=await ask('Lập hóa đơn đến hạn',[FieldSpec('classId','Lớp',initial:classes.keys.first,options:classes),FieldSpec('period','Tháng YYYY-MM',initial:dateKey(vnNow()).substring(0,7))],note:'Chỉ lập hóa đơn nội bộ theo nghĩa vụ đến hạn. Không gửi yêu cầu thanh toán ra ngoài.');if(f==null)return;
    final r=await call('POST','finance/invoices/issue',body:{...f});notice('Đã lập ${(r['createdIds'] as List).length} hóa đơn mới.');
  }
  Future<void> expense()async{
    final classes=await choices('classes','name');if(classes.isEmpty){notice('Chưa có lớp.');return;}
    final f=await ask('Ghi chi phí đã trả',[FieldSpec('classId','Lớp',initial:classes.keys.first,options:classes),const FieldSpec('amountVnd','Tiền đã chi VNĐ'),FieldSpec('occurredOn','Ngày chi YYYY-MM-DD',initial:dateKey(vnNow()))],note:'Chi phí dạy học thực tế. Phí nhận lớp từ hồ sơ G9.1 ghi ở mục Hồ sơ đăng ký, tránh trùng.');if(f==null)return;
    await call('POST','finance/expenses',body:{...f,'amountVnd':number(f['amountVnd'],1,9000000000000000),'category':'TEACHING_EXPENSE'},key:operationKey());notice('Đã ghi chi phí.');
  }
  Future<void> addBusy()async{
    final f=await ask('Thêm lịch bận',[FieldSpec('from','Từ ngày YYYY-MM-DD',initial:dateKey(vnNow().add(const Duration(days:1)))),FieldSpec('until','Đến trước ngày YYYY-MM-DD',initial:dateKey(vnNow().add(const Duration(days:8)))),const FieldSpec('weekdays','Thứ ISO: 1=T2, 7=CN (dấu phẩy)'),const FieldSpec('start','Giờ bắt đầu HH:mm'),const FieldSpec('end','Giờ kết thúc HH:mm'),const FieldSpec('label','Ghi chú')],note:'Không cho phép trùng lịch. Ngày kết thúc không tính vào phạm vi.');if(f==null)return;
    await call('POST','calendar/busy',body:{'from':f['from'],'until':f['until'],'weekdays':words(f['weekdays']!).map((s)=>number(s,1,7)).toList(),'start':minute(f['start']!),'end':minute(f['end']!),if(f['label']!.trim().isNotEmpty)'label':f['label']!.trim(),'allowOverlap':false},key:operationKey());notice('Đã thêm lịch bận.');
  }
  Future<void> receipt()async{
    final classes=await choices('classes','name');if(classes.isEmpty){notice('Chưa có lớp.');return;}
    final f=await ask('Ghi nhận học phí đã thu',[FieldSpec('classId','Lớp',initial:classes.keys.first,options:classes),const FieldSpec('amountVnd','Số tiền đã nhận VNĐ'),FieldSpec('occurredOn','Ngày nhận YYYY-MM-DD',initial:dateKey(vnNow()))],note:'Chỉ ghi tiền thực nhận. Khoản thu chưa phân bổ hóa đơn là tín dụng của lớp.',submit:'Xác nhận đã nhận tiền');if(f==null)return;
    await call('POST','finance/receipts',body:{...f,'amountVnd':number(f['amountVnd'],1,9000000000000000)},key:operationKey());notice('Đã ghi khoản thu.');
  }
  Future<void> enqueue() async {
    final f=await ask('Đưa tin vào hàng đợi',[const FieldSpec('eventId','Mã tin duy nhất (giữ nguyên nếu thử lại)'),const FieldSpec('group','ID nhóm'),const FieldSpec('sender','ID người đăng'),const FieldSpec('message','Nội dung tin',lines:6)],note:'Tôi có quyền sử dụng tin này. Worker và Bot phải được bật, nhóm phải nằm trong bộ lọc. Tin nhập tay không phải sự kiện Zalo xác thực.',submit:'Xác nhận và đưa vào hàng đợi');if(f==null)return;
    final r=await call('POST','tutor-worker/jobs',body:{...f,'source':'MANUAL_IMPORT','authorized':true});notice(r['duplicate']==true?'Tin đã tồn tại.':'Đã đưa tin vào hàng đợi.');
  }
  Future<void> editGap()async{
    final p=await call('GET','profile');final f=await ask('Quy tắc lịch dạy',[FieldSpec('gap','Khoảng nghỉ giữa hai buổi (0–1440 phút)',initial:textOf(p['gapMinutes'])),FieldSpec('makeup','Tính lịch học bù khi tìm lớp',initial:p['includeMakeupsInMatching'].toString(),options:const {'false':'Không','true':'Có'})],note:'Lịch bù vẫn hiện trên lịch thực tế. Backend kiểm tra lịch thực tế khi xác nhận giao lớp.');if(f==null)return;
    final body=Map<String,dynamic>.from(p)..remove('version');body['gapMinutes']=number(f['gap'],0,1440);body['includeMakeupsInMatching']=f['makeup']=='true';await call('PUT','profile',body:body,version:p['version'] as int);notice('Đã lưu quy tắc lịch.');
  }
  Future<void> toggleBot(Json cfg)async{
    final s=object(cfg['settings']);if(s['enabled']==true){await call('POST','tutor-bot/stop');notice('Bot đã dừng.');return;}
    if(!await confirm('Bật Bot','Cho phép phân tích tin từ các nguồn đã cấu hình. Không tự gửi tin hoặc tự xác nhận giao lớp.'))return;
    await call('PUT','tutor-bot/config',body:{...s,'enabled':true},version:cfg['version'] as int);notice('Đã bật Bot.');
  }
  Future<void> toggleWorker(Json ctl)async{
    final enable=ctl['enabled']!=true;if(enable&&!await confirm('Bật hàng đợi','Cho phép Worker xử lý các tin hợp lệ đã chờ. Worker trên máy chủ phải đang chạy.'))return;
    await call('PUT','tutor-worker/control',body:{'enabled':enable},version:ctl['version'] as int);notice(enable?'Đã cho phép Worker xử lý.':'Đã tạm dừng Worker.');
  }
  Future<void> stopAll()async{
    if(!await confirm('Dừng khẩn cấp','Dừng Bot trước, sau đó tạm dừng Worker. Không hủy lớp hoặc xóa tin. Thông báo đã gửi không thể thu hồi.'))return;
    await call('POST','tutor-bot/stop');notice('Bot đã dừng. Đang dừng Worker.');final ctl=await call('GET','tutor-worker/control');await call('PUT','tutor-worker/control',body:{'enabled':false},version:ctl['version'] as int);notice('Đã dừng Bot và Worker.');
  }
  List<Widget> decisionView(Json d)=>[
    Text('Kết quả: ${stateLabel(d['status'])}'),
    if(d['pay'] is Map) Text('Học phí: ${vnd(object(d['pay'])['amount'])} / ${textOf(object(d['pay'])['unit'])}'),
    Text('Phí: ${d['fee']??'—'}%${d['feeAssumed']==true?' (ước tính)':''}'),Text(scheduleText(d['schedule'])),
    if(d['review'] is List&&(d['review'] as List).isNotEmpty) Text('Cần xem lại: ${(d['review'] as List).map(reasonLabel).join(', ')}'),
    if(d['rejected'] is List&&(d['rejected'] as List).isNotEmpty) Text('Không đạt: ${(d['rejected'] as List).map(reasonLabel).join(', ')}'),
    Text('Kiểm tra ${textOf(d['checkedFrom'])} đến trước ${textOf(d['checkedUntilExclusive'])}'),
  ];
  List<Widget> content(Json j){
    if(screen=='home'){
      final ctl=object(j['control']),i=object(j['integration']),f=object(j['finance']);
      return [Text('Trung tâm điều khiển',style:Theme.of(context).textTheme.headlineSmall),
        block('Bot và Worker',[Text('Bot: ${ctl['botEnabled']==true?'Đã bật':'Đã dừng'} • Worker: ${ctl['enabled']==true?'Cho phép xử lý':'Tạm dừng'}'),Text('Heartbeat máy chủ: ${textOf(ctl['heartbeatAt'])}'),Text('Zalo GMF: ${i['zaloReceiveConfigured']==true?'Có cấu hình':'Chưa cấu hình'} · Gửi tự động: Không'),button('Dừng khẩn cấp',stopAll)]),
        block('Dự báo học phí ${f['period']}',[Text(vnd(f['projectedVnd']),style:Theme.of(context).textTheme.headlineMedium),Text('Đã dạy xác nhận: ${vnd(f['earnedVnd'])}'),if(f['complete']!=true)const Text('Dự báo chưa đầy đủ. Kiểm tra lịch và loại học phí.')]),
        pageButton('bot','Điều khiển & bộ lọc',Icons.tune),pageButton('find','Phân tích tin và đăng ký lớp',Icons.manage_search),pageButton('history','Lớp phù hợp & lịch sử',Icons.history),pageButton('applications','Hồ sơ đăng ký nhận lớp',Icons.assignment_outlined),pageButton('inbox','Hộp thông báo',Icons.notifications_outlined),pageButton('jobs','Hàng đợi tin đăng',Icons.list_alt),pageButton('students','Quản lý học sinh',Icons.people_outline),pageButton('classes','Quản lý lớp và lịch ban đầu',Icons.school_outlined),pageButton('busy','Lịch bận',Icons.event_busy),pageButton('attendance','Xác nhận buổi học',Icons.event_available),pageButton('finance','Ghi nhận học phí & sổ thu chi',Icons.account_balance_wallet_outlined),// G111 advanced entry
        Card(child:ListTile(leading:const Icon(Icons.dashboard_customize_outlined),title:const Text('Gia sư nâng cao'),trailing:const Icon(Icons.chevron_right),onTap:busy?null:()=>Navigator.of(context).push(MaterialPageRoute<void>(builder:(_)=>G111Panel(session:widget.session,workspace:widget.workspace))))),pageButton('integration','Kết nối & thiết bị',Icons.link),button('Cấu hình khoảng nghỉ và học bù',editGap,refresh:false),
      ];
    }
    if(screen=='bot'){
      final cfg=object(j['config']),settings=object(cfg['settings']),ctl=object(j['control']);
      return [block('Điều khiển',[Text('Bot: ${settings['enabled']==true?'Đã bật':'Đã dừng'}'),Text('Worker: ${ctl['enabled']==true?'Đã cho phép':'Tạm dừng'}'),Text('Heartbeat: ${textOf(ctl['heartbeatAt'])}'),button(settings['enabled']==true?'Dừng Bot':'Bật Bot',()=>toggleBot(cfg)),button(ctl['enabled']==true?'Dừng Worker':'Bật Worker',()=>toggleWorker(ctl)),button('Dừng khẩn cấp',stopAll)]),block('Bộ lọc đã lưu',[for(final entry in settings.entries)Text('${entry.key}: ${entry.value is List?(entry.value as List).join(', '):textOf(entry.value)}'),button('Sửa bộ lọc',()=>editConfig(cfg)),button('Quy tắc lịch dạy',editGap,refresh:false)])];
    }
    if(screen=='integration')return [block('Trạng thái máy chủ',[Text('Zalo nhận: ${j['zaloReceiveConfigured']==true?'Đã cấu hình':'Chưa cấu hình'}'),const Text('Chỉ GMF được cấp quyền; chưa kết nối nhóm cá nhân, chưa gửi tin.'),Text('FCM: ${j['pushConfigured']==true?'Đã cấu hình':'Chưa cấu hình'}'),Text('Thiết bị của phiên: ${j['deviceRegistered']==true?'Đã đăng ký':'Chưa đăng ký'}'),if(!nativePushEnabled && j['deviceRegistered']==true)button('Thu hồi thiết bị',()async{if(await confirm('Thu hồi push','Ngừng gửi thông báo mới đến thiết bị đã đăng ký của phiên này.')){await call('DELETE','integrations/push/device');notice('Đã thu hồi thiết bị.');}}),G11PushEntry(session:widget.session,workspace:widget.workspace)]),pageButton('inbox','Mở hộp thông báo',Icons.notifications_outlined)];
    if(screen=='find'){
      return [const Text('Nhập tin nguồn hợp lệ. Không tự gửi Zalo.'),button('Nhập tin / phân tích lại',simulate,refresh:false),if(simulation!=null)...[
      if(items(simulation!).isEmpty)const Text('Không phát hiện lớp.'),
      for(final r in items(simulation!))block('${object(r['listing'])['code']??'Không mã'} · ${textOf(r['subject'])}',[...decisionView(object(r['decision'])),if(canDraft(r))button('Tạo bản nháp',()=>draft(r),refresh:false),if(canSubmit(r))button('Tôi đã đăng ký lớp',()=>submit(r),refresh:false)]),
      if(draftText!=null)block('Bản nháp — chưa gửi',[SelectableText(draftText!),button('Sao chép bản nháp',()async{await Clipboard.setData(ClipboardData(text:draftText!));notice('Đã sao chép.');},refresh:false)])
      ]];
    }
    final rows=items(j);final out=<Widget>[];
    if(screen=='history'){out.add(const Text('Lịch sử kết quả ban đầu, không phải đánh giá lại hiện tại. Lọc trên trang đang xem; bấm trang tiếp để xem thêm. Tin gốc không lưu trong lịch sử.'));out.add(DropdownButtonFormField<String>(initialValue:historyFilter,items:const [DropdownMenuItem(value:'CANDIDATES',child:Text('Phù hợp / cần xem lại')),DropdownMenuItem(value:'ALL',child:Text('Tất cả')),DropdownMenuItem(value:'REJECTED',child:Text('Không phù hợp'))],onChanged:busy?null:(v){if(v!=null)setState(()=>historyFilter=v);}));}
    if(screen=='jobs'){out.add(button('Nhập tin hợp lệ',enqueue));out.add(const Text('Trạng thái hàng đợi từ máy chủ. Heartbeat không phải cam kết kết nối Zalo.'));}
    if(screen=='students')out.add(button('Thêm học sinh',()=>student()));
    if(screen=='classes')out.add(button('Thêm lớp học',addClass));
    if(screen=='busy')out.add(button('Thêm lịch bận',addBusy));
    if(screen=='finance'){
      final sum=object(j['summary']);out.add(block('Thu chi thực tế tháng này',[Text('Đã thu: ${vnd(sum['receiptsVnd'])}'),Text('Hoàn tiền: ${vnd(sum['refundsVnd'])}'),Text('Chi phí: ${vnd(sum['expensesVnd'])}'),Text('Ròng sau chi phí: ${vnd(sum['netAfterExpensesVnd'])}'),Text('Còn phải thu: ${vnd(object(sum['allOutstanding'])['outstandingDueVnd'])}') ]));out.add(button('Ghi khoản học phí đã thu',receipt));out.add(button('Ghi chi phí đã trả',expense));out.add(pageButton('invoices','Hóa đơn tháng hiện tại',Icons.receipt_long));
    }
    if(screen=='invoices')out.add(button('Lập hóa đơn đến hạn',issueInvoice));
    if(screen=='attendance')out.add(const Text('Các buổi trong 7 ngày trước và 7 ngày tới. Xác nhận đúng buổi thực tế.'));
    if(rows.isEmpty||(screen=='history'&&historyFilter!='ALL'&&!rows.any((r)=>historyFilter=='CANDIDATES'?['MATCHED','REVIEW'].contains(r['status']):r['status']=='REJECTED')))out.add(const Padding(padding:EdgeInsets.all(16),child:Text('Chưa có dữ liệu.')));
    for(final r in rows){
      switch(screen){
        case 'history':
          if(historyFilter=='CANDIDATES'&&!['MATCHED','REVIEW'].contains(r['status'])||historyFilter=='REJECTED'&&r['status']!='REJECTED')break;
          final detail=object(r['details']);out.add(block('${textOf(detail['code'])} · ${textOf(detail['subject'])}',[Text('Nhóm: ${textOf(detail['sourceGroup'])}'),...decisionView(object(detail['decision']))]));break;
        case 'applications':
          final terms=object(r['terms']),src=object(r['source']),hold=object(r['hold']),st=r['status'];final estimate=r['estimate'];
          out.add(block('${textOf(src['code'])} · ${stateLabel(st)}',[
            Text('${vnd(terms['priceVnd'])} / ${terms['unit']} · Phí ${terms['feePercent']}%'),Text(scheduleText(terms['schedule'])),Text('Hết hạn giữ chỗ (UTC): ${textOf(hold['expiresAt'])}'),
            if(estimate is Map)...[Text('Dự kiến tháng ${estimate['period']}: ${vnd(estimate['grossVnd'])}'),Text('Phí dự kiến: ${vnd(estimate['feeVnd'])} · Ròng: ${vnd(estimate['netVnd'])}'),Text(r['feeEntryId']!=null?'Đã liên kết bút toán phí (kiểm tra đảo giao dịch ở sổ thu chi).':'Chưa liên kết bút toán phí.')],
            if(st=='WAITING'||st=='EXPIRED')...[button('Gia hạn giữ chỗ',()=>applicationAction(r,'renew')),button('Hủy hồ sơ',()=>applicationAction(r,'cancel'))],
            if(st=='WAITING')button('Xác nhận giao lớp',()=>applicationAction(r,'assign')),
            if(st=='ASSIGNED'&&r['feeEntryId']==null&&terms['feePercent']!=0)button('Ghi đã đóng phí',()=>applicationAction(r,'fee-paid'))
          ]));break;
        case 'inbox':
          out.add(block('Có ${r['notificationCount']} kết quả cần xem',[Text('${textOf(r['createdAt'])} · Push: ${textOf(r['pushState'])}'),Text(r['readAt']==null?'Chưa đọc':'Đã đọc'),button('Xem lịch sử lớp',()async{setState((){screen='history';cursor=null;data=load();});},refresh:false),if(r['readAt']==null)button('Đánh dấu đã đọc',()async{await call('POST','tutor-worker/inbox/${r['id']}/read');})]));break;
        case 'jobs': out.add(tile(stateLabel(r['status']),'${textOf(r['sourceKind'])} · ${textOf(r['sourceGroup'])}\nLần thử: ${textOf(r['attempts'])} · ${textOf(r['reason'])}\n${textOf(r['createdAt'])}'));break;
        case 'students': out.add(block(textOf(r['alias']),[Text(stateLabel(r['status'])),button('Sửa tên',()=>student(r))]));break;
        case 'classes': out.add(block(textOf(r['name']),[Text('${vnd(r['priceVnd'])} · ${label(r['billingPolicy'])}'),Text(stateLabel(r['status'])),if(r['status']=='ACTIVE')button('Khai báo / sửa lịch',()=>createSchedule(r)),if(r['status']=='ACTIVE'||r['status']=='PAUSED')button(r['status']=='ACTIVE'?'Tạm nghỉ':'Tiếp tục dạy',()async{final target=r['status']=='ACTIVE'?'PAUSED':'ACTIVE';if(await confirm('Đổi trạng thái lớp','Cập nhật lớp ${r['name']} sang ${stateLabel(target)}. Backend kiểm tra điều kiện lịch khi tiếp tục.')){await call('PATCH','classes/${r['id']}/status',body:{'status':target},version:r['version'] as int,key:operationKey());}})]));break;
        case 'busy': out.add(block(textOf(r['label']),[Text('${r['from']} đến trước ${r['until']} · ${r['weekdays']}'),Text('${clock(r['start'])}–${clock(r['end'])}'),if(r['cancelled']==true)const Text('Đã hủy'),if(r['cancelled']!=true)button('Bỏ lịch bận tương lai',()async{if(await confirm('Bỏ lịch bận','Giải phóng phần lịch bận tương lai; giữ lịch sử.')){await call('DELETE','calendar/busy/${r['id']}',version:r['version'] as int,key:operationKey());}})]));break;
        case 'attendance':out.add(block('${r['date']} · ${clock(r['start'])}–${clock(r['end'])}',[Text('${label(r['kind'])} · ${label(r['attendance'])}'),Text(textOf(object(j['classNames'])[r['classId']]??r['classId'])),button('Cập nhật điểm danh',()=>attendance(r))]));break;
        case 'invoices':out.add(tile('${vnd(r['amountVnd'])} · ${textOf(r['dueDate'])}','Đã phân bổ: ${vnd(r['allocatedVnd'])} · Còn nợ: ${vnd(r['outstandingVnd'])}\nLớp ${r['classId']}'));break;
        case 'finance':out.add(tile('${textOf(r['kind']??r['type'])} · ${vnd(r['amountVnd'])}','${textOf(r['occurredOn'])} · Lớp ${textOf(r['classId'])}'));break;
      }
    }
    final next=j['nextCursor'];if(next is String)out.add(OutlinedButton(onPressed:busy?null:()=>setState((){cursor=next;data=load();}),child:const Text('Trang tiếp')));if(cursor!=null)out.add(TextButton(onPressed:busy?null:()=>setState((){cursor=null;data=load();}),child:const Text('Về trang đầu')));
    return out;
  }
  @override Widget build(BuildContext context)=>Column(children:[
    if(screen!='home')Row(children:[TextButton.icon(onPressed:busy?null:()=>go('home'),icon:const Icon(Icons.arrow_back),label:const Text('Điều khiển')),const Spacer(),IconButton(onPressed:busy?null:reload,icon:const Icon(Icons.refresh),tooltip:'Tải lại')]),
    if(busy)const LinearProgressIndicator(),
    Expanded(child:FutureBuilder<Json>(future:data,builder:(context,snap){
      if(snap.connectionState!=ConnectionState.done)return const Center(child:CircularProgressIndicator());
      if(snap.hasError)return Center(child:Padding(padding:const EdgeInsets.all(16),child:Column(mainAxisSize:MainAxisSize.min,children:[Text(snap.error is ApiFailure?(snap.error as ApiFailure).message:'Không đọc được dữ liệu.'),OutlinedButton(onPressed:busy?null:reload,child:const Text('Thử lại'))])));
      try{return RefreshIndicator(onRefresh:()async{if(!busy)await reload();},child:ListView(physics:const AlwaysScrollableScrollPhysics(),padding:const EdgeInsets.all(12),children:content(snap.data!)));}catch(_){return Center(child:OutlinedButton(onPressed:busy?null:reload,child:const Text('Dữ liệu không hợp lệ. Tải lại')));}
    }))]);
}
