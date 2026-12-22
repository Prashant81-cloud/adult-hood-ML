import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/i18n/app_translator.dart';
import '../../core/theme/app_theme.dart';
import '../assistant/floating_voice_assistant.dart';
import '../assistant/voice_navigation_controller.dart';
import '../auth/auth_controller.dart';
import '../emergency/emergency_screen.dart';
import '../grievances/grievances_screen.dart';
import '../healthcare/healthcare_screen.dart';
import '../notifications/notifications_sheet.dart';
import '../onboarding/language_onboarding_screen.dart';
import '../reports/safety_reports_screen.dart';
import '../services/services_screen.dart';
import '../welfare/welfare_screen.dart';
import '../wellness/wellness_screen.dart';

class SeniorShellScreen extends ConsumerStatefulWidget {
  const SeniorShellScreen({super.key});

  @override
  ConsumerState<SeniorShellScreen> createState() => _SeniorShellScreenState();
}

class _SeniorShellScreenState extends ConsumerState<SeniorShellScreen> {
  int _tabIndex = 0;
  bool _showEmergencyOverlay = false;
  bool _overlayEmergencyConfirm = false;
  String? _overlayEmergencyType;
  int _overlaySeq = 0;

  void _closeEmergencyOverlay() {
    if (_showEmergencyOverlay) {
      setState(() => _showEmergencyOverlay = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final user = ref.watch(authControllerProvider).user;
    ref.watch(appTranslatorProvider);
    final t = ref.read(appTranslatorProvider.notifier).tr;

    ref.listen<VoiceNavState>(voiceNavigationProvider, (prev, next) {
      if (next.navSeq != prev?.navSeq) {
        if (next.pendingRoute != null &&
            next.pendingRoute!.startsWith('/emergency')) {
          final uri = Uri.parse(next.pendingRoute!);
          ref.read(voiceNavigationProvider.notifier).consumePendingRoute();
          setState(() {
            _overlayEmergencyConfirm = uri.queryParameters['confirm'] == '1';
            _overlayEmergencyType = uri.queryParameters['type'];
            _overlaySeq += 1;
            _showEmergencyOverlay = true;
          });
          return;
        }
        if (next.mainTabIndex != null && next.mainTabIndex != _tabIndex) {
          setState(() {
            _showEmergencyOverlay = false;
            _tabIndex = next.mainTabIndex!;
          });
        }
        if (next.pendingRoute != null) {
          final route = next.pendingRoute!;
          ref.read(voiceNavigationProvider.notifier).consumePendingRoute();
          setState(() => _showEmergencyOverlay = false);
          context.push(route);
        }
      }
    });

    return PopScope(
      canPop: !_showEmergencyOverlay,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop && _showEmergencyOverlay) {
          _closeEmergencyOverlay();
        }
      },
      child: Scaffold(
        appBar: _showEmergencyOverlay
            ? AppBar(
                leading: IconButton(
                  tooltip: t('Back'),
                  onPressed: _closeEmergencyOverlay,
                  icon: const Icon(Icons.arrow_back_rounded),
                ),
                title: Text(t('Emergency SOS')),
              )
            : _tabIndex == 0
                ? null
                : AppBar(
                    title: Text(
                      t(switch (_tabIndex) {
                        1 => 'Health & Welfare',
                        2 => 'Help & Support',
                        _ => 'Daily Check-in',
                      }),
                    ),
                    actions: [
                      IconButton(
                        tooltip: t('Change language'),
                        onPressed: () => showLanguagePickerModal(context, ref),
                        icon: const Icon(Icons.translate_rounded),
                      ),
                      IconButton(
                        tooltip: t('Digital ID & Profile'),
                        onPressed: () => context.push('/identity-profile'),
                        icon: const Icon(Icons.badge_outlined),
                      ),
                      const NotificationBellButton(),
                      IconButton(
                        tooltip: t('Sign out'),
                        onPressed: () =>
                            ref.read(authControllerProvider.notifier).logout(),
                        icon: const Icon(Icons.logout_rounded),
                      ),
                    ],
                  ),
        body: Stack(
          children: [
            IndexedStack(
              index: _tabIndex,
              children: [
                _HomeTab(
                  userName: user?.name ?? 'Senior',
                  onSelectTab: (i) => setState(() => _tabIndex = i),
                  emergencyVoiceEnabled: !_showEmergencyOverlay,
                ),
                const _HealthWelfareTab(),
                const _HelpTab(),
                const _WellnessTab(),
              ],
            ),

            if (_showEmergencyOverlay)
              Positioned.fill(
                child: ColoredBox(
                  color: AppColors.background,
                  child: EmergencyScreen(
                    key: ValueKey('sos-overlay-$_overlaySeq'),
                    autoOpenConfirm: _overlayEmergencyConfirm,
                    initialEmergencyType: _overlayEmergencyType,
                    bottomPadding: 110,
                  ),
                ),
              ),

            if (!_showEmergencyOverlay) ...[
              // Subtle soft bottom fade so floating dock & mic pop cleanly
              Positioned(
                left: 0,
                right: 0,
                bottom: 0,
                height: 82,
                child: IgnorePointer(
                  child: DecoratedBox(
                    decoration: BoxDecoration(
                      gradient: LinearGradient(
                        colors: [
                          AppColors.background.withValues(alpha: 0.0),
                          AppColors.background.withValues(alpha: 0.92),
                        ],
                        begin: Alignment.topCenter,
                        end: Alignment.bottomCenter,
                      ),
                    ),
                  ),
                ),
              ),

              // Floating circular bottom nav dock (exact reference style)
              Positioned(
                left: 20,
                right: 88,
                bottom: 18,
                child: SafeArea(
                  top: false,
                  child: _FloatingCircleDock(
                    selectedIndex: _tabIndex,
                    onSelect: (i) => setState(() => _tabIndex = i),
                  ),
                ),
              ),
            ],

            // Always-on Floating Voice Mic button (stays alive on SOS overlay too!)
            const Positioned(
              right: 16,
              bottom: 18,
              child: SafeArea(
                top: false,
                child: FloatingVoiceAssistant(),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _FloatingCircleDock extends StatelessWidget {
  const _FloatingCircleDock({
    required this.selectedIndex,
    required this.onSelect,
  });

  final int selectedIndex;
  final ValueChanged<int> onSelect;

  @override
  Widget build(BuildContext context) {
    const items = [
      (icon: Icons.home_rounded, label: 'Home'),
      (icon: Icons.medical_services_rounded, label: 'Health'),
      (icon: Icons.support_agent_rounded, label: 'Help'),
      (icon: Icons.sentiment_satisfied_alt_rounded, label: 'Check-in'),
    ];

    return Row(
      mainAxisAlignment: MainAxisAlignment.center,
      children: List.generate(items.length, (i) {
        final item = items[i];
        final active = i == selectedIndex;

        return Padding(
          padding: const EdgeInsets.symmetric(horizontal: 5),
          child: Semantics(
            label: item.label,
            button: true,
            selected: active,
            child: GestureDetector(
              onTap: () => onSelect(i),
              child: AnimatedContainer(
                duration: const Duration(milliseconds: 220),
                curve: Curves.easeOut,
                width: active ? 56 : 50,
                height: active ? 56 : 50,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  color: active ? AppColors.surface : Colors.white.withValues(alpha: 0.92),
                  boxShadow: active
                      ? [
                          BoxShadow(
                            color: AppColors.primary.withValues(alpha: 0.24),
                            blurRadius: 18,
                            offset: const Offset(0, 6),
                          ),
                          ...AppColors.floatingDockShadow,
                        ]
                      : AppColors.floatingDockShadow,
                ),
                child: Icon(
                  item.icon,
                  size: active ? 25 : 22,
                  color: active ? AppColors.primary : AppColors.textPrimary,
                ),
              ),
            ),
          ),
        );
      }),
    );
  }
}

class _HomeTab extends ConsumerWidget {
  const _HomeTab({
    required this.userName,
    required this.onSelectTab,
    this.emergencyVoiceEnabled = true,
  });

  final String userName;
  final ValueChanged<int> onSelectTab;
  final bool emergencyVoiceEnabled;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    ref.watch(appTranslatorProvider);
    final t = ref.read(appTranslatorProvider.notifier).tr;
    final wellnessAsync = ref.watch(wellnessSummaryProvider);
    final summary = wellnessAsync.value;
    final streak = (summary?['streakDays'] as num?)?.toInt() ?? 0;
    final checkedIn = summary?['checkedInToday'] == true;
    final historyList = summary?['history'] as List<dynamic>? ?? [];
    final checkInsCount = historyList.length;
    final historyDates = historyList
        .map((e) => (e as Map)['checkInDate']?.toString() ?? '')
        .where((d) => d.isNotEmpty)
        .toSet();
    final initials = userName.trim().isNotEmpty
        ? userName.trim().substring(0, 1).toUpperCase()
        : 'S';
    final progressValue = checkedIn ? 0.82 : 0.38;

    return Container(
      decoration: const BoxDecoration(
        gradient: LinearGradient(
          colors: [AppColors.backgroundWash, AppColors.background, AppColors.background],
          stops: [0.0, 0.26, 1.0],
          begin: Alignment.topCenter,
          end: Alignment.bottomCenter,
        ),
      ),
      child: SafeArea(
        bottom: false,
        child: RefreshIndicator(
          onRefresh: () =>
              ref.read(wellnessSummaryProvider.notifier).refresh(),
          child: SingleChildScrollView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.fromLTRB(20, 12, 20, 120),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
              // Top bar matching left reference phone:
              // Avatar | Flame Streak + Check-Ins | Bell circle
              Row(
                children: [
                  GestureDetector(
                    onTap: () => context.push('/identity-profile'),
                    child: Container(
                      width: 44,
                      height: 44,
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        gradient: AppColors.flameVerticalGradient,
                        border: Border.all(color: Colors.white, width: 2),
                        boxShadow: AppColors.softCardShadow,
                      ),
                      child: Center(
                        child: Text(
                          initials,
                          style: const TextStyle(
                            color: Colors.white,
                            fontSize: 17,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: GestureDetector(
                      onTap: () => onSelectTab(3),
                      child: Row(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          const Icon(
                            Icons.local_fire_department_rounded,
                            color: AppColors.primary,
                            size: 18,
                          ),
                          const SizedBox(width: 4),
                          Text(
                            '$streak',
                            style: const TextStyle(
                              fontWeight: FontWeight.w800,
                              fontSize: 15,
                              color: AppColors.textPrimary,
                            ),
                          ),
                          const SizedBox(width: 3),
                          Text(
                            t('Streak'),
                            style: const TextStyle(
                              fontSize: 13.5,
                              color: AppColors.textMuted,
                            ),
                          ),
                          const SizedBox(width: 14),
                          const Icon(
                            Icons.bolt_rounded,
                            color: Color(0xFFF5B727),
                            size: 19,
                          ),
                          const SizedBox(width: 2),
                          Text(
                            '$checkInsCount',
                            style: const TextStyle(
                              fontWeight: FontWeight.w800,
                              fontSize: 15,
                              color: AppColors.textPrimary,
                            ),
                          ),
                          const SizedBox(width: 3),
                          Text(
                            t('Logs'),
                            style: const TextStyle(
                              fontSize: 13.5,
                              color: AppColors.textMuted,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(width: 6),
                  Container(
                    width: 40,
                    height: 40,
                    decoration: BoxDecoration(
                      color: AppColors.surface,
                      shape: BoxShape.circle,
                      boxShadow: AppColors.softCardShadow,
                    ),
                    child: IconButton(
                      tooltip: t('Change language'),
                      onPressed: () => showLanguagePickerModal(context, ref),
                      icon: const Icon(
                        Icons.translate_rounded,
                        size: 19,
                        color: AppColors.primary,
                      ),
                    ),
                  ),
                  const SizedBox(width: 6),
                  Container(
                    width: 40,
                    height: 40,
                    decoration: BoxDecoration(
                      color: AppColors.surface,
                      shape: BoxShape.circle,
                      boxShadow: AppColors.softCardShadow,
                    ),
                    child: const NotificationBellButton(),
                  ),
                  const SizedBox(width: 6),
                  Container(
                    width: 40,
                    height: 40,
                    decoration: BoxDecoration(
                      color: AppColors.surface,
                      shape: BoxShape.circle,
                      boxShadow: AppColors.softCardShadow,
                    ),
                    child: IconButton(
                      tooltip: t('Sign out'),
                      onPressed: () =>
                          ref.read(authControllerProvider.notifier).logout(),
                      icon: const Icon(
                        Icons.logout_rounded,
                        size: 19,
                        color: AppColors.textPrimary,
                      ),
                    ),
                  ),
                ],
              ),

              const SizedBox(height: 22),

              // Weekly Flame Row (matching Mo Tu We Th Fr Sa Su)
              GestureDetector(
                onTap: () => onSelectTab(3),
                child: WeeklyFlameStrip(historyDates: historyDates),
              ),

              const SizedBox(height: 20),

              // Smooth horizontal gradient progress card (inspired by Calories card)
              GestureDetector(
                onTap: () => onSelectTab(3),
                child: Container(
                  padding: const EdgeInsets.all(18),
                  decoration: BoxDecoration(
                    color: AppColors.surface,
                    borderRadius: BorderRadius.circular(24),
                    border: Border.all(color: AppColors.border, width: 0.8),
                    boxShadow: AppColors.softCardShadow,
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Text(
                            t('Daily Care'),
                            style: const TextStyle(
                              fontSize: 16,
                              fontWeight: FontWeight.w700,
                              color: AppColors.textPrimary,
                            ),
                          ),
                          const Spacer(),
                          Text(
                            t(checkedIn ? 'On Track' : 'Check-in Pending'),
                            style: const TextStyle(
                              fontSize: 12.5,
                              color: AppColors.textMuted,
                              fontWeight: FontWeight.w500,
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 16),
                      ClipRRect(
                        borderRadius: BorderRadius.circular(999),
                        child: Container(
                          height: 18,
                          width: double.infinity,
                          color: AppColors.surfaceMuted,
                          child: FractionallySizedBox(
                            alignment: Alignment.centerLeft,
                            widthFactor: progressValue,
                            child: Container(
                              decoration: BoxDecoration(
                                gradient: const LinearGradient(
                                  colors: [
                                    Color(0xFFFDECE0),
                                    Color(0xFFF29D56),
                                    Color(0xFFDC7238),
                                  ],
                                ),
                                borderRadius: BorderRadius.circular(999),
                              ),
                            ),
                          ),
                        ),
                      ),
                      const SizedBox(height: 10),
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          Text(
                            t('0 days'),
                            style: const TextStyle(
                              fontSize: 12,
                              color: AppColors.textMuted,
                            ),
                          ),
                          Text(
                            '$streak ${t('day streak')}',
                            style: const TextStyle(
                              fontSize: 12.5,
                              fontWeight: FontWeight.w700,
                              color: AppColors.textPrimary,
                            ),
                          ),
                          Text(
                            '$checkInsCount ${t('total')}',
                            style: const TextStyle(
                              fontSize: 12,
                              color: AppColors.textMuted,
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              ),

              const SizedBox(height: 10),
              // Subtle slider dots matching the reference card footer
              Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Container(
                    width: 6,
                    height: 6,
                    decoration: const BoxDecoration(
                      color: AppColors.primary,
                      shape: BoxShape.circle,
                    ),
                  ),
                  const SizedBox(width: 6),
                  Container(
                    width: 6,
                    height: 6,
                    decoration: const BoxDecoration(
                      color: AppColors.dashedBorder,
                      shape: BoxShape.circle,
                    ),
                  ),
                ],
              ),

              const SizedBox(height: 20),

              // Section header: Today's Plan + warm orange action link
              Row(
                children: [
                  Text(
                    t("Today's Plan"),
                    style: Theme.of(context).textTheme.titleLarge,
                  ),
                  const Spacer(),
                  TextButton(
                    onPressed: () => context.push('/identity-profile'),
                    child: Text(t('Profile')),
                  ),
                ],
              ),
              const SizedBox(height: 8),

              // Featured card matching "Continue learning"
              GestureDetector(
                onTap: () => onSelectTab(3),
                child: Container(
                  padding: const EdgeInsets.all(18),
                  decoration: BoxDecoration(
                    color: AppColors.surface,
                    borderRadius: BorderRadius.circular(24),
                    border: Border.all(color: AppColors.border, width: 0.8),
                    boxShadow: AppColors.softCardShadow,
                  ),
                  child: Row(
                    children: [
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              t(checkedIn
                                  ? 'Daily check-in complete'
                                  : 'Complete daily check-in'),
                              style: const TextStyle(
                                fontSize: 16.5,
                                fontWeight: FontWeight.w700,
                                color: AppColors.textPrimary,
                              ),
                            ),
                            const SizedBox(height: 4),
                            Text(
                              checkedIn
                                  ? '${t('Keep your')} $streak ${t('day streak alive')}'
                                  : t('Takes less than 1 minute today'),
                              style: const TextStyle(
                                fontSize: 13,
                                color: AppColors.textMuted,
                              ),
                            ),
                            const SizedBox(height: 10),
                            Row(
                              children: [
                                Icon(
                                  Icons.star_rounded,
                                  size: 16,
                                  color: AppColors.primary,
                                ),
                                Icon(
                                  Icons.star_rounded,
                                  size: 16,
                                  color: streak > 0
                                      ? AppColors.primaryLight
                                      : AppColors.dashedBorder,
                                ),
                                Icon(
                                  Icons.star_rounded,
                                  size: 16,
                                  color: checkedIn
                                      ? AppColors.primary
                                      : AppColors.dashedBorder,
                                ),
                                const SizedBox(width: 8),
                                Text(
                                  t(checkedIn ? 'Done today' : '4 quick questions'),
                                  style: const TextStyle(
                                    fontSize: 12,
                                    color: AppColors.textMuted,
                                  ),
                                ),
                              ],
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(width: 8),
                      StreakFlameBadge(size: 72, active: streak > 0 || checkedIn),
                    ],
                  ),
                ),
              ),

              const SizedBox(height: 12),

              // Airy action list rows matching reference screenshot
              _PlanRow(
                icon: Icons.medical_services_rounded,
                iconBg: AppColors.infoSoft,
                iconFg: AppColors.info,
                title: t('Healthcare & Medicines'),
                subtitle: t('Clinics, home visits & prescriptions'),
                onTap: () => onSelectTab(1),
              ),
              _PlanRow(
                icon: Icons.check_circle_rounded,
                iconBg: AppColors.successSoft,
                iconFg: AppColors.success,
                title: t('Pension & Welfare'),
                subtitle: t('Govt schemes & eligibility help'),
                onTap: () {
                  ref.read(voiceNavigationProvider.notifier).navigateTo(
                        mainTab: 1,
                        healthSubTab: 1,
                      );
                },
              ),
              _PlanRow(
                icon: Icons.handshake_rounded,
                iconBg: AppColors.flameSoft,
                iconFg: AppColors.primary,
                title: t('Assistance Services'),
                subtitle: t('Grocery pickup, rides & companionship'),
                trailingPill: t('Explore'),
                onTap: () {
                  ref.read(voiceNavigationProvider.notifier).navigateTo(
                        mainTab: 2,
                        helpSubTab: 0,
                      );
                },
              ),
              _PlanRow(
                icon: Icons.assignment_rounded,
                iconBg: AppColors.destructiveSoft,
                iconFg: AppColors.destructive,
                title: t('Grievances & Safety'),
                subtitle: t('Report a problem or safety concern'),
                onTap: () {
                  ref.read(voiceNavigationProvider.notifier).navigateTo(
                        mainTab: 2,
                        helpSubTab: 1,
                      );
                },
              ),
              _PlanRow(
                icon: Icons.badge_rounded,
                iconBg: AppColors.lavenderSoft,
                iconFg: AppColors.lavender,
                title: t('Digital ID & Profile'),
                subtitle: t('AHID card, QR code & emergency contact'),
                onTap: () => context.push('/identity-profile'),
              ),

              const SizedBox(height: 20),

              // Emergency SOS section
              EmergencyScreen(
                embedded: true,
                listenToVoice: emergencyVoiceEnabled,
              ),
            ],
            ),
          ),
        ),
      ),
    );
  }
}

class _PlanRow extends StatelessWidget {
  const _PlanRow({
    required this.icon,
    required this.iconBg,
    required this.iconFg,
    required this.title,
    required this.subtitle,
    required this.onTap,
    this.trailingPill,
  });

  final IconData icon;
  final Color iconBg;
  final Color iconFg;
  final String title;
  final String subtitle;
  final VoidCallback onTap;
  final String? trailingPill;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Material(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(22),
        child: InkWell(
          borderRadius: BorderRadius.circular(22),
          onTap: onTap,
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(22),
              border: Border.all(color: AppColors.border, width: 0.8),
              boxShadow: AppColors.softCardShadow,
            ),
            child: Row(
              children: [
                Container(
                  width: 44,
                  height: 44,
                  decoration: BoxDecoration(
                    color: iconBg,
                    shape: BoxShape.circle,
                  ),
                  child: Icon(icon, color: iconFg, size: 22),
                ),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        title,
                        style: const TextStyle(
                          fontSize: 15.5,
                          fontWeight: FontWeight.w700,
                          color: AppColors.textPrimary,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        subtitle,
                        style: const TextStyle(
                          fontSize: 13,
                          color: AppColors.textMuted,
                        ),
                      ),
                    ],
                  ),
                ),
                if (trailingPill != null)
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 14,
                      vertical: 7,
                    ),
                    decoration: BoxDecoration(
                      color: AppColors.peachPill,
                      borderRadius: BorderRadius.circular(999),
                    ),
                    child: Text(
                      trailingPill!,
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 12.5,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  )
                else
                  const Icon(
                    Icons.chevron_right_rounded,
                    color: AppColors.textMuted,
                    size: 22,
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _HealthWelfareTab extends ConsumerStatefulWidget {
  const _HealthWelfareTab();

  @override
  ConsumerState<_HealthWelfareTab> createState() => _HealthWelfareTabState();
}

class _HealthWelfareTabState extends ConsumerState<_HealthWelfareTab>
    with SingleTickerProviderStateMixin {
  late final TabController _controller;

  @override
  void initState() {
    super.initState();
    _controller = TabController(length: 2, vsync: this);
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    ref.watch(appTranslatorProvider);
    final t = ref.read(appTranslatorProvider.notifier).tr;
    ref.listen<VoiceNavState>(voiceNavigationProvider, (prev, next) {
      if (next.navSeq != prev?.navSeq && next.healthSubTabIndex != null) {
        _controller.animateTo(next.healthSubTabIndex!.clamp(0, 1));
      }
    });

    return Column(
      children: [
        Material(
          color: AppColors.background,
          child: TabBar(
            controller: _controller,
            tabs: [
              Tab(text: t('Healthcare & Meds')),
              Tab(text: t('Pension & Welfare')),
            ],
          ),
        ),
        Expanded(
          child: TabBarView(
            controller: _controller,
            children: const [
              HealthcareScreen(),
              WelfareScreen(),
            ],
          ),
        ),
      ],
    );
  }
}

class _HelpTab extends ConsumerStatefulWidget {
  const _HelpTab();

  @override
  ConsumerState<_HelpTab> createState() => _HelpTabState();
}

class _HelpTabState extends ConsumerState<_HelpTab>
    with SingleTickerProviderStateMixin {
  late final TabController _controller;

  @override
  void initState() {
    super.initState();
    _controller = TabController(length: 3, vsync: this);
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    ref.watch(appTranslatorProvider);
    final t = ref.read(appTranslatorProvider.notifier).tr;
    ref.listen<VoiceNavState>(voiceNavigationProvider, (prev, next) {
      if (next.navSeq != prev?.navSeq && next.helpSubTabIndex != null) {
        _controller.animateTo(next.helpSubTabIndex!.clamp(0, 2));
      }
    });

    return Column(
      children: [
        Material(
          color: AppColors.background,
          child: TabBar(
            controller: _controller,
            tabs: [
              Tab(text: t('Services')),
              Tab(text: t('Grievances')),
              Tab(text: t('Safety')),
            ],
          ),
        ),
        Expanded(
          child: TabBarView(
            controller: _controller,
            children: const [
              ServicesScreen(),
              GrievancesScreen(),
              SafetyReportsScreen(),
            ],
          ),
        ),
      ],
    );
  }
}

class _WellnessTab extends StatelessWidget {
  const _WellnessTab();

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.fromLTRB(18, 12, 18, 120),
      children: const [
        WellnessScreen(embedded: true),
      ],
    );
  }
}
