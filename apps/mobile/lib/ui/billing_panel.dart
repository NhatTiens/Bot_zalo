import 'dart:math';
import 'package:flutter/material.dart';
import '../auth/session.dart';
import '../core/api.dart';

String billingRequestId() {
  final random = Random.secure();
  final bytes = List.generate(16, (_) => random.nextInt(256));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  final hex = bytes.map((v) => v.toRadixString(16).padLeft(2, '0')).join();
  return '${hex.substring(0,8)}-${hex.substring(8,12)}-${hex.substring(12,16)}-${hex.substring(16,20)}-${hex.substring(20)}';
}
String billingState(Object? value) => switch (value) {
  'SIMULATED' => 'Đã xác nhận giả lập',
  'PENDING' => 'Chờ xác nhận giả lập',
  'EXPIRED' => 'Hết hạn',
  _ => 'Không rõ trạng thái',
};
String billingMoney(Object? v) => v is int && v > 0 ? '${v.toString().replaceAllMapped(RegExp(r'\B(?=(\d{3})+(?!\d))'), (_) => '.')} đ' : '—';
String billingPlan(Object? p) => switch(p) {'TUTOR_PRO'=>'Tutor Pro','INTERMEDIARY'=>'Intermediary','CENTER'=>'Center','FREE'=>'Free',_=>'Không xác định'};
class BillingPanel extends StatefulWidget {
  final Session session;
  final Workspace workspace;
  const BillingPanel({super.key,required this.session,required this.workspace});
  @override State<BillingPanel> createState()=>_BillingPanelState();
}
class _BillingPanelState extends State<BillingPanel> {
  late final int generation;
  late Future<Json> data;
  Json? pending;
  bool busy=false;
  String? message;
  String get route => widget.workspace.personal?'billing/personal':'billing/organization';
  bool get active => mounted && widget.session.signedIn && widget.session.generation==generation && widget.session.selected?.id==widget.workspace.id;
  @override void initState(){super.initState();generation=widget.session.generation;data=fetch();}
  Future<Json> fetch()=>widget.session.authorized('GET',route,workspace:widget.workspace.id);
  void reload(){if(active&&!busy){setState(()=>data=fetch());}}
  Future<void> choose(Json p) async {
    if(!active||busy||pending!=null)return;
    final ok=await showDialog<bool>(context:context,builder:(ctx)=>AlertDialog(title:const Text('Tạo đơn thử nghiệm?'),content:Text('${billingPlan(p['plan'])} · ${p['days']} ngày · ${billingMoney(p['amountVnd'])}\nKhông thanh toán tiền thật. Đơn hết hạn sau 30 phút.'),actions:[TextButton(onPressed:()=>Navigator.pop(ctx,false),child:const Text('Hủy')),FilledButton(onPressed:()=>Navigator.pop(ctx,true),child:const Text('Tạo đơn thử'))]));
    if(!mounted||!active||ok!=true||busy||pending!=null)return;
    setState(()=>pending={'requestId':billingRequestId(),'plan':p['plan'],'days':p['days'],'amountVnd':p['amountVnd'],'priceVersion':p['priceVersion']});
    await submit();
  }
  Future<void> submit() async {
    final b=pending;
    if(!active||busy||b==null)return;
    setState((){busy=true;message=null;});
    try {
      await widget.session.authorized('POST','$route/orders',workspace:widget.workspace.id,body:b);
      if(!active)return;
      setState((){pending=null;message='Đơn thử nghiệm đã được ghi nhận. Chưa có thanh toán thật.';data=fetch();});
    } on ApiFailure catch(e){
      if(!active)return;
      setState((){message=e.message;if([400,403,404,409,412].contains(e.status)){pending=null;data=fetch();}});
    } catch(_){if(active)setState(()=>message='Chưa xác định kết quả. Thử lại cùng mã đơn.');}
    finally{if(active)setState(()=>busy=false);}
  }
  @override Widget build(BuildContext context)=>AnimatedBuilder(animation:widget.session,builder:(context,child){
    if(!active)return const Scaffold(body:Center(child:Text('Phiên hoặc Workspace đã thay đổi.')));
    return Scaffold(appBar:AppBar(title:const Text('Gói dịch vụ'),actions:[IconButton(onPressed:busy?null:reload,icon:const Icon(Icons.refresh),tooltip:'Tải lại')]),body:SafeArea(child:FutureBuilder<Json>(future:data,builder:(context,snap){
      if(snap.connectionState!=ConnectionState.done)return const Center(child:CircularProgressIndicator());
      if(snap.hasError)return Center(child:TextButton(onPressed:reload,child:const Text('Không đọc được dữ liệu. Thử lại')));
      try{
        final j=snap.data!,s=object(j['subscription']),prices=(j['prices'] as List).map(object),orders=items(j);
        if(j['simulationOnly']!=true||j['checkoutEnabled']!=false)throw const ApiFailure(502);
        return ListView(padding:const EdgeInsets.all(16),children:[
          const Text('Môi trường thử nghiệm — không chuyển tiền hoặc cung cấp thông tin thanh toán.'),
          Card(child:ListTile(title:Text('Gói hiệu lực: ${billingPlan(s['effectivePlan'])}'),subtitle:Text('Hết hạn: ${s['expiresAt']??'—'}\n${s['enforcementEnabled']==true?'Đang áp dụng giới hạn':'Đang ở chế độ thử nghiệm'}'))),
          if(busy)const LinearProgressIndicator(),if(message!=null)Text(message!),
          if(pending!=null)OutlinedButton(onPressed:busy?null:submit,child:const Text('Thử lại cùng mã đơn')),
          Text('Giá thử nghiệm',style:Theme.of(context).textTheme.titleLarge),
          if(prices.isEmpty)const Text('Chưa cấu hình giá.'),
          for(final p in prices)Card(child:ListTile(title:Text('${billingPlan(p['plan'])} · ${p['days']} ngày'),subtitle:Text(billingMoney(p['amountVnd'])),trailing:OutlinedButton(onPressed:busy||pending!=null?null:()=>choose(p),child:const Text('Tạo đơn')))),
          Text('100 đơn gần nhất',style:Theme.of(context).textTheme.titleLarge),
          for (final o in orders)
            Card(
              child: ListTile(
                title: Text('${billingPlan(o['plan'])} · ${billingMoney(o['amountVnd'])}'),
                subtitle: Text('${billingState(o['status'])}\nMã đơn: ${o['requestId']}\nHết hạn đơn: ${o['expiresAt']}'),
              ),
            ),
          if(orders.isEmpty)const Text('Chưa có đơn thử nghiệm.'),
        ]);
      }catch(_){return const Center(child:Text('Dữ liệu gói dịch vụ không hợp lệ.'));}
    })));
  });
}
