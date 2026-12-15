import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;

typedef Json = Map<String, dynamic>;
class ApiFailure implements Exception {
  final int status;
  const ApiFailure(this.status);
  String get message => switch (status) {
    0 => 'Không kết nối được máy chủ. Kiểm tra mạng và thử lại.',
    400 => 'Thông tin không hợp lệ.',
    401 => 'Thông tin đăng nhập hoặc phiên không hợp lệ.',
    403 => 'Bạn không có quyền thực hiện thao tác này.',
    404 => 'Không tìm thấy dữ liệu hoặc không có quyền truy cập.',
    409 => 'Dữ liệu xung đột. Hãy tải lại.',
    412 => 'Dữ liệu đã thay đổi. Hãy tải lại.',
    429 => 'Quá nhiều yêu cầu. Vui lòng thử lại sau.',
    503 => 'Máy chủ chưa sẵn sàng.',
    _ => 'Không thể xử lý yêu cầu.',
  };
  @override String toString() => message;
}
Json object(dynamic value) {
  if (value is! Map<String, dynamic>) throw const ApiFailure(502);
  return value;
}
List<Json> items(Json value) {
  final list = value['items'];
  if (list is! List) throw const ApiFailure(502);
  return list.map(object).toList(growable: false);
}
class Api {
  final Uri base;
  final http.Client client;
  Api(this.base, this.client, {bool debug = kDebugMode}) {
    if (base.userInfo.isNotEmpty || base.hasQuery || base.hasFragment ||
        base.path != '/api/v1/' || base.host.isEmpty ||
        !(base.scheme == 'https' || (debug && base.scheme == 'http' &&
          const ['127.0.0.1', 'localhost', '10.0.2.2'].contains(base.host)))) {
      throw ArgumentError('API URL phải là HTTPS /api/v1/; HTTP chỉ cho loopback debug.');
    }
  }
  Future<Json> send(String method, String path, {Json? body, String? access,
      String? workspace, Map<String, String>? query, int? version, String? idempotencyKey}) async {
    // Relative paths only. No redirects: credentials never follow a redirect.
    if (!(RegExp(r'^[a-zA-Z0-9/_-]+$').hasMatch(path) || RegExp(r'^calendar/lessons/[a-fA-F0-9-]{36}%3[Aa]\d{4}-\d{2}-\d{2}%3[Aa]\d{1,4}/attendance$').hasMatch(path)) || path.startsWith('/')) {
      throw ArgumentError('Invalid API path');
    }
    final req = http.Request(method, base.resolve(path).replace(queryParameters: query));
    req.followRedirects = false;
    // G11 scoped mutation headers
    if (version != null) {
      if (version < 1) throw ArgumentError('Invalid version');
      req.headers['If-Match'] = '"$version"';
    }
    if (idempotencyKey != null) {
      if (!RegExp(r'^[A-Za-z0-9._:-]{16,128}$').hasMatch(idempotencyKey)) {
        throw ArgumentError('Invalid operation key');
      }
      req.headers['Idempotency-Key'] = idempotencyKey;
    }
    // G111 XLSX export: only this authenticated POST can return a binary envelope.
    final xlsx = method == 'POST' && path == 'data/export' && body?['format'] == 'xlsx';
    req.headers['Accept'] = xlsx ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : 'application/json';
    if (access != null) req.headers['Authorization'] = 'Bearer $access';
    if (workspace != null) req.headers['X-Workspace-Id'] = workspace;
    if (body != null) { req.headers['Content-Type'] = 'application/json'; req.body = jsonEncode(body); }
    try {
      final res = await client.send(req).then(http.Response.fromStream).timeout(const Duration(seconds: 15));
      if (res.statusCode < 200 || res.statusCode >= 300) throw ApiFailure(res.statusCode);
      if (res.bodyBytes.length > 8 * 1024 * 1024) throw const ApiFailure(502);
      if (xlsx) {
        final contentType = (res.headers['content-type'] ?? '').split(';').first.trim().toLowerCase();
        final b = res.bodyBytes;
        if (contentType != 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' || b.length < 4 || b[0] != 0x50 || b[1] != 0x4b || b[2] != 3 || b[3] != 4) {
          throw const ApiFailure(502);
        }
        return {'xlsxBase64': base64Encode(b)};
      }
      return object(jsonDecode(utf8.decode(res.bodyBytes)));
    } on ApiFailure { rethrow; }
      on FormatException { throw const ApiFailure(502); }
      on Exception { throw const ApiFailure(0); }
  }
}
