import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';

import '../../core/constants/app_constants.dart';
import '../../core/i18n/app_translator.dart';
import '../../core/network/api_client.dart';
import '../../core/providers/app_providers.dart';
import '../../core/theme/app_theme.dart';
import '../../core/widgets/common_widgets.dart';
import '../assistant/voice_navigation_controller.dart';

/// Shared wellness summary provider so Home flame strip and Daily Check-in stay synced.
class WellnessSummaryNotifier extends Notifier<AsyncValue<Map<String, dynamic>>> {
  @override
  AsyncValue<Map<String, dynamic>> build() {
    Future.microtask(refresh);
    return const AsyncValue.loading();
  }

  Future<void> refresh() async {
    try {
      final data = await ref.read(apiClientProvider).get('/api/wellness/my');
      state = AsyncValue.data(data);
    } on ApiException catch (e, st) {
      state = AsyncValue.error(e, st);
    } catch (e, st) {
      state = AsyncValue.error(e, st);
    }
  }
}

final wellnessSummaryProvider =
    NotifierProvider<WellnessSummaryNotifier, AsyncValue<Map<String, dynamic>>>(
  WellnessSummaryNotifier.new,
);

/// Dashed circle painter matching the serene unchecked-day rings in the reference UI.
class _DashedCirclePainter extends CustomPainter {
  const _DashedCirclePainter({
    required this.color,
    this.strokeWidth = 1.2,
  });

  final Color color;
  final double strokeWidth;
  static const int _dashCount = 18;

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = strokeWidth
      ..strokeCap = StrokeCap.round;

    final rect = Rect.fromLTWH(
      strokeWidth,
      strokeWidth,
      size.width - strokeWidth * 2,
      size.height - strokeWidth * 2,
    );
    final step = (2 * math.pi) / _dashCount;
    for (var i = 0; i < _dashCount; i++) {
      canvas.drawArc(rect, i * step, step * 0.52, false, paint);
    }
  }

  @override
  bool shouldRepaint(covariant _DashedCirclePainter oldDelegate) =>
      oldDelegate.color != color;
}

/// Sticker-rimmed friendly Flame mascot matching the Daily Check-in hero screen.
class StreakFlameBadge extends StatelessWidget {
  const StreakFlameBadge({super.key, this.size = 118, this.active = true});

  final double size;
  final bool active;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: size,
      height: size,
      child: Center(
        child: CustomPaint(
          size: Size(size * 0.72, size * 0.84),
          painter: _FlamePainter(active: active),
        ),
      ),
    );
  }
}

class _FlamePainter extends CustomPainter {
  const _FlamePainter({required this.active});

  final bool active;

  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width;
    final h = size.height;

    final outerPath = Path()
      ..moveTo(w * 0.52, 0)
      ..cubicTo(w * 0.62, h * 0.24, w * 0.98, h * 0.36, w * 0.92, h * 0.7)
      ..cubicTo(w * 0.88, h * 0.92, w * 0.72, h, w * 0.5, h)
      ..cubicTo(w * 0.26, h, w * 0.08, h * 0.9, w * 0.08, h * 0.66)
      ..cubicTo(w * 0.08, h * 0.38, w * 0.24, h * 0.32, w * 0.32, h * 0.18)
      ..cubicTo(w * 0.4, h * 0.32, w * 0.46, h * 0.14, w * 0.52, 0)
      ..close();

    // Soft diffused drop shadow behind sticker
    canvas.drawShadow(
      outerPath,
      active ? const Color(0x66E36436) : const Color(0x337A7065),
      10,
      false,
    );

    // Crisp white sticker outline
    final borderPaint = Paint()
      ..color = Colors.white
      ..style = PaintingStyle.stroke
      ..strokeWidth = w * 0.12
      ..strokeJoin = StrokeJoin.round;
    canvas.drawPath(outerPath, borderPaint);

    // Main flame fill
    final outerPaint = Paint()
      ..shader = (active
              ? const LinearGradient(
                  colors: [Color(0xFFFFAF4D), Color(0xFFE65C32)],
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                )
              : const LinearGradient(
                  colors: [Color(0xFFD8D1C7), Color(0xFFBDB4A7)],
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                ))
          .createShader(Rect.fromLTWH(0, 0, w, h));
    canvas.drawPath(outerPath, outerPaint);

    // Inner bright amber glow
    final innerPath = Path()
      ..moveTo(w * 0.5, h * 0.38)
      ..cubicTo(w * 0.72, h * 0.56, w * 0.74, h * 0.76, w * 0.66, h * 0.88)
      ..cubicTo(w * 0.6, h * 0.96, w * 0.4, h * 0.96, w * 0.34, h * 0.88)
      ..cubicTo(w * 0.26, h * 0.74, w * 0.28, h * 0.56, w * 0.5, h * 0.38)
      ..close();
    final innerPaint = Paint()
      ..color = active ? const Color(0xFFFFCA5B) : const Color(0xFFE5DFD6);
    canvas.drawPath(innerPath, innerPaint);

    // Cute vertical pill eyes (exact friendly mascot style)
    final eyePaint = Paint()
      ..color = active ? const Color(0xFF4B2413) : const Color(0xFF7B736A);
    canvas.drawRRect(
      RRect.fromRectAndRadius(
        Rect.fromCenter(
          center: Offset(w * 0.41, h * 0.7),
          width: w * 0.085,
          height: h * 0.145,
        ),
        Radius.circular(w * 0.05),
      ),
      eyePaint,
    );
    canvas.drawRRect(
      RRect.fromRectAndRadius(
        Rect.fromCenter(
          center: Offset(w * 0.59, h * 0.7),
          width: w * 0.085,
          height: h * 0.145,
        ),
        Radius.circular(w * 0.05),
      ),
      eyePaint,
    );
  }

  @override
  bool shouldRepaint(covariant _FlamePainter oldDelegate) =>
      oldDelegate.active != active;
}

/// Home screen weekly flame row (filled orange flame circles + dashed unchecked rings).
class WeeklyFlameStrip extends ConsumerWidget {
  const WeeklyFlameStrip({super.key, required this.historyDates});

  final Set<String> historyDates;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    ref.watch(appTranslatorProvider);
    final t = ref.read(appTranslatorProvider.notifier).tr;
    final now = DateTime.now();
    final days = List.generate(7, (i) => now.subtract(Duration(days: 6 - i)));
    final todayIso = DateFormat('yyyy-MM-dd').format(now);

    return Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: days.map((day) {
        final iso = DateFormat('yyyy-MM-dd').format(day);
        final isDone = historyDates.contains(iso);
        final isToday = iso == todayIso;
        final fullWeekday = DateFormat('EEEE').format(day);
        final lang = ref.read(activeLanguageProvider);
        const hiDays = <int, String>{
          1: 'सोम',
          2: 'मंग',
          3: 'बुध',
          4: 'गुरु',
          5: 'शुक्र',
          6: 'शनि',
          7: 'रवि',
        };
        final label = lang == 'en'
            ? fullWeekday.substring(0, 2)
            : (lang == 'hi'
                ? (hiDays[day.weekday] ?? fullWeekday.substring(0, 2))
                : t(fullWeekday).characters.take(3).toString());

        return Expanded(
          child: Column(
            children: [
              Text(
                label,
                style: TextStyle(
                  fontSize: 12,
                  fontWeight: isToday ? FontWeight.w700 : FontWeight.w500,
                  color: isToday ? AppColors.textPrimary : AppColors.textMuted,
                ),
              ),
              const SizedBox(height: 8),
              if (isDone)
                Container(
                  width: 38,
                  height: 38,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    gradient: AppColors.flameVerticalGradient,
                    boxShadow: [
                      BoxShadow(
                        color: AppColors.flameEnd.withValues(alpha: 0.28),
                        blurRadius: 10,
                        offset: const Offset(0, 4),
                      ),
                    ],
                  ),
                  child: const Icon(
                    Icons.local_fire_department_rounded,
                    color: Colors.white,
                    size: 21,
                  ),
                )
              else
                CustomPaint(
                  painter: _DashedCirclePainter(
                    color: isToday
                        ? AppColors.primary
                        : AppColors.dashedBorder,
                    strokeWidth: isToday ? 1.5 : 1.1,
                  ),
                  child: SizedBox(
                    width: 38,
                    height: 38,
                    child: Center(
                      child: Text(
                        '${day.day}',
                        style: TextStyle(
                          fontSize: 13.5,
                          fontWeight:
                              isToday ? FontWeight.w700 : FontWeight.w500,
                          color: isToday
                              ? AppColors.primary
                              : AppColors.textPrimary,
                        ),
                      ),
                    ),
                  ),
                ),
            ],
          ),
        );
      }).toList(),
    );
  }
}

/// Daily Check-in card calendar strip (Sun–Sat with dark check dots & glowing orange halo today).
class CheckInCalendarCard extends StatelessWidget {
  const CheckInCalendarCard({super.key, required this.historyDates});

  final Set<String> historyDates;

  @override
  Widget build(BuildContext context) {
    final now = DateTime.now();
    final days = List.generate(7, (i) => now.subtract(Duration(days: 6 - i)));
    final todayIso = DateFormat('yyyy-MM-dd').format(now);

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 16),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(22),
        border: Border.all(color: AppColors.border, width: 0.8),
        boxShadow: AppColors.softCardShadow,
      ),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: days.map((day) {
          final iso = DateFormat('yyyy-MM-dd').format(day);
          final isDone = historyDates.contains(iso);
          final isToday = iso == todayIso;
          final label = DateFormat('E').format(day).substring(0, 3);
          final dayStr = day.day.toString().padLeft(2, '0');

          return Expanded(
            child: Column(
              children: [
                Text(
                  label,
                  style: TextStyle(
                    fontSize: 11.5,
                    fontWeight: isToday ? FontWeight.w700 : FontWeight.w500,
                    color:
                        isToday ? AppColors.flameEnd : AppColors.textMuted,
                  ),
                ),
                const SizedBox(height: 10),
                if (isToday)
                  Container(
                    width: 34,
                    height: 34,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      color: AppColors.flameSoft,
                      boxShadow: [
                        BoxShadow(
                          color: AppColors.flameEnd.withValues(alpha: 0.35),
                          blurRadius: 12,
                          spreadRadius: 1,
                        ),
                      ],
                    ),
                    child: Center(
                      child: Container(
                        width: 24,
                        height: 24,
                        decoration: BoxDecoration(
                          shape: BoxShape.circle,
                          gradient: isDone
                              ? AppColors.flameVerticalGradient
                              : null,
                          color: isDone ? null : AppColors.primary,
                        ),
                        child: const Icon(
                          Icons.check_rounded,
                          size: 14,
                          color: Colors.white,
                        ),
                      ),
                    ),
                  )
                else if (isDone)
                  Container(
                    width: 24,
                    height: 24,
                    decoration: const BoxDecoration(
                      color: AppColors.textPrimary,
                      shape: BoxShape.circle,
                    ),
                    child: const Icon(
                      Icons.check_rounded,
                      size: 13,
                      color: Colors.white,
                    ),
                  )
                else
                  SizedBox(
                    height: 34,
                    child: Center(
                      child: Text(
                        dayStr,
                        style: const TextStyle(
                          fontSize: 13,
                          color: AppColors.textMuted,
                          fontWeight: FontWeight.w500,
                        ),
                      ),
                    ),
                  ),
              ],
            ),
          );
        }).toList(),
      ),
    );
  }
}

class WellnessScreen extends ConsumerStatefulWidget {
  const WellnessScreen({super.key, this.embedded = false});

  final bool embedded;

  @override
  ConsumerState<WellnessScreen> createState() => _WellnessScreenState();
}

class _WellnessScreenState extends ConsumerState<WellnessScreen> {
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
  bool _reminderSynced = false;

  @override
  void dispose() {
    _notesCtrl.dispose();
    _reminderTimeCtrl.dispose();
    super.dispose();
  }

  Future<void> _reload() async {
    await ref.read(wellnessSummaryProvider.notifier).refresh();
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
      setState(() => _success = 'Daily check-in saved. Streak updated!');
      ref.read(voiceNavigationProvider.notifier).reportSubmissionResult(
            const VoiceSubmissionResult(
              form: VoiceFormId.wellness,
              success: true,
              message:
                  'Done! Your daily wellness check-in is saved. Stay healthy!',
            ),
          );
      await _reload();
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _error = e.detailedMessage);
      ref.read(voiceNavigationProvider.notifier).reportSubmissionResult(
            VoiceSubmissionResult(
              form: VoiceFormId.wellness,
              success: false,
              message: 'Could not save check-in: ${e.detailedMessage}',
            ),
          );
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
      await _reload();
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _error = e.detailedMessage);
    } finally {
      if (mounted) setState(() => _isSavingReminder = false);
    }
  }

  void _handleVoiceCommand(VoiceUiCommand cmd) {
    if (cmd.form != VoiceFormId.wellness) return;
    if (cmd.type == VoiceCommandType.fillField) {
      setState(() {
        switch (cmd.field) {
          case 'mood':
            final v = cmd.value?.toString() ?? '';
            if (AppConstants.wellnessMoodLabels.containsKey(v)) _mood = v;
            break;
          case 'medicinesTaken':
            final v = cmd.value?.toString() ?? '';
            if (AppConstants.medicinesTakenLabels.containsKey(v)) {
              _medicinesTaken = v;
            }
            break;
          case 'needsAssistance':
            _needsAssistance = cmd.value == true;
            break;
          case 'wantsContact':
            _wantsContact = cmd.value == true;
            break;
          case 'notes':
            _notesCtrl.text = cmd.value?.toString() ?? '';
            break;
        }
      });
    } else if (cmd.type == VoiceCommandType.submitForm) {
      _submitCheckIn();
    }
  }

  /// Airy white rounded option row inspired by the middle reference phone.
  Widget _optionRow({
    required String label,
    required bool selected,
    required IconData icon,
    required VoidCallback onTap,
  }) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Material(
        color: selected ? AppColors.flameSoft : AppColors.surface,
        borderRadius: BorderRadius.circular(20),
        child: InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(20),
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(20),
              border: Border.all(
                color: selected ? AppColors.primary : AppColors.border,
                width: selected ? 1.5 : 0.8,
              ),
              boxShadow: AppColors.softCardShadow,
            ),
            child: Row(
              children: [
                Container(
                  width: 38,
                  height: 38,
                  decoration: BoxDecoration(
                    color: selected
                        ? AppColors.primary.withValues(alpha: 0.16)
                        : AppColors.primarySoft,
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: Icon(icon, color: AppColors.primary, size: 20),
                ),
                const SizedBox(width: 14),
                Expanded(
                  child: Text(
                    label,
                    style: const TextStyle(
                      fontSize: 15,
                      fontWeight: FontWeight.w500,
                      color: AppColors.textPrimary,
                    ),
                  ),
                ),
                if (selected)
                  const Icon(
                    Icons.check_circle_rounded,
                    color: AppColors.primary,
                    size: 22,
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildContent() {
    final navState = ref.watch(voiceNavigationProvider);
    final summaryAsync = ref.watch(wellnessSummaryProvider);

    return summaryAsync.when(
      loading: () => const LoadingCard(message: 'Loading Daily Check-in...'),
      error: (err, _) => Column(
        children: [
          MessageBanner.error(err.toString()),
          const SizedBox(height: 10),
          OutlinedButton(onPressed: _reload, child: const Text('Retry')),
        ],
      ),
      data: (summary) {
        final reminder = summary['reminderConfig'] as Map<String, dynamic>?;
        if (!_reminderSynced && reminder != null) {
          _reminderSynced = true;
          _reminderEnabled = reminder['enabled'] != false;
          _reminderTimeCtrl.text =
              reminder['reminderTime']?.toString() ?? '09:00';
        }

        final checkedIn = summary['checkedInToday'] == true;
        final streak = (summary['streakDays'] as num?)?.toInt() ?? 0;
        final missed = (summary['consecutiveMissedDays'] as num?)?.toInt() ?? 0;
        final history = (summary['history'] as List<dynamic>? ?? [])
            .map((e) => Map<String, dynamic>.from(e as Map))
            .toList();
        final historyDates = history
            .map((h) => h['checkInDate']?.toString() ?? '')
            .where((d) => d.isNotEmpty)
            .toSet();
        final activeEsc = summary['activeEscalation'] as Map<String, dynamic>?;

        return Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            // Serene Flame Streak Hero matching the 3rd reference screen
            Container(
              padding: const EdgeInsets.fromLTRB(18, 22, 18, 22),
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(28),
                gradient: const LinearGradient(
                  colors: [Color(0xFFF6EBE0), Color(0xFFFCF9F5)],
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                ),
                border: Border.all(color: AppColors.border, width: 0.8),
              ),
              child: Stack(
                alignment: Alignment.topCenter,
                children: [
                  // Soft decorative flame watermarks in background
                  Positioned(
                    left: 0,
                    top: 10,
                    child: Icon(
                      Icons.local_fire_department_rounded,
                      size: 62,
                      color: AppColors.flameStart.withValues(alpha: 0.14),
                    ),
                  ),
                  Positioned(
                    right: 6,
                    top: 14,
                    child: Icon(
                      Icons.local_fire_department_rounded,
                      size: 48,
                      color: AppColors.flameStart.withValues(alpha: 0.12),
                    ),
                  ),
                  Column(
                    children: [
                      const Text(
                        'Daily Check-in',
                        style: TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.w600,
                          color: AppColors.textPrimary,
                        ),
                      ),
                      const SizedBox(height: 16),
                      StreakFlameBadge(
                        size: 118,
                        active: streak > 0 || checkedIn,
                      ),
                      const SizedBox(height: 8),
                      // Layered soft white pill glow behind big streak number
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 38,
                          vertical: 10,
                        ),
                        decoration: BoxDecoration(
                          color: Colors.white.withValues(alpha: 0.72),
                          borderRadius: BorderRadius.circular(999),
                          boxShadow: [
                            BoxShadow(
                              color: Colors.white.withValues(alpha: 0.9),
                              blurRadius: 24,
                              spreadRadius: 8,
                            ),
                          ],
                        ),
                        child: Column(
                          children: [
                            Text(
                              '$streak',
                              style: const TextStyle(
                                fontSize: 44,
                                fontWeight: FontWeight.w700,
                                height: 1.0,
                                color: AppColors.textPrimary,
                                letterSpacing: -1.2,
                              ),
                            ),
                            const SizedBox(height: 4),
                            const Text(
                              'day streak',
                              style: TextStyle(
                                fontSize: 15,
                                fontWeight: FontWeight.w400,
                                color: AppColors.textMuted,
                              ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: 14),
                      Text(
                        checkedIn
                            ? 'Checked in today — keep it going.'
                            : 'Habits in motion, strength in progress.',
                        textAlign: TextAlign.center,
                        style: const TextStyle(
                          fontSize: 14.5,
                          color: AppColors.textMuted,
                          fontWeight: FontWeight.w400,
                        ),
                      ),
                      const SizedBox(height: 22),
                      CheckInCalendarCard(historyDates: historyDates),
                      if (missed > 0) ...[
                        const SizedBox(height: 12),
                        StatusPill(
                          label: '$missed missed day${missed == 1 ? '' : 's'}',
                          tone: PillTone.danger,
                        ),
                      ],
                    ],
                  ),
                ],
              ),
            ),

            if (_error != null) ...[
              const SizedBox(height: 12),
              MessageBanner.error(_error!),
            ],
            if (_success != null) ...[
              const SizedBox(height: 12),
              MessageBanner.success(_success!),
            ],
            if (activeEsc != null) ...[
              const SizedBox(height: 12),
              MessageBanner.error(
                'Open follow-up (${activeEsc['alertCode']}): ${AppConstants.wellnessEscalationStatusLabels[activeEsc['status']] ?? activeEsc['status']}',
              ),
            ],

            const SizedBox(height: 22),
            Text(
              'How are you feeling today?',
              style: Theme.of(context).textTheme.headlineMedium?.copyWith(
                    fontSize: 22,
                  ),
            ),
            const SizedBox(height: 4),
            Text(
              'Select what best describes your day right now.',
              style: Theme.of(context).textTheme.bodySmall,
            ),
            const SizedBox(height: 14),

            VoiceHighlightBox(
              active: navState.isFieldHighlighted(VoiceFormId.wellness, 'mood'),
              child: Column(
                children: [
                  _optionRow(
                    label: 'Feeling good and energized',
                    selected: _mood == 'good',
                    icon: Icons.wb_sunny_rounded,
                    onTap: () => setState(() => _mood = 'good'),
                  ),
                  _optionRow(
                    label: 'Doing okay today',
                    selected: _mood == 'okay',
                    icon: Icons.sentiment_neutral_rounded,
                    onTap: () => setState(() => _mood = 'okay'),
                  ),
                  _optionRow(
                    label: 'Not feeling well, need care',
                    selected: _mood == 'unwell',
                    icon: Icons.healing_rounded,
                    onTap: () => setState(() => _mood = 'unwell'),
                  ),
                ],
              ),
            ),

            const SizedBox(height: 16),
            Text(
              'Have you taken your medicines?',
              style: Theme.of(context).textTheme.titleMedium,
            ),
            const SizedBox(height: 10),
            VoiceHighlightBox(
              active: navState.isFieldHighlighted(
                VoiceFormId.wellness,
                'medicinesTaken',
              ),
              child: Column(
                children: [
                  _optionRow(
                    label: 'Yes, taken on time',
                    selected: _medicinesTaken == 'yes',
                    icon: Icons.medication_rounded,
                    onTap: () => setState(() => _medicinesTaken = 'yes'),
                  ),
                  _optionRow(
                    label: 'No, missed / not yet',
                    selected: _medicinesTaken == 'no',
                    icon: Icons.schedule_rounded,
                    onTap: () => setState(() => _medicinesTaken = 'no'),
                  ),
                  _optionRow(
                    label: 'Not applicable today',
                    selected: _medicinesTaken == 'not_applicable',
                    icon: Icons.remove_circle_outline_rounded,
                    onTap: () =>
                        setState(() => _medicinesTaken = 'not_applicable'),
                  ),
                ],
              ),
            ),

            const SizedBox(height: 10),
            Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: AppColors.surface,
                borderRadius: BorderRadius.circular(22),
                border: Border.all(color: AppColors.border, width: 0.8),
                boxShadow: AppColors.softCardShadow,
              ),
              child: Column(
                children: [
                  VoiceHighlightBox(
                    active: navState.isFieldHighlighted(
                      VoiceFormId.wellness,
                      'needsAssistance',
                    ),
                    child: SwitchListTile(
                      contentPadding: EdgeInsets.zero,
                      title: const Text(
                        'Do you need assistance today?',
                        style: TextStyle(fontWeight: FontWeight.w500),
                      ),
                      value: _needsAssistance,
                      activeTrackColor: AppColors.primary,
                      onChanged: (v) => setState(() => _needsAssistance = v),
                    ),
                  ),
                  const Divider(height: 1, color: AppColors.border),
                  VoiceHighlightBox(
                    active: navState.isFieldHighlighted(
                      VoiceFormId.wellness,
                      'wantsContact',
                    ),
                    child: SwitchListTile(
                      contentPadding: EdgeInsets.zero,
                      title: const Text(
                        'Would you like a coordinator to call you?',
                        style: TextStyle(fontWeight: FontWeight.w500),
                      ),
                      value: _wantsContact,
                      activeTrackColor: AppColors.primary,
                      onChanged: (v) => setState(() => _wantsContact = v),
                    ),
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    controller: _notesCtrl,
                    maxLines: 2,
                    decoration: const InputDecoration(
                      labelText: 'Notes (optional)',
                      hintText: 'Anything you want your care team to know',
                    ),
                  ),
                ],
              ),
            ),

            const SizedBox(height: 18),
            // Exact warm terracotta pill CTA matching "I'm committed"
            VoiceHighlightBox(
              active: navState.isSubmitHighlighted(VoiceFormId.wellness),
              borderRadius: 999,
              child: InkWell(
                borderRadius: BorderRadius.circular(999),
                onTap: _isSubmitting ? null : _submitCheckIn,
                child: Ink(
                  height: 56,
                  decoration: BoxDecoration(
                    gradient: AppColors.flameGradient,
                    borderRadius: BorderRadius.circular(999),
                    boxShadow: [
                      BoxShadow(
                        color: AppColors.flameEnd.withValues(alpha: 0.28),
                        blurRadius: 16,
                        offset: const Offset(0, 6),
                      ),
                    ],
                  ),
                  child: Center(
                    child: Text(
                      _isSubmitting
                          ? 'Saving...'
                          : checkedIn
                              ? 'Update check-in'
                              : "I'm committed",
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 16,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                ),
              ),
            ),

            const SizedBox(height: 20),
            Container(
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                color: AppColors.surface,
                borderRadius: BorderRadius.circular(22),
                border: Border.all(color: AppColors.border, width: 0.8),
                boxShadow: AppColors.softCardShadow,
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(
                    'Daily Reminder',
                    style: Theme.of(context).textTheme.titleMedium,
                  ),
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    title: const Text('Enable daily check-in reminder'),
                    value: _reminderEnabled,
                    activeTrackColor: AppColors.primary,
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

            if (history.isNotEmpty) ...[
              const SizedBox(height: 20),
              Text(
                'Recent Check-ins',
                style: Theme.of(context).textTheme.titleMedium,
              ),
              const SizedBox(height: 10),
              ...history.take(7).map((item) {
                final moodKey = item['mood']?.toString() ?? '';
                final medKey = item['medicinesTaken']?.toString() ?? '';
                return Padding(
                  padding: const EdgeInsets.only(bottom: 10),
                  child: Container(
                    decoration: BoxDecoration(
                      color: AppColors.surface,
                      borderRadius: BorderRadius.circular(20),
                      border: Border.all(color: AppColors.border, width: 0.8),
                      boxShadow: AppColors.softCardShadow,
                    ),
                    child: ListTile(
                      leading: Container(
                        width: 40,
                        height: 40,
                        decoration: const BoxDecoration(
                          color: AppColors.flameSoft,
                          shape: BoxShape.circle,
                        ),
                        child: const Icon(
                          Icons.local_fire_department_rounded,
                          color: AppColors.primary,
                          size: 20,
                        ),
                      ),
                      title: Text(
                        item['checkInDate']?.toString() ?? '',
                        style: const TextStyle(fontWeight: FontWeight.w600),
                      ),
                      subtitle: Text(
                        '${AppConstants.wellnessMoodLabels[moodKey] ?? moodKey} · Meds: ${AppConstants.medicinesTakenLabels[medKey] ?? medKey}',
                      ),
                      trailing: StatusPill(
                        label: item['wellnessState'] == 'well'
                            ? 'Well'
                            : 'Care',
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
        );
      },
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
      onRefresh: _reload,
      child: SingleChildScrollView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.fromLTRB(18, 12, 18, 110),
        child: _buildContent(),
      ),
    );
  }
}
