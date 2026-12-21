import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/constants/app_constants.dart';
import '../../core/network/api_client.dart';
import '../../core/providers/app_providers.dart';
import '../../core/theme/app_theme.dart';
import '../../core/widgets/common_widgets.dart';

class WellnessScreen extends ConsumerStatefulWidget {
  const WellnessScreen({super.key, this.embedded = false});

  final bool embedded;

  @override
  ConsumerState<WellnessScreen> createState() => _WellnessScreenState();
}

class _WellnessScreenState extends ConsumerState<WellnessScreen> {
  Map<String, dynamic>? _summary;
  bool _isLoading = true;
  bool _isSubmitting = false;
  bool _isSavingReminder = false;
  String? _error;
  String? _success;

  String _mood = 'good';
  String _medicinesTaken = 'yes';
  bool _needsAssistance = false;
  bool _wantsContact = false;
  final _notesCtrl = TextEditingController();

  bool _reminderEnabled = true;
  final _reminderTimeCtrl = TextEditingController(text: '09:00');

  @override
  void initState() {
    super.initState();
    _loadWellness();
  }

  @override
  void dispose() {
    _notesCtrl.dispose();
    _reminderTimeCtrl.dispose();
    super.dispose();
  }

  Future<void> _loadWellness() async {
    try {
      final data = await ref.read(apiClientProvider).get('/api/wellness/my');
      final reminder = data['reminderConfig'] as Map<String, dynamic>?;
      if (!mounted) return;
      setState(() {
        _summary = data;
        _reminderEnabled = reminder?['enabled'] != false;
        _reminderTimeCtrl.text = reminder?['reminderTime']?.toString() ?? '09:00';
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

  Future<void> _submitCheckIn() async {
    setState(() {
      _isSubmitting = true;
      _error = null;
      _success = null;
    });
    try {
      await ref.read(apiClientProvider).post(
        '/api/wellness/check-ins',
        data: {
          'mood': _mood,
          'medicinesTaken': _medicinesTaken,
          'needsAssistance': _needsAssistance,
          'wantsContact': _wantsContact,
          'notes': _notesCtrl.text.trim(),
        },
      );
      _notesCtrl.clear();
      if (!mounted) return;
      setState(() => _success = 'Daily wellness check-in saved. Thank you!');
      await _loadWellness();
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _error = e.detailedMessage);
    } finally {
      if (mounted) setState(() => _isSubmitting = false);
    }
  }

  Future<void> _saveReminder() async {
    final time = _reminderTimeCtrl.text.trim();
    if (!RegExp(r'^([01]\d|2[0-3]):[0-5]\d$').hasMatch(time)) {
      setState(() => _error = 'Use 24-hour HH:MM format (e.g., 09:00).');
      return;
    }
    setState(() {
      _isSavingReminder = true;
      _error = null;
      _success = null;
    });
    try {
      await ref.read(apiClientProvider).put(
        '/api/wellness/reminders/me',
        data: {'enabled': _reminderEnabled, 'reminderTime': time},
      );
      if (!mounted) return;
      setState(() => _success = 'Reminder schedule updated.');
      await _loadWellness();
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _error = e.detailedMessage);
    } finally {
      if (mounted) setState(() => _isSavingReminder = false);
    }
  }

  Widget _buildContent() {
    final checkedIn = _summary?['checkedInToday'] == true;
    final streak = (_summary?['streakDays'] as num?)?.toInt() ?? 0;
    final missed = (_summary?['consecutiveMissedDays'] as num?)?.toInt() ?? 0;
    final overall = _summary?['overallStatus']?.toString() ?? 'pending';
    final history = (_summary?['history'] as List<dynamic>? ?? [])
        .map((e) => Map<String, dynamic>.from(e as Map))
        .toList();
    final activeEsc = _summary?['activeEscalation'] as Map<String, dynamic>?;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const SectionHeader(
          icon: Icons.favorite_outline,
          title: 'Daily Wellness Check-In',
          subtitle: 'Quick 4-question check-in to let your care team know how you are doing.',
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
        if (_isLoading)
          const LoadingCard(message: 'Loading wellness summary...')
        else ...[
          Row(
            children: [
              Expanded(
                child: Card(
                  child: Padding(
                    padding: const EdgeInsets.all(14),
                    child: Column(
                      children: [
                        Text(
                          '$streak',
                          style: const TextStyle(
                            fontSize: 28,
                            fontWeight: FontWeight.w800,
                            color: AppColors.primary,
                          ),
                        ),
                        const Text('Day Streak', style: TextStyle(fontSize: 13)),
                      ],
                    ),
                  ),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Card(
                  child: Padding(
                    padding: const EdgeInsets.all(14),
                    child: Column(
                      children: [
                        Text(
                          '$missed',
                          style: TextStyle(
                            fontSize: 28,
                            fontWeight: FontWeight.w800,
                            color: missed > 0
                                ? AppColors.destructive
                                : AppColors.textPrimary,
                          ),
                        ),
                        const Text('Missed Days', style: TextStyle(fontSize: 13)),
                      ],
                    ),
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Align(
            alignment: Alignment.centerLeft,
            child: StatusPill(
              label: AppConstants.wellnessOverallLabels[overall] ?? overall,
              tone: toneForStatus(overall),
            ),
          ),
          if (activeEsc != null) ...[
            const SizedBox(height: 10),
            MessageBanner.error(
              'Open wellness follow-up (${activeEsc['alertCode']}): ${AppConstants.wellnessEscalationStatusLabels[activeEsc['status']] ?? activeEsc['status']}',
            ),
          ],
          const SizedBox(height: 12),
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(
                    checkedIn
                        ? 'Update Today\'s Check-In'
                        : '1. How are you feeling today?',
                    style: Theme.of(context).textTheme.titleMedium,
                  ),
                  const SizedBox(height: 10),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: AppConstants.wellnessMoodLabels.entries.map((e) {
                      final selected = _mood == e.key;
                      return ChoiceChip(
                        label: Text(e.value),
                        selected: selected,
                        onSelected: (_) => setState(() => _mood = e.key),
                        selectedColor: AppColors.primarySoft,
                      );
                    }).toList(),
                  ),
                  const SizedBox(height: 16),
                  Text(
                    '2. Have you taken your medicines?',
                    style: Theme.of(context).textTheme.titleMedium,
                  ),
                  const SizedBox(height: 8),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: AppConstants.medicinesTakenLabels.entries.map((e) {
                      final selected = _medicinesTaken == e.key;
                      return ChoiceChip(
                        label: Text(e.value),
                        selected: selected,
                        onSelected: (_) =>
                            setState(() => _medicinesTaken = e.key),
                        selectedColor: AppColors.primarySoft,
                      );
                    }).toList(),
                  ),
                  const SizedBox(height: 12),
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    title: const Text('3. Do you need assistance today?'),
                    value: _needsAssistance,
                    onChanged: (v) => setState(() => _needsAssistance = v),
                  ),
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    title: const Text('4. Would you like a coordinator to call you?'),
                    value: _wantsContact,
                    onChanged: (v) => setState(() => _wantsContact = v),
                  ),
                  const SizedBox(height: 8),
                  TextField(
                    controller: _notesCtrl,
                    maxLines: 2,
                    decoration: const InputDecoration(
                      labelText: 'Notes (optional)',
                      hintText: 'Anything you want your coordinator to know',
                    ),
                  ),
                  const SizedBox(height: 14),
                  ElevatedButton.icon(
                    onPressed: _isSubmitting ? null : _submitCheckIn,
                    icon: const Icon(Icons.check_circle_outline),
                    label: Text(
                      _isSubmitting ? 'Saving...' : 'Submit Daily Check-In',
                    ),
                  ),
                ],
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
                    'Daily Reminder Settings',
                    style: Theme.of(context).textTheme.titleMedium,
                  ),
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    title: const Text('Enable daily check-in reminder'),
                    value: _reminderEnabled,
                    onChanged: (v) => setState(() => _reminderEnabled = v),
                  ),
                  TextField(
                    controller: _reminderTimeCtrl,
                    decoration: const InputDecoration(
                      labelText: 'Reminder Time (24h HH:MM)',
                      hintText: '09:00',
                    ),
                  ),
                  const SizedBox(height: 12),
                  OutlinedButton(
                    onPressed: _isSavingReminder ? null : _saveReminder,
                    child: Text(
                      _isSavingReminder ? 'Saving...' : 'Save Reminder',
                    ),
                  ),
                ],
              ),
            ),
          ),
          if (history.isNotEmpty) ...[
            const SizedBox(height: 14),
            Text(
              'Recent Check-In History',
              style: Theme.of(context).textTheme.titleMedium,
            ),
            const SizedBox(height: 8),
            ...history.take(7).map((item) {
              final moodKey = item['mood']?.toString() ?? '';
              final medKey = item['medicinesTaken']?.toString() ?? '';
              return Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: Card(
                  child: ListTile(
                    title: Text(item['checkInDate']?.toString() ?? ''),
                    subtitle: Text(
                      '${AppConstants.wellnessMoodLabels[moodKey] ?? moodKey} · Medicines: ${AppConstants.medicinesTakenLabels[medKey] ?? medKey}',
                    ),
                    trailing: StatusPill(
                      label: item['wellnessState'] == 'well'
                          ? 'Well'
                          : 'Attention',
                      tone: item['wellnessState'] == 'well'
                          ? PillTone.success
                          : PillTone.warning,
                    ),
                  ),
                ),
              );
            }),
          ],
        ],
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    if (widget.embedded) return _buildContent();
    return RefreshIndicator(
      onRefresh: _loadWellness,
      child: SingleChildScrollView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.all(16),
        child: _buildContent(),
      ),
    );
  }
}
