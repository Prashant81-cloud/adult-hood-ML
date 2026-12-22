import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/constants/app_constants.dart';
import '../../core/network/api_client.dart';
import '../../core/providers/app_providers.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/formatters.dart';
import '../../core/widgets/common_widgets.dart';
import '../assistant/voice_navigation_controller.dart';

final grievanceRefreshTickProvider =
    NotifierProvider<_GrievanceRefreshTick, int>(_GrievanceRefreshTick.new);

class _GrievanceRefreshTick extends Notifier<int> {
  @override
  int build() => 0;

  void bump() => state += 1;
}

class GrievancesScreen extends ConsumerStatefulWidget {
  const GrievancesScreen({super.key, this.embedded = false});

  final bool embedded;

  @override
  ConsumerState<GrievancesScreen> createState() => _GrievancesScreenState();
}

class _GrievancesScreenState extends ConsumerState<GrievancesScreen> {
  final _formKey = GlobalKey<FormState>();
  List<Map<String, dynamic>> _grievances = [];
  bool _isLoading = true;
  bool _isSubmitting = false;
  String? _error;
  String? _success;

  String _category = 'healthcare';
  String _priority = 'medium';
  final _titleCtrl = TextEditingController();
  final _descCtrl = TextEditingController();
  final _locationCtrl = TextEditingController();
  final _trackCtrl = TextEditingController();
  Map<String, dynamic>? _tracked;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _titleCtrl.dispose();
    _descCtrl.dispose();
    _locationCtrl.dispose();
    _trackCtrl.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final data = await ref.read(apiClientProvider).get('/api/grievances');
      final list = (data['grievances'] as List<dynamic>? ?? [])
          .map((e) => Map<String, dynamic>.from(e as Map))
          .toList();
      if (!mounted) return;
      setState(() {
        _grievances = list;
        _isLoading = false;
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _error = e.detailedMessage;
        _isLoading = false;
      });
    }
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() {
      _isSubmitting = true;
      _error = null;
      _success = null;
    });
    try {
      final data = await ref.read(apiClientProvider).post(
        '/api/grievances',
        data: {
          'title': _titleCtrl.text.trim(),
          'description': _descCtrl.text.trim(),
          'category': _category,
          'priority': _priority,
          'location': _locationCtrl.text.trim(),
        },
      );
      final g = Map<String, dynamic>.from(data['grievance'] as Map);
      final trackingId = g['trackingId']?.toString() ?? '';
      _titleCtrl.clear();
      _descCtrl.clear();
      _locationCtrl.clear();
      if (!mounted) return;
      setState(() {
        _success = 'Grievance $trackingId submitted.';
      });
      ref.read(voiceNavigationProvider.notifier).reportSubmissionResult(
            VoiceSubmissionResult(
              form: VoiceFormId.grievance,
              success: true,
              message: 'Done! Your grievance is submitted with tracking ID $trackingId.',
            ),
          );
      await _load();
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _error = e.detailedMessage);
      ref.read(voiceNavigationProvider.notifier).reportSubmissionResult(
            VoiceSubmissionResult(
              form: VoiceFormId.grievance,
              success: false,
              message: 'Could not submit grievance: ${e.detailedMessage}',
            ),
          );
    } finally {
      if (mounted) setState(() => _isSubmitting = false);
    }
  }

  Future<void> _track() async {
    final code = _trackCtrl.text.trim();
    if (code.isEmpty) return;
    setState(() {
      _error = null;
      _tracked = null;
    });
    try {
      final data = await ref
          .read(apiClientProvider)
          .get('/api/grievances/track/${Uri.encodeComponent(code)}');
      if (!mounted) return;
      setState(() {
        _tracked = Map<String, dynamic>.from(data['grievance'] as Map);
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _error = e.detailedMessage);
    }
  }

  void _handleVoiceCommand(VoiceUiCommand cmd) {
    if (cmd.form != VoiceFormId.grievance) return;
    if (cmd.type == VoiceCommandType.fillField) {
      final val = cmd.value?.toString() ?? '';
      setState(() {
        switch (cmd.field) {
          case 'category':
            if (AppConstants.grievanceCategoryLabels.containsKey(val)) {
              _category = val;
            }
            break;
          case 'priority':
            if (AppConstants.grievancePriorityLabels.containsKey(val)) {
              _priority = val;
            }
            break;
          case 'title':
            _titleCtrl.text = val;
            break;
          case 'description':
            _descCtrl.text = val;
            break;
          case 'location':
            _locationCtrl.text = val;
            break;
        }
      });
    } else if (cmd.type == VoiceCommandType.submitForm) {
      _submit();
    }
  }

  Widget _buildContent() {
    final navState = ref.watch(voiceNavigationProvider);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const SectionHeader(
          icon: Icons.assignment_outlined,
          title: 'Grievances',
          subtitle: 'File a complaint or track status using your GRV tracking ID.',
        ),
        const SizedBox(height: 12),
        if (_error != null) ...[
          MessageBanner.error(_error!),
          const SizedBox(height: 10),
        ],
        if (_success != null) ...[
          MessageBanner.success(_success!),
          const SizedBox(height: 10),
        ],
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Form(
              key: _formKey,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(
                    'Register a Grievance',
                    style: Theme.of(context).textTheme.titleMedium,
                  ),
                  const SizedBox(height: 12),
                  DropdownButtonFormField<String>(
                    key: ValueKey('grv-cat-$_category'),
                    initialValue: _category,
                    isExpanded: true,
                    decoration: const InputDecoration(labelText: 'Category'),
                    items: AppConstants.grievanceCategoryLabels.entries
                        .map(
                          (e) => DropdownMenuItem(
                            value: e.key,
                            child: Text(e.value),
                          ),
                        )
                        .toList(),
                    onChanged: (v) {
                      if (v != null) setState(() => _category = v);
                    },
                  ),
                  const SizedBox(height: 12),
                  DropdownButtonFormField<String>(
                    key: ValueKey('grv-prio-$_priority'),
                    initialValue: _priority,
                    isExpanded: true,
                    decoration: const InputDecoration(labelText: 'Priority'),
                    items: AppConstants.grievancePriorityLabels.entries
                        .map(
                          (e) => DropdownMenuItem(
                            value: e.key,
                            child: Text(e.value),
                          ),
                        )
                        .toList(),
                    onChanged: (v) {
                      if (v != null) setState(() => _priority = v);
                    },
                  ),
                  const SizedBox(height: 12),
                  VoiceHighlightBox(
                    active: navState.isFieldHighlighted(
                      VoiceFormId.grievance,
                      'title',
                    ),
                    child: TextFormField(
                      controller: _titleCtrl,
                      decoration: const InputDecoration(
                        labelText: 'Title (min 5 chars)',
                      ),
                      validator: (v) =>
                          (v == null || v.trim().length < 5)
                              ? 'Enter at least 5 characters'
                              : null,
                    ),
                  ),
                  const SizedBox(height: 12),
                  VoiceHighlightBox(
                    active: navState.isFieldHighlighted(
                      VoiceFormId.grievance,
                      'description',
                    ),
                    child: TextFormField(
                      controller: _descCtrl,
                      maxLines: 3,
                      decoration: const InputDecoration(
                        labelText: 'Description (min 10 chars)',
                      ),
                      validator: (v) =>
                          (v == null || v.trim().length < 10)
                              ? 'Enter at least 10 characters'
                              : null,
                    ),
                  ),
                  const SizedBox(height: 12),
                  VoiceHighlightBox(
                    active: navState.isFieldHighlighted(
                      VoiceFormId.grievance,
                      'location',
                    ),
                    child: TextFormField(
                      controller: _locationCtrl,
                      decoration: const InputDecoration(
                        labelText: 'Location (optional)',
                      ),
                    ),
                  ),
                  const SizedBox(height: 14),
                  VoiceHighlightBox(
                    active: navState.isSubmitHighlighted(VoiceFormId.grievance),
                    child: SizedBox(
                      width: double.infinity,
                      child: ElevatedButton.icon(
                        onPressed: _isSubmitting ? null : _submit,
                        icon: const Icon(Icons.send_rounded),
                        label: Text(
                          _isSubmitting ? 'Submitting...' : 'Submit Grievance',
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
        const SizedBox(height: 14),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  'Track by ID',
                  style: Theme.of(context).textTheme.titleMedium,
                ),
                const SizedBox(height: 10),
                Row(
                  children: [
                    Expanded(
                      child: TextField(
                        controller: _trackCtrl,
                        decoration: const InputDecoration(
                          hintText: 'GRV-YYYYMMDD-XXXXXX',
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    ElevatedButton(
                      onPressed: _track,
                      child: const Text('Track'),
                    ),
                  ],
                ),
                if (_tracked != null) ...[
                  const SizedBox(height: 12),
                  _GrievanceCard(item: _tracked!),
                ],
              ],
            ),
          ),
        ),
        const SizedBox(height: 16),
        Text(
          'My Grievances (${_grievances.length})',
          style: Theme.of(context).textTheme.titleMedium,
        ),
        const SizedBox(height: 8),
        if (_isLoading)
          const LoadingCard(message: 'Loading grievances...')
        else if (_grievances.isEmpty)
          const EmptyStateCard(
            icon: Icons.inbox_outlined,
            title: 'No grievances submitted yet',
          )
        else
          ..._grievances.map(
            (g) => Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: _GrievanceCard(item: g),
            ),
          ),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    ref.listen<int>(grievanceRefreshTickProvider, (prev, next) {
      if (prev != next) _load();
    });
    ref.listen<VoiceNavState>(voiceNavigationProvider, (prev, next) {
      final cmd = next.lastCommand;
      if (cmd != null && cmd.seq != prev?.lastCommand?.seq) {
        _handleVoiceCommand(cmd);
      }
    });

    if (widget.embedded) return _buildContent();
    return RefreshIndicator(
      onRefresh: _load,
      child: SingleChildScrollView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.all(16),
        child: _buildContent(),
      ),
    );
  }
}

class _GrievanceCard extends StatelessWidget {
  const _GrievanceCard({required this.item});

  final Map<String, dynamic> item;

  @override
  Widget build(BuildContext context) {
    final status = item['status']?.toString() ?? '';
    final cat = item['category']?.toString() ?? '';
    final prio = item['priority']?.toString() ?? '';
    final history = (item['statusHistory'] as List<dynamic>? ?? [])
        .map((e) => Map<String, dynamic>.from(e as Map))
        .toList();

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Text(
                  item['trackingId']?.toString() ?? '',
                  style: const TextStyle(
                    fontWeight: FontWeight.w700,
                    color: AppColors.primary,
                    fontFamily: 'monospace',
                  ),
                ),
                const Spacer(),
                StatusPill(
                  label: AppConstants.grievanceStatusLabels[status] ?? status,
                  tone: toneForStatus(status),
                ),
              ],
            ),
            const SizedBox(height: 6),
            Text(
              item['title']?.toString() ?? '',
              style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600),
            ),
            const SizedBox(height: 2),
            Text(
              '${AppConstants.grievanceCategoryLabels[cat] ?? cat} · ${AppConstants.grievancePriorityLabels[prio] ?? prio}',
              style: Theme.of(context).textTheme.bodySmall,
            ),
            const SizedBox(height: 4),
            Text(item['description']?.toString() ?? ''),
            const SizedBox(height: 4),
            Text(
              formatIsoDateTime(item['createdAt']?.toString()),
              style: Theme.of(context).textTheme.bodySmall,
            ),
            if (history.isNotEmpty) ...[
              const Divider(height: 18),
              ...history.reversed.take(3).map(
                    (h) => Padding(
                      padding: const EdgeInsets.only(bottom: 4),
                      child: Text(
                        '• ${AppConstants.grievanceStatusLabels[h['status']] ?? h['status']}: ${h['note']}',
                        style: const TextStyle(
                          fontSize: 12.5,
                          color: AppColors.textMuted,
                        ),
                      ),
                    ),
                  ),
            ],
          ],
        ),
      ),
    );
  }
}
