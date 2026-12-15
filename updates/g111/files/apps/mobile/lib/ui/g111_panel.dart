import 'dart:convert';
import 'dart:typed_data';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart' show Clipboard, ClipboardData;
import '../auth/session.dart';
import '../core/api.dart';
import 'home.dart' show dateKey, vnNow, clock, vnd, label;
import 'tutor_hub.dart' show FieldSpec, InputDialog, operationKey, number, minute, words, textOf;
import 'g111_files.dart';
import 'g11_push_entry.dart';

DateTime checkedDay(String raw) {
  if (!RegExp(r'^\d{4}-\d{2}-\d{2}$').hasMatch(raw)) {
    throw const FormatException('Ngày phải có dạng YYYY-MM-DD');
  }
  final d = DateTime.tryParse('${raw}T00:00:00Z');
  if (d == null || dateKey(d) != raw || d.year < 1900 || d.year > 2100) {
    throw const FormatException('Ngày không hợp lệ');
  }
  return d;
}
Map<String,String> calendarWindow(DateTime date, String mode) {
  final d = DateTime.utc(date.year, date.month, date.day);
  final start = switch(mode) {
    'day' => d,
    'week' => d.subtract(Duration(days:d.weekday-1)),
    'month' => DateTime.utc(d.year,d.month),
    _ => throw const FormatException('Kiểu lịch không hợp lệ'),
  };
  final end = mode=='month' ? DateTime.utc(d.year,d.month+1) : start.add(Duration(days:mode=='day'?1:7));
  return {'from':dateKey(start),'until':dateKey(end)};
}
Json starterDocument(String raw) {
  if (utf8.encode(raw).length > 60000) {
    throw const FormatException('Tệp nhập quá lớn (tối đa 60.000 byte)');
  }
  final j=object(jsonDecode(raw));
  if(j['schema']!='zalo-auto-tutor-starter/1'||j['students'] is! List||j['classes'] is! List) {
    throw const FormatException('Chỉ nhập starter/1; không nhập bản xuất đầy đủ');
  }
  final count=(j['students'] as List).length+(j['classes'] as List).length;
  if((j['students'] as List).isEmpty||count>100) {
    throw const FormatException('Cần 1–100 dòng, có ít nhất một học sinh');
  }
  return j;
}
Json profileBody(Map<String,String> f) => {
  for(final k in ['subjects','gradeLevels','qualifications','teachingModes','areas']) k:words(f[k]!),
  'experienceYears':number(f['experienceYears'],0,80),
  'gapMinutes':number(f['gapMinutes'],0,1440),
  'includeMakeupsInMatching':f['includeMakeupsInMatching']=='true',
  'timezone':'Asia/Ho_Chi_Minh',
};
Map<String,String> originalLesson(Json row) {
  final m=RegExp(r'^([a-fA-F0-9-]{36}):(\d{4}-\d{2}-\d{2}):(\d{1,4})$').firstMatch(textOf(row['originalKey']));
  if(m==null||m[1]!=row['classId']) {
    throw const FormatException('Không xác định được buổi học gốc');
  }
  checkedDay(m[2]!); number(m[3],0,1439);
  return {'date':m[2]!,'start':m[3]!};
}

class G111Panel extends StatefulWidget {
  const G111Panel({super.key,required this.session,required this.workspace});
  final Session session;
  final String workspace;
  @override State<G111Panel> createState()=>_G111PanelState();
}
class _G111PanelState extends State<G111Panel> {
  late final int generation=widget.session.generation;
  bool invalidated=false;
  bool get active=>mounted&&!invalidated&&widget.session.signedIn&&widget.session.generation==generation&&widget.session.selected?.id==widget.workspace&&widget.session.selected?.personal==true;
  String page='home', mode='week';
  DateTime date=vnNow();
  String? classId;
  bool busy=false;
  late Future<Json> data;
  final pending=<String,String>{};
  @override void initState(){super.initState();widget.session.addListener(sessionChanged);data=load();}
  void sessionChanged(){if(mounted&&!active&&!invalidated){setState(()=>invalidated=true);}}
  @override void dispose(){widget.session.removeListener(sessionChanged);super.dispose();}
  String get period=>dateKey(date).substring(0,7);
  String get today=>dateKey(vnNow());
  Future<Json> call(String method,String path,{Json? body,Map<String,String>? query,int? version,bool keyed=false}) async {
    if(!active)throw const ApiFailure(401);
    final signature=keyed?jsonEncode([method,path,body,version]):null;
    if(signature!=null&&!pending.containsKey(signature)&&pending.length>=64) {
      throw const FormatException('Đối chiếu các giao dịch chưa rõ kết quả trước khi tiếp tục');
    }
    final key=signature==null?null:pending.putIfAbsent(signature,operationKey);
    try{
      final j=await widget.session.authorized(method,path,workspace:widget.workspace,body:body,query:query,version:version,idempotencyKey:key);
      if(signature!=null)pending.remove(signature);
      if(!active)throw const ApiFailure(401);
      return j;
    }on ApiFailure catch(e){
      if(signature!=null&&e.status>=400&&e.status<500&&e.status!=401&&e.status!=429){pending.remove(signature);}
      rethrow;
    }
  }
  Future<List<Json>> all(String path,{Map<String,String>? query})async{
    final rows=<Json>[]; final seen=<String>{};String? cursor;
    do{
      final j=await call('GET',path,query:{...?query,'limit':'100',if(cursor!=null)'cursor':cursor});
      rows.addAll(items(j));cursor=j['nextCursor'] as String?;
      if(cursor!=null&&(!seen.add(cursor)||seen.length>=10))throw const FormatException('Danh sách quá lớn. Chọn phạm vi nhỏ hơn.');
    }while(cursor!=null);
    return rows;
  }
  Map<String,String> choices(List<Json> rows,String Function(Json) title,{String key='id'})=>{for(final r in rows)r[key] as String:'${title(r)} · ${(r[key] as String).substring(0,8)}'};
  Future<Json> load() async {
    final targetPage=page, targetDate=date, targetMode=mode, targetPeriod=period, selected=classId;
    switch(targetPage){
      case 'profile':return call('GET','profile');
      case 'calendar': {
        final range=calendarWindow(targetDate,targetMode);
        final j=await call('GET','calendar/events',query:range);
        final classes=await all('classes');
        return {...j,'names':{for(final r in classes)r['id']:r['name']}};
      }
      case 'income': {
        final range=calendarWindow(targetDate,'month');
        final d=await Future.wait([call('GET','finance/dashboard',query:{'period':targetPeriod}),call('GET','finance/summary',query:range)]);
        Json? closed;
        try{closed=await call('GET','finance/closes/$targetPeriod');}on ApiFailure catch(e){if(e.status!=404)rethrow;}
        return {'dashboard':d[0],'summary':d[1],'close':closed};
      }
      case 'packages':
      case 'ledger': {
        final classes=await all('classes');
        if(selected==null||!classes.any((r)=>r['id']==selected))return {'classes':classes};
        if(targetPage=='packages')return {'classes':classes,'packages':items(await call('GET','finance/packages',query:{'classId':selected}))};
        final inv=await all('finance/invoices',query:{'classId':selected,'period':targetPeriod});
        final ledger=await all('finance/ledger',query:{'classId':selected});
        final credits=items(await call('GET','finance/credits',query:{'classId':selected}));
        return {'classes':classes,'invoices':inv,'entries':ledger,'credits':credits};
      }
      default:return {};
    }
  }
  void go(String p){if(!active||busy)return;setState((){page=p;classId=null;data=load();});}
  Future<void> reload()async{if(!active)return;setState(()=>data=load());try{await data;}catch(_){}}
  void note(String message){if(active)ScaffoldMessenger.of(context).showSnackBar(SnackBar(content:Text(message)));}
  Future<void> act(Future<void> Function() fn,{bool refresh=true})async{
    if(!active||busy)return;setState(()=>busy=true);
    try{await fn();if(refresh&&active)await reload();}
    on FormatException catch(e){note(e.message);}
    on ApiFailure catch(e){note('${e.message} Tải lại và đối chiếu trước khi thử lại.');}
    catch(_){note('Không hoàn thành. Kiểm tra dữ liệu và kết nối.');}
    finally{if(active)setState(()=>busy=false);}
  }
  Future<Map<String,String>?> ask(String title,List<FieldSpec> fields,{String note='',String submit='Xác nhận'})async{
    if(!active)return null;
    final f=await showDialog<Map<String,String>>(context:context,barrierDismissible:false,builder:(_)=>InputDialog(title:title,fields:fields,note:note,submit:submit));
    return active?f:null;
  }
  Future<bool> confirm(String title,String note)async=>await ask(title,[],note:note)!=null;
  Widget button(String title,Future<void> Function() f,{bool refresh=true})=>OutlinedButton(onPressed:busy?null:()=>act(f,refresh:refresh),child:Text(title));
  Widget block(String title,List<Widget> children)=>Card(child:Padding(padding:const EdgeInsets.all(14),child:Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:[Text(title,style:Theme.of(context).textTheme.titleMedium),const SizedBox(height:8),...children])));
  Widget nav(String title,String p,IconData icon)=>Card(child:ListTile(leading:Icon(icon),title:Text(title),trailing:const Icon(Icons.chevron_right),onTap:busy?null:()=>go(p)));
  Future<void> editProfile(Json p)async{
    final f=await ask('Hồ sơ gia sư',[
      for(final e in {'subjects':'Môn dạy','gradeLevels':'Khối / trình độ','qualifications':'Bằng cấp, chứng chỉ','teachingModes':'ONLINE, OFFLINE','areas':'Khu vực'}.entries)FieldSpec(e.key,e.value,initial:(p[e.key] as List).join(', ')),
      FieldSpec('experienceYears','Kinh nghiệm (năm)',initial:textOf(p['experienceYears'])),
      FieldSpec('gapMinutes','Khoảng nghỉ (phút)',initial:textOf(p['gapMinutes'])),
      FieldSpec('includeMakeupsInMatching','Tính học bù khi tìm lớp',initial:textOf(p['includeMakeupsInMatching']),options:const {'false':'Không','true':'Có'}),
    ],note:'Các danh sách phân cách bằng dấu phẩy. Hồ sơ không tự đổi bộ lọc Bot. Múi giờ Việt Nam.');
    if(f==null)return;
    await call('PUT','profile',body:profileBody(f),version:p['version'] as int);note('Đã cập nhật hồ sơ.');
  }
  Future<void> chooseDate()async{
    final selected=await showDatePicker(context:context,initialDate:DateTime(date.year,date.month,date.day),firstDate:DateTime(1901),lastDate:DateTime(2099,12,31));
    if(selected!=null&&active){setState((){date=DateTime.utc(selected.year,selected.month,selected.day);data=load();});}
  }
  void shift(int n,{bool monthly=false}){
    if(busy||!active)return;
    final d=monthly||mode=='month'?DateTime.utc(date.year,date.month+n):DateTime.utc(date.year,date.month,date.day+n*(mode=='day'?1:7));
    if(d.year<1901||d.year>2099)return;
    setState((){date=d;data=load();});
  }
  Widget dateBar({bool monthly=false})=>Row(children:[IconButton(onPressed:busy?null:()=>shift(-1,monthly:monthly),icon:const Icon(Icons.chevron_left),tooltip:'Trước'),Expanded(child:TextButton(onPressed:busy?null:chooseDate,child:Text(monthly?period:dateKey(date)))),IconButton(onPressed:busy?null:()=>shift(1,monthly:monthly),icon:const Icon(Icons.chevron_right),tooltip:'Sau')]);
  Widget calendarGrid(Json j,List<Json> rows){
    final range=calendarWindow(date,mode); final from=checkedDay(range['from']!); final until=checkedDay(range['until']!);
    final counts=<String,int>{};
    for(final r in rows){final k=textOf(r['date']);counts[k]=(counts[k]??0)+1;}
    final missing=(j['missingScheduleDates'] as List).toSet();
    final first=from.subtract(Duration(days:from.weekday-1));
    final length=until.difference(first).inDays;
    final weeks=(length+6)~/7;
    Widget cell(DateTime d){
      final key=dateKey(d); final inside=!d.isBefore(from)&&d.isBefore(until); final n=counts[key]??0;
      final selected=key==dateKey(date);
      return Expanded(child:Padding(padding:const EdgeInsets.all(2),child:Material(color:selected?Theme.of(context).colorScheme.primaryContainer:Theme.of(context).colorScheme.surfaceContainerLow,borderRadius:BorderRadius.circular(8),child:InkWell(borderRadius:BorderRadius.circular(8),onTap:!inside||busy?null:(){setState((){date=d;mode='day';data=load();});},child:Padding(padding:const EdgeInsets.symmetric(vertical:8),child:Column(mainAxisSize:MainAxisSize.min,children:[Text('${d.day}',style:TextStyle(color:inside?null:Theme.of(context).colorScheme.outline,fontWeight:key==today?FontWeight.bold:FontWeight.normal)),Text(inside?(missing.contains(key)?'!':n==0?'·':'$n'):' ',style:Theme.of(context).textTheme.labelSmall)]))))));
    }
    return block('Số sự kiện theo ngày',[Row(children:[for(final day in ['T2','T3','T4','T5','T6','T7','CN'])Expanded(child:Text(day,textAlign:TextAlign.center,style:Theme.of(context).textTheme.labelSmall))]),for(var w=0;w<weeks;w++)Row(children:[for(var d=0;d<7;d++)cell(first.add(Duration(days:w*7+d)))]),const Text('Chạm ngày để xem chi tiết. ! = thiếu lịch, · = chưa có sự kiện.')]);
  }
  Future<void> mark(Json r)async{
    final original=r['kind']=='LESSON';
    final f=await ask('Điểm danh',[FieldSpec('status','Kết quả',initial:'ATTENDED',options:{'ATTENDED':'Đã học','ABSENT_FREE':'Nghỉ không phí','ABSENT_CHARGED':'Nghỉ có phí',if(original)'PLANNED':'Dự kiến'})],note:'${r['date']} ${clock(r['start'])}–${clock(r['end'])}. Thao tác ảnh hưởng học phí.');
    if(f==null)return;
    await call('PUT',original?'calendar/lessons/${Uri.encodeComponent(r['id'] as String)}/attendance':'calendar/makeups/${r['id']}/attendance',body:{if(original)...{'classId':r['classId'],'date':r['date'],'start':r['start']},'status':f['status']},version:r['version'] as int);note('Đã lưu điểm danh.');
  }
  Future<void> makeup(Json r)async{
    final tomorrow=dateKey(vnNow().add(const Duration(days:1)));
    final f=await ask('Tạo lịch học bù',[FieldSpec('date','Ngày bù YYYY-MM-DD',initial:tomorrow.compareTo(textOf(r['date']))<0?textOf(r['date']):tomorrow),FieldSpec('start','Bắt đầu HH:mm',initial:clock(r['start'])),FieldSpec('end','Kết thúc HH:mm',initial:clock(r['end']))],note:'Chỉ tạo một lịch bù cho buổi nghỉ không phí. Backend kiểm tra lịch thực tế, không thay đổi tùy chọn lọc Bot.');
    if(f==null)return;
    final start=minute(f['start']!),end=minute(f['end']!);if(end<=start)throw const FormatException('Giờ kết thúc phải sau bắt đầu');
    await call('POST','calendar/makeups',body:{'exceptionId':r['exceptionId'],'slot':{'date':dateKey(checkedDay(f['date']!)),'start':start,'end':end}},version:r['version'] as int,keyed:true);note('Đã tạo lịch bù.');
  }
  Future<void> cancelMakeup(Json r)async{
    if(!await confirm('Hủy lịch bù','Chỉ hủy buổi bù chưa diễn ra. Buổi nghỉ gốc vẫn giữ nguyên.'))return;
    await call('DELETE','calendar/makeups/${r['id']}',version:r['version'] as int);note('Đã hủy lịch bù.');
  }
  Future<void> closeMonth()async{
    if(!await confirm('Chốt sổ $period','Chốt tháng đã kết thúc; không thể ghi lùi khoản thu/chi vào tháng đã chốt. Đây là ảnh chụp số liệu tại thời điểm chốt, không xóa dữ liệu.'))return;
    await call('POST','finance/closes',body:{'period':period});note('Đã chốt sổ.');
  }
  Widget classSelector(List<Json> rows){
    final opts=choices(rows,(r)=>'${r['name']} (${label(r['billingPolicy'])})');
    return DropdownButtonFormField<String>(key:ValueKey('class:$page:$classId'),isExpanded:true,initialValue:opts.containsKey(classId)?classId:null,decoration:const InputDecoration(labelText:'Chọn lớp'),items:[for(final e in opts.entries)DropdownMenuItem(value:e.key,child:Text(e.value,overflow:TextOverflow.ellipsis))],onChanged:busy?null:(v){setState((){classId=v;data=load();});});
  }
  Future<void> newPackage()async{
    final f=await ask('Tạo gói học',[FieldSpec('startsOn','Bắt đầu YYYY-MM-DD',initial:today),FieldSpec('expiresOn','Hết hạn YYYY-MM-DD',initial:dateKey(vnNow().add(const Duration(days:30)))),const FieldSpec('sessions','Số buổi (1–1000)',initial:'8')],note:'Lớp phải có chính sách PACKAGE. Học phí gói lấy theo phiên bản học phí của lớp. Tạo hóa đơn không đồng nghĩa đã thu tiền.');
    if(f==null)return;
    await call('POST','finance/packages',body:{'classId':classId,'startsOn':dateKey(checkedDay(f['startsOn']!)),'expiresOn':dateKey(checkedDay(f['expiresOn']!)),'sessions':number(f['sessions'],1,1000)},keyed:true);note('Đã tạo gói và hóa đơn.');
  }
  Future<void> usePackage(Json p)async{
    final f=await ask('Trừ một buổi trong gói',[FieldSpec('date','Ngày buổi GỐC YYYY-MM-DD',initial:today),const FieldSpec('start','Giờ bắt đầu GỐC HH:mm')],note:'Chỉ trừ buổi đã xác nhận tính phí. Nếu học bù, dùng ngày giờ buổi gốc. Một buổi chỉ được trừ một lần.');
    if(f==null)return;
    final start=minute(f['start']!);if(start>=1440)throw const FormatException('Giờ bắt đầu không hợp lệ');
    await call('POST','finance/packages/${p['id']}/uses',body:{'date':dateKey(checkedDay(f['date']!)),'start':start},keyed:true);note('Đã trừ buổi.');
  }
  Future<void> extendPackage(Json p)async{
    final f=await ask('Gia hạn gói',[FieldSpec('expiresOn','Hết hạn mới YYYY-MM-DD',initial:dateKey(checkedDay(p['expiresOn'] as String).add(const Duration(days:7))))]);if(f==null)return;
    await call('PATCH','finance/packages/${p['id']}/extend',body:{'expiresOn':dateKey(checkedDay(f['expiresOn']!))},version:p['version'] as int);note('Đã gia hạn.');
  }
  Future<void> packageUses(Json p)async{
    final rows=items(await call('GET','finance/packages/${p['id']}/uses'));
    if (!mounted || !active) {
      return;
    }
    await showDialog<void>(context:context,builder:(dialogContext)=>AlertDialog(title:const Text('Buổi đã trừ'),content:SizedBox(width:420,child:SingleChildScrollView(child:Text(rows.isEmpty?'Chưa trừ buổi nào.':rows.map((r)=>'Gốc: ${r['originalKey']}\nNgày học: ${r['actualDate']}').join('\n\n')))),actions:[TextButton(onPressed:()=>Navigator.pop(dialogContext),child:const Text('Đóng'))]));
  }
  Future<void> financeWrite(String action,Json j)async{
    final inv=(j['invoices'] as List).map(object).toList(),entries=(j['entries'] as List).map(object).toList(),credits=(j['credits'] as List).map(object).toList();
    final invoiceOptions=choices(inv,(r)=>'${r['dueDate']} · còn ${vnd(r['outstandingVnd'])}');
    final receiptOptions=action=='allocations'?choices(credits,(r)=>'${r['occurredOn']} · dư ${vnd(r['creditVnd'])}',key:'receiptId'):choices(entries.where((r)=>r['kind']=='RECEIPT').toList(),(r)=>'${r['occurredOn']} · ${vnd(r['amountVnd'])}');
    final fields=<FieldSpec>[];
    if(['allocations','refunds'].contains(action)){
      if(receiptOptions.isEmpty){note('Chưa có khoản thu phù hợp.');return;}
      fields.add(FieldSpec('receiptId','Khoản thu',initial:receiptOptions.keys.first,options:receiptOptions));
    }
    if(action=='refunds'){
      fields.add(FieldSpec('invoiceId','Hóa đơn đã phân bổ (nếu có)',options:{'':'Hoàn từ tiền dư',...invoiceOptions}));
      fields.add(FieldSpec('occurredOn','Ngày thực tế hoàn tiền',initial:today));
    }else{
      if(invoiceOptions.isEmpty){note('Chưa có hóa đơn trong tháng đã chọn.');return;}
      fields.add(FieldSpec('invoiceId','Hóa đơn',initial:invoiceOptions.keys.first,options:invoiceOptions));
    }
    fields.add(const FieldSpec('amountVnd','Số tiền (VNĐ)'));
    if(action=='discounts'||action=='surcharges'){fields.add(const FieldSpec('reason','Lý do'));}
    final title={'allocations':'Phân bổ khoản thu','refunds':'Ghi nhận đã hoàn tiền','discounts':'Giảm phí','surcharges':'Điều chỉnh tăng phí'}[action]!;
    final f=await ask(title,fields,note:'Chỉ ghi nhận giao dịch thật/điều chỉnh được thỏa thuận. Không chuyển tiền. Backend kiểm tra số dư và chống trùng.');if(f==null)return;
    final body=<String,dynamic>{...f,'amountVnd':number(f['amountVnd'],1,9000000000000000)};
    if(body['invoiceId']==''){body.remove('invoiceId');}
    if(body.containsKey('occurredOn')){body['occurredOn']=dateKey(checkedDay(f['occurredOn']!));}
    await call('POST','finance/$action',body:body,keyed:true);note('Đã ghi nhận.');
  }
  Future<void> invoiceDetail(Json r)async{
    final j=await call('GET','finance/invoices/${r['id']}');
    if (!mounted || !active) {
      return;
    }
    final a=(j['allocations'] as List).map(object).toList();
    await showDialog<void>(context:context,builder:(dialogContext)=>AlertDialog(title:Text('Hóa đơn ${j['dueDate']}'),content:SizedBox(width:420,child:SingleChildScrollView(child:Text('Giá trị: ${vnd(j['amountVnd'])}\nCòn phải thu: ${vnd(j['outstandingVnd'])}\n\n${a.map((x)=>'${x['kind']} · ${vnd(x['amountVnd'])}').join('\n')}'))),actions:[TextButton(onPressed:()=>Navigator.pop(dialogContext),child:const Text('Đóng'))]));
  }
  Future<void> reverse(Json r)async{
    final f=await ask('Đảo bút toán',[const FieldSpec('reason','Lý do điều chỉnh')],note:'Đảo toàn bộ ${r['kind']} ${vnd(r['amountVnd'])}. Không sửa hoặc xóa bút toán gốc.');if(f==null)return;
    await call('POST','finance/reversals',body:{'entryId':r['id'],'reason':f['reason']},keyed:true);note('Đã ghi bút toán đảo.');
  }
  Future<String?> proof()async{
    final f=await ask('Xác thực lại',[const FieldSpec('password','Mật khẩu tài khoản',secret:true)],note:'Mật khẩu chỉ gửi tới Backend đã đăng nhập, không lưu vào tệp hoặc clipboard.');if(f==null)return null;
    try{final j=await call('POST','auth/reauth',body:{'password':f['password']});return j['reauthProof'] as String;}finally{f.clear();}
  }
  Future<void> exportData(String format)async{
    if(!await confirm('Xuất dữ liệu $format','Tệp có thông tin lớp học và tài chính. Không kèm liên hệ phụ huynh. Chỉ lưu vào nơi riêng tư, không tự gửi ra ngoài.'))return;
    final p=await proof();if(p==null)return;
    final j=await call('POST','data/export',body:{'format':format,'includeContacts':false,'reauthProof':p});
    if(nativeFilesEnabled){
      final bytes=format=='xlsx'?base64Decode(j['xlsxBase64'] as String):Uint8List.fromList(utf8.encode(const JsonEncoder.withIndent('  ').convert(j)));
      if(!active)return;
      final saved=await saveExport('tutor-export-${dateKey(vnNow())}.$format',bytes);note(saved?'Đã lưu tệp.':'Đã hủy lưu tệp.');
    }else if(format=='json'){
      if(!await confirm('Sao chép JSON','Clipboard có thể được ứng dụng khác đọc. Chỉ sao chép nếu bạn sẽ lưu ngay vào nơi an toàn.'))return;
      await Clipboard.setData(ClipboardData(text:jsonEncode(j)));note('Đã sao chép JSON; xóa clipboard sau khi lưu.');
    }
  }
  Future<void> importData({bool file=false})async{
    String? raw;
    if(file){raw=await pickStarter();}else{final f=await ask('Nhập dữ liệu starter',[const FieldSpec('document','JSON starter/1',lines:9)],note:'Chỉ nhập học sinh và lớp vào Workspace trống, không phục hồi lịch hoặc sổ tiền.');raw=f?['document'];}
    if(raw==null||!active)return;
    final doc=starterDocument(raw);
    final preview=await call('POST','data/import/preview',body:{'document':doc});
    final counts=object(preview['counts']);
    if(preview['canApply']!=true){note('Workspace không trống, không thể nhập.');return;}
    if(!await confirm('Xem trước nhập','${counts['students']} học sinh, ${counts['classes']} lớp. ${preview['alreadyImported']==true?'Bản này đã nhập. ':''}Không nhập lịch, học phí đã thu, liên hệ hoặc lịch sử. Xác nhận nhập đúng bản vừa kiểm tra?'))return;
    final p=await proof();if(p==null)return;
    final r=await call('POST','data/import/apply',body:{'document':doc,'digest':preview['digest'],'confirmation':'IMPORT_STARTER','reauthProof':p});note(r['alreadyImported']==true?'Dữ liệu đã được nhập trước đó.':'Đã nhập. Khai báo lịch trước khi bật Bot.');
  }
  List<Widget> content(Json j){
    switch(page){
      case 'home':return [const Text('Nghiệp vụ nâng cao · Dữ liệu từ máy chủ'),nav('Hồ sơ gia sư','profile',Icons.person_outline),nav('Lịch ngày / tuần / tháng','calendar',Icons.calendar_month),nav('Thu nhập và chốt sổ','income',Icons.bar_chart),nav('Học phí theo gói','packages',Icons.inventory_2_outlined),nav('Hóa đơn và điều chỉnh thu chi','ledger',Icons.receipt_long),nav('Xuất / nhập dữ liệu','data',Icons.folder_open),nav('Thông báo thiết bị','push',Icons.notifications_outlined)];
      case 'profile':return [block('Hồ sơ gia sư',[for(final k in ['subjects','gradeLevels','qualifications','teachingModes','areas','experienceYears','gapMinutes','includeMakeupsInMatching'])Text('${{'subjects':'Môn','gradeLevels':'Khối','qualifications':'Chứng chỉ','teachingModes':'Hình thức','areas':'Khu vực','experienceYears':'Kinh nghiệm (năm)','gapMinutes':'Khoảng nghỉ (phút)','includeMakeupsInMatching':'Tính học bù khi tìm lớp'}[k]}: ${j[k] is List?(j[k] as List).join(', '):textOf(j[k])}'),button('Sửa hồ sơ',()=>editProfile(j))])];
      case 'calendar': {
        final rows=items(j),names=object(j['names']);final missing=j['missingScheduleDates'] as List;
        return [SegmentedButton<String>(segments:const [ButtonSegment(value:'day',label:Text('Ngày')),ButtonSegment(value:'week',label:Text('Tuần')),ButtonSegment(value:'month',label:Text('Tháng'))],selected:{mode},onSelectionChanged:busy?null:(s){setState((){mode=s.single;data=load();});}),dateBar(),Text('${j['from']} đến trước ${j['until']} · GMT+7'),if(missing.isNotEmpty)Text('Thiếu lịch ${missing.length} ngày. Không xem những ngày này là rảnh.'),if(mode!='day')calendarGrid(j,rows),if(rows.isEmpty)const Text('Không có sự kiện trong phạm vi.'),for(final r in rows)block('${r['date']} · ${clock(r['start'])}–${clock(r['end'])}',[Text('${label(r['kind'])} · ${names[r['classId']]??''}'),if(r['attendance']!=null)Text(label(r['attendance'])),if(r['kind']=='LESSON'||r['kind']=='MAKEUP')button('Điểm danh',()=>mark(r)),if(r['kind']=='LESSON'&&r['attendance']=='ABSENT_FREE'&&r['exceptionId'] is String&&r['hasMakeup']!=true)button('Tạo học bù',()=>makeup(r)),if(r['kind']=='MAKEUP'&&r['attendance']=='PLANNED')button('Hủy học bù',()=>cancelMakeup(r))])];
      }
      case 'income': {
        final d=object(j['dashboard']),s=object(j['summary']),closed=j['close'];
        return [dateBar(monthly:true),block('Dự báo học phí',[Text(vnd(d['projectedVnd']),style:Theme.of(context).textTheme.headlineSmall),Text('Đã dạy: ${vnd(d['earnedVnd'])}'),Text('Dự kiến đến hạn: ${vnd(d['estimatedDueVnd'])}'),if(d['complete']!=true)const Text('Chưa đầy đủ: kiểm tra lịch, lớp theo gói và dữ liệu thiếu.')]),block('Dòng tiền thực tế',[for(final e in {'receiptsVnd':'Đã thu','refundsVnd':'Hoàn tiền','expensesVnd':'Chi phí','netAfterExpensesVnd':'Ròng sau chi phí'}.entries)Text('${e.value}: ${vnd(s[e.key])}'),Text('Còn phải thu tại thời điểm truy vấn: ${vnd(object(s['allOutstanding'])['outstandingDueVnd'])}')]),block('Chốt sổ tháng',[if(closed is Map)...[const Text('Đã chốt. Dữ liệu tại thời điểm chốt:'),for(final k in ['receiptsVnd','refundsVnd','expensesVnd','netAfterExpensesVnd'])Text('${{'receiptsVnd':'Thu','refundsVnd':'Hoàn','expensesVnd':'Chi','netAfterExpensesVnd':'Ròng'}[k]}: ${vnd(object(closed['snapshot'])[k])}') ]else if(period.compareTo(today.substring(0,7))<0)button('Chốt sổ tháng',closeMonth)else const Text('Chỉ chốt tháng đã kết thúc.')])];
      }
      case 'packages': {
        final classes=(j['classes'] as List).map(object).toList();final pk=j['packages'];
        return [classSelector(classes),if(pk is List)...[if(classes.any((r)=>r['id']==classId&&r['billingPolicy']=='PACKAGE'))button('Tạo gói học',newPackage),if(pk.isEmpty)const Text('Chưa có gói.'),for(final raw in pk) ...packageCards(object(raw))]];
      }
      case 'ledger': {
        final classes=(j['classes'] as List).map(object).toList();
        return [classSelector(classes),dateBar(monthly:true),if(j['invoices'] is List)...[const Text('Hóa đơn theo tháng đã chọn; khoản thu và tiền dư theo toàn bộ lớp.'),for(final a in ['allocations','refunds','discounts','surcharges'])button({'allocations':'Phân bổ tiền dư','refunds':'Ghi nhận hoàn tiền','discounts':'Giảm phí','surcharges':'Tăng phí'}[a]!,()=>financeWrite(a,j)),for(final r in (j['invoices'] as List).map(object))block('Hóa đơn ${r['dueDate']}',[Text('Giá trị ${vnd(r['amountVnd'])} · còn ${vnd(r['outstandingVnd'])}'),button('Xem phân bổ',()=>invoiceDetail(r),refresh:false)]),const Text('Sổ giao dịch của lớp'),for(final r in (j['entries'] as List).map(object))block('${r['kind']} · ${vnd(r['amountVnd'])}',[Text(textOf(r['occurredOn'])),if(['DISCOUNT','SURCHARGE','EXPENSE'].contains(r['kind']))button('Đảo toàn bộ',()=>reverse(r))])]];
      }
      case 'data':return [const Text('Xuất dữ liệu không chứa thông tin liên hệ. Không khôi phục đầy đủ từ bản xuất.'),button(nativeFilesEnabled?'Lưu JSON':'Xuất JSON (clipboard)',()=>exportData('json'),refresh:false),if(nativeFilesEnabled)button('Lưu Excel XLSX',()=>exportData('xlsx'),refresh:false),if(!nativeFilesEnabled)const Text('Lưu tệp JSON/XLSX cần bật tích hợp file native; xem hướng dẫn.'),button('Nhập starter JSON (dán)',()=>importData(),refresh:false),if(nativeFilesEnabled)button('Chọn tệp starter JSON',()=>importData(file:true),refresh:false)];
      case 'push':return [const Text('Cấu hình native tùy chọn: extras/g111-native/README.md.'),G11PushEntry(session:widget.session,workspace:widget.workspace)];
      default:return [];
    }
  }
  List<Widget> packageCards(Json p)=>[block('Gói ${p['startsOn']} – ${p['expiresOn']}',[Text('${p['used']}/${p['sessions']} buổi · còn ${p['remaining']} · ${label(p['status'])}'),button('Lịch sử sử dụng',()=>packageUses(p),refresh:false),if(p['cancelled']!=true)...[if((p['remaining'] as int)>0)button('Trừ buổi đã học',()=>usePackage(p)),button('Gia hạn',()=>extendPackage(p)),button('Hủy gói',()async{if(await confirm('Hủy gói','Không tự hoàn tiền hoặc xóa hóa đơn.')){await call('PATCH','finance/packages/${p['id']}/cancel',version:p['version'] as int);note('Đã hủy gói.');}})]])];
  @override Widget build(BuildContext context)=>Scaffold(appBar:AppBar(title:Text(page=='home'?'Gia sư nâng cao':{'profile':'Hồ sơ','calendar':'Lịch dạy','income':'Thu nhập','packages':'Gói học','ledger':'Hóa đơn','data':'Dữ liệu','push':'Thông báo'}[page]??'Gia sư'),actions:[if(page!='home')IconButton(onPressed:busy?null:()=>go('home'),icon:const Icon(Icons.home_outlined),tooltip:'Danh mục'),IconButton(onPressed:busy?null:reload,icon:const Icon(Icons.refresh),tooltip:'Tải lại')]),body:!active?const Center(child:Text('Phiên hoặc Workspace đã thay đổi. Quay lại ứng dụng.')):SafeArea(child:Column(children:[if(busy)const LinearProgressIndicator(),Expanded(child:FutureBuilder<Json>(future:data,builder:(context,s){if(s.connectionState!=ConnectionState.done)return const Center(child:CircularProgressIndicator());if(s.hasError)return Center(child:Column(mainAxisSize:MainAxisSize.min,children:[Text(s.error is ApiFailure?(s.error as ApiFailure).message:'Không tải được dữ liệu.'),OutlinedButton(onPressed:busy?null:reload,child:const Text('Thử lại'))]));try{final widgets=content(s.data!);return ListView.builder(padding:const EdgeInsets.all(12),itemCount:widgets.length,itemBuilder:(context,i)=>widgets[i]);}catch(_){return Center(child:OutlinedButton(onPressed:busy?null:reload,child:const Text('Dữ liệu không hợp lệ. Tải lại')));}}))])));
}
