import 'package:flutter/material.dart';
import '../auth/session.dart';

/// Optional Firebase implementation can replace this entry after native setup.
class G11PushEntry extends StatelessWidget {
  const G11PushEntry({super.key, required this.session, required this.workspace});
  final Session session;
  final String workspace;
  @override Widget build(BuildContext context) => const Text('Push chưa được bật trong bản build này. Xem extras/g11-firebase/README.md.');
}
