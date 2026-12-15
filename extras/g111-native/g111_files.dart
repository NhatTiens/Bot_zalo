import 'dart:convert';
import 'dart:typed_data';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/foundation.dart';

bool get nativeFilesEnabled=>!kIsWeb&&[TargetPlatform.android,TargetPlatform.iOS].contains(defaultTargetPlatform);
Future<bool> saveExport(String name,Uint8List bytes)async{
  if(!nativeFilesEnabled)throw UnsupportedError('Chỉ hỗ trợ Android / iOS');
  if(bytes.length>8*1024*1024)throw const FormatException('Tệp xuất vượt quá giới hạn');
  // Android/iOS document picker writes bytes to the user-selected destination.
  final location=await FilePicker.platform.saveFile(dialogTitle:'Lưu bản xuất riêng tư',fileName:name,bytes:bytes);
  return location!=null;
}
Future<String?> pickStarter()async{
  if(!nativeFilesEnabled)throw UnsupportedError('Chỉ hỗ trợ Android / iOS');
  final result=await FilePicker.platform.pickFiles(type:FileType.custom,allowedExtensions:['json'],allowMultiple:false,withData:false);
  if(result==null)return null;
  final p=result.files.single;
  if(p.size>60000)throw const FormatException('Tệp nhập vượt 60.000 byte');
  final x=p.xFile;
  if(await x.length()>60000)throw const FormatException('Tệp nhập vượt 60.000 byte');
  final bytes=await x.readAsBytes();
  if(bytes.length>60000)throw const FormatException('Tệp nhập vượt 60.000 byte');
  return utf8.decode(bytes);
}
