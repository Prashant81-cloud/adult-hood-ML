import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/constants/app_constants.dart';
import '../../core/network/api_client.dart';
import '../../core/providers/app_providers.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/formatters.dart';
import '../../core/widgets/common_widgets.dart';
import '../assistant/voice_navigation_controller.dart';

class SafetyReportsScreen extends ConsumerStatefulWidget {
  const SafetyReportsScreen({super.key, this.embedded = false});

  final bool embedded;

  @override
  ConsumerState<SafetyReportsScreen> createState() =>
      _SafetyReportsScreenState();
}

class _SafetyReportsScreenState extends ConsumerState<SafetyReportsScreen> {
  final _formKey = GlobalKey<FormState>();
  List<Map<String, dynamic>> _reports = [];
  bool _isLoading = true;
  bool _isSubmitting = false;
  String? _error;
  String? _success;

  String _category = 'financial_fraud';
  final _subjectCtrl = TextEditingController();
  final _descCtrl = TextEditingController();
  final _locationCtrl = TextEditingController();
  final _suspectedCtrl = TextEditingController();
  bool _confidential = true;
  StreamSubscription<dynamic>? _socketSub;

  @override
  void initState() {
    super.initState();
    _load();
    _socketSub = ref.read(socketServiceProvider).events.listen((event) {
      if (event.name == 'safety_report:updated') _load();
    });
  }

  @override
  void dispose() {
    _socketSub?.cancel();
    _subjectCtrl.dispose();
    _descCtrl.dispose();
    _locationCtrl.dispose();
    _suspectedCtrl.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final data = await ref.read(apiClientProvider).get('/api/reports');
      final list = (data['reports'] as List<dynamic>? ?? [])
          .map((e) => Map<String, dynamic>.from(e as Map))
          .toList();
      if (!mounted) return;
      setState(() {
        _reports = list;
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
        '/api/reports',
        data: {
          'category': _category,
          'subject': _subjectCtrl.text.trim(),
          'description': _descCtrl.text.trim(),
          'incidentLocation': _locationCtrl.text.trim(),
          'suspectedParty': _suspectedCtrl.text.trim(),
          'confidential': _confidential,
        },
      );
      final report = Map<String, dynamic>.from(data['report'] as Map);
      final code = report['reportCode']?.toString() ?? '';
      _subjectCtrl.clear();
      _descCtrl.clear();
      _locationCtrl.clear();
      _suspectedCtrl.clear();
      if (!mounted) return;
      setState(() {
        _success =
            'Confidential report $code submitted securely to administrators.';
      });
      ref.read(voiceNavigationProvider.notifier).reportSubmissionResult(
            VoiceSubmissionResult(
              form: VoiceFormId.safetyReport,
              success: true,
              message: 'Done! Confidential report $code submitted.',
            ),
          );
      await _load();
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _error = e.detailedMessage);
      ref.read(voiceNavigationProvider.notifier).reportSubmissionResult(
            VoiceSubmissionResult(
              form: VoiceFormId.safetyReport,
              success: false,
              message: 'Could not submit safety report: ${e.detailedMessage}',
            ),
          );
    } finally {
      if (mounted) setState(() => _isSubmitting = false);
    }
  }

  void _handleVoiceCommand(VoiceUiCommand cmd) {
    if (cmd.form != VoiceFormId.safetyReport) return;
    if (cmd.type == VoiceCommandType.fillField) {
      final val = cmd.value?.toString() ?? '';
      setState(() {
        switch (cmd.field) {
          case 'category':
            if (AppConstants.safetyReportCategoryLabels.containsKey(val)) {
              _category = val;
            }
            break;
          case 'subject':
            _subjectCtrl.text = val;
            break;
          case 'description':
            _descCtrl.text = val;
            break;
          case 'incidentLocation':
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
          icon: Icons.lock_outline,
          title: 'Confidential Safety Reports',
          subtitle: 'Report abuse, neglect, or financial fraud privately. Visible only to administrators.',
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
                  DropdownButtonFormField<String>(
                    key: ValueKey('rpt-cat-$_category'),
                    initialValue: _category,
                    isExpanded: true,
                    decoration: const InputDecoration(labelText: 'Category'),
                    items: AppConstants.safetyReportCategoryLabels.entries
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
                  VoiceHighlightBox(
                    active: navState.isFieldHighlighted(VoiceFormId.safetyReport, 'subject'),
                    child: TextFormField(
                      controller: _subjectCtrl,
                      decoration: const InputDecoration(
                        labelText: 'Subject (min 5 chars)',
                      ),
                      validator: (v) =>
                          (v == null || v.trim().length < 5)
                              ? 'Enter at least 5 characters'
                              : null,
                    ),
                  ),
                  const SizedBox(height: 12),
                  VoiceHighlightBox(
                    active: navState.isFieldHighlighted(VoiceFormId.safetyReport, 'description'),
                    child: TextFormField(
                      controller: _descCtrl,
                      maxLines: 3,
                      decoration: const InputDecoration(
                        labelText: 'What happened? (min 10 chars)',
                      ),
                      validator: (v) =>
                          (v == null || v.trim().length < 10)
                              ? 'Enter at least 10 characters'
                              : null,
                    ),
                  ),
                  const SizedBox(height: 12),
                  VoiceHighlightBox(
                    active: navState.isFieldHighlighted(VoiceFormId.safetyReport, 'incidentLocation'),
                    child: TextFormField(
                      controller: _locationCtrl,
                      decoration: const InputDecoration(
                        labelText: 'Incident location (optional)',
                      ),
                    ),
                  ),
                  const SizedBox(height: 12),
                  TextFormField(
                    controller: _suspectedCtrl,
                    decoration: const InputDecoration(
                      labelText: 'Suspected party (optional)',
                    ),
                  ),
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    title: const Text('Keep report strictly confidential'),
                    value: _confidential,
                    onChanged: (v) => setState(() => _confidential = v),
                  ),
                  const SizedBox(height: 8),
                  VoiceHighlightBox(
                    active: navState.isSubmitHighlighted(VoiceFormId.safetyReport),
                    child: SizedBox(
                      width: double.infinity,
                      child: ElevatedButton.icon(
                        onPressed: _isSubmitting ? null : _submit,
                        icon: const Icon(Icons.shield_outlined),
                        label: Text(
                          _isSubmitting
                              ? 'Submitting...'
                              : 'Submit Confidential Report',
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
        const SizedBox(height: 16),
        Text(
          'My Reports (${_reports.length})',
          style: Theme.of(context).textTheme.titleMedium,
        ),
        const SizedBox(height: 8),
        if (_isLoading)
          const LoadingCard(message: 'Loading reports...')
        else if (_reports.isEmpty)
          const EmptyStateCard(
            icon: Icons.verified_user_outlined,
            title: 'No safety reports submitted',
          )
        else
          ..._reports.map((r) {
            final status = r['status']?.toString() ?? '';
            final cat = r['category']?.toString() ?? '';
            return Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: Card(
                child: Padding(
                  padding: const EdgeInsets.all(14),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Text(
                            r['reportCode']?.toString() ?? '',
                            style: const TextStyle(
                              fontWeight: FontWeight.w700,
                              color: AppColors.primary,
                              fontFamily: 'monospace',
                            ),
                          ),
                          const Spacer(),
                          StatusPill(
                            label: AppConstants.safetyReportStatusLabels[status] ??
                                status,
                            tone: toneForStatus(status),
                          ),
                        ],
                      ),
                      const SizedBox(height: 6),
                      Text(
                        r['subject']?.toString() ?? '',
                        style: const TextStyle(fontWeight: FontWeight.w600),
                      ),
                      Text(
                        AppConstants.safetyReportCategoryLabels[cat] ?? cat,
                        style: Theme.of(context).textTheme.bodySmall,
                      ),
                      const SizedBox(height: 4),
                      Text(
                        formatIsoDateTime(r['createdAt']?.toString()),
                        style: Theme.of(context).textTheme.bodySmall,
                      ),
                    ],
                  ),
                ),
              ),
            );
          }),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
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
