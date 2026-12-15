import 'package:flutter/material.dart';
import '../auth/session.dart';
import '../core/api.dart';
import 'tutor_hub.dart';
import 'organization_hub.dart';
import 'billing_panel.dart';

String dateKey(DateTime d) =>
    '${d.year.toString().padLeft(4, '0')}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';
DateTime vnNow() => DateTime.now().toUtc().add(const Duration(hours: 7));
String clock(dynamic minutes) {
  if (minutes is! int || minutes < 0 || minutes > 1440) return '—';
  return '${(minutes ~/ 60).toString().padLeft(2, '0')}:${(minutes % 60).toString().padLeft(2, '0')}';
}

String vnd(dynamic value) {
  final s = value.toString();
  if (!RegExp(r'^-?\d+$').hasMatch(s)) return '—';
  return '${s.replaceAllMapped(RegExp(r'\B(?=(\d{3})+(?!\d))'), (_) => '.')} đ';
}

String label(dynamic value) => switch (value) {
  'ACTIVE' => 'Đang hoạt động',
  'PAUSED' => 'Tạm nghỉ',
  'ENDED' => 'Đã kết thúc',
  'ARCHIVED' => 'Đã lưu trữ',
  'ADVANCE_MONTH' => 'Theo tháng',
  'EARNED_SESSION' => 'Theo buổi',
  'EARNED_HOUR' => 'Theo giờ',
  'PACKAGE' => 'Theo gói',
  'LESSON' => 'Buổi học',
  'MAKEUP' => 'Học bù',
  'BUSY' => 'Lịch bận',
  'RESERVATION' => 'Giữ chỗ',
  'ATTENDED' => 'Đã học',
  'ABSENT_FREE' => 'Nghỉ không phí',
  'ABSENT_CHARGED' => 'Nghỉ có phí',
  'PLANNED' => 'Dự kiến',
  _ => value?.toString() ?? '—',
};

class Home extends StatefulWidget {
  final Session session;
  final ThemeMode theme;
  final ValueChanged<ThemeMode> onTheme;
  const Home({
    super.key,
    required this.session,
    required this.theme,
    required this.onTheme,
  });
  @override
  State<Home> createState() => _HomeState();
}

class _HomeState extends State<Home> {
  int tab = 0;
  Future<void> action(Future<void> Function() f) async {
    try {
      await f();
    } on ApiFailure catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(e.message)));
      }
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(const SnackBar(content: Text('Không thể hoàn thành.')));
      }
    }
  }

  Future<void> org() async {
    String name = '';
    final result = await showDialog<String>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Tạo tổ chức'),
        content: TextField(
          onChanged: (v) => name = v,
          maxLength: 200,
          decoration: const InputDecoration(labelText: 'Tên trung tâm'),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: const Text('Hủy'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, name.trim()),
            child: const Text('Tạo'),
          ),
        ],
      ),
    );
    if (result != null && result.isNotEmpty && mounted) {
      await action(() => widget.session.createOrg(result));
    }
  }

  Future<void> logout() async {
    final messenger = ScaffoldMessenger.of(context);
    try {
      final revoked = await widget.session.logout();
      if (!revoked) {
        messenger.showSnackBar(
          const SnackBar(
            content: Text(
              'Đã đăng xuất cục bộ. Phiên máy chủ có thể chưa được thu hồi.',
            ),
          ),
        );
      }
    } catch (_) {
      messenger.showSnackBar(
        const SnackBar(
          content: Text(
            'Không thể xóa phiên lưu trên thiết bị. Kiểm tra bộ nhớ bảo mật.',
          ),
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = widget.session, w = s.selected;
    final personal = w?.personal ?? false;
    final labels = personal?['Lớp học','Lịch dạy','Tài chính','Tài khoản','Điều khiển']
        : ['Tổ chức', 'Tuyển lớp', 'Ứng viên', 'Tài khoản'];
    final icons = personal?[Icons.school_outlined,Icons.calendar_month_outlined,Icons.account_balance_wallet_outlined,Icons.person_outline,Icons.dashboard_outlined]
        : [
            Icons.business_outlined,
            Icons.assignment_outlined,
            Icons.people_outline,
            Icons.person_outline,
          ];
    final Widget body;
    if (w == null) {
      body = const Center(
        child: Text('Chưa có Workspace. Tải lại danh sách hoặc tạo tổ chức.'),
      );
    } else if (tab == 3) {
      body = ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Text(s.email ?? '', style: Theme.of(context).textTheme.titleLarge),
          const SizedBox(height: 8),
          Text('Vai trò: ${w.role}'),
          const SizedBox(height: 16),
          const Text('Giao diện'),
          const SizedBox(height: 8),
          DropdownButtonFormField<ThemeMode>(
            initialValue: widget.theme,
            decoration: const InputDecoration(labelText: 'Chế độ màu'),
            items: const [
              DropdownMenuItem(
                value: ThemeMode.system,
                child: Text('Theo thiết bị'),
              ),
              DropdownMenuItem(value: ThemeMode.light, child: Text('Sáng')),
              DropdownMenuItem(value: ThemeMode.dark, child: Text('Tối')),
            ],
            onChanged: (v) {
              if (v != null) widget.onTheme(v);
            },
          ),
          const SizedBox(height: 20),
          OutlinedButton(
            onPressed: s.busy ? null : org,
            child: const Text('Tạo Workspace tổ chức'),
          ),OutlinedButton(onPressed:s.busy?null:()=>Navigator.of(context).push(MaterialPageRoute<void>(builder:(_)=>OrgInvitations(session:s))),child:const Text('Lời mời tổ chức / ID tài khoản')),
          OutlinedButton(
            onPressed: s.busy ? null : () => action(s.reload),
            child: const Text('Tải lại Workspace'),
          ),
          OutlinedButton(
            onPressed: s.busy ? null : logout,
            child: const Text('Đăng xuất'),
          ),
          if(w.role=='OWNER')OutlinedButton(onPressed:s.busy?null:()=>Navigator.of(context).push(MaterialPageRoute<void>(builder:(_)=>BillingPanel(session:s,workspace:w))),child:const Text('Gói dịch vụ và đơn thử nghiệm')),
          const Text(
            'G12 • Bản thử nghiệm. Kết nối Zalo cá nhân và Push thật chưa nghiệm thu.',
          ),
        ],
      );
    } else if(!personal){body=OrganizationHub(key:ValueKey('${s.generation}:${w.id}:org:$tab'),session:s,workspace:w.id,tab:tab);} else if(tab==4){body=TutorHub(key:ValueKey('${s.generation}:${w.id}:hub'),session:s,workspace:w.id);}
   else{body=TutorData(
        key: ValueKey('${s.generation}:${w.id}:$tab'),
        session: s,
        workspace: w.id,
        tab: tab,
      );
    }
    return Scaffold(
      appBar: AppBar(
        title: Text(personal ? 'Gia sư' : 'Trung tâm gia sư'),
        actions: [
          IconButton(
            tooltip: 'Tải lại Workspace',
            onPressed: s.busy ? null : () => action(s.reload),
            icon: const Icon(Icons.refresh),
          ),
          IconButton(
            tooltip: 'Đăng xuất',
            onPressed: s.busy ? null : logout,
            icon: const Icon(Icons.logout),
          ),
        ],
      ),
      body: SafeArea(
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 4, 16, 12),
              child: DropdownButtonFormField<String>(
                key: ValueKey(w?.id),
                initialValue: w?.id,
                isExpanded: true,
                decoration: const InputDecoration(
                  labelText: 'Không gian làm việc',
                ),
                items: s.workspaces
                    .map(
                      (x) => DropdownMenuItem(
                        value: x.id,
                        child: Text(
                          '${x.name} · ${x.personal ? 'Gia sư' : 'Tổ chức'}',
                          overflow: TextOverflow.ellipsis,
                        ),
                      ),
                    )
                    .toList(),
                onChanged: s.busy
                    ? null
                    : (id) {
                        if (id != null) {
                          setState(() => tab = 0);
                          s.select(id);
                        }
                      },
              ),
            ),
            if (s.busy) const LinearProgressIndicator(),
            Expanded(child: body),
          ],
        ),
      ),
      bottomNavigationBar: NavigationBar(
        selectedIndex:tab<labels.length?tab:0,onDestinationSelected:(v)=>setState(()=>tab=v),destinations:List.generate(labels.length,
          (i) => NavigationDestination(icon: Icon(icons[i]), label: labels[i]),
        ),
      ),
      floatingActionButton: w == null
          ? FloatingActionButton(
              onPressed: s.busy ? null : org,
              tooltip: 'Tạo tổ chức',
              child: const Icon(Icons.add),
            )
          : null,
    );
  }
}

class TutorData extends StatefulWidget {
  final Session session;
  final String workspace;
  final int tab;
  const TutorData({
    super.key,
    required this.session,
    required this.workspace,
    required this.tab,
  });
  @override
  State<TutorData> createState() => _TutorDataState();
}

class _TutorDataState extends State<TutorData> {
  late Future<Json> data;
  bool students = false;
  String? cursor;
  @override
  void initState() {
    super.initState();
    data = fetch();
  }

  Future<Json> fetch() {
    final s = widget.session, w = widget.workspace, d = vnNow();
    if (widget.tab == 0) {
      return s.authorized(
        'GET',
        students ? 'students' : 'classes',
        workspace: w,
        query: {'limit': '25', if (cursor != null) 'cursor': cursor!},
      );
    }
    if (widget.tab == 1) {
      return s.authorized(
        'GET',
        'calendar/events',
        workspace: w,
        query: {
          'from': dateKey(d),
          'until': dateKey(d.add(const Duration(days: 7))),
        },
      );
    }
    return s.authorized(
      'GET',
      'finance/dashboard',
      workspace: w,
      query: {'period': dateKey(d).substring(0, 7)},
    );
  }

  Future<void> reload() async {
    setState(() => data = fetch());
    try {
      await data;
    } catch (_) {}
  }

  @override
  Widget build(BuildContext context) => Column(
    children: [
      if (widget.tab == 0)
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16),
          child: SegmentedButton<bool>(
            segments: const [
              ButtonSegment(value: false, label: Text('Lớp học')),
              ButtonSegment(value: true, label: Text('Học sinh')),
            ],
            selected: {students},
            onSelectionChanged: (v) {
              setState(() {
                students = v.first;
                cursor = null;
                data = fetch();
              });
            },
          ),
        ),
      Expanded(
        child: FutureBuilder<Json>(
          future: data,
          builder: (context, snap) {
            if (snap.connectionState != ConnectionState.done) {
              return const Center(child: CircularProgressIndicator());
            }
            if (snap.hasError) {
              final e = snap.error;
              return Center(
                child: Padding(
                  padding: const EdgeInsets.all(24),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(
                        e is ApiFailure ? e.message : 'Không thể đọc dữ liệu.',
                        textAlign: TextAlign.center,
                      ),
                      const SizedBox(height: 12),
                      OutlinedButton(
                        onPressed: reload,
                        child: const Text('Thử lại'),
                      ),
                    ],
                  ),
                ),
              );
            }
            final j = snap.data!;
            final children = <Widget>[];
            try {
              if (widget.tab == 2) {
                children.add(
                  Text(
                    'Dự báo học phí • ${j['period']}',
                    style: Theme.of(context).textTheme.titleLarge,
                  ),
                );
                for (final entry in {
                  'projectedVnd': 'Dự kiến',
                  'elapsedVnd': 'Đã đến ngày',
                  'earnedVnd': 'Đã dạy xác nhận',
                  'estimatedDueVnd': 'Ước tính đến hạn',
                }.entries) {
                  children.add(
                    Card(
                      child: ListTile(
                        title: Text(entry.value),
                        subtitle: Text(
                          vnd(j[entry.key]),
                          style: Theme.of(context).textTheme.headlineSmall,
                        ),
                      ),
                    ),
                  );
                }
                if (j['complete'] != true) {
                  children.add(
                    const Text(
                      'Dữ liệu chưa đầy đủ: còn lớp thiếu lịch hoặc chưa hỗ trợ dự báo.',
                    ),
                  );
                }
              } else {
                final rows = items(j);
                if (widget.tab == 1) {
                  children.add(
                    Text(
                      'Lịch 7 ngày tới (giờ Việt Nam)',
                      style: Theme.of(context).textTheme.titleLarge,
                    ),
                  );
                  if (j['missingScheduleDates'] is List &&
                      (j['missingScheduleDates'] as List).isNotEmpty) {
                    children.add(
                      const Text('Có lớp chưa khai báo lịch đầy đủ.'),
                    );
                  }
                  for (final r in rows) {
                    children.add(
                      Card(
                        child: ListTile(
                          leading: const Icon(Icons.event),
                          title: Text('${label(r['kind'])} · ${r['date']}'),
                          subtitle: Text(
                            '${clock(r['start'])} – ${clock(r['end'])}${r['attendance'] == null ? '' : ' · ${label(r['attendance'])}'}',
                          ),
                        ),
                      ),
                    );
                  }
                } else {
                  for (final r in rows) {
                    children.add(
                      Card(
                        child: ListTile(
                          leading: Icon(
                            students
                                ? Icons.person_outline
                                : Icons.school_outlined,
                          ),
                          title: Text(
                            (students ? r['alias'] : r['name'])?.toString() ??
                                '—',
                          ),
                          subtitle: Text(
                            students
                                ? label(r['status'])
                                : '${vnd(r['priceVnd'])} · ${label(r['billingPolicy'])}\n${label(r['status'])}',
                          ),
                        ),
                      ),
                    );
                  }
                }
                if (rows.isEmpty) {
                  children.add(
                    const Padding(
                      padding: EdgeInsets.all(24),
                      child: Text('Chưa có dữ liệu.'),
                    ),
                  );
                }
                if (widget.tab == 0) {
                  final next = j['nextCursor'];
                  if (next is String) {
                    children.add(
                      OutlinedButton(
                        onPressed: () => setState(() {
                          cursor = next;
                          data = fetch();
                        }),
                        child: const Text('Trang tiếp'),
                      ),
                    );
                  }
                  if (cursor != null) {
                    children.add(
                      TextButton(
                        onPressed: () => setState(() {
                          cursor = null;
                          data = fetch();
                        }),
                        child: const Text('Về trang đầu'),
                      ),
                    );
                  }
                }
              }
            } catch (_) {
              return const Center(child: Text('Dữ liệu trả về không hợp lệ.'));
            }
            return RefreshIndicator(
              onRefresh: reload,
              child: ListView(
                padding: const EdgeInsets.all(16),
                physics: const AlwaysScrollableScrollPhysics(),
                children: children,
              ),
            );
          },
        ),
      ),
    ],
  );
}
