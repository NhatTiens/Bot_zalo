import 'package:flutter/widgets.dart';
import '../auth/session.dart';

bool get nativePushEnabled => false;

/// Core build keeps live Firebase disabled until native setup is explicitly installed.
class G111PushHost extends StatelessWidget {
  const G111PushHost({super.key,required this.session,required this.child});
  final Session session;
  final Widget child;
  @override Widget build(BuildContext context)=>child;
}
