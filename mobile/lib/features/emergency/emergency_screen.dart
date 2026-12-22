import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:geolocator/geolocator.dart';
import 'package:latlong2/latlong.dart';

import '../../core/constants/app_constants.dart';
import '../../core/i18n/app_translator.dart';
import '../../core/network/api_client.dart';
import '../../core/providers/app_providers.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/formatters.dart';
import '../../core/widgets/common_widgets.dart';
import '../assistant/voice_navigation_controller.dart';

class EmergencyScreen extends ConsumerStatefulWidget {
  const EmergencyScreen({
    super.key,
    this.embedded = false,
    this.autoOpenConfirm = false,
    this.initialEmergencyType,
    this.listenToVoice = true,
    this.bottomPadding = 16,
  });

  final bool embedded;
  final bool autoOpenConfirm;
  final String? initialEmergencyType;
  final bool listenToVoice;
  final double bottomPadding;

  @override
  ConsumerState<EmergencyScreen> createState() => _EmergencyScreenState();
}

class _EmergencyScreenState extends ConsumerState<EmergencyScreen> {
  List<Map<String, dynamic>> _emergencies = [];
  bool _isLoading = true;
  bool _isTriggering = false;
  bool _showConfirmPanel = false;
  String? _error;
  String? _success;

  String _emergencyType = 'medical_assistance';
  final _descCtrl = TextEditingController();
  final _manualAddressCtrl = TextEditingController();
  final _descFocus = FocusNode();
  final _addressFocus = FocusNode();

  double? _lat;
  double? _lng;
  double? _accuracy;
  String _permissionState = 'unavailable';
  bool _isLocating = false;
  StreamSubscription<dynamic>? _socketSub;

  @override
  void initState() {
    super.initState();
    final initType = widget.initialEmergencyType;
    if (initType != null && AppConstants.emergencyTypeLabels.containsKey(initType)) {
      _emergencyType = initType;
    }
    if (widget.autoOpenConfirm) {
      _showConfirmPanel = true;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) {
          _captureLocation();
        }
      });
    }
    _loadEmergencies();
    _socketSub = ref.read(socketServiceProvider).events.listen((event) {
      if (event.name.startsWith('emergency:')) {
        _loadEmergencies();
      }
    });
  }

  @override
  void dispose() {
    _socketSub?.cancel();
    _descCtrl.dispose();
    _manualAddressCtrl.dispose();
    _descFocus.dispose();
    _addressFocus.dispose();
    super.dispose();
  }

  Future<void> _loadEmergencies() async {
    try {
      final data = await ref.read(apiClientProvider).get('/api/emergencies');
      final list = (data['emergencies'] as List<dynamic>? ?? [])
          .map((e) => Map<String, dynamic>.from(e as Map))
          .toList();
      if (!mounted) return;
      setState(() {
        _emergencies = list;
        _isLoading = false;
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _error = e.detailedMessage;
        _isLoading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _error = 'Unable to load emergency alerts.';
        _isLoading = false;
      });
    }
  }

  Future<void> _captureLocation() async {
    setState(() {
      _isLocating = true;
      _error = null;
    });
    try {
      final serviceEnabled = await Geolocator.isLocationServiceEnabled();
      if (!serviceEnabled) {
        setState(() {
          _permissionState = 'unavailable';
          _isLocating = false;
        });
        return;
      }

      var permission = await Geolocator.checkPermission();
      if (permission == LocationPermission.denied) {
        permission = await Geolocator.requestPermission();
      }
      if (permission == LocationPermission.denied ||
          permission == LocationPermission.deniedForever) {
        setState(() {
          _permissionState = 'denied';
          _isLocating = false;
        });
        return;
      }

      final pos = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(
          accuracy: LocationAccuracy.high,
          timeLimit: Duration(seconds: 12),
        ),
      );
      if (!mounted) return;
      setState(() {
        _lat = pos.latitude;
        _lng = pos.longitude;
        _accuracy = pos.accuracy;
        _permissionState = 'granted';
        _isLocating = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _permissionState = 'unavailable';
        _isLocating = false;
      });
    }
  }

  Future<void> _openSosConfirmation() async {
    setState(() {
      _showConfirmPanel = true;
      _error = null;
      _success = null;
    });
    if (widget.embedded) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) {
          Scrollable.ensureVisible(
            context,
            alignment: 0.05,
            duration: const Duration(milliseconds: 350),
            curve: Curves.easeOut,
          );
        }
      });
    }
    await _captureLocation();
  }

  Future<void> _sendSosAlert() async {
    setState(() {
      _isTriggering = true;
      _error = null;
      _success = null;
    });
    try {
      final hasGps = _lat != null && _lng != null;
      final address = _manualAddressCtrl.text.trim();
      final source = hasGps ? 'gps' : (address.isNotEmpty ? 'manual' : 'unavailable');

      final data = await ref.read(apiClientProvider).post(
        '/api/emergencies',
        data: {
          'emergencyType': _emergencyType,
          'description': _descCtrl.text.trim(),
          'confirmed': true,
          'location': {
            'latitude': _lat,
            'longitude': _lng,
            'accuracyMeters': _accuracy,
            'addressLabel': address,
            'locationSource': source,
            'permissionState': _permissionState,
          },
        },
      );
      final created = Map<String, dynamic>.from(data['emergency'] as Map);
      if (!mounted) return;
      setState(() {
        _showConfirmPanel = false;
        _descCtrl.clear();
        _manualAddressCtrl.clear();
        _success =
            'SOS Alert ${created['alertCode']} sent to coordinators. Stay calm — help is being coordinated.';
      });
      await _loadEmergencies();
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _error = e.detailedMessage);
    } finally {
      if (mounted) setState(() => _isTriggering = false);
    }
  }

  Future<void> _cancelAlert(String id) async {
    try {
      await ref.read(apiClientProvider).patch(
        '/api/emergencies/$id/cancel',
        data: {'note': 'Cancelled by senior citizen from mobile app'},
      );
      if (!mounted) return;
      setState(() => _success = 'Emergency alert cancelled.');
      await _loadEmergencies();
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _error = e.detailedMessage);
    }
  }

  void _handleVoiceCommand(VoiceUiCommand cmd) {
    if (!widget.listenToVoice || cmd.form != VoiceFormId.emergency) return;
    if (cmd.type == VoiceCommandType.openEmergencyConfirm) {
      if (!_showConfirmPanel) {
        _openSosConfirmation();
      }
      return;
    }
    if (cmd.type == VoiceCommandType.fillField) {
      final val = cmd.value?.toString() ?? '';
      if (cmd.field == 'emergencyType' &&
          AppConstants.emergencyTypeLabels.containsKey(val)) {
        setState(() => _emergencyType = val);
      } else if (cmd.field == 'description') {
        setState(() {
          _showConfirmPanel = true;
          _descCtrl.text = val;
        });
      } else if (cmd.field == 'addressLabel') {
        setState(() {
          _showConfirmPanel = true;
          _manualAddressCtrl.text = val;
        });
      }
      return;
    }
    if (cmd.type == VoiceCommandType.focusField) {
      if (!_showConfirmPanel) {
        setState(() => _showConfirmPanel = true);
      }
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (!mounted) return;
        if (cmd.field == 'description') {
          _descFocus.requestFocus();
        } else if (cmd.field == 'addressLabel') {
          _addressFocus.requestFocus();
        }
      });
    }
    // Safety guarantee: VoiceCommandType.submitForm is intentionally ignored for Emergency SOS.
  }

  Widget _buildContent() {
    ref.watch(appTranslatorProvider);
    final t = ref.read(appTranslatorProvider.notifier).tr;
    final navState = ref.watch(voiceNavigationProvider);
    final activeAlert = _emergencies.cast<Map<String, dynamic>?>().firstWhere(
          (e) => AppConstants.emergencyActiveStatuses.contains(e?['status']),
          orElse: () => null,
        );

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const SectionHeader(
          icon: Icons.emergency_rounded,
          title: 'Emergency SOS',
          subtitle:
              'Demo coordination workflow — shares your GPS or landmark live with adultHOOD coordinators (does not dispatch real 112/108).',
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
        Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(24),
            gradient: const LinearGradient(
              colors: [Color(0xFFFFF1ED), Color(0xFFFFFFFF)],
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
            ),
            border: Border.all(
              color: AppColors.destructive.withValues(alpha: 0.25),
            ),
            boxShadow: AppColors.softCardShadow,
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (!_showConfirmPanel) ...[
                ElevatedButton.icon(
                  onPressed: _openSosConfirmation,
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppColors.destructive,
                    minimumSize: const Size(double.infinity, 58),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(999),
                    ),
                  ),
                  icon: const Icon(Icons.sos_rounded, size: 26),
                  label: Text(
                    t('Trigger Emergency SOS'),
                    style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800),
                  ),
                ),
              ] else ...[
                  Text(
                    t('Step 2: Confirm SOS Alert'),
                    style: const TextStyle(
                      fontSize: 17,
                      fontWeight: FontWeight.w700,
                      color: AppColors.destructive,
                    ),
                  ),
                  const SizedBox(height: 12),
                  VoiceHighlightBox(
                    active: navState.isFieldHighlighted(
                      VoiceFormId.emergency,
                      'emergencyType',
                    ),
                    child: DropdownButtonFormField<String>(
                      key: ValueKey('sos-type-$_emergencyType'),
                      initialValue: _emergencyType,
                      isExpanded: true,
                      decoration: InputDecoration(
                        labelText: t('Emergency Type'),
                      ),
                      items: AppConstants.emergencyTypeLabels.entries
                          .map(
                            (e) => DropdownMenuItem(
                              value: e.key,
                              child: Text(t(e.value)),
                            ),
                          )
                          .toList(),
                      onChanged: (v) {
                        if (v != null) setState(() => _emergencyType = v);
                      },
                    ),
                  ),
                  const SizedBox(height: 12),
                  VoiceHighlightBox(
                    active: navState.isFieldHighlighted(
                      VoiceFormId.emergency,
                      'description',
                    ),
                    child: TextField(
                      controller: _descCtrl,
                      focusNode: _descFocus,
                      maxLines: 2,
                      decoration: InputDecoration(
                        labelText: t('What happened? (optional)'),
                        hintText: t('e.g., Feeling dizzy, need help walking'),
                      ),
                    ),
                  ),
                  const SizedBox(height: 12),
                  Row(
                    children: [
                      Icon(
                        _lat != null
                            ? Icons.gps_fixed
                            : Icons.location_searching,
                        size: 18,
                        color: _lat != null
                            ? AppColors.success
                            : AppColors.warning,
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          _isLocating
                              ? t('Capturing GPS location...')
                              : _lat != null
                                  ? '${t('GPS ready')} (${_lat!.toStringAsFixed(4)}, ${_lng!.toStringAsFixed(4)})'
                                  : t('GPS unavailable — enter a landmark below.'),
                          style: const TextStyle(fontSize: 13),
                        ),
                      ),
                      TextButton(
                        onPressed: _isLocating ? null : _captureLocation,
                        child: Text(t('Retry GPS')),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  VoiceHighlightBox(
                    active: navState.isFieldHighlighted(
                      VoiceFormId.emergency,
                      'addressLabel',
                    ),
                    child: TextField(
                      controller: _manualAddressCtrl,
                      focusNode: _addressFocus,
                      decoration: InputDecoration(
                        labelText: t('Address / Landmark (recommended)'),
                        hintText: t('House no., street, nearby landmark'),
                      ),
                    ),
                  ),
                  const SizedBox(height: 14),
                  VoiceHighlightBox(
                    active: navState.isSubmitHighlighted(VoiceFormId.emergency),
                    child: SizedBox(
                      width: double.infinity,
                      child: ElevatedButton.icon(
                        onPressed: _isTriggering ? null : _sendSosAlert,
                        style: ElevatedButton.styleFrom(
                          backgroundColor: AppColors.destructive,
                          minimumSize: const Size(double.infinity, 54),
                        ),
                        icon: const Icon(Icons.send_rounded),
                        label: Text(
                          _isTriggering
                              ? t('Sending SOS...')
                              : t('Confirm & Send SOS Alert'),
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(height: 8),
                  OutlinedButton(
                    onPressed: _isTriggering
                        ? null
                        : () => setState(() => _showConfirmPanel = false),
                    child: Text(t('Cancel')),
                  ),
              ],
            ],
          ),
        ),
        if (activeAlert != null) ...[
          const SizedBox(height: 16),
          _ActiveEmergencyCard(
            alert: activeAlert,
            onCancel: () => _cancelAlert(activeAlert['id'].toString()),
          ),
        ],
        const SizedBox(height: 16),
        if (_isLoading)
          const LoadingCard(message: 'Loading emergency alerts...')
        else if (_emergencies.isEmpty)
          const EmptyStateCard(
            icon: Icons.verified_user_outlined,
            title: 'No SOS alerts yet',
            subtitle: 'Use the red button above whenever you need urgent help.',
          )
        else ...[
          Text(
            'Recent SOS Alerts (${_emergencies.length})',
            style: Theme.of(context).textTheme.titleMedium,
          ),
          const SizedBox(height: 8),
          ..._emergencies.take(5).map((alert) {
            final status = alert['status']?.toString() ?? '';
            final typeKey = alert['emergencyType']?.toString() ?? '';
            final loc = alert['location'] as Map<String, dynamic>?;
            final label = loc?['addressLabel']?.toString() ?? '';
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
                            alert['alertCode']?.toString() ?? '',
                            style: const TextStyle(
                              fontWeight: FontWeight.w700,
                              color: AppColors.primary,
                              fontFamily: 'monospace',
                            ),
                          ),
                          const Spacer(),
                          StatusPill(
                            label: AppConstants.emergencyStatusLabels[status] ??
                                status,
                            tone: toneForStatus(status),
                          ),
                        ],
                      ),
                      const SizedBox(height: 6),
                      Text(
                        AppConstants.emergencyTypeLabels[typeKey] ?? typeKey,
                        style: const TextStyle(fontWeight: FontWeight.w600),
                      ),
                      if (label.isNotEmpty) ...[
                        const SizedBox(height: 2),
                        Text(label,
                            style: Theme.of(context).textTheme.bodySmall),
                      ],
                      const SizedBox(height: 4),
                      Text(
                        formatIsoDateTime(alert['createdAt']?.toString()),
                        style: Theme.of(context).textTheme.bodySmall,
                      ),
                    ],
                  ),
                ),
              ),
            );
          }),
        ],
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
      onRefresh: _loadEmergencies,
      child: SingleChildScrollView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: EdgeInsets.fromLTRB(16, 16, 16, widget.bottomPadding),
        child: _buildContent(),
      ),
    );
  }
}

class _ActiveEmergencyCard extends StatelessWidget {
  const _ActiveEmergencyCard({
    required this.alert,
    required this.onCancel,
  });

  final Map<String, dynamic> alert;
  final VoidCallback onCancel;

  @override
  Widget build(BuildContext context) {
    final loc = alert['location'] as Map<String, dynamic>?;
    final lat = (loc?['latitude'] as num?)?.toDouble();
    final lng = (loc?['longitude'] as num?)?.toDouble();
    final status = alert['status']?.toString() ?? '';
    final personnel = alert['assignedPersonnel'] as Map<String, dynamic>?;

    return Card(
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: const BorderSide(color: AppColors.destructive, width: 1.5),
      ),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                const Icon(Icons.radar, color: AppColors.destructive),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    'Active Alert: ${alert['alertCode']}',
                    style: const TextStyle(
                      fontWeight: FontWeight.w700,
                      fontSize: 16,
                    ),
                  ),
                ),
                StatusPill(
                  label: AppConstants.emergencyStatusLabels[status] ?? status,
                  tone: toneForStatus(status),
                ),
              ],
            ),
            if (personnel != null) ...[
              const SizedBox(height: 8),
              Text(
                'Assigned Coordinator: ${personnel['name']} (${personnel['email']})',
                style: const TextStyle(fontWeight: FontWeight.w500),
              ),
            ],
            if (lat != null && lng != null) ...[
              const SizedBox(height: 12),
              ClipRRect(
                borderRadius: BorderRadius.circular(12),
                child: SizedBox(
                  height: 180,
                  child: FlutterMap(
                    options: MapOptions(
                      initialCenter: LatLng(lat, lng),
                      initialZoom: 15,
                    ),
                    children: [
                      TileLayer(
                        urlTemplate:
                            'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                        userAgentPackageName: 'com.adulthood.senior',
                      ),
                      MarkerLayer(
                        markers: [
                          Marker(
                            point: LatLng(lat, lng),
                            width: 40,
                            height: 40,
                            child: const Icon(
                              Icons.location_on,
                              color: AppColors.destructive,
                              size: 38,
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              ),
            ],
            const SizedBox(height: 12),
            OutlinedButton.icon(
              onPressed: onCancel,
              icon: const Icon(Icons.cancel_outlined, color: AppColors.destructive),
              label: const Text(
                'Cancel Active SOS Alert',
                style: TextStyle(color: AppColors.destructive),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
