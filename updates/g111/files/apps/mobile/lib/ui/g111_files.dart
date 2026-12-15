import 'dart:typed_data';

// Optional native file picker is installed separately. Core has no new plugin.
bool get nativeFilesEnabled => false;
Future<bool> saveExport(String name, Uint8List bytes) async =>
    throw UnsupportedError('Chưa bật lưu file native');
Future<String?> pickStarter() async =>
    throw UnsupportedError('Chưa bật chọn file native');
