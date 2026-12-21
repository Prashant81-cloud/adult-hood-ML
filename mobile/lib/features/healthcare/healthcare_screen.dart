import 'dart:io';

import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:geolocator/geolocator.dart';

import '../../core/config/app_config.dart';
import '../../core/constants/app_constants.dart';
import '../../core/network/api_client.dart';
import '../../core/providers/app_providers.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/formatters.dart';
import '../../core/widgets/common_widgets.dart';
import '../assistant/voice_navigation_controller.dart';

class HealthcareScreen extends ConsumerStatefulWidget {
  const HealthcareScreen({super.key, this.embedded = false});

  final bool embedded;

  @override
  ConsumerState<HealthcareScreen> createState() => _HealthcareScreenState();
}

class _HealthcareScreenState extends ConsumerState<HealthcareScreen> {
  final _formKey = GlobalKey<FormState>();
  List<Map<String, dynamic>> _providers = [];
  List<Map<String, dynamic>> _requests = [];
  bool _isLoading = true;
  bool _isSubmitting = false;
  String? _error;
  String? _success;

  // Provider filters
  String _providerTypeFilter = 'all';
  final _searchCtrl = TextEditingController();
  final _cityCtrl = TextEditingController();
  double? _lat;
  double? _lng;

  // Request form
  String _requestKind = 'appointment_assistance';
  final _titleCtrl = TextEditingController();
  final _descCtrl = TextEditingController();
  final _addressCtrl = TextEditingController();
  final _phoneCtrl = TextEditingController();
  final _timeCtrl = TextEditingController();
  String _preferredProviderId = '';
  final _medNamesCtrl = TextEditingController();
  final _dosageCtrl = TextEditingController();

  @override
  void initState() {
    super.initState();
    _loadAll();
  }

  @override
  void dispose() {
    _searchCtrl.dispose();
    _cityCtrl.dispose();
    _titleCtrl.dispose();
    _descCtrl.dispose();
    _addressCtrl.dispose();
    _phoneCtrl.dispose();
    _timeCtrl.dispose();
    _medNamesCtrl.dispose();
    _dosageCtrl.dispose();
    super.dispose();
  }

  Future<void> _loadAll() async {
    await Future.wait([_loadProviders(), _loadRequests()]);
    if (mounted) setState(() => _isLoading = false);
  }

  Future<void> _loadProviders() async {
    try {
      final params = <String, dynamic>{};
      if (_providerTypeFilter != 'all') {
        params['providerType'] = _providerTypeFilter;
      }
      if (_searchCtrl.text.trim().isNotEmpty) {
        params['search'] = _searchCtrl.text.trim();
      }
      if (_cityCtrl.text.trim().isNotEmpty) {
        params['city'] = _cityCtrl.text.trim();
      }
      if (_lat != null && _lng != null) {
        params['lat'] = _lat;
        params['lng'] = _lng;
      }
      final data = await ref.read(apiClientProvider).get(
            '/api/healthcare/providers',
            queryParameters: params,
          );
      final list = (data['providers'] as List<dynamic>? ?? [])
          .map((e) => Map<String, dynamic>.from(e as Map))
          .toList();
      if (!mounted) return;
      setState(() => _providers = list);
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _error = e.detailedMessage);
    }
  }

  Future<void> _loadRequests() async {
    try {
      final data = await ref.read(apiClientProvider).get(
            '/api/healthcare/requests',
          );
      final list = (data['requests'] as List<dynamic>? ?? [])
          .map((e) => Map<String, dynamic>.from(e as Map))
          .toList();
      if (!mounted) return;
      setState(() => _requests = list);
    } catch (_) {
      // Errors surfaced by providers load / submit
    }
  }

  Future<void> _sortByDistance() async {
    try {
      var permission = await Geolocator.checkPermission();
      if (permission == LocationPermission.denied) {
        permission = await Geolocator.requestPermission();
      }
      if (permission == LocationPermission.denied ||
          permission == LocationPermission.deniedForever) {
        setState(() => _error = 'Location permission denied. Filter by city instead.');
        return;
      }
      final pos = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(
          accuracy: LocationAccuracy.medium,
          timeLimit: Duration(seconds: 10),
        ),
      );
      if (!mounted) return;
      setState(() {
        _lat = pos.latitude;
        _lng = pos.longitude;
        _success = 'Providers sorted by distance.';
      });
      await _loadProviders();
    } catch (_) {
      if (!mounted) return;
      setState(() => _error = 'Unable to get location right now.');
    }
  }

  Future<void> _submitRequest() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() {
      _isSubmitting = true;
      _error = null;
      _success = null;
    });
    final isMed = _requestKind == 'medicine_delivery';
    final meds = _medNamesCtrl.text
        .split(RegExp(r'[\n,]'))
        .map((m) => m.trim())
        .where((m) => m.isNotEmpty)
        .toList();

    try {
      final payload = <String, dynamic>{
        'requestKind': _requestKind,
        'title': _titleCtrl.text.trim(),
        'description': _descCtrl.text.trim(),
        'preferredDateTime': _timeCtrl.text.trim(),
        'deliveryOrVisitAddress': _addressCtrl.text.trim(),
        'contactPhone': _phoneCtrl.text.trim(),
        if (_preferredProviderId.isNotEmpty)
          'preferredProviderId': _preferredProviderId,
        if (isMed)
          'medicineDetails': {
            'medicineNames': meds,
            'dosageNotes': _dosageCtrl.text.trim(),
            'requiresPrescription': true,
          },
      };
      final data = await ref.read(apiClientProvider).post(
            '/api/healthcare/requests',
            data: payload,
          );
      final req = Map<String, dynamic>.from(data['request'] as Map);
      final code = req['requestCode']?.toString() ?? '';
      _titleCtrl.clear();
      _descCtrl.clear();
      _timeCtrl.clear();
      _medNamesCtrl.clear();
      _dosageCtrl.clear();
      if (!mounted) return;
      setState(() {
        _success = 'Submitted healthcare request $code.';
      });
      ref.read(voiceNavigationProvider.notifier).reportSubmissionResult(
            VoiceSubmissionResult(
              form: VoiceFormId.healthcare,
              success: true,
              message: 'Done! Healthcare request $code submitted.',
            ),
          );
      await _loadRequests();
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _error = e.detailedMessage);
      ref.read(voiceNavigationProvider.notifier).reportSubmissionResult(
            VoiceSubmissionResult(
              form: VoiceFormId.healthcare,
              success: false,
              message: 'Could not submit healthcare request: ${e.detailedMessage}',
            ),
          );
    } finally {
      if (mounted) setState(() => _isSubmitting = false);
    }
  }

  Future<void> _uploadPrescription(String requestId) async {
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
      setState(() => _error = 'Could not read selected file.');
      return;
    }
    if (bytes.length > AppConfig.documentMaxBytes) {
      setState(() {
        _error =
            'Prescription must be under ${AppConfig.documentMaxBytes ~/ 1000} KB.';
      });
      return;
    }

    final mime = guessMimeType(pf.name);
    try {
      await ref.read(apiClientProvider).post(
        '/api/healthcare/requests/$requestId/prescriptions',
        data: {
          'title': pf.name,
          'fileName': pf.name,
          'mimeType': mime,
          'contentBase64': bytesToDataUrl(bytes, mime),
        },
      );
      if (!mounted) return;
      setState(() => _success = 'Prescription uploaded securely.');
      await _loadRequests();
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _error = e.detailedMessage);
    }
  }

  Future<void> _openPrescription(
    String requestId,
    Map<String, dynamic> rx,
  ) async {
    try {
      final bytes = await ref.read(apiClientProvider).getBytes(
            '/api/healthcare/requests/$requestId/prescriptions/${rx['id']}',
          );
      await shareBytesAsFile(
        bytes: bytes,
        fileName: rx['fileName']?.toString() ?? 'prescription.pdf',
        mimeType: rx['mimeType']?.toString() ?? 'application/pdf',
        subject: rx['title']?.toString(),
      );
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _error = e.detailedMessage);
    }
  }

  Future<void> _cancelRequest(String requestId) async {
    try {
      await ref.read(apiClientProvider).patch(
        '/api/healthcare/requests/$requestId/status',
        data: {'status': 'cancelled', 'note': 'Cancelled by senior citizen'},
      );
      await _loadRequests();
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _error = e.detailedMessage);
    }
  }

  void _handleVoiceCommand(VoiceUiCommand cmd) {
    if (cmd.form != VoiceFormId.healthcare) return;
    if (cmd.type == VoiceCommandType.fillField) {
      final val = cmd.value?.toString() ?? '';
      setState(() {
        switch (cmd.field) {
          case 'requestKind':
            if (AppConstants.healthcareRequestKindLabels.containsKey(val)) {
              _requestKind = val;
            }
            break;
          case 'title':
            _titleCtrl.text = val;
            break;
          case 'description':
            _descCtrl.text = val;
            break;
          case 'medicineNames':
            _medNamesCtrl.text = val;
            break;
          case 'address':
            _addressCtrl.text = val;
            break;
          case 'phone':
            _phoneCtrl.text = val;
            break;
          case 'preferredDateTime':
            _timeCtrl.text = val;
            break;
        }
      });
    } else if (cmd.type == VoiceCommandType.submitForm) {
      _submitRequest();
    }
  }

  Widget _buildContent() {
    final navState = ref.watch(voiceNavigationProvider);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const SectionHeader(
          icon: Icons.medical_services_outlined,
          title: 'Healthcare & Medicine',
          subtitle: 'Browse approved providers, request appointments, home visits, or prescription delivery coordination.',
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
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        'Provider Directory',
                        style: Theme.of(context).textTheme.titleMedium,
                      ),
                    ),
                    OutlinedButton.icon(
                      onPressed: _sortByDistance,
                      icon: const Icon(Icons.my_location, size: 16),
                      label: const Text('Nearest'),
                    ),
                  ],
                ),
                const SizedBox(height: 6),
                const DisclaimerBox(AppConstants.providerVerificationDisclaimer),
                const SizedBox(height: 10),
                TextField(
                  controller: _searchCtrl,
                  decoration: InputDecoration(
                    hintText: 'Search doctor, hospital, specialty...',
                    prefixIcon: const Icon(Icons.search),
                    suffixIcon: IconButton(
                      icon: const Icon(Icons.arrow_forward),
                      onPressed: _loadProviders,
                    ),
                  ),
                  onSubmitted: (_) => _loadProviders(),
                ),
                const SizedBox(height: 10),
                Row(
                  children: [
                    Expanded(
                      child: DropdownButtonFormField<String>(
                        initialValue: _providerTypeFilter,
                        isExpanded: true,
                        decoration: const InputDecoration(labelText: 'Type'),
                        items: [
                          const DropdownMenuItem(value: 'all', child: Text('All')),
                          ...AppConstants.healthcareProviderTypeLabels.entries.map(
                            (e) => DropdownMenuItem(
                              value: e.key,
                              child: Text(e.value, overflow: TextOverflow.ellipsis),
                            ),
                          ),
                        ],
                        onChanged: (v) {
                          if (v == null) return;
                          setState(() => _providerTypeFilter = v);
                          _loadProviders();
                        },
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: TextField(
                        controller: _cityCtrl,
                        decoration: const InputDecoration(labelText: 'City'),
                        onSubmitted: (_) => _loadProviders(),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                if (_isLoading)
                  const LoadingCard(message: 'Loading providers...')
                else if (_providers.isEmpty)
                  const Text(
                    'No approved providers match your filter yet.',
                    style: TextStyle(color: AppColors.textMuted),
                  )
                else
                  ..._providers.map((p) {
                    final addr = p['address'] as Map<String, dynamic>?;
                    final verified = p['verificationStatus'] == 'verified';
                    final dist = p['distanceKm'];
                    final id = p['id'].toString();
                    final selected = _preferredProviderId == id;
                    return Container(
                      margin: const EdgeInsets.only(bottom: 10),
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(
                          color: selected ? AppColors.primary : AppColors.border,
                          width: selected ? 1.6 : 1,
                        ),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Wrap(
                            spacing: 6,
                            runSpacing: 6,
                            crossAxisAlignment: WrapCrossAlignment.center,
                            children: [
                              Text(
                                p['name']?.toString() ?? '',
                                style: const TextStyle(
                                  fontWeight: FontWeight.w700,
                                  fontSize: 15,
                                ),
                              ),
                              StatusPill(
                                label: verified ? 'Verified' : 'Unverified',
                                tone: verified
                                    ? PillTone.success
                                    : PillTone.neutral,
                              ),
                              if (dist != null)
                                StatusPill(label: '$dist km', tone: PillTone.info),
                            ],
                          ),
                          const SizedBox(height: 4),
                          Text(
                            '${p['specialty']} · ${addr?['city'] ?? ''}, ${addr?['state'] ?? ''} · ${p['phone'] ?? ''}',
                            style: Theme.of(context).textTheme.bodySmall,
                          ),
                          const SizedBox(height: 8),
                          OutlinedButton(
                            onPressed: () =>
                                setState(() => _preferredProviderId = id),
                            child: Text(
                              selected ? 'Selected for Request' : 'Select for Request',
                            ),
                          ),
                        ],
                      ),
                    );
                  }),
              ],
            ),
          ),
        ),
        const SizedBox(height: 16),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Form(
              key: _formKey,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(
                    'Request Healthcare or Medicine Assistance',
                    style: Theme.of(context).textTheme.titleMedium,
                  ),
                  const SizedBox(height: 12),
                  DropdownButtonFormField<String>(
                    key: ValueKey('hc-kind-$_requestKind'),
                    initialValue: _requestKind,
                    isExpanded: true,
                    decoration: const InputDecoration(labelText: 'Assistance Type'),
                    items: AppConstants.healthcareRequestKindLabels.entries
                        .map(
                          (e) => DropdownMenuItem(
                            value: e.key,
                            child: Text(e.value),
                          ),
                        )
                        .toList(),
                    onChanged: (v) {
                      if (v != null) setState(() => _requestKind = v);
                    },
                  ),
                  if (_requestKind == 'medicine_delivery') ...[
                    const SizedBox(height: 10),
                    const DisclaimerBox(AppConstants.medicineDeliveryDisclaimer),
                  ],
                  const SizedBox(height: 12),
                  VoiceHighlightBox(
                    active: navState.isFieldHighlighted(VoiceFormId.healthcare, 'title'),
                    child: TextFormField(
                      controller: _titleCtrl,
                      decoration: const InputDecoration(
                        labelText: 'Request summary (min 4 chars)',
                      ),
                      validator: (v) =>
                          (v == null || v.trim().length < 4)
                              ? 'Enter at least 4 characters'
                              : null,
                    ),
                  ),
                  const SizedBox(height: 12),
                  VoiceHighlightBox(
                    active: navState.isFieldHighlighted(VoiceFormId.healthcare, 'description'),
                    child: TextFormField(
                      controller: _descCtrl,
                      maxLines: 3,
                      decoration: const InputDecoration(
                        labelText: 'Details (min 8 chars)',
                      ),
                      validator: (v) =>
                          (v == null || v.trim().length < 8)
                              ? 'Please enter at least 8 characters of details'
                              : null,
                    ),
                  ),
                  if (_requestKind == 'medicine_delivery') ...[
                    const SizedBox(height: 12),
                    VoiceHighlightBox(
                      active: navState.isFieldHighlighted(VoiceFormId.healthcare, 'medicineNames'),
                      child: TextFormField(
                        controller: _medNamesCtrl,
                        maxLines: 2,
                        decoration: const InputDecoration(
                          labelText: 'Medicine names (comma or newline separated)',
                        ),
                        validator: (v) {
                          if (_requestKind != 'medicine_delivery') return null;
                          if (v == null || v.trim().isEmpty) {
                            return 'Enter at least one medicine name';
                          }
                          return null;
                        },
                      ),
                    ),
                    const SizedBox(height: 10),
                    TextField(
                      controller: _dosageCtrl,
                      decoration: const InputDecoration(
                        labelText: 'Dosage / pharmacist note (optional)',
                      ),
                    ),
                  ],
                  const SizedBox(height: 12),
                  VoiceHighlightBox(
                    active: navState.isFieldHighlighted(VoiceFormId.healthcare, 'address'),
                    child: TextFormField(
                      controller: _addressCtrl,
                      decoration: const InputDecoration(
                        labelText: 'Visit / delivery address (min 5 chars)',
                      ),
                      validator: (v) =>
                          (v == null || v.trim().length < 5)
                              ? 'Enter at least 5 characters'
                              : null,
                    ),
                  ),
                  const SizedBox(height: 12),
                  VoiceHighlightBox(
                    active: navState.isFieldHighlighted(VoiceFormId.healthcare, 'phone'),
                    child: TextFormField(
                      controller: _phoneCtrl,
                      keyboardType: TextInputType.phone,
                      decoration: const InputDecoration(
                        labelText: 'Contact phone (min 7 digits)',
                      ),
                      validator: (v) =>
                          (v == null || v.trim().length < 7)
                              ? 'Enter a valid phone number'
                              : null,
                    ),
                  ),
                  const SizedBox(height: 12),
                  VoiceHighlightBox(
                    active: navState.isFieldHighlighted(VoiceFormId.healthcare, 'preferredDateTime'),
                    child: TextField(
                      controller: _timeCtrl,
                      decoration: const InputDecoration(
                        labelText: 'Preferred date / time (optional)',
                        hintText: 'Tomorrow morning 10 AM',
                      ),
                    ),
                  ),
                  const SizedBox(height: 12),
                  DropdownButtonFormField<String>(
                    initialValue: _providers.any(
                      (p) => p['id'].toString() == _preferredProviderId,
                    )
                        ? _preferredProviderId
                        : '',
                    isExpanded: true,
                    decoration: const InputDecoration(
                      labelText: 'Preferred provider (optional)',
                    ),
                    items: [
                      const DropdownMenuItem(
                        value: '',
                        child: Text('No preference (Admin assigns)'),
                      ),
                      ..._providers.map(
                        (p) => DropdownMenuItem(
                          value: p['id'].toString(),
                          child: Text(
                            '${p['name']} (${(p['address'] as Map?)?['city'] ?? ''})',
                            overflow: TextOverflow.ellipsis,
                          ),
                        ),
                      ),
                    ],
                    onChanged: (v) =>
                        setState(() => _preferredProviderId = v ?? ''),
                  ),
                  const SizedBox(height: 16),
                  VoiceHighlightBox(
                    active: navState.isSubmitHighlighted(VoiceFormId.healthcare),
                    child: SizedBox(
                      width: double.infinity,
                      child: ElevatedButton.icon(
                        onPressed: _isSubmitting ? null : _submitRequest,
                        icon: const Icon(Icons.send_rounded),
                        label: Text(
                          _isSubmitting ? 'Submitting...' : 'Submit Healthcare Request',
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
          'My Healthcare Requests (${_requests.length})',
          style: Theme.of(context).textTheme.titleMedium,
        ),
        const SizedBox(height: 8),
        if (_requests.isEmpty)
          const EmptyStateCard(
            icon: Icons.medical_information_outlined,
            title: 'No healthcare requests yet',
          )
        else
          ..._requests.map((req) {
            final status = req['status']?.toString() ?? '';
            final reqId = req['id'].toString();
            final prescriptions = (req['prescriptions'] as List<dynamic>? ?? [])
                .map((e) => Map<String, dynamic>.from(e as Map))
                .toList();
            final closed = status == 'completed' ||
                status == 'cancelled' ||
                status == 'rejected';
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
                            req['requestCode']?.toString() ?? '',
                            style: const TextStyle(
                              fontWeight: FontWeight.w700,
                              color: AppColors.primary,
                              fontFamily: 'monospace',
                            ),
                          ),
                          const Spacer(),
                          StatusPill(
                            label: AppConstants
                                    .healthcareRequestStatusLabels[status] ??
                                status,
                            tone: toneForStatus(status),
                          ),
                        ],
                      ),
                      const SizedBox(height: 6),
                      Text(
                        req['title']?.toString() ?? '',
                        style: const TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                      Text(
                        AppConstants
                                .healthcareRequestKindLabels[req['requestKind']] ??
                            '',
                        style: Theme.of(context).textTheme.bodySmall,
                      ),
                      const SizedBox(height: 4),
                      Text(req['description']?.toString() ?? ''),
                      if (prescriptions.isNotEmpty) ...[
                        const SizedBox(height: 8),
                        Wrap(
                          spacing: 8,
                          runSpacing: 6,
                          children: prescriptions
                              .map(
                                (rx) => OutlinedButton.icon(
                                  onPressed: () => _openPrescription(reqId, rx),
                                  icon: const Icon(Icons.description_outlined,
                                      size: 16),
                                  label: Text(
                                    rx['title']?.toString() ?? 'Prescription',
                                    overflow: TextOverflow.ellipsis,
                                  ),
                                ),
                              )
                              .toList(),
                        ),
                      ],
                      const SizedBox(height: 8),
                      Wrap(
                        spacing: 8,
                        runSpacing: 8,
                        children: [
                          OutlinedButton.icon(
                            onPressed: () => _uploadPrescription(reqId),
                            icon: const Icon(Icons.upload_file, size: 16),
                            label: const Text('Upload Prescription'),
                          ),
                          if (!closed)
                            OutlinedButton(
                              onPressed: () => _cancelRequest(reqId),
                              child: const Text('Cancel'),
                            ),
                        ],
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
      onRefresh: _loadAll,
      child: SingleChildScrollView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.all(16),
        child: _buildContent(),
      ),
    );
  }
}
