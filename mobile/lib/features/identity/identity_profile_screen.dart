import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';

import '../../core/config/app_config.dart';
import '../../core/constants/app_constants.dart';
import '../../core/network/api_client.dart';
import '../../core/providers/app_providers.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/formatters.dart';
import '../../core/widgets/common_widgets.dart';

class IdentityProfileScreen extends ConsumerStatefulWidget {
  const IdentityProfileScreen({super.key});

  @override
  ConsumerState<IdentityProfileScreen> createState() =>
      _IdentityProfileScreenState();
}

class _IdentityProfileScreenState extends ConsumerState<IdentityProfileScreen> {
  final _formKey = GlobalKey<FormState>();
  final _cardKey = GlobalKey();

  Map<String, dynamic>? _identity;
  bool _isLoading = true;
  bool _isSaving = false;
  bool _isBusyQr = false;
  String? _error;
  String? _success;

  final _fullNameCtrl = TextEditingController();
  final _dobCtrl = TextEditingController();
  String _gender = '';
  final _line1Ctrl = TextEditingController();
  final _line2Ctrl = TextEditingController();
  final _cityCtrl = TextEditingController();
  final _stateCtrl = TextEditingController();
  final _postalCtrl = TextEditingController();
  final _phoneCtrl = TextEditingController();
  final _altPhoneCtrl = TextEditingController();
  final _emailCtrl = TextEditingController();
  final _emNameCtrl = TextEditingController();
  final _emRelCtrl = TextEditingController();
  final _emPhoneCtrl = TextEditingController();

  @override
  void initState() {
    super.initState();
    _loadIdentity();
  }

  @override
  void dispose() {
    _fullNameCtrl.dispose();
    _dobCtrl.dispose();
    _line1Ctrl.dispose();
    _line2Ctrl.dispose();
    _cityCtrl.dispose();
    _stateCtrl.dispose();
    _postalCtrl.dispose();
    _phoneCtrl.dispose();
    _altPhoneCtrl.dispose();
    _emailCtrl.dispose();
    _emNameCtrl.dispose();
    _emRelCtrl.dispose();
    _emPhoneCtrl.dispose();
    super.dispose();
  }

  void _syncFields(Map<String, dynamic> record) {
    final addr = record['address'] as Map<String, dynamic>?;
    final contact = record['contactInfo'] as Map<String, dynamic>?;
    final em = record['emergencyContact'] as Map<String, dynamic>?;

    _fullNameCtrl.text = record['fullName']?.toString() ?? '';
    _dobCtrl.text = record['dateOfBirth']?.toString() ?? '';
    _gender = record['gender']?.toString() ?? '';
    _line1Ctrl.text = addr?['line1']?.toString() ?? '';
    _line2Ctrl.text = addr?['line2']?.toString() ?? '';
    _cityCtrl.text = addr?['city']?.toString() ?? '';
    _stateCtrl.text = addr?['state']?.toString() ?? '';
    _postalCtrl.text = addr?['postalCode']?.toString() ?? '';
    _phoneCtrl.text = contact?['phone']?.toString() ?? '';
    _altPhoneCtrl.text = contact?['alternatePhone']?.toString() ?? '';
    _emailCtrl.text = contact?['email']?.toString() ?? '';
    _emNameCtrl.text = em?['name']?.toString() ?? '';
    _emRelCtrl.text = em?['relationship']?.toString() ?? '';
    _emPhoneCtrl.text = em?['phone']?.toString() ?? '';
  }

  Future<void> _loadIdentity() async {
    try {
      final data = await ref.read(apiClientProvider).get('/api/identity/me');
      final record = Map<String, dynamic>.from(data['identity'] as Map);
      _syncFields(record);
      if (!mounted) return;
      setState(() {
        _identity = record;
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

  Future<void> _pickPhoto() async {
    final picker = ImagePicker();
    final file = await picker.pickImage(
      source: ImageSource.gallery,
      maxWidth: 640,
      maxHeight: 640,
      imageQuality: 75,
    );
    if (file == null) return;
    final bytes = await file.readAsBytes();
    if (bytes.length > AppConfig.identityPhotoMaxBytes) {
      setState(() {
        _error =
            'Photograph must be under ${AppConfig.identityPhotoMaxBytes ~/ 1000} KB.';
      });
      return;
    }
    setState(() {
      _error = null;
      _success = null;
    });
    try {
      final mime = guessMimeType(file.name);
      final data = await ref.read(apiClientProvider).put(
        '/api/identity/me/photo',
        data: {'photoDataUrl': bytesToDataUrl(bytes, mime)},
      );
      if (!mounted) return;
      setState(() {
        _identity = Map<String, dynamic>.from(data['identity'] as Map);
        _success = 'Profile photograph updated.';
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _error = e.detailedMessage);
    }
  }

  Future<void> _removePhoto() async {
    try {
      final data = await ref.read(apiClientProvider).put(
        '/api/identity/me/photo',
        data: {'photoDataUrl': null},
      );
      if (!mounted) return;
      setState(() {
        _identity = Map<String, dynamic>.from(data['identity'] as Map);
        _success = 'Profile photograph removed.';
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _error = e.detailedMessage);
    }
  }

  Future<void> _qrAction(String action) async {
    setState(() {
      _isBusyQr = true;
      _error = null;
      _success = null;
    });
    try {
      final data = await ref
          .read(apiClientProvider)
          .post('/api/identity/me/qr/$action');
      if (!mounted) return;
      setState(() {
        _identity = Map<String, dynamic>.from(data['identity'] as Map);
        _success = action == 'revoke'
            ? 'QR verification token revoked.'
            : 'Issued a fresh QR verification token.';
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _error = e.detailedMessage);
    } finally {
      if (mounted) setState(() => _isBusyQr = false);
    }
  }

  Future<void> _shareIdCard() async {
    try {
      final boundary =
          _cardKey.currentContext?.findRenderObject() as RenderRepaintBoundary?;
      if (boundary == null) return;
      final image = await boundary.toImage(pixelRatio: 2.5);
      final byteData = await image.toByteData(format: ui.ImageByteFormat.png);
      if (byteData == null) return;
      final Uint8List pngBytes = byteData.buffer.asUint8List();
      final idNum = _identity?['identityNumber']?.toString() ?? 'adulthood-id';
      await shareBytesAsFile(
        bytes: pngBytes,
        fileName: '$idNum.png',
        mimeType: 'image/png',
        subject: 'adultHOOD Digital Senior Citizen ID',
      );
    } catch (_) {
      if (!mounted) return;
      setState(() => _error = 'Could not export ID card image.');
    }
  }

  Future<void> _saveProfile() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() {
      _isSaving = true;
      _error = null;
      _success = null;
    });

    final hasAddr = _line1Ctrl.text.trim().isNotEmpty ||
        _cityCtrl.text.trim().isNotEmpty ||
        _stateCtrl.text.trim().isNotEmpty ||
        _postalCtrl.text.trim().isNotEmpty;
    final hasEm = _emNameCtrl.text.trim().isNotEmpty ||
        _emRelCtrl.text.trim().isNotEmpty ||
        _emPhoneCtrl.text.trim().isNotEmpty;

    try {
      final data = await ref.read(apiClientProvider).put(
        '/api/identity/me/profile',
        data: {
          'fullName': _fullNameCtrl.text.trim(),
          'dateOfBirth':
              _dobCtrl.text.trim().isEmpty ? null : _dobCtrl.text.trim(),
          'gender': _gender.isEmpty ? null : _gender,
          'address': hasAddr
              ? {
                  'line1': _line1Ctrl.text.trim(),
                  'line2': _line2Ctrl.text.trim().isEmpty
                      ? null
                      : _line2Ctrl.text.trim(),
                  'city': _cityCtrl.text.trim(),
                  'state': _stateCtrl.text.trim(),
                  'postalCode': _postalCtrl.text.trim(),
                }
              : null,
          'contactInfo': {
            'phone': _phoneCtrl.text.trim(),
            'alternatePhone': _altPhoneCtrl.text.trim().isEmpty
                ? null
                : _altPhoneCtrl.text.trim(),
            'email':
                _emailCtrl.text.trim().isEmpty ? null : _emailCtrl.text.trim(),
          },
          'emergencyContact': hasEm
              ? {
                  'name': _emNameCtrl.text.trim(),
                  'relationship': _emRelCtrl.text.trim(),
                  'phone': _emPhoneCtrl.text.trim(),
                }
              : null,
        },
      );
      final updated = Map<String, dynamic>.from(data['identity'] as Map);
      _syncFields(updated);
      if (!mounted) return;
      setState(() {
        _identity = updated;
        _success = 'Digital identity details saved.';
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _error = e.detailedMessage);
    } finally {
      if (mounted) setState(() => _isSaving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final record = _identity;
    final photoBytes = decodeDataUrl(record?['photoDataUrl']?.toString());
    final qrBytes = decodeDataUrl(record?['qrCodeDataUrl']?.toString());
    final qrActive = record?['qrTokenActive'] == true;
    final verStatus = record?['verificationStatus']?.toString() ?? 'unverified';
    final fullName = record?['fullName']?.toString() ?? '';
    final em = record?['emergencyContact'] as Map<String, dynamic>?;

    return Scaffold(
      appBar: AppBar(title: const Text('Digital ID & Profile Details')),
      body: _isLoading
          ? const Padding(
              padding: EdgeInsets.all(16),
              child: LoadingCard(message: 'Loading Digital ID & Profile...'),
            )
          : SingleChildScrollView(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  if (_error != null) ...[
                    MessageBanner.error(_error!),
                    const SizedBox(height: 12),
                  ],
                  if (_success != null) ...[
                    MessageBanner.success(_success!),
                    const SizedBox(height: 12),
                  ],
                  if (record != null) ...[
                    RepaintBoundary(
                      key: _cardKey,
                      child: Card(
                        clipBehavior: Clip.antiAlias,
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(18),
                          side: const BorderSide(
                            color: AppColors.primary,
                            width: 1.5,
                          ),
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            Container(
                              padding: const EdgeInsets.all(16),
                              color: AppColors.primary,
                              child: Row(
                                children: [
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      children: [
                                        const Text(
                                          'adultHOOD DIGITAL SENIOR ID',
                                          style: TextStyle(
                                            color: Colors.white70,
                                            fontSize: 11,
                                            fontWeight: FontWeight.w700,
                                            letterSpacing: 1.1,
                                          ),
                                        ),
                                        const SizedBox(height: 2),
                                        Text(
                                          record['identityNumber']?.toString() ??
                                              '',
                                          style: const TextStyle(
                                            color: Colors.white,
                                            fontSize: 18,
                                            fontWeight: FontWeight.w800,
                                            fontFamily: 'monospace',
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                  StatusPill(
                                    label: AppConstants
                                            .identityVerificationLabels[verStatus] ??
                                        verStatus,
                                    tone: toneForStatus(verStatus),
                                  ),
                                ],
                              ),
                            ),
                            Padding(
                              padding: const EdgeInsets.all(16),
                              child: Column(
                                children: [
                                  Row(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      ClipRRect(
                                        borderRadius: BorderRadius.circular(12),
                                        child: Container(
                                          height: 110,
                                          width: 96,
                                          color: AppColors.surfaceMuted,
                                          child: photoBytes != null
                                              ? Image.memory(
                                                  photoBytes,
                                                  fit: BoxFit.cover,
                                                )
                                              : Center(
                                                  child: Text(
                                                    fullName.isNotEmpty
                                                        ? fullName
                                                            .substring(
                                                              0,
                                                              fullName.length >= 2
                                                                  ? 2
                                                                  : 1,
                                                            )
                                                            .toUpperCase()
                                                        : 'AH',
                                                    style: const TextStyle(
                                                      fontSize: 28,
                                                      fontWeight: FontWeight.w800,
                                                      color: AppColors.textMuted,
                                                    ),
                                                  ),
                                                ),
                                        ),
                                      ),
                                      const SizedBox(width: 14),
                                      Expanded(
                                        child: Column(
                                          crossAxisAlignment:
                                              CrossAxisAlignment.start,
                                          children: [
                                            Text(
                                              fullName,
                                              style: const TextStyle(
                                                fontSize: 20,
                                                fontWeight: FontWeight.w700,
                                              ),
                                            ),
                                            const SizedBox(height: 8),
                                            const Text(
                                              'EMERGENCY CONTACT',
                                              style: TextStyle(
                                                fontSize: 11,
                                                color: AppColors.textMuted,
                                                fontWeight: FontWeight.w700,
                                              ),
                                            ),
                                            Text(
                                              em != null
                                                  ? '${em['name']} (${em['relationship']})\n${em['phone']}'
                                                  : 'Add details below',
                                              style: const TextStyle(fontSize: 14),
                                            ),
                                          ],
                                        ),
                                      ),
                                    ],
                                  ),
                                  const SizedBox(height: 14),
                                  if (qrActive && qrBytes != null)
                                    Column(
                                      children: [
                                        Image.memory(
                                          qrBytes,
                                          height: 150,
                                          width: 150,
                                        ),
                                        const Text(
                                          'Scan to verify status',
                                          style: TextStyle(
                                            fontSize: 12,
                                            color: AppColors.textMuted,
                                          ),
                                        ),
                                      ],
                                    )
                                  else
                                    const Padding(
                                      padding: EdgeInsets.all(16),
                                      child: Text(
                                        'QR Token Revoked',
                                        style: TextStyle(
                                          color: AppColors.textMuted,
                                        ),
                                      ),
                                    ),
                                  const SizedBox(height: 10),
                                  const DisclaimerBox(
                                    AppConstants.identityVerificationDisclaimer,
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                    const SizedBox(height: 12),
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: [
                        ElevatedButton.icon(
                          onPressed: _shareIdCard,
                          icon: const Icon(Icons.share_outlined, size: 18),
                          label: const Text('Save / Share Card'),
                        ),
                        OutlinedButton.icon(
                          onPressed: _pickPhoto,
                          icon: const Icon(Icons.photo_camera_outlined, size: 18),
                          label: const Text('Upload Photo'),
                        ),
                        if (photoBytes != null)
                          OutlinedButton(
                            onPressed: _removePhoto,
                            child: const Text('Remove Photo'),
                          ),
                        OutlinedButton.icon(
                          onPressed: _isBusyQr ? null : () => _qrAction('rotate'),
                          icon: const Icon(Icons.refresh, size: 18),
                          label: Text(qrActive ? 'New QR' : 'Issue QR'),
                        ),
                        if (qrActive)
                          OutlinedButton(
                            onPressed:
                                _isBusyQr ? null : () => _qrAction('revoke'),
                            child: const Text(
                              'Revoke QR',
                              style: TextStyle(color: AppColors.destructive),
                            ),
                          ),
                      ],
                    ),
                    const SizedBox(height: 20),
                    Card(
                      child: Padding(
                        padding: const EdgeInsets.all(16),
                        child: Form(
                          key: _formKey,
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              Text(
                                'Identity Profile Details',
                                style: Theme.of(context).textTheme.titleLarge,
                              ),
                              const SizedBox(height: 4),
                              Text(
                                'Keep your address, contact details, and emergency contact up to date.',
                                style: Theme.of(context).textTheme.bodySmall,
                              ),
                              const SizedBox(height: 14),
                              TextFormField(
                                controller: _fullNameCtrl,
                                decoration: const InputDecoration(
                                  labelText: 'Full Name',
                                ),
                                validator: (v) =>
                                    (v == null || v.trim().length < 2)
                                        ? 'Required'
                                        : null,
                              ),
                              const SizedBox(height: 12),
                              TextFormField(
                                controller: _dobCtrl,
                                decoration: const InputDecoration(
                                  labelText: 'Date of Birth (YYYY-MM-DD)',
                                ),
                              ),
                              const SizedBox(height: 12),
                              DropdownButtonFormField<String>(
                                initialValue: _gender,
                                isExpanded: true,
                                decoration: const InputDecoration(
                                  labelText: 'Gender (optional)',
                                ),
                                items: [
                                  const DropdownMenuItem(
                                    value: '',
                                    child: Text('Not specified'),
                                  ),
                                  ...AppConstants.identityGenderLabels.entries
                                      .map(
                                    (e) => DropdownMenuItem(
                                      value: e.key,
                                      child: Text(e.value),
                                    ),
                                  ),
                                ],
                                onChanged: (v) =>
                                    setState(() => _gender = v ?? ''),
                              ),
                              const SizedBox(height: 12),
                              TextFormField(
                                controller: _line1Ctrl,
                                decoration: const InputDecoration(
                                  labelText: 'Street Address',
                                ),
                              ),
                              const SizedBox(height: 12),
                              TextFormField(
                                controller: _line2Ctrl,
                                decoration: const InputDecoration(
                                  labelText: 'Landmark / Apartment (optional)',
                                ),
                              ),
                              const SizedBox(height: 12),
                              Row(
                                children: [
                                  Expanded(
                                    child: TextFormField(
                                      controller: _cityCtrl,
                                      decoration: const InputDecoration(
                                        labelText: 'City',
                                      ),
                                    ),
                                  ),
                                  const SizedBox(width: 10),
                                  Expanded(
                                    child: TextFormField(
                                      controller: _stateCtrl,
                                      decoration: const InputDecoration(
                                        labelText: 'State',
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 12),
                              TextFormField(
                                controller: _postalCtrl,
                                decoration: const InputDecoration(
                                  labelText: 'Postal / PIN Code',
                                ),
                              ),
                              const SizedBox(height: 12),
                              TextFormField(
                                controller: _phoneCtrl,
                                keyboardType: TextInputType.phone,
                                decoration: const InputDecoration(
                                  labelText: 'Primary Phone',
                                ),
                                validator: (v) =>
                                    (v == null || v.trim().length < 7)
                                        ? 'Enter a valid phone number'
                                        : null,
                              ),
                              const SizedBox(height: 12),
                              TextFormField(
                                controller: _altPhoneCtrl,
                                keyboardType: TextInputType.phone,
                                decoration: const InputDecoration(
                                  labelText: 'Alternate Phone (optional)',
                                ),
                              ),
                              const SizedBox(height: 12),
                              TextFormField(
                                controller: _emailCtrl,
                                keyboardType: TextInputType.emailAddress,
                                decoration: const InputDecoration(
                                  labelText: 'Contact Email (optional)',
                                ),
                              ),
                              const SizedBox(height: 16),
                              Text(
                                'Emergency Contact',
                                style: Theme.of(context).textTheme.titleMedium,
                              ),
                              const SizedBox(height: 10),
                              TextFormField(
                                controller: _emNameCtrl,
                                decoration: const InputDecoration(
                                  labelText: 'Name',
                                ),
                              ),
                              const SizedBox(height: 10),
                              TextFormField(
                                controller: _emRelCtrl,
                                decoration: const InputDecoration(
                                  labelText: 'Relationship',
                                ),
                              ),
                              const SizedBox(height: 10),
                              TextFormField(
                                controller: _emPhoneCtrl,
                                keyboardType: TextInputType.phone,
                                decoration: const InputDecoration(
                                  labelText: 'Phone',
                                ),
                              ),
                              const SizedBox(height: 18),
                              ElevatedButton.icon(
                                onPressed: _isSaving ? null : _saveProfile,
                                icon: const Icon(Icons.save_outlined),
                                label: Text(
                                  _isSaving
                                      ? 'Saving details...'
                                      : 'Save Identity Details',
                                ),
                              ),
                            ],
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
