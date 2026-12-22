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

class ServicesScreen extends ConsumerStatefulWidget {
  const ServicesScreen({super.key, this.embedded = false});

  final bool embedded;

  @override
  ConsumerState<ServicesScreen> createState() => _ServicesScreenState();
}

class _ServicesScreenState extends ConsumerState<ServicesScreen> {
  final _formKey = GlobalKey<FormState>();
  List<Map<String, dynamic>> _services = [];
  bool _isLoading = true;
  bool _isSubmitting = false;
  String? _error;
  String? _success;

  String _serviceType = 'grocery_assistance';
  final _titleCtrl = TextEditingController();
  final _descCtrl = TextEditingController();
  final _locationCtrl = TextEditingController();
  final _scheduleCtrl = TextEditingController();
  StreamSubscription<dynamic>? _socketSub;

  @override
  void initState() {
    super.initState();
    _load();
    _socketSub = ref.read(socketServiceProvider).events.listen((event) {
      if (event.name.startsWith('service:')) _load();
    });
  }

  @override
  void dispose() {
    _socketSub?.cancel();
    _titleCtrl.dispose();
    _descCtrl.dispose();
    _locationCtrl.dispose();
    _scheduleCtrl.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final data = await ref.read(apiClientProvider).get('/api/services');
      final list = (data['services'] as List<dynamic>? ?? [])
          .map((e) => Map<String, dynamic>.from(e as Map))
          .toList();
      if (!mounted) return;
      setState(() {
        _services = list;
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
        '/api/services',
        data: {
          'serviceType': _serviceType,
          'title': _titleCtrl.text.trim(),
          'description': _descCtrl.text.trim(),
          'location': _locationCtrl.text.trim(),
          'preferredSchedule': _scheduleCtrl.text.trim(),
        },
      );
      final created = Map<String, dynamic>.from(data['service'] as Map);
      final code = created['requestCode']?.toString() ?? '';
      _titleCtrl.clear();
      _descCtrl.clear();
      _scheduleCtrl.clear();
      if (!mounted) return;
      setState(() {
        _success = 'Service request $code submitted.';
      });
      ref.read(voiceNavigationProvider.notifier).reportSubmissionResult(
            VoiceSubmissionResult(
              form: VoiceFormId.service,
              success: true,
              message: 'Done! Service request $code submitted.',
            ),
          );
      await _load();
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _error = e.detailedMessage);
      ref.read(voiceNavigationProvider.notifier).reportSubmissionResult(
            VoiceSubmissionResult(
              form: VoiceFormId.service,
              success: false,
              message: 'Could not submit service request: ${e.detailedMessage}',
            ),
          );
    } finally {
      if (mounted) setState(() => _isSubmitting = false);
    }
  }

  Future<void> _cancel(String id) async {
    try {
      await ref.read(apiClientProvider).patch(
        '/api/services/$id/cancel',
        data: {'note': 'Cancelled by senior'},
      );
      await _load();
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _error = e.detailedMessage);
    }
  }

  void _handleVoiceCommand(VoiceUiCommand cmd) {
    if (cmd.form != VoiceFormId.service) return;
    if (cmd.type == VoiceCommandType.fillField) {
      final val = cmd.value?.toString() ?? '';
      setState(() {
        switch (cmd.field) {
          case 'serviceType':
            if (AppConstants.serviceTypeLabels.containsKey(val)) {
              _serviceType = val;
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
          case 'preferredSchedule':
            _scheduleCtrl.text = val;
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
          icon: Icons.handshake_outlined,
          title: 'Assistance Services',
          subtitle: 'Request grocery help, transport, hospital visits, companionship, or home support.',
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
                    key: ValueKey('srv-type-$_serviceType'),
                    initialValue: _serviceType,
                    isExpanded: true,
                    decoration: const InputDecoration(labelText: 'Service Type'),
                    items: AppConstants.serviceTypeLabels.entries
                        .map(
                          (e) => DropdownMenuItem(
                            value: e.key,
                            child: Text(e.value),
                          ),
                        )
                        .toList(),
                    onChanged: (v) {
                      if (v != null) setState(() => _serviceType = v);
                    },
                  ),
                  const SizedBox(height: 12),
                  VoiceHighlightBox(
                    active: navState.isFieldHighlighted(VoiceFormId.service, 'title'),
                    child: TextFormField(
                      controller: _titleCtrl,
                      decoration: const InputDecoration(
                        labelText: 'Request Title (min 5 chars)',
                        hintText: 'e.g., Weekly grocery pickup',
                      ),
                      validator: (v) =>
                          (v == null || v.trim().length < 5)
                              ? 'Enter at least 5 characters'
                              : null,
                    ),
                  ),
                  const SizedBox(height: 12),
                  VoiceHighlightBox(
                    active: navState.isFieldHighlighted(VoiceFormId.service, 'description'),
                    child: TextFormField(
                      controller: _descCtrl,
                      maxLines: 3,
                      decoration: const InputDecoration(
                        labelText: 'Details (min 10 chars)',
                        hintText: 'Describe the support you need',
                      ),
                      validator: (v) =>
                          (v == null || v.trim().length < 10)
                              ? 'Enter at least 10 characters'
                              : null,
                    ),
                  ),
                  const SizedBox(height: 12),
                  VoiceHighlightBox(
                    active: navState.isFieldHighlighted(VoiceFormId.service, 'location'),
                    child: TextFormField(
                      controller: _locationCtrl,
                      decoration: const InputDecoration(
                        labelText: 'Location / Address',
                      ),
                      validator: (v) =>
                          (v == null || v.trim().length < 2)
                              ? 'Enter your locality or address'
                              : null,
                    ),
                  ),
                  const SizedBox(height: 12),
                  VoiceHighlightBox(
                    active: navState.isFieldHighlighted(VoiceFormId.service, 'preferredSchedule'),
                    child: TextFormField(
                      controller: _scheduleCtrl,
                      decoration: const InputDecoration(
                        labelText: 'Preferred Date / Time (optional)',
                        hintText: 'e.g., Tomorrow 11 AM',
                      ),
                    ),
                  ),
                  const SizedBox(height: 14),
                  VoiceHighlightBox(
                    active: navState.isSubmitHighlighted(VoiceFormId.service),
                    child: SizedBox(
                      width: double.infinity,
                      child: ElevatedButton.icon(
                        onPressed: _isSubmitting ? null : _submit,
                        icon: const Icon(Icons.send_rounded),
                        label: Text(
                          _isSubmitting ? 'Submitting...' : 'Request Assistance',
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
          'My Service Requests (${_services.length})',
          style: Theme.of(context).textTheme.titleMedium,
        ),
        const SizedBox(height: 8),
        if (_isLoading)
          const LoadingCard(message: 'Loading service requests...')
        else if (_services.isEmpty)
          const EmptyStateCard(
            icon: Icons.inbox_outlined,
            title: 'No service requests yet',
          )
        else
          ..._services.map((s) {
            final status = s['status']?.toString() ?? '';
            final assigned = s['assignedTo'] as Map<String, dynamic>?;
            final canCancel = status == 'requested' || status == 'assigned';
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
                            s['requestCode']?.toString() ?? '',
                            style: const TextStyle(
                              fontWeight: FontWeight.w700,
                              color: AppColors.primary,
                              fontFamily: 'monospace',
                            ),
                          ),
                          const Spacer(),
                          StatusPill(
                            label: AppConstants.serviceStatusLabels[status] ??
                                status,
                            tone: toneForStatus(status),
                          ),
                        ],
                      ),
                      const SizedBox(height: 6),
                      Text(
                        s['title']?.toString() ?? '',
                        style: const TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                      Text(
                        '${AppConstants.serviceTypeLabels[s['serviceType']] ?? s['serviceType']} · ${s['location']}',
                        style: Theme.of(context).textTheme.bodySmall,
                      ),
                      if (assigned != null) ...[
                        const SizedBox(height: 4),
                        Text(
                          'Helper: ${assigned['name']} (${assigned['role']})',
                          style: const TextStyle(fontSize: 13),
                        ),
                      ],
                      const SizedBox(height: 4),
                      Text(
                        formatIsoDateTime(s['createdAt']?.toString()),
                        style: Theme.of(context).textTheme.bodySmall,
                      ),
                      if (canCancel) ...[
                        const SizedBox(height: 8),
                        OutlinedButton(
                          onPressed: () => _cancel(s['id'].toString()),
                          child: const Text('Cancel Request'),
                        ),
                      ],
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
