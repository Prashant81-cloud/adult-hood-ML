import 'dart:io';

import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/config/app_config.dart';
import '../../core/constants/app_constants.dart';
import '../../core/network/api_client.dart';
import '../../core/providers/app_providers.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/formatters.dart';
import '../../core/widgets/common_widgets.dart';
import '../assistant/voice_navigation_controller.dart';

class WelfareScreen extends ConsumerStatefulWidget {
  const WelfareScreen({super.key, this.embedded = false});

  final bool embedded;

  @override
  ConsumerState<WelfareScreen> createState() => _WelfareScreenState();
}

class _WelfareScreenState extends ConsumerState<WelfareScreen> {
  List<Map<String, dynamic>> _schemes = [];
  List<Map<String, dynamic>> _requests = [];
  bool _isLoading = true;
  String? _error;
  String? _success;

  String _categoryFilter = 'all';
  final _searchCtrl = TextEditingController();
  bool _useProfileGuidance = true;
  String _uploadDocType = 'identity_document';

  @override
  void initState() {
    super.initState();
    _loadAll();
  }

  @override
  void dispose() {
    _searchCtrl.dispose();
    super.dispose();
  }

  Future<void> _loadAll() async {
    await Future.wait([_loadSchemes(), _loadRequests()]);
    if (mounted) setState(() => _isLoading = false);
  }

  Future<void> _loadSchemes() async {
    try {
      final params = <String, dynamic>{
        'useProfileConsent': _useProfileGuidance,
      };
      if (_categoryFilter != 'all') params['category'] = _categoryFilter;
      if (_searchCtrl.text.trim().isNotEmpty) {
        params['search'] = _searchCtrl.text.trim();
      }
      final data = await ref.read(apiClientProvider).get(
            '/api/welfare/schemes',
            queryParameters: params,
          );
      final list = (data['schemes'] as List<dynamic>? ?? [])
          .map((e) => Map<String, dynamic>.from(e as Map))
          .toList();
      if (!mounted) return;
      setState(() => _schemes = list);
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _error = e.detailedMessage);
    }
  }

  Future<void> _loadRequests() async {
    try {
      final data = await ref.read(apiClientProvider).get(
            '/api/welfare/requests',
          );
      final list = (data['requests'] as List<dynamic>? ?? [])
          .map((e) => Map<String, dynamic>.from(e as Map))
          .toList();
      if (!mounted) return;
      setState(() => _requests = list);
    } catch (_) {
      // Errors surfaced by scheme load
    }
  }

  Future<void> _requestAssistance(Map<String, dynamic> scheme) async {
    final notesCtrl = TextEditingController();
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Request Application Assistance'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              scheme['name']?.toString() ?? '',
              style: const TextStyle(fontWeight: FontWeight.w600),
            ),
            const SizedBox(height: 10),
            TextField(
              controller: notesCtrl,
              maxLines: 3,
              decoration: const InputDecoration(
                labelText: 'Notes for coordinator (optional)',
              ),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Cancel'),
          ),
          ElevatedButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Submit Request'),
          ),
        ],
      ),
    );
    if (confirmed != true) return;

    setState(() {
      _error = null;
      _success = null;
    });
    try {
      final data = await ref.read(apiClientProvider).post(
        '/api/welfare/requests',
        data: {
          'schemeId': scheme['id'],
          'applicantNotes': notesCtrl.text.trim(),
          'consentProfileGuidance': _useProfileGuidance,
        },
      );
      final created = Map<String, dynamic>.from(data['request'] as Map);
      if (!mounted) return;
      setState(() {
        _success = 'Created welfare request ${created['requestCode']}.';
      });
      await _loadRequests();
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _error = e.detailedMessage);
    } finally {
      notesCtrl.dispose();
    }
  }

  Future<void> _uploadDocument(String requestId) async {
    setState(() {
      _error = null;
      _success = null;
    });
    final picked = await FilePicker.pickFiles(
      type: FileType.custom,
      allowedExtensions: const ['pdf', 'jpg', 'jpeg', 'png', 'webp'],
    );
    if (picked.isEmpty) return;
    final pf = picked.first;
    final bytes = pf.path != null ? await File(pf.path!).readAsBytes() : null;
    if (bytes == null) {
      setState(() => _error = 'Could not read selected document.');
      return;
    }
    if (bytes.length > AppConfig.documentMaxBytes) {
      setState(() {
        _error =
            'Document must be under ${AppConfig.documentMaxBytes ~/ 1000} KB.';
      });
      return;
    }
    final mime = guessMimeType(pf.name);
    try {
      await ref.read(apiClientProvider).post(
        '/api/welfare/requests/$requestId/documents',
        data: {
          'documentType': _uploadDocType,
          'title': pf.name,
          'fileName': pf.name,
          'mimeType': mime,
          'contentBase64': bytesToDataUrl(bytes, mime),
        },
      );
      if (!mounted) return;
      setState(() => _success = 'Supporting document uploaded securely.');
      await _loadRequests();
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _error = e.detailedMessage);
    }
  }

  Future<void> _openDocument(
    String requestId,
    Map<String, dynamic> doc,
  ) async {
    try {
      final bytes = await ref.read(apiClientProvider).getBytes(
            '/api/welfare/requests/$requestId/documents/${doc['id']}',
          );
      await shareBytesAsFile(
        bytes: bytes,
        fileName: doc['fileName']?.toString() ?? 'document.pdf',
        mimeType: doc['mimeType']?.toString() ?? 'application/pdf',
        subject: doc['title']?.toString(),
      );
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _error = e.detailedMessage);
    }
  }

  Widget _buildContent() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const SectionHeader(
          icon: Icons.account_balance_outlined,
          title: 'Pension & Welfare Schemes',
          subtitle: 'Explore Central & Rajasthan schemes, check indicative eligibility, and request application help.',
        ),
        const SizedBox(height: 10),
        const DisclaimerBox(AppConstants.welfareEligibilityDisclaimer),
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
            padding: const EdgeInsets.all(14),
            child: Column(
              children: [
                TextField(
                  controller: _searchCtrl,
                  decoration: InputDecoration(
                    hintText: 'Search pension or welfare schemes...',
                    prefixIcon: const Icon(Icons.search),
                    suffixIcon: IconButton(
                      icon: const Icon(Icons.arrow_forward),
                      onPressed: _loadSchemes,
                    ),
                  ),
                  onSubmitted: (_) => _loadSchemes(),
                ),
                const SizedBox(height: 10),
                DropdownButtonFormField<String>(
                  initialValue: _categoryFilter,
                  isExpanded: true,
                  decoration: const InputDecoration(labelText: 'Category'),
                  items: [
                    const DropdownMenuItem(value: 'all', child: Text('All Categories')),
                    ...AppConstants.welfareCategoryLabels.entries.map(
                      (e) => DropdownMenuItem(value: e.key, child: Text(e.value)),
                    ),
                  ],
                  onChanged: (v) {
                    if (v == null) return;
                    setState(() => _categoryFilter = v);
                    _loadSchemes();
                  },
                ),
                SwitchListTile(
                  contentPadding: EdgeInsets.zero,
                  title: const Text('Show indicative eligibility using my profile'),
                  value: _useProfileGuidance,
                  onChanged: (v) {
                    setState(() => _useProfileGuidance = v);
                    _loadSchemes();
                  },
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 12),
        if (_isLoading)
          const LoadingCard(message: 'Loading welfare schemes...')
        else if (_schemes.isEmpty)
          const EmptyStateCard(
            icon: Icons.search_off,
            title: 'No schemes match your filters',
          )
        else
          ..._schemes.map((s) {
            final guidance = s['eligibilityGuidance'] as Map<String, dynamic>?;
            final indStatus = guidance?['indicativeStatus']?.toString();
            final geo = s['geographicAvailability'] as Map<String, dynamic>?;
            final officialUrl = s['officialUrl']?.toString() ?? '';
            return Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: Card(
                child: Padding(
                  padding: const EdgeInsets.all(14),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Wrap(
                        spacing: 6,
                        runSpacing: 6,
                        children: [
                          StatusPill(
                            label: AppConstants
                                    .welfareCategoryLabels[s['category']] ??
                                s['category'].toString(),
                            tone: PillTone.primary,
                          ),
                          if (geo != null)
                            StatusPill(
                              label: geo['state']?.toString() ?? '',
                              tone: PillTone.neutral,
                            ),
                          if (indStatus == 'may_apply')
                            const StatusPill(
                              label: 'May Apply',
                              tone: PillTone.success,
                            ),
                        ],
                      ),
                      const SizedBox(height: 8),
                      Text(
                        s['name']?.toString() ?? '',
                        style: const TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        s['description']?.toString() ?? '',
                        style: Theme.of(context).textTheme.bodySmall,
                      ),
                      if (guidance != null && guidance['summary'] != null) ...[
                        const SizedBox(height: 6),
                        Text(
                          'Eligibility: ${guidance['summary']}',
                          style: const TextStyle(
                            fontSize: 13,
                            color: AppColors.primary,
                            fontWeight: FontWeight.w500,
                          ),
                        ),
                      ],
                      const SizedBox(height: 10),
                      Wrap(
                        spacing: 8,
                        runSpacing: 8,
                        children: [
                          ElevatedButton.icon(
                            onPressed: () => _requestAssistance(s),
                            icon: const Icon(Icons.support_agent, size: 18),
                            label: const Text('Request Help'),
                          ),
                          if (officialUrl.isNotEmpty)
                            OutlinedButton.icon(
                              onPressed: () => openExternalUrl(officialUrl),
                              icon: const Icon(Icons.open_in_new, size: 16),
                              label: const Text('Official Portal'),
                            ),
                        ],
                      ),
                    ],
                  ),
                ),
              ),
            );
          }),
        const SizedBox(height: 16),
        Text(
          'My Welfare Assistance Requests (${_requests.length})',
          style: Theme.of(context).textTheme.titleMedium,
        ),
        const SizedBox(height: 6),
        const DisclaimerBox(AppConstants.welfareSubmissionDisclaimer),
        const SizedBox(height: 10),
        DropdownButtonFormField<String>(
          initialValue: _uploadDocType,
          isExpanded: true,
          decoration: const InputDecoration(
            labelText: 'Document type for uploads',
          ),
          items: AppConstants.welfareDocTypeLabels.entries
              .map((e) => DropdownMenuItem(value: e.key, child: Text(e.value)))
              .toList(),
          onChanged: (v) {
            if (v != null) setState(() => _uploadDocType = v);
          },
        ),
        const SizedBox(height: 10),
        if (_requests.isEmpty)
          const EmptyStateCard(
            icon: Icons.folder_open_outlined,
            title: 'No welfare requests yet',
          )
        else
          ..._requests.map((r) {
            final reqId = r['id'].toString();
            final status = r['status']?.toString() ?? '';
            final scheme = r['scheme'] as Map<String, dynamic>?;
            final docs = (r['documents'] as List<dynamic>? ?? [])
                .map((e) => Map<String, dynamic>.from(e as Map))
                .toList();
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
                            r['requestCode']?.toString() ?? '',
                            style: const TextStyle(
                              fontWeight: FontWeight.w700,
                              color: AppColors.primary,
                              fontFamily: 'monospace',
                            ),
                          ),
                          const Spacer(),
                          StatusPill(
                            label: AppConstants.welfareStatusLabels[status] ??
                                status,
                            tone: toneForStatus(status),
                          ),
                        ],
                      ),
                      const SizedBox(height: 6),
                      Text(
                        scheme?['name']?.toString() ?? '',
                        style: const TextStyle(fontWeight: FontWeight.w600),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        formatIsoDateTime(r['createdAt']?.toString()),
                        style: Theme.of(context).textTheme.bodySmall,
                      ),
                      if (docs.isNotEmpty) ...[
                        const SizedBox(height: 8),
                        Wrap(
                          spacing: 8,
                          runSpacing: 6,
                          children: docs
                              .map(
                                (d) => OutlinedButton.icon(
                                  onPressed: () => _openDocument(reqId, d),
                                  icon: const Icon(Icons.description_outlined,
                                      size: 16),
                                  label: Text(
                                    d['title']?.toString() ?? 'Document',
                                    overflow: TextOverflow.ellipsis,
                                  ),
                                ),
                              )
                              .toList(),
                        ),
                      ],
                      const SizedBox(height: 8),
                      OutlinedButton.icon(
                        onPressed: () => _uploadDocument(reqId),
                        icon: const Icon(Icons.upload_file, size: 16),
                        label: const Text('Upload Supporting Document'),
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
      if (cmd != null &&
          cmd.seq != prev?.lastCommand?.seq &&
          cmd.form == VoiceFormId.welfare &&
          cmd.type == VoiceCommandType.searchWelfare) {
        _searchCtrl.text = cmd.value?.toString() ?? '';
        _loadSchemes();
      }
    });
    if (widget.embedded) return _buildContent();
    return RefreshIndicator(
      onRefresh: _loadAll,
      child: SingleChildScrollView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.all(16),
        child: _buildContent(),
      ),
    );
  }
}
