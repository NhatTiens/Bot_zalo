import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import '../core/api.dart';

abstract class TokenStore {
  Future<String?> read();
  Future<void> write(String token);
  Future<void> clear();
}
class SecureTokenStore implements TokenStore {
  final FlutterSecureStorage storage;
  final String key;
  SecureTokenStore(Uri base, {this.storage = const FlutterSecureStorage(
    aOptions: AndroidOptions(encryptedSharedPreferences: true),
    iOptions: IOSOptions(accessibility: KeychainAccessibility.unlocked_this_device),
  )}) : key = 'zat.refresh.${base64Url.encode(utf8.encode(base.toString()))}';
  @override Future<String?> read() => storage.read(key: key);
  @override Future<void> write(String token) => storage.write(key: key, value: token);
  @override Future<void> clear() => storage.delete(key: key);
}
class Workspace {
  final String id, name, kind, role;
  Workspace.fromJson(Json j) : id=j['id'] as String, name=j['name'] as String,
    kind=j['kind'] as String, role=j['role'] as String {
    if (!['PERSONAL','ORG'].contains(kind) || id.isEmpty) throw const ApiFailure(502);
  }
  bool get personal => kind == 'PERSONAL';
}
class Session extends ChangeNotifier {
  final Api api;
  final TokenStore store;
  Session(this.api, this.store);
  String? _access, _refresh;
  Future<void>? _rotation;
  DateTime? _expires;
  bool loading = true, busy = false;
  String? error, email;
  List<Workspace> workspaces = [];
  Workspace? selected;
  bool get signedIn => _access != null;
  int _generation = 0;
  int get generation => _generation;
  bool _disposed = false, _closing = false;
  void _notify() { if (!_disposed) notifyListeners(); }
  @override void dispose() { _disposed = true; super.dispose(); }
  String _token(Json j, String key, String prefix) {
    final t = j[key];
    if (t is! String || !RegExp('^$prefix' r'\.[0-9a-fA-F-]{36}\.[A-Za-z0-9_-]{43}$').hasMatch(t)) {
      throw const ApiFailure(502);
    }
    return t;
  }
  Future<void> _accept(Json j) async {
    final a = _token(j, 'accessToken', 'a');
    final r = _token(j, 'refreshToken', 'r');
    final seconds = j['expiresIn'];
    if (seconds is! int || seconds < 1 || seconds > 900) throw const ApiFailure(502);
    await store.write(r);
    _access=a; _refresh=r; _expires=DateTime.now().add(Duration(seconds: seconds));
  }
  Future<void> _forget() async {
    _access=null; _refresh=null; _expires=null; email=null; selected=null; workspaces=[]; _generation++;
    _notify();
    await store.clear();
  }
  Future<void> initialize() async {
    loading=true; error=null; _notify();
    try {
      _refresh=await store.read();
      if (_refresh!=null) { await rotate(); await loadIdentity(); }
    } catch (_) { error='Không thể khôi phục phiên. Hãy đăng nhập lại.'; try { await _forget(); } catch (_) { error='Không thể xóa phiên trên thiết bị. Hãy kiểm tra bộ nhớ bảo mật.'; } }
    finally { loading=false; _notify(); }
  }
  Future<void> rotate() => _rotation ??= _rotate().whenComplete(() { _rotation=null; });
  Future<void> _rotate() async {
    final r=_refresh;
    if (r==null) throw const ApiFailure(401);
    try {
      // Delete old refresh before network use: ambiguous timeout/crash must not replay it.
      await store.clear();
      final j=await api.send('POST','auth/refresh',body:{'refreshToken':r});
      await _accept(j);
    } catch (_) { await _forget(); rethrow; }
  }
  Future<Json> authorized(String method,String path,{Json? body, String? workspace, Map<String, String>? query, int? version, String? idempotencyKey}) async {
    // G11 scoped mutation headers
    final g=_generation;
    if (_access==null || _closing) throw const ApiFailure(401);
    if (_expires!.isBefore(DateTime.now().add(const Duration(seconds: 20)))) await rotate();
    if (g!=_generation || _access==null) throw const ApiFailure(401);
    final used=_access;
    Json result;
    try { result=await api.send(method,path,body:body,access:used,workspace:workspace,query:query,version:version,idempotencyKey:idempotencyKey); }
    on ApiFailure catch(e) {
      if(e.status!=401 || method!='GET' || g!=_generation || _closing) rethrow;
      if (_access==used) await rotate();
      if (g!=_generation || _access==null) throw const ApiFailure(401);
      result=await api.send(method,path,access:_access,workspace:workspace,query:query);
    }
    if(g!=_generation || _closing) throw const ApiFailure(401);
    return result;
  }
  Future<void> loadIdentity() async {
    final me=await authorized('GET','users/me');
    final all=<Workspace>[]; String? cursor; final seen=<String>{};
    do {
      final j=await authorized('GET','workspaces',query:{'limit':'100',if(cursor!=null)'cursor':cursor});
      all.addAll(items(j).map(Workspace.fromJson));
      cursor=j['nextCursor'] as String?;
      if(cursor!=null && (!seen.add(cursor)||seen.length>=50)) throw const ApiFailure(502);
    } while(cursor!=null);
    final prior=selected?.id;
    workspaces=all; email=me['email'] as String;
    selected=null;
    for(final w in all){if(w.id==prior){selected=w;break;}}
    selected ??= all.isEmpty?null:all.firstWhere((w)=>w.personal,orElse:()=>all.first);
    _notify();
  }
  Future<void> login(String e,String p) async {
    if(busy||loading||signedIn) return;
    busy=true;error=null;_notify();
    try { await _accept(await api.send('POST','auth/login',body:{'email':e,'password':p,'deviceLabel':'Flutter mobile'})); await loadIdentity(); }
    catch (_) { try {await _forget();} catch (_) {throw const ApiFailure(500);} rethrow; }
    finally {busy=false;_notify();}
  }
  void select(String id) { if(busy||loading)return; selected=workspaces.firstWhere((w)=>w.id==id);_notify(); }
  Future<void> reload() async { if(busy)return;busy=true;_notify();try{await loadIdentity();}finally{busy=false;_notify();} }
  Future<void> createOrg(String name) async { if(busy)return;busy=true;_notify();try{await authorized('POST','workspaces',body:{'name':name});await loadIdentity();}finally{busy=false;_notify();} }
  Future<bool> logout() async {
    if(busy)return false;busy=true;_closing=true;_generation++;_notify();bool revoked=false;
    try { if(_rotation!=null) await _rotation; if(_access!=null && _refresh!=null){if(_expires!.isBefore(DateTime.now().add(const Duration(seconds: 20)))) await rotate(); await api.send('POST','auth/logout',access:_access,body:{'refreshToken':_refresh});revoked=true;} }
    catch (_) { /* Local logout still mandatory. Remote revoke may be unavailable. */ }
    finally {try{await _forget();}finally{busy=false;_closing=false;_notify();}}
    return revoked;
  }
}
